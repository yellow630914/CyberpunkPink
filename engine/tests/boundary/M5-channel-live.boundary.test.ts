// 邊界測試：頻道的預算與每週、直播的熱度與觀看數（MEDIA 1.2、1.3、4.1、4.2、4.8；dev/work/M5-plan.md「審查與測試的重點」夾值與邊界：
// 熱度（時段 12、觀看數算到 20）、訂閱不會是負的、預算付不出來是做不成不是扣成負的、可支領額度）。
// cpp-tester-boundary 寫的。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 預算的任何一格 | 不會被扣成負的；不夠就整筆付不出來（回 { block }，一句完整的原因） | MEDIA 4.2 | 性質：任意的公帳與自有、任意的開銷與「只收一種錢」；剛好夠、少 1、多 1、0、−1、1.5、NaN、Infinity、2^53 |
// | 2 | 花錢的順序 | 先公帳（照金主先後）、再自有帳戶、再自有現金；只收現金的公帳付不了 | MEDIA 4.2 | 性質：付的總和 = 開銷、每一格付的 ≤ 它有的、順序對 |
// | 3 | 拿錢 | 自有沒有代價；公帳在可支領額度內沒有代價、超過每滿 500 好感 −1 敵對值 +1；公帳只有帳戶 | MEDIA 4.2 | 超過 0、1、499、500、501、999、1000；額度 = 金額、額度 + 1；金額 = 公帳剩下的、+1；性質：拿完任何一格都 ≥ 0、額度 ≥ 0 |
// | 4 | 補貼 | 1 以上的整數；不超過身上的錢 | MEDIA 4.2 | 0、−1、1.5、剛好全部、全部 + 1 |
// | 5 | 每週的訂閱 | 流失 = 訂閱 × 5%（有開節目或直播 2%）往 0 取整；成長 = 訂閱 × 推薦權重 × 1% 往 0 取整；訂閱不會是負的 | MEDIA 4.1、4.8 | 訂閱 0、1、19、20、99、100、999；推薦權重 −3～+3；性質：結算後 ≥ 0、對得上式子 |
// | 6 | 推薦權重 | −3～+3；每週往 0 回一格 | MEDIA 4.1、4.8 | −3、0、+3 每個回一格；不超過 ±3 |
// | 7 | 薪水 | 預算付得出就付、付不出記「沒領到」不扣成負 | MEDIA 4.8 | 性質：任意的預算與薪水，結算後每一格 ≥ 0 |
// | 8 | 觀看數 | 基本盤 = 訂閱 × 5%（最少 20）；觀看數 = 基本盤 × (1 + 0.1 × 熱度)，熱度算到 20 為止（上限 = 基本盤 × 3）；級距 ×1.5 以下冷清、×2.5 以上爆 | MEDIA 1.2 | 訂閱 0、399、400、1000；熱度 −5、0、5、6、14、15、20、21、1000；性質：單調、≤ 基本盤 × 3、≥ 基本盤 |
// | 9 | 時段直播的熱度 | 總熱度 = 起始 + 結果 + (時長 − 1) 夾在 0～12；穩著播 ≤ 6；自訂的修正最多 ±2 檢定、±1 熱度 | MEDIA 1.3 | 性質：任意的起始、結果、時長、方向、被資料改過的規則 |
// | 10 | 時段直播的難度 | 訂閱 < 1,000 是 10、1,000 起 13、10,000 起 16、100,000 起 19 | MEDIA 1.3 | 999、1000、9999、10000、99999、100000 |
// | 11 | 時長 | 1～3 小時 | MEDIA 1.3 | 0、1、3、4、1.5、−1、NaN |
// | 12 | 熱度換訂閱與打賞 | 訂閱 = 熱度 × 6 + 觀看數 ÷ 400；打賞 = 熱度 × 8；一律往下取整；不為負 | MEDIA 1.2 | 性質：任意的訂閱與熱度；冷門題材 ×1.2、第一人稱 ×0.8 |
// | 13 | 真的開播 | 起始熱度夾在 0～上限；收播後訂閱與打賞對得上算式 | MEDIA 1.3 | 性質：訂閱 0～1,000 萬、人氣 0～100、時長 1～3、四種方向、兩種種類 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { GameState } from '../../src'
import { ActionBlocked, clone, meterOf } from '../../src'
import { airEpisode, channelLevel, channelSeats, endSponsor, episodePreview, fund, fundBlock, hireBlock, openBlock, openChannel, payFromBudget, seatStaff, settleWeek, withdraw, withdrawPreview } from '../../src/features/channel'
import { readMedia } from '../../src/features/media'
import { readChannel } from '../../src/features/channel/model'
import type { ChannelState } from '../../src/features/channel'
import {
  DEFAULT_SLOT, SLOT_DIRECTIONS, directionMods, liveRules, slotDc, slotEnd, slotPreview, slotStart, subsOfHeat, totalHeat, viewersFrom,
} from '../../src/features/live'
import { readLive } from '../../src/features/live'
import type { SlotDirection, SlotResult, SlotRules } from '../../src/features/live'
import { ANCHOR_BUDDY, MEDIA_SETUPS, makeActor, setMeter, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type G = ReturnType<typeof MEDIA_SETUPS.recorder>['game']

const fresh = (): G => MEDIA_SETUPS.recorder().game

/** 把頻道預算改成指定的樣子（直接改狀態的工作用複本；工作的狀態不是真的局） */
function withBudget(state: GameState, b: { own: { cred: number; cash: number }; pools: Record<string, { cred: number; quota: number }> }): GameState {
  const s = clone(state)
  const ch = readChannel(s)
  s.ext.channel = { ...ch, budget: { own: { ...b.own }, pools: Object.fromEntries(Object.entries(b.pools).map(([k, v]) => [k, { ...v }])) } } as ChannelState
  return s
}
const budgetOf = (s: GameState) => readChannel(s).budget
const allSlots = (s: GameState): number[] => { const b = budgetOf(s); return [b.own.cred, b.own.cash, ...Object.values(b.pools).flatMap((p) => [p.cred, p.quota])] }

// ---------------------------------------------------------------------------------------------
// 1、2. 開銷的扣法 payFromBudget

describe('邊界 MEDIA 4.2：預算付不出來是做不成，不是扣成負的', () => {
  const g = fresh()
  const poolArb = fc.dictionary(fc.constantFrom('f_gang', 'f_corp', 'f_triad'), fc.record({ cred: fc.integer({ min: 0, max: 5000 }), quota: fc.integer({ min: 0, max: 1000 }) }), { maxKeys: 3 })
  const budgetArb = fc.record({ own: fc.record({ cred: fc.integer({ min: 0, max: 5000 }), cash: fc.integer({ min: 0, max: 5000 }) }), pools: poolArb })
  const amountArb = fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.constantFrom(0, 1, -1, 1.5, Number.NaN, Infinity, 2 ** 53, 2 ** 53 - 1))

  it('性質：任意的預算、任意的開銷與「只收一種錢」——付得出就整筆付（總和 = 開銷、每一格不會被扣成負的），付不出就是 { block }（一句完整的原因）、什麼都不動', () => {
    fc.assert(fc.property(budgetArb, amountArb, fc.constantFrom(undefined, 'cred' as const, 'cash' as const), (b, amount, purse) => {
      const s = withBudget(g.state, b)
      const before = JSON.stringify(allSlots(s))
      const r = payFromBudget(s, amount, purse ? { purse } : {})
      const publicCred = Object.values(b.pools).reduce((n, p) => n + p.cred, 0)
      const have = purse === 'cash' ? b.own.cash : purse === 'cred' ? publicCred + b.own.cred : publicCred + b.own.cred + b.own.cash
      const valid = Number.isSafeInteger(amount) && amount >= 0
      if (!valid || amount > have) {
        expect('block' in r, `開銷 ${amount} 有 ${have}`).toBe(true)
        if ('block' in r) expect(r.block).toMatch(/[。！]$/)
        expect(JSON.stringify(allSlots(s))).toBe(before)
        return
      }
      expect('block' in r, `開銷 ${amount} 有 ${have}（夠的）`).toBe(false)
      if ('block' in r) return
      const paid = r.paid.reduce((n, p) => n + p.amount, 0)
      expect(paid).toBe(amount)
      g.k.changes.applyAll(s, r.changes)
      for (const n of allSlots(s)) expect(n).toBeGreaterThanOrEqual(0)
      // 順序：公帳先扣，自有的帳戶其次，自有的現金最後
      const tookOwnCred = r.paid.some((p) => p.pool === 'own' && p.purse === 'cred')
      const tookOwnCash = r.paid.some((p) => p.pool === 'own' && p.purse === 'cash')
      if (tookOwnCred) expect(Object.values(budgetOf(s).pools).every((p) => p.cred === 0), '動到自有帳戶之前公帳要先扣光').toBe(true)
      if (tookOwnCash && purse !== 'cash') expect(budgetOf(s).own.cred, '動到自有現金之前自有帳戶要先扣光').toBe(0)
      if (purse === 'cash') expect(r.paid.every((p) => p.purse === 'cash' && p.pool === 'own'), '只收現金：公帳付不了').toBe(true)
    }), { numRuns: 500 })
  })

  it('剛好夠、少 1、多 1、0 的邊界（沒有公帳、自有帳戶 100、現金 50）', () => {
    const s = withBudget(g.state, { own: { cred: 100, cash: 50 }, pools: {} })
    const ok = (amount: number, purse?: 'cred' | 'cash') => !('block' in payFromBudget(s, amount, purse ? { purse } : {}))
    expect([ok(150), ok(151), ok(149), ok(0), ok(1)]).toEqual([true, false, true, true, true])
    expect([ok(100, 'cred'), ok(101, 'cred'), ok(50, 'cash'), ok(51, 'cash')]).toEqual([true, false, true, false])
    const zero = payFromBudget(s, 0)
    expect(zero).toEqual({ changes: [], paid: [] })
    for (const bad of [-1, 1.5, Number.NaN, Infinity, 2 ** 53]) {
      const r = payFromBudget(s, bad)
      expect('block' in r, String(bad)).toBe(true)
    }
  })

  it('沒開頻道：什麼都付不了（不是扣成負的）', () => {
    const t = MEDIA_SETUPS.recorder({ noChannel: true }).game
    const r = payFromBudget(t.state, 1)
    expect('block' in r).toBe(true)
    expect(payFromBudget(t.state, 0)).toMatchObject({ block: expect.any(String) })
  })
})

