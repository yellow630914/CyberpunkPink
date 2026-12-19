// 驗收測試：dev/work/M5-contract-link.md（cpp-feature）。契約（主角是持約人那一面）接到派工與家園：
//   away.terms（照契約分帳、可以派去場所工作、借出去時不能派）、home.people（住在據點的契約人、他做的家務）、住處設成據點時問 home_room、工作的安排認得 id（job_kind）與家務的提醒。
// 規格：LEWD_SYSTEM 7.5 節；DOWNTIME 4.3、7.1、7.8 節；FIXER 第 7 節；dev/adr/0020 文末「M4 對帳」D5、V62；dev/work/M5-away.md、M5-home-people.md、M4-contract-holder.md。
// 測試裝真的 contract、roster、bills、away、home、rest（家園的住戶與家務要用）；量表（親密度、敵對值）用 testMeter 替身，忠誠是 roster 真的。
// 自帶：一條街、一個二級的家（r_two：住戶上限 3、家務上限 2）、五個 NPC、一份打工 job（j_cafe）、一筆 staff_job（maid）、一筆 away_job（x_scout）。
// 時間：測試從第 3 天 10:00 開始；第 7 天 06:00 是第一個週一。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx, toMinutes } from '../../src'
import { assign, assignBlocks, awayFeature, awayOptions, awayView, naturalOf, readAway, termsOf } from '../../src/features/away'
import { billPreview, billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import {
  adjustBlock, adjustDraft, awayTermsAnswer, contractFeature, heldIn, heldPeople, holderContractView, homeBlock, homePeopleAnswer, jobKindOf, releaseDraft,
} from '../../src/features/contract'
import { DEFAULT_STAFF_JOBS, comfortOf, homeFeature, peopleView, readHome, rentDraft } from '../../src/features/home'
import { restFeature } from '../../src/features/rest'
import { rosterFeature } from '../../src/features/roster'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const DAY = 1440

// ---- 假資料：和 M5-home-people 的一樣的家（13 × 11 的二級） ----

const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#S.....#....#', '#...........#', '####+########']
const L2 = [...L1, '#...........#', '#...........#', '#############']
const ZONES1 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const ZONES2 = [...ZONES1, '#ccccccccccc#', '#ccccccccccc#', '#############']
const ROOMS2 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 }, c: { name: '客房間', slots: 6 } }
const HOME_MAP: Rec = {
  id: 'home_l2', kind: 'home', size: [13, 11], rooms: ROOMS2,
  sheets: [{ id: 'main', name: 'home_l2', size: [13, 11], layout: L2, zones: ZONES2, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }, { id: 'S1', at: [1, 5], mark: 'S', name: '監視器' }] }],
}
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
const ITEMS: Rec[] = [furn('bed2', '雙人床', { function: 'bed', beds: 2, size: [2, 2] }), furn('bed1', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2] })]

const MAID = structuredClone(DEFAULT_STAFF_JOBS.find((j) => j.id === 'maid')!) as unknown as Rec

const PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(STREET), structuredClone(HOME_MAP)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別的公寓' }, F3: { type: 'fac_home', name: '野外' } } }],
    residence: [{ id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } }],
    item: structuredClone(ITEMS),
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
    job: [{ id: 'j_cafe', name: '咖啡店', wage: 100, pay: 'cred', requires: { kind: 'flag', key: 'cafe_ok' } }],
    staff_job: [structuredClone(MAID)],
    away_job: [{ id: 'x_scout', name: '探路', skills: ['stealth'], graded: false, pay: 'gig' }],
  }
  patch(c)
  return { id: 'link_test', content: c as unknown as ContentPack['content'] }
}

const STUDIO_STUB: Feature = { id: 'studio_stub', install: (k) => k.stats.defineStat({ id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9, base: () => 1 }) }
/** 替身：job 這種內容（features/work 才有真的）、衍生數值 rep_grade（派工的等級上限）。 */
const TOY: Feature = {
  id: 'link_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'job', owner: 'link_toy', validate: () => [] })
    k.stats.defineStat({ id: 'rep_grade', owner: 'link_toy', name: '信譽等級', min: 1, max: 5, base: () => 1 })
  },
}

