// 驗收測試：dev/work/M6-sites-core.md（cpp-architect 角色）。
// 核心給要地、任務區域與固定子網的接縫：地圖實例的 place 與 placeOf、placeMatch／placeProblems 的 site、area、net（樓層與標記）、
// site／area 兩種地圖、四種新格子（M、P、L、R）、換圖的掛點 onSheet、照明的掛點 lightOf、手畫的網內圖導出節點圖（analyzeNetSheet）。
// 規格：DATA 14.4 節；dev/adr/0021 文末 W93～W97、W104、W105、W110、W113；使用者 2026-12-03 的裁決（dev/status.md 文末）。
// 內容用測試自帶的最小假資料：一張 site 種類的三層地圖、一張 area 種類的兩層地圖、兩張手畫的網內圖。

import { describe, expect, it } from 'vitest'
import type { Feature, GameState, GenNode, GenSpec, GridSheetCtx, PlaceWhere, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import {
  CELL_TRAITS, ContentRegistry, DEFAULT_LEGEND, FIXED_NET_TRAPS, MAP_PLACE_WHERES, NET_LEGEND, SITE_MAP_KINDS, Sheet, analyzeNetSheet, clone, createKernel,
  fixedNetProblems, generateSheet, isSiteMapKind, markersInLayout, openMap, placeMatch, placeOf, placeProblems, seedRand, specialMapProblems, validateState,
} from '../../src'
import { makeGame, stateHash } from '../../src/testkit'

// ---- 測試自帶的地圖 ----------------------------------------------------------------------------------------------------------

/** 標記照版面數出來寫進 cells（每一個要有 name）。 */
function withCells(def: Omit<SheetDef, 'cells'>): SheetDef {
  return { ...def, cells: markersInLayout(def as SheetDef).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })) }
}

// 要地 s1 的地圖：三層，樓梯一路接上去；四種新格子各一個（潛伏點 M、陷阱 P、藏匿點 L、休息點 R）；沒有遭遇點
const LOBBY = withCells({ id: 'lobby', name: '一樓大廳', size: [5, 3], layout: ['#####', 'E.M.<', '#####'], links: [{ at: [[4, 1]], to: 'mid' }] })
const MID = withCells({ id: 'mid', name: '二樓', size: [5, 3], layout: ['#####', '>.P.<', '#####'], links: [{ at: [[0, 1]], to: 'lobby' }, { at: [[4, 1]], to: 'top' }] })
const TOP = withCells({ id: 'top', name: '頂樓', size: [5, 3], layout: ['#####', '>.L.R', '#####'], links: [{ at: [[0, 1]], to: 'mid' }] })
const SITE_MAP: SpecialMapEntry = { id: 'map_s1', kind: 'site', size: [5, 3], sheets: [LOBBY, MID, TOP] }

// 任務區域 a1 的地圖：兩層，第一層整張沒有燈
const DRAIN = withCells({ id: 'drain', name: '排水道', size: [7, 3], layout: ['#######', 'E.....<', '#######'], links: [{ at: [[6, 1]], to: 'pit' }], dark: true })
const PIT = withCells({ id: 'pit', name: '集水井', size: [7, 3], layout: ['#######', '>.....#', '#######'], links: [{ at: [[0, 1]], to: 'drain' }] })
const AREA_MAP: SpecialMapEntry = { id: 'map_a1', kind: 'area', size: [7, 3], sheets: [DRAIN, PIT] }

/** 手畫的網內圖（照網內的圖例畫）。 */
const netSheet = (id: string, layout: string[], over: Partial<SheetDef> = {}): SheetDef =>
  withCells({ id, name: `網內 ${id}`, size: [layout[0]!.length, layout.length], layout, legend: NET_LEGEND, ...over })

// 第一張：E 往下走較近，但要踩過警報碎片 w；上面那條較遠、經過一段會斷的鏈路 x。出口是 g
const NA = ['#########', '#E.x.a..#', '#.#####.#', '#..w.f.g#', '#########']
// 第二張：沒有 g（出口是離入口最遠、不是陷阱的節點 p1）；左下是迴圈碎片 o；(3,3) 是沒有標記的岔路口
const NB = ['#######', '#E.c..#', '#.#.#.#', '#o..p.#', '#######']

