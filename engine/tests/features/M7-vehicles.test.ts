// 驗收測試：dev/work/M7-vehicles.md（cpp-feature）。新功能 vehicles：買賣、選車、快速旅行、後車廂、叫進戰鬥當掩體、打爛與付錢修理（暫定，Q29）、改裝、
// 條件 vehicle_owned／has_vehicle、效果 vehicle_grant；summons 的叫車改成問兩個掛點（summons.vehicle、summons.vehicle_end）。
// 規格：dev/work/M7-vehicles.md「新的格式與鍵」「要做的」「驗收條件」與文末「使用者第三批裁決」；DECISIONS 2026-12-04 Q11、M7 第二批第 1、2 條、M7 第三批；
//       ITEMS 14.3、SKILL_TREES 機師「編隊」、COMBAT_SYSTEM 9.2、9.3；dev/adr/0024 D8 與文末「實作補記：M7-gaps-core」（BattleCover.tag、indoorHere）。
// 寫的人：cpp-architect（M7-gaps-core 第 5 項）；M7-vehicles 完成時由 pending 搬到這裡（預期沒改）。
// 跑法：npx vitest run tests/features/M7-vehicles.test.ts
//
// 匯出的名字照 dev/work/M7-vehicles.md 文末「匯出與視圖的形狀」（下面的 VehiclesApi 是同一份）。功能還沒做時整個檔在 beforeAll 就紅（找不到 features/vehicles）。
// 搬進 tests/features 時可以把動態 import 換成一般的 import（路徑相同），型別照 VehiclesApi 對。
//
// 讀法（照這幾條寫的測試；工單的字面沒寫死的地方）：
// - 「帳戶不夠：要 C$N。」（後面接去哪裡換現金，v0.1.6 S4）的 N 照核心的 formatMoney（千分位：C$31,650）。
// - 資料不見的車「不能選」「只能拿、不能放」：工單沒給原因句，這裡只要求擋下（有原因、不是 null）。
// - 浮空車只有室外叫得進來（第三批第 4 條）：室內照核心的 indoorHere（地圖或圖寫 indoor: true；M7-gaps-core 補的）；這裡用一塊版面整份是室內的街區。
// - 沒有編隊的人：車不會自己進戰鬥（第三批第 4 條）；這裡驗「開打時沒有任何一格帶 vehicle: 的 tag」。
// - 叫進來的掩體被打成暴露：測試直接用 run.hurtCover 打那一格（不靠骰子）；打穿的判斷是 summons 在 onEnd 照 BattleCover.tag 找。
// - 戰鬥結束：測試把敵方全部 setOut('down')，playOut 收尾、finishBattle 提交結束的報告；「被打爛了」那一行在這次提交的報告裡找（不限定是哪一個欄位）。
// - 改裝位滿的測試用到第 4 種改裝：假資料有五筆改裝（工單寫「兩筆」是最少）。
// 讀不出來、沒寫成測試的條件：「錢不能放」（背包裡沒有錢這種物品）；「網內或內海叫不到車」（state.location 沒有分現實與網內的欄位，只靠活動的白名單；回報寫一句）；
// 「內海沒有 vehicle.call」照 M3-summons-net 的測試；`npx tsc`、M1 summons、M3、M6-mech-own、M2 transit 照工單最後一條另外跑。

import { beforeAll, describe, expect, it } from 'vitest'
import type { BattleState, BattleUnit, Change, ContentPack, Feature, GameState, ItemStack, Kernel, Report, ReportDraft } from '../../src'
import { ActionBlocked, BattleRun, clone, effectCtx, formatMoney, toMinutes } from '../../src'
import { combatFeature } from '../../src/features/combat'
import type { MechUnit } from '../../src/features/mech'
import { mechFeature, stowBlock } from '../../src/features/mech'
import { summonsFeature } from '../../src/features/summons'
import { arrive, worldFeature } from '../../src/features/world'
import { enemyUnit, makeGame, playOut } from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import { TEST_STATUSES, one, raw } from '../helpers/battle'

type Rec = Record<string, any>
type G = Game

// ---- 功能要匯出的（dev/work/M7-vehicles.md 文末「匯出與視圖的形狀」） ----

interface OwnedVehicle { uid: string; id: string; since: number; cargo: ItemStack[]; mods: string[]; wrecked?: true }
interface VehicleStore { seq: number; active?: string; owned: OwnedVehicle[] }
interface Spec { trip: number; cargo: number; cover: number }
type Block<I> = (k: Kernel, state: GameState, input: I) => string | null
type Draft<I> = (k: Kernel, state: GameState, input: I) => ReportDraft
interface StashInput { uid: string; put?: { item: string; stack?: string; qty: number }; take?: { key: string; qty: number } }
interface ModInput { uid: string; add?: string; remove?: string }
interface VehiclesApi {
  vehiclesFeature: Feature
  DEFAULT_VEHICLE_RULE: Rec
  readVehicles(state: GameState): VehicleStore
  specOf(k: Kernel, owned: OwnedVehicle): Spec
  shopHere(k: Kernel, state: GameState): { id: string; sells?: string[]; mods?: string[] } | null
  repairHere(k: Kernel, state: GameState): string | null
  buyBlock: Block<{ id: string }>; buyDraft: Draft<{ id: string }>
  sellBlock: Block<{ uid: string }>; sellDraft: Draft<{ uid: string }>
  pickBlock: Block<{ uid: string }>; pickDraft: Draft<{ uid: string }>
  repairBlock: Block<{ uid: string }>; repairDraft: Draft<{ uid: string }>
  modBlock: Block<ModInput>; modDraft: Draft<ModInput>
  stashBlock: Block<StashInput>; stashDraft: Draft<StashInput>
  drive(k: Kernel, state: GameState, block: string): ReportDraft[]
  driveBlock(k: Kernel, state: GameState, block: string): string | null
  driveArrival(k: Kernel, state: GameState, block: string): ReportDraft
  driveQuote(k: Kernel, state: GameState, block: string): { minutes: number; block: string; blockName: string; district: string; districtName: string } | null
  driveTargets(k: Kernel, state: GameState): Array<{ district: string; name: string; blocks: Array<{ block: string; name: string; minutes: number; why: string | null }> }>
  vehiclesView(k: Kernel, state: GameState): Rec
  stashView(k: Kernel, state: GameState, uid: string): Array<{ key: string; name: string; qty: number }> | null
}

const VEHICLES = '../../src/features/vehicles'
let V: VehiclesApi
beforeAll(async () => {
  V = (await import(/* @vite-ignore */ VEHICLES)) as unknown as VehiclesApi
})

// ---- 假資料：兩個區、三塊街區（加一塊室內的商場）；玫瑰街上四家設施 ----

