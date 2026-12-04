// 驗收測試：dev/work/M6-areas.md（cpp-feature）。規格：SITES 第 11 節；DISTRICTS 1.3 節；EVENTS 3.1（enter_floor、open、rest）、3.3 節；COMBAT_SYSTEM 第 8 節；dev/adr/0021 W103～W105、W108、W109。
// 內容一律用測試自帶的最小假資料：一塊街區（b_street：F1～F6 是六個區的入口設施）加一塊隔壁街區（b_other），
//   a_dark 三層的黑暗區（leave）、a_cave 同一張圖的黑暗區（never，位置不洗牌：走樓梯、陷阱 DC、暗戰的測試用）、a_lit 兩層的亮區（never）、
//   a_days 一層的亮區（days: 2）、a_night 一層的 night 區（never）、a_chute 把舊介面 ui/src/data/dungeon.ts 的垃圾滑道照引擎的格式改寫的一份（leave）。
// 每一層一條走廊（y = 1），標記在走廊旁邊（y = 2、3）：沿著走廊走不會踩到沒洗牌的標記；a_dark、a_chute 會洗牌（leave），只在進出與刷新的測試裡用。
// 戰鬥：贏的敵人一滴血、閃避 -30（和 M6-sites 同一招）；輸的是直接把結果寫成 lose 再結算。

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, GridUse, Report, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, Rng, Sheet, gridView, instanceDef, markersInLayout, placeOf, sheetProblems, toMinutes, validateState } from '../../src'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { acceptDefeat, defeatFeature, defeatOf } from '../../src/features/defeat'
import { exploreFeature } from '../../src/features/explore'
import {
  DEFAULT_AREA_RULES, ENTER_FLOOR, areaView, areaRules, exitAreaDraft, readRun, readSites, refreshSheet, sitesFeature, thrownAreaDraft,
} from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, enemyUnit, makeGame, playOut, stateHash, testWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 內容 ----------------------------------------------------------------------------------------------------------------------

const KIND_OF: Record<string, string> = { M: 'foe', P: 'trap', L: 'loot' }

/** 標記照版面數出來寫進 cells（每一個要有 name；M、P、L 要有 kind）。 */
function sheetOf(id: string, name: string, layout: string[], o: { links?: SheetDef['links']; dark?: boolean; kinds?: Record<string, string>; names?: Record<string, string> } = {}): SheetDef {
  const base = { id, name, size: [layout[0]!.length, layout.length] as [number, number], layout, ...(o.links ? { links: o.links } : {}), ...(o.dark ? { dark: true } : {}) } as SheetDef
  const cells = markersInLayout(base).filter((m) => m.mark !== '!').map((m) => ({
    id: m.id, at: m.at, mark: m.mark, name: o.names?.[`${m.at[0]},${m.at[1]}`] ?? `標記 ${m.id}`,
    ...(KIND_OF[m.mark] ? { kind: o.kinds?.[m.id] ?? KIND_OF[m.mark]! } : {}),
  }))
  return { ...base, cells }
}

// 三種樣子的 9 × 5 版面：E（0,1）、M1（2,2）、P1（4,2）、L1（6,2）、R1（7,3 或 1,3）
const L1 = ['#########', 'E.......>', '#.M.P.L.#', '#......R#', '#########']
const L2 = ['#########', '<.......>', '#.M.P.L.#', '#R......#', '#########']
const L3 = ['#########', '<.......#', '#.M.P.L.#', '#......R#', '#########']
const LONE = ['#########', 'E.......#', '#.M.P.L.#', '#......R#', '#########']

const areaMap = (id: string, sheets: SheetDef[]): SpecialMapEntry => ({ id, kind: 'area', size: [9, 5], sheets })
const MAP_DARK = areaMap('map_dark', [
  sheetOf('a1', '黑暗一層', L1, { dark: true, links: [{ at: [[8, 1]], to: 'a2' }] }),
  sheetOf('a2', '黑暗二層', L2, { dark: true, links: [{ at: [[0, 1]], to: 'a1' }, { at: [[8, 1]], to: 'a3' }] }),
  sheetOf('a3', '黑暗三層', L3, { dark: true, links: [{ at: [[0, 1]], to: 'a2' }] }),
])
const MAP_LIT = areaMap('map_lit', [
  sheetOf('l1', '亮一層', L1, { links: [{ at: [[8, 1]], to: 'l2' }] }),
  sheetOf('l2', '亮二層', L3, { kinds: { P1: 'trap_fight', L1: 'pool' }, links: [{ at: [[0, 1]], to: 'l1' }] }),
])
const MAP_DAYS = areaMap('map_days', [sheetOf('d1', '一層', LONE)])
const MAP_NIGHT = areaMap('map_night', [sheetOf('n1', '夜裡的一層', LONE, { dark: true })])

// 舊介面的垃圾滑道（ui/src/data/dungeon.ts）：S 入口、U 往上、D 往下、E 遭遇、T 陷阱、L 藏貨、R 安全點。照引擎的字元換：E→M、T→P、S→E、U→'<'、D→'>'
interface DungeonFloor { name: string; rows: string[]; names: Record<string, string> }
const TRASH_CHUTE: { floors: DungeonFloor[] } = {
  floors: [
    { name: '第 1 層・投口下', rows: ['#####S#####', '#...#.#...#', '#.L.#.#.E.#', '#...#...#.#', '##.####.#.#', '#..T....#R#', '#.#####.#.#', '#...E.....#', '#####D#####'],
      names: { '2,2': '卡住的行李箱', '8,2': '鼠型無人機 ×2', '3,5': '漏電的管線', '9,5': '乾燥的檢修平台', '4,7': '鼠型無人機', '5,8': '往下的滑道' } },
    { name: '第 2 層・積水層', rows: ['#####U#####', '#.....#...#', '#.###.#.L.#', '#.#E..T...#', '#.#.###.###', '#...#R..#.#', '###.#.###.#', '#L..E.....#', '#########D#'],
      names: { '8,2': '拆體客藏的貨', '3,3': '拆體客的眼線', '6,3': '會叫的感測器', '5,5': '廢棄的配電室', '1,7': '漂來的工具箱', '4,7': '鼠型無人機 ×3', '9,8': '更深的滑道' } },
    { name: '第 3 層・奈落', rows: ['#########U#', '#...#.....#', '#.L.#.###.#', '#...T.#L#.#', '###.###.#.#', '#E..#...E.#', '#.#.#.#####', '#.#...L..R#', '###########'],
      names: { '2,2': '一箱二手晶片', '4,3': '捕獸夾式的抓捕索', '7,3': '拆體客的貨櫃', '1,5': '拆體客 ×2', '8,5': '改裝的清潔機', '6,7': '裡面敲打的聲音', '9,7': '通風口下' } },
  ],
}
const CHUTE_CHAR: Record<string, string> = { S: 'E', U: '<', D: '>', E: 'M', T: 'P' }
function chuteMap(): SpecialMapEntry {
  const ids = ['c1', 'c2', 'c3']
  const sheets = TRASH_CHUTE.floors.map((f, i) => {
    const layout = f.rows.map((r) => [...r].map((c) => CHUTE_CHAR[c] ?? c).join(''))
    const find = (ch: string): Array<[number, number]> => layout.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [[x, y] as [number, number]] : [])))
    const links: NonNullable<SheetDef['links']> = [...(i > 0 ? [{ at: find('<'), to: ids[i - 1]! }] : []), ...(i < 2 ? [{ at: find('>'), to: ids[i + 1]! }] : [])]
    const kinds: Record<string, string> = {}
    const base = { id: ids[i]!, name: f.name, size: [11, 9] as [number, number], layout, dark: true } as SheetDef
    for (const m of markersInLayout(base)) {
      const nm = f.names[`${m.at[0]},${m.at[1]}`] ?? ''
      if (m.mark === 'M') kinds[m.id] = /拆體客/.test(nm) ? 'scav' : 'rats'
      if (m.mark === 'P') kinds[m.id] = 'wire'
      if (m.mark === 'L') kinds[m.id] = 'junk'
    }
    const cells = markersInLayout(base).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: f.names[`${m.at[0]},${m.at[1]}`] ?? '投口', ...(kinds[m.id] ? { kind: kinds[m.id]! } : {}) }))
    return { ...base, links, cells } as SheetDef
  })
  return areaMap('map_chute', sheets) as SpecialMapEntry
}
const MAP_CHUTE = { ...chuteMap(), size: [11, 9] as [number, number] }

