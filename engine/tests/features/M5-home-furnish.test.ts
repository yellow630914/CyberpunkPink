// 驗收測試：dev/work/M5-home-furnish.md（cpp-feature）。家園的第二塊：家具（物品的 furniture 欄位）、擺放與檢查、房間的用途、舒適度與它對睡一覺的效果、儲物。
// 規格：DOWNTIME 7.1 節的表、7.4～7.7 節、第 8 節；UI 第 12 節、1.1 節規則 3；dev/adr/0020 第十節、V47～V49、V59；ui/src/lib/home.ts 與 home.test.ts（搬進引擎的純邏輯）。
// 內容一律用測試自帶的最小假資料：一條街、一個住處 r_unit（一級 11×8、二級 11×11，二級只往下長出一個車庫間）與十幾件家具。
// 一級的版面（13 × 8；大門 E 在 (4,0)，監視器 S 在 (1,5)；zones 的字母是房間）：
//   主室 a（x1..6、y1..3，加上 x1..4、y4..5）、凹室 d（x5..6、y4..5，用字母跟主室分開、中間沒有牆）、浴廁 b（x8..11、y1..5，用途寫死、家具位 2）、
//   走廊（y6，沒有字母）；(7,3) 是兩間房之間的門、(4,7) 是通往二級新長出來的車庫間 c（x1..11、y8..9）的門。大門口 (4,1) 只有一條路，家具不能擋。
// 時間：測試從第 3 天 10:00 開始；第 7 天 06:00 是週一。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx, toMinutes } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import {
  addModDraft, comfortOf, comfortView, enterDraft, exitDraft, furnProblems, hasUse, hereUses, homeFeature, layoutProblems, move, moveDraft, pickUp, pickUpBlock, place, placeCheck, readHome, rentDraft,
  restedIndex, rotate, roomsView, setMainDraft, setRoomUse, setRoomUseBlock, stashCash, stashPut, stashPutBlock, stashTake, stashView, upgradeDraft,
} from '../../src/features/home'
import type { PlaceReq, ResidenceEntry } from '../../src/features/home'
import { restFeature, sleepDraft } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 版面 ----

const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#S.....#....#', '#...........#', '####+########']
const L2 = [...L1, '#...........#', '#...........#', '#############']
const ZONES1 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const ZONES2 = [...ZONES1, '#ccccccccccc#', '#ccccccccccc#', '#############']
const ROOMS1 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 } }
const ROOMS2 = { ...ROOMS1, c: { name: '車庫間', slots: 6, garage: true } }

const homeMap = (id: string, layout: string[], zones: string[], rooms: Rec): Rec => {
  const cells: Rec[] = [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }]
  layout.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'S') cells.push({ id: 'S1', at: [x, y], mark: 'S', name: '監視器' }) }))
  return { id, kind: 'home', size: [layout[0]!.length, layout.length], rooms, sheets: [{ id: 'main', name: id, size: [layout[0]!.length, layout.length], layout, zones, cells }] }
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

// ---- 物品 ----

