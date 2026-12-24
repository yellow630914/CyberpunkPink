// 驗收測試：dev/work/M7-npc-gaps.md（cpp-feature）。NPC 主動上門、家園人手的後果（帳房、看門的、耳目、機娘被駭）、無名路人、活動小字、走動。
// 規格：DOWNTIME 7.8～7.10；NPC_SYSTEM 5.2、5.3；dev/adr/0023；不變式 1680～1699。
// 家的那一半沿用 M5-home-people 的小世界（一條街、兩個住處）；NPC 的那一半沿用 M6 的測試世界（四號塔的巷子，何伯在 F1）。
// 骰面：本檔的擲骰都是「存檔種子＋用途」的雜湊，不動游標；要一定中就把規則調成 100%，要一定不中調成 0。

import { describe, expect, it } from 'vitest'
import type { Actor, ContentPack, Feature, ReportDraft } from '../../src'
import { gridHere, standCells, toMinutes } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import {
  DEFAULT_PEOPLE, DEFAULT_STAFF_JOBS, activeJobs, enterDraft, fire, hire, hireBlock, homeFeature, homeRules, leakFactions, planPeople, readHome, reflash, reflashBlock, rentDraft, visitChance,
} from '../../src/features/home'
import { restFeature } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import * as npcs from '../../src/features/npcs'
import type { Game } from '../../src/shell/game'
import {
  METER_CONTENT, M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_SETUPS, m6World, makeActor, makeGame, meet, meterFeature, passTime, peopleOf, personOf, standAt, stateHash, testMeter,
} from '../../src/testkit'
import streetData from '../../data/rules/npc_street_rules.json'

type Rec = Record<string, any>

// ===================================================================================================================
// 家的那一半（小世界：和 M5-home-people 一樣）
// ===================================================================================================================

const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########']
const L2 = [...L1, '#...........#', '#...........#', '#############']
const ZONES1 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const ZONES2 = [...ZONES1, '#ccccccccccc#', '#ccccccccccc#', '#############']
const ROOMS1 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 } }
const ROOMS2 = { ...ROOMS1, c: { name: '客房間', slots: 6 } }
const homeMap = (id: string, layout: string[], zones: string[], rooms: Rec): Rec => ({
  id, kind: 'home', size: [layout[0]!.length, layout.length], rooms,
  sheets: [{ id: 'main', name: id, size: [layout[0]!.length, layout.length], layout, zones, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const STREET: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '別處' }, { id: 'F3', at: [5, 1], mark: 'F', name: '野外' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })
const ITEMS: Rec[] = [
  furn('bed2', '雙人床', { function: 'bed', beds: 2, size: [2, 2] }),
  furn('sofa', '沙發', { function: 'seat', seats: 2, size: [2, 1] }),
  furn('chg', '充電座', { function: 'charger', size: [1, 1] }),
  furn('safe', '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
]

const PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(STREET), homeMap('home_l1', L1, ZONES1, ROOMS1), homeMap('home_l2', L2, ZONES2, ROOMS2)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別處' }, F3: { type: 'fac_home', name: '野外' } } }],
    residence: [
      { id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } },
    ],
    item: structuredClone(ITEMS),
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
  }
  patch(c)
  return { id: 'npc_gaps_home_test', content: c as unknown as ContentPack['content'] }
}

const STUDIO_STUB: Feature = {
  id: 'studio_stub',
  install(k) {
    k.stats.defineStat({ id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9, base: () => 1 })
  },
}
const person = (id: string, name: string): Actor => makeActor({ id, name, role: 'npc' })
const PEOPLE = (): Actor[] => [person('n_amy', '艾咪'), person('n_bo', '鮑'), person('n_cy', '西')]
const AFF = testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const HOS = testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })
const FAV = testMeter({ kind: 'favor', owner: 'security', name: '好感', min: 0, max: 100, start: 0, keyed: 'faction' })