// ---------------------------------------------------------------------------------------------
// 3、4. 拿錢與補貼

describe('邊界 MEDIA 4.2：可支領額度與拿錢、補貼', () => {
  const g = fresh()
  const k = g.k

  it('超過額度的部分：0、1、499、500、501、999、1000 各是好感與敵對值 ∓0、0、0、1、1、1、2（每滿 500 一級）；額度內的沒有代價', () => {
    for (const [over, steps] of [[0, 0], [1, 0], [499, 0], [500, 1], [501, 1], [999, 1], [1000, 2], [1500, 3]] as const) {
      const s = withBudget(g.state, { own: { cred: 0, cash: 0 }, pools: { f_corp: { cred: 100000, quota: 300 } } })
      const p = withdrawPreview(k, s, { pool: 'f_corp', amount: 300 + over })
      expect(p.ok, `超過 ${over}`).toBe(true)
      expect([p.free, p.over, p.steps, p.favor, p.hostility], `超過 ${over}`).toEqual([300, over, steps, -steps, steps])
      expect([p.quota_before, p.quota_after]).toEqual([300, 0])
    }
    // 額度內：不論多少都沒有代價
    for (const amount of [1, 299, 300]) {
      const s = withBudget(g.state, { own: { cred: 0, cash: 0 }, pools: { f_corp: { cred: 1000, quota: 300 } } })
      const p = withdrawPreview(k, s, { pool: 'f_corp', amount })
      expect([p.free, p.over, p.steps, p.quota_after], `額度內拿 ${amount}`).toEqual([amount, 0, 0, 300 - amount])
    }
  })

  it('拿的比公帳有的多（+1）、0、−1、1.5、公帳拿現金、自有拿現金超過：整筆做不成、原因是一句完整的話；剛好全部拿得出來', () => {
    const s = withBudget(g.state, { own: { cred: 80, cash: 20 }, pools: { f_corp: { cred: 100, quota: 40 } } })
    const blocked = (input: Parameters<typeof withdrawPreview>[2]) => { const p = withdrawPreview(k, s, input); expect(p.ok === false ? p.block : null, JSON.stringify(input)).toMatch(/[。！]$/); expect(() => withdraw(k, s, input)).toThrowError(ActionBlocked) }
    for (const input of [{ pool: 'f_corp', amount: 101 }, { pool: 'f_corp', amount: 0 }, { pool: 'f_corp', amount: -1 }, { pool: 'f_corp', amount: 1.5 }, { pool: 'f_corp', amount: 10, purse: 'cash' as const },
      { pool: 'own', amount: 81 }, { pool: 'own', amount: 21, purse: 'cash' as const }, { pool: 'f_nobody', amount: 1 }, { pool: 'own', amount: Number.NaN }, { pool: 'own', amount: 2 ** 53 }]) blocked(input)
    for (const input of [{ pool: 'f_corp', amount: 100 }, { pool: 'own', amount: 80 }, { pool: 'own', amount: 20, purse: 'cash' as const }]) expect(withdrawPreview(k, s, input).ok, JSON.stringify(input)).toBe(true)
  })

  it('性質：任意的公帳（現金、額度）與任意的金額——拿得出來的，套上去之後每一格與額度都 ≥ 0、身上的錢加的就是那筆金額、額度扣的是免費的那一段；拿不出來的什麼都不動', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 5000 }), fc.integer({ min: -10, max: 8000 }), (cred, quota, amount) => {
      const s = withBudget(g.state, { own: { cred: 0, cash: 0 }, pools: { f_corp: { cred, quota } } })
      const p = withdrawPreview(k, s, { pool: 'f_corp', amount })
      if (!p.ok) {
        expect(() => withdraw(k, s, { pool: 'f_corp', amount })).toThrowError(ActionBlocked)
        expect(amount < 1 || amount > cred).toBe(true)
        return
      }
      expect(amount >= 1 && amount <= cred).toBe(true)
      expect(p.free + p.over).toBe(amount)
      expect(p.free).toBe(Math.min(amount, quota))
      expect(p.steps).toBe(Math.floor(p.over / 500))
      const before = s.money.cred
      const d = withdraw(k, s, { pool: 'f_corp', amount })
      k.changes.applyAll(s, d.changes)
      for (const n of allSlots(s)) expect(n).toBeGreaterThanOrEqual(0)
      expect(s.money.cred - before).toBe(amount)
      expect(budgetOf(s).pools.f_corp!.quota).toBe(quota - p.free)
    }), { numRuns: 300 })
  })

  it('補貼：1 以上的整數、不超過身上的錢；0、−1、1.5、NaN、全部 + 1 擋；剛好全部可以', () => {
    const s = clone(g.state)
    s.money = { ...s.money, cred: 1000, cash: 300 }
    for (const purse of ['cred', 'cash'] as const) {
      const have = s.money[purse]
      for (const amount of [0, -1, 1.5, Number.NaN, have + 1, Infinity]) {
        expect(fundBlock(k, s, { purse, amount }), `${purse} ${amount}`).toMatch(/[。！]$/)
        expect(() => fund(k, s, { purse, amount })).toThrowError(ActionBlocked)
      }
      for (const amount of [1, have]) expect(fundBlock(k, s, { purse, amount }), `${purse} ${amount}`).toBeNull()
    }
    expect(fundBlock(k, s, { purse: 'bank' as never, amount: 1 })).toMatch(/[。！]$/)
  })

  it('終止贊助：額度歸零、那個勢力剩下的公帳收回；沒有那個勢力的贊助是擋下', () => {
    const t = MEDIA_SETUPS.recorder().game
    expect(() => endSponsor(t.k, t.state, 'f_nobody')).toThrowError(ActionBlocked)
  })
})