const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })
const ITEMS: Rec[] = [
  furn('bed1', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2], style: 'work' }),
  furn('bed2', '雙人床', { function: 'bed', beds: 2, comfort: 2, size: [2, 2] }),
  furn('sofa', '沙發', { function: 'seat', seats: 2, comfort: 2, size: [2, 1] }),
  furn('plant', '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
  furn('sign', '霓虹招牌', { function: 'decor', comfort: 1, size: [1, 1], style: 'neon' }),
  furn('lux5', '擺設五', { function: 'decor', comfort: 5, size: [1, 1] }),
  furn('lux6', '擺設六', { function: 'decor', comfort: 6, size: [1, 1] }),
  furn('lux8', '擺設八', { function: 'decor', comfort: 8, size: [1, 1] }),
  furn('desk', '直播桌', { function: 'stream', size: [2, 1] }),
  furn('bench', '機械工作台', { function: 'workbench', size: [2, 1], style: 'work' }),
  furn('chair', '手術椅', { function: 'surgery', size: [1, 1] }),
  furn('pod', '接入艙', { function: 'netpod', comfort: 1, size: [2, 1] }),
  furn('rack', '整備架', { function: 'mechrack', size: [3, 2], rooms: ['garage'] }),
  furn('box', '置物箱', { function: 'storage', storage: 12, size: [1, 1] }),
  furn('locker', '衣櫃', { function: 'storage', storage: 20, comfort: 1, size: [1, 2] }),
  furn('shelf', '倉庫貨架', { function: 'storage', storage: 50, size: [2, 1], rooms: ['store'] }),
  furn('safe', '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
  furn('cuff', '拘束架', { function: 'restraint', size: [1, 2], style: 'gothic', adult: true }),
  furn('shower', '淋浴設備', { function: 'decor', size: [1, 1], fixed: true }),
  item('jacket', '外套'),
  item('ore', '礦料'),
  item('plain', '普通的東西'),
  ...Array.from({ length: 16 }, (_, i) => item(`junk${i + 1}`, `雜物${i + 1}`)),
]

const baseContent = (): Record<string, Rec[]> => ({
  special_map: [structuredClone(STREET), homeMap('home_l1', L1, ZONES1, ROOMS1), homeMap('home_l2', L2, ZONES2, ROOMS2)],
  facility_type: [{ id: 'fac_home', name: '公寓' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
  block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別的公寓' }, F3: { type: 'fac_home', name: '野外' } } }],
  residence: [
    { id: 'r_unit', name: '四號塔的單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 1, max_level: 2, rent: 100, conceal: 1, layouts: { 1: 'home_l1', 2: 'home_l2' } },
    { id: 'r_glass', name: '玻璃岸的別墅', district: 'd_hive', block: 'b_hive', facility: 'F2', level: 1, rent: 100, comfort: 5, layouts: { 1: 'home_l1' } },
  ],
  item: structuredClone(ITEMS),
  bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
})

const packOf = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c = baseContent()
  patch(c)
  return { id: 'home_furnish_test', content: c as unknown as ContentPack['content'] }
}

/** 替身：channel 定義的 studio_slots（基礎：有住處 1、沒有 0）。home 校正它（有攝影間 1、沒有 0）。 */
const STUDIO_STUB: Feature = {
  id: 'studio_stub',
  install(k) {
    k.stats.defineStat({
      id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9,
      base: (state) => (k.conditions.test({ kind: 'has_home' }, { state, stats: k.stats, timeRules: k.timeRules }) ? 1 : 0),
    })
  },
}

interface Opts {
  pack?: ContentPack
  extra?: Feature[]
}

const make = (o: Opts = {}) => {
  const features: Feature[] = [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, billsFeature, homeFeature, restFeature, STUDIO_STUB, ...(o.extra ?? [])]
  const { game } = makeGame({
    features, content: [METER_CONTENT, o.pack ?? packOf()], seed: 7, pc: { hp: 40 },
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
const last = (g: G) => g.state.reports[g.state.reports.length - 1]!
const test = (g: G, cond: Rec, state: GameState = g.state) => g.k.conditions.test(cond as never, { state, stats: g.k.stats, timeRules: g.k.timeRules })
const base = (g: G) => readHome(g.state).bases.r_unit!

/** 給背包東西（沒有實例資料的併成一疊）。 */
const give = (g: G, id: string, qty = 1, data?: Rec): void => {
  const have = data ? undefined : g.state.inventory.find((s) => s.id === id && !s.data)
  if (have) have.qty += qty
  else g.state.inventory.push({ id, qty, ...(data ? { data } : {}) })
}
const count = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

/** 租好住處、站在它的設施上、進門（站在大門 (4,0)）。 */
const inHome = (o: Opts & { enter?: boolean } = {}): G => {
  const g = make(o)
  g.commit(rentDraft(g.k, g.state, 'r_unit'))
  stand(g, 'b_hive', 'F1')
  if (o.enter !== false) g.commit(enterDraft(g.k, g.state))
  return g
}
const put = (g: G, id: string, x: number, y: number, rot?: 0 | 90 | 180 | 270, extra: Partial<PlaceReq> = {}) => g.commit(place(g.k, g.state, { item: id, x, y, ...(rot !== undefined ? { rot } : {}), ...extra }))
const walkTo = (g: G, x: number, y: number) => expect(g.gridMove([x, y]).status).toBe('applied')
const why = (g: G, req: PlaceReq): string => {
  const r = placeCheck(g.k, g.state, req)
  if (r.ok) throw new Error('應該放不下，卻放得下')
  return r.reason
}
const furniture = (g: G) => base(g).furniture
const patchAt = (g: G, x: number, y: number) => g.state.maps.instances[readHome(g.state).inside!.map]!.sheets.main?.cells[`${x},${y}`]

// ===================================================================================================================
// 物品的 furniture 欄位
// ===================================================================================================================

describe('物品的 furniture 欄位', () => {
  it('格式：功能只能是字彙裡的、size 要是 [寬, 高]、儲物與保險箱要有容量', () => {
    expect(furnProblems({ function: 'bed', comfort: 2, size: [2, 2], beds: 2 })).toEqual([])
    expect(furnProblems({ function: ['storage', 'decor'], comfort: 0, size: [1, 1], storage: 4 })).toEqual([])
    expect(furnProblems({ function: 'sofa', comfort: 0, size: [1, 1] })[0]).toContain('不是功能')
    expect(furnProblems({ function: 'bed', comfort: 0, size: [0, 1] })).toContainEqual(expect.stringContaining('furniture.size'))
    expect(furnProblems({ function: 'storage', comfort: 0, size: [1, 1] })).toContainEqual(expect.stringContaining('容量'))
    expect(furnProblems({ function: 'decor', comfort: 0, size: [1, 1], rooms: ['moon'] })).toContainEqual(expect.stringContaining('furniture.rooms'))
  })

  it('載入時檢查：格式不對的家具讓內容載不進來', () => {
    expect(() => make({ pack: packOf((c) => { c.item!.push(item('bad', '壞的', { furniture: { function: 'nope', comfort: 0, size: [1, 1] } })) }) })).toThrow(/item\/bad/)
  })

  it('版面 rooms 的格式與一致性：rooms 列的字母要在 zones 裡、高一級的區塊字母不能變', () => {
    const g = make()
    expect(layoutProblems(g.k, g.k.content.get<ResidenceEntry>('residence', 'r_unit')!)).toEqual([])
    expect(() => make({ pack: packOf((c) => { c.special_map![1] = homeMap('home_l1', L1, ZONES1, { ...ROOMS1, z: { name: '沒有的房間', slots: 1 } }) }) })).toThrow(/rooms\.z 在版面的 zones 裡找不到/)
    expect(() => make({ pack: packOf((c) => { c.special_map![1] = homeMap('home_l1', L1, ZONES1, { ...ROOMS1, y: { name: '', slots: -1 } }) }) })).toThrow(/rooms\.y/)
    expect(() => make({ pack: packOf((c) => { c.special_map![2] = homeMap('home_l2', L2, ZONES2.map((r, y) => (y === 1 ? '#bbbbbb#aaaa#' : r)), ROOMS2) }) })).toThrow(/家具屬於哪一間房不能變/)
  })
})

// ===================================================================================================================
// 擺放的檢查：一條一個原因
// ===================================================================================================================

describe('擺放的檢查（DOWNTIME 7.4「擺得下才放得下」）', () => {
  const fresh = (): G => {
    const g = inHome()
    for (const id of ['bed1', 'bed2', 'plant', 'desk', 'rack', 'shelf', 'box', 'shower', 'cuff', 'lux5']) give(g, id, 6)
    return g
  }

  it('空地可以放：回傳房間與佔的格子', () => {
    const g = fresh()
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 2 })).toEqual({ ok: true, base: 'r_unit', sheet: 'main', room: 'a', cells: [{ x: 2, y: 2 }] })
    expect(placeCheck(g.k, g.state, { item: 'bed2', x: 1, y: 1 })).toMatchObject({ ok: true, cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }] })
  })

  it('沒有這件家具、不是家具、背包裡沒有', () => {
    const g = fresh()
    expect(why(g, { item: 'plain', x: 2, y: 2 })).toBe('這不是家具。')
    expect(why(g, { item: 'nope', x: 2, y: 2 })).toBe('這不是家具。')
    expect(why(g, { item: 'locker', x: 2, y: 2 })).toBe('背包裡沒有這件家具。')
    expect(why(g, { uid: 'f99', x: 2, y: 2 })).toBe('這一處沒有這件家具。')
    expect(why(g, { x: 2, y: 2 })).toBe('要說是哪一件家具。')
  })

  it('超出地圖、壓牆、擋門與大門、不放走廊、不擋標記格', () => {
    const g = fresh()
    expect(why(g, { item: 'plant', x: 13, y: 2 })).toBe('超出地圖。')
    expect(why(g, { item: 'plant', x: -1, y: 2 })).toBe('超出地圖。')
    expect(why(g, { item: 'plant', x: 0, y: 2 })).toBe('壓到牆了。')
    expect(why(g, { item: 'bed2', x: 6, y: 1 })).toBe('壓到牆了。') // 2×2 跨過 x=7 的牆
    expect(why(g, { item: 'plant', x: 7, y: 3 })).toBe('不能擋住門。')
    expect(why(g, { item: 'plant', x: 4, y: 0 })).toBe('不能擋住門。') // 大門
    expect(why(g, { item: 'plant', x: 4, y: 7 })).toBe('不能擋住門。')
    expect(why(g, { item: 'plant', x: 3, y: 6 })).toBe('走廊不能擺家具。')
    expect(why(g, { item: 'plant', x: 1, y: 5 })).toBe('不能擋住出入口。') // 監視器的標記格
  })

  it('整件要在同一間房：主室和凹室只差一個字母', () => {
    const g = fresh()
    expect(why(g, { item: 'bed2', x: 4, y: 4 })).toBe('整件要放在同一間房裡。')
    expect(placeCheck(g.k, g.state, { item: 'bed1', x: 5, y: 4 })).toMatchObject({ ok: true, room: 'd' })
  })

  it('不疊在別的家具上、不壓在站著的人身上', () => {
    const g = fresh()
    put(g, 'bed1', 1, 1)
    expect(why(g, { item: 'plant', x: 1, y: 2 })).toBe('和「折疊床墊」重疊。')
    walkTo(g, 3, 2)
    expect(why(g, { item: 'plant', x: 3, y: 2 })).toBe('有人站在那裡。')
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 3, y: 3 }).ok).toBe(true)
  })

  it('限定房間的家具：整備架要放在車庫、倉庫貨架要放在倉庫或後場', () => {
    const g = fresh()
    expect(why(g, { item: 'rack', x: 1, y: 2 })).toBe('只能放在放得下機甲的房間（車庫）。')
    expect(why(g, { item: 'shelf', x: 1, y: 3 })).toBe('只能放在倉庫或店面的後場。')
  })

  it('會把路堵死：大門口那一格只有一條路', () => {
    const g = fresh()
    expect(why(g, { item: 'plant', x: 4, y: 1 })).toBe('會把路堵死。')
    // 角落圍成封閉的小空間也算：(1,1) 的出路只有 (2,1) 與 (1,2)
    put(g, 'plant', 2, 1)
    expect(why(g, { item: 'plant', x: 1, y: 2 })).toBe('會把路堵死。')
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 1, y: 1 }).ok).toBe(true)
  })

  it('施工中的新區域不能擺；沒進門也擺得了', () => {
    const g = inHome({ enter: false })
    give(g, 'plant')
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 2 }).ok).toBe(true)
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 8 })).toEqual({ ok: false, reason: '施工中，新的區域還不能擺。' })
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 20 })).toEqual({ ok: false, reason: '超出地圖。' })
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 2 }).ok).toBe(true)
  })

  it('沒有住處；住處沒有寫版面時用內建的版面（M6-people 丑 7）', () => {
    const h = make()
    give(h, 'plant')
    expect(placeCheck(h.k, h.state, { item: 'plant', x: 2, y: 2 })).toEqual({ ok: false, reason: '你沒有可以擺設的住處。' })
    const w = make({ pack: packOf((c) => { c.residence!.push({ id: 'r_bare', name: '沒畫版面的房間', district: 'd_hive', block: 'b_hive', level: 1, rent: 10 }) }) })
    w.commit(rentDraft(w.k, w.state, 'r_bare'))
    give(w, 'plant')
    // 原本是「這一級沒有畫好的版面，不能擺設」；每個住處每一級都有版面之後，用內建的一級版面（home_default_l1）擺得下
    expect(placeCheck(w.k, w.state, { item: 'plant', x: 2, y: 2 })).toMatchObject({ ok: true, room: 'm', sheet: 'main' })
  })
})