const ids = ['n_amy', 'n_bo', 'n_cy', 'n_di', 'n_ed']
const PEOPLE = (): ReturnType<typeof makeActor>[] => ids.map((id, i) => makeActor({ id, name: ['艾咪', '鮑', '西', '蒂', '艾德'][i]!, role: 'npc', age: 26, skills: { negotiate: 2, stealth: 2 }, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 } } }))

const AFF = testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const HOS = testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })

interface Opts {
  pack?: ContentPack
  noAway?: boolean
  noHome?: boolean
  /** 不裝 away 與 home：只留 contract（要 has_home 的時候由 hasHome 補一個旗標條件） */
  hasHomeFlag?: boolean
}

const make = (o: Opts = {}) => {
  const flagHome: Feature = {
    id: 't_home', install: (k) => k.conditions.register({ kind: 'has_home', owner: 't_home', validate: () => [], test: (_c, { state }) => state.flags.has_home === true }),
  }
  let pack = o.pack ?? PACK()
  if (o.noHome || o.noAway) {
    const c = structuredClone(pack.content) as unknown as Record<string, Rec[]>
    if (o.noHome) for (const kind of ['special_map', 'facility_type', 'district', 'block', 'residence', 'item', 'staff_job']) delete c[kind]
    if (o.noAway) delete c.away_job
    pack = { id: 'link_test', content: c as unknown as ContentPack['content'] }
  }
  const features: Feature[] = [
    meterFeature(AFF, HOS), characterFeature, worldFeature, billsFeature, rosterFeature, TOY, STUDIO_STUB,
    ...(o.noHome ? [] : [homeFeature, restFeature]), ...(o.noAway ? [] : [awayFeature]), contractFeature, ...(o.hasHomeFlag ? [flagHome] : []),
  ]
  const { game } = makeGame({
    features, content: [METER_CONTENT, pack], seed: 7, pc: { hp: 40, attrs: { charm: 10 }, skills: {}, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 } } } as never, actors: PEOPLE(),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const goTo = (g: G, day: number, hour = 10) => advance(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time))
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
const hold = (g: G, npc: string, e: Rec = {}) => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
  const res = g.k.effects.resolve([{ kind: 'contract_hold', npc, type: 'private', ...e }] as never, ctx)
  expect(res.errors).toEqual([])
  g.commit(draft(res.changes, 'test.hold'))
}
const adjust = (g: G, npc: string, patch: Rec) => g.commit(adjustDraft(g.k, g.state, { npc, patch }))
const held = (g: G, npc: string) => heldIn(g.state, npc)!
const main = (g: G) => readHome(g.state).bases[readHome(g.state).main!]!
const mainView = (g: G) => peopleView(g.k, g.state)!
const contractPeople = (g: G) => mainView(g).people.filter((p) => p.kind === 'contract')

/** 租好二級的家、站在它的設施上、擺幾張床（7 個床位）。 */
const inHome = (o: Opts = {}): G => {
  const g = make(o)
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  g.commit(arrive(g.k, g.state, 'b_hive', 'F1'))
  const h = readHome(g.state)
  let n = 0
  for (const [it, x, y] of [['bed2', 1, 1], ['bed2', 3, 1], ['bed1', 5, 4], ['bed2', 1, 8]] as Array<[string, number, number]>) h.bases[h.main!]!.furniture.push({ uid: `f${++n}`, item: it, sheet: 'main', x, y, rot: 0 })
  g.state.ext.home = JSON.parse(JSON.stringify(h))
  return g
}

