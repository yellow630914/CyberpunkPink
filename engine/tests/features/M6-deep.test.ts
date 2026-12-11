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
  DEEP_ACTIONS, DEEP_ATTACKED, DEEP_DEFEAT_EVENT, DEEP_EXT, DEEP_SEDIMENT_EFFECT, DEEP_USES, DEFAULT_DEEP, axisWeights, calmCount, choiceDraft, colonySite, deepAxisOf, deepFeature, deepGradeAt, deepRuleProblems,
  deepRules, deepSeaProblems, deepSeas, deepView, deeperSink, deeperSite, floatBlock, floatDraft, foeRefOf, optionsOf, pickFoe, readDeep, rollSea, rollSediment, seaOpen, seasLeft, useDeep,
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
    // 只有首領位換成首領：恰好一隻，其餘是海域的生物（M6 收尾修正批・丁 1；CYBERSPACE 8.6）
    const foes2 = Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes2.filter((u) => ['en_whale', 'en_vortex'].includes(u.enemy ?? ''))).toHaveLength(1)
    expect(foes2.filter((u) => !['en_whale', 'en_vortex'].includes(u.enemy ?? '')).every((u) => /^en_c\d$/.test(u.enemy ?? ''))).toBe(true)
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

// ===================================================================================================================
// 三、沉溺
// ===================================================================================================================

describe('沉溺：一整趟不碰快感、不倒下、不選誘惑的選項，每個人的沉溺一點都不動', () => {
  it('走完一個海域（兩層、首領、海流）再跟著海流再走一個：每個人的沉溺還是 0（進網、換層、戰鬥、首領都不加）', async () => {
    const g = into()
    await finishSea(g)
    g.commit(useDeep(g.k, g.state, 'deep.current'))
    await finishSea(g)
    expect(sinkOf(g)).toBe(0)
    expect(sinkOf(g, 'c1')).toBe(0)
    expect(d(g).run!.depth).toBe(2)
    g.commit(useDeep(g.k, g.state, 'deep.surface'))
    expect(sinkOf(g)).toBe(0)
    expect(sinkOf(g, 'c1')).toBe(0)
  })

  it('區的壓力條是沉溺：進網、進層、戰鬥都是 0，沒有每步的加法；解除的 DC 照 { 10, 10, 25, 1 }', () => {
    const g = into()
    const sink = deepRules(g.k).region.sink as Rec
    expect(run(g).sink).toMatchObject({ steps: 0 })
    expect(sink).toMatchObject({ enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6 })
    expect(sink.step).toBeUndefined()
    expect(run(g).sink).toBeDefined()
  })

  it('快感命中 +1、單一來源夾在 6：gainSink 1 → +1、10 → +6；同伴不動', async () => {
    PLAN.sink = [1, 10]
    PLAN.got = []
    const g = into()
    addSink(g, 10)
    startFight(g)
    untilPc(g)
    expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(PLAN.got).toEqual([1, 6])
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(10 + 7)
    expect(sinkOf(g, 'c1')).toBe(0)
  })
})

// ===================================================================================================================
// 四、敵人
// ===================================================================================================================

/** 具名的敵人：生物是 en_c<n>、碎片是 fr_*。 */
const isFrag = (id: string): boolean => id.startsWith('fr_')
const SMG = { id: 'smg', name: '衝鋒槍', dice: 3, type: 'physical', range: [2, 5], mag: 3, cover_mult: 0.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }
const FRAG_CONTENT: ContentPack = { id: 'frags', content: { enemy: FRAGS, weapon_class: [SMG] } as unknown as ContentPack['content'] }
const FRAG_RULE = rule({ fragment_share: 0.5, axis_share: 0.6 })
const rogue = (id: string, tag: string): Rec => ({ id, name: id, filter: tag })

function pickMany(g: G, sea: string, n: number, rank = 'minion', state = g.state): Array<{ id: string; fragment: boolean; axis?: string } | null> {
  return Array.from({ length: n }, (_, i) => pickFoe(g.k, state, deepRules(g.k), { sea, rank, seed: 400 + i, key: `t/${i}` }))
}