// ===================================================================================================================
// 擺、搬、轉、收
// ===================================================================================================================

describe('擺、搬、轉、收', () => {
  it('擺一張 2×2 的床：背包少一件、報告是 home.place（kind system）、地圖上那四格走不過去、尋路繞開', () => {
    const g = inHome()
    give(g, 'bed2')
    put(g, 'bed2', 1, 1)
    expect(last(g)).toMatchObject({ kind: 'system', action: 'home.place', outcome: { result: 'placed' } })
    expect(count(g, 'bed2')).toBe(0)
    expect(furniture(g)).toEqual([{ uid: 'f1', item: 'bed2', sheet: 'main', x: 1, y: 1, rot: 0 }])
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2]]) expect(patchAt(g, x!, y!)).toEqual({ kind: 'furniture' })
    expect(patchAt(g, 3, 1)).toBeUndefined()
    expect(g.gridView()!.cells[1]![1]).toBe('furniture')
    // 走不過去的格子點下去走不到、繞過去的格子走得到
    expect(g.gridMove([1, 1]).status).toBe('refused')
    walkTo(g, 3, 2)
    expect(g.state.maps.at).toMatchObject({ x: 3, y: 2 })
    // 從 (3,2) 走到床後面的 (1,3)：路繞過床（經過 y=3）
    walkTo(g, 1, 3)
    // 背包裡的那一件不會同時擺兩次
    expect(why(g, { item: 'bed2', x: 3, y: 1 })).toBe('背包裡沒有這件家具。')
  })

  it('轉 90 度：1×2 變 2×1（佔地對調）；轉不過去（疊到別人）就被擋；收起來之後格子恢復', () => {
    const g = inHome()
    give(g, 'bed1')
    put(g, 'bed1', 1, 1)
    expect(patchAt(g, 1, 2)).toEqual({ kind: 'furniture' })
    g.commit(rotate(g.k, g.state, 'f1'))
    expect(last(g)).toMatchObject({ kind: 'system', outcome: { result: 'rotated' } })
    expect(furniture(g)[0]).toMatchObject({ rot: 90, x: 1, y: 1 })
    expect(patchAt(g, 1, 2)).toBeUndefined() // 舊的一格還原
    expect(patchAt(g, 2, 1)).toEqual({ kind: 'furniture' })
    g.commit(rotate(g.k, g.state, 'f1', { rot: 180 }))
    expect(furniture(g)[0]).toMatchObject({ rot: 180 })
    expect(patchAt(g, 1, 2)).toEqual({ kind: 'furniture' })
    expect(patchAt(g, 2, 1)).toBeUndefined()
    // 擋住的：在 (2,1) 放東西，轉 90 度（佔 (1,1)(2,1)）疊上去
    give(g, 'plant')
    put(g, 'plant', 2, 1)
    expect(reasonOf(() => rotate(g.k, g.state, 'f1', { rot: 90 }))).toBe('和「植物」重疊。')
    g.commit(pickUp(g.k, g.state, 'f1'))
    expect(last(g)).toMatchObject({ kind: 'system', outcome: { result: 'picked' } })
    expect(count(g, 'bed1')).toBe(1)
    expect(furniture(g).map((f) => f.uid)).toEqual(['f2'])
    expect(patchAt(g, 1, 1)).toBeUndefined()
    expect(patchAt(g, 1, 2)).toBeUndefined()
    expect(g.gridMove([1, 1]).status).toBe('applied')
  })

  it('搬：新舊重疊的格子留著補丁、換房間算數、搬不過去就被擋', () => {
    const g = inHome()
    give(g, 'bed2')
    give(g, 'plant')
    put(g, 'bed2', 1, 1)
    g.commit(move(g.k, g.state, { uid: 'f1', x: 2, y: 1 })) // 平移一格：(2,1)(2,2) 重疊，(1,*) 還原
    expect(furniture(g)[0]).toMatchObject({ x: 2, y: 1 })
    expect(patchAt(g, 1, 1)).toBeUndefined()
    expect(patchAt(g, 2, 1)).toEqual({ kind: 'furniture' })
    expect(patchAt(g, 3, 2)).toEqual({ kind: 'furniture' })
    expect(reasonOf(() => moveDraft(g.k, g.state, { uid: 'f1', x: 6, y: 1 }))).toBe('壓到牆了。')
    put(g, 'plant', 2, 3)
    expect(reasonOf(() => moveDraft(g.k, g.state, { uid: 'f1', x: 1, y: 2 }))).toBe('和「植物」重疊。')
    // 搬到凹室 d：2×2 放得下（x5..6、y4..5）
    g.commit(move(g.k, g.state, { uid: 'f1', x: 5, y: 4 }))
    expect(last(g).outcome.summary).toContain('凹室')
    expect(patchAt(g, 2, 1)).toBeUndefined()
    expect(patchAt(g, 6, 5)).toEqual({ kind: 'furniture' })
  })

  it('人不在那一處的地圖裡時：擺放照樣記進狀態；進門時所有家具的格子一次補上', () => {
    const g = inHome({ enter: false })
    give(g, 'bed2')
    give(g, 'locker')
    put(g, 'bed2', 1, 1)
    put(g, 'locker', 6, 2)
    expect(readHome(g.state).inside).toBeNull()
    g.commit(enterDraft(g.k, g.state))
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2], [6, 2], [6, 3]]) expect(patchAt(g, x!, y!)).toEqual({ kind: 'furniture' })
    expect(patchAt(g, 3, 1)).toBeUndefined()
  })

  it('背包裡同一件有好幾疊（實例資料不同）：用 stack 指名擺哪一疊，收起來還原那一疊的資料', () => {
    const g = inHome()
    give(g, 'plant', 1)
    give(g, 'plant', 1, { uid: 'p-red', dye: 'red' })
    give(g, 'plant', 1, { uid: 'p-blue', dye: 'blue' })
    put(g, 'plant', 1, 1, 0, { stack: 'p-blue' })
    expect(furniture(g)[0]).toMatchObject({ item: 'plant', data: { uid: 'p-blue', dye: 'blue' } })
    expect(g.state.inventory.map((s) => s.data?.uid ?? '-').sort()).toEqual(['-', 'p-red'])
    g.commit(pickUp(g.k, g.state, 'f1'))
    expect(g.state.inventory.find((s) => s.data?.uid === 'p-blue')).toMatchObject({ qty: 1, data: { dye: 'blue' } })
    expect(why(g, { item: 'plant', x: 2, y: 1, stack: 'nope' })).toBe('背包裡沒有這件家具。')
  })

  it('家具位：主室第七件被擋；浴廁的固定設備不算', () => {
    const g = inHome()
    give(g, 'plant', 7)
    give(g, 'box', 3)
    give(g, 'shower', 3)
    for (const [x, y] of [[1, 1], [2, 1], [3, 1], [5, 1], [6, 1], [1, 2]] as Array<[number, number]>) put(g, 'plant', x, y)
    expect(why(g, { item: 'plant', x: 2, y: 2 })).toBe('主室的家具位滿了（6／6）。')
    expect(roomsView(g.k, g.state).find((r) => r.zone === 'a')).toMatchObject({ used: 6, slots: 6 })
    // 浴廁 b：家具位 2，固定設備不算
    put(g, 'shower', 8, 1)
    put(g, 'shower', 11, 1)
    put(g, 'box', 8, 2)
    put(g, 'box', 9, 2)
    expect(why(g, { item: 'box', x: 10, y: 2 })).toBe('浴廁的家具位滿了（2／2）。')
    put(g, 'shower', 11, 3) // 固定設備還放得下
    expect(roomsView(g.k, g.state).find((r) => r.zone === 'b')).toMatchObject({ used: 2, slots: 2, fixed_use: '浴廁', use: { id: 'fixed', name: '浴廁' }, qualified: [] })
  })

  it('不進紀錄的設定做成一般的報告：home.place、home.stash 都是 kind system，摘要一句', () => {
    const g = inHome()
    give(g, 'plant')
    put(g, 'plant', 1, 1)
    expect(last(g)).toMatchObject({ kind: 'system', action: 'home.place' })
    expect(last(g).outcome.summary).toBe('你把植物擺在四號塔的單位的主室。')
  })
})

// ===================================================================================================================
// 房間的用途
// ===================================================================================================================

