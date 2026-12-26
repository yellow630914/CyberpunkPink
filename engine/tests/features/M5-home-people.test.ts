// 驗收測試：dev/work/M5-home-people.md（cpp-feature）。家園的第三塊：住戶（留宿、同居、契約人的位子）、家務六種、訪客、人在哪一間、居家的觸發點、每週的上門與曝光、闖空門。
// 規格：DOWNTIME 7.1、7.8～7.10 節、5.1 節、第 8 節；EVENTS 3.1、3.3、4.6 節；NPC_SYSTEM 10.3、10.4 節；dev/adr/0020 第十節、V47、V50、D5。
// 內容一律用測試自帶的最小假資料：一條街、兩個住處（r_one 一級、r_two 二級）、十來件家具；量表（敵對值、親密度、忠誠）用 testMeter 替身，名冊那一組用真的 roster。
// 骰面：檢定的骰面是「存檔種子＋游標＋用途」導出的，測試用 rolled() 把游標撥到要的結果（不是改規則）。
// 時間：測試從第 3 天 10:00 開始；第 7 天 06:00 是第一個週一，第 14 天是下一個。

import { describe, expect, it } from 'vitest'
import type { Actor, ContentPack, Feature, GameState, Report, ReportDraft } from '../../src'
import { ActionBlocked, computeDegree, deriveRng, effectCtx, toMinutes } from '../../src'
import { billsFeature, setBill } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import {
  DEFAULT_PEOPLE, DEFAULT_STAFF_JOBS, activeJobs, askLeave, bringBlock, bringChance, bringHome, burglePlan, comfortOf, enterDraft, fire, hire, hireBlock, hireChance, homeFeature, homeRules, invite, inviteBlock, inviteChance,
  nextMorning, peopleView, peopleWhere, payArrearsDraft, planPeople, readHome, rentDraft, residentsOf, roomOf, roomsInfo, seeOff, setMainDraft, sleepersOf, stayOver, visitChance,
} from '../../src/features/home'
import type { Placed } from '../../src/features/home'
import { join, rosterFeature } from '../../src/features/roster'
import { restFeature, sleepDraft } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 版面（和 M5-home-furnish 的一樣：13 × 8 的一級、13 × 11 的二級） ----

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
  furn('bed1', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2] }),
  furn('bed2', '雙人床', { function: 'bed', beds: 2, size: [2, 2] }),
  furn('sofa', '沙發', { function: 'seat', seats: 2, size: [2, 1] }),
  furn('kit', '廚房組', { function: 'kitchen', size: [2, 1] }),
  furn('chg', '充電座', { function: 'charger', size: [1, 1] }),
  furn('box', '置物箱', { function: 'storage', storage: 12, size: [1, 1] }),
  furn('box2', '置物箱二', { function: 'storage', storage: 12, size: [1, 1] }),
  furn('safe', '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
  furn('plant', '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
  ...['ore', 'wire', 'chip', 'gel', 'cell'].map((id) => item(id, `料 ${id}`)),
]

const PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(STREET), homeMap('home_l1', L1, ZONES1, ROOMS1), homeMap('home_l2', L2, ZONES2, ROOMS2)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別的公寓' }, F3: { type: 'fac_home', name: '野外' } } }],
    residence: [
      { id: 'r_one', name: '四號塔的小單位', district: 'd_hive', block: 'b_hive', facility: 'F2', level: 1, rent: 100, conceal: 1, layouts: { 1: 'home_l1' } },
      { id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } },
    ],
    item: structuredClone(ITEMS),
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
  }
  patch(c)
  return { id: 'home_people_test', content: c as unknown as ContentPack['content'] }
}

const STUDIO_STUB: Feature = {
  id: 'studio_stub',
  install(k) {
    k.stats.defineStat({ id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9, base: () => 1 })
  },
}

// ---- 條件替身：名冊 in_roster（roster 之外的測試用）、戀人 lover ----

/** 替身：in_roster { who }（旗標 roster_<npc> 決定）；真的 roster 裝上時不用它。 */
let rosterSet = new Set<string>()
const ROSTER_COND: Feature = {
  id: 'roster_cond',
  install(k) {
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'roster_cond', validate: () => [], test: (c) => rosterSet.has(c.who) })
  },
}
const setRoster = (_g: G, npc: string, on: boolean): void => {
  if (on) rosterSet.add(npc)
  else rosterSet.delete(npc)
}
const LOVER_COND: Feature = {
  id: 'lover_cond',
  install(k) {
    k.conditions.register<{ kind: string; npc: string }>({ kind: 'lover', owner: 'lover_cond', validate: () => [], test: (c, { state }) => state.flags[`lover_${c.npc}`] === true })
  },
}

/** 替身：契約人（contract 回答 home.people；M5-contract-link 才有真的）。測試把要回答的清單放在這裡。 */
let contractAnswer: Rec[] = []
const CONTRACT_STUB: Feature = { id: 'contract_stub', install: (k) => k.hooks.on('home.people', 'contract_stub', () => (contractAnswer.length > 0 ? (structuredClone(contractAnswer) as never) : undefined)) }

const person = (id: string, name: string, o: Partial<Actor> = {}): Actor => makeActor({ id, name, role: 'npc', ...o })
const PEOPLE = (): Actor[] => [person('n_amy', '艾咪'), person('n_bo', '鮑'), person('n_cy', '西'), person('n_di', '蒂'), person('n_ed', '艾德')]

const AFF = testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const LOY = testMeter({ kind: 'loyalty', owner: 'roster', name: '忠誠', min: 0, max: 100, keyed: 'npc' })
const HOS = testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })

interface Opts {
  pack?: ContentPack
  /** 缺哪些量表 */
  meters?: Array<'affinity' | 'loyalty' | 'hostility'>
  extra?: Feature[]
  actors?: Actor[]
  /** 不裝契約的替身 */
  noContract?: boolean
}