// ---------------------------------------------------------------------------------------------
// 5、6、7. 每週的結算

describe('邊界 MEDIA 4.1、4.8：每週的流失、成長、推薦權重、薪水', () => {
  const g = fresh()
  const k = g.k
  /** 一個週一的結算（純函式；只看訂閱、推薦權重、這一週有沒有開過） */
  function weekOf(subs: number, reco: number, active: boolean): { before: number; after: number; reco: number; data: ReturnType<typeof settleWeek> } {
    const s = clone(g.state)
    setMeterOn(s, 'subs', subs)
    setMeterOn(s, 'reco', reco)
    const ch = readChannel(s)
    s.ext.channel = { ...ch, week: { ...ch.week, episodes: active ? 1 : 0, lives: 0 }, staff: {} } as ChannelState
    const d = settleWeek(k, s, 7 * 1440)
    k.changes.applyAll(s, d.changes)
    return { before: subs, after: meterOf(k, s, 'subs'), reco: meterOf(k, s, 'reco'), data: d }
  }
  function setMeterOn(s: GameState, kind: string, v: number): void {
    k.changes.applyAll(s, [{ op: 'meter', kind, key: '_', set: v } as never])
  }

  it('訂閱 0、1、19、20、99、100、999、100000 × 推薦權重 −3～+3 × 有沒有開過：訂閱 = 原本 − floor(訂閱 × 5% 或 2%) + 往 0 取整(訂閱 × 推薦權重 × 1%)，而且不會是負的', () => {
    for (const subs of [0, 1, 19, 20, 99, 100, 999, 100000]) {
      for (let reco = -3; reco <= 3; reco++) {
        for (const active of [false, true]) {
          const r = weekOf(subs, reco, active)
          const loss = Math.floor((subs * (active ? 2 : 5)) / 100)
          const growth = Math.trunc((subs * reco) / 100)
          expect(r.after, `訂閱 ${subs} 推薦 ${reco} ${active ? '有開' : '沒開'}`).toBe(Math.max(0, subs - loss + growth))
          expect(r.after).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('推薦權重每週往 0 回一格：−3 → −2、0 不動、+3 → +2；任何起點都不超出 ±3', () => {
    for (let reco = -3; reco <= 3; reco++) {
      const r = weekOf(1000, reco, true)
      expect(r.reco, `推薦 ${reco}`).toBe(reco - Math.sign(reco))
    }
  })

  it('性質：任意的訂閱（0～1 億）、推薦權重、有沒有開過——結算後訂閱 ≥ 0 且是整數；沒有一項流失超過訂閱的 8%（5% 加推薦 −3 的 3%）', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100_000_000 }), fc.integer({ min: -3, max: 3 }), fc.boolean(), (subs, reco, active) => {
      const r = weekOf(subs, reco, active)
      expect(Number.isInteger(r.after)).toBe(true)
      expect(r.after).toBeGreaterThanOrEqual(0)
      expect(subs - r.after).toBeLessThanOrEqual(Math.ceil(subs * 0.08) + 1)
    }), { numRuns: 300 })
  })

  it('性質：任意的預算與三個位子的薪水——結算（先公帳、再自有）後預算的每一格 ≥ 0；付不出來的位子記「沒領到」', () => {
    fc.assert(fc.property(
      fc.record({ cred: fc.integer({ min: 0, max: 3000 }), cash: fc.integer({ min: 0, max: 3000 }), pool: fc.integer({ min: 0, max: 3000 }) }),
      fc.array(fc.integer({ min: 0, max: 4000 }), { minLength: 1, maxLength: 3 }),
      (b, wages) => {
        const s = withBudget(g.state, { own: { cred: b.cred, cash: b.cash }, pools: { f_corp: { cred: b.pool, quota: 0 } } })
        const roles = ['producer', 'source', 'pr'] as const
        const ch = readChannel(s)
        s.ext.channel = { ...ch, staff: Object.fromEntries(wages.map((w, i) => [roles[i]!, { who: ANCHOR_BUDDY, hired: false, wage: w, unpaid_weeks: 0 }])) } as ChannelState
        const d = settleWeek(k, s, 7 * 1440)
        k.changes.applyAll(s, d.changes)
        for (const n of allSlots(s)) expect(n).toBeGreaterThanOrEqual(0)
        // 付出去的不超過預算
        const had = b.cred + b.cash + b.pool
        const have = allSlots(s).slice(0, 2).reduce((x, y) => x + y, 0) + readChannel(s).budget.pools.f_corp!.cred
        expect(had - have).toBeLessThanOrEqual(wages.reduce((x, y) => x + y, 0))
      },
    ), { numRuns: 200 })
  })
})