/** 每一塊街區同一張版面：F1～F4 在第 1 列，E1、E2 在第 2 列兩端，兩個遭遇點。 */
const sheet = (id: string) => ({
  id, name: '街', size: [14, 4],
  layout: ['##############', '#FFFF........#', 'E.1........2.E', '##############'],
  cells: [
    { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [2, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [3, 1], mark: 'F', name: '三號' }, { id: 'F4', at: [4, 1], mark: 'F', name: '四號' },
    { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
  ],
  spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
})
const STREET = { id: 'm_street', kind: 'street', size: [14, 4], sheets: [sheet('street')] }
/** 地下商場：整份地圖是室內（核心的 SpecialMapEntry.indoor）。 */
const MALL = { id: 'm_mall', kind: 'street', size: [14, 4], indoor: true, sheets: [sheet('mall')] }
const bars = (n: string) => Object.fromEntries(['F1', 'F2', 'F3', 'F4'].map((f, i) => [f, { type: 'fac_bar', name: `${n}酒吧${i + 1}` }]))
const block = (id: string, district: string, name: string, map = 'm_street', facilities: Rec = bars(name)) => ({ id, district, name, kind: 'block', map, exits: {}, facilities })
const ROSE = { F1: { type: 'gas_garage', name: '薔薇驛' }, F2: { type: 'vs_new', name: '新車行' }, F3: { type: 'vs_used', name: '二手車行' }, F4: { type: 'vs_mod', name: '改裝店' } }

const BIKE = { id: 'vh_bike', name: '疾風機車', class: 'motorcycle', brand: 'br_kaze', grade: 1, price: 8_000, trip_min: 20, cargo: 2, cover_hp: 20, seats: 2 }
const SEDAN = { id: 'vh_sedan', name: '銀狐轎車', class: 'car', brand: 'br_fox', grade: 2, price: 31_650, trip_min: 30, cargo: 4, cover_hp: 45, seats: 4, traits: [{ id: 'smuggle' }] }
const SEDAN_USED = { id: 'vh_sedan_used', name: '銀狐轎車（舊款）', class: 'car', brand: 'br_fox', grade: 2, price: 18_000, trip_min: 40, cargo: 3, cover_hp: 35, seats: 4 }
const HOVER = { id: 'vh_hover', name: '浮空車', class: 'hover', brand: 'br_aero', grade: 3, price: 90_000, trip_min: 10, cargo: 3, cover_hp: 60 }
const MODS = [
  { id: 'vm_turbo', name: '渦輪', price: 5_000, effect: { trip_mult: 0.5 }, classes: ['motorcycle', 'car'], desc: '開得快一倍。' },
  { id: 'vm_rack', name: '車頂架', price: 2_040, effect: { cargo_add: 2 } },
  { id: 'vm_armor', name: '防彈板', price: 3_000, effect: { cover_add: 15 } },
  { id: 'vm_trunk', name: '加大後車廂', price: 1_000, effect: { cargo_add: 1, cover_add: 5 } },
  { id: 'vm_lift', name: '升力翼', price: 1_000, effect: { cover_add: 5 }, classes: ['hover'] },
]
const SHOPS = [
  { id: 'vs_new', sells: ['vh_bike', 'vh_sedan', 'vh_hover'] },
  { id: 'vs_used', sells: ['vh_sedan_used'] },
  { id: 'vs_mod', mods: MODS.map((m) => m.id) },
]
const FORMATION = 'sk_pilot_formation'
const RULE = {
  id: 'default', sell_mult: 0.325, sell_round: 10, district_mult: { d_rust: 2 }, no_drive: { motorcycle: [], car: [], hover: ['d_rust'] },
  call_ability: FORMATION, repair_at: ['gas_garage'], repair_mult: 0.15, mod_slots: 3, mod_discounts: [{ when: { kind: 'test_flag' }, mult: 0.8 }],
}
const item = (id: string, name: string) => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free' })

type Content = Record<string, Rec[]>
/** withVehicles 是 false 時拿掉四種載具的內容（功能拿掉時這幾種沒有人登記，載入會失敗）。 */
const content = (patch: (c: Content) => void = () => {}, withVehicles = true): ContentPack => {
  const c: Content = {
    special_map: [clone(STREET), clone(MALL)],
    facility_type: [{ id: 'gas_garage', name: '加油站與修車廠' }, { id: 'vs_new', name: '新車行' }, { id: 'vs_used', name: '二手車行' }, { id: 'vs_mod', name: '改裝店' }, { id: 'fac_bar', name: '酒吧' }],
    district: [
      { id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_a', 'b_b', 'b_in'] },
      { id: 'd_rust', name: '鏽帶', grade: 2, price_mult: 1, blocks: ['b_x'] },
    ],
    block: [block('b_a', 'd_hive', '玫瑰街', 'm_street', ROSE), block('b_b', 'd_hive', '霓虹巷'), block('b_x', 'd_rust', '廢鐵場'), block('b_in', 'd_hive', '地下商場', 'm_mall')],
    item: [item('it_rope', '繩子'), item('it_box', '工具箱'), item('it_can', '罐頭')],
    vehicle: [clone(BIKE), clone(SEDAN), clone(SEDAN_USED), clone(HOVER)],
    vehicle_mod: clone(MODS),
    vehicle_shop: clone(SHOPS),
    vehicle_rule: [clone(RULE)],
    battle_status: clone(TEST_STATUSES) as Rec[],
  }
  if (!withVehicles) for (const kind of ['vehicle', 'vehicle_mod', 'vehicle_shop', 'vehicle_rule']) delete c[kind]
  patch(c)
  return { id: 'vehicles_test', content: c as unknown as ContentPack['content'] }
}

// 機甲（has_vehicle 與「放上車」）：標準機一具
const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
const STD = { id: 'mf_std_1', name: '標準機', grade: 1, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'] }
const MECH_PACK: ContentPack = { id: 'vehicles_mech', content: { mech_weapon: [GUN, BLADE], mech_frame: [STD] } as unknown as ContentPack['content'] }
const mech = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_std_1', grade: 1, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null], aux: [null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
} as MechUnit)

// 替身：條件 ability（學會的技能記在 state.ext.test_learned）、test_flag（改裝折扣的條件；state.ext.test_flag）；
// 開打時先在主角的單位上放好的 ext.summons（PRE；M1 的測試那種寫法），裝在 summons 前面
let PRE: Rec | null = null
const STUBS: Feature = {
  id: 'vh_stubs',
  install(k) {
    k.conditions.register({ kind: 'ability', owner: 'vh_stubs', validate: () => [], test: (c, { state }) => ((state.ext.test_learned as string[] | undefined) ?? []).includes(String(c.id)) })
    k.conditions.register({ kind: 'test_flag', owner: 'vh_stubs', validate: () => [], test: (_c, { state }) => state.ext.test_flag === true })
    k.battle.on('unit.ready', 'vh_stubs', ({ unit }) => { if (PRE && unit.actor === 'pc') unit.ext.summons = clone(PRE) })
  },
}
/** 沒有 world 的時候（第 8 個原因「沒有地圖可以去」）：只登記街區、區、設施的內容種類，不註冊 move。 */
const NO_MOVE_WORLD: Feature = {
  id: 'vh_world_stub',
  install(k) { for (const kind of ['block', 'district', 'facility_type']) k.content.defineKind({ kind, owner: 'vh_world_stub', validate: () => [] }) },
}

const own = (uid: string, id: string, o: Partial<OwnedVehicle> = {}): OwnedVehicle => ({ uid, id, since: 1, cargo: [], mods: [], ...o })
const store = (owned: OwnedVehicle[], active?: string): VehicleStore => ({ seq: owned.length, ...(active ? { active } : {}), owned })
const INV: ItemStack[] = [{ id: 'it_rope', qty: 3 }, { id: 'it_box', qty: 1, data: { uid: 's1', label: '扳手組' } }, { id: 'it_can', qty: 4 }]

interface RigOpts {
  vehicles?: VehicleStore | unknown
  cred?: number
  learned?: string[]
  flag?: boolean
  patch?: (c: Content) => void
  noWorld?: boolean
  noVehicles?: boolean
  mechs?: MechUnit[]
  inventory?: ItemStack[]
  location?: GameState['location']
}
function rig(o: RigOpts = {}): G {
  const features = [STUBS, o.noWorld ? NO_MOVE_WORLD : worldFeature, combatFeature, summonsFeature, mechFeature, ...(o.noVehicles ? [] : [V.vehiclesFeature])]
  const { game } = makeGame({
    features, content: [content(o.patch, !o.noVehicles), MECH_PACK], seed: 7,
    pc: { skills: { piloting: 3, sync: 3, firearms: 2 } } as never,
    patch: {
      time: { day: 3, hour: 10, minute: 0 }, money: { cred: o.cred ?? 200_000, cash: 0 }, inventory: clone(o.inventory ?? INV),
      ...(o.location ? { location: o.location } : {}),
      ext: {
        ...(o.vehicles !== undefined ? { vehicles: clone(o.vehicles) } : {}),
        test_learned: o.learned ?? [FORMATION], ...(o.flag ? { test_flag: true } : {}),
        ...(o.mechs ? { mech: { units: Object.fromEntries(o.mechs.map((m) => [m.id, m])), seq: o.mechs.length } } : {}),
      },
    },
  })
  return game
}

/** 站到一塊街區的一格（走提交，和介面一樣）。 */
const stand = (g: G, b: string, at = 'E1'): void => { g.commit(arrive(g.k, g.state, b, at)) }
const AT = { garage: 'F1', newShop: 'F2', usedShop: 'F3', modShop: 'F4' } as const
const st = (g: G): VehicleStore => V.readVehicles(g.state)
const ownedOf = (g: G, uid: string): OwnedVehicle => st(g).owned.find((x) => x.uid === uid)!
const cred = (g: G): number => g.state.money.cred
const sys = (changes: Change[], action = 'test.step'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const cond = (g: G, c: Rec): boolean => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

type Act = 'buy' | 'sell' | 'pick' | 'repair' | 'mod' | 'stash'
/** 擋下：Block 回這一句、Draft 丟 ActionBlocked。msg 是 true 時只要求有原因。 */
function refuse(g: G, act: Act, input: unknown, msg: string | true): void {
  const api = V as unknown as Record<string, (k: Kernel, s: GameState, i: unknown) => unknown>
  const why = api[`${act}Block`]!(g.k, g.state, input)
  if (msg === true) expect(typeof why === 'string' && (why as string).length > 0, `${act} 應該被擋`).toBe(true)
  else expect(why).toBe(msg)
  expect(() => api[`${act}Draft`]!(g.k, g.state, input)).toThrow(ActionBlocked)
}
function act(g: G, a: Act, input: unknown): Report {
  const api = V as unknown as Record<string, (k: Kernel, s: GameState, i: unknown) => unknown>
  expect(api[`${a}Block`]!(g.k, g.state, input), `${a} 不應該被擋`).toBeNull()
  return g.commit(api[`${a}Draft`]!(g.k, g.state, input) as ReportDraft)[0]!
}
const driveAll = (g: G, b: string): Report[] => V.drive(g.k, g.state, b).flatMap((d) => g.commit(d))

// ---- 戰鬥 ----

/** 開一場提交過的現實戰鬥：我方 allies（預設只有主角），對一個精英；輪到 a1（主角）。 */
function fight(g: G, allies: unknown[] = [{ from: 'actor', id: 'pc' }]): BattleState {
  g.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies, foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } } as never)
  const b = g.state.battle!
  turnTo(g, 'a1')
  return b
}
const turnTo = (g: G, id: string): BattleUnit => { const b = g.state.battle!; b.turn = b.order.indexOf(id); const u = b.units[id]!; u.ap.now = u.ap.max; u.control = 'player'; return u }
const optOf = (g: G, id: string) => g.battleOptions()!.actions.find((a) => a.id === id)
const run = (g: G): BattleRun => new BattleRun(g.k, g.state, g.state.battle!)
/** 敵方全倒、自動收尾、提交結束的報告（battle.end；每一步的報告收成這一份）；回傳這次提交的報告。 */
async function winAndEnd(g: G): Promise<Report[]> {
  const r = run(g)
  for (const u of Object.values(g.state.battle!.units)) if (u.side === 'foe') r.setOut(u, 'down')
  expect(playOut(g).outcome).toBe('win')
  const done = await g.finishBattle()
  expect(done.status).toBe('applied')
  return done.reports
}
const WRECK_LINE = '銀狐轎車被打爛了，修好之前不能開，也叫不來。'

