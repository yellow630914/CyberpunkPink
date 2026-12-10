// 不變式 2879、2880。
// 驗收測試：dev/work/0cc-move-lag-3.md。走一步卡頓第三輪的查詢部分，「有快取＝沒快取」：
//   (1) 「這張圖上站著誰」算一次傳給每個查詢（PeopleOpt）：gridView、nearbyPeople、counterOf 傳了 people 和不傳的結果逐格一樣
//       （街上、店裡〔有人顧店、店員代班、設施本身〕、M6 測試世界的巷子與咖啡街；白天與下午）；傳進去的 people 查詢不會改到（深凍結照跑）；
//       嚴格模式下傳了別份狀態（站位換了之後）的 people 丟錯；給了就直接用那一份（不重算、不複製）。
//   (2) 超重判斷裡的被動效果只算一次（k.passives.reuse）：每個人的有效屬性與組成、每一個衍生數值、超重、超重的懲罰、被動效果的清單、
//       戰鬥的修正與檢定的修正，和 reuse 換成「直接跑」完全一樣（超重與沒超重、帶 if 的、照軌道縮放的、來源自己又讀衍生數值與超重的〔巢狀〕）；
//       而且超重判斷真的少算了幾次。
// 效能的數字不在這裡斷言（機器相關），在工單的「交回的數字」。內容是測試自帶的最小假資料與 M6 測試世界。

import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { ATTR_IDS, clone, gridHere, gridPeople, peopleIn } from '../../src/core'
import { counterOf, nearbyPeople, npcsFeature } from '../../src/features/npcs'
import { equip, overweight, weightPassives } from '../../src/features/gear'
import { arrive, worldFeature } from '../../src/features/world'
import type { Game } from '../../src/shell/game'
import { M6_SETUPS, makeGame, standOn } from '../../src/testkit'

type Rec = Record<string, any>

const deepFreeze = <T>(v: T): T => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v as Rec)) deepFreeze(x)
  }
  return v
}

// ===================================================================================================================
// 假資料：一條街（三間有小地圖的店、一格的攤子）＋ 店面的小地圖（照 tests/features/0r-3-host.test.ts 縮小）
// ===================================================================================================================

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    if (!k.content.hasKind('path')) k.content.defineKind({ kind: 'path', owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
/** 格子用途：站在「人在的那一間」的 F 上列一項「買東西」（附近的人與顧店的人的用途都看它）。 */
const USES: Feature = {
  id: 'test_uses',
  install(k) {
    k.grid.usesOf('test_uses', (ctx, marker) => (marker.mark === 'F' && ctx.state.location.facility === marker.id ? [{ id: 'test.buy', name: '買東西', block: null }] : []))
  },
}
const SHOP_MAP = {
  id: 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: [9, 6],
  sheets: [{
    id: 'main', name: '店裡', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
    cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }],
  }],
}
const STREET = {
  id: 'm_t_market', kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name: '市場', size: [14, 5], layout: ['##############', '#F....F.....F#', 'E............E', '#F...........#', '##############'],
    cells: [['F1', 1, 1], ['F2', 6, 1], ['F3', 12, 1], ['E1', 0, 2], ['E2', 13, 2], ['F4', 1, 3]].map(([c, x, y]) => ({ id: c, at: [x, y], mark: String(c)[0], name: c })),
  }],
}
const HOME = { district: 'd_hive' }
const npc = (id: string, name: string, haunts: Rec[]): Rec => ({ id, name, kind: 'citizen', age: 30, gender: 'female', guard: 12, wealth: 1, home: HOME, haunts })
const at = (facility?: string, more: Rec = {}): Rec => ({ district: 'd_hive', block: 'b_market', ...(facility ? { facility } : {}), ...more })
const SHOP_WORLD: ContentPack = {
  id: 't0cc',
  content: {
    special_map: [SHOP_MAP, STREET],
    facility_type: [
      { id: 'fac_shop', name: '雜貨店', map: 'map_t_shop', staff: '店員' },
      { id: 'fac_clinic', name: '診所', map: 'map_t_shop', staff: '醫師' },
      { id: 'fac_mark', name: '地標', map: 'map_t_shop', staff: false },
      { id: 'fac_stall', name: '攤販' },
    ],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }],
    block: [{
      id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_t_market', exits: {},
      facilities: { F1: { type: 'fac_shop', name: '阿蓮雜貨', npc: 'npc_lian' }, F2: { type: 'fac_clinic', name: '縫縫診所' }, F3: { type: 'fac_mark', name: '獻花台' }, F4: { type: 'fac_stall', name: '小攤' } },
    }],
    path: [],
    npc: [
      npc('npc_lian', '阿蓮', [at('F1', { time: ['dawn', 'morning', 'noon'] }), at(undefined, { time: ['afternoon', 'prime', 'late'] })]),
      npc('npc_doc', '縫姐', [at('F2', { time: ['morning'], post: 'host' })]),
      npc('npc_guest', '常客', [at('F1')]),
      npc('npc_out', '攤主老王', [at('F4')]),
      npc('npc_walker', '路過的人', [at()]),
      npc('npc_walker2', '路過的人二', [at()]),
    ],
  } as never,
}
const MORNING = { day: 3, hour: 9, minute: 0 }
const AFTERNOON = { day: 3, hour: 16, minute: 0 }
const shopGame = (time: GameState['time']): Game =>
  makeGame({ features: [STUBS, USES, worldFeature, npcsFeature], content: [SHOP_WORLD], seed: 7, patch: { time, money: { cred: 100, cash: 100 } } }).game