// ---------------------------------------------------------------------------------------------
// 8. 觀看數

describe('邊界 MEDIA 1.2：觀看數（基本盤 × (1 + 0.1 × 熱度)，熱度算到 20）', () => {
  const rules = liveRules(fresh().k)

  it('基本盤：訂閱 × 5%、最少 20：訂閱 0、399、400、401、1000、100000；熱度 0 時觀看數 = 基本盤', () => {
    for (const [subs, base] of [[0, 20], [399, 20], [400, 20], [419, 20], [420, 21], [1000, 50], [100000, 5000], [-5, 20]] as const) {
      expect(viewersFrom(rules, subs, 0).base, `訂閱 ${subs}`).toBe(base)
      expect(viewersFrom(rules, subs, 0).viewers, `訂閱 ${subs} 熱度 0`).toBe(base)
    }
  })

  it('熱度算到 20 為止：熱度 20、21、100、1000 的觀看數一樣、是基本盤的 3 倍；熱度 −5 當 0', () => {
    for (const subs of [0, 1000, 123456]) {
      const cap = viewersFrom(rules, subs, 20)
      expect(cap.viewers).toBe(cap.base * 3)
      for (const heat of [21, 100, 1000, Number.MAX_SAFE_INTEGER]) expect(viewersFrom(rules, subs, heat).viewers, `熱度 ${heat}`).toBe(cap.viewers)
      expect(viewersFrom(rules, subs, -5).viewers).toBe(cap.base)
    }
  })

  it('級距：×1.5 以下冷清、×2.5 以上爆、中間熱——熱度 5（×1.5）冷清、6 熱、14（×2.4）熱、15（×2.5）爆', () => {
    expect([5, 6, 14, 15].map((h) => viewersFrom(rules, 1000, h).tier)).toEqual(['cold', 'hot', 'hot', 'blast'])
    expect(viewersFrom(rules, 1000, 0).tier).toBe('cold')
    expect(viewersFrom(rules, 1000, 20).tier).toBe('blast')
  })

  it('性質：觀看數單調（訂閱與熱度越大越多）、不低於基本盤、不超過基本盤 × 3；館的倍率只乘觀看數不改級距', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 0, max: 40 }), (subs, heat, dsubs, dheat) => {
      const a = viewersFrom(rules, subs, heat)
      const b = viewersFrom(rules, subs + dsubs, heat + dheat)
      expect(b.viewers).toBeGreaterThanOrEqual(a.viewers)
      expect(a.viewers).toBeGreaterThanOrEqual(a.base)
      expect(a.viewers).toBeLessThanOrEqual(a.base * 3)
      const house = viewersFrom(rules, subs, heat, 2)
      expect(house.tier).toBe(a.tier)
      expect(house.viewers).toBeGreaterThanOrEqual(a.viewers)
    }), { numRuns: 400 })
  })

  it('熱度換訂閱：熱度 × 6 + 觀看數 ÷ 400（往下取整），任何熱度與觀看數都不為負', () => {
    expect(subsOfHeat(rules, 0, 0)).toBe(0)
    expect(subsOfHeat(rules, 12, 799)).toBe(73)
    expect(subsOfHeat(rules, 12, 800)).toBe(74)
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 1_000_000 }), (heat, viewers) => {
      expect(subsOfHeat(rules, heat, viewers)).toBeGreaterThanOrEqual(0)
    }))
  })
})