// =====================================================================================================================
// 規則表與數字
// =====================================================================================================================

describe('規則表與算出來的數字（specOf）', () => {
  it('DEFAULT_VEHICLE_RULE 照工單的表', () => {
    expect(V.DEFAULT_VEHICLE_RULE).toMatchObject({
      sell_mult: 0.325, sell_round: 10, district_mult: {}, no_drive: { motorcycle: [], car: [], hover: [] },
      call_ability: FORMATION, repair_at: ['gas_garage'], repair_mult: 0.15, mod_slots: 3, mod_discounts: [],
    })
  })

  it('specOf：trip 乘每個改裝的 trip_mult；cargo、cover 加 cargo_add、cover_add；資料找不到或 classes 不符的改裝不算', () => {
    const g = rig()
    expect(V.specOf(g.k, own('v1', 'vh_sedan'))).toEqual({ trip: 30, cargo: 4, cover: 45 })
    expect(V.specOf(g.k, own('v1', 'vh_sedan', { mods: ['vm_turbo', 'vm_rack', 'vm_armor'] }))).toEqual({ trip: 15, cargo: 6, cover: 60 })
    expect(V.specOf(g.k, own('v1', 'vh_sedan', { mods: ['vm_gone', 'vm_lift'] }))).toEqual({ trip: 30, cargo: 4, cover: 45 })
    expect(V.specOf(g.k, own('v1', 'vh_hover', { mods: ['vm_turbo', 'vm_lift'] }))).toEqual({ trip: 10, cargo: 3, cover: 65 })
  })

  it('內容的格式：class 不在三類、cargo 超過 40 的載具載入失敗；舊欄位 summon_ap 照樣載入，contentWarnings 有一句（含「叫車一律 2 行動點」）', () => {
    expect(() => rig({ patch: (c) => { c.vehicle!.push({ ...BIKE, id: 'vh_boat', class: 'boat' }) } })).toThrow()
    expect(() => rig({ patch: (c) => { c.vehicle!.push({ ...BIKE, id: 'vh_van', cargo: 41 }) } })).toThrow()
    const g = rig({ patch: (c) => { c.vehicle![1]!.summon_ap = 2; c.vehicle![1]!.leg_time_min = 12 } })
    const w = g.contentWarnings().join('\n')
    expect(w).toMatch(/summon_ap/)
    expect(w).toContain('叫車一律 2 行動點')
    expect(w).toMatch(/leg_time_min/)
  })
})

// =====================================================================================================================
// 買、賣、選
// =====================================================================================================================

