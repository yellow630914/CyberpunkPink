// 驗收測試：dev/work/M6-people-core.md 格甲一（cpp-architect 角色）。NPC 站在格子上的核心：
//   地圖種類 ride、挑格子（pickCell、standCells）、登錄 k.grid.peopleOn 與 gridPeople、approachOf 與 GridView 的 kind、people、
//   isBlockMapHere、核心掛點 action.target（actionTargetBlock、prepareAction）、AI 寫正文的 <bystanders>、測試基礎建設（standOn、meet、peopleOf、分層檢查）。
// 規格：dev/adr/0023 P1～P13；不變式 1317～1324。
// 內容用測試自帶的最小假資料；回答「誰站在這張圖上」的是測試自己的假功能（還沒有任何正式功能回答，所以核心這一張的行為不變）。

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { ActionInput, ContentPack, Feature, GridSheetCtx, Presence, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import {
  ActionBlocked, NEAR_RANGE, RIDE_MAP_KINDS, Sheet, actionTargetBlock, approachOf, bystandersOf, chebyshev, clone, gridPeople, isBlockMapHere,
  isHomeMapKind, isNetMapKind, isRideMapKind, isStreetMapKind, markersInLayout, pickCell, prepareAction, specialMapProblems, standCells,
} from '../../src'
import { inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { BYSTANDERS_RULE } from '../../src/shell/ai/freeAction'
import { PERSON_NAME_MAX } from '../../src/shell/ai/people'
import { GRID_GUARDED_FEATURES, checkGridWorldGuards, gridGuardFeatures, makeActor, makeGame, meet, peopleOf, personOf, standOn, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 測試自帶的地圖 ----------------------------------------------------------------------------------------------------------

/** 標記照版面數出來寫進 cells（每一個要有 name）；遭遇點寫進 spots。 */
function sheetOf(id: string, layout: string[], over: Partial<SheetDef> = {}): SheetDef {
  const def = { id, name: `圖 ${id}`, size: [layout[0]!.length, layout.length], layout, ...over } as SheetDef
  const marks = markersInLayout(def)
  return {
    ...def,
    cells: marks.filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })),
    ...(marks.some((m) => m.mark === '!') ? { spots: marks.filter((m) => m.mark === '!').map((m) => ({ id: m.id, at: m.at, cover: 'medium' })) } : {}),
  }
}
const mapOf = (id: string, kind: string, sheets: SheetDef[]): SpecialMapEntry => ({ id, kind, size: sheets[0]!.size, sheets } as SpecialMapEntry)

// 廣場：一整片空地，入口 E1 在 (0,2)
const PLAZA = mapOf('map_plaza', 'block', [sheetOf('plaza', ['#########', '#.......#', 'E.......#', '#.......#', '#########'])])
// 兩條路：上面那條要過上鎖的門 (4,1)，下面那條是普通的門 (4,3)；牆在 x = 4
const TWO_WAYS = mapOf('map_two', 'block', [sheetOf('two', ['##########', 'E...%....#', '#...#....#', '#...+....#', '##########'])])
// 只有一條路，要過上鎖的門 (4,1)
const ONE_LOCK = mapOf('map_lock', 'block', [sheetOf('lock', ['##########', 'E...%....#', '#...#....#', '#...#....#', '##########'])])
// 院子：上面一片空地，下面一間要過上鎖的門 (4,3) 的小房間（看不見裡面）
const YARD = mapOf('map_yard', 'block', [sheetOf('yard', ['##########', 'E........#', '#........#', '####%#####', '#........#', '##########'])])
// 兩層：大廳的 (4,1) 是往二樓的樓梯（連接格）
const FLOORS = mapOf('map_floors', 'block', [
  sheetOf('hall', ['######', 'E...<#', '#....#', '######'], { links: [{ at: [[4, 1]], to: 'up' }] }),
  sheetOf('up', ['######', '#...>#', '#....#', '######'], { links: [{ at: [[4, 1]], to: 'hall' }] }),
])
// 車廂：沒有遭遇點的 ride 地圖
const RIDE = mapOf('map_ride', 'ride', [sheetOf('car', ['#########', '#o.o.o.o#', 'E.......#', '#o.o.o.o#', '#########'])])

const MAPS: ContentPack = { id: 'people_maps', content: { special_map: [PLAZA, TWO_WAYS, ONE_LOCK, YARD, FLOORS, RIDE] } as unknown as ContentPack['content'] }

/** 一個只回答 peopleOn 的假功能：who(ctx) 回這張圖上的人（只在 map 這一張上回答；不在就回 []）。 */
const crowd = (owner: string, who: (ctx: GridSheetCtx) => Presence[], map?: string): Feature => ({
  id: owner, install: (k) => k.grid.peopleOn(owner, (ctx) => (map && ctx.map.id !== map ? [] : who(ctx))),
})
const P = (id: string, x: number, y: number, more: Partial<Presence> = {}): Presence => ({ id, name: `名字${id}`, at: [x, y], ...more })

