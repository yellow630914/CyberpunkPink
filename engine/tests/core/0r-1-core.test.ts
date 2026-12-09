// 驗收測試：dev/work/0r-1-core.md（核心）。0r 設施的小地圖；使用者 2026-12-09 定案；dev/adr/0081 第一節；不變式 2758～2762。
// 規格：SITES 17.2 節（小地圖的資料、內建的通用小房間）、17.3 節（路過不會被拉進去）、17.7 節（每一間的曲子）；DATA 9.4 節（kind facility、post）、12 節；AUDIO 2.3 節、第 3 節。
// 內容一律用測試自帶的最小假資料：一塊 14×5 的街（F1 沒有小地圖、F2 用內建的、F3 用範本 map_t_shop）、一條只有一條路的窄巷、一張 9×6 的店面範本。
// 街區、設施種類這兩種內容由測試的假功能定義（核心照種類的名字讀，不 import world）；格子用途由假功能 USES 回答。
// 2026-12-09 0r-1 做完，從 engine/tests/pending/ 搬來。

import { describe, expect, it } from 'vitest'
import type { Feature, GameState, Kernel, MusicContext, ReportDraft, SpecialMapEntry } from '../../src'
import {
  AUDIO_SLOT_FAMILIES, CELL_TRAITS, DEFAULT_LEGEND, FACILITY_DEFAULT_MAP, FACILITY_MAP_KINDS, audioManifest, audioSlotOf, facilityRoomDef, facilityStreetCtx,
  facilityUsesHere, gridHere, inFacilityRoom, isFacilityMapKind, musicContextOf, musicFor, openMap, specialMapProblems,
} from '../../src'
import { GRID_GUARD_FUNCTIONS, makeGame, makeKernel, makeState } from '../../src/testkit'

// ---- 假資料 ----

const STREET: SpecialMapEntry = {
  id: 'map_t_street', kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name: '甲街', size: [14, 5],
    layout: ['##############', '#F....F.....F#', 'E............E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [6, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [12, 1], mark: 'F', name: '三號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
  }],
}

