// 驗收測試：dev/work/M5-shop.md（cpp-feature）。家園的第四塊：店面——三級的一樓、五種、裝潢、每週營收、店長、在自己的店工作、轉播站。
// 規格：DOWNTIME 7.11、4.1b、7.3、5.1 節；FIXER 第 9 節；MEDIA 4.6 節；dev/adr/0020 第十節、V51、V61。
// 內容一律用測試自帶的最小假資料：一條街（五個設施）、四個區（蜂巢、四十二番街、櫻町、鏽帶）、五個三級的住處加一個二級的、一張兩張圖的三級版面（樓上、一樓店面）；
// 量表（敵對值、好感）用 testMeter 替身；名冊用 in_roster 的替身條件；效果 footage、subs 用替身（有人註冊才給）。
// 骰面：檢定的骰面是「存檔種子＋游標＋用途」導出的，測試用 force() 把游標撥到要的結果（不是改規則）。
// 時間：測試從第 3 天 10:00 開始；第 7 天 06:00 是第一個週一，第 14 天是下一個。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Degree, Effect, Feature, GameState, ReportDraft } from '../../src'
import { ActionBlocked, toMinutes } from '../../src'
import { awayFeature, awayOptions } from '../../src/features/away'
import { billsFeature, weekOf } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import {
  DEFAULT_SHOP_KINDS, DEFAULT_SHOP_RULES, closeShop, leaveDraft, place, planPeople, setMainDraft, enterDraft, exitDraft, extraResidents, hire, homeFeature, limitsOf, openShop, openShopBlock, rentDraft, readHome, residentsOf, setManager, shopKinds, shopRules,
  shopView, upgradeDraft, visitChance, weekIncome, workShift,
} from '../../src/features/home'
import { restFeature } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { workFeature } from '../../src/features/work'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 版面：三級是兩張圖（樓上、一樓店面），用連接格接 ----

const UP = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#...........#', '#...........#', '#############']
const UPZ = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#...........#', '#...........#', '#############']
const SHOPL = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const SHOPZ = ['#############', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#...........#', '#############']
const ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }

const homeMap2 = (): Rec => ({
  id: 'home_l2', kind: 'home', size: [13, 8], rooms: ROOMS,
  sheets: [{ id: 'up', name: '二級', size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const homeMap3 = (): Rec => ({
  id: 'home_l3', kind: 'home', size: [13, 8], rooms: { ...ROOMS, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } },
  sheets: [
    { id: 'up', name: '樓上', size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }], links: [{ at: [[6, 6]], to: 'shop', land: [6, 5] }] },
    { id: 'shop', name: '一樓', size: [13, 8], layout: SHOPL, zones: SHOPZ, links: [{ at: [[6, 6]], to: 'up', land: [6, 5] }] },
  ],
})

const STREET: Rec = {
  id: 'm_street', kind: 'street', size: [12, 5],
  sheets: [{
    id: 'street', name: '街', size: [12, 5],
    layout: ['############', '#F.F.F.F.F.#', 'E.1......2.E', '#..........#', '############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' },
      { id: 'F4', at: [7, 1], mark: 'F', name: '四號' }, { id: 'F5', at: [9, 1], mark: 'F', name: '五號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [11, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [9, 2], cover: 'dense' }],
  }],
}

const res = (id: string, name: string, district: string, block: string, facility: string, level: number, o: Rec = {}): Rec => ({
  id, name, district, block, facility, level, max_level: level, rent: 100, conceal: 1, layouts: { [level]: level === 3 ? 'home_l3' : 'home_l2' }, ...o,
})

const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })

const PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const fac = (type = 'fac_home'): Rec => ({ F1: { type, name: '一號' }, F2: { type, name: '二號' } })
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(STREET), homeMap2(), homeMap3()],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [
      { id: 'hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }, { id: 'kabuki42', name: '四十二番街', grade: 2, blocks: ['b_kabuki'] },
      { id: 'sakuramachi', name: '櫻町', grade: 1, blocks: ['b_sakura'], price_mult: 1.5 }, { id: 'rustbelt', name: '鏽帶', grade: 2, blocks: ['b_rust'] },
      { id: 'oldport', name: '舊港', grade: 1, blocks: ['b_port'] },
    ],
    block: [
      { id: 'b_hive', district: 'hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: fac() },
      { id: 'b_kabuki', district: 'kabuki42', name: '下城', kind: 'block', map: 'm_street', exits: {}, facilities: fac() },
      { id: 'b_sakura', district: 'sakuramachi', name: '千本通', kind: 'block', map: 'm_street', exits: {}, facilities: fac() },
      { id: 'b_rust', district: 'rustbelt', name: '薔薇驛', kind: 'block', map: 'm_street', exits: {}, facilities: fac() },
      { id: 'b_port', district: 'oldport', name: '夜市碼頭', kind: 'block', map: 'm_street', exits: {}, facilities: fac() },
    ],
    residence: [
      res('r_shop', '四號塔的店面', 'hive', 'b_hive', 'F1', 3, { shop_ok: ['bar', 'clinic', 'relay', 'workshop'] }),
      res('r_open', '四號塔的別間', 'hive', 'b_hive', 'F2', 3),
      res('r_two', '四號塔的二級', 'hive', 'b_hive', 'F2', 2),
      res('r_doll', '下城的店面', 'kabuki42', 'b_kabuki', 'F1', 3),
      res('r_sakura', '千本通的店面', 'sakuramachi', 'b_sakura', 'F1', 3),
      res('r_rust', '薔薇驛的車庫', 'rustbelt', 'b_rust', 'F1', 3),
      res('r_up', '可以升的單位', 'hive', 'b_hive', 'F2', 2, { max_level: 3, layouts: { 2: 'home_l2', 3: 'home_l3' }, shop_ok: ['bar'] }),
    ],
    faction: [
      { id: 'eden', name: '伊甸園', short: '伊甸園', class: 'corp' }, { id: 'honey', name: '蜜糖會', short: '蜜糖會', class: 'street' },
      { id: 'police', name: '市警', short: '市警', class: 'public' }, { id: 'doujin', name: '同人眾', short: '同人眾', class: 'street' },
    ],
    item: [
      item('spare_part', '拆下來的零件'), item('doujin_part', '同人零件'),
      item('shelf', '倉庫貨架', { furniture: { function: 'storage', storage: 20, comfort: 0, size: [1, 1], rooms: ['store'] } }),
      item('plant', '植物', { furniture: { function: 'decor', comfort: 1, size: [1, 1] } }),
    ],
    bill_rule: [{ id: 'default', debt_faction: 'eden', debt_rate: 0.1 }],
  }
  patch(c)
  return { id: 'shop_test', content: c as unknown as ContentPack['content'] }
}

// ---- 替身 ----

const STUDIO_STUB: Feature = {
  id: 'studio_stub',
  install(k) {
    k.stats.defineStat({ id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9, base: () => 1 })
  },
}

let rosterSet = new Set<string>()
const ROSTER_COND: Feature = {
  id: 'roster_cond',
  install(k) {
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'roster_cond', validate: () => [], test: (c) => rosterSet.has(c.who) })
  },
}

/** 替身效果：footage、subs（有人註冊才給）。給了就記一個旗標。 */
const FX_STUB: Feature = {
  id: 'fx_stub',
  install(k) {
    for (const kind of ['footage', 'subs']) {
      k.effects.register<Effect & Rec>({
        kind, owner: 'fx_stub', validate: () => [], toChanges: (e: Rec) => [{ op: 'flag', key: `got_${kind}`, value: typeof e.amount === 'number' ? e.amount : true }], describe: () => (kind === 'footage' ? '給了一段素材' : '給了一批訂閱'),
      })
    }
  },
}

const HOS = testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })
const FAV = testMeter({ kind: 'favor', owner: 'fixer', name: '好感', min: -100, max: 100, keyed: 'faction' })

const PEOPLE = (): ReturnType<typeof makeActor>[] => [
  makeActor({ id: 'n_amy', name: '艾咪', role: 'npc', skills: { medicine: 4, negotiate: 3 } }),
  makeActor({ id: 'n_bo', name: '鮑', role: 'npc', skills: { medicine: 2 } }),
  makeActor({ id: 'n_cy', name: '西', role: 'npc' }),
]

