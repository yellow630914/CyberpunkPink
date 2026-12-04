// 驗收測試：dev/work/M5-home-base.md（cpp-feature）。家園的第一塊：home 接手 rest 的住處（租、退、房租、欠繳與換鎖、開局的住處），
// 擴成一個家加最多兩處安全屋，買斷、押金、搬家、升級與工期、改裝、進門與出門（家是一張格子地圖的實例）。
// 規格：DOWNTIME 7.1～7.3 節、7.4 節的前三條、第 5、8、9 節；FIXER 第 9 節；UI 第 12 節；dev/adr/0020 第十節、V46、V47、D6；dev/adr/0019 第十四節。
// 內容一律用測試自帶的最小假資料：一條街（三個設施標記）、兩個區兩塊街區、幾個住處與它們的版面（一級 11×8、二級 15×10、三級 15×12，左上角對齊、高一級包含低一級）。
// 版面：大門 E 在最上面一列、一個監視器 S（探索的監視器在家的地圖上不能作用）、兩間房（zones 都是 a 區）；一級的下緣有一扇通往「外面」的門，二級往外長出一列，三級再長一列。
// 時間：測試從第 3 天 10:00 開始；第 7、14、21 天的 06:00 是週一。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Report, ReportDraft, SpecialMapEntry } from '../../src'
import { ActionBlocked, ContentError, toMinutes } from '../../src'
import { billsFeature, currentLines } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import { exploreFeature } from '../../src/features/explore'
import {
  addModDraft, buyBlock, buyDraft, concealOf, depositOf, enterBlock, enterDraft, exitBlock, exitDraft, homeFeature, homeOf, homeView, layoutProblems, leaveDraft, legacyHome, listings, mainBase,
  payArrearsDraft, readHome, rentBlock, rentDraft, sellDraft, setMainDraft, upgradeBlock, upgradeDraft,
} from '../../src/features/home'
import type { ResidenceEntry } from '../../src/features/home'
import { restFeature, sleepDraft, sleepOptions } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 版面 ----

/** 一級 11×8：大門 E 在 (5,0)，監視器 S 在 (1,1)；兩間房（中間一道牆，門在 (5,3)），下緣 (2,7) 有一扇通往外面的門。 */
const A1 = ['#####E#####', '#S........#', '#....#....#', '#....+....#', '#....#....#', '#....#....#', '#.........#', '##+########']
const padTo = (rows: string[], w: number): string[] => rows.map((r) => r + '#'.repeat(w - r.length))
/** 二級 15×10：一級在左上角原樣不動，往下長出一列（經 (2,7) 的門）。最下面一列 (7,9) 有一扇門，給三級接。 */
const A2 = [...padTo(A1, 15), '#.............#', '#######+#######']
/** 三級 15×12：二級原樣，再往下長出一列（經 (7,9) 的門）。 */
const B3 = [...A2, '#.............#', '###############']

const sheetOf = (id: string, layout: string[], extra: Rec = {}): Rec => {
  const w = layout[0]!.length
  const cells: Rec[] = []
  layout.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === 'E') cells.push({ id: `E${cells.filter((c) => c.mark === 'E').length + 1}`, at: [x, y], mark: 'E', name: '大門' })
    if (ch === 'S') cells.push({ id: `S${cells.filter((c) => c.mark === 'S').length + 1}`, at: [x, y], mark: 'S', name: '監視器' })
  }))
  return { id, name: id, size: [w, layout.length], layout, zones: layout.map((r) => [...r].map((c) => (c === '#' ? '#' : 'a')).join('')), cells, ...extra }
}
const homeMap = (id: string, layout: string[]): Rec => ({ id, kind: 'home', size: [layout[0]!.length, layout.length], sheets: [sheetOf('main', layout)] })

const STREET: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '打通戶' }, { id: 'F3', at: [5, 1], mark: 'F', name: '鐵皮屋' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
} as unknown as SpecialMapEntry

/** 對照用：和一級同樣的版面，但不是家的地圖（有兩個遭遇點）：探索的監視器在這裡要作用。 */
const CONTROL: Rec = {
  id: 'm_ctrl', kind: 'office_small', size: [11, 8],
  sheets: [sheetOf('main', A1.map((r, y) => (y === 6 ? '#.1.....2.#' : r)), { spots: [{ id: '!1', at: [2, 6], cover: 'sparse' }, { id: '!2', at: [8, 6], cover: 'dense' }] })],
}

const baseContent = (): Record<string, Rec[]> => ({
  special_map: [structuredClone(STREET) as unknown as Rec, homeMap('home_a1', A1), homeMap('home_a2', A2), homeMap('home_b3', B3), CONTROL],
  facility_type: [
    { id: 'fac_home', name: '公寓' },
    { id: 'fac_capsule', name: '膠囊旅館', sleep: { rate: 0.25, cost: 20 } },
  ],
  district: [
    { id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] },
    { id: 'd_rust', name: '鏽帶', grade: 2, blocks: ['b_yard'], price_mult: 1.5 },
  ],
  block: [
    { id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '高樓層的打通戶' }, F3: { type: 'fac_home', name: '屋頂村的鐵皮屋' } } },
    { id: 'b_yard', district: 'd_rust', name: '院子', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '院子的公寓' } } },
  ],
  residence: [
    { id: 'r_unit', name: '四號塔的單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 1, max_level: 2, rent: 100, conceal: 1, layouts: { 1: 'home_a1', 2: 'home_a2' } },
    { id: 'r_loft', name: '高樓層的打通戶', district: 'd_hive', block: 'b_hive', facility: 'F2', level: 2, max_level: 3, rent: 300, cash_ok: true, conceal: 1, shop_ok: ['bar', 'clinic'], layouts: { 2: 'home_a2', 3: 'home_b3' } },
    { id: 'r_shack', name: '屋頂村的鐵皮屋', district: 'd_hive', block: 'b_hive', facility: 'F3', level: 1, rent: 60, pay: 'cash', conceal: 2, buy: null },
    { id: 'r_yard', name: '院子的公寓', district: 'd_rust', block: 'b_yard', facility: 'F1', level: 1, max_level: 2, rent: 200, layouts: { 1: 'home_a1', 2: 'home_a2' } },
    { id: 'r_deep', name: '深處的房間', district: 'd_hive', block: 'b_hive', level: 1, rent: 50, conceal: 5 },
    { id: 'r_cap', name: '膠囊', district: 'd_hive', block: 'b_hive', level: 1, rent: 10 },
    { id: 'r_fav', name: '防空室', district: 'd_hive', block: 'b_hive', level: 2, rent: 300, pay: 'favor' },
    { id: 'r_gate', name: '要人情的屋頂村', district: 'd_hive', block: 'b_hive', level: 1, rent: 90, requires: { kind: 'flag', key: 'yard_ok' } },
  ],
  bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
})

const packOf = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c = baseContent()
  patch(c)
  return { id: 'home_base_test', content: c as unknown as ContentPack['content'] }
}

// ---- 一局 ----