// ===================================================================================================================
// (1) PeopleOpt
// ===================================================================================================================

/** 站上這張圖的每一格（最多 limit 格），每一格比一次。 */
function eachCell(g: Game, limit: number, check: (where: string) => void): number {
  const here = gridHere(g.k, g.state)
  if (!here) throw new Error('不在格子圖上')
  const cells: Array<[number, number]> = []
  for (let y = 0; y < here.sheet.h; y++) for (let x = 0; x < here.sheet.w; x++) if (here.sheet.walkable(x, y)) cells.push([x, y])
  let n = 0
  for (const [x, y] of cells.slice(0, limit)) {
    standOn(g, x, y)
    check(`${here.at.map}/${here.at.sheet} ${x},${y}`)
    n++
  }
  return n
}

/** 傳了（深凍結的）people 和不傳，三個查詢的結果一樣。回傳這一格的人數（確認比到的不是空的）。 */
function samePeople(g: Game, where: string): number {
  const people = deepFreeze(gridPeople(g.k, g.state))
  const o = { people }
  expect(g.gridView(o), `gridView ${where}`).toEqual(g.gridView())
  expect(nearbyPeople(g.k, g.state, o), `nearbyPeople ${where}`).toEqual(nearbyPeople(g.k, g.state))
  expect(counterOf(g.k, g.state, o), `counterOf ${where}`).toEqual(counterOf(g.k, g.state))
  return people.length
}

describe('0cc：「這張圖上站著誰」算一次傳給每個查詢（PeopleOpt），結果和各自算一樣', () => {
  it('市場的街上（上午、下午）：每一格', () => {
    for (const time of [MORNING, AFTERNOON]) {
      const g = shopGame(time)
      g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
      let seen = 0
      expect(eachCell(g, 60, (w) => { seen += samePeople(g, w) })).toBeGreaterThan(20)
      expect(seen).toBeGreaterThan(0)
    }
  })

  it('店裡：店主顧店（上午）、店員代班（下午）、具名的醫師、設施本身（地標）；每一格；counterOf 有給人', () => {
    const shops: Array<[string, GameState['time'], [number, number]]> = [['F1', MORNING, [1, 1]], ['F1', AFTERNOON, [1, 1]], ['F2', MORNING, [6, 1]], ['F3', MORNING, [12, 1]]]
    for (const [facility, time, door] of shops) {
      const g = shopGame(time)
      g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
      g.gridMove(door)
      expect(g.state.location.facility, facility).toBe(facility)
      expect(counterOf(g.k, g.state), facility).not.toBeNull()
      expect(eachCell(g, 40, (w) => samePeople(g, `${facility} ${w}`))).toBeGreaterThan(10)
    }
  })

  it('M6 測試世界：巷子（何伯）與咖啡街', () => {
    for (const make of [() => M6_SETUPS.quest_demo().game, () => M6_SETUPS.dress_shift().game]) {
      const g = make()
      expect(eachCell(g, 40, (w) => samePeople(g, w))).toBeGreaterThan(10)
    }
  })

  it('給了就直接用那一份（同一個陣列，不重算）；沒給才算', () => {
    const g = shopGame(MORNING)
    g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
    const people = gridPeople(g.k, g.state)
    expect(peopleIn(g.k, g.state, { people })).toBe(people)
    expect(peopleIn(g.k, g.state)).toEqual(people)
    expect(peopleIn(g.k, g.state)).not.toBe(people)
  })

  it('嚴格模式：傳了別份狀態的 people（站位換了之後還拿舊的）丟錯；不是嚴格模式照用（呼叫的人負責）', () => {
    const g = shopGame(MORNING)
    g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
    standOn(g, 2, 2)
    const stale = gridPeople(g.k, g.state)
    standOn(g, 9, 2)
    expect(gridPeople(g.k, g.state)).not.toEqual(stale)
    const o = { people: stale }
    expect(() => g.gridView(o)).toThrow(/不是這一份狀態的 gridPeople/)
    expect(() => nearbyPeople(g.k, g.state, o)).toThrow(/不是這一份狀態的 gridPeople/)
    const loose = { ...g.k, strict: false } as typeof g.k
    expect(peopleIn(loose, g.state, o)).toBe(stale)
  })
})

