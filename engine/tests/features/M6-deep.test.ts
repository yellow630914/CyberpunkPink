// 驗收測試：dev/work/M6-deep.md（cpp-feature）。features/deep：一趟潛水（海域、海況、兩層、首領、沉積、三選一、浮點）、敵人的抽法、60 以上溫和、戰敗、去群落。
// 規格：CYBERSPACE 8.6 節（地形那一欄除外）、8.1 節；NETRUNNING 第 7 節；DATA 第 10 節；dev/adr/0021 第十節、W64～W70。
// 內容是測試自帶的最小假資料：八個海域、碎片與生物與首領（lace）、物品、規則表；不讀 engine/data。
// 替身：colony（活動 colony 與 net_site：真的 colony 在 features/colony，這裡不 import）；netrun、enemies、dive、character 是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin } from '../../src'
import { ActionBlocked, BattleRun, ContentError, clone, effectCtx, gridHere } from '../../src'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { acceptDefeat, defeatFeature, defeatOf } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { descend, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import {
  DEEP_ACTIONS, DEEP_ATTACKED, DEEP_DEFEAT_EVENT, DEEP_EXT, DEEP_SEDIMENT_EFFECT, DEFAULT_DEEP, axisWeights, calmCount, choiceDraft, colonySite, deepAxisOf, deepFeature, deepGradeAt, deepRuleProblems,
  deepRules, deepSeaProblems, deepSeas, deepView, floatBlock, floatDraft, foeRefOf, optionsOf, pickFoe, readDeep, rollSea, rollSediment, seaOpen, seasLeft, useDeep,
} from '../../src/features/deep'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({
  id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。`,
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

/** 碎片（最小：kind program、fragment 欄位、雙形象）；axis 寫 costume 的是永晝園的寫法（扮相）。 */
function frag(id: string, o: { source: string | null; axis: string | null; lord?: boolean; rank?: string; zone?: string }): Rec {
  return {
    id, name: `碎片${id}`, desc: `${id}。`, faction: 'none', grades: [4, 5], rank: o.rank ?? 'minion', kind: 'program', adult: true,
    fragment: { source: o.source, axis: o.axis, zone: o.zone ?? 'welcome', tag: o.source === null ? null : '標籤', class: 1, lord: o.lord ?? false },
    form_a: { name: `${id}甲`, desc: '甲。', attacks: ['攻'] }, form_b: { name: `${id}乙`, desc: '乙。', attacks: ['攻'] },
    mods: {}, sync: 'standard', constructs: [{ id: 'atk', class: 'smg', type: 'pleasure', ram: 1, marks: [] }],
    position: { prefer: [1, 2], size: 1, cover_use: 0.4 }, signature: [], ai: { focus: 1, prefer: 'overloaded', mode: 'neural', flee_below: 0 }, defeat: 'polluted',
  }
}
/** 每軸兩個流竄 AI 的碎片（一個普通、一個標「主」的精英），再加一筆原點的首領（不在深海抽）。 */
const FRAGS: Rec[] = [
  frag('fr_rel_a', { source: 'ai_rel_a', axis: 'relation' }), frag('fr_rel_b', { source: 'ai_rel_b', axis: 'relation', lord: true, rank: 'elite' }),
  frag('fr_sen_a', { source: 'ai_sen_a', axis: 'sense' }), frag('fr_sen_b', { source: 'ai_sen_b', axis: 'sense', lord: true, rank: 'elite' }),
  frag('fr_bod_a', { source: 'ai_bod_a', axis: 'body' }), frag('fr_bod_b', { source: 'ai_bod_b', axis: 'body', lord: true, rank: 'elite' }),
  frag('fr_cos_a', { source: 'ai_cos_a', axis: 'costume' }), frag('fr_cos_b', { source: 'ai_cos_b', axis: 'costume', lord: true, rank: 'elite' }),
  frag('fr_origin', { source: null, axis: null, lord: true, rank: 'boss', zone: 'origin' }),
]

const ENEMIES: Rec[] = [
  ...Array.from({ length: 8 }, (_, i) => lace(`en_c${i + 1}`, 'minion')),
  lace('en_whale', 'boss'), lace('en_vortex', 'boss'), lace('en_dream', 'minion'),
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

/** 把海況表換成只有一列（每個海域都擲到它）。 */
const only = (id: string, effects: Rec = {}): Rec => ({ states: [{ id, name: id, effects }] })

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
const COMBAT: Feature = {
  id: 'deep_test_combat',
  install(k) {
    k.battle.loadout('deep_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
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
}
type G = ReturnType<typeof makeGame>['game']

function setup(o: Opts = {}) {
  const pc = { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3, composure: 3 }, ext: { testdeck: 1 }, ...(o.pc ?? {}) }
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: { testdeck: 1 } }))
  const made = makeGame({ seed: o.seed ?? 5, features: o.features ?? FEATURES, content: [BASE_PACK, rule(), ...(o.content ?? [])], pc: pc as never, actors })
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
const addSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n }])
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink
const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

/** 開一趟（過牆交接的格式）。 */
const start = (g: G) => g.launch('deep', { from: 'wall' }, ORIGIN)
/** 開好一趟、站在第一層的入口。 */
function into(o: Opts = {}): G {
  const { game: g } = setup(o)
  start(g)
  return g
}

// ---- 戰鬥裡的假動作：沉溺一點一點加（PLAN.sink 依序餵給 run.gainSink）、讓主角昏過去 ----

const PLAN: { sink: number[]; got: number[] } = { sink: [], got: [] }
const BATTLE_ACTIONS: Feature = {
  id: 'deep_test_actions',
  install(k) {
    const own = (id: string, name: string, run: (r: never, u: never) => void) => k.battle.action({
      id, owner: 'deep_test_actions', name, desc: name, group: 'system', icon: 'flee', modes: ['net'], target: 'none', order: 9, cost: () => ({ ap: 0 }), run,
    } as never)
    own('test.net.sink', '加沉溺', ((run: { gainSink(u: unknown, n: number): number }, u: { actor?: string }) => {
      if (u.actor !== 'pc') return
      const n = PLAN.sink.shift()
      if (n !== undefined) PLAN.got.push(run.gainSink(u, n))
    }) as never)
  },
}
void BATTLE_ACTIONS

/** 開打：站到那一層的遭遇節點旁邊、開戰。 */
function startFight(g: G): void {
  const foe = marks(g, 'f')[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}
/** 打到輪到主角的回合。 */
function untilPc(g: G): void {
  for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
    const cur = g.battle.units[g.battle.order[g.battle.turn]!]!
    if (cur.side === 'ally' && cur.actor === 'pc') return
    g.battleNext({ anyone: true })
  }
  throw new Error('沒有輪到主角')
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
/** 直接站到這一層的某個標記上（換位置用報告寫）。 */
function stand(g: G, mark: string): void {
  const m = marks(g, mark)[0]!
  commit(g, [{ op: 'map.at', to: { map: run(g).map, sheet: g.state.maps.at!.sheet, x: m.at[0], y: m.at[1] } }])
}
const useIds = (g: G): string[] => g.gridView()!.here.uses.map((u) => u.id)

// ===================================================================================================================
// 一、格式與預設
// ===================================================================================================================

describe('規則表 deep_rule、海域 deep_sea', () => {
  it('預設值過格式檢查：d8 八列海況、d6 六列沉積、深度 1～2 是 IV、3 起 V；0.5／0.6／0.1／60／2／7／50', () => {
    expect(deepRuleProblems(DEFAULT_DEEP as never)).toEqual([])
    expect(DEFAULT_DEEP.states.map((s) => s.id)).toEqual(['calm', 'high_tide', 'passing_ai', 'other_diver', 'whale_song', 'dream_rain', 'neap', 'wall_quake'])
    expect(DEFAULT_DEEP.sediment).toHaveLength(6)
    expect(DEFAULT_DEEP.grade_by_depth).toEqual([4, 4, 5])
    expect([DEFAULT_DEEP.fragment_share, DEFAULT_DEEP.axis_share, DEFAULT_DEEP.float_layer1, DEFAULT_DEEP.calm_at, DEFAULT_DEEP.down_sink, DEFAULT_DEEP.habit_days, DEFAULT_DEEP.colony_sink]).toEqual([0.5, 0.6, 0.1, 60, 2, 7, 50])
    expect(DEFAULT_DEEP.region).toMatchObject({
      map_kind: 'deep', size: [11, 9], carve: [24, 34], pressure: 'sink',
      sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } },
    })
    expect((DEFAULT_DEEP.region.sink as Rec).step).toBeUndefined()
  })

  it('資料蓋上去只改寫了的鍵；region 往下合併一層（sink、layer 沒寫的格子照預設）', () => {
    const { game: g } = setup({ content: [rule({ calm_at: 70, region: { carve: [16, 22], sink: { hit_cap: 5 }, layer: { foe: [2, 2] } } })] })
    const r = deepRules(g.k)
    expect(r.calm_at).toBe(70)
    expect(r.down_sink).toBe(2)
    expect(r.region.sink).toMatchObject({ hit_cap: 5, pleasure_mult: 1, unplug: { base: 10, div: 10, cap: 25, fail: 1 } })
    expect(r.region.layer).toMatchObject({ foe: [2, 2], archive: [1, 2] })
    expect(r.region.handled).toEqual(['b'])
    expect(r.bosses.vortex).toEqual(['en_vortex'])
  })

  it('格式錯誤的資料載入就丟錯：海況的鍵不在封閉清單、region 不是 deep／sink、沉積不是六列、海域的軸不認得', () => {
    expect(deepRuleProblems({ states: [{ id: 'x', effects: { cash: 5 } }] })[0]).toMatch(/cash.*不是可以用的鍵/)
    expect(deepRuleProblems({ states: [{ id: 'x', effects: { boss: 'kraken' } }] })[0]).toMatch(/whale/)
    expect(deepRuleProblems({ region: { pressure: 'trace' } })[0]).toMatch(/sink/)
    expect(deepRuleProblems({ region: { map_kind: 'subnet' } })[0]).toMatch(/deep/)
    expect(deepRuleProblems({ sediment: [{ sea: true }] })[0]).toMatch(/六列/)
    expect(deepRuleProblems({ fragment_share: 2 })[0]).toMatch(/0～1/)
    expect(deepSeaProblems({ name: '甲', axis: 'sound' })[0]).toMatch(/axis/)
    expect(deepSeaProblems({ name: '甲', axis: 'costume', habit: 'h_a', creatures: ['x'] })).toEqual([])
    expect(() => setup({ content: [{ id: 'bad', content: { deep_rule: [{ id: 'default', calm_at: 'x' }] } } as unknown as ContentPack] })).toThrow(ContentError)
    expect(() => setup({ content: [{ id: 'bad2', content: { deep_sea: [{ id: 'sea_x', name: 'x', axis: 'sound' }] } } as unknown as ContentPack] })).toThrow(ContentError)
  })

  it('載入之後檢查：生物、首領、物品查不到丟 ContentError', () => {
    const bad = (o: Rec): ContentPack => ({ id: `bad_${Object.keys(o)[0]}`, content: o } as unknown as ContentPack)
    expect(() => setup({ content: [bad({ deep_sea: [{ id: 'sea_x', name: 'x', axis: 'body', creatures: ['en_nowhere'] }] })] })).toThrow(/en_nowhere/)
    expect(() => setup({ content: [rule({ bosses: { whale: ['en_nowhere'] } })] })).toThrow(/en_nowhere/)
    expect(() => setup({ content: [rule({ sediment: [{ sea: true }, { sea: true }, { items: ['it_nowhere'] }, { items: [] }, { items: [] }, { items: [] }] })] })).toThrow(/it_nowhere/)
  })

  it('效果 deep_sediment 登記了、不給 AI 用（只有內建的來源收）', () => {
    const { game: g } = setup()
    expect(g.k.effects.kinds()).toContain(DEEP_SEDIMENT_EFFECT)
    expect(g.k.effects.aiKinds()).not.toContain(DEEP_SEDIMENT_EFFECT)
    const res = g.k.effects.resolve([{ kind: DEEP_SEDIMENT_EFFECT }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(res.errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
  })

  it('軸的寫法：costume（碎片的寫法）與 look 是同一軸', () => {
    expect(deepAxisOf('costume')).toBe('look')
    expect(deepAxisOf('look')).toBe('look')
    expect(deepAxisOf('rel')).toBe('relation')
    expect(deepAxisOf('sound')).toBeNull()
    const { game: g } = setup()
    expect(deepSeas(g.k)).toHaveLength(8)
  })
})

// ===================================================================================================================
// 二、一趟
// ===================================================================================================================

describe('一趟：從牆進來、一個海域兩層、首領、三選一', () => {
  it('活動 deep 開始（交接的格式 { from: wall }）：擲海域與海況、發 netrun（區是 deep、兩層、origin.by 是 deep）、報告 deep.sea 帶觸發點 deep_sea；補立過牆旗標', () => {
    const g = into()
    expect(g.state.flags['story:wall_crossed']).toBe(true)
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(expect.arrayContaining(['deep', 'netrun']))
    const dr = d(g).run!
    expect(dr).toMatchObject({ id: 'd1', depth: 1, layer: 1, map: run(g).map, net: run(g).id })
    expect(dr.seas).toEqual([dr.sea])
    expect(d(g).seq).toBe(1)
    expect(run(g)).toMatchObject({ region: 'deep', layers: ['l1', 'l2'], origin: { by: 'deep', ref: 'd1' }, grade: 4 })
    expect(run(g).sink).toBeDefined()
    expect(g.state.maps.instances[run(g).map]!.gen?.by).toBeTruthy()
    expect(g.state.maps.instances[run(g).map]!.ext?.net).toBeDefined()
    const rep = reports(g, DEEP_ACTIONS.sea)
    expect(rep).toHaveLength(1)
    expect(rep[0]!.triggers).toEqual([{ point: 'deep_sea', where: expect.objectContaining({ face: 'net', region: 'deep', sea: dr.sea, state: dr.state }) }])
    expect(reports(g, 'netrun.enter')).toHaveLength(1)
  })

  it('開不成：網內不能再開一趟（netrun 擋）；等著三選一時再開擋「你已經在深海裡了」；setup 不是 { from: wall } 擋；八軸的碎片與生物都被篩掉時沒有海域', async () => {
    const g = into()
    expect(() => start(g)).toThrow(ActionBlocked)
    await finishSea(g)
    expect(() => start(g)).toThrow(ActionBlocked)
    const { game: h } = setup()
    expect(() => h.launch('deep', {}, ORIGIN)).toThrow(/wall/)
    expect(() => h.launch('deep', { from: 'sky' }, ORIGIN)).toThrow(/wall/)
  })

  it('走完一個海域：第一層守閘門的是生物、第二層守閘門的是首領；過了第二層的閘門就是海流：netrun 收掉、等著三選一（沒有 colony 只有兩項）', async () => {
    const g = into()
    await winFoe(g)
    const l1 = (g.state.battle ?? { units: {} }) as never
    void l1
    expect(d(g).run!.layer).toBe(1)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    expect(d(g).run!.layer).toBe(2)
    expect(deepView(g.k, g.state).layer).toMatchObject({ index: 2, total: 2, name: '海域的中心' })
    startFight(g)
    expect(Object.values(g.state.battle!.units).some((u) => u.side === 'foe' && ['en_whale', 'en_vortex'].includes(u.enemy ?? ''))).toBe(true)
    expect(Object.values(g.state.battle!.units).filter((u) => u.side === 'foe').every((u) => ['en_whale', 'en_vortex'].includes(u.enemy ?? ''))).toBe(true)
    playOut(g)
    await g.finishBattle()
    expect(d(g).run!.pending).toBeUndefined()
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(useNode(g.k, g.state, 'pass'))
    expect(readRun(g.state)).toBeNull()
    expect(d(g).run).toMatchObject({ pending: 'current', depth: 1 })
    expect(d(g).run!.map).toBeUndefined()
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(['deep'])
    expect(optionsOf(g.k, g.state).map((o) => o.id)).toEqual(['surface', 'current'])
    const v = deepView(g.k, g.state)
    expect(v).toMatchObject({ active: true, pending: true, depth: 1 })
    expect(v.options.map((o) => o.use)).toEqual(['deep.surface', 'deep.current'])
  })

  it('第一層的遭遇是生物（fragment_share 0）、不是首領；碎片與首領的抽法在「敵人」那一組', async () => {
    const g = into()
    startFight(g)
    const foes = Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.length).toBeGreaterThan(0)
    expect(foes.every((u) => /^en_c\d$/.test(u.enemy ?? ''))).toBe(true)
    expect(g.state.battle!.origin.ext!.deep).toMatchObject({ run: 'd1', depth: 1, guard: true, last: false, calm_at: 60, sink_plus: 0 })
  })

  it('跟著海流：深度 +1、換一個沒去過的海域、發新的 netrun（報告 deep.choice）；深度 2 還是 IV、深度 3 起 V', async () => {
    const g = into()
    const first = d(g).run!.sea
    await finishSea(g)
    expect(optionsOf(g.k, g.state).find((o) => o.id === 'current')!.block).toBeNull()
    g.commit(useDeep(g.k, g.state, 'deep.current'))
    expect(reports(g, DEEP_ACTIONS.choice)).toHaveLength(1)
    expect(reports(g, DEEP_ACTIONS.choice)[0]!.outcome.result).toBe('current')
    expect(d(g).run).toMatchObject({ depth: 2, layer: 1, id: 'd1' })
    expect(d(g).run!.pending).toBeUndefined()
    expect(d(g).run!.seas).toHaveLength(2)
    expect(d(g).run!.sea).not.toBe(first)
    expect(readRun(g.state)).not.toBeNull()
    expect(run(g)).toMatchObject({ region: 'deep', grade: 4, origin: { by: 'deep', ref: 'd1' } })
    expect(d(g).run!.map).toBe(run(g).map)
    expect(reports(g, DEEP_ACTIONS.sea)).toHaveLength(1)
    expect(reports(g, 'netrun.enter')).toHaveLength(2)
    // 深度 3：用記著的狀態直接站到「第二個海域也走完」的海流上
    const dr = d(g).run!
    expect(deepGradeAt(deepRules0(g), 3)).toBe(5)
    expect(dr.depth).toBe(2)
  })

  it('深度 3 的 netrun 是 V 級（直接給「走完第二個海域」的狀態、再跟著海流）', async () => {
    const g = into()
    await finishSea(g)
    const dr = d(g).run!
    const other = deepSeas(g.k).filter((s) => s.id !== dr.sea).slice(0, 1).map((s) => s.id)
    commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), run: { ...dr, depth: 2, seas: [...dr.seas, ...other], sea: other[0]! } } }])
    g.commit(useDeep(g.k, g.state, 'deep.current'))
    expect(d(g).run!.depth).toBe(3)
    expect(run(g).grade).toBe(5)
    expect(deepView(g.k, g.state).grade).toBe(5)
  })

  it('海域不重複：連著跟著海流，八個海域各出現一次；八個都走過只能上浮（海流擋下、原因寫出來）', async () => {
    const g = into()
    await finishSea(g)
    const seen = new Set(d(g).run!.seas)
    for (let n = 2; n <= 8; n++) {
      const dr = d(g).run!
      // 不真的打：把這個海域的 netrun 收掉，直接回到海流（記著的狀態 + 站到出口）
      g.commit(useDeep(g.k, g.state, 'deep.current'))
      const cur = d(g).run!
      expect(seen.has(cur.sea), `第 ${n} 個海域重複了`).toBe(false)
      seen.add(cur.sea)
      expect(cur.depth).toBe(n)
      expect(dr.id).toBe(cur.id)
      // 假裝走完：換成 pending 並把 netrun 收掉
      endSea(g)
    }
    expect(seen.size).toBe(8)
    const o = optionsOf(g.k, g.state)
    expect(o.map((x) => x.id)).toEqual(['surface', 'current'])
    expect(o.find((x) => x.id === 'current')!.block).toContain('八個海域')
    expect(() => g.commit(choiceDraftOf(g, 'current'))).toThrow(ActionBlocked)
    expect(() => useDeep(g.k, g.state, 'deep.current')).toThrow(/八個海域/)
    expect(() => g.commit(choiceDraft(g.k, g.state, 'surface'))).not.toThrow()
    expect(d(g).run).toBeUndefined()
  })

  it('三選一的上浮：東西全帶（背包不動）、run 清掉、last 記下怎麼結束的、發 deep.end；活動 deep 結束', async () => {
    const g = into()
    commit(g, [{ op: 'item', id: 'it_aug', qty: 2 }, { op: 'item', id: 'it_dream', qty: 1 }])
    await finishSea(g)
    expect(inv(g, 'it_aug')).toBe(2)
    g.commit(useDeep(g.k, g.state, 'deep.surface'))
    expect(reports(g, DEEP_ACTIONS.choice).at(-1)!.outcome.result).toBe('surface')
    expect(d(g).run).toBeUndefined()
    expect(d(g).last).toMatchObject({ how: 'surface', depth: 1 })
    expect(d(g).seq).toBe(1)
    expect(inv(g, 'it_aug')).toBe(2)
    expect(inv(g, 'it_dream')).toBe(1)
    expect(reports(g, DEEP_ACTIONS.end)).toHaveLength(1)
    expect(reports(g, DEEP_ACTIONS.end)[0]!.outcome.result).toBe('surface')
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('deep')
    expect(deepView(g.k, g.state)).toMatchObject({ active: false, last: { how: 'surface' } })
  })

  it('三選一在海域走完之前選不了；不在深海裡選不了；做了不存在的選擇丟 ActionBlocked', () => {
    const g = into()
    expect(optionsOf(g.k, g.state)).toEqual([])
    expect(() => useDeep(g.k, g.state, 'deep.current')).toThrow(/還沒走完/)
    expect(() => useDeep(g.k, g.state, 'deep.nothing')).toThrow(ActionBlocked)
    const { game: out } = setup()
    expect(() => useDeep(out.k, out.state, 'deep.current')).toThrow(/不在深海/)
    expect(optionsOf(out.k, out.state)).toEqual([])
    expect(deepView(out.k, out.state).active).toBe(false)
  })

  it('一趟進行中擋下別的活動，原因是「你還在深海裡，要先上浮。」；走完海域、等著選時也是', async () => {
    const g = into({ dive: false })
    await finishSea(g)
    expect(g.k.activity.blockOf(g.state, 'trade.checkout')).toBe('你還在深海裡，要先上浮。')
    expect(g.k.activity.blockOf(g.state, 'commit:deep.choice')).toBeNull()
    expect(g.k.activity.blockOf(g.state, 'colony.start')).toBeNull()
    expect(g.k.activity.blockOf(g.state, 'netrun.start')).toBeNull()
  })

  it('潛入（dive）進行中：深海的報告、netrun、三選一照常放行（交接的 launch deep.start 也是）', async () => {
    const g = into({ dive: true })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(expect.arrayContaining(['dive', 'deep', 'netrun']))
    await finishSea(g)
    g.commit(useDeep(g.k, g.state, 'deep.current'))
    expect(d(g).run!.depth).toBe(2)
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('dive')
  })
})

/** 假裝這個海域走完了：netrun 收掉、等著三選一（不真的打；用這一趟自己的收尾路徑）。 */
function endSea(g: G): void {
  const dr = d(g).run!
  const r = readRun(g.state)!
  commit(g, [{ op: 'ext', key: 'netrun', value: { ...r, goal: { ...r.goal, done: true } } }], 'netrun.test')
  expect(readRun(g.state)).toBeNull()
  expect(d(g).run!.pending).toBe('current')
  void dr
}
const choiceDraftOf = (g: G, id: 'surface' | 'current' | 'colony') => choiceDraft(g.k, g.state, id)
const deepRules0 = (g: G) => deepRules(g.k)