const make = (o: { pack?: ContentPack; meters?: Array<'affinity' | 'hostility' | 'favor'> } = {}) => {
  const meters = o.meters ?? ['affinity', 'hostility', 'favor']
  const defs = [AFF, HOS, FAV].filter((d) => meters.includes(d.kind as never))
  const { game } = makeGame({
    features: [meterFeature(...defs), characterFeature, worldFeature, billsFeature, homeFeature, restFeature, STUDIO_STUB],
    content: [METER_CONTENT, o.pack ?? PACK()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never, actors: PEOPLE(),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const advanceTo = (g: G, day: number, hour = 6) => advance(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time))
const stand = (g: G, at: string) => { g.commit(arrive(g.k, g.state, 'b_hive', at)) }
const setMeter = (g: G, kind: string, key: string, v: number) => { g.commit(draft([{ op: 'meter', kind, key, set: v } as never])) }
const main = (g: G) => readHome(g.state).bases[readHome(g.state).main!]!
const setHome = (g: G, fn: (b: ReturnType<typeof main>) => void) => {
  const h = readHome(g.state)
  fn(h.bases[h.main!]!)
  g.state.ext.home = JSON.parse(JSON.stringify(h))
}
let uid = 0
const furnish = (g: G, rows: Array<[string, number, number]>) => setHome(g, (b) => { for (const [it, x, y] of rows) b.furniture.push({ uid: `f${++uid}`, item: it, sheet: 'main', x, y, rot: 0 }) })
const inHome = (o: Parameters<typeof make>[0] & { furniture?: Array<[string, number, number]> } = {}): G => {
  const g = make(o)
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  stand(g, 'F1')
  uid = 0
  furnish(g, o.furniture ?? [['bed2', 1, 1]])
  return g
}
const actions = (g: G, a: string) => g.state.reports.filter((r) => r.action === a)
const HOME_RULES = (people: Rec): ContentPack => PACK((c) => { c.home_rule = [{ id: 'default', people }] })

describe('M7-npc-gaps 一：主動上門的規則與格式（1680）', () => {
  it('預設：親密度 50、每週 30%、看門的好感 2、被駭 5%、同人韌體 800；資料可以蓋；格式不對載不進來', () => {
    expect(DEFAULT_PEOPLE).toMatchObject({ dropin_affinity: 50, dropin_pct: 30, guard_favor: 2, hack_pct: 5, reflash_cost: 800 })
    const g = make({ pack: HOME_RULES({ dropin_pct: 10, dropin_affinity: 70 }) })
    expect(homeRules(g.k).people).toMatchObject({ dropin_pct: 10, dropin_affinity: 70, guard_favor: 2 })
    for (const people of [{ dropin_pct: 'x' }, { hack_pct: 1.5 }, { reflash_cost: 99999 }, { dropin_nope: 1 }]) expect(() => make({ pack: HOME_RULES(people) }), JSON.stringify(people)).toThrow(/people/)
  })

  it('職位的新欄位：預設女僕有 spy_for（緋櫻）、家用機娘 hackable；格式不對載不進來', () => {
    expect(DEFAULT_STAFF_JOBS.find((j) => j.id === 'maid')).toMatchObject({ spy_for: 'hizakura' })
    expect(DEFAULT_STAFF_JOBS.find((j) => j.id === 'robot')).toMatchObject({ hackable: true })
    for (const bad of [{ spy_for: 5 }, { hackable: 'yes' }]) {
      expect(() => make({ pack: PACK((c) => { c.staff_job = [{ id: 'x', name: 'x', wage: 1, effect: { key: 'comfort' }, ...bad }] }) })).toThrow(/staff_job\/x/)
    }
  })
})

describe('M7-npc-gaps 二：熟人主動上門（1680、1681）', () => {
  const SURE = HOME_RULES({ dropin_pct: 100 })
  const WEEK1 = { day: 7, hour: 5, minute: 0 }
  const WEEK1_END = { day: 7, hour: 7, minute: 0 }

  it('1680 候選：親密度 49 不來、50 來；沒有人選就不擲、也不出報告', () => {
    const g = inHome({ pack: SURE })
    setMeter(g, 'affinity', 'n_amy', 49)
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toEqual([])
    advanceTo(g, 7, 7)
    expect(actions(g, 'home.weekly')).toEqual([])
    setMeter(g, 'affinity', 'n_amy', 50)
    const plan = planPeople(g.k, g.state, WEEK1, WEEK1_END, true)
    expect(plan.drops).toMatchObject([{ npc: 'n_amy' }])
  })

  it('1680 排除：主角自己、隊友、忙碌的人、已經是訪客或住戶的人、不在 actors 裡的人、門鎖被換掉的家', () => {
    const g = inHome({ pack: SURE })
    for (const id of ['n_amy', 'n_bo', 'n_cy']) setMeter(g, 'affinity', id, 60)
    g.state.meters.affinity!.n_ghost = 60
    g.state.actors.n_amy!.conditions = [{ id: 'busy', until: 99999 } as never]
    g.state.party = ['pc', 'n_bo']
    setHome(g, (b) => { b.visitors.push({ npc: 'n_cy', until: 99999 }) })
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toEqual([])
    // 被抓、躲風頭的人也來不了；放出來了就可以（fix-long T5）
    for (const id of ['arrested', 'lying_low']) {
      g.state.actors.n_amy!.conditions = [{ id } as never]
      expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops, id).toEqual([])
    }
    g.state.actors.n_amy!.conditions = [{ id: 'arrested', until: 1 } as never]
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toMatchObject([{ npc: 'n_amy' }])
    g.state.actors.n_amy!.conditions = []
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toMatchObject([{ npc: 'n_amy' }])
    setHome(g, (b) => { b.locked = true })
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toEqual([])
  })

  it('1680 機率：0% 從不來；100% 一定來、一週最多一位（候選好幾個也只有一位）；擲骰與挑人只看存檔種子（同一個狀態問兩次一樣、不動游標）', () => {
    const never = inHome({ pack: HOME_RULES({ dropin_pct: 0 }) })
    setMeter(never, 'affinity', 'n_amy', 90)
    expect(planPeople(never.k, never.state, WEEK1, WEEK1_END, true).drops).toEqual([])
    const g = inHome({ pack: SURE })
    for (const id of ['n_amy', 'n_bo', 'n_cy']) setMeter(g, 'affinity', id, 60)
    const a = planPeople(g.k, g.state, WEEK1, WEEK1_END, true)
    expect(a.drops).toHaveLength(1)
    expect(planPeople(g.k, g.state, WEEK1, WEEK1_END, true).drops).toEqual(a.drops)
    const cursor = g.state.rng.cursor
    advanceTo(g, 7, 7)
    expect(g.state.rng.cursor - cursor).toBeLessThanOrEqual(1)
  })

  it('1681 主角在家：熟人成了訪客（待 2～4 小時、從這個週一 06:00 起算）、報告有固定句子與 home.dropin 拍子、觸發點 weekly where.dropin', () => {
    const g = inHome({ pack: SURE })
    setMeter(g, 'affinity', 'n_amy', 60)
    g.commit(enterDraft(g.k, g.state))
    advanceTo(g, 7, 7)
    const weekly = actions(g, 'home.weekly')
    expect(weekly).toHaveLength(1)
    const v = main(g).visitors.find((x) => x.npc === 'n_amy')!
    expect(v).toBeDefined()
    const six = toMinutes({ day: 7, hour: 6, minute: 0 })
    expect(v.until - six).toBeGreaterThanOrEqual(2 * 60)
    expect(v.until - six).toBeLessThanOrEqual(4 * 60)
    const hours = (v.until - six) / 60
    expect(weekly[0]!.outcome.summary).toBe(`艾咪順路來找你，在客廳坐下了，會待 ${hours} 小時。`)
    const beat = weekly[0]!.timeline.find((b) => b.tag === 'home.dropin')!
    expect(beat.data).toMatchObject({ npc: 'n_amy', inside: true, hours, base: 'r_two' })
    expect(weekly[0]!.triggers).toEqual([{ point: 'weekly', where: { dropin: 'n_amy', base: 'r_two', inside: true } }])
  })

  it('1681 到時間離開：親密度 +1～+3（既有的訪客離開）', () => {
    const g = inHome({ pack: SURE })
    setMeter(g, 'affinity', 'n_amy', 60)
    g.commit(enterDraft(g.k, g.state))
    advanceTo(g, 7, 7)
    advance(g, 5 * 60)
    expect(main(g).visitors).toEqual([])
    const aff = g.state.meters.affinity!.n_amy!
    expect(aff).toBeGreaterThanOrEqual(61)
    expect(aff).toBeLessThanOrEqual(63)
  })

  it('1681 主角不在家：沒遇上，只有一句話與觸發點（inside: false）；不加訪客、不動親密度', () => {
    const g = inHome({ pack: SURE })
    setMeter(g, 'affinity', 'n_amy', 60)
    advanceTo(g, 7, 7)
    const weekly = actions(g, 'home.weekly')
    expect(weekly[0]!.outcome.summary).toBe('艾咪來敲過你家的門，你不在，留了話就走了。')
    expect(weekly[0]!.triggers).toEqual([{ point: 'weekly', where: { dropin: 'n_amy', base: 'r_two', inside: false } }])
    expect(main(g).visitors).toEqual([])
    expect(g.state.meters.affinity!.n_amy).toBe(60)
  })

  it('1681 同時在場滿了（沒有床位也沒有訪客座）：改成沒遇上', () => {
    const g = inHome({ pack: SURE, furniture: [] })
    setMeter(g, 'affinity', 'n_amy', 60)
    g.commit(enterDraft(g.k, g.state))
    advanceTo(g, 7, 7)
    expect(actions(g, 'home.weekly')[0]!.triggers).toEqual([{ point: 'weekly', where: { dropin: 'n_amy', base: 'r_two', inside: false } }])
    expect(main(g).visitors).toEqual([])
  })
})

describe('M7-npc-gaps 三：帳房從保險箱墊付（1682）', () => {
  const bills = (g: G) => actions(g, 'bill.settle')

  it('有帳房、保險箱有現金、帳戶不夠付房租與工錢：多一個收入項（帳房從保險箱墊付）、結算後保險箱扣同樣的錢、帳單付清', () => {
    const g = inHome({ furniture: [['bed2', 1, 1], ['safe', 5, 6]] })
    g.commit(hire(g.k, g.state, 'clerk'))
    setHome(g, (b) => { b.safe_cash = 1000 })
    g.state.money.cred = 0
    advanceTo(g, 7)
    const settle = bills(g)[0]!
    const line = settle.timeline.find((b) => (b.data as Rec | undefined)?.id === 'home:clerk')!
    expect(line.data).toMatchObject({ id: 'home:clerk', owner: 'home', name: '帳房從保險箱墊付', kind: 'income', paid: 400 })
    expect(settle.outcome.result).toBe('paid')
    expect(main(g).safe_cash).toBe(600)
    expect(main(g).arrears).toBe(0)
    expect(g.state.money.cred).toBe(0)
  })

  it('保險箱的錢不夠：只補到保險箱有多少，剩下照一般欠繳；帳戶夠付、沒有帳房、保險箱是空的都不出這一項', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'clerk'))
    setHome(g, (b) => { b.safe_cash = 150 })
    g.state.money.cred = 0
    advanceTo(g, 7)
    expect(bills(g)[0]!.timeline.find((b) => (b.data as Rec | undefined)?.id === 'home:clerk')!.data).toMatchObject({ paid: 150 })
    expect(main(g).safe_cash).toBe(0)
    expect(bills(g)[0]!.outcome.result).toBe('short')
    // 帳戶夠付
    const rich = inHome()
    rich.commit(hire(rich.k, rich.state, 'clerk'))
    setHome(rich, (b) => { b.safe_cash = 1000 })
    advanceTo(rich, 7)
    expect(bills(rich)[0]!.timeline.some((b) => (b.data as Rec | undefined)?.id === 'home:clerk')).toBe(false)
    expect(main(rich).safe_cash).toBe(1000)
    // 沒有帳房
    const none = inHome()
    setHome(none, (b) => { b.safe_cash = 1000 })
    none.state.money.cred = 0
    advanceTo(none, 7)
    expect(bills(none)[0]!.timeline.some((b) => (b.data as Rec | undefined)?.id === 'home:clerk')).toBe(false)
    expect(main(none).safe_cash).toBe(1000)
    // 保險箱是空的
    const empty = inHome()
    empty.commit(hire(empty.k, empty.state, 'clerk'))
    empty.state.money.cred = 0
    advanceTo(empty, 7)
    expect(bills(empty)[0]!.timeline.some((b) => (b.data as Rec | undefined)?.id === 'home:clerk')).toBe(false)
  })
})