// 固定子網 nm_fixed 的地圖：三張（第一張當成前面接的一段路線，place.sheets 只列後兩張）
const NET_MAP: SpecialMapEntry = { id: 'map_nm', kind: 'subnet', size: [9, 5], sheets: [netSheet('l1', NA), netSheet('l2', NA), netSheet('l3', NA)] }
// 群落的地圖：一張
const COLONY_MAP: SpecialMapEntry = { id: 'map_colony', kind: 'subnet', size: [7, 5], sheets: [netSheet('c1', NB)] }

const MAPS = [{ id: 'maps', content: { special_map: [SITE_MAP, AREA_MAP, NET_MAP, COLONY_MAP] } }]

const draft = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v)
    Object.freeze(o)
  }
  return o
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('地圖實例的 place：openMap 記下這份實例是哪一個地點；map.open 查形狀與圖', () => {
  it('沒寫 sheets：照定義的順序列出全部的圖；寫了照寫的；沒寫 place 的實例沒有這個欄位', () => {
    const { game } = makeGame({ content: MAPS })
    game.enterMap('map_s1', { place: { where: 'site', id: 's1' } })
    expect(game.state.maps.instances.m1!.place).toEqual({ where: 'site', id: 's1', sheets: ['lobby', 'mid', 'top'] })
    game.enterMap('map_nm', { place: { where: 'net', id: 'nm_fixed', sheets: ['l2', 'l3'] } })
    expect(game.state.maps.instances.m2!.place).toEqual({ where: 'net', id: 'nm_fixed', sheets: ['l2', 'l3'] })
    game.enterMap('map_s1')
    expect('place' in game.state.maps.instances.m3!).toBe(false)
    expect([...MAP_PLACE_WHERES]).toEqual(['site', 'area', 'net'])
  })

  it('sheets 寫了定義裡沒有的圖、where 寫錯、空陣列、重複：map.open 擋下，狀態不變', () => {
    const { game } = makeGame({ content: MAPS })
    const before = stateHash(game.state)
    const bad: Array<[unknown, RegExp]> = [
      [{ where: 'site', id: 's1', sheets: ['lobby', 'roof'] }, /place\.sheets 的 roof 不是這份地圖的圖/],
      [{ where: 'room', id: 's1' }, /place\.where 要是 site、area、net 其中一種（拿到 room）/],
      [{ where: 'site', id: 's1', sheets: [] }, /place\.sheets 要是非空的陣列，每一個是圖的 id/],
      [{ where: 'site', id: 's1', sheets: ['mid', 'mid'] }, /place\.sheets 不能重複/],
      [{ where: 'site', id: '' }, /place\.id 要是非空字串/],
    ]
    for (const [place, re] of bad) {
      expect(() => game.enterMap('map_s1', { place: place as never }), JSON.stringify(place)).toThrow(re)
      expect(stateHash(game.state)).toBe(before)
    }
  })

  it('自己帶定義的實例（gen）：place.sheets 照 gen 的圖查', () => {
    const { game } = makeGame({ content: MAPS })
    const own = { ...clone(COLONY_MAP), id: 'gen_colony' }
    const ok = openMap(game.k, game.state, own, { place: { where: 'net', id: 'colony_x' } })
    expect(ok.changes[0]).toMatchObject({ op: 'map.open', instance: { place: { where: 'net', id: 'colony_x', sheets: ['c1'] } } })
    const bad = openMap(game.k, game.state, own, { place: { where: 'net', id: 'colony_x', sheets: ['l2'] } })
    expect(() => game.commit(draft(bad.changes))).toThrow(/place\.sheets 的 l2 不是這份地圖的圖/)
  })

  it('存檔的驗證：形狀壞了抓得到；讀檔之後 place 原樣、placeMatch 照樣成立', () => {
    const { game } = makeGame({ content: MAPS })
    game.enterMap('map_s1', { place: { where: 'site', id: 's1' } })
    expect(validateState(clone(game.state))).toEqual([])
    const broken = clone(game.state) as unknown as { maps: { instances: Record<string, { place: unknown }> } }
    broken.maps.instances.m1!.place = { where: 'room', id: 's1', sheets: ['lobby'] }
    expect(validateState(broken)).toContain('maps.instances.m1：place.where 要是 site、area、net 其中一種（拿到 room）')
    const text = game.save()
    const other = makeGame({ content: MAPS }).game
    expect(other.load(text)).toBeNull()
    expect(other.state.maps.instances.m1!.place).toEqual({ where: 'site', id: 's1', sheets: ['lobby', 'mid', 'top'] })
    expect(placeMatch(other.state, { where: 'site', site: 's1', floor: 1 })).toBe(true)
  })
})

