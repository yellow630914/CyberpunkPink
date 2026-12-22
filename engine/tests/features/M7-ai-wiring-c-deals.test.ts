// M7-ai-wiring-c 的補充（trade 自己的測試；不變式 1633、1634 的細節）：狀態讀寫、候選、同車一般買加買優惠、不動架上的貨、被趕出去的店。
// 只驗格式、範圍與接線，不驗字的內容。

import { describe, expect, it } from 'vitest'
import { checkout, dealCandidates, dealPrice, planCheckout, quote, shopView, stockOf, tradeOf } from '../../src/features/trade'
import { tradeChange } from '../../src/features/trade/model'
import { makeCityGame } from '../../src/testkit'

type Rec = Record<string, any>
const SHOP = 's_tw_stall'
const DAY = 24 * 60

/** 假的服務商交固定的一份（挑候選的前幾個，折扣照給）。 */
function dealGame(offs: number[]) {
  const probe = makeCityGame()
  const ids = dealCandidates(probe.game.k, probe.game.state, SHOP).map((c) => c.id)
  const deals = offs.map((off, i) => ({ item: [ids[i]], off, title: `優惠${i}`, line: '今天的。' }))
  return { ...makeCityGame({ fake: { byTask: { flavor_shop: [{ json: { deals } }] } } }), ids }
}

describe('狀態：state.ext.trade.deals', () => {
  it('tradeOf 把格式不對的那一筆丟掉；tradeChange 只留今天的、空的不寫', () => {
    const { game } = makeCityGame()
    const day = game.state.time.day
    game.state.ext.trade = {
      deals: {
        a: { day, rows: [{ item: 'x', off: 5, title: 't', line: 'l', sold: false }, { item: 'x', off: 21, title: 't', line: 'l', sold: false }, { item: 'x', off: 1.5, title: 't', line: 'l', sold: false },
          { item: 'x', off: 5, title: 7, line: 'l', sold: false }, { item: 'x', off: 5, title: 't', line: 'l', sold: 'no' }] },
        b: { day: day - 1, rows: [{ item: 'y', off: 0, title: 't', line: 'l', sold: true }] },
        c: { day, rows: [{ item: 'z', off: 99, title: 't', line: 'l', sold: false }] },
      },
    }
    const t = tradeOf(game.state)
    expect(Object.keys(t.deals).sort()).toEqual(['a', 'b'])
    expect(t.deals.a!.rows).toEqual([{ item: 'x', off: 5, title: 't', line: 'l', sold: false }])
    const ch = tradeChange(game.state, t, 5) as unknown as { value: Rec | null }
    expect(Object.keys(ch.value!.deals)).toEqual(['a'])
    expect(tradeChange(game.state, { ...t, deals: { b: t.deals.b! } }, 5)).toMatchObject({ value: null })
  })
})

describe('候選', () => {
  it('同一天同一店每次一樣、最多 20 個、都是這種店賣得出的貨；隔天可以不一樣', () => {
    const { game } = makeCityGame()
    const a = dealCandidates(game.k, game.state, SHOP).map((c) => c.id)
    expect(dealCandidates(game.k, game.state, SHOP).map((c) => c.id)).toEqual(a)
    expect(a.length).toBeGreaterThan(0)
    expect(a.length).toBeLessThanOrEqual(20)
    expect(dealCandidates(game.k, game.state, 's_no_such_shop')).toEqual([])
  })
})

describe('0lm-B 優惠一定比架上便宜', () => {
  it('打 1% 這種四捨五入會吃掉的折扣：優惠價仍比一般買價少至少 1 元（不低於 1）（r47 困惑：優惠和架上一樣價）', async () => {
    const { game, ids } = dealGame([1])
    await game.fillForms('flavor_shop', [SHOP])
    const item = ids[0]!
    const normal = quote(game.k, game.state, SHOP, item, 'buy').price
    const dp = dealPrice(game.k, game.state, SHOP, item)!
    if (normal > 1) expect(dp).toBeLessThan(normal)
    expect(dp).toBeGreaterThanOrEqual(1)
  })
})