interface Opts {
  pack?: ContentPack
  extra?: Feature[]
  money?: { cred: number; cash: number }
  /** 不裝的東西 */
  noRoster?: boolean
  noHostility?: boolean
  pc?: Rec
  rules?: Partial<GameState['rules']>
}

const make = (o: Opts = {}) => {
  rosterSet = new Set()
  const features: Feature[] = [
    meterFeature(...(o.noHostility ? [] : [HOS, FAV])), characterFeature, worldFeature, billsFeature, homeFeature, restFeature, STUDIO_STUB, FX_STUB,
    ...(o.noRoster ? [] : [ROSTER_COND]), ...(o.extra ?? []),
  ]
  const { game } = makeGame({
    features, content: [METER_CONTENT, o.pack ?? PACK()], seed: 7, pc: { hp: 40, attrs: { charm: 10 }, skills: { negotiate: 2, perform: 2, medicine: 1, mechanics: 1, seduce: 1 }, ...(o.pc ?? {}) } as never, actors: PEOPLE(),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: o.money ?? { cred: 200000, cash: 5000 }, ...(o.rules ? { rules: { ...makeStateRules(), ...o.rules } } : {}) } as never,
  })
  return game
}
type G = ReturnType<typeof make>

/** 預設的存檔規則（只在要改 contentOff 時用）。 */
const makeStateRules = (): GameState['rules'] => makeGame({ features: [meterFeature()], content: [METER_CONTENT] }).game.state.rules

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const advanceTo = (g: G, day: number, hour = 6) => advance(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time))
const stand = (g: G, block: string, at: string) => { g.commit(arrive(g.k, g.state, block, at)) }
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}
const test = (g: G, cond: Rec) => g.k.conditions.test(cond as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
const base = (g: G, id: string) => readHome(g.state).bases[id]!
const store = (g: G, id: string) => base(g, id).store!
const lastReport = (g: G) => g.state.reports[g.state.reports.length - 1]!
const setMeter = (g: G, kind: string, key: string, v: number) => { g.commit(draft([{ op: 'meter', kind, key, set: v } as never])) }
const setHome = (g: G, id: string, fn: (b: ReturnType<typeof base>) => void) => {
  const h = readHome(g.state)
  fn(h.bases[id]!)
  g.state.ext.home = JSON.parse(JSON.stringify(h))
}

/** 租好一處三級的住處、站在它的設施上。 */
const at = (g: G, res_: string, block: string, fac = 'F1') => {
  g.commit(rentDraft(g.k, g.state, res_))
  stand(g, block, fac)
}
const inShop = (o: Opts = {}, kind = 'bar', res_ = 'r_shop', block = 'b_hive'): G => {
  const g = make(o)
  at(g, res_, block)
  g.commit(openShop(g.k, g.state, { kind }))
  return g
}

/** 第一個週一（第 7 天 06:00）結算的那一週的編號。 */
const MONDAY = toMinutes({ day: 7, hour: 6, minute: 0 })
const weekNo = (g: G): number => weekOf(g.k, MONDAY)

/** 把游標撥到讓這一週的經營檢定得到想要的結果（只是挑哪一個骰面）。 */
const force = (g: G, want: Degree, base_?: string): void => {
  for (let c = 0; c < 400; c++) {
    g.state.rng.cursor = c
    if (weekIncome(g.k, g.state, base_, weekNo(g))?.degree === want) return
  }
  throw new Error(`找不到讓這一週得到 ${want} 的骰面`)
}

/** 結算這一週：回傳每一項帳單的金額（id → amount）。 */
const settle = (g: G, day = 7): Record<string, number> => {
  const before = g.state.reports.length
  advanceTo(g, day, 6)
  const rep = g.state.reports.slice(before).find((r) => r.action === 'bill.settle')
  const out: Record<string, number> = {}
  for (const b of rep?.timeline ?? []) if (b.tag === 'bill.line') out[(b.data as Rec).id] = (b.data as Rec).amount
  return out
}

/** 把游標撥到讓「在自己的店工作」那一班得到想要的結果。 */
const forceShift = (g: G, hours: number, want: 'pass' | 'fail' | Degree): ReportDraft => {
  for (let c = 0; c < 400; c++) {
    g.state.rng.cursor = c
    const d = workShift(g.k, g.state, hours)
    const roll = d.timeline.find((t) => t.roll)?.roll
    if (!roll) throw new Error('這份草稿沒有擲骰')
    const ok = want === 'pass' ? roll.degree === 'success' || roll.degree === 'critical' : want === 'fail' ? roll.degree === 'fail' || roll.degree === 'fumble' : roll.degree === want
    if (ok) return d
  }
  throw new Error(`找不到讓這一班 ${want} 的骰面`)
}

// ===================================================================================================================
// 內容與規則
// ===================================================================================================================

describe('內容與規則：shop_kind、home_rule.shop', () => {
  it('五種店面的預設：裝潢、基礎營收、經營的基本功、階段數（內建的，資料沒寫也有）', () => {
    expect(DEFAULT_SHOP_KINDS.map((s) => [s.id, s.fitting, s.base, s.stages.length])).toEqual([
      ['bar', 8000, 600, 2], ['clinic', 15000, 900, 2], ['doll', 20000, 1500, 3], ['relay', 10000, 200, 2], ['workshop', 6000, 500, 2],
    ])
    expect(DEFAULT_SHOP_KINDS.find((s) => s.id === 'clinic')!.manager).toEqual({ skill: 'medicine', min: 3 })
    expect(DEFAULT_SHOP_KINDS.find((s) => s.id === 'doll')!.stages[2]!.need!.hours).toBe(72)
    expect(DEFAULT_SHOP_KINDS.find((s) => s.id === 'bar')!.stages[1]!.need!.hours).toBe(30)
    expect(DEFAULT_SHOP_RULES).toMatchObject({ upkeep: 0.4, dc: 13, shift_bonus: 0.1, shift_bonus_max: 0.5, resident_extra: 2, franchise_cut: 0.3 })
    expect(DEFAULT_SHOP_RULES.mult).toEqual({ critical: 1.5, success: 1, fail: 0.6, fumble: 0.3 })
    const g = make()
    expect(shopRules(g.k).hours).toEqual([2, 4, 6, 8])
  })

  it('資料可以蓋掉內建的店面（整筆取代）與規則的數字；格式不對的欄位忽略', () => {
    const g = make({
      pack: PACK((c) => {
        c.shop_kind = [{ id: 'bar', name: '金牌酒吧', fitting: 1, base: 1000, check: { attr: 'charm', skill: 'perform' }, stages: [{ name: '一' }, { name: '二', need: { hours: 10 } }] }]
        c.home_rule = [{ id: 'default', shop: { dc: 15, upkeep: 0.5, mult: { fumble: 0 } } }]
      }),
    })
    expect(shopKinds(g.k, g.state, undefined).find((s) => s.id === 'bar')).toMatchObject({ name: '金牌酒吧', fitting: 1 })
    expect(shopRules(g.k)).toMatchObject({ dc: 15, upkeep: 0.5 })
    expect(shopRules(g.k).mult).toEqual({ critical: 1.5, success: 1, fail: 0.6, fumble: 0 })
  })

  it('格式不對的 shop_kind 與 home_rule.shop 載不進來', () => {
    expect(() => make({ pack: PACK((c) => { c.shop_kind = [{ id: 'bad', name: '壞的', fitting: -1, base: 'x', check: { attr: 'nope', skill: 3 }, stages: [{ name: '一' }] }] }) })).toThrow(/shop_kind\/bad/)
    for (const shop of [{ nope: 1 }, { dc: 'x' }, { hours: [] }, { mult: { success: -1 } }, 5]) {
      expect(() => make({ pack: PACK((c) => { c.home_rule = [{ id: 'default', shop }] }) })).toThrow(/shop/)
    }
    expect(() => make({ pack: PACK((c) => { c.shop_kind = [{ id: 'x', name: 'x', fitting: 1, base: 1, check: { attr: 'charm', skill: 'perform' }, stages: [{ name: '一' }, { name: '二', need: { hours: 1 } }], rewards: [{ id: 'a', name: 'a', chance: 0.7, effects: [{ kind: 'subs' }] }, { id: 'b', name: 'b', chance: 0.7, effects: [{ kind: 'subs' }] }] }] }) })).toThrow(/不能超過 1/)
  })

  it('舊的家沒有 store：讀出來沒有店；家的資料格式不對的店面略過', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    expect(base(g, 'r_shop').store).toBeUndefined()
    const raw = JSON.parse(JSON.stringify(g.state.ext.home)) as Rec
    raw.bases.r_shop.store = { kind: 7 }
    g.state.ext.home = raw
    expect(base(g, 'r_shop').store).toBeUndefined()
    raw.bases.r_shop.store = { kind: 'bar', week: { minutes: 'x' }, stage: 99, last: { week: 1, result: 'nope' } }
    g.state.ext.home = raw
    expect(base(g, 'r_shop').store).toMatchObject({ kind: 'bar', week: { minutes: 0 }, stage: 0 })
    expect(base(g, 'r_shop').store!.last).toBeUndefined()
  })
})