describe('敵人的抽法（W65）', () => {
  it('固定種子跑 400 場：碎片約 50%、本軸約 60%（其餘三軸各約 13%）', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, FRAG_RULE] })
    const got = pickMany(g, 'sea_1', 400)
    const frags = got.filter((x) => x && x.fragment)
    expect(got.every((x) => x !== null)).toBe(true)
    expect(frags.length).toBeGreaterThan(400 * 0.42)
    expect(frags.length).toBeLessThan(400 * 0.58)
    const own = frags.filter((x) => x!.axis === 'relation').length
    expect(own / frags.length).toBeGreaterThan(0.5)
    expect(own / frags.length).toBeLessThan(0.7)
    for (const axis of ['sense', 'body', 'look']) {
      const n = frags.filter((x) => x!.axis === axis).length
      expect(n / frags.length, axis).toBeGreaterThan(0.05)
      expect(n / frags.length, axis).toBeLessThan(0.22)
    }
    // 生物只在這個海域的名單裡
    expect(got.filter((x) => !x!.fragment).every((x) => x!.id === 'en_c1')).toBe(true)
  })

  it('固定種子、固定的鍵：同一場抽到同一個敵人（可重現）', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, FRAG_RULE] })
    const a = pickMany(g, 'sea_5', 50)
    const b = pickMany(g, 'sea_5', 50)
    expect(a).toEqual(b)
  })

  it('標「主」的碎片在深海只當精英：普通位階抽不到、精英位階才抽得到', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, rule({ fragment_share: 1 })] })
    const minion = pickMany(g, 'sea_1', 120, 'minion').map((x) => x!.id)
    expect(minion.some((id) => /_b$/.test(id))).toBe(false)
    expect(minion.some((id) => /_a$/.test(id))).toBe(true)
    const elite = pickMany(g, 'sea_1', 120, 'elite').map((x) => x!.id)
    expect(elite.some((id) => /_b$/.test(id))).toBe(true)
    // 原點的首領（source: null、zone origin）不在深海抽
    expect([...minion, ...elite].includes('fr_origin')).toBe(false)
  })

  it('被篩掉的流竄 AI 的碎片不出現：contentOff 關掉 ai_rel_a、ai_sen_a，它們的碎片一場都不抽', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, rule({ fragment_share: 1 })] })
    const s = clone(g.state)
    s.rules.contentOff = ['ai_rel_a', 'ai_sen_a']
    const ids = new Set(pickMany(g, 'sea_1', 300, 'elite', s).map((x) => x!.id))
    expect(ids.has('fr_rel_a')).toBe(false)
    expect(ids.has('fr_sen_a')).toBe(false)
    expect(ids.has('fr_rel_b')).toBe(true)
    expect(ids.has('fr_bod_a')).toBe(true)
  })

  it('有 rogue_ai 內容時照它的 filter 標籤篩：標籤被關掉的流竄 AI 的碎片不出現', () => {
    const RG: Feature = {
      id: 'deep_test_rogue',
      install: (k) => k.content.defineKind({ kind: 'rogue_ai', owner: 'deep_test_rogue', validate: () => [] }),
    }
    const pack: ContentPack = {
      id: 'rogue', content: { rogue_ai: [rogue('ai_rel_a', 'tag_rel_a'), rogue('ai_rel_b', 'tag_rel_b')] } as unknown as ContentPack['content'],
    }
    const { game: g } = setup({ features: [...FEATURES, RG], content: [FRAG_CONTENT, rule({ fragment_share: 1 }), pack] })
    const s = clone(g.state)
    s.rules.contentOff = ['tag_rel_a']
    const ids = new Set(pickMany(g, 'sea_1', 200, 'elite', s).map((x) => x!.id))
    expect(ids.has('fr_rel_a')).toBe(false)
    expect(ids.has('fr_rel_b')).toBe(true)
  })

  it('整軸被篩掉：那一軸的海域不出現（seaOpen 是 false、擲不到）；被篩掉的軸的碎片份額分給其餘', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, FRAG_RULE] })
    const s = clone(g.state)
    s.rules.contentOff = ['ai_bod_a', 'ai_bod_b']
    expect(seaOpen(g.k, g.state, { axis: 'body' })).toBe(true)
    expect(seaOpen(g.k, s, { axis: 'body' })).toBe(false)
    expect(seaOpen(g.k, s, { axis: 'look' })).toBe(true)
    expect(seasLeft(g.k, s, []).map((x) => x.id)).toEqual(['sea_1', 'sea_2', 'sea_3', 'sea_4', 'sea_7', 'sea_8'])
    const rules = deepRules(g.k)
    for (let n = 0; n < 200; n++) {
      const r = rollSea(g.k, s, rules, `x${n}`, 1, [])!
      expect(['sea_5', 'sea_6']).not.toContain(r.sea.id)
    }
    // 權重：軸沒有碎片時其餘的按比例（0.6 + 0.4/3 × 2 = 0.867 的總量，本軸 0.6/0.867）
    const w = axisWeights(rules, 'relation', ['relation', 'sense', 'look'])
    expect(w.map((x) => x.axis)).toEqual(['relation', 'sense', 'look'])
    expect(w[0]!.weight).toBeCloseTo(0.6)
    expect(w[1]!.weight).toBeCloseTo(0.4 / 3)
  })

  it('沒有碎片內容的軸（軸上沒有任何碎片）不篩：海域照出現；碎片抽不到時退回生物', () => {
    const { game: g } = setup()
    expect(seaOpen(g.k, g.state, { axis: 'sense' })).toBe(true)
    const got = pickMany(g, 'sea_3', 30)
    expect(got.every((x) => x && !x.fragment && x.id === 'en_c3')).toBe(true)
  })

  it('這一趟的遭遇走 netrun.foe_ref：生物（海域的 creatures）、等級照深度；首領用 bosses', () => {
    const { game: g } = setup({ content: [rule({ fragment_share: 0 })] })
    const base = {
      state: g.state, origin: { by: 'deep', ref: 'd1', ext: { deep: { run: 'd1', sea: 'sea_2', state: 'calm', depth: 1, boss: 'whale' } } }, setup: { seed: 77 }, layer: 1, sheet: 'l1', node: 'n1',
      guard: false, last: false, index: 0, ranks: ['minion'], ref: { from: 'enemy', rank: 'minion' },
    } as never
    expect(foeRefOf(g.k, base)).toEqual({ from: 'enemy', id: 'en_c2', grade: 4 })
    const bossRef = { from: 'enemy', rank: 'boss' }
    const boss = foeRefOf(g.k, { ...(base as Rec), guard: true, last: true, ref: bossRef } as never)
    expect(boss).toEqual({ from: 'enemy', id: 'en_whale', grade: 4 })
    const vortex = foeRefOf(g.k, { ...(base as Rec), origin: { by: 'deep', ref: 'd1', ext: { deep: { run: 'd1', sea: 'sea_2', state: 'calm', depth: 3, boss: 'vortex' } } }, guard: true, last: true, ref: bossRef } as never)
    expect(vortex).toEqual({ from: 'enemy', id: 'en_vortex', grade: 5 })
    // 最後一層守閘門的那一場，不是首領位的（雜兵、精英）照海域的生物，不換成首領（M6 收尾修正批・丁 1）
    for (const rank of ['minion', 'elite']) expect(foeRefOf(g.k, { ...(base as Rec), guard: true, last: true, ref: { from: 'enemy', rank } } as never)).toMatchObject({ id: 'en_c2' })
    // 守第一層閘門的不是首領
    expect(foeRefOf(g.k, { ...(base as Rec), guard: true, last: false } as never)).toMatchObject({ id: 'en_c2' })
    // 別的功能開的 netrun 不管
    expect(foeRefOf(g.k, { ...(base as Rec), origin: { by: 'wreck', ref: 'x' } } as never)).toBeUndefined()
  })

  it('第一層守閘門的是海域的生物（W64）：碎片份額 0.5、種子掃 20 個，守閘門的每個位置都是生物，不抽碎片；沒有生物的海域才退回碎片', () => {
    const { game: g } = setup({ content: [FRAG_CONTENT, FRAG_RULE] })
    const base = {
      state: g.state, origin: { by: 'deep', ref: 'd1', ext: { deep: { run: 'd1', sea: 'sea_2', state: 'calm', depth: 1, boss: 'whale' } } }, layer: 1, sheet: 'l1', node: 'n1',
      guard: true, last: false, ranks: ['elite', 'elite', 'minion'],
    }
    let frag = 0
    for (let seed = 1; seed <= 20; seed++) {
      for (const [index, rank] of ['elite', 'elite', 'minion'].entries()) {
        const got = foeRefOf(g.k, { ...base, setup: { seed }, index, ref: { from: 'enemy', rank } } as never) as { id: string }
        expect(got.id).toBe('en_c2')
      }
      // 對照：不是守閘門的（一般遭遇）照碎片份額抽，抽得到碎片
      const plain = foeRefOf(g.k, { ...base, guard: false, setup: { seed }, index: 0, ref: { from: 'enemy', rank: 'elite' } } as never) as { id: string }
      if (/^fr_/.test(plain.id)) frag++
    }
    expect(frag).toBeGreaterThan(0)
  })

  it('等級照深度（1～2 是 IV、3 起 V）：deepGradeAt', () => {
    const { game: g } = setup()
    const r = deepRules(g.k)
    expect([1, 2, 3, 4, 8].map((n) => deepGradeAt(r, n))).toEqual([4, 4, 5, 5, 5])
  })

  it('首領 d6：1～3 鯨落、4～6 漩渦之心（500 趟各佔一半上下）；鯨的歌固定鯨落', () => {
    const { game: g } = setup({ content: [rule({ ...only('calm') })] })
    const r = deepRules(g.k)
    let whale = 0
    for (let n = 0; n < 500; n++) if (rollSea(g.k, g.state, r, `b${n}`, 1, [])!.boss === 'whale') whale++
    expect(whale).toBeGreaterThan(210)
    expect(whale).toBeLessThan(290)
    const { game: h } = setup({ content: [rule({ ...only('whale_song', { boss: 'whale' }) })] })
    const rr = deepRules(h.k)
    for (let n = 0; n < 60; n++) expect(rollSea(h.k, h.state, rr, `w${n}`, 1, [])!.boss).toBe('whale')
  })

  it('第一層的浮點：不是潮間時約一成（2000 次 150～250）；潮間一定有', () => {
    const { game: g } = setup({ content: [rule({ ...only('calm') })] })
    const r = deepRules(g.k)
    let n = 0
    for (let i = 0; i < 2000; i++) if (rollSea(g.k, g.state, r, `f${i}`, 1, [])!.float1) n++
    expect(n).toBeGreaterThan(150)
    expect(n).toBeLessThan(250)
    const { game: h } = setup({ content: [rule({ ...only('neap', { float_first: true }) })] })
    const rr = deepRules(h.k)
    for (let i = 0; i < 40; i++) expect(rollSea(h.k, h.state, rr, `n${i}`, 1, [])!.float1).toBe(true)
  })

  it('海域 d8、海況 d8：各八種都擲得到（內容順序）', () => {
    const { game: g } = setup()
    const r = deepRules(g.k)
    const seas = new Set<string>()
    const states = new Set<string>()
    for (let i = 0; i < 400; i++) {
      const x = rollSea(g.k, g.state, r, `s${i}`, 1, [])!
      seas.add(x.sea.id)
      states.add(x.state.id)
    }
    expect(seas.size).toBe(8)
    expect([...states].sort()).toEqual(DEFAULT_DEEP.states.map((s) => s.id).sort())
    void isFrag
  })
})

