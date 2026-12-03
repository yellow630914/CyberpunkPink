// M6 第二、三波要核心補的四處小機制（工單 dev/work/M6-core-seams.md；設計 dev/adr/0021 第四節「核心補的」、第十節、W56 與「實作補記：M6-core-seams」）：
// 1. 劇情計數器：counter 變更碰 story: 整筆不收；新變更 story_counter { id, delta, applied, min, max }；讀的函式 storyCounter；
// 2. 地點的比對 placeMatch（純函式）與載入檢查 placeProblems；
// 3. sink.before 可以改量：out.mul（倍率相乘、進位）、out.capAt（上限取最小）；沒有人給時 gainSink 照舊；
// 4. 地圖種類 evergleam（NET_MAP_KINDS）。
// 另外（總指揮補充）：battleProblems 查掛著的機體（hullStateProblems）；戰場（BattleMode）多 narrow。
// 規格：DATA 14.4（at.where）、14.7、14.8（劇情計數器）、第 10 節（pleasure_mult、hit_cap）；CYBERSPACE 8.1「沉溺條怎麼漲」的夾值；COMBAT_SYSTEM 9.4 第 5 項。
// 內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleModeEntry, Change, GameState, PlaceWhere, ReportDraft, SpecialMapEntry } from '../../src'
import {
  ChangeError, ContentRegistry, DEFAULT_MODES, NET_MAP_KINDS, PLACE_WHERES, SINK_RESIST, STORY_COUNTER_ONLY, battleProblems, clone, commitReport, hullStateProblems,
  isNetMapKind, isStoryCounterId, modeOf, placeMatch, placeProblems, registerBattleKinds, specialMapProblems, storyCounter, storyCounterKey, storyCounterProblems,
} from '../../src'
import { makeBattleGame, makeGame, makeState, makeStateKernel, observed, stateHash } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

const draft = (changes: Change[], action = 'test.seams'): ReportDraft => ({
  kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '記一筆。' },
})
const problemsOf = (state: GameState, c: Change): string[] => makeStateKernel().changes.get(c.op)!.validate(state, c)
const sc = (id: string, delta: number, applied: number, min = -6, max = 12): Change => ({ op: 'story_counter', id, delta, applied, min, max })