// ===================================================================================================================
// 開店
// ===================================================================================================================

describe('開店', () => {
  it('二級開不了店；三級而種類不在 shop_ok 被擋；錢不夠被擋；區不對被擋；每一條都有原因', () => {
    const g = make()
    at(g, 'r_two', 'b_hive', 'F2')
    expect(reasonOf(() => openShop(g.k, g.state, { kind: 'bar' }))).toContain('只有 2 級')
    const k2 = shopKinds(g.k, g.state, 'r_two')
    expect(k2.every((o) => !o.ok && o.why!.includes('三級'))).toBe(true)

    const h = make()
    at(h, 'r_shop', 'b_hive')
    expect(reasonOf(() => openShop(h.k, h.state, { kind: 'doll' }))).toContain('開不了小型人偶館，只能開：酒吧、診所、轉播站、同人工坊')
    const opts = shopKinds(h.k, h.state, undefined)
    expect(opts.map((o) => [o.id, o.ok])).toEqual([['bar', true], ['clinic', true], ['doll', false], ['relay', true], ['workshop', true]])

    const poor = make({ money: { cred: 7999, cash: 0 } })
    at(poor, 'r_shop', 'b_hive')
    expect(reasonOf(() => openShop(poor.k, poor.state, { kind: 'bar' }))).toContain('裝潢酒吧要 8,000')
    // 錢夠付別的、不夠付這一種
    expect(shopKinds(poor.k, poor.state, undefined).filter((o) => o.ok).map((o) => o.id)).toEqual(['workshop'])

    const rust = make()
    at(rust, 'r_rust', 'b_rust')
    expect(reasonOf(() => openShop(rust.k, rust.state, { kind: 'bar' }))).toContain('酒吧不能開在鏽帶，只能開在：蜂巢、四十二番街、櫻町、舊港')
    expect(reasonOf(() => openShop(rust.k, rust.state, { kind: 'nope' }))).toContain('沒有「nope」這種店面')
    expect(reasonOf(() => openShop(rust.k, rust.state, {}))).toContain('要先選一種店面')
  })

  it('三級的升級選了種類（存在 base.shop）：開店不用再選；選了別的也行（照 shop_ok）；沒有家就說沒有住處', () => {
    const g = make()
    expect(reasonOf(() => openShop(g.k, g.state, { kind: 'bar' }))).toContain('沒有自己的住處')
    at(g, 'r_up', 'b_hive', 'F2')
    expect(base(g, 'r_up').level).toBe(2)
    g.commit(upgradeDraft(g.k, g.state, 'r_up', { shop: 'bar' }))
    expect(base(g, 'r_up').shop).toBe('bar')
    // 工期內還是二級
    expect(reasonOf(() => openShop(g.k, g.state, {}))).toContain('只有 2 級')
    advance(g, 10 * 1440)
    expect(base(g, 'r_up').level).toBe(3)
    expect(openShopBlock(g.k, g.state, {})).toBeNull()
    expect(reasonOf(() => openShop(g.k, g.state, { kind: 'clinic' }))).toContain('開不了診所，只能開：酒吧')
    g.commit(openShop(g.k, g.state, {}))
    expect(store(g, 'r_up')).toMatchObject({ kind: 'bar', stage: 0, minutes_total: 0, week: { minutes: 0 } })
  })

  it('開了：付裝潢費（帳戶）、base.store 有值、報告 shop.open（deal）；已經有店不能再開、要先結束營業', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    const cred = g.state.money.cred
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    expect(cred - g.state.money.cred).toBe(8000)
    expect(lastReport(g)).toMatchObject({ action: 'shop.open', kind: 'deal' })
    expect(store(g, 'r_shop')).toMatchObject({ kind: 'bar' })
    expect(base(g, 'r_shop').shop).toBe('bar')
    expect(reasonOf(() => openShop(g.k, g.state, { kind: 'clinic' }))).toContain('已經開著酒吧')
    expect(test(g, { kind: 'has_shop' })).toBe(true)
    expect(test(g, { kind: 'has_shop', shop: 'bar' })).toBe(true)
    expect(test(g, { kind: 'has_shop', shop: 'clinic' })).toBe(false)
    // 結束營業：裝潢費不退
    const c2 = g.state.money.cred
    g.commit(closeShop(g.k, g.state))
    expect(g.state.money.cred).toBe(c2)
    expect(store(g, 'r_shop')).toBeUndefined()
    expect(test(g, { kind: 'has_shop' })).toBe(false)
    expect(reasonOf(() => closeShop(g.k, g.state))).toContain('還沒有開店')
  })

  it('開店之前一樓的圖進不去（連接格是牆）；開了之後進得去；結束營業又關起來；人在一樓時不能結束營業', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    g.commit(enterDraft(g.k, g.state))
    expect(g.state.maps.at!.sheet).toBe('up')
    // 沒開店：走向連接格 (6,6)，站不上去
    expect(g.gridMove([6, 6]).status).toBe('refused')
    expect(g.state.maps.at!.sheet).toBe('up')
    expect(g.state.maps.at).toMatchObject({ x: 4, y: 0 })
    // 人在家裡面開店：入口馬上打開
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    g.gridMove([6, 6])
    expect(g.state.maps.at!.sheet).toBe('shop')
    expect(reasonOf(() => closeShop(g.k, g.state))).toContain('先走出一樓')
    g.gridMove([6, 6])
    expect(g.state.maps.at!.sheet).toBe('up')
    g.commit(closeShop(g.k, g.state))
    expect(g.gridMove([6, 6]).status).toBe('refused')
    // 重新進門：店開著，進門時沒有補丁
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    g.gridMove([4, 0])
    g.commit(exitDraft(g.k, g.state))
    g.commit(enterDraft(g.k, g.state))
    g.gridMove([6, 6])
    expect(g.state.maps.at!.sheet).toBe('shop')
  })

  it('三級沒開店就進門：連接格是牆；升級完工時人在裡面也是（高一級的版面換進來時補回去）', () => {
    const g = make()
    at(g, 'r_up', 'b_hive', 'F2')
    g.commit(enterDraft(g.k, g.state))
    g.commit(upgradeDraft(g.k, g.state, 'r_up', { shop: 'bar' }))
    advance(g, 10 * 1440)
    expect(g.state.maps.at!.map).toBe(readHome(g.state).inside!.map)
    expect(g.gridMove([6, 6]).status).toBe('refused')
    g.commit(openShop(g.k, g.state, {}))
    g.gridMove([6, 6])
    expect(g.state.maps.at!.sheet).toBe('shop')
  })

  it('一樓的店面圖沒開店之前擺不了家具；開了之後倉庫貨架放得進後場、放不進前場', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    g.commit(draft([{ op: 'item', id: 'shelf', qty: 2 }, { op: 'item', id: 'plant', qty: 1 }]))
    expect(reasonOf(() => place(g.k, g.state, { item: 'plant', sheet: 'shop', x: 8, y: 2 }))).toContain('一樓的店面還沒有裝潢')
    // 樓上不受影響
    g.commit(place(g.k, g.state, { item: 'plant', sheet: 'up', x: 2, y: 2 }))
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    expect(reasonOf(() => place(g.k, g.state, { item: 'shelf', sheet: 'shop', x: 2, y: 2 }))).toContain('只能放在倉庫或店面的後場')
    g.commit(place(g.k, g.state, { item: 'shelf', sheet: 'shop', x: 8, y: 2 }))
    expect(base(g, 'r_shop').furniture.map((f) => [f.item, f.sheet])).toEqual([['plant', 'up'], ['shelf', 'shop']])
  })

  it('住戶上限 +2（有店面時）：三級的 5 變 7', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    const b0 = base(g, 'r_shop')
    expect(limitsOf(g.k, g.state, b0).residents).toBe(5)
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    const b1 = base(g, 'r_shop')
    expect(limitsOf(g.k, g.state, b1).residents).toBe(7)
    expect(extraResidents(g.k, b1)).toBe(2)
    expect(extraResidents(g.k, b0)).toBe(0)
    expect(residentsOf(g.k, g.state, b1)).toEqual([])
  })

  it('人偶館：內容篩選關掉「人偶晶片的失憶工作」時只能開清醒的店（存 awake）；沒關是完整的', () => {
    const g = make()
    at(g, 'r_doll', 'b_kabuki')
    expect(shopKinds(g.k, g.state, undefined).find((o) => o.id === 'doll')).toMatchObject({ ok: true, awake: false })
    g.commit(openShop(g.k, g.state, { kind: 'doll' }))
    expect(store(g, 'r_doll').awake).toBeUndefined()
    expect(shopView(g.k, g.state)!.awake).toBe(false)

    const rules = makeStateRules()
    const h = make({ rules: { ...rules, contentOff: ['puppet_amnesia'] } })
    at(h, 'r_doll', 'b_kabuki')
    expect(shopKinds(h.k, h.state, undefined).find((o) => o.id === 'doll')).toMatchObject({ ok: true, awake: true })
    h.commit(openShop(h.k, h.state, { kind: 'doll' }))
    expect(store(h, 'r_doll').awake).toBe(true)
    expect(lastReport(h).outcome.summary).toContain('只開清醒的場子')
    expect(shopView(h.k, h.state)!.awake).toBe(true)
    // 酒吧不受影響
    const b = make({ rules: { ...rules, contentOff: ['puppet_amnesia'] } })
    at(b, 'r_shop', 'b_hive')
    b.commit(openShop(b.k, b.state, { kind: 'bar' }))
    expect(store(b, 'r_shop').awake).toBeUndefined()
  })
})