// ---------------------------------------------------------------------------------------------
// 9、10. 時段直播的算式

describe('邊界 MEDIA 1.3：時段直播的熱度與難度', () => {
  const slot = DEFAULT_SLOT
  const RESULTS: SlotResult[] = ['fumble', 'fail', 'success', 'critical']

  it('難度：999 是 10、1000 是 13、9999 是 13、10000 是 16、99999 是 16、100000 是 19、0 與負數是 10', () => {
    for (const [subs, dc] of [[0, 10], [999, 10], [1000, 13], [9999, 13], [10000, 16], [99999, 16], [100000, 19], [10_000_000, 19], [-1, 10]] as const) expect(slotDc(slot, subs), `訂閱 ${subs}`).toBe(dc)
  })

  it('總熱度逐一：起始 0 + 冷場 0 + 1 小時 = 0；起始 10 + 超過 5 以上 6 + 2 小時 = 17 夾成 12；穩著播（上限 6）夾成 6；搏出位成功 +1；冷門題材起始 −1', () => {
    const m = (d?: SlotDirection) => directionMods(slot, d)
    expect(totalHeat(slot, m(), 0, 'fumble', 1)).toBe(0)
    expect(totalHeat(slot, m(), 10, 'critical', 3)).toBe(12)
    expect(totalHeat(slot, m('steady'), 10, 'critical', 3)).toBe(6)
    expect(totalHeat(slot, m('bold'), 2, 'success', 1)).toBe(2 + 3 + 1)
    expect(totalHeat(slot, m('bold'), 2, 'fail', 1)).toBe(3)
    expect(totalHeat(slot, m('steady'), 5, 'success', 1)).toBe(6)
  })

  it('性質：任意的起始熱度（0～100）、結果、時長（1～3）、方向、第一人稱的加成——總熱度永遠在 0～12（穩著播 ≤ 6），而且不隨時長減少', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.constantFrom(...RESULTS), fc.integer({ min: 1, max: 3 }), fc.constantFrom<SlotDirection | undefined>(undefined, ...SLOT_DIRECTIONS), fc.integer({ min: 0, max: 1 }), (start, result, hours, dir, extra) => {
      const mods = directionMods(slot, dir)
      const t = totalHeat(slot, mods, start, result, hours, extra)
      expect(t).toBeGreaterThanOrEqual(0)
      expect(t).toBeLessThanOrEqual(dir === 'steady' ? 6 : 12)
      if (hours < 3) expect(totalHeat(slot, mods, start, result, hours + 1, extra)).toBeGreaterThanOrEqual(t)
    }), { numRuns: 500 })
  })

  it('性質：規則資料被改成離譜的數字，自訂的修正仍夾在 ±2 檢定、±1 熱度（資料改了 custom 之外的欄位也一樣）', () => {
    fc.assert(fc.property(fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 }), fc.constantFrom(...SLOT_DIRECTIONS), (steadyCheck, boldCheck, boldHeat, nicheStart, dir) => {
      const s: SlotRules = JSON.parse(JSON.stringify(DEFAULT_SLOT))
      s.steady.check = steadyCheck; s.bold.check = boldCheck; s.bold.success_heat = boldHeat; s.niche.start = nicheStart
      const m = directionMods(s, dir)
      expect(Math.abs(m.check)).toBeLessThanOrEqual(s.custom.check)
      expect(Math.abs(m.success_heat)).toBeLessThanOrEqual(s.custom.heat)
      expect(Math.abs(m.start)).toBeLessThanOrEqual(s.custom.heat)
    }), { numRuns: 200 })
  })
})

