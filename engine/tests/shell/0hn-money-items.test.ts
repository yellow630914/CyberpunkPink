// 待修 0hn（dev/work/0hn-money-items.md）：錢、物品與正文對不上。使用者 2026-12-11 裁決：引擎先定價錢與有沒有拿到，正文照結果寫，不加提示詞規則。
//   價錢：自由行動 <goods>／<prices> 的價錢照這個地方的價（店裡是店價並帶今天剩幾個，街上是這一區行情的街邊價），貨架與扣款一致（trade 的 localOffer）。
//   件數：付款的件數最多算到玩家話裡寫的數量（askedQty）：大成功多掉的一罐是白撿的。
//   殺價：結果由規則表定，判定的請求帶 <outcomes>、轉折不收；注入資料 here 多一行物價。
// 全部用假的服務商與測試自帶的最小假資料，不打真的 API。新不變式3089：價錢照所在地（localOffer）；付款件數不超過玩家寫的數量；結果由規則表定的行動判定帶 <outcomes> 且轉折不收；here 有物價那一行；提示詞 0.3.26。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { favorsFeature } from '../../src/features/favors'
import { lewdFeature } from '../../src/features/lewd'
import { dealPrice, localOffer, quote, stockOf, tradeFeature } from '../../src/features/trade'
import { JUDGE_GOODS_RULE, JUDGE_OUTCOMES_RULE, settledOutcomes } from '../../src/shell/ai/freeAction'
import { goodsLines, askedQty, reconcileSpend, rewardGoods, rewardStaples } from '../../src/shell/ai/rewardFormat'
import { herePriceRow } from '../../src/shell/ai/promptData'
import { CITY_PC, METER_CONTENT, makeGame, makeWorldGame, meterFeature, testMeter } from '../../src/testkit'
import { arrive } from '../../src/features/world'
import type { ReportDraft } from '../../src'
import { inputOf } from '../../src/shell/ai/fakeProvider'
import { prepareAction } from '../../src'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { sectionOf } from '../../src/shell/ai/fakeProvider'

type Rec = Record<string, any>
const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec

const item = (id: string, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category: 'consumable', grade: 1, size: 0, legal: 'free', ...more })
const ITEMS = [
  item('i_coffee', { name: '咖啡', trade_category: 'food', price: 5 }),
  item('i_soda', { name: '汽水', trade_category: 'food', price: 5 }),
  item('i_ration', { name: '糰糧', trade_category: 'food', price: 8 }),
  item('i_lamp', { name: '頭燈', trade_category: 'daily', price: 30 }),
]
const BARGAIN = { id: 'bargain', name: '殺價', desc: '殺價。', attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 15, max_minutes: 60, owner: 'trade' }
const pack = (): ContentPack => ({
  id: 'hn_test',
  content: {
    skill: [{ id: 'negotiate', name: '交涉', attr: 'charm', desc: '講價。' }, { id: 'seduce', name: '誘惑', attr: 'charm', desc: '撒嬌。' }, { id: 'intimidate', name: '威嚇', attr: 'resolve', desc: '施壓。' }],
    // 甲區：食物行情 ×1.10（5 → 5.5 → 6）
    district: [{ id: 'd_hn', name: '甲區', market: { food: 1.1 } }],
    block: [{ id: 'b_hn', district: 'd_hn', name: '糖街', facilities: { F1: { type: 'fac_shop', name: '超商' } } }],
    item: structuredClone(ITEMS),
    shop_type: [{ id: 't_hn', name: '超商', catalog: ['weapon'], buys: ['consumable'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 }],
    // 超商固定上架咖啡；站在 b_hn 的 F1 上對得到
    shop: [{ id: 's_hn', type: 't_hn', name: '桃子屋', district: 'd_hn', block: 'b_hn', facility: 'F1', fixed: ['i_coffee'] }],
    action_kind: [structuredClone(BARGAIN)],
  } as never,
})
const DISTRICTS: Feature = { id: 'test_districts', install: (k: Kernel) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }
const BLOCKS: Feature = { id: 'test_blocks', install: (k: Kernel) => k.content.defineKind({ kind: 'block', owner: 'test', validate: () => [] }) }
const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 }),
]
const mkFull = (fake?: FakeProviderOpts) => makeGame({
  features: [meterFeature(...METERS), DISTRICTS, BLOCKS, lewdFeature, favorsFeature, tradeFeature],
  content: [METER_CONTENT, pack()],
  patch: { money: { cred: 1000, cash: 1000 } },
  ...(fake ? { fake } : {}),
})
const mk = () => mkFull().game
const at = (g: ReturnType<typeof mk>, loc: Rec): void => { g.state.location = loc as never }