// ===================================================================================================================
// (2) k.passives.reuse
// ===================================================================================================================

/**
 * 加幾個被動效果的來源，把 reuse 會碰到的情況都弄出來：
 *   - 無條件的屬性加減、帶 if 的（if 讀有效屬性：算的時候繞回來）、照感載縮放的負重上限；
 *   - 旗標 t0cc.heavy 開著時負重 +40（超重）；
 *   - 一個來源自己讀負重（繞回來）、一個來源自己問超重（巢狀的 reuse）。
 */
function stress(k: Kernel): void {
  k.passives.register('test_0cc', 'perk', (state) => [
    { attr: 'body', amount: 2 },
    { attr: 'reflex', amount: 1, if: [{ kind: 'attr', attr: 'body', min: 10 }] as never },
    { stat: 'carry_cap', per: { track: 'load', every: 2, amount: 1 } },
    ...(state.flags['t0cc.heavy'] ? [{ stat: 'carry_load', amount: 40 }] : []),
    { mod: 'evade', amount: 1, layer: 'meat', if: [{ kind: 'attr', attr: 'body', min: 12 }] as never },
  ])
  k.passives.register('test_0cc_loop', 'condition', (state, actor) => (k.stats.stat(state, actor, 'carry_load') > 30 ? [{ check: { tags: ['stealth'] }, amount: -1 }] : []))
  k.passives.register('test_0cc_nest', 'quirk', (state, actor) => (overweight(k, state, actor) ? [{ mod: 'move_ap', amount: 1, layer: 'meat' }] : []))
}

type Outcome = { ok: true; v: unknown } | { ok: false; error: string }
const run = (f: () => unknown): Outcome => {
  try {
    return { ok: true, v: f() }
  } catch (e) {
    return { ok: false, error: String((e as Error).message) }
  }
}

/** 一個人身上所有會經過被動效果的數字。 */
function sheetOf(k: Kernel, state: GameState, actor: string): Rec {
  const statIds = [...(k.stats as unknown as { stats: Map<string, unknown> }).stats.keys()].sort()
  return {
    attrs: Object.fromEntries(ATTR_IDS.map((a) => [a, run(() => k.stats.effectiveAttr(state, actor, a))])),
    attrParts: Object.fromEntries(ATTR_IDS.map((a) => [a, run(() => k.stats.attrParts(state, actor, a))])),
    stats: Object.fromEntries(statIds.map((id) => [id, run(() => k.stats.stat(state, actor, id))])),
    over: run(() => overweight(k, state, actor)),
    weight: run(() => weightPassives(k, state, actor)),
    of: run(() => k.passives.of(state, actor)),
    evade: run(() => k.passives.modParts(state, actor, 'evade', { layer: 'meat' })),
    move: run(() => k.passives.modParts(state, actor, 'move_ap', { layer: 'meat' })),
    stealth: run(() => k.passives.checkParts(state, actor, { skill: 'stealth', tags: ['stealth'] })),
  }
}