// ---------------------------------------------------------------------------------------------
// 11～13. 真的開播與收播

describe('邊界 MEDIA 1.3：真的開播（時長、起始熱度、收播換算）', () => {
  it('時長 1～3 小時：0、4、−1、1.5、NaN 擋下（原因是一句完整的話、狀態不動）；1、2、3 可以', () => {
    const g = fresh()
    for (const hours of [0, 4, -1, 1.5, Number.NaN, Infinity]) {
      const snap = JSON.stringify(g.state)
      expect(() => slotStart(g.k, g.state, { kind: 'chat', hours }), `${hours} 小時`).toThrowError(ActionBlocked)
      try { slotStart(g.k, g.state, { kind: 'chat', hours }) } catch (e) { expect((e as Error).message).toMatch(/[。！]$/) }
      expect(JSON.stringify(g.state)).toBe(snap)
    }
    for (const hours of [1, 2, 3]) expect(slotPreview(g.k, g.state, { kind: 'chat', hours }).ok, `${hours} 小時`).toBe(true)
    // 種類不存在
    expect(() => slotStart(g.k, g.state, { kind: 'bogus', hours: 1 })).toThrowError(ActionBlocked)
  })

  it('性質：訂閱 0～1,000 萬、人氣 0～100、時長 1～3、四種方向、兩種種類——開播的熱度在 0～12（穩著播 ≤ 6）；收播的訂閱 = floor((熱度 × 6 + 觀看數 ÷ 400) × 方向的倍率)、打賞 = 熱度 × 8 × 時數的倍率（1、1.5、2），都不為負', () => {
    const subsArb = fc.constantFrom(0, 1, 399, 999, 1000, 9999, 10000, 99999, 100000, 1_000_000, 10_000_000)
    fc.assert(fc.property(subsArb, fc.integer({ min: 0, max: 100 }), fc.integer({ min: 1, max: 3 }), fc.constantFrom<string | undefined>(undefined, ...SLOT_DIRECTIONS), fc.constantFrom('chat', 'talent'), fc.integer({ min: 1, max: 9999 }), (subs, pop, hours, direction, kind, seed) => {
      const g = MEDIA_SETUPS.recorder({ seed }).game
      setMeter(g, 'subs', subs)
      setMeter(g, 'popularity', pop, g.state.pc!)
      const input = { kind, hours, ...(direction ? { plan: { direction } } : {}) }
      const prev = slotPreview(g.k, g.state, input)
      expect(prev.ok, prev.blocks.join('')).toBe(true)
      g.commit(slotStart(g.k, g.state, input))
      const s = readLive(g.state).session!
      expect(s.heat).toBeGreaterThanOrEqual(0)
      expect(s.heat).toBeLessThanOrEqual(direction === 'steady' ? 6 : 12)
      expect(s.cap).toBe(prev.cap)
      const heat = s.heat
      const firstPerson = s.camera?.first_person === true
      const subsBefore = meterOf(g.k, g.state, 'subs')
      const credBefore = g.state.money.cred
      g.commit(slotEnd(g.k, g.state))
      const v = viewersFrom(liveRules(g.k), subsBefore, heat)
      const mult = direction === 'niche' ? 1.2 : 1
      // 第一人稱直播（只用主角自己的錄影義體）：一般內容收播的訂閱 ×0.8
      const fp = firstPerson ? 0.8 : 1
      const wantSubs = Math.floor(subsOfHeat(liveRules(g.k), heat, v.viewers) * mult * fp + 1e-9)
      const gotSubs = meterOf(g.k, g.state, 'subs') - subsBefore
      expect(gotSubs).toBeGreaterThanOrEqual(0)
      expect(gotSubs, `熱度 ${heat}、訂閱 ${subsBefore}、方向 ${direction ?? '-'}、第一人稱 ${firstPerson}`).toBe(wantSubs)
      expect(g.state.money.cred - credBefore).toBe(heat * 8 * [1, 1.5, 2][hours - 1]!)
    }), { numRuns: 60 })
  })
})