const draft = (changes: ReportDraft['changes'], action = 'test.set'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

/** 一局站在某張圖的入口（E1）上的遊戲。 */
function onMap(map: string, features: Feature[] = [], o: Parameters<typeof makeGame>[0] = {}) {
  const t = makeGame({ content: [MAPS], features, ...o })
  t.game.enterMap(map)
  return t
}

// =================================================================================================================================
// 第 1 項：地圖種類 ride
// =================================================================================================================================

describe('格甲一 1：地圖種類 ride（車廂與月台；不要求遭遇點）', () => {
  it('RIDE_MAP_KINDS 是 [ride]；isRideMapKind 只認它；四種守門函式各認各的', () => {
    expect([...RIDE_MAP_KINDS]).toEqual(['ride'])
    expect(isRideMapKind('ride')).toBe(true)
    for (const k of ['block', 'home', 'subnet', 'street', '', null, 3]) expect(isRideMapKind(k), String(k)).toBe(false)
    expect([isStreetMapKind('ride'), isHomeMapKind('ride'), isNetMapKind('ride')]).toEqual([false, false, false])
  })

  it('一張 kind ride、沒有遭遇點的圖載入不報錯；同一張圖寫成 room 種類要兩個遭遇點', () => {
    expect(specialMapProblems(RIDE as unknown as Rec)).toEqual([])
    expect(specialMapProblems({ ...RIDE, kind: 'room' } as unknown as Rec).join('；')).toMatch(/至少要有 2 個遭遇點/)
    const { game } = onMap('map_ride')
    expect(game.gridView()!.kind).toBe('ride')
  })
})

// =================================================================================================================================
// 第 2 項：挑格子與候選格
// =================================================================================================================================

describe('格甲一 2：chebyshev、pickCell、standCells', () => {
  it('chebyshev：同一格 0、斜角 1、隔一格 2；NEAR_RANGE 是 1', () => {
    expect(NEAR_RANGE).toBe(1)
    expect(chebyshev([3, 3], [3, 3])).toBe(0)
    expect(chebyshev([3, 3], [4, 4])).toBe(1)
    expect(chebyshev([3, 3], [2, 4])).toBe(1)
    expect(chebyshev([3, 3], [5, 3])).toBe(2)
    expect(chebyshev([0, 0], [2, 7])).toBe(7)
  })

  it('pickCell：同一組輸入結果一樣；空的是 null；結果一定是候選之一；鍵或種子不同通常挑到別格', () => {
    const cells: Array<[number, number]> = Array.from({ length: 30 }, (_, i) => [i % 6, Math.floor(i / 6)])
    const a = pickCell(7, ['npcs/cell', 'npc_a', 3, 'morning'], cells)
    expect(pickCell(7, ['npcs/cell', 'npc_a', 3, 'morning'], cells)).toEqual(a)
    expect(cells).toContainEqual(a)
    expect(pickCell(7, ['k'], [])).toBeNull()
    const picks = new Set(Array.from({ length: 20 }, (_, i) => pickCell(7, ['npcs/cell', `npc_${i}`, 3, 'morning'], cells)!.join(',')))
    expect(picks.size).toBeGreaterThan(5)
    // 候選的順序不影響結果
    expect(pickCell(7, ['x'], [...cells].reverse())).toEqual(pickCell(7, ['x'], cells))
  })

  it('不變式 1318（性質）：拿掉一格沒被選中的候選，結果不變；加一格候選，結果不是原本的就是新加的那一格', () => {
    const cell = fc.tuple(fc.integer({ min: 0, max: 15 }), fc.integer({ min: 0, max: 15 }))
    fc.assert(fc.property(fc.uniqueArray(cell, { minLength: 2, maxLength: 40, selector: (c) => c.join(',') }), fc.integer(), fc.string(), fc.nat(), cell, (cells, seed, id, drop, extra) => {
      const key = ['test/cell', id, 2]
      const chosen = pickCell(seed, key, cells)!
      const others = cells.filter((c) => c.join(',') !== chosen.join(','))
      const gone = others[drop % others.length]!
      expect(pickCell(seed, key, cells.filter((c) => c !== gone))).toEqual(chosen)
      if (!cells.some((c) => c.join(',') === extra.join(','))) {
        const after = pickCell(seed, key, [...cells, extra])!
        expect([chosen.join(','), extra.join(',')]).toContain(after.join(','))
      }
    }), { numRuns: 300 })
  })

  it('standCells：不含 E、F、遭遇點、牆、家具補丁的格子、圍起來走不到的格子、連接格；照掃描順序；寫了 zone 只留那一區', () => {
    // E1 (0,1)、F1 (2,1)、遭遇點 1 (3,2)；(6,1) 是被牆圍起來的一格；(1,2) 擺了家具
    const def = sheetOf('t', ['########', 'E.F.##.#', '#..1####', '#....<.#', '########'], {
      zones: ['........', '.aaa....', '.aab....', '.bbbbbb.', '........'], links: [{ at: [[5, 3]], to: 't' }],
    })
    const sheet = new Sheet(def, { '1,2': { kind: 'furniture' } })
    const cells = standCells(sheet)
    expect(cells).toEqual([[1, 1], [3, 1], [2, 2], [1, 3], [2, 3], [3, 3], [4, 3], [6, 3]])
    for (const bad of [[0, 1], [2, 1], [3, 2], [6, 1], [1, 2], [5, 3], [0, 0]]) expect(cells, bad.join(',')).not.toContainEqual(bad)
    expect(standCells(sheet, { zone: 'a' })).toEqual([[1, 1], [3, 1], [2, 2]])
    expect(standCells(sheet, { zone: 'b' })).toEqual([[1, 3], [2, 3], [3, 3], [4, 3], [6, 3]])
    // 沒有補丁的同一張：(1,2) 回來了
    expect(standCells(new Sheet(def))).toContainEqual([1, 2])
    // 上鎖的門後面的房間：走得到（上鎖的門當成過得去），門本身走不上去所以不在裡面
    const locked = standCells(new Sheet(ONE_LOCK.sheets[0]!))
    expect(locked).toContainEqual([7, 1])
    expect(locked).not.toContainEqual([4, 1])
  })
})

// =================================================================================================================================
// 第 3、4 項：登錄 peopleOn 與 gridPeople
// =================================================================================================================================

describe('格甲一 3、4：k.grid.peopleOn 與 gridPeople（距離、near、seen、丟掉不合格的、不在旁邊的 uses、純函式）', () => {
  it('沒有任何回答者：gridPeople 是空的、GridView.people 是空的（行為和以前一樣）', () => {
    const { game } = onMap('map_plaza')
    expect(gridPeople(game.k, game.state)).toEqual([])
    expect(game.gridView()!.people).toEqual([])
    expect(game.k.grid.peopleProviders()).toEqual([])
  })

  it('peopleOn：同一個 owner 再註冊是取代（位置不變）；peopleProviders 照註冊順序', () => {
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('a1', 1, 1)]), crowd('test_b', () => [P('b1', 2, 1)])])
    game.k.grid.peopleOn('test_a', () => [P('a2', 3, 1)])
    expect(game.k.grid.peopleProviders().map((p) => p.owner)).toEqual(['test_a', 'test_b'])
    expect(peopleOf(game).map((p) => [p.id, p.by])).toEqual([['a2', 'test_a'], ['b1', 'test_b']])
  })

  it('距離與 near：同一格 0、斜角 1、隔一格 2；by 是回答者；照回答者的註冊順序與給的順序', () => {
    // 主角在 (0,2)
    const { game } = onMap('map_plaza', [
      crowd('test_a', () => [P('far', 2, 2), P('same', 0, 2)]),
      crowd('test_b', () => [P('diag', 1, 1, { role: 'npc', ref: 'r1' })]),
    ])
    const got = peopleOf(game)
    expect(got.map((p) => [p.id, p.by, p.dist, p.near])).toEqual([['far', 'test_a', 2, false], ['same', 'test_a', 0, true], ['diag', 'test_b', 1, true]])
    expect(got[2]).toEqual({ id: 'diag', name: '名字diag', at: [1, 1], role: 'npc', ref: 'r1', by: 'test_b', dist: 1, near: true, seen: true })
  })

  it('丟掉：id 空的、at 不在圖內或不是整數、主角與隊友；同一個 id 只留第一個（跨回答者、同一個回答者重複的都是）', () => {
    const { game } = onMap('map_plaza', [
      crowd('test_a', () => [
        P('', 1, 1), P('out', 9, 2), P('neg', -1, 2), { id: 'frac', name: 'x', at: [1.5, 2] } as Presence, { id: 'nope' } as unknown as Presence,
        P('pc', 1, 2), P('cp_mio', 1, 3), P('dup', 2, 1), P('dup', 3, 1),
      ]),
      crowd('test_b', () => [P('dup', 4, 1), P('ok', 4, 2)]),
    ], { actors: [makeActor({ id: 'cp_mio', name: '澪', role: 'companion' })] })
    expect(game.state.party).toContain('cp_mio')
    expect(peopleOf(game).map((p) => [p.id, p.at.join(','), p.by])).toEqual([['dup', '2,1', 'test_a'], ['ok', '4,2', 'test_b']])
  })

  it('seen：上鎖的門擋住視線，門後的人 seen 是 false；看得到的是 true', () => {
    const { game } = onMap('map_yard', [crowd('test_a', () => [P('hid', 2, 4), P('open', 3, 1)])])
    expect(peopleOf(game).map((p) => [p.id, p.seen])).toEqual([['hid', false], ['open', true]])
  })

  it('不在旁邊的人：uses 的 block 是 null 的換成「要站到<名字>旁邊才行。」，原本有原因的保留；在旁邊的原樣', () => {
    const uses = [{ id: 'talk', name: '交涉', block: null }, { id: 'hack', name: '快駭', block: '他已經給過憑證了。' }]
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('far', 3, 2, { uses }), P('near', 1, 2, { uses })])])
    const [far, near] = peopleOf(game)
    expect(far!.uses).toEqual([{ id: 'talk', name: '交涉', block: '要站到名字far旁邊才行。' }, { id: 'hack', name: '快駭', block: '他已經給過憑證了。' }])
    expect(near!.uses).toEqual(uses)
    // 走到旁邊之後就做得到
    meet(game, 'far')
    expect(personOf(game, 'far')!.uses![0]!.block).toBeNull()
  })

  it('不在格子圖上是空的；回答者拿到的 ctx 是主角這一張圖（at 是主角的位置、instance 是這份實例）', () => {
    const seen: Rec[] = []
    const { game } = onMap('map_plaza', [crowd('test_a', (ctx) => { seen.push({ map: ctx.map.id, at: [ctx.at.x, ctx.at.y], inst: ctx.instance.id, sheet: ctx.sheet.def.id }); return [P('a', 1, 1)] })])
    expect(peopleOf(game)).toHaveLength(1)
    expect(seen.at(-1)).toEqual({ map: 'map_plaza', at: [0, 2], inst: 'm1', sheet: 'plaza' })
    game.commit(draft([{ op: 'map.at', to: null }]))
    expect(peopleOf(game)).toEqual([])
    expect(game.gridView()).toBeNull()
  })

  it('不變式 1317：純函式——同一份狀態回同一份結果，呼叫前後狀態逐位元組相同；嚴格模式下回答者改了狀態就丟錯（訊息帶 owner）', () => {
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('a', 1, 1), P('b', 5, 3)])])
    const before = stateHash(game.state)
    const once = peopleOf(game)
    expect(peopleOf(game)).toEqual(once)
    expect(stateHash(game.state)).toBe(before)
    // 存檔裡沒有任何人的位置
    expect(JSON.stringify(game.state)).not.toContain('名字a')
    const bad = onMap('map_plaza', [crowd('test_ok', () => []), crowd('test_bad', (ctx) => { ctx.state.flags.touched = true; return [] })]).game
    expect(bad.k.strict).toBe(true)
    expect(() => gridPeople(bad.k, bad.state)).toThrow(/test_bad.*直接改了狀態/)
  })
})