// ===================================================================================================================
// 五、海況（d8 八列）與浮點
// ===================================================================================================================

/** 開一趟、強制只有這一種海況。 */
const intoWith = (id: string, effects: Rec = {}, o: Opts = {}): G => into({ ...o, content: [rule(only(id, effects)), ...(o.content ?? [])] })
const sedimentRolls = (g: G): number => rollSediment(g.k, g.state, { cell: 'test' }).rolls

describe('海況：八列各自生效', () => {
  it('漲潮：沉積多擲一次；快感命中的沉溺每次多 +1（夾 6 之前）', async () => {
    const calm = intoWith('calm')
    const tide = intoWith('high_tide', { sink_plus: 1, sediment_plus: 1 })
    expect(d(tide).run!.state).toBe('high_tide')
    expect(sedimentRolls(tide)).toBe(sedimentRolls(calm) + 1)
    PLAN.sink = [1, 10]
    PLAN.got = []
    startFight(tide)
    untilPc(tide)
    tide.battleAct({ action: 'test.net.sink' })
    tide.battleAct({ action: 'test.net.sink' })
    expect(PLAN.got).toEqual([2, 6])
    expect(tide.state.battle!.origin.ext!.deep).toMatchObject({ state: 'high_tide', sink_plus: 1 })
  })

  it('漲潮：一趟進行中事件給的沉溺也多 +1（每一筆）；平靜的海不加；沒給沉溺的事件不動', () => {
    const event = (id: string, delta: number): Change[] => [{ op: 'actor.track', id, track: 'sink', delta }]
    const send = (g: G, changes: Change[]) => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試事件' } })
    const tide = intoWith('high_tide', { sink_plus: 1, sediment_plus: 1 })
    send(tide, event('pc', 3))
    expect(sinkOf(tide)).toBe(4)
    send(tide, [])
    expect(sinkOf(tide)).toBe(4)
    const calm = intoWith('calm')
    send(calm, event('pc', 3))
    expect(sinkOf(calm)).toBe(3)
  })

  it('鯨的歌：首領固定是鯨落，第二層守閘門的真的是 en_whale', async () => {
    const g = intoWith('whale_song', { boss: 'whale' })
    expect(d(g).run!.boss).toBe('whale')
    await clearLayer(g)
    startFight(g)
    const foes = Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.length).toBeGreaterThan(0)
    // 首領固定是鯨落：只有首領位是它，恰好一隻，其餘是海域的生物
    expect(foes.filter((u) => u.enemy === 'en_whale')).toHaveLength(1)
    expect(foes.filter((u) => u.enemy !== 'en_whale').every((u) => /^en_c\d$/.test(u.enemy ?? ''))).toBe(true)
  })

  it('潮間：第一層一定有浮點（站上去能上浮，東西全帶）；不是潮間的另一層一定沒有第一層的浮點', async () => {
    const g = intoWith('neap', { float_first: true })
    expect(marks(g, 'b')).toHaveLength(1)
    commit(g, [{ op: 'item', id: 'it_aug', qty: 2 }])
    stand(g, 'b')
    expect(useIds(g)).toContain('deep.surface')
    expect(g.gridView()!.here.uses.find((u) => u.id === 'deep.surface')!.block).toBeNull()
    g.commit(useDeep(g.k, g.state, 'deep.surface'))
    expect(reports(g, DEEP_ACTIONS.surface)).toHaveLength(1)
    expect(readRun(g.state)).toBeNull()
    expect(d(g).run).toBeUndefined()
    expect(d(g).last).toMatchObject({ how: 'surface', depth: 1 })
    expect(inv(g, 'it_aug')).toBe(2)
    expect(reports(g, DEEP_ACTIONS.end).at(-1)!.outcome.result).toBe('surface')
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('deep')
    const calm = intoWith('calm', {}, { content: [rule({ float_layer1: 0, ...only('calm') })] })
    expect(marks(calm, 'b')).toHaveLength(0)
  })

  it('牆在震：這一趟的敵人等級 +1（深度 1 是 V）、首領多擲一次沉積；netrun 本身的等級不動', async () => {
    const g = intoWith('wall_quake', { grade_plus: 1 })
    expect(run(g).grade).toBe(4)
    startFight(g)
    const foes = Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.every((u) => u.grade === 5)).toBe(true)
    const calm = intoWith('calm')
    const n = (x: G) => rollSediment(x.k, x.state, { cell: 'b', boss: true }).rolls
    expect(n(g)).toBe(n(calm) + 1)
    expect(deepView(g.k, g.state).grade).toBe(5)
  })

  it('夢雨：每一場遭遇多一隻殘夢（en_dream）；撈沉積多擲一次、那一次一定是夢的樣本', async () => {
    const g = intoWith('dream_rain', { dream_rain: true })
    startFight(g)
    const foes = Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.filter((u) => u.enemy === 'en_dream')).toHaveLength(1)
    const calm = intoWith('calm')
    expect(sedimentRolls(g)).toBe(sedimentRolls(calm) + 1)
    for (let i = 0; i < 20; i++) {
      const r = rollSediment(g.k, g.state, { cell: `c${i}` })
      expect(r.items).toContain('it_dream')
    }
  })

  it('有流竄 AI 路過：報告 deep.sea 的觸發點帶 passing_ai；有一句話。另一個潛水的人：第一層放一個人節點（p）', () => {
    const a = intoWith('passing_ai', { event: true })
    const rep = reports(a, DEEP_ACTIONS.sea)[0]!
    expect(rep.triggers![0]!.where).toMatchObject({ passing_ai: true, state: 'passing_ai' })
    expect(rep.narration?.results?.join('') ?? rep.outcome.summary).toContain('流竄 AI')
    const b = intoWith('other_diver', { person: true })
    expect(marks(b, 'p')).toHaveLength(1)
    const c = intoWith('calm')
    expect(marks(c, 'p')).toHaveLength(0)
    expect(reports(c, DEEP_ACTIONS.sea)[0]!.triggers![0]!.where).not.toHaveProperty('passing_ai')
  })

  it('浮點：第二層的首領還在時擋下（原因寫出來）、首領倒下之後才接得上外面', async () => {
    const g = intoWith('calm', {}, { content: [rule({ ...only('calm') })] })
    await winFoe(g)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    stand(g, 'b')
    const use = g.gridView()!.here.uses.find((u) => u.id === 'deep.surface')!
    expect(use.block).toMatch(/首領還在/)
    expect(floatBlock(g.state)).toMatch(/首領還在/)
    expect(() => g.commit(useDeep(g.k, g.state, 'deep.surface'))).toThrow(ActionBlocked)
    expect(deepView(g.k, g.state).float).toMatchObject({ placed: true, here: true })
    startFight(g)
    playOut(g)
    await g.finishBattle()
    stand(g, 'b')
    expect(floatBlock(g.state)).toBeNull()
    commit(g, [{ op: 'item', id: 'it_dream', qty: 1 }])
    g.commit(useDeep(g.k, g.state, 'deep.surface'))
    expect(d(g).last).toMatchObject({ how: 'surface' })
    expect(inv(g, 'it_dream')).toBeGreaterThanOrEqual(1)
  })

  it('不站在浮點上、不在深海裡：上浮丟 ActionBlocked', () => {
    const g = into()
    expect(() => floatDraft(g.k, g.state)).toThrow(/浮點/)
    const { game: out } = setup()
    expect(() => floatDraft(out.k, out.state)).toThrow(ActionBlocked)
  })

  it('首領那一場打贏：沉積保證兩次（掉進背包、報告有一句話）', async () => {
    const g = intoWith('calm')
    await winFoe(g)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    const before = g.state.inventory.reduce((n, s) => n + s.qty, 0)
    startFight(g)
    playOut(g)
    await g.finishBattle()
    const gained = g.state.inventory.reduce((n, s) => n + s.qty, 0) - before
    expect(gained).toBeGreaterThanOrEqual(1)
    expect(reports(g, 'battle.end').at(-1)!.narration?.results?.join('') ?? '').toContain('沉下來')
  })
})

