// 白箱第 1 批（dev/work/whitebox-plan.md；dev/reports/whitebox/coverage-0.md）：core/grid 沒走到的、玩家碰得到的分支。
// 地圖可以來自玩家匯入或世界編輯器做的包：格式檢查要擋下走上去會當機的寫法；走路、視線、遭遇點的邊界照規格。
// 每個測試名稱寫明在測哪一條規格（文件與節）或不變式（dev/invariants.md）。新的不變式寫在 dev/invariants.md（3985～3990）。

import { describe, expect, it } from 'vitest'
import type { SheetDef, SpecialMapEntry } from '../../src'
import { FACILITY_DEFAULT_MAP, GridBlocked, Sheet, createKernel, facilityRoomDef, gridPeople, gridWalk, guardDark, guardSight, openMap, pickSpot, sightCells, specialMapProblems } from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, makeGame, makeState } from '../../src/testkit'

/** 兩層樓：一樓 s1 的 > 接到二樓 s2。 */
const S1 = (o: Partial<SheetDef> = {}): SheetDef => ({
  id: 's1', name: '一樓', size: [5, 3], layout: ['#####', 'E..>#', '#####'],
  cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }], links: [{ at: [[3, 1]], to: 's2' }], ...o,
})
const S2 = (o: Partial<SheetDef> = {}): SheetDef => ({
  id: 's2', name: '二樓', size: [5, 3], layout: ['#####', '#..<#', '#####'], links: [{ at: [[3, 1]], to: 's1' }], ...o,
})
const MAP = (sheets: SheetDef[], o: Partial<SpecialMapEntry> = {}): SpecialMapEntry => ({ id: 'map_two', kind: 'block', size: [5, 3], sheets, ...o })
const content = (...maps: SpecialMapEntry[]) => [{ id: 'maps', content: { special_map: maps } }]

/** 二樓自己有入口、沒有接回一樓的連接格（另一條路上來的那種）。 */
const S2_OWN_DOOR = (o: Partial<SheetDef> = {}): SheetDef => S2({ links: [], layout: ['#####', '#E..#', '#####'], cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }], ...o })

describe('白箱 連接格接到的那一張要站得上去（DATA 9.3 節；SheetDef.links 的 land；不變式 3989）', () => {
  it('兩邊都有連接格、或寫了 land：合格', () => {
    expect(specialMapProblems(MAP([S1(), S2()]) as never)).toEqual([])
    expect(specialMapProblems(MAP([S1({ links: [{ at: [[3, 1]], to: 's2', land: [2, 1] }] }), S2_OWN_DOOR()]) as never)).toEqual([])
  })

  it('單向的連接格（那一張沒有接回來、也沒寫 land）：讀得進來；走上去照走不過去拒絕（GridBlocked），以前丟一般的錯（整步當機；B121）', () => {
    const map = MAP([S1(), S2_OWN_DOOR()])
    expect(specialMapProblems(map as never)).toEqual([])
    const { game } = makeGame({ content: content(map) })
    game.enterMap('map_two')
    expect(() => gridWalk(game.k, game.state, [3, 1])).toThrow(GridBlocked)
    expect(game.gridMove([3, 1])).toMatchObject({ status: 'refused', reason: '到不了二樓：那一邊沒有站得上去的地方。' })
    expect(game.state.maps.at).toMatchObject({ sheet: 's1', x: 0, y: 1 })
  })

  it('落點這一趟被擋住（家具壓在接回來的那一格這類實例補丁）：一樣照走不過去拒絕（dev/adr/0020 留給家園的第 ③ 點）', () => {
    const { game } = makeGame({ content: content(MAP([S1(), S2()])) })
    game.enterMap('map_two')
    const m = game.state.maps.at!.map
    const blocked = structuredClone(game.state)
    blocked.maps.instances[m]!.sheets.s2 = { ...(blocked.maps.instances[m]!.sheets.s2 ?? { seen: [] }), cells: { '3,1': { kind: 'wall' } } } as never
    expect(() => gridWalk(game.k, blocked, [3, 1])).toThrow(/到不了二樓/)
  })

  it('land 不是兩個整數、在版面外、站不上去：各報一句', () => {
    const bad = (land: unknown) => specialMapProblems(MAP([S1({ links: [{ at: [[3, 1]], to: 's2', land: land as never }] }), S2()]) as never)
    expect(bad('x').join('\n')).toMatch(/sheets\/s1：links\[0\] 的 land 要是 \[x, y\] 兩個整數/)
    expect(bad([9, 9]).join('\n')).toMatch(/sheets\/s1：連接格接到 s2 的 land 9,9 站不上去/)
    expect(bad([0, 0]).join('\n')).toMatch(/sheets\/s1：連接格接到 s2 的 land 0,0 站不上去/)
  })

  it('合格的兩層樓：走上連接格換到那一張、站在接回來的那一格；寫了 land 的站在 land', () => {
    const { game } = makeGame({ content: content(MAP([S1(), S2()])) })
    game.enterMap('map_two')
    const r = game.gridMove([3, 1])
    expect(r.status).toBe('applied')
    expect(game.state.maps.at).toMatchObject({ sheet: 's2', x: 3, y: 1 })
    const { game: g2 } = makeGame({ content: content(MAP([S1({ links: [{ at: [[3, 1]], to: 's2', land: [1, 1] }] }), S2()])) })
    g2.enterMap('map_two')
    g2.gridMove([3, 1])
    expect(g2.state.maps.at).toMatchObject({ sheet: 's2', x: 1, y: 1 })
  })
})