// =================================================================================================================================
// 第 5 項：approachOf、GridView.kind／people、人不擋路
// =================================================================================================================================

describe('格甲一 5：approachOf、GridView.kind 與 people、人不擋路', () => {
  /** 走到 approachOf 的 to：走的格數等於 steps，走完那個人在旁邊。 */
  const walkThere = (game: ReturnType<typeof onMap>['game'], id: string) => {
    const who = personOf(game, id)!
    const way = approachOf(game.k, game.state, who.at)!
    const r = game.gridMove(way.to)
    expect(r.status).toBe('applied')
    expect(r.reports[0]!.outcome.summary).toContain(`走了 ${way.steps} 格`)
    expect(personOf(game, id)!.near).toBe(true)
    return way
  }

  it('已經相鄰是 0 步、to 是主角的位置；不在格子圖上是 null', () => {
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('a', 1, 1)])])
    expect(approachOf(game.k, game.state, [1, 1])).toEqual({ to: [0, 2], steps: 0 })
    expect(approachOf(game.k, game.state, [0, 2])).toEqual({ to: [0, 2], steps: 0 })
    game.commit(draft([{ op: 'map.at', to: null }]))
    expect(approachOf(game.k, game.state, [1, 1])).toBeNull()
  })

  it('空地上找最近的相鄰格；走過去的格數就是 steps', () => {
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('a', 6, 2)])])
    const way = approachOf(game.k, game.state, [6, 2])!
    expect(way).toEqual({ to: [5, 2], steps: 5 })
    walkThere(game, 'a')
  })

  it('繞過牆找到最近的相鄰格；上鎖的門擋住時走另一邊；只有上鎖的門時是 null，放行規則開了門就走得到', () => {
    const two = onMap('map_two', [crowd('test_a', () => [P('a', 7, 1)])]).game
    const way = walkThere(two, 'a')
    expect(way.steps).toBeGreaterThan(5)
    const lock = onMap('map_lock', [crowd('test_a', () => [P('a', 7, 1)])]).game
    expect(approachOf(lock.k, lock.state, [7, 1])).toBeNull()
    const keyed: Feature = { id: 'test_key', install: (k) => k.grid.passRule('door_locked', 'test_key', () => null) }
    const opened = onMap('map_lock', [crowd('test_a', () => [P('a', 7, 1)]), keyed]).game
    expect(approachOf(opened.k, opened.state, [7, 1])).toEqual({ to: [6, 1], steps: 6 })
    walkThere(opened, 'a')
  })

  it('連接格不走也不停：樓梯旁邊的人，approachOf 挑不是樓梯的那一格', () => {
    // 大廳：樓梯在 (4,1)；人站在 (4,2)。從 (0,1) 走：(3,1) 已經相鄰，不會挑 (4,1)
    const { game } = onMap('map_floors', [crowd('test_a', () => [P('a', 4, 2)])])
    const way = approachOf(game.k, game.state, [4, 2])!
    expect(way.to).not.toEqual([4, 1])
    expect(chebyshev(way.to, [4, 2])).toBeLessThanOrEqual(1)
    walkThere(game, 'a')
    expect(game.state.maps.at!.sheet).toBe('hall')
  })

  it('不變式 1320：人不擋路、可以同格——回答者把人放在要走的路上，照樣走得過去、可以停在同一格', () => {
    const { game } = onMap('map_plaza', [crowd('test_a', () => [P('a', 1, 2), P('b', 2, 2)])])
    expect(game.gridView()!.moves.east).toBeNull()
    expect(game.gridMove([3, 2]).status).toBe('applied')
    expect([game.state.maps.at!.x, game.state.maps.at!.y]).toEqual([3, 2])
    expect(game.gridMove('west').status).toBe('applied')
    expect(personOf(game, 'b')!.dist).toBe(0)
  })

  it('不變式 1321：GridView.people 只有看得到的人（id、name、at、role、by、dist、near；沒有 seen、uses、ref）；GridView.kind 是地圖的 kind', () => {
    const { game } = onMap('map_yard', [crowd('test_a', () => [P('hid', 2, 4), P('open', 3, 1, { role: 'npc', uses: [{ id: 'u', name: 'u', block: null }], ref: 'r' })])])
    const view = game.gridView()!
    expect(view.kind).toBe('block')
    expect(view.people).toEqual([{ id: 'open', name: '名字open', at: [3, 1], role: 'npc', by: 'test_a', dist: 3, near: false }])
    const all = peopleOf(game)
    for (const p of view.people) expect(all.find((x) => x.id === p.id)!.seen).toBe(true)
  })

  it('approachOf 是純函式：呼叫前後狀態逐位元組相同', () => {
    const { game } = onMap('map_two', [crowd('test_a', () => [P('a', 7, 1)])])
    const before = stateHash(game.state)
    approachOf(game.k, game.state, [7, 1])
    expect(stateHash(game.state)).toBe(before)
  })
})