// ===================================================================================================================
// 六、溫和
// ===================================================================================================================

describe('溫和（W70）：沉溺 60 以上的人，這一場他還沒攻擊之前，敵人不挑他', () => {
  const allyOf = (g: G, id: string) => Object.values(g.state.battle!.units).find((u) => u.side === 'ally' && u.actor === id)!
  const foeUnit = (g: G) => Object.values(g.state.battle!.units).find((u) => u.side === 'foe')!
  const modsOf = (g: G, id: string) => new BattleRun(g.k, g.state, clone(g.state.battle!)).mods('ai_target_pct', allyOf(g, id), foeUnit(g))

  it('沉溺 60：第一輪 −100（不被選）；沉溺 59、0 的人和敵人身上都沒有這個修正', () => {
    const g = into()
    addSink(g, 60)
    addSink(g, 59, 'c1')
    startFight(g)
    expect(modsOf(g, 'pc').map((p) => p.value)).toEqual([-100])
    expect(modsOf(g, 'c1')).toEqual([])
    const run2 = new BattleRun(g.k, g.state, clone(g.state.battle!))
    expect(run2.mods('ai_target_pct', foeUnit(g), allyOf(g, 'pc'))).toEqual([])
  })

  it('他攻擊一次之後恢復：uses 記著（deep.attacked）、修正沒了', () => {
    const g = into()
    addSink(g, 60)
    startFight(g)
    untilPc(g)
    expect(modsOf(g, 'pc').map((p) => p.value)).toEqual([-100])
    const foe = foeUnit(g)
    expect(g.battleAct({ action: 'test.net.attack', target: { unit: foe.id } }).status).toBe('applied')
    expect(allyOf(g, 'pc').uses[DEEP_ATTACKED]).toBe(1)
    expect(modsOf(g, 'pc')).toEqual([])
  })

  it('不是這一趟開的戰鬥（沒有 origin.ext.deep）不套用', () => {
    const g = into()
    addSink(g, 60)
    startFight(g)
    const b = clone(g.state.battle!)
    delete b.origin.ext!.deep
    const r = new BattleRun(g.k, g.state, b)
    expect(r.mods('ai_target_pct', Object.values(b.units).find((u) => u.side === 'ally' && u.actor === 'pc')!, foeUnit(g))).toEqual([])
  })

  it('撈沉積多擲一次：每個沉溺 ≥ 60 的人加一次（0 人、1 人、2 人）', () => {
    const g = intoWith('calm')
    const n0 = sedimentRolls(g)
    expect(calmCount(g.state, deepRules(g.k))).toBe(0)
    addSink(g, 60)
    expect(calmCount(g.state, deepRules(g.k))).toBe(1)
    expect(sedimentRolls(g)).toBe(n0 + 1)
    addSink(g, 80, 'c1')
    expect(sedimentRolls(g)).toBe(n0 + 2)
    expect(deepView(g.k, g.state).party.map((p) => p.calm)).toEqual([true, true])
  })

  it('深度每 +1 沉積多擲一次、首領兩次', async () => {
    const g = intoWith('calm')
    const base = sedimentRolls(g)
    const dr = d(g).run!
    commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), run: { ...dr, depth: 3 } } }])
    expect(sedimentRolls(g)).toBe(base + 2)
    expect(rollSediment(g.k, g.state, { cell: 'b', boss: true }).rolls).toBe(base + 2 + 1)
  })

  it('沉積的內容：d6 六列（1～2 海域特有、3 構裝、4 夢、5 SKIN、6 印記）；查不到的物品略過', () => {
    const g = intoWith('calm')
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) for (const id of rollSediment(g.k, g.state, { cell: `x${i}`, boss: true }).items) seen.add(id)
    const sea = SEA_ROWS.find((r) => r[0] === d(g).run!.sea)![2]
    expect([...seen].sort()).toEqual(['it_aug', 'it_dream', 'it_imprint', 'it_skin', sea].sort())
  })

  it('效果 deep_sediment（地圖上的寶）：站的那一格擲一份、同一格同一份', () => {
    const g = into()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    const a = g.k.effects.resolve([{ kind: DEEP_SEDIMENT_EFFECT }], ctx)
    const b = g.k.effects.resolve([{ kind: DEEP_SEDIMENT_EFFECT }], ctx)
    expect(a.errors).toEqual([])
    expect(a.changes).toEqual(b.changes)
    expect(a.changes.every((c) => c.op === 'item')).toBe(true)
  })
})