/** 副本：旗標 in_run 在的時候進行中（放行 test. 開頭的行動，其餘擋掉）。 */
const COMMISSION_STUB: Feature = {
  id: 'commission_stub',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'commission_stub', order: 90,
      active: (s) => (s.flags.in_run === true ? { id: 'c1', label: '委託副本' } : null),
      allow: ['commit:test.'],
      reason: () => '委託副本進行中，先把它做完。',
    })
  },
}

/** 替身：把 sleep_recover_pct 加上旗標 pct 的數字（M4 的藥、home 的舒適度都是加這個 provider）。 */
const PCT_PROVIDER: Feature = {
  id: 'pct_provider',
  install(k) {
    k.stats.addStatProvider('sleep_recover_pct', 'pct_provider', (state) => (typeof state.flags.pct === 'number' ? [{ label: '測試', value: state.flags.pct, source: 'test' }] : []))
  },
}

interface Opts {
  pack?: ContentPack
  money?: { cred: number; cash: number }
  home?: boolean
  explore?: boolean
  extra?: Feature[]
  hp?: number
  seed?: number
}

const make = (o: Opts = {}) => {
  const features: Feature[] = [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, billsFeature]
  if (o.home !== false) features.push(homeFeature)
  features.push(restFeature)
  if (o.explore) features.push(exploreFeature)
  features.push(COMMISSION_STUB, PCT_PROVIDER, ...(o.extra ?? []))
  const { game } = makeGame({
    features, content: [METER_CONTENT, o.pack ?? packOf()], seed: o.seed ?? 7, pc: { hp: o.hp ?? 40 },
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: o.money ?? { cred: 100000, cash: 50000 } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const goTo = (g: G, day: number, hour = 10) => advance(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time))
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
const last = (g: G): Report => g.state.reports[g.state.reports.length - 1]!
const test = (g: G, cond: Rec, state: GameState = g.state) => g.k.conditions.test(cond as never, { state, stats: g.k.stats, timeRules: g.k.timeRules })
const rent = (g: G, id: string, o: Rec = {}) => g.commit(rentDraft(g.k, g.state, id, o))
const base = (g: G, id: string) => readHome(g.state).bases[id]!
const built = (g: G): Report[] => g.state.reports.filter((r) => r.action === 'home.built')
const rentLines = (g: G) => currentLines(g.k, g.state).filter((l) => l.owner === 'home')

// ===================================================================================================================
// 接手：M2 的住處照舊
// ===================================================================================================================

describe('接手 rest 的住處', () => {
  it('租：押金兩週房租從帳戶扣；第一處是家；has_home、帳單有房租（order 1）', () => {
    const g = make()
    expect(test(g, { kind: 'has_home' })).toBe(false)
    expect(rentLines(g)).toEqual([])
    rent(g, 'r_unit')
    expect(last(g)).toMatchObject({ kind: 'downtime', action: 'home.rent' })
    expect(g.state.money).toEqual({ cred: 99800, cash: 50000 })
    expect(legacyHome(g.state)).toEqual({ id: 'r_unit', deposit: 200, pool: 'cred', arrears: 0, locked: false })
    expect(base(g, 'r_unit')).toMatchObject({ home: true, owned: false, level: 1, max_level: 2, rent_weekly: 100, conceal: 1, mods: [], construction: null })
    expect(test(g, { kind: 'has_home' })).toBe(true)
    expect(rentLines(g)).toEqual([expect.objectContaining({ id: 'rent', kind: 'due', amount: 100, order: 1, pay: 'cred' })])
    expect(depositOf(g.k, { rent: 100 })).toBe(200)
    expect(homeOf(g.k, g.state)).toMatchObject({ residence: { id: 'r_unit', level: 1 }, home: { deposit: 200 } })
  })

  it('在那裡睡、退租退押金（用什麼錢付的退什麼錢）', () => {
    const g = make({ money: { cred: 0, cash: 500 } })
    rent(g, 'r_shack')
    expect(g.state.money).toEqual({ cred: 0, cash: 380 })
    stand(g, 'b_hive', 'F3')
    expect(sleepOptions(g.k, g.state).find((o) => o.id === 'home')).toMatchObject({ current: true, block: null, name: '屋頂村的鐵皮屋', rate: 0.55 })
    g.commit(sleepDraft(g.k, g.state))
    expect(last(g)).toMatchObject({ action: 'rest.sleep' })
    g.commit(leaveDraft(g.k, g.state))
    expect(g.state.money).toEqual({ cred: 0, cash: 500 })
    expect(test(g, { kind: 'has_home' })).toBe(false)
  })

  it('欠兩週房租：門鎖被換、睡一覺灰掉；補繳（payArrears）付清欠的、門鎖立刻開，不用等週一', () => {
    const g = make({ money: { cred: 200, cash: 0 } })
    rent(g, 'r_unit') // 押金扣光
    stand(g, 'b_hive', 'F1')
    goTo(g, 7, 7)
    expect(base(g, 'r_unit')).toMatchObject({ arrears: 1, locked: false })
    goTo(g, 14, 7)
    expect(base(g, 'r_unit')).toMatchObject({ arrears: 2, locked: true })
    expect(test(g, { kind: 'at_home' })).toBe(true) // 鎖著也算在自己的住處
    expect(test(g, { kind: 'home_locked' })).toBe(true)
    expect(sleepOptions(g.k, g.state)[0]).toMatchObject({ id: 'home', block: expect.stringContaining('門鎖') })
    expect(enterBlock(g.k, g.state)).toBe('門鎖被換掉了，付清欠的房租才開。')
    expect(g.gridView()!.here.uses).toContainEqual({ id: 'home.enter', name: '回家', block: '門鎖被換掉了，付清欠的房租才開。' })
    // 補繳：欠的 2 週 × 100
    expect(reasonOf(() => payArrearsDraft(g.k, g.state))).toContain('不夠')
    g.state.money.cred = 500
    g.commit(payArrearsDraft(g.k, g.state))
    expect(last(g)).toMatchObject({ kind: 'downtime', action: 'home.arrears' })
    expect(g.state.money.cred).toBe(300)
    expect(base(g, 'r_unit')).toMatchObject({ arrears: 0, locked: false })
    expect(test(g, { kind: 'home_locked' })).toBe(false)
    expect(enterBlock(g.k, g.state)).toBeNull()
    expect(sleepOptions(g.k, g.state)[0]).toMatchObject({ id: 'home', block: null })
    expect(reasonOf(() => payArrearsDraft(g.k, g.state))).toContain('沒有欠')
  })

  it('開局送的住處：有 start 的住處，一開始就租著它（不收押金）', () => {
    const g = make({ pack: packOf((c) => { c.residence![0] = { ...c.residence![0]!, start: true } }) })
    g.newGame({ seed: 11 })
    expect(test(g, { kind: 'has_home' })).toBe(true)
    expect(legacyHome(g.state)).toEqual({ id: 'r_unit', deposit: 0, pool: 'cred', arrears: 0, locked: false })
    expect(base(g, 'r_unit')).toMatchObject({ home: true, level: 1 })
    expect(g.state.ext.rest).toBeUndefined()
  })
})

// ===================================================================================================================
// 舊存檔
// ===================================================================================================================

describe('舊存檔（ext.rest.home）搬成一個家', () => {
  const text = readFileSync(new URL('../fixtures/saves/v4-m5-rest-home.json', import.meta.url), 'utf8')

  it('讀進來之後 homeView 有那一處、是家，押金與欠繳對；ext.rest.home 是 null；再存再讀不會搬第二次', () => {
    const g = make()
    expect(JSON.parse(text).state.ext.rest.home).toMatchObject({ id: 'r_unit', deposit: 200, arrears: 1, locked: false })
    expect(JSON.parse(text).state.ext.home).toBeUndefined()
    expect(g.load(text)).toBeNull()
    const view = homeView(g.k, g.state)
    expect(view).toHaveLength(1)
    expect(view[0]).toMatchObject({ id: 'r_unit', name: '四號塔的單位', home: true, owned: false, level: 1, max_level: 2, deposit: 200, arrears: 1, locked: false, charge: 100, pay: 'cred', conceal: 1 })
    expect(legacyHome(g.state)).toEqual({ id: 'r_unit', deposit: 200, pool: 'cred', arrears: 1, locked: false })
    expect((g.state.ext.rest as Rec).home).toBeNull()
    expect((g.state.ext.rest as Rec).lastSleep).toBe(1234)
    expect(g.state.reports.some((r) => r.action === 'save.repair')).toBe(true)

    // 搬完之後動一動（升級的錢、欠繳都記在新的地方），再存再讀：不會再搬
    g.state.money.cred = 5000
    g.commit(payArrearsDraft(g.k, g.state))
    const again = g.save('manual', '2026-12-02T00:00:00Z')
    const g2 = make()
    expect(g2.load(again)).toBeNull()
    expect(base(g2, 'r_unit')).toMatchObject({ arrears: 0, deposit: 200 })
    expect((g2.state.ext.rest as Rec).home).toBeNull()
    expect(g2.state.reports.filter((r) => r.action === 'save.repair')).toHaveLength(1) // 存檔裡帶著的是第一次讀檔的那一份；第二次讀檔沒有再多一份
  })

  it('住處的內容查不到時不搬（保留舊的欄位，不丟錯）', () => {
    const g = make({ pack: packOf((c) => { c.residence = c.residence!.filter((r) => r.id !== 'r_unit') }) })
    expect(g.load(text)).toBeNull()
    expect(g.state.ext.home).toBeUndefined()
    expect((g.state.ext.rest as Rec).home).toMatchObject({ id: 'r_unit' })
  })
})

// ===================================================================================================================
// 多處
// ===================================================================================================================

describe('一個家加最多兩處安全屋', () => {
  it('第二、第三處是安全屋；第四處被擋（原因）；每週帳單有三筆房租', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_loft')
    rent(g, 'r_cap')
    expect(Object.values(readHome(g.state).bases).map((b) => [b.id, b.home])).toEqual([['r_unit', true], ['r_loft', false], ['r_cap', false]])
    const why = reasonOf(() => rentDraft(g.k, g.state, 'r_deep'))
    expect(why).toContain('一個家和 2 處安全屋')
    expect(rentBlock(g.k, g.state, 'r_deep')).toBe(why)
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_loft'))).toContain('已經租著')
    expect(rentLines(g).map((l) => [l.id, l.amount])).toEqual([['rent', 100], ['rent:r_loft', 300], ['rent:r_cap', 10]])
    expect(rentLines(g).map((l) => l.pay)).toEqual(['cred', 'either', 'cred'])
    const cred = g.state.money.cred
    goTo(g, 7, 7)
    expect(g.state.money.cred).toBe(cred - 410)
    expect(g.state.reports.filter((r) => r.action === 'bill.settle')).toHaveLength(1)
  })

  it('每一處各自欠繳、各自換鎖（錢只夠前面的）', () => {
    const g = make({ money: { cred: 700, cash: 0 } })
    rent(g, 'r_unit') // 押金 200
    rent(g, 'r_cap') // 押金 20
    expect(g.state.money.cred).toBe(480)
    g.state.money.cred = 105
    goTo(g, 7, 7) // 家 100 付成，膠囊 10 付不出來
    expect(base(g, 'r_unit')).toMatchObject({ arrears: 0, locked: false })
    expect(base(g, 'r_cap')).toMatchObject({ arrears: 1, locked: false })
    goTo(g, 14, 7)
    expect(base(g, 'r_cap')).toMatchObject({ arrears: 2, locked: true })
  })

  it('搬家（setMain）：自己搬 8 小時；請人搬花半天；原來的家變安全屋；退掉家，剩下的第一處接著當家', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_loft')
    expect(reasonOf(() => setMainDraft(g.k, g.state, 'r_unit'))).toContain('已經是你的家')
    expect(reasonOf(() => setMainDraft(g.k, g.state, 'nope'))).toContain('nope')
    const t0 = toMinutes(g.state.time)
    g.commit(setMainDraft(g.k, g.state, 'r_loft'))
    expect(last(g)).toMatchObject({ kind: 'downtime', action: 'home.move' })
    expect(toMinutes(g.state.time) - t0).toBe(8 * 60)
    expect(readHome(g.state).main).toBe('r_loft')
    expect(base(g, 'r_unit').home).toBe(false)
    expect(rentLines(g).map((l) => l.id)).toEqual(['rent:r_unit', 'rent']) // 家的帳單項目永遠叫 rent
    const t1 = toMinutes(g.state.time)
    const money = g.state.money.cred
    g.commit(setMainDraft(g.k, g.state, 'r_unit', { hire: true }))
    expect(toMinutes(g.state.time) - t1).toBe(4 * 60)
    expect(g.state.money.cred).toBe(money) // 家具 0 件，這一張還沒有東西可搬
    g.commit(leaveDraft(g.k, g.state)) // 退掉家（r_unit）
    expect(readHome(g.state).main).toBe('r_loft')
    expect(base(g, 'r_loft').home).toBe(true)
  })

  it('副本中租不了（活動擋住）；人在家裡面不能退租與搬家', () => {
    const g = make()
    rent(g, 'r_unit')
    stand(g, 'b_hive', 'F1')
    g.commit(enterDraft(g.k, g.state))
    expect(reasonOf(() => leaveDraft(g.k, g.state))).toContain('先出門')
    expect(exitBlock(g.k, g.state)).toBeNull() // 進門就站在大門上
    g.commit(exitDraft(g.k, g.state))
    g.state.flags.in_run = true
    expect(() => g.commit(rentDraft(g.k, g.state, 'r_cap'))).toThrow(/委託副本/)
  })

  it('付哪一種錢照住處的 pay：只收現金的不收帳戶；收兩種的先帳戶、不夠用現金；人情付的先擋下；requires 不成立租不到', () => {
    const g = make({ money: { cred: 1000, cash: 0 } })
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_shack'))).toContain('現金')
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_unit', { pay: 'cash' }))).toContain('不收現金')
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_fav'))).toBe('這個地方要用人情付，還沒有開放。')
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_gate'))).toContain('租不到')
    g.state.flags.yard_ok = true
    expect(rentBlock(g.k, g.state, 'r_gate')).toBeNull()
    const c = make({ money: { cred: 100, cash: 1000 } })
    rent(c, 'r_loft')
    expect(c.state.money).toEqual({ cred: 100, cash: 400 })
    expect(base(c, 'r_loft').pool).toBe('cash')
  })

  it('listings：內容裡的每一處與現在租不租得到（原因）；here 標出腳下這塊街區', () => {
    const g = make({ money: { cred: 500, cash: 0 } })
    rent(g, 'r_unit') // 押金 200，剩 300
    stand(g, 'b_hive', 'F1')
    const l = Object.fromEntries(listings(g.k, g.state).map((x) => [x.id, x]))
    expect(l.r_unit).toMatchObject({ taken: true, here: true, reason: expect.stringContaining('已經租著') })
    expect(l.r_loft).toMatchObject({ taken: false, here: true, reason: expect.stringContaining('不夠'), deposit: 600, pay: 'either' })
    expect(l.r_yard).toMatchObject({ here: false, districtName: '鏽帶', reason: expect.stringContaining('不夠') })
    expect(l.r_fav!.reason).toBe('這個地方要用人情付，還沒有開放。')
    expect(l.r_shack).toMatchObject({ buy: null, pay: 'cash' })
    expect(l.r_cap).toMatchObject({ reason: null, buy: 600 })
  })
})

