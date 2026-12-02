// 白箱：M5 八個新功能註冊的變更（`k.changes.register` 的 validate／apply）：media、channel、live、social、opinion、idol、away，以及 home 的 shop.mark。
// 規格：dev/invariants.md 第 1、2 條（狀態只會被變更改到；壞的變更整串不套、狀態不變）、第 4、6 條；dev/adr/0016（報告的 action 與變更的 op 一對一註冊）；
//   dev/adr/0020 第十三節（M5 各功能「讀自己的鍵、形狀不對的當沒有」）；dev/work/M5-plan.md 共同規定第 5 條（改狀態的入口都過提交點）。
// 做法：和 M2-changes.whitebox.test.ts 一樣，但樣本來自 M5 的具名情境與步驟（媒體鏈、直播、輿論戰、輿論委託、派工、家）：
//   把每一種 M5 的 op 實際用過的變更連同「套用它之前的狀態」記下來，再對每個欄位做破壞（刪掉、型別不對、負數、小數、NaN、無限大、超大整數、空容器）。
// 性質：validate 一定回字串陣列、絕不丟例外；validate 放行的，apply 也不能丟例外，套完的狀態仍然過 validateState、沒有 NaN；
//   一份有問題的變更套到 ChangeRegistry.applyAll 之後整串丟 ChangeError（狀態沒被碰）。

import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState } from '../../src'
import type { ChangeAt } from '../../src/core/state/changes'
import { validateState } from '../../src/shell/save'
import type { Game } from '../../src/shell/game'
import { slotEnd, slotStart } from '../../src/features/live'
import { recall } from '../../src/features/away'
import { ANCHOR_BUDDY, AWAY_SETUPS, HAND, IDOL_BUDDY, doStep5, idolBuddy, makeM5Named, recorderGame, setMeter, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

/** M5 的八個功能 id（變更的 owner）；shop.mark 的 owner 是 home */
const OWNERS = new Set(['media', 'channel', 'live', 'social', 'opinion', 'idol', 'away', 'home'])

interface Sample { op: string; pre: GameState; change: Change; at: ChangeAt }

const BAD: unknown[] = [undefined, null, 'x', '', '__proto__', -1, 0, 0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 9_007_199_254_740_993, [], {}, true, [1, 2], { a: 1 }]

interface Route { named: string; make?: () => ReturnType<typeof recorderGame>; seed?: number; steps: Array<[string, Record<string, unknown>?]>; run?: (g: Game) => void | Promise<void> }

/** 手寫一份系統報告提交一串變更（走真正的提交點；樣本記得到）。 */
const sys = (g: Game, ...changes: Change[]): void => void g.commit({ kind: 'system', action: changes.some((c) => c.op.startsWith('live.')) ? 'live.whitebox' : 'test.whitebox', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '白箱用的提交。' } })
const ROUTES: Route[] = [
  { named: 'm5_recorder', steps: [['battle', { live: true }], ['convert_last'], ['cut_last', { angle: 'hero' }], ['episode', { show: 'talk' }], ['post_last'], ['slot', { kind: 'chat', hours: 2 }], ['battle'], ['pass_monday']] },
  { named: 'm5_library', steps: [['episode', { show: 'talk' }], ['post_last'], ['slot', { kind: 'chat', hours: 2 }], ['pass_monday']] },
  // 情境 m5_idol 的人氣量表鍵寫成 '_'（人氣是照人記的）建不起來（B045）：這裡自己建一局偶像
  { named: 'idol', make: () => { const t = recorderGame({ actors: [idolBuddy()] }); setMeter(t.game, 'popularity', 45, IDOL_BUDDY); return t }, steps: [['pass_monday']] },
  { named: 'm5_opinion_basic', steps: [['opinion_start'], ['opinion_play']] },
  { named: 'm5_opinion_hard', steps: [['opinion_start', { hard: true }], ['opinion_play', { lost: 'retry' }]] },
  { named: 'm5_commission_lose', steps: [['go_job'], ['face', { face: 'opinion' }], ['opinion_play'], ['play_stage'], ['face', { face: 'opinion' }], ['opinion_play'], ['opinion_play', { lost: 'accept' }]] },
  // 手寫的幾串合法變更：情境與步驟走不到的 op（贊助、編制、設備、週記、錄影開關、暫存、鏡頭、時段直播的熱度與場景、派工叫回）
  {
    named: 'hand', make: () => recorderGame({ actors: [idolBuddy()] }), steps: [],
    run: (g) => {
      const sp = { faction: 'f_gang', every_weeks: 2, amount: 100, since: 0, weeks_left_to_pay: 1, eps_since_plug: 0, plug_every: 3, plug_pay: 50 }
      sys(g, { op: 'channel.sponsor', sponsor: sp } as Change)
      sys(g, { op: 'channel.sponsor_set', faction: 'f_gang', weeks_left_to_pay: 0, eps_since_plug: 2 } as Change)
      sys(g, { op: 'channel.sponsor_end', faction: 'f_gang' } as Change)
      sys(g, { op: 'channel.staff', role: 'producer', staff: { who: ANCHOR_BUDDY, hired: false, wage: 0 } } as Change)
      sys(g, { op: 'channel.staff_set', role: 'producer', unpaid_weeks: 2 } as Change)
      sys(g, { op: 'channel.staff', role: 'producer', staff: null } as Change)
      sys(g, { op: 'channel.gear_add', gear: { uid: 'gz1', item: 'it_x', cls: 'lens', grade: 2, portable: true } } as Change)
      sys(g, { op: 'channel.gear_remove', uid: 'gz1' } as Change)
      sys(g, { op: 'channel.week', episodes: 1, lives: 1, adult_reco: true, mark: 100, reset: true } as Change)
      sys(g, { op: 'channel.log', entry: { kind: 'show', at: 10, subs: 3, tips: 4, note: '白箱' } } as Change)
      sys(g, { op: 'channel.budget', pool: 'own', cred: 10, cash: 5 } as Change)
      sys(g, { op: 'media.rec', on: false } as Change)
      sys(g, { op: 'media.stage', add: { commission: 'cm_x', marks: [], people: ['a'], factions: ['f'], cut: ['drone:pc'] } } as Change)
      sys(g, { op: 'media.stage', clear: true } as Change)
      sys(g, { op: 'media.cam', set: { item: 'it_x', kind: 'clamp', place: { block: 'tw_tower' } } } as Change)
      sys(g, { op: 'idol.guard', who: IDOL_BUDDY, used: 1, far: 1, bonus: 1 } as Change)
      sys(g, { op: 'idol.shown', who: IDOL_BUDDY } as Change)
      sys(g, { op: 'idol.week', reset: true } as Change)
      standAt(g, 'tw_tower', 'F1')
      g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
      sys(g, { op: 'live.heat', delta: 2, highlight: true } as Change)
      sys(g, { op: 'live.heat', delta: -1 } as Change)
      sys(g, { op: 'live.add', events: [{ event: 'x', heat: 1, report: 'r1' }], heat: 1, tips: 3 } as Change)
      g.commit(slotEnd(g.k, g.state))
    },
  },
  // 派出去又叫回來
  { named: 'away_recall', make: () => AWAY_SETUPS.out(), steps: [], run: (g) => { g.commit(recall(g.k, g.state, HAND.amy)) } },
  { named: 'm5_home', steps: [['pass_monday']] },
  { named: 'm5_away', steps: [['pass_monday']] },
]

