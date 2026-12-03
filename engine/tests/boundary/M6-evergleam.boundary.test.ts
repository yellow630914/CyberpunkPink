// M6 收尾邊界（cpp-tester-boundary）：永晝園的數字（CYBERSPACE 8.9；不變式 1206～1213；dev/adr/0021 W70～W77）。
// 假資料與 rig 抄自 tests/features/M6-evergleam.test.ts（測試檔之間不互相 import）。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | E1 | 歡迎回來廳開戰補生命 | +max 的 10%（四捨五入、至少 1），不超過上限 | 8.9 表；不變式 1207 | 缺 0、1、3、4、5（max 40：+0、+1、+3、+4、+4） |
// | E2 | 留一會兒的「生命全滿」 | 補到 max、不超過 | 不變式 1209 | 缺 0（沒有變更）、缺 1 |
// | E3 | 結帳用沉溺抵 | 全隊每人 +2，沉溺可以超過 100（over100） | 不變式 1207；8.1 | 沉溺 99、100 時抵帳 |
// | E5 | 園門的 door_sink | 主角的沉溺 ≥ 65（同伴的不算） | CYBERSPACE 8.9；colony_rule.door_sink | 0、64、65、66、1000；主角 64 同伴 100 |
// | E4 | 拔線 DC | 12 ＋ 沉溺 ÷ 8（捨去）、最高 25 | 不變式 1211 | （純函式在 M6-outside-sink O1） |

import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { BattleRun, gridHere, gridView, markersInLayout } from '../../src'
import { characterFeature } from '../../src/features/character'
import { colonyFeature } from '../../src/features/colony'
import { defeatFeature } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import {
  doorOpen, evergleamFeature,
  evergleamView, readEvergleam, 
} from '../../src/features/evergleam'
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
/** 兩個園區都沒有給與取（只量核心與 netrun 的數字）。 */
export const NEUTRAL: Rec = { evergleam_zone: [{ id: 'welcome', axis: 'relation', give: {}, take: {} }, { id: 'bath', axis: 'sense', give: {}, take: {} }] }
/** netrun 自己的探索回合 +1 關掉（要量別的項時不被它混進去）。 */
export const NOSTEP: Rec = { region: { sink: { step: { every: 50, add: 1 } } } }
/** 每層 2～3 場遭遇（8.1 節的密度；其餘的測試每層一場，打得快）。 */
export const DENSE: Rec = { region: { layer: { foe: [2, 3] } } }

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
}

function rig(o: Rig = {}) {
  const log = o.log ?? []
  const features: Feature[] = [
    characterFeature, enemiesFeature, defeatFeature, directorFeature, eventRunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, STATS, ROGUE_STUB, DEEP_STUB, ears(log), netrunFeature, ...(o.noTendency ? [] : [TENDENCY_STUB]),
    ...(o.noColony ? [] : [colonyFeature]), ...(o.noEvergleam ? [] : [evergleamFeature]), ...(o.noLive ? [] : [liveFeature]),
  ]
  const content = { ...PACK.content } as Rec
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
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink
const setSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n - sinkOf(g, id) }])
const addTrack = (g: G, track: 'hp' | 'load', n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track, delta: n }])
export const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
export const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
export const actionsOf = (rs: Array<{ action?: string }>): string[] => rs.map((r) => r.action ?? '')
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const walk = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
export const active = (g: G): string[] => g.k.activity.active(g.state).map((a) => a.kind)
const ev = (g: G) => readEvergleam(g.state)
const run = (g: G) => ev(g).run!
const net = (g: G) => readRun(g.state)!
const here = (g: G) => gridHere(g.k, g.state)!
const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const use = (g: G, id: string) => g.commit(evergleamFeature.useHere(g.k, g.state, id))
export const reasonOf = (f: () => unknown): string => {
  try {
    f()
  } catch (e) {
    return (e as Error).message
  }
  return ''
}
export const condIds = (g: G, id = 'pc'): string[] => g.state.actors[id]!.conditions.map((c) => c.id)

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
/** 在入口與旁邊一個節點之間來回走 n 次（每一次站上節點算一個探索回合）。 */
export function shuttle(g: G, n: number): void {
  const entry = at(g)
  const graph = netExt(g).graph[g.state.maps.at!.sheet]!
  const me = graph.nodes.find((x) => key(x.at) === key(entry))!
  const edge = graph.edges.find((e) => (e.a === me.id || e.b === me.id) && !e.oneway && !e.fragile)!
  const nb = graph.nodes.find((x) => x.id === (edge.a === me.id ? edge.b : edge.a))!
  let toNode = true
  for (let i = 0; i < n; i++) {
    walk(g, toNode ? nb.at : entry)
    toNode = !toNode
  }
}
/** 打到輪到主角的回合。 */
export function untilPc(g: G): void {
  for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
    const cur = g.battle.units[g.battle.order[g.battle.turn]!]!
    if (cur.side === 'ally' && cur.actor === 'pc') return
    g.battleNext({ anyone: true })
  }
  throw new Error('沒有輪到主角')
}
export const battleRun = (g: G) => new BattleRun(g.k, g.state, g.state.battle!)
export const allies = (g: G) => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally')
export const foesOf = (g: G) => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')

