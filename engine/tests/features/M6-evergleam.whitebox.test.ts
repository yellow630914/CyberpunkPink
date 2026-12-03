// 白箱（M6 收尾・丙）：features/evergleam 沒走到的分支（dev/work/M6-plan.md「M6-evergleam 留 (g)：物品篩選、foes.boss 退回路徑沒測——白箱」）。
// 規格：docs/systems/CYBERSPACE.md 8.9 節（「原點與前庭的敵人」、「層主」、「沉積」、歡迎回來廳的帳、篩選關掉時）；dev/adr/0021 W70、W72、W75、W78、W81。
// 假資料與輔助函式照抄 tests/features/M6-evergleam.test.ts（驗收測試的檔不匯出）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { gridHere, gridView, markersInLayout } from '../../src'
import { characterFeature } from '../../src/features/character'
import { colonyFeature } from '../../src/features/colony'
import { defeatFeature } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { evergleamFeature, foeRefOf, fragmentsOpen, pickReceptionist, readEvergleam, rollSediment } from '../../src/features/evergleam'
import { liveFeature } from '../../src/features/live'
import { descend, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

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
  frag('en_ev_blanket', '暖毯', { zone: 'welcome', source: 'rg_rel', axis: 'relation', tag: '溺愛', loot: 1 }),
  frag('en_ev_steward', '帳房', { zone: 'welcome', source: 'rg_rel2', axis: 'relation', tag: '恩與債', lord: true, rank: 'elite' }),
  frag('en_ev_shawl', '毛線披肩的人影', { zone: 'welcome', source: 'rg_rel', axis: 'relation', tag: '溺愛', lord: true, rank: 'elite' }),
  frag('en_ev_choir', '合唱團員', { zone: 'welcome', source: 'npc_unison', axis: 'relation', tag: '同化' }),
  frag('en_ev_mentor', '陪練', { zone: 'welcome', source: 'npc_mentor', axis: 'relation', tag: '被教導', rank: 'elite' }),
  frag('en_ev_spot', '聚光燈', { zone: 'bath', source: 'rg_sense', axis: 'sense', tag: '暴露' }),
  frag('en_ev_mic', '麥克風', { zone: 'bath', source: 'rg_sense', axis: 'sense', tag: '暴露', rank: 'elite' }),
  frag('en_ev_cloak', '斗篷的影', { zone: 'bath', source: 'rg_sense', axis: 'sense', tag: '暴露', lord: true, rank: 'elite' }),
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
    k.effects.register<{ kind: 'tendency'; tag: string }>({
      kind: 'tendency', owner: 'tendency_stub', ai: false, validate: () => [],
      toChanges: (e, ctx) => {
        const cur = (ctx.state.actors[ctx.actor]?.ext.xp ?? {}) as Record<string, number>
        return [{ op: 'actor.ext', id: ctx.actor, key: 'xp', value: { ...cur, [e.tag]: (cur[e.tag] ?? 0) + 1 } }]
      },
      describe: () => '傾向長了一點。',
    })
  },
}
const ROGUE_STUB: Feature = { id: 'rogue_stub', install: (k) => k.content.defineKind({ kind: 'rogue_ai', owner: 'rogue_stub', validate: () => [] }) }
/** 這一場戰鬥我方打不打得動（WEAK.on 時我方的攻擊幾乎打不到：用來打輸）；PLAN 是主角的行動 test.net.sink 依序加的沉溺、GOT 是實際加到的。 */
const WEAK = { on: false }
const PLAN: { sink: number[]; got: number[] } = { sink: [], got: [] }
const COMBAT: Feature = {
  id: 'evergleam_test_combat',
  install(k) {
    k.battle.loadout('evergleam_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [WEAK.on ? netWeapon(1, 1) : netWeapon(90, 60)] } : undefined))
    k.battle.action({
      id: 'test.net.sink', owner: 'evergleam_test_combat', name: '加沉溺', desc: '加沉溺', group: 'system', icon: 'flee', modes: ['net'], target: 'none', order: 9, cost: () => ({ ap: 0 }),
      run: ((run: { gainSink(u: unknown, n: number): number }, u: { actor?: string }) => {
        if (u.actor !== 'pc') return
        const n = PLAN.sink.shift()
        if (n !== undefined) PLAN.got.push(run.gainSink(u, n))
      }) as never,
    } as never)
  },
}
/** 內海的感載消退（deck 定義；這裡給基礎 2：沒有湯屋壓著的地方探索回合退 2）；測試的隊伍很弱，感載上限加 60（打輸的時候不加）。 */
const STATS: Feature = {
  id: 'evergleam_test_stats',
  install(k) {
    k.stats.defineStat({ id: 'net_load_decay', owner: 'evergleam_test_stats', name: '內海的感載消退', base: () => 2 })
    k.stats.addStatProvider('load_cap', 'evergleam_test_stats', () => (WEAK.on ? [] : [{ label: '測試的隊伍', value: 60, source: 'test' }]))
  },
}

/** 耳朵：把每一次 activity.end 記下來。 */
interface Heard { kind: string; outcome: string; origin: Origin; result: Rec }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install: (k) => void k.hooks.on('activity.end', 'ears', (p) => void log.push({ kind: p.kind, outcome: p.outcome, origin: p.origin, result: p.result })),
})

