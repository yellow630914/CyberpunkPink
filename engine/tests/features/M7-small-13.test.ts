// M7-small-13：商店的商品池算進設計圖成品（IMP-43 問題 2）、家用機娘「看家」的條件 home_staff（DOC-EV9 Q2）。
// 規格：TRADE 2 節「成品進商品池」、ITEMS 3.5 節（stock）、DOWNTIME 7.8、7.10 節、DATA 1.3 節；dev/work/M7-small-13.md；dev/adr/0068；不變式 2668～2671。
// 內容與替身都是測試自帶的最小假資料：一組零件、八張設計圖（武器三、護甲兩、服裝一、義體兩）、五種店。
// 家的那一半沿用 M7-npc-gaps 的小世界（一條街、一個兩級的住處）。

import { describe, expect, it } from 'vitest'
import type { Condition, ConditionCtx, ContentPack, ReportDraft } from '../../src'
import { productPrice, toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { gearFeature } from '../../src/features/gear'
import { activeJobs, fire, hire, homeFeature, reflash, readHome, rentDraft } from '../../src/features/home'
import { billsFeature } from '../../src/features/bills'
import { restFeature } from '../../src/features/rest'
import { buyBlock, candidatesOf, checkout, productItem, productPoolCategory, quote, shopView, stockOf, tradeFeature } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ===================================================================================================================
// 商店的商品池
// ===================================================================================================================

const SHOP_STREET: Rec = {
  id: 'm_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '攤位' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
const part = (id: string, type: string, price: number, over: Rec = {}): Rec => ({
  id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...over,
})
const PARTS: Rec[] = [
  part('pt_barrel', 'barrel', 200), part('pt_action', 'action', 200), part('pt_plate', 'plate', 150), part('pt_act', 'actuator', 150), part('pt_chip', 'chip', 300),
]
const bp = (id: string, over: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, brand: 'hz', grade: 2, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], ...over })
const GUN = { kind: 'weapon', class: 'pistol', carry: 'side', require: [{ type: 'barrel' }, { type: 'action' }], stock: { barrel: 'pt_barrel', action: 'pt_action' } }
const BLUEPRINTS: Rec[] = [
  bp('bp_pistol', { ...GUN, name: '手槍' }),
  bp('bp_rifle', { ...GUN, name: '步槍', grade: 4, carry: 'main' }),
  bp('bp_smg', { ...GUN, name: '沒有原廠組合的衝鋒槍', stock: undefined }),
  bp('bp_vest', { kind: 'armor', name: '防彈衣', armor: 1, covers: ['armor'], weight_class: 'medium', require: [{ type: 'plate' }], stock: { plate: 'pt_plate' } }),
  bp('bp_shirt', { kind: 'armor', name: '襯衫', grade: 1, armor: 0, covers: ['upper'], weight_class: 'light', require: [{ type: 'plate' }], stock: { plate: 'pt_plate' } }),
  bp('bp_arm', {
    kind: 'cyberware', name: '義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, require: [{ type: 'plate' }, { type: 'actuator' }], stock: { plate: 'pt_plate', actuator: 'pt_act' },
  }),
  bp('bp_eye', { kind: 'cyberware', name: '軍規義眼', grade: 4, slot: 'eye', invasiveness: 'light', sink_cost: 3, require: [{ type: 'chip' }], stock: { chip: 'pt_chip' } }),
]
const ITEMS: Rec[] = [{ id: 'i_knife', name: '小刀', desc: '一把小刀。', category: 'weapon', grade: 1, size: 1, legal: 'free', price: 50 }]
const type = (id: string, catalog: string[], gradeMax: number): Rec => ({ id, name: id, catalog, buys: [], grade_max: gradeMax, cash: true, shop_mult: 1, temper: 0 })
const SHOP_TYPES: Rec[] = [
  type('t_gun', ['weapon', 'armor', 'part'], 3), // 槍店：catalog 有 part，義體成品不能因此進來
  type('t_black', ['weapon', 'part'], 4),
  type('t_cyber', ['mech', 'part', 'blueprint'], 3),
  type('t_apparel', ['clothing', 'accessory'], 3),
  type('t_food', ['food'], 5),
]
const shop = (id: string, t: string, over: Rec = {}): Rec => ({ id, type: t, name: id, district: 'd_hive', ...over })
const SHOPS: Rec[] = [shop('s_gun', 't_gun'), shop('s_black', 't_black'), shop('s_cyber', 't_cyber'), shop('s_apparel', 't_apparel'), shop('s_food', 't_food')]

