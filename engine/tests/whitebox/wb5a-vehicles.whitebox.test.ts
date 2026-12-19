// 白箱第 5a 批（W5a-9～W5a-15）：features/vehicles 沒走到的分支（活動擋住每一種車的動作、查不到的車與改裝、後車廂放拿的格式、讀存檔時 ext.vehicles 壞掉的部分、
// 抵達做不成、變更與條件與效果的格式、型號與改裝與車店的格式）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：dev/work/M7-vehicles.md「新的格式與鍵」「要做的」第 3～12 項；DECISIONS 2026-12-04 Q11、M7 第二批第 1、2 條、M7 第三批（Q29 修理暫定）；ITEMS 14.3。
// 內容一律是測試自帶的假資料（照 tests/features/M7-vehicles.test.ts 的最小一組）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, ItemStack, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, clone, effectCtx } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { mechFeature } from '../../src/features/mech'
import { summonsFeature } from '../../src/features/summons'
import type { OwnedVehicle, VehicleStore } from '../../src/features/vehicles'
import * as V from '../../src/features/vehicles'
import { modProblems, readVehicles, ruleOf, ruleProblems, shopProblems, vehicleProblems } from '../../src/features/vehicles/model'
import { kindKey } from '../../src/features/vehicles/stash'
import { arrive, worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, any>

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
const bars = (n: string) => Object.fromEntries(['F1', 'F2', 'F3', 'F4'].map((f, i) => [f, { type: 'fac_bar', name: `${n}酒吧${i + 1}` }]))
const block = (id: string, district: string, name: string, facilities: Rec = bars(name)) => ({ id, district, name, kind: 'block', map: 'm_street', exits: {}, facilities })
const ROSE = { F1: { type: 'gas_garage', name: '薔薇驛' }, F2: { type: 'vs_new', name: '新車行' }, F3: { type: 'fac_bar', name: '酒吧' }, F4: { type: 'vs_mod', name: '改裝店' } }

const BIKE = { id: 'vh_bike', name: '疾風機車', class: 'motorcycle', brand: 'br_kaze', grade: 1, price: 8_000, trip_min: 20, cargo: 2, cover_hp: 20, seats: 2 }
const SEDAN = { id: 'vh_sedan', name: '銀狐轎車', class: 'car', brand: 'br_fox', grade: 2, price: 31_650, trip_min: 30, cargo: 1, cover_hp: 45, seats: 4 }
const MODS = [
  { id: 'vm_turbo', name: '渦輪', price: 5_000, effect: { trip_mult: 0.5 }, classes: ['motorcycle', 'car'] },
  { id: 'vm_rack', name: '車頂架', price: 2_040, effect: { cargo_add: 2 } },
]
const RULE = { id: 'default', sell_mult: 0.325, sell_round: 10, district_mult: { d_rust: 2 }, no_drive: { motorcycle: [], car: [], hover: [] }, repair_at: ['gas_garage'], repair_mult: 0.15, mod_slots: 3, mod_discounts: [] }
const item = (id: string, name: string) => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free' })

const content = (): ContentPack => ({
  id: 'wb5a_vehicles',
  content: {
    special_map: [clone(STREET)],
    facility_type: [{ id: 'gas_garage', name: '修車廠' }, { id: 'vs_new', name: '新車行' }, { id: 'vs_mod', name: '改裝店' }, { id: 'fac_bar', name: '酒吧' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_a', 'b_b'] }, { id: 'd_rust', name: '鏽帶', grade: 2, price_mult: 1, blocks: ['b_x'] }],
    block: [block('b_a', 'd_hive', '玫瑰街', ROSE), block('b_b', 'd_hive', '霓虹巷'), block('b_x', 'd_rust', '廢鐵場')],
    item: [item('it_rope', '繩子'), item('it_box', '工具箱')],
    vehicle: [clone(BIKE), clone(SEDAN)],
    vehicle_mod: clone(MODS),
    vehicle_shop: [{ id: 'vs_new', sells: ['vh_bike', 'vh_sedan'] }, { id: 'vs_mod', mods: ['vm_turbo', 'vm_rack'] }],
    vehicle_rule: [clone(RULE)],
    battle_status: clone(TEST_STATUSES) as Rec[],
  } as unknown as ContentPack['content'],
})

/** 替身活動：ext.test_busy 是 true 時進行中（像副本；不放行 commit:vehicle.）。 */
const BUSY: Feature = {
  id: 'wb5a_busy',
  install(k) {
    k.activity.define({ kind: 'test_busy', owner: 'wb5a_busy', order: 90, active: (s) => (s.ext.test_busy === true ? { id: 'b1', label: '副本' } : null), allow: ['commit:test.'], reason: () => '副本進行中，先把它做完。' })
  },
}
const own = (uid: string, id: string, o: Partial<OwnedVehicle> = {}): OwnedVehicle => ({ uid, id, since: 1, cargo: [], mods: [], ...o })
const store = (owned: OwnedVehicle[], active?: string): VehicleStore => ({ seq: owned.length, ...(active ? { active } : {}), owned })
const INV: ItemStack[] = [{ id: 'it_rope', qty: 3 }, { id: 'it_box', qty: 1, data: { label: '沒編號的工具箱' } }]

function rig(o: { vehicles?: unknown; inventory?: ItemStack[]; busy?: boolean } = {}): Game {
  const { game } = makeGame({
    features: [BUSY, worldFeature, combatFeature, summonsFeature, mechFeature, V.vehiclesFeature], content: [content()], seed: 7,
    patch: {
      time: { day: 3, hour: 10, minute: 0 }, money: { cred: 200_000, cash: 0 }, inventory: clone(o.inventory ?? INV),
      ext: { ...(o.vehicles !== undefined ? { vehicles: clone(o.vehicles) } : {}), ...(o.busy ? { test_busy: true } : {}) },
    },
  })
  return game
}
const stand = (g: Game, b: string, at = 'E1'): void => { g.commit(arrive(g.k, g.state, b, at)) }
const sys = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const api = V as unknown as Record<string, (k: Kernel, s: GameState, i: unknown) => unknown>
function refuse(g: Game, act: string, input: unknown, msg: string): void {
  expect(api[`${act}Block`]!(g.k, g.state, input)).toBe(msg)
  const before = JSON.stringify([g.state.money, g.state.ext.vehicles, g.state.inventory])
  expect(() => api[`${act}Draft`]!(g.k, g.state, input)).toThrow(ActionBlocked)
  expect(JSON.stringify([g.state.money, g.state.ext.vehicles, g.state.inventory])).toBe(before)
}

// ===================================================================================================================
describe('W5a-9 活動進行中時每一種車的動作都擋、原因是活動的那一句（M7-vehicles 第 3～11 項；dev/adr/0016 G3）', () => {
  it('買、賣、選、修、改裝、後車廂、開車：同一句「副本進行中，先把它做完。」、狀態不動', () => {
    const g = rig({ busy: true, vehicles: store([own('v1', 'vh_bike', { wrecked: true, cargo: [{ id: 'it_rope', qty: 1 }] })], 'v1') })
    const msg = '副本進行中，先把它做完。'
    refuse(g, 'buy', { id: 'vh_bike' }, msg)
    refuse(g, 'sell', { uid: 'v1' }, msg)
    refuse(g, 'pick', { uid: 'v1' }, msg)
    refuse(g, 'repair', { uid: 'v1' }, msg)
    refuse(g, 'mod', { uid: 'v1', add: 'vm_rack' }, msg)
    refuse(g, 'stash', { uid: 'v1', take: { key: 'it_rope', qty: 1 } }, msg)
    expect(V.driveBlock(g.k, g.state, 'b_b')).toBe(msg)
    expect(() => V.drive(g.k, g.state, 'b_b')).toThrow(ActionBlocked)
  })
})

describe('W5a-10 查不到的車、型號、改裝（M7-vehicles 第 3～7、12 項）', () => {
  it('沒有這個 uid：賣、選、修、改裝、後車廂都擋「沒有這台車。」；後車廂的畫面是 null', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    stand(g, 'b_a', 'F4')
    for (const act of ['sell', 'pick', 'repair']) refuse(g, act, { uid: 'v9' }, '沒有這台車。')
    refuse(g, 'mod', { uid: 'v9', add: 'vm_rack' }, '沒有這台車。')
    refuse(g, 'stash', { uid: 'v9', take: { key: 'it_rope', qty: 1 } }, '沒有這台車。')
    expect(V.stashView(g.k, g.state, 'v9')).toBeNull()
  })
  it('買查不到的型號：「沒有 vh_ghost 這款車。」', () => {
    const g = rig()
    stand(g, 'b_a', 'F2')
    refuse(g, 'buy', { id: 'vh_ghost' }, '沒有 vh_ghost 這款車。')
  })
  it('改裝：裝與拆同時寫或都不寫擋；拆沒裝的寫改裝的名字（查不到寫 id）；裝查不到的改裝', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike', { mods: ['vm_rack'] })], 'v1') })
    stand(g, 'b_a', 'F4')
    refuse(g, 'mod', { uid: 'v1' }, '一次只能裝或拆一個改裝。')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_turbo', remove: 'vm_rack' }, '一次只能裝或拆一個改裝。')
    refuse(g, 'mod', { uid: 'v1', add: '', remove: '' }, '一次只能裝或拆一個改裝。')
    refuse(g, 'mod', { uid: 'v1', remove: 'vm_turbo' }, '沒有裝渦輪。')
    refuse(g, 'mod', { uid: 'v1', remove: 'vm_zzz' }, '沒有裝vm_zzz。')
    refuse(g, 'mod', { uid: 'v1', add: 'vm_zzz' }, '沒有 vm_zzz 這種改裝。')
  })
  it('資料不見的車拆改裝：放行（不算後車廂），報告寫 id', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_gone', { mods: ['vm_rack'] })], 'v1') })
    stand(g, 'b_a', 'F4')
    expect(V.modBlock(g.k, g.state, { uid: 'v1', remove: 'vm_rack' })).toBeNull()
    const r = g.commit(V.modDraft(g.k, g.state, { uid: 'v1', remove: 'vm_rack' }))[0]!
    expect(r.outcome.summary).toBe('你把vh_gone的車頂架拆掉了。')
    expect(readVehicles(g.state).owned[0]!.mods).toEqual([])
  })
})