// ---- 組裝 ----

const isPlain = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
/** 深合併（陣列整個換掉）：規則表的測試用蓋法。 */
function merge(base: Rec, over: Rec): Rec {
  const out: Rec = { ...base }
  for (const [key, v] of Object.entries(over)) out[key] = isPlain(out[key]) && isPlain(v) ? merge(out[key] as Rec, v) : v
  return out
}

interface Rig {
  seed?: number
  /** 隊伍人數（含主角） */
  party?: number
  /** 沉溺（全隊；預設 65：園門開得了） */
  sink?: number
  /** 主角與同伴 1 的傾向標籤 */
  tags?: Record<string, string>
  ctags?: Record<string, string>
  /** 真的在深海裡（深海的替身） */
  inDeep?: boolean
  off?: string[]
  log?: Heard[]
  noColony?: boolean
  noEvergleam?: boolean
  noLive?: boolean
  noTendency?: boolean
  /** 內容裡沒有 df_polluted_evergleam_plain（只有一般的戰敗事件） */
  noDefeatEvent?: boolean
  content?: Rec
  /** 規則表再蓋一層（深合併） */
  rule?: Rec
  /** 主角的屬性 */
  attrs?: Rec
  /** 白箱加的：基本內容整個種類換掉（不能覆寫的種類用：item、enemy） */
  replace?: Rec
}

function rig(o: Rig = {}) {
  const log = o.log ?? []
  const features: Feature[] = [
    characterFeature, enemiesFeature, defeatFeature, directorFeature, eventRunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, STATS, ROGUE_STUB, DEEP_STUB, ears(log), netrunFeature, ...(o.noTendency ? [] : [TENDENCY_STUB]),
    ...(o.noColony ? [] : [colonyFeature]), ...(o.noEvergleam ? [] : [evergleamFeature]), ...(o.noLive ? [] : [liveFeature]),
  ]
  const content = { ...PACK.content, ...(o.replace ?? {}) } as Rec
  if (o.noEvergleam) delete content.evergleam_rule
  if (o.noTendency) delete content.tendency_tag
  if (o.noDefeatEvent) content.defeat_event = [df('df_plain')]
  else if (o.rule) content.evergleam_rule = [merge(RULE, o.rule)]
  const extra: ContentPack[] = o.content ? [{ id: 'evergleam_extra', content: o.content } as unknown as ContentPack] : []
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion' }))
  const g = makeGame({
    seed: o.seed ?? 5, features, content: [{ id: PACK.id, content: content as ContentPack['content'] }, ...extra], actors,
    pc: { attrs: { intellect: 20, resolve: 20, reflex: 20, ...(o.attrs ?? {}) }, skills: { interface: 3, composure: 3 }, ext: { paths: [{ path: 'netrunner', tier: 1 }] } } as never,
    patch: o.off ? { rules: { contentOff: o.off } as never } : undefined,
  }).game
  const sink = o.sink ?? 65
  const changes: Change[] = []
  for (const id of g.state.party) if (sink) changes.push({ op: 'actor.track', id, track: 'sink', delta: sink })
  if (o.tags) changes.push({ op: 'actor.ext', id: g.state.pc!, key: 'tags', value: o.tags })
  if (o.ctags && g.state.actors.c1) changes.push({ op: 'actor.ext', id: 'c1', key: 'tags', value: o.ctags })
  if (o.inDeep) changes.push({ op: 'ext', key: 'test_deep', value: { pending: 'current', setup: {}, origin: ORIGIN } })
  if (o.inDeep) changes.push({ op: 'ext', key: 'dive', value: { since: 0, body: { location: { ...g.state.location } }, access: { type: 'test', safe: 0 }, deck: 'own' } })
  if (changes.length) commit(g, changes)
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[], action = 'evergleam.test'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]) => g.commit(draftOf(changes))
const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const walk = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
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
const DOOR = { relation: 'welcome', sense: 'bath' } as const
/** 推開園門進去（站在前庭的入口）。 */
function enter(g: G, axis: 'relation' | 'sense' = 'relation'): void {
  toDoor(g, axis)
  use(g, `evergleam.enter:${DOOR[axis]}`)
}
function rigIn(o: Rig = {}, axis: 'relation' | 'sense' = 'relation'): G {
  const g = rig(o)
  enter(g, axis)
  return g
}