const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'block', size: [16, 5],
  sheets: [{
    id: 'street', name, size: [16, 5], layout: ['################', '#F.F.F.F.F.F...#', 'E..............E', '#..............#', '################'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '垃圾投口' }, { id: 'F2', at: [3, 1], mark: 'F', name: '洞口' }, { id: 'F3', at: [5, 1], mark: 'F', name: '防空洞' },
      { id: 'F4', at: [7, 1], mark: 'F', name: '貨櫃區' }, { id: 'F5', at: [9, 1], mark: 'F', name: '夜裡的後門' }, { id: 'F6', at: [11, 1], mark: 'F', name: '四號塔投口' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [15, 2], mark: 'E', name: '東口' },
    ],
  }],
})

const hit = (name: string) => ({ from: 'unit', unit: enemyUnit('minion', 1, { name, hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })
const CASH = (n: number) => [{ kind: 'cash', amount: n }]
const ENCOUNTERS = { foe: { foes: [hit('鼠型無人機')], faction: 'hizakura', cover: 'sparse' } }
const TRAPS = { trap: { name: '漏電的管線', fail: CASH(-20) } }
const CACHES = { loot: { give: CASH(30) } }

const A_DARK = { id: 'a_dark', name: '黑暗區', district: 'd1', grade: 2, map: 'map_dark', entrance: { block: 'b_street', facility: 'F1' }, light: 'dark', refresh: { mode: 'leave' }, encounters: ENCOUNTERS, traps: TRAPS, caches: CACHES }
const A_CAVE = { ...A_DARK, id: 'a_cave', name: '洞穴', entrance: { block: 'b_street', facility: 'F2' }, refresh: { mode: 'never' } }
const A_LIT = {
  id: 'a_lit', name: '防空洞', district: 'd1', grade: 2, map: 'map_lit', entrance: { block: 'b_street', facility: 'F3' }, light: 'lit', refresh: { mode: 'never' },
  encounters: ENCOUNTERS,
  traps: { ...TRAPS, trap_fight: { name: '抓捕索', fail: [], fight: 'foe' } },
  caches: { ...CACHES, pool: { table: [{ weight: 1, give: CASH(11) }, { weight: 1, give: CASH(22) }, { weight: 1, give: CASH(33) }] } },
}
const A_DAYS = {
  id: 'a_days', name: '貨櫃迷宮', district: 'd1', grade: 1, map: 'map_days', entrance: { block: 'b_street', facility: 'F4' }, light: 'lit', refresh: { mode: 'days', days: 2 },
  encounters: ENCOUNTERS, traps: { trap: { name: '鐵絲網', check: { attr: 'tech', skill: 'mechanics', dc: 20 }, fail: CASH(-20) } }, caches: CACHES,
}
const A_NIGHT = { id: 'a_night', name: '後門的暗巷', district: 'd1', grade: 1, map: 'map_night', entrance: { block: 'b_street', facility: 'F5' }, light: 'night', refresh: { mode: 'never' }, encounters: ENCOUNTERS, traps: TRAPS, caches: CACHES }
const A_CHUTE = {
  id: 'a_chute', name: '垃圾滑道', district: 'd1', grade: 1, map: 'map_chute', entrance: { block: 'b_street', facility: 'F6' }, light: 'dark', refresh: { mode: 'leave' },
  encounters: { rats: { foes: [hit('鼠型無人機')] }, scav: { foes: [hit('拆體客')], faction: 'hizakura' } },
  traps: { wire: { name: '陷阱', fail: CASH(-5) } }, caches: { junk: { give: CASH(7) } },
}

const opt = (id: string, text: string, o: Rec = {}): Rec => ({ id, text, outcomes: { any: [] }, ...o })
const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } }, ...o })

const BASE: Record<string, Rec[]> = {
  special_map: [street('street', '後巷'), street('other', '隔壁'), MAP_DARK, MAP_LIT, MAP_DAYS, MAP_NIGHT, MAP_CHUTE] as unknown as Rec[],
  facility_type: [{ id: 'fac_door', name: '門' }],
  district: [{ id: 'd1', name: '舊城', grade: 1, price_mult: 1, blocks: ['b_street', 'b_other'] }],
  block: [
    { id: 'b_street', district: 'd1', name: '後巷', kind: 'block', map: 'm_street', exits: { E2: { to: 'b_other', arrive: 'E1' } }, facilities: Object.fromEntries(['F1', 'F2', 'F3', 'F4', 'F5', 'F6'].map((f) => [f, { type: 'fac_door', name: `門${f}` }])) },
    { id: 'b_other', district: 'd1', name: '隔壁', kind: 'block', map: 'm_other', exits: { E1: { to: 'b_street', arrive: 'E2' } }, facilities: {} },
  ],
  faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
  event_scope: [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'area', triggers: { enter_floor: 0, open: 0, rest: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
  enemy: [],
  item: [{ id: 'lamp', name: '頭燈', desc: '綁在頭上的小燈。', category: 'tool', size: 1, legal: 'free', tags: ['light'], grade: 1 }, { id: 'rock', name: '石頭', desc: '一塊石頭。', category: 'misc', size: 1, legal: 'free', tags: [], grade: 1 }],
  defeat_event: [df('df_plain', { default: true })],
  area: [A_DARK, A_CAVE, A_LIT, A_DAYS, A_NIGHT, A_CHUTE],
}

// ---- 替身 ----

const stub: Feature = {
  id: 'area_stub',
  install(k) {
    k.content.defineKind({ kind: 'enemy', owner: 'area_stub', validate: () => [] })
    // 休息做完的掛點：記下是哪一種休息
    k.hooks.on('rest.done', 'area_stub', ({ kind }) => [{ op: 'flag', key: `rest_done:${kind}`, value: true }] as Change[])
  },
}
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5)] })) } } as unknown as Feature

interface Heard { kind: string; outcome: string; result: Rec; by: string }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install(k) {
    k.hooks.on('activity.end', 'ears', (p) => {
      if (p.kind === 'site') log.push({ kind: p.kind, outcome: p.outcome, result: p.result, by: p.origin.by })
    })
  },
})

interface Rig {
  features?: Feature[]
  content?: Partial<Record<string, Rec[]>>
  seed?: number
  hour?: number
  log?: Heard[]
  noArea?: boolean
  lamp?: boolean
  attrs?: Rec
}