describe('買（vehicle.buy）', () => {
  it('在賣這一筆的店裡：帳戶照 price 扣，owned 多一台（cargo、mods 空，since 是今天），第一台自動成為 active；同一型號可以買第二台', () => {
    const g = rig()
    stand(g, 'b_a', AT.newShop)
    expect(V.shopHere(g.k, g.state)?.id).toBe('vs_new')
    const c0 = cred(g)
    expect(act(g, 'buy', { id: 'vh_sedan' }).action).toBe('vehicle.buy')
    expect(cred(g)).toBe(c0 - 31_650)
    const s = st(g)
    expect(s.owned).toHaveLength(1)
    expect(s.owned[0]).toMatchObject({ id: 'vh_sedan', cargo: [], mods: [], since: 3 })
    expect(s.owned[0]!.wrecked).toBeUndefined()
    expect(s.owned[0]!.uid).toMatch(/^v\d+$/)
    expect(s.active).toBe(s.owned[0]!.uid)
    act(g, 'buy', { id: 'vh_sedan' })
    const s2 = st(g)
    expect(s2.owned.map((x) => x.id)).toEqual(['vh_sedan', 'vh_sedan'])
    expect(new Set(s2.owned.map((x) => x.uid)).size).toBe(2)
    expect(s2.active).toBe(s.owned[0]!.uid)
    expect(cred(g)).toBe(c0 - 2 * 31_650)
  })

  it('二手車店：另一家店賣另一筆比較便宜的型號，照那一筆的價', () => {
    const g = rig()
    stand(g, 'b_a', AT.usedShop)
    const c0 = cred(g)
    act(g, 'buy', { id: 'vh_sedan_used' })
    expect(cred(g)).toBe(c0 - 18_000)
    expect(st(g).owned[0]!.id).toBe('vh_sedan_used')
  })

  it('不在店裡、這家不賣、錢不夠：各自的原因句', () => {
    const g = rig({ cred: 1_000 })
    stand(g, 'b_b', 'F1')
    refuse(g, 'buy', { id: 'vh_sedan' }, '要在車店。')
    stand(g, 'b_a', AT.garage) // 修車廠不是車店
    refuse(g, 'buy', { id: 'vh_sedan' }, '要在車店。')
    stand(g, 'b_a', AT.usedShop)
    refuse(g, 'buy', { id: 'vh_sedan' }, '這家店不賣銀狐轎車。')
    stand(g, 'b_a', AT.newShop)
    refuse(g, 'buy', { id: 'vh_sedan' }, `帳戶不夠：要 ${formatMoney(31_650)}。現金可以到內海的銀行分行存進帳戶。`)
    expect(st(g).owned).toEqual([])
  })
})

describe('賣（vehicle.sell）', () => {
  it('賣回價 ＝ 買價 × 0.325 捨入到 10（31,650 → 10,290）；賣掉 active 之後 active 清掉；改裝不算錢', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { mods: ['vm_turbo'] }), own('v2', 'vh_bike')], 'v1') })
    stand(g, 'b_a', AT.modShop) // 任何一家車店都收
    const c0 = cred(g)
    expect(act(g, 'sell', { uid: 'v1' }).action).toBe('vehicle.sell')
    expect(cred(g)).toBe(c0 + 10_290)
    expect(st(g).owned.map((x) => x.uid)).toEqual(['v2'])
    expect((g.state.ext.vehicles as Rec).active).toBeUndefined()
  })

  it('打爛的再扣修理費（10,290 − 4,750 ＝ 5,540）；修理費比賣回價高時最少 0', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })]) })
    stand(g, 'b_a', AT.newShop)
    const c0 = cred(g)
    act(g, 'sell', { uid: 'v1' })
    expect(cred(g)).toBe(c0 + 5_540)
    const h = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })]), patch: (c) => { c.vehicle_rule![0]!.repair_mult = 0.5 } })
    stand(h, 'b_a', AT.newShop)
    const h0 = cred(h)
    act(h, 'sell', { uid: 'v1' })
    expect(cred(h)).toBe(h0)
    expect(st(h).owned).toEqual([])
  })

  it('後車廂有東西、不在店裡、資料不見：各自的原因句', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { cargo: [{ id: 'it_rope', qty: 1 }] }), own('v2', 'vh_gone')]) })
    stand(g, 'b_b', 'F1')
    refuse(g, 'sell', { uid: 'v1' }, '要在車店。')
    stand(g, 'b_a', AT.newShop)
    refuse(g, 'sell', { uid: 'v1' }, '後車廂還有東西，先拿出來。')
    refuse(g, 'sell', { uid: 'v2' }, '這台車的資料不見了，賣不掉。')
  })
})

describe('選一台開（vehicle.pick）', () => {
  it('不花時間；打爛的可以選；資料不見的不能選', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan'), own('v2', 'vh_bike', { wrecked: true }), own('v3', 'vh_gone')], 'v1') })
    const t0 = toMinutes(g.state.time)
    act(g, 'pick', { uid: 'v2' })
    expect(st(g).active).toBe('v2')
    expect(toMinutes(g.state.time)).toBe(t0)
    refuse(g, 'pick', { uid: 'v3' }, true)
  })
})

// =====================================================================================================================
// 快速旅行
// =====================================================================================================================