// ===================================================================================================================
// 買斷、賣回
// ===================================================================================================================

describe('買斷', () => {
  it('價錢 = 週租 × 60；租著的押金退回去；之後帳單是管理費（週租的 10%）；賣回買價的 70%', () => {
    const g = make()
    rent(g, 'r_unit')
    expect(g.state.money.cred).toBe(99800)
    expect(buyBlock(g.k, g.state, 'r_unit')).toBeNull()
    g.commit(buyDraft(g.k, g.state, 'r_unit'))
    expect(last(g)).toMatchObject({ kind: 'deal', action: 'home.buy' })
    expect(g.state.money.cred).toBe(99800 + 200 - 6000) // 押金退回、付 100 × 60
    expect(base(g, 'r_unit')).toMatchObject({ owned: true, deposit: 0, buy_price: 6000 })
    expect(rentLines(g)).toEqual([expect.objectContaining({ id: 'rent', amount: 10, name: expect.stringContaining('管理費') })])
    expect(reasonOf(() => buyDraft(g.k, g.state, 'r_unit'))).toContain('已經買下')
    expect(reasonOf(() => leaveDraft(g.k, g.state))).toContain('賣掉')
    const cred = g.state.money.cred
    goTo(g, 7, 7)
    expect(g.state.money.cred).toBe(cred - 10)
    g.commit(sellDraft(g.k, g.state))
    expect(last(g)).toMatchObject({ kind: 'deal', action: 'home.sell' })
    expect(g.state.money.cred).toBe(cred - 10 + 4200)
    expect(test(g, { kind: 'has_home' })).toBe(false)
    expect(rentLines(g)).toEqual([])
  })

  it('不賣的（buy: null）、錢不夠、用寫的買斷價；沒租過可以直接買；租的不能賣', () => {
    const g = make({ money: { cred: 5000, cash: 0 } })
    expect(reasonOf(() => buyDraft(g.k, g.state, 'r_shack'))).toContain('不賣')
    expect(reasonOf(() => buyDraft(g.k, g.state, 'r_unit'))).toContain('6,000')
    expect(reasonOf(() => sellDraft(g.k, g.state))).toContain('沒有任何住處')
    g.state.money.cred = 8000
    g.commit(buyDraft(g.k, g.state, 'r_unit')) // 直接買：沒有押金
    expect(g.state.money.cred).toBe(2000)
    expect(base(g, 'r_unit')).toMatchObject({ home: true, owned: true })
    rent(g, 'r_cap')
    expect(reasonOf(() => sellDraft(g.k, g.state, 'r_cap'))).toContain('是租的')
    const c = make({ pack: packOf((p) => { p.residence![1] = { ...p.residence![1]!, buy: 20000 } }) })
    c.commit(buyDraft(c.k, c.state, 'r_loft'))
    expect(c.state.money.cred).toBe(80000)
  })
})