const make = (o: Opts = {}) => {
  contractAnswer = []
  rosterSet = new Set()
  const meters = o.meters ?? ['affinity', 'loyalty', 'hostility']
  const defs = [AFF, LOY, HOS].filter((d) => meters.includes(d.kind as never))
  const features: Feature[] = [meterFeature(...defs), characterFeature, worldFeature, billsFeature, homeFeature, restFeature, STUDIO_STUB, ...(o.noContract ? [] : [CONTRACT_STUB]), ...(o.extra ?? [])]
  const { game } = makeGame({
    features, content: [METER_CONTENT, o.pack ?? PACK()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never, actors: o.actors ?? PEOPLE(),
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
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}
const test = (g: G, cond: Rec, state: GameState = g.state) => g.k.conditions.test(cond as never, { state, stats: g.k.stats, timeRules: g.k.timeRules })
const ids = (ps: Placed[]): string[] => ps.map((p) => p.npc)

const setMeter = (g: G, kind: string, key: string, v: number) => { g.commit(draft([{ op: 'meter', kind, key, set: v } as never])) }
const setAff = (g: G, npc: string, v: number) => setMeter(g, 'affinity', npc, v)
const setLoy = (g: G, npc: string, v: number) => setMeter(g, 'loyalty', npc, v)
const setHos = (g: G, f: string, v: number) => setMeter(g, 'hostility', f, v)
const aff = (g: G, npc: string): number => g.k.meters.get('affinity') ? ((g.state.meters.affinity ?? {})[npc] ?? 0) : 0
const loy = (g: G, npc: string): number => (g.state.meters.loyalty ?? {})[npc] ?? 0

/** 直接改家園狀態（測試的起點不是一個「行動」）。 */
const setHome = (g: G, fn: (b: ReturnType<typeof main>, h: ReturnType<typeof readHome>) => void) => {
  const h = readHome(g.state)
  fn(h.bases[h.main!]!, h)
  g.state.ext.home = JSON.parse(JSON.stringify(h))
}
const main = (g: G) => readHome(g.state).bases[readHome(g.state).main!]!
let uid = 0
const furnish = (g: G, rows: Array<[string, number, number]>) => setHome(g, (b) => { for (const [it, x, y] of rows) b.furniture.push({ uid: `f${++uid}`, item: it, sheet: 'main', x, y, rot: 0 }) })
/** 二級的家：兩張雙人床（4 床位）、一張折疊床墊（凹室）、一張雙人床在客房間。 */
const BEDS2: Array<[string, number, number]> = [['bed2', 1, 1], ['bed2', 3, 1], ['bed1', 5, 4], ['bed2', 1, 8]]

/** 租好二級的家（r_two），站在它的設施上。 */
const inHome = (o: Opts & { beds?: Array<[string, number, number]> } = {}): G => {
  const g = make(o)
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  stand(g, 'F1')
  uid = 0
  furnish(g, o.beds ?? BEDS2)
  return g
}
const lastReport = (g: G) => g.state.reports[g.state.reports.length - 1]!
const actions = (g: G, a: string) => g.state.reports.filter((r) => r.action === a)

/**
 * 把游標撥到讓這一擲得到想要的結果（pass 是成功或大成功），回傳那份草稿；找不到丟錯。
 * 游標只是骰面的來源：結果是引擎自己擲的，這裡只挑「哪一個骰面」。
 */
const rolled = (g: G, want: 'pass' | 'fail', make_: () => ReportDraft): ReportDraft => {
  for (let c = 0; c < 80; c++) {
    g.state.rng.cursor = c
    const d = make_()
    const roll = d.timeline.find((t) => t.roll)?.roll
    if (!roll) throw new Error('這份草稿沒有擲骰')
    const ok = roll.degree === 'success' || roll.degree === 'critical'
    if (ok === (want === 'pass')) return d
  }
  throw new Error(`找不到讓這一擲 ${want} 的骰面`)
}

// ===================================================================================================================
// 格式與預設
// ===================================================================================================================

describe('內容與規則：staff_job、home_rule.people', () => {
  it('六種家務的預設：週薪、效果、要的家具（內建的，資料沒寫也有）', () => {
    expect(DEFAULT_STAFF_JOBS.map((j) => [j.id, j.wage, j.effect.key, j.needs ?? null])).toEqual([
      ['maid', 250, 'comfort', null], ['robot', 180, 'comfort', 'charger'], ['cook', 200, 'fed', 'kitchen'], ['guard', 200, 'guard', null], ['manager', 400, 'shop', null], ['clerk', 300, 'chores', null],
    ])
    expect(DEFAULT_STAFF_JOBS.find((j) => j.id === 'guard')).toMatchObject({ effect: { value: 15 }, wage_range: [100, 300] })
    expect(DEFAULT_STAFF_JOBS.find((j) => j.id === 'maid')).toMatchObject({ spy_chance: 0.1, contract: true })
    expect(DEFAULT_PEOPLE).toMatchObject({ cohabit_affinity: 80, lodge_loyalty: 40, visit_base: 30, visit_conceal: 8 })
    const g = make()
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    expect(hireBlock(g.k, g.state, 'nope')).toBe('沒有「nope」這個職位。')
  })

  it('資料可以蓋掉內建的職位（整筆取代）與規則的數字；格式不對的欄位忽略、不連累別的', () => {
    const g = make({
      pack: PACK((c) => {
        c.staff_job = [{ id: 'maid', name: '金牌女僕', wage: 999, effect: { key: 'comfort', value: 5 } }]
        c.home_rule = [{ id: 'default', people: { cohabit_affinity: 70, visit_hours: [1, 2] } }]
      }),
    })
    const r = homeRules(g.k).people
    expect(r).toMatchObject({ cohabit_affinity: 70, visit_hours: [1, 2], lodge_loyalty: 40, visit_base: 30 })
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    g.commit(hire(g.k, g.state, 'maid'))
    expect(main(g).staff[0]).toMatchObject({ job: 'maid', wage: 999 })
  })

  it('格式不對的 people 欄位載不進來（沒有這個欄位、型別不對、最少大於最多）', () => {
    for (const people of [{ nope: 3 }, { lodge_loyalty: 'x' }, { visit_hours: [4, 2] }, { cohabit_dc: 1.5 }, 5]) {
      expect(() => make({ pack: PACK((c) => { c.home_rule = [{ id: 'default', people }] }) })).toThrow(/people/)
    }
  })

  it('格式不對的 staff_job 載不進來', () => {
    expect(() => make({ pack: PACK((c) => { c.staff_job = [{ id: 'bad', name: '壞的', wage: -1, effect: { key: 'nope' } }] }) })).toThrow(/staff_job\/bad/)
  })

  it('舊存檔的家沒有 residents、staff、visitors、asked：讀出來是空的', () => {
    const g = inHome()
    const raw = JSON.parse(JSON.stringify(g.state.ext.home)) as Rec
    delete raw.bases.r_two.residents
    delete raw.bases.r_two.staff
    delete raw.bases.r_two.visitors
    delete raw.bases.r_two.asked
    g.state.ext.home = raw
    expect(main(g)).toMatchObject({ residents: [], staff: [], visitors: [], asked: {} })
  })
})

// ===================================================================================================================
// 留宿
// ===================================================================================================================

describe('住戶：留宿的名冊成員', () => {
  it('一級的家、忠誠 39、沒有空床、不在名冊上，各被擋並有原因', () => {
    // 一級的家
    const small = make()
    small.commit(rentDraft(small.k, small.state, 'r_one'))
    setLoy(small, 'n_amy', 80)
    expect(inviteBlock(small.k, small.state, 'n_amy', 'lodger')).toBe('要家在 2 級以上才行（現在 1 級）。')
    // 二級：沒有名冊功能（條件 in_roster 沒有人註冊）→ 不在名冊上
    const g = inHome()
    setLoy(g, 'n_amy', 80)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'lodger')).toBe('艾咪不在你的名冊上，只有名冊上的人能留宿。')
  })

  it('名冊上的人：忠誠 39 被擋、40 進得來；沒有床被擋；住進來之後 home_resident 成立、每週忠誠 +1、忠誠掉到 19 的那一週自己走', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    setRoster(g, 'n_amy', true)
    setLoy(g, 'n_amy', 39)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'lodger')).toBe('艾咪對你的信任還不夠（忠誠 39，要 40 以上）。')
    setLoy(g, 'n_amy', 40)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'lodger')).toBeNull()
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    expect(lastReport(g)).toMatchObject({ action: 'home.resident', kind: 'social', outcome: { result: 'lodger' } })
    expect(main(g).residents).toMatchObject([{ npc: 'n_amy', kind: 'lodger' }])
    expect(test(g, { kind: 'home_resident', npc: 'n_amy' })).toBe(true)
    expect(test(g, { kind: 'home_resident', npc: 'n_amy', type: 'lodger' })).toBe(true)
    expect(test(g, { kind: 'home_resident', npc: 'n_amy', type: 'cohabit' })).toBe(false)
    expect(test(g, { kind: 'home_resident', npc: 'n_bo' })).toBe(false)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'lodger')).toBe('艾咪已經住在這裡了。')
    // 每週忠誠 +1
    advanceTo(g, 7)
    expect(loy(g, 'n_amy')).toBe(41)
    expect(actions(g, 'home.weekly')).toHaveLength(1)
    // 忠誠 19 的那一週自己走
    setLoy(g, 'n_amy', 19)
    advanceTo(g, 14)
    expect(main(g).residents).toEqual([])
    expect(actions(g, 'home.weekly')[1]!.outcome.summary).toContain('自己搬走了')
    expect(loy(g, 'n_amy')).toBe(19)
  })

  it('忠誠剛好 20 的那一週留下並 +1；不在名冊上了的人這一週搬走', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    setRoster(g, 'n_amy', true)
    setLoy(g, 'n_amy', 40)
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    setLoy(g, 'n_amy', 20)
    advanceTo(g, 7)
    expect(main(g).residents).toHaveLength(1)
    expect(loy(g, 'n_amy')).toBe(21)
    setRoster(g, 'n_amy', false)
    advanceTo(g, 14)
    expect(main(g).residents).toEqual([])
  })

  it('請他搬走：留宿的隨時走（沒有懲罰）；沒住在這裡的被擋', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    setRoster(g, 'n_amy', true)
    setLoy(g, 'n_amy', 60)
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    g.commit(askLeave(g.k, g.state, 'n_amy'))
    expect(main(g).residents).toEqual([])
    expect(reasonOf(() => askLeave(g.k, g.state, 'n_amy'))).toBe('艾咪沒有住在這裡。')
  })
})

// ===================================================================================================================
// 同居
// ===================================================================================================================

describe('住戶：同居', () => {
  it('親密度 79 不能問；80 的 DC 是 18、90 是 16、已經是戀人（條件 lover）再 −4', () => {
    const g = inHome()
    setAff(g, 'n_amy', 79)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'cohabit')).toBe('艾咪還不想搬來和你住（親密度 79，要 80 以上）。')
    setAff(g, 'n_amy', 80)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'cohabit')).toBeNull()
    expect(inviteChance(g.k, g.state, 'n_amy')).toMatchObject({ dc: 18 })
    setAff(g, 'n_amy', 90)
    expect(inviteChance(g.k, g.state, 'n_amy')).toMatchObject({ dc: 16 })
    expect(inviteChance(g.k, g.state, 'n_amy')!.chance).toBeGreaterThan(0)
    // 戀人：有人註冊條件 lover 才看
    const g2 = inHome({ extra: [LOVER_COND] })
    setAff(g2, 'n_amy', 90)
    expect(inviteChance(g2.k, g2.state, 'n_amy')).toMatchObject({ dc: 16 })
    ;(g2.state as any).flags.lover_n_amy = true
    expect(inviteChance(g2.k, g2.state, 'n_amy')).toMatchObject({ dc: 12 })
  })

  it('失敗：這一週不能再問（下一週可以）；成功：住進來、報告帶那一擲', () => {
    const g = inHome()
    setAff(g, 'n_amy', 85)
    g.commit(rolled(g, 'fail', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    expect(lastReport(g)).toMatchObject({ action: 'home.resident', outcome: { result: 'refused' } })
    expect(lastReport(g).timeline[0]!.roll).toMatchObject({ dc: 17 })
    expect(main(g).residents).toEqual([])
    expect(inviteBlock(g.k, g.state, 'n_amy', 'cohabit')).toBe('你這一週已經問過艾咪了，下週再說。')
    advanceTo(g, 7, 7)
    expect(inviteBlock(g.k, g.state, 'n_amy', 'cohabit')).toBeNull()
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    expect(lastReport(g).outcome.result).toBe('cohabit')
    expect(main(g).residents).toMatchObject([{ npc: 'n_amy', kind: 'cohabit' }])
    expect(main(g).asked).toEqual({})
  })

  it('成功後在家睡一覺：狀況 home_warmth，到下次睡一覺所有檢定 +1；舒適 +1；再睡一覺沒有同居就拿掉', () => {
    const g = inHome()
    setAff(g, 'n_amy', 85)
    const before = comfortOf(g.k, g.state, main(g)).total
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    expect(comfortOf(g.k, g.state, main(g))).toMatchObject({ people: 1, total: before + 1 })
    const mod = (): number => g.k.stats.checkModifiers(g.state, 'pc', { attr: 'body', skill: 'athletics', tags: [] }).reduce((n, p) => n + p.value, 0)
    expect(mod()).toBe(0)
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'home_warmth')).toBe(true)
    expect(mod()).toBe(1)
    // 請他搬走之後再睡一覺：溫暖拿掉
    g.commit(askLeave(g.k, g.state, 'n_amy'))
    advance(g, 17 * 60)
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'home_warmth')).toBe(false)
    expect(mod()).toBe(0)
  })

  it('每天親密度 +1、一週最多 +3；親密度掉到 39 的那一天搬走；請他搬走親密度 −15', () => {
    const g = inHome()
    setAff(g, 'n_amy', 85)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    // 第 3 天 10:00 住進來；第 4～6 天每天 08:00 各 +1；第 7 天 06:00 是週一（新的一週），08:00 再 +1
    advanceTo(g, 4, 9)
    expect(aff(g, 'n_amy')).toBe(86)
    advanceTo(g, 6, 9)
    expect(aff(g, 'n_amy')).toBe(88)
    expect(actions(g, 'home.resident').filter((r) => r.outcome.result === 'daily').length).toBeGreaterThan(0)
    // 第 7 天 06:00 是新的一週：08:00 的 +1 是新一週的第一次；每週最多 +3，所以第 7、8、9 天之後到下個週一之前都不再加
    advanceTo(g, 7, 9)
    expect(aff(g, 'n_amy')).toBe(89)
    advanceTo(g, 13, 9)
    expect(aff(g, 'n_amy')).toBe(91)
    advanceTo(g, 14, 9)
    expect(aff(g, 'n_amy')).toBe(92)
    // 掉到 39 搬走（當天先看搬不搬走，不會被當天的 +1 救回 40）
    setAff(g, 'n_amy', 39)
    advanceTo(g, 15, 9)
    expect(main(g).residents).toEqual([])
    expect(aff(g, 'n_amy')).toBe(39)
    expect(lastReport(g).outcome.summary).toContain('搬走了')
    // 40 還留著
    const g2 = inHome()
    setAff(g2, 'n_amy', 85)
    g2.commit(rolled(g2, 'pass', () => invite(g2.k, g2.state, 'n_amy', 'cohabit')))
    setAff(g2, 'n_amy', 40)
    advanceTo(g2, 4, 9)
    expect(main(g2).residents).toHaveLength(1)
  })

  it('請同居的人搬走：親密度 −15', () => {
    const g = inHome()
    setAff(g, 'n_amy', 85)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    g.commit(askLeave(g.k, g.state, 'n_amy'))
    expect(aff(g, 'n_amy')).toBe(70)
    expect(main(g).residents).toEqual([])
  })
})