function rig(o: Rig = {}) {
  const features: Feature[] = [worldFeature, exploreFeature, TEST_COMBAT, GEAR, stub, directorFeature, eventRunFeature, defeatFeature, ears(o.log ?? []), sitesFeature, ...(o.features ?? [])]
  const content: Record<string, Rec[] | undefined> = { ...BASE, ...o.content }
  if (o.noArea) delete content.area
  for (const key of Object.keys(content)) if (content[key] === undefined) delete content[key]
  const g = makeGame({
    features, content: [{ id: 'areas_test', content: content as unknown as ContentPack['content'] }], seed: o.seed ?? 3,
    pc: { attrs: { tech: 10, intellect: 10, body: 20, ...(o.attrs ?? {}) }, skills: {} },
    patch: { money: { cred: 0, cash: 100 }, time: { day: 3, hour: o.hour ?? 10, minute: 0 }, ...(o.lamp ? { inventory: [{ id: 'lamp', qty: 1 }] } : {}) },
  }).game
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'sites.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]): Report[] => g.commit(draftOf(changes))
const go = (g: G, block: string, at?: string): Report[] => g.commit(arrive(g.k, g.state, block, at))
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const use = (g: G, id: string): Report[] => g.commit(sitesFeature.useHere(g.k, g.state, id))
const pos = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const at = (g: G) => g.state.maps.at
const run = (g: G) => readRun(g.state)
const instances = (g: G): string[] => Object.values(g.state.maps.instances).map((i) => i.def).sort()
const instOf = (g: G) => g.state.maps.instances[at(g)!.map]!
const foes = (g: G): string[] => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe').map((u) => u.name)
const loc = (g: G): GameState['location'] => g.state.location
const cash = (g: G): number => g.state.money.cash
const minutes = (g: G): number => toMinutes(g.state.time)

const FAC: Record<string, string> = { a_dark: 'F1', a_cave: 'F2', a_lit: 'F3', a_days: 'F4', a_night: 'F5', a_chute: 'F6' }
/** 站在街上的入口設施，點「進入<區>」。 */
function enter(g: G, area: string, o: { floor?: number } = {}): Report[] {
  go(g, 'b_street', FAC[area])
  const rs = use(g, `sites.area:${area}`)
  void o
  return rs
}
function walk(g: G, to: [number, number] | 'north' | 'south' | 'east' | 'west'): Report[] {
  const r = g.gridMove(to)
  expect(r.status, r.reason).toBe('applied')
  return r.reports
}
/** 走到走廊上的某一格再往南踩進標記（標記在走廊的南邊一格）。 */
const stepOn = (g: G, x: number): Report[] => {
  walk(g, [x, 1])
  return walk(g, 'south')
}
async function winFight(g: G): Promise<void> {
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
}
async function loseAndAccept(g: G): Promise<Report[]> {
  g.state.battle!.result = { outcome: 'lose', text: '輸了。' }
  await g.finishBattle()
  g.commit(chooseOption(g.k, g.state, 'o1'))
  return g.commit(acceptDefeat(g.k, g.state))
}
/** 離開（站在第 1 層的 E 上）。 */
const leave = (g: G, area: string): Report[] => use(g, `sites.exit:${area}`)
const markerAt = (g: G, id: string, sheet?: string): [number, number] => {
  const inst = instOf(g)
  const map = instanceDef(g.k, inst)
  const def = map.sheets.find((s) => s.id === (sheet ?? at(g)!.sheet))!
  return def.cells!.find((m) => m.id === id)!.at
}
const stateTrap = (rs: Report[]) => rs.find((r) => r.action === 'sites.trap')
const rollOf = (rs: Report[]) => stateTrap(rs)!.timeline.find((b) => b.tag === 'grid.roll')!.roll!

// ================================================================================================================================

describe('進去、走樓梯、從第 1 層的 E 出來', () => {
  it('站在 F2 列「進入洞穴」；點了：placeOf 是 area、第 1 層、location 不動；兩份報告 sites.go、sites.enter；enter_floor 帶區、district、層', () => {
    const g = rig()
    go(g, 'b_street', 'F2')
    expect(usesHere(g).filter((u) => u.id.startsWith('sites.'))).toEqual([{ id: 'sites.area:a_cave', name: '進入洞穴', block: null }])
    const before = JSON.stringify(loc(g))
    const rs = use(g, 'sites.area:a_cave')
    expect(actions(rs)).toEqual(['sites.go', 'sites.enter'])
    expect(rs[1]!.triggers).toEqual([{ point: ENTER_FLOOR, where: { place: 'area', area: 'a_cave', district: 'd1', floor: 'a1' } }])
    expect(pos(g)).toEqual([0, 1])
    expect(placeOf(g.state)).toMatchObject({ where: 'area', id: 'a_cave', floor: 1, sheet: 'a1' })
    expect(JSON.stringify(loc(g))).toBe(before)
    expect(run(g)).toMatchObject({ kind: 'area', id: 'a_cave', floor: 'a1' })
    expect(instOf(g)).toMatchObject({ def: 'map_dark', owner: 'sites:area:a_cave', place: { where: 'area', id: 'a_cave', sheets: ['a1', 'a2', 'a3'] }, ext: { grade: 2, dc_base: 14 } })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(['site'])
    expect(g.blockOf('commit:trade.checkout')).toBe('你在洞穴裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。')
    expect(g.blockOf('grid.move')).toBeNull()
  })

  it('別的設施沒有入口；站在別處的標記也沒有；在區裡再點別的區：先離開', () => {
    const g = rig()
    go(g, 'b_street', 'E1')
    expect(useIds(g).filter((id) => id.startsWith('sites.'))).toEqual([])
    enter(g, 'a_cave')
    expect(g.k.activity.active(g.state)).toHaveLength(1)
    expect(() => g.k.activity.blockOf(g.state, 'site.start', undefined, { kind: 'site', setup: { area: 'a_lit' } })).not.toThrow()
  })

  it('走樓梯換層：enter_floor 每層一次、run.floor 跟著換、平地走動不發；三層', () => {
    const g = rig()
    enter(g, 'a_cave')
    let rs = walk(g, [8, 1])
    expect(rs.flatMap((r) => r.triggers ?? [])).toEqual([{ point: ENTER_FLOOR, where: { place: 'area', area: 'a_cave', district: 'd1', floor: 'a2' } }])
    expect(placeOf(g.state)).toMatchObject({ floor: 2, sheet: 'a2' })
    expect(run(g)).toMatchObject({ floor: 'a2' })
    rs = walk(g, [3, 1])
    expect(rs.flatMap((r) => r.triggers ?? [])).toEqual([])
    walk(g, [8, 1])
    // 回頭走到 (7,1) 再踩 (8,1)：第 3 層
    expect(placeOf(g.state)).toMatchObject({ floor: 3, sheet: 'a3' })
    expect(run(g)).toMatchObject({ floor: 'a3' })
    expect(areaView(g.k, g.state)).toMatchObject({ floor: { index: 3, count: 3, id: 'a3', name: '黑暗三層' } })
  })

  it('第 1 層的 E 列「離開<區名>」、第 2 層沒有；離開回到入口設施、activity.end 一次（left）、run 清掉', () => {
    const log: Heard[] = []
    const g = rig({ log })
    enter(g, 'a_lit')
    expect(usesHere(g).find((u) => u.id === 'sites.exit:a_lit')).toEqual({ id: 'sites.exit:a_lit', name: '離開防空洞', block: null })
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ floor: 2 })
    expect(useIds(g).filter((id) => id.startsWith('sites.'))).toEqual([])
    expect(() => use(g, 'sites.exit:a_lit')).toThrow(ActionBlocked)
    // 第 2 層落在 (0,1) 的連接格；走開再踩回去回第 1 層，落在 (8,1)，再走回入口
    walk(g, [1, 1])
    walk(g, [0, 1])
    expect(placeOf(g.state)).toMatchObject({ floor: 1 })
    walk(g, [0, 1])
    expect(pos(g)).toEqual([0, 1])
    const rs = leave(g, 'a_lit')
    expect(actions(rs)).toEqual(['sites.leave'])
    expect(rs[0]!.outcome).toMatchObject({ result: 'left', summary: '你離開了防空洞。' })
    expect(at(g)).toMatchObject({ sheet: 'street', x: 5, y: 1 })
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F3' })
    expect(run(g)).toBeNull()
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(log).toEqual([{ kind: 'site', outcome: 'left', result: { area: 'a_lit' }, by: 'sites' }])
  })

  it('不在 E 上點離開：ActionBlocked、句子寫出要走到哪', () => {
    const g = rig()
    enter(g, 'a_lit')
    walk(g, [3, 1])
    expect(() => exitAreaDraft(g.k, g.state, 'a_lit')).toThrow('要走到防空洞的入口（第 1 層）才能離開。')
  })

  it('requires 不成立：灰掉、原因句是條件的說明；點了丟 ActionBlocked；立了旗標就能進', () => {
    const g = rig({ content: { area: [{ ...A_LIT, requires: { kind: 'flag', key: 'key_found' } }] } })
    go(g, 'b_street', 'F3')
    expect(usesHere(g).find((u) => u.id === 'sites.area:a_lit')).toEqual({ id: 'sites.area:a_lit', name: '進入防空洞', block: '還沒有發生過需要的那件事' })
    const before = stateHash(g.state)
    expect(() => use(g, 'sites.area:a_lit')).toThrow('還沒有發生過需要的那件事')
    expect(stateHash(g.state)).toBe(before)
    commit(g, [{ op: 'flag', key: 'key_found', value: true }])
    expect(usesHere(g).find((u) => u.id === 'sites.area:a_lit')!.block).toBeNull()
    use(g, 'sites.area:a_lit')
    expect(placeOf(g.state)).toMatchObject({ where: 'area', id: 'a_lit' })
  })
})