describe('白箱 走路與開地圖的邊界（dev/adr/0012；COMBAT_SYSTEM 10；SITES 12.5）', () => {
  it('戰鬥中直接叫 gridWalk：GridBlocked（不是一般的錯）', () => {
    const { game } = makeGame({ content: content(MAP([S1(), S2()])), features: [TEST_COMBAT] })
    game.enterMap('map_two')
    game.startBattle(BATTLE_SETUPS.encounter())
    expect(() => gridWalk(game.k, game.state, 'east')).toThrow(GridBlocked)
  })

  it('一張圖沒有 cells（生成的網內圖這類）也沒指定站哪：站在第一個連接格', () => {
    const k = createKernel()
    k.content.load('special_map', [MAP([S1(), S2({ cells: undefined })])])
    const { changes } = openMap(k, makeState(), 'map_two', { sheet: 's2' })
    expect(changes[2]).toEqual({ op: 'map.at', to: { map: 'm1', sheet: 's2', x: 3, y: 1 } })
  })
})

describe('白箱 守衛的視線與遭遇點（SITES 12.5 節「守衛」「黑暗」「用哪個遭遇點」；DATA 9.5 節；dev/adr/0111 第二節）', () => {
  const room = new Sheet({ id: 'r', name: '房', size: [5, 3], layout: ['#####', '#...#', '#####'], zones: ['aaaaa', 'aaaaa', 'aaaaa'] } as SheetDef)

  it('sightCells：範圍不是有限的數字時整張圖（照最大邊）', () => {
    expect(sightCells(room, [1, 1], Infinity)).toEqual([[2, 1], [3, 1]])
    expect(sightCells(room, [1, 1], NaN)).toEqual([[2, 1], [3, 1]])
  })

  it('guardSight：規則表的欄位寫壞（不是整數、超出範圍）照預設；黑暗最少 1', () => {
    const rule = (r: Record<string, unknown>) => ({ get: () => r })
    expect(guardSight(rule({ sight_post: 2.5, sight_patrol: 99 }), { patrol: false, dark: false })).toBe(3)
    expect(guardSight(rule({ sight_post: 2.5, sight_patrol: 99 }), { patrol: true, dark: false })).toBe(2)
    expect(guardSight(rule({ sight_patrol: 1, sight_dark: 9 }), { patrol: true, dark: true })).toBe(1)
    expect(guardSight(undefined, { patrol: false, dark: true })).toBe(2)
    expect(guardSight({ get: () => 'x' }, { patrol: false, dark: false })).toBe(3)
  })

  it('guardDark：沒有燈的圖、ctx 沒帶實例、狀態裡也找不到那份實例：算黑暗（不問照明）', () => {
    const k = createKernel()
    const sheet = new Sheet({ id: 'r', name: '房', size: [5, 3], layout: ['#####', '#...#', '#####'], dark: true } as SheetDef)
    const state = makeState()
    expect(guardDark(k, { k, state, map: { id: 'x', kind: 'k', size: [5, 3], sheets: [] } as never, sheet, at: { map: 'm9', sheet: 'r', x: 1, y: 1 }, step: 0, last: true })).toBe(true)
  })

  it('pickSpot：指定的遭遇點找不到時照同一區最近的；圖沒有 spots 時是 undefined', () => {
    const spots = new Sheet({ id: 'r', name: '房', size: [5, 3], layout: ['#####', '#1.2#', '#####'], spots: [{ id: '!1', at: [1, 1] }, { id: '!2', at: [3, 1] }], zones: ['aaaaa', 'aaaaa', 'aaaaa'] } as SheetDef)
    expect(pickSpot([{}, spots.def], spots, [3, 1], 'nope')?.id).toBe('!2')
    expect(pickSpot([{}], room, [1, 1])).toBeUndefined()
  })
})