// =================================================================================================================================
// 第 6 項：isBlockMapHere
// =================================================================================================================================

describe('格甲一 6：isBlockMapHere（這份實例是不是主角所在街區的地圖）', () => {
  const STUBS: Feature = { id: 'test_stubs', install: (k) => { if (!k.content.hasKind('block')) k.content.defineKind({ kind: 'block', owner: 'test', validate: () => [] }) } }
  const BLOCKS: ContentPack = { id: 'blocks', content: { block: [{ id: 'b_plaza', map: 'map_plaza' }, { id: 'b_two', map: 'map_two' }] } as unknown as ContentPack['content'] }
  const make = () => makeGame({ content: [MAPS, BLOCKS], features: [STUBS], patch: { location: { district: 'd', block: 'b_plaza' } } }).game

  it('街區的實例是 true；別的街區的地圖開成委託的副本（有 owner、對不到 location）是 false；有 place 的是 false', () => {
    const game = make()
    const street = game.enterMap('map_plaza', { owner: 'world' })
    expect(isBlockMapHere(game.k, game.state, game.state.maps.instances[street]!)).toBe(true)
    const copy = game.enterMap('map_two', { owner: 'cm_test' })
    expect(isBlockMapHere(game.k, game.state, game.state.maps.instances[copy]!)).toBe(false)
    const site = game.enterMap('map_plaza', { place: { where: 'site', id: 's_test' } })
    expect(isBlockMapHere(game.k, game.state, game.state.maps.instances[site]!)).toBe(false)
  })

  it('location 沒有街區、或內容沒有那一塊（沒有 block 這種內容）是 false', () => {
    const game = make()
    const id = game.enterMap('map_plaza')
    const inst = game.state.maps.instances[id]!
    game.commit(draft([{ op: 'location', to: { district: 'd' } }]))
    expect(isBlockMapHere(game.k, game.state, inst)).toBe(false)
    const bare = onMap('map_plaza', [], { patch: { location: { district: 'd', block: 'b_plaza' } } }).game
    expect(isBlockMapHere(bare.k, bare.state, bare.state.maps.instances.m1!)).toBe(false)
  })
})

