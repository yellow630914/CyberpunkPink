// 邊界測試：M6 機甲的整備（CRAFTING 15.1～15.3、ITEMS 14.6；dev/adr/0021 第三節、W17、W83～W85；dev/work/M6-plan.md「寫回與帳」的性質）。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡，這裡留和這一份有關的幾列：
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | G1 | 修理的點數 | 1～差多少（0 擋下、超過的夾到差多少） | CRAFTING 15.3 | 0、1、差−1、差、差+1、999 |
// | G2 | 修理的板材 | 每 20 點一件、不滿也算 | CRAFTING 15.3 | 1、20、21、40、41 點 |
// | G3 | 修理費 | 每點 repair_base[級] × 0.08 × 修理係數 × 地方倍率（四捨五入） | CRAFTING 15.3、15.5 | I 級修車廠 1、20、33 點 |
// | G4 | 性質 | 任意順序的受損、欠費、修理、大修之後：耐久在 0～上限、背包的板材只減不增、錢只減不增 | M6-plan「寫回與帳」 | fast-check |
// | G5 | 存檔的狀態欄位 | state ＝ stateFor(耐久, 上限)（上限含欠費的削減） | W83 | 欠費時修理夾到減過的上限；欠費前後、補付前後的狀態欄位與畫面見 B091（pending） |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change, Report } from '../../src'
import { ActionBlocked } from '../../src'
import { M6_BLOCKS, M6_SETUPS, standAt } from '../../src/testkit'
import { hullMax, mechOf, overhaulDraft, repairBlock, repairDraft, repairQuote, stateFor } from '../../src/features/mech'

vi.setConfig({ testTimeout: 240_000 })

type G = ReturnType<typeof M6_SETUPS.mech_own>['game']

const put = (g: G, changes: Change[]): Report[] =>
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const m1 = (g: G) => mechOf(g.state, 'm1')!
const plates = (g: G): number => g.state.inventory.filter((s) => s.id === 'pl_tw6_1').reduce((n, s) => n + s.qty, 0)
const money = (g: G): number => g.state.money.cred + g.state.money.cash
/** 站在車庫街的修車廠（F2）；m1 是主角的標準機（I 級、骨架 33） */
function shop(): G {
  const g = M6_SETUPS.mech_own().game
  standAt(g, M6_BLOCKS.garage, 'F2')
  return g
}
const damage = (g: G, now: number) => put(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: now, state: stateFor(now, hullMax(g.k, g.state, m1(g))), ...(now === 0 ? { overhauled: false } : {}) } } as unknown as Change])
const owe = (g: G, weeks: number) => put(g, [{ op: 'mech.patch', id: 'm1', patch: { upkeep_owed: weeks } } as unknown as Change])

describe('邊界 G1～G3：修理的點數、板材、費用（CRAFTING 15.3）', () => {
  it('點數：耐久 10／33（差 23）→ 0 擋「至少 1」、1、22、23、24 與 999 夾到 23；滿的擋「已經是滿的」', () => {
    const g = shop()
    damage(g, 10)
    expect(repairBlock(g.k, g.state, { id: 'm1', points: 0 })).toBe('要修的點數要至少 1。')
    expect([1, 22, 23, 24, 999].map((p) => repairQuote(g.k, g.state, 'm1', p)!.points)).toEqual([1, 22, 23, 23, 23])
    damage(g, 33)
    expect(repairBlock(g.k, g.state, { id: 'm1', points: 1 })).toBe('機體已經是滿的。')
  })

  it('板材：每 20 點一件、不滿也算（1→1、20→1、21→2）；損毀（0）的要先大修', () => {
    const g = shop()
    damage(g, 1)
    expect([1, 20, 21, 32].map((p) => repairQuote(g.k, g.state, 'm1', p)!.shop.plates)).toEqual([1, 1, 2, 2])
    damage(g, 0)
    expect(repairBlock(g.k, g.state, { id: 'm1', points: 1 })).toBe('機甲損毀了，要先大修。')
  })

  it('費用：I 級每點 150 × 0.08 ＝ 12（修車廠 ×1）；1、20、32 點 → 12、240、384', () => {
    const g = shop()
    damage(g, 1)
    expect([1, 20, 32].map((p) => repairQuote(g.k, g.state, 'm1', p)!.shop.money)).toEqual([12, 240, 384])
  })
})

type Op = { t: 'dmg'; v: number } | { t: 'owe'; v: number } | { t: 'repair'; p: number } | { t: 'overhaul' }
const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ t: fc.constant('dmg' as const), v: fc.integer({ min: 0, max: 40 }) }),
  fc.record({ t: fc.constant('owe' as const), v: fc.integer({ min: 0, max: 3 }) }),
  fc.record({ t: fc.constant('repair' as const), p: fc.integer({ min: 1, max: 45 }) }),
  fc.record({ t: fc.constant('overhaul' as const) }),
)

describe('邊界 G4：性質（M6-plan「寫回與帳」：任意順序的修理、大修、換裝之後，耐久在 0～上限、板材件數只減不增）', () => {
  it('任意的受損、欠費、修理、大修：每一次修完或大修完，耐久在 0～上限、狀態對得上；背包的板材與錢只減不增', () => {
    fc.assert(fc.property(fc.array(opArb, { minLength: 1, maxLength: 7 }), (ops) => {
      const g = shop()
      let lastPlates = plates(g)
      let lastMoney = money(g)
      for (const op of ops) {
        if (op.t === 'dmg') { damage(g, Math.min(op.v, hullMax(g.k, g.state, m1(g)))); continue }
        if (op.t === 'owe') { owe(g, op.v); continue }
        try {
          g.commit(op.t === 'repair' ? repairDraft(g.k, g.state, { id: 'm1', points: op.p }) : overhaulDraft(g.k, g.state, { id: 'm1' }))
        } catch (e) {
          if (!(e instanceof ActionBlocked)) throw e
          continue
        }
        const m = m1(g)
        const max = hullMax(g.k, g.state, m)
        expect(m.durability_now).toBeGreaterThanOrEqual(0)
        expect(m.durability_now).toBeLessThanOrEqual(max)
        expect(m.state).toBe(stateFor(m.durability_now, max))
        expect(plates(g)).toBeLessThanOrEqual(lastPlates)
        expect(money(g)).toBeLessThanOrEqual(lastMoney)
        lastPlates = plates(g)
        lastMoney = money(g)
      }
    }), { numRuns: 25 })
  })
})

describe('邊界 G5：欠整備費改了上限之後（W83：「滿」是減欠費的上限；存檔狀態與畫面對不上的兩條在 tests/boundary/B091-mech-owed-state.test.ts）', () => {
  it('欠費時修理：修到減過的上限為止（10／18 修 20 點 → 18），之後擋「已經是滿的」', () => {
    const g = shop()
    damage(g, 10)
    owe(g, 3)
    expect(hullMax(g.k, g.state, m1(g))).toBe(18)
    expect(repairQuote(g.k, g.state, 'm1', 20)!.points).toBe(8)
    g.commit(repairDraft(g.k, g.state, { id: 'm1', points: 20 }))
    expect([m1(g).durability_now, m1(g).state]).toEqual([18, 'intact'])
    expect(repairBlock(g.k, g.state, { id: 'm1', points: 1 })).toBe('機體已經是滿的。')
  })
})