// ===================================================================================================================
// 上限與床位
// ===================================================================================================================

describe('住戶的上限與床位', () => {
  const cohabit = (g: G, npc: string) => {
    setAff(g, npc, 90)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, npc, 'cohabit')))
  }

  it('二級三個住戶、第四個被擋；一級一個', () => {
    const g = inHome()
    for (const n of ['n_amy', 'n_bo', 'n_cy']) cohabit(g, n)
    expect(ids(residentsOf(g.k, g.state, main(g)))).toEqual(['n_amy', 'n_bo', 'n_cy'])
    setAff(g, 'n_di', 90)
    expect(inviteBlock(g.k, g.state, 'n_di', 'cohabit')).toBe('2 級的家最多住 3 位，已經住滿了。')
    expect(test(g, { kind: 'home_room', for: 'resident' })).toBe(false)
    // 一級
    const s = make()
    s.commit(rentDraft(s.k, s.state, 'r_one'))
    setAff(s, 'n_amy', 90)
    s.commit(rolled(s, 'pass', () => invite(s.k, s.state, 'n_amy', 'cohabit')))
    setAff(s, 'n_bo', 90)
    expect(inviteBlock(s.k, s.state, 'n_bo', 'cohabit')).toBe('1 級的家最多住 1 位，已經住滿了。')
  })

  it('床位不夠被擋（留宿要自己的床；同居的和主角睡同一張）', () => {
    const g = inHome({ extra: [ROSTER_COND], beds: [['bed2', 1, 1]] })
    for (const n of ['n_amy', 'n_bo']) {
      setRoster(g, n, true)
      setLoy(g, n, 60)
    }
    // 兩個床位：主角一張、留宿的一張
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    expect(inviteBlock(g.k, g.state, 'n_bo', 'lodger')).toBe('沒有空床給鮑：床位不夠。')
    // 同居的不佔床
    setAff(g, 'n_cy', 90)
    expect(inviteBlock(g.k, g.state, 'n_cy', 'cohabit')).toBeNull()
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_cy', 'cohabit')))
    expect(sleepersOf(g.k, g.state, main(g))).toBe(2)
    expect(comfortOf(g.k, g.state, main(g)).crowding).toBe(0)
    // 床被收走：住戶還在，只是住不下，也不算住戶了
    setHome(g, (b) => { b.furniture = [] })
    expect(residentsOf(g.k, g.state, main(g)).map((p) => [p.npc, p.fits])).toEqual([['n_amy', false], ['n_cy', true]])
    expect(test(g, { kind: 'home_resident', npc: 'n_amy' })).toBe(false)
    expect(test(g, { kind: 'home_resident', npc: 'n_cy' })).toBe(true)
  })

  it('安全屋沒有住戶（不是家）', () => {
    const g = inHome()
    g.commit(rentDraft(g.k, g.state, 'r_one'))
    const safe = readHome(g.state).bases.r_one!
    expect(residentsOf(g.k, g.state, safe)).toEqual([])
    expect(peopleView(g.k, g.state, 'r_one')).toBeNull()
  })
})

// ===================================================================================================================
// 家務
// ===================================================================================================================

describe('家務', () => {
  const billLines = (g: G) => (g.k.hooks.run('bill.collect', { state: g.state, week: 1 }).flatMap((r) => r.result as Rec[])).filter((l) => l.owner === 'home')

  it('雇女僕：舒適 +2、帳單多一筆 250（第 7 項）；工錢是帳戶或現金', () => {
    const g = inHome()
    const before = comfortOf(g.k, g.state, main(g)).total
    g.commit(hire(g.k, g.state, 'maid'))
    expect(lastReport(g)).toMatchObject({ action: 'home.staff', kind: 'deal', outcome: { result: 'hired' } })
    expect(comfortOf(g.k, g.state, main(g))).toMatchObject({ people: 2, total: before + 2 })
    const staff = billLines(g).find((l) => l.id.startsWith('staff:'))!
    expect(staff).toMatchObject({ amount: 250, order: 7, pay: 'either', kind: 'due' })
    expect(billLines(g).find((l) => l.id === 'rent')).toBeTruthy()
  })

  it('沒付成那一週之後她不在（欠繳與換鎖照寫，不被週報告蓋回去）；付得起就留下', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'maid'))
    g.state.money = { cred: 0, cash: 0 }
    advanceTo(g, 7)
    expect(main(g).staff).toEqual([])
    expect(main(g).arrears).toBe(1)
    // 付得起的留下
    const ok = inHome()
    ok.commit(hire(ok.k, ok.state, 'maid'))
    advanceTo(ok, 7)
    expect(main(ok).staff).toHaveLength(1)
    expect(main(ok).arrears).toBe(0)
  })

  it('玩家把這一項停掉也算不再來', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'maid'))
    const lineId = billLines(g).find((l) => l.id.startsWith('staff:'))!.id
    g.commit(setBill(g.k, g.state, lineId, { stopped: true }))
    advanceTo(g, 7)
    expect(main(g).staff).toEqual([])
  })

  it('同職位第二個不加舒適（工錢照付、佔名額）；上限照等級（二級 2、帳房 +1）', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(hire(g.k, g.state, 'maid'))
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    expect(billLines(g).filter((l) => l.id.startsWith('staff:'))).toHaveLength(2)
    expect(hireBlock(g.k, g.state, 'guard')).toBe('家務的名額滿了（2／2）。')
    // 辭掉一個再雇帳房：帳房佔一格、上限 +1
    g.commit(fire(g.k, g.state, 'maid'))
    g.commit(hire(g.k, g.state, 'clerk'))
    expect(hireBlock(g.k, g.state, 'guard')).toBeNull()
    g.commit(hire(g.k, g.state, 'guard'))
    expect(peopleView(g.k, g.state)!.chores).toEqual({ used: 3, cap: 3 })
    expect(hireBlock(g.k, g.state, 'cook')).toBe('家務的名額滿了（3／3）。')
  })

  it('一級的家只有 1 格、零級沒有；沒有家雇不了', () => {
    const s = make()
    expect(hireBlock(s.k, s.state, 'maid')).toBe('你沒有自己的家。')
    s.commit(rentDraft(s.k, s.state, 'r_one'))
    s.commit(hire(s.k, s.state, 'maid'))
    expect(hireBlock(s.k, s.state, 'guard')).toBe('家務的名額滿了（1／1）。')
  })

  it('沒有廚房組雇不了廚師、沒有充電座雇不了機娘；有了就雇得了、效果才算', () => {
    const g = inHome()
    expect(hireBlock(g.k, g.state, 'cook')).toBe('沒有廚房組，雇不了廚師。')
    expect(hireBlock(g.k, g.state, 'robot')).toBe('沒有充電座，雇不了家用機娘。')
    furnish(g, [['kit', 1, 3], ['chg', 6, 1]])
    g.commit(hire(g.k, g.state, 'cook'))
    g.commit(hire(g.k, g.state, 'robot'))
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    // 廚房組被收走：廚師沒有效果
    setHome(g, (b) => { b.furniture = b.furniture.filter((f) => f.item !== 'kit') })
    expect(activeJobs(g.k, g.state, main(g)).find((a) => a.job.id === 'cook')!.ok).toBe(false)
  })

  it('廚師：睡一覺後狀況 well_fed、生命上限 +2（到下次睡一覺）', () => {
    const g = inHome()
    furnish(g, [['kit', 1, 3]])
    g.commit(hire(g.k, g.state, 'cook'))
    const hp = (): number => g.k.stats.stat(g.state, 'pc', 'max_hp')
    const before = hp()
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'well_fed')).toBe(true)
    expect(hp()).toBe(before + 2)
  })

  it('家用機娘：舒適 +2，或設成看家（mode alt）；看家時舒適不加', () => {
    const g = inHome()
    furnish(g, [['chg', 6, 1]])
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(0)
    expect(activeJobs(g.k, g.state, main(g))[0]!.effect.key).toBe('watch')
    expect(reasonOf(() => hire(g.k, g.state, 'maid', { mode: 'alt' }))).toBe('派遣女僕沒有別的模式。')
  })

  it('雇的時候照 spy_chance 擲耳目旗標（只存著）：機率 1 一定是、0 一定不是', () => {
    const g = make({ pack: PACK((c) => { c.staff_job = [{ id: 'maid', name: '女僕', wage: 250, effect: { key: 'comfort', value: 2 }, spy_chance: 1 }, { id: 'guard', name: '看門', wage: 100, effect: { key: 'guard', value: 15 }, spy_chance: 0 }] }) })
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(hire(g.k, g.state, 'guard'))
    expect(main(g).staff[0]!.spy).toBe(true)
    expect(main(g).staff[1]!.spy).toBeUndefined()
  })

  it('看門的工錢可以在範圍裡談；範圍外被擋', () => {
    const g = inHome()
    expect(hireBlock(g.k, g.state, 'guard', { wage: 50 })).toBe('看門的的工錢要在 100～300 之間。')
    g.commit(hire(g.k, g.state, 'guard', { wage: 120 }))
    expect(main(g).staff[0]!.wage).toBe(120)
    expect(hireBlock(g.k, g.state, 'maid', { wage: 100 })).toBe('派遣女僕的工錢是 250，不能談。')
  })

  it('請認識的人來做：親密度 20 以上、DC = 14 − ⌊親密度 ÷ 10⌋；失敗這一週不能再問；名冊上的人不能當家務', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    furnish(g, [['kit', 1, 3]])
    setAff(g, 'n_amy', 19)
    expect(hireBlock(g.k, g.state, 'cook', { npc: 'n_amy' })).toContain('不夠熟')
    setAff(g, 'n_amy', 45)
    expect(hireChance(g.k, g.state, 'n_amy')).toMatchObject({ dc: 10 })
    g.commit(rolled(g, 'fail', () => hire(g.k, g.state, 'cook', { npc: 'n_amy' })))
    expect(lastReport(g).outcome.result).toBe('refused')
    expect(main(g).staff).toEqual([])
    expect(hireBlock(g.k, g.state, 'cook', { npc: 'n_amy' })).toBe('你這一週已經問過艾咪了，下週再說。')
    advanceTo(g, 7, 7)
    g.commit(rolled(g, 'pass', () => hire(g.k, g.state, 'cook', { npc: 'n_amy' })))
    expect(main(g).staff[0]).toMatchObject({ npc: 'n_amy', job: 'cook' })
    expect(hireBlock(g.k, g.state, 'cook', { npc: 'n_amy' })).toBe('艾咪已經在幫你做家務了。')
    setRoster(g, 'n_bo', true)
    setAff(g, 'n_bo', 50)
    expect(hireBlock(g.k, g.state, 'maid', { npc: 'n_bo' })).toBe('鮑是你名冊上的夥伴，不是僕人。')
  })

  it('辭掉：只剩下沒辭的；沒有的被擋', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'maid'))
    const id = main(g).staff[0]!.id
    g.commit(fire(g.k, g.state, id))
    expect(main(g).staff).toEqual([])
    expect(reasonOf(() => fire(g.k, g.state, id))).toBe(`你沒有請「${id}」。`)
  })
})