describe('白箱 設施的小地圖用哪一張（facilityRoomDef；SITES 17.2「誰用哪一張」；0r）', () => {
  const content = (block: unknown, types: Record<string, unknown> = {}, maps: Record<string, unknown> = {}) => ({
    content: { get: (kind: string, id: string) => (kind === 'block' ? (id === 'b1' ? block : undefined) : kind === 'facility_type' ? types[id] : kind === 'special_map' ? maps[id] : undefined) },
  })

  it('那一間沒寫 map、type 不是字串：沒有小地圖；type 的 map 是 true：內建的小房間', () => {
    expect(facilityRoomDef(content({ id: 'b1', facilities: { F1: { type: 3 } } }) as never, 'b1', 'F1')).toBeNull()
    expect(facilityRoomDef(content({ id: 'b1', facilities: { F1: { type: 'bar' } } }, { bar: { id: 'bar', map: true } }) as never, 'b1', 'F1')).toEqual({ map: FACILITY_DEFAULT_MAP, builtin: true })
  })

  it('街區寫了 map: false 就不看種類（包括種類寫 true）；指到的圖不是設施種類當沒有', () => {
    expect(facilityRoomDef(content({ id: 'b1', facilities: { F1: { type: 'bar', map: false } } }, { bar: { id: 'bar', map: true } }) as never, 'b1', 'F1')).toBeNull()
    expect(facilityRoomDef(content({ id: 'b1', facilities: { F1: { map: 'm_x' } } }, {}, { m_x: { id: 'm_x', kind: 'block' } }) as never, 'b1', 'F1')).toBeNull()
    expect(facilityRoomDef(content({ id: 'b1', facilities: 'x' }) as never, 'b1', 'F1')).toBeNull()
    expect(facilityRoomDef(content(undefined) as never, '', 'F1')).toBeNull()
  })
})

describe('白箱 站在圖上的人（gridPeople；dev/adr/0023 P1～P4；不變式第 1317 條）', () => {
  it('回答者回的不是陣列：整個回答丟掉；名字沒寫用 id', () => {
    const { game } = makeGame({
      content: content(MAP([S1(), S2()])),
      features: [{ id: 'wbp', install: (k) => { k.grid.peopleOn('bad', () => 'x' as never); k.grid.peopleOn('wbp', () => [{ id: 'npc_a', at: [2, 1] }] as never) } }],
    })
    game.enterMap('map_two')
    const people = gridPeople(game.k, game.state)
    expect(people.map((p) => [p.id, p.name, p.by])).toEqual([['npc_a', 'npc_a', 'wbp']])
  })
})