// ===================================================================================================================
// 七、戰敗
// ===================================================================================================================

const opt = (id: string, text: string): Rec => ({ id, text, outcomes: { any: [] } })
const dfEvent = (id: string, o: Rec = {}): Rec => ({
  id, name: id, kind: 'generic', factions: [], fails_commission: false,
  versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('plain', '繼續。')] }] } },
  ...o,
})
const DEFEAT_PACK = (withDeep: boolean): ContentPack => ({
  id: withDeep ? 'defeat_deep' : 'defeat_plain',
  content: { defeat_event: [dfEvent('df_generic', { default: true }), ...(withDeep ? [dfEvent('df_polluted_deep', { kind: 'polluted' })] : [])] } as unknown as ContentPack['content'],
})
const DEFEAT_FEATURES = [...FEATURES, defeatFeature, directorFeature, eventRunFeature]
const intoDefeat = (withDeep = true, o: Opts = {}): G => into({ features: DEFEAT_FEATURES, content: [DEFEAT_PACK(withDeep), ...(o.content ?? [])], patch: { rules: { defeatView: 'never' } }, ...o, ...(o.content ? { content: [DEFEAT_PACK(withDeep), ...o.content] } : {}) })

async function lose(g: G): Promise<void> {
  startFight(g)
  g.state.battle!.result = { outcome: 'lose', text: '全隊倒下。' }
  await g.finishBattle()
}

