// 邊界測試：M5 全部功能混在一起隨機玩，任何時候所有的量表都在定義的範圍內、錢與預算不為負、素材次數在 0～3、直播熱度在 0～12、輿論戰的聲量與風向在範圍內
// （dev/work/M5-plan.md「審查與測試的重點」夾值與邊界：訂閱不為負、預算付不出是做不成、公信力 0～100、推薦權重 −3～3、人氣 0～100、熱度、聲量、風向）。
// cpp-tester-boundary 寫的。
//
// 做法：素材庫情境（有頻道、有素材與片、有輿論戰的對手）；fast-check 隨機一串動作——發文、上架、開一集、剪、偽造、賣斷、談判、補貼、拿錢、時段直播（開、收）、
// 帶料開輿論戰並打完（收買隨機接受或回絕）、過一段時間（跨週一）；每一步之後掃整個狀態。被擋下（ActionBlocked）的略過，但狀態要逐位元組不變。
// 也一併檢查提交的不變式（dev/invariants.md 第 2 條：變更套用之後等於實際的狀態）。

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { GameState, Report } from '../../src'
import { ActionBlocked } from '../../src'
import { airEpisode, fund, withdraw } from '../../src/features/channel'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { go, latestJob } from '../../src/features/fixer'
import { readLive, slotEnd, slotStart } from '../../src/features/live'
import { cut, deal, dealTargets, forge, readMedia, sell, upload } from '../../src/features/media'
import { readWar } from '../../src/features/opinion'
import { post } from '../../src/features/social'
import { OPINION_SETUPS, observed, opinionPlay, opinionSetupOf, passTime, playStage, standAt } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 300_000 })

/** 整個狀態的範圍檢查：回傳問題（空就是都對） */
function rangeProblems(g: Game): string[] {
  const p: string[] = []
  const s: GameState = g.state
  for (const def of g.k.meters.list()) {
    const keys = s.meters[def.kind] ?? {}
    for (const [key, v] of Object.entries(keys)) {
      if (!Number.isSafeInteger(v)) p.push(`量表 ${def.kind}[${key}] = ${v} 不是安全整數`)
      if (v < def.min) p.push(`量表 ${def.kind}[${key}] = ${v} 低於下限 ${def.min}`)
      if (v > def.max) p.push(`量表 ${def.kind}[${key}] = ${v} 高於上限 ${def.max}`)
    }
  }
  for (const k of ['cred', 'cash'] as const) if (!Number.isSafeInteger(s.money[k]) || s.money[k] < 0) p.push(`錢 ${k} = ${s.money[k]}`)
  for (const st of s.inventory) if (!Number.isSafeInteger(st.qty) || st.qty <= 0) p.push(`背包的 ${st.id} 數量 ${st.qty}`)
  const m = readMedia(s)
  for (const f of [...Object.values(m.footage), ...Object.values(m.clips)]) if (!Number.isInteger(f.uses) || f.uses < 0 || f.uses > 3) p.push(`素材 ${f.id} 的次數 ${f.uses}`)
  const ch = s.ext.channel as { budget?: { own: { cred: number; cash: number }; pools: Record<string, { cred: number; quota: number }> } } | undefined
  if (ch?.budget) {
    const b = ch.budget
    for (const [name, n] of [['own.cred', b.own.cred], ['own.cash', b.own.cash], ...Object.entries(b.pools).flatMap(([id, pl]) => [[`${id}.cred`, pl.cred], [`${id}.quota`, pl.quota]] as Array<[string, number]>)] as Array<[string, number]>) {
      if (!Number.isSafeInteger(n) || n < 0) p.push(`預算 ${name} = ${n}`)
    }
  }
  const live = readLive(s).session
  if (live && live.mode === 'slot' && (live.heat < 0 || live.heat > 12)) p.push(`時段直播的熱度 ${live.heat}（0～12）`)
  if (live && live.heat < 0) p.push(`直播的熱度 ${live.heat} 是負的`)
  const w = readWar(s)
  if (w) {
    for (const who of ['you', 'foe'] as const) if (w.voice[who] < 0 || w.voice[who] > 10) p.push(`聲量 ${who} = ${w.voice[who]}`)
    if (w.wind < -5 || w.wind > 5) p.push(`風向 ${w.wind}`)
  }
  return p
}