describe('快速旅行（vehicle.drive）', () => {
  it('出發與抵達兩份報告各有一個 vehicle_drive 觸發點；時間照 trip_min；抵達之後人在目的地的街區；不扣錢', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    const t0 = toMinutes(g.state.time)
    const c0 = cred(g)
    const reps = driveAll(g, 'b_b')
    expect(reps.map((r) => r.action)).toEqual(['vehicle.drive', 'vehicle.drive'])
    expect(reps[0]!.outcome.summary).toBe('你開著汽車「銀狐轎車」往霓虹巷。')
    expect(reps[1]!.outcome.summary).toBe('你到了霓虹巷。')
    const m = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    stand(m, 'b_a')
    expect(driveAll(m, 'b_b')[0]!.outcome.summary).toBe('你騎著機車「疾風機車」往霓虹巷。')
    expect(reps[0]!.triggers).toEqual([expect.objectContaining({ point: 'vehicle_drive', where: expect.objectContaining({ phase: 'depart', class: 'car' }) })])
    expect(reps[1]!.triggers).toEqual([expect.objectContaining({ point: 'vehicle_drive', where: expect.objectContaining({ phase: 'arrive', class: 'car', block: 'b_b', district: 'd_hive' }) })])
    expect(toMinutes(g.state.time) - t0).toBe(30)
    expect(g.state.location).toMatchObject({ district: 'd_hive', block: 'b_b' })
    expect(cred(g)).toBe(c0)
  })

  it('driveArrival：出發那一份提交之後，照現在的狀態重做抵達那一份', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    g.commit(V.drive(g.k, g.state, 'b_x')[0]!)
    g.commit(V.driveArrival(g.k, g.state, 'b_x'))
    expect(g.state.location).toMatchObject({ district: 'd_rust', block: 'b_x' })
  })

  it('目的地的區在 district_mult 時乘上去（鏽帶 ×2：60 分）；裝了 trip_mult 0.5 的改裝減半；driveQuote 與 driveTargets 同一個數字', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    expect(V.driveQuote(g.k, g.state, 'b_x')).toMatchObject({ minutes: 60, block: 'b_x', blockName: '廢鐵場', district: 'd_rust', districtName: '鏽帶' })
    const t0 = toMinutes(g.state.time)
    driveAll(g, 'b_x')
    expect(toMinutes(g.state.time) - t0).toBe(60)
    const fast = rig({ vehicles: store([own('v1', 'vh_sedan', { mods: ['vm_turbo'] })], 'v1') })
    stand(fast, 'b_a')
    expect(V.driveQuote(fast.k, fast.state, 'b_b')!.minutes).toBe(15)
    expect(V.driveQuote(fast.k, fast.state, 'b_x')!.minutes).toBe(30)
    const groups = V.driveTargets(fast.k, fast.state)
    const rust = groups.find((d) => d.district === 'd_rust')!
    expect(rust.name).toBe('鏽帶')
    expect(rust.blocks).toEqual([expect.objectContaining({ block: 'b_x', name: '廢鐵場', minutes: 30, why: null })])
    const hive = groups.find((d) => d.district === 'd_hive')!
    expect(hive.blocks.find((b) => b.block === 'b_a')!.why).toBe('你已經在這裡了。')
  })

  it('八個原因照順序，各一條', () => {
    const blockOf = (g: G, b: string) => V.driveBlock(g.k, g.state, b)
    // 1. 存檔規則關掉快速移動（比「沒有車」先）
    const off = rig()
    stand(off, 'b_a')
    off.commit(sys([{ op: 'rules', patch: { fastTravel: false } } as Change], 'test.rules'))
    expect(blockOf(off, 'b_b')).toBe('存檔規則關掉了快速移動，不能開車過去。')
    // 2. 沒有車
    const none = rig()
    stand(none, 'b_a')
    expect(blockOf(none, 'b_b')).toBe('你沒有車。')
    // 3. 開的那一台資料不見了
    const gone = rig({ vehicles: store([own('v1', 'vh_gone')], 'v1') })
    stand(gone, 'b_a')
    expect(blockOf(gone, 'b_b')).toBe('這台車的資料不見了。')
    // 4. 打爛了
    const wreck = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })], 'v1') })
    stand(wreck, 'b_a')
    expect(blockOf(wreck, 'b_b')).toBe('銀狐轎車被打爛了，要先修好。')
    // 5. 沒有這塊街區；6. 已經在這裡
    const ok = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(ok, 'b_a')
    expect(blockOf(ok, 'nowhere')).toBe('沒有 nowhere 這塊街區。')
    expect(blockOf(ok, 'b_a')).toBe('你已經在這裡了。')
    expect(() => V.drive(ok.k, ok.state, 'b_a')).toThrow(ActionBlocked)
    // 7. 目的地的區在 no_drive[class]
    const hover = rig({ vehicles: store([own('v1', 'vh_hover')], 'v1') })
    stand(hover, 'b_a')
    expect(blockOf(hover, 'b_x')).toBe('浮空車到不了鏽帶。')
    expect(blockOf(hover, 'b_b')).toBeNull()
    // 8. 沒有人註冊 move
    const flat = rig({ noWorld: true, vehicles: store([own('v1', 'vh_sedan')], 'v1'), location: { district: 'd_hive', block: 'b_a' } })
    expect(blockOf(flat, 'b_b')).toBe('沒有地圖可以去。')
  })

  it('戰鬥中提交 vehicle.drive 被活動的白名單擋下', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    fight(g)
    expect(() => { for (const d of V.drive(g.k, g.state, 'b_b')) g.commit(d) }).toThrow(ActionBlocked)
    expect(g.state.location.block).toBe('b_a')
  })
})

// =====================================================================================================================
// 後車廂
// =====================================================================================================================

describe('後車廂（vehicle.stash）', () => {
  it('放進去、拿出來，背包與後車廂的數量對得上；有實例資料的那一疊整疊原樣搬；報告 kind system', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    const r = act(g, 'stash', { uid: 'v1', put: { item: 'it_rope', qty: 2 } })
    expect(r).toMatchObject({ kind: 'system', action: 'vehicle.stash' })
    expect(g.state.inventory.find((s) => s.id === 'it_rope')!.qty).toBe(1)
    expect(V.stashView(g.k, g.state, 'v1')).toEqual([{ key: 'it_rope', name: '繩子', qty: 2 }])
    act(g, 'stash', { uid: 'v1', put: { item: 'it_box', stack: 's1', qty: 1 } })
    expect(g.state.inventory.some((s) => s.id === 'it_box')).toBe(false)
    expect(ownedOf(g, 'v1').cargo.find((s) => s.id === 'it_box')).toEqual({ id: 'it_box', qty: 1, data: { uid: 's1', label: '扳手組' } })
    const boxKey = V.stashView(g.k, g.state, 'v1')!.find((x) => x.name === '工具箱')!.key
    act(g, 'stash', { uid: 'v1', take: { key: boxKey, qty: 1 } })
    expect(g.state.inventory.find((s) => s.id === 'it_box')).toEqual({ id: 'it_box', qty: 1, data: { uid: 's1', label: '扳手組' } })
    act(g, 'stash', { uid: 'v1', take: { key: 'it_rope', qty: 2 } })
    expect(g.state.inventory.find((s) => s.id === 'it_rope')!.qty).toBe(3)
    expect(ownedOf(g, 'v1').cargo).toEqual([])
  })

  it('種數到上限時再放新的一種被擋（機車 2 種）；同一種加數量不受限；數量不夠照實際有的放；裝了 cargo_add 的上限照加', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    act(g, 'stash', { uid: 'v1', put: { item: 'it_rope', qty: 1 } })
    act(g, 'stash', { uid: 'v1', put: { item: 'it_can', qty: 1 } })
    refuse(g, 'stash', { uid: 'v1', put: { item: 'it_box', stack: 's1', qty: 1 } }, '後車廂滿了（2／2 種）。')
    act(g, 'stash', { uid: 'v1', put: { item: 'it_rope', qty: 99 } })
    expect(V.stashView(g.k, g.state, 'v1')!.find((x) => x.key === 'it_rope')!.qty).toBe(3)
    expect(g.state.inventory.some((s) => s.id === 'it_rope')).toBe(false)
    const rack = rig({ vehicles: store([own('v1', 'vh_bike', { mods: ['vm_rack'] })], 'v1') })
    for (const put of [{ item: 'it_rope', qty: 1 }, { item: 'it_can', qty: 1 }, { item: 'it_box', stack: 's1', qty: 1 }]) act(rack, 'stash', { uid: 'v1', put })
    expect(V.stashView(rack.k, rack.state, 'v1')).toHaveLength(3)
  })

  it('資料不見的車：能拿、不能放；打爛的車：能放能拿', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_gone', { cargo: [{ id: 'it_rope', qty: 2 }] }), own('v2', 'vh_sedan', { wrecked: true })]) })
    refuse(g, 'stash', { uid: 'v1', put: { item: 'it_can', qty: 1 } }, true)
    act(g, 'stash', { uid: 'v1', take: { key: 'it_rope', qty: 2 } })
    expect(g.state.inventory.find((s) => s.id === 'it_rope')!.qty).toBe(5)
    act(g, 'stash', { uid: 'v2', put: { item: 'it_can', qty: 2 } })
    act(g, 'stash', { uid: 'v2', take: { key: 'it_can', qty: 1 } })
    expect(V.stashView(g.k, g.state, 'v2')).toEqual([{ key: 'it_can', name: '罐頭', qty: 1 }])
  })
})

// =====================================================================================================================
// 叫進戰鬥
// =====================================================================================================================