describe('placeOf 與 placeMatch 的 site、area、net：看站的地圖實例的 place', () => {
  /** 站在要地 s1 的第 2 層（mid）。 */
  function atMid() {
    const { game } = makeGame({ content: MAPS })
    game.enterMap('map_s1', { place: { where: 'site', id: 's1' } })
    expect(game.gridMove([4, 1]).status).toBe('applied')
    expect(game.state.maps.at).toMatchObject({ sheet: 'mid', x: 0, y: 1 })
    return game
  }

  it('站在 s1 的第 2 層：placeOf 給 { site, s1, 第 2 層, mid }；site 不寫樓層、寫 2、寫 mid、寫 [1, 2] 都成立', () => {
    const game = atMid()
    expect(placeOf(game.state)).toEqual({ where: 'site', id: 's1', floor: 2, sheet: 'mid' })
    for (const w of [{ site: 's1' }, { site: 's1', floor: 2 }, { site: 's1', floor: 'mid' }, { site: 's1', floor: [1, 2] }, { site: 's1', floor: ['top', 'mid'] }, { site: 's1', floor: 2, marker: 'R1' }]) {
      expect(placeMatch(game.state, { where: 'site', ...w } as PlaceWhere), JSON.stringify(w)).toBe(true)
    }
  })

  it('不成立的：floor 3、別層的 id、別的要地、同 id 的任務區域或網內地點；格式壞的 floor 也是 false', () => {
    const game = atMid()
    const no: PlaceWhere[] = [
      { where: 'site', site: 's1', floor: 3 }, { where: 'site', site: 's1', floor: 'top' }, { where: 'site', site: 's1', floor: [1, 3] }, { where: 'site', site: 's2' },
      { where: 'area', area: 's1' }, { where: 'net', net: 's1' }, { where: 'site', site: 's1', floor: [] },
      { where: 'site', site: 's1', floor: 0 }, { where: 'site', site: 's1', floor: '' }, { where: 'site', site: '' },
    ]
    for (const w of no) expect(placeMatch(game.state, w), JSON.stringify(w)).toBe(false)
  })

  it('不在格子地圖上、站在沒有 place 的實例上：都不成立（placeOf 是 null）', () => {
    const game = atMid()
    game.commit(draft([{ op: 'map.at', to: null }]))
    expect(placeOf(game.state)).toBeNull()
    expect(placeMatch(game.state, { where: 'site', site: 's1' })).toBe(false)
    game.enterMap('map_s1')
    expect(placeOf(game.state)).toBeNull()
    expect(placeMatch(game.state, { where: 'site', site: 's1' })).toBe(false)
    expect(placeMatch(game.state, { where: 'site', site: 's1', floor: 1 })).toBe(false)
  })

  it('任務區域：站在 a1 第 1 層成立 area 與 floor 1、drain；寫成 site 不成立', () => {
    const { game } = makeGame({ content: MAPS })
    game.enterMap('map_a1', { place: { where: 'area', id: 'a1' } })
    expect(placeMatch(game.state, { where: 'area', area: 'a1' })).toBe(true)
    expect(placeMatch(game.state, { where: 'area', area: 'a1', floor: 1 })).toBe(true)
    expect(placeMatch(game.state, { where: 'area', area: 'a1', floor: 'drain' })).toBe(true)
    expect(placeMatch(game.state, { where: 'area', area: 'a1', floor: 2 })).toBe(false)
    expect(placeMatch(game.state, { where: 'site', site: 'a1' })).toBe(false)
  })

  it('純函式：呼叫前後狀態逐位元組相同（深層凍結的狀態也不丟錯）', () => {
    const game = atMid()
    const s = clone(game.state)
    const before = stateHash(s)
    const json = JSON.stringify(s)
    deepFreeze(s)
    for (const w of [{ where: 'site', site: 's1', floor: [1, 'mid'] }, { where: 'area', area: 'a1' }, { where: 'net', net: 'nm_fixed', floor: 1 }] as PlaceWhere[]) placeMatch(s, w)
    placeOf(s)
    expect(stateHash(s)).toBe(before)
    expect(JSON.stringify(s)).toBe(json)
  })
})