const ALLEY: SpecialMapEntry = {
  id: 'map_t_alley', kind: 'block', size: [7, 3],
  sheets: [{ id: 'alley', name: '窄巷', size: [7, 3], layout: ['#######', 'E.F...#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '巷口' }, { id: 'F1', at: [2, 1], mark: 'F', name: '巷子裡的店' }] }],
}

const SHOP_LAYOUT = ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####']
const shop = (o: { id?: string; layout?: string[]; cells?: unknown[]; size?: [number, number] } = {}): SpecialMapEntry => ({
  id: o.id ?? 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: o.size ?? [9, 6],
  sheets: [{
    id: 'main', name: '店裡', size: o.size ?? [9, 6], layout: o.layout ?? SHOP_LAYOUT,
    cells: (o.cells ?? [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }]) as never,
  }],
})

const STUB: Feature = {
  id: 'test_world_kinds',
  install(k) {
    for (const kind of ['district', 'block', 'facility_type']) k.content.defineKind({ kind, owner: 'test_world_kinds', validate: () => [] })
  },
}

/** 站在 F 上會列一項；同時在裡面再問一次 facilityUsesHere（測不會無限遞迴：裡面那一次要回 []）。 */
const USES: Feature = {
  id: 'test_uses',
  install(k) {
    k.grid.usesOf('test_uses', (ctx, marker) => {
      if (marker.mark !== 'F') return []
      const inner = facilityUsesHere(ctx.k as Kernel, ctx.state).length
      return [{ id: `test.use:${marker.id}`, name: `${ctx.at.map}/${marker.id}/${inner}`, block: null }]
    })
  },
}

const BLOCKS = [
  {
    id: 'b_t', district: 'd_t', name: '甲街', kind: 'block', map: 'map_t_street', exits: {},
    facilities: {
      F1: { type: 'fac_plain', name: '一號' },
      F2: { type: 'fac_plain', name: '二號', map: true },
      F3: { type: 'fac_shop', name: '三號' },
      // 下面幾間不在版面上：只給 facilityRoomDef 查（核心只讀內容）
      F4: { type: 'fac_shop', name: '寫了 false', map: false },
      F5: { type: 'fac_plain', name: '自己寫範本', map: 'map_t_shop' },
      F6: { type: 'fac_plain', name: '指到街區圖', map: 'map_t_street' },
      F7: { type: 'fac_plain', name: '指到沒有的圖', map: 'map_nope' },
      F8: { type: 'fac_true', name: '種類寫 true' },
    },
  },
  { id: 'b_plain', district: 'd_t', name: '乙街', kind: 'block', map: 'map_t_street', exits: {}, facilities: { F1: { type: 'fac_plain', name: '一號' }, F2: { type: 'fac_plain', name: '二號' }, F3: { type: 'fac_plain', name: '三號' } } },
  { id: 'b_alley', district: 'd_t', name: '窄巷', kind: 'block', map: 'map_t_alley', exits: {}, facilities: { F1: { type: 'fac_plain', name: '巷子裡的店', map: true } } },
]

const PACK = {
  id: 'or1',
  content: {
    special_map: [STREET, ALLEY, shop()],
    district: [{ id: 'd_t', name: '測試區', grade: 1, blocks: ['b_t', 'b_plain', 'b_alley'] }],
    facility_type: [{ id: 'fac_plain', name: '普通' }, { id: 'fac_shop', name: '店面', map: 'map_t_shop' }, { id: 'fac_true', name: '用內建的', map: true }],
    block: BLOCKS,
  },
} as never

type G = ReturnType<typeof makeGame>['game']
const game = (): G => makeGame({ features: [STUB, USES], content: [PACK], patch: { time: { day: 3, hour: 9, minute: 0 } } }).game

const sys = (changes: unknown[]): ReportDraft => ({ kind: 'system', action: 'test.place', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: '測試的擺位。' } })

/** 站上街（owner world、ext.block，和 world 開的一樣），站在 at。 */
function onStreet(g: G, block: string, at: string | [number, number]): string {
  const map = (BLOCKS.find((b) => b.id === block) as { map: string }).map
  const o = openMap(g.k, g.state, map, { owner: 'world', ext: { block }, at })
  g.commit(sys([...o.changes, { op: 'location', to: { district: 'd_t', block } }]))
  return o.id
}

/** 從街上的 F 進到內建的小房間（world:room，和 world 開的一樣）。 */
function intoRoom(g: G, block: string, facility: string): string {
  const o = openMap(g.k, g.state, FACILITY_DEFAULT_MAP, { owner: 'world:room', by: 'world', ext: { room: { block, facility, open: true } } })
  g.commit(sys([...o.changes, { op: 'location', to: { district: 'd_t', block, facility } }]))
  return o.id
}

const lastSummary = (g: G): string => g.state.reports[g.state.reports.length - 1]!.outcome.summary

// ===================================================================================================================

describe('不變式 2758：格子 post 與地圖種類 facility', () => {
  it('預設圖例 N 是 post：走不上去、看得穿、標記 N', () => {
    expect(DEFAULT_LEGEND.N).toBe('post')
    expect(CELL_TRAITS.post).toEqual({ walk: false, see: true, mark: 'N' })
  })

  it('FACILITY_MAP_KINDS 只有 facility', () => {
    expect([...FACILITY_MAP_KINDS]).toEqual(['facility'])
    expect(isFacilityMapKind('facility')).toBe(true)
    for (const k of ['block', 'home', 'site', 'ride', 'Facility', '', undefined, 3]) expect(isFacilityMapKind(k)).toBe(false)
  })

  it('合格的店面範本沒有問題（不要求遭遇點）', () => {
    expect(specialMapProblems(shop() as never)).toEqual([])
  })

  it('第一張圖沒有門口、沒有顧店的服務點、畫了 F 或 X、大小超出，各報一句', () => {
    const noEntry = shop({
      layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '#########'],
      cells: [{ id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }],
    })
    expect(specialMapProblems(noEntry as never).some((p) => p.includes('門口（E）'))).toBe(true)

    const noHost = shop({ cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', name: '櫃台' }] })
    expect(specialMapProblems(noHost as never).some((p) => p.includes('post'))).toBe(true)

    const emptyPost = shop({ cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: '', name: '櫃台' }] })
    expect(specialMapProblems(emptyPost as never).some((p) => p.includes('post'))).toBe(true)

    const withF = shop({
      layout: ['#########', '#..o.oF.#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
      cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }, { id: 'F1', at: [6, 1], mark: 'F', name: '裡面的店' }],
    })
    expect(specialMapProblems(withF as never).some((p) => p.includes('不能畫設施（F）'))).toBe(true)

    const withX = shop({
      layout: ['#########', '#..o.oX.#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
      cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }, { id: 'X1', at: [6, 1], mark: 'X', name: '撤離點' }],
    })
    expect(specialMapProblems(withX as never).some((p) => p.includes('不能畫撤離點（X）'))).toBe(true)

    const wide = shop({
      size: [15, 5],
      layout: ['###############', '#.............#', '#.............#', '#N............#', '#######E#######'],
      cells: [{ id: 'N1', at: [1, 3], mark: 'N', post: 'host', name: '櫃台' }, { id: 'E1', at: [7, 4], mark: 'E', name: '門口' }],
    })
    expect(specialMapProblems(wide as never).some((p) => p.includes('寬 5～13、高 4～9'))).toBe(true)
  })

  it('別種地圖的標記寫了空的 post 也報（寫了要是非空字串）', () => {
    const street = structuredClone(STREET) as SpecialMapEntry
    ;(street.sheets[0]!.cells![0] as unknown as Record<string, unknown>).post = ''
    expect(specialMapProblems(street as never).some((p) => p.includes('post'))).toBe(true)
    expect(specialMapProblems(STREET as never)).toEqual([])
  })

  it('內建的通用小房間：facility_default、7×5、室內、E1 在 (3,4)、N1 在 (1,3) 顧店，自己過檢查', () => {
    expect(FACILITY_DEFAULT_MAP).toMatchObject({ id: 'facility_default', kind: 'facility', indoor: true, size: [7, 5] })
    const s = FACILITY_DEFAULT_MAP.sheets[0]!
    expect(FACILITY_DEFAULT_MAP.sheets).toHaveLength(1)
    expect(s.layout).toEqual(['#######', '#.o.o.#', '#.....#', '#N....#', '###E###'])
    expect(s.cells).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'E1', at: [3, 4], mark: 'E' }),
      expect.objectContaining({ id: 'N1', at: [1, 3], mark: 'N', post: 'host' }),
    ]))
    expect(specialMapProblems(FACILITY_DEFAULT_MAP as never)).toEqual([])
  })
})