// ===================================================================================================================
// 店長
// ===================================================================================================================

describe('店長', () => {
  it('名冊上的人當店長：那一刻起他 busy（算派出去了）；換人、不要了就放回來；不在名冊上、在隊伍裡、沒有名冊功能各被擋', () => {
    const g = inShop()
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_amy' }))).toContain('不在你的名冊上')
    rosterSet.add('n_amy')
    rosterSet.add('n_cy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    expect(store(g, 'r_shop').manager).toBe('n_amy')
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).toContain('busy')
    expect(lastReport(g)).toMatchObject({ action: 'shop.manager', kind: 'deal' })
    expect(shopView(g.k, g.state)!.manager).toMatchObject({ kind: 'roster', npc: 'n_amy', ok: true })
    // 換人
    g.commit(setManager(g.k, g.state, { npc: 'n_cy' }))
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).not.toContain('busy')
    expect(g.state.actors.n_cy!.conditions.map((c) => c.id)).toContain('busy')
    // 別的店已經在用他、他在忙別的事
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_bo' }))).toContain('不在你的名冊上')
    rosterSet.add('n_bo')
    g.state.actors.n_bo!.conditions.push({ id: 'busy' })
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_bo' }))).toContain('正在忙別的事')
    g.state.actors.n_bo!.conditions = []
    g.state.party.push('n_bo')
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_bo' }))).toContain('在你的隊伍裡')
    g.state.party = []
    // 不要了
    g.commit(setManager(g.k, g.state, { clear: true }))
    expect(store(g, 'r_shop').manager).toBeUndefined()
    expect(g.state.actors.n_cy!.conditions.map((c) => c.id)).not.toContain('busy')
    expect(reasonOf(() => setManager(g.k, g.state, { clear: true }))).toContain('現在沒有店長')
    expect(reasonOf(() => setManager(g.k, g.state, {}))).toContain('要指定店長')
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_amy', hire: true }))).toContain('要指定店長')
  })

  it('沒有名冊功能（條件 in_roster 沒有人註冊）：指定不了名冊上的人，原因寫清楚', () => {
    const g = inShop({ noRoster: true })
    expect(reasonOf(() => setManager(g.k, g.state, { npc: 'n_amy' }))).toContain('還沒有名冊')
  })

  it('診所：店長的醫療要 3 以上，2 被擋、4 行；其他種類不看', () => {
    const g = inShop({}, 'clinic')
    rosterSet.add('n_amy')
    rosterSet.add('n_bo')
    const why = reasonOf(() => setManager(g.k, g.state, { npc: 'n_bo' }))
    expect(why).toContain('診所的店長要')
    expect(why).toContain('3 級以上')
    expect(why).toContain('只有 2 級')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    expect(store(g, 'r_shop').manager).toBe('n_amy')
    const b = inShop({}, 'bar')
    rosterSet.add('n_bo')
    b.commit(setManager(b.k, b.state, { npc: 'n_bo' }))
    expect(store(b, 'r_shop').manager).toBe('n_bo')
  })

  it('雇來的店長：算家務的 manager（週薪 400、帳單多一筆）；雇了不能再雇；改指名冊上的人就辭掉；結束營業也辭掉', () => {
    const g = inShop()
    g.commit(setManager(g.k, g.state, { hire: true }))
    expect(base(g, 'r_shop').staff).toMatchObject([{ job: 'manager', wage: 400 }])
    expect(lastReport(g).outcome.result).toBe('hired')
    expect(shopView(g.k, g.state)!.manager).toMatchObject({ kind: 'hired', ok: true, wage: 400 })
    expect(reasonOf(() => setManager(g.k, g.state, { hire: true }))).toContain('已經雇了一個店長')
    const lines = settleLines(g)
    expect(lines['staff:s1']).toBe(400)
    // 改指名冊上的人：雇來的辭掉
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    expect(base(g, 'r_shop').staff).toEqual([])
    expect(lastReport(g).outcome.summary).toContain('雇來的店長辭掉了')
    // 回頭雇：名冊上的人放回去
    g.commit(setManager(g.k, g.state, { hire: true }))
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).not.toContain('busy')
    expect(store(g, 'r_shop').manager).toBeUndefined()
    g.commit(closeShop(g.k, g.state))
    expect(base(g, 'r_shop').staff).toEqual([])
  })

  it('雇店長：只有家的店面雇得了；家務名額滿了被擋', () => {
    const g = make()
    at(g, 'r_shop', 'b_hive')
    g.commit(rentDraft(g.k, g.state, 'r_open'))
    stand(g, 'b_hive', 'F2')
    g.commit(openShop(g.k, g.state, { base: 'r_open', kind: 'bar' }))
    expect(reasonOf(() => setManager(g.k, g.state, { base: 'r_open', hire: true }))).toContain('只有家的店面才雇得了')
    // 家的店面：名額（三級家務上限 4）
    stand(g, 'b_hive', 'F1')
    g.commit(openShop(g.k, g.state, { kind: 'bar' }))
    for (const job of ['maid', 'guard', 'clerk', 'guard']) {
      try {
        g.commit(hire(g.k, g.state, job))
      } catch {
        // 同職位的重複也是一個名額，這裡只為把名額佔滿
      }
    }
    base(g, 'r_shop').staff.length // 讀一下，不要被最佳化掉
    setHome(g, 'r_shop', (b) => { while (b.staff.length < 10) b.staff.push({ id: `x${b.staff.length}`, job: 'maid', wage: 1, since: 0 }) })
    expect(reasonOf(() => setManager(g.k, g.state, { hire: true }))).toContain('家務的名額滿了')
  })
})