// ===================================================================================================================
// 契約人（掛點 home.people）
// ===================================================================================================================

describe('契約人：掛點 home.people', () => {
  it('替身回兩個契約人（一個帶 job: maid）：peopleView 有他們、home_resident { kind: contract } 成立、算進住戶上限與床位、舒適 +2、帳單沒有女僕的工錢、家務上限沒有少', () => {
    const g = inHome()
    contractAnswer = [{ owner: 'contract', npc: 'n_cy', kind: 'contract', job: 'maid' }, { owner: 'contract', npc: 'n_di', kind: 'contract' }]
    const view = peopleView(g.k, g.state)!
    expect(view.people.filter((p) => p.kind === 'contract').map((p) => [p.npc, p.fits, p.job])).toEqual([['n_cy', true, 'maid'], ['n_di', true, undefined]])
    expect(test(g, { kind: 'home_resident' })).toBe(true)
    expect(test(g, { kind: 'home_resident', npc: 'n_cy', type: 'contract' })).toBe(true)
    expect(test(g, { kind: 'home_resident', npc: 'n_cy', type: 'lodger' })).toBe(false)
    expect(view.residents).toEqual({ used: 2, cap: 3 })
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    const lines = g.k.hooks.run('bill.collect', { state: g.state, week: 1 }).flatMap((r) => r.result as Rec[]).filter((l) => l.owner === 'home')
    expect(lines.map((l) => l.id)).toEqual(['rent'])
    expect(view.chores).toEqual({ used: 0, cap: 2 })
    // 住戶上限與床位把他們算進去：再放一個同居的（第三個），第四個被擋
    setAff(g, 'n_amy', 90)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    setAff(g, 'n_bo', 90)
    expect(inviteBlock(g.k, g.state, 'n_bo', 'cohabit')).toBe('2 級的家最多住 3 位，已經住滿了。')
    expect(test(g, { kind: 'home_room', for: 'resident' })).toBe(false)
    // 契約人做的女僕效果在、同一個職位不疊加：自己再雇一個女僕，舒適還是 +2（同居 +1 另算）
    g.commit(hire(g.k, g.state, 'maid'))
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(3)
    // 替身不回之後他們就不在了
    contractAnswer = []
    expect(test(g, { kind: 'home_resident', type: 'contract' })).toBe(false)
    expect(test(g, { kind: 'home_resident' })).toBe(true) // 同居的還在
    expect(peopleView(g.k, g.state)!.people.filter((p) => p.kind === 'contract')).toEqual([])
  })

  it('住不下的契約人照順序不算住戶（也沒有效果）；請他搬走要去契約那邊改', () => {
    const g = inHome({ beds: [['bed2', 1, 1]] })
    contractAnswer = [{ owner: 'c', npc: 'n_cy', kind: 'contract', job: 'maid' }, { owner: 'c', npc: 'n_di', kind: 'contract', job: 'guard' }]
    // 床位 2：主角一張、第一個契約人一張，第二個住不下
    const view = peopleView(g.k, g.state)!
    expect(view.people.filter((p) => p.kind === 'contract').map((p) => [p.npc, p.fits, p.note?.includes('住不下') === true])).toEqual([['n_cy', true, false], ['n_di', false, true]])
    expect(activeJobs(g.k, g.state, main(g)).map((a) => a.job.id)).toEqual(['maid'])
    expect(reasonOf(() => askLeave(g.k, g.state, 'n_cy'))).toBe('西是契約人，住處是契約面板設的，要在契約那邊改。')
  })

  it('格式不對的回答略過、自己的住戶優先於同一個人的契約回答', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    setRoster(g, 'n_amy', true)
    setLoy(g, 'n_amy', 60)
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    contractAnswer = [{ npc: 'n_amy', kind: 'contract' }, { npc: 5, kind: 'contract' }, { npc: 'n_bo', kind: 'weird' }, { npc: 'n_cy', kind: 'contract', job: 7 }]
    expect(residentsOf(g.k, g.state, main(g)).map((p) => [p.npc, p.kind])).toEqual([['n_amy', 'lodger']])
  })

  it('沒有回答契約人的功能：沒有契約人', () => {
    const g = inHome({ noContract: true })
    expect(peopleView(g.k, g.state)!.people).toEqual([])
  })
})

// ===================================================================================================================
// 訪客
// ===================================================================================================================

