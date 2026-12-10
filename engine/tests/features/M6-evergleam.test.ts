// 驗收測試：dev/work/M6-evergleam.md（cpp-feature）。features/evergleam：永晝園（四層、歡迎回來廳與湯屋的給與取、留一會兒、出口鈴、原點與接待員、沉溺的漲法、戰敗、不能直播、篩選）。
// 規格：CYBERSPACE 8.9 節「M6 的範圍」與 8.7 節；NETRUNNING 第 7 節；DATA 第 10 節、6.2 節；dev/adr/0021 第十一節、W70～W77、W81。
// 內容是測試自帶的最小假資料：兩個群落（門町：歡迎回來廳的門；湯屋街：湯屋的門）、流竄 AI 與傾向標籤、11 筆碎片（含層主與原點的接待員）、沉積用的物品、規則表、戰敗事件；不讀 engine/data。
// 替身：深海（活動 deep：只記狀態、放行網內做得了的事）、傾向的條件與效果（tendency_tag、tendency）、quest 的敲門。colony、netrun、dive、enemies、defeat、director、live 是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { BattleRun, ContentError, deriveRng, effectCtx, gridHere, gridView, markersInLayout, toMinutes, validateState } from '../../src'
import { characterFeature } from '../../src/features/character'
import { CLOSED_TODAY, NOT_YET, NO_ROAD, colonyFeature, doorStatus } from '../../src/features/colony'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import {
  DEFAULT_EVERGLEAM, EVERGLEAM_ACTIONS, EVERGLEAM_CLOSED_TODAY, EVERGLEAM_DEFAULT_ZONES, EVERGLEAM_NOT_YET, EVERGLEAM_NO_ROAD, EVERGLEAM_SEDIMENT_EFFECT, EVERGLEAM_SPOT, doorOpen, enterBlock, evRules, evergleamFeature,
  EVERGLEAM_TOLL_BLOCK, evergleamLinkOf as linkOf, evergleamRuleProblems, evergleamView, stayLine, evergleamZoneProblems, foeRefOf, fragmentsAll, fragmentsOpen, lootDrops, pickLord, pickOriginFoe, pickReceptionist, readEvergleam, rollSediment, sourceAllowed, tagsOf, zoneOf,
} from '../../src/features/evergleam'
import { goLive, liveFeature, livePreview } from '../../src/features/live'
import { descend, lossOf, logout, netrunFeature, parseSetup, readRun, unplugPlan, useNode } from '../../src/features/netrun'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut, roundTrip, stateHash } from '../../src/testkit'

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
    // WEAK 的武器打不中（命中 −50）：內海的遭遇照人數縮減之後（0ci），兩個人只對上一個雜兵，命中 1 的武器慢慢磨也打得贏
    k.battle.loadout('evergleam_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [WEAK.on ? netWeapon(-50, 1) : netWeapon(90, 60)] } : undefined))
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
const NEUTRAL: Rec = { evergleam_zone: [{ id: 'welcome', axis: 'relation', give: {}, take: {} }, { id: 'bath', axis: 'sense', give: {}, take: {} }] }
/** netrun 自己的探索回合 +1 關掉（要量別的項時不被它混進去）。 */
const NOSTEP: Rec = { region: { sink: { step: { every: 50, add: 1 } } } }
/** 每層 2～3 場遭遇（8.1 節的密度；其餘的測試每層一場，打得快）。 */
const DENSE: Rec = { region: { layer: { foe: [2, 3] } } }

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
const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const actionsOf = (rs: Array<{ action?: string }>): string[] => rs.map((r) => r.action ?? '')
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
const reasonOf = (f: () => unknown): string => {
  try {
    f()
  } catch (e) {
    return (e as Error).message
  }
  return ''
}
const condIds = (g: G, id = 'pc'): string[] => g.state.actors[id]!.conditions.map((c) => c.id)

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
function shuttle(g: G, n: number): void {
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
function untilPc(g: G): void {
  for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
    const cur = g.battle.units[g.battle.order[g.battle.turn]!]!
    if (cur.side === 'ally' && cur.actor === 'pc') return
    g.battleNext({ anyone: true })
  }
  throw new Error('沒有輪到主角')
}
const battleRun = (g: G) => new BattleRun(g.k, g.state, g.state.battle!)
const allies = (g: G) => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally')
const foesOf = (g: G) => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')

// ===================================================================================================================
// 一、規則表與園區（格式、預設、蓋法、載入檢查、效果）
// ===================================================================================================================

describe('規則表 evergleam_rule 與園區 evergleam_zone', () => {
  it('預設值過格式檢查：四層 IV、IV、V、V；兩扇門各進各出；出口鈴層 1、2；溫和 60；留一會兒；戰敗；沉積六列；區是 11×9、28～36、沉溺、檔案庫只給沉積', () => {
    expect(evergleamRuleProblems(DEFAULT_EVERGLEAM as never)).toEqual([])
    expect(DEFAULT_EVERGLEAM.layers.map((l) => l.grade)).toEqual([4, 4, 5, 5])
    expect(DEFAULT_EVERGLEAM.layers.map((l) => l.name)).toEqual(['前庭', '園區 A', '園區 B', '原點'])
    expect(DEFAULT_EVERGLEAM.doors).toEqual({ welcome: ['welcome', 'bath'], bath: ['bath', 'welcome'] })
    expect(DEFAULT_EVERGLEAM.bells).toEqual([1, 2])
    expect(DEFAULT_EVERGLEAM.calm_at).toBe(60)
    expect(DEFAULT_EVERGLEAM.stay).toMatchObject({ sink: 2, tendency: 1 })
    expect(DEFAULT_EVERGLEAM.defeat).toEqual({ event: 'df_polluted_evergleam_plain', sink: [1, 4, 4], down: 2, habit_days: 7, loss: [1, 4] })
    expect(DEFAULT_EVERGLEAM.sediment).toHaveLength(6)
    expect(DEFAULT_EVERGLEAM.sediment[5]!.fallback).toBe(4)
    expect(DEFAULT_EVERGLEAM.region).toMatchObject({
      map_kind: 'evergleam', size: [11, 9], carve: [28, 36], pressure: 'sink', handled: ['b'], dc: [7, 10, 13, 16, 19],
      sink: { enter: 2, layer: 3, layer_deep: 4, deep_from: 3, step: { every: 4, add: 1 }, battle: 1, pleasure_mult: 1.5, hit_cap: 6, unplug: { base: 12, div: 8, cap: 25, fail: 2 }, lock: { at: 80, basic: 'composure', dc: 'grade' } },
      archive_table: [{ weight: 1, give: [{ kind: EVERGLEAM_SEDIMENT_EFFECT }] }],
    })
    expect(DEFAULT_EVERGLEAM.region.trace).toBeUndefined()
  })

  it('兩個園區的預設給與取（8.9 節的表）：歡迎回來廳 +10%／−5／沉積多擲一次、每場 +1、帳 2；湯屋短休回滿／聚光 +1、不消退／每 3 個回合 +1／聚光 ×1.5', () => {
    expect(EVERGLEAM_DEFAULT_ZONES.welcome).toMatchObject({ axis: 'relation', give: { battle_hp_pct: 10, battle_load: -5, sediment_plus: 1 }, take: { battle_sink: 1, leave_toll: 2 } })
    expect(EVERGLEAM_DEFAULT_ZONES.bath).toMatchObject({ axis: 'sense', give: { rest_full_hp: true, spotlight: 1 }, take: { no_load_decay: true, step_sink: { every: 3, add: 1 }, spotlight: 50 } })
    for (const z of Object.values(EVERGLEAM_DEFAULT_ZONES)) expect(evergleamZoneProblems(z as never)).toEqual([])
    // 沒有 evergleam_zone 的內容就用預設；內容寫了就蓋掉（格式壞的整筆退回預設）；不是這兩個園區的是 null
    const d = rig()
    expect(zoneOf(d.k, 'welcome')!.give).toEqual({ battle_hp_pct: 10, battle_load: -5, sediment_plus: 1 })
    expect(zoneOf(d.k, 'specimen')).toBeNull()
    const n = rig({ content: NEUTRAL })
    expect(zoneOf(n.k, 'welcome')).toMatchObject({ give: {}, take: {} })
  })

  it('資料蓋上去只改寫了的鍵；region 往下合併一層（sink、layer 沒寫的格子照預設）；壞的鍵退回預設', () => {
    const g = rig({ rule: { calm_at: 70, region: { sink: { hit_cap: 5 }, layer: { foe: [2, 2] } }, stay: { sink: 3 } } })
    const r = evRules(g.k)
    expect(r.calm_at).toBe(70)
    expect(r.stay).toMatchObject({ sink: 3, tendency: 1 })
    expect(r.bells).toEqual([1, 2])
    expect(r.region.sink).toMatchObject({ hit_cap: 5, pleasure_mult: 1.5, enter: 2, unplug: { base: 12, div: 8, cap: 25, fail: 2 } })
    expect(r.region.layer).toMatchObject({ foe: [2, 2], archive: [1, 1] })
    expect(r.region.handled).toEqual(['b'])
    expect(r.foes.yard).toEqual(['en_yard'])
  })

  it('格式錯誤的資料載入就丟錯：區不是 sink、層數不是四層、門的兩個園區一樣、出口鈴的層超出、沉積不是六列、園區的鍵不在封閉清單、園區 id 不認得', () => {
    expect(evergleamRuleProblems({ region: { pressure: 'trace' } })[0]).toMatch(/sink/)
    expect(evergleamRuleProblems({ region: { map_kind: 'deep' } })[0]).toMatch(/evergleam/)
    expect(evergleamRuleProblems({ layers: [{ name: '甲', grade: 4 }] })[0]).toMatch(/4 層/)
    expect(evergleamRuleProblems({ doors: { welcome: ['bath', 'bath'] } })[0]).toMatch(/不同園區/)
    expect(evergleamRuleProblems({ doors: { nowhere: ['bath', 'welcome'] } })[0]).toMatch(/不是園區/)
    expect(evergleamRuleProblems({ bells: [9] })[0]).toMatch(/bells/)
    expect(evergleamRuleProblems({ sediment: [{ items: [] }] })[0]).toMatch(/六列/)
    expect(evergleamRuleProblems({ calm_at: 101 })[0]).toMatch(/calm_at/)
    expect(evergleamRuleProblems({ defeat: { sink: [1, 4] } })[0]).toMatch(/defeat\.sink/)
    expect(evergleamRuleProblems({ stay: { tendency: 2 } })[0]).toMatch(/stay\.tendency/)
    expect(evergleamZoneProblems({ id: 'welcome', axis: 'relation', give: { cash: 5 } })[0]).toMatch(/cash.*不是可以用的鍵/)
    expect(evergleamZoneProblems({ id: 'welcome', axis: 'sound' })[0]).toMatch(/axis/)
    expect(evergleamZoneProblems({ id: 'nowhere', axis: 'relation' })[0]).toMatch(/園區/)
    expect(evergleamZoneProblems({ id: 'bath', axis: 'costume', take: { step_sink: { every: 3, add: 1 } } })).toEqual([])
    const bad = (o: Rec): ContentPack => ({ id: `bad_${Object.keys(o)[0]}`, content: o } as unknown as ContentPack)
    expect(() => rig({ content: bad({ evergleam_rule: [{ id: 'default', calm_at: 'x' }] }).content })).toThrow(ContentError)
    expect(() => rig({ content: bad({ evergleam_zone: [{ id: 'welcome', axis: 'relation', give: { cash: 5 } }] }).content })).toThrow(ContentError)
  })

  it('載入之後檢查：沉積的物品、前庭與首領的敵人查不到丟 ContentError；效果 evergleam_sediment 登記了、不給 AI 用', () => {
    expect(() => rig({ rule: { sediment: [{ items: ['it_nowhere'] }, { items: [] }, { items: [] }, { items: [] }, { items: [] }, { items: [] }] } })).toThrow(/it_nowhere/)
    expect(() => rig({ rule: { sediment: [{ zone: { welcome: ['it_nowhere2'] } }, { items: [] }, { items: [] }, { items: [] }, { items: [] }, { items: [] }] } })).toThrow(/it_nowhere2/)
    expect(() => rig({ rule: { foes: { yard: ['en_nowhere'] } } })).toThrow(/en_nowhere/)
    expect(() => rig({ rule: { foes: { boss: ['en_nowhere'] } } })).toThrow(/en_nowhere/)
    const g = rig()
    expect(g.k.effects.kinds()).toContain(EVERGLEAM_SEDIMENT_EFFECT)
    expect(g.k.effects.aiKinds()).not.toContain(EVERGLEAM_SEDIMENT_EFFECT)
    const res = g.k.effects.resolve([{ kind: EVERGLEAM_SEDIMENT_EFFECT }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(res.errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
  })

  it('報告的 action 都是 evergleam.* 開頭', () => {
    expect(Object.values(EVERGLEAM_ACTIONS).every((a) => a.startsWith('evergleam.'))).toBe(true)
  })
})

// ===================================================================================================================
// 二、園門與進園
// ===================================================================================================================

describe('園門與進園', () => {
  it('從門町的園門進：只列「走進去」；A 歡迎回來廳、B 湯屋；活動 netrun 與 colony 進行中；區是永晝園（沉溺區）；站在前庭；地圖實例記 no_live 與 taint；沉溺 +5', () => {
    const g = rig()
    toDoor(g)
    expect(usesHere(g)).toEqual([{ id: 'evergleam.enter:welcome', name: '走進去', block: null }])
    const before = sinkOf(g)
    const rs = use(g, 'evergleam.enter:welcome')
    expect(actionsOf(rs)).toEqual(expect.arrayContaining(['evergleam.enter', 'netrun.enter']))
    expect(run(g)).toMatchObject({ id: 'e1', door: 'welcome', zones: ['welcome', 'bath'], layer: 1, bells: [1, 2], map: net(g).map, net: net(g).id })
    expect(ev(g).seq).toBe(1)
    expect(active(g)).toEqual(expect.arrayContaining(['netrun', 'colony']))
    expect(net(g)).toMatchObject({ region: 'evergleam', origin: { by: 'evergleam', ref: 'e1' }, layers: ['l1', 'l2', 'l3', 'l4'] })
    expect((net(g) as never as { setup: Rec }).setup.layers).toEqual(['前庭', '歡迎回來廳', '湯屋', '原點'])
    expect(g.state.maps.at).toMatchObject({ map: net(g).map, sheet: 'l1' })
    expect(g.state.maps.instances[net(g).map]!.ext).toMatchObject({ no_live: true, taint: true, net: { region: 'evergleam' } })
    expect(sinkOf(g)).toBe(before + 5)
    expect(rs.find((r) => r.action === 'evergleam.enter')!.outcome.summary).toContain('歡迎回來廳')
  })

  it('從湯屋街的園門進：A 湯屋、B 歡迎回來廳（兩扇門各自進、各自出）', () => {
    const g = rigIn({}, 'sense')
    expect(run(g)).toMatchObject({ door: 'bath', zones: ['bath', 'welcome'] })
    expect((net(g) as never as { setup: Rec }).setup.layers).toEqual(['前庭', '湯屋', '歡迎回來廳', '原點'])
    expect(evergleamView(g.k, g.state).zones.map((z) => z.id)).toEqual(['bath', 'welcome'])
  })

  it('每一層的密度：前庭 1～2 場遭遇與一個檔案庫、出口鈴在層 1、2（區 handled: b）；其餘層沒有出口鈴；四層共用一份固定亂數', () => {
    const g = rigIn()
    const setup = (net(g) as never as { setup: { layer_counts: Rec[]; seed: number; region: { handled: string[] } } }).setup
    expect(setup.layer_counts[0]).toMatchObject({ foe: [1, 2], archive: [1, 1], safe: [1, 1] })
    expect(setup.layer_counts[1]).toMatchObject({ safe: [1, 1] })
    expect(setup.layer_counts[2]).toMatchObject({ safe: [0, 0] })
    expect(setup.layer_counts[3]).toMatchObject({ safe: [0, 0] })
    expect(setup.region.handled).toEqual(['b'])
    expect(setup.seed).toBe(run(g).seed)
    expect(marks(g, 'b')).toHaveLength(1)
    expect(marks(g, 'a')).toHaveLength(1)
    expect(marks(g, 'f').length).toBeGreaterThanOrEqual(1)
    expect(marks(g, 'f').length).toBeLessThanOrEqual(2)
  })

  it('門關著（沉溺 50、沒有傾向標籤）：沒有「走進去」，只有灰掉的「推門」；硬要走進去，原因同一句', () => {
    const g = rig({ sink: 50 })
    toDoor(g)
    expect(usesHere(g)).toEqual([{ id: 'colony.door:welcome', name: '推門', block: NOT_YET }])
    expect(enterBlock(g.k, g.state, 'welcome')).toBe(NOT_YET)
    const before = stateHash(g.state)
    expect(reasonOf(() => use(g, 'evergleam.enter:welcome'))).toBe(NOT_YET)
    expect(stateHash(g.state)).toBe(before)
    expect(ev(g).run).toBeUndefined()
  })

  it('門開：這一軸有「有」或「深」的傾向標籤、或主角沉溺到 65；「潛」的標籤與別軸的標籤不算', () => {
    const open = (o: Rig) => {
      const g = rig({ sink: 50, ...o })
      toDoor(g)
      return useIds(g).includes('evergleam.enter:welcome')
    }
    expect(open({ tags: { tg_rel: 'has' } })).toBe(true)
    expect(open({ tags: { tg_rel: 'deep' } })).toBe(true)
    expect(open({ tags: { tg_rel: 'latent' } })).toBe(false)
    expect(open({ tags: { tg_sense: 'has' } })).toBe(false)
    expect(open({ sink: 64 })).toBe(false)
    expect(open({ sink: 65 })).toBe(true)
  })

  it('門怎麼開：同樣的狀態 doorOpen 與 colony 的 doorStatus 答案一樣（沉溺、傾向標籤、篩選、colony_rule 的 open_zones 與 door_sink；四個園區都問）', () => {
    const zones = ['welcome', 'bath', 'specimen', 'parade'] as const
    const rules: Rec[] = [{}, { open_zones: ['welcome'] }, { open_zones: ['welcome', 'bath', 'specimen'] }, { door_sink: 40 }, { open_zones: [] }]
    let checked = 0
    let opened = 0
    for (const rule of rules) {
      const g = rig({ sink: 0, content: { colony_rule: [{ id: 'default', ...rule }] } })
      for (const sink of [0, 40, 50, 65])
        for (const tags of [undefined, { tg_rel: 'has' }, { tg_sense: 'deep' }, { tg_rel: 'latent' }])
          for (const off of [[], ['ai:rel2'], ['ai:rel', 'ai:rel2'], ['ai:sense'], ['tg_rel2']]) {
            setSink(g, sink)
            commit(g, [{ op: 'actor.ext', id: 'pc', key: 'tags', value: tags ?? {} }])
            g.state.rules.contentOff = [...off]
            for (const zone of zones) {
              const mine = doorOpen(g.k, g.state, zone)
              const theirs = doorStatus(g.k, g.state, zone)
              expect(mine, `${JSON.stringify(rule)} sink ${sink} ${JSON.stringify(tags)} off ${off} ${zone}`).toEqual(theirs)
              checked += 1
              if (mine.open) opened += 1
            }
          }
    }
    expect(checked).toBe(5 * 4 * 4 * 5 * 4)
    expect(opened).toBeGreaterThan(20)
    expect(opened).toBeLessThan(checked)
  })

  it('走進去不成立的情形：不在園門上、已經在園裡、戰鬥中、沒有這個項目；整步不成立、狀態一個字都沒動', () => {
    const g = rig()
    g.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN)
    expect(enterBlock(g.k, g.state, 'welcome')).toMatch(/園門上/)
    expect(reasonOf(() => use(g, 'evergleam.enter:welcome'))).toMatch(/園門上/)
    walk(g, [3, 1])
    expect(enterBlock(g.k, g.state, 'welcome')).toBeNull()
    expect(enterBlock(g.k, g.state, 'bath')).toMatch(/園門上/)
    expect(reasonOf(() => use(g, 'evergleam.nothing'))).toContain('這裡沒有')
    use(g, 'evergleam.enter:welcome')
    expect(enterBlock(g.k, g.state, 'welcome')).toBe('你已經在永晝園裡了。')
    expect(reasonOf(() => use(g, 'evergleam.enter:welcome'))).toBe('你已經在永晝園裡了。')
  })

  it('深海裡走來的（活動 deep 進行中）也走得進去、報告都放行；出口鈴出來回到群落的園門', () => {
    const g = rig({ inDeep: true })
    toDoor(g)
    use(g, 'evergleam.enter:welcome')
    expect(active(g)).toEqual(expect.arrayContaining(['deep', 'colony', 'netrun']))
    walk(g, marks(g, 'b')[0]!.at)
    use(g, 'evergleam.bell')
    expect(active(g)).toEqual(['deep', 'colony', 'dive'])
    expect(g.state.maps.at).toMatchObject({ sheet: 'town', x: 3, y: 1 })
    expect(useIds(g)).toContain('evergleam.enter:welcome')
  })

  it('沒有 colony：沒有門（走不進群落、沒有「走進去」、硬走進去的原因是不在園門上）、視圖是不在園裡', () => {
    const g = rig({ noColony: true })
    expect(g.k.activity.get('colony')).toBeUndefined()
    expect(() => g.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN)).toThrow()
    expect(usesHere(g)).toEqual([])
    expect(enterBlock(g.k, g.state, 'welcome')).toMatch(/園門上/)
    expect(reasonOf(() => use(g, 'evergleam.enter:welcome'))).toMatch(/園門上/)
    expect(evergleamView(g.k, g.state).active).toBe(false)
  })

  it('沒有 evergleam：colony 的園門只列灰掉的「推門」（開著的是「這扇門後面還沒有路。」、關著的照原因）', () => {
    const open = rig({ noEvergleam: true })
    toDoor(open)
    expect(usesHere(open)).toEqual([{ id: 'colony.door:welcome', name: '推門', block: NO_ROAD }])
    const shut = rig({ noEvergleam: true, sink: 50 })
    toDoor(shut)
    expect(usesHere(shut)).toEqual([{ id: 'colony.door:welcome', name: '推門', block: NOT_YET }])
    expect(NO_ROAD).toBe(EVERGLEAM_NO_ROAD)
    expect(NOT_YET).toBe(EVERGLEAM_NOT_YET)
    expect(CLOSED_TODAY).toBe(EVERGLEAM_CLOSED_TODAY)
  })
})

// ===================================================================================================================
// 三、沉溺怎麼漲（CYBERSPACE 8.9 節的表）
// ===================================================================================================================

describe('沉溺怎麼漲', () => {
  it('進園 +2 與前庭 +3；往下一層 +3、+4、+4（M6 四層 +3、+3、+4、+4）；每場戰鬥結束 +1（沒有園區的給與取、netrun 的探索回合 +1 關掉）', async () => {
    const g = rig({ rule: NOSTEP, content: NEUTRAL })
    const s0 = sinkOf(g)
    enter(g)
    expect(sinkOf(g)).toBe(s0 + 2 + 3)
    for (const [layer, amount] of [[2, 3], [3, 4], [4, 4]] as const) {
      await winLayer(g)
      const before = sinkOf(g)
      goDown(g)
      expect(run(g).layer).toBe(layer)
      expect(sinkOf(g) - before, `往第 ${layer} 層`).toBe(amount)
    }
    expect(sinkOf(g, 'c1')).toBe(sinkOf(g))
  })

  it('每場戰鬥結束每個人 +1', async () => {
    const g = rigIn({ rule: NOSTEP, content: NEUTRAL })
    const n = marks(g, 'f').length
    const before = sinkOf(g)
    expect(await winLayer(g)).toBe(n)
    expect(sinkOf(g) - before).toBe(n)
    expect(sinkOf(g, 'c1') - 70).toBe(n)
  })

  it('探索回合：整趟累計每 4 個 +1（只算探索回合、不算休息）', () => {
    const g = rigIn({ content: NEUTRAL })
    const before = sinkOf(g)
    shuttle(g, 3)
    expect(sinkOf(g)).toBe(before)
    shuttle(g, 1)
    expect(sinkOf(g)).toBe(before + 1)
    shuttle(g, 4)
    expect(sinkOf(g)).toBe(before + 2)
  })

  it('估一趟：沒有園區的給與取，進園與四層 +16、探索回合、戰鬥結算合計約 +30（26～34）；有兩個園區的取（含帳用沉溺抵以外的）大約 +35～40（32～46）', async () => {
    const total = async (o: Rig, axis: 'relation' | 'sense'): Promise<number> => {
      const g = rig(o)
      const s0 = sinkOf(g)
      enter(g, axis)
      await reach(g, 4)
      await winLayer(g)
      return sinkOf(g) - s0
    }
    const plain = await total({ content: NEUTRAL, rule: DENSE }, 'relation')
    expect(plain).toBeGreaterThanOrEqual(26)
    expect(plain).toBeLessThanOrEqual(34)
    const full = await total({ rule: DENSE }, 'relation')
    expect(full).toBeGreaterThan(plain)
    expect(full).toBeGreaterThanOrEqual(32)
    expect(full).toBeLessThanOrEqual(46)
  }, 60_000)

  it('快感傷害 ×1.5 進位、單一來源夾在 6：1 → 2、2 → 3、3 → 5、4 → 6、5 → 6（區的 pleasure_mult 與 hit_cap）', async () => {
    PLAN.sink = [1, 2, 3, 4, 5]
    PLAN.got = []
    const g = rigIn()
    startFight(g)
    untilPc(g)
    for (let i = 0; i < 5; i++) expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(PLAN.got).toEqual([2, 3, 5, 6, 6])
    PLAN.sink = []
  })
})

// ===================================================================================================================
// 四、歡迎回來廳
// ===================================================================================================================

describe('歡迎回來廳：給（開場 +10% 生命、感載 −5、沉積多擲一次）與取（每場 +1、離開時的帳）', () => {
  /** 打贏前庭、走到歡迎回來廳那一層的入口。 */
  async function atWelcome(o: Rig = {}): Promise<G> {
    const g = rigIn(o)
    await reach(g, 2)
    return g
  }

  it('這一層的第一個遭遇：開戰時全隊生命 +10%（max 的 10%，不超過上限）、單位的感載 −5；湯屋與前庭沒有', async () => {
    const g = await atWelcome()
    expect(run(g).layer).toBe(2)
    expect(evergleamView(g.k, g.state)).toMatchObject({ layer: 2, layerName: '歡迎回來廳', zone: 'welcome' })
    const foe = approach(g)
    addTrack(g, 'hp', -20)
    addTrack(g, 'load', 12)
    addTrack(g, 'load', 12, 'c1')
    const c1hp = g.state.actors.c1!.hp
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(g.state.actors.pc!.hp).toBe(20 + 4)
    expect(g.state.actors.c1!.hp).toBe(c1hp)
    // 單位帶進來的感載是 12，開場排掉 5；輪到他的時候戰鬥照常消退一次（測試給的基礎 2），所以是 7（還沒輪到）或 5
    for (const u of allies(g)) {
      expect(u.decay).toBe(2)
      expect([12 - 5, 12 - 5 - 2]).toContain(u.load!.now)
    }
    expect(linkOf(g.state.battle!)).toMatchObject({ run: 'e1', layer: 2, zone: 'welcome', guard: true, calm_at: 60, load_down: 5, end_sink: 1 })
    // 前庭：沒有這一筆
    const y = rigIn()
    const yFoe = approach(y)
    addTrack(y, 'hp', -20)
    addTrack(y, 'load', 12)
    y.commit(useNode(y.k, y.state, 'fight', yFoe.id))
    expect(y.state.actors.pc!.hp).toBe(20)
    expect([12, 12 - 2]).toContain(allies(y).find((u) => u.actor === 'pc')!.load!.now)
  })

  it('每一場都補（M6-data-seams 第 10 項；8.9 節「每場戰鬥開始」）：這一層第二場、第三場開戰時一樣全隊生命 +10%（上限內），每場的報告都有那一句', async () => {
    const g = await atWelcome({ rule: DENSE })
    const n = marks(g, 'f').length
    expect(n).toBeGreaterThanOrEqual(2)
    let fights = 0
    for (let i = 0; i < n; i++) {
      const m = marks(g, 'f')[i]!
      if (netExt(g).foes[g.state.maps.at!.sheet]?.[m.id]?.done) continue
      const foe = approach(g, i)
      addTrack(g, 'hp', 20 - g.state.actors.pc!.hp)
      const rs = g.commit(useNode(g.k, g.state, 'fight', foe.id))
      expect(g.state.actors.pc!.hp, `第 ${fights + 1} 場`).toBe(24)
      expect(rs.map((r) => r.outcome.summary).join('')).toContain('全隊生命 +10%')
      expect(await finish(g)).toBe('win')
      fights += 1
    }
    expect(fights).toBeGreaterThanOrEqual(2)
  })

  it('生命補到上限為止（只差 1 點就只補 1 點）', async () => {
    const g = await atWelcome()
    const foe = approach(g)
    addTrack(g, 'hp', -1)
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(g.state.actors.pc!.hp).toBe(40)
  })

  it('每場戰鬥結束每個人沉溺 +1（netrun 自己的 +1 之外）：前庭一場 +1、這一層一場 +2', async () => {
    const y = rigIn({ rule: NOSTEP })
    const b0 = sinkOf(y)
    const nY = await winLayer(y)
    expect(sinkOf(y) - b0).toBe(nY)
    goDown(y)
    const b1 = sinkOf(y)
    const nW = await winLayer(y)
    expect(sinkOf(y) - b1).toBe(nW * 2)
    expect(sinkOf(y, 'c1')).toBe(sinkOf(y))
  })

  it('這一層拿到的沉積記成帳（沉積多擲一次）；帳沒結清往下一層擋下、原因一句；在閘門那一格逐筆結清', async () => {
    const g = rigIn()
    await reach(g, 2)
    await winLayer(g)
    const toll = run(g).toll!
    expect(toll.length).toBeGreaterThanOrEqual(5)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
    expect(useIds(g)).toEqual(expect.arrayContaining(['descend', 'evergleam.toll:item', 'evergleam.toll:sink']))
    expect(usesHere(g).find((u) => u.id === 'evergleam.toll:sink')!.name).toBe('沉溺 +2')
    expect(usesHere(g).find((u) => u.id === 'evergleam.toll:item')!.name).toMatch(/^交出/)
    // 帳沒結清：格子上的「往下一層」直接灰掉（netrun.descend_block；M6-people 寅），不必按下去才知道
    expect(usesHere(g).find((u) => u.id === 'descend')!.block).toBe(EVERGLEAM_TOLL_BLOCK)
    const before = stateHash(g.state)
    expect(reasonOf(() => g.commit(descend(g.k, g.state)))).toMatch(/帳還沒結清/)
    expect(stateHash(g.state)).toBe(before)
    expect(evergleamView(g.k, g.state).toll).toHaveLength(toll.length)
    expect(run(g).layer).toBe(2)
  })

  it('結帳：交出那一件（東西少一件、沉溺不動）或沉溺 +2（全隊每人）；全部結清了才下得去；身上沒有那件東西就只能用沉溺抵', async () => {
    const g = await atWelcome({ rule: NOSTEP })
    await winLayer(g)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
    const first = run(g).toll![0]!.item
    const n0 = run(g).toll!.length
    const have = inv(g, first)
    const sink0 = sinkOf(g)
    const rs = use(g, 'evergleam.toll:item')
    expect(actionsOf(rs)).toEqual(['evergleam.toll'])
    expect(inv(g, first)).toBe(have - 1)
    expect(sinkOf(g)).toBe(sink0)
    expect(run(g).toll).toHaveLength(n0 - 1)
    const sink1 = sinkOf(g)
    use(g, 'evergleam.toll:sink')
    expect(sinkOf(g)).toBe(sink1 + 2)
    expect(sinkOf(g, 'c1')).toBe(sinkOf(g))
    expect(run(g).toll).toHaveLength(n0 - 2)
    // 身上沒有了：交出那件不成立，用沉溺抵
    commit(g, [{ op: 'item', id: run(g).toll![0]!.item, qty: -inv(g, run(g).toll![0]!.item) }])
    expect(usesHere(g).find((u) => u.id === 'evergleam.toll:item')!.block).toMatch(/身上已經沒有/)
    expect(reasonOf(() => use(g, 'evergleam.toll:item'))).toMatch(/身上已經沒有/)
    while (run(g).toll?.length) use(g, 'evergleam.toll:sink')
    expect(evergleamView(g.k, g.state).toll).toEqual([])
    g.commit(descend(g.k, g.state))
    expect(run(g).layer).toBe(3)
    expect(reasonOf(() => use(g, 'evergleam.toll:sink'))).toMatch(/閘門|沒有帳/)
  })

  it('沉積的擲法：次數 = 1 ＋ 這一層的沉積多擲 ＋ 全隊沉溺 60 以上的人數；首領起算 2 次；同一個狀態同一格擲出一樣的東西（純函式）', async () => {
    const g = await atWelcome()
    const r = (o: { boss?: boolean; cell: string; layer?: number }) => rollSediment(g.k, g.state, o)
    expect(g.state.actors.pc!.sink).toBeGreaterThanOrEqual(60)
    expect(r({ cell: 'x', layer: 2 }).rolls).toBe(1 + 1 + 2)
    expect(r({ cell: 'x', layer: 2, boss: true }).rolls).toBe(2 + 1 + 2)
    expect(r({ cell: 'x', layer: 3 }).rolls).toBe(1 + 0 + 2)
    expect(r({ cell: 'x', layer: 1 }).rolls).toBe(1 + 0 + 2)
    setSink(g, 30, 'c1')
    expect(r({ cell: 'x', layer: 2 }).rolls).toBe(1 + 1 + 1)
    setSink(g, 30)
    expect(r({ cell: 'x', layer: 2 }).rolls).toBe(1 + 1)
    expect(r({ cell: 'x', layer: 2, boss: true })).toEqual(r({ cell: 'x', layer: 2, boss: true }))
    const kinds = new Set<string>()
    for (let i = 0; i < 40; i++) for (const id of r({ cell: `c${i}`, layer: 2 }).items) kinds.add(id)
    expect([...kinds].every((id) => ['it_w1', 'it_w2', 'it_o', 'it_dream', 'it_skin', 'it_tape'].includes(id))).toBe(true)
    expect(kinds.has('it_b1')).toBe(false)
  })
})

// ===================================================================================================================
// 五、湯屋
// ===================================================================================================================

describe('湯屋：給（短休生命回滿、被照亮的人命中 +1）與取（探索回合感載不消退、每 3 個探索回合 +1、被照亮的人感載 ×1.5）', () => {
  /** 從湯屋街進去、打贏前庭、走到湯屋這一層（層 2）的入口。 */
  async function atBath(o: Rig = {}): Promise<G> {
    const g = rigIn(o, 'sense')
    await reach(g, 2)
    return g
  }

  it('休息室的短休：前庭只做原本的、湯屋把全隊生命補滿', async () => {
    const g = rigIn({}, 'sense')
    walk(g, marks(g, 'r')[0]!.at)
    addTrack(g, 'hp', -25)
    addTrack(g, 'hp', -10, 'c1')
    const hurt = g.state.actors.pc!.hp
    g.commit(useNode(g.k, g.state, 'rest'))
    expect(g.state.actors.pc!.hp).toBe(hurt)
    expect(g.state.actors.c1!.hp).toBeLessThan(40)
    await reach(g, 2)
    expect(evergleamView(g.k, g.state)).toMatchObject({ zone: 'bath' })
    walk(g, marks(g, 'r')[0]!.at)
    addTrack(g, 'hp', -25)
    addTrack(g, 'hp', -10, 'c1')
    const rs = g.commit(useNode(g.k, g.state, 'rest'))
    expect(g.state.actors.pc!.hp).toBe(40)
    expect(g.state.actors.c1!.hp).toBe(40)
    expect(rs[0]!.outcome.summary).toContain('生命回滿')
  })

  it('這一層探索回合感載不消退（連基礎的消退也停；netrun 的 setup.layer_decay，M7-net-gaps）；前庭照常退；離開這一層又退了', async () => {
    const y = rigIn({}, 'sense')
    // 進園時交給 netrun 的設定：湯屋那一層（感官軸：園區 A）是 false，其餘照常
    expect(parseSetup(net(y).setup).parsed.layerDecay).toEqual([true, false, true, true])
    expect(y.k.stats.stat(y.state, 'pc', 'net_load_decay')).toBe(2)
    addTrack(y, 'load', 10)
    shuttle(y, 2)
    expect(y.state.actors.pc!.load).toBe(6)
    await reach(y, 2)
    // 衍生數值不再被壓成 0（M7-net-gaps 之前的繞法拿掉了）：是 netrun 照 setup 跳過這一層的消退
    expect(y.k.stats.stat(y.state, 'pc', 'net_load_decay')).toBe(2)
    addTrack(y, 'load', 10)
    addTrack(y, 'load', 10, 'c1')
    shuttle(y, 3)
    expect(y.state.actors.pc!.load).toBe(10)
    expect(y.state.actors.c1!.load).toBe(10)
  })

  it('戰鬥裡的感載消退照常（netrun 只跳過探索回合的消退，單位抄的是真正的值）；戰鬥一結束這一層探索回合又不退', async () => {
    const g = await atBath()
    startFight(g)
    for (const u of allies(g)) expect(u.decay).toBe(2)
    expect(await finish(g)).toBe('win')
    addTrack(g, 'load', 10)
    const load = g.state.actors.pc!.load
    shuttle(g, 2)
    expect(g.state.actors.pc!.load).toBe(load)
  })

  it('每 3 個探索回合沉溺 +1（進這一層以後算；netrun 自己的每 4 個 +1 關掉；兩條都加的情形下面另外驗）', async () => {
    const g = await atBath({ rule: NOSTEP })
    const before = sinkOf(g)
    shuttle(g, 2)
    expect(sinkOf(g)).toBe(before)
    shuttle(g, 1)
    expect(sinkOf(g)).toBe(before + 1)
    expect(sinkOf(g, 'c1')).toBe(sinkOf(g))
    shuttle(g, 3)
    expect(sinkOf(g)).toBe(before + 2)
    // 前庭沒有這一條
    const y = rigIn({ rule: NOSTEP }, 'sense')
    const y0 = sinkOf(y)
    shuttle(y, 6)
    expect(sinkOf(y)).toBe(y0)
  })

  it('兩條都加：湯屋每 3 個 +1、netrun 每 4 個 +1（整趟累計）', async () => {
    const g = await atBath()
    const before = sinkOf(g)
    const steps0 = (net(g).sink as { steps: number }).steps
    shuttle(g, 12)
    const steps = (net(g).sink as { steps: number }).steps - steps0
    expect(steps).toBe(12)
    expect(sinkOf(g) - before).toBe(Math.floor(12 / 3) + (Math.floor((steps0 + 12) / 4) - Math.floor(steps0 / 4)))
  })

  it('被照亮的人（每輪隨機一個）命中 +1、受到的感載 ×1.5（+50%）；其他人沒有；歡迎回來廳與前庭沒有聚光', async () => {
    const g = await atBath()
    startFight(g)
    for (let round = 0; round < 3; round++) {
      const lit = allies(g).filter((u) => u.uses[EVERGLEAM_SPOT])
      expect(lit, `第 ${g.state.battle!.round} 輪`).toHaveLength(1)
      const r = battleRun(g)
      expect(r.mods('hit', lit[0]!)).toEqual(expect.arrayContaining([expect.objectContaining({ value: 1, source: 'zone' })]))
      expect(r.mods('load_taken_pct', lit[0]!).find((p) => p.source === 'zone')).toMatchObject({ value: 50 })
      const dark = allies(g).find((u) => !u.uses[EVERGLEAM_SPOT])!
      expect(r.mods('hit', dark).filter((p) => p.source === 'zone')).toEqual([])
      expect(r.mods('load_taken_pct', dark).filter((p) => p.source === 'zone')).toEqual([])
      const round = g.state.battle!.round
      for (let i = 0; i < 40 && g.battle && !g.battle.result && g.state.battle!.round === round; i++) g.battleNext({ anyone: true })
      if (!g.battle || g.battle.result) break
    }
    const y = rigIn({}, 'sense')
    startFight(y)
    expect(allies(y).some((u) => u.uses[EVERGLEAM_SPOT])).toBe(false)
  })

  it('聚光跟著戰鬥狀態進存檔（M7-net-gaps 第 5 項）：打到一半存檔再讀檔，被照亮的還是同一個人、加成照算；一趟的狀態沒有 spot 這個欄位', async () => {
    const g = await atBath()
    startFight(g)
    const lit = allies(g).find((u) => u.uses[EVERGLEAM_SPOT])!
    roundTrip(g, '湯屋打到一半')
    const again = allies(g).find((u) => u.uses[EVERGLEAM_SPOT])!
    expect(again.id).toBe(lit.id)
    expect(battleRun(g).mods('hit', again)).toEqual(expect.arrayContaining([expect.objectContaining({ value: 1, source: 'zone' })]))
    expect(Object.keys(run(g))).not.toContain('spot')
  })
})

// ===================================================================================================================
// 六、休息室：留一會兒
// ===================================================================================================================

describe('休息室：留一會兒', () => {
  it('前庭：每個人生命全滿、清掉一個負面狀況（習慣不清）、沉溺 +2；每一層一次；這一層沒有園區所以傾向不長', () => {
    const g = rigIn({ tags: { tg_rel: 'has' } })
    const r1 = marks(g, 'r')[0]!
    walk(g, r1.at)
    expect(usesHere(g)).toEqual([{ id: 'rest', name: '短休', block: null }, { id: 'evergleam.stay', name: '留一會兒', block: null }])
    addTrack(g, 'hp', -25)
    addTrack(g, 'hp', -5, 'c1')
    commit(g, [{ op: 'actor.condition', id: 'pc', condition: 'injured_leg' }, { op: 'actor.condition', id: 'pc', condition: 'habit:tg_rel', until: 99999999 }, { op: 'actor.condition', id: 'c1', condition: 'net_burn' }])
    const s0 = sinkOf(g)
    const rs = use(g, 'evergleam.stay')
    expect(actionsOf(rs)).toEqual(['evergleam.stay'])
    expect(g.state.actors.pc!.hp).toBe(40)
    expect(g.state.actors.c1!.hp).toBe(40)
    expect(condIds(g)).toEqual(['habit:tg_rel'])
    expect(condIds(g, 'c1')).toEqual([])
    expect(sinkOf(g)).toBe(s0 + 2)
    expect(sinkOf(g, 'c1')).toBe(s0 + 2)
    expect(g.state.actors.pc!.ext.xp).toBeUndefined()
    expect(run(g).stayed).toEqual([1])
    expect(usesHere(g).find((u) => u.id === 'evergleam.stay')!.block).toBe('這一層已經留過一會兒了。')
    const before = stateHash(g.state)
    expect(reasonOf(() => use(g, 'evergleam.stay'))).toBe('這一層已經留過一會兒了。')
    expect(stateHash(g.state)).toBe(before)
  })

  it('園區那一層：這一軸的傾向經驗 +1（他有的標籤優先，沒有就用層主的標籤）；每一層各一次', async () => {
    const g = rigIn({ tags: { tg_rel: 'has' } })
    walk(g, marks(g, 'r')[0]!.at)
    use(g, 'evergleam.stay')
    await reach(g, 2)
    expect(evergleamView(g.k, g.state)).toMatchObject({ zone: 'welcome' })
    walk(g, marks(g, 'r')[0]!.at)
    expect(usesHere(g).find((u) => u.id === 'evergleam.stay')!.block).toBeNull()
    use(g, 'evergleam.stay')
    expect(run(g).stayed).toEqual([1, 2])
    expect(g.state.actors.pc!.ext.xp).toEqual({ tg_rel: 1 })
    const lordTag = run(g).boss_tag
    expect(['溺愛', '恩與債']).toContain(lordTag)
    expect(Object.keys(g.state.actors.c1!.ext.xp as Rec)).toHaveLength(1)
    expect(['tg_rel', 'tg_rel2']).toContain(Object.keys(g.state.actors.c1!.ext.xp as Rec)[0])
    expect(Object.values(g.state.actors.c1!.ext.xp as Rec)).toEqual([1])
  })

  it('沒有傾向的功能（沒有人註冊效果 tendency、也沒有傾向標籤）：照樣留得了，只是傾向不長', async () => {
    const g = rigIn({ noTendency: true })
    expect(g.k.effects.has('tendency')).toBe(false)
    await reach(g, 2)
    walk(g, marks(g, 'r')[0]!.at)
    addTrack(g, 'hp', -10)
    use(g, 'evergleam.stay')
    expect(run(g).stayed).toEqual([2])
    expect(g.state.actors.pc!.hp).toBe(40)
    expect(g.state.actors.pc!.ext.xp).toBeUndefined()
  })

  it('不在休息室上不能留；戰鬥中不能留', () => {
    const g = rigIn()
    expect(reasonOf(() => use(g, 'evergleam.stay'))).toMatch(/休息室/)
    const foe = approach(g)
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(reasonOf(() => use(g, 'evergleam.stay'))).toMatch(/休息室/)
  })
})

// ===================================================================================================================
// 七、出口鈴
// ===================================================================================================================

describe('出口鈴：層 1、2 有（免檢定登出、東西全帶）；層 3、原點沒有', () => {
  it('層 1：站在出口鈴上列「敲出口鈴」（取代 netrun 的安全點登出）；敲了就收掉這一趟：不用檢定、不加沉溺、東西帶著、回到群落的園門', () => {
    const g = rigIn()
    walk(g, marks(g, 'b')[0]!.at)
    expect(usesHere(g)).toEqual([{ id: 'evergleam.bell', name: '敲出口鈴', block: null }])
    commit(g, [{ op: 'item', id: 'it_o', qty: 2 }])
    const s0 = sinkOf(g)
    const rs = use(g, 'evergleam.bell')
    expect(actionsOf(rs)).toEqual(['evergleam.bell', 'netrun.end', 'colony.back', 'evergleam.close'])
    expect(reports(g, 'netrun.unplug')).toEqual([])
    expect(readRun(g.state)).toBeNull()
    expect(ev(g)).toMatchObject({ seq: 1, last: { how: 'bell', layer: 1 } })
    expect(ev(g).run).toBeUndefined()
    expect(sinkOf(g)).toBe(s0)
    expect(inv(g, 'it_o')).toBe(2)
    expect(active(g)).toEqual(['colony'])
    expect(g.state.maps.at).toMatchObject({ sheet: 'town', x: 3, y: 1 })
    expect(evergleamView(g.k, g.state)).toMatchObject({ active: false, last: { how: 'bell', layer: 1 } })
    // 可以再進一趟（第二趟編號 e2）
    expect(useIds(g)).toContain('evergleam.enter:welcome')
    use(g, 'evergleam.enter:welcome')
    expect(run(g).id).toBe('e2')
  })

  it('層 2：也有出口鈴', async () => {
    const g = rigIn({}, 'sense')
    await reach(g, 2)
    walk(g, marks(g, 'b')[0]!.at)
    expect(useIds(g)).toEqual(['evergleam.bell'])
    use(g, 'evergleam.bell')
    expect(ev(g).last).toMatchObject({ how: 'bell', layer: 2, max_layer: 2 })
    expect(readRun(g.state)).toBeNull()
  })

  it('層 3 與原點：沒有出口鈴（沒有那一格、硬敲也不成立），要拔線就走檢定', async () => {
    const g = rigIn({}, 'sense')
    await reach(g, 3)
    expect(marks(g, 'b')).toHaveLength(0)
    expect(evergleamView(g.k, g.state)).toMatchObject({ layer: 3, bell: false, bells: [1, 2] })
    expect(reasonOf(() => use(g, 'evergleam.bell'))).toMatch(/出口鈴/)
    expect(unplugPlan(g.k, g.state, net(g)).kind).toBe('check')
    await reach(g, 4)
    expect(marks(g, 'b')).toHaveLength(0)
    expect(evergleamView(g.k, g.state)).toMatchObject({ layer: 4, bell: false })
    expect(reasonOf(() => use(g, 'evergleam.bell'))).toMatch(/出口鈴/)
  })

  it('出口鈴的層是規則表的 bells；改成 [1]：層 2 就沒有', async () => {
    const g = rigIn({ rule: { bells: [1] } }, 'sense')
    await reach(g, 2)
    expect(marks(g, 'b')).toHaveLength(0)
    expect(evergleamView(g.k, g.state).bells).toEqual([1])
  })
})

// ===================================================================================================================
// 八、拔線與 lock
// ===================================================================================================================

/** 第一個讓 want 成立的世界種子（種子不同，骰面不同）。 */
function seedWhere(want: (g: G) => boolean, o: Rig = {}, axis: 'relation' | 'sense' = 'relation'): number {
  for (let seed = 1; seed < 120; seed++) {
    try {
      if (want(rigIn({ ...o, seed }, axis))) return seed
    } catch {
      // 這個種子開不成，換下一個
    }
  }
  throw new Error('找不到合適的種子')
}

describe('拔線與 lock（區的 sink 表：DC 12 ＋ 沉溺÷8、失敗 +2；80 以上每層開始過定力）', () => {
  it('拔線的 DC = 12 ＋ 沉溺 ÷ 8（無條件捨去、最高 25），每個人各算各的', () => {
    const g = rigIn()
    setSink(g, 70)
    setSink(g, 31, 'c1')
    expect(unplugPlan(g.k, g.state, net(g))).toMatchObject({ kind: 'check', checks: [{ id: 'pc', dc: 12 + 8 }, { id: 'c1', dc: 12 + 3 }] })
    setSink(g, 0)
    setSink(g, 7, 'c1')
    expect(unplugPlan(g.k, g.state, net(g))).toMatchObject({ checks: [{ id: 'pc', dc: 12 }, { id: 'c1', dc: 12 }] })
    setSink(g, 99)
    setSink(g, 400, 'c1')
    expect(unplugPlan(g.k, g.state, net(g))).toMatchObject({ checks: [{ id: 'pc', dc: 24 }, { id: 'c1', dc: 25 }] })
  })

  it('拔線成功：這一趟收掉（logout）、不加沉溺；失敗：沉溺 +2、這一層不能再拔，但出口鈴不受影響', () => {
    const ok = seedWhere((g) => {
      setSink(g, 0)
      setSink(g, 0, 'c1')
      return logout(g.k, g.state).action === 'netrun.logout'
    })
    const a = rigIn({ seed: ok })
    setSink(a, 0)
    setSink(a, 0, 'c1')
    const rs = a.commit(logout(a.k, a.state))
    expect(actionsOf(rs)).toEqual(expect.arrayContaining(['netrun.logout', 'evergleam.close']))
    expect(ev(a)).toMatchObject({ last: { how: 'logout', layer: 1 } })
    expect(readRun(a.state)).toBeNull()
    expect(sinkOf(a)).toBe(0)
    const bad = seedWhere((g) => {
      setSink(g, 300)
      setSink(g, 300, 'c1')
      return logout(g.k, g.state).outcome.result === 'unplug_fail'
    })
    const b = rigIn({ seed: bad })
    setSink(b, 300)
    setSink(b, 300, 'c1')
    const fail = b.commit(logout(b.k, b.state))
    expect(fail[0]!.outcome.result).toBe('unplug_fail')
    expect(readRun(b.state)).not.toBeNull()
    expect(run(b).layer).toBe(1)
    expect(sinkOf(b)).toBe(302)
    expect(reasonOf(() => logout(b.k, b.state))).toMatch(/不能再拔/)
    walk(b, marks(b, 'b')[0]!.at)
    use(b, 'evergleam.bell')
    expect(ev(b).last).toMatchObject({ how: 'bell', layer: 1, max_layer: 1 })
    expect(sinkOf(b)).toBe(302)
  })

  it('lock：進這一層時沉溺（含剛加上的）≥ 80 的人過一次定力（DC 照等級），失敗的人這一層不能主動拔線，出口鈴不受影響；不到 80 的人不檢定', () => {
    const grade5 = { layers: [{ name: '前庭', grade: 5 }, { name: '園區 A', grade: 5 }, { name: '園區 B', grade: 5 }, { name: '原點', grade: 5 }] }
    const lockSeed = (fail: boolean) => seedWhere((g) => ((net(g).sink!.locked.l1?.length ?? 0) > 0) === fail, { sink: 77, rule: grade5 })
    const locked = rigIn({ sink: 77, rule: grade5, seed: lockSeed(true) })
    expect(sinkOf(locked)).toBe(82)
    const ids = net(locked).sink!.locked.l1!
    expect(ids.length).toBeGreaterThan(0)
    const plan = unplugPlan(locked.k, locked.state, net(locked))
    expect(plan.kind).toBe('blocked')
    const names = ids.map((id) => locked.state.actors[id]!.name).join('、')
    expect(reasonOf(() => logout(locked.k, locked.state))).toBe(`${names}不想走：這一層不能主動拔線，只能走到安全點。`)
    walk(locked, marks(locked, 'b')[0]!.at)
    use(locked, 'evergleam.bell')
    expect(ev(locked).last).toMatchObject({ how: 'bell', layer: 1, max_layer: 1 })
    const free = rigIn({ sink: 77, rule: grade5, seed: lockSeed(false) })
    expect(net(free).sink!.locked).toEqual({})
    expect(unplugPlan(free.k, free.state, net(free)).kind).toBe('check')
    // 75 + 5 = 80 的人要檢定；74 + 5 = 79 的人不檢定
    const under = rigIn({ sink: 74, rule: grade5 })
    expect(net(under).sink!.locked).toEqual({})
    expect(reports(under, 'netrun.enter')[0]!.timeline.some((b) => b.tag === 'netrun.lock')).toBe(false)
  })
})

// ===================================================================================================================
// 九、原點與接待員
// ===================================================================================================================

describe('原點：推薦、接待員、沉積掉兩次、打贏散場', () => {
  const TAGGED: Rig = { tags: { tg_sense: 'has' }, ctags: { tg_rel: 'has' } }

  it('一般位置的碎片照每個人的傾向標籤推薦：第 index 隻對第 index 個人，標籤對得上的優先；沒有標籤的人隨機一軸；不挑層主與接待員', () => {
    const g = rig(TAGGED)
    const pick = (index: number, seed = 7) => pickOriginFoe(g.k, g.state, { seed, key: 'k', index })
    for (let seed = 1; seed <= 12; seed++) {
      expect(pick(0, seed)).toSatisfy((id: string) => ['en_ev_spot', 'en_ev_mic'].includes(id))
      expect(pick(1, seed)).toBe('en_ev_blanket')
      expect(pick(2, seed)).toSatisfy((id: string) => ['en_ev_spot', 'en_ev_mic'].includes(id))
      expect(pick(3, seed)).toBe('en_ev_blanket')
    }
    const plain = rig()
    const nonLord = new Set(fragmentsOpen(plain.k, plain.state).filter((f) => !f.lord && f.zone !== 'origin').map((f) => f.id))
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const id = pickOriginFoe(plain.k, plain.state, { seed, key: 'k', index: seed % 3 })!
      expect(nonLord.has(id)).toBe(true)
      seen.add(id)
    }
    expect(seen.size).toBeGreaterThan(3)
    // 他的標籤是「潛」：不算有標籤
    const latent = rig({ tags: { tg_sense: 'latent' } })
    expect(tagsOf(latent.k, latent.state, 'pc')).toEqual([])
    expect(tagsOf(g.k, g.state, 'pc')).toEqual([{ id: 'tg_sense', name: '暴露', axis: 'sense' }])
  })

  it('首領是永遠的接待員（zone: origin、source: null）：只有這一筆；原點的最後一個守閘門的是它，rank: boss', () => {
    const g = rig()
    for (let seed = 1; seed <= 8; seed++) expect(pickReceptionist(g.k, seed)).toBe('en_ev_concierge')
    expect(fragmentsAll(g.k).filter((f) => f.zone === 'origin').map((f) => f.id)).toEqual(['en_ev_concierge'])
    // 原點的首領不進園區與一般位置的抽法（沒有來源、也不是這一軸的碎片）
    expect(fragmentsOpen(g.k, g.state).some((f) => f.id === 'en_ev_concierge')).toBe(false)
    // 接待員的來源是 null：什麼篩選都關不掉
    const shut = rig({ off: ['ai:rel', 'ai:rel2', 'ai:sense', 'tg_rel2'] })
    expect(pickReceptionist(shut.k, 3)).toBe('en_ev_concierge')
  })

  it('每一層的遭遇：等級照規則表（預設 IV、IV、V、V）；前庭用 foes.yard；層 2、3 守閘門的是該園區的層主（rank: boss）、其餘是該園區的碎片；原點守閘門的是接待員、其餘照推薦', () => {
    const g = rig({ rule: { layers: DEFAULT_EVERGLEAM.layers } })
    const origin = { by: 'evergleam', ref: 'e1', ext: { evergleam: { run: 'e1', door: 'welcome', zones: ['welcome', 'bath'] } } }
    const ref = (layer: number, o: Rec = {}) => foeRefOf(g.k, {
      state: g.state, origin, setup: { seed: 11 }, layer, sheet: `l${layer + 1}`, node: 'f1', guard: false, last: false, index: 1, ranks: ['minion'], ref: { from: 'enemy', id: 'x', rank: 'minion' }, ...o,
    } as never)!
    expect(ref(0, { guard: true, index: 0 })).toMatchObject({ from: 'enemy', id: 'en_yard', grade: 4 })
    const lord2 = ref(1, { guard: true, index: 0 })
    expect(lord2).toMatchObject({ grade: 4, rank: 'boss' })
    expect(['en_ev_steward', 'en_ev_shawl']).toContain(lord2.id)
    const lord3 = ref(2, { guard: true, index: 0 })
    expect(lord3).toMatchObject({ grade: 5, rank: 'boss' })
    expect(['en_ev_cloak', 'en_ev_cook']).toContain(lord3.id)
    const plain2 = ref(1)
    expect(['en_ev_blanket', 'en_ev_choir', 'en_ev_mentor']).toContain(plain2.id)
    const plain3 = ref(2)
    expect(['en_ev_spot', 'en_ev_mic', 'en_ev_tub']).toContain(plain3.id)
    expect(ref(3, { guard: true, last: true, index: 0 })).toMatchObject({ id: 'en_ev_concierge', grade: 5, rank: 'boss' })
    expect(ref(3, { index: 1 })).toMatchObject({ grade: 5 })
    expect(foeRefOf(g.k, { origin: { by: 'core' }, layer: 1 } as never)).toBeUndefined()
  })

  it('碎片的掉落（loot: { sediment: 園區, chance }）：每個單位每一筆擲 times 次，原點擲兩次；成功的給那個園區特有的一件', () => {
    const g = rig()
    const drop = (times: number) => lootDrops(g.k, g.state, { id: 'e1' }, 'cell', [{ id: 'u1', enemy: 'en_ev_blanket' }, { id: 'u2', enemy: 'en_ev_choir' }], times)
    expect(drop(1)).toHaveLength(1)
    expect(drop(2)).toHaveLength(2)
    expect(drop(2).every((id) => ['it_w1', 'it_w2'].includes(id))).toBe(true)
    expect(drop(2)).toEqual(drop(2))
    expect(lootDrops(g.k, g.state, { id: 'e1' }, 'cell', [{ id: 'u3', enemy: 'en_ev_spot' }], 2)).toEqual([])
  })

  it('原點：沒有出口鈴；守閘門的接待員與每個人的推薦；打贏接待員這一趟就收掉（散場）、沉積給兩次以上；不用拔線', async () => {
    // 三個人（0ci：內海的遭遇照人數縮減；兩個人的首領戰只剩接待員，看不到推薦。三個人留接待員加一個，推薦給同伴 1）
    const g = rigIn({ ...TAGGED, party: 3 })
    await reach(g, 4)
    expect(evergleamView(g.k, g.state)).toMatchObject({ layer: 4, layerName: '原點', zone: null, bell: false })
    expect(marks(g, 'b')).toHaveLength(0)
    const items0 = ['it_w1', 'it_w2', 'it_b1', 'it_b2', 'it_o', 'it_dream', 'it_skin', 'it_tape'].reduce((n, id) => n + inv(g, id), 0)
    startFight(g)
    const foes = foesOf(g)
    const boss = foes.filter((u) => u.enemy === 'en_ev_concierge')
    expect(boss).toHaveLength(1)
    expect(boss[0]!.rank).toBe('boss')
    const rest = foes.filter((u) => u.enemy !== 'en_ev_concierge').map((u) => u.enemy)
    expect(rest.length).toBeGreaterThan(0)
    for (const id of rest) expect(['en_ev_blanket', 'en_ev_spot', 'en_ev_mic']).toContain(id)
    expect(linkOf(g.state.battle!)).toMatchObject({ layer: 4, zone: null, guard: true, last: true })
    expect(await finish(g)).toBe('win')
    expect(readRun(g.state)).toBeNull()
    expect(ev(g)).toMatchObject({ last: { how: 'clear', layer: 4 } })
    expect(reports(g, 'evergleam.end')).toHaveLength(1)
    expect(reports(g, 'evergleam.close')).toEqual([])
    expect(active(g)).toEqual(['colony'])
    const items1 = ['it_w1', 'it_w2', 'it_b1', 'it_b2', 'it_o', 'it_dream', 'it_skin', 'it_tape'].reduce((n, id) => n + inv(g, id), 0)
    expect(items1 - items0).toBeGreaterThanOrEqual(2)
    expect(g.state.maps.at).toMatchObject({ sheet: 'town', x: 3, y: 1 })
  }, 60_000)
})

// ===================================================================================================================
// 十、戰敗
// ===================================================================================================================

describe('戰敗（df_polluted_evergleam_plain）：沉溺、習慣、倒下丟東西', () => {
  /** 打輸一場（我方打不動）：回到等著選的戰敗。 */
  async function lose(g: G): Promise<void> {
    WEAK.on = true
    try {
      startFight(g)
      expect(playOut(g).outcome).toBe('lose')
      await g.finishBattle()
    } finally {
      WEAK.on = false
    }
  }

  it('這一場開的戰鬥帶著戰敗事件 df_polluted_evergleam_plain（這個內容有才帶）', async () => {
    const g = rigIn()
    startFight(g)
    expect(g.state.battle!.origin.ext!.defeat_event).toBe('df_polluted_evergleam_plain')
    expect(evRules(g.k).defeat.event).toBe('df_polluted_evergleam_plain')
    const plain = rigIn({ noDefeatEvent: true })
    startFight(plain)
    expect(plain.state.battle!.origin.ext!.defeat_event).toBeUndefined()
    expect(linkOf(plain.state.battle!)).toMatchObject({ run: 'e1' })
  })

  it('全隊倒下被接受：倒下 +2（核心的結算）與這場 +1，之後再 +1d4＋4（5～8，每人各擲）、不重複算倒下；主角帶回 habit:<層主的標籤> 七天（使用者裁決 7 天）；這一趟收掉、回到群落的園門', async () => {
    const g = rigIn({ rule: NOSTEP })
    const s0 = { pc: sinkOf(g), c1: sinkOf(g, 'c1') }
    await lose(g)
    // 核心的結算：這場戰鬥結束 +1（netrun）、倒下 +2
    expect(sinkOf(g) - s0.pc).toBe(3)
    expect(sinkOf(g, 'c1') - s0.c1).toBe(3)
    expect(run(g).downed).toEqual(['pc', 'c1'])
    g.commit(chooseOption(g.k, g.state, 'o1'))
    const rs = g.commit(acceptDefeat(g.k, g.state))
    expect(actionsOf(rs)).toEqual(['defeat.accept', 'colony.back', 'evergleam.close'])
    for (const [id, base] of Object.entries(s0)) {
      const gain = sinkOf(g, id) - base - 3
      expect(gain, id).toBeGreaterThanOrEqual(5)
      expect(gain, id).toBeLessThanOrEqual(8)
      // 倒下的 2 ＋ 1d4＋4：7～10
      expect(sinkOf(g, id) - base - 1).toBeGreaterThanOrEqual(7)
      expect(sinkOf(g, id) - base - 1).toBeLessThanOrEqual(10)
    }
    const habit = g.state.actors.pc!.conditions.find((c) => c.id.startsWith('habit:'))!
    expect(['habit:tg_rel', 'habit:tg_rel2']).toContain(habit.id)
    expect(habit.until! - toMinutes(g.state.time)).toBeGreaterThan(7 * 1440 - 120)
    expect(habit.until! - toMinutes(g.state.time)).toBeLessThanOrEqual(7 * 1440)
    expect(condIds(g, 'c1').filter((c) => c.startsWith('habit:'))).toEqual([])
    expect(ev(g)).toMatchObject({ last: { how: 'defeat', layer: 1 } })
    expect(ev(g).run).toBeUndefined()
    expect(readRun(g.state)).toBeNull()
    expect(active(g)).toEqual(['colony'])
    expect(g.state.maps.at).toMatchObject({ sheet: 'town', x: 3, y: 1 })
    expect(rs[2]!.outcome.summary).toContain('倒在園裡')
  })

  it('戰敗還沒接受（等著選）時這一趟還沒結束：只記下倒下的人，沒有 evergleam.close、沒有習慣', async () => {
    const g = rigIn()
    await lose(g)
    expect(run(g).downed).toEqual(['pc', 'c1'])
    expect(ev(g).run).toBeDefined()
    expect(readRun(g.state)).not.toBeNull()
    expect(reports(g, 'evergleam.close')).toEqual([])
    expect(condIds(g).filter((c) => c.startsWith('habit:'))).toEqual([])
  })

  it('倒下丟東西：d6 擲到 1～4 丟（一般是 1～3）：netrun 照進園時的 setup.lose 丟（M7-net-gaps；同一個固定亂數）；5、6 不丟；帶出來的那一件一定丟', () => {
    const g = rigIn()
    expect(parseSetup(net(g).setup).parsed.lose).toEqual([1, 4])
    const loot = Array.from({ length: 40 }, () => ({ kind: 'item' as const, id: 'it_o', qty: 1, name: '牆外的構裝' }))
    commit(g, [{ op: 'item', id: 'it_o', qty: 40 }])
    const roll = (i: number) => deriveRng(g.state.rng, `netrun/${net(g).id}/lose/${i}`).int(1, 6)
    const rolls = loot.map((_, i) => roll(i))
    const fours = rolls.filter((r) => r === 4).length
    expect(fours).toBeGreaterThan(0)
    expect(rolls.some((r) => r >= 5)).toBe(true)
    const out = lossOf(g.k, g.state, { ...net(g), loot })
    expect(out.lost).toHaveLength(rolls.filter((r) => r <= 4).length)
    expect(out.lines[0]).toContain('牆外的構裝')
    // 規則表把範圍改成 1～3（和 netrun 的預設一樣）：只丟 1～3
    const same = rigIn({ rule: { defeat: { loss: [1, 3] } } })
    expect(parseSetup(net(same).setup).parsed.lose).toEqual([1, 3])
    commit(same, [{ op: 'item', id: 'it_o', qty: 40 }])
    const rolls3 = loot.map((_, i) => deriveRng(same.state.rng, `netrun/${net(same).id}/lose/${i}`).int(1, 6))
    expect(lossOf(same.k, same.state, { ...net(same), loot }).lost).toHaveLength(rolls3.filter((r) => r <= 3).length)
    // 帶出來的那一件（goal）一定丟
    const goal = [{ kind: 'item' as const, id: 'it_o', qty: 1, name: '牆外的構裝', goal: true as const }]
    expect(lossOf(same.k, same.state, { ...net(same), loot: goal }).lost).toHaveLength(1)
  })

  it('規則表的 defeat 可以改：habit_days、sink 的骰、down', async () => {
    const g = rigIn({ rule: { ...NOSTEP, defeat: { sink: [1, 1, 10], habit_days: 3, down: 0 } } })
    const s0 = sinkOf(g)
    await lose(g)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    g.commit(acceptDefeat(g.k, g.state))
    // 核心的倒下 +2 與這場 +1 照舊；這裡 1d1＋10 = 11，倒下的 0 不再加
    expect(sinkOf(g) - s0).toBe(3 + 11)
    const habit = g.state.actors.pc!.conditions.find((c) => c.id.startsWith('habit:'))!
    expect(habit.until! - toMinutes(g.state.time)).toBeLessThanOrEqual(3 * 1440)
    expect(habit.until! - toMinutes(g.state.time)).toBeGreaterThan(3 * 1440 - 120)
  })
})

// ===================================================================================================================
// 十一、不能直播
// ===================================================================================================================

describe('不能直播：牆外沒有訊號出去（地圖實例 ext.no_live）', () => {
  const REASON = '牆外沒有訊號出去。'

  it('園裡：livePreview 的 blocks 帶這一句、goLive 整步不成立、狀態沒動；戰鬥中、換了層一樣（地圖實例的 no_live 一直在）；園裡沒有直播的名聲動', async () => {
    const g = rigIn()
    expect(livePreview(g.k, g.state).blocks).toContain(REASON)
    const before = stateHash(g.state)
    expect(reasonOf(() => goLive(g.k, g.state))).toContain(REASON)
    expect(stateHash(g.state)).toBe(before)
    startFight(g)
    expect(livePreview(g.k, g.state).ok).toBe(false)
    expect(livePreview(g.k, g.state).blocks).toContain(REASON)
    expect(await finish(g)).toBe('win')
    await reach(g, 2)
    expect(g.state.maps.instances[net(g).map]!.ext).toMatchObject({ no_live: true, taint: true })
    expect(livePreview(g.k, g.state).blocks).toContain(REASON)
    expect(g.state.ext.live).toBeUndefined()
    expect(reports(g, 'live.go')).toEqual([])
  })

  it('園外：群落裡沒有這一條；別的網內的一趟（不是永晝園）也沒有', () => {
    const g = rig()
    toDoor(g)
    expect(livePreview(g.k, g.state).blocks).not.toContain(REASON)
    const h = rig()
    h.launch('netrun', { region: 'fx_sub', grade: 1, faction: 'f_a', seed: 3, encounter: [], traced: true }, ORIGIN)
    expect(g.k.activity.active(h.state).map((a) => a.kind)).toContain('netrun')
    expect(livePreview(h.k, h.state).blocks).not.toContain(REASON)
    expect(h.state.maps.instances[net(h).map]!.ext?.no_live).toBeUndefined()
  })

  it('出園之後（出口鈴）就沒有這一條（地圖實例已經關了）', () => {
    const g = rigIn()
    walk(g, marks(g, 'b')[0]!.at)
    use(g, 'evergleam.bell')
    expect(livePreview(g.k, g.state).blocks).not.toContain(REASON)
  })
})

// ===================================================================================================================
// 十二、篩選
// ===================================================================================================================

describe('內容篩選', () => {
  const lords = (g: G, zone: 'welcome' | 'bath'): string[] => [...new Set(Array.from({ length: 60 }, (_, i) => pickLord(g.k, g.state, zone, i + 1)?.id ?? 'none'))].sort()

  it('關掉一位流竄 AI：牠的碎片從抽法裡消失，層主改擲同軸別的；門還是開的（這一軸還有別的 AI）', () => {
    const open = rig()
    const closed = rig({ off: ['ai:rel2'] })
    expect(fragmentsOpen(open.k, open.state).map((f) => f.id)).toContain('en_ev_steward')
    expect(fragmentsOpen(closed.k, closed.state).map((f) => f.id)).not.toContain('en_ev_steward')
    expect(lords(open, 'welcome')).toEqual(['en_ev_shawl', 'en_ev_steward'])
    expect(lords(closed, 'welcome')).toEqual(['en_ev_shawl'])
    expect(lords(closed, 'bath')).toEqual(['en_ev_cloak', 'en_ev_cook'])
    expect(doorOpen(closed.k, closed.state, 'welcome').open).toBe(true)
    expect(doorOpen(closed.k, closed.state, 'bath').open).toBe(true)
  })

  it('關掉的寫法：流竄 AI 的 filter、tag，或來源自己的 id（沒有那一位流竄 AI 的資料就拿 id 當標籤）；兩個都要沒被關', () => {
    const byTag = rig({ off: ['tg_rel2'] })
    expect(fragmentsOpen(byTag.k, byTag.state).map((f) => f.id)).not.toContain('en_ev_steward')
    expect(sourceAllowed(byTag.k, byTag.state, 'rg_rel2')).toBe(false)
    expect(sourceAllowed(byTag.k, byTag.state, 'rg_rel')).toBe(true)
    const byId = rig({ off: ['npc_unison'] })
    expect(fragmentsOpen(byId.k, byId.state).map((f) => f.id)).not.toContain('en_ev_choir')
    expect(fragmentsOpen(byId.k, byId.state).map((f) => f.id)).toContain('en_ev_mentor')
    expect(sourceAllowed(byId.k, byId.state, null)).toBe(true)
  })

  it('第一層主被關掉、同一個園區的其餘照舊：只剩一位層主時就是牠；一位都沒有時守閘門的照一般的抽（沒有層主）', () => {
    const none = rig({ off: ['ai:rel', 'ai:rel2'] })
    expect(pickLord(none.k, none.state, 'welcome', 3)).toBeNull()
    expect(fragmentsOpen(none.k, none.state).filter((f) => f.zone === 'welcome').map((f) => f.id)).toEqual(['en_ev_choir', 'en_ev_mentor'])
  })

  it('關掉整個園區那一軸的流竄 AI（關係軸的兩位、或感官軸那一位）：兩扇門都不開（這扇門今天不開。）、colony 的門只列灰字', () => {
    for (const off of [['ai:rel', 'ai:rel2'], ['ai:sense']]) {
      const g = rig({ off })
      expect(doorOpen(g.k, g.state, 'welcome')).toEqual({ zone: 'welcome', open: false, block: CLOSED_TODAY })
      expect(doorOpen(g.k, g.state, 'bath')).toEqual({ zone: 'bath', open: false, block: CLOSED_TODAY })
      toDoor(g)
      expect(usesHere(g)).toEqual([{ id: 'colony.door:welcome', name: '推門', block: CLOSED_TODAY }])
      expect(reasonOf(() => use(g, 'evergleam.enter:welcome'))).toBe(CLOSED_TODAY)
      expect(ev(g).run).toBeUndefined()
      const s = rig({ off })
      toDoor(s, 'sense')
      expect(usesHere(s)).toEqual([{ id: 'colony.door:bath', name: '推門', block: CLOSED_TODAY }])
    }
  })

  it('只關一位、這一軸還有別的：門照開；關掉的 AI 的碎片進不了一趟裡的任何一層（等級 IV 的層主、一般位置）', () => {
    const g = rig({ off: ['ai:rel2'], rule: { layers: DEFAULT_EVERGLEAM.layers } })
    const origin = { by: 'evergleam', ref: 'e1', ext: { evergleam: { run: 'e1', door: 'welcome', zones: ['welcome', 'bath'] } } }
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      for (const layer of [1, 2]) {
        for (const [guard, index] of [[true, 0], [false, 1], [false, 2]] as const) {
          const ref = foeRefOf(g.k, { state: g.state, origin, setup: { seed }, layer, sheet: `l${layer + 1}`, node: 'f1', guard, last: false, index, ranks: ['minion'], ref: { from: 'enemy', id: 'x', rank: 'minion' } } as never)
          const id = (ref as { id?: string } | undefined)?.id
          if (id) seen.add(id)
        }
      }
    }
    expect(seen.has('en_ev_steward')).toBe(false)
    expect(seen.has('en_ev_shawl')).toBe(true)
  })
})