describe('0hn localOffer：價錢照所在地', () => {
  it('街上（不在店裡）：目錄價乘這一區的食物行情（5 × 1.10 = 5.5 → 6）；沒有行情的類別照目錄價；沒有定價的東西沒有價錢', () => {
    const g = mk()
    at(g, { district: 'd_hn' })
    expect(localOffer(g.k, g.state, 'i_coffee')).toEqual({ price: 6 })
    expect(localOffer(g.k, g.state, 'i_lamp')).toEqual({ price: 30 })
    expect(localOffer(g.k, g.state, 'i_nope')).toBeUndefined()
    at(g, {})
    expect(localOffer(g.k, g.state, 'i_coffee')).toEqual({ price: 5 })
  })
  it('站在店的設施上、店今天上架它：就是貨架上的價（quote）與今天剩幾個；店沒上架的東西還是街邊價', () => {
    const g = mk()
    at(g, { district: 'd_hn', block: 'b_hn', facility: 'F1' })
    const shelf = quote(g.k, g.state, 's_hn', 'i_coffee', 'buy').price
    const row = stockOf(g.k, g.state, 's_hn').find((r) => r.item === 'i_coffee')!
    expect(shelf).toBe(6)
    expect(localOffer(g.k, g.state, 'i_coffee')).toEqual({ price: shelf, shop: { id: 's_hn', name: '桃子屋', left: row.left } })
    expect(localOffer(g.k, g.state, 'i_soda')).toEqual({ price: 6 })
    // 今天有優惠的照優惠價
    expect(dealPrice(g.k, g.state, 's_hn', 'i_coffee')).toBeNull()
  })
})

describe('0hn <goods>、<prices>、物價那一行', () => {
  it('rewardGoods 給了狀態就照所在地的價；站在店裡多帶店名與剩幾個，賣完了寫賣完；沒給狀態照目錄價', () => {
    const g = mk()
    at(g, { district: 'd_hn', block: 'b_hn', facility: 'F1' })
    const [coffee] = rewardGoods(g.k, ['買一罐咖啡'], g.state)
    expect(coffee).toMatchObject({ id: 'i_coffee', price: 6, shop: { name: '桃子屋' } })
    expect(goodsLines([coffee!])).toMatch(/^i_coffee：咖啡（標價 6 元；桃子屋今天還剩 \d+ 個）$/)
    expect(goodsLines([{ id: 'i_coffee', name: '咖啡', price: 6, shop: { name: '桃子屋', left: 0 } }])).toBe('i_coffee：咖啡（標價 6 元；桃子屋今天賣完了）')
    expect(rewardGoods(g.k, ['買一罐咖啡'])[0]).toEqual({ id: 'i_coffee', name: '咖啡', price: 5 })
    at(g, { district: 'd_hn' })
    expect(goodsLines(rewardGoods(g.k, ['買一罐咖啡'], g.state))).toBe('i_coffee：咖啡（標價 6 元）')
  })
  it('rewardStaples 與 here 的物價那一行：最便宜的三樣日常食物，照所在地的價', () => {
    const g = mk()
    at(g, { district: 'd_hn' })
    expect(rewardStaples(g.k, g.state).map((x) => `${x.id}:${x.price}`)).toEqual(['i_coffee:6', 'i_soda:6', 'i_ration:9'])
    expect(herePriceRow(g.k, g.state)).toBe('物價：咖啡 6、汽水 6、糰糧 9')
    at(g, {})
    delete (g.state as Rec).location
    expect(herePriceRow(g.k, g.state)).toBeUndefined()
  })
})

describe('0hn 付款的件數：大成功多掉的是白撿的', () => {
  const soda = { id: 'i_soda', name: '汽水', price: 5 }
  const pay = (amount: number) => ({ kind: 'cash', amount })
  const two = { kind: 'item', id: 'i_soda', qty: 2 }
  it('askedQty：名字前面緊接的「數字＋量詞」；中文數字、阿拉伯數字、十幾；沒寫數量是 undefined', () => {
    expect(askedQty('在販賣機買一罐汽水', '汽水')).toBe(1)
    expect(askedQty('買兩罐熱咖啡', '咖啡')).toBe(2)
    expect(askedQty('買 3 瓶汽水', '汽水')).toBe(3)
    expect(askedQty('買十二罐汽水', '汽水')).toBe(12)
    expect(askedQty('買汽水', '汽水')).toBeUndefined()
    expect(askedQty('汽水', '汽水')).toBeUndefined()
    expect(askedQty('買糰糧', '汽水')).toBeUndefined()
  })
  it('玩家要一罐、拿到兩罐：只收一罐的錢；玩家要兩罐、拿到兩罐：收兩罐；沒寫數量：照拿到的', () => {
    expect(reconcileSpend([pay(-10), two], [soda], '在販賣機買一罐汽水')).toEqual([pay(-5), two])
    expect(reconcileSpend([pay(-5), two], [soda], '在販賣機買兩罐汽水')).toEqual([pay(-10), two])
    expect(reconcileSpend([pay(-5), two], [soda], '在販賣機買汽水')).toEqual([pay(-10), two])
    expect(reconcileSpend([pay(-5), two], [soda])).toEqual([pay(-10), two])
  })
})