describe('placeMatch 的 net：網內的街區照舊；固定子網與群落看地圖實例', () => {
  const at = (block: string): GameState => {
    const { game } = makeGame()
    game.state.location = { district: 'net_main', block }
    return game.state
  }

  it('網內的街區（location.block）照舊；寫了 floor 就不是街區那一條', () => {
    expect(placeMatch(at('net_street_1'), { where: 'net', net: 'net_street_1' })).toBe(true)
    expect(placeMatch(at('net_street_2'), { where: 'net', net: 'net_street_1' })).toBe(false)
    expect(placeMatch(at('net_street_1'), { where: 'net', net: 'net_street_1', floor: 1 })).toBe(false)
  })

  it('固定子網：place.sheets 只列後兩張，站在第一張不成立；換到第二張成立（它是第 1 層）', () => {
    const { game } = makeGame({ content: MAPS })
    game.enterMap('map_nm', { place: { where: 'net', id: 'nm_fixed', sheets: ['l2', 'l3'] } })
    expect(game.state.maps.at).toMatchObject({ sheet: 'l1' })
    expect(placeOf(game.state)).toBeNull()
    expect(placeMatch(game.state, { where: 'net', net: 'nm_fixed' })).toBe(false)
    game.commit(draft([{ op: 'map.at', to: { map: 'm1', sheet: 'l2', x: 1, y: 1 } }]))
    expect(placeOf(game.state)).toEqual({ where: 'net', id: 'nm_fixed', floor: 1, sheet: 'l2' })
    expect(placeMatch(game.state, { where: 'net', net: 'nm_fixed' })).toBe(true)
    expect(placeMatch(game.state, { where: 'net', net: 'nm_fixed', floor: 1 })).toBe(true)
    expect(placeMatch(game.state, { where: 'net', net: 'nm_fixed', floor: 'l2' })).toBe(true)
    expect(placeMatch(game.state, { where: 'net', net: 'nm_fixed', floor: 2 })).toBe(false)
    expect(placeMatch(game.state, { where: 'site', site: 'nm_fixed' })).toBe(false)
  })
})