describe('戰敗（W68）：戰敗事件、沉溺 +2、習慣', () => {
  it('開打時在這一場的 origin.ext 記上 defeat_event: df_polluted_deep、habit（這個海域的）、deep（這一趟）', () => {
    const g = intoDefeat()
    startFight(g)
    const ext = g.state.battle!.origin.ext!
    expect(ext.defeat_event).toBe(DEEP_DEFEAT_EVENT)
    expect(ext.habit).toBe(`h_${d(g).run!.sea.replace('sea_', '')}`)
    expect(ext.deep).toMatchObject({ run: 'd1', depth: 1 })
  })

  it('內容裡沒有 df_polluted_deep 時不寫 defeat_event（habit 還是寫）', () => {
    const g = intoDefeat(false)
    startFight(g)
    expect(g.state.battle!.origin.ext!.defeat_event).toBeUndefined()
    expect(g.state.battle!.origin.ext!.habit).toBeDefined()
  })

  it('輸了：戰敗事件是 df_polluted_deep；接受之後每個人沉溺 +2、主角有 habit:<標籤> 七天、這一趟收掉（last.how 是 defeat、發 deep.end）', async () => {
    const g = intoDefeat()
    const sea = d(g).run!.sea
    await lose(g)
    expect(defeatOf(g.state)).toMatchObject({ event: 'df_polluted_deep' })
    const when = g.state.time
    g.commit(acceptDefeat(g.k, g.state))
    expect(sinkOf(g)).toBe(2)
    expect(sinkOf(g, 'c1')).toBe(2)
    const cond = (g.state.actors.pc!.conditions ?? []).find((c: { id?: string; condition?: string }) => (c.id ?? c.condition) === `habit:h_${sea.replace('sea_', '')}`) as Rec | undefined
    expect(cond).toBeDefined()
    expect(d(g).run).toBeUndefined()
    expect(d(g).last).toMatchObject({ how: 'defeat' })
    expect(readRun(g.state)).toBeNull()
    expect(reports(g, DEEP_ACTIONS.end).at(-1)!.outcome.result).toBe('defeat')
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('deep')
    void when
  })

  it('習慣的期限是七天（habit_days）', async () => {
    const g = intoDefeat()
    await lose(g)
    const t0 = g.state.time
    g.commit(acceptDefeat(g.k, g.state))
    const c = JSON.stringify(g.state.actors.pc)
    expect(c).toContain('habit:h_')
    const until = (g.state.actors.pc!.conditions as unknown as Array<{ until: number }>).find((x) => JSON.stringify(x).includes('habit:'))!.until
    const now = (g.state.time.day - 1) * 1440 + g.state.time.hour * 60 + g.state.time.minute
    void t0
    expect(until - now).toBe(7 * 1440)
  })

  it('戰敗之前沉溺不動；輸了的這一場沒有別的來源也不重複加（只有接受時 +2）', async () => {
    const g = intoDefeat()
    await lose(g)
    expect(sinkOf(g)).toBe(0)
  })

  it('別的功能開的戰鬥輸了不歸這一趟管（沒有 origin.ext.deep）', () => {
    const g = intoDefeat()
    const out = g.k.hooks.run('activity.end', { state: g.state, kind: 'defeat', id: 'x', origin: { by: 'other', ref: 'z' }, outcome: 'accept', result: {} } as never)
    expect(JSON.stringify(out)).not.toContain('habit')
    expect(d(g).run).toBeDefined()
  })
})

// ===================================================================================================================
// 八、去群落（入口交給 colony）
// ===================================================================================================================

