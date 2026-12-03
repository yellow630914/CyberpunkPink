// 驗收測試：dev/work/M6-evergleam.md（cpp-feature）。features/evergleam：永晝園（四層、歡迎回來廳與湯屋的給與取、留一會兒、出口鈴、原點與接待員、沉溺的漲法、戰敗、不能直播、篩選）。
// 規格：CYBERSPACE 8.9 節「M6 的範圍」與 8.7 節；NETRUNNING 第 7 節；DATA 第 10 節、6.2 節；dev/adr/0021 第十一節、W70～W77、W81。
// 內容是測試自帶的最小假資料：兩個群落（門町：歡迎回來廳的門；湯屋街：湯屋的門）、流竄 AI 與傾向標籤、11 筆碎片（含層主與原點的接待員）、沉積用的物品、規則表、戰敗事件；不讀 engine/data。
// 替身：深海（活動 deep：只記狀態、放行網內做得了的事）、傾向的條件與效果（tendency_tag、tendency）、quest 的敲門。colony、netrun、dive、enemies、defeat、director、live 是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { ActionBlocked, gridHere, gridView, markersInLayout } from '../../src'
import { characterFeature } from '../../src/features/character'
import { colonyFeature, doorStatus } from '../../src/features/colony'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import {
  DEFAULT_EVERGLEAM, EVERGLEAM_ACTIONS, EVERGLEAM_SEDIMENT_EFFECT, doorOpen, enterBlock, evRules, evergleamFeature, evergleamRuleProblems, evergleamView, evergleamZoneProblems,
  foeRefOf, pickLord, pickReceptionist, readEvergleam, rollSediment, zoneOf,
} from '../../src/features/evergleam'
import { liveFeature } from '../../src/features/live'
import { descend, logout, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。` }))
const WEAPON_CLASSES = [
  { id: 'smg', name: '衝鋒槍', dice: 3, type: 'physical', range: [2, 5], mag: 3, cover_mult: 0.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' },
]
const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const ITEMS = [
  item('it_w1', '暖毯的線頭'), item('it_w2', '披肩的流蘇'), item('it_b1', '浴桶的水垢'), item('it_b2', '斗篷的蒸氣'),
  item('it_o', '牆外的構裝'), item('it_dream', '夢的樣本'), item('it_skin', '舊平台的 SKIN'), item('it_tape', '舊母帶'),
]

/** 手畫的群落地圖：標記照版面數出來寫進 cells；extra 是某個標記多帶的欄位（colony_door、rogue_door）。 */
function sheet(id: string, name: string, layout: string[], extra: Record<string, Rec> = {}): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(extra[m.id] ?? {}) })) }
}
const COLONY_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const MAP_REL = { id: 'map_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COLONY_LAYOUT, { $1: { colony_door: 'welcome' }, $2: { rogue_door: 'rg_rel' } })] }
const MAP_SENSE = { id: 'map_sense', kind: 'subnet', size: [9, 3], sheets: [sheet('street', '湯屋街', COLONY_LAYOUT, { $1: { colony_door: 'bath' }, $2: { rogue_door: 'rg_sense' } })] }
const colony = (axis: string, name: string, map: string, more: Rec = {}): Rec => ({ axis, name, map, ...more })
const COL_REL = { id: 'col_rel', name: '門町', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('relation', '門町', 'map_rel', { doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_rel' }] }) }
const COL_SENSE = { id: 'col_sense', name: '湯屋街', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('sense', '湯屋街', 'map_sense', { doors: [{ cell: '$1', zone: 'bath' }], residents: [{ cell: '$2', rogue: 'rg_sense' }] }) }

const BASE = { size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22] }
const SUB = { ...BASE, id: 'fx_sub', name: '測試子網', map_kind: 'subnet', pressure: 'trace', layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] } }

const ROGUES = [
  { id: 'rg_rel', name: '毛線披肩的人影', axis: 'relation', filter: 'ai:rel', lore: {} },
  { id: 'rg_rel2', name: '帳房', axis: 'relation', filter: 'ai:rel2', tag: 'tg_rel2', lore: {} },
  { id: 'rg_sense', name: '斗篷的影', axis: 'sense', filter: 'ai:sense', lore: {} },
]
const TAGS = [
  { id: 'tg_rel', name: '溺愛', axis: 'relation' }, { id: 'tg_rel2', name: '恩與債', axis: 'relation' },
  { id: 'tg_sense', name: '暴露', axis: 'sense' }, { id: 'tg_feed', name: '餵食', axis: 'sense' },
]

/** 一筆碎片（DATA 6.2 節的寫法；零件掉落 loot 寫園區的 id）。 */
interface FragOpts { zone: 'welcome' | 'bath' | 'origin'; source: string | null; axis: string | null; tag: string | null; lord?: boolean; rank?: string; loot?: number }
function frag(id: string, name: string, o: FragOpts): Rec {
  return {
    id, name, desc: `${name}的樣子。`, faction: 'none', grades: [1, 5], rank: o.rank ?? 'minion', kind: 'program', adult: true,
    fragment: { source: o.source, axis: o.axis, zone: o.zone, tag: o.tag, class: 1, lord: o.lord ?? false },
    form_a: { name: `${name}甲`, desc: `${name}的一個樣子。`, attacks: ['一'] }, form_b: { name: `${name}乙`, desc: `${name}的另一個樣子。`, attacks: ['二'] },
    mods: { load: 0.5 }, sync: 'standard',
    constructs: [{ id: 'hug', class: 'smg', type: 'neural', ram: 1, marks: [] }],
    position: { prefer: [1, 2], size: 1, cover_use: 0.4 }, signature: [],
    ai: { focus: 1, prefer: 'overloaded', mode: 'neural', flee_below: 0 }, defeat: 'polluted',
    ...(o.loot ? { loot: [{ sediment: o.zone, chance: o.loot }] } : {}),
  }
}
// 11 筆：歡迎回來廳 5（層主 2）、湯屋 5（層主 2）、接待員 1
const FRAGMENTS: Rec[] = [
  frag('en_ev_blanket', '暖毯', { zone: 'welcome', source: 'npc_hearthside', axis: 'relation', tag: '溺愛', loot: 1 }),
  frag('en_ev_steward', '帳房', { zone: 'welcome', source: 'npc_oath', axis: 'relation', tag: '恩與債', lord: true, rank: 'elite' }),
  frag('en_ev_shawl', '毛線披肩的人影', { zone: 'welcome', source: 'npc_hearthside', axis: 'relation', tag: '溺愛', lord: true, rank: 'elite' }),
  frag('en_ev_choir', '合唱團員', { zone: 'welcome', source: 'npc_unison', axis: 'relation', tag: '同化' }),
  frag('en_ev_mentor', '陪練', { zone: 'welcome', source: 'npc_mentor', axis: 'relation', tag: '被教導', rank: 'elite' }),
  frag('en_ev_spot', '聚光燈', { zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露' }),
  frag('en_ev_mic', '麥克風', { zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露', rank: 'elite' }),
  frag('en_ev_cloak', '斗篷的影', { zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露', lord: true, rank: 'elite' }),
  frag('en_ev_cook', '廚娘的影', { zone: 'bath', source: 'npc_treat', axis: 'sense', tag: '餵食', lord: true, rank: 'elite' }),
  frag('en_ev_tub', '浴桶', { zone: 'bath', source: 'npc_treat', axis: 'sense', tag: '餵食' }),
  frag('en_ev_concierge', '永遠的接待員', { zone: 'origin', source: null, axis: null, tag: null, lord: true, rank: 'boss' }),
]
const YARD_FOE: Rec = {
  id: 'en_yard', name: '前庭的看門人', desc: '前庭的看門人。', faction: 'none', grades: [4, 5], rank: 'minion', kind: 'program',
  position: { prefer: [2] }, constructs: [{ id: 'zap', class: 'smg', type: 'neural', ram: 1 }], ai: { focus: 1, flee_below: 0 },
}

const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, default: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [{ id: 'o1', text: '繼續。', outcomes: { any: [] } }] }] } }, ...o })

/** 規則表：每層一場、沒有巡邏與陷阱、檔案庫一個、休息室一個（前庭的密度由這個功能的 layer_counts 定）。 */
const RULE: Rec = {
  id: 'default',
  // 測試的隊伍很弱：四層都打 I 級（等級照規則表的 layers 走；預設的 IV、IV、V、V 另外驗）
  layers: [{ name: '前庭', grade: 1 }, { name: '園區 A', grade: 1 }, { name: '園區 B', grade: 1 }, { name: '原點', grade: 1 }],
  region: { layer: { foe: [1, 1], patrol: [0, 0], archive: [1, 1], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] } },
  foes: { yard: ['en_yard'], boss: [] },
  sediment: [
    { zone: { welcome: ['it_w1'], bath: ['it_b1'] } }, { zone: { welcome: ['it_w2'], bath: ['it_b2'] } },
    { items: ['it_o'] }, { items: ['it_dream'] }, { items: ['it_skin'] }, { items: ['it_tape'], fallback: 4 },
  ],
}

const PACK: ContentPack = {
  id: 'evergleam_test',
  content: {
    skill: SKILLS, weapon_class: WEAPON_CLASSES, item: ITEMS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [SUB],
    enemy: [...FRAGMENTS, YARD_FOE],
    special_map: [MAP_REL, MAP_SENSE],
    net_site: [COL_REL, COL_SENSE],
    rogue_ai: ROGUES,
    tendency_tag: TAGS,
    defeat_event: [df('df_polluted_evergleam_plain')],
    evergleam_rule: [RULE],
  } as unknown as ContentPack['content'],
}

// ---- 替身 ----

const ORIGIN: Origin = { by: 'deep', ref: 'current' }

const DEEP_STUB: Feature = {
  id: 'deep_stub',
  install(k) {
    k.activity.define({
      kind: 'deep', owner: 'deep_stub', order: 52, active: (s) => (s.ext.test_deep ? { id: 'deep', label: '深海' } : null),
      allow: ['commit:deep.', 'netrun.start', 'commit:netrun.', 'grid.', 'commit:grid.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry', 'event.start', 'commit:event.', 'commit:defeat.', 'chain:free_action'],
      reason: () => '你還在深海裡，要先上浮。',
      start: (_k, state, setup, origin) => [{
        kind: 'netrun', action: 'deep.start', location: JSON.parse(JSON.stringify(state.location)), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'test_deep', value: { pending: 'current', setup, origin } }], outcome: { result: 'entered', summary: '落進深海。' },
      }],
    })
  },
}

/** 傾向的條件（讀 actor.ext.tags：has、deep、latent）與效果 tendency（替身：把標籤的經驗記在 actor.ext.xp，測試看有沒有 +1）。 */
const TENDENCY_STUB: Feature = {
  id: 'tendency_stub',
  install(k) {
    k.content.defineKind({ kind: 'tendency_tag', owner: 'tendency_stub', validate: () => [] })
    k.conditions.register<{ kind: 'tendency_tag'; tag: string; state?: string }>({
      kind: 'tendency_tag', owner: 'tendency_stub', validate: () => [],
      test: (c, { state, actor }) => {
        const who = actor ?? state.pc
        const tags = (who ? state.actors[who]?.ext.tags : undefined) as Record<string, string> | undefined
        const st = tags?.[c.tag]
        return c.state === undefined ? st === 'has' || st === 'deep' : st === c.state
      },
    })
    k.effects.register({
      kind: 'tendency', owner: 'tendency_stub', ai: false, validate: () => [],
      toChanges: (e, ctx) => {
        const who = ctx.actor ?? ctx.state.pc
        if (!who) return []
        const cur = (ctx.state.actors[who]?.ext.xp ?? {}) as Record<string, number>
        const tag = (e as unknown as { tag: string }).tag
        return [{ op: 'actor.ext', id: who, key: 'xp', value: { ...cur, [tag]: (cur[tag] ?? 0) + 1 } }]
      },
      describe: () => '傾向長了一點。',
    } as never)
  },
}
const ROGUE_STUB: Feature = { id: 'rogue_stub', install: (k) => k.content.defineKind({ kind: 'rogue_ai', owner: 'rogue_stub', validate: () => [] }) }
const COMBAT: Feature = { id: 'evergleam_test_combat', install: (k) => k.battle.loadout('evergleam_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(90, 60)] } : undefined)) }

/** 耳朵：把每一次 activity.end 記下來。 */
interface Heard { kind: string; outcome: string; origin: Origin; result: Rec }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install: (k) => void k.hooks.on('activity.end', 'ears', (p) => void log.push({ kind: p.kind, outcome: p.outcome, origin: p.origin, result: p.result })),
})

// ---- 組裝 ----

interface Rig {
  seed?: number
  /** 隊伍人數（含主角） */
  party?: number
  /** 沉溺（全隊；預設 65：園門開得了） */
  sink?: number
  /** 主角的傾向標籤 */
  tags?: Record<string, string>
  /** 真的在深海裡（深海的替身） */
  inDeep?: boolean
  off?: string[]
  log?: Heard[]
  noColony?: boolean
  noEvergleam?: boolean
  noLive?: boolean
  content?: Rec
  /** 規則表再蓋一層 */
  rule?: Rec
  pc?: Rec
}

function rig(o: Rig = {}) {
  const log = o.log ?? []
  const features: Feature[] = [
    characterFeature, enemiesFeature, defeatFeature, directorFeature, eventRunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, ROGUE_STUB, DEEP_STUB, ears(log), netrunFeature, TENDENCY_STUB,
    ...(o.noColony ? [] : [colonyFeature]), ...(o.noEvergleam ? [] : [evergleamFeature]), ...(o.noLive ? [] : [liveFeature]),
  ]
  const content = { ...PACK.content } as Rec
  if (o.noEvergleam) delete content.evergleam_rule
  const extra: ContentPack[] = []
  if (o.rule) extra.push({ id: 'evergleam_rule_extra', content: { evergleam_rule: [{ id: 'default', ...o.rule }] } } as unknown as ContentPack)
  if (o.content) extra.push({ id: 'evergleam_extra', content: o.content } as unknown as ContentPack)
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion' }))
  const g = makeGame({
    seed: o.seed ?? 5, features, content: [{ id: PACK.id, content: content as ContentPack['content'] }, ...extra], actors,
    pc: { attrs: { intellect: 20, resolve: 20, reflex: 20 }, skills: { interface: 3, composure: 3 }, ext: { paths: [{ path: 'netrunner', tier: 1 }], ...(o.pc ?? {}) } } as never,
    patch: o.off ? { rules: { contentOff: o.off } as never } : undefined,
  }).game
  const sink = o.sink ?? 65
  const changes: Change[] = []
  for (const id of g.state.party) if (sink) changes.push({ op: 'actor.track', id, track: 'sink', delta: sink })
  if (o.tags) changes.push({ op: 'actor.ext', id: g.state.pc!, key: 'tags', value: o.tags })
  if (o.inDeep) changes.push({ op: 'ext', key: 'test_deep', value: { pending: 'current', setup: {}, origin: ORIGIN } })
  if (o.inDeep) changes.push({ op: 'ext', key: 'dive', value: { since: 0, body: { location: { ...g.state.location } }, access: { type: 'test', safe: 0 }, deck: 'own' } })
  if (changes.length) commit(g, changes)
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[], action = 'evergleam.test'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]) => g.commit(draftOf(changes))
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink
const setSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n - sinkOf(g, id) }])
const addSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n }])
const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const walk = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const active = (g: G): string[] => g.k.activity.active(g.state).map((a) => a.kind)
const ev = (g: G) => readEvergleam(g.state)
const run = (g: G) => ev(g).run!
const net = (g: G) => readRun(g.state)!
const here = (g: G) => gridHere(g.k, g.state)!
const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const use = (g: G, id: string) => g.commit(evergleamFeature.useHere(g.k, g.state, id))

/** 走進群落、走到園門那一格。 */
function toDoor(g: G, axis: 'relation' | 'sense' = 'relation'): void {
  g.launch('colony', { axis, back: 'deep' }, ORIGIN)
  walk(g, [3, 1])
}
/** 推開園門進去（站在前庭的入口）。 */
function enter(g: G, axis: 'relation' | 'sense' = 'relation'): void {
  toDoor(g, axis)
  use(g, `evergleam.enter:${axis === 'relation' ? 'welcome' : 'bath'}`)
}
function rigIn(o: Rig = {}, axis: 'relation' | 'sense' = 'relation'): G {
  const g = rig(o)
  enter(g, axis)
  return g
}

// ---- 走這一趟 ----

const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
const standBeside = (g: G, cell: [number, number]): void => {
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [cell[0] + dx, cell[1] + dy] as [number, number]).find((p) => reach.has(key(p)))
  if (!spot) throw new Error(`旁邊走不到 ${key(cell)}`)
  walk(g, spot)
}
/** 站到遭遇節點旁邊、開戰（第 n 個 f 標記）。 */
function startFight(g: G, n = 0): void {
  const foe = marks(g, 'f')[n]!
  standBeside(g, foe.at)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}
/** 打到贏、結算。 */
async function finish(g: G): Promise<string> {
  const out = playOut(g).outcome
  if (out !== 'win') console.log('LOSE', g.state.battle!.round, JSON.stringify(Object.values(g.state.battle!.units).map((u) => ({ id: u.enemy ?? u.actor, hp: (u as never as Rec).hp, load: (u as never as Rec).load, out: (u as never as Rec).out, ram: JSON.stringify((u as never as Rec).pools) }))))
  await g.finishBattle()
  return out
}
/** 這一層的遭遇全部打贏。 */
async function winLayer(g: G): Promise<void> {
  const n = marks(g, 'f').length
  for (let i = 0; i < n; i++) {
    const m = marks(g, 'f')[i]!
    const done = (g.state.maps.instances[net(g).map]!.ext!.net as { foes: Record<string, Record<string, { done?: boolean }>> }).foes[g.state.maps.at!.sheet]?.[m.id]?.done
    if (done) continue
    startFight(g, i)
    const out = await finish(g)
    expect(out).toBe('win')
  }
}
/** 走到閘門、往下一層。 */
function goDown(g: G, how: 'item' | 'sink' = 'sink'): void {
  for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
  while (run(g).toll?.length) use(g, `evergleam.toll:${how}`)
  g.commit(descend(g.k, g.state))
}

// ===================================================================================================================
// 試探（暫時）
// ===================================================================================================================

describe('試探', () => {
  it('看', async () => {
    const g = rigIn({ party: 2 })
    for (const m of ['r', 'b', 'a', 'g']) {
      const c = marks(g, m)[0]!
      try { walk(g, c.at) } catch (e) { console.log('WALK FAIL', m, (e as Error).message); continue }
      console.log('AT', m, JSON.stringify(usesHere(g)))
    }
    expect(true).toBe(true)
  })
})
void [ActionBlocked, doorStatus, acceptDefeat, logout, DEFAULT_EVERGLEAM, EVERGLEAM_ACTIONS, EVERGLEAM_SEDIMENT_EFFECT, doorOpen, enterBlock, evRules, evergleamRuleProblems, evergleamZoneProblems, foeRefOf, pickLord, pickReceptionist, rollSediment, zoneOf, stateHash, setSink, addSink, inv, reports, at]