describe('placeProblems 的 site、area、net：id、樓層與標記', () => {
  const content = (): ContentRegistry => {
    const c = createKernel().content
    for (const kind of ['site', 'area', 'block', 'net_map', 'net_site']) c.defineKind({ kind, owner: 'test', validate: () => [] })
    c.load('special_map', [SITE_MAP, AREA_MAP, NET_MAP, COLONY_MAP])
    c.load('site', [{ id: 's1', map: 'map_s1' }, { id: 's_nomap' }])
    c.load('area', [{ id: 'a1', map: 'map_a1' }])
    c.load('block', [{ id: 'net_street_1', kind: 'block', facilities: {} }, { id: 'dup', kind: 'block', facilities: {} }])
    c.load('net_map', [{ id: 'nm_fixed', map: 'map_nm' }, { id: 'dup', map: 'map_nm' }])
    c.load('net_site', [{ id: 'colony_x', colony: { map: 'map_colony' } }, { id: 'colony_y', colony: {}, map: 'map_colony' }, { id: 'ns_plain', map: 'map_colony' }])
    return c
  }

  it('寫對的沒有問題（樓層整數、id、陣列；標記在那一層；群落讀 colony.map，沒有就讀 map）', () => {
    const c = content()
    for (const w of [
      { where: 'site', site: 's1' }, { where: 'site', site: 's1', floor: 3 }, { where: 'site', site: 's1', floor: 'mid' }, { where: 'site', site: 's1', floor: [1, 'top'] },
      { where: 'site', site: 's1', floor: 2, marker: 'P1' }, { where: 'site', site: 's1', floor: 'top', marker: 'R1' }, { where: 'site', site: 's_nomap' },
      { where: 'area', area: 'a1', floor: 2 }, { where: 'area', area: 'a1', floor: 'drain', marker: 'E1' },
      { where: 'net', net: 'net_street_1' }, { where: 'net', net: 'nm_fixed', floor: 3, marker: 'g1' }, { where: 'net', net: 'colony_x', floor: 'c1', marker: 'p1' },
      { where: 'net', net: 'colony_y', floor: 1 },
    ]) expect(placeProblems(c, w), JSON.stringify(w)).toEqual([])
  })

  it('查不到的 site、area、net 各一條（沒有 colony 的 net_site 不是群落）', () => {
    const c = content()
    expect(placeProblems(c, { where: 'site', site: 'nope' })).toEqual(['查不到要地 nope'])
    expect(placeProblems(c, { where: 'area', area: 'nope' })).toEqual(['查不到任務區域 nope'])
    expect(placeProblems(c, { where: 'net', net: 'nope' })).toEqual(['查不到內海的固定區 nope（要是網內的街區、固定子網或群落）'])
    expect(placeProblems(c, { where: 'net', net: 'ns_plain' })).toEqual(['查不到內海的固定區 ns_plain（要是網內的街區、固定子網或群落）'])
  })

  it('floor 超出範圍、不是那張地圖的圖各一條；陣列裡壞的一個一條', () => {
    const c = content()
    expect(placeProblems(c, { where: 'site', site: 's1', floor: 4 })).toEqual(['floor 4 超出要地 s1 的樓層（1～3）'])
    expect(placeProblems(c, { where: 'site', site: 's1', floor: 'roof' })).toEqual(['要地 s1 沒有 roof 這一層（有 lobby、mid、top）'])
    expect(placeProblems(c, { where: 'site', site: 's1', floor: [1, 5] })).toEqual(['floor 5 超出要地 s1 的樓層（1～3）'])
    expect(placeProblems(c, { where: 'area', area: 'a1', floor: 'lobby' })).toEqual(['任務區域 a1 沒有 lobby 這一層（有 drain、pit）'])
    expect(placeProblems(c, { where: 'net', net: 'nm_fixed', floor: 4 })).toEqual(['floor 4 超出固定子網 nm_fixed 的樓層（1～3）'])
    expect(placeProblems(c, { where: 'net', net: 'colony_x', floor: 2 })).toEqual(['floor 2 超出群落 colony_x 的樓層（1～1）'])
  })

  it('marker 不在那一層一條；marker 沒配單一的 floor 一條', () => {
    const c = content()
    expect(placeProblems(c, { where: 'site', site: 's1', floor: 1, marker: 'P1' })).toEqual(['要地 s1 的 lobby 沒有標記 P1'])
    expect(placeProblems(c, { where: 'site', site: 's1', marker: 'M1' })).toEqual(['marker 要和單一的 floor（一個整數或一個樓層的 id，不是陣列）一起寫'])
    expect(placeProblems(c, { where: 'site', site: 's1', floor: [1], marker: 'M1' })).toEqual(['marker 要和單一的 floor（一個整數或一個樓層的 id，不是陣列）一起寫'])
    expect(placeProblems(c, { where: 'site', site: 's1', floor: 1, marker: '' })).toEqual(['marker 要是標記的 id（非空字串）'])
  })

  it('net 的 id 撞名一條；網內的街區寫 floor 一條；地點沒有地圖卻寫樓層一條', () => {
    const c = content()
    expect(placeProblems(c, { where: 'net', net: 'dup' })).toEqual(['網內的地名 dup 同時是網內的街區、固定子網，任務點分不出是哪一個'])
    expect(placeProblems(c, { where: 'net', net: 'net_street_1', floor: 1 })).toEqual(['net_street_1 是網內的街區，不能寫 floor、marker（街區只有一層）'])
    expect(placeProblems(c, { where: 'site', site: 's_nomap', floor: 1 })).toEqual(['要地 s_nomap 的地圖（map）查不到，不能寫 floor、marker'])
  })

  it('內容種類沒有人定義：網內地點三種都沒有一條；寫了樓層卻沒有地圖的種類一條', () => {
    expect(placeProblems(new ContentRegistry(), { where: 'net', net: 'x' })).toEqual(['還沒有網內地點的內容種類（block、net_map、net_site），查不到 x'])
    const c = new ContentRegistry()
    c.defineKind({ kind: 'site', owner: 'test', validate: () => [] })
    c.load('site', [{ id: 's1', map: 'map_s1' }])
    expect(placeProblems(c, { where: 'site', site: 's1' })).toEqual([])
    expect(placeProblems(c, { where: 'site', site: 's1', floor: 1 })).toEqual(['還沒有地圖的內容種類（special_map），查不到要地 s1 的樓層'])
  })
})