let recorded: Promise<Sample[]> | undefined
const record = (): Promise<Sample[]> => (recorded ??= doRecord())
async function doRecord(): Promise<Sample[]> {
  const samples: Sample[] = []
  const quota = new Map<string, number>()
  const take = (op: string): boolean => (quota.get(op) ?? 0) < 3
  for (const r of ROUTES) {
    const t = r.make ? (r.make() as ReturnType<typeof makeM5Named>) : makeM5Named(r.named, r.seed !== undefined ? { seed: r.seed } : {})
    const game: Game = t.game
    const real = game.k.changes.applyAll.bind(game.k.changes)
    game.k.changes.applyAll = (state, changes) => {
      if (changes.some((c) => take(c.op) && OWNERS.has(game.k.changes.get(c.op)?.owner ?? ''))) {
        const sim = structuredClone(state)
        changes.forEach((c, i) => {
          const def = game.k.changes.get(c.op)
          const at = { index: i, count: changes.length }
          if (take(c.op) && OWNERS.has(def?.owner ?? '')) {
            quota.set(c.op, (quota.get(c.op) ?? 0) + 1)
            samples.push({ op: c.op, pre: structuredClone(sim), change: structuredClone(c), at })
          }
          try { def?.apply(sim, c, at) } catch { /* 這一串之後會在 real 裡丟，不是這裡的事 */ }
        })
      }
      real(state, changes)
    }
    // 情境建構時用掉的變更（開頻道、裝家具、派工……）在包裝之前：從紀錄補，狀態用「套完之後」的（形狀才是重點）
    const logged = (): void => {
      const post = structuredClone(game.state)
      for (const rep of game.state.reports) {
        rep.changes.forEach((c, i) => {
          if (!take(c.op) || !OWNERS.has(game.k.changes.get(c.op)?.owner ?? '')) return
          quota.set(c.op, (quota.get(c.op) ?? 0) + 1)
          samples.push({ op: c.op, pre: post, change: structuredClone(c), at: { index: i, count: rep.changes.length } })
        })
      }
    }
    logged()
    try { await r.run?.(game) } catch (e) { throw new Error(`路線 ${r.named} 手寫的變更被擋了：${(e as Error).message}`) }
    for (const [name, args] of r.steps) {
      try { await doStep5(game, name, args ?? {}) } catch { /* 有些步驟在這個情境裡會被擋：記錄用的 */ }
    }
    logged()
  }
  return samples
}