/** 改存檔的種子，直到這些人在這一週的骰面都符合條件（骰面是種子＋週次＋角色 id 的固定亂數）。 */
function setDice(g: G, wants: Record<string, (n: number) => boolean>, week = 1): void {
  for (let seed = 1; seed < 3000000; seed++) {
    g.state.rng.seed = seed
    if (Object.entries(wants).every(([who, ok]) => ok(naturalOf(g.state, week, who)))) return
  }
  throw new Error('找不到合適的種子')
}
const nat = (n: number) => (x: number) => x === n
const lineOf = (g: G, who: string) => billPreview(g.k, g.state).lines.find((l) => l.id === `away:${who}`)
const ask = (g: G, name: string, payload: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, payload)
const fee = (g: G, who: string): number => g.k.stats.stat(g.state, who, 'roster_fee')

// ===================================================================================================================
describe('away.terms：主角持約的人照契約派工', () => {
  it('回答的格式：持約的人回 { owner, label: 契約人, fee_share: split }；不是持約的人不回；借出去還沒到期時多帶 block', () => {
    const g = make()
    hold(g, 'n_amy')
    expect(awayTermsAnswer(g.state, 'n_amy')).toEqual({ owner: 'contract', label: '契約人', fee_share: held(g, 'n_amy').split })
    expect(awayTermsAnswer(g.state, 'n_bo')).toBeUndefined()
    expect(termsOf(g.k, g.state, 'n_amy')).toEqual({ owner: 'contract', label: '契約人', fee_share: held(g, 'n_amy').split })
    expect(termsOf(g.k, g.state, 'n_bo')).toBeNull()
    expect(ask(g, 'away.terms', { state: g.state, who: 'n_amy' }).map((r) => r.owner)).toContain('contract')
  })

  it('派去打工：持約的人全額 ×（1 − split）、沒有出場費、名字帶「契約人」；split 0 與 0.2 各一例；自由的人照舊扣出場費', () => {
    const g = make()
    g.commit(draft([{ op: 'flag', key: 'cafe_ok', value: true }]))
    hold(g, 'n_amy')
    hold(g, 'n_bo')
    adjust(g, 'n_amy', { split: 0.2 })
    adjust(g, 'n_bo', { split: 0 })
    // 名冊上自由的人：直接進名冊（不是契約人）
    g.commit(draft([{ op: 'roster.join', who: 'n_cy', since: { ...g.state.time }, reliability: 60, pay: 'fee' } as never, { op: 'meter', kind: 'loyalty', key: 'n_cy', set: 50 }]))
    setDice(g, { n_amy: nat(20), n_bo: nat(20), n_cy: nat(20) })
    for (const who of ['n_amy', 'n_bo', 'n_cy']) g.commit(assign(g.k, g.state, { who, job: 'work:j_cafe' }))
    // 打工 = 時薪 100 × 8 × 5 的一半 = 2000
    expect(lineOf(g, 'n_amy')).toMatchObject({ amount: 1600, name: expect.stringMatching(/^派工：艾咪去打工：咖啡店.*（契約人）$/) })
    expect(lineOf(g, 'n_bo')).toMatchObject({ amount: 2000, name: expect.stringMatching(/^派工：鮑去打工：咖啡店.*（契約人）$/) })
    const cy = lineOf(g, 'n_cy')!
    expect(cy.amount).toBe(Math.max(0, 2000 - fee(g, 'n_cy')))
    expect(cy.name).not.toContain('契約人')
    goTo(g, 7, 7)
    const last = readAway(g.state).last
    expect(last.find((r) => r.who === 'n_amy')).toMatchObject({ money: 1600, fee: 400 }) // fee 是持約人拿走的那份（2000 的兩成），不是出場費
    expect(last.find((r) => r.who === 'n_bo')).toMatchObject({ money: 2000, fee: 0 })
    expect(last.find((r) => r.who === 'n_cy')!.fee).toBe(fee(g, 'n_cy'))
  })

  it('可以派去 venue（在場所工作）；自由的人不行，原因是那一句', () => {
    const g = make()
    hold(g, 'n_amy')
    g.commit(draft([{ op: 'roster.join', who: 'n_cy', since: { ...g.state.time }, reliability: 60, pay: 'fee' } as never, { op: 'meter', kind: 'loyalty', key: 'n_cy', set: 50 }]))
    const venue = (who: string) => awayOptions(g.k, g.state, who).find((o) => o.id === 'venue')!
    expect(venue('n_amy').block).toBeNull()
    expect(venue('n_cy').block).toBe('這種工作要有契約，或對方答應。')
    expect(reasonOf(() => assign(g.k, g.state, { who: 'n_cy', job: 'venue', grade: 1 }))).toBe('這種工作要有契約，或對方答應。')
    g.commit(assign(g.k, g.state, { who: 'n_amy', job: 'venue', grade: 1 }))
    expect(readAway(g.state).out.n_amy).toMatchObject({ job: 'venue' })
    // 條件 contract { side: holder, npc } 對別人不成立：另一個持約的人也要自己有契約
    expect(test(g, { kind: 'contract', side: 'holder', npc: 'n_cy' })).toBe(false)
  })

  it('借出去期間派不了（原因是借出的那一句）、家裡的住戶也沒有他；到期之後都回來', () => {
    const g = inHome()
    hold(g, 'n_amy')
    adjust(g, 'n_amy', { home: 'base' })
    expect(contractPeople(g).map((p) => p.npc)).toEqual(['n_amy'])
    adjust(g, 'n_amy', { lend: { to: '老闆', hours: 30 } })
    const lentSentence = '艾咪現在被借給老闆了，要等對方回來才能再叫對方。'
    expect(awayTermsAnswer(g.state, 'n_amy')).toMatchObject({ block: lentSentence })
    expect(assignBlocks(g.k, g.state, 'n_amy', 'stakeout')).toEqual([lentSentence])
    expect(reasonOf(() => assign(g.k, g.state, { who: 'n_amy', job: 'stakeout' }))).toBe(lentSentence)
    expect(awayView(g.k, g.state).rows.find((r) => r.who === 'n_amy')!.terms).toMatchObject({ label: '契約人' })
    expect(contractPeople(g)).toEqual([])
    expect(test(g, { kind: 'home_resident', type: 'contract' })).toBe(false)
    advance(g, 31 * 60)
    expect(held(g, 'n_amy').lent).toBeUndefined()
    expect(assignBlocks(g.k, g.state, 'n_amy', 'stakeout')).toEqual([])
    expect(contractPeople(g).map((p) => p.npc)).toEqual(['n_amy'])
  })
})