describe('M7-npc-gaps 四：看門的對那個勢力的好感（1683）', () => {
  it('雇的時候指定勢力：付成的那一週那個勢力好感 +2；沒指定（職位資料也沒有）不加；別的職位不收 faction；不認得的勢力擋', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'guard', { faction: 'f_beta' }))
    expect(main(g).staff[0]).toMatchObject({ job: 'guard', faction: 'f_beta' })
    advanceTo(g, 7)
    expect(g.state.meters.favor?.f_beta).toBe(2)
    advanceTo(g, 14)
    expect(g.state.meters.favor?.f_beta).toBe(4)
    expect(g.state.meters.favor?.f_alpha).toBeUndefined()
    const bare = inHome()
    bare.commit(hire(bare.k, bare.state, 'guard'))
    advanceTo(bare, 7)
    expect(bare.state.meters.favor ?? {}).toEqual({})
    expect(hireBlock(g.k, g.state, 'maid', { faction: 'f_beta' })).toBe('派遣女僕不收保護費，不用指定勢力。')
    expect(hireBlock(g.k, g.state, 'guard', { faction: 'f_none' })).toBe('沒有「f_none」這個勢力。')
  })

  it('職位資料有 faction 就用它；沒付成就被辭掉、不加好感；規則 guard_favor 可以改、沒有 favor 量表不發', () => {
    const g = inHome({ pack: PACK((c) => { c.staff_job = [{ id: 'guard', name: '看門的', wage: 200, effect: { key: 'guard', value: 15 }, faction: 'f_alpha' }]; c.home_rule = [{ id: 'default', people: { guard_favor: 5 } }] }) })
    g.commit(hire(g.k, g.state, 'guard'))
    advanceTo(g, 7)
    expect(g.state.meters.favor?.f_alpha).toBe(5)
    const broke = inHome()
    broke.commit(hire(broke.k, broke.state, 'guard', { faction: 'f_beta' }))
    broke.state.money.cred = 0
    broke.state.money.cash = 0
    advanceTo(broke, 7)
    expect(main(broke).staff).toEqual([])
    expect(broke.state.meters.favor ?? {}).toEqual({})
    const noMeter = inHome({ meters: ['affinity', 'hostility'] })
    noMeter.commit(hire(noMeter.k, noMeter.state, 'guard', { faction: 'f_beta' }))
    expect(() => advanceTo(noMeter, 7)).not.toThrow()
  })
})

