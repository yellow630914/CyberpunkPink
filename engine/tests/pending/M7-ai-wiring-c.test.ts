// 驗收測試：dev/work/M7-ai-wiring-c.md（cpp-feature；要等 M7-economy-gaps 提交之後做）。不變式 1633、1634。
// 規格：TRADE 第 10 節；AI_TASKS 3.19 節（進店）、4.4 節；PROMPTS 5.8 節 flavor_shop；dev/adr/0027 第一、七節。
// 核心那一半已經做好（tests/shell/M7-ai-wiring.test.ts）：填表 k.forms、Game.fillForms、numbers: true 的表可以寫數字。
// 這一張只接 trade：今天的優惠（AI 從候選裡挑、給折扣與一句話；只往上加，不換掉架上的貨），買優惠的那一列。
// 世界用 testkit 的 TEST_WORLD（makeCityGame）：市場的商行 s_tw_stall。AI 用假的服務商。只驗格式、範圍與接線，不驗字的內容、不比對詞表。
// 做完把這個檔搬到 engine/tests/features/M7-ai-wiring-c.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import { FORM_FILL_ACTION } from '../../src'
import { checkout, planCheckout, quote, shopView } from '../../src/features/trade'
import { makeCityGame, observed } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeCityGame>['game']
const SHOP = 's_tw_stall'
const ofType = (events: Array<{ type: string; data: unknown }>, type: string) => events.filter((e) => e.type === type).map((e) => e.data as Rec)
const dealsOf = (g: G): Rec[] => (shopView(g.k, g.state, SHOP) as unknown as { deals: Rec[] }).deals
const nextDay = (g: G) => g.commit({ kind: 'system', action: 'test.sleep', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 24 * 60 }], outcome: { result: 'ok', summary: '過了一天。' } } as never)

describe('不變式 1633：今天的優惠 flavor_shop（trade 的填表；只往上加）', () => {
  it('登記：trade 的表（分組 on_demand、大小 S、submit_deals、numbers: true），可以填；欄位 deals：1～3 列，每列 item（從候選挑 1 個）、off（0～20）、title（≤16 字）、line（≤40 字）', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get('flavor_shop')
    expect(def).toMatchObject({ owner: 'trade', group: 'on_demand', size: 'S', submit: 'submit_deals', numbers: true })
    expect(typeof def!.apply).toBe('function')
    const f = def!.fields(game.state, { ref: SHOP }) as Rec
    expect(Object.keys(f)).toEqual(['deals'])
    expect(f.deals).toMatchObject({
      type: 'rows', min: 1, max: 3,
      of: { item: { type: 'pick', min: 1, max: 1 }, off: { type: 'int', min: 0, max: 20 }, title: { type: 'text', max: 16 }, line: { type: 'text', max: 40 } },
    })
    expect(f.deals.of.item.from.length).toBeGreaterThan(0)
    expect(f.deals.of.item.from.length).toBeLessThanOrEqual(20)
  })

  it('AI 關著：不發請求（form.skip off）；shopView 的 deals 是空的；架上照舊', async () => {
    const { game } = makeCityGame()
    const shelf = structuredClone(shopView(game.k, game.state, SHOP).shelf)
    const { events } = await observed(game, () => game.fillForms('flavor_shop', [SHOP]))
    expect(ofType(events, 'form.skip').filter((e) => e.form === 'flavor_shop')).toEqual([expect.objectContaining({ reason: 'off' })])
    expect(dealsOf(game)).toEqual([])
    expect(shopView(game.k, game.state, SHOP).shelf).toEqual(shelf)
  })

  it('AI 開著：填完今天有優惠（一份 form.fill）；每一筆是候選裡的貨、價錢＝一般買價 ×（100 − off）÷ 100 四捨五入、還有 1 個；架上原本的貨不變', async () => {
    const { game, fake } = makeCityGame({ fake: true })
    const shelf = structuredClone(shopView(game.k, game.state, SHOP).shelf)
    const from = (game.k.forms.get('flavor_shop')!.fields(game.state, { ref: SHOP }) as Rec).deals.of.item.from.map((o: Rec) => o.id)
    await game.fillForms('flavor_shop', [SHOP])
    expect(game.state.reports.filter((r) => r.action === FORM_FILL_ACTION)).toHaveLength(1)
    const deals = dealsOf(game)
    expect(deals.length).toBeGreaterThanOrEqual(1)
    for (const d of deals) {
      expect(from).toContain(d.item)
      const normal = quote(game.k, game.state, SHOP, d.item, 'buy').price
      expect(d.price).toBe(Math.max(1, Math.round((normal * (100 - d.off)) / 100)))
      expect(d.price).toBeGreaterThanOrEqual(Math.floor(normal * 0.8))
      expect(d.left).toBe(1)
      expect(typeof d.title).toBe('string')
    }
    expect(shopView(game.k, game.state, SHOP).shelf).toEqual(shelf)
    const req = fake!.requestsFor('flavor_shop')[0]!
    expect(req).toBeDefined()
  })

  it('同一天再叫一次不再問（input 是 null）；隔天沒有優惠、可以再問', async () => {
    const { game, fake } = makeCityGame({ fake: true })
    await game.fillForms('flavor_shop', [SHOP])
    const first = structuredClone(dealsOf(game))
    const def = game.k.forms.get('flavor_shop')!
    expect(def.input(game.state, { ref: SHOP })).toBeNull()
    await game.fillForms('flavor_shop', [SHOP])
    expect(fake!.requestsFor('flavor_shop')).toHaveLength(1)
    expect(dealsOf(game)).toEqual(first)
    nextDay(game)
    expect(dealsOf(game)).toEqual([])
    expect(def.input(game.state, { ref: SHOP })).not.toBeNull()
  })

  it('refine：同一件貨兩筆過不了；查不到的店 input 是 null', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get('flavor_shop')!
    const item = (def.fields(game.state, { ref: SHOP }) as Rec).deals.of.item.from[0].id
    const row = { item: [item], off: 5, title: '今天的', line: '剛到的貨。' }
    expect(game.k.forms.check(def, game.state, { ref: SHOP }, { deals: [row] }).problems).toEqual([])
    expect(game.k.forms.check(def, game.state, { ref: SHOP }, { deals: [row, { ...row, off: 10 }] }).problems.length).toBeGreaterThan(0)
    expect(def.input(game.state, { ref: 's_no_such_shop' })).toBeNull()
  })
})

describe('不變式 1634：買優惠（購物車那一列寫 deal: true）', () => {
  it('照優惠的價錢扣錢、只能買 1 個；買過之後那一筆剩 0，再買擋下（原因一句話）', async () => {
    const { game } = makeCityGame({ fake: true })
    await game.fillForms('flavor_shop', [SHOP])
    const d = dealsOf(game)[0]!
    const cred = game.state.money.cred
    expect(planCheckout(game.k, game.state, SHOP, { buy: [{ item: d.item, qty: 2, deal: true } as never], pay: 'cred' }).problems.length).toBeGreaterThan(0)
    game.commit(checkout(game.k, game.state, SHOP, { buy: [{ item: d.item, qty: 1, deal: true } as never], pay: 'cred' }))
    expect(cred - game.state.money.cred).toBe(d.price)
    expect(dealsOf(game).find((x) => x.item === d.item)!.left).toBe(0)
    const again = planCheckout(game.k, game.state, SHOP, { buy: [{ item: d.item, qty: 1, deal: true } as never], pay: 'cred' })
    expect(again.problems.length).toBeGreaterThan(0)
    expect(typeof again.problems[0]).toBe('string')
  })
})