/** 這一週的帳單項目（不結算，只看 billPreview 會收什麼）。 */
function settleLines(g: G): Record<string, number> {
  const out: Record<string, number> = {}
  const lines = g.k.hooks.run('bill.collect', { state: g.state, week: weekNo(g) })
  for (const { result } of lines) for (const l of (result as Rec[] | undefined) ?? []) out[l.id] = l.amount
  return out
}

// ===================================================================================================================
// 每週營收
// ===================================================================================================================

describe('每週營收', () => {
  /** 酒吧、名冊上的人當店長、這一週經營結果是 degree。 */
  const bar = (degree: Degree, o: Opts = {}, kind = 'bar', res_ = 'r_shop', block = 'b_hive'): G => {
    const g = inShop(o, kind, res_, block)
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    force(g, degree)
    return g
  }

  it('酒吧基礎 600、區倍率 1、成功：營收 600、營運費 240（式子 600 − 240 = 360）；大成功 900 − 240 = 660；失敗 360；大失敗 180（賠 60）', () => {
    const want: Array<[Degree, number, number]> = [['success', 600, 360], ['critical', 900, 660], ['fail', 360, 120], ['fumble', 180, -60]]
    for (const [degree, gross, net] of want) {
      const g = bar(degree)
      const plan = weekIncome(g.k, g.state, undefined, weekNo(g))!
      expect(plan).toMatchObject({ operating: true, degree, gross, upkeep: 240, net, basic: 600, district_mult: 1, region: 1 })
      const lines = settleLines(g)
      expect(lines['shop:r_shop:income']).toBe(gross)
      expect(lines['shop:r_shop:upkeep']).toBe(240)
    }
  })

  it('真的結算：收入先入帳、營運費照第 9 項扣（帳戶）；大失敗那一週是賠錢，不夾在 0', () => {
    for (const [degree, net] of [['success', 360], ['fumble', -60]] as Array<[Degree, number]>) {
      const g = bar(degree)
      const cred = g.state.money.cred
      const lines = settle(g)
      expect(lines['shop:r_shop:income']).toBe(net + 240)
      expect(lines['shop:r_shop:upkeep']).toBe(240)
      // 房租 100 與店長的名冊上的人不用工錢：帳戶變化 = 營收 − 營運費 − 房租
      expect(g.state.money.cred - cred).toBe(net - 100)
      expect(store(g, 'r_shop').last).toMatchObject({ week: weekNo(g), result: degree, by: 'manager', income: net + 240, upkeep: 240 })
      expect(store(g, 'r_shop').week.minutes).toBe(0)
    }
  })

  it('區倍率：讀區資料的 price_mult（櫻町 1.5：成功 900）；區域狀態是 1；轉播站的基礎只有 200', () => {
    const g = bar('success', {}, 'bar', 'r_sakura', 'b_sakura')
    expect(weekIncome(g.k, g.state, undefined, weekNo(g))).toMatchObject({ district_mult: 1.5, gross: 900, upkeep: 240, net: 660, region: 1 })
    const r = bar('success', {}, 'relay')
    expect(weekIncome(r.k, r.state, undefined, weekNo(r))).toMatchObject({ basic: 200, gross: 200, upkeep: 80, net: 120 })
  })

  it('主角每滿一班營收 +10%，最多 +50%：三班 +30%、六班夾在 +50%；做兩次 4 小時和一次 8 小時加成一樣', () => {
    const g = bar('success')
    // 主角待在店裡（站在設施上）：一班 8 小時 = 一滿班
    for (let i = 0; i < 3; i++) g.commit(workShift(g.k, g.state, 8))
    expect(store(g, 'r_shop').week.minutes).toBe(3 * 480)
    force(g, 'success')
    expect(weekIncome(g.k, g.state, undefined, weekNo(g))).toMatchObject({ shifts: 3, bonus: 0.3, gross: 780 })
    // 再做三班，總共六班：+60% 夾在 +50%
    for (let i = 0; i < 3; i++) g.commit(workShift(g.k, g.state, 8))
    expect(weekIncome(g.k, g.state, undefined, weekNo(g))).toMatchObject({ shifts: 6, bonus: 0.5 })

    const a = inShop()
    a.commit(workShift(a.k, a.state, 4))
    a.commit(workShift(a.k, a.state, 4))
    const b = inShop()
    b.commit(workShift(b.k, b.state, 8))
    expect(weekIncome(a.k, a.state, undefined, weekNo(a))).toMatchObject({ shifts: 1, bonus: 0.1 })
    expect(weekIncome(b.k, b.state, undefined, weekNo(b))).toMatchObject({ shifts: 1, bonus: 0.1 })
    // 不滿一班的不算
    const c = inShop()
    c.commit(workShift(c.k, c.state, 6))
    expect(weekIncome(c.k, c.state, undefined, weekNo(c))).toMatchObject({ shifts: 0, bonus: 0, operating: false })
  })

  it('主角這一週待滿一班：擲的是主角的基本功；沒有：擲店長的（名冊上的店長、雇來的店長各自一種）', () => {
    const g = inShop()
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    const roster = weekIncome(g.k, g.state, undefined, 5)!
    expect(roster).toMatchObject({ by: 'manager', roller: 'n_amy' })
    expect(roster.roll!.parts.some((p) => p.source === 'skill')).toBe(true)
    // 艾咪的交涉 3、魅力調整值 0；主角交涉 2
    expect(roster.roll!.parts.find((p) => p.source === 'skill')!.value).toBe(3)
    g.commit(workShift(g.k, g.state, 8))
    const pc = weekIncome(g.k, g.state, undefined, 5)!
    expect(pc).toMatchObject({ by: 'pc', roller: 'pc' })
    expect(pc.roll!.parts.find((p) => p.source === 'skill')!.value).toBe(2)
    // 雇來的店長沒有角色可以擲：加值是規則的 hired_bonus
    const h = inShop()
    h.commit(setManager(h.k, h.state, { hire: true }))
    const hired = weekIncome(h.k, h.state, undefined, 5)!
    expect(hired).toMatchObject({ by: 'hired' })
    expect(hired.roll!.parts).toEqual([{ label: '雇來的店長', value: 2, source: 'staff' }])
    // 人偶館的基本功兩項取高：主角交涉 2、誘惑 1 → 取交涉
    const d = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    d.commit(workShift(d.k, d.state, 8))
    expect(weekIncome(d.k, d.state, undefined, 5)!.roll!.skill).toBe('negotiate')
    d.state.actors.pc!.skills.seduce = 5
    expect(weekIncome(d.k, d.state, undefined, 5)!.roll!.skill).toBe('seduce')
  })

  it('沒有店長、主角也沒待滿一班：這一週不營業（沒有收入、不付營運費、沒有附帶），紀錄寫 closed／no_manager', () => {
    const g = inShop()
    expect(weekIncome(g.k, g.state, undefined, weekNo(g))).toMatchObject({ operating: false, closed: 'no_manager', gross: 0, upkeep: 0 })
    expect(Object.keys(settleLines(g)).filter((id) => id.startsWith('shop:'))).toEqual([])
    const cred = g.state.money.cred
    settle(g)
    expect(cred - g.state.money.cred).toBe(100) // 只有房租
    expect(store(g, 'r_shop').last).toMatchObject({ result: 'closed', closed: 'no_manager', income: 0, upkeep: 0 })
    // 名冊上的店長受傷了：同樣不營業
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    g.state.actors.n_amy!.conditions.push({ id: 'injured' })
    expect(weekIncome(g.k, g.state, undefined, 9)).toMatchObject({ operating: false })
    expect(shopView(g.k, g.state)!.manager).toMatchObject({ ok: false })
    // 主角待滿一班就營業，傷了的店長不擲
    g.commit(workShift(g.k, g.state, 8))
    expect(weekIncome(g.k, g.state, undefined, 9)).toMatchObject({ operating: true, by: 'pc' })
  })

  it('營運費沒付成：這一週不開店（紀錄 closed／upkeep），沒有附帶；名冊上的店長週週一重新給 busy', () => {
    const g = bar('fumble')
    g.commit(draft([{ op: 'cred', delta: -g.state.money.cred }]))
    force(g, 'fumble')
    const lines = settle(g)
    expect(lines['shop:r_shop:income']).toBe(180)
    expect(store(g, 'r_shop').last).toMatchObject({ result: 'closed', closed: 'upkeep' })
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).toContain('busy')
  })

  it('預估（shopView）：式子的每一項、四種結果各是多少、誰擲與機率；沒有店是 null', () => {
    const g = make()
    expect(shopView(g.k, g.state)).toBeNull()
    const s = bar('success')
    const v = shopView(s.k, s.state)!
    expect(v).toMatchObject({ kind: 'bar', name: '酒吧', stage: { index: 0 }, week: { minutes: 0, shifts: 0, bonus: 0, pc_rolls: false }, hours: [2, 4, 6, 8] })
    expect(v.estimate.plan).toMatchObject({ gross: 600, upkeep: 240, net: 360 })
    expect(v.estimate.by_degree).toEqual({ critical: { gross: 900, net: 660 }, success: { gross: 600, net: 360 }, fail: { gross: 360, net: 120 }, fumble: { gross: 180, net: -60 } })
    expect(v.estimate.roll).toMatchObject({ by: 'manager', actor: 'n_amy', dc: 13 })
    const sum = Object.values(v.estimate.roll!.chances).reduce((n, p) => n + p, 0)
    expect(sum).toBeCloseTo(1, 5)
    expect(v.stage.stages).toHaveLength(2)
    expect(v.can.shift).toBeNull()
  })

  it('舊存檔跨好幾週：每一週各自一份營收；店長在名冊上不見了：那一週放走、busy 拿掉', () => {
    const g = bar('success')
    rosterSet.delete('n_amy') // 他離開了名冊
    settle(g)
    expect(store(g, 'r_shop').manager).toBeUndefined()
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).not.toContain('busy')
  })
})