const tradePack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }],
    skill: [{ id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }],
    weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: ['concealable'], attr: 'reflex', skill: 'firearms' }],
    special_map: [structuredClone(SHOP_STREET)],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_shop', name: '攤位' } } }],
    part: structuredClone(PARTS), blueprint: structuredClone(BLUEPRINTS), item: structuredClone(ITEMS), shop_type: structuredClone(SHOP_TYPES), shop: structuredClone(SHOPS),
    // 一次把商品池全部列出來（list_size 預設 6～10，池子比它大就只抽一部分）
    trade_rule: [{ id: 'default', list_size: [50, 50] }],
  }
  patch(c)
  return { id: 'm7s13_trade', content: c as unknown as ContentPack['content'] }
}
const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 }),
]
const mkTrade = (pack: ContentPack = tradePack()) =>
  makeGame({ features: [meterFeature(...METERS), characterFeature, worldFeature, gearFeature, tradeFeature], content: [METER_CONTENT, pack], seed: 7, patch: { money: { cred: 100000, cash: 5000 } } }).game
type TG = ReturnType<typeof mkTrade>
const pool = (g: TG, t: string): string[] => candidatesOf(g.k, g.k.content.get('shop_type', t) as never).map((i) => i.id)
// 這份只看物品與設計圖成品；單顆零件另外上架（0mo，不變式 4511）
const goods = (g: TG, s: string) => stockOf(g.k, g.state, s).filter((r) => !g.k.content.has('part', r.item))
const shelf = (g: TG, s: string): string[] => goods(g, s).map((r) => r.item)