// =================================================================================================================================
// 第 7 項：核心掛點 action.target
// =================================================================================================================================

describe('格甲一 7：action.target 與 actionTargetBlock（主動行動指定對象）', () => {
  const NPC = makeActor({ id: 'npc_t', name: '對象', role: 'npc' })
  const COMP = makeActor({ id: 'cp_mio', name: '澪', role: 'companion' })
  const asker = (calls: Rec[], answer: (q: Rec) => string | void): Feature => ({
    id: 'test_target', install: (k) => k.hooks.on('action.target', 'test_target', (q) => { calls.push({ kind: q.kind, tags: q.tags, target: q.input.target }); return answer(q as unknown as Rec) }),
  })
  const free = (target?: string): ActionInput => ({ kind: 'free', text: '我走過去跟他說話', ...(target ? { target } : {}) })

  it('不變式 1322：沒有回答者時 prepareAction 的結果和有一個不回答的回答者逐位元組相同（同一個種子、同一個輸入），狀態不變', () => {
    const plain = makeGame({ actors: [NPC] }).game
    const calls: Rec[] = []
    const silent = makeGame({ actors: [NPC], features: [asker(calls, () => undefined)] }).game
    const before = stateHash(plain.state)
    const a = prepareAction(plain.k, plain.state, free('npc_t'))
    const b = prepareAction(silent.k, silent.state, free('npc_t'))
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(calls).toEqual([{ kind: 'free', tags: [], target: 'npc_t' }])
    expect(stateHash(plain.state)).toBe(before)
    expect(actionTargetBlock(plain.k, plain.state, free('npc_t'))).toBeNull()
  })

  it('有回答者回原因：prepareAction 丟 ActionBlocked、原因是那一句；game.act 回 refused、狀態不變；第一個非空的原因算數', async () => {
    const calls: Rec[] = []
    const { game } = makeGame({ actors: [NPC], features: [asker(calls, () => '對象在 4 格外：要站到他旁邊才行。')] })
    expect(() => prepareAction(game.k, game.state, free('npc_t'))).toThrow(ActionBlocked)
    expect(() => prepareAction(game.k, game.state, free('npc_t'))).toThrow('對象在 4 格外：要站到他旁邊才行。')
    const before = stateHash(game.state)
    const r = await game.act(free('npc_t'))
    expect(r.status).toBe('refused')
    expect(r.reason).toBe('對象在 4 格外：要站到他旁邊才行。')
    expect(stateHash(game.state)).toBe(before)
    const two: Feature = { id: 'test_two', install: (k) => { k.hooks.on('action.target', 'test_blank', () => '  '); k.hooks.on('action.target', 'test_second', () => '第二句。') } }
    const g2 = makeGame({ actors: [NPC], features: [two] }).game
    expect(actionTargetBlock(g2.k, g2.state, free('npc_t'))).toBe('第二句。')
  })

  it('對象是主角、在隊伍裡、或沒有對象：不問（回答者沒被呼叫），照常可以', () => {
    const calls: Rec[] = []
    const { game } = makeGame({ actors: [NPC, COMP], features: [asker(calls, () => '擋')] })
    for (const t of ['cp_mio', 'pc', undefined, '']) {
      const input = { kind: 'free', text: 'x', ...(t !== undefined ? { target: t } : {}) } as ActionInput
      expect(() => prepareAction(game.k, game.state, input), String(t)).not.toThrow()
    }
    expect(calls).toEqual([])
  })

  it('payload 的 kind 與 tags 照行動種類；action.window 換掉的行動，問的是換掉之後的那一個；行動自己的 block 先擋', () => {
    const calls: Rec[] = []
    const kinds: Feature = {
      id: 'test_kinds', install: (k) => {
        k.actions.register({ id: 'test_greet', owner: 'test', name: '打招呼', attr: 'charm', dc: 'normal', minutes: 5, maxMinutes: 10, reportKind: 'action', tags: ['social', 'talk'], block: (s) => (s.flags.mute ? '你說不出話。' : null) })
        k.hooks.on('action.window', 'test_kinds', ({ input }) => (input.target === 'npc_t' ? { replace: { input: { ...input, target: 'npc_other' }, why: '你改找了另一個人。' } } : undefined))
      },
    }
    const { game } = makeGame({ actors: [NPC], features: [kinds, asker(calls, () => undefined)] })
    prepareAction(game.k, game.state, { kind: 'test_greet', target: 'npc_t' })
    expect(calls).toEqual([{ kind: 'test_greet', tags: ['social', 'talk'], target: 'npc_other' }])
    game.state.flags.mute = true
    expect(() => prepareAction(game.k, game.state, { kind: 'test_greet', target: 'npc_t' })).toThrow('你說不出話。')
    expect(calls).toHaveLength(1)
  })

  it('actionTargetBlock 是純函式：呼叫前後狀態逐位元組相同；回答者改了狀態在嚴格模式下丟錯', () => {
    const { game } = makeGame({ actors: [NPC], features: [asker([], () => '擋')] })
    const before = stateHash(game.state)
    expect(actionTargetBlock(game.k, game.state, free('npc_t'))).toBe('擋')
    expect(stateHash(game.state)).toBe(before)
    const sneaky: Feature = { id: 'test_sneaky', install: (k) => k.hooks.on('action.target', 'test_sneaky', ({ state }) => { state.flags.x = true }) }
    const s = makeGame({ actors: [NPC], features: [sneaky] }).game
    expect(() => actionTargetBlock(s.k, s.state, free('npc_t'))).toThrow(/action\.target 的掛鉤直接改了狀態/)
  })
})