describe('房間的用途', () => {
  const useOf = (g: G, zone = 'a'): string | null => roomsView(g.k, g.state).find((r) => r.zone === zone)!.use?.id ?? null
  const qualified = (g: G, zone = 'a'): string[] => roomsView(g.k, g.state).find((r) => r.zone === zone)!.qualified.map((u) => u.id)

  it('擺床 → 臥室；再擺工作台 → 預設工作間、可以改回臥室；搬走工作台 → 改選的失效', () => {
    const g = inHome()
    give(g, 'bed1')
    give(g, 'bench')
    expect(useOf(g)).toBeNull()
    put(g, 'bed1', 1, 1)
    expect(useOf(g)).toBe('bedroom')
    put(g, 'bench', 2, 3)
    expect(useOf(g)).toBe('workshop')
    expect(qualified(g)).toEqual(['workshop', 'bedroom'])
    // 改選：不在滿足的裡面不行
    expect(reasonOf(() => setRoomUse(g.k, g.state, 'a', 'studio'))).toBe('主室現在滿足的用途只有：工作間、臥室。')
    expect(setRoomUseBlock(g.k, g.state, 'b', 'bedroom')).toBe('浴廁的用途是固定的（浴廁），不能改。')
    expect(setRoomUseBlock(g.k, g.state, 'z', 'bedroom')).toContain('沒有 z 這一間房')
    g.commit(setRoomUse(g.k, g.state, 'a', 'bedroom'))
    expect(last(g)).toMatchObject({ kind: 'system', action: 'home.place', outcome: { result: 'use' } })
    expect(useOf(g)).toBe('bedroom')
    expect(roomsView(g.k, g.state).find((r) => r.zone === 'a')!.chosen).toBe(true)
    expect(base(g).rooms).toEqual({ a: { use: 'bedroom' } })
    // 搬走工作台：條件不再滿足，改選也沒有意義了（和預設一樣就拿掉）
    g.commit(pickUp(g.k, g.state, 'f2'))
    expect(useOf(g)).toBe('bedroom')
    expect(base(g).rooms).toEqual({})
    // 再擺回去，預設又是工作間（沒有記住舊的改選）
    put(g, 'bench', 2, 3)
    expect(useOf(g)).toBe('workshop')
    // 回到預設
    g.commit(setRoomUse(g.k, g.state, 'a', 'bedroom'))
    g.commit(setRoomUse(g.k, g.state, 'a', null))
    expect(useOf(g)).toBe('workshop')
  })

  it('最專門的優先：診療室、接入室、工作間、攝影間、遊戲間、臥室', () => {
    const g = inHome()
    for (const id of ['bed1', 'chair', 'pod', 'desk', 'cuff', 'bench']) give(g, id)
    put(g, 'bed1', 1, 1)
    expect(qualified(g)).toEqual(['bedroom'])
    put(g, 'cuff', 2, 1)
    expect(qualified(g)).toEqual(['playroom', 'bedroom'])
    put(g, 'desk', 5, 1)
    expect(qualified(g)).toEqual(['studio', 'playroom', 'bedroom'])
    put(g, 'bench', 1, 3)
    expect(qualified(g)).toEqual(['workshop', 'studio', 'playroom', 'bedroom'])
    put(g, 'pod', 5, 3)
    expect(qualified(g)).toEqual(['netroom', 'workshop', 'studio', 'playroom', 'bedroom'])
    put(g, 'chair', 3, 3)
    // 手術椅同時算診療室與工作間
    expect(qualified(g)).toEqual(['clinic', 'netroom', 'workshop', 'studio', 'playroom', 'bedroom'])
    expect(roomsView(g.k, g.state)[0]!.use).toEqual({ id: 'clinic', name: '診療室' })
  })

  it('車庫：整備架只有放得下機甲的房間擺得下；擺了就是車庫（二級才有車庫間）', () => {
    const g = inHome()
    give(g, 'rack')
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    goTo(g, 9, 10) // 工期 5 天
    expect(base(g).level).toBe(2)
    walkTo(g, 4, 7)
    put(g, 'rack', 1, 8)
    expect(roomsView(g.k, g.state).find((r) => r.zone === 'c')).toMatchObject({ use: { id: 'garage', name: '車庫' }, used: 1 })
    expect(why(g, { uid: 'f1', x: 1, y: 1 })).toBe('只能放在放得下機甲的房間（車庫）。')
  })

  it('倉庫貨架：兩件儲物家具之後那間房是倉庫，才放得下', () => {
    const g = inHome()
    for (const id of ['box', 'shelf']) give(g, id, 3)
    expect(why(g, { item: 'shelf', x: 1, y: 3 })).toBe('只能放在倉庫或店面的後場。')
    put(g, 'box', 1, 1)
    expect(why(g, { item: 'shelf', x: 1, y: 3 })).toBe('只能放在倉庫或店面的後場。')
    put(g, 'box', 2, 1)
    expect(roomsView(g.k, g.state)[0]!.use).toEqual({ id: 'storeroom', name: '倉庫' })
    put(g, 'shelf', 1, 3)
    expect(furniture(g).map((f) => f.item)).toEqual(['box', 'box', 'shelf'])
  })

  it('內容篩選：關掉 contract_dom，遊戲間不在滿足的用途裡，拘束類的家具照樣擺得下', () => {
    const g = inHome()
    give(g, 'cuff')
    put(g, 'cuff', 1, 1)
    expect(qualified(g)).toEqual(['playroom'])
    g.state.rules.contentOff = ['contract_dom']
    expect(qualified(g)).toEqual([])
    expect(useOf(g)).toBeNull()
    expect(placeCheck(g.k, g.state, { uid: 'f1', x: 2, y: 1 }).ok).toBe(true)
    g.state.rules.contentOff = []
    expect(roomsView(g.k, g.state)[0]!.use).toEqual({ id: 'playroom', name: '遊戲間' })
  })

  it('客房要有住戶睡在那間：這一張沒有住戶，永遠不滿足', () => {
    const g = inHome()
    give(g, 'bed1')
    put(g, 'bed1', 1, 1)
    expect(qualified(g)).not.toContain('guest')
  })
})

// ===================================================================================================================
// 舒適度
// ===================================================================================================================

describe('舒適度（DOWNTIME 7.6）', () => {
  it('一組固定的擺設逐項對拆解：家具、套組、臥室、住處自帶、住戶與家務、擁擠、合計、哪一段、離下一段多少', () => {
    const g = inHome()
    for (const id of ['bed2', 'sofa', 'plant', 'locker']) give(g, id)
    give(g, 'sign', 4)
    put(g, 'bed2', 1, 1) // 舒適 2
    put(g, 'sofa', 5, 1) // 2
    put(g, 'plant', 1, 3) // 2
    put(g, 'locker', 6, 2) // 1
    put(g, 'sign', 2, 3) // 霓虹招牌 ×4 各 1，同一風格 4 件 → 套組 +2
    put(g, 'sign', 3, 3)
    put(g, 'sign', 8, 1) // 另外兩件在浴廁
    put(g, 'sign', 9, 1)
    const c = comfortOf(g.k, g.state, base(g))
    expect(c).toMatchObject({ furniture: 2 + 2 + 2 + 1 + 4, sets: 2, bedrooms: 1, built: 0, people: 0, crowding: 0, total: 14, beds: 2, sleepers: 1 })
    expect(c.tier).toMatchObject({ index: 2, name: '精神飽滿', condition: 'rested_2' })
    expect(c.next).toMatchObject({ missing: 6, tier: { name: '安穩' } })
    expect(comfortView(g.k, g.state)).toEqual(c)
  })

  it('住處自帶（玻璃岸 +5）與擁擠（住的人比床位多，每多一人 −2）', () => {
    const g = make()
    g.commit(rentDraft(g.k, g.state, 'r_glass'))
    expect(comfortOf(g.k, g.state, readHome(g.state).bases.r_glass!)).toMatchObject({ built: 5, beds: 0, sleepers: 1, crowding: 2, total: 3 })
    // 負的住處自帶：資料格式收
    const w = make({ pack: packOf((c) => { c.residence!.push({ id: 'r_cargo', name: '貨櫃屋', district: 'd_hive', block: 'b_hive', level: 1, rent: 10, comfort: -1 }) }) })
    w.commit(rentDraft(w.k, w.state, 'r_cargo'))
    expect(comfortOf(w.k, w.state, readHome(w.state).bases.r_cargo!).built).toBe(-1)
  })

  it('跨過 6、12、20 的段：1 → 沒到、6 → 睡得好、12 → 精神飽滿、20 → 安穩（臥室 +1 加上家具）', () => {
    const g = inHome()
    for (const id of ['bed1', 'lux5', 'lux6', 'lux8']) give(g, id)
    put(g, 'bed1', 1, 1)
    expect(comfortOf(g.k, g.state, base(g))).toMatchObject({ total: 1, tier: null, next: { missing: 5 } })
    put(g, 'lux5', 3, 1)
    expect(comfortOf(g.k, g.state, base(g))).toMatchObject({ total: 6, tier: { name: '睡得好', recover_pct: 10, load_cap: 5, composure: 0 } })
    put(g, 'lux6', 3, 2)
    expect(comfortOf(g.k, g.state, base(g))).toMatchObject({ total: 12, tier: { name: '精神飽滿', recover_pct: 20, composure: 1 } })
    put(g, 'lux8', 3, 3)
    expect(comfortOf(g.k, g.state, base(g))).toMatchObject({ total: 20, tier: { name: '安穩', recover_pct: 30, load_cap: 10, sink_decay: 1, bio_life: true }, next: null })
  })

  it('衍生數值 home_beds、home_comfort', () => {
    const g = inHome()
    give(g, 'bed2')
    put(g, 'bed2', 1, 1)
    expect(g.k.stats.stat(g.state, 'pc', 'home_beds')).toBe(2)
    expect(g.k.stats.stat(g.state, 'pc', 'home_comfort')).toBe(3)
  })
})