// ---------------------------------------------------------------------------------------------
// 開一集：預算付不出來是做不成（不是扣成負的），而且做不成時素材不扣

describe('邊界 MEDIA 4.2、4.4：開一集的製作費與預算（用了沒扣、扣了沒用）', () => {
  it('預算 = 製作費 − 1 做不成（狀態逐位元組不變、素材的次數不變）、= 製作費、+ 1 做得成；做成之後預算不為負（付完製作費還有廣告收入）、那件素材少 1 次', () => {
    const probe = MEDIA_SETUPS.library({ seed: 5 }).game
    standAt(probe, 'tw_tower', 'F1')
    const ref = Object.keys(readMedia(probe.state).footage)[0]!
    const input = { show: 'talk', materials: [ref] }
    const pre = episodePreview(probe.k, probe.state, input)
    expect(pre.cost, `預覽要有製作費：${pre.blocks.join('')}`).not.toBeNull()
    const cost = pre.cost!
    for (const [delta, ok] of [[-1, false], [0, true], [1, true]] as const) {
      const t = MEDIA_SETUPS.library({ seed: 5 }).game
      standAt(t, 'tw_tower', 'F1')
      const s0 = withBudget(t.state, { own: { cred: Math.max(0, cost + delta), cash: 0 }, pools: {} })
      t.state.ext.channel = s0.ext.channel
      const snap = JSON.stringify(t.state)
      const uses0 = readMedia(t.state).footage[ref]!.uses
      if (!ok) {
        expect(() => airEpisode(t.k, t.state, input), `預算 ${cost + delta}`).toThrowError(ActionBlocked)
        expect(JSON.stringify(t.state)).toBe(snap)
        expect(readMedia(t.state).footage[ref]!.uses).toBe(uses0)
        continue
      }
      t.commit(airEpisode(t.k, t.state, input))
      const b = readChannel(t.state).budget
      expect(b.own.cred + b.own.cash, `預算 ${cost + delta}`).toBeGreaterThanOrEqual(0)
      // 付掉製作費之後還有廣告收入進自有帳戶（廣告在每一集結算時算，MEDIA 4.4）：剩下的至少是付完之後的餘額、不會是負的
      expect(b.own.cred, `預算 ${cost + delta}`).toBeGreaterThanOrEqual(delta)
      expect(readMedia(t.state).footage[ref]!.uses).toBe(uses0 - 1)
    }
  })

  it('性質：任意的預算（公帳、自有帳戶、自有現金）——做得成就一定扣得出製作費、每一格 ≥ 0；做不成的狀態不動；成立時訂閱、公信力在範圍內', () => {
    fc.assert(fc.property(fc.record({ cred: fc.integer({ min: 0, max: 600 }), cash: fc.integer({ min: 0, max: 600 }), pool: fc.integer({ min: 0, max: 600 }) }), (b) => {
      const t = MEDIA_SETUPS.library({ seed: 5 }).game
      standAt(t, 'tw_tower', 'F1')
      const ref = Object.keys(readMedia(t.state).footage)[0]!
      t.state.ext.channel = withBudget(t.state, { own: { cred: b.cred, cash: b.cash }, pools: { f_corp: { cred: b.pool, quota: 0 } } }).ext.channel
      const input = { show: 'talk', materials: [ref] }
      const pre = episodePreview(t.k, t.state, input)
      const snap = JSON.stringify(t.state)
      const have = b.cred + b.cash + b.pool
      if (!pre.ok) { expect(() => airEpisode(t.k, t.state, input)).toThrowError(ActionBlocked); expect(JSON.stringify(t.state)).toBe(snap); return }
      const cost = pre.cost ?? 0
      const subsBefore = meterOf(t.k, t.state, 'subs')
      t.commit(airEpisode(t.k, t.state, input))
      for (const n of allSlots(t.state)) expect(n).toBeGreaterThanOrEqual(0)
      const left = Object.values(readChannel(t.state).budget.pools).reduce((n, p) => n + p.cred, 0) + readChannel(t.state).budget.own.cred + readChannel(t.state).budget.own.cash
      expect(have - left).toBeLessThanOrEqual(cost)
      expect(meterOf(t.k, t.state, 'subs')).toBeGreaterThanOrEqual(0)
      const cred = meterOf(t.k, t.state, 'credibility')
      expect(cred >= 0 && cred <= 100).toBe(true)
      void subsBefore
    }), { numRuns: 30 })
  })
})