describe('不變式 2668：商品池把有 stock 的設計圖成品也算進去，篩選跟物品一樣', () => {
  it('合條件的店列得出成品：武器與護甲進槍店（和物品一起），標價是 productPrice', () => {
    const g = mkTrade()
    expect(pool(g, 't_gun')).toEqual(['bp_pistol', 'bp_vest', 'i_knife'])
    expect(shelf(g, 's_gun')).toEqual(['bp_pistol', 'bp_vest', 'i_knife'])
    for (const id of ['bp_pistol', 'bp_vest']) {
      const it = candidatesOf(g.k, g.k.content.get('shop_type', 't_gun') as never).find((i) => i.id === id)!
      expect(it.price).toBe(productPrice(g.k.content, id))
      expect(productItem(g.k, id)!.price).toBe(it.price)
      // 報價的第一步（目錄價）就是 productPrice；店家倍率 1、區倍率 1，所以實付也是
      const q = quote(g.k, g.state, 's_gun', id, 'buy')
      expect(q.steps[0]!.value).toBe(productPrice(g.k.content, id))
      expect(q.price).toBe(productPrice(g.k.content, id))
    }
    expect(productPrice(g.k.content, 'bp_pistol')).toBe(480) // (200 + 200) × 1.2
    expect(shopView(g.k, g.state, 's_gun').shelf.filter((r) => !g.k.content.has('part', r.item)).map((r) => [r.item, r.price])).toEqual([['bp_pistol', 480], ['bp_vest', 180], ['i_knife', 50]])
  })

  it('不合條件的店不列：類別對不上（食物店、服飾店不賣武器）、等級超過 grade_max、沒有 stock', () => {
    const g = mkTrade()
    const products = ['bp_pistol', 'bp_rifle', 'bp_smg', 'bp_vest', 'bp_shirt', 'bp_arm', 'bp_eye']
    expect(shelf(g, 's_food')).toEqual([])
    expect(shelf(g, 's_apparel')).not.toEqual(expect.arrayContaining(['bp_pistol']))
    // 等級：步槍 IV 級，槍店（III 級以內）沒有；黑市（IV 級）有
    expect(shelf(g, 's_gun')).not.toContain('bp_rifle')
    expect(shelf(g, 's_black')).toEqual(['bp_pistol', 'bp_rifle', 'i_knife'])
    // 沒有 stock 的設計圖定不了價，哪一間都不列
    for (const s of SHOPS) expect(shelf(g, s.id)).not.toContain('bp_smg')
    // 每一張有 stock 的成品至少有一間店列得出來（除了這組店不賣的：軍規義眼 IV 級，義體店只到 III）
    const listed = new Set(SHOPS.flatMap((s) => shelf(g, s.id)))
    expect(products.filter((id) => !listed.has(id))).toEqual(['bp_smg', 'bp_eye'])
  })

  it('篩選只看類別與等級：物品的清單不變；整個池子照 id 排好（亂數才穩定）；同一天看幾次一樣', () => {
    const g = mkTrade()
    expect(pool(g, 't_gun')).toEqual([...pool(g, 't_gun')].sort())
    expect(shelf(g, 's_gun')).toEqual(shelf(g, 's_gun'))
    // 沒有任何設計圖的內容（沒有 blueprint 這一類）：池子只有物品
    const bare = mkTrade(tradePack((c) => { c.blueprint = []; c.part = [] }))
    expect(pool(bare, 't_gun')).toEqual(['i_knife'])
  })

  it('一件成品 1 個；買得到：背包多一疊帶原廠組合與 uid 的，不用 fixed_products', () => {
    const g = mkTrade()
    expect(goods(g, 's_gun').map((r) => [r.item, r.total])).toEqual([['bp_pistol', 1], ['bp_vest', 1], ['i_knife', 1]])
    expect(buyBlock(g.k, g.state, 's_gun', 'bp_pistol')).toBeNull()
    const cred = g.state.money.cred
    g.commit(checkout(g.k, g.state, 's_gun', { buy: [{ item: 'bp_pistol', qty: 1 }], pay: 'cred' }))
    expect(g.state.money.cred).toBe(cred - 480)
    expect(g.state.inventory).toEqual([{ id: 'bp_pistol', qty: 1, data: { uid: 'pr1', parts: { barrel: 'pt_barrel', action: 'pt_action' }, quality: 'standard', state: 'new' } }])
    expect(buyBlock(g.k, g.state, 's_gun', 'bp_pistol')).toContain('賣完')
  })
})

describe('不變式 2669：成品用自己的類別比對 catalog（義體是 mech、服裝是 clothing），不照成品的 part', () => {
  it('槍店的 catalog 有 part，義體成品也不進；義體只進 mech 的店，而且受 grade_max 限制', () => {
    const g = mkTrade()
    expect(shelf(g, 's_gun')).not.toContain('bp_arm')
    expect(shelf(g, 's_black')).not.toContain('bp_arm')
    expect(shelf(g, 's_cyber')).toEqual(['bp_arm']) // 軍規義眼 IV 級超過 III
    // 義體成品也是一件 1 個（成品的 category 是 part，不能照零件的 2～5 個）
    expect(goods(g, 's_cyber').map((r) => [r.item, r.total])).toEqual([['bp_arm', 1]])
    // 冷庫 IV 級、catalog 有 mech：軍規義眼進得去
    const cold = mkTrade(tradePack((c) => { c.shop_type!.push(type('t_cold', ['mech', 'part'], 4)); c.shop!.push(shop('s_cold', 't_cold')) }))
    expect(shelf(cold, 's_cold')).toEqual(['bp_arm', 'bp_eye'])
    expect(productItem(cold.k, 'bp_arm')).toMatchObject({ category: 'part', tags: ['product', 'cyberware'] }) // 成品本身的類別沒變
    expect(['weapon', 'armor', 'cyberware'].map((kind) => productPoolCategory({ kind: kind as never }))).toEqual(['weapon', 'armor', 'mech'])
    expect(productPoolCategory({ kind: 'armor', armor: 0 })).toBe('clothing')
  })

  it('護甲 0 的服裝只進服飾店（clothing），不進槍店的 armor', () => {
    const g = mkTrade()
    expect(shelf(g, 's_apparel')).toEqual(['bp_shirt'])
    expect(shelf(g, 's_gun')).not.toContain('bp_shirt')
    expect(shelf(g, 's_gun')).toContain('bp_vest')
  })

  it('件數：武器照 stock_by_category（規則可以改），義體成品不受零件 2～5 個的影響，永遠 1 個', () => {
    const g = mkTrade(tradePack((c) => { c.trade_rule = [{ id: 'default', list_size: [50, 50], stock_by_category: { weapon: [3, 3] } }]; c.shop_type!.push(type('t_all', ['weapon', 'mech'], 3)); c.shop!.push(shop('s_all', 't_all')) }))
    expect(goods(g, 's_all').map((r) => [r.item, r.total])).toEqual([['bp_arm', 1], ['bp_pistol', 3], ['i_knife', 3]])
  })

  it('shop.fixed_products 照舊：不管 catalog 與等級，固定放上貨架；和商品池撞到同一件不重複', () => {
    const g = mkTrade(tradePack((c) => { c.shop![0] = { ...c.shop![0]!, fixed_products: ['bp_eye', 'bp_pistol'] } }))
    expect(shelf(g, 's_gun')).toEqual(['bp_eye', 'bp_pistol', 'bp_vest', 'i_knife'])
  })
})