describe('光線（W105）', () => {
  it('黑暗：沒有光時視野 1、帶著 light 標籤的物品是 3；石頭不算；亮的區 5（帶燈也是 5）', () => {
    const dark = rig()
    enter(dark, 'a_cave')
    expect(gridView(dark.k, dark.state)!.sight).toBe(1)
    expect(areaView(dark.k, dark.state)).toMatchObject({ dark: true, hasLight: false, sight: 1 })
    const rock = rig()
    rock.state.inventory.push({ id: 'rock', qty: 1 })
    enter(rock, 'a_cave')
    expect(gridView(rock.k, rock.state)!.sight).toBe(1)
    const lamp = rig({ lamp: true })
    enter(lamp, 'a_cave')
    expect(gridView(lamp.k, lamp.state)!.sight).toBe(3)
    expect(areaView(lamp.k, lamp.state)).toMatchObject({ dark: true, hasLight: true, sight: 3 })
    const lit = rig({ lamp: true })
    enter(lit, 'a_lit')
    expect(gridView(lit.k, lit.state)!.sight).toBe(5)
    expect(areaView(lit.k, lit.state)).toMatchObject({ dark: false, hasLight: true, sight: 5 })
    const lit2 = rig()
    enter(lit2, 'a_lit')
    expect(gridView(lit2.k, lit2.state)!.sight).toBe(5)
  })

  it('night 的區：白天 5、夜晚沒有光 1、夜晚帶光 3；黃金時段與深夜都算夜晚、清晨不算', () => {
    const day = rig({ hour: 10 })
    enter(day, 'a_night')
    expect(gridView(day.k, day.state)!.sight).toBe(5)
    for (const [hour, sight] of [[19, 1], [21, 1], [23, 1], [0, 1], [2, 1], [3, 5], [15, 5]] as const) {
      const g = rig({ hour })
      enter(g, 'a_night')
      expect(gridView(g.k, g.state)!.sight, `hour ${hour}`).toBe(sight)
    }
    const lampNight = rig({ hour: 21, lamp: true })
    enter(lampNight, 'a_night')
    expect(gridView(lampNight.k, lampNight.state)!.sight).toBe(3)
  })

  it('沒有任何物品時一律沒有光', () => {
    for (const area of ['a_cave', 'a_lit', 'a_night']) {
      const g = rig({ hour: 21 })
      expect(g.state.inventory).toEqual([])
      enter(g, area)
      expect(areaView(g.k, g.state)!.hasLight).toBe(false)
    }
  })

  it('照明只在 run.map 上回答：離開之後存著的實例（never）問照明沒有回答、進行中的才有', () => {
    const g = rig({ lamp: true })
    enter(g, 'a_cave')
    const kept = at(g)!.map
    const probe = () => {
      const inst = g.state.maps.instances[kept]!
      const map = instanceDef(g.k, inst)
      const def = map.sheets[0]!
      const ctx = { k: g.k, state: g.state, sheet: new Sheet(def), map, at: { map: kept, sheet: def.id, x: 0, y: 1 }, step: 0, last: true, instance: inst }
      return g.k.grid.lightRules().map((fn) => fn(ctx)).filter((v) => typeof v === 'number')
    }
    expect(probe()).toEqual([3])
    leave(g, 'a_cave')
    expect(g.state.maps.instances[kept]).toBeDefined()
    expect(probe()).toEqual([])
  })

  it('暗而沒有光時開打：戰場帶 dark；有光、亮的區、白天的 night 區都沒有', async () => {
    const dark = rig()
    enter(dark, 'a_cave')
    stepOn(dark, 2)
    expect(dark.state.battle!.field).toMatchObject({ dark: true })
    const lamp = rig({ lamp: true })
    enter(lamp, 'a_cave')
    stepOn(lamp, 2)
    expect(lamp.state.battle!.field.dark).toBeUndefined()
    const lit = rig()
    enter(lit, 'a_lit')
    stepOn(lit, 2)
    expect(lit.state.battle!.field.dark).toBeUndefined()
    const day = rig({ hour: 10 })
    enter(day, 'a_night')
    stepOn(day, 2)
    expect(day.state.battle!.field.dark).toBeUndefined()
    const night = rig({ hour: 22 })
    enter(night, 'a_night')
    stepOn(night, 2)
    expect(night.state.battle!.field).toMatchObject({ dark: true })
    // 命中 −2：戰場的 dark 對沒有夜視的攻擊者加迴避（combat 的 darkEvade 2）
    await winFight(night)
  })
})

describe('陷阱 P', () => {
  /** 在 a_lit 第 1 層從 E 走到陷阱（4,2）。 */
  const trapRun = (seed: number, o: Rig = {}) => {
    const g = rig({ seed, ...o })
    enter(g, 'a_lit')
    const rs = stepOn(g, 4)
    return { g, rs }
  }
  const findSeed = (pred: (rs: Report[]) => boolean, o: Rig = {}): number => {
    for (let seed = 1; seed <= 200; seed++) if (pred(trapRun(seed, o).rs)) return seed
    throw new Error('找不到合用的種子')
  }
  const passed = (rs: Report[]): boolean => stateTrap(rs)!.outcome.result === 'avoided'

  it('DC 13（智識＋調查）；暗而沒有光 16；有光回到 13；亮的區 13；check 寫了用自己的 attr 與 dc', () => {
    const lit = trapRun(5).rs
    expect(rollOf(lit)).toMatchObject({ dc: 13, attr: 'intellect', skill: 'investigate' })
    const cave = rig()
    enter(cave, 'a_cave')
    expect(rollOf(stepOn(cave, 4))).toMatchObject({ dc: 16 })
    const lamp = rig({ lamp: true })
    enter(lamp, 'a_cave')
    expect(rollOf(stepOn(lamp, 4))).toMatchObject({ dc: 13 })
    const days = rig()
    enter(days, 'a_days')
    expect(rollOf(stepOn(days, 4))).toMatchObject({ dc: 20, attr: 'tech', skill: 'mechanics' })
    // night 的區夜晚沒有光也 +3；白天不加
    const night = rig({ hour: 22 })
    enter(night, 'a_night')
    expect(rollOf(stepOn(night, 4))).toMatchObject({ dc: 16 })
    const nightDay = rig({ hour: 10 })
    enter(nightDay, 'a_night')
    expect(rollOf(stepOn(nightDay, 4))).toMatchObject({ dc: 13 })
  })

  it('成功：「你看到了＿＿，繞過去。」、錢不動、那一格記 used；報告 sites.trap 有一拍 grid.roll', () => {
    const seed = findSeed(passed)
    const { g, rs } = trapRun(seed)
    expect(actions(rs)).toEqual(['grid.move', 'sites.trap'])
    expect(stateTrap(rs)!.outcome).toMatchObject({ result: 'avoided', summary: '你看到了漏電的管線，繞過去。' })
    expect(stateTrap(rs)!.timeline.map((b) => b.tag)).toEqual(['grid.roll'])
    expect(cash(g)).toBe(100)
    expect(instOf(g).sheets.l1!.cells['4,2']).toMatchObject({ used: true })
    expect(g.state.battle).toBeNull()
  })

  it('失敗：照 fail 的效果（內建來源）；踩過的不再觸發（走開再走回來沒有報告）', () => {
    const seed = findSeed((rs) => !passed(rs))
    const { g, rs } = trapRun(seed)
    expect(stateTrap(rs)!.outcome).toMatchObject({ result: 'sprung' })
    expect(stateTrap(rs)!.outcome.summary).toMatch(/^漏電的管線發動了：/)
    expect(cash(g)).toBe(80)
    expect(instOf(g).sheets.l1!.cells['4,2']).toMatchObject({ used: true })
    walk(g, 'north')
    const again = walk(g, 'south')
    expect(actions(again)).toEqual(['grid.move'])
    expect(cash(g)).toBe(80)
  })

  it('有 fight 的陷阱：失敗之後開打（origin.ext.sites.trap）；成功就沒有', () => {
    const toL2 = (seed: number) => {
      const g = rig({ seed })
      enter(g, 'a_lit')
      walk(g, [8, 1])
      const rs = stepOn(g, 4)
      return { g, rs }
    }
    let failed: ReturnType<typeof toL2> | undefined
    let okTrap: ReturnType<typeof toL2> | undefined
    for (let seed = 1; seed <= 200 && !(failed && okTrap); seed++) {
      const r = toL2(seed)
      if (passed(r.rs)) okTrap ??= r
      else failed ??= r
    }
    expect(failed!.g.state.battle).not.toBeNull()
    expect(foes(failed!.g)).toEqual(['鼠型無人機'])
    expect(failed!.g.state.battle!.origin.ext).toMatchObject({ sites: { area: 'a_lit', marker: 'P1', trap: true } })
    expect(instOf(failed!.g).sheets.l2!.cells['4,2']).toMatchObject({ used: true })
    expect(stateTrap(failed!.rs)!.outcome.summary).toBe('抓捕索發動了。')
    expect(okTrap!.g.state.battle).toBeNull()
  })

  it('area_rule 蓋掉 trap_dc 與 dark_dc', () => {
    const g = rig({ content: { area_rule: [{ id: 'default', trap_dc: 15, dark_dc: 5 }] } })
    expect(areaRules(g.k)).toMatchObject({ trap_dc: 15, dark_dc: 5, light_sight: 3 })
    enter(g, 'a_cave')
    expect(rollOf(stepOn(g, 4))).toMatchObject({ dc: 20 })
  })
})