// ===================================================================================================================
// 睡一覺
// ===================================================================================================================

describe('舒適度對睡一覺的效果（V48）', () => {
  /** 一組固定的擺設，舒適度剛好是 total（床 + lux 們）：12 或 20。 */
  const furnished = (total: 12 | 20): G => {
    const g = inHome()
    for (const id of ['bed1', 'lux5', 'lux6', 'lux8']) give(g, id)
    put(g, 'bed1', 1, 1)
    put(g, 'lux5', 3, 1)
    put(g, 'lux6', 3, 2)
    if (total === 20) put(g, 'lux8', 3, 3)
    expect(comfortOf(g.k, g.state, base(g)).total).toBe(total)
    return g
  }
  const composure = (g: G): number => g.k.stats.checkModifiers(g.state, 'pc', { attr: 'resolve', skill: 'composure', tags: [] }).reduce((n, p) => n + p.value, 0)
  const otherSkill = (g: G): number => g.k.stats.checkModifiers(g.state, 'pc', { attr: 'resolve', skill: 'negotiate', tags: [] }).reduce((n, p) => n + p.value, 0)
  const cap = (g: G): number => g.k.stats.stat(g.state, 'pc', 'load_cap')
  /** 睡一覺的回復率加成（掛點 rest.sleep_bonus 的回答合計；M5 收尾修正批：家的那一份不再走衍生數值 sleep_recover_pct，要看這一覺睡在哪） */
  const bonus = (g: G, spot: string): number => g.k.hooks.run('rest.sleep_bonus', { state: g.state, who: 'pc', spot }).reduce((n, r) => n + r.result.pct, 0)

  it('在家睡一覺：舒適度 12 → 身上有 rested_2、load_cap +5、基本功 composure 的檢定 +1（別的基本功不加）；睡之前回復率加 20', () => {
    const g = furnished(12)
    const cap0 = cap(g)
    const other0 = otherSkill(g)
    expect(bonus(g, 'home')).toBe(20)
    expect(bonus(g, 'wild')).toBe(0) // 人在家卻選露宿：家的加成不套
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(0) // 衍生數值只剩藥的被動效果
    expect(restedIndex(g.state, 'pc')).toBe(0)
    g.commit(sleepDraft(g.k, g.state))
    expect(last(g).action).toBe('rest.sleep')
    expect(g.state.actors.pc!.conditions.map((c) => c.id)).toEqual(['rested_2'])
    expect(restedIndex(g.state, 'pc')).toBe(2)
    expect(cap(g)).toBe(cap0 + 5)
    expect(composure(g)).toBe(1)
    expect(otherSkill(g)).toBe(other0)
    expect(Object.keys(g.state.counters).filter((key) => key.startsWith('snug:'))).toEqual([])
    // 再睡一次在別的地方 → 拿掉
    goTo(g, 5, 10)
    stand(g, 'b_hive', 'F3')
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(g.state.actors.pc!.conditions.map((c) => c.id)).toEqual([])
    expect(cap(g)).toBe(cap0)
    expect(composure(g)).toBe(0)
  })

  it('回復率：同樣的睡一覺，在家睡比沒有家具的家多回 20 個百分點的生命', () => {
    const plain = inHome()
    plain.state.actors.pc!.hp = 1
    plain.state.actors.pc!.conditions.push({ id: 'treated' })
    plain.commit(sleepDraft(plain.k, plain.state))
    const nice = furnished(12)
    nice.state.actors.pc!.hp = 1
    nice.state.actors.pc!.conditions.push({ id: 'treated' })
    nice.commit(sleepDraft(nice.k, nice.state))
    const max = nice.k.stats.stat(nice.state, 'pc', 'max_hp')
    expect(nice.state.actors.pc!.hp - plain.state.actors.pc!.hp).toBe(Math.floor(max * 0.2))
  })

  it('在安穩那一段的家睡一覺：計數器 snug:<週> +1，和 rest 寫的 sleeps:<週> 同一個編號；沒到安穩不寫', () => {
    const g = furnished(20)
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.conditions.map((c) => c.id)).toEqual(['rested_3'])
    const snug = Object.entries(g.state.counters).filter(([key]) => key.startsWith('snug:'))
    const sleeps = Object.entries(g.state.counters).filter(([key]) => key.startsWith('sleeps:'))
    expect(snug).toHaveLength(1)
    expect(snug[0]![1]).toBe(1)
    expect(snug[0]![0].slice('snug:'.length)).toBe(sleeps[0]![0].slice('sleeps:'.length))
    expect(composure(g)).toBe(1)
    const h = furnished(12)
    h.commit(sleepDraft(h.k, h.state))
    expect(Object.keys(h.state.counters).filter((key) => key.startsWith('snug:'))).toEqual([])
  })

  it('沒有床、門鎖被換掉時，睡一覺沒有舒適度的效果', () => {
    const g = inHome()
    give(g, 'lux8', 2)
    put(g, 'lux8', 1, 1)
    put(g, 'lux8', 2, 1)
    expect(bonus(g, 'home')).toBe(0)
    g.commit(sleepDraft(g.k, g.state))
    expect(g.state.actors.pc!.conditions).toEqual([])
    const h = furnished(12)
    const home = readHome(h.state)
    home.bases.r_unit!.locked = true
    h.state.ext.home = JSON.parse(JSON.stringify(home))
    expect(bonus(h, 'home')).toBe(0)
  })

  it('studio_slots：擺了直播桌是 1、搬走是 0（沒有家就是 0）', () => {
    const g = make()
    expect(g.k.stats.stat(g.state, 'pc', 'studio_slots')).toBe(0)
    g.commit(rentDraft(g.k, g.state, 'r_unit'))
    expect(g.k.stats.stat(g.state, 'pc', 'studio_slots')).toBe(0)
    stand(g, 'b_hive', 'F1')
    g.commit(enterDraft(g.k, g.state))
    give(g, 'desk')
    put(g, 'desk', 1, 1)
    expect(g.k.stats.stat(g.state, 'pc', 'studio_slots')).toBe(1)
    g.commit(pickUp(g.k, g.state, 'f1'))
    expect(g.k.stats.stat(g.state, 'pc', 'studio_slots')).toBe(0)
    // 擺了直播桌卻把那間房改成別的用途：不是攝影間，也是 0
    give(g, 'desk')
    give(g, 'bed1')
    put(g, 'desk', 1, 1)
    put(g, 'bed1', 1, 3)
    g.commit(setRoomUse(g.k, g.state, 'a', 'bedroom'))
    expect(g.k.stats.stat(g.state, 'pc', 'studio_slots')).toBe(0)
  })
})

// ===================================================================================================================
// 儲物
// ===================================================================================================================