describe('M7-npc-gaps 五：耳目（1684）', () => {
  const SPY = (extra: Rec = {}): ContentPack => PACK((c) => {
    c.staff_job = [{ id: 'maid', name: '派遣女僕', wage: 250, effect: { key: 'comfort', value: 2 }, spy_chance: 1, spy_for: 'f_alpha', contract: true }]
    c.home_rule = [{ id: 'default', people: { ...extra } }]
  })

  it('耳目在職期間讓那個勢力視同曝光：上門機率 ×2；辭掉就回來；exposed 欄位只反映真的曝光、peopleView 不帶 spy', () => {
    const g = inHome({ pack: SPY() })
    setMeter(g, 'hostility', 'f_alpha', 70)
    const base = visitChance(g.k, g.state)!
    expect(base.chance).toBe(base.raw)
    g.commit(hire(g.k, g.state, 'maid'))
    expect(main(g).staff[0]!.spy).toBe(true)
    expect(leakFactions(g.k, g.state, main(g))).toEqual(['f_alpha'])
    const spied = visitChance(g.k, g.state)!
    expect(spied.chance).toBe(base.chance * 2)
    expect(spied.exposed).toBe(false)
    const hired = g.state.reports.at(-1)!
    expect(JSON.stringify([hired.timeline, hired.outcome, hired.narration])).not.toMatch(/spy|耳目|通風報信/)
    g.commit(fire(g.k, g.state, 'maid'))
    expect(visitChance(g.k, g.state)!.chance).toBe(base.chance)
  })

  it('不是耳目（旗標沒擲中）不外洩；來的勢力在外洩名單裡時上門的觸發點多 spied: true', () => {
    const clean = inHome({ pack: PACK((c) => { c.staff_job = [{ id: 'maid', name: '派遣女僕', wage: 250, effect: { key: 'comfort', value: 2 }, spy_chance: 0, spy_for: 'f_alpha' }] }) })
    clean.commit(hire(clean.k, clean.state, 'maid'))
    expect(main(clean).staff[0]!.spy).toBeUndefined()
    expect(leakFactions(clean.k, clean.state, main(clean))).toEqual([])
    const g = inHome({ pack: SPY({ visit_base: -100 }) })
    setMeter(g, 'hostility', 'f_alpha', 50)
    const week = [{ day: 7, hour: 5, minute: 0 }, { day: 7, hour: 7, minute: 0 }] as const
    expect(planPeople(g.k, g.state, week[0], week[1], true).triggers).toEqual([{ point: 'weekly', where: { visit: 'f_alpha', base: 'r_two' } }])
    g.commit(hire(g.k, g.state, 'maid'))
    expect(planPeople(g.k, g.state, week[0], week[1], true).triggers).toEqual([{ point: 'weekly', where: { visit: 'f_alpha', base: 'r_two', spied: true } }])
  })
})