describe('叫進戰鬥（summons 的 vehicle.call 問 summons.vehicle）', () => {
  it('主角學會編隊、有車：vehicle.call 出現，花 2 行動點；叫進來那一格是掩體，耐久 ＝ cover_hp ＋ cover_add，max 是 [0, 耐久]，tag 是 vehicle:a1', () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { mods: ['vm_armor'] })], 'v1') })
    stand(g, 'b_a')
    const b = fight(g)
    // 開打時沒有任何一格自己變成車的掩體（第三批第 4 條：只有主動叫才進場）
    expect([...b.cover.ally, ...b.cover.foe].some((c) => typeof c.tag === 'string' && c.tag.startsWith('vehicle:'))).toBe(false)
    expect((b.units.a1!.ext.summons as Rec).vehicle).toEqual({ name: '銀狐轎車', hp: [0, 60], ref: 'v1' })
    const o = optOf(g, 'vehicle.call')!
    expect(o.cost.ap).toBe(2)
    expect(g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } }).status).toBe('applied')
    expect(g.state.battle!.cover.ally[0]).toMatchObject({ level: 2, hp: 60, max: [0, 60], tag: 'vehicle:a1' })
  })

  it('沒學會編隊、沒車、車打爛了、資料不見、夥伴：vehicle.call 不出現', () => {
    PRE = null
    const cases: RigOpts[] = [
      { learned: [], vehicles: store([own('v1', 'vh_sedan')], 'v1') },
      {},
      { vehicles: store([own('v1', 'vh_sedan', { wrecked: true })], 'v1') },
      { vehicles: store([own('v1', 'vh_gone')], 'v1') },
    ]
    for (const o of cases) {
      const g = rig(o)
      stand(g, 'b_a')
      fight(g)
      expect(optOf(g, 'vehicle.call'), JSON.stringify(o)).toBeUndefined()
    }
    // 夥伴（不是主角）：車是主角的，夥伴的單位不回答
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    g.state.actors.joe = { ...clone(g.state.actors.pc!), id: 'joe', name: '喬', role: 'companion' } as never
    stand(g, 'b_a')
    fight(g, [{ from: 'actor', id: 'joe' }, { from: 'actor', id: 'pc' }])
    turnTo(g, 'a1')
    expect(g.state.battle!.units.a1!.actor).toBe('joe')
    expect(optOf(g, 'vehicle.call')).toBeUndefined()
    expect((g.state.battle!.units.a1!.ext.summons as Rec | undefined)?.vehicle).toBeUndefined()
  })

  it('浮空車只有室外叫得進來：站在室內的地圖（indoor）上開打時不出現；室外照常', () => {
    PRE = null
    const inside = rig({ vehicles: store([own('v1', 'vh_hover')], 'v1') })
    stand(inside, 'b_in')
    fight(inside)
    expect(optOf(inside, 'vehicle.call')).toBeUndefined()
    const outside = rig({ vehicles: store([own('v1', 'vh_hover')], 'v1') })
    stand(outside, 'b_a')
    fight(outside)
    expect(optOf(outside, 'vehicle.call')).toBeDefined()
    // 轎車在室內照樣叫得來
    const car = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(car, 'b_in')
    fight(car)
    expect(optOf(car, 'vehicle.call')).toBeDefined()
  })

  it('掩體被打穿：直接變成暴露（不經過半掩體），tag 清掉', () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    fight(g)
    expect(g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } }).status).toBe('applied')
    expect(g.state.battle!.cover.ally[0]).toMatchObject({ level: 2, hp: 45 })
    run(g).hurtCover('ally', 1, 45)
    const c = g.state.battle!.cover.ally[0]!
    expect(c.level).toBe(0)
    expect(c.tag).toBeUndefined()
  })

  it('戰鬥結束：掩體被打成暴露的那一場，結束的報告有「被打爛了」那一行，存檔的那一台 wrecked: true；沒被打穿的那一場沒有這一行、沒有變更', async () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    fight(g)
    g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })
    run(g).hurtCover('ally', 1, 999)
    const reps = await winAndEnd(g)
    expect(JSON.stringify(reps)).toContain(WRECK_LINE)
    expect(reps.flatMap((r) => r.changes)).toContainEqual(expect.objectContaining({ op: 'vehicle.wreck', uid: 'v1' }))
    expect(ownedOf(g, 'v1').wrecked).toBe(true)
    // 打爛之後：開不了、叫不來、has_vehicle 不成立
    expect(V.driveBlock(g.k, g.state, 'b_b')).toBe('銀狐轎車被打爛了，要先修好。')
    expect(cond(g, { kind: 'has_vehicle' })).toBe(false)

    const h = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(h, 'b_a')
    fight(h)
    h.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })
    run(h).hurtCover('ally', 1, 10)
    const ok = await winAndEnd(h)
    expect(JSON.stringify(ok)).not.toContain('被打爛了')
    expect(ok.flatMap((r) => r.changes).some((c) => c.op === 'vehicle.wreck')).toBe(false)
    expect(ownedOf(h, 'v1').wrecked).toBeUndefined()
  })

  it('後排連同掩體往前補位之後判斷照樣對：掩體跟著格子移動、tag 跟著走；沒打穿就沒打爛', async () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    fight(g, [{ from: 'actor', id: 'pc' }, raw(one({ weapon: 'rifle' }, 2))])
    expect(g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 2 } }).status).toBe('applied')
    const r = run(g)
    r.setOut(g.state.battle!.units.a1!, 'down')
    r.compact('ally')
    expect(g.state.battle!.cover.ally[0]).toMatchObject({ level: 2, tag: 'vehicle:a1' })
    const reps = await winAndEnd(g)
    expect(JSON.stringify(reps)).not.toContain('被打爛了')
    expect(ownedOf(g, 'v1').wrecked).toBeUndefined()
  })

  it('單位上已經有 ext.summons.vehicle 時照舊用它、不問掛點；只有 drones 的，問掛點補上 vehicle，drones 不被蓋掉', () => {
    const drones = [{ kind: 'attack', grade: 1 }]
    PRE = { vehicle: { name: '小貨車', hp: [30, 60] }, drones }
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a')
    const b = fight(g)
    expect(b.units.a1!.ext.summons).toEqual({ vehicle: { name: '小貨車', hp: [30, 60] }, drones })
    PRE = { drones }
    const h = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(h, 'b_a')
    const hb = fight(h)
    expect(hb.units.a1!.ext.summons).toEqual({ drones, vehicle: { name: '銀狐轎車', hp: [0, 45], ref: 'v1' } })
    PRE = null
  })

  it('機甲放在打爛的車上啟動不了（叫不來車：「機甲在車上，要先叫車。」）；修好之後叫了車就啟動得了', () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })], 'v1'), mechs: [mech({ where: 'vehicle' })] })
    stand(g, 'b_a')
    fight(g)
    expect(optOf(g, 'vehicle.call')).toBeUndefined()
    expect(optOf(g, 'mech.activate')!.blocks).toContain('機甲在車上，要先叫車。')
    const h = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1'), mechs: [mech({ where: 'vehicle' })] })
    stand(h, 'b_a')
    fight(h)
    h.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })
    turnTo(h, 'a1')
    expect(optOf(h, 'mech.activate')!.blocks).not.toContain('機甲在車上，要先叫車。')
  })

  it('拿掉 vehicles 這個功能：其餘照常；vehicle.call 照舊只看單位上的 ext.summons.vehicle（hp 的第一個數可以是 0：打穿直接暴露）', () => {
    PRE = null
    const g = rig({ noVehicles: true })
    stand(g, 'b_a')
    const b = fight(g, [{ from: 'actor', id: 'pc' }, raw(one({ weapon: 'rifle', ext: { summons: { vehicle: { name: '小貨車', hp: [0, 50] } } } }, 2))])
    expect(optOf(g, 'vehicle.call')).toBeUndefined()
    const other = Object.values(b.units).find((u) => u.side === 'ally' && !u.actor)!
    turnTo(g, other.id)
    expect(g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } }).status).toBe('applied')
    expect(g.state.battle!.cover.ally[0]).toMatchObject({ level: 2, hp: 50, max: [0, 50], tag: `vehicle:${other.id}` })
  })
})