describe('遭遇 M', () => {
  it('踩到開打：mode meat、隊伍、foes、cover、faction、origin.ext.sites；贏了那一格 used，再踩沒有戰鬥', async () => {
    const g = rig()
    enter(g, 'a_lit')
    const rs = stepOn(g, 2)
    expect(actions(rs)).toEqual(['grid.move', 'battle.start'])
    expect(foes(g)).toEqual(['鼠型無人機'])
    const b = g.state.battle!
    expect(b.mode).toBe('meat')
    expect(b.origin).toMatchObject({ escapable: true, place: '標記 M1', faction: 'hizakura', ext: { sites: { area: 'a_lit', sheet: 'l1', marker: 'M1', at: [2, 2] } } })
    expect(b.grade).toBe(2)
    expect(Object.values(b.units).filter((u) => u.side === 'ally').map((u) => u.id)).toHaveLength(1)
    await winFight(g)
    expect(instOf(g).sheets.l1!.cells['2,2']).toMatchObject({ used: true })
    expect(g.state.battle).toBeNull()
    walk(g, 'north')
    expect(g.state.battle).toBeNull()
    walk(g, 'south')
    expect(g.state.battle).toBeNull()
    expect(run(g)).toMatchObject({ kind: 'area', id: 'a_lit' })
  })

  it('輸了、接受戰敗：回到入口外面（F3）、sites.thrown、activity.end 一次（thrown）；location 不變；never 的實例存著、那一格沒 used', async () => {
    const log: Heard[] = []
    const g = rig({ log })
    enter(g, 'a_lit')
    stepOn(g, 2)
    const before = JSON.stringify(loc(g))
    const rs = await loseAndAccept(g)
    expect(actions(rs)).toEqual(['defeat.accept', 'sites.thrown'])
    expect(rs[1]!.outcome).toMatchObject({ result: 'thrown', summary: '你被丟了出來。' })
    expect(run(g)).toBeNull()
    expect(at(g)).toMatchObject({ sheet: 'street', x: 5, y: 1 })
    expect(JSON.stringify(loc(g))).toBe(before)
    expect(instances(g)).toEqual(['m_street', 'map_lit'])
    expect(log).toEqual([{ kind: 'site', outcome: 'thrown', result: { area: 'a_lit', outside: true }, by: 'sites' }])
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(defeatOf(g.state)).toBeNull()
    // 再進去：同一份、M 還在
    use(g, 'sites.area:a_lit')
    stepOn(g, 2)
    expect(g.state.battle).not.toBeNull()
  })

  it('leave 的區輸了：實例關掉；人被帶去別處（maps.at 換掉）時只清掉、不搬', async () => {
    const g = rig({ seed: 11 })
    enter(g, 'a_chute')
    const id = at(g)!.map
    // 走去第 1 層第一個遭遇（沿途的陷阱先擲掉）
    const target = markerAt(g, 'M1')
    for (let i = 0; i < 12 && !g.state.battle; i++) {
      const r = g.gridMove(target)
      if (r.status === 'refused') break
    }
    expect(g.state.battle).not.toBeNull()
    await loseAndAccept(g)
    expect(g.state.maps.instances[id]).toBeUndefined()
    expect(instances(g)).toEqual(['m_street'])
    expect(run(g)).toBeNull()

    // 戰敗的事件把人帶去隔壁：thrownAreaDraft 只清掉 run、不搬（never 的實例存著）
    const h = rig()
    enter(h, 'a_lit')
    const map = at(h)!.map
    commit(h, arrive(h.k, h.state, 'b_other').changes)
    expect(loc(h)).toMatchObject({ block: 'b_other' })
    const rs = h.commit(thrownAreaDraft(h.k, h.state, run(h)!))
    expect(rs[0]!.outcome).toMatchObject({ result: 'cleared' })
    expect(run(h)).toBeNull()
    expect(loc(h)).toMatchObject({ block: 'b_other' })
    expect(h.state.maps.instances[map]).toBeDefined()
    expect(readSites(h.state).kept).toEqual({ a_lit: map })
  })
})

describe('藏貨 L', () => {
  it('翻找：站上 L 列「翻找」；give 給東西、那一格 used、觸發點 open（where 同 enter_floor）；翻過的灰掉「已經翻過了。」、再點丟 ActionBlocked', () => {
    const g = rig()
    enter(g, 'a_lit')
    stepOn(g, 6)
    expect(usesHere(g).find((u) => u.id === 'sites.loot')).toEqual({ id: 'sites.loot', name: '翻找', block: null, auto: true })
    const rs = use(g, 'sites.loot')
    expect(actions(rs)).toEqual(['sites.loot'])
    expect(rs[0]!.triggers).toEqual([{ point: 'open', where: { place: 'area', area: 'a_lit', district: 'd1', floor: 'l1' } }])
    expect(cash(g)).toBe(130)
    expect(instOf(g).sheets.l1!.cells['6,2']).toMatchObject({ used: true })
    expect(usesHere(g).find((u) => u.id === 'sites.loot')).toEqual({ id: 'sites.loot', name: '翻找', block: '已經翻過了。', auto: true })
    expect(() => use(g, 'sites.loot')).toThrow('已經翻過了。')
    expect(cash(g)).toBe(130)
  })

  it('不在 L 上點翻找：ActionBlocked', () => {
    const g = rig()
    enter(g, 'a_lit')
    expect(useIds(g)).not.toContain('sites.loot')
    expect(() => use(g, 'sites.loot')).toThrow(ActionBlocked)
  })

  it('table：照權重擲一次；同一個存檔同一次翻出來一樣、不同種子三種都會出現；只擲一次（再翻丟錯）', () => {
    const roll = (seed: number): number => {
      const g = rig({ seed })
      enter(g, 'a_lit')
      walk(g, [8, 1])
      walk(g, [6, 1])
      walk(g, 'south')
      use(g, 'sites.loot')
      return cash(g) - 100
    }
    const seen = new Set<number>()
    for (let seed = 1; seed <= 60; seed++) {
      const v = roll(seed)
      expect([11, 22, 33]).toContain(v)
      expect(roll(seed)).toBe(v)
      seen.add(v)
    }
    expect([...seen].sort()).toEqual([11, 22, 33])
  })
})

describe('安全點 R：短休（W109）', () => {
  it('列「短休」、沒有「睡一覺」；做了：時間 +30 分鐘、rest.done 的變更（breath）、觸發點 rest', () => {
    const g = rig()
    enter(g, 'a_lit')
    walk(g, [7, 1])
    walk(g, [7, 3])
    expect(usesHere(g)).toEqual([{ id: 'sites.rest', name: '短休', block: null, auto: true }])
    expect(useIds(g).some((id) => /sleep|camp/.test(id))).toBe(false)
    const t0 = minutes(g)
    const rs = use(g, 'sites.rest')
    expect(actions(rs)).toEqual(['sites.rest'])
    expect(rs[0]!.outcome).toMatchObject({ result: 'rested' })
    expect(rs[0]!.triggers).toEqual([{ point: 'rest', where: { place: 'area', area: 'a_lit', district: 'd1', floor: 'l1' } }])
    expect(minutes(g) - t0).toBe(30)
    expect(g.state.flags['rest_done:breath']).toBe(true)
    expect(g.state.flags['rest_done:sleep']).toBeUndefined()
  })

  it('rest_minutes 可以被規則表蓋掉；不在 R 上點短休丟錯', () => {
    const g = rig({ content: { area_rule: [{ id: 'default', rest_minutes: 45 }] } })
    enter(g, 'a_lit')
    expect(() => use(g, 'sites.rest')).toThrow(ActionBlocked)
    walk(g, [7, 1])
    walk(g, [7, 3])
    const t0 = minutes(g)
    use(g, 'sites.rest')
    expect(minutes(g) - t0).toBe(45)
  })
})