describe('儲物（DOWNTIME 7.7、V49）', () => {
  /** 一格置物箱擺在 (1,1)，人站在它旁邊 (2,1)。 */
  const withBox = (): G => {
    const g = inHome()
    give(g, 'box')
    put(g, 'box', 1, 1)
    walkTo(g, 2, 1)
    for (let i = 1; i <= 16; i++) give(g, `junk${i}`, 3)
    return g
  }
  const putIn = (g: G, id: string, qty = 1, box = 'f1', extra: Rec = {}) => g.commit(stashPut(g.k, g.state, { box, item: id, qty, ...extra }))

  it('12 種的置物箱放第 13 種被擋；同一種放一百個可以；拿出來還原', () => {
    const g = withBox()
    for (let i = 1; i <= 12; i++) putIn(g, `junk${i}`)
    expect(last(g)).toMatchObject({ kind: 'system', action: 'home.stash' })
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk13' }))).toBe('置物箱放不下了（12／12 種）。')
    expect(stashView(g.k, g.state)!.boxes[0]).toMatchObject({ id: 'f1', capacity: 12, used: 12, reachable: true })
    // 同一種放一百個
    give(g, 'junk1', 100)
    putIn(g, 'junk1', 100)
    expect(readHome(g.state).bases.r_unit!.stash.f1!.find((s) => s.id === 'junk1')!.qty).toBe(101)
    expect(readHome(g.state).bases.r_unit!.stash.f1).toHaveLength(12)
    expect(count(g, 'junk1')).toBe(2)
    // 拿出來：一種拿光就空出一格
    g.commit(stashTake(g.k, g.state, { box: 'f1', item: 'junk2', qty: 1 }))
    expect(stashView(g.k, g.state)!.boxes[0]!.used).toBe(11)
    putIn(g, 'junk13')
    expect(reasonOf(() => stashTake(g.k, g.state, { box: 'f1', item: 'junk2' }))).toBe('置物箱裡沒有雜物2。')
    expect(reasonOf(() => stashTake(g.k, g.state, { box: 'f1', item: 'junk1', qty: 500 }))).toContain('只有 101 個')
  })

  it('染色不同的同一件算兩種；實例資料一樣的併成一種', () => {
    const g = withBox()
    give(g, 'jacket', 2, { uid: 'j-red', dye: 'red' })
    give(g, 'jacket', 1, { uid: 'j-blue', dye: 'blue' })
    putIn(g, 'jacket', 1, 'f1', { stack: 'j-red' })
    putIn(g, 'jacket', 1, 'f1', { stack: 'j-red' }) // 同一種（資料一樣）：併成一疊
    putIn(g, 'jacket', 1, 'f1', { stack: 'j-blue' })
    const stacks = readHome(g.state).bases.r_unit!.stash.f1!
    expect(stacks).toHaveLength(2)
    expect(stacks.map((s) => [s.data!.dye, s.qty])).toEqual([['red', 2], ['blue', 1]])
    expect(stashView(g.k, g.state)!.boxes[0]!.used).toBe(2)
    // 拿出來時用 key 指名是哪一種；資料還原
    const key = stashView(g.k, g.state)!.boxes[0]!.stacks[1]!.key
    g.commit(stashTake(g.k, g.state, { box: 'f1', item: 'jacket', key }))
    expect(g.state.inventory.find((s) => s.id === 'jacket' && s.data?.uid === 'j-blue')).toMatchObject({ qty: 1, data: { dye: 'blue' } })
  })

  it('倉庫（兩件以上的儲物家具）容量 +25%（捨去）：12 → 15', () => {
    const g = withBox()
    give(g, 'box')
    put(g, 'box', 1, 2)
    expect(stashView(g.k, g.state)!.boxes.map((b) => b.capacity)).toEqual([15, 15])
    expect(stashView(g.k, g.state)!.kinds).toBe(30)
    for (let i = 1; i <= 15; i++) putIn(g, `junk${i}`)
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk16' }))).toBe('置物箱放不下了（15／15 種）。')
    // 不是倉庫時：一個箱子 12
    g.commit(pickUp(g.k, g.state, 'f2'))
    expect(stashView(g.k, g.state)!.boxes.map((b) => b.capacity)).toEqual([12])
  })

  it('要站在那件家具旁邊、要在家的地圖裡；人不在時看得到但拿不到', () => {
    const g = withBox()
    walkTo(g, 3, 3)
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk1' }))).toBe('要站在置物箱旁邊才能存取。')
    expect(stashView(g.k, g.state)!.boxes[0]!.reachable).toBe(false)
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f9', item: 'junk1' }))).toBe('這一處沒有這個儲物格。')
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk1', qty: 0 }))).toBe('數量要是 1 以上的整數。')
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'hidden', item: 'junk1' }))).toContain('沒有暗格')
    walkTo(g, 4, 0)
    g.commit(exitDraft(g.k, g.state))
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk1' }))).toBe('要在家的地圖裡才能存取，先進門。')
    expect(stashView(g.k, g.state)!.boxes[0]!.reachable).toBe(false)
  })

  it('有東西的箱子不能收：「先把裡面的東西拿出來。」', () => {
    const g = withBox()
    putIn(g, 'junk1')
    expect(pickUpBlock(g.k, g.state, 'f1')).toBe('先把裡面的東西拿出來。')
    expect(reasonOf(() => pickUp(g.k, g.state, 'f1'))).toBe('先把裡面的東西拿出來。')
    g.commit(stashTake(g.k, g.state, { box: 'f1', item: 'junk1' }))
    expect(pickUpBlock(g.k, g.state, 'f1')).toBeNull()
  })

  it('保險箱：6 種、可以放現金晶片；放了之後身上的現金少、safe_cash 多；不算身上的錢', () => {
    const g = inHome()
    give(g, 'safe')
    put(g, 'safe', 1, 1)
    for (let i = 1; i <= 7; i++) give(g, `junk${i}`)
    expect(reasonOf(() => stashCash(g.k, g.state, { amount: 100 }))).toBe('要站在保險箱旁邊才能存取。')
    walkTo(g, 2, 1)
    const cash = g.state.money.cash
    g.commit(stashCash(g.k, g.state, { amount: 1200 }))
    expect(g.state.money.cash).toBe(cash - 1200)
    expect(readHome(g.state).bases.r_unit!.safe_cash).toBe(1200)
    expect(stashView(g.k, g.state)).toMatchObject({ safe_cash: 1200, has_safe: true, safe: 6 })
    expect(reasonOf(() => stashCash(g.k, g.state, { amount: 99999 }))).toContain('放不進')
    expect(reasonOf(() => stashCash(g.k, g.state, { amount: -2000 }))).toContain('只有')
    expect(reasonOf(() => stashCash(g.k, g.state, { amount: 0 }))).toBe('金額要是不為 0 的整數。')
    // 還有現金時不能把最後一個保險箱收起來
    expect(pickUpBlock(g.k, g.state, 'f1')).toBe('保險箱裡還有現金，先拿出來。')
    for (let i = 1; i <= 6; i++) g.commit(stashPut(g.k, g.state, { box: 'f1', item: `junk${i}` }))
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: 'junk7' }))).toBe('保險箱放不下了（6／6 種）。')
    g.commit(stashCash(g.k, g.state, { amount: -1200 }))
    expect(g.state.money.cash).toBe(cash)
    expect(readHome(g.state).bases.r_unit!.safe_cash).toBe(0)
  })

  it('暗格（改裝）：4 種；在大門以外任何一格都行；蓋好之前沒有', () => {
    const g = inHome()
    for (let i = 1; i <= 5; i++) give(g, `junk${i}`)
    g.commit(addModDraft(g.k, g.state, 'r_unit', 'hidden'))
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'hidden', item: 'junk1' }))).toContain('沒有暗格') // 施工中
    goTo(g, 5, 10)
    expect(base(g).mods).toContain('hidden')
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'hidden', item: 'junk1' }))).toBe('大門口不能開暗格，走進屋裡再開。')
    walkTo(g, 3, 3)
    for (let i = 1; i <= 4; i++) g.commit(stashPut(g.k, g.state, { box: 'hidden', item: `junk${i}` }))
    expect(reasonOf(() => stashPut(g.k, g.state, { box: 'hidden', item: 'junk5' }))).toBe('暗格放不下了（4／4 種）。')
    expect(stashView(g.k, g.state)).toMatchObject({ hidden: 4 })
    expect(hereUses(g.k, g.state)).toContainEqual({ id: 'stash', furniture: null, item: null, name: '暗格' })
  })

  it('零級的地方沒有儲物（沒有家具；版面是內建的 0 級單間，M6-people 丑 7）', () => {
    const w = make({ pack: packOf((c) => { c.residence!.push({ id: 'r_cap', name: '膠囊', district: 'd_hive', block: 'b_hive', level: 0, rent: 10 }) }) })
    w.commit(rentDraft(w.k, w.state, 'r_cap'))
    expect(stashView(w.k, w.state)).toMatchObject({ boxes: [], kinds: 0, safe: 0, has_safe: false })
    give(w, 'box')
    // 原本是「這一級沒有畫好的版面，不能擺設」；0 級用內建的 7×5 單間（home_default_l0），擺得下
    expect(placeCheck(w.k, w.state, { item: 'box', x: 1, y: 1 })).toMatchObject({ ok: true, room: 'm' })
  })
})