// ===================================================================================================================
// 升級
// ===================================================================================================================

describe('升級與工期', () => {
  it('錢不夠、上限不夠各被擋；工期內等級還是舊的、construction 有值；五天後多一份 home.built、等級 +1', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_shack')
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_shack'))).toContain('上限')
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'nope'))).toContain('nope')
    g.state.money.cred = 2999
    g.state.money.cash = 0
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_unit'))).toContain('不夠')
    g.state.money.cred = 10000
    const t0 = toMinutes(g.state.time)
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    expect(last(g)).toMatchObject({ kind: 'downtime', action: 'home.upgrade' })
    expect(g.state.money.cred).toBe(7000)
    expect(base(g, 'r_unit')).toMatchObject({ level: 1, construction: { to: 2, done_at: t0 + 5 * 1440 } })
    expect(homeView(g.k, g.state)[0]!.construction).toMatchObject({ label: '升到 2 級', left_minutes: 5 * 1440 })
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_unit'))).toContain('還在施工')
    expect(reasonOf(() => addModDraft(g.k, g.state, 'r_unit', 'shield'))).toContain('還在施工')
    goTo(g, 7, 10) // 4 天過去
    expect(base(g, 'r_unit').level).toBe(1)
    expect(built(g)).toHaveLength(0)
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(false)
    goTo(g, 8, 10) // 5 天
    expect(built(g)).toHaveLength(1)
    expect(last(g).action).not.toBe('home.upgrade')
    expect(base(g, 'r_unit')).toMatchObject({ level: 2, construction: null })
    expect(built(g)[0]).toMatchObject({ kind: 'downtime', outcome: { result: 'built', summary: expect.stringContaining('升到了 2 級') } })
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(true)
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_unit'))).toContain('上限 2 級')
  })

  it('2→3 要選一樓店面的種類（存著）；費用是頂讓 10,000、工期 10 天；選了這一處開不了的被擋', () => {
    const g = make({ money: { cred: 50000, cash: 0 } })
    rent(g, 'r_loft') // 押金 600
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_loft'))).toContain('店面')
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_loft', { shop: 'casino' }))).toContain('只能開：bar、clinic')
    expect(upgradeBlock(g.k, g.state, 'r_loft', { shop: 'bar' })).toBeNull()
    g.commit(upgradeDraft(g.k, g.state, 'r_loft', { shop: 'bar' }))
    expect(g.state.money.cred).toBe(50000 - 600 - 10000)
    expect(base(g, 'r_loft')).toMatchObject({ shop: 'bar', level: 2, construction: { to: 3 } })
    goTo(g, 12, 10)
    expect(base(g, 'r_loft').level).toBe(2)
    goTo(g, 13, 10)
    expect(base(g, 'r_loft')).toMatchObject({ level: 3, construction: null, shop: 'bar' })
  })

  it('費用乘那一區的 price_mult（鏽帶 1.5：3,000 → 4,500）；等級 0 的地方不能升', () => {
    const g = make({ pack: packOf((c) => { c.residence!.push({ id: 'r_hotel', name: '愛情旅館', district: 'd_hive', block: 'b_hive', level: 0, rent: 50 }) }) })
    rent(g, 'r_yard')
    const before = g.state.money.cred
    g.commit(upgradeDraft(g.k, g.state, 'r_yard'))
    expect(before - g.state.money.cred).toBe(4500)
    rent(g, 'r_hotel')
    expect(reasonOf(() => upgradeDraft(g.k, g.state, 'r_hotel'))).toContain('0 級')
  })

  it('人在裡面時完工：地圖實例換成新一級的版面，位置不動；舊的實例關掉', () => {
    const g = make()
    rent(g, 'r_unit')
    stand(g, 'b_hive', 'F1')
    g.commit(enterDraft(g.k, g.state))
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    expect(g.gridMove([3, 4]).status).toBe('applied')
    const before = g.state.maps.at!
    const oldMap = before.map
    expect(g.state.maps.instances[oldMap]!.def).toBe('home_a1')
    goTo(g, 8, 10)
    expect(base(g, 'r_unit').level).toBe(2)
    const at = g.state.maps.at!
    expect(at.map).not.toBe(oldMap)
    expect([at.x, at.y]).toEqual([3, 4])
    expect(g.state.maps.instances[oldMap]).toBeUndefined()
    expect(g.state.maps.instances[at.map]).toMatchObject({ def: 'home_a2', owner: 'r_unit', ext: { home: { base: 'r_unit', level: 2 } } })
    expect(readHome(g.state).inside).toMatchObject({ base: 'r_unit', map: at.map })
    expect(g.gridView()!.size).toEqual([15, 10])
    // 新長出來的那一列走得到
    expect(g.gridMove([7, 8]).status).toBe('applied')
    expect(g.gridMove([5, 0]).status).toBe('applied')
    g.commit(exitDraft(g.k, g.state))
    expect(Object.keys(g.state.maps.instances).sort()).not.toContain(at.map)
  })
})

