// M7-small-14：原廠直營只賣自家牌子（shop.brand）、家用機娘的原廠韌體訂閱（home_staff 的 firmware）。
// 規格：TRADE 2 節「成品進商品池」「只賣自家的牌子」、DOWNTIME 7.8、7.10 節、DATA 1.3 節；dev/work/M7-small-14.md；dev/adr/0069；不變式 2672～2675。
// 內容與替身都是測試自帶的最小假資料：兩個牌子（hz、kl）的設計圖、一個帶牌子欄的物品、幾種店。
// 家的那一半沿用 M7-small-13 的小世界（一條街、一個兩級的住處）。

import { describe, expect, it } from 'vitest'
import type { Condition, ConditionCtx, ContentPack, ReportDraft } from '../../src'
import { toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { gearFeature } from '../../src/features/gear'
import { fire, hire, homeFeature, reflash, readHome, rentDraft } from '../../src/features/home'
import { billsFeature } from '../../src/features/bills'
import { restFeature } from '../../src/features/rest'
import { brandList, candidatesOf, checkout, dealCandidates, shopProblems, stockOf, tradeFeature } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
type Ent = Rec & { id: string }

// ===================================================================================================================
// 商店只賣自家牌子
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
const PARTS: Rec[] = [part('pt_barrel', 'barrel', 200), part('pt_action', 'action', 200), part('pt_plate', 'plate', 150), part('pt_act', 'actuator', 150)]
const bp = (id: string, brand: string, over: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, brand, grade: 2, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], ...over })
const GUN = { kind: 'weapon', class: 'pistol', carry: 'side', require: [{ type: 'barrel' }, { type: 'action' }], stock: { barrel: 'pt_barrel', action: 'pt_action' } }
const VEST = { kind: 'armor', armor: 1, covers: ['armor'], weight_class: 'medium', require: [{ type: 'plate' }], stock: { plate: 'pt_plate' } }
const BLUEPRINTS: Rec[] = [
  bp('bp_hz_pistol', 'hz', { ...GUN, name: '緋櫻手槍' }),
  bp('bp_kl_pistol', 'kl', { ...GUN, name: '崑崙手槍' }),
  bp('bp_sb_pistol', 'sb', { ...GUN, name: '星旗手槍' }),
  bp('bp_hz_vest', 'hz', { ...VEST, name: '緋櫻防彈衣' }),
  bp('bp_kl_vest', 'kl', { ...VEST, name: '崑崙防彈衣' }),
  bp('bp_hz_arm', 'hz', { kind: 'cyberware', name: '緋櫻義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, require: [{ type: 'plate' }, { type: 'actuator' }], stock: { plate: 'pt_plate', actuator: 'pt_act' } }),
  bp('bp_kl_arm', 'kl', { kind: 'cyberware', name: '崑崙義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, require: [{ type: 'plate' }, { type: 'actuator' }], stock: { plate: 'pt_plate', actuator: 'pt_act' } }),
]
// 物品現在沒有牌子欄（ItemEntry）；這裡的 i_hz_knife 自己帶 brand，測「物品有牌子欄才比」
const ITEMS: Rec[] = [
  { id: 'i_knife', name: '小刀', desc: '一把小刀。', category: 'weapon', grade: 1, size: 1, legal: 'free', price: 50 },
  { id: 'i_hz_knife', name: '緋櫻小刀', desc: '緋櫻的小刀。', category: 'weapon', grade: 1, size: 1, legal: 'free', price: 80, brand: 'hz' },
]
const type = (id: string, catalog: string[], gradeMax: number): Rec => ({ id, name: id, catalog, buys: [], grade_max: gradeMax, cash: true, shop_mult: 1, temper: 0 })
const SHOP_TYPES: Rec[] = [type('t_maker', ['weapon', 'armor', 'mech'], 3), type('t_gun', ['weapon', 'armor'], 3)]
const shop = (id: string, t: string, over: Rec = {}): Rec => ({ id, type: t, name: id, district: 'd_hive', ...over })
const SHOPS: Rec[] = [
  shop('s_plain', 't_maker'), // 沒寫 brand：照舊
  shop('s_hz', 't_maker', { brand: 'hz' }),
  shop('s_kl', 't_maker', { brand: ['kl'] }),
  shop('s_two', 't_maker', { brand: ['hz', 'kl'] }),
  shop('s_none', 't_maker', { brand: 'no_such_brand' }),
  shop('s_gun_hz', 't_gun', { brand: 'hz', fixed: ['i_knife'], fixed_products: ['bp_sb_pistol'] }),
]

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
  return { id: 'm7s14_trade', content: c as unknown as ContentPack['content'] }
}
const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 }),
]
const mkTrade = (pack: ContentPack = tradePack()) =>
  makeGame({ features: [meterFeature(...METERS), characterFeature, worldFeature, gearFeature, tradeFeature], content: [METER_CONTENT, pack], seed: 7, patch: { money: { cred: 100000, cash: 5000 } } }).game