// ---- 走這一趟 ----

const netExt = (g: G) => g.state.maps.instances[net(g).map]!.ext!.net as { graph: Record<string, { nodes: Array<{ id: string; at: [number, number] }>; edges: Array<{ a: string; b: string; oneway?: boolean; fragile?: boolean }> }>; foes: Record<string, Record<string, { done?: boolean }>> }
const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
function standBeside(g: G, cell: [number, number]): void {
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [cell[0] + dx, cell[1] + dy] as [number, number]).find((p) => reach.has(key(p)))
  if (!spot) throw new Error(`旁邊走不到 ${key(cell)}`)
  walk(g, spot)
}
/** 走到遭遇節點旁邊（第 n 個 f 標記；走路是探索回合）。 */
function approach(g: G, n = 0) {
  const foe = marks(g, 'f')[n]!
  standBeside(g, foe.at)
  return foe
}
/** 站到遭遇節點旁邊、開戰。 */
function startFight(g: G, n = 0): void {
  const foe = approach(g, n)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}
/** 打完（程式代打）、結算；回傳結果。 */
async function finish(g: G): Promise<string> {
  const out = playOut(g).outcome
  await g.finishBattle()
  return out
}
/** 這一層的遭遇全部打贏；回傳打了幾場。 */
async function winLayer(g: G): Promise<number> {
  let fights = 0
  const n = marks(g, 'f').length
  for (let i = 0; i < n; i++) {
    const m = marks(g, 'f')[i]!
    if (netExt(g).foes[g.state.maps.at!.sheet]?.[m.id]?.done) continue
    startFight(g, i)
    expect(await finish(g)).toBe('win')
    fights += 1
  }
  return fights
}
/** 走到閘門、結清帳（有東西就交東西，沒有就用沉溺）、往下一層。 */
function goDown(g: G): void {
  for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
  while (run(g).toll?.length) use(g, usesHere(g).find((u) => u.id === 'evergleam.toll:item')?.block === null ? 'evergleam.toll:item' : 'evergleam.toll:sink')
  g.commit(descend(g.k, g.state))
}
/** 打贏到第 layer 層（從 1 數）的入口。 */
async function reach(g: G, layer: number): Promise<void> {
  while (run(g).layer < layer) {
    await winLayer(g)
    goDown(g)
  }
}

// ===================================================================================================================
// 白箱補的
// ===================================================================================================================

import { itemOpen, zoneItems } from '../../src/features/evergleam'

/** 走到這一層第一個走得到的檔案庫、打開（netrun 的 loot；永晝園的檔案庫表只有一列：效果 evergleam_sediment）。 */
function openArchive(g: G): ReturnType<G['commit']> {
  const a = marks(g, 'a').find((m) => here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] }).has(key(m.at)))
  if (!a) throw new Error('這一層沒有走得到的檔案庫')
  walk(g, a.at)
  return g.commit(useNode(g.k, g.state, 'loot'))
}
const total = (g: G, ids: string[]): number => ids.reduce((n, id) => n + inv(g, id), 0)
const ALL_ITEMS = ITEMS.map((i) => String(i.id))