// ===================================================================================================================
// 版面的資料檢查
// ===================================================================================================================

describe('版面的檢查', () => {
  it('高一級沒有包含低一級的：載入時被擋並指出是哪一格', () => {
    const bad = A2.map((row, y) => (y === 3 ? row.slice(0, 3) + '#' + row.slice(4) : row))
    expect(() => make({ pack: packOf((c) => { c.special_map!.push(homeMap('home_bad2', bad)); c.residence![0] = { ...c.residence![0]!, layouts: { 1: 'home_a1', 2: 'home_bad2' } } }) })).toThrow(/3,3（1 級是 floor、2 級是 wall）/)
  })

  it('版面不存在、不是 home、沒有大門、比低一級小：各被擋', () => {
    const entry = (patch: Partial<ResidenceEntry>): ResidenceEntry => ({ ...(baseContent().residence![0] as unknown as ResidenceEntry), ...patch })
    const g = make()
    const problems = (patch: Partial<ResidenceEntry>) => layoutProblems(g.k, entry(patch))
    expect(problems({})).toEqual([])
    expect(problems({ layouts: { 1: 'home_a1', 2: 'no_such' } }).join('')).toContain('no_such 不存在')
    expect(problems({ layouts: { 1: 'home_a1', 2: 'm_street' } }).join('')).toContain('家的版面要是 home')
    expect(problems({ layouts: { 1: 'home_a2', 2: 'home_a1' } }).join('')).toContain('比 1 級的')
    // 一張圖有兩個大門（沒有大門的圖連載入都過不了：核心要求有入口）
    const g2 = make({ pack: packOf((c) => { c.special_map!.push(homeMap('home_twodoors', A1.map((r, y) => (y === 0 ? '##E##E#####' : r)))) }) })
    expect(layoutProblems(g2.k, entry({ layouts: { 1: 'home_twodoors', 2: 'home_a2' } })).join('')).toContain('一個大門（E），現在有 2 個')
    // 少寫一級的版面：資料格式就擋
    expect(() => make({ pack: packOf((c) => { c.residence![0] = { ...c.residence![0]!, layouts: { 1: 'home_a1' } } }) })).toThrow(/layouts 缺 2 級/)
    expect(() => make({ pack: packOf((c) => { c.residence![0] = { ...c.residence![0]!, layouts: { 1: 'home_a1', 2: 'nope' } } }) })).toThrow(ContentError)
  })

  it('住處的格式：max_level、pay、buy、conceal、requires 不合格被擋', () => {
    const g = make()
    const bad = (patch: Rec): string => g.k.content.validate('residence', [{ id: 'x', name: 'x', district: 'd', block: 'b', level: 1, rent: 1, ...patch }]).join('；')
    expect(bad({})).toBe('')
    expect(bad({ max_level: 0 })).toContain('max_level 不能低於 level')
    expect(bad({ pay: 'gold' })).toContain('pay')
    expect(bad({ buy: -1 })).toContain('buy')
    expect(bad({ buy: null })).toBe('')
    expect(bad({ conceal: 9 })).toContain('conceal')
    expect(bad({ requires: 5 })).toContain('requires')
    expect(bad({ requires: { kind: 'no_such_kind' } })).toContain('no_such_kind')
  })
})

// ===================================================================================================================
// 改裝
// ===================================================================================================================