describe('0hn 殺價：結果由規則表定，判定看得到', () => {
  it('settledOutcomes：殺價每一種成功程度的結果都寫出來（失敗是價錢不變）；一般的行動是空的', () => {
    const g = mk()
    at(g, { district: 'd_hn' })
    const pending = prepareAction(g.k, g.state, { kind: 'bargain', shop: 's_hn', method: 'haggle' } as never)
    const lines = settledOutcomes(g.k, g.state, pending)
    expect(lines).toHaveLength(4)
    expect(lines.find((l) => l.startsWith('失敗'))).toContain('價錢不變')
    expect(lines.find((l) => l.startsWith('大成功'))).toContain('×0.8')
    const free = prepareAction(g.k, g.state, { kind: 'free', text: '四處看看' } as never)
    expect(settledOutcomes(g.k, g.state, free)).toEqual([])
  })
})

describe('0hn 殺價整條鏈：判定帶 <outcomes>，AI 編的轉折不進報告', () => {
  it('judge 的請求有 <outcomes>、system 有 JUDGE_OUTCOMES_RULE；判定交的轉折（價錢高了一截）不收，報告與摘要都沒有它', async () => {
    const twist = '攤主說今天價錢比剛才高了一截。'
    const { game, fake } = mkFull({ byTask: { judge: [{ json: { degree: 'fail', dc: 13, reason: '攤主不吃這一套。', twist, minutes: 15, new_person: false } }] } })
    const r = await game.act({ kind: 'bargain', shop: 's_hn', method: 'haggle' } as never)
    expect(r.status).toBe('applied')
    const req = fake!.requestsFor('judge')[0]!
    expect(sectionOf(req, 'outcomes')).toContain('失敗：')
    expect(req.system).toContain(JUDGE_OUTCOMES_RULE)
    const rep = r.reports[0]!
    // 判定的原文留在鏈的紀錄（attempts.raw）；進報告的只有理由，轉折是空的
    expect(JSON.stringify(rep.timeline)).not.toContain('高了一截')
    expect(rep.outcome.summary).not.toContain('高了一截')
    expect(rep.narration?.results?.join('')).toContain('殺價')
  })
})

describe('0hn 整條鏈：汽水大成功多掉一罐，只收玩家要的那一罐的錢', () => {
  const SHOP: ContentPack = {
    id: 'hn_shop',
    content: {
      district: [{ id: 'hn_d', name: '甜區', grade: 1, blocks: ['hn_sweet'] }],
      block: [{ id: 'hn_sweet', district: 'hn_d', name: '糖街', kind: 'block', map: 'm_tw_tower', facilities: { F1: { type: 'fac_shop', name: '販賣機' } } }],
      item: [{ id: 'i_hn_soda', name: '汽水', desc: '一罐汽水。', category: 'consumable', trade_category: 'food', grade: 1, size: 0, legal: 'free', price: 5 }],
    } as never,
  }
  const run = async (text: string, items: Rec[]) => {
    const judge = (req: Parameters<typeof inputOf>[0]) => {
      const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
      return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '又多滾出一罐沒人取走的。', twist: '', minutes: 10 } }
    }
    const reply = { json: { items } }
    const t = makeWorldGame({ content: [SHOP], pc: CITY_PC as never, promptDefaults: PROMPT_DEFAULTS, fake: { byTask: { judge: [judge as never], reward: [reply as never] } } })
    t.game.commit(arrive(t.game.k, t.game.state, 'hn_sweet', 'E1'))
    t.game.commit({ kind: 'event', action: 'test.cash', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: 100 }], outcome: { result: 'ok', summary: '身上帶點零錢' } } as ReportDraft)
    const cash = t.game.state.money.cash
    const r = await t.game.act({ kind: 'free', text })
    return { r, spent: cash - t.game.state.money.cash, game: t.game }
  }
  const soda2 = (text: string) => [{ kind: 'cash', amount: -10, from: { source: 'player', quote: text } }, { kind: 'item', id: 'i_hn_soda', qty: 2, from: { source: 'player', quote: text } }]
  it('要一罐、拿到兩罐：扣 5、背包 +2；要兩罐、拿到兩罐：扣 10', async () => {
    const one = await run('在販賣機買一罐汽水', soda2('買一罐汽水'))
    expect(one.spent).toBe(5)
    expect(one.r.reports[0]!.narration!.results).toEqual(expect.arrayContaining(['失去：現金 5']))
    expect(one.game.state.inventory.find((s) => s.id === 'i_hn_soda')?.qty).toBe(2)
    const two = await run('在販賣機買兩罐汽水', soda2('買兩罐汽水'))
    expect(two.spent).toBe(10)
  })
})

describe('0hn 預設資料與規則的字', () => {
  it('judge.json 的 goods、outcomes 和程式一字不差；版本 0.3.26', () => {
    expect(readJson('tasks/judge.json').sections.goods).toBe(JUDGE_GOODS_RULE)
    expect(readJson('tasks/judge.json').sections.outcomes).toBe(JUDGE_OUTCOMES_RULE)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(readJson('version.json').version)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })
})