describe('site、area 兩種地圖與四種新格子', () => {
  it('site、area 是要地的地圖種類；沒有遭遇點照樣過（別的種類要兩個）', () => {
    expect([...SITE_MAP_KINDS]).toEqual(['site', 'area'])
    expect(isSiteMapKind('site') && isSiteMapKind('area')).toBe(true)
    expect(isSiteMapKind('office_small')).toBe(false)
    expect(specialMapProblems(SITE_MAP as unknown as Record<string, unknown>)).toEqual([])
    expect(specialMapProblems(AREA_MAP as unknown as Record<string, unknown>)).toEqual([])
    expect(specialMapProblems({ ...SITE_MAP, kind: 'office_small' } as unknown as Record<string, unknown>).join()).toMatch(/每一張至少要有 2 個遭遇點/)
  })

  it('畫了設施 F 或撤離點 X：各一條原因（一張圖一種一句）', () => {
    const f = withCells({ ...LOBBY, layout: ['#####', 'E.F.<', '#####'] })
    const x = withCells({ ...LOBBY, layout: ['#####', 'E.X.<', '#####'] })
    const both = withCells({ ...LOBBY, layout: ['#####', 'EFX.<', '#####'] })
    const p = (sheet: SheetDef, kind = 'site') => specialMapProblems({ ...SITE_MAP, kind, sheets: [sheet, MID, TOP] } as unknown as Record<string, unknown>)
    expect(p(f)).toEqual(['sheets/lobby：要地與任務區域的地圖不能畫設施（F）：人在裡面時街區的設施記在 state.location.facility，同名的標記會讓別的功能以為人站在那個設施上。'])
    expect(p(x, 'area')).toEqual(['sheets/lobby：要地與任務區域的地圖不能畫撤離點（X）：探索會把它當成離開委託副本的出口；要地與任務區域從入口 E 出去。'])
    expect(p(both)).toHaveLength(2)
  })

  it('M、P、L、R：預設圖例是 lurk、snare、cache、rest_spot；走得上去、看得穿、是標記；markersInLayout 給 M1、P1、L1、R1', () => {
    expect([DEFAULT_LEGEND.M, DEFAULT_LEGEND.P, DEFAULT_LEGEND.L, DEFAULT_LEGEND.R]).toEqual(['lurk', 'snare', 'cache', 'rest_spot'])
    for (const [kind, mark] of [['lurk', 'M'], ['snare', 'P'], ['cache', 'L'], ['rest_spot', 'R']] as const) expect(CELL_TRAITS[kind], kind).toEqual({ walk: true, see: true, mark })
    const def = withCells({ id: 'four', name: '四種', size: [6, 3], layout: ['######', 'EMPLR#', '######'] })
    expect(markersInLayout(def).map((m) => [m.id, m.at])).toEqual([['E1', [0, 1]], ['M1', [1, 1]], ['P1', [2, 1]], ['L1', [3, 1]], ['R1', [4, 1]]])
    const s = new Sheet(def)
    for (let x = 1; x <= 4; x++) expect(s.walkable(x, 1)).toBe(true)
    expect(s.markerAt(2, 1)).toMatchObject({ id: 'P1', mark: 'P' })
  })
})

describe('換圖的掛點 onSheet', () => {
  interface Seen { sheet: string; from: string; x: number; place: unknown; def: string }
  const hook = (seen: Seen[], answer = true): Feature => ({
    id: 'floors',
    install(k) {
      k.grid.onSheet('floors', (ctx: GridSheetCtx & { from: string }) => {
        seen.push({ sheet: ctx.at.sheet, from: ctx.from, x: ctx.at.x, place: ctx.instance.place, def: ctx.sheet.def.id })
        if (answer) return { triggers: [{ point: 'floor.enter', where: { sheet: ctx.at.sheet, from: ctx.from } }], line: '樓梯間很暗。' }
      })
    },
  })

  it('走上樓梯換到第 2 層：拿到的 ctx 是第 2 層與落腳的那一格、from 是一樓、instance 帶 place；給的觸發點與那一句出現在這一步的報告', () => {
    const seen: Seen[] = []
    const { game } = makeGame({ content: MAPS, features: [hook(seen)] })
    game.enterMap('map_s1', { place: { where: 'site', id: 's1' } })
    const r = game.gridMove([4, 1])
    expect(r.status).toBe('applied')
    expect(seen).toEqual([{ sheet: 'mid', from: 'lobby', x: 0, place: { where: 'site', id: 's1', sheets: ['lobby', 'mid', 'top'] }, def: 'mid' }])
    expect(r.reports[0]!.triggers).toEqual([{ point: 'floor.enter', where: { sheet: 'mid', from: 'lobby' } }])
    expect(r.reports[0]!.outcome.summary).toBe('走了 4 格。到了二樓。樓梯間很暗。')
    // 沒換圖的一步不問
    seen.length = 0
    game.gridMove('east')
    expect(seen).toEqual([])
  })

  it('沒有人回答時：報告與狀態和沒有掛這個點逐位元組相同', () => {
    const run = (features: Feature[]) => {
      const { game } = makeGame({ content: MAPS, features })
      game.enterMap('map_s1', { place: { where: 'site', id: 's1' } })
      const r = game.gridMove([4, 1])
      game.gridMove('east')
      return { reports: JSON.stringify(r.reports), hash: stateHash(game.state) }
    }
    const seen: Seen[] = []
    const plain = run([])
    const quiet = run([hook(seen, false)])
    expect(seen).toHaveLength(1)
    expect(quiet).toEqual(plain)
  })
})