type Kind = 'post' | 'upload' | 'episode' | 'cut' | 'forge' | 'sell' | 'deal' | 'fund' | 'withdraw' | 'slot' | 'war' | 'wait'
const KINDS: Kind[] = ['post', 'upload', 'episode', 'cut', 'forge', 'sell', 'deal', 'fund', 'withdraw', 'slot', 'war', 'wait']
interface Step { kind: Kind; a: number; b: number; c: number }
const stepArb: fc.Arbitrary<Step> = fc.record({ kind: fc.constantFrom(...KINDS, 'war', 'slot', 'episode', 'post'), a: fc.nat(1000), b: fc.nat(1000), c: fc.nat(1000) })
const pick = <T,>(xs: readonly T[], n: number): T => xs[n % xs.length]!

async function play(seed: number, steps: Step[]): Promise<{ problems: string[]; done: Record<string, number> }> {
  const t = OPINION_SETUPS.basic({ seed })
  const g = t.game
  standAt(g, 'tw_tower', 'F1')
  const problems: string[] = []
  const done: Record<string, number> = {}
  const { violations } = await observed(g, () => {
    for (const [n, s] of steps.entries()) {
      if (problems.length > 0) break
      const m = readMedia(g.state)
      const refs = [...Object.keys(m.footage), ...Object.keys(m.clips)]
      const footage = Object.keys(m.footage)
      const ref = pick(refs, s.a)
      const snap = JSON.stringify(g.state)
      const tag = `#${n} ${s.kind}`
      try {
        switch (s.kind) {
          case 'post': g.commit(post(g.k, g.state, ref)); break
          case 'upload': g.commit(upload(g.k, g.state, { ref, ...(s.b % 3 === 0 ? { anon: true } : {}) })); break
          case 'episode': g.commit(airEpisode(g.k, g.state, { show: 'talk', materials: [ref] })); break
          case 'cut': g.commit(cut(g.k, g.state, { parts: [pick(footage, s.a)], angle: pick(['documentary', 'hero', 'expose', 'sensational', 'fun'], s.b) })); break
          case 'forge': g.commit(forge(g.k, g.state, { type: s.b % 2 === 0 ? 'scandal' : 'crime', faction: 'f_gang' })); break
          case 'sell': g.commit(sell(g.k, g.state, ref)); break
          case 'deal': {
            const withTarget = refs.filter((r) => dealTargets(g.k, g.state, r).length > 0)
            const dref = withTarget.length > 0 ? pick(withTarget, s.a) : ref
            g.commit(deal(g.k, g.state, { ref: dref, target: dealTargets(g.k, g.state, dref)[0]?.id ?? 'nobody', take: s.b % 2 === 0 ? 'cash' : 'favor' }))
            break
          }
          case 'fund': g.commit(fund(g.k, g.state, { purse: s.b % 2 === 0 ? 'cred' : 'cash', amount: 1 + (s.c % 3000) })); break
          case 'withdraw': g.commit(withdraw(g.k, g.state, { pool: 'own', amount: 1 + (s.c % 3000), purse: s.b % 2 === 0 ? 'cred' : 'cash' })); break
          case 'slot': {
            if (readLive(g.state).session) g.commit(slotEnd(g.k, g.state))
            else g.commit(slotStart(g.k, g.state, { kind: pick(['chat', 'talent'], s.b), hours: 1 + (s.c % 3), plan: { direction: pick(['steady', 'bold', 'niche'], s.a) } }))
            break
          }
          case 'war': {
            const hard = s.b % 2 === 0
            const setup = { ...opinionSetupOf(g, hard), bring: refs.length > 0 && s.c % 2 === 0 ? [ref] : [] }
            g.launch('opinion', setup, { by: 'shell' })
            const r = opinionPlay(g, { bribe: s.a % 2 === 0 ? 'accept' : 'refuse', lost: 'accept' })
            done[`war:${r.stop}`] = (done[`war:${r.stop}`] ?? 0) + 1
            break
          }
          case 'wait': passTime(g, 60 * (1 + (s.a % 120))); break
        }
        done[s.kind] = (done[s.kind] ?? 0) + 1
      } catch (e) {
        if (!(e instanceof ActionBlocked) && !(e instanceof Error && /^opinionPlay|launch|不成立|擋/.test(e.message))) { problems.push(`${tag} 丟了 ${(e as Error).name}：${(e as Error).message}`); break }
        if (e instanceof ActionBlocked && JSON.stringify(g.state) !== snap) problems.push(`${tag} 被擋下，狀態卻變了`)
        done[`blocked:${s.kind}`] = (done[`blocked:${s.kind}`] ?? 0) + 1
        continue
      }
      problems.push(...rangeProblems(g).map((x) => `${tag} 之後：${x}`))
    }
  })
  problems.push(...violations)
  return { problems, done }
}