// ===================================================================================================================
// 十三、畫面（evergleamView）
// ===================================================================================================================

describe('evergleamView', () => {
  it('不在園裡：active 是 false、沒有層；上一趟怎麼結束的記在 last', () => {
    const g = rig()
    expect(evergleamView(g.k, g.state)).toMatchObject({ active: false, layer: null, layerName: null, zone: null, zones: [], toll: [], bell: false, last: null })
    expect(evergleamView(g.k, g.state).sinks).toEqual([{ id: 'pc', name: expect.any(String), sink: 65 }, { id: 'c1', name: '同伴1', sink: 65 }])
  })

  it('在園裡：第幾層、園區、給與取的一句、出口鈴、每個人的沉溺；結帳之前列帳', async () => {
    const g = rigIn()
    expect(evergleamView(g.k, g.state)).toMatchObject({
      active: true, layer: 1, layerName: '前庭', zone: null, bell: true, bells: [1, 2], toll: [], boss_tag: null,
      zones: [{ id: 'welcome', name: '歡迎回來廳' }, { id: 'bath', name: '湯屋' }], line: '前庭：規則最輕，沒有給也沒有取。',
    })
    await reach(g, 2)
    const v = evergleamView(g.k, g.state)
    expect(v).toMatchObject({ layer: 2, layerName: '歡迎回來廳', zone: 'welcome' })
    expect(v.line).toBe('歡迎回來廳：給——每場戰鬥開始全隊生命 +10%、全隊感載 −5、這一層的沉積多擲 1 次；取——每場戰鬥結束每人沉溺 +1、離開這一層時每件沉積記一筆帳（交出那一件，或沉溺 +2）。')
    expect(v.boss_tag).toBeTruthy()
    await winLayer(g)
    expect(evergleamView(g.k, g.state).toll.length).toBeGreaterThanOrEqual(5)
    expect(evergleamView(g.k, g.state).toll[0]).toEqual({ item: run(g).toll![0]!.item, name: expect.any(String) })
  })

  it('tollBlock（M6-data-seams 第 9 項）：沒有帳是 null；這一層有帳時是往下一層那一刻被擋下的同一句；結清之後回到 null；不在園裡是 null', async () => {
    expect(evergleamView(rig().k, rig().state).tollBlock).toBeNull()
    const g = await (async () => {
      const x = rigIn({ rule: NOSTEP })
      await reach(x, 2)
      return x
    })()
    expect(evergleamView(g.k, g.state).tollBlock).toBeNull()
    await winLayer(g)
    for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) walk(g, gateCell(g))
    const v = evergleamView(g.k, g.state)
    expect(v.toll.length).toBeGreaterThan(0)
    expect(v.tollBlock).toBe(EVERGLEAM_TOLL_BLOCK)
    expect(reasonOf(() => g.commit(descend(g.k, g.state)))).toBe(v.tollBlock)
    while (run(g).toll?.length) use(g, 'evergleam.toll:sink')
    expect(evergleamView(g.k, g.state).tollBlock).toBeNull()
    expect(usesHere(g).find((u) => u.id === 'descend')!.block).toBeNull()
  })

  it('stayLine（M6-data-seams 第 9 項）：留一會兒的完整說明照規則表 stay；園區那一層多一句傾向，前庭沒有；沒有傾向的功能也沒有；不在園裡是 null', async () => {
    expect(evergleamView(rig().k, rig().state).stayLine).toBeNull()
    const g = rigIn()
    expect(evergleamView(g.k, g.state).stayLine).toBe('在休息室多留一會兒：每個人生命全滿、散掉一個負面狀況、沉溺 +2。每一層只能留一次。')
    await reach(g, 2)
    expect(evergleamView(g.k, g.state).stayLine).toBe('在休息室多留一會兒：每個人生命全滿、散掉一個負面狀況、沉溺 +2；在園區裡，這個園區那一軸的傾向會長一點。每一層只能留一次。')
    const n = rigIn({ noTendency: true, rule: { stay: { sink: 3 } } })
    await reach(n, 2)
    expect(evergleamView(n.k, n.state).stayLine).toBe('在休息室多留一會兒：每個人生命全滿、散掉一個負面狀況、沉溺 +3。每一層只能留一次。')
    expect(stayLine(g.k, { stay: { sink: 0, tendency: 0, clear: [] } }, 'welcome')).toBe('在休息室多留一會兒：每個人生命全滿。每一層只能留一次。')
  })

  it('每換一層接一份 evergleam.layer 的報告說這一層的給與取', async () => {
    const g = rigIn({}, 'sense')
    await reach(g, 2)
    const rep = reports(g, 'evergleam.layer')
    expect(rep).toHaveLength(1)
    expect(rep[0]!.outcome.summary).toContain('湯屋')
    expect(rep[0]!.outcome.summary).toContain('探索回合感載不消退')
  })
})