describe('訪客', () => {
  it('DC = 16 − ⌊親密度 ÷ 10⌋，風格合 −2；事先約好不用擲', () => {
    const g = inHome()
    setAff(g, 'n_amy', 30)
    expect(bringChance(g.k, g.state, 'n_amy')).toMatchObject({ dc: 13 })
    expect(bringChance(g.k, g.state, 'n_amy', { style: true })).toMatchObject({ dc: 11 })
    g.commit(rolled(g, 'fail', () => bringHome(g.k, g.state, 'n_amy')))
    expect(lastReport(g)).toMatchObject({ action: 'home.guest', outcome: { result: 'declined' } })
    expect(main(g).visitors).toEqual([])
    g.commit(bringHome(g.k, g.state, 'n_bo', { invited: true }))
    expect(main(g).visitors).toHaveLength(1)
    expect(lastReport(g).outcome.result).toBe('welcome')
  })

  it('成功：待 2～4 小時；待三小時時間過了、親密度加了 1～3；舒適度到「精神飽滿」再 +1', () => {
    const g = inHome()
    setAff(g, 'n_amy', 50)
    g.commit(rolled(g, 'pass', () => bringHome(g.k, g.state, 'n_amy')))
    const v = main(g).visitors[0]!
    const hours = (v.until - toMinutes(g.state.time)) / 60
    expect(hours).toBeGreaterThanOrEqual(2)
    expect(hours).toBeLessThanOrEqual(4)
    expect(roomOf(g.k, g.state, main(g), 'n_amy')).toBe('a')
    advance(g, hours * 60 - 1)
    expect(main(g).visitors).toHaveLength(1)
    advance(g, 1)
    expect(main(g).visitors).toEqual([])
    const gain = aff(g, 'n_amy') - 50
    expect(gain).toBeGreaterThanOrEqual(1)
    expect(gain).toBeLessThanOrEqual(3)
    expect(lastReport(g)).toMatchObject({ action: 'home.guest', outcome: { result: 'left' } })
    // 精神飽滿（舒適度 12 以上）再 +1
    const g2 = inHome()
    furnish(g2, [['plant', 1, 3], ['plant', 2, 3], ['plant', 3, 3], ['plant', 4, 3], ['plant', 5, 1], ['plant', 6, 1]])
    expect(comfortOf(g2.k, g2.state, main(g2)).tier?.index).toBeGreaterThanOrEqual(2)
    setAff(g2, 'n_amy', 50)
    g2.commit(bringHome(g2.k, g2.state, 'n_amy', { invited: true }))
    advance(g2, 5 * 60)
    const gain2 = aff(g2, 'n_amy') - 50
    expect(gain2).toBeGreaterThanOrEqual(2)
    expect(gain2).toBeLessThanOrEqual(4)
  })

  it('同時在場的上限＝床位＋訪客座；已經在家或住在這裡的被擋；零級的地方不經過這裡', () => {
    const g = inHome({ beds: [['bed2', 1, 1]] })
    // 2 床位、沒有沙發：兩位訪客
    g.commit(bringHome(g.k, g.state, 'n_amy', { invited: true }))
    g.commit(bringHome(g.k, g.state, 'n_bo', { invited: true }))
    expect(bringBlock(g.k, g.state, 'n_cy', { invited: true })).toBe('家裡同時最多容納 2 位訪客（床位 2 ＋ 訪客座 0），已經滿了。')
    expect(bringBlock(g.k, g.state, 'n_amy', { invited: true })).toBe('艾咪已經在你家了。')
    furnish(g, [['sofa', 1, 3]])
    expect(bringBlock(g.k, g.state, 'n_cy', { invited: true })).toBeNull()
    // 送走：沒有加成
    g.commit(seeOff(g.k, g.state, 'n_amy'))
    expect(main(g).visitors.map((v) => v.npc)).toEqual(['n_bo'])
    expect(reasonOf(() => seeOff(g.k, g.state, 'n_amy'))).toBe('艾咪不在你家。')
    const none = make()
    expect(bringBlock(none.k, none.state, 'n_amy', { invited: true })).toBe('你沒有自己的家。')
  })

  it('過夜：要有空床或同床；那一份帶觸發點 home_overnight（where 是對象）；待到隔天早上；睡的床算進擁擠', () => {
    const g = inHome({ beds: [['bed2', 1, 1]] })
    g.commit(bringHome(g.k, g.state, 'n_amy', { invited: true }))
    g.commit(stayOver(g.k, g.state, 'n_amy'))
    expect(lastReport(g)).toMatchObject({ action: 'home.guest', outcome: { result: 'overnight' }, triggers: [{ point: 'home_overnight', where: { npc: 'n_amy', shared: false } }] })
    const v = main(g).visitors[0]!
    expect(v.overnight).toBe(true)
    expect(v.until).toBe(nextMorning(toMinutes(g.state.time)))
    expect(sleepersOf(g.k, g.state, main(g))).toBe(2)
    // 床滿了：第二個過夜的只能同床
    g.commit(bringHome(g.k, g.state, 'n_bo', { invited: true }))
    expect(reasonOf(() => stayOver(g.k, g.state, 'n_bo'))).toBe('沒有空床給鮑（床位 2，已經睡了 2 個人），只能同床。')
    g.commit(stayOver(g.k, g.state, 'n_bo', { shared: true }))
    expect(lastReport(g).triggers).toMatchObject([{ where: { shared: true } }])
    expect(sleepersOf(g.k, g.state, main(g))).toBe(2)
    expect(reasonOf(() => stayOver(g.k, g.state, 'n_bo'))).toBe('鮑已經說好要過夜了。')
    // 到隔天早上 8 點離開
    advanceTo(g, 4, 9)
    expect(main(g).visitors).toEqual([])
  })

  it('home_visitor 效果：事件帶一個人上門；已經在的、滿了的不算；沒有家不算', () => {
    const g = inHome({ beds: [['bed2', 1, 1]] })
    const run = (effects: Rec[]) => g.k.effects.resolve(effects as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    const res = run([{ kind: 'home_visitor', npc: 'n_amy', hours: 3 }])
    expect(res.errors).toEqual([])
    g.commit(draft(res.changes))
    expect(main(g).visitors).toMatchObject([{ npc: 'n_amy', until: toMinutes(g.state.time) + 180 }])
    expect(run([{ kind: 'home_visitor', npc: 'n_amy' }]).changes).toEqual([])
    expect(run([{ kind: 'home_visitor', npc: 5 }]).errors.length).toBeGreaterThan(0)
    // AI 的來源不能用
    expect(g.k.effects.resolve([{ kind: 'home_visitor', npc: 'n_bo' }] as never, effectCtx(g.k, g.state, { source: 'ai' })).errors.length).toBeGreaterThan(0)
    const none = make()
    expect(none.k.effects.resolve([{ kind: 'home_visitor', npc: 'n_amy' }] as never, effectCtx(none.k, none.state, { source: 'builtin' })).changes).toEqual([])
  })
})

// ===================================================================================================================
// 人在哪一間
// ===================================================================================================================

describe('人在哪一間（roomOf）', () => {
  const cohab = (g: G, npc: string) => {
    setAff(g, npc, 90)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, npc, 'cohabit')))
  }
  const lodge = (g: G, npc: string) => {
    setRoster(g, npc, true)
    setLoy(g, npc, 60)
    g.commit(invite(g.k, g.state, npc, 'lodger'))
  }
  const at = (g: G, day: number, hour: number) => { advance(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time)) }

  it('同一個時段問兩次一樣；白天不在浴廁；換時段或換人可以不一樣', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    lodge(g, 'n_amy')
    at(g, 4, 12)
    const a = roomOf(g.k, g.state, main(g), 'n_amy')
    expect(roomOf(g.k, g.state, main(g), 'n_amy')).toBe(a)
    const seen = new Set<string | null>()
    for (let d = 5; d < 25; d++) {
      at(g, d, 12)
      seen.add(roomOf(g.k, g.state, main(g), 'n_amy'))
    }
    expect([...seen].every((z) => z !== 'b' && z !== null)).toBe(true)
    expect(seen.size).toBeGreaterThan(1)
  })

  it('晚上住戶在有他的床的那一間（先來後到分床）；同居的和主角同一張；契約人排在後面', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    cohab(g, 'n_amy')
    lodge(g, 'n_bo')
    lodge(g, 'n_cy')
    contractAnswer = []
    at(g, 4, 23)
    // 床：主角 a（第一張雙人床第 1 位）、n_bo 在第一張雙人床第 2 位（a）、n_cy 在第二張雙人床（a）
    expect(roomOf(g.k, g.state, main(g), 'n_amy')).toBe('a')
    expect(roomOf(g.k, g.state, main(g), 'n_bo')).toBe('a')
    expect(roomOf(g.k, g.state, main(g), 'n_cy')).toBe('a')
    // 床位在不同的房間：只有兩張床，第一張在 a、第二張在 d
    setHome(g, (b) => { b.furniture = [] })
    furnish(g, [['bed2', 1, 1], ['bed1', 5, 4]])
    expect(roomOf(g.k, g.state, main(g), 'n_bo')).toBe('a')
    expect(roomOf(g.k, g.state, main(g), 'n_cy')).toBe('d')
    // 清晨也算晚上；白天（中午）不照床
    at(g, 5, 5)
    expect(roomOf(g.k, g.state, main(g), 'n_cy')).toBe('d')
  })

  it('客房的用途在有人睡的時候成立（有床、而且有住戶或過夜的訪客睡在這間）；同居的不算', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    const use = (zone: string) => roomsInfo(g.k, g.state, main(g)).find((r) => r.zone === zone)!
    expect(use('c').qualified.map((u) => u.id)).toEqual(['bedroom'])
    // 主角的床在 a，留宿的人睡第二張（c 房那一張是第四張）：先把床改成 a、c 各一張
    setHome(g, (b) => { b.furniture = [] })
    furnish(g, [['bed1', 1, 1], ['bed1', 1, 8]])
    expect(use('c').use?.id).toBe('bedroom')
    lodge(g, 'n_amy')
    expect(use('c').qualified.map((u) => u.id)).toEqual(['guest', 'bedroom'])
    expect(use('c').use?.id).toBe('guest')
    expect(use('a').use?.id).toBe('bedroom')
    // 同居的和主角同床：不算客房
    g.commit(askLeave(g.k, g.state, 'n_amy'))
    cohab(g, 'n_bo')
    expect(use('c').use?.id).toBe('bedroom')
    // 住客房的人每週親密度額外 +1
    const g2 = inHome({ extra: [ROSTER_COND] })
    setHome(g2, (b) => { b.furniture = [] })
    furnish(g2, [['bed1', 1, 1], ['bed1', 1, 8]])
    lodge(g2, 'n_amy')
    setAff(g2, 'n_amy', 10)
    advanceTo(g2, 7)
    expect(aff(g2, 'n_amy')).toBe(11)
    expect(loy(g2, 'n_amy')).toBe(61)
  })

  it('訪客在主室；家務的熟人白天在、晚上不在；不認得的人是 null', () => {
    const g = inHome()
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(bringHome(g.k, g.state, 'n_amy', { invited: true }))
    expect(roomOf(g.k, g.state, main(g), 'n_amy')).toBe('a')
    expect(roomOf(g.k, g.state, main(g), 'n_ed')).toBeNull()
    furnish(g, [['kit', 1, 3]])
    setAff(g, 'n_cy', 60)
    g.commit(rolled(g, 'pass', () => hire(g.k, g.state, 'cook', { npc: 'n_cy' })))
    at(g, 4, 12)
    expect(roomOf(g.k, g.state, main(g), 'n_cy')).not.toBeNull()
    at(g, 4, 23)
    expect(roomOf(g.k, g.state, main(g), 'n_cy')).toBeNull()
  })

  it('過夜的訪客晚上在自己的床那一間（同床的在主角那一張）', () => {
    const g = inHome()
    setHome(g, (b) => { b.furniture = [] })
    furnish(g, [['bed1', 1, 1], ['bed1', 5, 4]])
    g.commit(bringHome(g.k, g.state, 'n_amy', { invited: true }))
    g.commit(stayOver(g.k, g.state, 'n_amy'))
    g.commit(bringHome(g.k, g.state, 'n_bo', { invited: true }))
    g.commit(stayOver(g.k, g.state, 'n_bo', { shared: true }))
    advance(g, 13 * 60)
    expect(g.state.time.hour).toBe(23)
    expect(roomOf(g.k, g.state, main(g), 'n_amy')).toBe('d')
    expect(roomOf(g.k, g.state, main(g), 'n_bo')).toBe('a')
  })
})