describe('M7-npc-gaps 六：機娘被駭與換同人韌體（1685）', () => {
  const HACK = HOME_RULES({ hack_pct: 100 })
  const withRobot = (o: Parameters<typeof inHome>[0] = {}): G => {
    const g = inHome({ ...o, furniture: [['bed2', 1, 1], ['chg', 3, 6]] })
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    return g
  }
  const robot = (g: G) => activeJobs(g.k, g.state, main(g)).find((a) => a.job.id === 'robot')!

  it('每個週一擲 hack_pct：100% 一定被駭（旗標、固定句子、觸發點 where.hacked）；0% 從不；沒有機娘的家不擲', () => {
    const g = withRobot({ pack: HACK })
    expect(robot(g).ok).toBe(true)
    advanceTo(g, 7)
    expect(main(g).staff[0]).toMatchObject({ job: 'robot', hacked: true })
    const weekly = actions(g, 'home.weekly')
    expect(weekly[0]!.outcome.summary).toContain('家用機娘的韌體紀錄裡多了一筆你沒做過的更新。')
    expect(weekly[0]!.triggers).toContainEqual({ point: 'weekly', where: { hacked: 'robot', base: 'r_two' } })
    const calm = withRobot({ pack: HOME_RULES({ hack_pct: 0 }) })
    advanceTo(calm, 7)
    expect(main(calm).staff[0]!.hacked).toBeUndefined()
    const none = inHome({ pack: HACK })
    advanceTo(none, 7)
    expect(actions(none, 'home.weekly')).toEqual([])
  })

  it('被駭的後果：設成看家的機娘不再算看家（舒適度的效果不變）；外洩給敵對值最高的勢力（機率 ×2）；沒有敵對值就沒有外洩', () => {
    const g = withRobot({ pack: HACK })
    setMeter(g, 'hostility', 'f_alpha', 70)
    setMeter(g, 'hostility', 'f_beta', 40)
    const before = visitChance(g.k, g.state)!
    expect(robot(g)).toMatchObject({ ok: true, effect: { key: 'watch' } })
    advanceTo(g, 7)
    expect(robot(g)).toMatchObject({ ok: false, effect: { key: 'watch' } })
    expect(leakFactions(g.k, g.state, main(g))).toEqual(['f_alpha'])
    expect(visitChance(g.k, g.state)!.chance).toBe(before.chance * 2)
    const quiet = withRobot({ pack: HACK })
    advanceTo(quiet, 7)
    expect(main(quiet).staff[0]!.hacked).toBe(true)
    expect(leakFactions(quiet.k, quiet.state, main(quiet))).toEqual([])
  })

  it('換同人韌體：花 800（先扣帳戶、不夠扣現金）、之後不再被駭、被駭與耳目的旗標清掉、不再外洩；只有機娘可以換；換過不能再換；錢不夠擋', () => {
    const g = withRobot({ pack: HACK })
    setMeter(g, 'hostility', 'f_alpha', 70)
    advanceTo(g, 7)
    const cred = g.state.money.cred
    expect(reflashBlock(g.k, g.state, 'robot')).toBeNull()
    g.commit(reflash(g.k, g.state, 'robot'))
    expect(g.state.reports.at(-1)).toMatchObject({ action: 'home.staff', kind: 'deal', outcome: { result: 'reflashed' } })
    expect(g.state.money.cred).toBe(cred - 800)
    expect(main(g).staff[0]).toMatchObject({ firmware: 'doujin' })
    expect(main(g).staff[0]!.hacked).toBeUndefined()
    expect(leakFactions(g.k, g.state, main(g))).toEqual([])
    expect(robot(g).ok).toBe(true)
    advanceTo(g, 14)
    expect(main(g).staff[0]!.hacked).toBeUndefined()
    expect(reflashBlock(g.k, g.state, 'robot')).toBe('已經換成同人韌體了。')
    expect(reflashBlock(g.k, g.state, 'nope')).toContain('沒有請可以換韌體的家務')
    const poor = withRobot({ pack: HACK })
    poor.state.money.cred = 300
    poor.state.money.cash = 400
    expect(reflashBlock(poor.k, poor.state, 'robot')).toMatch(/錢不夠/)
    poor.state.money.cash = 500
    poor.commit(reflash(poor.k, poor.state, 'robot'))
    expect([poor.state.money.cred, poor.state.money.cash]).toEqual([0, 0])
  })

  it('舊存檔的家務沒有新欄位：讀出來照舊；新欄位原樣存讀', () => {
    const g = withRobot()
    const raw = JSON.parse(JSON.stringify(g.state.ext.home)) as Rec
    expect(raw.bases.r_two.staff[0].hacked).toBeUndefined()
    raw.bases.r_two.staff[0].hacked = true
    raw.bases.r_two.staff[0].firmware = 'doujin'
    raw.bases.r_two.staff[0].faction = 'f_beta'
    g.state.ext.home = raw
    expect(main(g).staff[0]).toMatchObject({ hacked: true, firmware: 'doujin', faction: 'f_beta' })
  })
})

// ===================================================================================================================
// NPC 的那一半（M6 的測試世界：四號塔的巷子 14 × 5，何伯在 F1 (1,1)）
// ===================================================================================================================

const SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] as const
const EVERY = (n: [number, number]): Record<string, [number, number]> => Object.fromEntries(SEGMENTS.map((s) => [s, n]))
const WALKER = 'npc_tw6_walker'
const walkerNpc: Rec = { id: WALKER, name: '阿閒', kind: 'citizen', age: 40, gender: 'female', guard: 12, wealth: 1, haunts: [{ district: M6_DISTRICT, block: M6_BLOCKS.lane }] }

/** 換掉 npc_street_rule（沒寫的欄位用內建預設：全關；null 是整張空的，也就是全關。內建資料的示意規則被這一筆整筆取代）。 */
function world(rule: Rec | null, more: (c: Record<string, Rec[]>) => void = () => {}): ContentPack {
  const w = m6World()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc = [...(c.npc ?? []), walkerNpc]
  c.npc_street_rule = [{ id: 'default', name: '測試的路人規則', ...(rule ?? {}) }]
  more(c)
  return w
}
const lane = (rule: Rec | null, more?: (c: Record<string, Rec[]>) => void): Game => M6_SETUPS.quest_demo({ world: world(rule, more) }).game
const segmentNow = (g: Game): string => ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'][Math.floor((((g.state.time.hour - g.k.timeRules.dawnHour + 24) % 24)) / 4)]!
const passers = (g: Game) => peopleOf(g).filter((p) => p.role === 'passerby')
const POOL = [{ id: 'p1', name: '路人甲', doing: ['在等人。'] }]