type TG = ReturnType<typeof mkTrade>
const shelf = (g: TG, s: string): string[] => stockOf(g.k, g.state, s).map((r) => r.item)
const poolOf = (g: TG, s: string): string[] => {
  const e = g.k.content.get<Ent>('shop', s)!
  return candidatesOf(g.k, g.k.content.get('shop_type', e.type) as never, e.brand).map((i) => i.id)
}

describe('不變式 2672：shop.brand 的格式（牌子 id 或牌子 id 的陣列）', () => {
  it('只收不空的文字，或不空的文字陣列；沒寫是可以的；錯的一句話', () => {
    const base = { type: 't', name: 'n', district: 'd' }
    const bad = '要是牌子的 id，或牌子 id 的陣列'
    expect(shopProblems({ ...base })).toEqual([])
    expect(shopProblems({ ...base, brand: 'hz' })).toEqual([])
    expect(shopProblems({ ...base, brand: ['hz', 'kl'] })).toEqual([])
    for (const v of ['', '  ', [], [''], ['hz', 3], 7, { id: 'hz' }, true]) expect(shopProblems({ ...base, brand: v }).join('')).toContain(bad)
    // 載入時：寫錯的店進不來
    const g = mkTrade()
    expect(g.k.content.get<Ent>('shop', 's_two')!.brand).toEqual(['hz', 'kl'])
    expect(brandList('hz')).toEqual(['hz'])
    expect(brandList(['hz', 'kl'])).toEqual(['hz', 'kl'])
    expect(brandList(undefined)).toBeUndefined()
    expect(brandList([])).toBeUndefined()
  })
})

describe('不變式 2673：店有寫 brand 時，商品池只收同牌子的；沒寫的店照舊', () => {
  it('有 brand 的店只列同牌子的成品：緋櫻的店沒有崑崙與星旗；義體也照牌子', () => {
    const g = mkTrade()
    expect(shelf(g, 's_hz')).toEqual(['bp_hz_arm', 'bp_hz_pistol', 'bp_hz_vest', 'i_hz_knife'])
    expect(shelf(g, 's_kl')).toEqual(['bp_kl_arm', 'bp_kl_pistol', 'bp_kl_vest'])
    // 每一件列出來的成品，設計圖的牌子都是這間店的牌子
    for (const s of ['s_hz', 's_kl', 's_two']) {
      const want = [g.k.content.get<Ent>('shop', s)!.brand].flat()
      for (const id of shelf(g, s).filter((i) => i.startsWith('bp_'))) expect(want).toContain(g.k.content.get<Ent>('blueprint', id)!.brand)
    }
  })

  it('brand 寫陣列：那幾個牌子的都收，其他牌子不收；牌子沒有任何貨的店是空的', () => {
    const g = mkTrade()
    expect(shelf(g, 's_two')).toEqual(['bp_hz_arm', 'bp_hz_pistol', 'bp_hz_vest', 'bp_kl_arm', 'bp_kl_pistol', 'bp_kl_vest', 'i_hz_knife'])
    expect(shelf(g, 's_none')).toEqual([])
    expect(poolOf(g, 's_none')).toEqual([])
  })

  it('沒寫 brand 的店照舊：所有牌子的成品與沒有牌子的物品都收（和 M7-small-13 一樣）', () => {
    const g = mkTrade()
    expect(shelf(g, 's_plain')).toEqual(['bp_hz_arm', 'bp_hz_pistol', 'bp_hz_vest', 'bp_kl_arm', 'bp_kl_pistol', 'bp_kl_vest', 'bp_sb_pistol', 'i_hz_knife', 'i_knife'])
    expect(candidatesOf(g.k, g.k.content.get('shop_type', 't_maker') as never).map((i) => i.id)).toEqual(poolOf(g, 's_plain'))
    // 第三個參數不給和給 undefined 一樣
    expect(candidatesOf(g.k, g.k.content.get('shop_type', 't_maker') as never, undefined).map((i) => i.id)).toEqual(poolOf(g, 's_plain'))
  })

  it('物品：有自己的 brand 欄才比；沒有牌子欄的物品不收（物品現在沒有牌子欄）', () => {
    const g = mkTrade()
    expect(shelf(g, 's_hz')).toContain('i_hz_knife')
    expect(shelf(g, 's_kl')).not.toContain('i_hz_knife')
    for (const s of ['s_hz', 's_kl', 's_two']) expect(shelf(g, s)).not.toContain('i_knife')
  })

  it('fixed 與 fixed_products 照舊：不管牌子；等級與類別也照舊；篩選只動商品池', () => {
    const g = mkTrade()
    // 槍店（緋櫻）：固定放了無牌的刀與星旗的手槍，池子只收緋櫻的武器與護甲
    expect(shelf(g, 's_gun_hz')).toEqual(['bp_hz_pistol', 'bp_hz_vest', 'bp_sb_pistol', 'i_hz_knife', 'i_knife'])
    // 緋櫻義臂：槍店的 catalog 沒有 mech，同牌子也進不來
    expect(shelf(g, 's_gun_hz')).not.toContain('bp_hz_arm')
  })

  it('買得到：列出來的同牌子成品照一般流程結帳；今天的優惠候選也只有同牌子的', () => {
    const g = mkTrade()
    const cred = g.state.money.cred
    g.commit(checkout(g.k, g.state, 's_kl', { buy: [{ item: 'bp_kl_pistol', qty: 1 }], pay: 'cred' }))
    expect(g.state.money.cred).toBeLessThan(cred)
    expect(g.state.inventory.map((s) => s.id)).toEqual(['bp_kl_pistol'])
    const cand = dealCandidates(g.k, g.state, 's_kl').map((i) => i.id).sort()
    expect(cand).toEqual(['bp_kl_arm', 'bp_kl_pistol', 'bp_kl_vest'])
    expect(dealCandidates(g.k, g.state, 's_plain').length).toBeGreaterThan(cand.length)
  })

  it('同一天看幾次一樣；池子照 id 排好（亂數才穩定）', () => {
    const g = mkTrade()
    expect(shelf(g, 's_two')).toEqual(shelf(g, 's_two'))
    expect(poolOf(g, 's_two')).toEqual([...poolOf(g, 's_two')].sort())
  })
})