describe('改裝', () => {
  it('加訊號屏蔽：費用 1,500、工期 2 天，完工之後隱蔽 +1；一項一項加；同一項不能加兩次', () => {
    const g = make()
    rent(g, 'r_unit')
    expect(concealOf(g.k, base(g, 'r_unit'))).toBe(1)
    const money = g.state.money.cred
    g.commit(addModDraft(g.k, g.state, 'r_unit', 'shield'))
    expect(last(g)).toMatchObject({ kind: 'deal', action: 'home.mod' })
    expect(g.state.money.cred).toBe(money - 1500)
    expect(base(g, 'r_unit')).toMatchObject({ mods: [], construction: { to: 'shield' } })
    expect(concealOf(g.k, base(g, 'r_unit'))).toBe(1) // 還在施工
    goTo(g, 5, 10)
    expect(base(g, 'r_unit').mods).toEqual(['shield'])
    expect(concealOf(g.k, base(g, 'r_unit'))).toBe(2)
    expect(built(g)).toHaveLength(1)
    expect(homeView(g.k, g.state)[0]).toMatchObject({ conceal: 2, mods: [{ id: 'shield', name: '訊號屏蔽' }], construction: null })
    expect(reasonOf(() => addModDraft(g.k, g.state, 'r_unit', 'shield'))).toContain('已經裝了')
    expect(reasonOf(() => addModDraft(g.k, g.state, 'r_unit', 'nope'))).toContain('nope')
    g.commit(addModDraft(g.k, g.state, 'r_unit', 'hidden'))
    goTo(g, 6, 10)
    expect(base(g, 'r_unit').mods).toEqual(['shield', 'hidden'])
    expect(concealOf(g.k, base(g, 'r_unit'))).toBe(2) // 暗格不加隱蔽
  })

  it('隱蔽 = 住處的 ＋ 訊號屏蔽 1 ＋ 假身分 2，上限 6', () => {
    const g = make()
    rent(g, 'r_deep', { fakeId: true })
    expect(concealOf(g.k, base(g, 'r_deep'))).toBe(7 - 1) // 5 + 2 = 7 → 上限 6
    g.commit(addModDraft(g.k, g.state, 'r_deep', 'shield'))
    goTo(g, 5, 10)
    expect(concealOf(g.k, base(g, 'r_deep'))).toBe(6)
    rent(g, 'r_shack')
    expect(concealOf(g.k, base(g, 'r_shack'))).toBe(2)
    const fake = make()
    rent(fake, 'r_shack', { fakeId: true })
    expect(concealOf(fake.k, base(fake, 'r_shack'))).toBe(4)
  })

  it('錢不夠被擋；資料的 home_mod 同 id 整筆取代內建的', () => {
    const g = make({ money: { cred: 1000, cash: 0 }, pack: packOf((c) => { c.home_mod = [{ id: 'shield', name: '遮罩', cost: 100, days: 1, effect: { key: 'conceal', value: 3 } }] }) })
    rent(g, 'r_unit')
    expect(reasonOf(() => addModDraft(g.k, g.state, 'r_unit', 'power'))).toBe('裝獨立電源要 1,200，帳戶有 800、現金有 0，不夠。')
    g.commit(addModDraft(g.k, g.state, 'r_unit', 'shield'))
    expect(g.state.money.cred).toBe(700)
    goTo(g, 4, 10)
    expect(concealOf(g.k, base(g, 'r_unit'))).toBe(4)
  })
})

// ===================================================================================================================
// 進門與出門
// ===================================================================================================================

describe('進門與出門', () => {
  const inHome = (o: Opts = {}) => {
    const g = make(o)
    rent(g, 'r_unit')
    stand(g, 'b_hive', 'F1')
    return g
  }
  const streetInstances = (g: G) => Object.values(g.state.maps.instances).filter((i) => i.def === 'm_street')

  it('站在自己住處的設施上，usesOf 多一項「回家」；別的設施沒有；沒畫版面的住處也列（M6-people 丑 7：用內建的版面）', () => {
    const g = inHome()
    expect(g.gridView()!.here.uses).toEqual([{ id: 'home.enter', name: '回家', block: null }, { id: 'rest.sleep', name: '睡一覺', block: null }, { id: 'rest.breath', name: '喘口氣', block: null }])
    stand(g, 'b_hive', 'F2')
    expect(g.gridView()!.here.uses).toEqual([])
    rent(g, 'r_shack')
    stand(g, 'b_hive', 'F3')
    // 鐵皮屋沒有寫版面：M6-people 丑 7 起每個住處每一級都有版面（內建的），所以和一般住處一樣列「進」、進得去（原本是不列、「還沒有畫好版面」）
    expect(g.gridView()!.here.uses.map((u) => u.id)).toEqual(['home.enter', 'rest.sleep', 'rest.breath'])
    expect(enterBlock(g.k, g.state)).toBeNull()
  })

  it('進門：開那一級版面的實例（owner 是住處、ext.home）、站到大門、街區的實例還在；報告帶觸發點 home；location 不變', () => {
    const g = inHome()
    const loc = structuredClone(g.state.location)
    const back = { ...g.state.maps.at! }
    expect(streetInstances(g)).toHaveLength(1)
    g.commit(enterDraft(g.k, g.state))
    const r = last(g)
    expect(r).toMatchObject({ kind: 'downtime', action: 'home.enter' })
    expect((r.triggers ?? []).map((t) => t.point)).toEqual(['home'])
    const at = g.state.maps.at!
    expect(g.state.maps.instances[at.map]).toMatchObject({ def: 'home_a1', owner: 'r_unit', ext: { home: { base: 'r_unit', level: 1 } } })
    expect([at.x, at.y]).toEqual([5, 0])
    expect(g.gridView()!.here.marker).toMatchObject({ mark: 'E', name: '大門' })
    expect(streetInstances(g)).toHaveLength(1)
    expect(g.state.location).toEqual(loc)
    expect(readHome(g.state).inside).toEqual({ base: 'r_unit', map: at.map, back, since: toMinutes(g.state.time) })
    expect(homeView(g.k, g.state)[0]!.inside).toBe(true)
    expect(test(g, { kind: 'at_home' })).toBe(true)
    expect(reasonOf(() => enterDraft(g.k, g.state))).toContain('已經在家裡')
  })

  it('出門：要站在大門上（usesOf 列「出門」）；回到原本那一格、家的實例關了；鎖著時進不去', () => {
    const g = inHome()
    const back = { ...g.state.maps.at! }
    g.commit(enterDraft(g.k, g.state))
    const home = g.state.maps.at!.map
    expect(g.gridView()!.here.uses).toEqual([{ id: 'home.exit', name: '出門', block: null }])
    expect(g.gridMove([4, 4]).status).toBe('applied')
    expect(g.gridView()!.here.uses).toEqual([])
    expect(exitBlock(g.k, g.state)).toBe('要走到大門才能出去。')
    expect(reasonOf(() => exitDraft(g.k, g.state))).toBe('要走到大門才能出去。')
    expect(g.gridMove([5, 0]).status).toBe('applied')
    g.commit(exitDraft(g.k, g.state))
    expect(last(g)).toMatchObject({ kind: 'downtime', action: 'home.exit' })
    expect(g.state.maps.at).toEqual(back)
    expect(g.state.maps.instances[home]).toBeUndefined()
    expect(streetInstances(g)).toHaveLength(1)
    expect(readHome(g.state).inside).toBeNull()
    expect(reasonOf(() => exitDraft(g.k, g.state))).toContain('不在家裡面')
    // 鎖著進不去
    base(g, 'r_unit')
    const h = readHome(g.state)
    h.bases.r_unit!.locked = true
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    expect(reasonOf(() => enterDraft(g.k, g.state))).toBe('門鎖被換掉了，付清欠的房租才開。')
    expect(g.state.maps.at).toEqual(back)
  })

  it('不在住處的設施上進不了門；指定哪一處也要人在那裡', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_loft')
    expect(reasonOf(() => enterDraft(g.k, g.state))).toContain('不在自己的住處')
    stand(g, 'b_hive', 'F1')
    expect(reasonOf(() => enterDraft(g.k, g.state, 'r_loft'))).toContain('不在高樓層的打通戶')
    stand(g, 'b_hive', 'F2')
    g.commit(enterDraft(g.k, g.state)) // 安全屋也進得去
    expect(g.state.maps.instances[g.state.maps.at!.map]!.def).toBe('home_a2')
  })

  it('在家的地圖上走十格：時間沒變、報告沒有 walk 觸發點、不花錢；街區上走同樣的路是花時間的', () => {
    const g = inHome({ explore: true })
    const t0 = toMinutes(g.state.time)
    g.commit(enterDraft(g.k, g.state))
    const t1 = toMinutes(g.state.time)
    expect(t1).toBe(t0)
    let cells = 0
    const reports: Report[] = []
    for (const to of [[5, 6], [1, 6], [1, 1], [8, 1], [8, 6], [5, 6], [5, 0]] as Array<[number, number]>) {
      const here = g.state.maps.at!
      const r = g.gridMove(to)
      expect(r.status).toBe('applied')
      cells += Math.abs(to[0] - here.x) + Math.abs(to[1] - here.y)
      reports.push(...r.reports)
    }
    expect(cells).toBeGreaterThanOrEqual(10)
    expect(toMinutes(g.state.time)).toBe(t1)
    for (const r of reports) {
      expect((r.triggers ?? []).map((t) => t.point)).not.toContain('walk')
      expect(r.changes.some((c) => c.op === 'time' || c.op === 'world.steps' || c.op === 'meter')).toBe(false)
    }
    g.commit(exitDraft(g.k, g.state))
    const t2 = toMinutes(g.state.time)
    expect(g.gridMove([8, 3]).status).toBe('applied')
    expect(toMinutes(g.state.time)).toBeGreaterThan(t2)
  })

  it('探索的監視器與巡邏不作用於家的地圖（監視器在同一個區，走過去警戒不漲）；同樣的版面不是家的地圖就會漲（對照）', () => {
    const g = inHome({ explore: true })
    g.commit(enterDraft(g.k, g.state))
    const homeMap = g.state.maps.at!.map
    for (const to of [[4, 4], [1, 4], [1, 1]] as Array<[number, number]>) {
      const r = g.gridMove(to)
      expect(r.reports.flatMap((x) => x.changes).filter((c) => c.op === 'meter')).toEqual([])
    }
    expect(g.k.grid.enterHooks().length).toBeGreaterThan(0)
    expect(g.state.meters).toBeDefined()
    // 對照：同樣的版面當成別種地圖（有兩個遭遇點）
    const c = make({ explore: true })
    const id = c.enterMap('m_ctrl', { at: 'E1' })
    const r = c.gridMove([1, 4])
    expect(r.reports.flatMap((x) => x.changes).filter((ch: Change) => ch.op === 'meter')).not.toEqual([])
    expect(id).not.toBe(homeMap)
  })
})