// =====================================================================================================================
// 修理與改裝
// =====================================================================================================================

describe('修理（vehicle.repair；暫定）', () => {
  it('在修車廠付 price × 0.15（捨入到 10：4,750）之後 wrecked 拿掉、又開得了、has_vehicle 成立；不花時間；摘要「<車名>修好了。」', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })], 'v1') })
    stand(g, 'b_a', AT.garage)
    expect(V.repairHere(g.k, g.state)).toBe('gas_garage')
    const c0 = cred(g)
    const t0 = toMinutes(g.state.time)
    const r = act(g, 'repair', { uid: 'v1' })
    expect(r).toMatchObject({ action: 'vehicle.repair', outcome: { summary: '銀狐轎車修好了。' } })
    expect(cred(g)).toBe(c0 - 4_750)
    expect(toMinutes(g.state.time)).toBe(t0)
    expect(ownedOf(g, 'v1').wrecked).toBeUndefined()
    expect(V.driveBlock(g.k, g.state, 'b_b')).toBeNull()
    expect(cond(g, { kind: 'has_vehicle' })).toBe(true)
  })

  it('不在修車廠、沒壞、錢不夠、資料不見：各自的原因句', () => {
    const g = rig({ cred: 100, vehicles: store([own('v1', 'vh_sedan', { wrecked: true }), own('v2', 'vh_bike'), own('v3', 'vh_gone', { wrecked: true })], 'v1') })
    stand(g, 'b_a', AT.newShop)
    expect(V.repairHere(g.k, g.state)).toBeNull()
    refuse(g, 'repair', { uid: 'v1' }, '要在修車廠。')
    stand(g, 'b_a', AT.garage)
    refuse(g, 'repair', { uid: 'v2' }, '疾風機車沒有壞。')
    refuse(g, 'repair', { uid: 'v1' }, `帳戶不夠：要 ${formatMoney(4_750)}。現金可以到內海的銀行分行存進帳戶。`)
    refuse(g, 'repair', { uid: 'v3' }, '這台車的資料不見了。')
  })
})

describe('改裝（vehicle.mod；暫定）', () => {
  it('在做這種改裝的店裡裝上：扣錢，mods 多一個，specOf 的三個數字照加；第 4 個被擋（改裝位滿了）', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(g, 'b_a', AT.modShop)
    const c0 = cred(g)
    expect(act(g, 'mod', { uid: 'v1', add: 'vm_turbo' }).action).toBe('vehicle.mod')
    expect(cred(g)).toBe(c0 - 5_000)
    act(g, 'mod', { uid: 'v1', add: 'vm_rack' })
    act(g, 'mod', { uid: 'v1', add: 'vm_armor' })
    expect(ownedOf(g, 'v1').mods).toEqual(['vm_turbo', 'vm_rack', 'vm_armor'])
    expect(cred(g)).toBe(c0 - 5_000 - 2_040 - 3_000)
    expect(V.specOf(g.k, ownedOf(g, 'v1'))).toEqual({ trip: 15, cargo: 6, cover: 60 })
    refuse(g, 'mod', { uid: 'v1', add: 'vm_trunk' }, '改裝位滿了（3／3）。')
  })

  it('五類原因：不在店裡／這家不做、資料不見／打爛、裝不上／已經裝了、滿了（上一條）、錢不夠', () => {
    const g = rig({ cred: 100, vehicles: store([own('v1', 'vh_sedan', { mods: ['vm_rack'] }), own('v2', 'vh_gone'), own('v3', 'vh_bike', { wrecked: true })], 'v1') })
    stand(g, 'b_b', 'F1')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_turbo' }, '要在車店。')
    stand(g, 'b_a', AT.newShop)
    refuse(g, 'mod', { uid: 'v1', add: 'vm_turbo' }, '這家店不做渦輪。')
    stand(g, 'b_a', AT.modShop)
    refuse(g, 'mod', { uid: 'v2', add: 'vm_turbo' }, '這台車的資料不見了。')
    refuse(g, 'mod', { uid: 'v3', add: 'vm_turbo' }, '疾風機車被打爛了，要先修好。')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_lift' }, '升力翼裝不上銀狐轎車。')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_rack' }, '已經裝了車頂架。')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_turbo' }, `帳戶不夠：要 ${formatMoney(5_000)}。現金可以到內海的銀行分行存進帳戶。`)
  })

  it('mod_discounts 的條件成立時照 mult 打折（2,040 × 0.8 ＝ 1,632 → 1,630）；不成立時原價；視圖的價與有沒有打折一致', () => {
    const on = rig({ flag: true, vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(on, 'b_a', AT.modShop)
    const rackOn = (V.vehiclesView(on.k, on.state).shop.mods as Rec[]).find((m) => m.id === 'vm_rack')!
    expect(rackOn).toMatchObject({ price: 1_630, discounted: true })
    const c0 = cred(on)
    act(on, 'mod', { uid: 'v1', add: 'vm_rack' })
    expect(cred(on)).toBe(c0 - 1_630)
    const off = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    stand(off, 'b_a', AT.modShop)
    expect((V.vehiclesView(off.k, off.state).shop.mods as Rec[]).find((m) => m.id === 'vm_rack')).toMatchObject({ price: 2_040, discounted: false })
  })

  it('拆：在任何一家車店、免費不退錢；拆掉 cargo_add 會放不下時被擋；資料找不到的改裝拆得掉；打爛的車也拆得了', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike', { mods: ['vm_rack', 'vm_gone'], cargo: [{ id: 'it_rope', qty: 1 }, { id: 'it_can', qty: 1 }, { id: 'it_box', qty: 1 }] }), own('v2', 'vh_sedan', { wrecked: true, mods: ['vm_armor'] })], 'v1') })
    stand(g, 'b_b', 'F1')
    refuse(g, 'mod', { uid: 'v1', remove: 'vm_gone' }, '要在車店。')
    stand(g, 'b_a', AT.newShop)
    const c0 = cred(g)
    refuse(g, 'mod', { uid: 'v1', remove: 'vm_rack' }, '後車廂放不下，先拿幾種出來。')
    act(g, 'mod', { uid: 'v1', remove: 'vm_gone' })
    expect(ownedOf(g, 'v1').mods).toEqual(['vm_rack'])
    act(g, 'mod', { uid: 'v2', remove: 'vm_armor' })
    expect(ownedOf(g, 'v2').mods).toEqual([])
    expect(cred(g)).toBe(c0)
  })
})

// =====================================================================================================================
// 條件、效果、視圖、讀檔
// =====================================================================================================================