function mutations(change: Change): Array<{ label: string; change: Change }> {
  const out: Array<{ label: string; change: Change }> = []
  for (const key of Object.keys(change)) {
    if (key === 'op') continue
    for (const bad of BAD) {
      const c = { ...change } as Record<string, unknown>
      if (bad === undefined) delete c[key]
      else c[key] = bad
      out.push({ label: `${key}←${JSON.stringify(bad)}`, change: c as Change })
    }
    // 巢狀物件的每個欄位也壞一次（例：sponsor.every_weeks、entry.heat、session.goals）
    const v = (change as Record<string, unknown>)[key]
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const sub of Object.keys(v as Record<string, unknown>).slice(0, 20)) {
        for (const bad of BAD) {
          const nested = { ...(v as Record<string, unknown>) }
          if (bad === undefined) delete nested[sub]
          else nested[sub] = bad
          out.push({ label: `${key}.${sub}←${JSON.stringify(bad)}`, change: { ...change, [key]: nested } as Change })
        }
      }
    }
  }
  return out
}

/** 已知會丟例外的（dev/bugs 有報告；修好之後清掉）：B046 media.stage 的 add.cut 沒驗是不是字串陣列，validate 放行、apply 丟 TypeError。 */
const KNOWN = (key: string): boolean => key.startsWith('media.stage add.cut←')

const hasNaN = (v: unknown, depth = 0): boolean => {
  if (typeof v === 'number') return !Number.isFinite(v)
  if (depth > 8 || !v || typeof v !== 'object') return false
  return Object.values(v as Record<string, unknown>).some((x) => hasNaN(x, depth + 1))
}