describe('刷新（W108）', () => {
  type Pos = Record<string, Array<[string, [number, number]]>>
  /** 每一層的 M、L 在哪（照 id 排）。 */
  const spots = (g: G): Pos => {
    const map = instanceDef(g.k, instOf(g))
    return Object.fromEntries(map.sheets.map((s) => [s.id, (s.cells ?? []).filter((m) => m.mark === 'M' || m.mark === 'L').map((m) => [m.id, [m.at[0], m.at[1]] as [number, number]] as [string, [number, number]])]))
  }
  const flat = (g: G): string => JSON.stringify(spots(g))
  const layoutsWithoutSpots = (g: G): string[][] => instanceDef(g.k, instOf(g)).sheets.map((s) => s.layout.map((r) => r.replace(/[ML]/g, '.')))

  it('leave：每次進去重擺（兩次不同）、版面其餘逐格相同、不在 E／樓梯／R 的隔壁；離開關掉實例', () => {
    const g = rig({ seed: 5 })
    enter(g, 'a_dark')
    const first = flat(g)
    const base = layoutsWithoutSpots(g)
    const id1 = at(g)!.map
    // 擺放的記錄：開的是整筆定義（gen），by sites
    expect(instOf(g).gen).toMatchObject({ by: 'sites', map: { id: 'map_dark' } })
    leave(g, 'a_dark')
    expect(g.state.maps.instances[id1]).toBeUndefined()
    expect(readSites(g.state).kept).toBeUndefined()
    enter(g, 'a_dark')
    expect(at(g)!.map).not.toBe(id1)
    expect(flat(g)).not.toBe(first)
    expect(layoutsWithoutSpots(g)).toEqual(base)
    // 都和原本的標記數量一樣、名字與 kind 還在
    const marks = instanceDef(g.k, instOf(g)).sheets.map((s) => (s.cells ?? []).map((m) => m.mark).sort().join(''))
    expect(marks).toEqual(MAP_DARK.sheets.map((s) => (s.cells ?? []).map((m) => m.mark).sort().join('')))
    // 離 E、<、>、R 都大於 1
    for (const s of instanceDef(g.k, instOf(g)).sheets) {
      const sheet = new Sheet(s)
      const anchors: Array<[number, number]> = []
      for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (['entry', 'stair_up', 'stair_down', 'rest_spot'].includes(sheet.kindAt(x, y))) anchors.push([x, y])
      for (const m of s.cells ?? []) {
        if (m.mark !== 'M' && m.mark !== 'L') continue
        for (const [ax, ay] of anchors) expect(Math.abs(ax - m.at[0]) + Math.abs(ay - m.at[1]), `${s.id} ${m.id}`).toBeGreaterThan(1)
      }
    }
    expect(readSites(g.state).visits).toEqual({ a_dark: 2 })
  })

  it('同一個存檔、同一次進去，擺出來一樣；不同的存檔不同；報告帶 rng', () => {
    const a = rig({ seed: 5 })
    const b = rig({ seed: 5 })
    const c = rig({ seed: 6 })
    const ra = enter(a, 'a_dark')
    enter(b, 'a_dark')
    enter(c, 'a_dark')
    expect(flat(a)).toBe(flat(b))
    expect(flat(c)).not.toBe(flat(a))
    expect(ra.flatMap((r) => r.changes).filter((ch) => ch.op === 'rng')).toEqual([{ op: 'rng', advance: 1 }])
    // 第二次進去照存檔的亂數與第幾次進去：同一串操作一樣
    for (const g of [a, b]) {
      leave(g, 'a_dark')
      enter(g, 'a_dark')
    }
    expect(flat(a)).toBe(flat(b))
  })

  it('never：第一次開一份（版面不洗牌）、離開不關；打倒的遭遇、翻過的藏貨、踩過的陷阱離開再進去還在', async () => {
    const g = rig()
    enter(g, 'a_lit')
    const id = at(g)!.map
    expect(instOf(g).gen).toBeUndefined()
    await (async () => {
      stepOn(g, 2)
      await winFight(g)
      walk(g, 'north')
      stepOn(g, 6)
      use(g, 'sites.loot')
      walk(g, 'north')
      stepOn(g, 4)
    })()
    walk(g, [0, 1])
    leave(g, 'a_lit')
    expect(g.state.maps.instances[id]).toBeDefined()
    expect(readSites(g.state).kept).toEqual({ a_lit: id })
    expect(at(g)).toMatchObject({ sheet: 'street' })
    const cashAfter = cash(g)
    enter(g, 'a_lit')
    expect(at(g)!.map).toBe(id)
    expect(pos(g)).toEqual([0, 1])
    const cells = instOf(g).sheets.l1!.cells
    expect(cells['2,2']).toMatchObject({ used: true })
    expect(cells['6,2']).toMatchObject({ used: true })
    expect(cells['4,2']).toMatchObject({ used: true })
    // 再走過去：沒有戰鬥、沒有陷阱、不能再翻
    const rs = [...stepOn(g, 2), ...(walk(g, 'north'), stepOn(g, 4))]
    expect(g.state.battle).toBeNull()
    expect(actions(rs)).not.toContain('sites.trap')
    expect(cash(g)).toBe(cashAfter)
    walk(g, 'north')
    stepOn(g, 6)
    expect(usesHere(g).find((u) => u.id === 'sites.loot')!.block).toBe('已經翻過了。')
  })

  it('days: 2：隔一天還在（同一份、用過的還在）、隔兩天重擺（關掉舊的、開新的、記新的那一天）', () => {
    const g = rig({ seed: 8 })
    enter(g, 'a_days')
    const id = at(g)!.map
    expect(instOf(g).ext).toMatchObject({ opened: 3 })
    expect(instOf(g).gen).toBeUndefined()
    walk(g, [6, 1])
    walk(g, 'south')
    use(g, 'sites.loot')
    walk(g, 'north')
    walk(g, [0, 1])
    leave(g, 'a_days')
    expect(areaView(g.k, g.state)).toBeNull()

    commit(g, [{ op: 'time', minutes: 24 * 60 }])
    expect(g.state.time.day).toBe(4)
    enter(g, 'a_days')
    expect(at(g)!.map).toBe(id)
    expect(instOf(g).sheets.d1!.cells['6,2']).toMatchObject({ used: true })
    leave(g, 'a_days')

    commit(g, [{ op: 'time', minutes: 24 * 60 }])
    expect(g.state.time.day).toBe(5)
    enter(g, 'a_days')
    expect(at(g)!.map).not.toBe(id)
    expect(g.state.maps.instances[id]).toBeUndefined()
    expect(instOf(g).ext).toMatchObject({ opened: 5 })
    expect(instOf(g).gen).toMatchObject({ by: 'sites' })
    expect(instOf(g).sheets.d1?.cells['6,2']).toBeUndefined()
    expect(readSites(g.state).kept).toEqual({ a_days: at(g)!.map })
    expect(areaView(g.k, g.state)!.refresh).toEqual({ mode: 'days', days: 2, nextDay: 7 })
  })

  it('讀檔時存著的那份實例不在了就當沒有（開一份新的）', () => {
    const g = rig()
    enter(g, 'a_lit')
    const id = at(g)!.map
    walk(g, [0, 1])
    leave(g, 'a_lit')
    commit(g, [{ op: 'map.close', id }])
    expect(g.state.maps.instances[id]).toBeUndefined()
    expect(readSites(g.state).kept).toEqual({ a_lit: id })
    enter(g, 'a_lit')
    expect(at(g)!.map).not.toBe(id)
    expect(readSites(g.state).kept).toEqual({ a_lit: at(g)!.map })
  })

  it('垃圾滑道（舊介面的資料改寫）：三層、黑、leave；進去、走到第 2 層、離開；離開之後關掉', () => {
    const g = rig({ seed: 2, lamp: true })
    enter(g, 'a_chute')
    expect(placeOf(g.state)).toMatchObject({ where: 'area', id: 'a_chute', floor: 1, sheet: 'c1' })
    expect(areaView(g.k, g.state)).toMatchObject({ area: { name: '垃圾滑道' }, floor: { index: 1, count: 3 }, light: 'dark', dark: true, hasLight: true, sight: 3, refresh: { mode: 'leave', nextDay: null } })
    expect(pos(g)).toEqual([5, 0])
    expect(markerAt(g, 'E1')).toEqual([5, 0])
    // 每一層都有安全點、第 1 層只有一個 E
    for (const s of MAP_CHUTE.sheets) expect((s.cells ?? []).some((m) => m.mark === 'R')).toBe(true)
    expect(MAP_CHUTE.sheets.map((s) => (s.cells ?? []).filter((m) => m.mark === 'E').length)).toEqual([1, 0, 0])
    leave(g, 'a_chute')
    expect(instances(g)).toEqual(['m_street'])
  })
})