describe('邊界：M5 全部功能混在一起隨機玩——所有的範圍一直成立', () => {
  it('性質：隨機的發文、上架、開一集、剪、偽造、賣斷、談判、補貼、拿錢、時段直播、輿論戰（帶料、收買、打完）、過時間——每一步之後，量表在範圍內、錢與預算不為負、素材次數 0～3、直播熱度 0～12、聲量與風向在範圍內；提交的不變式成立', async () => {
    const total: Record<string, number> = {}
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 999 }), fc.array(stepArb, { minLength: 4, maxLength: 24 }), async (seed, steps) => {
      const r = await play(seed, steps)
      for (const [k, v] of Object.entries(r.done)) total[k] = (total[k] ?? 0) + v
      expect(r.problems).toEqual([])
    }), { numRuns: 20 })
    if (process.env.COVER_DEBUG) console.log(JSON.stringify(total))
    for (const k of ['post', 'war', 'slot', 'wait']) expect(total[k] ?? 0, `${k} 一次都沒成立過`).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------------------------
// 輿論委託：三條回去的路（重來、回到階段開始、接受）隨機走很多輪

describe('邊界：輿論委託打輸之後的三選一，隨機重複走（重來、回到階段開始、接受）', () => {
  it('性質：打輸的那一件，反覆隨機選「重來／回到階段開始／接受」直到收場——每一步之後範圍成立、提交的不變式成立；「接受」最多處理一次（接受之後委託不在手上）、委託結算最多一次', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 500 }), fc.array(fc.constantFrom('retry', 'back', 'accept', 'retry', 'back'), { minLength: 1, maxLength: 6 }), async (seed, choices) => {
      const t = OPINION_SETUPS.commission({ lose: true, seed })
      const g = t.game
      const reports: Report[] = []
      const { violations } = await observed(g, async () => {
        const job = latestJob(g.state)!
        g.commit(go(g.k, g.state, job.id))
        g.commit(chooseFace(g.k, g.state, 'opinion'))
        g.commit(chooseBranch(g.k, g.state, 'assault'))
        expect(opinionPlay(g).stop).toBe('done')
        await playStage(g)
        let guard = 0
        for (const c of choices) {
          if (!readRun(g.state) || guard++ > 8) break
          const run = readRun(g.state)!
          if (readWar(g.state) === null) {
            try { g.commit(chooseFace(g.k, g.state, 'opinion')) } catch (e) { if (!(e instanceof ActionBlocked)) throw e }
            try { g.commit(chooseBranch(g.k, g.state, 'assault')) } catch (e) { if (!(e instanceof ActionBlocked)) throw e }
          }
          if (readWar(g.state) === null) break
          const r = opinionPlay(g, { bribe: 'refuse', lost: c as 'retry' | 'back' | 'accept' })
          reports.push(...r.reports)
          const problems = rangeProblems(g)
          expect(problems, `選 ${c}（階段 ${run.stage}）之後`).toEqual([])
        }
      })
      expect(violations).toEqual([])
      expect(reports.filter((r) => r.action === 'opinion.accept').length, '接受最多處理一次').toBeLessThanOrEqual(1)
      expect(reports.filter((r) => r.action === 'commission.finish').length, '委託結算最多一次').toBeLessThanOrEqual(1)
    }), { numRuns: 8 })
  })
})
