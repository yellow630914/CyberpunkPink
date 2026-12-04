// 驗收測試：dev/work/M6-net-maps.md（cpp-feature）。features/netrun 認新的內容種類「固定子網」net_map（手畫的網內地圖）：開得了它（setup.fixed）、
// 前面可以接一段生成的路線（setup.route）、三個入口（事件的 move { net }、潛網點的 { fixed }、群落的路線——替身發 launch）、任務點 at 在裡面成立。
// 規格：DATA 14.4 節（net、net_map）；CYBERSPACE 8.10 節；dev/adr/0021 W97、W110～W112。
// 內容是測試自帶的最小假資料：一張固定子網 nm_two（兩張手畫的圖：第一張的敵人寫死、第二張靠抽）、一個帶路線的 nm_route、只有一個房間的 nm_solo 與只有入口的 nm_cell、
// 一座替身的群落（net_site）、一個追蹤度區與一個沉溺區（路線用）；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin, Report, SheetDef } from '../../src'
import { ActionBlocked, ContentError, NET_LEGEND, markersInLayout, meterOf, placeMatch, placeOf, placeProblems, validateState } from '../../src'
import { characterFeature } from '../../src/features/character'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature, go as diveGo } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import {
  ACT_NET, descend, logout, netExt, netMapOf, netrunFeature, netrunView, readRun, useNode, nodeUses, answerNetMove,
} from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeGame, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。` }))
const lace = (id: string, rank: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

const BASE = {
  size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] },
}
/** 固定子網的區：追蹤度。 */
const SUB = { ...BASE, id: 'fx_sub', name: '測試子網', map_kind: 'subnet', pressure: 'trace' }
/** 路線的區：深海（沉溺；進每一層 +3）。 */
const DEEP = {
  ...BASE, id: 'fx_deep', name: '測試深海', map_kind: 'deep', pressure: 'sink',
  sink: { enter: 0, layer: 3, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } },
}

/** 手畫的圖：標記照版面數出來寫進 cells（每一個要有 name）；圖例帶 NET_LEGEND。 */
function sheet(id: string, name: string, layout: string[], more: Partial<SheetDef> = {}): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, legend: { ...NET_LEGEND }, ...more } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `節點 ${m.id}` })) }
}
// 第一張：入口 E1(1,1)、警報碎片 w1(1,2)、遭遇 f1(3,2)（資料寫死）、閘門 g1(5,1)；f1 沒有 gate，所以閘門一開始就過得去
const FA = sheet('fa', '前庭', ['#######', '#E...g#', '#w#f###', '#######'])
// 第二張（最後一張）：入口、檔案庫 a1、兩個遭遇 f1(2,2)（近）與 f2(6,2)（離入口最遠，守閘門）、出口 g1(7,1)；沒寫的靠抽
const FB = sheet('fb', '主廳', ['#########', '#E.a...g#', '##f###f##', '#########'])
const MAP_TWO = { id: 'map_two', kind: 'subnet', size: [9, 4], sheets: [FA, FB] }
// 只有一個房間：入口加一個人 p1（離入口最遠），沒有閘門
const SOLO = sheet('room', '小房間', ['#####', '#E.p#', '#####'])
const MAP_SOLO = { id: 'map_solo', kind: 'subnet', size: [5, 3], sheets: [SOLO] }
// 只有入口（出口就是入口）
const CELL = sheet('cell', '單格', ['###', '#E#', '###'])
const MAP_CELL = { id: 'map_cell', kind: 'subnet', size: [3, 3], sheets: [CELL] }

const GIVEN = { from: 'enemy', id: 'en_given', grade: 1 }
const NM_TWO = { id: 'nm_two', name: '雙層子網', region: 'fx_sub', grade: 2, faction: 'f_a', map: 'map_two', foes: { fa: { f1: { foes: [GIVEN] } } } }
const NM_ROUTE = { id: 'nm_route', name: '深海原點', region: 'fx_sub', grade: 2, faction: 'f_a', map: 'map_two', trace: 5, route: { from: 'colony_a', region: 'fx_deep', layers: 2 }, foes: { fa: { f1: { foes: [GIVEN] } } } }
const NM_SOLO = { id: 'nm_solo', name: '牠的原點', region: 'fx_sub', grade: 1, faction: 'f_a', map: 'map_solo' }
const NM_CELL = { id: 'nm_cell', name: '單格原點', region: 'fx_sub', grade: 1, faction: 'f_a', map: 'map_cell' }
const NM_LOCKED = { id: 'nm_locked', name: '上鎖的子網', region: 'fx_sub', grade: 1, map: 'map_solo', requires: { kind: 'flag', key: 'k_need' } }

const COLONY = { id: 'colony_a', name: '群落甲', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: { map: 'map_solo' } }
const SITE_FIXED = { id: 'site_fixed', name: '潛網點：雙層子網', kind: 'netrun', need: 'any', setup: { fixed: 'nm_two' } }

const PACK: ContentPack = {
  id: 'net_maps_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [SUB, DEEP],
    enemy: [lace('en_min', 'minion'), lace('en_elite', 'elite'), lace('en_boss', 'boss'), lace('en_given', 'minion')],
    special_map: [MAP_TWO, MAP_SOLO, MAP_CELL],
    net_map: [NM_TWO, NM_ROUTE, NM_SOLO, NM_CELL, NM_LOCKED],
    net_site: [COLONY, SITE_FIXED],
  },
} as unknown as ContentPack

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, TEST_NET_COMBAT, TEST_ACTIVITY]
const ORIGIN: Origin = { by: 'core' }

type G = ReturnType<typeof makeGame>['game']

function setup(o: { seed?: number; features?: Feature[]; packs?: ContentPack[]; content?: Rec } = {}) {
  const pack = o.content ? ({ id: 'extra', content: o.content } as unknown as ContentPack) : null
  return makeGame({
    seed: o.seed ?? 5, features: [...FEATURES, ...(o.features ?? [])], content: [PACK, ...(o.packs ?? []), ...(pack ? [pack] : [])],
    pc: { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3 }, ext: { paths: [{ path: 'netrunner', tier: 1 }] } } as never,
  }).game
}

const commit = (g: G, changes: Change[], action = 'netrun.test'): Report[] => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const open = (g: G, setupIn: Rec, origin: Origin = ORIGIN): Report[] => g.launch(ACT_NET, { traced: true, ...setupIn }, origin)
const run = (g: G) => readRun(g.state)!
const ext = (g: G) => netExt(g.state, run(g).map)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const inst = (g: G) => g.state.maps.instances[run(g).map]!
const reportsOf = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)

function go(g: G, p: [number, number]): Report[] {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
  return r.reports ?? []
}
/** 站到現在這一張的閘門上、往下一層。 */
function goDown(g: G): void {
  const sheetId = g.state.maps.at!.sheet
  const gate = (inst(g).gen!.map.sheets.find((s) => s.id === sheetId)!.cells ?? []).find((m) => m.mark === 'g')!
  go(g, gate.at)
  g.commit(descend(g.k, g.state))
}
const sheetLayouts = (g: G) => inst(g).gen!.map.sheets.map((s) => s.layout)

// ===================================================================================================================
// 一、開一趟：版面、place、樓層、敵人
// ===================================================================================================================

describe('setup.fixed：開一張固定子網', () => {
  it('兩張照資料的版面（逐格等於資料）、從第一張的 E 進；run.fixed、區、等級、勢力都是 net_map 給的', () => {
    const g = setup()
    const rs = open(g, { fixed: 'nm_two' })
    expect(rs[0]!.action).toBe('netrun.enter')
    expect(sheetLayouts(g)).toEqual([FA.layout, FB.layout])
    expect(inst(g).gen!.map.sheets.map((s) => s.id)).toEqual(['fa', 'fb'])
    expect(at(g)).toEqual([1, 1])
    expect(g.state.maps.at!.sheet).toBe('fa')
    expect(run(g)).toMatchObject({ fixed: 'nm_two', region: 'fx_sub', grade: 2, faction: 'f_a', layers: ['fa', 'fb'], layer: 0 })
    expect(run(g).goal.kind).toBe('clear')
    expect(rs[0]!.location.subnet).toEqual({ id: 'nm_two', layer: 1 })
    expect(rs[0]!.outcome.summary).toContain('雙層子網')
    expect(placeOf(g.state)).toEqual({ where: 'net', id: 'nm_two', floor: 1, sheet: 'fa' })
    expect(inst(g).place).toEqual({ where: 'net', id: 'nm_two', sheets: ['fa', 'fb'] })
  })

  it('節點圖從版面導出；沒有巡邏、藏起來的東西；每個控制節點都是空的（不連到現實）', () => {
    const g = setup()
    open(g, { fixed: 'nm_two' })
    const net = ext(g)
    expect(net.graph.fa!.nodes.map((n) => n.id).sort()).toEqual(['E1', 'f1', 'g1', 'n1', 'w1'])
    expect(net.patrols).toEqual([])
    expect(net.hidden).toEqual({ fa: [], fb: [] })
    expect(Object.values(net.controls).flatMap((c) => Object.values(c))).toEqual([])
    expect(net.safe_path.fa![net.safe_path.fa!.length - 1]).toEqual([5, 1])
    expect(net.region).toBe('fx_sub')
    expect(net.dc).toBe(13)
  })

  it('換層：走上閘門到第 2 張；placeMatch 的 floor 第 1 張時只第 1 層成立、第 2 張時只第 2 層成立（整數、圖的 id、陣列）', () => {
    const g = setup()
    open(g, { fixed: 'nm_two' })
    const where = (floor?: unknown) => placeMatch(g.state, { where: 'net', net: 'nm_two', ...(floor !== undefined ? { floor } : {}) } as never)
    expect([where(), where(1), where(2), where('fa'), where('fb'), where([2, 'fa'])]).toEqual([true, true, false, true, false, true])
    expect(placeMatch(g.state, { where: 'net', net: 'nm_route' } as never)).toBe(false)
    go(g, [5, 1])
    const rs = g.commit(descend(g.k, g.state))
    expect(rs[0]!.action).toBe('netrun.descend')
    expect(rs[0]!.location.subnet).toEqual({ id: 'nm_two', layer: 2 })
    expect(g.state.maps.at).toMatchObject({ sheet: 'fb', x: 1, y: 1 })
    expect([where(), where(1), where(2), where('fa'), where('fb'), where([2, 'fa'])]).toEqual([true, false, true, false, true, true])
    expect(placeOf(g.state)).toEqual({ where: 'net', id: 'nm_two', floor: 2, sheet: 'fb' })
  })

  it('寫了 foes 的 f 照資料；沒寫的照這一區這一級抽；有閘門的那一張離入口最遠的沒寫的守閘門（最後一張用首領戰的組合）', () => {
    const g = setup()
    open(g, { fixed: 'nm_two' })
    const net = ext(g)
    expect(net.foes.fa!.f1).toEqual({ foes: [GIVEN], faction: 'f_a' })
    // 第二張：f1 在 (2,2)、f2 在 (6,2)（離入口最遠）
    expect(Object.keys(net.foes.fb!).sort()).toEqual(['f1', 'f2'])
    expect(net.foes.fb!.f1!.gate).toBeUndefined()
    expect(net.foes.fb!.f1!.foes.map((u) => u.rank)).toEqual(['minion', 'minion', 'minion', 'minion'])
    expect(net.foes.fb!.f2!.gate).toBe(true)
    expect(net.foes.fb!.f2!.foes.map((u) => u.rank)).toEqual(['boss', 'minion', 'minion', 'minion'])
    expect(net.foes.fb!.f2!.foes[0]).toMatchObject({ from: 'enemy_pick', faction: 'f_a', grade: 2 })
  })

  it('同一份資料、同一個種子開出來一樣（地圖、敵人、狀態）；不同種子的世界亂數不同但資料照舊', () => {
    const a = setup({ seed: 7 })
    const b = setup({ seed: 7 })
    open(a, { fixed: 'nm_two' })
    open(b, { fixed: 'nm_two' })
    expect(ext(a)).toEqual(ext(b))
    expect(inst(a).gen!.map).toEqual(inst(b).gen!.map)
    const c = setup({ seed: 8 })
    open(c, { fixed: 'nm_two' })
    expect(sheetLayouts(c)).toEqual(sheetLayouts(a))
    expect(ext(c).foes.fa).toEqual(ext(a).foes.fa)
    // setup.seed 寫了就一樣（跨世界種子）
    const d = setup({ seed: 9 })
    const e = setup({ seed: 10 })
    open(d, { fixed: 'nm_two', seed: 12345 })
    open(e, { fixed: 'nm_two', seed: 12345 })
    expect(ext(d).foes).toEqual(ext(e).foes)
  })

  it('每次進去都重開：離開之後再進，踩過的陷阱、處理過的不留（旗標以外）', () => {
    const g = setup()
    open(g, { fixed: 'nm_two' })
    go(g, [1, 2])
    expect(ext(g).traps.fa![0]).toMatchObject({ used: true })
    g.commit(logout(g.k, g.state))
    expect(g.state.maps.at).toBeNull()
    expect(readRun(g.state)).toBeNull()
    expect(Object.keys(g.state.maps.instances)).toEqual([])
    open(g, { fixed: 'nm_two' })
    expect(g.state.maps.at).toMatchObject({ sheet: 'fa', x: 1, y: 1 })
    expect(ext(g).traps.fa![0]).toEqual({ kind: 'net_alarm', at: [1, 2], found: true, checked: true })
    expect(Object.values(ext(g).foes.fa!).every((f) => f.done !== true)).toBe(true)
    expect(ext(g).used).toEqual({})
  })

  it('net_map.trace 是起始的追蹤度；setup 自己寫了 grade、trace 蓋過它', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', grade: 3, trace: 12 })
    // 沒接路線：第一層就是固定的第一張，區是追蹤度
    expect(run(g).grade).toBe(3)
    expect(meterOf(g.k, g.state, 'trace', run(g).map)).toBe(12)
    const h = setup()
    open(h, { fixed: 'nm_route' })
    expect(meterOf(h.k, h.state, 'trace', run(h).map)).toBe(5)
    expect(run(h).layers).toEqual(['fa', 'fb'])
  })

  it('看得到的陷阱（w）：踩上去追蹤度 +10、那一格改回走道；不用先察覺', () => {
    const g = setup()
    open(g, { fixed: 'nm_two' })
    expect(ext(g).traps.fa).toEqual([{ kind: 'net_alarm', at: [1, 2], found: true, checked: true }])
    go(g, [1, 2])
    expect(meterOf(g.k, g.state, 'trace', run(g).map)).toBe(10)
    expect(ext(g).traps.fa![0]).toMatchObject({ used: true })
  })

  it('沒有 fixed 的 netrun 照舊：run 沒有 fixed、實例沒有 place、view.fixed 是 null、報告的子網 id 是區的 id', () => {
    const g = setup()
    const rs = open(g, { region: 'fx_sub', grade: 1, seed: 3, encounter: [] })
    expect(run(g).fixed).toBeUndefined()
    expect(inst(g).place).toBeUndefined()
    expect(placeOf(g.state)).toBeNull()
    expect(netrunView(g.k, g.state)!.fixed).toBeNull()
    expect(rs[0]!.location.subnet).toEqual({ id: 'fx_sub', layer: 1 })
    expect(run(g).layers).toEqual(['l1'])
  })
})

// ===================================================================================================================
// 二、前面接一段生成的路線
// ===================================================================================================================

describe('route: true：前面接一段生成的路線', () => {
  const GATE_OPEN = { fx: { gate_open: true }, encounter: [] as string[] }

  it('路線 2 層（圖的 id 是 route_1、route_2）加固定的兩張；place.sheets 不含路線；在路線上 placeOf 是 null', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', route: true, ...GATE_OPEN })
    expect(run(g).layers).toEqual(['route_1', 'route_2', 'fa', 'fb'])
    expect(inst(g).place).toEqual({ where: 'net', id: 'nm_route', sheets: ['fa', 'fb'] })
    expect(g.state.maps.at!.sheet).toBe('route_1')
    expect(placeOf(g.state)).toBeNull()
    expect(placeMatch(g.state, { where: 'net', net: 'nm_route' } as never)).toBe(false)
    expect(placeMatch(g.state, { where: 'net', net: 'nm_route', floor: 1 } as never)).toBe(false)
    // 路線是生成的：節點圖在 ext.net 裡、固定的那幾張的版面還是資料
    expect(Object.keys(ext(g).graph)).toEqual(['route_1', 'route_2', 'fa', 'fb'])
    expect(inst(g).gen!.map.sheets.slice(2).map((s) => s.layout)).toEqual([FA.layout, FB.layout])
  })

  it('一路走到固定的第一張：到那裡才成立（floor 1）；路線的區是沉溺、固定的區是追蹤度（net_map.trace 從這裡起算）', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', route: true, ...GATE_OPEN })
    let v = netrunView(g.k, g.state)!
    expect(v.pressure).toBe('sink')
    expect(v.fixed).toMatchObject({ id: 'nm_route', name: '深海原點', route: true, routeLeft: 2, floor: null, floors: 2, text: '路上（還剩 2 層）' })
    expect(g.state.actors.pc!.sink).toBe(3)
    expect(g.state.meters.trace?.[run(g).map]).toBeUndefined()
    goDown(g)
    v = netrunView(g.k, g.state)!
    expect(g.state.maps.at!.sheet).toBe('route_2')
    expect(v.fixed).toMatchObject({ route: true, routeLeft: 1, text: '路上（還剩 1 層）' })
    expect(placeOf(g.state)).toBeNull()
    expect(g.state.actors.pc!.sink).toBe(6)
    goDown(g)
    expect(g.state.maps.at!.sheet).toBe('fa')
    v = netrunView(g.k, g.state)!
    expect(v.pressure).toBe('trace')
    expect(v.sink).toEqual([])
    expect(v.fixed).toMatchObject({ route: false, routeLeft: 0, floor: 1, floors: 2, text: '第 1／2 張' })
    expect(placeOf(g.state)).toEqual({ where: 'net', id: 'nm_route', floor: 1, sheet: 'fa' })
    expect(placeMatch(g.state, { where: 'net', net: 'nm_route', floor: 1 } as never)).toBe(true)
    expect(meterOf(g.k, g.state, 'trace', run(g).map)).toBe(5)
    // 沉溺進了固定的那幾張就不再加
    expect(g.state.actors.pc!.sink).toBe(6)
  })

  it('net_map 沒寫 route 時 route: true 不接路線；寫了 route 而 setup 沒給 route 也不接', () => {
    const g = setup()
    open(g, { fixed: 'nm_two', route: true })
    expect(run(g).layers).toEqual(['fa', 'fb'])
    const h = setup()
    open(h, { fixed: 'nm_route' })
    expect(run(h).layers).toEqual(['fa', 'fb'])
  })

  it('路線的生成可重現：同一個種子兩次一樣；沒有巡邏以外的固定子網規則（固定的那幾張不放巡邏）', () => {
    const a = setup({ seed: 4 })
    const b = setup({ seed: 4 })
    open(a, { fixed: 'nm_route', route: true, encounter: [] })
    open(b, { fixed: 'nm_route', route: true, encounter: [] })
    expect(inst(a).gen!.map).toEqual(inst(b).gen!.map)
    expect(ext(a).patrols.filter((p) => p.sheet === 'fa' || p.sheet === 'fb')).toEqual([])
  })
})

// ===================================================================================================================
// 三、requires、載入檢查
// ===================================================================================================================

describe('requires 與載入檢查', () => {
  it('requires 不成立：擋下、原因句是條件的說明；成立之後開得了', () => {
    const g = setup()
    expect(() => open(g, { fixed: 'nm_locked' })).toThrow(ActionBlocked)
    expect(() => open(g, { fixed: 'nm_locked' })).toThrow('還沒有發生過需要的那件事')
    expect(readRun(g.state)).toBeNull()
    commit(g, [{ op: 'flag', key: 'k_need', value: true }])
    open(g, { fixed: 'nm_locked' })
    expect(run(g).fixed).toBe('nm_locked')
  })

  it('查不到的固定子網、不合格的 setup：整步不成立、一句話', () => {
    const g = setup()
    expect(() => open(g, { fixed: 'nm_nope' })).toThrow('查不到固定子網「nm_nope」')
    expect(() => open(g, { fixed: 'nm_two', entry: 'dig', site: 's' })).toThrow('固定子網不能自己去挖')
    expect(() => open(g, { fixed: 'nm_two', objective: { kind: 'download' } })).toThrow('固定子網的目標只能是 pass 或 clear')
    expect(() => open(g, { region: 'fx_sub', grade: 1, route: true })).toThrow('route 只能和 fixed')
    expect(readRun(g.state)).toBeNull()
  })

  const bad = (content: Rec, more: Rec = {}) => () => setup({ content: { net_map: [], ...content }, ...more })
  const NM = (o: Rec): Rec => ({ id: 'nm_bad', name: '壞的', region: 'fx_sub', grade: 1, map: 'map_bad', ...o })
  const MAP = (sheets: SheetDef[], kind = 'subnet'): Rec => ({ id: 'map_bad', kind, size: [9, 4], sheets })

  it('fixedNetProblems 擋下的圖（單向的 v、兩個 E）在載入時擋下，句子帶 net_map 的 id', () => {
    const v = bad({ special_map: [MAP([sheet('x', '壞圖', ['#######', '#E.v.g#', '#######'])])], net_map: [NM({})] })
    expect(v).toThrow(ContentError)
    expect(v).toThrow('net_map/nm_bad：sheets/x：3,1 是單向的鏈路（v）')
    const two = bad({ special_map: [MAP([sheet('x', '壞圖', ['#######', '#E.g.E#', '#######'])])], net_map: [NM({})] })
    expect(two).toThrow('net_map/nm_bad：sheets/x：入口 E 要恰好一個（有 2 個）')
  })

  it('圖的 id 以 route_ 開頭擋下；除了最後一張，每一張都要有 g；地圖的 kind 要是網內的地圖', () => {
    const route = bad({ special_map: [MAP([sheet('route_x', '路', ['#####', '#E.g#', '#####'])])], net_map: [NM({})] })
    expect(route).toThrow('net_map/nm_bad：圖的 id（route_x）不能以 route_ 開頭')
    const noGate = bad({ special_map: [MAP([sheet('a', 'A', ['#####', '#E..#', '#####']), sheet('b', 'B', ['#####', '#E.g#', '#####'])])], net_map: [NM({})] })
    expect(noGate).toThrow('net_map/nm_bad：a 要有閘門（g）接下一張')
    const kind = bad({ special_map: [MAP([sheet('a', 'A', ['#####', '#E.g#', '#####'])], 'site')], net_map: [NM({})] })
    expect(kind).toThrow('net_map/nm_bad：地圖 map_bad 的 kind 要是網內的地圖')
  })

  it('region、route.region、route.from、map 查不到；route.from 要是有 colony 的 net_site；foes 的鍵要在地圖上、是 f', () => {
    const okMap = MAP([sheet('a', 'A', ['#######', '#E.f.g#', '#######'])])
    expect(bad({ special_map: [okMap], net_map: [NM({ region: 'nope' })] })).toThrow('net_map/nm_bad：region nope 查不到（net_region）')
    expect(bad({ special_map: [okMap], net_map: [NM({ map: 'nope' })] })).toThrow('net_map/nm_bad：map nope 查不到（special_map）')
    expect(bad({ special_map: [okMap], net_map: [NM({ route: { from: 'colony_a', region: 'nope', layers: 1 } })] })).toThrow('route.region nope 查不到')
    expect(bad({ special_map: [okMap], net_map: [NM({ route: { from: 'site_nope', region: 'fx_deep', layers: 1 } })] })).toThrow('route.from site_nope 查不到（net_site）')
    expect(bad({ special_map: [okMap], net_map: [NM({ route: { from: 'site_fixed', region: 'fx_deep', layers: 1 } })] })).toThrow('route.from site_fixed 不是群落')
    expect(bad({ special_map: [okMap], net_map: [NM({ foes: { zz: { f1: { foes: [GIVEN] } } } })] })).toThrow('foes.zz 不是這張地圖的圖')
    expect(bad({ special_map: [okMap], net_map: [NM({ foes: { a: { g1: { foes: [GIVEN] } } } })] })).toThrow('foes.a.g1 不是這一張的遭遇點')
    expect(bad({ special_map: [okMap], net_map: [NM({ foes: { a: { f1: { foes: [{ from: 'nowhere' }] } } } })] })).toThrow('沒有「nowhere」這種單位的來源')
    expect(bad({ special_map: [okMap], net_map: [NM({ foes: { a: { f1: { foes: [GIVEN], gate: true } } } })] })).not.toThrow()
    // 沒有閘門的圖寫 gate
    const solo = MAP([sheet('a', 'A', ['#####', '#E.f#', '#####'])])
    expect(bad({ special_map: [solo], net_map: [NM({ foes: { a: { f1: { foes: [GIVEN], gate: true } } } })] })).toThrow('寫了 gate，但這一張沒有閘門')
  })

  it('單筆格式：欄位錯在哪一欄都寫出來；route.layers 1～3、foes 一張最多一場守閘門', () => {
    const okMap = MAP([sheet('a', 'A', ['#######', '#E.f.g#', '#######'])])
    const one = (o: Rec) => bad({ special_map: [okMap], net_map: [NM(o)] })
    expect(one({ grade: 9 })).toThrow('grade 要是 1～5 的整數')
    expect(one({ name: '' })).toThrow('要有 name')
    expect(one({ trace: 'x' })).toThrow('trace')
    expect(one({ requires: { kind: 'no_such_condition' } })).toThrow(ContentError)
    expect(one({ route: { from: 'colony_a', region: 'fx_deep', layers: 4 } })).toThrow('route.layers 要是 1～3 的整數')
    expect(one({ route: { from: 'colony_a', region: 'fx_deep', layers: 1, extra: 1 } })).toThrow('route.extra 不是這個欄位')
    expect(one({ foes: { a: { f1: { foes: [] } } } })).toThrow('foes.a.f1.foes 要是一到 8 個敵人')
    expect(one({ foes: { a: { f1: { foes: [GIVEN], gate: false } } } })).toThrow('gate 只能是 true')
    expect(one({ foes: { a: { f1: { foes: [GIVEN], gate: true }, f2: { foes: [GIVEN], gate: true } } } })).toThrow('gate 最多一場')
  })

  it('路線加固定的總層數最多 8 層', () => {
    const nine = Array.from({ length: 7 }, (_, i) => sheet(`s${i}`, `S${i}`, ['#####', '#E.g#', '#####']))
    expect(bad({ special_map: [MAP(nine)], net_map: [NM({ route: { from: 'colony_a', region: 'fx_deep', layers: 2 } })] })).toThrow('路線加固定的圖最多 8 層')
  })

  it('net_map 不是 overridable：同一個 id 寫兩次擋下；placeProblems 認得 net_map 的 id 與 floor', () => {
    expect(() => setup({ content: { net_map: [NM_TWO] } })).toThrow()
    const g = setup()
    expect(placeProblems(g.k.content, { where: 'net', net: 'nm_two', floor: 2 })).toEqual([])
    expect(placeProblems(g.k.content, { where: 'net', net: 'nm_two', floor: 3 }).join()).toMatch(/floor/)
    expect(placeProblems(g.k.content, { where: 'net', net: 'nm_two', floor: 'fb', marker: 'f2' })).toEqual([])
    expect(netMapOf(g.k, 'nm_two')).toMatchObject({ id: 'nm_two', region: 'fx_sub' })
  })
})

// ===================================================================================================================
// 四、三個入口
// ===================================================================================================================

describe('入口：事件的 move { net }', () => {
  const answer = (g: G, move: Rec) => g.k.hooks.run('director.move', { state: g.state, move: { kind: 'move', ...move }, phase: 'check' } as never).map((h) => h.result)

  it('回答 director.move：id 是固定子網就回開 netrun 的 setup { fixed }；寫了 floor、at 回一句；id 不是固定子網（網內街區、群落、查不到）不回答', () => {
    const g = setup({  })
    expect(answer(g, { net: 'nm_two' })).toContainEqual({ kind: 'netrun', setup: { fixed: 'nm_two' } })
    expect(answer(g, { net: 'nm_two', floor: 2 })).toContain('固定子網一律從入口進。')
    expect(answer(g, { net: 'nm_two', at: 'E1' })).toContain('固定子網一律從入口進。')
    expect(answer(g, { net: 'nb_street' }).filter((x) => x !== undefined)).toEqual([])
    expect(answer(g, { net: 'colony_a' }).filter((x) => x !== undefined)).toEqual([])
    expect(answer(g, { site: 's1' }).filter((x) => x !== undefined)).toEqual([])
    expect(answerNetMove(g.k, { net: 'nm_two', block: 'b1' })).toBeUndefined()
  })

  const EV = (move: Rec): Rec => ({
    id: 'ev_net', scope: 'net_scope', triggers: ['enter_floor'], text: '一個入口。',
    options: [{ id: 'o1', text: '走。', outcomes: { any: [move] } }],
  })
  const eventRig = (move: Rec) => setup({
    features: [directorFeature, eventRunFeature],
    content: { event_scope: [{ id: 'net_scope', triggers: { enter_floor: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }], event: [EV(move)] },
  })

  it('整個事件：選了就開一趟固定子網（origin 是導演）；載入時 floor 寫了擋下、不是固定子網也不是別人答得了的擋下', () => {
    const g = eventRig({ kind: 'move', net: 'nm_two' })
    g.launch('event', { event: 'ev_net' }, { by: 'test', ref: 'x1' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(run(g)).toMatchObject({ fixed: 'nm_two', origin: { by: 'director' } })
    expect(g.state.maps.at).toMatchObject({ sheet: 'fa', x: 1, y: 1 })
    expect(placeOf(g.state)).toMatchObject({ where: 'net', id: 'nm_two', floor: 1 })
    expect(() => eventRig({ kind: 'move', net: 'nm_two', floor: 2 })).toThrow('固定子網一律從入口進。')
    expect(() => eventRig({ kind: 'move', net: 'nb_street' })).toThrow('move 到固定子網 nb_street：沒有功能接得了')
  })
})

describe('入口：潛網點 net_site 的 setup { fixed }', () => {
  it('dive 原樣交給 netrun（dive 沒改）：選了去處的報告帶 launch { netrun, setup: { fixed } }，提交之後開出一趟固定子網', () => {
    const g = setup({  })
    commit(g, [{ op: 'ext', key: 'dive', value: { since: 0, body: { location: { ...g.state.location } }, access: { type: 'test', safe: 0 }, deck: 'own' } }])
    const d = diveGo(g.k, g.state, 'site_fixed')
    expect(d.launch).toEqual([{ kind: ACT_NET, setup: { fixed: 'nm_two' }, origin: { by: 'dive', ref: 'site_fixed', ext: { dive: true, site: 'site_fixed' } } }])
    g.commit(d)
    expect(run(g)).toMatchObject({ fixed: 'nm_two', origin: { by: 'dive' } })
    expect(placeOf(g.state)).toMatchObject({ where: 'net', id: 'nm_two', floor: 1 })
  })
})

describe('入口：群落（替身發 launch）', () => {
  it('群落的路線：launch { fixed, route: true } 開出「先走路線、才到固定的」那一種；走完回到發起的人（origin 原樣帶回 activity.end）', () => {
    const g = setup({  })
    const ends: Array<{ kind: string; outcome: string; by: string }> = []
    g.k.hooks.on('activity.end', 'net_maps_spy', ({ kind, outcome, origin }) => void ends.push({ kind, outcome, by: origin.by }))
    open(g, { fixed: 'nm_route', route: true, encounter: [], fx: { gate_open: true } }, { by: 'colony_stub', ref: 'colony_a' })
    expect(run(g).origin).toEqual({ by: 'colony_stub', ref: 'colony_a' })
    expect(netMapOf(g.k, 'nm_route')!.route!.from).toBe('colony_a')
    goDown(g)
    goDown(g)
    go(g, [5, 1])
    g.commit(descend(g.k, g.state))
    go(g, [7, 1])
    expect(nodeUses(g.k, g.state).map((u) => u.id)).toContain('pass')
  })
})

// ===================================================================================================================
// 五、一個房間、沒有閘門
// ===================================================================================================================

describe('固定子網只有一張、沒有閘門', () => {
  it('入口加一個房間：離入口最遠的節點是出口，走到那一點才列「通過出口」；通過就以 done 收掉', () => {
    const g = setup()
    open(g, { fixed: 'nm_solo' })
    expect(placeMatch(g.state, { where: 'net', net: 'nm_solo', floor: 1 } as never)).toBe(true)
    expect(nodeUses(g.k, g.state).map((u) => u.id)).not.toContain('pass')
    expect(netrunView(g.k, g.state)!.gate.last).toBe(true)
    go(g, [3, 1])
    const uses = nodeUses(g.k, g.state)
    expect(uses.find((u) => u.id === 'pass')).toMatchObject({ name: '通過出口', block: null })
    const ends: string[] = []
    g.k.hooks.on('activity.end', 'solo_spy', ({ kind, outcome }) => void ends.push(`${kind}:${outcome}`))
    g.commit(useNode(g.k, g.state, 'pass'))
    expect(ends).toEqual(['netrun:done'])
    expect(readRun(g.state)).toBeNull()
    expect(g.state.maps.at).toBeNull()
    expect(Object.keys(g.state.maps.instances)).toEqual([])
  })

  it('只有入口的一格：站在入口上就是出口；也可以隨時登出', () => {
    const g = setup()
    open(g, { fixed: 'nm_cell' })
    expect(nodeUses(g.k, g.state).find((u) => u.id === 'pass')).toMatchObject({ block: null })
    g.commit(useNode(g.k, g.state, 'pass'))
    expect(readRun(g.state)).toBeNull()
    open(g, { fixed: 'nm_solo' })
    expect(netrunView(g.k, g.state)!.logout.block).toBeNull()
  })

  it('有閘門的最後一張：出口是閘門、不在別的節點上多列「通過出口」', () => {
    const g = setup()
    open(g, { fixed: 'nm_two', fx: { gate_open: true } })
    go(g, [5, 1])
    g.commit(descend(g.k, g.state))
    go(g, [3, 1])
    expect(nodeUses(g.k, g.state).map((u) => u.id)).not.toContain('pass')
    go(g, [7, 1])
    expect(nodeUses(g.k, g.state).map((u) => u.id)).toContain('pass')
  })
})

// ===================================================================================================================
// 六、報告與觸發點
// ===================================================================================================================

describe('報告與觸發點', () => {
  it('enter_floor：固定的那幾張多帶 fixed: true、net 與 floor（M6 收尾修正批・丁 13）；路線上的層照原本的寫法', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', route: true, encounter: [], fx: { gate_open: true } })
    const triggers = (rs: Report[]) => rs.flatMap((r) => r.triggers ?? []).filter((t) => t.point === 'enter_floor')
    // 路線的第一層：第一步
    const first = ext(g).graph.route_1!.nodes.find((n) => n.kind !== 'entry')!
    const t1 = triggers(go(g, first.at))
    expect(t1).toHaveLength(1)
    expect((t1[0]!.where as Rec).net).toBeUndefined()
    expect((t1[0]!.where as Rec).fixed).toBeUndefined()
    expect(t1[0]!.where).toMatchObject({ face: 'net', region: 'fx_sub' })
    goDown(g)
    goDown(g)
    const t2 = triggers(go(g, [2, 1]))
    expect(t2).toHaveLength(1)
    expect(t2[0]!.where).toMatchObject({ fixed: true, net: 'nm_route', floor: 'fa', layer: '前庭' })
  })

  it('報告的 location.subnet：固定子網是 { id: net_map 的 id, layer }（路線算在層數裡）', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', route: true, encounter: [], fx: { gate_open: true } })
    goDown(g)
    expect(reportsOf(g, 'netrun.descend')[0]!.location.subnet).toEqual({ id: 'nm_route', layer: 2 })
    goDown(g)
    expect(reportsOf(g, 'netrun.descend')[1]!.location.subnet).toEqual({ id: 'nm_route', layer: 3 })
  })
})

// ===================================================================================================================
// 六之二、要地的 subnet（SITES 15 節）：只查對得上，不當入口
// ===================================================================================================================

describe('要地的 subnet 欄位', () => {
  const siteStub: Feature = { id: 'site_stub', install: (k) => k.content.defineKind({ kind: 'site', owner: 'site_stub', validate: () => [] }) }

  it('subnet 對得上固定子網沒有警告；對不上給一句警告（不擋載入）；沒寫 subnet 的不管', () => {
    const g = setup({ features: [siteStub], content: { site: [{ id: 's_a', name: '甲塔', subnet: 'nm_two' }, { id: 's_b', name: '乙塔', subnet: 'tower9_link' }, { id: 's_c', name: '丙塔' }] } })
    expect(g.contentWarnings().filter((w) => w.startsWith('要地'))).toEqual(['要地 s_b（乙塔）的 subnet tower9_link 不是固定子網（net_map）的 id。'])
  })

  it('沒有要地的內容種類（sites 沒裝）就沒有這一條警告', () => {
    expect(setup().contentWarnings().filter((w) => w.startsWith('要地'))).toEqual([])
  })
})

// ===================================================================================================================
// 七、存檔與決定性
// ===================================================================================================================

describe('存檔與決定性', () => {
  it('在固定子網裡（含前面接的路線）存檔再讀：狀態通過驗證、run.fixed 與 place 原樣', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', route: true, encounter: [], fx: { gate_open: true } })
    goDown(g)
    const copy = JSON.parse(JSON.stringify(g.state))
    expect(validateState(copy)).toEqual([])
    expect(copy.ext.netrun.fixed).toBe('nm_route')
    expect(copy.maps.instances[copy.ext.netrun.map].place).toEqual({ where: 'net', id: 'nm_route', sheets: ['fa', 'fb'] })
  })

  it('同種子同操作：狀態雜湊一樣', () => {
    const play = (): string => {
      const g = setup({ seed: 11 })
      open(g, { fixed: 'nm_route', route: true, encounter: [], fx: { gate_open: true } })
      goDown(g)
      goDown(g)
      go(g, [1, 2])
      return stateHash(g.state)
    }
    expect(play()).toBe(play())
  })
})

// ===================================================================================================================
// M6-trace-scope：固定子網（非委託）沒有追蹤度；委託開的有（net_map.trace 是起點）
// ===================================================================================================================

describe('M6-trace-scope：固定子網的追蹤度', () => {
  it('非委託（origin core、colony、dive）：net_map.trace 不起作用、量表不開、view 的追蹤度是 null', () => {
    for (const origin of [{ by: 'core' }, { by: 'colony_stub', ref: 'colony_a' }, { by: 'dive', ref: 'site_fixed' }] as Origin[]) {
      const g = setup()
      open(g, { fixed: 'nm_route', traced: undefined }, origin)
      expect(g.state.meters.trace?.[run(g).map], origin.by).toBeUndefined()
      expect(netrunView(g.k, g.state)!.trace, origin.by).toMatchObject({ value: null, stage: null })
      expect(run(g).peak).toBe(0)
    }
  })

  it('看得到的陷阱（w）：踩上去不加追蹤度、那一格照樣改回走道；沒有追蹤度', () => {
    const g = setup()
    open(g, { fixed: 'nm_two', traced: undefined })
    go(g, [1, 2])
    expect(g.state.meters.trace?.[run(g).map]).toBeUndefined()
    expect(ext(g).traps.fa![0]).toMatchObject({ used: true })
    expect(g.state.reports.at(-1)!.outcome.summary).not.toContain('追蹤度')
  })

  it('委託開的（origin commission）：net_map.trace 是起點、陷阱 +10，照舊', () => {
    const g = setup()
    open(g, { fixed: 'nm_route', traced: undefined }, { by: 'commission', ref: 'c1' })
    expect(meterOf(g.k, g.state, 'trace', run(g).map)).toBe(5)
    const h = setup()
    open(h, { fixed: 'nm_two', traced: undefined }, { by: 'commission', ref: 'c1' })
    go(h, [1, 2])
    expect(meterOf(h.k, h.state, 'trace', run(h).map)).toBe(10)
  })

  it('setup.traced: true 明寫：非委託的固定子網也有（起點照 net_map.trace）', () => {
    const g = setup()
    open(g, { fixed: 'nm_route' })
    expect(meterOf(g.k, g.state, 'trace', run(g).map)).toBe(5)
  })
})