describe('M7-npc-gaps 七：無名路人（1686、1687）', () => {
  it('1686 預設（規則表是空的）一個路人也沒有；時段人數 [0,0] 也沒有；沒有樣式也沒有', () => {
    expect(passers(lane(null))).toEqual([])
    expect(passers(lane({ passers: { count: EVERY([0, 0]), pool: POOL } }))).toEqual([])
    expect(passers(lane({ passers: { count: EVERY([3, 3]), pool: [] } }))).toEqual([])
    expect(npcs.DEFAULT_STREET_RULES).toEqual({ passers: { count: {}, pool: [] }, activities: [], walk: { step_minutes: 0, range: 2, passers: true } })
  })

  it('0ik⑨ 網內只有網內的路人樣式（net: true），現實的街上只有現實的：同一份資料，區標了 net 才換', () => {
    const pool = [{ id: 'real_1', name: '送貨的外送員', weight: 1 }, { id: 'net_1', name: '掛著化身的閒逛者', weight: 1, net: true }]
    const rule = { passers: { count: EVERY([6, 6]), pool } }
    const real = passers(lane(rule))
    expect(real).toHaveLength(6)
    expect(new Set(real.map((p) => p.ref))).toEqual(new Set(['real_1']))
    const gNet = lane(rule)
    ;(gNet.k.content.get('district', gNet.state.location.district!) as Rec).net = true // 到了網內的街區（直接標區；進網的路另有測試）
    const inNet = passers(gNet)
    expect(inNet).toHaveLength(6)
    expect(new Set(inNet.map((p) => p.ref))).toEqual(new Set(['net_1']))
    // 內建資料：每一個網內樣式都不是現實的人（成年人的稱呼，沒有「外送員」「上班族」），現實的樣式都沒有 net
    const builtin = (streetData as Rec[])[0]!.passers.pool as Rec[]
    expect(builtin.filter((x) => x.net === true).length).toBeGreaterThanOrEqual(2)
    for (const x of builtin.filter((x) => x.net === true)) expect(x.name).not.toMatch(/外送|上班族|住戶|店員|保全/)
    expect(builtin.some((x) => x.net !== true)).toBe(true)
  })

  it('1686 路人站在街上：人數照時段的範圍、role passerby、by npcs、ref 是樣式 id、uses 是空的、id 帶街區與序號；格子在街上的候選格裡；同一刻問兩次一樣、不動狀態', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: POOL } })
    const before = stateHash(g.state)
    const ps = passers(g)
    expect(ps).toHaveLength(3)
    expect(ps.map((p) => p.id)).toEqual([0, 1, 2].map((i) => `passerby:${M6_BLOCKS.lane}:${i}`))
    const cells = standCells(gridHere(g.k, g.state)!.sheet)
    for (const p of ps) {
      expect(p).toMatchObject({ name: '路人甲', role: 'passerby', by: 'npcs', ref: 'p1', uses: [] })
      expect(cells).toContainEqual(p.at)
    }
    expect(passers(g)).toEqual(ps)
    expect(stateHash(g.state)).toBe(before)
  })

  it('1686 人數在 [最少, 最多] 之間（固定亂數）；不同街區各算各的；時段沒有寫的人數是 0', () => {
    const g = lane({ passers: { count: EVERY([1, 4]), pool: POOL } })
    for (const b of [M6_BLOCKS.lane, M6_BLOCKS.alley, M6_BLOCKS.cafe]) {
      standAt(g, b, 'E1')
      const n = passers(g).length
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(4)
      expect(passers(g).every((p) => p.id.startsWith(`passerby:${b}:`))).toBe(true)
    }
    const only = lane({ passers: { count: { [segmentNow(lane(null))]: [2, 2] }, pool: POOL } })
    expect(passers(only)).toHaveLength(2)
    const other = SEGMENTS.find((s) => s !== segmentNow(only))!
    expect(passers(lane({ passers: { count: { [other]: [5, 5] }, pool: POOL } }))).toEqual([])
  })

  it('1686 樣式依權重挑、segments 有寫就只在那幾個時段；權重 0 之外的樣式都有機會（權重大的多）', () => {
    const g = lane({ passers: { count: EVERY([4, 4]), pool: [{ id: 'a', name: '甲', weight: 1000 }, { id: 'b', name: '乙', weight: 0.001 }] } })
    expect(passers(g).every((p) => p.ref === 'a')).toBe(true)
    const here = segmentNow(g)
    const off = SEGMENTS.find((s) => s !== here)!
    const g2 = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'only', name: '限定', segments: [off] }] } })
    expect(passers(g2)).toEqual([])
    const g3 = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'only', name: '限定', segments: [here] }] } })
    expect(passers(g3)).toHaveLength(3)
  })

  it('1687 路人不進 npcsHere（沒有 NPC 資料）、不能互動；附近的人不列路人（相鄰的也不列；待修 0w、不變式 2782），格子上照有；具名的人照舊', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: POOL } })
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).toEqual(peopleOf(g).filter((p) => p.role !== 'passerby').map((p) => p.id))
    expect(peopleOf(g).some((p) => p.id === M6_HEBO)).toBe(true)
    const target = passers(g)[0]!
    meet(g, target.id)
    expect(personOf(g, target.id)).toMatchObject({ role: 'passerby', near: true })
    const view = npcs.nearbyPeople(g.k, g.state)
    expect([...view.near, ...view.folded].some((p) => p.role === 'passerby')).toBe(false)
  })

  it('1687 路人不擋路、可以和主角同格；站在要地的地圖上沒有路人（只有街區圖）', () => {
    const g = lane({ passers: { count: EVERY([5, 5]), pool: POOL } })
    const p = passers(g)[0]!
    meet(g, p.id)
    expect(personOf(g, p.id)!.near).toBe(true)
    g.enterMap('map_tw6_tower', { place: { where: 'site', id: 's_tw6_tower' } } as never)
    expect(passers(g)).toEqual([])
  })
})

