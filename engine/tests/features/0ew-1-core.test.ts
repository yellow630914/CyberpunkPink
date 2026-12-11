// 驗收測試：dev/work/0ew-1-core-contract.md（cpp-architect）第一、二、四節——核心的格子與外殼的戰鬥正文。
// 規格：SITES 12.5 節（「被看到」「門鎖」「一次走好幾格」「用哪個遭遇點」「黑暗」）；DATA 9.5 節（explore_rule）；AI_TASKS 3.18 節；
// COMBAT_SYSTEM 第 10 節；MIGRATION 第 5 節（現實與內海同一套地圖引擎）；dev/adr/0111。
// 內容一律用測試自帶的假資料：DATA 9.3 節那張小辦公室，加幾張小圖。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import {
  EXPLORE_RULE_KIND, GUARD_SIGHT, GUARD_SIGHT_LIMITS, GridBlocked, Sheet, battleEndChain, battleFoeOf, chebyshev, gridHere, gridWalk, guardDark, guardSight,
  lineBetween, pickSpot, sees, sightCells,
} from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, makeGame, playOut } from '../../src/testkit'

type Pt = [number, number]

// DATA 9.3 節的樣本（map_office_small），原樣照抄
const OFFICE: SheetDef = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#..S#', '#.2.%G1.#', '#DC.#oOo#', '######+##', '#T&.#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' }, { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' }, { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' }, { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '後半的控制面板' }, { id: 'C2', at: [5, 7], mark: 'C', name: '前半的控制面板' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [{ id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] }, { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] }],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const OFFICE_MAP: SpecialMapEntry = { id: 'map_office_small', kind: 'office_small', size: [9, 9], max_maps: 1, sheets: [OFFICE] }

/** 一條走廊：E 在最左邊，兩扇上鎖的門在 (2,1)、(4,1)。 */
const HALL: SheetDef = {
  id: 'hall', name: '走廊', size: [8, 3],
  layout: ['########', 'E.%.%1.2', '########'],
  cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }],
  spots: [{ id: '!1', at: [5, 1], cover: 'medium' }, { id: '!2', at: [7, 1], cover: 'medium' }],
}
/** 沒有門的一排：中間那一格用補丁換成水、牆或擺設。 */
const ROW: SheetDef = {
  id: 'row', name: '一排', size: [7, 3],
  layout: ['#######', 'E1...2#', '#######'],
  cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }],
  spots: [{ id: '!1', at: [1, 1], cover: 'medium' }, { id: '!2', at: [5, 1], cover: 'medium' }],
}
/** 一間方的大房間（全部在區塊 a；(4,3) 是掩體的擺設 O）。 */
const ROOM: SheetDef = {
  id: 'room', name: '大房間', size: [9, 7],
  layout: ['#########', '#E......#', '#.......#', '#...O...#', '#.......#', '#1.....2#', '#########'],
  zones: ['#########', '#aaaaaaa#', '#aaaaaaa#', '#aaaaaaa#', '#aaaaaaa#', '#aaaaaaa#', '#########'],
  cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }],
  spots: [{ id: '!1', at: [1, 5], cover: 'medium' }, { id: '!2', at: [7, 5], cover: 'medium' }],
}
const SMALL: SpecialMapEntry = { id: 'map_small', kind: 'test', size: [9, 7], sheets: [HALL, ROW, ROOM] }
const DARK: SpecialMapEntry = { id: 'map_dark', kind: 'test', size: [9, 7], sheets: [{ ...ROOM, id: 'tunnel', name: '隧道', dark: true }] }
const PACK = { id: '0ew1', content: { special_map: [OFFICE_MAP, SMALL, DARK] } }

/** 上鎖的門：flag key_<x> 有了才放行那一扇（x 是門的欄），否則原因是「<x> 號門鎖著。」。 */
const DOORS: Feature = { id: 'doors', install: (k) => k.grid.passRule('door_locked', 'doors', (ctx, x) => (ctx.state.flags[`key_${x}`] ? null : `${x} 號門鎖著。`)) }