// ===================================================================================================================
describe('home.people：住在據點的契約人', () => {
  it('回答的格式：住處是據點而且沒借出去的人，照 heldPeople 的順序；job 只在是 staff_job 時帶', () => {
    const g = inHome()
    hold(g, 'n_di')
    hold(g, 'n_bo')
    hold(g, 'n_cy')
    adjust(g, 'n_di', { home: 'base', job: '看門' })
    adjust(g, 'n_bo', { home: 'base', job: 'maid' })
    // n_cy 住自己的地方：不回
    expect(heldPeople(g.state).map((p) => p.id)).toEqual(['n_bo', 'n_cy', 'n_di'])
    expect(homePeopleAnswer(g.k, g.state)).toEqual([
      { owner: 'contract', npc: 'n_bo', kind: 'contract', job: 'maid' },
      { owner: 'contract', npc: 'n_di', kind: 'contract' },
    ])
    expect(ask(g, 'home.people', { state: g.state }).find((r) => r.owner === 'contract')!.result).toHaveLength(2)
  })

  it('staff_job 沒有這個 id 就不帶 job；內建的 maid 登記在 k.content，資料包沒寫 staff_job 也認得（M5 收尾修正批：丙 2）', () => {
    const g = inHome({ pack: PACK((c) => { delete c.staff_job }) })
    hold(g, 'n_bo')
    hold(g, 'n_di')
    adjust(g, 'n_bo', { home: 'base', job: 'maid' })
    adjust(g, 'n_di', { home: 'base', job: 'no_such_job' })
    expect(homePeopleAnswer(g.k, g.state)).toEqual([{ owner: 'contract', npc: 'n_bo', kind: 'contract', job: 'maid' }, { owner: 'contract', npc: 'n_di', kind: 'contract' }])
  })

  it('住處設成據點：peopleView 多一個 contract 的住戶、佔住戶上限與一張床；改回 own 之後不在；home 的狀態裡從頭到尾沒有他', () => {
    const g = inHome()
    hold(g, 'n_amy')
    expect(mainView(g).residents).toEqual({ used: 0, cap: 3 })
    const bedsBefore = mainView(g).beds
    adjust(g, 'n_amy', { home: 'base' })
    expect(contractPeople(g).map((p) => [p.npc, p.fits])).toEqual([['n_amy', true]])
    expect(mainView(g).residents).toEqual({ used: 1, cap: 3 })
    expect(mainView(g).beds.sleepers).toBe(bedsBefore.sleepers + 1)
    expect(test(g, { kind: 'home_resident', npc: 'n_amy', type: 'contract' })).toBe(true)
    expect(JSON.stringify(g.state.ext.home)).not.toContain('n_amy')
    adjust(g, 'n_amy', { home: 'own' })
    expect(contractPeople(g)).toEqual([])
    expect(mainView(g).residents).toEqual({ used: 0, cap: 3 })
    expect(JSON.stringify(g.state.ext.home)).not.toContain('n_amy')
  })

  it('據點滿了（住戶上限）：adjustBlock 擋下、原因對；已經住在據點的人改別的欄位時不重複擋；契約面板的住處選項帶同一句', () => {
    const g = inHome()
    for (const id of ['n_amy', 'n_bo', 'n_cy', 'n_di']) hold(g, id)
    for (const id of ['n_amy', 'n_bo', 'n_cy']) adjust(g, id, { home: 'base' })
    expect(mainView(g).residents).toEqual({ used: 3, cap: 3 })
    expect(test(g, { kind: 'home_room', for: 'resident' })).toBe(false)
    const full = '你的據點住不下了：住戶的上限或床位不夠。'
    expect(adjustBlock(g.k, g.state, { npc: 'n_di', patch: { home: 'base' } })).toBe(full)
    expect(homeBlock(g.k, g.state, 'n_di', 'base')).toBe(full)
    expect(reasonOf(() => adjustDraft(g.k, g.state, { npc: 'n_di', patch: { home: 'base' } }))).toBe(full)
    const view = holderContractView(g.k, g.state, 'n_di')!
    expect(view.adjust.find((a) => a.key === 'home')!.options!.find((o) => o.value === 'base')!.blocked).toBe(full)
    // 已經住在據點的人改別的欄位：不被擋
    expect(adjustBlock(g.k, g.state, { npc: 'n_amy', patch: { split: 0.5 } })).toBeNull()
    expect(homeBlock(g.k, g.state, 'n_amy', 'base')).toBe('艾咪已經住在你的據點了。')
    // 改回 own 之後空出一格
    adjust(g, 'n_cy', { home: 'own' })
    expect(adjustBlock(g.k, g.state, { npc: 'n_di', patch: { home: 'base' } })).toBeNull()
  })

  it('據點滿了（床位）：床位不夠也擋', () => {
    const g = inHome()
    const h = readHome(g.state)
    h.bases[h.main!]!.furniture = h.bases[h.main!]!.furniture.slice(0, 1)
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    hold(g, 'n_amy')
    hold(g, 'n_bo')
    adjust(g, 'n_amy', { home: 'base' })
    // 一張雙人床：主角一個、艾咪一個，床位滿了
    expect(test(g, { kind: 'home_room', for: 'resident' })).toBe(false)
    expect(adjustBlock(g.k, g.state, { npc: 'n_bo', patch: { home: 'base' } })).toBe('你的據點住不下了：住戶的上限或床位不夠。')
  })

  it('沒有住處時照舊是「你還沒有住處」（先問 has_home）', () => {
    const g = make()
    hold(g, 'n_amy')
    expect(adjustBlock(g.k, g.state, { npc: 'n_amy', patch: { home: 'base' } })).toBe('你還沒有住處，沒有地方讓他住進來。')
  })
})