describe('照明的掛點 lightOf：只能把視野調遠', () => {
  const lamp = (value: unknown, log: unknown[] = []): Feature => ({
    id: 'lamp',
    install(k) {
      k.grid.lightOf('lamp', (ctx) => {
        log.push(ctx.instance.place)
        return value as number
      })
    },
  })
  const enter = (features: Feature[], sheet?: string) => {
    const { game } = makeGame({ content: MAPS, features })
    game.enterMap('map_a1', { place: { where: 'area', id: 'a1' }, ...(sheet ? { sheet } : {}) })
    return game
  }

  it('dark 的圖視野 1；回答 3 → 3（看過的格子也照 3）；回答 0、−1、NaN → 仍是 1；12 夾到 9、2.7 取 2', () => {
    const dark = enter([])
    expect(dark.gridView()!.sight).toBe(1)
    expect(dark.gridView()!.cells[1]![1]).not.toBeNull()
    expect(dark.gridView()!.cells[1]![2]).toBeNull()
    const log: unknown[] = []
    const lit3 = enter([lamp(3, log)])
    expect(lit3.gridView()!.sight).toBe(3)
    expect(lit3.gridView()!.cells[1]![3]).not.toBeNull()
    expect(lit3.gridView()!.cells[1]![4]).toBeNull()
    // openMap 問的那一次拿到的是還沒提交的實例（帶著 place）
    expect(log[0]).toEqual({ where: 'area', id: 'a1', sheets: ['drain', 'pit'] })
    for (const v of [0, -1, Number.NaN, undefined, '4']) expect(enter([lamp(v)]).gridView()!.sight, String(v)).toBe(1)
    expect(enter([lamp(12)]).gridView()!.sight).toBe(9)
    expect(enter([lamp(2.7)]).gridView()!.sight).toBe(2)
  })

  it('亮的圖（5）回答 3 → 仍是 5；走路時看過的格子也用它', () => {
    expect(enter([], 'pit').gridView()!.sight).toBe(5)
    expect(enter([lamp(3)], 'pit').gridView()!.sight).toBe(5)
    const game = enter([lamp(3)])
    expect(game.gridMove('east').status).toBe('applied')
    expect(game.gridView()!.cells[1]![4]).not.toBeNull()
    expect(game.gridView()!.cells[1]![5]).toBeNull()
  })
})