describe('條件 vehicle_owned、has_vehicle；效果 vehicle_grant', () => {
  it('vehicle_owned：沒車不成立；有車成立（打爛的也算）；class 不符不成立；資料不見的車不算', () => {
    expect(cond(rig(), { kind: 'vehicle_owned' })).toBe(false)
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { wrecked: true })]) })
    expect(cond(g, { kind: 'vehicle_owned' })).toBe(true)
    expect(cond(g, { kind: 'vehicle_owned', class: 'car' })).toBe(true)
    expect(cond(g, { kind: 'vehicle_owned', class: 'motorcycle' })).toBe(false)
    expect(cond(rig({ vehicles: store([own('v1', 'vh_gone')]) }), { kind: 'vehicle_owned' })).toBe(false)
  })

  it('has_vehicle：開轎車（沒寫 mech_carry）與浮空車成立；開機車不成立；打爛、資料不見不成立；mech 的「放上車」跟著出現與消失', () => {
    const case_ = (owned: OwnedVehicle) => rig({ vehicles: store([owned], owned.uid), mechs: [mech()] })
    const sedan = case_(own('v1', 'vh_sedan'))
    expect(cond(sedan, { kind: 'has_vehicle' })).toBe(true)
    expect(stowBlock(sedan.k, sedan.state, 'm1')).toBeNull()
    expect(cond(case_(own('v1', 'vh_hover')), { kind: 'has_vehicle' })).toBe(true)
    const bike = case_(own('v1', 'vh_bike'))
    expect(cond(bike, { kind: 'has_vehicle' })).toBe(false)
    expect(stowBlock(bike.k, bike.state, 'm1')).toBe('沒有載具可以放。')
    expect(cond(case_(own('v1', 'vh_sedan', { wrecked: true })), { kind: 'has_vehicle' })).toBe(false)
    expect(cond(case_(own('v1', 'vh_gone')), { kind: 'has_vehicle' })).toBe(false)
    // mech_carry 明寫 false 的轎車不成立
    const noCarry = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1'), patch: (c) => { c.vehicle![1]!.mech_carry = false } })
    expect(cond(noCarry, { kind: 'has_vehicle' })).toBe(false)
  })

  it('vehicle_grant：事件給一台車，owned 多一台（mods 空、沒打爛）；同一型號已經有一台時照樣給', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1') })
    const r = g.k.effects.resolve([{ kind: 'vehicle_grant', id: 'vh_sedan' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    g.commit(sys(r.changes, 'test.grant'))
    const s = st(g)
    expect(s.owned.map((x) => x.id)).toEqual(['vh_sedan', 'vh_sedan'])
    expect(s.owned[1]).toMatchObject({ mods: [], cargo: [] })
    expect(s.owned[1]!.wrecked).toBeUndefined()
    expect(s.owned[1]!.uid).not.toBe('v1')
  })
})

describe('視圖（vehiclesView、stashView）', () => {
  it('owned 每一台：算出來的 trip、cargo 用量與上限、cover、mech_carry、資料不見、wrecked、修理費、mods、賣回價與原因、能不能再裝；shop 不在店裡是 null', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan', { mods: ['vm_turbo', 'vm_gone'], cargo: [{ id: 'it_rope', qty: 2 }] }), own('v2', 'vh_gone'), own('v3', 'vh_bike', { wrecked: true })], 'v1') })
    stand(g, 'b_b', 'F1')
    const v = V.vehiclesView(g.k, g.state)
    expect(v.shop).toBeNull()
    expect(v.active).toBe('v1')
    const [a, b, c] = v.owned as Rec[]
    expect(a).toMatchObject({ uid: 'v1', name: '銀狐轎車', class: 'car', grade: 2, trip: 15, cargo: { used: 1, max: 4 }, cover: 45, mech_carry: true, missing: false, wrecked: false, canMod: true })
    expect(a!.mods).toEqual([{ id: 'vm_turbo', name: '渦輪', missing: false }, { id: 'vm_gone', name: 'vm_gone', missing: true }])
    expect(a!.sell).toEqual({ price: 10_290, why: '要在車店。' })
    expect(a!.repair).toMatchObject({ price: 4_750 })
    expect(b).toMatchObject({ uid: 'v2', missing: true })
    expect(c).toMatchObject({ uid: 'v3', wrecked: true, mech_carry: false, sell: { price: 2_600 - 1_200 } })
    expect(V.stashView(g.k, g.state, 'v1')).toEqual([{ key: 'it_rope', name: '繩子', qty: 2 }])
    expect(V.stashView(g.k, g.state, 'nope')).toBeNull()
  })

  it('shop：站在車店時列這家賣的車（含買的灰掉原因）與裝的改裝', () => {
    const g = rig({ cred: 10_000 })
    stand(g, 'b_a', AT.newShop)
    const shop = V.vehiclesView(g.k, g.state).shop
    expect(shop.id).toBe('vs_new')
    const rows = shop.vehicles as Rec[]
    expect(rows.map((r) => r.id)).toEqual(['vh_bike', 'vh_sedan', 'vh_hover'])
    expect(rows[0]).toMatchObject({ name: '疾風機車', class: 'motorcycle', price: 8_000, trip_min: 20, cargo: 2, cover_hp: 20, mech_carry: false, seats: 2, why: null })
    expect(rows[1]).toMatchObject({ mech_carry: true, traits: [{ id: 'smuggle' }], why: `帳戶不夠：要 ${formatMoney(31_650)}。現金可以到內海的銀行分行存進帳戶。` })
    expect(shop.mods).toEqual([])
  })
})

describe('讀檔：壞掉的 ext.vehicles 讀得進來並被夾值', () => {
  it('不是物件、owned 不是陣列：當成沒有車，視圖不崩', () => {
    for (const bad of ['garbage', 7, null, { owned: 'x' }, { seq: 'x', owned: [5, null, 'v'] }]) {
      const g = rig({ vehicles: bad })
      expect(st(g).owned).toEqual([])
      expect(() => V.vehiclesView(g.k, g.state)).not.toThrow()
      expect(V.driveBlock(g.k, g.state, 'b_b')).toBe('你沒有車。')
    }
  })

  it('cargo 有壞的疊、mods 重複或超過 3 個、wrecked 是 yes：夾值', () => {
    const g = rig({
      vehicles: {
        seq: 1, active: 'v1',
        owned: [{ uid: 'v1', id: 'vh_sedan', since: 1, cargo: [{ id: 'it_rope', qty: 2 }, { id: 5 }, { qty: 'x' }, null], mods: ['vm_turbo', 'vm_turbo', 'vm_rack', 'vm_armor', 'vm_trunk'], wrecked: 'yes' }],
      },
    })
    const o = st(g).owned[0]!
    expect(o.cargo).toEqual([{ id: 'it_rope', qty: 2 }])
    expect(o.mods).toEqual(['vm_turbo', 'vm_rack', 'vm_armor'])
    expect('wrecked' in o).toBe(false)
    const h = rig({ vehicles: { seq: 1, owned: [{ uid: 'v1', id: 'vh_sedan', since: 1, cargo: [], mods: 'vm_turbo' }] } })
    expect(st(h).owned[0]!.mods).toEqual([])
  })

  it('id 不見的車：不會崩，不能開、不能賣、叫不來，後車廂能拿', () => {
    PRE = null
    const g = rig({ vehicles: store([own('v1', 'vh_gone', { cargo: [{ id: 'it_can', qty: 1 }] })], 'v1') })
    stand(g, 'b_a', AT.newShop)
    expect(V.driveBlock(g.k, g.state, 'b_b')).toBe('這台車的資料不見了。')
    refuse(g, 'sell', { uid: 'v1' }, '這台車的資料不見了，賣不掉。')
    act(g, 'stash', { uid: 'v1', take: { key: 'it_can', qty: 1 } })
    expect(g.state.inventory.find((s) => s.id === 'it_can')!.qty).toBe(5)
    fight(g)
    expect(optOf(g, 'vehicle.call')).toBeUndefined()
  })
})