// ===================================================================================================================
// 上門與曝光
// ===================================================================================================================

describe('上門與曝光', () => {
  it('付著保護費和請了看門的一樣減 15，不疊加；付了就不再來收；停付就沒有（v0.1.7 決定 19；不變式 4802）', () => {
    const g = inHome()
    setHos(g, 'f_alpha', 70)
    const paying = (): boolean => g.k.conditions.test({ kind: 'bill_item', name: '看門的保護費' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    expect(paying()).toBe(false)
    g.commit(draft(g.k.effects.resolve([{ kind: 'bill', amount: 150, name: '看門的保護費', weeks: 520, pay: 'either' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    expect(paying()).toBe(true)
    expect(visitChance(g.k, g.state)).toMatchObject({ guard: 15, chance: 9 })
    g.commit(hire(g.k, g.state, 'guard'))
    expect(visitChance(g.k, g.state)).toMatchObject({ guard: 15, chance: 9 })
    g.commit(fire(g.k, g.state, 'guard'))
    g.commit(setBill(g.k, g.state, (g.state.ext.bills as Rec).extras[0].id, { stopped: true } as never))
    expect(paying()).toBe(false)
    expect(visitChance(g.k, g.state)).toMatchObject({ guard: 0, chance: 24 })
  })

  it('敵對值 70、隱蔽 2、沒有看門的 → 24%；有看門的 9%；曝光 ×2；敵對值 85 擲兩次', () => {
    const g = inHome()
    setHos(g, 'f_alpha', 70)
    expect(visitChance(g.k, g.state)).toMatchObject({ faction: 'f_alpha', hostility: 70, conceal: 2, guard: 0, raw: 24, chance: 24, rolls: 1, exposed: false })
    g.commit(hire(g.k, g.state, 'guard'))
    expect(visitChance(g.k, g.state)).toMatchObject({ guard: 15, chance: 9 })
    g.commit(fire(g.k, g.state, 'guard'))
    g.commit(draft(g.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    expect(visitChance(g.k, g.state)).toMatchObject({ exposed: true, chance: 48 })
    setHos(g, 'f_alpha', 85)
    expect(visitChance(g.k, g.state)).toMatchObject({ rolls: 2, chance: Math.min(100, (85 - 30 - 16) * 2) })
    // 最高的那條：別的勢力更高就是它
    setHos(g, 'f_beta', 95)
    expect(visitChance(g.k, g.state)).toMatchObject({ faction: 'f_beta', hostility: 95, exposed: false, chance: 49, rolls: 2 })
    // 沒有量表：null
    const bare = inHome({ meters: ['affinity', 'loyalty'] })
    expect(visitChance(bare.k, bare.state)).toBeNull()
  })

  it('敵對值不夠（機率 0）不出報告；沒有敵對值的家週報告不出事', () => {
    const g = inHome()
    setHos(g, 'f_alpha', 40)
    advanceTo(g, 7)
    expect(actions(g, 'home.weekly')).toEqual([])
  })

  it('固定亂數下中的那一週報告帶 weekly 觸發點（where.visit 是勢力、base 是家）；機率不到 100 時有的週中、有的沒中', () => {
    // 機率 100%（資料把底數壓到 −100）：一定中
    const g = make({ pack: PACK((c) => { c.home_rule = [{ id: 'default', people: { visit_base: -100 } }] }) })
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    setHos(g, 'f_alpha', 50)
    advanceTo(g, 7)
    const weekly = actions(g, 'home.weekly')
    expect(weekly).toHaveLength(1)
    expect(weekly[0]!.triggers).toEqual([{ point: 'weekly', where: { visit: 'f_alpha', base: 'r_two' } }])
    expect(weekly[0]!.kind).toBe('downtime')
    expect(weekly[0]!.outcome.summary).toContain('找上門')
    // 機率不到 100：游標不同，骰面不同
    const g2 = inHome()
    setHos(g2, 'f_alpha', 70)
    const hit = (cursor: number): boolean => {
      g2.state.rng.cursor = cursor
      return planPeople(g2.k, g2.state, { day: 7, hour: 5, minute: 0 }, { day: 7, hour: 7, minute: 0 }, true).triggers.length > 0
    }
    expect(new Set(Array.from({ length: 60 }, (_, i) => hit(i)))).toEqual(new Set([true, false]))
  })

  it('一週的上門與骰面一致：同一個狀態問兩次一樣', () => {
    const g = inHome()
    setHos(g, 'f_alpha', 70)
    const a = planPeople(g.k, g.state, { day: 7, hour: 5, minute: 0 }, { day: 7, hour: 7, minute: 0 }, true)
    const b = planPeople(g.k, g.state, { day: 7, hour: 5, minute: 0 }, { day: 7, hour: 7, minute: 0 }, true)
    expect(b).toEqual(a)
    expect(a.rolled).toBe(true)
  })

  it('欠繳滿 2 週起每個週一一件討債（M5 收尾修正批：看帳單結完之後的欠繳週數）：欠 1→2 的那個週一就來；補齊就停', () => {
    const g = inHome()
    const broke = (): void => { g.state.money.cred = 0; g.state.money.cash = 0 }
    const debts = (): Report[] => actions(g, 'bill.settle').filter((r) => (r.triggers ?? []).some((t) => (t.where as { debt?: boolean } | undefined)?.debt === true))
    // 第一個週一沒付成：欠 1 週（結完才 1）——還沒有討債
    broke()
    advanceTo(g, 7)
    expect(main(g).arrears).toBe(1)
    expect(debts()).toHaveLength(0)
    // 第二個週一又沒付成：結完是 2 週，這一個週一就有一件討債（不用等到下一個週一）
    advanceTo(g, 14)
    expect(main(g).arrears).toBe(2)
    expect(debts()).toHaveLength(1)
    expect(debts()[0]!.triggers).toContainEqual({ point: 'weekly', where: { debt: true, base: 'r_two' } })
    expect(debts()[0]!.outcome.summary).toContain('房租欠了 2 週，討債的人會上門')
    // 之後每個週一照樣一件
    advanceTo(g, 21)
    expect(main(g).arrears).toBe(3)
    expect(debts()).toHaveLength(2)
    // 補齊：停
    g.state.money.cred = 100000
    g.commit(payArrearsDraft(g.k, g.state))
    expect(main(g).arrears).toBe(0)
    advanceTo(g, 28)
    expect(debts()).toHaveLength(2)
  })

  it('欠繳 2 週但這個週一付成了：歸零、沒有討債；rolls: false 的重算不帶討債（它只在帳單那一份）', () => {
    const g = inHome()
    setHome(g, (b) => { b.arrears = 2 })
    advanceTo(g, 7)
    expect(main(g).arrears).toBe(0)
    expect(actions(g, 'bill.settle').every((r) => !(r.triggers ?? []).some((t) => (t.where as { debt?: boolean } | undefined)?.debt))).toBe(true)
    expect(actions(g, 'home.weekly').every((r) => !(r.triggers ?? []).some((t) => (t.where as { debt?: boolean } | undefined)?.debt))).toBe(true)
    setHome(g, (b) => { b.arrears = 2 })
    const plan = planPeople(g.k, g.state, { day: 13, hour: 5, minute: 0 }, { day: 14, hour: 7, minute: 0 }, true)
    expect(plan.triggers.some((t) => (t.where as { debt?: boolean } | undefined)?.debt)).toBe(false)
  })

  it('曝光在敵對值降到 29 的那一週解除；30 還在；不是家了也不留', () => {
    const g = inHome()
    g.commit(draft(g.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    expect(test(g, { kind: 'home_exposed' })).toBe(true)
    expect(test(g, { kind: 'home_exposed', faction: 'f_alpha' })).toBe(true)
    expect(test(g, { kind: 'home_exposed', faction: 'f_beta' })).toBe(false)
    setHos(g, 'f_alpha', 31)
    advanceTo(g, 7)
    expect(main(g).exposed_to).toEqual(['f_alpha'])
    setHos(g, 'f_alpha', 29)
    advanceTo(g, 14)
    expect(main(g).exposed_to).toEqual([])
    expect(test(g, { kind: 'home_exposed' })).toBe(false)
    expect(actions(g, 'home.weekly').some((r) => r.outcome.summary.includes('鬆了'))).toBe(true)
    // 沒有家：效果不算
    const none = make()
    expect(none.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(none.k, none.state, { source: 'builtin' })).changes).toEqual([])
  })

  it('home_expose 的勢力要查得到；AI 的來源不能用', () => {
    const g = inHome()
    expect(g.k.effects.resolve([{ kind: 'home_expose', faction: 'nobody' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).errors.length).toBeGreaterThan(0)
    expect(g.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(g.k, g.state, { source: 'ai' })).errors.length).toBeGreaterThan(0)
  })
})

// ===================================================================================================================
// 闖空門
// ===================================================================================================================

describe('闖空門（效果 home_burgle）', () => {
  const stock = (g: G) => {
    furnish(g, [['box', 1, 3], ['box2', 2, 3], ['safe', 3, 3]])
    setHome(g, (b) => {
      const [box, box2, safe] = b.furniture.slice(-3)
      b.stash[box!.uid] = [{ id: 'ore', qty: 3 }, { id: 'wire', qty: 2 }, { id: 'chip', qty: 1 }]
      b.stash[box2!.uid] = [{ id: 'gel', qty: 4 }, { id: 'cell', qty: 1 }]
      b.stash[safe!.uid] = [{ id: 'chip', qty: 9 }]
      b.stash.hidden = [{ id: 'ore', qty: 7 }]
    })
  }
  const burgle = (g: G, e: Rec = {}) => g.k.effects.resolve([{ kind: 'home_burgle', ...e }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  const left = (g: G): number => Object.entries(main(g).stash).filter(([k]) => k !== 'hidden').flatMap(([, v]) => v).length

  it('箱子裡五種少了 1～3 種、保險箱與暗格不動', () => {
    const counts = new Set<number>()
    for (let seed = 0; seed < 30; seed++) {
      const g = inHome()
      stock(g)
      g.state.rng.cursor = seed
      const safe = main(g).furniture.find((f) => f.item === 'safe')!.uid
      const res = burgle(g)
      expect(res.errors).toEqual([])
      g.commit(draft(res.changes))
      const kinds = left(g) - 1 // 保險箱算在 stash 的鍵裡，這裡扣掉
      counts.add(5 - (kinds))
      expect(main(g).stash[safe]).toEqual([{ id: 'chip', qty: 9 }])
      expect(main(g).stash.hidden).toEqual([{ id: 'ore', qty: 7 }])
      expect(res.lines[0]).toContain('拿走了')
      expect(res.lines[0]).toContain('保險箱與暗格沒有被動到')
    }
    expect([...counts].every((n) => n >= 1 && n <= 3)).toBe(true)
    expect(counts.size).toBeGreaterThan(1)
  })

  it('n 可以指定；比現有的種類多就全拿；沒有東西時不丟錯、結果的句子寫沒拿走什麼', () => {
    const g = inHome()
    stock(g)
    g.commit(draft(burgle(g, { n: [5, 5] }).changes))
    expect(left(g)).toBe(1) // 只剩保險箱那一格
    const empty = burgle(g)
    expect(empty.errors).toEqual([])
    expect(empty.lines[0]).toContain('沒有拿走什麼')
    expect(burgle(g, { n: [3, 1] }).errors.length).toBeGreaterThan(0)
    const none = make()
    expect(burgle(none).changes).toEqual([])
  })

  it('看家的機娘讓它先過一次檢定：DC 疊加；被擋下來什麼都沒少；自然 20 還是進得來', () => {
    const g = make({ pack: PACK((c) => { c.home_rule = [{ id: 'default', people: { burgle_dc: 30 } }] }) })
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    uid = 0
    furnish(g, BEDS2)
    stock(g)
    const ctx = () => effectCtx(g.k, g.state, { source: 'builtin' }) as never
    const plan = (c: number) => { g.state.rng.cursor = c; return burglePlan(g.k, ctx(), { kind: 'home_burgle' }) }
    // 沒有防護：不擲，一定拿得走
    expect(plan(0).blocked).toBe(false)
    expect(plan(0).taken.length).toBeGreaterThan(0)
    furnish(g, [['chg', 6, 1]])
    g.commit(hire(g.k, g.state, 'robot', { mode: 'alt' }))
    const blockedAt = Array.from({ length: 200 }, (_, c) => c).filter((c) => plan(c).blocked)
    expect(blockedAt.length).toBeGreaterThan(150)
    expect(blockedAt.length).toBeLessThan(200) // 自然 20 照樣過
    g.state.rng.cursor = blockedAt[0]!
    const before = left(g)
    const res = burgle(g)
    g.commit(draft(res.changes))
    expect(left(g)).toBe(before)
    expect(res.lines[0]).toContain('擋了下來')
  })

  it('加固門（door_dc）也會讓它先過一次檢定', () => {
    const g = inHome()
    stock(g)
    setHome(g, (b) => { b.mods.push('door') })
    const plan = (c: number) => { g.state.rng.cursor = c; return burglePlan(g.k, effectCtx(g.k, g.state, { source: 'builtin' }) as never, { kind: 'home_burgle' }) }
    const dc = homeRules(g.k).people.burgle_dc + 4
    const natural = (c: number) => { g.state.rng.cursor = c; return deriveRng(g.state.rng, `home.burgle/${toMinutes(g.state.time)}/check`).int(1, 20) }
    for (let c = 0; c < 25; c++) {
      const pass = ['success', 'critical'].includes(computeDegree(natural(c), natural(c), dc))
      expect(plan(c).blocked).toBe(!pass)
    }
  })
})

// ===================================================================================================================
// 居家的觸發點
// ===================================================================================================================

describe('居家的觸發點', () => {
  it('進門那一份的 where 帶住戶與家務（居家事件的條件看它）；沒有人時只有位置', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    g.commit(enterDraft(g.k, g.state))
    expect(lastReport(g).triggers).toEqual([{ point: 'home', where: { district: 'd_hive', block: 'b_hive', facility: 'F1' } }])
    g.commit(draft([{ op: 'map.at', to: null } as never]))
    // 先離開再來一次
    const g2 = inHome({ extra: [ROSTER_COND] })
    g2.commit(hire(g2.k, g2.state, 'maid'))
    g2.commit(bringHome(g2.k, g2.state, 'n_ed', { invited: true }))
    setAff(g2, 'n_amy', 90)
    g2.commit(rolled(g2, 'pass', () => invite(g2.k, g2.state, 'n_amy', 'cohabit')))
    g2.commit(enterDraft(g2.k, g2.state))
    expect(lastReport(g2).triggers![0]).toMatchObject({ point: 'home', where: { residents: ['n_amy'], cohabit: true, staff: ['maid'], visitors: ['n_ed'] } })
    expect(peopleWhere(g2.k, g2.state, main(g2))).toMatchObject({ residents: ['n_amy'], cohabit: true })
  })

  it('在家待滿 3 小時：從進門起每 3 小時一份 home.stay，帶觸發點 home；沒進門不發；睡一覺不重複發', () => {
    const g = inHome()
    g.commit(enterDraft(g.k, g.state))
    advance(g, 179)
    expect(actions(g, 'home.stay')).toHaveLength(0)
    advance(g, 1)
    expect(actions(g, 'home.stay')).toHaveLength(1)
    expect(lastReport(g).triggers).toMatchObject([{ point: 'home', where: { stay: true, block: 'b_hive' } }])
    advance(g, 6 * 60)
    expect(actions(g, 'home.stay')).toHaveLength(2) // 一次跨過兩個 3 小時整點算一份
    // 沒進門：不發
    const out = inHome()
    advance(out, 4 * 60)
    expect(actions(out, 'home.stay')).toHaveLength(0)
  })
})

describe('搬家：住戶與家務跟著搬、曝光解除', () => {
  it('搬進另一處當家：住戶與家務跟過去（住不下的另算）、訪客不跟、曝光解除；原來的家變安全屋沒有人', () => {
    const g = inHome()
    setAff(g, 'n_amy', 90)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(bringHome(g.k, g.state, 'n_ed', { invited: true }))
    g.commit(draft(g.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    g.commit(rentDraft(g.k, g.state, 'r_one'))
    g.commit(setMainDraft(g.k, g.state, 'r_one'))
    const h = readHome(g.state)
    expect(h.main).toBe('r_one')
    expect(h.bases.r_one!.residents.map((r) => r.npc)).toEqual(['n_amy'])
    expect(h.bases.r_one!.staff.map((s) => s.job)).toEqual(['maid'])
    expect(h.bases.r_one!.visitors).toEqual([])
    expect(h.bases.r_two).toMatchObject({ residents: [], staff: [], visitors: [], exposed_to: [] })
    expect(test(g, { kind: 'home_exposed' })).toBe(false)
    expect(test(g, { kind: 'home_resident', npc: 'n_amy' })).toBe(true)
  })

  it('home_room 的 npc：已經是住得下的住戶（含契約人）就算還住得下，滿了也一樣', () => {
    const g = inHome()
    contractAnswer = [{ owner: 'c', npc: 'n_cy', kind: 'contract' }, { owner: 'c', npc: 'n_di', kind: 'contract' }, { owner: 'c', npc: 'n_ed', kind: 'contract' }]
    expect(test(g, { kind: 'home_room', for: 'resident' })).toBe(false)
    expect(test(g, { kind: 'home_room', for: 'resident', npc: 'n_cy' })).toBe(true)
    expect(test(g, { kind: 'home_room', for: 'resident', npc: 'n_amy' })).toBe(false)
  })
})

describe('居家事件的登場角色（director.cast，spec.home）', () => {
  const cast = (g: G, home: string) => g.k.hooks.run('director.cast', { state: g.state, event: 'ev_home', role: 'who', spec: { home } }).map((r) => (r.result as Rec).actor)

  it('從家裡的這一類人裡挑一位；沒有這一類的人就不回答；別的 spec 不理', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    expect(cast(g, 'resident')).toEqual([])
    setAff(g, 'n_amy', 90)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    setRoster(g, 'n_bo', true)
    setLoy(g, 'n_bo', 60)
    g.commit(invite(g.k, g.state, 'n_bo', 'lodger'))
    g.commit(bringHome(g.k, g.state, 'n_ed', { invited: true }))
    expect(cast(g, 'cohabit')).toEqual(['n_amy'])
    expect(cast(g, 'lodger')).toEqual(['n_bo'])
    expect(cast(g, 'visitor')).toEqual(['n_ed'])
    expect(['n_amy', 'n_bo']).toContain(cast(g, 'resident')[0])
    expect(cast(g, 'contract')).toEqual([])
    expect(cast(g, 'staff')).toEqual([])
    expect(g.k.hooks.run('director.cast', { state: g.state, event: 'e', role: 'r', spec: { npc: 'n_amy' } as never })).toEqual([])
    contractAnswer = [{ owner: 'c', npc: 'n_cy', kind: 'contract' }]
    expect(cast(g, 'contract')).toEqual(['n_cy'])
  })
})

// ===================================================================================================================
// 缺量表與沒有別的功能
// ===================================================================================================================

describe('把 roster、npcs 拿掉（量表沒有人定義）', () => {
  it('留宿與同居被擋（還沒有這個人的資料。）；家務、訪客照跑（有家務的 spy 與工錢）', () => {
    const g = inHome({ meters: ['hostility'], extra: [ROSTER_COND] })
    expect(inviteBlock(g.k, g.state, 'n_amy', 'lodger')).toBe('還沒有這個人的資料。')
    expect(inviteBlock(g.k, g.state, 'n_amy', 'cohabit')).toBe('還沒有這個人的資料。')
    expect(inviteChance(g.k, g.state, 'n_amy')).toBeNull()
    expect(bringChance(g.k, g.state, 'n_amy')).toBeNull()
    expect(hireChance(g.k, g.state, 'n_amy')).toBeNull()
    expect(hireBlock(g.k, g.state, 'maid', { npc: 'n_amy' })).toBe('還沒有這個人的資料。')
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(bringHome(g.k, g.state, 'n_ed', { invited: true }))
    expect(main(g).visitors).toHaveLength(1)
    advance(g, 5 * 60)
    expect(main(g).visitors).toEqual([]) // 沒有親密度量表：離開了，只是沒有加成
    advanceTo(g, 7)
    expect(main(g).staff).toHaveLength(1)
  })

  it('沒有 hostility 量表或勢力：上門什麼都不擲，週報告沒有事就不出', () => {
    const g = inHome({ meters: ['affinity', 'loyalty'] })
    advanceTo(g, 14)
    expect(actions(g, 'home.weekly')).toEqual([])
  })
})

// ===================================================================================================================
// 名冊認得同住
// ===================================================================================================================

describe('名冊：同住的人這一週算在一起（roster 的 sunkAt）', () => {
  const R_ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
  const R_SKILLS = [{ id: 'investigate', name: '調查', attr: 'intellect', desc: '找。' }, { id: 'streetwise', name: '街頭直覺', attr: 'intellect', desc: '察覺。' }, { id: 'composure', name: '定力', attr: 'resolve', desc: '穩住。' }]
  const PATH_KIND: Feature = { id: 'path_stub', install: (k) => k.content.defineKind({ kind: 'path', owner: 'path_stub', validate: () => [] }) }
  const SHOWN: Feature = {
    id: 'shown_stub',
    install(k) {
      k.stats.defineStat({ id: 'sink_shown', owner: 'shown_stub', name: '別人看到的沉溺', min: 0, base: (state, actor) => state.actors[actor]?.sink ?? 0 })
    },
  }
  const runner = (id: string, name: string): Actor => makeActor({ id, name, role: 'npc', ext: { paths: [{ path: 'p_gun', slot: 'main', tier: 2 }] } })

  const game = () => {
    const pack = PACK()
    ;(pack.content as Rec).attribute = structuredClone(R_ATTRS)
    ;(pack.content as Rec).skill = structuredClone(R_SKILLS)
    ;(pack.content as Rec).path = [{ id: 'p_gun', name: '槍手', tree: '戰鬥直覺' }]
    contractAnswer = []
    const { game: g } = makeGame({
      features: [PATH_KIND, meterFeature(AFF, HOS), SHOWN, worldFeature, billsFeature, rosterFeature, homeFeature, restFeature, STUDIO_STUB],
      content: [METER_CONTENT, pack], seed: 7, pc: { hp: 40, attrs: { charm: 14 } } as never, actors: [runner('r_ann', '安'), runner('r_bob', '鮑')],
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
    })
    g.commit(rentDraft(g.k, g.state, 'r_two'))
    uid = 0
    furnish(g, BEDS2)
    return g
  }

  const sink = (g: ReturnType<typeof game>, v: number) => g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'sink', delta: v - g.state.actors.pc!.sink } as never]))
  const toDay = (g: ReturnType<typeof game>, day: number, hour = 6, plus = 1) => g.commit(draft([{ op: 'time', minutes: toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time) + plus }]))
  const members = (g: ReturnType<typeof game>): string[] => Object.keys((g.state.ext.roster as Rec).members).sort()
  const resident = (g: ReturnType<typeof game>, npc: string): boolean => g.k.conditions.test({ kind: 'home_resident', npc } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('留宿的人這一週沒被召集過，roster 的「這一週在一起」對他成立（看到主角的沉溺、忠誠 60 離開）；沒有住進來的鮑兩個週一沒召集就看不到', () => {
    const g = game()
    g.commit(join(g.k, g.state, 'r_ann'))
    g.commit(join(g.k, g.state, 'r_bob'))
    for (const id of ['r_ann', 'r_bob']) g.commit(draft([{ op: 'meter', kind: 'loyalty', key: id, set: 60 }]))
    g.commit(invite(g.k, g.state, 'r_ann', 'lodger'))
    expect(resident(g, 'r_ann')).toBe(true)
    toDay(g, 7) // 第一個週一：主角還沒沉到頂
    sink(g, 100)
    toDay(g, 14) // 第二個週一：兩個人都沒被召集過，只有同住的安算在一起
    expect(members(g)).toEqual(['r_bob'])
    expect(g.state.reports.filter((r) => r.action === 'roster.leave').map((r) => r.outcome.result)).toEqual(['pc_sunk'])
  })

  it('搬走之後不成立：同樣沒被召集過，他看不到、留在名冊上', () => {
    const g = game()
    g.commit(join(g.k, g.state, 'r_ann'))
    g.commit(draft([{ op: 'meter', kind: 'loyalty', key: 'r_ann', set: 60 }]))
    g.commit(invite(g.k, g.state, 'r_ann', 'lodger'))
    g.commit(askLeave(g.k, g.state, 'r_ann'))
    expect(resident(g, 'r_ann')).toBe(false)
    toDay(g, 7)
    sink(g, 100)
    toDay(g, 14)
    expect(members(g)).toEqual(['r_ann'])
  })

  it('沒有裝 home：roster 照原樣（條件 home_resident 沒有人註冊就不問）', () => {
    const { game: g } = makeGame({
      features: [PATH_KIND, meterFeature(AFF), SHOWN, rosterFeature], content: [{ id: 'r', content: { attribute: R_ATTRS, skill: R_SKILLS, path: [{ id: 'p_gun', name: '槍手', tree: '戰鬥直覺' }] } as never }], seed: 7,
      pc: { hp: 40, attrs: { charm: 14 } } as never, actors: [runner('r_ann', '安')], patch: { time: { day: 3, hour: 10, minute: 0 } },
    })
    g.commit(join(g.k, g.state, 'r_ann'))
    g.commit(draft([{ op: 'meter', kind: 'loyalty', key: 'r_ann', set: 60 }]) as never)
    const to = (day: number) => g.commit(draft([{ op: 'time', minutes: toMinutes({ day, hour: 6, minute: 0 }) - toMinutes(g.state.time) + 1 }]) as never)
    to(7)
    g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'sink', delta: 100 } as never]))
    to(14)
    expect(Object.keys((g.state.ext.roster as Rec).members)).toEqual(['r_ann'])
  })
})

// ===================================================================================================================
// 畫面的資料
// ===================================================================================================================

describe('peopleView', () => {
  it('每個人：哪一種、在哪一間、效果；訪客剩多久；家務的週薪；上限與床位', () => {
    const g = inHome({ extra: [ROSTER_COND] })
    g.commit(hire(g.k, g.state, 'maid'))
    g.commit(bringHome(g.k, g.state, 'n_ed', { invited: true }))
    setRoster(g, 'n_amy', true)
    setLoy(g, 'n_amy', 60)
    g.commit(invite(g.k, g.state, 'n_amy', 'lodger'))
    const v = peopleView(g.k, g.state)!
    expect(v.base).toBe('r_two')
    expect(v.residents).toEqual({ used: 1, cap: 3 })
    expect(v.chores).toEqual({ used: 1, cap: 2 })
    expect(v.beds.total).toBe(7)
    expect(v.wage_total).toBe(250)
    expect(v.visitors).toMatchObject({ now: 1, cap: 7 })
    const by = Object.fromEntries(v.people.map((p) => [p.kind, p]))
    expect(by.lodger).toMatchObject({ npc: 'n_amy', name: '艾咪', fits: true })
    expect(by.staff).toMatchObject({ job: 'maid', job_name: '派遣女僕', wage: 250, note: '舒適度 +2', active: true })
    expect(by.visitor).toMatchObject({ npc: 'n_ed', name: '艾德', room: 'a', room_name: '主室' })
    expect(by.visitor!.left_minutes).toBeGreaterThan(0)
    // 同一個職位的第二個沒有加成
    g.commit(hire(g.k, g.state, 'maid'))
    expect(peopleView(g.k, g.state)!.people.filter((p) => p.kind === 'staff').map((p) => p.active)).toEqual([true, false])
  })
})

// ===================================================================================================================
// 週報告不蓋掉同一個週一的帳單結果
// ===================================================================================================================

describe('同一個週一：帳單的欠繳與週報告的住戶變化都留得住', () => {
  it('欠繳（arrears）寫進去之後，同一個時間點的住戶變化（同居的每天 +1）不會把它蓋回舊的', () => {
    const g = inHome()
    setAff(g, 'n_amy', 85)
    g.commit(rolled(g, 'pass', () => invite(g.k, g.state, 'n_amy', 'cohabit')))
    g.state.money = { cred: 0, cash: 0 }
    advanceTo(g, 7, 9) // 06:00 週一的帳單（付不出來）、08:00 的每天
    expect(main(g).arrears).toBe(1)
    expect(main(g).residents[0]!.gain).toMatchObject({ n: 1 })
    expect(aff(g, 'n_amy')).toBeGreaterThan(85)
    advanceTo(g, 14, 9)
    expect(main(g).arrears).toBe(2)
    expect(main(g).locked).toBe(true)
  })

  it('每週的曝光解除與帳單欠繳寫在同一個週一：兩邊都留得住', () => {
    const g = inHome()
    g.commit(draft(g.k.effects.resolve([{ kind: 'home_expose', faction: 'f_alpha' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    setHos(g, 'f_alpha', 10)
    g.state.money = { cred: 0, cash: 0 }
    advanceTo(g, 7)
    expect(main(g).arrears).toBe(1)
    expect(main(g).exposed_to).toEqual([])
  })
})