// ===================================================================================================================
// 站在家具旁邊能做的事
// ===================================================================================================================

describe('hereUses', () => {
  it('站在家具的四鄰格時列它的行動 id；不相鄰、不在家的地圖裡是空的', () => {
    const g = inHome()
    for (const id of ['bed1', 'box', 'desk', 'bench', 'chair', 'pod']) give(g, id)
    expect(hereUses(g.k, g.state)).toEqual([])
    put(g, 'bed1', 1, 1)
    put(g, 'box', 3, 2)
    put(g, 'desk', 2, 3)
    put(g, 'bench', 5, 2)
    put(g, 'chair', 6, 3)
    put(g, 'pod', 5, 4)
    walkTo(g, 2, 2)
    expect(hereUses(g.k, g.state).map((u) => [u.id, u.item])).toEqual([['sleep', 'bed1'], ['stash', 'box'], ['channel', 'desk']])
    walkTo(g, 4, 2)
    expect(hereUses(g.k, g.state).map((u) => [u.id, u.item])).toEqual([['stash', 'box'], ['craft', 'bench']])
    walkTo(g, 5, 3)
    expect(hereUses(g.k, g.state).map((u) => [u.id, u.furniture])).toEqual([['craft', 'f4'], ['surgery', 'f5'], ['dive', 'f6']])
    walkTo(g, 4, 1)
    expect(hereUses(g.k, g.state)).toEqual([])
  })

  it('不在家的地圖裡沒有', () => {
    const g = inHome({ enter: false })
    expect(hereUses(g.k, g.state)).toEqual([])
  })
})

// ===================================================================================================================
// 條件與效果
// ===================================================================================================================

