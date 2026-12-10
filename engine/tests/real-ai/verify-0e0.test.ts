// 0s 重驗 0e0（dev/work/0e0-suggested-kit-deck-slots.md 第六節）：照建議配置建角，有甲板的出身開局時構裝已經裝在槽裡；
// 沒甲板的帶潛借兩把武器構裝；破損時可以 net_swap；破損的句子沒有兩層括號。
// 1. 七個出身照建議配置（flow.draftFor）建角：ext.deck.slots 與 deckView 的槽；
// 2. 玩家自己加選的構裝（蜂巢多帶 cs_net_cable_1）：在背包、不在槽裡；
// 3. 第一週 ④ 下去打 → ④a 開戰（有甲板的四個出身照建議配置；沒甲板的三個出身有橋、沒甲板，走帶潛）：開戰那一則有沒有「帶你潛」、
//    主角單位的構裝、第一個輪到主角的回合 net_attack 可不可以用、破損的句子、換武器次數（player.ts 的 fightOutSafe 破損時先 net_swap）、結果。
// 繞過（同 verify-0dn）：任務線寫成進行中、直接 launch 任務點（test.verify_quest）。
// VER_DRY=1：AI 關掉（戰鬥是規則，不受 AI 影響；拿來多跑種子）。VER_SEEDS：每個出身幾個種子（預設 AI 1、DRY 5）。
// 輸出 dev/reports/0s-verify/0e0-auto.md（DRY：0e0-dry.md）；帳本 dev/reports/0s-runs/verify-0e0.md。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { buildCreationReport } from '../../src/features/creation'
import { QUEST_ACTIVITY, actNode, leaveNode, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { deckView } from '../../src/features/deck/view'
import { toMinutes } from '../../src/core'
import { HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player, fightOutSafe } from './player'

const DRY = process.env.VER_DRY === '1'
const SEEDS = Number(process.env.VER_SEEDS ?? (DRY ? 5 : 1))
const OUT = '../dev/reports/0s-verify/'
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const DECKED = new Set(['hive', 'oldport', 'sakura', 'under'])
const BRIDGE = 'cyb_hive_generic_100'
const DECK = 'cyb_starter_deck_100'
const short = (s: string, n = 150) => s.replace(/\s+/g, ' ').slice(0, n)
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

function forceNode(g: Game, quest: string, node: string): string | null {
  const store = readStore(g.state)
  if (!store.active[quest]) {
    store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
  }
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}
const leave = (g: Game) => { if (windowView(g.k, g.state)?.can_leave) { try { g.commit(leaveNode(g.k, g.state)) } catch { /* */ } } }

describe.skipIf(!HAS_KEY && !DRY)('0s 重驗 0e0', () => {
  it('建議配置的構裝裝進槽、帶潛、換武器', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const verdicts: string[] = []
    const mk = () => realGame(ledger, { ai: DRY ? { ai: false } : { ai: true, combat_text: true, sceneAi: 'closing' } })
    const v = (n: string, ok: boolean, why: string) => { verdicts.push(`- ${n}：${ok ? '✔' : '✘'} ${why}`) }
    const pcExt = (g: Game) => g.state.actors[g.state.pc!]?.ext as Record<string, unknown>
    const slotsOf = (g: Game) => ((pcExt(g).deck as { slots?: string[] } | undefined)?.slots ?? [])
    const suggested = (g: Game, origin: string) => ((g.k.content.get('origin', origin) as { suggested?: { gear?: Array<{ id: string }> } }).suggested?.gear ?? []).map((x) => x.id).filter((id) => id.startsWith('cs_'))

    // ===== 1、2：建角之後的槽 =====
    out.push('## 1、2、4. 照建議配置建角之後的槽', '')
    const cases: Array<[string, string[]]> = [...ORIGINS.map((o) => [o, []] as [string, string[]]), ['hive', ['cs_net_cable_1']]]
    for (const [i, [origin, extra]] of cases.entries()) {
      const g = mk()
      const d = draftFor(g, origin) as unknown as { gear?: Array<{ id: string; qty?: number }> }
      if (extra.length) d.gear = [...(d.gear ?? []), ...extra.map((id) => ({ id }))]
      g.newGame({ seed: 20261900 + i, setup: (state, k) => buildCreationReport(k, state, d as never) })
      await g.textsIdle()
      const slots = slotsOf(g)
      let view = ''
      let cands: string[] = []
      try { const dv = deckView(g.k, g.state, g.state.pc!); view = `甲板 ${dv.deck.has ? `${dv.deck.name}（${dv.deck.slotsTotal} 槽）` : '沒有'}；畫面的槽 ${dv.cells.map((c) => c.piece ? c.piece.name : c.continued ? '（接續）' : '空').join('｜') || '（沒有槽）'}`; cands = dv.candidates.map((c) => c.item) } catch (e) { view = `deckView 出錯：${(e as Error).message}` }
      const exp = DECKED.has(origin) ? suggested(g, origin) : []
      const tag = `${origin}${extra.length ? `＋加選 ${extra.join('、')}` : ''}`
      out.push(`- ${tag}：ext.deck.slots ${JSON.stringify(slots)}；建議的構裝 ${JSON.stringify(suggested(g, origin))}；${view}；背包裡可裝的 ${cands.join('、') || '（沒有）'}`)
      const sameOrder = JSON.stringify(slots) === JSON.stringify(exp)
      if (extra.length) v(`3（${tag}）`, sameOrder && extra.every((x) => !slots.includes(x) && cands.includes(x)), `加選的不在槽、在背包；建議的照順序在槽：${sameOrder}`)
      else if (DECKED.has(origin)) v(`1（${origin}）`, sameOrder && exp.length >= 2, `槽 ${slots.join('、')}（期望 ${exp.join('、')}）`)
      else v(`4（${origin}）`, slots.length === 0, `沒有甲板的出身槽是空的：${JSON.stringify(slots)}`)
    }
    out.push('')

    // ===== 3：第一週 ④a =====
    out.push('## 1、2、6. 第一週 ④ 下去打 → ④a 開戰', '')
    const stat: Record<string, { first: number; n: number; escort: number; noEscort: number; swaps: number; broken: number; win: number; lose: number; stuck: number; other: number; doubleBracket: number }> = {}
    const brokenMsgs = new Set<string>()
    const ONLY = (process.env.VER_ORIGINS ?? '').split(',').filter(Boolean)
    for (const origin of ORIGINS.filter((o) => !ONLY.length || ONLY.includes(o))) {
      const s = (stat[origin] = { first: 0, n: 0, escort: 0, noEscort: 0, swaps: 0, broken: 0, win: 0, lose: 0, stuck: 0, other: 0, doubleBracket: 0 })
      for (let k = 0; k < SEEDS; k++) {
        const g = mk()
        const P = new Player(g, ledger)
        const d = draftFor(g, origin) as unknown as Record<string, unknown>
        if (!DECKED.has(origin)) { d.bridge = BRIDGE; if (Array.isArray(d.gear)) d.gear = (d.gear as Array<{ id: string }>).filter((x) => x.id !== DECK) }
        g.newGame({ seed: 20261950 + k * 13 + ORIGINS.indexOf(origin), setup: (state, kk) => buildCreationReport(kk, state, d as never) })
        await g.textsIdle()
        applyContentOff(g.state as never)
        await P.leaveHome(false)
        const line: string[] = [`${origin}#${k}`]
        const e = forceNode(g, 'org_week1', '4')
        const opts = windowView(g.k, g.state)?.options ?? []
        if (e || !opts.some((x) => x.label === '下去打' && !x.locked)) { out.push(`- ${line[0]}：④ 開不了或沒有「下去打」（${e ?? opts.map((x) => `${x.label}${x.locked ? '［灰］' : ''}`).join('、')}）`); continue }
        await P.narrate(() => actNode(g.k, g.state, '下去打'), `${origin} ④ 下去打`)
        leave(g)
        await P.clear()
        const e2 = forceNode(g, 'org_week1', '4a')
        const w = windowView(g.k, g.state)
        if (e2 || !w?.action || w.action.locked) { out.push(`- ${line[0]}：④a 開不了（${e2 ?? w?.action?.locked ?? '沒有動作'}）`); continue }
        const n0 = g.state.reports.length
        try { await P.narrate(() => actNode(g.k, g.state), `${origin} ④a 開戰`) } catch (err) { out.push(`- ${line[0]}：開戰出錯 ${(err as Error).message}`) }
        const startText = g.state.reports.slice(n0).map((r) => `${r.outcome?.summary ?? ''} ${proseOf(r)}`).join(' ')
        // 引擎寫的那一句只看 summary（正文是 AI 寫的，可能自己寫出「帶你潛」，另外記）
        const sumText = g.state.reports.slice(n0).map((r) => r.outcome?.summary ?? '').join(' ')
        const escort = /帶你潛，借來的/.test(sumText)
        const proseHit = g.state.reports.slice(n0).map((r) => proseOf(r)).join(' ').match(/.{0,40}帶你潛.{0,30}/)?.[0]
        if (!g.battle) { out.push(`- ${line[0]}：沒有開戰；${short(startText, 200)}`); continue }
        s.n++
        if (escort) s.escort++; else s.noEscort++
        const pcu = Object.values(g.battle.units as Record<string, { actor?: string; ext?: Record<string, unknown> }>).find((u) => u.actor === g.state.pc)
        const cons = ((pcu?.ext?.deck as { constructs?: Array<{ id: string; class?: string }> } | undefined)?.constructs ?? []).map((c) => `${c.id}(${c.class})`)
        // 量測：包住 battleOptions，記第一個輪到主角的回合與破損的句子
        const orig = g.battleOptions.bind(g)
        let first: string | null = null
        let sawBroken = false
        let lastWhy = ''
        ;(g as unknown as { battleOptions: () => ReturnType<Game['battleOptions']> }).battleOptions = () => {
          const o = orig()
          if (o && o.waiting === 'player' && o.current && (g.battle?.units as Record<string, { actor?: string }>)[o.current]?.actor === g.state.pc) {
            const atk = o.actions.find((a) => a.id === 'net_attack')
            if (first === null) first = atk ? (atk.ok ? 'ok' : `灰：${atk.blocks.join('')}`) : '（沒有 net_attack）'
            for (const a of o.actions) for (const b of a.blocks) if (/破損/.test(b)) { sawBroken = true; brokenMsgs.add(`${a.id}：${b}`) }
            const sw = o.actions.find((a) => a.id === 'net_swap')
            if (atk && !atk.ok) lastWhy = `net_attack 灰：${atk.blocks.join('')}；net_swap ${sw ? (sw.ok ? '可用' : `灰：${sw.blocks.join('')}`) : '（沒有）'}；net_melee ${(() => { const m = o.actions.find((a) => a.id === 'net_melee'); return m ? (m.ok ? '可用' : `灰：${m.blocks.join('')}`) : '（沒有）' })()}`
          }
          return o
        }
        const f = await fightOutSafe(g)
        await g.textsIdle()
        await P.clear()
        if (first === 'ok') s.first++
        if (sawBroken) s.broken++
        s.swaps += f?.swaps ?? 0
        if (f?.stuck) s.stuck++
        else if (f?.outcome === 'win') s.win++
        else if (f?.outcome === 'lose' || f?.outcome === 'defeat') s.lose++
        else s.other++
        out.push(`- ${line[0]}：開戰那一則「帶你潛」${escort ? '有' : '沒有'}；主角的構裝 ${cons.join('、') || '（沒有）'}；第一個回合 net_attack ${first}；破損 ${sawBroken ? '有' : '沒有'}；換武器 ${f?.swaps ?? 0} 次；結果 ${f?.outcome}${f?.stuck ? `（${f.stuck}）；最後一次攻擊灰的原因：${lastWhy}` : ''}`)
        out.push(`  - 開戰（summary）：${short(sumText, 160)}${proseHit ? `；正文裡出現「帶你潛」：…${proseHit}…` : ''}`)
      }
      const decked = DECKED.has(origin)
      v(`1／2（${origin} ④a）`, s.n > 0 && s.first === s.n && (decked ? s.noEscort === s.n : s.escort === s.n), `開戰 ${s.n} 場；第一回合能攻擊 ${s.first}；「帶你潛」${s.escort} 場（期望 ${decked ? 0 : s.n}）；破損 ${s.broken} 場、換武器共 ${s.swaps} 次；贏 ${s.win}、輸 ${s.lose}、僵住 ${s.stuck}、其他 ${s.other}`)
    }
    const dbl = [...brokenMsgs].filter((m) => /構裝「構裝/.test(m))
    out.push('', '## 破損的句子（看到的）', '', ...[...brokenMsgs].map((m) => `- ${m}`), '')
    if (brokenMsgs.size) v('6（破損的句子）', dbl.length === 0, `看到 ${brokenMsgs.size} 種；兩層括號 ${dbl.length} 種`)
    else verdicts.push('- 6（破損的句子）：沒驗到（這幾場沒有破損）')

    const t = ledger.totals()
    const md = [`# 0s 重驗 0e0${DRY ? '（AI 關閉）' : ''}（自動產生）`, '', `tests/real-ai/verify-0e0.test.ts；${new Date().toISOString()}；每個出身 ${SEEDS} 個種子。開線是標明的繞過（test.verify_quest）。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', '## 判定', '', ...verdicts, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}${DRY ? '0e0-dry' : '0e0-auto'}${process.env.VER_ORIGINS ? '-' + process.env.VER_ORIGINS.replace(/,/g, '-') : ''}.md`, md)
    if (!DRY) writeLedger('verify-0e0', ledger, { title: '0s 重驗 0e0 帳本' })
    expect(verdicts.length).toBeGreaterThan(0)
  }, 60 * 60 * 1000)
})