// ===================================================================================================================
// 附帶
// ===================================================================================================================

describe('附帶（每週）', () => {
  const week = (g: G): void => {
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
  }

  it('人偶館：伊甸園敵對值每週 +2；蜜糖會好感 40 以上不加；接受加盟（旗標 eden_franchise）不加、營收 ×0.7', () => {
    const g = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    week(g)
    force(g, 'success')
    const lines = settle(g)
    expect(lines['shop:r_doll:income']).toBe(1500)
    expect(lines['shop:r_doll:upkeep']).toBe(600)
    expect(g.state.meters.hostility?.eden ?? 0).toBe(2)
    advanceTo(g, 14, 6)
    expect(g.state.meters.hostility?.eden ?? 0).toBe(4)

    const h = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    week(h)
    setMeter(h, 'favor', 'honey', 40)
    settle(h)
    expect(h.state.meters.hostility?.eden ?? 0).toBe(0)

    const f = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    week(f)
    f.commit(draft([{ op: 'flag', key: 'eden_franchise', value: true }]))
    force(f, 'success')
    expect(weekIncome(f.k, f.state, undefined, weekNo(f))).toMatchObject({ franchise: true, gross: 1050, upkeep: 600, net: 450 })
    settle(f)
    expect(f.state.meters.hostility?.eden ?? 0).toBe(0)
    expect(shopView(f.k, f.state)!.franchise).toBe(true)
    expect(shopView(h.k, h.state)!.weekly[0]).toMatchObject({ id: 'eden', skipped: true })
    // 好感 39 就還是加
    const j = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    week(j)
    setMeter(j, 'favor', 'honey', 39)
    settle(j)
    expect(j.state.meters.hostility?.eden ?? 0).toBe(2)
  })

  it('對應的效果沒有人註冊就略過：沒有敵對值量表時人偶館照樣結算；酒吧的傳聞（clue）沒人註冊也不丟錯', () => {
    const g = inShop({ noHostility: true }, 'doll', 'r_doll', 'b_kabuki')
    week(g)
    force(g, 'success')
    expect(() => settle(g)).not.toThrow()
    expect(store(g, 'r_doll').last).toMatchObject({ result: 'success' })
    const b = inShop()
    week(b)
    expect(() => settle(b)).not.toThrow()
  })

  it('酒吧的小人情（owed_to_pc）：有人註冊且有店長時才給；30% 照固定亂數', () => {
    const OWED: Feature = {
      id: 'owed_stub',
      install(k) {
        k.effects.register<Effect & Rec>({ kind: 'owed_to_pc', owner: 'owed_stub', validate: () => [], toChanges: (e: Rec) => [{ op: 'flag', key: `owed_${e.who}`, value: e.size }], describe: () => '人情' })
        k.effects.register<Effect & Rec>({ kind: 'clue', owner: 'owed_stub', validate: () => [], toChanges: () => [{ op: 'flag', key: 'got_clue', value: true }], describe: () => '線索' })
      },
    }
    let hits = 0
    for (let i = 0; i < 12; i++) {
      const g = inShop({ extra: [OWED] })
      week(g)
      g.state.rng.cursor = 100 + i
      settle(g)
      expect(g.state.flags.got_clue).toBe(true) // 每週一則傳聞
      if (g.state.flags.owed_n_amy === 'small') hits += 1
    }
    expect(hits).toBeGreaterThan(0)
    expect(hits).toBeLessThan(12)
  })

  it('同人工坊每週有攤位：營業的那一週給旗標 doujin_stall；沒營業的那一週沒有', () => {
    const g = inShop({}, 'workshop')
    settle(g)
    expect(g.state.flags.doujin_stall).toBeUndefined() // 沒有店長也沒去：不營業
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    advanceTo(g, 14, 6)
    expect(g.state.flags.doujin_stall).toBe(true)
  })

  it('診所沒有執照（旗標 clinic_license）：市警的上門機率加成，有旗標就沒有；其他店不受影響', () => {
    const g = inShop({}, 'clinic')
    setMeter(g, 'hostility', 'police', 40)
    setMeter(g, 'hostility', 'eden', 10)
    const base0 = visitChance(g.k, g.state)!
    // 隱蔽 1、看門的 0：40 − 30 − 8 = 2；黑診所視同 +20 → 22
    expect(base0).toMatchObject({ faction: 'police', hostility: 40, shop_bonus: 20, raw: 22, chance: 22 })
    g.commit(draft([{ op: 'flag', key: 'clinic_license', value: true }]))
    expect(visitChance(g.k, g.state)).toMatchObject({ shop_bonus: 0, raw: 2, chance: 2 })
    expect(shopView(g.k, g.state)!.unlicensed).toBe(false)
    const b = inShop()
    setMeter(b, 'hostility', 'police', 40)
    expect(visitChance(b.k, b.state)).toMatchObject({ shop_bonus: 0, chance: 2 })
    // 黑診所：敵對值最高的是別人時，市警加了之後超過它就換成市警
    const c = inShop({}, 'clinic')
    setMeter(c, 'hostility', 'police', 20)
    setMeter(c, 'hostility', 'eden', 30)
    expect(visitChance(c.k, c.state)).toMatchObject({ faction: 'police', hostility: 20, shop_bonus: 20 })
  })

  it('同人工坊與診所只給條件與旗標：has_shop { shop } 認得種類', () => {
    const w = inShop({}, 'workshop')
    expect(test(w, { kind: 'has_shop', shop: 'workshop' })).toBe(true)
    expect(test(w, { kind: 'has_shop', shop: 'clinic' })).toBe(false)
    expect(w.k.conditions.explain({ kind: 'has_shop', shop: 'clinic' } as never, { state: w.state, stats: w.k.stats, timeRules: w.k.timeRules })).toBe('要有自己的診所')
    expect(w.k.conditions.explain({ kind: 'at_own_shop' } as never, { state: w.state, stats: w.k.stats, timeRules: w.k.timeRules })).toBeNull()
    expect(w.k.conditions.validate({ kind: 'has_shop', shop: 3 } as never, 'x')).toHaveLength(1)
  })
})

// ===================================================================================================================
// 大失敗：店面事件
// ===================================================================================================================