describe('條件 at_home 的 use、home_use、home_has_item 與效果 home_take', () => {
  it('home_use { use: workshop } 在擺了工作台的那一處成立；at_home { use } 要人在那一處；搬走就不成立', () => {
    const g = inHome()
    give(g, 'bench')
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(false)
    expect(test(g, { kind: 'at_home', use: 'workshop' })).toBe(false)
    put(g, 'bench', 1, 1)
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(true)
    expect(test(g, { kind: 'home_use', use: 'workshop', base: 'r_unit' })).toBe(true)
    expect(test(g, { kind: 'home_use', use: 'workshop', base: 'r_glass' })).toBe(false)
    expect(test(g, { kind: 'at_home', use: 'workshop' })).toBe(true)
    expect(test(g, { kind: 'at_home', use: 'workshop', level_min: 1 })).toBe(true)
    expect(test(g, { kind: 'at_home', use: 'workshop', level_min: 2 })).toBe(false)
    expect(test(g, { kind: 'at_home', use: 'garage' })).toBe(false)
    stand(g, 'b_hive', 'F3')
    expect(test(g, { kind: 'at_home', use: 'workshop' })).toBe(false)
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(true) // 不問人在不在
    expect(test(g, { kind: 'home_use', use: 'workshop', base: 'here' })).toBe(true) // 人不在任何一處：看家
    stand(g, 'b_hive', 'F1')
    g.commit(pickUp(g.k, g.state, 'f1'))
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(false)
    // 格式與說明句
    expect(g.k.conditions.validate({ kind: 'home_use' } as never, 'c')).not.toEqual([])
    expect(g.k.conditions.explain({ kind: 'home_use', use: 'workshop' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toContain('工作間')
  })

  it('在一份複製的狀態上問不會改到它（前後逐位元組相同）', () => {
    const g = inHome()
    give(g, 'bench')
    put(g, 'bench', 1, 1)
    const before = JSON.stringify(g.state)
    const copy = JSON.parse(before) as GameState
    for (const c of [{ kind: 'home_use', use: 'workshop' }, { kind: 'at_home', use: 'workshop' }, { kind: 'home_has_item', item: 'ore' }]) test(g, c, copy)
    g.k.stats.stat(copy, 'pc', 'home_comfort')
    g.k.stats.stat(copy, 'pc', 'sleep_recover_pct')
    g.k.stats.stat(copy, 'pc', 'studio_slots')
    expect(JSON.stringify(copy)).toBe(before)
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('home_has_item：人所在的那一處的箱子裡有這個東西；home_take 從箱子拿走用掉（只有內建的來源能用、不夠的縮成有的）', () => {
    const g = inHome()
    give(g, 'box')
    put(g, 'box', 1, 1)
    walkTo(g, 2, 1)
    give(g, 'ore', 5)
    expect(test(g, { kind: 'home_has_item', item: 'ore' })).toBe(false)
    g.commit(stashPut(g.k, g.state, { box: 'f1', item: 'ore', qty: 5 }))
    expect(test(g, { kind: 'home_has_item', item: 'ore' })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'ore', qty: 5 })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'ore', qty: 6 })).toBe(false)
    expect(count(g, 'ore')).toBe(0)

    const res = g.k.effects.resolve([{ kind: 'home_take', item: 'ore', qty: 3 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    expect(res.lines).toEqual(['從箱子拿走 ore ×3'])
    g.commit(draft(res.changes))
    expect(readHome(g.state).bases.r_unit!.stash.f1![0]!.qty).toBe(2)
    expect(count(g, 'ore')).toBe(0) // 用掉，不進背包
    // 不夠：縮成有的
    const more = g.k.effects.resolve([{ kind: 'home_take', item: 'ore', qty: 9 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(more.clamps[0]!.notice).toContain('只有 2 個')
    g.commit(draft(more.changes))
    expect(readHome(g.state).bases.r_unit!.stash).toEqual({})
    expect(test(g, { kind: 'home_has_item', item: 'ore' })).toBe(false)
    // 沒有了：整筆拿掉
    const none = g.k.effects.resolve([{ kind: 'home_take', item: 'ore', qty: 1 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(none.changes).toEqual([])
    // AI 不能用、格式不對
    expect(g.k.effects.resolve([{ kind: 'home_take', item: 'ore', qty: 1 }], effectCtx(g.k, g.state, { source: 'ai' })).errors).not.toEqual([])
    expect(g.k.effects.resolve([{ kind: 'home_take', item: 'ore', qty: 0 }], effectCtx(g.k, g.state, { source: 'builtin' })).errors).not.toEqual([])
  })
})

// ===================================================================================================================
// 升級換實例、存檔
// ===================================================================================================================

describe('升級換實例與存檔', () => {
  it('人在裡面升級完工：換成新一級的版面，位置不動、家具的格子補丁與看過的格子都帶過去', () => {
    const g = inHome()
    give(g, 'bed2')
    put(g, 'bed2', 1, 1)
    walkTo(g, 3, 3)
    walkTo(g, 4, 6)
    const oldMap = g.state.maps.at!.map
    const seenBefore = g.state.maps.instances[oldMap]!.sheets.main!.seen.map((r) => r.split(''))
    expect(seenBefore.flat().filter((c) => c === '1').length).toBeGreaterThan(10)
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    goTo(g, 9, 10)
    expect(g.state.reports.some((r) => r.action === 'home.built')).toBe(true)
    const now = g.state.maps.at!
    expect(now.map).not.toBe(oldMap)
    expect(g.state.maps.instances[oldMap]).toBeUndefined()
    expect(now).toMatchObject({ x: 4, y: 6 })
    expect(g.state.maps.instances[now.map]!.def).toBe('home_l2')
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2]]) expect(patchAt(g, x!, y!)).toEqual({ kind: 'furniture' })
    const seenNow = g.state.maps.instances[now.map]!.sheets.main!.seen
    expect(seenNow).toHaveLength(11)
    seenBefore.forEach((row, y) => row.forEach((c, x) => { if (c === '1') expect(seenNow[y]![x]).toBe('1') }))
    expect(g.gridMove([1, 1]).status).toBe('refused') // 還是擺著床
    // 新長出來的車庫間現在擺得下東西（升級前超出地圖）
    give(g, 'plant')
    expect(placeCheck(g.k, g.state, { item: 'plant', x: 2, y: 8 }).ok).toBe(true)
  })

  it('打到一半存檔讀回來：家具與箱子都在、地圖上的格子對', () => {
    const g = inHome()
    for (const id of ['bed2', 'box', 'safe']) give(g, id)
    give(g, 'junk1', 4)
    put(g, 'bed2', 1, 1)
    put(g, 'box', 3, 1)
    put(g, 'safe', 3, 3)
    walkTo(g, 3, 2)
    g.commit(stashPut(g.k, g.state, { box: 'f2', item: 'junk1', qty: 3 }))
    g.commit(stashCash(g.k, g.state, { amount: 300 }))
    const text = g.save('manual', '2026-12-02T00:00:00Z')
    const g2 = make()
    expect(g2.load(text)).toBeNull()
    expect(readHome(g2.state).bases.r_unit!.furniture.map((f) => [f.uid, f.item, f.x, f.y])).toEqual([['f1', 'bed2', 1, 1], ['f2', 'box', 3, 1], ['f3', 'safe', 3, 3]])
    expect(readHome(g2.state).bases.r_unit!.stash).toEqual({ f2: [{ id: 'junk1', qty: 3 }] })
    expect(readHome(g2.state).bases.r_unit!.safe_cash).toBe(300)
    expect(readHome(g2.state).seq).toBe(3)
    for (const [x, y] of [[1, 1], [2, 2], [3, 1], [3, 3]]) expect(patchAt(g2, x!, y!)).toEqual({ kind: 'furniture' })
    expect(patchAt(g2, 4, 1)).toBeUndefined()
    expect(hereUses(g2.k, g2.state).map((u) => u.id)).toEqual(['sleep', 'stash', 'stash'])
    expect(stashView(g2.k, g2.state)!.boxes.map((b) => [b.id, b.used, b.reachable])).toEqual([['f2', 1, true], ['f3', 0, true]])
    expect(g2.gridMove([1, 1]).status).toBe('refused')
    expect(g2.gridMove([4, 2]).status).toBe('applied')
  })

  it('舊存檔（沒有家具的欄位）讀進來是空的；格式壞掉的家具、箱子被略過', () => {
    const g = inHome()
    const home = JSON.parse(JSON.stringify(g.state.ext.home)) as Rec
    delete home.bases.r_unit.furniture
    delete home.bases.r_unit.stash
    g.state.ext.home = home
    expect(base(g)).toMatchObject({ furniture: [], rooms: {}, stash: {}, safe_cash: 0 })
    home.bases.r_unit.furniture = [{ uid: 'f1', item: 'plant', sheet: 'main', x: 1, y: 1, rot: 45 }, { uid: 'f2', item: 'plant', sheet: 'main', x: 1, y: 1, rot: 0 }, { uid: 'f2', item: 'plant', sheet: 'main', x: 2, y: 1, rot: 0 }, 7]
    home.bases.r_unit.stash = { f2: [{ id: 'junk1', qty: -1 }, { id: 'junk2', qty: 2 }], f3: 'x' }
    g.state.ext.home = home
    expect(base(g).furniture.map((f) => f.uid)).toEqual(['f2'])
    expect(base(g).stash).toEqual({ f2: [{ id: 'junk2', qty: 2 }] })
    expect(hasUse(g.k, g.state, base(g), 'bedroom')).toBe(false)
  })
})

// ===================================================================================================================
// 搬家的費用看家具件數
// ===================================================================================================================

describe('搬家：請人搬按家具件數收費', () => {
  it('每件 50（move_hired_each）；家具搬到新家的待擺放清單（M5-home-links，使用者 2026-12-02）', () => {
    const g = make()
    g.commit(rentDraft(g.k, g.state, 'r_unit'))
    g.commit(rentDraft(g.k, g.state, 'r_glass'))
    stand(g, 'b_hive', 'F1')
    g.commit(enterDraft(g.k, g.state))
    give(g, 'plant', 3)
    put(g, 'plant', 1, 1)
    put(g, 'plant', 2, 1)
    put(g, 'plant', 3, 1)
    g.commit(exitDraft(g.k, g.state))
    const cred = g.state.money.cred
    g.commit(setMainDraft(g.k, g.state, 'r_glass', { hire: true }))
    expect(g.state.money.cred).toBe(cred - 150)
    expect(readHome(g.state).bases.r_unit!.furniture).toHaveLength(0)
    expect(readHome(g.state).bases.r_glass!.pending).toHaveLength(3)
  })
})

// ===================================================================================================================
// 0hs W9：自己的家每一格都是看過的（進門不必重新探索、擺設時看得到整個房間）。不變式 3106
// ===================================================================================================================

describe('0hs 自己的家全亮', () => {
  const allSeen = (g: G) => {
    const inst = g.state.maps.instances[g.state.maps.at!.map]!
    for (const [id, sh] of Object.entries(inst.sheets)) expect(sh.seen.every((row) => !row.includes('0')), `${id} 還有沒看過的格子`).toBe(true)
    return inst
  }

  it('一進門整張圖都是看過的，gridView 的格子沒有空的', () => {
    const g = inHome()
    allSeen(g)
    const view = g.gridView()!
    expect(view.cells.flat().every((c) => c !== null)).toBe(true)
  })

  // 不變式 3109：穿著、戴著、帶著的東西不能存進置物箱（0hs／0fj）
  it('出門再進門還是全亮（新的實例不會回到只看得到門口）', () => {
    const g = inHome()
    g.commit(exitDraft(g.k, g.state))
    g.commit(enterDraft(g.k, g.state))
    allSeen(g)
  })

  it('0fj 穿著中的東西存不進箱子（先脫下來）；穿了一件、有三個時只能放兩個；脫下之後放得進去', () => {
    const g = inHome()
    give(g, 'box')
    put(g, 'box', 1, 1)
    walkTo(g, 2, 1)
    give(g, 'junk1', 3)
    give(g, 'junk2', 1)
    g.state.actors.pc!.ext.gear = { worn: { upper: 'junk2' }, acc: {}, carry: {} }
    const req = (item: string, qty: number) => ({ box: 'f1', item, qty })
    expect(stashPutBlock(g.k, g.state, req('junk2', 1))).toContain('先脫下來')
    expect(reasonOf(() => stashPut(g.k, g.state, req('junk2', 1)))).toContain('正穿戴在身上')
    g.state.actors.pc!.ext.gear = { worn: { upper: 'junk1' }, acc: {}, carry: {} }
    expect(stashPutBlock(g.k, g.state, req('junk1', 3))).toContain('能放的只有 2 個')
    expect(stashPutBlock(g.k, g.state, req('junk1', 2))).toBeNull()
    g.state.actors.pc!.ext.gear = { worn: {}, acc: {}, carry: {} }
    expect(stashPutBlock(g.k, g.state, req('junk2', 1))).toBeNull()
  })

  it('0id 不在隊裡的夥伴（留在別處的）穿著的東西也存不進箱子（人不在身邊也一樣）；主角不在家時存不了', () => {
    const g = inHome()
    give(g, 'box')
    put(g, 'box', 1, 1)
    walkTo(g, 2, 1)
    give(g, 'junk1', 2)
    g.state.actors.mate = { ...g.state.actors.pc!, id: 'mate', name: '奈奈', ext: { gear: { worn: { upper: 'junk1' }, acc: {}, carry: {} } } } as never
    expect(g.state.party).not.toContain('mate')
    const req = { box: 'f1', item: 'junk1', qty: 2 }
    expect(stashPutBlock(g.k, g.state, req)).toContain('能放的只有 1 個')
    expect(stashPutBlock(g.k, g.state, { ...req, qty: 1 })).toBeNull()
    g.state.actors.mate!.ext.gear = { worn: {}, acc: {}, carry: {} }
    expect(stashPutBlock(g.k, g.state, req)).toBeNull()
    walkTo(g, 4, 0)
    g.commit(exitDraft(g.k, g.state))
    expect(stashPutBlock(g.k, g.state, req)).toContain('先進門')
  })

  it('升級換成新一級的版面後新長出來的格子也全亮', () => {
    const g = inHome()
    g.commit(upgradeDraft(g.k, g.state, 'r_unit'))
    goTo(g, 9, 10)
    allSeen(g)
  })
})