// ===================================================================================================================
// 家用機娘的原廠韌體訂閱：條件 home_staff { firmware }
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
  id: 'm7s14_home',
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
const mkHome = (o: { people?: Rec } = {}) => {
  const { game: g } = makeGame({
    features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
    content: [METER_CONTENT, homePack(o.people)], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  g.commit(arrive(g.k, g.state, 'b_hive', 'F1'))
  const h = readHome(g.state)
  const b = h.bases[h.main!]!
  ;([['bed2', 1, 1], ['chg', 3, 6]] as Array<[string, number, number]>).forEach(([item, x, y], i) => b.furniture.push({ uid: `f${i + 1}`, item, sheet: 'main', x, y, rot: 0 }))
  g.state.ext.home = JSON.parse(JSON.stringify(h))
  return g
}
type HG = ReturnType<typeof mkHome>
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advanceTo = (g: HG, day: number, hour = 6) => g.commit(draft([{ op: 'time', minutes: toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time) }], 'test.wait'))
const ctx = (g: HG): ConditionCtx => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as ConditionCtx)
const ask = (g: HG, c: Rec): boolean => g.k.conditions.test(c as Condition, ctx(g))
const MAKER = { kind: 'home_staff', firmware: 'maker' }
const DOUJIN = { kind: 'home_staff', firmware: 'doujin' }