// ===================================================================================================================
describe('工作的安排：認得 id、家務', () => {
  it('job_kind 四種各一例：staff（staff_job）、work（job）、away（away_job）、text（其餘）', () => {
    const g = inHome()
    hold(g, 'n_amy')
    const kindOf = (job: string | null) => {
      adjust(g, 'n_amy', { job })
      const view = holderContractView(g.k, g.state, 'n_amy')!
      const item = view.adjust.find((a) => a.key === 'job')!
      expect(view.job_kind).toBe(item.job_kind)
      return item.job_kind
    }
    expect(kindOf('maid')).toBe('staff')
    expect(kindOf('j_cafe')).toBe('work')
    expect(kindOf('x_scout')).toBe('away')
    expect(kindOf('幫忙看店')).toBe('text')
    expect(holderContractView(g.k, g.state, 'n_amy')!.adjust.find((a) => a.key === 'job')!.value).toBe('幫忙看店')
    // 撤掉：沒有安排是 text
    adjust(g, 'n_amy', { job: null })
    expect(holderContractView(g.k, g.state, 'n_amy')!.adjust.find((a) => a.key === 'job')!.job_kind).toBe('text')
    // 同一個 id 在好幾種裡：家務優先於打工優先於派工
    expect(jobKindOf(g.k, 'maid')).toBe('staff')
    expect(jobKindOf(g.k, undefined)).toBe('text')
    expect(jobKindOf(g.k, '')).toBe('text')
  })

  it('那幾種內容沒有人定義：一律 text；別的調整的規則不變（長度上限照舊）', () => {
    const g = make({ noHome: true, noAway: true, pack: PACK((c) => { delete c.staff_job; delete c.away_job; delete c.job }), hasHomeFlag: true })
    hold(g, 'n_amy')
    adjust(g, 'n_amy', { job: 'maid' })
    expect(holderContractView(g.k, g.state, 'n_amy')!.adjust.find((a) => a.key === 'job')!.job_kind).toBe('text')
    expect(adjustBlock(g.k, g.state, { npc: 'n_amy', patch: { job: 'x'.repeat(61) } })).toBe('工作的安排要寫成一句話（最多 60 個字）。')
  })

  it('安排成家務而且住在據點：舒適 +2、帳單沒有他的工錢、家務上限沒有少一格', () => {
    const g = inHome()
    hold(g, 'n_amy')
    adjust(g, 'n_amy', { home: 'base' })
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(0)
    adjust(g, 'n_amy', { job: 'maid' })
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    const lines = g.k.hooks.run('bill.collect', { state: g.state, week: 1 }).flatMap((r) => r.result as Rec[]).filter((l) => l.owner === 'home')
    expect(lines.map((l) => l.id)).toEqual(['rent'])
    expect(mainView(g).chores).toEqual({ used: 0, cap: 2 })
    expect(contractPeople(g)[0]).toMatchObject({ npc: 'n_amy', job: 'maid' })
  })

  it('他不住在據點：不算家務；調整的報告多一句提醒（不擋）；一起把住處改成據點就不提醒', () => {
    const g = inHome()
    hold(g, 'n_amy')
    const reports = adjust(g, 'n_amy', { job: 'maid' })
    expect(held(g, 'n_amy').job).toBe('maid')
    expect(JSON.stringify(reports)).toContain('對方不住在你的據點，做不了家務。')
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(0)
    // 搬進據點之後算
    adjust(g, 'n_amy', { home: 'base' })
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    // 先搬進據點再安排：不提醒
    hold(g, 'n_bo')
    adjust(g, 'n_bo', { home: 'base' })
    const ok = adjust(g, 'n_bo', { job: 'maid' })
    expect(JSON.stringify(ok)).not.toContain('做不了家務')
    // 一份調整裡同時改：住處也算
    hold(g, 'n_cy')
    const both = adjust(g, 'n_cy', { home: 'base', job: 'maid' })
    expect(JSON.stringify(both)).not.toContain('做不了家務')
    // 安排的是一句話：不提醒
    hold(g, 'n_di')
    expect(JSON.stringify(adjust(g, 'n_di', { job: '看店' }))).not.toContain('做不了家務')
  })
})