// ===================================================================================================================
// 條件
// ===================================================================================================================

describe('條件 at_home、has_home、home_level', () => {
  it('at_home：站在自己住處的設施上與在那一處的地圖裡都成立；沒租的設施不成立', () => {
    const g = make()
    rent(g, 'r_unit')
    expect(test(g, { kind: 'at_home' })).toBe(false)
    stand(g, 'b_hive', 'F2')
    expect(test(g, { kind: 'at_home' })).toBe(false)
    stand(g, 'b_hive', 'F1')
    expect(test(g, { kind: 'at_home' })).toBe(true)
    g.commit(enterDraft(g.k, g.state))
    g.state.location = { district: 'd_rust', block: 'b_yard' } // 地圖裡就算
    expect(test(g, { kind: 'at_home' })).toBe(true)
    g.state.maps.at = null // 離開地圖、位置也不在
    expect(test(g, { kind: 'at_home' })).toBe(false)
  })

  it('level_min 看人所在那一處的等級：一級的家 level_min 2 不成立，升級之後成立', () => {
    const g = make()
    rent(g, 'r_unit')
    stand(g, 'b_hive', 'F1')
    expect(test(g, { kind: 'at_home', level_min: 1 })).toBe(true)
    expect(test(g, { kind: 'at_home', level_min: 2 })).toBe(false)
    expect(test(g, { kind: 'at_home', level_min: 0 })).toBe(true)
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    expect(test(g, { kind: 'at_home', level_min: 2 })).toBe(false) // 施工中還是一級
    goTo(g, 8, 10)
    expect(test(g, { kind: 'at_home', level_min: 2 })).toBe(true)
    expect(test(g, { kind: 'at_home', level_min: 3 })).toBe(false)
    expect(g.k.conditions.validate({ kind: 'at_home', level_min: 4 })).not.toEqual([])
    expect(g.k.conditions.validate({ kind: 'at_home', level_min: 'x' })).not.toEqual([])
    expect(g.k.conditions.validate({ kind: 'at_home', level_min: 3, base: 'main', use: 'workshop' })).toEqual([])
  })

  it('at_home 在安全屋也成立；base: main 只認家；base 寫某一處的 id 只認那一處；use 先收格式、一律不成立', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_loft')
    stand(g, 'b_hive', 'F2') // 安全屋
    expect(test(g, { kind: 'at_home' })).toBe(true)
    expect(test(g, { kind: 'at_home', base: 'main' })).toBe(false)
    expect(test(g, { kind: 'at_home', base: 'r_loft' })).toBe(true)
    expect(test(g, { kind: 'at_home', base: 'r_unit' })).toBe(false)
    expect(test(g, { kind: 'at_home', level_min: 2 })).toBe(true) // 打通戶二級
    expect(test(g, { kind: 'at_home', use: 'workshop' })).toBe(false)
    stand(g, 'b_hive', 'F1')
    expect(test(g, { kind: 'at_home', base: 'main' })).toBe(true)
    expect(test(g, { kind: 'at_home', base: 'main', level_min: 2 })).toBe(false)
  })

  it('has_home、home_level（家的等級）；沒有家時都不成立；每個條件都有 describe', () => {
    const g = make()
    expect(test(g, { kind: 'has_home' })).toBe(false)
    expect(test(g, { kind: 'home_level', min: 0 })).toBe(false)
    rent(g, 'r_cap')
    expect(test(g, { kind: 'has_home' })).toBe(true)
    expect(test(g, { kind: 'home_level', min: 1, max: 1 })).toBe(true)
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(false)
    expect(test(g, { kind: 'home_level', max: 0 })).toBe(false)
    rent(g, 'r_loft') // 安全屋，不算家的等級
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(false)
    g.commit(setMainDraft(g.k, g.state, 'r_loft'))
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(true)
    const none = make() // 還沒有任何住處：四個條件都不成立，explain 回「要什麼」
    const ctx = { state: none.state, stats: none.k.stats, timeRules: none.k.timeRules }
    for (const c of [{ kind: 'has_home' }, { kind: 'at_home', level_min: 2 }, { kind: 'home_level', min: 2 }, { kind: 'home_locked' }]) {
      expect(none.k.conditions.explain(c as never, ctx), c.kind).toEqual(expect.any(String))
    }
  })

  it('在一份複製的狀態上問不會改到它（前後逐位元組相同）；也不改原本的狀態', () => {
    const g = make()
    rent(g, 'r_unit')
    stand(g, 'b_hive', 'F1')
    g.commit(enterDraft(g.k, g.state))
    const before = JSON.stringify(g.state)
    const sim = structuredClone(g.state)
    const simBefore = JSON.stringify(sim)
    for (const c of [{ kind: 'has_home' }, { kind: 'at_home' }, { kind: 'at_home', level_min: 1, base: 'main' }, { kind: 'home_level', min: 1 }, { kind: 'home_locked' }]) test(g, c, sim)
    expect(JSON.stringify(sim)).toBe(simBefore)
    expect(JSON.stringify(g.state)).toBe(before)
  })
})