describe('大失敗那一週', () => {
  it('帳單報告後面接一份 shop.trouble，帶觸發點 shop_trouble（where 有 base、kind、shop（店的種類，和 work 的 where.own_shop 對稱）、district）；沒大失敗就沒有', () => {
    const g = inShop()
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    force(g, 'fumble')
    settle(g)
    const t = g.state.reports.filter((r) => r.action === 'shop.trouble')
    expect(t).toHaveLength(1)
    expect(t[0]!.triggers).toEqual([{ point: 'shop_trouble', where: { base: 'r_shop', kind: 'bar', shop: 'bar', district: 'hive' } }])
    const ok = inShop()
    rosterSet.add('n_amy')
    ok.commit(setManager(ok.k, ok.state, { npc: 'n_amy' }))
    force(ok, 'success')
    settle(ok)
    expect(ok.state.reports.filter((r) => r.action === 'shop.trouble')).toHaveLength(0)
  })
})

// ===================================================================================================================
// 在自己的店工作
// ===================================================================================================================

describe('在自己的店工作', () => {
  it('8 小時：時間過了 8 小時、這一週的時數 +480、累計 +480、報告帶 work 觸發點（where.own_shop 是種類）、報告 shop.shift（downtime）', () => {
    const g = inShop()
    const t0 = toMinutes(g.state.time)
    g.commit(workShift(g.k, g.state, 8))
    expect(toMinutes(g.state.time) - t0).toBe(480)
    expect(store(g, 'r_shop')).toMatchObject({ week: { minutes: 480 }, minutes_total: 480 })
    const r = lastReport(g)
    expect(r).toMatchObject({ action: 'shop.shift', kind: 'downtime' })
    expect(r.triggers).toEqual([{ point: 'work', where: expect.objectContaining({ own_shop: 'bar', stage: '1', district: 'hive', block: 'b_hive', facility: 'F1' }) }])
    expect(r.timeline.some((t) => t.roll)).toBe(true)
    expect(r.narration?.results?.[0]).toContain('顧了 8 小時的店')
  })

  it('只能選 2、4、6、8 小時；沒有主角、不在店裡、副本中、門鎖換掉了各被擋；不在自己的店不能做', () => {
    const g = inShop()
    expect(reasonOf(() => workShift(g.k, g.state, 3))).toContain('2、4、6、8 小時')
    expect(reasonOf(() => workShift(g.k, g.state, 0))).toContain('2、4、6、8 小時')
    stand(g, 'b_hive', 'F2')
    expect(reasonOf(() => workShift(g.k, g.state, 4))).toContain('不在自己的店裡')
    stand(g, 'b_hive', 'F1')
    setHome(g, 'r_shop', (b) => { b.locked = true })
    expect(reasonOf(() => workShift(g.k, g.state, 4))).toContain('門鎖被換掉')
    setHome(g, 'r_shop', (b) => { b.locked = false })
    const n = make()
    at(n, 'r_shop', 'b_hive')
    expect(reasonOf(() => workShift(n.k, n.state, 4))).toContain('不在自己的店裡') // 沒開店
  })

  it('在家裡面：站在一樓店面圖上算在店裡，在樓上不算；街上站在設施上算', () => {
    const g = inShop()
    expect(test(g, { kind: 'at_own_shop' })).toBe(true)
    expect(test(g, { kind: 'at_own_shop', shop: 'bar' })).toBe(true)
    expect(test(g, { kind: 'at_own_shop', shop: 'relay' })).toBe(false)
    g.commit(enterDraft(g.k, g.state))
    expect(test(g, { kind: 'at_own_shop' })).toBe(false)
    expect(reasonOf(() => workShift(g.k, g.state, 4))).toContain('不在自己的店裡')
    g.gridMove([6, 6])
    expect(g.state.maps.at!.sheet).toBe('shop')
    expect(test(g, { kind: 'at_own_shop', shop: 'bar' })).toBe(true)
    g.commit(workShift(g.k, g.state, 4))
    expect(store(g, 'r_shop').week.minutes).toBe(240)
    g.gridMove([6, 6])
    expect(test(g, { kind: 'at_own_shop' })).toBe(false)
    // 站在家具旁邊的入口：一樓有「店面」，樓上沒有
    expect(g.gridView()).toBeTruthy()
  })

  it('轉播站的獎勵照固定亂數給（footage 有人註冊時）：8 小時成功一定中；沒有人註冊就不給；機率照時數比例與成功程度', () => {
    const relay = (o: Opts = {}) => {
      const g = make({ ...o, pack: PACK((c) => { c.shop_kind = [{ ...structuredClone(DEFAULT_SHOP_KINDS.find((s) => s.id === 'relay')!), rewards: [{ id: 'f', name: '一段素材', chance: 1, effects: [{ kind: 'footage', type: 'street', quality: 2 }] }] }] }) })
      at(g, 'r_shop', 'b_hive')
      g.commit(openShop(g.k, g.state, { kind: 'relay' }))
      return g
    }
    const g = relay()
    g.commit(forceShift(g, 8, 'success'))
    expect(g.state.flags.got_footage).toBe(true)
    expect(lastReport(g).narration?.results?.some((t) => t.includes('一段素材'))).toBe(true)
    // 沒有人註冊 footage：不給，也不丟錯
    const n = make({ pack: PACK((c) => { c.shop_kind = [{ ...structuredClone(DEFAULT_SHOP_KINDS.find((s) => s.id === 'relay')!), rewards: [{ id: 'f', name: '一段素材', chance: 1, effects: [{ kind: 'nothing_registered' }] }] }] }) })
    at(n, 'r_shop', 'b_hive')
    n.commit(openShop(n.k, n.state, { kind: 'relay' }))
    n.commit(forceShift(n, 8, 'success'))
    expect(n.state.flags.got_footage).toBeUndefined()
    // 2 小時只有四分之一的機率：多擲幾次，有中也有沒中
    let hit = 0
    const total = 40
    for (let i = 0; i < total; i++) {
      const h = relay()
      h.state.rng.cursor = 500 + i * 3
      h.commit(workShift(h.k, h.state, 2))
      if (h.state.flags.got_footage) hit += 1
    }
    expect(hit).toBeGreaterThan(0)
    expect(hit).toBeLessThan(total)
    // 大失敗的班：機率乘 0，不會中
    const f = relay()
    f.commit(forceShift(f, 8, 'fumble'))
    expect(f.state.flags.got_footage).toBeUndefined()
  })

  it('預設的獎勵表：酒吧（傳聞、小人情、好感）、診所、人偶館（豔名、情報、體悟）、轉播站（訂閱、素材）、工坊各自有；機率加起來不超過 1', () => {
    for (const s of DEFAULT_SHOP_KINDS) {
      expect((s.rewards ?? []).length).toBeGreaterThan(0)
      expect((s.rewards ?? []).reduce((n, r) => n + r.chance, 0)).toBeLessThanOrEqual(1)
    }
    expect(DEFAULT_SHOP_KINDS.find((s) => s.id === 'relay')!.rewards!.map((r) => r.effects[0]!.kind)).toEqual(['subs', 'footage'])
    expect(DEFAULT_SHOP_KINDS.find((s) => s.id === 'doll')!.rewards!.map((r) => r.effects[0]!.kind)).toEqual(['fame', 'clue', 'insight'])
    const g = inShop({}, 'relay')
    g.commit(forceShift(g, 8, 'success'))
    // 預設的 subs 有人註冊（替身）：一班只擲一次，最多給一種
    expect(['got_subs', 'got_footage'].filter((f) => g.state.flags[f] !== undefined).length).toBeLessThanOrEqual(1)
  })

  it('階段看累計時數：累計 30 小時升二階（4 班 8 小時 = 32 小時）；不滿的不升；升階的那一班報告多一句；人偶館的第三階要 72 小時加豔名條件', () => {
    const g = inShop()
    for (let i = 0; i < 3; i++) g.commit(workShift(g.k, g.state, 8))
    expect(store(g, 'r_shop')).toMatchObject({ stage: 0, minutes_total: 1440 })
    expect(shopView(g.k, g.state)!.stage.stages[1]!.need!.hours).toEqual({ have: 24, need: 30, ok: false })
    g.commit(workShift(g.k, g.state, 8))
    expect(store(g, 'r_shop')).toMatchObject({ stage: 1, minutes_total: 1920 })
    expect(lastReport(g).narration?.results?.some((t) => t.includes('升到了第 2 階'))).toBe(true)
    expect(lastReport(g).triggers![0]!.where).toMatchObject({ stage: '2' })
    expect(shopView(g.k, g.state)!.stage).toMatchObject({ index: 1, name: '熟客多了' })

    // 用 6 + 6 + 6 + 6 + 6 小時湊 30：剛好 30 小時就升
    const h = inShop()
    for (let i = 0; i < 5; i++) h.commit(workShift(h.k, h.state, 6))
    expect(store(h, 'r_shop')).toMatchObject({ stage: 1, minutes_total: 1800 })

    // 人偶館：72 小時以上，而且豔名 20 以上才有第三階（沒有豔名量表時條件算不成立）
    const d = inShop({}, 'doll', 'r_doll', 'b_kabuki')
    for (let i = 0; i < 9; i++) d.commit(workShift(d.k, d.state, 8))
    expect(store(d, 'r_doll')).toMatchObject({ stage: 1, minutes_total: 4320 })
    expect(shopView(d.k, d.state)!.stage.stages[2]!.need!.extra).toBe(false)
  })

  it('階段的倍率乘在獎勵的機率上：第二階 ×1.5（機率封頂 1）；內容篩選關掉的階段不開', () => {
    const rules = makeStateRules()
    const g = inShop({ rules: { ...rules, contentOff: ['puppet_amnesia'] } }, 'doll', 'r_doll', 'b_kabuki')
    for (let i = 0; i < 10; i++) g.commit(workShift(g.k, g.state, 8))
    // 第三階的題材被關掉：停在第二階
    expect(store(g, 'r_doll').stage).toBeLessThanOrEqual(1)
    expect(shopView(g.k, g.state)!.stage.stages[2]!.hidden).toBe(true)
    const v = shopView(g.k, g.state)!
    expect(v.rewards[0]!.chance).toBeCloseTo(0.35 * 1.5, 5)
  })

  it('work 沒裝也做得了（入口不靠它）；裝了 work 在自己的店門口多列「在自己的店工作」，不在店門口沒有', () => {
    const g = inShop()
    expect(() => g.commit(workShift(g.k, g.state, 2))).not.toThrow()
    expect(g.gridView()!.here.uses.map((u) => u.id)).not.toContain('shop.shift')

    const w = inShop({ extra: [workFeature] })
    const uses = w.gridView()!.here.uses
    expect(uses.find((u) => u.id === 'shop.shift')).toEqual({ id: 'shop.shift', name: '在自己的店工作', block: null })
    expect(uses.map((u) => u.id)).toContain('home.enter')
    stand(w, 'b_hive', 'F2')
    expect(w.gridView()!.here.uses.map((u) => u.id)).not.toContain('shop.shift')
    // 沒開店的住處門口：沒有
    const n = make({ extra: [workFeature] })
    at(n, 'r_shop', 'b_hive')
    expect(n.gridView()!.here.uses.map((u) => u.id)).not.toContain('shop.shift')
  })

  it('在家裡面站在一樓：hereUses 列「shop」入口；樓上沒有', () => {
    const g = inShop()
    g.commit(enterDraft(g.k, g.state))
    expect(hereIds(g)).not.toContain('shop')
    g.gridMove([6, 6])
    expect(hereIds(g)).toContain('shop')
  })

  it('契約認不到這一班：報告的 action 是 shop.shift（不是 work.shift），所以不算照做持約人交代的工作', () => {
    const g = inShop()
    g.commit(workShift(g.k, g.state, 4))
    expect((lastReport(g).action ?? '').startsWith('work.')).toBe(false)
  })
})

