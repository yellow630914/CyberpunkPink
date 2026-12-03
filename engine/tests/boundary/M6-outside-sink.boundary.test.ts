// 邊界測試：M6 牆外的沉溺區（CYBERSPACE 8.1 節「沉溺條怎麼漲」「每一項夾住」「拔線的難度」、8.9 節；DATA 第 10 節 sink 的欄位、深海的 sink_plus；dev/adr/0021 第十節、W56～W58）。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡，這裡留和這一份有關的幾列：
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | O1 | 拔線的 DC | min(cap, base ＋ floor(沉溺 ÷ div))；cap 25 | CYBERSPACE 8.1「拔線的難度」 | 沉溺 −1（當 0）、0、div−1、div、到頂前一格、到頂、100、150；性質：≤ cap、對沉溺不遞減 |
// | O2 | 區自己寫的每一項（gain） | 夾在 hit_cap（1～100；深海 6） | CYBERSPACE 8.1「每一項夾住」；DATA 第 10 節 | 0、0.9、1、5、6、7、999；性質：每人加的量 ＝ min(floor(amount), hit_cap) |
// | O3 | 每層加多少 | 第 deep_from 層起改 layer_deep | DATA 第 10 節 | deep_from−1、deep_from、+1；沒寫 deep_from |
// | O4 | 拔線失敗的代價 | +fail，夾在 hit_cap | CYBERSPACE 8.1 | fail 1、6、7（7 → 6） |
// | O5 | 深海的溫和（calm_at 60） | 沉溺 ≥ 60 才算 | DATA 深海規則表、deep/sediment | 59、60、100、0 人、全隊 |
// | O6 | 過牆的門檻（wall.sink_min 50） | 全隊每個人 ≥ 50 | CYBERSPACE 8.4；DATA wreck_rule | 49、50、只有一人不夠 |
// | O7 | 事件給的沉溺（深海） | 單一一筆 ≤ hit_cap（6）；漲潮先加再夾 | CYBERSPACE 8.1「每一項夾住」；DATA 深海 sink_plus、「深海的沉溺用事件增長」 | +5、+6 照給；+7、+10 與 6＋漲潮 1 見 tests/pending/B092-deep-event-sink-cap.test.ts |
// | O8 | AI 給的沉溺 | 一般的 AI 上限（一次 3） | AI_TASKS 2.5；sink 效果的 cap | +3、+4、+10 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change, GameState } from '../../src'
import { effectCtx } from '../../src'
import { M6_SETUPS } from '../../src/testkit'
import { gain, layerAmount, unplugDc } from '../../src/features/netrun/sink'
import type { SinkRule } from '../../src/features/netrun/model'
import { calmCount, deepRules } from '../../src/features/deep'
import { lackingOf } from '../../src/features/wreck'

vi.setConfig({ testTimeout: 240_000 })

const DEEP: SinkRule = { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } }
const GLEAM: SinkRule = { enter: 2, layer: 3, layer_deep: 4, deep_from: 3, step: { every: 4, add: 1 }, battle: 1, pleasure_mult: 1.5, hit_cap: 6, unplug: { base: 12, div: 8, cap: 25, fail: 2 } }

describe('邊界 O1：拔線的 DC（CYBERSPACE 8.1：base ＋ 沉溺 ÷ div 捨去，最高 25）', () => {
  it('深海（10、10、25）：沉溺 −1→10、0→10、9→10、10→11、149→24、150→25、151→25、1000→25', () => {
    expect([-1, 0, 9, 10, 149, 150, 151, 1000].map((s) => unplugDc(DEEP, s))).toEqual([10, 10, 10, 11, 24, 25, 25, 25])
  })
  it('永晝園（12、8、25）：0→12、7→12、8→13、103→24、104→25、100→24', () => {
    expect([0, 7, 8, 103, 104, 100].map((s) => unplugDc(GLEAM, s))).toEqual([12, 12, 13, 24, 25, 24])
  })
  it('性質：任意合格的 unplug（base 0～30、div 1～50、cap 1～25）與沉溺（−50～300）：DC ≤ cap、DC ≥ min(base, cap)、對沉溺不遞減、是整數', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 1, max: 50 }), fc.integer({ min: 1, max: 25 }), fc.integer({ min: -50, max: 300 }), fc.integer({ min: 0, max: 50 }), (base, div, cap, s, d) => {
      const rule = { ...DEEP, unplug: { base, div, cap, fail: 1 } }
      const dc = unplugDc(rule, s)
      expect(Number.isInteger(dc)).toBe(true)
      expect(dc).toBeLessThanOrEqual(cap)
      expect(dc).toBeGreaterThanOrEqual(Math.min(base, cap))
      expect(unplugDc(rule, s + d)).toBeGreaterThanOrEqual(dc)
    }), { numRuns: 300 })
  })
})