// ===================================================================================================================
// 十四、整趟與別的功能的交界
// ===================================================================================================================

describe('整趟', () => {
  it('從園門進、走完四層、打贏接待員散場：每一份報告都過檢查；進園那一刻沒動別的功能的狀態（colony 還在、回到園門）', async () => {
    const log: Heard[] = []
    const g = rig({ log })
    toDoor(g)
    const hashBefore = Object.keys(g.state.ext).sort()
    use(g, 'evergleam.enter:welcome')
    await reach(g, 4)
    await winLayer(g)
    expect(ev(g).last).toMatchObject({ how: 'clear', layer: 4, max_layer: 4 })
    expect(active(g)).toEqual(['colony'])
    expect(Object.keys(g.state.ext).sort()).toEqual(expect.arrayContaining(hashBefore))
    const ends = log.filter((h) => h.kind === 'netrun')
    expect(ends).toHaveLength(1)
    expect(ends[0]).toMatchObject({ outcome: 'done', origin: { by: 'evergleam', ref: 'e1' } })
    // 報告的 action：netrun 的、colony 的、evergleam 的
    const acts = new Set(g.state.reports.map((r) => r.action))
    for (const a of ['evergleam.enter', 'evergleam.layer', 'evergleam.toll', 'evergleam.end', 'netrun.enter', 'netrun.descend', 'colony.back']) expect(acts.has(a), a).toBe(true)
    expect(validateState(g.state)).toEqual([])
    // 再進一趟：編號往後
    use(g, 'evergleam.enter:welcome')
    expect(run(g).id).toBe('e2')
  }, 60_000)
})