// ===================================================================================================================
// 家用機娘看家：條件 home_staff
// ===================================================================================================================

const L2 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########', '#...........#', '#...........#', '#############']
const ZONES2 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############', '#ccccccccccc#', '#ccccccccccc#', '#############']
const ROOMS2 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 }, c: { name: '客房間', slots: 6 } }
const homeMap = (): Rec => ({
  id: 'home_l2', kind: 'home', size: [13, 11], rooms: ROOMS2,
  sheets: [{ id: 'main', name: 'home_l2', size: [13, 11], layout: L2, zones: ZONES2, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const STREET: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '別處' }, { id: 'F3', at: [5, 1], mark: 'F', name: '野外' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const furn = (id: string, name: string, f: Rec): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', furniture: { comfort: 0, ...f } })
const HOME_ITEMS: Rec[] = [furn('bed2', '雙人床', { function: 'bed', beds: 2, size: [2, 2] }), furn('chg', '充電座', { function: 'charger', size: [1, 1] })]
const homePack = (people: Rec = {}): ContentPack => ({
  id: 'm7s13_home',
  content: {
    special_map: [structuredClone(STREET), homeMap()],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' } } }],
    residence: [{ id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } }],
    item: structuredClone(HOME_ITEMS),
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
    ...(Object.keys(people).length > 0 ? { home_rule: [{ id: 'default', people }] } : {}),
  } as unknown as ContentPack['content'],
})
const mkHome = (o: { chargers?: boolean; people?: Rec } = {}) => {
  const { game: g } = makeGame({
    features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
    content: [METER_CONTENT, homePack(o.people)], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  g.commit(arrive(g.k, g.state, 'b_hive', 'F1'))
  const h = readHome(g.state)
  const b = h.bases[h.main!]!
  const rows: Array<[string, number, number]> = [['bed2', 1, 1], ...(o.chargers === false ? [] : [['chg', 3, 6] as [string, number, number]])]
  rows.forEach(([item, x, y], i) => b.furniture.push({ uid: `f${i + 1}`, item, sheet: 'main', x, y, rot: 0 }))
  g.state.ext.home = JSON.parse(JSON.stringify(h))
  return g
}
type HG = ReturnType<typeof mkHome>
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advanceTo = (g: HG, day: number, hour = 6) => g.commit(draft([{ op: 'time', minutes: toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time) }], 'test.wait'))
const main = (g: HG) => readHome(g.state).bases[readHome(g.state).main!]!
const ctx = (g: HG): ConditionCtx => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as ConditionCtx)
const ask = (g: HG, c: Rec): boolean => g.k.conditions.test(c as Condition, ctx(g))
const WATCH = { kind: 'home_staff', effect: 'watch' }

describe('不變式 2670：條件 home_staff 現算「家有一個家務在作用」，家用機娘看家是 { effect: watch }', () => {
  it('反面：沒雇機娘、雇了但沒設成看家（預設是舒適度）、家具不夠都不成立；說明句是完整的一句話', () => {
    const g = mkHome()
    expect(ask(g, WATCH)).toBe(false)
    expect(g.k.conditions.explain(WATCH as Condition, ctx(g))).toBe('家裡要有家用機娘在看家')
    g.commit(hire(g.k, g.state, 'robot'))
    expect(ask(g, WATCH)).toBe(false)
    expect(ask(g, { kind: 'home_staff', effect: 'comfort' })).toBe(true)
    expect(ask(g, { kind: 'home_staff', job: 'robot' })).toBe(true)
    // 沒有充電座：機娘雇不了（家具不夠）；拆掉充電座之後作用中的家務也不算
    const nochg = mkHome({ chargers: false })
    expect(() => hire(nochg.k, nochg.state, 'robot', { mode: 'alt' })).toThrow(/充電座/)
    expect(ask(nochg, WATCH)).toBe(false)
  })

  it('正面：設成看家的機娘成立；辭掉就不成立；換成別的家務的看家（職位對不上）不成立', () => {
    const g = mkHome()
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    expect(ask(g, WATCH)).toBe(true)
    expect(ask(g, { kind: 'home_staff', job: 'robot', effect: 'watch' })).toBe(true)
    expect(ask(g, { kind: 'home_staff', job: 'maid', effect: 'watch' })).toBe(false)
    expect(ask(g, { kind: 'home_staff', job: 'robot', effect: 'comfort' })).toBe(false) // 看家時不給舒適度
    expect(g.k.conditions.explain(WATCH as Condition, ctx(g))).toBeNull()
    g.commit(fire(g.k, g.state, 'robot'))
    expect(ask(g, WATCH)).toBe(false)
  })

  it('被駭的機娘不算看家（和闖空門先過關讀的是同一份）；換同人韌體後又成立；拆掉充電座就不算', () => {
    const g = mkHome({ people: { hack_pct: 100 } })
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    expect(ask(g, WATCH)).toBe(true)
    advanceTo(g, 7)
    expect(main(g).staff[0]).toMatchObject({ job: 'robot', hacked: true })
    expect(ask(g, WATCH)).toBe(false)
    expect(activeJobs(g.k, g.state, main(g)).find((a) => a.job.id === 'robot')).toMatchObject({ ok: false, effect: { key: 'watch' } })
    g.commit(reflash(g.k, g.state, 'robot'))
    expect(ask(g, WATCH)).toBe(true)
    const h = readHome(g.state)
    h.bases[h.main!]!.furniture = h.bases[h.main!]!.furniture.filter((r) => r.item !== 'chg')
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    expect(ask(g, WATCH)).toBe(false)
  })

  it('沒有家的時候不成立；不看別的住處（只看家）', () => {
    const { game: g } = makeGame({
      features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
      content: [METER_CONTENT, homePack()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never, patch: { time: { day: 3, hour: 10, minute: 0 } },
    })
    expect(ask(g, WATCH)).toBe(false)
    expect(ask(g, { kind: 'home_staff', job: 'robot' })).toBe(false)
  })
})

describe('不變式 2671：home_staff 的格式與參數表', () => {
  it('job 與 effect 至少寫一個；effect 只能是六種效果；job 要是不空的文字', () => {
    const g = mkHome()
    const v = (c: Rec): string[] => g.k.conditions.validate({ kind: 'home_staff', ...c })
    expect(v({ effect: 'watch' })).toEqual([])
    expect(v({ job: 'robot' })).toEqual([])
    expect(v({ job: 'robot', effect: 'watch' })).toEqual([])
    expect(v({})).toEqual(['requires：job、effect 與 firmware 至少寫一個'])
    expect(v({ effect: 'sing' })).toEqual(['requires：effect 只能是 comfort、watch、fed、guard、shop、chores'])
    expect(v({ job: 7 })).toEqual(['requires：job 要是家務職位的 id（staff_job，例 robot）'])
    expect(v({ job: '', effect: 'watch' })).toEqual(['requires：job 要是家務職位的 id（staff_job，例 robot）'])
    expect(g.k.conditions.kinds()).toContain('home_staff')
  })
})