describe('M7-npc-gaps 八：活動小字（1688、1689）', () => {
  const doing = (g: Game, id: string, role = 'npc', ref?: string): string | undefined => npcs.doingOf(g.k, g.state, { id, role, ...(ref ? { ref } : {}) })

  it('1688 符合的列裡條件寫得最多的勝出；同分取前面的；沒有符合的列是 undefined；沒有規則是 undefined', () => {
    const g = lane({
      activities: [
        { id: 'any', texts: ['任何地方。'] },
        { id: 'f1', facility: ['F1'], texts: ['在樓長室。'] },
        { id: 'f1_role', facility: ['F1'], role: ['npc'], texts: ['樓長室裡的人。'] },
        { id: 'f1_role_2', facility: ['F1'], role: ['npc'], texts: ['不會被選到。'] },
      ],
    })
    expect(doing(g, M6_HEBO)).toBe('樓長室裡的人。')
    expect(doing(g, 'someone', 'resident')).toBe('任何地方。')
    expect(doing(lane({ activities: [{ id: 'x', facility: ['nowhere'], texts: ['不會出現。'] }] }), M6_HEBO)).toBeUndefined()
    expect(doing(lane(null), M6_HEBO)).toBeUndefined()
  })

  it('1688 條件：時段、身分、勢力、屬性、設施（街上寫 street；設施可以寫種類或標記 id）；每個條件都要成立', () => {
    const here = segmentNow(lane(null))
    const off = SEGMENTS.find((s) => s !== here)!
    const g = lane({
      activities: [
        { id: 'seg_off', segment: [off], texts: ['別的時段。'] },
        { id: 'street', facility: ['street'], role: ['npc'], texts: ['站在街上。'] },
        { id: 'faction', faction: ['f_none'], texts: ['別的勢力。'] },
        { id: 'attr', attr: ['元氣'], texts: ['有屬性。'] },
      ],
    })
    expect(doing(g, M6_HEBO)).toBeUndefined() // 何伯站在 F1，不在街上；時段、勢力、屬性都不符
    expect(doing(g, WALKER)).toBe('站在街上。')
    const g2 = lane({ activities: [{ id: 'seg_here', segment: [here], role: ['npc'], texts: ['這個時段。'] }] })
    expect(doing(g2, M6_HEBO)).toBe('這個時段。')
    expect(doing(g2, 'x', 'visitor')).toBeUndefined()
  })

  it('1688 字句由人、日子、時段的固定亂數挑：同一個時段（過幾分鐘）同一句；一定是那一列的字句之一；不動狀態', () => {
    const texts = ['一', '二', '三', '四', '五']
    const g = lane({ activities: [{ id: 'f1', facility: ['F1'], texts }] })
    const before = stateHash(g.state)
    const a = doing(g, M6_HEBO)!
    expect(texts).toContain(a)
    expect(doing(g, M6_HEBO)).toBe(a)
    expect(stateHash(g.state)).toBe(before)
    const seen = new Set<string>()
    for (let i = 0; i < 12; i++) {
      passTime(g, 4 * 60)
      seen.add(doing(g, M6_HEBO)!)
    }
    expect(seen.size).toBeGreaterThan(1)
    for (const t of seen) expect(texts).toContain(t)
  })

  it('1688 路人先用自己樣式的 doing，沒有再走 activities（role passerby、facility street）', () => {
    const g = lane({
      passers: { count: EVERY([2, 2]), pool: [{ id: 'own', name: '有小字', doing: ['自己的小字。'] }, { id: 'plain', name: '沒小字', weight: 0.000001 }] },
      activities: [{ id: 'p', role: ['passerby'], texts: ['共用的小字。'] }],
    })
    const own = passers(g)[0]!
    expect(doing(g, own.id, 'passerby', 'own')).toBe('自己的小字。')
    expect(doing(g, own.id, 'passerby', 'plain')).toBe('共用的小字。')
  })

  it('1689 附近的人每人多一個選填的 doing（有符合才有）；不在格子圖上的退路也給；別的回答者的人（resident、passenger……）看 role', () => {
    const g = lane({ activities: [{ id: 'f1', facility: ['F1'], texts: ['在樓長室。'] }, { id: 'r', role: ['rogue'], texts: ['流竄。'] }] })
    const view = npcs.nearbyPeople(g.k, g.state)
    const hebo = [...view.near, ...view.folded].find((p) => p.id === M6_HEBO)!
    expect(hebo.doing).toBe('在樓長室。')
    expect([...view.near, ...view.folded].filter((p) => p.id !== M6_HEBO).every((p) => p.doing === undefined)).toBe(true)
    g.commit({ kind: 'system', action: 'test.off', location: {}, party: [], timeline: [], changes: [{ op: 'map.at', to: null }], outcome: { result: 'ok', summary: '離開地圖。' } })
    expect(npcs.nearbyPeople(g.k, g.state).near.find((p) => p.id === M6_HEBO)!.doing).toBe('在樓長室。')
  })
})