describe('不變式 2674：home_staff { firmware } 現算「家用機娘付著原廠韌體的訂閱」或「換成同人韌體」', () => {
  it('反面：沒有機娘、只有女僕（沒有韌體）不是原廠訂閱，也不是同人韌體；說明句是完整的一句話', () => {
    const g = mkHome()
    expect(ask(g, MAKER)).toBe(false)
    expect(ask(g, DOUJIN)).toBe(false)
    expect(g.k.conditions.explain(MAKER as Condition, ctx(g))).toBe('家裡要有付著原廠韌體訂閱的家用機娘')
    expect(g.k.conditions.explain(DOUJIN as Condition, ctx(g))).toBe('家裡的家用機娘要換成同人韌體')
    g.commit(hire(g.k, g.state, 'maid'))
    expect(ask(g, MAKER)).toBe(false) // 女僕的工錢不是韌體訂閱
    expect(ask(g, DOUJIN)).toBe(false)
  })

  it('正面：雇了家用機娘（不管設成看家或舒適）就是原廠訂閱；辭掉就沒了', () => {
    const g = mkHome()
    g.commit(hire(g.k, g.state, 'robot'))
    expect(ask(g, MAKER)).toBe(true)
    expect(ask(g, DOUJIN)).toBe(false)
    expect(g.k.conditions.explain(MAKER as Condition, ctx(g))).toBeNull()
    expect(ask(g, { kind: 'home_staff', firmware: 'maker', job: 'robot' })).toBe(true)
    expect(ask(g, { kind: 'home_staff', firmware: 'maker', job: 'maid' })).toBe(false)
    expect(ask(g, { kind: 'home_staff', firmware: 'maker', effect: 'comfort' })).toBe(true)
    expect(ask(g, { kind: 'home_staff', firmware: 'maker', effect: 'watch' })).toBe(false) // 這個機娘是舒適度的模式
    g.commit(fire(g.k, g.state, 'robot'))
    expect(ask(g, MAKER)).toBe(false)
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    expect(ask(g, { kind: 'home_staff', firmware: 'maker', effect: 'watch' })).toBe(true)
    expect(g.k.conditions.explain({ kind: 'home_staff', firmware: 'maker', effect: 'watch' } as Condition, ctx(g))).toBeNull()
  })

  it('換成同人韌體：原廠訂閱停掉、同人韌體成立；換完不能再換', () => {
    const g = mkHome()
    g.commit(hire(g.k, g.state, 'robot'))
    g.commit(reflash(g.k, g.state, 'robot'))
    expect(ask(g, MAKER)).toBe(false)
    expect(ask(g, DOUJIN)).toBe(true)
    expect(ask(g, { kind: 'home_staff', firmware: 'doujin', job: 'robot' })).toBe(true)
    expect(ask(g, { kind: 'home_staff', firmware: 'doujin', job: 'maid' })).toBe(false)
    // 同人韌體的機娘還是在職：看家與舒適度的條件照舊
    expect(ask(g, { kind: 'home_staff', job: 'robot' })).toBe(true)
    g.commit(fire(g.k, g.state, 'robot'))
    expect(ask(g, DOUJIN)).toBe(false)
  })

  it('被駭的機娘還付著訂閱（原廠成立，但不算看家）；換同人韌體清掉被駭；訂閱不看充電座', () => {
    const g = mkHome({ people: { hack_pct: 100 } })
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    advanceTo(g, 7)
    expect(readHome(g.state).bases[readHome(g.state).main!]!.staff[0]).toMatchObject({ job: 'robot', hacked: true })
    expect(ask(g, { kind: 'home_staff', effect: 'watch' })).toBe(false)
    expect(ask(g, MAKER)).toBe(true)
    // 拆掉充電座：機娘不作用，但訂閱還在付
    const h = readHome(g.state)
    h.bases[h.main!]!.furniture = h.bases[h.main!]!.furniture.filter((r) => r.item !== 'chg')
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    expect(ask(g, MAKER)).toBe(true)
    g.commit(reflash(g.k, g.state, 'robot'))
    expect(ask(g, MAKER)).toBe(false)
    expect(ask(g, DOUJIN)).toBe(true)
  })

  it('沒有家不成立；EVENTS_CITY 的 hm_res_droid 寫法 { firmware: maker } 在雇機娘之後才成立', () => {
    const { game: g } = makeGame({
      features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
      content: [METER_CONTENT, homePack()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never, patch: { time: { day: 3, hour: 10, minute: 0 } },
    })
    expect(g.k.conditions.test(MAKER as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as ConditionCtx)).toBe(false)
    expect(g.k.conditions.test(DOUJIN as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as ConditionCtx)).toBe(false)
  })
})

describe('不變式 2675：firmware 的格式與參數表', () => {
  it('firmware 只能是 maker 或 doujin；job、effect、firmware 至少寫一個；舊的寫法照舊', () => {
    const g = mkHome()
    const v = (c: Rec): string[] => g.k.conditions.validate({ kind: 'home_staff', ...c })
    expect(v({ firmware: 'maker' })).toEqual([])
    expect(v({ firmware: 'doujin' })).toEqual([])
    expect(v({ firmware: 'maker', job: 'robot', effect: 'watch' })).toEqual([])
    expect(v({ effect: 'watch' })).toEqual([])
    expect(v({ job: 'robot' })).toEqual([])
    expect(v({})).toEqual(['requires：job、effect 與 firmware 至少寫一個'])
    expect(v({ firmware: 'factory' })).toEqual(["requires：firmware 只能是 'maker'（付著原廠韌體的訂閱）或 'doujin'（換成同人韌體了）"])
    expect(v({ firmware: 3 })).toHaveLength(1)
  })
})
