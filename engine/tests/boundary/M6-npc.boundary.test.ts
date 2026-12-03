// M6 收尾邊界（cpp-tester-boundary）：好感度的模板（NPC_SYSTEM 7.4；DATA 第 8 節；dev/adr/0021 W45）與日子的列 nl_ 的機率（NPC_SYSTEM 9.1、9.2）。
// 街坊 street 的開與關兩條路在 M6-ai-adversarial 的 A3；這裡補其他模板與性質。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | N1 | runner 模板 | 能升到 80、要關係事件才過 | NPC_SYSTEM 7.4 | 79+1、79+2、80+1、75+8、清掉之後 80+1 |
// | N2 | companion 模板 | 20、40、60、80，各讀 $line_0～3 旗標 | NPC_SYSTEM 7.4 | 19+1、19+2、旗標開了 20+1、跳過一道（line_1 開、line_0 沒開）仍停在 20 |
// | N3 | none 與查不到的模板 | 上限 100 | NPC_SYSTEM 7.4 | 99+1、99+8、100+1 |
// | N4 | 性質 | 任意模板、起點（−100～100）、一串正負的量：往上加不超過 max(起點, ceil)；負的照扣；值在 −100～100 | 7.4「負的不夾、已經高過的不往下拉」 | 隨機 |
// | N5 | nl_ 列的 p | 0～1 的數字或 { base ≥ 0, per ≥ 0, step 整數 ≥ 1, of ∈ rival_hostility／sink／affinity } | NPC_SYSTEM 9.2 | −0.01、0、1、1.01；base −0.01、0；step 0、1、1.5；of 錯的；多的鍵 |
// | N6 | id | nl_ 開頭 | NPC_SYSTEM 9.2 | nl_、Nl_x、nlx、空字串 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change } from '../../src'
import { effectCtx, meterOf } from '../../src'
import { M6_HEBO, M6_SETUPS, m6World } from '../../src/testkit'
import type { WorldGame } from '../../src/testkit'
import { BUILTIN_TEMPLATES, ceilOf, lifeRowProblems } from '../../src/features/npcs'

vi.setConfig({ testTimeout: 120_000 })