describe('CYBERSPACE 8.9「沉積」與「歡迎回來廳的帳」：檔案庫（效果 evergleam_sediment）', () => {
  it('前庭的檔案庫：撈到沉積（至少一件）、不記帳（前庭不是園區、沒有 leave_toll）', () => {
    const g = rigIn()
    const before = total(g, ALL_ITEMS)
    openArchive(g)
    expect(total(g, ALL_ITEMS)).toBeGreaterThan(before)
    expect(run(g).toll ?? []).toEqual([])
  })

  it('歡迎回來廳那一層的檔案庫：拿到的每一件記一筆帳（run.toll 多的筆數 = 這次撈到的件數）；次數 = 1 ＋ sediment_plus 1 ＋ 沉溺 ≥ 60 的人數', async () => {
    const g = rigIn()
    await reach(g, 2)
    expect(run(g).zones[0]).toBe('welcome')
    const t0 = run(g).toll?.length ?? 0
    const i0 = total(g, ALL_ITEMS)
    openArchive(g)
    const got = total(g, ALL_ITEMS) - i0
    // 沉溺 65 的兩個人各多擲一次：1 + 1 + 2 = 4 次，每次都給得出東西（六列都有物品）
    expect(got).toBe(4)
    expect((run(g).toll?.length ?? 0) - t0).toBe(got)
    // 帳的每一筆都是身上的東西
    for (const line of run(g).toll!.slice(t0)) expect(inv(g, line.item)).toBeGreaterThan(0)
  })

  it('湯屋那一層（沒有 leave_toll）：撈到東西但不記帳', async () => {
    const g = rigIn({}, 'sense')
    await reach(g, 2)
    expect(run(g).zones[0]).toBe('bath')
    const i0 = total(g, ALL_ITEMS)
    openArchive(g)
    expect(total(g, ALL_ITEMS)).toBeGreaterThan(i0)
    expect(run(g).toll ?? []).toEqual([])
  })
})

describe('CYBERSPACE 8.9「篩選關掉時」：沉積的物品篩選（itemOpen）', () => {
  it('物品的 filter 標籤被關掉：不給（擲到那一列改給 fallback 或空手）；沒有寫 filter 的照給', () => {
    const tagged = { item: ITEMS.map((i) => (i.id === 'it_tape' ? { ...i, filter: 'blacktape' } : i)) }
    const on = rig({ replace: tagged })
    const off = rig({ replace: tagged, off: ['blacktape'] })
    expect(itemOpen(on.k, on.state, 'it_tape')).toBe(true)
    expect(itemOpen(off.k, off.state, 'it_tape')).toBe(false)
    expect(itemOpen(off.k, off.state, 'it_dream')).toBe(true)
    expect(itemOpen(off.k, off.state, 'it_nowhere')).toBe(false)
  })

  it('第 6 列（舊母帶）被篩掉：照 fallback 改擲第 4 列（夢的樣本）；整趟撈不到舊母帶', () => {
    const tagged = { item: ITEMS.map((i) => (i.id === 'it_tape' ? { ...i, filter: 'blacktape' } : i)) }
    const g = rigIn({ replace: tagged, off: ['blacktape'] })
    for (let i = 0; i < 6; i++) {
      // 同一格擲出來一樣（固定亂數），所以每次換一格：直接改 run 的鍵不行，改用不同的 cell
      const r = rollSediment(g.k, g.state, { cell: `wb/${i}`, boss: true })
      expect(r.items).not.toContain('it_tape')
    }
    // 沒篩掉的局，同樣的格子至少擲到一次舊母帶（確認上面不是碰巧）
    const h = rigIn({ replace: tagged })
    const seen = Array.from({ length: 30 }, (_, i) => rollSediment(h.k, h.state, { cell: `wb/${i}`, boss: true }).items).flat()
    expect(seen).toContain('it_tape')
  })

  it('一列和它的 fallback 都沒有東西可給（互指也不會卡住）：那一次空手，次數照算', () => {
    const empty = { sediment: [{ items: [] }, { items: [] }, { items: [], fallback: 4 }, { items: [], fallback: 3 }, { items: [] }, { items: [], fallback: 6 }] }
    const g = rigIn({ rule: empty })
    const r = rollSediment(g.k, g.state, { cell: 'wb/empty', boss: true })
    expect(r.items).toEqual([])
    expect(r.rolls).toBe(2 + 2)
  })

  it('zoneItems：各列的 zone 合起來、去重、照列的順序', () => {
    expect(zoneItems({ sediment: [{ zone: { welcome: ['a', 'b'] } }, { zone: { welcome: ['b', 'c'], bath: ['x'] } }, {}] } as never, 'welcome')).toEqual(['a', 'b', 'c'])
    expect(zoneItems({ sediment: [{ items: ['z'] }] } as never, 'welcome')).toEqual([])
  })
})

