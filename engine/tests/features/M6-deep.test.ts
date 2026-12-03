// 驗收測試：dev/work/M6-deep.md（cpp-feature）。features/deep：一趟潛水（海域、海況、兩層、首領、沉積、三選一、浮點）、敵人的抽法、60 以上溫和、戰敗、去群落。
// 規格：CYBERSPACE 8.6 節（地形那一欄除外）、8.1 節；NETRUNNING 第 7 節；DATA 第 10 節；dev/adr/0021 第十節、W64～W70。
// 內容是測試自帶的最小假資料：八個海域、碎片與生物與首領（lace）、物品、規則表；不讀 engine/data。
// 替身：colony（活動 colony 與 net_site：真的 colony 在 features/colony，這裡不 import）；netrun、enemies、dive、character 是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin } from '../../src'
import { ActionBlocked, ContentError, clone, effectCtx, gridHere, meterOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { descend, netExt, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import {
  DEEP_ACTIONS, DEEP_ATTACKED, DEEP_DEFEAT_EVENT, DEEP_EXT, DEEP_SEDIMENT_EFFECT, DEFAULT_DEEP, axisWeights, calmCount, choiceDraft, colonySite, deepAxisOf, deepFeature, deepRuleProblems, deepRules,
  deepSeaProblems, deepSeas, deepView, floatBlock, floatDraft, foeRefOf, optionsOf, pickFoe, readDeep, rollSediment, seaOpen, seasLeft, useDeep,
} from '../../src/features/deep'
import { FLAG_WALL, wreckFeature } from '../../src/features/wreck'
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

describe('smoke', () => {
  it('開一趟', () => {
    const g = into()
    expect(d(g).run).toBeDefined()
    expect(run(g).origin.by).toBe('deep')
    process.stdout.write(JSON.stringify(d(g)) + "\n" + g.state.reports.map((r) => r.action + ":" + r.outcome.summary).join("\n") + "\n" + JSON.stringify(run(g).setup).slice(0,400) + "\n")
  })
})