describe('M7-npc-gaps 九：NPC 在格子上走動（1690、1691）', () => {
  const WALK = { step_minutes: 30, range: 2, passers: true }
  /** 時間撥到下一個時段的開頭。 */
  const atSegmentStart = (g: Game): Game => {
    passTime(g, npcs ? (60 * 4 - ((((g.state.time.hour - g.k.timeRules.dawnHour + 24) % 24) % 4) * 60 + g.state.time.minute)) : 0)
    return g
  }
  const at = (g: Game, id: string): [number, number] => personOf(g, id)!.at
  const cheb = (a: readonly [number, number], b: readonly [number, number]): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))

  it('1690 步數 0（預設）不走：整個時段同一格；時段開頭（第 0 步）和有走動時同一格（沒有走動時逐格相同）', () => {
    const still = atSegmentStart(lane({ walk: { step_minutes: 0, range: 2, passers: true } }))
    const moving = atSegmentStart(lane({ walk: WALK }))
    const start = at(still, WALKER)
    expect(at(moving, WALKER)).toEqual(start)
    for (let i = 0; i < 7; i++) {
      passTime(still, 30)
      expect(at(still, WALKER)).toEqual(start)
    }
  })

  it('1690 走動：同一步裡不動（29 分鐘）、每過 30 分鐘最多走 2 格、一直在街上的候選格裡；同一份狀態同一格；整段時間裡真的有換過格', () => {
    const g = atSegmentStart(lane({ walk: WALK }))
    const cells = standCells(gridHere(g.k, g.state)!.sheet)
    const trail: Array<[number, number]> = [at(g, WALKER)]
    passTime(g, 29)
    expect(at(g, WALKER)).toEqual(trail[0])
    passTime(g, 1)
    for (let i = 0; i < 7; i++) {
      const p = at(g, WALKER)
      expect(cells).toContainEqual(p)
      expect(at(g, WALKER)).toEqual(p)
      trail.push(p)
      passTime(g, 30)
    }
    for (let i = 1; i < trail.length; i++) expect(cheb(trail[i - 1]!, trail[i]!)).toBeLessThanOrEqual(2)
    expect(new Set(trail.map((p) => p.join(','))).size).toBeGreaterThan(1)
  })

  it('1690 範圍 range：1 時一步最多走 1 格；站在設施格上的人（何伯在 F1）不動；換時段整批重新挑（和以前一樣）', () => {
    const g = atSegmentStart(lane({ walk: { step_minutes: 30, range: 1, passers: true } }))
    let last = at(g, WALKER)
    const hebo = at(g, M6_HEBO)
    for (let i = 0; i < 7; i++) {
      passTime(g, 30)
      expect(cheb(last, at(g, WALKER))).toBeLessThanOrEqual(1)
      expect(at(g, M6_HEBO)).toEqual(hebo)
      last = at(g, WALKER)
    }
  })

  it('1691 走動之後互動的判斷和畫面一致：npc_near、nearBlock 都讀同一個位置；走到他旁邊（meet）之後相鄰', () => {
    const g = atSegmentStart(lane({ walk: WALK }))
    for (let i = 0; i < 5; i++) {
      passTime(g, 30)
      const p = personOf(g, WALKER)!
      expect(npcs.npcNear(g.k, g.state, WALKER)).toBe(p.near)
      const n = npcs.npcsHere(g.k, g.state).find((x) => x.id === WALKER)!
      expect(npcs.nearBlock(g.k, g.state, n) === null).toBe(p.near && p.seen)
      meet(g, WALKER)
      expect(npcs.npcNear(g.k, g.state, WALKER)).toBe(true)
    }
  })

  it('1690 路人跟著走（walk.passers）；walk.passers 是 false 時路人不動', () => {
    const base = { passers: { count: EVERY([4, 4]), pool: POOL } }
    const on = atSegmentStart(lane({ ...base, walk: WALK }))
    const off = atSegmentStart(lane({ ...base, walk: { ...WALK, passers: false } }))
    const start = passers(on).map((p) => p.at)
    expect(passers(off).map((p) => p.at)).toEqual(start)
    let moved = false
    for (let i = 0; i < 7; i++) {
      passTime(on, 30)
      passTime(off, 30)
      const now = passers(on).map((p) => p.at)
      now.forEach((p, j) => { if (p.join(',') !== start[j]!.join(',')) moved = true })
      expect(passers(off).map((p) => p.at)).toEqual(start)
    }
    expect(moved).toBe(true)
  })

  it('1690 walkCell 是純函式：同樣的鍵與時間同一格；候選格空是 null；步數 0 就是 pickCell', () => {
    const g = lane({ walk: WALK })
    const cells: Array<[number, number]> = [[1, 1], [2, 1], [3, 1], [4, 1]]
    const a = npcs.walkCell(g.k, g.state, ['x', 1], cells, WALK)
    expect(npcs.walkCell(g.k, g.state, ['x', 1], cells, WALK)).toEqual(a)
    expect(npcs.walkCell(g.k, g.state, ['x', 1], [], WALK)).toBeNull()
    expect(cells).toContainEqual(npcs.walkCell(g.k, g.state, ['x', 1], cells, { step_minutes: 0, range: 2 }))
  })
})

describe('M7-npc-gaps 十：規則表 npc_street_rule 的格式與資料（1692）', () => {
  // 世界的測試包會把格式不對的筆濾掉（worldFor），所以格式直接問 streetRuleProblems；載入時 defineKind 用的就是它（M2-data 的 schema 測試另外擋）
  const bad = (rule: Rec): void => { expect(npcs.streetRuleProblems({ id: 'default', ...rule }), JSON.stringify(rule)).not.toEqual([]) }

  it('格式不對載不進來：不認得的鍵、時段、人數範圍、樣式缺名字或重複、活動沒有字句、走動的數字', () => {
    bad({ nope: 1 })
    bad({ passers: { count: { noon_x: [1, 2] } } })
    bad({ passers: { count: { noon: [3, 1] } } })
    bad({ passers: { count: { noon: [0, 99] } } })
    bad({ passers: { pool: [{ id: 'a' }] } })
    bad({ passers: { pool: [{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }] } })
    bad({ passers: { pool: [{ id: 'a', name: 'x', weight: 0 }] } })
    bad({ passers: { pool: [{ id: 'a', name: 'x', segments: ['night'] }] } })
    bad({ activities: [{ id: 'a' }] })
    bad({ activities: [{ id: 'a', texts: [] }] })
    bad({ activities: [{ id: 'a', texts: ['x'], segment: ['night'] }] })
    bad({ activities: [{ id: 'a', texts: ['x'] }, { id: 'a', texts: ['y'] }] })
    bad({ walk: { range: 0 } })
    bad({ walk: { step_minutes: -1 } })
    bad({ walk: { step_minutes: 1000 } })
    bad({ walk: { passers: 'yes' } })
  })

  it('只寫一部分時沒寫的用內建預設（全關）；條件可以寫文字或文字的陣列', () => {
    const g = lane({ walk: { step_minutes: 15 } })
    expect(npcs.streetRules(g.k)).toMatchObject({ passers: { count: {}, pool: [] }, activities: [], walk: { step_minutes: 15, range: 2, passers: true } })
    const g2 = lane({ activities: [{ id: 'a', facility: 'F1', role: 'npc', segment: segmentNow(lane(null)), texts: ['在樓長室。'] }] })
    expect(npcs.doingOf(g2.k, g2.state, { id: M6_HEBO, role: 'npc' })).toBe('在樓長室。')
  })

  it('內建資料（engine/data/rules/npc_street_rules.json）合格、打開了路人與活動小字與走動（示意資料）', () => {
    const row = (streetData as Rec[]).find((r) => r.id === 'default')!
    expect(npcs.streetRuleProblems(row)).toEqual([])
    expect(row.passers.pool.length).toBeGreaterThan(0)
    expect(row.activities.length).toBeGreaterThan(0)
    expect(row.walk.step_minutes).toBeGreaterThan(0)
    expect(Object.values(row.passers.count as Rec).some((c: any) => c[1] > 0)).toBe(true)
  })
})