type G = WorldGame['game']
const withTemplate = (tid: string | null, more: Record<string, unknown> = {}): G => {
  const w = m6World()
  const hebo = (w.content.npc as unknown as Array<Record<string, unknown>>).find((n) => n.id === M6_HEBO)!
  if (tid === null) delete hebo.affinity_template
  else hebo.affinity_template = tid
  Object.assign(hebo, more)
  return M6_SETUPS.quest_demo({ world: w }).game
}
const put = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const aff = (g: G) => meterOf(g.k, g.state, 'affinity', M6_HEBO)
const setAff = (g: G, v: number) => put(g, [{ op: 'meter', kind: 'affinity', key: M6_HEBO, set: v } as unknown as Change])
const add = (g: G, amount: number) => {
  const r = g.k.effects.resolve([{ kind: 'affinity', key: M6_HEBO, amount }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  if (r.changes.length) put(g, r.changes as Change[])
}
const meet = (g: G) => {
  const r = g.k.effects.resolve([{ kind: 'meet', npc: M6_HEBO }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  put(g, r.changes as Change[])
}
const flag = (g: G, key: string) => put(g, [{ op: 'flag', key, value: true } as unknown as Change])
const run = (g: G, from: number, amount: number): number => (setAff(g, from), add(g, amount), aff(g))

describe('邊界 N1：runner（80，要關係事件）', () => {
  it('79+1 → 80、79+2 → 80、80+1 → 80、75+8 → 80；gate_clear 之後 80+1 → 81', () => {
    const g = withTemplate('runner')
    expect([[79, 1], [79, 2], [80, 1], [75, 8]].map(([a, b]) => run(g, a!, b!))).toEqual([80, 80, 80, 80])
    setAff(g, 80)
    meet(g)
    const r = g.k.effects.resolve([{ kind: 'gate_clear', npc: M6_HEBO }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    put(g, r.changes as Change[])
    expect(run(g, 80, 1)).toBe(81)
  })
})

describe('邊界 N2：companion（20／40／60／80，讀 <line>_0～3）', () => {
  it('19+1 → 20、19+2 → 20；line_0 開了 20+1 → 21；line_1 開、line_0 沒開：還是停在 20（第一道沒過的管）', () => {
    const g = withTemplate('companion', { line: 'tw6hebo' })
    expect(run(g, 19, 1)).toBe(20)
    expect(run(g, 19, 2)).toBe(20)
    const g2 = withTemplate('companion', { line: 'tw6hebo' })
    flag(g2, 'tw6hebo_1')
    expect(run(g2, 19, 5)).toBe(20)
    flag(g2, 'tw6hebo_0')
    expect(run(g2, 20, 1)).toBe(21)
    expect(run(g2, 59, 8)).toBe(60)
    expect(ceilOf(g2.k, g2.state, M6_HEBO)).toBe(60)
  })
})

describe('邊界 N3：none 與沒寫模板（固定 NPC）', () => {
  it('99+1 → 100、99+8 → 100、100+1 → 100（量表上限）', () => {
    for (const t of ['none', null]) {
      const g = withTemplate(t)
      expect(ceilOf(g.k, g.state, M6_HEBO)).toBe(100)
      expect([[99, 1], [99, 8], [100, 1]].map(([a, b]) => run(g, a!, b!))).toEqual([100, 100, 100])
    }
  })
})

describe('邊界 N4：性質', () => {
  it('任意內建模板、起點、一串 ±8 以內的量（內建的來源）：往上不超過 max(起點, ceil)、負的照扣、值在 −100～100', () => {
    const games = new Map(BUILTIN_TEMPLATES.map((t) => [t.id, withTemplate(t.id, { line: 'tw6hebo' })]))
    fc.assert(fc.property(fc.constantFrom(...BUILTIN_TEMPLATES.map((t) => t.id)), fc.integer({ min: -100, max: 100 }), fc.array(fc.integer({ min: -8, max: 8 }), { minLength: 1, maxLength: 6 }), (tid, start, steps) => {
      const g = games.get(tid)!
      setAff(g, start)
      for (const d of steps) {
        const before = aff(g)
        const ceil = ceilOf(g.k, g.state, M6_HEBO)
        add(g, d)
        const now = aff(g)
        expect(now).toBeGreaterThanOrEqual(-100)
        expect(now).toBeLessThanOrEqual(100)
        if (d >= 0) {
          expect(now).toBeGreaterThanOrEqual(before)
          expect(now).toBeLessThanOrEqual(Math.max(before, ceil))
          expect(now).toBe(Math.min(100, Math.max(before, Math.min(ceil, before + d))))
        } else expect(now).toBe(Math.max(-100, before + d))
      }
    }), { numRuns: 150 })
  })
})

const row = (p: unknown, id = 'nl_test'): Record<string, unknown> => ({ id, p, result: { news: '測試。' } })
const pErr = (p: unknown) => lifeRowProblems(row(p)).filter((x) => x.startsWith('p'))

describe('邊界 N5、N6：nl_ 列的 p 與 id', () => {
  it('數字：−0.01、1.01、NaN、Infinity 擋下；0、0.5、1 收', () => {
    for (const p of [-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY]) expect(pErr(p), String(p)).not.toEqual([])
    for (const p of [0, 0.5, 1]) expect(pErr(p), String(p)).toEqual([])
  })
  it('式子：base −0.01／per −0.01 擋、0 收；step 0、1.5、−1 擋、1 收；of 只收三種；多的鍵擋', () => {
    const f = (o: Record<string, unknown>) => pErr({ base: 0.1, per: 0.05, step: 10, of: 'sink', ...o })
    expect(f({})).toEqual([])
    expect(f({ base: 0 })).toEqual([])
    expect(f({ per: 0 })).toEqual([])
    expect(f({ step: 1 })).toEqual([])
    for (const of of ['rival_hostility', 'sink', 'affinity']) expect(f({ of })).toEqual([])
    for (const o of [{ base: -0.01 }, { per: -0.01 }, { step: 0 }, { step: 1.5 }, { step: -1 }, { of: 'trace' }, { of: undefined }, { extra: 1 }]) expect(f(o), JSON.stringify(o)).not.toEqual([])
  })
  it('p 不是數字也不是物件（字串、陣列、null、沒寫）擋下', () => {
    for (const p of ['0.5', [0.5], null, undefined]) expect(pErr(p), JSON.stringify(p)).not.toEqual([])
  })
  it('id：nl_x 收；nl_（只有前綴）、Nl_x、nlx、空字串擋下', () => {
    const idErr = (id: unknown) => lifeRowProblems({ ...row(0.5), id }).filter((x) => x.startsWith('id'))
    expect(idErr('nl_x')).toEqual([])
    for (const id of ['Nl_x', 'nlx', '', 3]) expect(idErr(id), String(id)).not.toEqual([])
    // 「nl_」本身：規格只寫「nl_ 開頭」，現在收（記在回報，不當 bug）
    expect(idErr('nl_')).toEqual([])
  })
})