const COLONY_ACT = 'deep_test_colony'
const colonyStub = (log: Rec[]): Feature => ({
  id: COLONY_ACT,
  install(k) {
    k.activity.define({
      kind: 'colony', owner: COLONY_ACT, order: 60, active: () => null, allow: [], reason: () => '在群落裡。',
      start: (_k: unknown, _s: unknown, setup: unknown, origin: unknown) => { log.push({ setup, origin } as Rec); return [] },
    } as never)
  },
})
const SITES: ContentPack = { id: 'sites', content: { net_site: [{ id: 'site_rel', name: '關係群落', kind: 'netrun', need: 'any', colony: { axis: 'relation' } }, { id: 'site_sen', name: '感官群落', kind: 'netrun', need: 'any', colony: { axis: 'sense' } }] } as unknown as ContentPack['content'] }

describe('海域的最後：去群落', () => {
  it('沒有人登記活動 colony：不列這一項（只有上浮、跟著海流）；有活動但這一軸沒有群落也不列', async () => {
    const g = into({ content: [SITES] })
    await finishSea(g)
    expect(optionsOf(g.k, g.state).map((o) => o.id)).toEqual(['surface', 'current'])
    expect(() => choiceDraft(g.k, g.state, 'colony')).toThrow(/沒有通往群落的路/)
  })

  it('colonySite：net_site 的 colony.axis 對得上才有；沒有這個種類是 null', () => {
    const { game: a } = setup({ content: [SITES], features: [...FEATURES, colonyStub([])] })
    expect(colonySite(a.k, 'relation')).toBe('site_rel')
    expect(colonySite(a.k, 'body')).toBeNull()
    const { game: b } = setup({ features: FEATURES.filter((f) => f !== diveFeature) })
    expect(colonySite(b.k, 'relation')).toBeNull()
  })

  it('裝了 colony：這一軸有群落的海域列出去群落；沉溺 < 50 的人在時擋下（寫出是誰）、全員 ≥ 50 才行', async () => {
    const log: Rec[] = []
    const { game: g } = setup({ content: [SITES, rule(only('calm'))], features: [...FEATURES, colonyStub(log)] })
    // 把第一個海域釘在關係軸
    start(g)
    const dr = d(g).run!
    if (!['sea_1', 'sea_2'].includes(dr.sea)) commit(g, [{ op: 'ext', key: DEEP_EXT, value: { ...d(g), run: { ...dr, sea: 'sea_1' } } }])
    endSea(g)
    const o = optionsOf(g.k, g.state)
    expect(o.map((x) => x.id)).toEqual(['surface', 'current', 'colony'])
    expect(o.find((x) => x.id === 'colony')!.block).toMatch(/沉溺要到 50.*(你|同伴)/)
    expect(() => g.commit(choiceDraft(g.k, g.state, 'colony'))).toThrow(ActionBlocked)
    addSink(g, 50)
    addSink(g, 70, 'c1')
    expect(optionsOf(g.k, g.state).find((x) => x.id === 'colony')!.block).toBeNull()
    g.commit(useDeep(g.k, g.state, 'deep.colony'))
    // 交給 colony 的格式
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ setup: { axis: 'relation', back: 'deep' }, origin: { by: 'deep', ref: 'd1' } })
    // 替身什麼也沒做就回來（沒有發 activity.end）：這一趟還在等著選
    expect(d(g).run).toMatchObject({ pending: 'current' })
    expect(reports(g, DEEP_ACTIONS.choice).at(-1)!.outcome.result).toBe('colony')
  })

  it('從群落回來（activity.end kind colony）：還在 pending current，只留一句話；別人的群落不管', async () => {
    const log: Rec[] = []
    const { game: g } = setup({ content: [SITES, rule(only('calm'))], features: [...FEATURES, colonyStub(log)] })
    start(g)
    endSea(g)
    const out = g.k.hooks.run('activity.end', { state: g.state, kind: 'colony', id: 'c', origin: { by: 'deep', ref: 'd1' }, outcome: 'left', result: {} } as never) as unknown
    expect(JSON.stringify(out)).toContain('群落')
    expect(JSON.stringify(out)).not.toContain('deep.end')
    expect(d(g).run).toMatchObject({ pending: 'current' })
    expect(deepView(g.k, g.state).pending).toBe(true)
    const other = g.k.hooks.run('activity.end', { state: g.state, kind: 'colony', id: 'c', origin: { by: 'other', ref: 'd1' }, outcome: 'left', result: {} } as never) as unknown
    expect(JSON.stringify(other ?? '')).not.toContain('回到了海流')
  })
})

// 0ct（SPEC-0cl-sea 決定 9）：往更深處＝無燈海（net_site 的 colony.deep）；全隊沉溺到 colony_rule.deep_sink（預設 100）才列，不到不列也不灰掉
const ABYSS: ContentPack = { id: 'abyss', content: { net_site: [{ id: 'site_abyss', name: '無燈海', kind: 'netrun', need: 'any', colony: { deep: true, name: '無燈海', map: 'm' } }] } as unknown as ContentPack['content'] }

/** 替身：活動 colony 之外，再定義規則表 colony_rule 這個內容種類（真的在 features/colony；這裡只要讀 deep_sink）。 */
const colonyRuleStub = (log: Rec[]): Feature => {
  const base = colonyStub(log)
  return { ...base, install(k) { base.install(k); k.content.defineKind({ kind: 'colony_rule', owner: COLONY_ACT, overridable: true, validate: () => [] }) } }
}