describe('手畫的網內圖：analyzeNetSheet 導出節點圖、fixedNetProblems 查版面', () => {
  const pairs = (edges: Array<{ a: string; b: string }>) => edges.map((e) => [e.a, e.b].sort().join('-')).sort()

  it('第一張：五個節點（E1、a1、w1、f1、g1）、五條鏈路、經過 x 的那一條會斷；safe_path 繞過 w 走上面', () => {
    expect(fixedNetProblems(netSheet('l1', NA))).toEqual([])
    const r = analyzeNetSheet(netSheet('l1', NA))
    expect(r.graph.nodes.map((n) => [n.id, n.kind, n.depth, !!n.trap])).toEqual([
      ['E1', 'entry', 0, false], ['a1', 'net_archive', 4, false], ['w1', 'net_alarm', 4, true], ['f1', 'net_foe', 6, false], ['g1', 'net_gate', 8, false],
    ])
    expect(pairs(r.graph.edges)).toEqual(['E1-a1', 'E1-w1', 'a1-g1', 'f1-g1', 'f1-w1'])
    expect(r.graph.edges.filter((e) => e.fragile).map((e) => [e.a, e.b].sort().join('-'))).toEqual(['E1-a1'])
    expect(r.graph.edges.some((e) => e.oneway)).toBe(false)
    expect(r.safe_path).toEqual([[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [7, 2], [7, 3]])
    expect(r.hidden).toEqual([])
    expect(r.sheet).toEqual(netSheet('l1', NA))
    expect([...FIXED_NET_TRAPS]).toEqual(['net_alarm', 'net_loop'])
  })

  it('第二張：沒有標記的岔路口是 n1；沒有 g 時出口是最遠、不是陷阱的節點 p1；safe_path 繞過 o', () => {
    const r = analyzeNetSheet(netSheet('c1', NB))
    expect(r.graph.nodes.map((n) => [n.id, n.at, n.depth, !!n.trap])).toEqual([
      ['E1', [1, 1], 0, false], ['c1', [3, 1], 2, false], ['o1', [1, 3], 2, true], ['n1', [3, 3], 4, false], ['p1', [4, 3], 5, false],
    ])
    expect(pairs(r.graph.edges)).toEqual(['E1-c1', 'E1-o1', 'c1-n1', 'c1-p1', 'n1-o1', 'n1-p1'])
    expect(r.graph.edges.some((e) => e.fragile || e.oneway)).toBe(false)
    expect(r.safe_path).toEqual([[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [4, 3]])
  })

  it('同一份版面跑兩次結果相同；不改傳進來的定義', () => {
    const def = netSheet('l1', NA)
    const json = JSON.stringify(def)
    expect(analyzeNetSheet(def)).toEqual(analyzeNetSheet(def))
    expect(JSON.stringify(def)).toBe(json)
  })

  it('有 v、兩個 E、斷開的格子、到不了出口各一條問題；不合格的 analyzeNetSheet 丟錯', () => {
    const one = (layout: string[]) => fixedNetProblems(netSheet('bad', layout))
    expect(one(['#######', '#E.v.g#', '#######'])).toEqual(['sheets/bad：3,1 是單向的鏈路（v）：固定子網還不能畫單向的鏈路。'])
    expect(one(['#######', '#E.g.E#', '#######'])).toEqual(['sheets/bad：入口 E 要恰好一個（有 2 個）'])
    expect(one(['#######', '#E.g###', '#####.#', '#######'])).toEqual(['sheets/bad：5,2（floor）從入口走不到'])
    expect(one(['#######', '#E.g###', '#####f#', '#######'])).toEqual(['sheets/bad：5,2（net_foe）從入口連不到'])
    expect(one(['#######', '#E.w.g#', '#######'])).toEqual(['sheets/bad：從入口到出口（g1）沒有一條不經過陷阱（w、o）的路'])
    expect(() => analyzeNetSheet(netSheet('bad', ['#######', '#E.w.g#', '#######']))).toThrow(/手畫的網內圖不合格：sheets\/bad：從入口到出口（g1）/)
  })

  it('其他的版面問題：x 畫在岔路口、用了網內以外的格子、圖例沒帶 NET_LEGEND', () => {
    expect(fixedNetProblems(netSheet('bad', ['#######', '#E.x.g#', '###.###', '#######']))).toEqual(['sheets/bad：3,1 的會斷的鏈路（x）畫在岔路口或死路上，要畫在兩個節點之間的走道上'])
    expect(fixedNetProblems(netSheet('bad', ['#######', '#E.$.g#', '#######'], { legend: { ...NET_LEGEND } })).join()).toMatch(/"\$"（safe）不是網內的格子/)
    expect(fixedNetProblems(withCells({ id: 'bad', name: '沒帶圖例', size: [5, 3], layout: ['#####', '#E..#', '#####'] }))).toEqual(['sheets/bad：圖例要帶 NET_LEGEND（網內的圖例；o 是迴圈碎片，不是半掩體）'])
  })

  it('生成的網內圖（沒有單向、會斷的鏈路）拿去 analyzeNetSheet：節點與鏈路和生成器給的一樣（同一套 analyze 與 toGraph）', () => {
    const spec: GenSpec = {
      id: 'gen_t', name: '生成', size: [11, 9], carve: [30, 40], exit: { kind: 'net_gate', name: '閘門' }, loops: 0,
      places: [{ kind: 'net_archive', count: [1, 2], where: 'any', name: '資料庫' }, { kind: 'net_alarm', count: [1, 1], where: 'any', trap: true, name: '警報' }],
    }
    const node = (n: GenNode) => [n.id, n.at.join(','), n.kind, n.depth, !!n.trap].join(' ')
    for (const seed of [1, 13, 7932, 15851, 23770]) {
      const g = generateSheet(spec, seedRand(seed, 'test'))
      expect(generateSheet(spec, seedRand(seed, 'test'))).toEqual(g)
      expect(fixedNetProblems(g.sheet), String(seed)).toEqual([])
      const fixed = analyzeNetSheet(g.sheet)
      expect(fixed.graph.nodes.map(node), String(seed)).toEqual(g.graph.nodes.map(node))
      expect(pairs(fixed.graph.edges), String(seed)).toEqual(pairs(g.graph.edges))
    }
  })
})