describe('W5a-11 後車廂放拿的格式（M7-vehicles 第 11 項）', () => {
  const car = () => rig({ vehicles: store([own('v1', 'vh_bike', { cargo: [{ id: 'it_rope', qty: 2 }] })], 'v1') })
  it('放與拿同時寫或都不寫擋；數量不是 1 以上的整數擋；拿沒有的那一種擋', () => {
    const g = car()
    refuse(g, 'stash', { uid: 'v1' }, '一次只能放或拿一件。')
    refuse(g, 'stash', { uid: 'v1', put: { item: 'it_rope', qty: 1 }, take: { key: 'it_rope', qty: 1 } }, '一次只能放或拿一件。')
    for (const qty of [0, 1.5, -1, '2']) {
      refuse(g, 'stash', { uid: 'v1', take: { key: 'it_rope', qty } }, '數量要是 1 以上的整數。')
      refuse(g, 'stash', { uid: 'v1', put: { item: 'it_rope', qty } }, '數量要是 1 以上的整數。')
    }
    refuse(g, 'stash', { uid: 'v1', take: { key: 'it_box', qty: 1 } }, '後車廂裡沒有這種東西。')
  })
  it('放背包裡沒有的寫名字；有實例資料卻沒有編號的那一疊放不進去', () => {
    const g = car()
    refuse(g, 'stash', { uid: 'v1', put: { item: 'it_ghost', qty: 1 } }, '背包裡沒有it_ghost。')
    refuse(g, 'stash', { uid: 'v1', put: { item: 'it_box', qty: 1 } }, '這一疊工具箱沒有編號，放不進後車廂。')
  })
  it('拿得比有的多：只拿出有的、那一種從後車廂拿掉；放得比背包多：只放有的', () => {
    const g = car()
    g.commit(V.stashDraft(g.k, g.state, { uid: 'v1', take: { key: 'it_rope', qty: 9 } }))
    expect(g.state.inventory.find((s) => s.id === 'it_rope')?.qty).toBe(5)
    expect(readVehicles(g.state).owned[0]!.cargo).toEqual([])
    g.commit(V.stashDraft(g.k, g.state, { uid: 'v1', put: { item: 'it_rope', qty: 99 } }))
    expect(readVehicles(g.state).owned[0]!.cargo).toEqual([{ id: 'it_rope', qty: 5 }])
    expect(g.state.inventory.find((s) => s.id === 'it_rope')).toBeUndefined()
  })
  it('一種的鍵：實例資料照鍵排序（順序不同算同一種）、陣列與 undefined 也寫得出', () => {
    expect(kindKey({ id: 'a', data: { b: 1, a: [1, { y: 2, x: undefined }] } })).toBe(kindKey({ id: 'a', data: { a: [1, { x: undefined, y: 2 }], b: 1 } }))
    expect(kindKey({ id: 'a', data: { a: [1, { y: 2, x: undefined }] } })).toBe('a#{"a":[1,{"x":null,"y":2}]}')
    expect(kindKey({ id: 'a' })).toBe('a')
  })
  it('只有帶編號的那一疊時，沒指名也放那一疊；拿出來帶回原本的實例資料', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_sedan')], 'v1'), inventory: [{ id: 'it_box', qty: 1, data: { uid: 'u7', label: '扳手組' } }] })
    g.commit(V.stashDraft(g.k, g.state, { uid: 'v1', put: { item: 'it_box', qty: 1 } }))
    expect(g.state.inventory).toEqual([])
    const view = V.stashView(g.k, g.state, 'v1')!
    expect(view.map((x) => [x.name, x.qty])).toEqual([['工具箱', 1]])
    g.commit(V.stashDraft(g.k, g.state, { uid: 'v1', take: { key: view[0]!.key, qty: 1 } }))
    expect(g.state.inventory).toEqual([{ id: 'it_box', qty: 1, data: { uid: 'u7', label: '扳手組' } }])
  })
})