describe('refreshSheet 的性質（純函式、任意種子）', () => {
  const sheets: SheetDef[] = [...MAP_DARK.sheets, ...MAP_LIT.sheets, ...MAP_CHUTE.sheets]
  const siblingIds = (s: SheetDef): string[] => (MAP_CHUTE.sheets.includes(s) ? MAP_CHUTE : MAP_DARK.sheets.includes(s) ? MAP_DARK : MAP_LIT).sheets.map((x) => x.id)
  const norm = (def: SheetDef): string[] => def.layout.map((r) => r.replace(/[ML]/g, '.'))

  it('標記數量、name 與 kind 的集合不變；M、L 以外的格子不動；過 sheetProblems；不動輸入；同一個 rand 一樣', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 2 ** 31 - 1 }), fc.integer({ min: 0, max: 2 }), (seed, keep) => {
      for (const def of sheets) {
        const before = JSON.stringify(def)
        const r1 = new Rng(seed)
        const out = refreshSheet(def, () => r1.next(), keep)
        expect(JSON.stringify(def)).toBe(before)
        const r2 = new Rng(seed)
        expect(JSON.stringify(refreshSheet(def, () => r2.next(), keep))).toBe(JSON.stringify(out))
        const moved = (d: SheetDef) => (d.cells ?? []).filter((m) => m.mark === 'M' || m.mark === 'L')
        const sig = (d: SheetDef) => moved(d).map((m) => `${m.mark}|${m.name}|${m.kind}`).sort()
        expect(sig(out)).toEqual(sig(def))
        expect((out.cells ?? []).length).toBe((def.cells ?? []).length)
        // 其餘的格子與版面逐格不動
        expect(norm(out)).toEqual(norm(def))
        const fixed = (d: SheetDef) => JSON.stringify((d.cells ?? []).filter((m) => m.mark !== 'M' && m.mark !== 'L'))
        expect(fixed(out)).toBe(fixed(def))
        expect(out.links).toEqual(def.links)
        expect(out.dark).toBe(def.dark)
        expect(sheetProblems(out, siblingIds(def), { minSpots: 0 })).toEqual([])
        // 位置離 E、<、>、H、R 大於 keep
        const sheet = new Sheet(out)
        for (const m of moved(out)) {
          for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) {
            if (['entry', 'stair_up', 'stair_down', 'lift', 'rest_spot'].includes(sheet.kindAt(x, y))) expect(Math.abs(x - m.at[0]) + Math.abs(y - m.at[1])).toBeGreaterThan(keep)
          }
        }
        // 標記 id 照掃描順序（markersInLayout）
        expect((out.cells ?? []).map((m) => m.id).sort()).toEqual(markersInLayout(out).filter((m) => m.mark !== '!').map((m) => m.id).sort())
      }
    }), { numRuns: 120 })
  })

  it('放不下就丟錯（說明格子數）；沒有要搬的標記時回傳一樣的複本', () => {
    const tiny = sheetOf('t', '小', ['#####', 'E.M.L', '#####'].map((r) => r.padEnd(5, '#')).map((r, i) => (i === 1 ? 'E.M.L' : r)), {})
    // 擺放的格子都在入口與標記旁邊：keep 大到沒有地方放
    expect(() => refreshSheet(tiny, () => 0.5, 9)).toThrow(/放得下遭遇與藏貨的格子只有 0 個，要搬 2 個/)
    const none = sheetOf('n', '空', ['#####', 'E...#', '#####'])
    expect(refreshSheet(none, () => 0.5, 1)).toEqual(none)
  })
})

describe('事件 move { area, floor?, at? }', () => {
  const ev = (id: string, move: Rec, o: Rec = {}): Rec => ({ id, scope: 'street', triggers: ['enter_block'], text: `${id}。`, options: [opt('o1', '走。', { outcomes: { any: [move] } })], ...o })
  const open = (g: G, event: string): Report[] => g.launch('event', { event }, { by: 'test', ref: 'x1' })
  const pick = (g: G, id = 'o1'): Report[] => g.commit(chooseOption(g.k, g.state, id))

  it('在街上：move { area, floor: 2 } 開進第 2 層（站在那一層第一個走得上去的格子）；enter_floor 的層是 l2；沒寫 floor 開進第 1 層的 E', () => {
    const g = rig({ content: { event: [ev('ev_up', { kind: 'move', area: 'a_lit', floor: 2 })] } })
    go(g, 'b_street', 'F1')
    open(g, 'ev_up')
    const rs = pick(g)
    expect(actions(rs).filter((a) => a.startsWith('sites.'))).toEqual(['sites.enter'])
    expect(placeOf(g.state)).toMatchObject({ where: 'area', id: 'a_lit', floor: 2, sheet: 'l2' })
    expect(rs.flatMap((r) => r.triggers ?? []).filter((t) => t.point === ENTER_FLOOR)).toEqual([{ point: ENTER_FLOOR, where: { place: 'area', area: 'a_lit', district: 'd1', floor: 'l2' } }])
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F1' })
    expect(run(g)).toMatchObject({ kind: 'area', id: 'a_lit', floor: 'l2' })
    const h = rig({ content: { event: [ev('ev_in', { kind: 'move', area: 'a_cave' })] } })
    go(h, 'b_street', 'F1')
    open(h, 'ev_in')
    pick(h)
    expect(placeOf(h.state)).toMatchObject({ id: 'a_cave', floor: 1 })
    expect(pos(h)).toEqual([0, 1])
  })

  it('at：落在那一層的那個標記；人已經在同一個區裡時只換層、不重開（打倒的記錄還在）', async () => {
    const g = rig({ content: { event: [ev('ev_at', { kind: 'move', area: 'a_lit', floor: 'l2', at: 'R1' })] } })
    enter(g, 'a_lit')
    const id = at(g)!.map
    stepOn(g, 2)
    await winFight(g)
    open(g, 'ev_at')
    const rs = pick(g)
    expect(at(g)!.map).toBe(id)
    expect(actions(rs).filter((a) => a.startsWith('sites.'))).toEqual(['sites.floor'])
    expect(placeOf(g.state)).toMatchObject({ floor: 2, sheet: 'l2' })
    expect(pos(g)).toEqual(markerAt(g, 'R1'))
    expect(instOf(g).sheets.l1!.cells['2,2']).toMatchObject({ used: true })
    expect(run(g)).toMatchObject({ floor: 'l2' })
  })

  it('載入擋下：區不存在、floor 不是這個區的層、at 不是那一層的標記、block 與 area 同寫', () => {
    const bad = (move: Rec) => () => rig({ content: { event: [ev('ev_bad', move)] } })
    expect(bad({ kind: 'move', area: 'nope' })).toThrow('任務區域 nope 查不到')
    expect(bad({ kind: 'move', area: 'a_lit', floor: 9 })).toThrow('任務區域 a_lit 沒有「9」這一層（共 2 層：l1、l2）')
    expect(bad({ kind: 'move', area: 'a_lit', floor: 'zz' })).toThrow('沒有「zz」這一層')
    expect(bad({ kind: 'move', area: 'a_lit', floor: 1, at: 'Q9' })).toThrow('任務區域 a_lit 的 l1 上沒有標記 Q9')
    expect(bad({ kind: 'move', block: 'b_other', area: 'a_lit' })).toThrow()
  })

  it('拿掉 area 的內容：move { area } 沒有人接，載入擋下（M6-sites 的句子）；其餘事件照常', () => {
    expect(() => rig({ noArea: true, content: { event: [ev('ev_a', { kind: 'move', area: 'a_lit' })] } })).toThrow('move 到任務區域 a_lit：沒有功能接得了')
    const g = rig({ noArea: true, content: { event: [ev('ev_plain', { kind: 'move', block: 'b_other' })] } })
    go(g, 'b_street', 'F1')
    expect(useIds(g)).toEqual([])
    open(g, 'ev_plain')
    pick(g)
    expect(loc(g)).toMatchObject({ block: 'b_other' })
    expect(areaView(g.k, g.state)).toBeNull()
  })
})