// =================================================================================================================================
// 第 8 項：AI 的 bystanders
// =================================================================================================================================

describe('格甲一 8：寫正文的 <bystanders>（視野內、依距離、最多 4 位、不含主角、隊伍、報告裡的人與對象）', () => {
  // 院子：主角在 (0,1)；對象 npc_t 在 (1,1)；五位看得到的人、一位在上鎖的門後面（看不到）；隊友 cp_mio 也被放上來（核心丟掉）
  const YARD_PEOPLE = (): Presence[] => [
    P('npc_t', 1, 1, { role: 'npc' }), P('b_a', 3, 1, { role: 'npc' }), P('b_b', 2, 2), P('b_c', 4, 1, { role: 'passenger' }), P('b_d', 3, 2), P('b_e', 5, 1), P('hid', 2, 4), P('cp_mio', 1, 2),
  ]
  const ACTORS = [makeActor({ id: 'npc_t', name: '對象', role: 'npc' }), makeActor({ id: 'cp_mio', name: '澪', role: 'companion' })]
  const yard = (people: () => Presence[] = YARD_PEOPLE, seed = 7) => {
    const t = makeGame({ content: [MAPS], features: [crowd('test_crowd', people)], actors: ACTORS, fake: true, seed })
    t.game.enterMap('map_yard')
    return { game: t.game, fake: t.fake! }
  }
  const narrateReq = (fake: { requestsFor(t: string): unknown[] }) => fake.requestsFor('narrate').at(-1) as Parameters<typeof sectionOf>[0]

  it('bystandersOf：看得到的、排除 exclude、照距離（同距離照原本的順序）、最多 4 位；只有名字與 role；純函式', () => {
    const { game } = yard()
    const before = stateHash(game.state)
    expect(bystandersOf(game.k, game.state, ['pc', 'cp_mio', 'npc_t'])).toEqual([{ name: '名字b_b' }, { name: '名字b_a', role: 'npc' }, { name: '名字b_d' }, { name: '名字b_c', role: 'passenger' }])
    expect(bystandersOf(game.k, game.state, [], 2).map((b) => b.name)).toEqual(['名字npc_t', '名字b_b'])
    expect(stateHash(game.state)).toBe(before)
  })

  it('自由行動：寫正文的請求有 <bystanders>（一行一位「名字（身分）」）、system 多一句；最多 4 位，不含對象、主角、隊友、看不到的人', async () => {
    const { game, fake } = yard()
    expect((await game.act({ kind: 'free', text: '我跟他打聽消息', target: 'npc_t' })).status).toBe('applied')
    const req = narrateReq(fake)
    expect(sectionOf(req, 'bystanders')).toBe('名字b_b\n名字b_a（npc）\n名字b_d\n名字b_c（passenger）')
    expect(req.system).toContain(BYSTANDERS_RULE)
    const input = inputOf<{ bystanders: Rec[] }>(req)
    expect(input.bystanders).toHaveLength(4)
    for (const no of ['對象', '名字npc_t', '澪', '名字hid', '名字cp_mio', '測試主角']) expect(sectionOf(req, 'bystanders'), no).not.toContain(no)
    // <bystanders> 在 <report> 之後、<results> 之前
    const user = req.messages.map((m) => m.content).join('\n')
    expect(user.indexOf('<report>')).toBeLessThan(user.indexOf('<bystanders>'))
    expect(user.indexOf('<bystanders>')).toBeLessThan(user.indexOf('<results>'))
  })

  it('一般的報告（narrated）：排除報告的 actor 與 party；名字照上限截', async () => {
    const long = '長'.repeat(PERSON_NAME_MAX + 10)
    const { game, fake } = yard(() => [...YARD_PEOPLE().slice(0, 6), P('b_long', 4, 2, { name: long })])
    const d: ReportDraft = { kind: 'action', action: 'test.chat', actor: 'b_a', location: {}, party: [{ id: 'b_b', name: 'b' }] as never, timeline: [{ layer: 'meat', text: '聊了一陣。' }], changes: [], outcome: { result: 'ok', summary: '聊天。' } }
    expect((await game.commitNarrated(d, { mode: 'new' })).status).toBe('applied')
    const lines = sectionOf(narrateReq(fake), 'bystanders')!.split('\n')
    expect(lines).toEqual(['名字npc_t（npc）', '名字b_d', '名字b_c（passenger）', `${'長'.repeat(PERSON_NAME_MAX)}`])
  })

  // M7-context-core 第 5 項：那一句改成固定在 system（「<bystanders>（有才有）……」），有沒有人 system 都一樣（快取不漏）
  it('不變式 1323：沒有人（沒有回答者、或回答的人都看不到）時沒有這一段、輸入沒有這個鍵；那一句照樣在 system；兩份請求逐位元組相同', async () => {
    const none = makeGame({ content: [MAPS], actors: ACTORS, fake: true })
    none.game.enterMap('map_yard')
    const hidden = yard(() => [P('hid', 2, 4)])
    for (const g of [none.game, hidden.game]) expect((await g.act({ kind: 'free', text: '我四處看看' })).status).toBe('applied')
    const a = narrateReq(none.fake!)
    const b = narrateReq(hidden.fake)
    expect(sectionOf(a, 'bystanders')).toBeNull()
    expect(a.system).toContain(BYSTANDERS_RULE)
    expect(Object.keys(inputOf(a))).toEqual(['mode', 'report', 'results'])
    expect(JSON.stringify({ system: b.system, messages: b.messages })).toBe(JSON.stringify({ system: a.system, messages: a.messages }))
  })

  it('潤色不帶：polish 的請求沒有 bystanders（寫正文的輸入原樣傳過去也一樣）', () => {
    const { game } = yard()
    const built = game.tasks.get('polish')!.build({ mode: 'polish', report: {}, results: ['一'], bystanders: [{ name: '路人' }], text: '正文。' } as never, {} as never) as { system: string; sections: Array<[string, string]> }
    expect(built.sections.map(([t]) => t)).toEqual(['text', 'results', 'input'])
    expect(JSON.stringify(built)).not.toContain('路人')
  })
})

