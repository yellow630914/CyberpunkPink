// 驗收測試：dev/work/M6-deep-seas.md（cpp-feature）。features/deep 的八種地形：繫線、呼名、溫水、無聲、塑形、花粉、換裝、鏡面。
// 規格：CYBERSPACE 8.6 節「海域」表的地形欄；dev/adr/0021 W66、W90（SKIN 店）。
// 內容是測試自帶的最小假資料（和 M6-deep.test.ts 同一組）：只有 sea_1 帶要測的地形、其餘海域沒有地形（離開海域＝跟著海流去沒有地形的那一邊）。
// 替身：colony、SKIN 店（at_facility 與 facility_type）；netrun、enemies、dive、character 是真的。
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin } from '../../src'
import { ActionBlocked, BattleRun, ContentError, clone, gridHere, rollCheck, sightOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { descend, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import {
  DEEP_ACTIONS, DEEP_DEFAULT_TERRAIN, DEEP_EXT, DEEP_TERRAIN_ACTIONS, DEEP_TERRAIN_KEYS, DEFAULT_DEEP, calledOf, changeBackBlock, changeBackDraft, choiceDraft, costumeOf, deepFeature, deepRuleProblems,
  deepRules, deepSeaProblems, deepTerrainKeys, deepTerrainRuleProblems, deepView, mirrorOf, mirrorRoll, readDeep, resetShapeBlock, resetShapeDraft, terrainDc, terrainOf, tetherOf,
} from '../../src/features/deep'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'perform'].map((id) => ({
  id, name: id, attr: id === 'composure' ? 'resolve' : id === 'perform' ? 'charm' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。`,
}))
const lace = (id: string, rank: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'none', rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

const ITEMS = [
  ['it_aug', '牆外的構裝'], ['it_dream', '夢的樣本'], ['it_skin', '牆外的 SKIN'], ['it_imprint', '一段印記'],
  ['it_cable', '繫線'], ['it_echo', '回聲'], ['it_warm', '溫度'], ['it_hush', '無聲'], ['it_coral', '活珊瑚'], ['it_seed', '種子'], ['it_robe', '千衣'], ['it_glass', '鏡片'],
].map(([id, name]) => ({ id, name, desc: `${name}。`, category: 'misc', size: 1, legal: 'free', grade: 4 }))

/** 八個海域（兩個一軸）：每個一隻生物、一件特有的沉積、一個習慣。 */
const SEA_ROWS: Array<[string, string, string]> = [
  ['sea_1', 'relation', 'it_cable'], ['sea_2', 'relation', 'it_echo'], ['sea_3', 'sense', 'it_warm'], ['sea_4', 'sense', 'it_hush'],
  ['sea_5', 'body', 'it_coral'], ['sea_6', 'body', 'it_seed'], ['sea_7', 'look', 'it_robe'], ['sea_8', 'look', 'it_glass'],
]
const seaEntry = ([id, axis, item]: [string, string, string], n: number): Rec => ({
  id, name: `海域${n}`, axis, terrain: {}, sediment: [item], habit: `h_${n}`, creatures: [`en_c${n}`],
})
const SEAS = SEA_ROWS.map((r, i) => seaEntry(r, i + 1))

const ENEMIES: Rec[] = [
  ...Array.from({ length: 8 }, (_, i) => lace(`en_c${i + 1}`, 'minion')),
  lace('en_whale', 'boss'), lace('en_vortex', 'boss'), lace('en_dream', 'minion'), lace('en_deep_reflection', 'minion'),
]

const LAYER_ONE_FOE = { foe: [1, 1], patrol: [0, 0], archive: [1, 1], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }

/** 規則表（deep_rule，id: default）：預設加上測試要的鍵。 */
const rule = (o: Rec = {}): ContentPack => ({
  id: `deep_rule_${JSON.stringify(o).length}`,
  content: {
    deep_rule: [{
      id: 'default', fragment_share: 0, bosses: { whale: ['en_whale'], vortex: ['en_vortex'] }, dream_foe: 'en_dream',
      sediment: [{ sea: true }, { sea: true }, { items: ['it_aug'] }, { items: ['it_dream'] }, { items: ['it_skin'] }, { items: ['it_imprint'] }],
      region: { size: [9, 7], carve: [16, 22], layer: LAYER_ONE_FOE },
      ...o,
    }],
  } as unknown as ContentPack['content'],
})

const BASE_PACK: ContentPack = {
  id: 'deep_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'none', name: '無', short: '無', class: 'corp' }],
    enemy: ENEMIES,
    item: ITEMS,
    deep_sea: SEAS,
  } as unknown as ContentPack['content'],
}

const STUB_ID = 'deep_test_stubs'
const STUBS: Feature = {
  id: STUB_ID,
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: STUB_ID, name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
  },
}
/** 戰鬥裡的假動作：沉溺一點一點加（PLAN.sink 依序餵給 run.gainSink，結果記在 PLAN.got）。 */
const PLAN: { sink: number[]; got: number[] } = { sink: [], got: [] }
const COMBAT: Feature = {
  id: 'deep_test_combat',
  install(k) {
    k.battle.loadout('deep_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
    k.battle.action({
      id: 'test.net.sink', owner: 'deep_test_combat', name: '加沉溺', desc: '加沉溺', group: 'system', icon: 'flee', modes: ['net'], target: 'none', order: 9, cost: () => ({ ap: 0 }),
      run: ((run: { gainSink(u: unknown, n: number): number }, u: { actor?: string }) => {
        if (u.actor !== 'pc') return
        const n = PLAN.sink.shift()
        if (n !== undefined) PLAN.got.push(run.gainSink(u, n))
      }) as never,
    } as never)
  },
}

const ORIGIN: Origin = { by: 'wreck', ref: 'wall' }
const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, deepFeature, TEST_NET_COMBAT, STUBS, COMBAT]

interface Opts {
  seed?: number
  party?: number
  pc?: Rec
  content?: ContentPack[]
  features?: Feature[]
  dive?: boolean
  patch?: Rec
}
type G = ReturnType<typeof makeGame>['game']

function setup(o: Opts = {}) {
  const pc = { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3, composure: 3 }, ext: { testdeck: 1 }, ...(o.pc ?? {}) }
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: { testdeck: 1 } }))
  const made = makeGame({ seed: o.seed ?? 5, features: o.features ?? FEATURES, content: [BASE_PACK, rule(), ...(o.content ?? [])], pc: pc as never, actors, ...(o.patch ? { patch: o.patch as never } : {}) })
  if (o.dive) commit(made.game, [{ op: 'ext', key: 'dive', value: { since: 0, body: { location: { district: 'd1', block: 'b_street' } }, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } }])
  return made
}

const commit = (g: G, changes: Change[], action = 'deep.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const d = (g: G) => readDeep(g.state)
const run = (g: G) => readRun(g.state)!
const here = (g: G) => gridHere(g.k, g.state)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const go = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink

/** 開一趟（過牆交接的格式）。 */
const start = (g: G) => g.launch('deep', { from: 'wall' }, ORIGIN)
/** 這一層還沒處理掉的遭遇節點（處理掉的標記還在版面上，netrun 記 done）。 */
const liveFoes = (g: G) => marks(g, 'f').filter((m) => !(g.state.maps.instances[run(g).map]!.ext!.net as { foes: Record<string, Record<string, { done?: boolean }>> }).foes[g.state.maps.at!.sheet]?.[m.id]?.done)

/** 開打：站到那一層的遭遇節點旁邊、開戰。 */
function startFight(g: G): void {
  const foe = liveFoes(g)[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}
const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
/** 打贏這一層守閘門的那一場。 */
async function winFoe(g: G): Promise<void> {
  startFight(g)
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
}
/** 打贏、走到閘門、往下一層（最後一層是通過出口）。 */
async function clearLayer(g: G, last = false): Promise<void> {
  await winFoe(g)
  for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
  g.commit(last ? useNode(g.k, g.state, 'pass') : descend(g.k, g.state))
}
/** 走完一個海域（兩層、首領）：之後是海流，等著三選一。 */
async function finishSea(g: G): Promise<void> {
  await clearLayer(g)
  await clearLayer(g, true)
}
// ===================================================================================================================
// 地形用的小工具
// ===================================================================================================================

let packN = 0
/** sea_1 帶這些地形（其餘七個海域沒有地形：「離開海域」＝去到一個沒有地形的海域）。 */
const terr = (keys: readonly string[]): ContentPack => ({
  id: `deep_terr_${keys.join('_') || 'none'}`,
  content: { deep_sea: [{ ...SEAS[0], terrain: Object.fromEntries(keys.map((x) => [x, true])) }] } as unknown as ContentPack['content'],
})
/** 規則表的 terrain 數字與其他鍵（蓋在 BASE 的規則表上）。 */
const tune = (terrain: Rec = {}, more: Rec = {}): ContentPack => ({ ...rule({ ...(Object.keys(terrain).length ? { terrain } : {}), ...more }), id: `deep_tune_${++packN}` })
const LAYERS_2FOES = { region: { size: [9, 7], carve: [16, 22], layer: { ...LAYER_ONE_FOE, foe: [2, 2] } } }

/** 開一趟，而且（用種子掃）落在 sea_1；ok 再挑一次（要骰面對的時候用；回傳的是通過 ok 的那一局）。 */
function into1(keys: readonly string[], o: Opts = {}, ok: (g: G) => boolean = () => true): G {
  for (let seed = o.seed ?? 1; seed < (o.seed ?? 1) + 400; seed++) {
    const { game: g } = setup({ ...o, seed, content: [terr(keys), ...(o.content ?? [])] })
    start(g)
    if (d(g).run!.sea !== 'sea_1') continue
    if (ok(g)) return g
  }
  throw new Error(`掃了 400 個種子沒有找到 sea_1 且符合條件的：${keys.join('、')}`)
}

/** 離開海域：換到沒有地形的 sea_2（和跟著海流的報告同一個效果：run.sea 變了）。 */
function leave(g: G, to = 'sea_2'): void {
  const dr = d(g).run!
  commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), run: { ...dr, sea: to } } }])
}
/** 直接改 run 的欄位（只換這一份狀態，不經過 netrun）。 */
function patchRun(g: G, fields: Rec): void {
  commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), run: { ...d(g).run!, ...fields } } }])
}

const ally = (g: G, id: string) => Object.values(g.state.battle!.units).find((u) => u.side === 'ally' && u.actor === id)!
const foes = (g: G) => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
const clonedRun = (g: G): BattleRun => new BattleRun(g.k, g.state, clone(g.state.battle!))
/** 在複本上排站位（allies：角色 id → 格；敵人從第 1 格起）。 */
function arrange(r: BattleRun, slots: Record<string, number>, foeSlot = 1): void {
  for (const u of Object.values(r.battle.units)) {
    if (u.side === 'ally' && u.actor !== undefined && slots[u.actor] !== undefined) u.slot = slots[u.actor]!
    if (u.side === 'foe') u.slot = foeSlot
  }
}
/** 這一局到現在所有報告的每一拍（開場的拍子在開戰那份報告裡）。 */
const beatsOf = (g: G) => g.state.reports.flatMap((r) => r.timeline)
const labels = (parts: Array<{ label: string; value: number }>): string[] => parts.map((p) => p.label)

// ===================================================================================================================
// 一、格式
// ===================================================================================================================

describe('地形的格式：deep_sea.terrain 是封閉的八個鍵、deep_rule.terrain 是八種的數字', () => {
  it('八個鍵：繫線、呼名、溫水、無聲、塑形、花粉、換裝、鏡面；預設的數字照 W66 與工單', () => {
    expect(DEEP_TERRAIN_KEYS).toEqual(['tether', 'call', 'warm', 'silent', 'shape', 'pollen', 'wardrobe', 'mirror'])
    expect(deepRuleProblems(DEFAULT_DEEP as never)).toEqual([])
    expect(DEEP_DEFAULT_TERRAIN).toMatchObject({
      tether_hit: 1, warm_load: 2, warm_cooling_pct: 50, silent_sight: 1, silent_far: 3, silent_hit: 2, silent_exit_load: 10,
      shape_limit: 3, shape_sink: 2, wardrobe_value: 4, wardrobe_check: 2, wardrobe_sink: 1, mirror_share: 0.5, mirror_roll: 2,
    })
    expect(deepTerrainKeys({ terrain: { warm: true, silent: true, tether: false, nope: true } })).toEqual(['warm', 'silent'])
    expect(deepTerrainKeys({})).toEqual([])
  })

  it('格式錯誤：海域的 terrain 不認得的鍵、值不是 true；規則表的數字超出範圍、列表空、不認得的鍵', () => {
    expect(deepSeaProblems({ name: '甲', axis: 'body', terrain: { nope: true } })[0]).toMatch(/terrain\.nope/)
    expect(deepSeaProblems({ name: '甲', axis: 'body', terrain: { warm: false } })[0]).toMatch(/terrain\.warm 要是 true/)
    expect(deepSeaProblems({ name: '甲', axis: 'body', terrain: 'warm' })[0]).toMatch(/terrain 要是一個物件/)
    expect(deepSeaProblems({ name: '甲', axis: 'body', terrain: { warm: true, mirror: true } })).toEqual([])
    expect(deepTerrainRuleProblems({ warm_load: -1 })[0]).toMatch(/warm_load/)
    expect(deepTerrainRuleProblems({ silent_far: 5 })[0]).toMatch(/silent_far/)
    expect(deepTerrainRuleProblems({ shape_marks: [] })[0]).toMatch(/shape_marks/)
    expect(deepTerrainRuleProblems({ mirror_share: 2 })[0]).toMatch(/mirror_share/)
    expect(deepTerrainRuleProblems({ nope: 1 })[0]).toMatch(/nope/)
    expect(deepRuleProblems({ terrain: { warm_load: 99 } })[0]).toMatch(/warm_load/)
    expect(() => setup({ content: [{ id: 'bad', content: { deep_sea: [{ id: 'sea_x', name: 'x', axis: 'body', terrain: { nope: true } }] } } as unknown as ContentPack] })).toThrow(ContentError)
    expect(() => setup({ content: [tune({ tether_hit: 99 })] })).toThrow(ContentError)
  })

  it('資料蓋上去只改寫了的鍵；有鏡潮的海域、倒影的敵人查不到就丟 ContentError（沒有鏡潮不查）', () => {
    const { game: g } = setup({ content: [tune({ warm_load: 3, shape_marks: ['甲', '乙'] })] })
    expect(deepRules(g.k).terrain).toMatchObject({ warm_load: 3, shape_marks: ['甲', '乙'], warm_cooling_pct: 50, mirror_foe: 'en_deep_reflection' })
    expect(() => setup({ content: [terr(['mirror']), tune({ mirror_foe: 'en_nowhere' })] })).toThrow(/en_nowhere/)
    expect(() => setup({ content: [tune({ mirror_foe: 'en_nowhere' })] })).not.toThrow()
  })

  it('有夢雨的海況時，dream_foe 的敵人查不到就丟 ContentError；資料沒寫 dream_foe 時不查（丁 16）', () => {
    expect(() => setup({ content: [tune({}, { dream_foe: 'en_nowhere' })] })).toThrow(/dream_foe.*en_nowhere|en_nowhere.*dream_foe/)
    expect(() => setup({ content: [tune({}, { dream_foe: 'en_dream' })] })).not.toThrow()
  })

  it('沒有地形的海域一切照舊：run 上沒有任何地形欄位、deepView.terrain 是空的、打一場沒有額外的感載與沉溺', async () => {
    const g = into1([])
    expect(terrainOf(g.k, d(g).run)).toEqual([])
    expect(Object.keys(d(g).run!).filter((x) => ['tether', 'call', 'costume', 'mirror', 'left'].includes(x))).toEqual([])
    expect(deepView(g.k, g.state).terrain).toEqual({ keys: [], tether: [], called: [], mirror: 0 })
    await winFoe(g)
    expect(sinkOf(g)).toBe(0)
    expect(d(g).marks).toBeUndefined()
  })
})

// ===================================================================================================================
// 二、tether 繫泊林
// ===================================================================================================================

describe('tether（繫泊林）：每層照固定亂數繫兩個人；相鄰互相協助 +1；一人換位另一人跟著走、推拉不帶', () => {
  const tethered = (g: G, pair: [string, string] = ['pc', 'c1']): G => {
    patchRun(g, { tether: pair })
    startFight(g)
    return g
  }

  it('一層開始繫兩個不同的人（同一個種子同一對）、第二層換一次；只有一個人沒有可繫的', async () => {
    const g = into1(['tether'], { party: 3 })
    const pair = tetherOf(d(g).run)!
    expect(pair).toHaveLength(2)
    expect(pair[0]).not.toBe(pair[1])
    expect(pair.every((id) => ['pc', 'c1', 'c2'].includes(id))).toBe(true)
    expect(deepView(g.k, g.state).terrain).toMatchObject({ keys: ['tether'], tether: pair })
    expect(reports(g, 'netrun.enter').at(-1)!.narration?.results?.join('') ?? '').toMatch(/繫泊林/)
    const seed = g.state.rng.seed
    const h = into1(['tether'], { party: 3, seed })
    expect(tetherOf(d(h).run)).toEqual(pair)
    await clearLayer(g)
    expect(d(g).run!.layer).toBe(2)
    expect(tetherOf(d(g).run)).toHaveLength(2)
    expect(tetherOf(d(g).run)![0]).not.toBe(tetherOf(d(g).run)![1])
    const solo = into1(['tether'], { party: 1 })
    expect(tetherOf(d(solo).run)).toBeNull()
  })

  it('相鄰（格子差 1）的搭檔：hit +1；不相鄰、搭檔不在場上、沒被繫的人沒有；敵人身上也沒有', () => {
    const g = tethered(into1(['tether'], { party: 3 }))
    const r = clonedRun(g)
    const pc = ally(g, 'pc')
    const foe = foes(g)[0]!
    const mods = (u: typeof pc, o: typeof foe, run = r) => run.mods('hit', run.battle.units[u.id]!, run.battle.units[o.id]!)
    arrange(r, { pc: 1, c1: 2, c2: 3 })
    expect(mods(pc, foe).filter((p) => p.label === '繫線的協助').map((p) => p.value)).toEqual([1])
    expect(mods(ally(g, 'c1'), foe).filter((p) => p.label === '繫線的協助').map((p) => p.value)).toEqual([1])
    expect(mods(ally(g, 'c2'), foe).map((p) => p.label)).not.toContain('繫線的協助')
    arrange(r, { pc: 1, c1: 3, c2: 2 })
    expect(labels(mods(pc, foe))).not.toContain('繫線的協助')
    arrange(r, { pc: 1, c1: 2, c2: 3 })
    r.battle.units[ally(g, 'c1').id]!.out = 'removed'
    expect(labels(mods(pc, foe))).not.toContain('繫線的協助')
    expect(labels(r.mods('hit', r.battle.units[foe.id]!, r.battle.units[pc.id]!))).not.toContain('繫線的協助')
  })

  it('一人用行動換位：另一人跟著移到他相鄰的格（換位帶著走）；被推拉不帶', () => {
    const g = tethered(into1(['tether'], { party: 4 }))
    const slots = { pc: 1, c2: 2, c3: 3, c1: 4 }
    const a = clonedRun(g)
    arrange(a, slots)
    const pcA = a.battle.units[ally(g, 'pc').id]!
    const mateA = a.battle.units[ally(g, 'c1').id]!
    expect(a.move(pcA, 2)).toBe(true)
    expect(pcA.slot).toBe(2)
    expect(mateA.slot).toBe(3)
    expect(Math.abs(mateA.slot - pcA.slot)).toBe(1)
    expect(a.beats.some((e) => /繫線把/.test(e.text))).toBe(true)
    // 搭檔換位，另一個人（pc）跟著走
    const b = clonedRun(g)
    arrange(b, slots)
    const pcB = b.battle.units[ally(g, 'pc').id]!
    const mateB = b.battle.units[ally(g, 'c1').id]!
    expect(b.move(mateB, 3)).toBe(true)
    expect(Math.abs(mateB.slot - pcB.slot)).toBe(1)
    // 被推拉：搭檔留在原地
    const c = clonedRun(g)
    arrange(c, slots)
    const pcC = c.battle.units[ally(g, 'pc').id]!
    const mateC = c.battle.units[ally(g, 'c1').id]!
    expect(c.place(pcC, 2)).toBe(true)
    expect(mateC.slot).toBe(4)
    expect(c.shift(pcC, 1)).toBe(true)
    expect(mateC.slot).toBe(4)
    // 本來就相鄰：不動
    const e = clonedRun(g)
    arrange(e, { pc: 1, c1: 2, c2: 3, c3: 4 })
    e.move(e.battle.units[ally(g, 'pc').id]!, 2)
    expect(e.battle.units[ally(g, 'c1').id]!.slot).toBe(1)
  })

  it('離開海域：繫線清掉（run 上沒有）、之後的戰鬥不再有協助與跟著走', () => {
    const g = into1(['tether'], { party: 3 })
    patchRun(g, { tether: ['pc', 'c1'] })
    leave(g)
    expect(tetherOf(d(g).run)).toBeNull()
    expect(Object.keys(d(g).run!)).not.toContain('tether')
    startFight(g)
    const r = clonedRun(g)
    arrange(r, { pc: 1, c1: 2, c2: 3 })
    expect(labels(r.mods('hit', r.battle.units[ally(g, 'pc').id]!, r.battle.units[foes(g)[0]!.id]!))).not.toContain('繫線的協助')
  })
})

// ===================================================================================================================
// 三、call 回聲廳
// ===================================================================================================================

describe('call（回聲廳）：每層開始每個人過定力；沒過的人這一層的第一場戰鬥不在場、第二場起照常', () => {
  const FLOW = LAYERS_2FOES
  const calledIs = (ids: string[]) => (g: G): boolean => JSON.stringify(calledOf(d(g).run)) === JSON.stringify(ids)

  it('定力沒過的人記在 run.call（DC 照等級）：第一場開打他在後方（不上場），打完這一場記錄就清掉；第二場他在場', async () => {
    const g = into1(['call'], { content: [tune({}, FLOW)] }, calledIs(['c1']))
    expect(terrainDc(g.k, d(g).run!)).toBe(19)
    expect(deepView(g.k, g.state).terrain.called).toEqual(['c1'])
    expect(reports(g, 'netrun.enter').at(-1)!.narration?.results?.join('') ?? '').toMatch(/回聲廳.*同伴1/)
    startFight(g)
    // 開戰時留在場外（核心的 sitOut；M7-net-gaps）：不在站位、不在先攻順序裡，記一拍 absent
    expect(ally(g, 'c1').out).toBe('absent')
    expect(ally(g, 'c1').slot).toBe(0)
    expect(g.state.battle!.order).not.toContain(ally(g, 'c1').id)
    expect(beatsOf(g).some((e) => e.tag === 'absent' && (e.data as { why?: string }).why === 'deep.call')).toBe(true)
    expect(ally(g, 'pc').out).toBeUndefined()
    expect(g.state.battle!.origin.ext!.deep_terrain).toEqual({ called: ['c1'] })
    expect(playOut(g).outcome).toBe('win')
    await g.finishBattle()
    expect(calledOf(d(g).run)).toEqual([])
    expect(liveFoes(g)).toHaveLength(1)
    startFight(g)
    expect(ally(g, 'c1').out).toBeUndefined()
    expect(ally(g, 'c1').slot).toBeGreaterThan(0)
    expect(g.state.battle!.origin.ext!.deep_terrain).toBeUndefined()
  })

  it('全隊都沒過：總得有人在場，隊伍順序第一個（主角）留下', () => {
    const g = into1(['call'], { content: [tune({}, FLOW)] }, calledIs(['pc', 'c1']))
    startFight(g)
    expect(ally(g, 'pc').out).toBeUndefined()
    expect(ally(g, 'c1').out).toBe('absent')
    expect(beatsOf(g).some((e) => /沒能把所有的人都帶走/.test(e.text))).toBe(true)
  })

  it('每個人都過：沒有人被帶走（run.call 沒有）', () => {
    const g = into1(['call'], {}, (x) => calledOf(d(x).run).length === 0)
    expect(d(g).run!.call).toBeUndefined()
    startFight(g)
    expect(Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').every((u) => u.out === undefined)).toBe(true)
  })

  it('下一層重擲（run.call 照新的一層）；離開海域：沒過的記錄清掉、之後的第一場所有人都在', async () => {
    const g = into1(['call'], {}, (x) => calledOf(d(x).run).length > 0)
    leave(g)
    expect(calledOf(d(g).run)).toEqual([])
    expect(Object.keys(d(g).run!)).not.toContain('call')
    startFight(g)
    expect(Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').every((u) => u.out === undefined)).toBe(true)
  })
})

// ===================================================================================================================
// 四、warm 溫水灣
// ===================================================================================================================

describe('warm（溫水灣）：每輪開始雙方每個人感載 +2；冷卻類的每回合消退減半', () => {
  const roundStart = (g: G, r: BattleRun): void => void g.k.battle.emit('round.start', { run: r, round: r.battle.round + 1 })
  const loads = (r: BattleRun) => Object.values(r.battle.units).filter((u) => u.load).map((u) => ({ id: u.id, side: u.side, now: u.load!.now }))

  it('round.start：場上雙方每個人感載 +2（寫死的，不乘敏感度）；每一輪都加', () => {
    const g = into1(['warm'])
    startFight(g)
    const r = clonedRun(g)
    const before = loads(r)
    expect(before.some((x) => x.side === 'foe')).toBe(true)
    roundStart(g, r)
    const after = loads(r)
    for (const [i, x] of before.entries()) expect(after[i]!.now - x.now, x.id).toBe(2)
    roundStart(g, r)
    expect(loads(r).map((x) => x.now)).toEqual(before.map((x) => x.now + 4))
    expect(r.beats.filter((e) => /溫水.*感載 \+2/.test(e.text)).length).toBeGreaterThanOrEqual(before.length)
  })

  it('不在場的（呼名被帶走、已經退出）不加；數字可以用 terrain.warm_load 改', () => {
    const g = into1(['warm'], { content: [tune({ warm_load: 5 })] })
    startFight(g)
    const r = clonedRun(g)
    const c1 = r.battle.units[ally(g, 'c1').id]!
    c1.out = 'removed'
    const now = c1.load!.now
    const pc = r.battle.units[ally(g, 'pc').id]!
    const p0 = pc.load!.now
    roundStart(g, r)
    expect(c1.load!.now).toBe(now)
    expect(pc.load!.now - p0).toBe(5)
  })

  it('冷卻（每回合消退）減半、進位掉的算在減掉的那邊：消退 6→3、5→2、0 沒有修正', () => {
    const g = into1(['warm'])
    startFight(g)
    const r = clonedRun(g)
    const pc = r.battle.units[ally(g, 'pc').id]!
    for (const [decay, left] of [[6, 3], [5, 2], [1, 0], [0, 0]] as const) {
      pc.decay = decay
      const cut = r.mods('decay', pc).reduce((s, p) => s + p.value, 0)
      expect(decay + cut, `decay ${decay}`).toBe(left)
    }
    pc.decay = 6
    expect(labels(r.mods('decay', pc))).toEqual(['溫水：散熱變差'])
    // 敵人的消退也減半（溫水對雙方）
    const foe = r.battle.units[foes(g)[0]!.id]!
    foe.decay = 4
    expect(4 + r.mods('decay', foe).reduce((s, p) => s + p.value, 0)).toBe(2)
  })

  it('離開海域：每輪不再加感載、消退不再減半', () => {
    const g = into1(['warm'])
    leave(g)
    startFight(g)
    const r = clonedRun(g)
    const before = loads(r)
    roundStart(g, r)
    expect(loads(r)).toEqual(before)
    r.battle.units[ally(g, 'pc').id]!.decay = 6
    expect(r.mods('decay', r.battle.units[ally(g, 'pc').id]!)).toEqual([])
  })

  it('整場打下來：溫水的戰鬥雙方感載都比沒有地形的多（真的每輪都加）', () => {
    const g = into1(['warm'])
    startFight(g)
    const rounds = playOut(g).rounds
    const lines = beatsOf(g).filter((e) => /溫水.*感載 \+2/.test(e.text))
    expect(rounds).toBeGreaterThanOrEqual(1)
    expect(lines.length).toBeGreaterThanOrEqual(2 * rounds)
  })
})

// ===================================================================================================================
// 五、silent 無聲帶
// ===================================================================================================================

describe('silent（無聲帶）：視野 1、距離 3 以上的攻擊 −2、離開海域每個人感載 +10', () => {
  it('這一趟 netrun 的區視野是 terrain.silent_sight（預設 1）；沒有無聲帶的海域是區預設（2）', () => {
    const g = into1(['silent'])
    expect(sightOf(here(g).sheet.def)).toBe(1)
    expect(sightOf(into1([]) && here(into1([])).sheet.def)).toBe(2)
    const h = into1(['silent'], { content: [tune({ silent_sight: 3 })] })
    expect(sightOf(here(h).sheet.def)).toBe(3)
  })

  it('戰鬥裡距離（兩邊的格子加起來 −1）3 以上的攻擊 hit −2：雙方都一樣；2 以下沒有', () => {
    const g = into1(['silent'])
    startFight(g)
    const r = clonedRun(g)
    const pc = r.battle.units[ally(g, 'pc').id]!
    const foe = r.battle.units[foes(g)[0]!.id]!
    for (const [a, b, far] of [[1, 1, false], [2, 1, false], [1, 2, false], [2, 2, true], [3, 1, true], [1, 3, true], [4, 4, true]] as const) {
      pc.slot = a
      foe.slot = b
      const v = r.mods('hit', pc, foe).filter((p) => p.label === '無聲帶：太遠了').map((p) => p.value)
      expect(v, `${a}-${b}`).toEqual(far ? [-2] : [])
      const back = r.mods('hit', foe, pc).filter((p) => p.label === '無聲帶：太遠了').map((p) => p.value)
      expect(back, `${b}-${a}`).toEqual(far ? [-2] : [])
    }
  })

  it('離開海域（上浮）：每個人感載 +10（記在這一份報告的變更）、只一次', async () => {
    const g = into1(['silent'])
    await finishSea(g)
    const before = ['pc', 'c1'].map((id) => g.state.actors[id]!.load)
    g.commit(choiceDraft(g.k, g.state, 'surface'))
    expect(['pc', 'c1'].map((id) => g.state.actors[id]!.load)).toEqual(before.map((x) => x + 10))
    const rep = reports(g, DEEP_ACTIONS.choice).at(-1)!
    expect(rep.changes.filter((c) => c.op === 'actor.track' && c.track === 'load' && c.delta === 10)).toHaveLength(2)
    expect(readDeep(g.state).run).toBeUndefined()
  })

  it('離開海域（跟著海流）：感載 +10；新的海域視野回到預設、距離的懲罰沒有了；再離開一次不再加', async () => {
    const g = into1(['silent'])
    await finishSea(g)
    const pc0 = g.state.actors.pc!.load
    g.commit(choiceDraft(g.k, g.state, 'current'))
    expect(g.state.actors.pc!.load).toBe(pc0 + 10)
    expect(g.state.actors.c1!.load).toBeGreaterThanOrEqual(10)
    expect(d(g).run!.sea).not.toBe('sea_1')
    expect(sightOf(here(g).sheet.def)).toBe(2)
    expect(d(g).run!.left).toBeUndefined()
    leave(g, 'sea_3')
    expect(g.state.actors.pc!.load).toBe(pc0 + 10)
    startFight(g)
    const r = clonedRun(g)
    const pc = r.battle.units[ally(g, 'pc').id]!
    const foe = r.battle.units[foes(g)[0]!.id]!
    pc.slot = 4
    foe.slot = 4
    expect(labels(r.mods('hit', pc, foe))).not.toContain('無聲帶：太遠了')
  })

  it('合成的離開（run.sea 換掉）也算；沒有無聲帶的海域離開沒有感載', () => {
    const g = into1(['silent'])
    const pc0 = g.state.actors.pc!.load
    leave(g)
    expect(g.state.actors.pc!.load).toBe(pc0 + 10)
    const h = into1(['warm'])
    const p0 = h.state.actors.pc!.load
    leave(h)
    expect(h.state.actors.pc!.load).toBe(p0)
  })
})

// ===================================================================================================================
// 六、shape 軟珊瑚原
// ===================================================================================================================

describe('shape（軟珊瑚原）：每層結束每個人記一處外觀；累到三處沉溺 +2 並歸零；上浮不歸零、SKIN 店重設', () => {
  const MARKS = DEEP_DEFAULT_TERRAIN.shape_marks
  const marksOf = (g: G, id = 'pc') => readDeep(g.state).marks?.[id] ?? []

  it('一層結束每個人多一處（文字從規則表挑、同一個種子同一個字）；沉溺沒動；第二層走完又一處、停在等著三選一', async () => {
    const g = into1(['shape'])
    expect(readDeep(g.state).marks).toBeUndefined()
    await clearLayer(g)
    expect(marksOf(g)).toHaveLength(1)
    expect(marksOf(g, 'c1')).toHaveLength(1)
    expect(MARKS).toContain(marksOf(g)[0])
    expect(sinkOf(g)).toBe(0)
    expect(deepView(g.k, g.state).party.map((p) => p.marks)).toEqual([1, 1])
    expect(reports(g, 'netrun.descend').at(-1)!.narration?.results?.join('') ?? '').toMatch(/化身多了一處變化.*（1／3）/)
    const first = marksOf(g)[0]
    const h = into1(['shape'], { seed: g.state.rng.seed })
    await clearLayer(h)
    expect(marksOf(h)[0]).toBe(first)
    await clearLayer(g, true)
    expect(marksOf(g)).toHaveLength(2)
    expect(d(g).run).toMatchObject({ pending: 'current' })
    expect(sinkOf(g)).toBe(0)
  })

  it('第三處：沉溺 +2 並歸零（只有累到的那個人；沒累到的繼續累）', async () => {
    const g = into1(['shape'])
    commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), marks: { pc: [MARKS[0]!, MARKS[1]!], c1: [MARKS[2]!] } } }])
    await clearLayer(g)
    expect(sinkOf(g)).toBe(2)
    expect(sinkOf(g, 'c1')).toBe(0)
    expect(marksOf(g)).toEqual([])
    expect(readDeep(g.state).marks).not.toHaveProperty('pc')
    expect(marksOf(g, 'c1')).toHaveLength(2)
    expect(reports(g, 'netrun.descend').at(-1)!.narration?.results?.join('') ?? '').toMatch(/累積到 3 處，沉溺 \+2，累計歸零/)
    expect(g.state.actors.pc!.sink).toBe(2)
  })

  it('數字可以改：shape_limit 1、shape_sink 5 → 一層結束就 +5', async () => {
    const g = into1(['shape'], { content: [tune({ shape_limit: 1, shape_sink: 5 })] })
    await clearLayer(g)
    expect(sinkOf(g)).toBe(5)
    expect(sinkOf(g, 'c1')).toBe(5)
    expect(readDeep(g.state).marks).toBeUndefined()
  })

  it('上浮回港灣不歸零；離開海域（跟著海流）也不歸零，新的海域沒有塑形就不再累', async () => {
    const g = into1(['shape'])
    await finishSea(g)
    const kept = [...marksOf(g)]
    expect(kept).toHaveLength(2)
    g.commit(choiceDraft(g.k, g.state, 'surface'))
    expect(readDeep(g.state).run).toBeUndefined()
    expect(marksOf(g)).toEqual(kept)
    expect(deepView(g.k, g.state).party[0]!.marks).toBe(2)
    const h = into1(['shape'])
    await clearLayer(h)
    leave(h)
    expect(marksOf(h)).toHaveLength(1)
    await clearLayer(h, true)
    expect(marksOf(h)).toHaveLength(1)
    expect(d(h).run).toMatchObject({ pending: 'current' })
  })

  describe('SKIN 店重設（deep.reset_shape；設施種類 avatar: true）', () => {
    const AVATAR_STUB: Feature = {
      id: 'deep_avatar_stub',
      install(k) {
        k.conditions.register<{ kind: string; types?: string[] }>({
          kind: 'at_facility', owner: 'deep_avatar_stub', validate: () => [],
          test: (c, { state }) => typeof state.flags['t.fac'] === 'string' && (c.types ?? []).includes(state.flags['t.fac']),
        })
        k.content.defineKind({ kind: 'facility_type', owner: 'deep_avatar_stub', validate: () => [] })
      },
    }
    const FAC: ContentPack = { id: 'deep_fac', content: { facility_type: [{ id: 'ft_skin', name: 'SKIN 店', avatar: true }, { id: 'ft_shop', name: '雜貨店', avatar: false }] } } as unknown as ContentPack
    const fac = (g: G, id: string | null): void => void commit(g, [{ op: 'flag', key: 't.fac', value: id } as Change])
    const surfaced = async (): Promise<G> => {
      const g = into1(['shape'], { features: [...FEATURES, AVATAR_STUB], content: [FAC] })
      await finishSea(g)
      g.commit(choiceDraft(g.k, g.state, 'surface'))
      return g
    }

    it('不在 SKIN 店（街上、avatar: false 的店）擋下「化身的樣子要到 SKIN 店改。」；在深海裡擋下；沒有累計擋下', async () => {
      const g = await surfaced()
      for (const id of [null, 'ft_shop']) {
        fac(g, id)
        expect(resetShapeBlock(g.k, g.state)).toBe('化身的樣子要到 SKIN 店改。')
        expect(() => resetShapeDraft(g.k, g.state)).toThrow(ActionBlocked)
      }
      const into = into1(['shape'], { features: [...FEATURES, AVATAR_STUB], content: [FAC] })
      fac(into, 'ft_skin')
      expect(resetShapeBlock(into.k, into.state)).toBe('你還在深海裡，要先上浮。')
      const { game: empty } = setup({ features: [...FEATURES, AVATAR_STUB], content: [FAC] })
      fac(empty, 'ft_skin')
      expect(resetShapeBlock(empty.k, empty.state)).toBe('身上沒有被軟珊瑚改過的地方。')
    })

    it('站在 SKIN 店：累計歸零（報告 deep.reset_shape）、不花錢不花時間、第二次沒有東西可重設；沒有人登記 at_facility 時沒有這條路', async () => {
      const g = await surfaced()
      fac(g, 'ft_skin')
      expect(resetShapeBlock(g.k, g.state)).toBeNull()
      const cash = g.state.money.cash
      const time = JSON.stringify(g.state.time)
      const ends = reports(g, DEEP_ACTIONS.end).length
      expect(ends).toBe(1)
      g.commit(resetShapeDraft(g.k, g.state))
      // 這一趟的 deep.end 已經發過（last.reported）：SKIN 店重設帶著原樣的 last 寫 ext.deep，不再接一份假的結束報告（丁 18）
      expect(reports(g, DEEP_ACTIONS.end)).toHaveLength(ends)
      expect(reports(g, DEEP_TERRAIN_ACTIONS.reset)).toHaveLength(1)
      expect(DEEP_TERRAIN_ACTIONS.reset).toBe('deep.reset_shape')
      expect(readDeep(g.state).marks).toBeUndefined()
      expect(deepView(g.k, g.state).party.map((p) => p.marks)).toEqual([0, 0])
      expect(g.state.money.cash).toBe(cash)
      expect(JSON.stringify(g.state.time)).toBe(time)
      expect(resetShapeBlock(g.k, g.state)).toBe('身上沒有被軟珊瑚改過的地方。')
      const { game: bare } = setup()
      expect(resetShapeBlock(bare.k, bare.state)).toBe('化身的樣子要到 SKIN 店改。')
    })
  })
})

// ===================================================================================================================
// 七、pollen 溫室
// ===================================================================================================================

describe('pollen（溫室）：每場戰鬥開始每個人過意志；沒過的人開場疊一層餘韻', () => {
  const DC14 = tune({}, { region: { size: [9, 7], carve: [16, 22], dc: [14, 14, 14, 14, 14], layer: LAYER_ONE_FOE } })
  const layersOf = (g: G, id: string): number => ally(g, id).layers

  it('意志沒過的人 layers +1（只一層、DC 照等級）；過了的沒有；沒過的人看得到那一句', () => {
    const g = into1(['pollen'], { content: [DC14] }, (x) => {
      startFight(x)
      return layersOf(x, 'pc') === 1 && layersOf(x, 'c1') === 0
    })
    expect(terrainDc(g.k, d(g).run!)).toBe(14)
    expect(beatsOf(g).some((e) => /吸進了花粉/.test(e.text) && e.data?.unit === ally(g, 'pc').id)).toBe(true)
    expect(beatsOf(g).filter((e) => /吸進了花粉/.test(e.text))).toHaveLength(1)
    expect(foes(g).every((u) => u.layers === 0)).toBe(true)
  })

  it('兩個人都沒過：兩個人都是一層；兩個人都過：沒有餘韻', () => {
    const both = into1(['pollen'], { content: [DC14] }, (x) => {
      startFight(x)
      return layersOf(x, 'pc') === 1 && layersOf(x, 'c1') === 1
    })
    expect(foes(both).every((u) => u.layers === 0)).toBe(true)
    const none = into1(['pollen'], { content: [DC14] }, (x) => {
      startFight(x)
      return layersOf(x, 'pc') === 0 && layersOf(x, 'c1') === 0
    })
    expect(Object.values(none.state.battle!.units).every((u) => u.layers === 0)).toBe(true)
  })

  it('每一場都擲（第二場又擲一次）；離開海域之後開場沒有餘韻、不擲', async () => {
    const g = into1(['pollen'], { content: [DC14, tune({}, LAYERS_2FOES)] })
    startFight(g)
    const saves = () => beatsOf(g).filter((e) => e.tag === 'deep.pollen' || /意志/.test(e.text)).length
    const n1 = saves()
    expect(n1).toBeGreaterThan(0)
    expect(playOut(g).outcome).toBe('win')
    await g.finishBattle()
    startFight(g)
    expect(saves()).toBeGreaterThan(n1)
    const h = into1(['pollen'])
    leave(h)
    startFight(h)
    expect(Object.values(h.state.battle!.units).every((u) => u.layers === 0)).toBe(true)
    expect(beatsOf(h).some((e) => /花粉/.test(e.text))).toBe(false)
  })
})

// ===================================================================================================================
// 八、wardrobe 千衣迴廊
// ===================================================================================================================

describe('wardrobe（千衣迴廊）：每層開始每個人一個臨時外觀；表演與社交 +2、每場戰鬥結束沉溺 +1；換回之後沒有；甲板的 SKIN 不動', () => {
  const parts = (g: G, o: { skill?: string; tags?: string[]; id?: string }) =>
    g.k.stats.checkModifiers(g.state, o.id ?? 'pc', { attr: 'charm', skill: o.skill, tags: o.tags ?? [] }).filter((p) => p.source === 'deep')

  it('一層開始：每個人一個風格（風格值 4、同一個種子同一套）；表演與社交的檢定 +2，別的檢定沒有', () => {
    const g = into1(['wardrobe'])
    const run = d(g).run!
    for (const id of ['pc', 'c1']) {
      const c = costumeOf(run, id)!
      expect(DEEP_DEFAULT_TERRAIN.wardrobe_styles).toContain(c.style)
      expect(c.value).toBe(4)
    }
    expect(deepView(g.k, g.state).party.map((p) => p.costume)).toEqual([costumeOf(run, 'pc')!.style, costumeOf(run, 'c1')!.style])
    expect(parts(g, { skill: 'perform' }).map((p) => p.value)).toEqual([2])
    expect(parts(g, { skill: 'interface', tags: ['social'] }).map((p) => p.value)).toEqual([2])
    expect(parts(g, { id: 'c1', skill: 'perform' }).map((p) => p.value)).toEqual([2])
    expect(parts(g, { skill: 'interface' })).toEqual([])
    expect(parts(g, { skill: 'composure', tags: ['hack'] })).toEqual([])
    expect(reports(g, 'netrun.enter').at(-1)!.narration?.results?.join('') ?? '').toMatch(/千衣迴廊.*臨時的，甲板上的 SKIN 沒動/)
    const h = into1(['wardrobe'], { seed: g.state.rng.seed })
    expect(costumeOf(d(h).run, 'pc')).toEqual(costumeOf(run, 'pc'))
  })

  it('實際的檢定：加值寫進 rollCheck 的組成（千衣迴廊的衣服 +2）、DC 與骰面不變', () => {
    const g = into1(['wardrobe'])
    const roll = (id: string) => rollOf(g, id)
    const withCostume = roll('pc')
    expect(withCostume.parts.filter((p) => p.label === '千衣迴廊的衣服').map((p) => p.value)).toEqual([2])
    patchRun(g, { costume: undefined })
    const without = roll('pc')
    expect(without.parts.some((p) => p.label === '千衣迴廊的衣服')).toBe(false)
    expect(withCostume.total - without.total).toBe(2)
    expect(withCostume.natural).toBe(without.natural)
  })

  it('每場戰鬥結束每個人沉溺 +1（一場一次；沒有地形的海域沒有）；第二層重新換一套、再打一場又 +1', async () => {
    const g = into1(['wardrobe'])
    await winFoe(g)
    expect(sinkOf(g)).toBe(1)
    expect(sinkOf(g, 'c1')).toBe(1)
    expect(g.state.reports.some((r) => r.outcome.summary.includes('身上的衣服還沒脫') || (r.narration?.results ?? []).join('').includes('身上的衣服還沒脫'))).toBe(true)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    expect(costumeOf(d(g).run, 'pc')).not.toBeNull()
    await winFoe(g)
    expect(sinkOf(g)).toBe(2)
  })

  it('花一個探索回合換回的入口 deep.change_back：臨時外觀沒了、加成沒了、之後的戰鬥沒有沉溺；不動甲板與背包', async () => {
    const g = into1(['wardrobe'])
    const snap = () => JSON.stringify({ ext: Object.fromEntries(Object.entries(g.state.actors).map(([id, a]) => [id, a.ext])), inventory: g.state.inventory, flags: g.state.flags })
    const before = snap()
    expect(changeBackBlock(g.state, g.k)).toBeNull()
    const round0 = readRun(g.state)!.round
    g.commit(changeBackDraft(g.state, g.k))
    expect(reports(g, DEEP_TERRAIN_ACTIONS.back)).toHaveLength(1)
    // 花一個探索回合（掛點 explore.spend，netrun 回答；M7-net-gaps）
    expect(readRun(g.state)!.round).toBe(round0 + 1)
    expect(reports(g, DEEP_TERRAIN_ACTIONS.back)[0]!.outcome.summary).toContain('花了 1 個探索回合')
    expect(DEEP_TERRAIN_ACTIONS.back).toBe('deep.change_back')
    expect(costumeOf(d(g).run, 'pc')).toBeNull()
    expect(costumeOf(d(g).run, 'c1')).toBeNull()
    expect(parts(g, { skill: 'perform' })).toEqual([])
    expect(deepView(g.k, g.state).party.map((p) => p.costume)).toEqual([null, null])
    expect(snap()).toBe(before)
    expect(changeBackBlock(g.state)).toBe('身上穿的已經是自己的衣服。')
    expect(() => changeBackDraft(g.state, g.k)).toThrow(ActionBlocked)
    await winFoe(g)
    expect(sinkOf(g)).toBe(0)
  })

  it('換回的入口有限制：戰鬥中擋下、不在深海擋下、等著三選一的時候擋下', async () => {
    const { game: none } = setup()
    expect(changeBackBlock(none.state)).toBe('現在不在深海裡。')
    const g = into1(['wardrobe'])
    startFight(g)
    expect(changeBackBlock(g.state)).toBe('正在戰鬥，先把這一場打完。')
    const h = into1(['wardrobe'])
    await finishSea(h)
    expect(changeBackBlock(h.state)).toBe('要在海域裡才換得回來。')
  })

  it('離開海域：臨時外觀清掉、檢定沒有加成、戰鬥結束沒有沉溺', async () => {
    const g = into1(['wardrobe'])
    leave(g)
    expect(costumeOf(d(g).run, 'pc')).toBeNull()
    expect(Object.keys(d(g).run!)).not.toContain('costume')
    expect(parts(g, { skill: 'perform' })).toEqual([])
    await winFoe(g)
    expect(sinkOf(g)).toBe(0)
  })
})

/** 用現在的狀態擲一次表演檢定（固定用途，骰面不隨修正變）。 */
function rollOf(g: G, actor: string) {
  return rollCheck(g.k.stats, g.state, { actor, attr: 'charm', skill: 'perform', dc: 12, purpose: 'deep_seas/perform', tags: [] })
}

// ===================================================================================================================
// 九、mirror 鏡潮
// ===================================================================================================================

describe('mirror（鏡潮）：一半的鏈路是鏡面；走過鏡面的鏈路擲 d6，1～2 多一場倒影', () => {
  const MIRROR_ALL = (roll: number) => tune({ mirror_share: 1, mirror_roll: roll })
  const graphOf = (g: G, sheet: string) => (g.state.maps.instances[run(g).map]!.ext!.net as { graph: Record<string, { nodes: Array<{ id: string; kind: string; at: [number, number] }>; edges: Array<{ a: string; b: string; cells: Array<[number, number]> }> }> }).graph[sheet]!

  /** 站到鏈路 [a, b] 的 a 端，一格一格走過去（最後一步到 b）。回傳走最後一步之前的 mirrorRoll。 */
  function walkEdge(g: G, sheet: string, pair: [string, string]): number {
    const graph = graphOf(g, sheet)
    const e = graph.edges.find((x) => (x.a === pair[0] && x.b === pair[1]) || (x.a === pair[1] && x.b === pair[0]))!
    const from = graph.nodes.find((n) => n.id === e.a)!
    const to = graph.nodes.find((n) => n.id === e.b)!
    commit(g, [{ op: 'map.at', to: { map: run(g).map, sheet, x: from.at[0], y: from.at[1] } }])
    const cells = [...e.cells, to.at]
    for (const [i, c] of cells.entries()) {
      if (i === cells.length - 1) var predicted = mirrorRoll(g.state, d(g).run!, sheet, [e.a, e.b])
      go(g, c as [number, number])
      if (g.state.battle) break
    }
    return predicted!
  }
  const sheetOf = (g: G): string => g.state.maps.at!.sheet
  /** 兩端都走得上去的鏈路（遭遇節點站不上去：走到它旁邊就停了）。only：只看這幾條。 */
  const WALKABLE = ['entry', 'floor', 'net_gate']
  const walkable = (g: G, only?: Array<[string, string]>): Array<[string, string]> => {
    const graph = graphOf(g, sheetOf(g))
    const kind = (id: string) => graph.nodes.find((n) => n.id === id)?.kind ?? ''
    return graph.edges.filter((e) => WALKABLE.includes(kind(e.a)) && WALKABLE.includes(kind(e.b)) && (!only || only.some((p) => p[0] === e.a && p[1] === e.b))).map((e) => [e.a, e.b])
  }
  const hasWalkable = (g: G): boolean => walkable(g, mirrorOf(d(g).run)[sheetOf(g)]).length > 0
  const firstMirror = (g: G): [string, [string, string]] => [sheetOf(g), walkable(g, mirrorOf(d(g).run)[sheetOf(g)])[0]!]

  it('海域開始時挑好：每張圖一半（進位）的鏈路是鏡面、都是真的鏈路、不重複；同一個種子同一批', () => {
    const g = into1(['mirror'])
    const m = mirrorOf(d(g).run)
    expect(Object.keys(m).length).toBeGreaterThan(0)
    for (const [sheet, list] of Object.entries(m)) {
      const graph = graphOf(g, sheet)
      expect(list).toHaveLength(Math.ceil(graph.edges.length / 2))
      expect(new Set(list.map((p) => p.join('|'))).size).toBe(list.length)
      for (const p of list) expect(graph.edges.some((e) => e.a === p[0] && e.b === p[1])).toBe(true)
    }
    expect(deepView(g.k, g.state).terrain.mirror).toBe(Object.values(m).reduce((n, l) => n + l.length, 0))
    expect(reports(g, 'netrun.enter').at(-1)!.narration?.results?.join('') ?? '').toMatch(/鏡潮：這個海域有 \d+ 條鏈路是鏡面/)
    const h = into1(['mirror'], { seed: g.state.rng.seed })
    expect(mirrorOf(d(h).run)).toEqual(m)
    const all = into1(['mirror'], { content: [MIRROR_ALL(2)] })
    for (const [sheet, list] of Object.entries(mirrorOf(d(all).run))) expect(list).toHaveLength(graphOf(all, sheet).edges.length)
    const none = into1(['mirror'], { content: [tune({ mirror_share: 0 })] })
    expect(mirrorOf(d(none).run)).toEqual({})
  })

  it('走過鏡面的鏈路擲到 1～2（這裡把門檻調到 6）：從另一邊走出倒影，開一場戰鬥（敵人是 mirror_foe、origin 是這一趟的 netrun）', async () => {
    const g = into1(['mirror'], { content: [MIRROR_ALL(6)] }, hasWalkable)
    const [sheet, pair] = firstMirror(g)
    const rolled = walkEdge(g, sheet, pair)
    expect(rolled).toBeLessThanOrEqual(6)
    expect(g.state.battle).toBeTruthy()
    expect(foes(g).map((u) => u.enemy)).toEqual(['en_deep_reflection'])
    const net = g.state.battle!.origin.ext!.net as Rec
    expect(net).toMatchObject({ run: run(g).id, map: run(g).map, sheet })
    expect(String(net.node)).toMatch(/^mirror:/)
    expect(Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').map((u) => u.actor).sort()).toEqual(['c1', 'pc'])
    expect(g.state.reports.at(-1)!.narration?.results?.join('') ?? g.state.reports.at(-1)!.outcome.summary).toMatch(/倒影/)
    expect(playOut(g).outcome).toBe('win')
    await g.finishBattle()
    expect(g.state.battle).toBeFalsy()
    expect(readRun(g.state)).not.toBeNull()
  })

  it('M7-engine-A 不變式 2310：mirror_foe 寫陣列時照這一趟現在的深度挑（深度 1 用第 1 項）；陣列裡查不到的 id 在有鏡潮時載入擋', () => {
    const g = into1(['mirror'], { content: [tune({ mirror_share: 1, mirror_roll: 6, mirror_foe: ['en_c1', 'en_deep_reflection'] })] }, hasWalkable)
    expect(d(g).run!.depth).toBe(1)
    const [sheet, pair] = firstMirror(g)
    walkEdge(g, sheet, pair)
    expect(g.state.battle).toBeTruthy()
    expect(foes(g).map((u) => u.enemy)).toEqual(['en_c1'])
    expect(() => setup({ content: [terr(['mirror']), tune({ mirror_foe: ['en_deep_reflection', 'en_nowhere'] })] })).toThrow(/en_nowhere/)
    expect(() => setup({ content: [tune({ mirror_foe: ['en_deep_reflection', 'en_nowhere'] })] })).not.toThrow()
  })

  it('擲不到（門檻 0）、不是鏡面（比例 0）、沒有地形：走過同一條鏈路沒有倒影', () => {
    const never = into1(['mirror'], { content: [MIRROR_ALL(0)] }, hasWalkable)
    const [sheet, pair] = firstMirror(never)
    walkEdge(never, sheet, pair)
    expect(never.state.battle).toBeFalsy()
    const plain = into1(['mirror'], { content: [tune({ mirror_share: 0, mirror_roll: 6 })] }, (x) => walkable(x).length > 0)
    walkEdge(plain, sheetOf(plain), walkable(plain)[0]!)
    expect(plain.state.battle).toBeFalsy()
    const none = into1([], { content: [tune({ mirror_share: 1, mirror_roll: 6 })] }, (x) => walkable(x).length > 0)
    walkEdge(none, sheetOf(none), walkable(none)[0]!)
    expect(none.state.battle).toBeFalsy()
  })

  it('預設的 d6（1～2 多一場）：擲出來的值和有沒有倒影對得上；多個種子兩種結果都出現過', () => {
    const seen = new Set<boolean>()
    let seed = 1
    for (let i = 0; i < 12; i++) {
      const g = into1(['mirror'], { seed }, hasWalkable)
      seed = g.state.rng.seed + 1
      const [sheet, pair] = firstMirror(g)
      const rolled = walkEdge(g, sheet, pair)
      const fought = !!g.state.battle
      expect(fought, `seed ${g.state.rng.seed} 擲 ${rolled}`).toBe(rolled <= 2)
      seen.add(fought)
    }
    expect([...seen].sort()).toEqual([false, true])
  })

  it('不是鏡面的鏈路沒有倒影（比例 0.5 時，走一條不在名單上的鏈路）；離開海域：鏡面記錄清掉、走哪條都沒有倒影', () => {
    const mirrorsWalkable = (x: G): boolean => hasWalkable(x) && walkable(x).some((p) => !mirrorOf(d(x).run)[sheetOf(x)]!.some((q) => q[0] === p[0] && q[1] === p[1]))
    const g = into1(['mirror'], { content: [tune({ mirror_roll: 6 })] }, mirrorsWalkable)
    const sheet = sheetOf(g)
    const m = walkable(g, mirrorOf(d(g).run)[sheet])
    const plain = walkable(g).find((p) => !mirrorOf(d(g).run)[sheet]!.some((q) => q[0] === p[0] && q[1] === p[1]))!
    walkEdge(g, sheet, plain)
    expect(g.state.battle).toBeFalsy()
    leave(g)
    expect(mirrorOf(d(g).run)).toEqual({})
    expect(Object.keys(d(g).run!)).not.toContain('mirror')
    walkEdge(g, sheet, m[0]!)
    expect(g.state.battle).toBeFalsy()
  })
})

// ===================================================================================================================
// 十、整體：一整趟不碰誘惑與快感的人
// ===================================================================================================================

/** 走到一格；路上碰到倒影（鏡面）就先打完再繼續。 */
async function walkFree(g: G, p: [number, number]): Promise<void> {
  for (let i = 0; i < 20; i++) {
    if (g.state.battle) {
      expect(playOut(g).outcome).toBe('win')
      await g.finishBattle()
    }
    if (key(at(g)) === key(p)) return
    const r = g.gridMove(p)
    if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
  }
  throw new Error(`走了 20 次還沒到 ${key(p)}`)
}
/** clearLayer 的版本：路上的倒影也打。 */
async function clearLayerFree(g: G): Promise<void> {
  const foe = liveFoes(g)[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  await walkFree(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
  await walkFree(g, gateCell(g))
  g.commit(descend(g.k, g.state))
}

describe('一整趟不碰誘惑與快感的人：只有 shape、wardrobe 會動到沉溺（設計書寫的地形）', () => {
  /** [地形, 規則表的調整, 走完第一層之後主角的沉溺]。shape 預設要累到三處才動，這裡把門檻降到 1 才看得到；wardrobe 每場 +1。 */
  const ROWS: Array<[string, Rec, number]> = [
    ['tether', {}, 0], ['call', {}, 0], ['warm', {}, 0], ['silent', {}, 0], ['pollen', {}, 0], ['mirror', { mirror_share: 1, mirror_roll: 6 }, 0],
    ['shape', { shape_limit: 1, shape_sink: 2 }, 2], ['wardrobe', {}, 1],
  ]
  it.each(ROWS)('%s：走完第一層（打一場、下一層）後沉溺是 %j → %i', async (terrain, rules, expected) => {
    const g = into1([terrain], { content: [tune(rules)] })
    await clearLayerFree(g)
    expect(sinkOf(g), terrain).toBe(expected)
    if (terrain !== 'call') expect(sinkOf(g, 'c1'), terrain).toBe(expected)
  })

  it('這兩個例外之外的地形：沉溺一點都沒動；shape 在預設的三處以內也沒有動（第一層結束只記一處）', async () => {
    const g = into1(['shape'])
    await clearLayer(g)
    expect(sinkOf(g)).toBe(0)
    const none = into1([])
    await clearLayer(none)
    expect(sinkOf(none)).toBe(0)
  })
})