describe('載入檢查', () => {
  const bad = (area: Rec, maps: SpecialMapEntry[] = []) => () =>
    rig({ content: { area: [area], special_map: [...BASE.special_map!.filter((m) => !maps.some((x) => x.id === m.id)), ...(maps as unknown as Rec[])] } })
  const noR = areaMap('map_nor', [sheetOf('x1', '一層', ['#########', 'E.......#', '#.M.P.L.#', '#.......#', '#########'], { dark: true })])
  const twoE = areaMap('map_twoe', [sheetOf('x1', '一層', ['#########', 'E.......E', '#.M.P.L.#', '#......R#', '#########'], { dark: true })])
  const upperE = areaMap('map_uppere', [
    sheetOf('x1', '一層', ['#########', 'E.......>', '#.M.P.L.#', '#......R#', '#########'], { dark: true, links: [{ at: [[8, 1]], to: 'x2' }] }),
    sheetOf('x2', '二層', ['#########', 'E.......<', '#.M.P.L.#', '#......R#', '#########'], { dark: true, links: [{ at: [[8, 1]], to: 'x1' }] }),
  ])
  const wrongKind = { ...MAP_DAYS, id: 'map_site', kind: 'site' }
  const tight = areaMap('map_tight', [sheetOf('x1', '一層', ['#######', 'E.MMLR#', '#######'], { dark: true })])

  it('格式：欄位錯在哪一欄都寫出來（days 只和 mode: days 一起、light、grade、entrance、cache 的 give 與 table）', () => {
    expect(bad({ ...A_DAYS, refresh: { mode: 'never', days: 2 } })).toThrow('refresh.days 只能和 mode: days 一起寫')
    expect(bad({ ...A_DAYS, refresh: { mode: 'days' } })).toThrow('refresh.days 要是 1 以上的整數')
    expect(bad({ ...A_DAYS, refresh: { mode: 'weekly' } })).toThrow('refresh 要是')
    expect(bad({ ...A_DAYS, light: 'bright' })).toThrow('light 要是 dark、lit、night 其中一個')
    expect(bad({ ...A_DAYS, grade: 6 })).toThrow('grade 要是 1～5')
    expect(bad({ ...A_DAYS, entrance: { block: 'b_street' } })).toThrow('entrance 要是 { block, facility }')
    expect(bad({ ...A_DAYS, caches: { loot: { give: [], table: [] } } })).toThrow('give 與 table 只能寫一個')
    expect(bad({ ...A_DAYS, caches: { loot: { table: [{ weight: 0, give: [] }] } } })).toThrow('weight 要是大於 0')
    expect(bad({ ...A_DAYS, requires: { kind: 'nope' } })).toThrow('requires')
  })

  it('內容：地圖種類、1～4 張、dark 與 light、M／P／L 的 kind、fight、效果、entrance、R 與 E 的數量', () => {
    expect(bad({ ...A_DAYS, map: 'map_nope' })).toThrow('map map_nope 查不到')
    expect(bad({ ...A_DAYS, map: 'map_site' }, [wrongKind as SpecialMapEntry])).toThrow('kind 要是 area')
    expect(bad({ ...A_DAYS, light: 'dark' })).toThrow('每一張圖都要寫 dark: true')
    expect(bad({ ...A_NIGHT, light: 'lit' })).toThrow('light 是 lit 的區，圖不能寫 dark: true')
    expect(bad({ ...A_DAYS, encounters: {} })).toThrow('M1 的 kind foe 不是 encounters 的鍵')
    expect(bad({ ...A_DAYS, traps: { trap: { fail: [], fight: 'zz' } } })).toThrow('traps.trap.fight zz 不是 encounters 的鍵')
    expect(bad({ ...A_DAYS, traps: { trap: { fail: [{ kind: 'nope' }] } } })).toThrow('traps.trap.fail')
    expect(bad({ ...A_DAYS, caches: { loot: { give: [{ kind: 'nope' }] } } })).toThrow('caches.loot.give')
    expect(bad({ ...A_DAYS, entrance: { block: 'b_street', facility: 'F9' } })).toThrow('entrance.facility F9 不是街區 b_street 的設施')
    expect(bad({ ...A_DAYS, entrance: { block: 'b_nope', facility: 'F1' } })).toThrow('entrance.block b_nope 查不到')
    expect(bad({ ...A_NIGHT, map: 'map_nor' }, [noR])).toThrow('每一層至少要有一個安全點（R）')
    expect(bad({ ...A_NIGHT, map: 'map_twoe' }, [twoE])).toThrow('第 1 層要恰好一個入口（E），拿到 2 個')
    expect(bad({ ...A_NIGHT, map: 'map_uppere' }, [upperE])).toThrow('只有第 1 層有入口（E）')
    expect(bad({ ...A_NIGHT, map: 'map_tight', refresh: { mode: 'leave' } }, [tight])).toThrow('重擺放不下')
    // never 不重擺，不查放得下
    expect(bad({ ...A_NIGHT, map: 'map_tight', refresh: { mode: 'never' } }, [tight])).not.toThrow()
  })

  it('規則表 area_rule 的格式；area 不是 overridable（同 id 重複擋下）', () => {
    expect(() => rig({ content: { area_rule: [{ id: 'default', trap_dc: 99 }] } })).toThrow('trap_dc 要是 1～40')
    expect(() => rig({ content: { area_rule: [{ id: 'default', trap_check: { attr: 'luck', skill: 'x' } }] } })).toThrow('trap_check')
    expect(() => rig({ content: { area_rule: [{ id: 'default', light_if: { kind: 'nope' } }] } })).toThrow('light_if')
    expect(() => rig({ content: { area: [A_LIT, A_LIT] } })).toThrow()
    const g = rig()
    expect(areaRules(g.k)).toEqual(DEFAULT_AREA_RULES)
  })

  it('light_if 可以換條件（例：旗標）', () => {
    const g = rig({ content: { area_rule: [{ id: 'default', light_if: { kind: 'flag', key: 'has_torch' } }] } })
    expect(areaRules(g.k).light_if).toEqual({ kind: 'flag', key: 'has_torch' })
    commit(g, [{ op: 'flag', key: 'has_torch', value: true }])
    enter(g, 'a_cave')
    expect(gridView(g.k, g.state)!.sight).toBe(3)
  })
})

describe('areaView 與存檔', () => {
  it('不在區裡是 null；在區裡給區名、層、光、視野、刷新方式與還沒處理的遭遇與藏貨的數量', async () => {
    const g = rig()
    expect(areaView(g.k, g.state)).toBeNull()
    enter(g, 'a_lit')
    expect(areaView(g.k, g.state)).toMatchObject({
      area: { id: 'a_lit', name: '防空洞', district: 'd1', grade: 2 }, floor: { index: 1, count: 2, id: 'l1', name: '亮一層' },
      light: 'lit', dark: false, sight: 5, refresh: { mode: 'never', nextDay: null }, standing: 'E1',
    })
    walk(g, [6, 1])
    expect(areaView(g.k, g.state)!.pending).toEqual({ encounters: 1, caches: 1 })
    walk(g, 'south')
    use(g, 'sites.loot')
    expect(areaView(g.k, g.state)!.pending).toEqual({ encounters: 1, caches: 0 })
    walk(g, 'north')
    walk(g, [2, 1])
    walk(g, 'south')
    await winFight(g)
    expect(areaView(g.k, g.state)!.pending).toEqual({ encounters: 0, caches: 0 })
  })

  it('在區裡存檔再讀：run、kept、實例原樣、狀態通過驗證、讀回後能離開；同種子同操作狀態一樣', () => {
    const play = (): G => {
      const g = rig({ seed: 4 })
      enter(g, 'a_lit')
      stepOn(g, 6)
      use(g, 'sites.loot')
      return g
    }
    const g = play()
    expect(validateState(g.state)).toEqual([])
    const text = g.save()
    const before = JSON.stringify({ run: g.state.ext.sites, maps: g.state.maps })
    expect(g.load(text)).toBeNull()
    expect(JSON.stringify({ run: g.state.ext.sites, maps: g.state.maps })).toBe(before)
    expect(run(g)).toMatchObject({ kind: 'area', id: 'a_lit' })
    walk(g, 'north')
    walk(g, [0, 1])
    leave(g, 'a_lit')
    expect(run(g)).toBeNull()
    expect(stateHash(play().state)).toBe(stateHash(play().state))
  })

  it('沒有 area 的內容時要地照常、活動 site 照樣在；街上沒有「進入」', () => {
    const g = rig({ noArea: true })
    go(g, 'b_street', 'F1')
    expect(useIds(g).filter((id) => id.startsWith('sites.'))).toEqual([])
    expect(g.k.content.list('area')).toEqual([])
    expect(g.k.activity.get('site')).toBeDefined()
  })
})