function game(features: Feature[] = [DOORS]) {
  return makeGame({ content: [PACK], features: [TEST_COMBAT, ...features] }).game
}
type G = ReturnType<typeof game>
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
const at = (g: G): Pt => [g.state.maps.at!.x, g.state.maps.at!.y]
const adjacent = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1

describe('0ew-1 第一節：點走不到的格子，走到擋路的地方停下並給原因（SITES 12.5 節「門鎖」「一次走好幾格」；dev/adr/0111 第一節）', () => {
  it('不變式 3004 點門後面的地方：一格一格走到那扇門旁邊停下，blocked 是那扇門與放行規則的原因；摘要是「走了 N 格。<原因>」', () => {
    const g = game()
    g.enterMap('map_office_small', { at: 'E3' })
    const r = g.gridMove([1, 7]) // 後門的撤離點：要過茶水間的門 (4,6)
    expect(r.status).toBe('applied')
    expect(r.blocked).toEqual({ at: [4, 6], reason: '4 號門鎖著。' })
    expect(at(g)).toEqual([5, 6])
    expect(adjacent(at(g), r.blocked!.at)).toBe(true)
    expect(r.reports.map((x) => x.action)).toEqual(['grid.move'])
    expect(r.reports[0]!.outcome).toMatchObject({ result: 'moved', summary: '走了 3 格。4 號門鎖著。' })
    // 純函式也回傳同一份 blocked
    const g2 = game()
    g2.enterMap('map_office_small', { at: 'E3' })
    expect(gridWalk(g2.k, g2.state, [1, 7]).blocked).toEqual({ at: [4, 6], reason: '4 號門鎖著。' })
  })

  it('點那扇門本身也一樣停在旁邊；門就在旁邊（第一步就被擋）照舊擋下、原因是放行規則的句子、狀態不變', () => {
    const g = game()
    g.enterMap('map_office_small', { at: 'E3' })
    expect(g.gridMove([4, 6])).toMatchObject({ status: 'applied', blocked: { at: [4, 6], reason: '4 號門鎖著。' } })
    expect(at(g)).toEqual([5, 6])
    const before = JSON.stringify(g.state)
    expect(g.gridMove([1, 7])).toEqual({ status: 'refused', reason: '4 號門鎖著。', reports: [] })
    expect(g.gridMove([4, 6])).toEqual({ status: 'refused', reason: '4 號門鎖著。', reports: [] })
    expect(() => gridWalk(g.k, g.state, [1, 7])).toThrow(GridBlocked)
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('連續兩扇門：停在第一扇前面；第一扇放行之後，再點同一格就走過第一扇、停在第二扇前面', () => {
    const g = game()
    g.enterMap('map_small', { sheet: 'hall' })
    expect(g.gridMove([6, 1])).toMatchObject({ status: 'applied', blocked: { at: [2, 1], reason: '2 號門鎖著。' } })
    expect(at(g)).toEqual([1, 1])
    commit(g, [{ op: 'flag', key: 'key_2', value: true }])
    const r = g.gridMove([6, 1])
    expect(r).toMatchObject({ status: 'applied', blocked: { at: [4, 1], reason: '4 號門鎖著。' } })
    expect(r.reports[0]!.outcome.summary).toBe('走了 2 格。4 號門鎖著。')
    expect(at(g)).toEqual([3, 1])
    commit(g, [{ op: 'flag', key: 'key_4', value: true }])
    const open = g.gridMove([6, 1])
    expect(open.status).toBe('applied')
    expect(open.blocked).toBeUndefined()
    expect(open.reports[0]!.outcome.summary).toBe('走了 3 格。')
    expect(at(g)).toEqual([6, 1])
  })

  it('有放行的路就照舊走（沒有 blocked）；沒有人註冊放行規則時原因用格子預設的「門鎖著。」', () => {
    const g = game()
    g.enterMap('map_small', { sheet: 'hall', at: [1, 1] })
    commit(g, [{ op: 'flag', key: 'key_2', value: true }])
    const r = g.gridMove([3, 1])
    expect(r.status).toBe('applied')
    expect(r).not.toHaveProperty('blocked')
    const bare = game([])
    bare.enterMap('map_small', { sheet: 'hall' })
    expect(bare.gridMove([6, 1])).toMatchObject({ status: 'applied', blocked: { at: [2, 1], reason: '門鎖著。' } })
  })

  it('不變式 3004 真的走不到：原因寫出為什麼，不是空的、也不只是「走不到那裡。」（站不上去、被水隔開、被擋住、被牆隔開）', () => {
    const reasonOf = (patch: string | null, to: Pt) => {
      const g = game()
      g.enterMap('map_small', { sheet: 'row' })
      if (patch) commit(g, [{ op: 'map.sheet', map: 'm1', sheet: 'row', cells: { '3,1': { kind: patch } } } as Change])
      const before = JSON.stringify(g.state)
      const r = g.gridMove(to)
      expect(r.status).toBe('refused')
      expect(JSON.stringify(g.state)).toBe(before)
      expect(r.reason).toBeTruthy()
      expect(r.reason).not.toBe('走不到那裡。')
      return r.reason
    }
    expect(reasonOf(null, [6, 1])).toBe('那一格站不上去。') // 牆
    expect(reasonOf(null, [99, 99])).toBe('那一格站不上去。') // 版面外
    expect(reasonOf('water', [3, 1])).toBe('那一格站不上去。') // 目的地就是水
    expect(reasonOf('water', [4, 1])).toBe('那裡被水隔開了。')
    expect(reasonOf('cover', [4, 1])).toBe('路被東西擋住了，走不到那裡。')
    expect(reasonOf('wall', [4, 1])).toBe('那裡被牆隔開了，走不到。')
  })

  it('路上的掛點先停下（stop）：停在那一格、沒有 blocked，摘要照掛點；停在門前一格的那一步也照掛點', () => {
    const trip = (x: number, y: number): Feature => ({ id: 'trip', install: (k) => k.grid.onEnter('trip', (ctx) => (ctx.at.x === x && ctx.at.y === y ? { stop: true, line: '有人叫住你。' } : undefined)) })
    const early = game([DOORS, trip(5, 7)])
    early.enterMap('map_office_small', { at: 'E3' })
    const r = early.gridMove([1, 7])
    expect(r.status).toBe('applied')
    expect(r.blocked).toBeUndefined()
    expect(at(early)).toEqual([5, 7])
    expect(r.reports[0]!.outcome.summary).toBe('走了 2 格。有人叫住你。')
    const last = game([DOORS, trip(5, 6)])
    last.enterMap('map_office_small', { at: 'E3' })
    const r2 = last.gridMove([1, 7])
    expect(r2.blocked).toBeUndefined()
    expect(at(last)).toEqual([5, 6])
    expect(r2.reports[0]!.outcome.summary).toBe('走了 3 格。有人叫住你。')
  })

  it('testkit 的 walkTo：被門擋下也算走不過去，照舊丟錯並寫出那扇門與原因', async () => {
    const { walkTo } = await import('../../src/testkit')
    const g = game()
    g.enterMap('map_office_small', { at: 'E3' })
    expect(() => walkTo(g, 'X1')).toThrow(/4,6.*4 號門鎖著/)
  })
})

describe('0ew-1 第一節：走格規則 k.grid.stepRule（遭遇卡待選時整張圖不能走、守衛擋在那一格；dev/adr/0111 第一節）', () => {
  /** flag hold 有值：任何一格都擋（遭遇卡待選的樣子） */
  const HOLD: Feature = { id: 'hold', install: (k) => k.grid.stepRule('hold', (ctx) => (ctx.state.flags.hold ? '先決定要不要動手。' : null)) }
  /** (x0,y0) 站著一個守衛：走不進去 */
  const guardAt = (x0: number, y0: number): Feature => ({ id: 'guard', install: (k) => k.grid.stepRule('guard', (_ctx, x, y) => (x === x0 && y === y0 ? '打手擋在那裡。' : null)) })

  it('擋全部：一個方向、點遠處都擋下，原因是規則的句子；畫面的四個方向也是那一句；狀態不變', () => {
    const g = game([DOORS, HOLD])
    g.enterMap('map_small', { sheet: 'room' })
    commit(g, [{ op: 'flag', key: 'hold', value: true }])
    const before = JSON.stringify(g.state)
    expect(g.gridMove('east')).toEqual({ status: 'refused', reason: '先決定要不要動手。', reports: [] })
    expect(g.gridMove([6, 4])).toEqual({ status: 'refused', reason: '先決定要不要動手。', reports: [] })
    expect(JSON.stringify(g.state)).toBe(before)
    expect(g.gridView()!.moves.east).toBe('先決定要不要動手。')
    // 牆照舊是地形的原因（不問走格規則）
    expect(g.gridView()!.moves.north).toBe('那邊走不過去。')
    commit(g, [{ op: 'flag', key: 'hold', value: false }])
    expect(g.gridMove('east').status).toBe('applied')
  })

  it('擋一格：尋路繞開那一格；只有那一條路時走到前一格停下，blocked 是那一格與規則的句子', () => {
    const g = game([DOORS, guardAt(4, 2)])
    g.enterMap('map_small', { sheet: 'room' }) // (1,1)
    const r = g.gridMove([7, 2])
    expect(r.status).toBe('applied')
    expect(r.blocked).toBeUndefined()
    expect(at(g)).toEqual([7, 2])
    const path = r.reports[0]!.changes.filter((c) => c.op === 'map.at')
    expect(path).toHaveLength(1)
    // 一排只有一條路：守衛站在 (3,1) → 走到 (2,1) 停下
    const row = game([DOORS, guardAt(3, 1)])
    row.enterMap('map_small', { sheet: 'row' })
    const r2 = row.gridMove([5, 1])
    expect(r2).toMatchObject({ status: 'applied', blocked: { at: [3, 1], reason: '打手擋在那裡。' } })
    expect(at(row)).toEqual([2, 1])
    expect(r2.reports[0]!.outcome.summary).toBe('走了 2 格。打手擋在那裡。') // 入口 (0,1) → (1,1)、(2,1)
    // 點守衛那一格本身：走到旁邊停下；已經在旁邊就擋下
    expect(row.gridMove([3, 1])).toEqual({ status: 'refused', reason: '打手擋在那裡。', reports: [] })
    expect(row.gridMove('east')).toEqual({ status: 'refused', reason: '打手擋在那裡。', reports: [] })
  })

  it('走格規則先於上鎖的門：規則擋就是規則的原因；規則不管時才問門的放行規則', () => {
    const g = game([DOORS, HOLD])
    g.enterMap('map_small', { sheet: 'hall', at: [1, 1] })
    expect(g.gridMove('east')).toMatchObject({ status: 'refused', reason: '2 號門鎖著。' })
    commit(g, [{ op: 'flag', key: 'hold', value: true }])
    expect(g.gridMove('east')).toMatchObject({ status: 'refused', reason: '先決定要不要動手。' })
  })
})

describe('0ew-1 第二節：守衛的視線（SITES 12.5 節「被看到」；dev/adr/0111 第二節）', () => {
  const room = new Sheet(ROOM)

  it('lineBetween：Bresenham，不含兩端；同一格、相鄰的是空的', () => {
    expect(lineBetween([1, 1], [4, 1])).toEqual([[2, 1], [3, 1]])
    expect(lineBetween([1, 1], [4, 4])).toEqual([[2, 2], [3, 3]])
    expect(lineBetween([1, 1], [1, 1])).toEqual([])
    expect(lineBetween([1, 1], [2, 1])).toEqual([])
    expect(lineBetween([1, 1], [2, 2])).toEqual([])
  })

  it('距離是 Chebyshev（斜的也算一格）：剛好 3 格看得到、4 格看不到；沒給距離不限', () => {
    expect(sees(room, [1, 1], [4, 1], 3)).toBe(true)
    expect(sees(room, [1, 1], [5, 1], 3)).toBe(false)
    expect(sees(room, [1, 1], [5, 1])).toBe(true)
    expect(sees(room, [1, 1], [4, 4], 3)).toBe(true) // 斜的 3 格
    expect(sees(room, [1, 1], [5, 4], 3)).toBe(false)
    expect(sees(room, [1, 1], [2, 2], 1)).toBe(true)
    expect(sees(room, [1, 1], [3, 2], 1)).toBe(false)
    expect(sees(room, [1, 1], [5, 1], Infinity)).toBe(true)
  })

  it('擋視線的照格子：牆、門（開著的也擋）、上鎖的門、通風口、擺設 O、人群 * 擋；半掩體 o、窗、水不擋', () => {
    const through = (kind: string) => sees(new Sheet(ROOM, { '3,1': { kind } }), [2, 1], [4, 1])
    for (const kind of ['wall', 'door', 'door_locked', 'vent', 'cover', 'crowd']) expect(through(kind), kind).toBe(false)
    for (const kind of ['half_cover', 'window', 'water', 'floor']) expect(through(kind), kind).toBe(true)
    // 直的那一條被 O 擋住；斜的那一條沒被擋
    expect(sees(room, [4, 1], [4, 5])).toBe(false)
    expect(sees(room, [4, 1], [7, 4])).toBe(true)
  })

  it('不同區塊一定看不到（中間沒有東西擋也一樣）；不在任何區塊的格子誰都看不到；看得到不看誰先', () => {
    const split = new Sheet({ ...ROOM, zones: ['#########', '#aaaabbb#', '#aaaabbb#', '#aaaabbb#', '#aaaabbb#', '#aaaabbb#', '#########'] })
    expect(sees(split, [3, 1], [4, 1])).toBe(true)
    expect(sees(split, [4, 1], [5, 1])).toBe(false)
    expect(sees(new Sheet({ ...ROOM, zones: undefined }), [1, 1], [2, 1])).toBe(false)
    for (const [a, b] of [[[1, 1], [7, 4]], [[2, 5], [6, 1]], [[4, 1], [4, 5]]] as Array<[Pt, Pt]>) expect(sees(room, a, b)).toBe(sees(room, b, a))
  })

  it('sightCells：站得上去、不是自己、sees 成立的每一格，照列再照欄排；和逐格問 sees 一樣', () => {
    const office = new Sheet(OFFICE)
    expect(sightCells(office, [5, 2], 1)).toEqual([[5, 1], [6, 1], [6, 2]])
    expect(sightCells(office, [5, 2], 3)).toEqual([[5, 0], [5, 1], [6, 1], [7, 1], [6, 2], [7, 2]])
    for (const r of [1, 2, 3, 9]) {
      const want: Pt[] = []
      for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) if (!(x === 4 && y === 1) && room.walkable(x, y) && sees(room, [4, 1], [x, y], r)) want.push([x, y])
      expect(sightCells(room, [4, 1], r)).toEqual(want)
    }
    // 上鎖的門站不上去，不算；開了（補丁 door）才算
    expect(sightCells(new Sheet(ROOM, { '2,1': { kind: 'door_locked' } }), [1, 1], 1)).not.toContainEqual([2, 1])
  })

  it('不變式 3005 sees 給了距離時，看得到的格子和守衛的 Chebyshev 距離不超過那個距離；不同區塊一定看不到（小辦公室與大房間，每一對格子）', () => {
    for (const sheet of [new Sheet(OFFICE), room]) {
      for (let ay = 0; ay < sheet.h; ay++) for (let ax = 0; ax < sheet.w; ax++) {
        for (let by = 0; by < sheet.h; by++) for (let bx = 0; bx < sheet.w; bx++) {
          const a: Pt = [ax, ay], b: Pt = [bx, by]
          const za = sheet.zoneAt(ax, ay), zb = sheet.zoneAt(bx, by)
          if (za === undefined || za !== zb) expect(sees(sheet, a, b)).toBe(false)
          for (const r of [1, 2, 3]) if (sees(sheet, a, b, r)) expect(chebyshev(a, b)).toBeLessThanOrEqual(r)
          for (const r of [1, 2, 3]) for (const c of sightCells(sheet, a, r)) expect(chebyshev(a, c)).toBeLessThanOrEqual(r)
        }
      }
    }
  })

  it('guardSight：站崗 3、巡邏 2、黑暗減 1（最少 1）；規則表 explore_rule/default 有寫、是整數、在範圍內才用', () => {
    expect(GUARD_SIGHT).toEqual({ post: 3, patrol: 2, dark: 1 })
    expect(GUARD_SIGHT_LIMITS).toEqual({ sight_post: [1, 9], sight_patrol: [1, 9], sight_dark: [0, 9] })
    expect(EXPLORE_RULE_KIND).toBe('explore_rule')
    expect(guardSight(undefined, { patrol: false, dark: false })).toBe(3)
    expect(guardSight(undefined, { patrol: true, dark: false })).toBe(2)
    expect(guardSight(undefined, { patrol: false, dark: true })).toBe(2)
    expect(guardSight(undefined, { patrol: true, dark: true })).toBe(1)
    const rule = (r: Record<string, unknown> | undefined) => ({ get: (kind: string, id: string) => (kind === 'explore_rule' && id === 'default' ? r : undefined) })
    expect(guardSight(rule({ id: 'default', sight_post: 5, sight_patrol: 4, sight_dark: 2 }), { patrol: false, dark: false })).toBe(5)
    expect(guardSight(rule({ id: 'default', sight_post: 5, sight_patrol: 4, sight_dark: 2 }), { patrol: true, dark: true })).toBe(2)
    expect(guardSight(rule({ id: 'default', sight_dark: 0 }), { patrol: false, dark: true })).toBe(3)
    expect(guardSight(rule({ id: 'default', sight_patrol: 1, sight_dark: 9 }), { patrol: true, dark: true })).toBe(1)
    // 寫壞的照預設：不是整數、超出範圍、不是數字
    for (const bad of [0, 10, 2.5, '4', null, -1, Infinity]) {
      expect(guardSight(rule({ id: 'default', sight_post: bad, sight_patrol: bad }), { patrol: false, dark: false })).toBe(3)
      expect(guardSight(rule({ id: 'default', sight_patrol: bad }), { patrol: true, dark: false })).toBe(2)
    }
    expect(guardSight(rule({ id: 'default', sight_dark: -1 }), { patrol: false, dark: true })).toBe(2)
    expect(guardSight(rule({ id: 'default', sight_dark: 10 }), { patrol: false, dark: true })).toBe(2)
  })

  it('guardSight 讀真的內容：登記了 explore_rule 的那一局，資料蓋過預設', () => {
    const ruleKind: Feature = { id: 'rule_kind', install: (k) => k.content.defineKind({ kind: 'explore_rule', owner: 'rule_kind', overridable: true, validate: () => [] }) }
    const t = makeGame({ content: [PACK, { id: 'r', content: { explore_rule: [{ id: 'default', sight_post: 4, sight_patrol: 3, sight_dark: 2 }] } }], features: [TEST_COMBAT, ruleKind] }).game
    expect(guardSight(t.k.content, { patrol: false, dark: false })).toBe(4)
    expect(guardSight(t.k.content, { patrol: true, dark: true })).toBe(1)
    // 沒有人登記這個種類：照預設
    expect(guardSight(game().k.content, { patrol: false, dark: false })).toBe(3)
  })

  it('guardDark：預設視野比平常短的圖、而且照明沒有把視野拉長才算黑暗；隊上有光（照明的規則）就不算；平常的圖不算', () => {
    const g = game()
    g.enterMap('map_dark')
    expect(guardDark(g.k, gridHere(g.k, g.state)!)).toBe(true)
    const lamp: Feature = { id: 'lamp', install: (k) => k.grid.lightOf('lamp', () => 4) }
    const lit = game([lamp])
    lit.enterMap('map_dark')
    expect(guardDark(lit.k, gridHere(lit.k, lit.state)!)).toBe(false)
    const day = game()
    day.enterMap('map_small', { sheet: 'room' })
    expect(guardDark(day.k, gridHere(day.k, day.state)!)).toBe(false)
  })

  it('pickSpot：指定的（整張地圖找得到）先；同一區走路最近的；同一區沒有就整張圖最近的；都走不到取前面的；沒有遭遇點是 undefined', () => {
    const office = new Sheet(OFFICE)
    expect(pickSpot([OFFICE], office, [5, 2])?.id).toBe('!1') // 開放座位：同一區的 !1
    expect(pickSpot([OFFICE], office, [5, 2], '!2')?.id).toBe('!2')
    expect(pickSpot([OFFICE], office, [5, 2], '!9')?.id).toBe('!1') // 找不到的指定照一般的挑
    expect(pickSpot([OFFICE], office, [1, 5])?.id).toBe('!1') // 茶水間沒有遭遇點，兩個都走不到（鎖著的門不算走得到）：取前面的
    expect(pickSpot([OFFICE], office, [2, 1])?.id).toBe('!2') // 主管室
    const spotsElsewhere = { spots: [{ id: '!7', at: [1, 1] as Pt, cover: 'dense' as const }] }
    expect(pickSpot([OFFICE, spotsElsewhere], office, [5, 2], '!7')?.id).toBe('!7') // 別張圖上的也算
    expect(pickSpot([], new Sheet({ ...ROW, spots: [] }), [1, 1])).toBeUndefined()
    const r = new Sheet(ROOM)
    expect(pickSpot([ROOM], r, [6, 4])?.id).toBe('!2')
    expect(pickSpot([ROOM], r, [2, 4])?.id).toBe('!1')
  })
})

describe('0ew-1 第四節：戰鬥正文拿得到「是誰、為什麼在這裡」（AI_TASKS 3.18 節；PROMPTS 寫正文的 report；dev/adr/0111 第五節）', () => {
  const chain = battleEndChain()
  const noNet = { hooks: { owners: () => [] } }
  const settle = { kind: 'combat', action: 'battle.end', party: [], timeline: [], changes: [], outcome: { result: 'win', summary: '打贏了' } } as unknown as ReportDraft
  const input = (state: unknown) => chain.aiInput!({ task: 'narrate' } as never, { k: noNet, state, draft: { settle } } as never) as { report: Record<string, unknown> }

  it('battleFoeOf：origin.ext.foe 的 name 是不空的字串才算；why 不空才帶；其他一律沒有', () => {
    const st = (foe: unknown) => ({ battle: { origin: { escapable: true, ext: { foe } } } }) as never
    expect(battleFoeOf(st({ name: '欠租人找來的兩個打手', why: '欠租的人找了街上的打手看門' }))).toEqual({ name: '欠租人找來的兩個打手', why: '欠租的人找了街上的打手看門' })
    expect(battleFoeOf(st({ name: '看門的保全' }))).toEqual({ name: '看門的保全' })
    expect(battleFoeOf(st({ name: '看門的保全', why: '  ' }))).toEqual({ name: '看門的保全' })
    for (const bad of [undefined, null, 'x', [], { name: '' }, { name: '   ' }, { name: 3 }, { why: '只有交代' }]) expect(battleFoeOf(st(bad))).toBeUndefined()
    expect(battleFoeOf(undefined)).toBeUndefined()
    expect(battleFoeOf({ battle: null } as never)).toBeUndefined()
  })

  it('寫正文的 report 多 foe（從這一場的 origin.ext.foe）；沒有就沒有這個鍵，其他欄位不變', () => {
    const plain = input({ battle: { origin: { escapable: true } } })
    expect(plain.report).not.toHaveProperty('foe')
    const withFoe = input({ battle: { origin: { escapable: true, ext: { foe: { name: '欠租人找來的兩個打手', why: '欠租的人找了街上的打手看門' } } } } })
    expect(withFoe.report.foe).toEqual({ name: '欠租人找來的兩個打手', why: '欠租的人找了街上的打手看門' })
    const { foe: _foe, ...rest } = withFoe.report
    void _foe
    expect(rest).toEqual(plain.report)
  })

  it('真的打一場：結算那一步還沒套用時戰鬥還在，寫正文讀得到 foe（戰鬥收掉之後才套用）', () => {
    const { game: g } = makeGame({ features: [TEST_COMBAT] })
    g.startBattle({ ...BATTLE_SETUPS.encounter(), origin: { escapable: true, ext: { foe: { name: '看門的保全', why: '野良派來看守這裡的人。' } } } })
    playOut(g)
    expect(g.battle?.result).toBeTruthy()
    const draft = chain.codeSteps!.battle_settle!({ k: g.k, state: g.state } as never, undefined as never) as ReportDraft
    const got = chain.aiInput!({ task: 'narrate' } as never, { k: g.k, state: g.state, draft: { settle: draft } } as never) as { report: Record<string, unknown> }
    expect(got.report.foe).toEqual({ name: '看門的保全', why: '野良派來看守這裡的人。' })
  })
})