// ===================================================================================================================
// rest 怎麼問住處
// ===================================================================================================================

describe('睡在家：回復率與 sleep_recover_pct', () => {
  const sleepAt = (g: G, hp: number) => {
    g.state.actors.pc!.hp = hp
    g.state.actors.pc!.conditions.push({ id: 'treated' }) // 不碰重傷限制，剛好看得出回復率
    g.commit(sleepDraft(g.k, g.state))
    return g.state.actors.pc!.hp
  }

  it('二級的家：sleepOptions 的 home 那一項回復率是 home_rates 的二級；一級是一級；零級住處是零級', () => {
    const g = make()
    rent(g, 'r_unit')
    rent(g, 'r_loft')
    rent(g, 'r_cap')
    stand(g, 'b_hive', 'F2')
    expect(sleepOptions(g.k, g.state)[0]).toMatchObject({ id: 'home', name: '高樓層的打通戶', rate: 0.6, current: true })
    stand(g, 'b_hive', 'F1')
    expect(sleepOptions(g.k, g.state)[0]).toMatchObject({ id: 'home', name: '四號塔的單位', rate: 0.55, current: true })
    const z = make({ pack: packOf((c) => { c.residence!.push({ id: 'r_zero', name: '收容所', district: 'd_hive', block: 'b_hive', facility: 'F3', level: 0, rent: 0 }) }) })
    rent(z, 'r_zero')
    stand(z, 'b_hive', 'F3')
    expect(sleepOptions(z.k, z.state)[0]).toMatchObject({ id: 'home', rate: 0.25 })
  })

  it('人不在時：自己的住處列出來但灰掉（用家的等級查回復率）', () => {
    const g = make()
    rent(g, 'r_loft')
    const opts = sleepOptions(g.k, g.state)
    expect(opts.map((o) => o.id)).toEqual(['home', 'wild'])
    expect(opts[0]).toMatchObject({ rate: 0.6, current: false, block: '你不在自己的住處。' })
  })

  it('二級的家睡一覺回 24 點（上限 40 × 0.6）；sleep_recover_pct 用測試的 provider 給 10 時多一成（多回 4 點）', () => {
    const a = make()
    rent(a, 'r_loft')
    stand(a, 'b_hive', 'F2')
    expect(sleepAt(a, 5)).toBe(5 + 24)
    const b = make()
    rent(b, 'r_loft')
    stand(b, 'b_hive', 'F2')
    b.state.flags.pct = 10
    expect(b.k.stats.stat(b.state, 'pc', 'sleep_recover_pct')).toBe(10)
    expect(sleepAt(b, 5)).toBe(5 + 28)
    expect(last(b).triggers!.map((t) => t.point)).toContain('home')
  })

  it('沒有裝 home 的局沒有 home 那一項、其餘照舊（露宿與有床位的設施）', () => {
    const g = make({ home: false, pack: packOf((c) => { delete c.residence }) })
    expect(g.k.conditions.kinds()).not.toContain('at_home')
    expect(sleepOptions(g.k, g.state).map((o) => o.id)).toEqual(['wild'])
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(0)
    g.state.actors.pc!.hp = 10
    g.state.actors.pc!.conditions.push({ id: 'treated' })
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.hp).toBe(14) // 露宿 10%
  })
})

// ===================================================================================================================
// 規則與狀態
// ===================================================================================================================

describe('規則表與狀態', () => {
  it('home_rule 蓋掉內建的預設（買斷週數、押金、安全屋上限）；rest_rule 的舊鍵（deposit_weeks）沒有 home_rule 時照舊有效', () => {
    const g = make({ pack: packOf((c) => { c.home_rule = [{ id: 'default', buy_weeks: 10, safe_max: 1 }] }) })
    expect(buyBlock(g.k, g.state, 'r_unit')).toBeNull()
    g.commit(buyDraft(g.k, g.state, 'r_unit'))
    expect(base(g, 'r_unit').buy_price).toBe(1000)
    rent(g, 'r_loft')
    expect(reasonOf(() => rentDraft(g.k, g.state, 'r_cap'))).toContain('1 處安全屋')
    const legacy = make({ pack: packOf((c) => { c.rest_rule = [{ id: 'default', deposit_weeks: 1 }] }) })
    rent(legacy, 'r_unit')
    expect(base(legacy, 'r_unit').deposit).toBe(100)
    const both = make({ pack: packOf((c) => { c.rest_rule = [{ id: 'default', deposit_weeks: 1 }]; c.home_rule = [{ id: 'default', deposit_weeks: 3 }] }) })
    rent(both, 'r_unit')
    expect(base(both, 'r_unit').deposit).toBe(300)
    expect(() => make({ pack: packOf((c) => { c.home_rule = [{ id: 'default', sell_ratio: 2 }] }) })).toThrow(ContentError)
  })

  it('狀態壞掉時讀成空的，不丟錯；main 指到不存在的就用第一處', () => {
    const g = make()
    rent(g, 'r_unit')
    for (const bad of [null, 'x', 5, [], { bases: 3 }, { bases: { r_unit: 5 } }, { bases: { a: { residence: 5 } } }, { main: 'zz' }]) {
      g.state.ext.home = bad as never
      expect(() => readHome(g.state)).not.toThrow()
      expect(() => homeView(g.k, g.state)).not.toThrow()
      expect(() => test(g, { kind: 'at_home' })).not.toThrow()
      expect(mainBase(g.state)).toBeNull()
    }
    g.state.ext.home = { bases: { r_unit: { residence: 'r_unit', district: 'd_hive', block: 'b_hive' } }, main: 'zz' }
    expect(mainBase(g.state)).toMatchObject({ id: 'r_unit', home: true, level: 0 })
  })

  it('同一份狀態同一個種子：租、升級、改裝、週帳單的結果一樣（決定性）', () => {
    const run = () => {
      const g = make({ money: { cred: 30000, cash: 0 } })
      rent(g, 'r_unit')
      g.commit(addModDraft(g.k, g.state, 'r_unit', 'camera'))
      goTo(g, 5, 10)
      g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
      goTo(g, 14, 7)
      return JSON.stringify([g.state.ext.home, g.state.money, g.state.reports.map((r) => r.action)])
    }
    expect(run()).toBe(run())
  })
})