/** 深層凍結：被比對的函式改到任何一個欄位都會丟錯（模組是嚴格模式）。 */
function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    Object.freeze(v)
    for (const x of Object.values(v as Record<string, unknown>)) deepFreeze(x)
  }
  return v
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('劇情計數器（DATA 14.8 節）：counter 碰不到 story:，只有 story_counter 能改', () => {
  it('{ op: counter, key: story:wall } 整筆不收（同一份報告的其他變更也不套）；sleeps:3 照舊收；story 開頭但不是 story: 的鍵照舊', () => {
    const k = makeStateKernel()
    const s = makeState()
    expect(problemsOf(s, { op: 'counter', key: 'story:wall', delta: 1 })).toEqual([STORY_COUNTER_ONLY])
    expect(STORY_COUNTER_ONLY).toBe('劇情計數器只能用效果 counters 改。')
    const before = stateHash(s)
    expect(() => commitReport(k, s, draft([{ op: 'flag', key: 'x', value: true }, { op: 'counter', key: 'story:wall', delta: 1 }]))).toThrow(ChangeError)
    expect(() => commitReport(k, s, draft([{ op: 'counter', key: 'story:wall', delta: -1 }]))).toThrow(/劇情計數器只能用效果 counters 改。/)
    expect(stateHash(s)).toBe(before)
    commitReport(k, s, draft([{ op: 'counter', key: 'sleeps:3', delta: 1 }, { op: 'counter', key: 'storyline', delta: 2 }]))
    expect(s.counters).toEqual({ 'sleeps:3': 1, storyline: 2 })
  })

  it('story_counter 的格式：applied 比 delta 大、異號、min >= max、delta 是 0、id 不對都不收；已在邊界的 applied: 0 收', () => {
    const s = makeState()
    expect(problemsOf(s, sc('wall', 1, 0))).toEqual([])
    expect(problemsOf(s, sc('wall', -2, -2))).toEqual([])
    expect(problemsOf(s, sc('wall', 1, 2)).join()).toMatch(/applied（2）要和 delta（1）同號或是 0，而且不能比 delta 大/)
    expect(problemsOf(s, sc('wall', 2, -1)).join()).toMatch(/同號/)
    expect(problemsOf(s, sc('wall', -2, 1)).join()).toMatch(/同號/)
    expect(problemsOf(s, sc('wall', 1, 1, 3, 3)).join()).toMatch(/min 小於 max/)
    expect(problemsOf(s, sc('wall', 1, 1, 4, 3)).join()).toMatch(/min 小於 max/)
    expect(problemsOf(s, sc('wall', 1, 1, 0.5, 3)).join()).toMatch(/min、max 要是整數/)
    expect(problemsOf(s, sc('wall', 0, 0)).join()).toMatch(/delta 要是不為 0 的整數/)
    expect(problemsOf(s, sc('wall', 2, 1.5)).join()).toMatch(/applied 要是整數/)
    for (const id of ['Wall', 'story:wall', '', 'wall-1', '牆']) expect(problemsOf(s, sc(id, 1, 1)).join(), id).toMatch(/id 要是小寫英文、數字、底線/)
    expect(['wall', 'org_hive_1', '9'].every(isStoryCounterId)).toBe(true)
    expect(storyCounterProblems({ id: 'wall', delta: 1 })).toEqual(['applied 要是整數', 'min、max 要是整數，而且 min 小於 max'])
  })

  it('套用：story:<id> 加上 applied、夾在 min～max（舊值沒有當 0）；storyCounter 讀它（沒有是 0）；沒有給玩家看的摘要；紀錄原樣', () => {
    const k = makeStateKernel()
    const s = makeState()
    expect(storyCounter(s, 'wall')).toBe(0)
    const r = commitReport(k, s, draft([sc('wall', 2, 2)]))
    expect(s.counters[storyCounterKey('wall')]).toBe(2)
    expect(storyCounter(s, 'wall')).toBe(2)
    expect(r.changes).toEqual([sc('wall', 2, 2)])
    expect(k.changes.describe(s, [sc('wall', 2, 2)])).toEqual([])
    // 再夾一次是保險：applied 算錯（夾值之前的量）也停在邊界
    s.counters['story:wall'] = 11
    commitReport(k, s, draft([sc('wall', 2, 2)]))
    expect(storyCounter(s, 'wall')).toBe(12)
    commitReport(k, s, draft([sc('wall', 2, 0)]))
    expect(storyCounter(s, 'wall')).toBe(12)
    commitReport(k, s, draft([sc('truth', -2, -2, 0, 6)]))
    expect(storyCounter(s, 'truth')).toBe(0)
    expect(s.counters).toEqual({ 'story:wall': 12, 'story:truth': 0 })
  })

  it('任何一串合格的 story_counter 之後，值都在 min～max（不變式）', () => {
    const k = makeStateKernel()
    const s = makeState()
    let seed = 7
    const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed }
    for (let i = 0; i < 300; i++) {
      const delta = (next() % 5) - 2 || 1
      const applied = delta > 0 ? next() % (delta + 1) : -(next() % (-delta + 1))
      commitReport(k, s, draft([sc('hizakura', delta, applied, -3, 3)]))
      const v = storyCounter(s, 'hizakura')
      expect(v).toBeGreaterThanOrEqual(-3)
      expect(v).toBeLessThanOrEqual(3)
    }
  })

  it('回退之後回到原值（一般的存檔回退）', () => {
    const { game } = makeGame()
    game.commit(draft([sc('wall', 1, 1)]), '推一下')
    const h1 = stateHash(game.state)
    game.commit(draft([sc('wall', 2, 2)]), '再推')
    expect(storyCounter(game.state, 'wall')).toBe(3)
    expect(game.undoSteps(1)).toBe(true)
    expect(storyCounter(game.state, 'wall')).toBe(1)
    expect(stateHash(game.state)).toBe(h1)
    expect(game.undoSteps(1)).toBe(true)
    expect(storyCounter(game.state, 'wall')).toBe(0)
    expect(game.state.counters['story:wall']).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------

describe('地點的比對 placeMatch（DATA 14.4 的 at.where）：只讀狀態', () => {
  const at = (location: GameState['location']): GameState => { const s = makeState(); s.location = location; return s }
  const cases: Array<[string, PlaceWhere, GameState['location'], GameState['location']]> = [
    ['block', { where: 'block', block: 'tw_market' }, { district: 'tw_hive', block: 'tw_market' }, { district: 'tw_hive', block: 'tw_tower' }],
    ['block＋facility', { where: 'block', block: 'tw_market', facility: 'F1' }, { district: 'tw_hive', block: 'tw_market', facility: 'F1' }, { district: 'tw_hive', block: 'tw_market', facility: 'F2' }],
    ['bridge', { where: 'bridge', bridge: 'tw_gate' }, { district: 'tw_hive', block: 'tw_gate' }, { district: 'tw_hive', block: 'tw_market' }],
    ['net', { where: 'net', net: 'net_street_1' }, { district: 'net_main', block: 'net_street_1' }, { district: 'tw_hive', block: 'tw_tower', subnet: { id: 'net_street_1', layer: 1 } }],
  ]
  for (const [name, where, yes, no] of cases) {
    it(`${name}：站在那裡成立、別的地方不成立`, () => {
      expect(placeMatch(at(yes), where)).toBe(true)
      expect(placeMatch(at(no), where)).toBe(false)
    })
  }

  it('block 寫了 facility、人在街區上但不在設施上：不成立；沒寫 facility 時在哪一間設施上都成立', () => {
    expect(placeMatch(at({ block: 'tw_market' }), { where: 'block', block: 'tw_market', facility: 'F1' })).toBe(false)
    expect(placeMatch(at({ block: 'tw_market', facility: 'F3' }), { where: 'block', block: 'tw_market' })).toBe(true)
  })

  it('site、area 不看 location（看地圖實例的 place，M6-sites-core：不在格子地圖上就不成立）、npc（核心不認）一律 false，就算 location 的欄位看起來對得上；格式不對的也是 false、不丟錯', () => {
    const s = at({ district: 'hive', block: 'hive_tower9', facility: 'hive_tower9', scene: 'hive_tower9', subnet: { id: 'hive_tower9', layer: 1 } })
    expect(placeMatch(s, { where: 'site', site: 'hive_tower9' })).toBe(false)
    expect(placeMatch(s, { where: 'site', site: 'hive_tower9', floor: 1 })).toBe(false)
    expect(placeMatch(s, { where: 'area', area: 'hive_tower9' })).toBe(false)
    expect(placeMatch(s, { where: 'npc', npc: 'hive_tower9' })).toBe(false)
    for (const bad of [null, 'block', {}, { where: 'block' }, { where: 'room', block: 'hive_tower9' }, { where: 'block', block: 3 }, { where: 'block', block: 'hive_tower9', facility: 9 }]) {
      expect(placeMatch(s, bad as unknown as PlaceWhere), JSON.stringify(bad)).toBe(false)
    }
  })

  it('純函式：呼叫前後狀態逐位元組相同（深層凍結的狀態也不丟錯）', () => {
    const s = at({ district: 'tw_hive', block: 'tw_market', facility: 'F1' })
    s.maps.at = { map: 'm1', sheet: 'a', x: 1, y: 1 }
    const before = stateHash(s)
    const json = JSON.stringify(s)
    deepFreeze(s)
    const all: PlaceWhere[] = [...cases.map((c) => c[1]), { where: 'site', site: 'x', floor: 2 }, { where: 'area', area: 'x' }, { where: 'npc', npc: 'x' }]
    for (const w of all) placeMatch(s, w)
    expect(stateHash(s)).toBe(before)
    expect(JSON.stringify(s)).toBe(json)
  })
})

describe('placeProblems：格式與 id 查不查得到（任務線的載入檢查用）', () => {
  const content = (): ContentRegistry => {
    const c = new ContentRegistry()
    c.defineKind({ kind: 'block', owner: 'test', validate: () => [] })
    c.defineKind({ kind: 'npc', owner: 'test', validate: () => [] })
    c.load('block', [
      { id: 'tw_market', kind: 'block', facilities: { F1: { type: 'fac_shop', name: '店' } } },
      { id: 'tw_gate', kind: 'bridge', facilities: {} },
      { id: 'net_street_1', kind: 'block', facilities: {} },
    ])
    c.load('npc', [{ id: 'npc_a' }])
    return c
  }

  it('查得到的都合格', () => {
    const c = content()
    for (const w of [
      { where: 'block', block: 'tw_market' }, { where: 'block', block: 'tw_market', facility: 'F1' }, { where: 'block', block: 'tw_gate' },
      { where: 'bridge', bridge: 'tw_gate' }, { where: 'net', net: 'net_street_1' }, { where: 'npc', npc: 'npc_a' },
    ]) expect(placeProblems(c, w), JSON.stringify(w)).toEqual([])
  })

  it('查不到的 id 抓得到：街區、設施、橋接區（不是 bridge 的街區也算錯）、網內的固定區、NPC', () => {
    const c = content()
    expect(placeProblems(c, { where: 'block', block: 'nope' })).toEqual(['查不到街區 nope'])
    expect(placeProblems(c, { where: 'block', block: 'tw_market', facility: 'F9' })).toEqual(['街區 tw_market 沒有設施 F9'])
    expect(placeProblems(c, { where: 'bridge', bridge: 'nope' })).toEqual(['查不到橋接區 nope'])
    expect(placeProblems(c, { where: 'bridge', bridge: 'tw_market' })).toEqual(['tw_market 不是橋接區（街區的 kind 是 block）'])
    expect(placeProblems(c, { where: 'net', net: 'nope' }).join()).toMatch(/查不到內海的固定區 nope/)
    expect(placeProblems(c, { where: 'npc', npc: 'nope' })).toEqual(['查不到 NPC nope'])
  })

  it('site、area（M6-sites-core 起查得到就收）：內容種類沒有人定義是一條；查得到的沒有問題、查不到的一條（樓層的細節在 sites-core-m6）', () => {
    const c = content()
    expect(placeProblems(c, { where: 'site', site: 'hive_tower9', floor: 2 })).toEqual(['還沒有要地的內容種類（site），查不到 hive_tower9（要地還沒有實作或沒有裝）'])
    expect(placeProblems(c, { where: 'area', area: 'garbage_chute' })).toEqual(['還沒有任務區域的內容種類（area），查不到 garbage_chute（任務區域還沒有實作或沒有裝）'])
    c.defineKind({ kind: 'site', owner: 'test', validate: () => [] })
    c.load('site', [{ id: 'hive_tower9' }])
    expect(placeProblems(c, { where: 'site', site: 'hive_tower9' })).toEqual([])
    expect(placeProblems(c, { where: 'site', site: 'nope' })).toEqual(['查不到要地 nope'])
  })

  it('格式：不是物件、where 不是六種之一、沒有 id、多寫的鍵、facility 空字串、floor 不是 1 以上的整數；內容種類沒有人定義', () => {
    const c = content()
    expect(placeProblems(c, 'tw_market')).toEqual(['地點要是 { where, ... }（DATA 14.4 節）'])
    expect(placeProblems(c, { where: 'room', room: 'x' }).join()).toMatch(/where 要是 block、bridge、site、area、net、npc 其中一種/)
    expect(placeProblems(c, { where: 'block' })).toEqual(['要有 block（id）'])
    expect(placeProblems(c, { where: 'bridge', bridge: 'tw_gate', facility: 'F1' })).toEqual(['where 是 bridge 的地點不收 facility（只收 bridge）'])
    expect(placeProblems(c, { where: 'block', block: 'tw_market', facility: '' })).toEqual(['facility 要是設施的 id（街區 facilities 的鍵）'])
    // floor 也收樓層的 id（字串）與陣列（W93；M6-sites-core）：格式壞的仍是一條
    for (const floor of [0, -1, 1.5, '', [], [0], null]) expect(placeProblems(c, { where: 'site', site: 'x', floor }), JSON.stringify(floor)).toEqual(['floor 要是 1 以上的整數（第幾層）、樓層的 id（圖的 id），或它們的陣列'])
    expect(placeProblems(new ContentRegistry(), { where: 'block', block: 'tw_market' })).toEqual(['還沒有街區的內容種類（block），查不到 tw_market'])
    expect(placeProblems(new ContentRegistry(), { where: 'npc', npc: 'npc_a' }).join()).toMatch(/還沒有 NPC 的內容種類（npc）/)
    expect([...PLACE_WHERES]).toEqual(['block', 'bridge', 'site', 'area', 'net', 'npc'])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------

describe('sink.before 可以改量（W56）：倍率相乘、進位，上限取最小；block 最優先；沒有人給照舊', () => {
  /** 兩個處理函式：一個乘 1.5、一個上限 6（DATA 第 10 節永晝園的 pleasure_mult、hit_cap）；block 由外面的開關決定。 */
  const evergleam = (flags: { block?: boolean } = {}) => arena(duel([one()], [foe()]), undefined, (k) => {
    k.battle.on('sink.before', 'mult', ({ out }) => out.mul(1.5))
    k.battle.on('sink.before', 'cap', ({ out }) => out.capAt(6))
    k.battle.on('sink.before', 'block', ({ out }) => { if (flags.block) out.block = true })
  })

  it('快感傷害的 +1 變 2（1 × 1.5 進位）；一次 +5 乘完是 8、夾成 6；回傳實際加的', () => {
    const a = evergleam()
    const run = a.run()
    run.damage(a.foe(1), 10, 'pleasure', a.ally(1))
    expect(a.foe(1).sink).toBe(2)
    expect(run.gainSink(a.foe(1), 5)).toBe(6)
    expect(a.foe(1).sink).toBe(8)
  })

  it('block 時 0（不論倍率）', () => {
    const a = evergleam({ block: true })
    const run = a.run()
    expect(run.gainSink(a.foe(1), 5)).toBe(0)
    run.damage(a.foe(1), 10, 'pleasure', a.ally(1))
    expect(a.foe(1).sink).toBe(0)
  })

  it('多個處理函式：倍率相乘、上限取最小，和註冊的順序無關；處理函式看得到到目前為止的合計；amount 是改量之前的', () => {
    const seen: Array<{ amount: number; mult?: number; cap?: number }> = []
    const build = (order: 'ab' | 'ba') => arena(duel([one()], [foe()]), undefined, (k) => {
      const a = () => k.battle.on('sink.before', 'a', ({ out }) => { out.mul(1.5); out.capAt(9) })
      const b = () => k.battle.on('sink.before', 'b', ({ out }) => { out.mul(2); out.capAt(4) })
      if (order === 'ab') { a(); b() } else { b(); a() }
      k.battle.on('sink.before', 'spy', ({ amount, out }) => { seen.push({ amount, ...(out.mult !== undefined ? { mult: out.mult } : {}), ...(out.cap !== undefined ? { cap: out.cap } : {}) }) })
    })
    for (const order of ['ab', 'ba'] as const) {
      const x = build(order)
      expect(x.run().gainSink(x.foe(1), 1), order).toBe(3) // 1 × 3 = 3，上限 4
      expect(x.run().gainSink(x.foe(1), 2), order).toBe(4) // 2 × 3 = 6，夾成 4
    }
    expect(seen).toEqual([{ amount: 1, mult: 3, cap: 4 }, { amount: 2, mult: 3, cap: 4 }, { amount: 1, mult: 3, cap: 4 }, { amount: 2, mult: 3, cap: 4 }])
  })

  it('沒有人給倍率與上限：和以前一樣（只看、不改的處理函式也一樣；out.mult、out.cap 是 undefined）', () => {
    const seen: unknown[] = []
    const a = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'spy', ({ out }) => { seen.push([out.mult, out.cap, out.block]) }))
    const b = arena(duel([one()], [foe()]))
    for (const x of [a, b]) {
      const run = x.run()
      expect(run.gainSink(x.foe(1), 3)).toBe(3)
      expect(run.gainSink(x.foe(1), 7)).toBe(7)
      run.damage(x.foe(1), 10, 'pleasure', x.ally(1))
      expect(x.foe(1).sink).toBe(11)
    }
    expect(seen).toEqual([[undefined, undefined, undefined], [undefined, undefined, undefined], [undefined, undefined, undefined]])
  })

  it('sink_resist 先算（3 → 2），再乘（2 × 1.5 = 3）；倍率 0 或上限 0 是不加；浮點誤差不多進一位（10 × 1.1 = 11）', () => {
    const a = evergleam()
    a.foe(1).tags.push(SINK_RESIST)
    expect(a.run().gainSink(a.foe(1), 3)).toBe(3)
    const zero = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'z', ({ out, amount }) => (amount === 1 ? out.mul(0) : out.capAt(0))))
    expect(zero.run().gainSink(zero.foe(1), 1)).toBe(0)
    expect(zero.run().gainSink(zero.foe(1), 4)).toBe(0)
    expect(zero.foe(1).sink).toBe(0)
    const fp = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'fp', ({ out }) => out.mul(1.1)))
    expect(fp.run().gainSink(fp.foe(1), 10)).toBe(11)
  })

  it('mul 只收 0 以上的有限數字、capAt 只收 0 以上的整數：別的丟錯', () => {
    for (const bad of [-1, Number.NaN, Infinity, '2']) {
      const x = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'bad', ({ out }) => out.mul(bad as number)))
      expect(() => x.run().gainSink(x.foe(1), 1), String(bad)).toThrow(/out\.mul 要給 0 以上的數字/)
    }
    for (const bad of [-1, 1.5, Infinity]) {
      const x = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'bad', ({ out }) => out.capAt(bad)))
      expect(() => x.run().gainSink(x.foe(1), 1), String(bad)).toThrow(/out\.capAt 要給 0 以上的整數/)
    }
    // mult、cap 是唯讀的合計：繞過型別直接指定也丟錯（不會蓋掉別人乘上去的）
    for (const key of ['mult', 'cap'] as const) {
      const x = arena(duel([one()], [foe()]), undefined, (k) => k.battle.on('sink.before', 'assign', ({ out }) => { (out as unknown as Record<string, number>)[key] = 2 }))
      expect(() => x.run().gainSink(x.foe(1), 1), key).toThrow(TypeError)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------

describe('地圖種類 evergleam（永晝園）是網內的地圖；reef 沒有地圖', () => {
  it('isNetMapKind(evergleam) 是 true；沒有遭遇點的永晝園地圖合格；reef 不是', () => {
    expect(isNetMapKind('evergleam')).toBe(true)
    expect(NET_MAP_KINDS).toContain('evergleam')
    expect(isNetMapKind('reef')).toBe(false)
    const map: SpecialMapEntry = { id: 'x_garden', kind: 'evergleam', size: [3, 3], sheets: [{ id: 'a', name: 'A', size: [3, 3], layout: ['###', '#E#', '###'], cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }] }] }
    expect(specialMapProblems(map as unknown as Record<string, unknown>)).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------

describe('battleProblems 查掛著的機體（總指揮補充；hullStateProblems）', () => {
  it('開打就掛上機體的一場（hull_duel）：戰鬥狀態合格（saved 的形狀、耐久都對）；提交整場沒有不變式違規', async () => {
    const { game } = makeBattleGame({ battle: 'hull_duel' })
    const pilot = Object.values(game.battle!.units).find((u) => u.hull)!
    expect(pilot.hull!.saved).toBeDefined()
    expect(battleProblems(game.battle)).toEqual([])
    const { violations } = await observed(game, () => { game.battleNext({ anyone: true }) })
    expect(violations).toEqual([])
  })

  it('存著的機體：耐久可以是 0；耐久超過上限、回灌超出 0～1、stalled 不是布林、off 不是字串陣列、saved 形狀不對都抓得到（訊息寫出是哪個單位）', () => {
    const { game } = makeBattleGame({ battle: 'hull_duel' })
    const base = clone(game.battle!)
    const id = Object.values(base.units).find((u) => u.hull)!.id
    const withHull = (patch: Record<string, unknown>) => {
      const b = clone(base)
      Object.assign(b.units[id]!.hull!, patch)
      return battleProblems(b)
    }
    expect(withHull({ hp: { now: 0, max: 10 } })).toEqual([])
    expect(withHull({ stalled: true, open: true, off: ['w1'] })).toEqual([])
    expect(withHull({ hp: { now: 11, max: 10 } }).join()).toMatch(new RegExp(`units\\.${id}：機體（hull）耐久要是`))
    expect(withHull({ backlash: 1.5 }).join()).toMatch(/backlash/)
    expect(withHull({ stalled: 'yes' }).join()).toMatch(/stalled 要是布林值/)
    expect(withHull({ off: [1] }).join()).toMatch(/off 要是武器 id 的陣列/)
    expect(withHull({ saved: { weapons: 'x', wield: 0 } }).join()).toMatch(/saved 要是/)
    expect(withHull({ saved: { weapons: [], wield: -1 } }).join()).toMatch(/saved 要是/)
    expect(hullStateProblems('x')).toEqual(['要是一個物件'])
  })
})

describe('戰場（BattleMode）多 narrow：窄的戰場機甲進不來（總指揮補充；mech 讀）', () => {
  const entry = (o: Partial<BattleModeEntry> = {}): BattleModeEntry => ({
    id: 'meat', name: '現實', layer: 'meat', tracks: ['hp', 'load'], overload: 'lose_turn', afterglow: { roll: -1, load_dealt_pct: 10 },
    cover_names: ['暴露', '半掩體', '掩體'], cover_word: '遮蔽', ...o,
  })
  const content = (e: Record<string, unknown>) => {
    const c = new ContentRegistry()
    registerBattleKinds(c)
    c.load('battle_mode', [e])
    return c
  }

  it('資料寫 narrow: true 的戰場 modeOf 帶 narrow；沒寫的沒有；核心的兩個預設都不窄；narrow 不是布林值不收', () => {
    expect(modeOf(content(entry({ id: 'alley', narrow: true })), 'alley')!.narrow).toBe(true)
    expect(modeOf(content(entry({ id: 'alley', narrow: false })), 'alley')!.narrow).toBeUndefined()
    expect(modeOf(content(entry()), 'meat')!.narrow).toBeUndefined()
    expect(DEFAULT_MODES.meat!.narrow).toBeUndefined()
    expect(DEFAULT_MODES.net!.narrow).toBeUndefined()
    expect(() => content(entry({ id: 'alley', narrow: 'yes' as unknown as boolean }))).toThrow(/narrow 要是 true 或 false/)
  })
})