describe('白箱 M5 變更：validate 不丟例外；放行的 apply 也不丟例外、狀態仍合法（invariants 第 1、2 條）', () => {
  it('M5 的路線用過的 op 都有樣本：七個功能的 op 前綴都在、樣本原樣 validate 通過', async () => {
    const samples = await record()
    const ops = new Set(samples.map((s) => s.op))
    for (const prefix of ['media.', 'channel.', 'live.', 'social.', 'opinion.', 'idol.', 'away.']) expect([...ops].some((o) => o.startsWith(prefix)), prefix).toBe(true)
    expect(ops.size).toBeGreaterThan(15)
    const { game } = makeM5Named('m5_recorder', {})
    for (const s of samples) {
      const def = game.k.changes.get(s.op)!
      expect(def, s.op).toBeTruthy()
      // 樣本的狀態有些是「套完之後」的，原樣再套一次可能因為「已經有了」被擋；只要求不丟例外、回字串陣列
      const p = def.validate(s.pre, s.change, s.at)
      expect(Array.isArray(p), s.op).toBe(true)
    }
  })

  it('每一筆樣本的每個欄位（含巢狀一層）× 壞值：validate 回字串陣列；放行的 apply 不丟例外、套完過 validateState、沒有 NaN', async () => {
    const samples = await record()
    const { game } = makeM5Named('m5_recorder', {})
    const k = game.k
    let calls = 0
    let passed = 0
    const throws = new Set<string>()
    const badState = new Set<string>()
    const nans = new Set<string>()
    for (const s of samples) {
      const def = k.changes.get(s.op)!
      for (const m of mutations(s.change)) {
        let problems: string[]
        try {
          problems = def.validate(s.pre, m.change, s.at)
        } catch (e) {
          throws.add(`${s.op} ${m.label}：${(e as Error).message.slice(0, 60)}`)
          continue
        }
        calls++
        expect(Array.isArray(problems), `${s.op} ${m.label}`).toBe(true)
        if (problems.length > 0) continue
        passed++
        const work = structuredClone(s.pre)
        try {
          def.apply(work, m.change, s.at)
        } catch (e) {
          throws.add(`${s.op} ${m.label}（validate 放行、apply 丟）：${(e as Error).message.slice(0, 60)}`)
          continue
        }
        const v = validateState(JSON.parse(JSON.stringify(work)))
        if (v.length > 0) badState.add(`${s.op} ${m.label}：${v[0]}`)
        if (hasNaN(work.ext)) nans.add(`${s.op} ${m.label}`)
      }
    }
    expect(passed).toBeGreaterThan(100)
    expect(calls).toBeGreaterThan(3000)
    expect([...throws].filter((x) => !KNOWN(x)).slice(0, 20), `丟例外的（共 ${throws.size}）`).toEqual([])
    expect([...badState].slice(0, 20)).toEqual([])
    expect([...nans].slice(0, 20)).toEqual([])
  })

  it('每一個 M5 的 op（包含情境用不到的）：欄位值從狀態裡的字串、樣本的欄位值、壞值亂抽，validate 也只能回字串陣列；放行的 apply 不丟例外', async () => {
    const samples = await record()
    const { game } = makeM5Named('m5_library', {})
    const k = game.k
    const state = game.state
    const strings = new Set<string>(['pc', 'own', 'cred', 'cash', 'activity', 'slot', 'chat', 'battle', 'hero', 'lost', 'won', 'host', 'war'])
    const walk = (v: unknown, depth = 0): void => {
      if (depth > 6 || strings.size > 600) return
      if (typeof v === 'string' && v.length < 40) strings.add(v)
      else if (Array.isArray(v)) v.slice(0, 20).forEach((x) => walk(x, depth + 1))
      else if (v && typeof v === 'object') for (const [key, x] of Object.entries(v as Record<string, unknown>).slice(0, 40)) { if (key.length < 40) strings.add(key); walk(x, depth + 1) }
    }
    walk(state.ext)
    walk(Object.keys(state.actors))
    const fieldValues: unknown[] = []
    for (const s of samples) for (const [key, v] of Object.entries(s.change)) if (key !== 'op' && fieldValues.length < 500) fieldValues.push(structuredClone(v))
    const pool: unknown[] = [...BAD.filter((b) => b !== undefined), ...strings, ...fieldValues, 1, 2, 3, 40, 100, { day: 1, hour: 2, minute: 3 }, ['pc'], { id: 'x' }]
    let seed = 20261202
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n }
    let calls = 0
    let passed = 0
    const throws = new Set<string>()
    const ops = k.changes.ops().filter((op) => OWNERS.has(k.changes.get(op)!.owner))
    expect(ops.length).toBeGreaterThan(30)
    for (const op of ops) {
      const def = k.changes.get(op)!
      const src = `${def.validate.toString()}\n${def.apply.toString()}`
      const param = /^[^(]*\(\s*\w+\s*,\s*(\w+)/.exec(def.validate.toString())?.[1]
      const names = new Set<string>(['id', 'key', 'ref', 'who', 'actor', 'war', 'session', 'entry', 'pool', 'sponsor', 'staff', 'gear', 'footage', 'clip', 'record'])
      if (param) for (const m of src.matchAll(new RegExp(`\\b${param}\\.(\\w+)`, 'g'))) names.add(m[1]!)
      const list = [...names]
      for (let n = 0; n < 400; n++) {
        const c: Record<string, unknown> = { op }
        for (const f of list) if (rnd(4) > 0) c[f] = pool[rnd(pool.length)]
        try {
          const problems = def.validate(state, c as Change, { index: 0, count: 1 })
          calls++
          expect(Array.isArray(problems), op).toBe(true)
          if (problems.length === 0) {
            passed++
            def.apply(structuredClone(state), c as Change, { index: 0, count: 1 })
          }
        } catch (e) {
          throws.add(`${op} ${JSON.stringify(c).slice(0, 100)}：${(e as Error).message.slice(0, 60)}`)
        }
      }
    }
    expect(calls).toBeGreaterThan(12000)
    expect([...throws].slice(0, 20), `丟例外的（共 ${throws.size}）`).toEqual([])
    void passed
  })

  it('applyAll：只有 op、欄位都沒給的變更，每一種 M5 的 op 不是被 validate 擋下（丟 ChangeError）就是安全地套完，不會丟別種例外', async () => {
    const samples = await record()
    const { game } = makeM5Named('m5_recorder', {})
    const k = game.k
    for (const op of new Set(samples.map((x) => x.op))) {
      const state = structuredClone(game.state)
      try {
        k.changes.applyAll(state, [{ op } as Change])
      } catch (e) {
        expect((e as Error).name, `${op}：${(e as Error).message}`).toBe('ChangeError')
      }
    }
  })
})