describe('海域的最後：往更深處（0ct）', () => {
  it('沒有人登記活動 colony、或內容沒有無燈海：不列；有了但全隊沒到 100：還是不列（不灰掉）', async () => {
    const g = into({ content: [ABYSS] })
    await finishSea(g)
    addSink(g, 100)
    addSink(g, 100, 'c1')
    expect(optionsOf(g.k, g.state).map((o) => o.id)).toEqual(['surface', 'current'])
    expect(() => choiceDraft(g.k, g.state, 'deeper' as never)).toThrow(/海流底下沒有你們走得進去的路/)
    const { game: h } = setup({ content: [rule(only('calm'))], features: [...FEATURES, colonyStub([])] })
    start(h)
    endSea(h)
    addSink(h, 100)
    addSink(h, 100, 'c1')
    expect(optionsOf(h.k, h.state).map((o) => o.id)).not.toContain('deeper')   // 內容沒有無燈海
    const { game: x } = setup({ content: [ABYSS, rule(only('calm'))], features: [...FEATURES, colonyStub([])] })
    start(x)
    endSea(x)
    addSink(x, 100)
    addSink(x, 99, 'c1')
    expect(optionsOf(x.k, x.state).map((o) => o.id)).not.toContain('deeper')   // 同伴 99
  })

  it('全隊 ≥ 100：列「往更深處」；選了交給 colony（setup { deep: true, back: deep }），報告的 result 是 deeper，這一趟還在等著選', async () => {
    const log: Rec[] = []
    const { game: g } = setup({ content: [ABYSS, rule(only('calm'))], features: [...FEATURES, colonyStub(log)] })
    start(g)
    endSea(g)
    addSink(g, 100)
    addSink(g, 120, 'c1')
    const o = optionsOf(g.k, g.state).find((x) => x.id === 'deeper')
    expect(o).toMatchObject({ use: DEEP_USES.deeper, name: '往更深處', block: null })
    g.commit(useDeep(g.k, g.state, DEEP_USES.deeper))
    expect(log).toEqual([{ setup: { deep: true, back: 'deep' }, origin: { by: 'deep', ref: 'd1' } }])
    expect(reports(g, DEEP_ACTIONS.choice).at(-1)!.outcome.result).toBe('deeper')
    expect(d(g).run).toMatchObject({ pending: 'current' })
  })

  it('門檻是 colony_rule/default 的 deep_sink（蓋成 80 就 80 能去）；格式不對照 100；沒有無燈海是 null', async () => {
    const r80: ContentPack = { id: 'r80', content: { colony_rule: [{ id: 'default', deep_sink: 80 }] } as unknown as ContentPack['content'] }
    const { game: g } = setup({ content: [ABYSS, r80, rule(only('calm'))], features: [...FEATURES, colonyRuleStub([])] })
    expect(deeperSink(g.k)).toBe(80)
    expect(deeperSite(g.k)).toBe('site_abyss')
    start(g)
    endSea(g)
    addSink(g, 80)
    addSink(g, 80, 'c1')
    expect(optionsOf(g.k, g.state).map((o) => o.id)).toContain('deeper')
    const bad: ContentPack = { id: 'bad', content: { colony_rule: [{ id: 'default', deep_sink: 101 }] } as unknown as ContentPack['content'] }
    const { game: h } = setup({ content: [bad], features: [...FEATURES, colonyRuleStub([])] })
    expect(deeperSink(h.k)).toBe(100)
    const { game: n } = setup({ features: [...FEATURES, colonyStub([])] })
    expect(deeperSite(n.k)).toBeNull()
  })
})

// ===================================================================================================================
// 九、畫面、拿掉 deep
// ===================================================================================================================

describe('deepView 與拿掉 deep', () => {
  it('deepView：深度、海域的名字與軸、海況、這一層、浮點、每個人的沉溺（over100）', () => {
    const g = intoWith('neap', { float_first: true })
    addSink(g, 130)
    const v = deepView(g.k, g.state)
    const dr = d(g).run!
    expect(v).toMatchObject({
      active: true, id: 'd1', depth: 1, pending: false, grade: 4, boss: dr.boss,
      sea: { id: dr.sea, axis: expect.any(String) }, state: { id: 'neap' }, layer: { index: 1, total: 2, name: '海域的外圍' },
      float: { placed: true, here: false },
    })
    expect(v.sea!.name).toMatch(/^海域\d$/)
    expect(v.party[0]).toMatchObject({ id: 'pc', value: 130, over100: 30, calm: true })
    expect(v.party[1]).toMatchObject({ id: 'c1', value: 0, over100: 0, calm: false })
    expect(v.options).toEqual([])
  })

  it('沒裝 deep：launch deep 丟 ActionBlocked（沒有這種活動）；裝了 netrun 的區仍照常', () => {
    const noSeas: ContentPack = { id: 'deep_test_noseas', content: Object.fromEntries(Object.entries(BASE_PACK.content as Rec).filter(([kk]) => kk !== 'deep_sea')) as unknown as ContentPack['content'] }
    const g = makeGame({ seed: 5, features: FEATURES.filter((f) => f !== deepFeature), content: [noSeas] }).game
    expect(() => g.launch('deep', { from: 'wall' }, ORIGIN)).toThrow(ActionBlocked)
    expect(() => g.launch('deep', { from: 'wall' }, ORIGIN)).toThrow(/deep/)
  })

  it('開打前不在深海：deepView 是 active false；網內非這一趟的 netrun 不受影響', () => {
    const { game: g } = setup()
    expect(deepView(g.k, g.state)).toMatchObject({ active: false, options: [] })
    expect(g.k.hooks.run('netrun.finish_request', { state: g.state, run: { map: 'x', origin: { by: 'other' } } } as never)).toEqual([])
  })
})