describe('不變式 2759：找小地圖 facilityRoomDef', () => {
  it('那一間的 map 先、再看種類的；字串、true、false、都沒寫', () => {
    const { k } = game()
    expect(facilityRoomDef(k, 'b_t', 'F1')).toBeNull()
    expect(facilityRoomDef(k, 'b_t', 'F2')).toEqual({ map: FACILITY_DEFAULT_MAP, builtin: true })
    expect(facilityRoomDef(k, 'b_t', 'F3')).toMatchObject({ map: { id: 'map_t_shop', kind: 'facility' }, builtin: false })
    // 那一間寫 false：不往種類找
    expect(facilityRoomDef(k, 'b_t', 'F4')).toBeNull()
    expect(facilityRoomDef(k, 'b_t', 'F5')).toMatchObject({ map: { id: 'map_t_shop' }, builtin: false })
    expect(facilityRoomDef(k, 'b_t', 'F8')).toEqual({ map: FACILITY_DEFAULT_MAP, builtin: true })
  })

  it('指到不是 facility 的圖、查不到的圖、查不到的街區或標記：null', () => {
    const { k } = game()
    expect(facilityRoomDef(k, 'b_t', 'F6')).toBeNull()
    expect(facilityRoomDef(k, 'b_t', 'F7')).toBeNull()
    expect(facilityRoomDef(k, 'b_t', 'F99')).toBeNull()
    expect(facilityRoomDef(k, 'b_nope', 'F1')).toBeNull()
    expect(facilityRoomDef(k, undefined, 'F1')).toBeNull()
  })
})