describe('邊界 O2、O3：區自己寫的每一項夾在 hit_cap；每層的量', () => {
  it('gain：amount 0、0.9 沒有變更；1、5、6 照給；7、999 夾成 6；沒有人沒有變更', () => {
    const g = M6_SETUPS.deep_two().game
    const ids = g.state.party
    const amt = (a: number, who = ids) => gain(g.k, g.state, DEEP, who, a, '測試').amount
    expect([0, 0.9, 1, 5, 6, 7, 999].map((a) => amt(a))).toEqual([0, 0, 1, 5, 6, 6, 6])
    expect(gain(g.k, g.state, DEEP, ids, 0.9, '測試').changes).toEqual([])
    expect(gain(g.k, g.state, DEEP, [], 3, '測試').changes).toEqual([])
    expect(gain(g.k, g.state, DEEP, ids, 7, '進到第二層').line).toBe('沉溺 +6（進到第二層）。')
  })
  it('性質：任意 amount（−5～50，含小數）與 hit_cap（1～100）：回報的量 ＝ max(0, min(floor(amount), hit_cap))，結果句只在量 > 0 時有', () => {
    const g = M6_SETUPS.deep_two().game
    fc.assert(fc.property(fc.double({ min: -5, max: 50, noNaN: true }), fc.integer({ min: 1, max: 100 }), (a, cap) => {
      const r = gain(g.k, g.state, { ...DEEP, hit_cap: cap }, g.state.party, a, '測試')
      const want = Math.max(0, Math.min(Math.floor(a), cap))
      expect(r.amount).toBe(want)
      expect(r.line === '').toBe(want === 0)
    }), { numRuns: 200 })
  })
  it('layerAmount：永晝園第 2 層 3、第 3 層（deep_from）4、第 4 層 4；沒寫 deep_from 的一律 layer', () => {
    expect([1, 2, 3, 4].map((l) => layerAmount(GLEAM, l))).toEqual([3, 3, 4, 4])
    expect([1, 5, 9].map((l) => layerAmount(DEEP, l))).toEqual([0, 0, 0])
  })
  it('拔線失敗的代價：fail 夾在 hit_cap（unplug.ts 用 min(fail, hit_cap)）：1→1、6→6、7→6（以 gain 的同一個夾法驗）', () => {
    const g = M6_SETUPS.deep_two().game
    expect([1, 6, 7].map((f) => gain(g.k, g.state, DEEP, g.state.party, Math.min(f, DEEP.hit_cap), '拔線失敗').amount)).toEqual([1, 6, 6])
  })
})

const withSink = (state: GameState, sinks: Record<string, number>): GameState => ({
  ...state, actors: Object.fromEntries(Object.entries(state.actors).map(([id, a]) => [id, sinks[id] === undefined ? a : { ...a!, sink: sinks[id]! }])),
}) as GameState

describe('邊界 O5、O6：深海的溫和（calm_at）與過牆（wall.sink_min）', () => {
  it(`calm_at（預設 60）：全隊 59→0 人、一人 60→1 人、全隊 60→全隊、100→全隊`, () => {
    const g = M6_SETUPS.deep_two().game
    const rules = deepRules(g.k)
    expect(rules.calm_at).toBe(60)
    const ids = g.state.party
    const all = (v: number) => Object.fromEntries(ids.map((id) => [id, v]))
    expect(calmCount(withSink(g.state, all(59)), rules)).toBe(0)
    expect(calmCount(withSink(g.state, { ...all(59), [ids[0]!]: 60 }), rules)).toBe(1)
    expect(calmCount(withSink(g.state, all(60)), rules)).toBe(ids.length)
    expect(calmCount(withSink(g.state, all(100)), rules)).toBe(ids.length)
  })
  it('wall.sink_min（50）：全隊 49 → 全部不夠；一人 49 其他 50 → 只有那一人；全隊 50 → 沒有人不夠', () => {
    const t = M6_SETUPS.reef_wall()
    const g = t.game
    const ids = g.state.party
    expect(ids.length).toBeGreaterThanOrEqual(2)
    const all = (v: number) => Object.fromEntries(ids.map((id) => [id, v]))
    expect(lackingOf(g.k, withSink(g.state, all(49)))).toEqual(ids)
    expect(lackingOf(g.k, withSink(g.state, { ...all(50), [ids[1]!]: 49 }))).toEqual([ids[1]])
    expect(lackingOf(g.k, withSink(g.state, all(50)))).toEqual([])
  })
})

describe('邊界 O7、O8：事件與 AI 給的沉溺（深海裡）', () => {
  const eventSink = (amount: number, source: 'builtin' | 'ai') => {
    const g = M6_SETUPS.deep_two().game
    const before = g.state.actors.pc!.sink
    const r = g.k.effects.resolve([{ kind: 'sink', amount }], effectCtx(g.k, g.state, { source, actor: 'pc' }))
    expect(r.errors).toEqual([])
    g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試的事件。' } })
    return { got: g.state.actors.pc!.sink - before, clamps: r.clamps }
  }
  it('內建事件 +5、+6：照給（在 hit_cap 以內）', () => {
    expect(eventSink(5, 'builtin').got).toBe(5)
    expect(eventSink(6, 'builtin').got).toBe(6)
  })
  it('AI 給的沉溺：+3 照給；+4、+10 夾成 3 並帶提醒（一般的 AI 上限比 hit_cap 緊）', () => {
    expect(eventSink(3, 'ai')).toMatchObject({ got: 3, clamps: [] })
    for (const a of [4, 10]) {
      const r = eventSink(a, 'ai')
      expect(r.got).toBe(3)
      expect(r.clamps[0]).toMatchObject({ from: a, to: 3 })
    }
  })
})