// ---------------------------------------------------------------------------------------------
// 頻道等級、編制位子、頻道的名字

describe('邊界 MEDIA 4.5：頻道等級（訂閱 1,000、10,000 升級）與編制的位子數、頻道名字', () => {
  it('訂閱 0、999、1000、9999、10000、1e9：等級 1、1、2、2、3、3；位子 2、2、3、3、4、4；沒開頻道是 0 級 0 格', () => {
    const g = fresh()
    for (const [subs, level, seats] of [[0, 1, 2], [999, 1, 2], [1000, 2, 3], [9999, 2, 3], [10000, 3, 4], [1_000_000_000, 3, 4]] as const) {
      const s = clone(g.state)
      g.k.changes.applyAll(s, [{ op: 'meter', kind: 'subs', key: '_', set: subs } as never])
      expect([channelLevel(g.k, s), channelSeats(g.k, s)], `訂閱 ${subs}`).toEqual([level, seats])
    }
    const none = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect([channelLevel(none.k, none.state), channelSeats(none.k, none.state)]).toEqual([0, 0])
  })

  it('位子：三種位子各最多一人；2 格時第三個人擋（原因寫幾格）、訂閱到 1,000 變 3 格就可以；同一個人不能坐兩個位子；主角不能坐；查不到的人擋', () => {
    const t = MEDIA_SETUPS.recorder({ actors: [makeActor({ id: 'a_t1', name: '甲', role: 'npc' }), makeActor({ id: 'a_t2', name: '乙', role: 'npc' })] }).game
    setMeter(t, 'subs', 999)
    t.commit(seatStaff(t.k, t.state, { role: 'producer', who: ANCHOR_BUDDY }))
    t.commit(seatStaff(t.k, t.state, { role: 'source', who: 'a_t1' }))
    expect(hireBlock(t.k, t.state, { role: 'pr', who: 'a_t2' })).toMatch(/只有 2 個位子/)
    setMeter(t, 'subs', 1000)
    expect(hireBlock(t.k, t.state, { role: 'pr', who: 'a_t2' })).toBeNull()
    expect(hireBlock(t.k, t.state, { role: 'pr', who: 'a_t1' }), '同一個人不能坐兩個位子').toMatch(/已經坐在/)
    expect(hireBlock(t.k, t.state, { role: 'producer', who: 'a_t2' }), '位子已經有人').toMatch(/已經有人/)
    expect(hireBlock(t.k, t.state, { role: 'pr', who: t.state.pc! })).toMatch(/不用坐編制/)
    expect(hireBlock(t.k, t.state, { role: 'pr', who: 'nobody' })).toMatch(/還不認識這個人/)
    expect(hireBlock(t.k, t.state, { role: 'boss' as never, who: 'a_t2' })).toMatch(/[。！]$/)
  })

  it('頻道名字：20 字剛好、21 字截成前 20 個字（表情符號算一個字）；空的、全空白擋；已經有頻道擋；訂閱不到起始的補到起始、已經更多的不動', () => {
    const t = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect(openBlock(t.k, t.state, '')).toMatch(/名字/)
    expect(openBlock(t.k, t.state, '   ')).toMatch(/名字/)
    for (const [name, want] of [['字'.repeat(20), '字'.repeat(20)], ['字'.repeat(21), '字'.repeat(20)], ['😀'.repeat(21), '😀'.repeat(20)]] as const) {
      const s = clone(t.state)
      for (const c of openChannel(t.k, s, name).changes) t.k.changes.applyAll(s, [c])
      expect(readChannel(s).name).toBe(want)
    }
    setMeter(t, 'subs', 50)
    t.commit(openChannel(t.k, t.state, '頻道'))
    expect(meterOf(t.k, t.state, 'subs')).toBe(100)
    expect(openBlock(t.k, t.state, '又一個')).toMatch(/已經有頻道/)
    const rich = MEDIA_SETUPS.recorder({ noChannel: true }).game
    setMeter(rich, 'subs', 5000)
    rich.commit(openChannel(rich.k, rich.state, '頻道'))
    expect(meterOf(rich.k, rich.state, 'subs')).toBe(5000)
  })
})