describe('買優惠', () => {
  it('同一車可以一列一般、一列優惠（同一樣貨）；優惠不動架上的件數與賣掉幾個', async () => {
    const { game, ids } = dealGame([20])
    await game.fillForms('flavor_shop', [SHOP])
    const item = ids[0]!
    const row = stockOf(game.k, game.state, SHOP).find((r) => r.item === item)
    const shelfBefore = shopView(game.k, game.state, SHOP).shelf.find((r) => r.item === item)
    // 架上沒有這一樣時，優惠照樣買得到（優惠不查架上）
    const normal = quote(game.k, game.state, SHOP, item, 'buy').price
    const dp = dealPrice(game.k, game.state, SHOP, item)!
    expect(dp).toBe(Math.max(1, Math.round(normal * 0.8)))
    // 不變式 4402：優惠卡帶原價（同一間店這一刻的一般買價）
    expect(shopView(game.k, game.state, SHOP).deals[0]).toMatchObject({ price: dp, normal })
    game.state.money.cred = 100000
    const cart = { buy: [{ item, qty: 1, deal: true }, ...(row ? [{ item, qty: 1 }] : [])], pay: 'cred' as const }
    const plan = planCheckout(game.k, game.state, SHOP, cart as never)
    expect(plan.problems).toEqual([])
    expect(plan.buyTotal).toBe(dp + (row ? normal : 0))
    const before = game.state.money.cred
    game.commit(checkout(game.k, game.state, SHOP, cart as never))
    expect(before - game.state.money.cred).toBe(dp + (row ? normal : 0))
    const after = stockOf(game.k, game.state, SHOP).find((r) => r.item === item)
    // 賣掉的件數只算一般的那一列
    expect(after?.sold ?? 0).toBe(row ? 1 : 0)
    if (shelfBefore) expect(shopView(game.k, game.state, SHOP).shelf.find((r) => r.item === item)!.left).toBe(shelfBefore.left - 1)
    expect(shopView(game.k, game.state, SHOP).deals[0]).toMatchObject({ item, left: 0 })
    expect(shopView(game.k, game.state, SHOP).deals[0]!.block).toMatch(/已經賣掉了/)
  })

  it('沒有這一筆優惠的貨、兩列優惠合起來超過 1 個：擋下，原因一句話', async () => {
    const { game, ids } = dealGame([5])
    await game.fillForms('flavor_shop', [SHOP])
    const other = ids[1]!
    const none = planCheckout(game.k, game.state, SHOP, { buy: [{ item: other, qty: 1, deal: true }], pay: 'cred' } as never)
    expect(none.problems).toEqual([expect.stringMatching(/沒有.*的優惠/)])
    const two = planCheckout(game.k, game.state, SHOP, { buy: [{ item: ids[0]!, qty: 1, deal: true }, { item: ids[0]!, qty: 1, deal: true }], pay: 'cred' } as never)
    expect(two.problems[0]).toMatch(/只能買一個/)
    const bad = planCheckout(game.k, game.state, SHOP, { buy: [{ item: ids[0]!, qty: 1, deal: 'yes' }], pay: 'cred' } as never)
    expect(bad.problems.length).toBeGreaterThan(0)
  })

  it('隔天優惠不見：買優惠擋下；店今天不做生意（被趕出去）時問不了', async () => {
    const { game, ids } = dealGame([5])
    await game.fillForms('flavor_shop', [SHOP])
    game.commit({ kind: 'system', action: 'test.sleep', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: DAY }], outcome: { result: 'ok', summary: '過了一天。' } } as never)
    expect(planCheckout(game.k, game.state, SHOP, { buy: [{ item: ids[0]!, qty: 1, deal: true }], pay: 'cred' } as never).problems.length).toBeGreaterThan(0)
    game.state.ext.trade = { closed: { [SHOP]: game.state.time.day } }
    expect(game.k.forms.get('flavor_shop')!.input(game.state, { ref: SHOP })).toBeNull()
  })
})