// =================================================================================================================================
// 第 9 項：測試基礎建設（standOn、meet、peopleOf；分層檢查）
// =================================================================================================================================

describe('格甲一 9：testkit 的 standOn、meet、peopleOf 與分層檢查的 peopleOn', () => {
  it('standOn：同一張圖換座標（報告 test.stand、看過的格子跟著記）；走不上去、不在格子圖上丟錯', () => {
    const { game } = onMap('map_plaza')
    const r = standOn(game, 4, 3)
    expect(r[0]!.action).toBe('test.stand')
    expect(game.state.maps.at).toEqual({ map: 'm1', sheet: 'plaza', x: 4, y: 3 })
    expect(game.gridView()!.cells[3]![4]).toBe('floor')
    expect(() => standOn(game, 0, 0)).toThrow(/走不上去/)
    game.commit(draft([{ op: 'map.at', to: null }]))
    expect(() => standOn(game, 1, 1)).toThrow(/不在格子地圖上/)
  })

  it('meet：站到那個人旁邊（已經相鄰不動）；找不到丟「<id> 不在這張圖上」；走不到丟錯', () => {
    const { game } = onMap('map_two', [crowd('test_a', () => [P('a', 7, 1), P('b', 1, 1)])])
    const at0 = clone(game.state.maps.at)
    expect(meet(game, 'b').near).toBe(true)
    expect(game.state.maps.at).toEqual(at0)
    const a = meet(game, 'a')
    expect(a.near).toBe(true)
    expect(a.id).toBe('a')
    expect(() => meet(game, 'ghost')).toThrow('ghost 不在這張圖上')
    const lock = onMap('map_lock', [crowd('test_a', () => [P('a', 7, 1)])]).game
    expect(() => meet(lock, 'a')).toThrow(/走不到/)
  })

  it('gridGuardFeatures：netrun、maze、explore 一定受檢，加上任何註冊 k.grid.peopleOn 的功能（註解與字串裡的不算）', () => {
    expect([...GRID_GUARDED_FEATURES]).toEqual(['netrun', 'maze', 'explore'])
    const files = {
      'features/zz_people/index.ts': 'export function install(k) {\n  k.grid.peopleOn(OWNER, (ctx) => [])\n}',
      'features/zz_note/index.ts': '// k.grid.peopleOn(OWNER, f)\nexport const s = "k.grid.peopleOn("',
      'features/netrun/index.ts': 'export const x = 1',
    }
    expect(gridGuardFeatures(files)).toEqual(['netrun', 'maze', 'explore', 'zz_people'])
  })

  it('分層檢查的反例：註冊 peopleOn 卻沒先守門會被抓（訊息列出十個守門函式；最後兩個是 0r-1 加的）；先看了 isBlockMapHere、isRideMapKind 的不算', () => {
    const reg = (handler: string) => ({ 'features/zz_people/index.ts': `export function install(k: Kernel) {\n  k.grid.peopleOn(OWNER, ${handler})\n}\n` })
    const bad = checkGridWorldGuards(reg('(ctx) => {\n    return listPeople(ctx)\n  }'), ['zz_people'])
    expect(bad.map((v) => v.rule)).toEqual(['grid-world'])
    expect(bad[0]!.message).toBe('features/zz_people/index.ts：k.grid.peopleOn 的處理函式一開頭沒有先看是哪個世界的地圖（isNetMapKind、inRun、hereOf、isMazeInstance、isStreetMapKind、isHomeMapKind、isRideMapKind、isBlockMapHere、isFacilityMapKind、inFacilityRoom 其中一個）')
    expect(checkGridWorldGuards(reg('(ctx) => {\n    if (!isBlockMapHere(ctx.k, ctx.state, ctx.instance)) return []\n    return listPeople(ctx)\n  }'), ['zz_people'])).toEqual([])
    expect(checkGridWorldGuards(reg('(ctx) => {\n    if (!isRideMapKind(ctx.map.kind)) return []\n    return []\n  }'), ['zz_people'])).toEqual([])
    // 不給功能清單時用 gridGuardFeatures：註冊 peopleOn 的功能自動受檢（它的 usesOf 也一起查）
    const auto = checkGridWorldGuards({
      ...reg('(ctx) => {\n    if (!isHomeMapKind(ctx.map.kind)) return []\n    return []\n  }'),
      'features/zz_people/uses.ts': 'export function more(k: Kernel) {\n  k.grid.usesOf(OWNER, (ctx, m) => {\n    return []\n  })\n}',
    })
    expect(auto.filter((v) => v.file.startsWith('features/zz_people/')).map((v) => v.file)).toEqual(['features/zz_people/uses.ts'])
  })
})