describe('W5a-12 讀存檔時 ext.vehicles 壞掉的部分當成空的、不丟錯（M7-vehicles「新的格式與鍵」）', () => {
  const read = (raw: unknown, slots?: number) => readVehicles({ ext: { vehicles: raw } } as never, slots)
  it('不是物件、owned 不是陣列：沒有車', () => {
    expect(read(5)).toEqual({ seq: 0, owned: [] })
    expect(read({ owned: 'x', seq: -3 })).toEqual({ seq: 0, owned: [] })
  })
  it('壞的車丟掉、重複的 uid 只留第一台；改裝去重、只留字串、最多 mod_slots 個；後車廂壞的一疊丟掉；since 壞了當 0', () => {
    const s = read({
      seq: 1, active: 'v1',
      owned: [
        { uid: 'v1', id: 'vh_bike', since: -1, mods: ['a', 'a', 3, 'b', 'c', 'd'], cargo: [{ id: 'x', qty: 0 }, { id: '', qty: 1 }, 'x', { id: 'y', qty: 2, data: 5 }, { id: 'z', qty: 1, data: { uid: 'u' } }], wrecked: 'yes' },
        { uid: 'v1', id: 'vh_sedan' }, { uid: '', id: 'vh_bike' }, { uid: 'v2' }, 7,
      ],
    }, 3)
    expect(s.owned).toEqual([{ uid: 'v1', id: 'vh_bike', since: 0, mods: ['a', 'b', 'c'], cargo: [{ id: 'y', qty: 2 }, { id: 'z', qty: 1, data: { uid: 'u' } }] }])
  })
  it('seq 比用掉的 uid 小時拉上來（新的 uid 不撞）；active 指到沒有的車就不留', () => {
    expect(read({ seq: 1, active: 'v9', owned: [{ uid: 'v5', id: 'vh_bike' }, { uid: 'car', id: 'vh_sedan' }] })).toMatchObject({ seq: 5 })
    expect(read({ seq: 1, active: 'v9', owned: [{ uid: 'v5', id: 'vh_bike' }] }).active).toBeUndefined()
    const g = rig({ vehicles: { seq: 0, owned: [{ uid: 'v5', id: 'vh_bike' }] } })
    g.commit(sys([{ op: 'vehicle.add', id: 'vh_sedan', since: 3 } as Change]))
    expect(readVehicles(g.state).owned.map((o) => o.uid)).toEqual(['v5', 'v6'])
  })
  it('壞掉的存檔讀進來，車的畫面、開車、條件都不丟錯', () => {
    const g = rig({ vehicles: { owned: [{ uid: 'v1', id: 'vh_bike', mods: 'x', cargo: 'y' }, 'junk'], active: 3 } })
    expect(() => V.vehiclesView(g.k, g.state)).not.toThrow()
    expect(V.driveBlock(g.k, g.state, 'b_b')).toBeNull()
    expect(g.k.conditions.test({ kind: 'vehicle_owned' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
  })
})

describe('W5a-13 開車的退路（M7-vehicles 第 10 項）', () => {
  it('抵達：查不到的街區丟 ActionBlocked「沒有 b_zz 這塊街區。」', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    expect(() => V.driveArrival(g.k, g.state, 'b_zz')).toThrow('沒有 b_zz 這塊街區。')
    expect(V.driveQuote(g.k, g.state, 'b_zz')).toBeNull()
  })
  it('沒有車時：報價是 null、目的地的分鐘數是 0、原因「你沒有車。」；抵達照樣放人（不帶車的類別）', () => {
    const g = rig()
    expect(V.driveQuote(g.k, g.state, 'b_b')).toBeNull()
    const groups = V.driveTargets(g.k, g.state)
    expect(groups.flatMap((x) => x.blocks).every((b) => b.minutes === 0 && b.why === '你沒有車。')).toBe(true)
    const draft = V.driveArrival(g.k, g.state, 'b_b')
    expect(draft.triggers?.[0]?.where).toEqual({ phase: 'arrive', block: 'b_b', district: 'd_hive' })
  })
  it('規則表沒寫的區照 1 倍；寫了的照倍數（鏽帶 2 倍）', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_bike')], 'v1') })
    expect(V.driveQuote(g.k, g.state, 'b_b')?.minutes).toBe(20)
    expect(V.driveQuote(g.k, g.state, 'b_x')).toMatchObject({ minutes: 40, districtName: '鏽帶' })
  })
})

describe('W5a-14 車的變更、條件、效果的格式（M7-vehicles「新的格式與鍵」）', () => {
  it('vehicle.add 的 id 與 since、vehicle.wreck 的 uid 不對時整份不套、丟錯', () => {
    const g = rig()
    for (const c of [{ op: 'vehicle.add', id: '', since: 1 }, { op: 'vehicle.add', id: 'vh_bike', since: -1 }, { op: 'vehicle.add', id: 'vh_bike', since: 1.5 }, { op: 'vehicle.wreck', uid: ' ' }]) {
      expect(() => g.commit(sys([c as Change]))).toThrow()
    }
    expect(readVehicles(g.state).owned).toEqual([])
  })
  it('vehicle.wreck 指到沒有的車什麼都不做；描述查不到退回 uid', () => {
    const g = rig({ vehicles: store([own('v1', 'vh_gone')], 'v1') })
    const before = clone(g.state.ext.vehicles)
    g.commit(sys([{ op: 'vehicle.wreck', uid: 'v9' } as Change]))
    expect(g.state.ext.vehicles).toEqual(before)
    expect(g.k.changes.describe(g.state, [{ op: 'vehicle.wreck', uid: 'v9' } as Change, { op: 'vehicle.wreck', uid: 'v1' } as Change, { op: 'vehicle.add', id: 'vh_zz', since: 1 } as Change]))
      .toEqual(['車打爛了：v9', '車打爛了：v1', '得到一台車：vh_zz'])
  })
  it('vehicle_owned 的 class 不認得擋；vehicle_grant 多寫欄位、型號查不到擋', () => {
    const g = rig()
    expect(g.k.conditions.validate({ kind: 'vehicle_owned', class: 'boat' } as never, 'c').join()).toContain('class 要是 motorcycle、car、hover 其中一類')
    expect(g.k.conditions.validate({ kind: 'vehicle_owned', class: 'car' } as never, 'c')).toEqual([])
    const probs = (e: Rec) => g.k.effects.validate([{ kind: 'vehicle_grant', ...e }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).join('\n')
    expect(probs({ id: 'vh_bike', color: 'red' })).toContain('color：沒有這個欄位（可以寫：id）')
    expect(probs({ id: 'vh_zz' })).toContain('沒有 vh_zz 這款車')
    expect(probs({ id: 3 })).toContain('id 要是型號的 id')
  })
})

describe('W5a-15 型號、改裝、車店、規則表的每一種壞寫法都列出；規則表壞的欄位退回預設（M7-vehicles「新的格式與鍵」）', () => {
  it.each([
    [{ id: 'bike' }, 'id 要以 vh_ 開頭'], [{ name: '' }, 'name 要是文字'], [{ class: 'boat' }, 'class 要是'], [{ brand: 1 }, 'brand 要是牌子的 id'],
    [{ grade: 4 }, 'grade 要是 1～3 的整數'], [{ price: 0 }, 'price 要是正整數'], [{ trip_min: 241 }, 'trip_min 要是 1～240 的整數'], [{ cargo: 41 }, 'cargo 要是 0～40 的整數'],
    [{ cover_hp: 0 }, 'cover_hp 要是 1～'], [{ mech_carry: 'yes' }, 'mech_carry 要是 true 或 false'], [{ seats: 0 }, 'seats 要是正整數'], [{ traits: ['x'] }, 'traits 要是物件的陣列'],
    [{ on_call: [] }, 'on_call 要是戰鬥效果'], [{ effects: {} }, 'effects 要是被動效果的陣列'], [{ hackable: 1 }, 'hackable 要是 true 或 false'],
  ])('型號 %j → 「%s」', (patch, msg) => {
    expect(vehicleProblems({ ...BIKE } as Rec)).toEqual([])
    expect(vehicleProblems({ ...BIKE, ...patch } as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
  it.each([
    [{ id: 'turbo' }, 'id 要以 vm_ 開頭'], [{ name: ' ' }, 'name 要是文字'], [{ price: -1 }, 'price 要是正整數'], [{ effect: 1 }, 'effect 要是物件'],
    [{ effect: { speed: 1 } }, 'effect 至少要有一個鍵'], [{ effect: { trip_mult: 0.4 } }, 'effect.trip_mult 要是 0.5～1 的數字'], [{ effect: { cargo_add: 21 } }, 'effect.cargo_add 要是 1～20 的整數'],
    [{ effect: { cover_add: 0 } }, 'effect.cover_add 要是 1～60 的整數'], [{ classes: ['boat'] }, 'classes 要是'], [{ desc: 3 }, 'desc 要是文字'],
  ])('改裝 %j → 「%s」', (patch, msg) => {
    expect(modProblems({ ...MODS[0] } as Rec)).toEqual([])
    expect(modProblems({ ...MODS[0], ...patch } as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
  it('車店：sells、mods 不是 id 的陣列擋；兩個都空擋', () => {
    expect(shopProblems({ id: 's', sells: 'vh_bike' })).toEqual(['sells 要是 id 的陣列'])
    expect(shopProblems({ id: 's', mods: [1] })).toEqual(['mods 要是 id 的陣列'])
    expect(shopProblems({ id: 's', sells: [] })).toEqual(['sells 與 mods 至少要有一個不是空的'])
  })
  it('規則表：每一種壞寫法都列出', () => {
    const g = rig()
    const p = (e: Rec) => ruleProblems(g.k, e).join('\n')
    expect(ruleProblems(g.k, RULE)).toEqual([])
    expect(p({ sell_mult: 2 })).toContain('sell_mult 要是 0～1 的數字')
    expect(p({ repair_mult: -1 })).toContain('repair_mult 要是 0～1 的數字')
    expect(p({ sell_round: 0 })).toContain('sell_round 要是 1～1000 的整數')
    expect(p({ mod_slots: 7 })).toContain('mod_slots 要是 1～6 的整數')
    expect(p({ call_ability: '' })).toContain('call_ability 要是技能的 id')
    expect(p({ repair_at: 'x' })).toContain('repair_at 要是設施種類的 id 陣列')
    expect(p({ district_mult: { d: 0 } })).toContain('district_mult 要是 { 區的 id: 正數 }')
    expect(p({ no_drive: [] })).toContain('no_drive 要是 { 類: [區的 id] }')
    expect(p({ no_drive: { boat: [] } })).toContain('no_drive.boat 要是 motorcycle、car、hover 其中一類')
    expect(p({ mod_discounts: {} })).toContain('mod_discounts 要是陣列')
    expect(p({ mod_discounts: [1] })).toContain('mod_discounts[0] 要是物件')
    expect(p({ mod_discounts: [{ when: { kind: 'no_such_cond' }, mult: 0.05 }] })).toContain('mod_discounts[0].mult 要是 0.1～1 的數字')
  })
  it('規則表壞的欄位讀的時候退回預設；折扣倍率夾在 0.1～1', () => {
    const bad = { content: { hasKind: () => true, has: () => true, get: () => ({ sell_mult: 9, sell_round: 0, district_mult: { a: 2, b: -1 }, no_drive: 'x', repair_at: 'x', repair_mult: 'x', mod_slots: 9, mod_discounts: [{ when: {}, mult: 5 }, { when: {}, mult: 0 }, 3] }) } } as never
    const r = ruleOf(bad)
    expect(r).toMatchObject({ sell_mult: V.DEFAULT_VEHICLE_RULE.sell_mult, sell_round: V.DEFAULT_VEHICLE_RULE.sell_round, district_mult: { a: 2 }, no_drive: { motorcycle: [], car: [], hover: [] }, mod_slots: V.DEFAULT_VEHICLE_RULE.mod_slots })
    expect(r.mod_discounts.map((d) => d.mult)).toEqual([1, 0.1])
  })
})