describe('不變式 2760：店裡轉用途', () => {
  it('站在街上：不在店裡、沒有街上的 ctx、用途是空的', () => {
    const g = game()
    onStreet(g, 'b_t', 'F2')
    expect(inFacilityRoom(g.k, g.state)).toBe(false)
    expect(facilityStreetCtx(g.k, g.state)).toBeNull()
    expect(facilityUsesHere(g.k, g.state)).toEqual([])
  })

  it('在店裡：ctx 是街上那一份實例的那個 F（step 0、last true），用途是街上那一格的；裡面再問一次回 []', () => {
    const g = game()
    const street = onStreet(g, 'b_t', 'F2')
    const room = intoRoom(g, 'b_t', 'F2')
    expect(gridHere(g.k, g.state)!.instance.id).toBe(room)
    expect(inFacilityRoom(g.k, g.state)).toBe(true)
    const ctx = facilityStreetCtx(g.k, g.state)!
    expect(ctx.at).toEqual({ map: street, sheet: 'street', x: 6, y: 1 })
    expect(ctx.map.id).toBe('map_t_street')
    expect(ctx.step).toBe(0)
    expect(ctx.last).toBe(true)
    expect(facilityUsesHere(g.k, g.state)).toEqual([{ id: 'test.use:F2', name: `${street}/F2/0`, block: null }])
  })

  it('純函式：問完狀態不變', () => {
    const g = game()
    onStreet(g, 'b_t', 'F2')
    intoRoom(g, 'b_t', 'F2')
    const before = JSON.stringify(g.state)
    facilityStreetCtx(g.k, g.state)
    facilityUsesHere(g.k, g.state)
    inFacilityRoom(g.k, g.state)
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('站在 facility 的圖上但 location 沒有 facility：不算在店裡', () => {
    const g = game()
    onStreet(g, 'b_t', 'F2')
    intoRoom(g, 'b_t', 'F2')
    g.commit(sys([{ op: 'location', to: { district: 'd_t', block: 'b_t' } }]))
    expect(inFacilityRoom(g.k, g.state)).toBe(false)
    expect(facilityUsesHere(g.k, g.state)).toEqual([])
  })

  it('分層檢查的守門函式名單有 isFacilityMapKind 與 inFacilityRoom', () => {
    expect(GRID_GUARD_FUNCTIONS).toContain('isFacilityMapKind')
    expect(GRID_GUARD_FUNCTIONS).toContain('inFacilityRoom')
  })
})

describe('不變式 2761：路過不被拉進店', () => {
  it('有小地圖、不是終點的 F 先繞開（2 格變 4 格）', () => {
    const g = game()
    onStreet(g, 'b_t', [5, 1])
    expect(g.gridMove([7, 1]).status).toBe('applied')
    expect(g.state.maps.at).toMatchObject({ x: 7, y: 1 })
    expect(lastSummary(g)).toMatch(/^走了 4 格。/)
  })

  it('沒有小地圖的 F 照舊直接走過（2 格）', () => {
    const g = game()
    onStreet(g, 'b_plain', [5, 1])
    g.gridMove([7, 1])
    expect(lastSummary(g)).toMatch(/^走了 2 格。/)
  })

  it('沒有別條路時照原本的路從 F 上過', () => {
    const g = game()
    onStreet(g, 'b_alley', 'E1')
    expect(g.gridMove([5, 1]).status).toBe('applied')
    expect(lastSummary(g)).toMatch(/^走了 5 格。/)
  })

  it('終點就是有小地圖的 F：照走到', () => {
    const g = game()
    onStreet(g, 'b_t', 'E1')
    g.gridMove([6, 1])
    expect(g.state.maps.at).toMatchObject({ x: 6, y: 1 })
    expect(lastSummary(g)).toMatch(/^走了 7 格。/)
  })

  it('一個方向的一步照舊走得上去', () => {
    const g = game()
    onStreet(g, 'b_t', [5, 1])
    expect(g.gridMove('east').status).toBe('applied')
    expect(g.state.maps.at).toMatchObject({ x: 6, y: 1 })
  })
})

// ---- 音樂 ----

const AUDIO_STUB: Feature = {
  id: 'test_audio_places',
  install(k) {
    for (const kind of ['district', 'block', 'facility_type']) k.content.defineKind({ kind, owner: 'test_audio_places', validate: () => [] })
  },
}

function audioKernel(blocks: unknown[]): Kernel {
  const k = makeKernel([AUDIO_STUB])
  k.content.load('district', [{ id: 'neon', name: '霓虹區' }])
  k.content.load('block', blocks as never)
  return k
}

const ctxOf = (o: Partial<MusicContext> = {}): MusicContext => ({
  title: false, activities: [], battle: null, district: 'neon', block: null, facility: null, facility_type: null, facility_bgm: null, home: false,
  segment: 'morning', night: false, district_states: [], ...o,
})

function stateAt(k: Kernel, block: string, facility?: string): GameState {
  const s = makeState({ patch: { time: { day: 3, hour: 9, minute: 0 } } })
  void k
  s.location = { district: 'neon', block, scene: '街上', ...(facility ? { facility } : {}) }
  return s
}

describe('不變式 2762：每一間的曲子 bgm_p_', () => {
  it('第五族：bgm_p_，對象 facility_bgm，音樂、地點', () => {
    expect(AUDIO_SLOT_FAMILIES).toHaveLength(5)
    const f = AUDIO_SLOT_FAMILIES.find((x) => x.prefix === 'bgm_p_')!
    expect(f).toMatchObject({ prefix: 'bgm_p_', kind: 'facility_bgm', channel: 'bgm', group: 'place' })
    expect(f.label).toContain('這一間自己的曲子')
    expect(audioSlotOf('bgm_p_tea_house')).toMatchObject({ channel: 'bgm', group: 'place', family: { prefix: 'bgm_p_', kind: 'facility_bgm', target: 'tea_house' } })
  })

  it('musicFor：住處 → 這一間的曲子 → 種類 → 區', () => {
    const k = audioKernel([])
    expect(musicFor(k, ctxOf({ facility: 'F1', facility_type: 'fixer_shop', facility_bgm: 'tea_house' })).bgm).toEqual(['bgm_p_tea_house', 'bgm_f_fixer_shop', 'bgm_d_neon', 'bgm_day'])
    expect(musicFor(k, ctxOf({ home: true, facility: 'F1', facility_type: 'fixer_shop', facility_bgm: 'tea_house' })).bgm).toEqual(['bgm_home', 'bgm_p_tea_house', 'bgm_f_fixer_shop', 'bgm_d_neon', 'bgm_day'])
    expect(musicFor(k, ctxOf({ facility: 'F1', facility_type: 'fixer_shop' })).bgm).toEqual(['bgm_f_fixer_shop', 'bgm_d_neon', 'bgm_day'])
  })

  it('musicContextOf.facility_bgm：那一間寫的 bgm；不是 id 格式、沒寫、不在設施上是 null', () => {
    const k = audioKernel([{ id: 'b_t', district: 'neon', name: '碼頭', facilities: { F1: { type: 'x', name: '海棠樓', bgm: 'tea_house' }, F2: { type: 'x', name: '壞的', bgm: 'Bad Id' }, F3: { type: 'x', name: '沒寫' } } }])
    expect(musicContextOf(k, stateAt(k, 'b_t', 'F1')).facility_bgm).toBe('tea_house')
    expect(musicContextOf(k, stateAt(k, 'b_t', 'F2')).facility_bgm).toBeNull()
    expect(musicContextOf(k, stateAt(k, 'b_t', 'F3')).facility_bgm).toBeNull()
    expect(musicContextOf(k, stateAt(k, 'b_t')).facility_bgm).toBeNull()
  })

  it('audioManifest：街區寫過的 bgm 各一個槽，照 id 排、名字是第一間寫了它的店名；沒人寫就沒有', () => {
    const k = audioKernel([
      { id: 'b_b', district: 'neon', name: '乙', facilities: { F1: { type: 'x', name: '霓虹酒吧', bgm: 'neon_bar' } } },
      { id: 'b_a', district: 'neon', name: '甲', facilities: { F2: { type: 'x', name: '分店', bgm: 'tea_house' }, F1: { type: 'x', name: '海棠樓', bgm: 'tea_house' } } },
    ])
    const rows = audioManifest(k).slots.filter((s) => s.family === 'bgm_p_').map((s) => [s.id, s.label])
    expect(rows).toEqual([['bgm_p_neon_bar', '在霓虹酒吧（這一間自己的曲子）'], ['bgm_p_tea_house', '在海棠樓（這一間自己的曲子）']])
    const none = audioKernel([{ id: 'b_a', district: 'neon', name: '甲', facilities: { F1: { type: 'x', name: '店' } } }])
    expect(audioManifest(none).slots.filter((s) => s.family === 'bgm_p_')).toEqual([])
  })
})