// ===================================================================================================================
// 一、規則表與園區（格式、預設、蓋法、載入檢查、效果）
// ===================================================================================================================

vi.setConfig({ testTimeout: 120_000 })

describe('邊界 E1：歡迎回來廳開戰 +10% 生命（max 40）', () => {
  async function atWelcome(): Promise<G> {
    const g = rigIn()
    await reach(g, 2)
    expect(evergleamView(g.k, g.state)).toMatchObject({ zone: 'welcome' })
    return g
  }
  it('缺 0 → 不補、報告沒有那一句；缺 1 → +1；缺 3 → +3；缺 4 → +4；缺 5 → +4（夾在 10%）', async () => {
    const base = await atWelcome()
    const snap = JSON.stringify(base.state)
    for (const [miss, gain] of [[0, 0], [1, 1], [3, 3], [4, 4], [5, 4]] as const) {
      const g = await atWelcome()
      expect(JSON.stringify(g.state)).toBe(snap)
      const foe = approach(g)
      const max = 40
      addTrack(g, 'hp', max - miss - g.state.actors.pc!.hp)
      expect(g.state.actors.pc!.hp).toBe(max - miss)
      const c1Before = g.state.actors.c1!.hp
      const rs = g.commit(useNode(g.k, g.state, 'fight', foe.id))
      expect(g.state.actors.pc!.hp, `缺 ${miss}`).toBe(max - miss + gain)
      expect(g.state.actors.pc!.hp).toBeLessThanOrEqual(max)
      const said = rs.some((r) => JSON.stringify(r).includes('給的：全隊生命 +10%。'))
      // 有人補到才寫那一句；全隊都沒缺時不寫
      expect(said, `缺 ${miss}`).toBe(gain > 0 || g.state.actors.c1!.hp > c1Before)
    }
  })
})

describe('邊界 E2：留一會兒的「生命全滿」不超過上限', () => {
  it('缺 0：生命不動、沒有 hp 的變更；缺 1：補 1', () => {
    for (const miss of [0, 1]) {
      const g = rigIn()
      walk(g, marks(g, 'r')[0]!.at)
      addTrack(g, 'hp', 40 - miss - g.state.actors.pc!.hp)
      const rs = use(g, 'evergleam.stay')
      expect(g.state.actors.pc!.hp).toBe(40)
      const hpChanges = rs.flatMap((r) => (r.changes ?? []) as Change[]).filter((c) => c.op === 'actor.track' && (c as { id?: string; track?: string }).id === 'pc' && (c as { track?: string }).track === 'hp')
      expect(hpChanges.length).toBe(miss === 0 ? 0 : 1)
    }
  })
})

describe('邊界 E3：結帳用沉溺抵（+2），沉溺 99、100 照加、不夾在 100', () => {
  it('沉溺 99 → 101、100 → 102（over100）', async () => {
    for (const s of [99, 100]) {
      const g = rigIn({ sink: s })
      await winLayer(g)
      await reach(g, 2)
      await winLayer(g)
      for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
      expect(run(g).toll?.length ?? 0).toBeGreaterThan(0)
      setSink(g, s)
      use(g, 'evergleam.toll:sink')
      expect(sinkOf(g)).toBe(s + 2)
    }
  })
})

describe('邊界 E5：園門的 door_sink 65（只看主角）', () => {
  const open = (pc: number, c1?: number) => {
    const g = rig({ sink: 50 }) // 進群落要全隊 50（colony enter_sink），站上園門之後再改
    toDoor(g)
    setSink(g, pc)
    if (c1 !== undefined) setSink(g, c1, 'c1')
    return [useIds(g).includes('evergleam.enter:welcome'), doorOpen(g.k, g.state, 'welcome').open]
  }
  it('0、64 關；65、66、1000 開；主角 64、同伴 100 還是關', () => {
    expect([0, 64, 65, 66, 1000].map((v) => open(v))).toEqual([[false, false], [false, false], [true, true], [true, true], [true, true]])
    expect(open(64, 100)).toEqual([false, false])
  })
})