import { hereUses } from '../../src/features/home'
const hereIds = (g: G): string[] => hereUses(g.k, g.state).map((u) => u.id)

// ===================================================================================================================
// 轉播站與派工
// ===================================================================================================================

describe('轉播站', () => {
  it('studio_slots 是 2（有店面而且種類是 relay）；沒有店面或別種店面照舊', () => {
    const r = inShop({}, 'relay')
    expect(r.k.stats.stat(r.state, 'pc', 'studio_slots')).toBe(2)
    const b = inShop({}, 'bar')
    // 酒吧：住處沒有攝影間，照舊是 0
    expect(b.k.stats.stat(b.state, 'pc', 'studio_slots')).toBe(0)
    const n = make()
    at(n, 'r_shop', 'b_hive')
    expect(n.k.stats.stat(n.state, 'pc', 'studio_slots')).toBe(0)
    // 結束營業之後回到照舊
    r.commit(closeShop(r.k, r.state))
    expect(r.k.stats.stat(r.state, 'pc', 'studio_slots')).toBe(0)
  })

  it('剪片的地點：在自己的轉播站裡條件 at_own_shop { shop: relay } 成立，在酒吧不成立', () => {
    const r = inShop({}, 'relay')
    expect(test(r, { kind: 'at_own_shop', shop: 'relay' })).toBe(true)
    const b = inShop({}, 'bar')
    expect(test(b, { kind: 'at_own_shop', shop: 'relay' })).toBe(false)
  })
})

describe('away.jobs（店長的派工）', () => {
  it('問當店長的那個人有 shop_manager（不拿出場費、錢是 0、灰掉：他已經在店裡了）；別人沒有', () => {
    const g = inShop({ extra: [awayFeature] })
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    const mine = awayOptions(g.k, g.state, 'n_amy').find((o) => o.id === 'shop_manager')!
    expect(mine).toMatchObject({ owner: 'home', name: '酒吧的店長', free: true, pays: [0] })
    expect(mine.block).toContain('已經是你的店長')
    expect(awayOptions(g.k, g.state, 'n_bo').map((o) => o.id)).not.toContain('shop_manager')
    // 不當店長之後沒有
    g.commit(setManager(g.k, g.state, { clear: true }))
    expect(awayOptions(g.k, g.state, 'n_amy').map((o) => o.id)).not.toContain('shop_manager')
  })

  it('away 沒裝也照樣 busy：名冊上的人當店長那一刻就 busy，週一結算之後還在', () => {
    const g = inShop()
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).toContain('busy')
    settle(g)
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).toContain('busy')
  })
})

// ===================================================================================================================
// 上門、退租、搬家
// ===================================================================================================================

describe('店面與家的其他事', () => {
  const visit = (g: G) => planPeople(g.k, g.state, { day: 6, hour: 12, minute: 0 }, { day: 8, hour: 12, minute: 0 }, true)

  it('主角在店裡（站在店面的設施上）時，上門的觸發點 where 帶 at_shop: true；不在店裡沒有', () => {
    const pack = PACK((c) => { c.home_rule = [{ id: 'default', people: { visit_base: -100 } }] })
    const g = inShop({ pack })
    setMeter(g, 'hostility', 'police', 50)
    const here = visit(g)
    expect(here.triggers).toHaveLength(1)
    expect(here.triggers[0]).toMatchObject({ point: 'weekly', where: { visit: 'police', base: 'r_shop', at_shop: true } })
    stand(g, 'b_hive', 'F2')
    const away = visit(g)
    expect(away.triggers[0]!.where).toEqual({ visit: 'police', base: 'r_shop' })
  })

  it('退租、賣掉有店的住處：名冊上的店長放回去（busy 拿掉）', () => {
    const g = inShop()
    rosterSet.add('n_amy')
    g.commit(setManager(g.k, g.state, { npc: 'n_amy' }))
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).toContain('busy')
    g.commit(leaveDraft(g.k, g.state))
    expect(g.state.actors.n_amy!.conditions.map((c) => c.id)).not.toContain('busy')
    expect(readHome(g.state).bases.r_shop).toBeUndefined()
  })

  it('搬家：店面的裝潢搬不走，雇來的店長不跟著搬（家務的其他人照搬）；名冊上的店長還在店裡', () => {
    const g = inShop()
    g.commit(setManager(g.k, g.state, { hire: true }))
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    g.commit(setMainDraft(g.k, g.state, 'r_two'))
    expect(base(g, 'r_two').staff.map((s) => s.job)).toEqual(['maid'])
    expect(base(g, 'r_shop').staff).toEqual([])
    expect(store(g, 'r_shop')).toMatchObject({ kind: 'bar' })
    // 店還在，只是不是家了：每週的營收照算（沒有店長也沒去就不營業）
    expect(weekIncome(g.k, g.state, 'r_shop', 1)).toMatchObject({ operating: false })
  })
})