// ===================================================================================================================
describe('解約與拿掉功能', () => {
  it('解約之後派工的分帳、住戶、家務都跟著消失', () => {
    const g = inHome()
    hold(g, 'n_amy')
    adjust(g, 'n_amy', { home: 'base', job: 'maid' })
    expect(termsOf(g.k, g.state, 'n_amy')).not.toBeNull()
    expect(contractPeople(g)).toHaveLength(1)
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(2)
    g.commit(releaseDraft(g.k, g.state, { npc: 'n_amy', stay: true }))
    expect(heldIn(g.state, 'n_amy')).toBeUndefined()
    expect(termsOf(g.k, g.state, 'n_amy')).toBeNull()
    expect(awayTermsAnswer(g.state, 'n_amy')).toBeUndefined()
    expect(contractPeople(g)).toEqual([])
    expect(comfortOf(g.k, g.state, main(g)).people).toBe(0)
    expect(test(g, { kind: 'home_resident', type: 'contract' })).toBe(false)
  })

  it('把 away 拿掉：契約照常（持約、調整、派了也不會壞）、住戶照常', () => {
    const g = inHome({ noAway: true })
    hold(g, 'n_amy')
    adjust(g, 'n_amy', { home: 'base', job: 'maid', split: 0.3 })
    expect(contractPeople(g)).toHaveLength(1)
    expect(held(g, 'n_amy').split).toBe(0.3)
    expect(ask(g, 'away.terms', { state: g.state, who: 'n_amy' })[0]!.owner).toBe('contract')
    advance(g, 2 * DAY)
    expect(heldIn(g.state, 'n_amy')).toBeDefined()
  })

  it('把 home 拿掉：homeBlock 照舊只問 has_home（沒有人註冊 home_room）；沒有 has_home 就都可以', () => {
    const g = make({ noHome: true, hasHomeFlag: true })
    hold(g, 'n_amy')
    expect(g.k.conditions.kinds()).not.toContain('home_room')
    expect(homeBlock(g.k, g.state, 'n_amy', 'base')).toBe('你還沒有住處，沒有地方讓他住進來。')
    g.commit(draft([{ op: 'flag', key: 'has_home', value: true }]))
    expect(homeBlock(g.k, g.state, 'n_amy', 'base')).toBeNull()
    adjust(g, 'n_amy', { home: 'base', job: 'maid' })
    expect(held(g, 'n_amy').home).toBe('base')
    // home 沒裝所以沒有 staff_job 這種內容：job 不帶
    expect(ask(g, 'home.people', { state: g.state }).find((r) => r.owner === 'contract')!.result).toEqual([{ owner: 'contract', npc: 'n_amy', kind: 'contract' }])
    // 連 has_home 也沒有人註冊：都可以
    const bare = make({ noHome: true })
    hold(bare, 'n_amy')
    expect(homeBlock(bare.k, bare.state, 'n_amy', 'base')).toBeNull()
  })

  it('主角不是持約人（沒有任何持有的契約）：兩個回答都空', () => {
    const g = inHome()
    expect(awayTermsAnswer(g.state, 'n_amy')).toBeUndefined()
    expect(homePeopleAnswer(g.k, g.state)).toEqual([])
    expect(ask(g, 'home.people', { state: g.state }).find((r) => r.owner === 'contract')?.result).toBeUndefined()
  })
})