/** reuse 換成「直接跑 fn」時的結果。 */
function withoutReuse<T>(k: Kernel, f: () => T): T {
  const p = k.passives as unknown as { reuse: (s: GameState, a: string, fn: () => unknown) => unknown }
  const orig = p.reuse
  p.reuse = (_s, _a, fn) => fn()
  try {
    return f()
  } finally {
    p.reuse = orig
  }
}

/** M6 咖啡街：主角與喬都穿上衣服（ext.gear 有東西，超重的懲罰才會問）。 */
function dressed(): Game {
  const g = M6_SETUPS.dress_shift().game
  g.commit(equip(g.k, g.state, 'pc', 'u_shirt'))
  return g
}

describe('0cc：超重判斷裡的被動效果只算一次（k.passives.reuse），結果和不用一樣', () => {
  it('每個人、超重與沒超重、有沒有加測試的來源：所有數字逐項一樣', () => {
    for (const extra of [false, true]) {
      for (const heavy of [false, true]) {
        const g = dressed()
        if (extra) stress(g.k)
        if (heavy) g.state.flags['t0cc.heavy'] = true
        for (const a of Object.values(g.state.actors)) a.load = 7
        expect(g.state.actors.pc!.ext.gear).toBeTruthy()
        for (const actor of Object.keys(g.state.actors)) {
          const fast = sheetOf(g.k, g.state, actor)
          const slow = withoutReuse(g.k, () => sheetOf(g.k, g.state, actor))
          expect(fast, `${actor} extra=${extra} heavy=${heavy}`).toEqual(slow)
          if (extra && actor === 'pc') expect((fast.over as { v: boolean }).v).toBe(heavy)
        }
      }
    }
  })

  it('超重時的懲罰照算（迴避、換位、潛行；來源 gear）；結束之後沒有留下任何一層', () => {
    const g = dressed()
    stress(g.k)
    g.state.flags['t0cc.heavy'] = true
    expect(overweight(g.k, g.state, 'pc')).toBe(true)
    expect(weightPassives(g.k, g.state, 'pc').length).toBeGreaterThan(0)
    expect(g.k.passives.of(g.state, 'pc').some((e) => e.source === 'gear')).toBe(true)
    expect((g.k.passives as unknown as { reuses: unknown[] }).reuses).toEqual([])
    // fn 丟錯也會收掉那一層
    expect(() => g.k.passives.reuse(g.state, 'pc', () => { throw new Error('boom') })).toThrow('boom')
    expect((g.k.passives as unknown as { reuses: unknown[] }).reuses).toEqual([])
  })

  it('不同的狀態、不同的人各算各的；回傳的陣列每次是新的（改它不影響下一次）', () => {
    const g = dressed()
    stress(g.k)
    const other = clone(g.state)
    other.flags['t0cc.heavy'] = true
    const p = g.k.passives
    const joe = Object.keys(g.state.actors).find((x) => x !== 'pc')!
    const seen: unknown[][] = []
    p.reuse(g.state, 'pc', () => {
      const a = p.of(g.state, 'pc')
      a.push({ junk: true } as never)
      seen.push(a, p.of(g.state, 'pc'), p.of(other, 'pc'), p.of(g.state, joe))
    })
    expect(seen[1]).not.toContainEqual({ junk: true })
    expect(seen[1]).toEqual(p.of(g.state, 'pc'))
    expect(seen[2]).toEqual(p.of(other, 'pc'))
    expect(seen[2]).not.toEqual(seen[1])
    expect(seen[3]).toEqual(p.of(g.state, joe))
  })

  it('真的少算了：超重判斷一次，被動效果的計算次數比不用 reuse 少', () => {
    const g = dressed()
    stress(g.k)
    const spy = vi.spyOn(g.k.passives as unknown as { compute: (...a: unknown[]) => unknown }, 'compute')
    overweight(g.k, g.state, 'pc')
    const fast = spy.mock.calls.length
    spy.mockClear()
    withoutReuse(g.k, () => overweight(g.k, g.state, 'pc'))
    const slow = spy.mock.calls.length
    spy.mockRestore()
    expect(fast).toBeLessThan(slow)
  })
})