describe('CYBERSPACE 8.9「原點與前庭的敵人」：首領的退回路徑（foes.boss）', () => {
  it('沒有接待員（zone: origin、source: null 的碎片）時，原點首領用 rules.foes.boss（查不到的 id 載入時就擋，見 ready）；foes.boss 空的是 null', () => {
    // 敵人整批換掉：沒有接待員
    const replaced = { enemy: [...FRAGMENTS.filter((f) => f.id !== 'en_ev_concierge'), YARD_FOE] }
    const withBoss = rig({ replace: replaced, rule: { foes: { yard: ['en_yard'], boss: ['en_yard'] } } })
    expect(pickReceptionist(withBoss.k, 3)).toBe('en_yard')
    const none = rig({ replace: replaced, rule: { foes: { yard: ['en_yard'], boss: [] } } })
    expect(pickReceptionist(none.k, 3)).toBeNull()
    // 有接待員時一律是接待員（不看 foes.boss）
    const own = rig({ rule: { foes: { yard: ['en_yard'], boss: ['en_yard'] } } })
    expect(pickReceptionist(own.k, 3)).toBe('en_ev_concierge')
  })

  it('foeRefOf：原點最後一場守閘門的首領沒有可挑的（接待員與 foes.boss 都沒有）：只給等級、不指定敵人（netrun 照自己的挑）', () => {
    const replaced = { enemy: [...FRAGMENTS.filter((f) => f.id !== 'en_ev_concierge'), YARD_FOE] }
    const g = rig({ replace: replaced })
    const origin = { by: 'evergleam', ext: { evergleam: { zones: ['welcome', 'bath'] } } }
    const ref = foeRefOf(g.k, { state: g.state, origin, setup: { seed: 1 }, layer: 3, sheet: 's', node: 'f1', guard: true, last: true, index: 0, ranks: ['boss'], ref: { from: 'enemy', id: 'x', rank: 'boss' } } as never)
    expect(ref).toEqual({ grade: 1 })
  })

  it('foeRefOf：不是這個功能開的、沒有 zones 的 origin 不理；園區層的 zone 壞掉只給等級', () => {
    const g = rig()
    const base = { state: g.state, setup: { seed: 1 }, sheet: 's', node: 'f1', guard: false, last: false, index: 1, ranks: ['minion'], ref: { from: 'enemy', id: 'x', rank: 'minion' } }
    expect(foeRefOf(g.k, { ...base, origin: { by: 'deep' }, layer: 1 } as never)).toBeUndefined()
    expect(foeRefOf(g.k, { ...base, origin: { by: 'evergleam' }, layer: 1 } as never)).toBeUndefined()
    expect(foeRefOf(g.k, { ...base, origin: { by: 'evergleam', ext: { evergleam: { zones: ['nowhere', 'bath'] } } }, layer: 1 } as never)).toEqual({ grade: 1 })
  })

  it('foeRefOf：園區的同階碎片沒有時退到同軸的一般碎片；都被篩掉時只給等級', () => {
    const g = rig()
    const origin = { by: 'evergleam', ext: { evergleam: { zones: ['welcome', 'bath'] } } }
    const base = { state: g.state, origin, setup: { seed: 1 }, layer: 1, sheet: 's', node: 'f1', guard: false, last: false, index: 2, ranks: ['boss'] }
    // 園區裡沒有 boss 階的一般碎片：退到同軸的一般碎片（不是層主）
    const r = foeRefOf(g.k, { ...base, ref: { from: 'enemy', id: 'x', rank: 'boss' } } as never)!
    const welcome = fragmentsOpen(g.k, g.state).filter((f) => f.axis === 'relation' && !f.lord).map((f) => f.id)
    expect(welcome).toContain(r.id)
    // 門町的兩位流竄 AI 與兩位 npc 來源都被篩掉：沒有碎片可挑
    const off = rig({ off: ['ai:rel', 'ai:rel2', 'npc_unison', 'npc_mentor'] })
    const r2 = foeRefOf(off.k, { ...base, state: off.state, ref: { from: 'enemy', id: 'x', rank: 'minion' } } as never)
    expect(r2).toEqual({ grade: 1 })
  })
})
