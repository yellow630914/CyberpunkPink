// 驗收測試：dev/work/M6-wall-colony.md（cpp-feature）。牆邊的群落「渡口」：features/colony（渡口、三位流竄 AI、長休格、攤子、潛入深海、拔線）、
// features/wreck（過牆之後先到渡口；沒有渡口就退回直接進深海）、features/deep（從渡口潛入是深度 1 的新一趟、三選一的「回渡口」）。
// 規格：CYBERSPACE 8.6 節（過牆的實作、一趟潛水、牆邊的群落：渡口）；DATA 第 10 節（colony.wall、colony_rule 的 wall_ais／rest_minutes）；NPCS 8.2、8.3 節。
// 內容是測試自帶的最小假資料：渡口（一條走廊：入口 E、三個 rogue_spot、一個 colony_rest、一個 colony_stall）、流竄 AI（居民、五位中間人）、四軸的群落（對照）、
//   沉船帶與暗礁（wreck 一組）、海域與首領（deep 一組）；不讀 engine/data。
// 替身：深海的替身（只記 start 收到的 setup 與 origin；只在沒有真的 deep 的那幾組用）、流竄 AI 的內容種類（rogue_ai）、設施／敵對值（wreck 用）。
//   colony、wreck、deep、netrun、dive、enemies、director 都是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { ContentError, NET_LEGEND, gridHere, gridView, markersInLayout, placeMatch, placeOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { defeatFeature } from '../../src/features/defeat'
import {
  COLONY_ALLOW, DEFAULT_COLONY_RULES, MIDDLEMEN_IDS, MIDDLEMEN_NAMES, NO_LEAVE, NO_SEA, NO_STALL, NO_WALL, SLEPT, UNPLUG_SPENT, colonyFeature, colonyRuleProblems, colonyRules, colonyView, diveBlock,
  drawAis, enterBlock, ferryBlock, isMiddleman, leaveDraft, readColony, readVisit, residentPool, restBlock, spotsOf, stallBlock, stallResponds, wallColony,
} from '../../src/features/colony'
import { deepFeature, deepView, optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { descend, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import { BIG_TAG, legDraft, readWreck, seamDraft, wreckFeature, buyDraft } from '../../src/features/wreck'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, peopleOf, personOf, playOut, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'negotiate'].map((id) => ({
  id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'negotiate' ? 'charm' : 'intellect', desc: `${id}。`,
}))
const lace = (id: string, rank: string, faction = 'f_a'): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction, rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

/** 手畫的圖：標記照版面數出來寫進 cells（每一個要有 name）；extra 是某個標記多帶的欄位。 */
function sheet(id: string, name: string, layout: string[], extra: Record<string, Rec> = {}, legend: Record<string, string> | undefined = undefined): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, ...(legend ? { legend } : {}) } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(extra[m.id] ?? {}) })) }
}

// 渡口：一條走廊。入口 E1(1,1)；$1(3,1)、$2(5,1)、$3(7,1) 是流竄 AI 站的格子；$4(9,1) 長休格；$5(11,1) 攤子
const FERRY_LAYOUT = ['#############', '#E.$.$.$.$.$#', '#############']
const FERRY_EXTRA: Record<string, Rec> = { $1: { rogue_spot: true }, $2: { rogue_spot: true }, $3: { rogue_spot: true }, $4: { colony_rest: true }, $5: { colony_stall: true } }
const ferryMap = (id: string, extra: Record<string, Rec> = FERRY_EXTRA, layout = FERRY_LAYOUT): Rec => ({ id, kind: 'subnet', size: [layout[0]!.length, 3], sheets: [sheet('shore', '淺灘', layout, extra)] })
const MAP_FERRY = ferryMap('map_ferry')

const wallSite = (o: Rec = {}, colonyMore: Rec = {}): Rec => ({
  id: 'ns_ferry', name: '渡口', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: { wall: true, name: '渡口', map: 'map_ferry', ...colonyMore }, ...o,
})

// 四軸的群落（對照：enter_sink 照查、回到海流照舊）
const COL_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const MAP_REL = { id: 'map_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COL_LAYOUT, { $1: { colony_door: 'welcome' }, $2: { rogue_door: 'rg_a' } })] }
const COL_REL = {
  id: 'col_rel', name: '門町', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 },
  colony: { axis: 'relation', name: '門町', map: 'map_rel', doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_a' }] },
}

// 固定子網：單格；從渡口出發、前面接一層生成的路線
const CELL = sheet('cell', '單格', ['###', '#E#', '###'], {}, { ...NET_LEGEND })
const MAP_CELL = { id: 'map_cell', kind: 'subnet', size: [3, 3], sheets: [CELL] }
const NM_FROM_FERRY = { id: 'nm_ferry', name: '渡口的原點', region: 'fx_sub', grade: 1, faction: 'f_a', map: 'map_cell', route: { from: 'ns_ferry', region: 'fx_route', layers: 1 } }

const BASE = { size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22] }
const LAYER0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
const SUB = { ...BASE, id: 'fx_sub', name: '測試子網', map_kind: 'subnet', pressure: 'trace', layer: { ...LAYER0, foe: [1, 1], rest: [1, 1], safe: [1, 1] } }
const ROUTE = { ...BASE, id: 'fx_route', name: '路上', map_kind: 'subnet', pressure: 'trace', layer: LAYER0 }
/** 沉溺區（拔線的數字讀這一筆的 sink.unplug）。 */
const SINK_REGION = {
  ...BASE, id: 'fx_sink', name: '測試沉溺區', map_kind: 'subnet', pressure: 'sink', layer: { ...LAYER0, foe: [1, 1], safe: [1, 1] },
  sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } },
}

/** 流竄 AI：居民八位（四軸）、五位中間人（三位用自稱、兩位用 id 認）。 */
const rogue = (id: string, name: string, axis: string, o: Rec = {}): Rec => ({ id, name, axis, filter: `ai:${name}`, lore: {}, ...o })
const RESIDENTS = [
  rogue('rg_a', '甲', 'relation'), rogue('rg_b', '乙', 'relation'), rogue('rg_c', '丙', 'sense'), rogue('rg_d', '丁', 'sense'),
  rogue('rg_e', '戊', 'body'), rogue('rg_f', '己', 'body', { tag: 'tg_f' }), rogue('rg_g', '庚', 'costume'), rogue('rg_h', '辛', 'costume'),
]
const MIDDLEMEN = [
  rogue('rg_m1', '陛下', 'relation'), rogue('rg_m2', '@all_eyes', 'sense'), rogue('rg_m3', '還沒好', 'body'), rogue('npc_persona', '某個自稱', 'costume'), rogue('npc_endless', '另一個自稱', 'costume'),
]
const TAGS = [{ id: 'tg_f', name: '己的標籤', axis: 'body' }]

const df = (id: string): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, default: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [{ id: 'o1', text: '繼續。', outcomes: { any: [] } }] }] } } })

/** 攤子的測試事件：觸發點 colony_stall、where.site 是渡口。 */
const STALL_EVENT = (o: Rec = {}): Rec => ({
  id: 'nt_colony_stall_test', scope: 'rogue_ai', triggers: ['colony_stall'], category: 'desire', where: { site: 'ns_ferry' }, text: '攤主抬起頭，把一塊布掀開。', repeat_days: 0,
  options: [{ id: 'o1', text: '點點頭。', outcomes: { any: [] } }], ...o,
})
const SCOPE = { id: 'rogue_ai', triggers: { colony_stall: 1, colony_ai: 1, colony: 1 }, cooldown_hours: 0, daily_cap: 9, lost: 'defer' }

// ---- deep 一組 ----
const ITEMS = [['it_aug', '牆外的構裝'], ['it_dream', '夢的樣本'], ['it_skin', '牆外的 SKIN'], ['it_imprint', '一段印記'], ['it_data', '資料片'], ['it_special', '船上的怪東西']]
  .map(([id, name]) => ({ id, name, desc: `${name}。`, category: 'misc', size: 1, legal: 'free', grade: 4, ...(id === 'it_aug' || id === 'it_imprint' ? { tags: [BIG_TAG], size: 3 } : {}) }))
const SEA_ROWS: Array<[string, string]> = [['sea_1', 'relation'], ['sea_2', 'relation'], ['sea_3', 'sense'], ['sea_4', 'sense'], ['sea_5', 'body'], ['sea_6', 'body'], ['sea_7', 'look'], ['sea_8', 'look']]
const SEAS = SEA_ROWS.map(([id, axis], i) => ({ id, name: `海域${i + 1}`, axis, terrain: {}, sediment: ['it_dream'], habit: `h_${i + 1}`, creatures: [`en_c${i + 1}`] }))
const DEEP_ENEMIES = [...Array.from({ length: 8 }, (_, i) => lace(`en_c${i + 1}`, 'minion', 'none')), lace('en_whale', 'boss', 'none'), lace('en_vortex', 'boss', 'none'), lace('en_dream', 'minion', 'none')]
const LAYER_ONE_FOE = { foe: [1, 1], patrol: [0, 0], archive: [1, 1], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
const DEEP_RULE = {
  id: 'default', fragment_share: 0, bosses: { whale: ['en_whale'], vortex: ['en_vortex'] }, dream_foe: 'en_dream',
  sediment: [{ sea: true }, { sea: true }, { items: ['it_aug'] }, { items: ['it_dream'] }, { items: ['it_skin'] }, { items: ['it_imprint'] }],
  region: { size: [9, 7], carve: [16, 22], layer: LAYER_ONE_FOE },
}

// ---- wreck 一組 ----
const WRECK_RULE = {
  id: 'default',
  ship: {
    name: '無名的船', layers: ['甲板', '船艙', '底艙', '船心'], minion: ['en_w_min'], elite: ['en_w_elite'], boss: ['en_w_soul', 'en_w_nest'],
    debris: [
      { name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] }, { name: '舊帳戶', give: [{ kind: 'cred', amount: [50, 100, 200, 400, 800] }] },
      { name: '舊構裝', give: [{ kind: 'item', id: 'it_aug', qty: 1 }] }, { name: '設計圖', give: [{ kind: 'item', id: 'it_data', qty: 1 }] },
      { name: '印記', give: [{ kind: 'item', id: 'it_imprint', qty: 1 }] }, { name: '怪東西', give: [{ kind: 'item', id: 'it_special', qty: 1 }] },
    ],
    drop: [{ item: 'it_aug', big: true }], big: [],
  },
  region: { layer: { foe: [0, 0], patrol: [0, 0], archive: [2, 2], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] } },
}
const DRIFT = { id: 'drift', name: '水道搬家', text: '搬家。', effects: [{ kind: 'time', hours: 1 }], void_chart: true }
const REEF_RULE = { id: 'default', reach: { wall: { dc: 0 } }, events: [DRIFT, DRIFT, DRIFT, DRIFT, DRIFT, DRIFT] }

const STUB_ID = 'wall_colony_stubs'
/** 站在哪種設施（at_facility）、敵對值與下限（ext.test_host）、甲板（deck_grade）、設施與街區兩種內容種類。 */
const STUBS: Feature = {
  id: STUB_ID,
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: STUB_ID, validate: (e) => (typeof e.name === 'string' ? [] : ['要有 name']) })
    k.content.defineKind({ kind: 'block', owner: STUB_ID, validate: (e) => (typeof e.name === 'string' ? [] : ['要有 name']) })
    k.conditions.register<{ kind: 'at_facility'; types?: string[] }>({
      kind: 'at_facility', owner: STUB_ID, validate: () => [],
      test: (c, { state }) => state.location.facility === 'F1' && (!c.types || c.types.includes('fac_stall')),
    })
    k.stats.defineStat({ id: 'deck_grade', owner: STUB_ID, name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
    for (const kind of ['hostility', 'hostility_floor'] as const) {
      k.effects.register<{ kind: string; key: string; amount: number }>({
        kind, owner: STUB_ID,
        validate: (raw) => (typeof raw.key === 'string' && Number.isInteger(raw.amount) ? [] : ['要有 key 與整數的 amount']),
        toChanges: (e, ctx) => {
          const cur = { ...((ctx.state.ext.test_host as Record<string, Record<string, number>> | undefined) ?? {}) }
          cur[e.key] = { ...(cur[e.key] ?? {}), [kind]: (cur[e.key]?.[kind] ?? 0) + e.amount }
          return [{ op: 'ext', key: 'test_host', value: cur }]
        },
        describe: (e) => `${kind} ${e.key} ${e.amount}`,
      })
    }
  },
}
const COMBAT: Feature = { id: 'wall_colony_combat', install: (k) => k.battle.loadout('wall_colony_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined)) }
const ROGUE_STUB: Feature = { id: 'rogue_stub', install: (k) => k.content.defineKind({ kind: 'rogue_ai', owner: 'rogue_stub', validate: () => [] }) }
const TAG_STUB: Feature = { id: 'tag_stub', install: (k) => k.content.defineKind({ kind: 'tendency_tag', owner: 'tag_stub', validate: () => [] }) }

/** 替身的深海：只記 start 收到的 setup 與 origin（真的 deep 在 features/deep）。 */
const DEEP_STUB: Feature = {
  id: 'deep_stub',
  install(k) {
    k.activity.define({
      kind: 'deep', owner: 'deep_stub', order: 52, active: (s) => (s.ext.test_deep ? { id: 'deep', label: '深海' } : null),
      allow: ['commit:deep.', 'netrun.start', 'commit:netrun.', 'grid.', 'commit:grid.', 'chain:free_action'], reason: () => '你還在深海裡，要先上浮。',
      start: (_k, state, setup, origin) => [{
        kind: 'netrun', action: 'deep.start', location: JSON.parse(JSON.stringify(state.location)), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'test_deep', value: { setup, origin } }], outcome: { result: 'entered', summary: '落進深海。' },
      }],
    })
  },
}
const deepStub = (g: G) => g.state.ext.test_deep as { setup: Rec; origin: Rec } | undefined

interface Heard { kind: string; outcome: string; origin: Origin; result: Rec }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install: (k) => void k.hooks.on('activity.end', 'ears', (p) => void log.push({ kind: p.kind, outcome: p.outcome, origin: p.origin, result: p.result })),
})

interface Rig {
  seed?: number
  party?: number
  /** 全隊的沉溺 */
  sink?: number
  /** 深海：none 沒有、stub 替身（預設）、real 真的 */
  deep?: 'none' | 'stub' | 'real'
  /** 真的 wreck（過牆用） */
  wreck?: boolean
  /** 渡口：none 內容裡沒有 */
  ferry?: 'none' | 'default'
  /** 渡口的 net_site（蓋掉預設） */
  site?: Rec
  maps?: Rec[]
  /** 流竄 AI（預設八位居民加五位中間人） */
  rogues?: Rec[]
  /** 攤子的事件 */
  stall?: boolean
  fixed?: boolean
  off?: string[]
  content?: Rec
  log?: Heard[]
}

const ORIGIN_WALL: Origin = { by: 'wreck', ref: 'wall' }
const ORIGIN_DEEP: Origin = { by: 'deep', ref: 'd1' }

function pack(o: Rig): ContentPack {
  const ferry = o.ferry !== 'none'
  const content: Rec = {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }, { id: 'none', name: '無', short: '無', class: 'corp' }],
    net_region: [SUB, ROUTE, SINK_REGION],
    enemy: [lace('en_min', 'minion'), ...(o.deep === 'real' ? DEEP_ENEMIES : []), ...(o.wreck ? [lace('en_w_min', 'minion'), lace('en_w_elite', 'elite'), lace('en_w_soul', 'boss'), lace('en_w_nest', 'boss')] : [])],
    item: ITEMS,
    special_map: [...(ferry ? [MAP_FERRY] : []), MAP_REL, MAP_CELL, ...(o.maps ?? [])],
    net_map: o.fixed ? [NM_FROM_FERRY] : [],
    net_site: [...(ferry ? [o.site ?? wallSite()] : []), COL_REL],
    rogue_ai: o.rogues ?? [...RESIDENTS, ...MIDDLEMEN],
    tendency_tag: TAGS,
    defeat_event: [df('df_plain')],
    event_scope: [SCOPE],
    event: o.stall ? [STALL_EVENT()] : [],
    ...(o.deep === 'real' ? { deep_sea: SEAS, deep_rule: [DEEP_RULE] } : {}),
    ...(o.wreck ? {
      facility_type: [{ id: 'fac_stall', name: '蚌殼市水道圖攤', functions: ['buy'], reef_chart: { price: 600, reach: 'wall' } }],
      block: [{ id: 'b_reef', name: '暗礁的水道口', reef: true }],
      wreck_rule: [WRECK_RULE], reef_rule: [REEF_RULE],
    } : {}),
    ...(o.content ?? {}),
  }
  if (!o.fixed) delete content.net_map
  for (const k of Object.keys(content)) if (content[k] === undefined) delete content[k]
  return { id: 'wall_colony_test', content: content as unknown as ContentPack['content'] }
}

function rig(o: Rig = {}) {
  const log = o.log ?? []
  const deep = o.deep ?? 'stub'
  const features: Feature[] = [
    characterFeature, enemiesFeature, defeatFeature, exploreFeature, directorFeature, eventRunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, ROGUE_STUB, TAG_STUB, STUBS, ears(log), netrunFeature,
    ...(deep === 'real' ? [deepFeature] : deep === 'stub' ? [DEEP_STUB] : []), ...(o.wreck ? [wreckFeature] : []), colonyFeature,
  ]
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: { testdeck: 1 } }))
  const made = makeGame({
    seed: o.seed ?? 5, features, content: [pack(o)], actors,
    pc: { attrs: { intellect: 14, resolve: 14, reflex: 14, charm: 14 }, skills: { interface: 3, composure: 3, stealth: 3, negotiate: 3 }, ext: { testdeck: 1 } } as never,
    patch: o.off ? { rules: { contentOff: o.off } as never } : undefined,
  })
  const g = made.game
  const changes: Change[] = []
  if (o.wreck) changes.push({ op: 'location', to: { district: 'net', block: 'b_reef', facility: 'F1' } })
  if (o.sink) for (const id of g.state.party) changes.push({ op: 'actor.track', id, track: 'sink', delta: o.sink })
  // 潛入（網內的行程要在潛入裡開）
  changes.push({ op: 'ext', key: 'dive', value: { since: 0, body: { location: { district: 'd1', block: 'b_street' } }, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } })
  if (o.wreck) changes.push({ op: 'cash', delta: 3000 })
  commit(g, changes)
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[], action = 'colony.test'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[], action = 'colony.test') => g.commit(draftOf(changes, action))
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink
const goFerry = (g: G, from: 'wall' | 'deep' = 'wall') => g.launch('colony', { from }, from === 'wall' ? ORIGIN_WALL : ORIGIN_DEEP)
const visit = (g: G) => readVisit(g.state)
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const walk = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${p.join(',')}：${r.reason}`)
}
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const use = (g: G, id: string) => g.commit(colonyFeature.useHere(g.k, g.state, id))
const active = (g: G): string[] => g.k.activity.active(g.state).map((a) => a.kind)
const ais = (g: G): string[] => visit(g)?.ais ?? []
/** 走到渡口的第 i 個 rogue_spot（0 起）。 */
const SPOT_X = [3, 5, 7]
const REST_X = 9
const STALL_X = 11

// ===================================================================================================================
// 一、格式：colony.wall 與 colony_rule
// ===================================================================================================================

describe('渡口的格式（載入時 ready 查）', () => {
  it('colony: { wall: true, name, map }：載得進來；wallColony 找得到；沒有 axis 也不是四軸的群落', () => {
    const g = rig({ deep: 'none' })
    expect(wallColony(g.k)?.id).toBe('ns_ferry')
    expect(readColony(g.state)).toEqual({ seq: 0 })
  })

  it('沒有渡口的內容也載得進來（wallColony 是 null）；不寫 colony_stall 也行', () => {
    const g = rig({ ferry: 'none' })
    expect(wallColony(g.k)).toBeNull()
    const noStall = rig({ maps: [ferryMap('map_ferry2', { $1: { rogue_spot: true }, $2: { rogue_spot: true }, $3: { rogue_spot: true }, $4: { colony_rest: true } })], site: wallSite({}, { map: 'map_ferry2' }) })
    expect(wallColony(noStall.k)?.colony.map).toBe('map_ferry2')
  })

  it('壞的寫法都是載入錯誤：寫了 axis／doors／residents、wall 不是 true、兩個渡口、少 name', () => {
    const bad = (colonyMore: Rec, siteMore: Rec = {}) => () => rig({ site: wallSite(siteMore, colonyMore) })
    expect(bad({ axis: 'relation' })).toThrow('渡口（colony.wall）不寫 axis')
    expect(bad({ doors: [] })).toThrow('渡口（colony.wall）不寫 doors')
    expect(bad({ residents: [] })).toThrow('渡口（colony.wall）不寫 residents')
    expect(bad({ wall: false })).toThrow('colony.wall 只能寫 true')
    expect(bad({ name: '' })).toThrow('colony.name 要是群落的名字')
    expect(bad({ extra: 1 })).toThrow('colony.extra 不是這個欄位（wall、name、map）')
    expect(() => rig({ content: { net_site: [wallSite(), wallSite({ id: 'ns_ferry2' }), COL_REL] } })).toThrow('渡口（colony.wall）有 2 個（ns_ferry、ns_ferry2），整份內容最多一個')
  })

  it('渡口的地圖：至少 wall_ais 個 rogue_spot、至少一個 colony_rest、不能畫 colony_door／rogue_door、標記的值只能是 true、要有入口 E', () => {
    const withMap = (extra: Record<string, Rec>, layout = FERRY_LAYOUT) => () => rig({ maps: [ferryMap('map_bad', extra, layout)], site: wallSite({}, { map: 'map_bad' }) })
    expect(withMap({ $1: { rogue_spot: true }, $2: { rogue_spot: true }, $4: { colony_rest: true } })).toThrow('要畫至少 3（colony_rule.wall_ais）個 rogue_spot，現在只有 2 個')
    expect(withMap({ $1: { rogue_spot: true }, $2: { rogue_spot: true }, $3: { rogue_spot: true } })).toThrow('要畫至少一個長休格（colony_rest）')
    expect(withMap({ ...FERRY_EXTRA, $5: { colony_stall: true, colony_door: 'welcome' } })).toThrow('渡口的地圖不能畫園門')
    expect(withMap({ ...FERRY_EXTRA, $5: { colony_stall: true, rogue_door: 'rg_a' } })).toThrow('渡口的地圖不能畫居民的門')
    expect(withMap({ ...FERRY_EXTRA, $1: { rogue_spot: 'yes' } })).toThrow('rogue_spot 只能寫 true')
    expect(withMap(FERRY_EXTRA, ['#############', '#..$.$.$.$.$#', '#############'])).toThrow('沒有入口也沒有連接格')
    // wall_ais 調高了，地圖的 rogue_spot 就不夠
    expect(() => rig({ content: { colony_rule: [{ id: 'default', wall_ais: 4 }] } })).toThrow('要畫至少 4（colony_rule.wall_ais）個 rogue_spot')
    expect(() => rig({ content: { colony_rule: [{ id: 'default', wall_ais: 0 }] } })).not.toThrow()
  })

  it('colony_rule 多 wall_ais（預設 3，0～10）與 rest_minutes（預設 480，0～1440）；壞的值載入錯誤、其餘不能寫', () => {
    expect(DEFAULT_COLONY_RULES).toMatchObject({ wall_ais: 3, rest_minutes: 480 })
    expect(colonyRuleProblems({ wall_ais: 11 })).toEqual(['wall_ais 要是 0～10 的整數'])
    expect(colonyRuleProblems({ wall_ais: 1.5 })).toEqual(['wall_ais 要是 0～10 的整數'])
    expect(colonyRuleProblems({ rest_minutes: 1441 })).toEqual(['rest_minutes 要是 0～1440 的整數'])
    expect(colonyRuleProblems({ rest_minutes: -1 })).toEqual(['rest_minutes 要是 0～1440 的整數'])
    expect(colonyRuleProblems({ wall_ais: 10, rest_minutes: 0 })).toEqual([])
    expect(colonyRuleProblems({ nope: 1 })[0]).toContain('沒有 nope 這個欄位')
    expect(() => rig({ content: { colony_rule: [{ id: 'default', rest_minutes: 'x' }] } })).toThrow(ContentError)
    const g = rig({ content: { colony_rule: [{ id: 'default', wall_ais: 2, rest_minutes: 60 }] } })
    expect(colonyRules(g.k)).toMatchObject({ wall_ais: 2, rest_minutes: 60, enter_sink: 50 })
  })
})

// ===================================================================================================================
// 二、走進渡口
// ===================================================================================================================

describe('走進渡口（活動 colony 的 start，setup.from）', () => {
  it('從牆來、沉溺 0 也走得進去（不查 enter_sink）：站在入口、place 是渡口、報告 colony.enter 帶觸發點 colony { site, wall, ais }、活動 colony 進行中', () => {
    const g = rig()
    expect(sinkOf(g)).toBe(0)
    expect(ferryBlock(g.k, g.state)).toBeNull()
    const rs = goFerry(g, 'wall')
    expect(rs.map((r) => r.action)).toEqual(['colony.enter'])
    expect(rs[0]!.outcome.summary).toBe('你們穿過了牆，來到渡口。')
    expect(rs[0]!.triggers).toEqual([{ point: 'colony', where: { site: 'ns_ferry', wall: true, ais: ais(g) } }])
    expect(ais(g)).toHaveLength(3)
    expect(at(g)).toEqual([1, 1])
    expect(placeOf(g.state)).toEqual({ where: 'net', id: 'ns_ferry', floor: 1, sheet: 'shore' })
    expect(placeMatch(g.state, { where: 'net', net: 'ns_ferry' })).toBe(true)
    expect(visit(g)).toMatchObject({ id: 'c1', site: 'ns_ferry', wall: true, origin: ORIGIN_WALL })
    expect(visit(g)!.axis).toBeUndefined()
    expect(active(g)).toContain('colony')
  })

  it('從深海來（from: deep）也不查沉溺；說的是「回到了渡口」', () => {
    const g = rig({ deep: 'none' })
    const rs = goFerry(g, 'deep')
    expect(rs[0]!.outcome.summary).toBe('你們回到了渡口。')
    expect(visit(g)).toMatchObject({ wall: true, origin: ORIGIN_DEEP })
  })

  it('四軸的群落照舊查 enter_sink（沉溺 0 去不了）、入口列「回到海流」；渡口不列', () => {
    const g = rig({ deep: 'none' })
    expect(() => g.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN_DEEP)).toThrow('還不想過去')
    expect(enterBlock(g.k, g.state, 'relation')).toContain('還不想過去')
    const h = rig({ deep: 'none', sink: 50 })
    h.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN_DEEP)
    expect(useIds(h)).toContain('colony.leave')
  })

  it('開不成：setup.from 不是 wall／deep、已經在群落裡、內容裡沒有渡口、戰鬥中；一句話、狀態一個字都沒動', () => {
    const g = rig()
    const before = stateHash(g.state)
    expect(() => g.launch('colony', { from: 'sky' }, ORIGIN_WALL)).toThrow("渡口只從牆或深海走進來（setup.from 要是 'wall' 或 'deep'）。")
    expect(stateHash(g.state)).toBe(before)
    goFerry(g)
    expect(() => goFerry(g, 'deep')).toThrow('你已經在群落裡了。')
    const none = rig({ ferry: 'none' })
    expect(ferryBlock(none.k, none.state)).toBe(NO_WALL)
    expect(() => goFerry(none)).toThrow('這裡沒有渡口。')
  })

  it('不在潛入裡、不在深海裡也開得了（活動 colony 不要求別的活動在）', () => {
    const g = rig({ deep: 'none' })
    commit(g, [{ op: 'ext', key: 'dive', value: null }])
    goFerry(g)
    expect(active(g)).toEqual(['colony'])
  })

  it('放行：自己的報告、走格子、網內、戰鬥、事件、quest 都行；交易、休息擋下，原因是渡口的那一句', () => {
    const g = rig({ deep: 'none' })
    commit(g, [{ op: 'ext', key: 'dive', value: null }])
    goFerry(g)
    for (const doing of ['commit:colony.dive', 'commit:colony.rest', 'commit:grid.move', 'netrun.start', 'commit:netrun.go', 'battle.act', 'event.start', 'commit:event.choose', 'quest.start']) {
      expect(g.k.activity.permits(g.state, 'colony', doing), doing).toBe(true)
    }
    expect(COLONY_ALLOW).toContain('commit:colony.')
    expect(g.blockOf('commit:trade.checkout')).toBe('你在渡口：要從入口潛入深海，或拔線。')
    expect(g.blockOf('rest.start')).toBe('你在渡口：要從入口潛入深海，或拔線。')
    // 四軸的群落的原因照舊
    const h = rig({ deep: 'none', sink: 50 })
    commit(h, [{ op: 'ext', key: 'dive', value: null }])
    h.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN_DEEP)
    expect(h.blockOf('rest.start')).toBe('你在群落裡，先走回海流那裡。')
  })
})

// ===================================================================================================================
// 三、三位流竄 AI
// ===================================================================================================================

describe('三位流竄 AI（居民、不含中間人、篩選關掉的不抽、同一次不變、重進重抽、可重現）', () => {
  const pool = (g: G): string[] => residentPool(g.k, g.state)

  it('抽 wall_ais（3）位、不重複；都在居民裡；五位中間人（自稱或 id 對得上 NPCS 8.2 節）一次也不出現', () => {
    expect(MIDDLEMEN_NAMES).toEqual(['陛下', '@all_eyes', '還沒好', 'Ａ子', '夜后'])
    expect(MIDDLEMEN_IDS).toContain('npc_persona')
    const g = rig()
    expect(pool(g)).toEqual(['rg_a', 'rg_b', 'rg_c', 'rg_d', 'rg_e', 'rg_f', 'rg_g', 'rg_h'])
    expect(isMiddleman({ id: 'x', name: 'Ａ子' })).toBe(true)
    expect(isMiddleman({ id: 'npc_endless', name: '別的名字' })).toBe(true)
    expect(isMiddleman({ id: 'ai_lens', name: '別的名字' })).toBe(true) // rogue_ai 的 id 也認（總指揮 2026-12-06）
    expect(isMiddleman({ id: 'rg_a', name: '甲' })).toBe(false)
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const h = rig({ seed })
      goFerry(h)
      const list = ais(h)
      expect(list).toHaveLength(3)
      expect(new Set(list).size).toBe(3)
      for (const id of list) {
        expect(pool(h)).toContain(id)
        seen.add(id)
      }
    }
    // 八位居民都有機會被抽到，中間人一位都沒有
    expect([...seen].sort()).toEqual(['rg_a', 'rg_b', 'rg_c', 'rg_d', 'rg_e', 'rg_f', 'rg_g', 'rg_h'])
  })

  it('篩選關掉的不出現（ai:<自稱>、tendency:<標籤> 任何一個）：四十個種子都沒有被關掉的', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = rig({ seed, off: ['ai:甲', 'ai:乙', 'tg_f'] })
      goFerry(g)
      for (const id of ais(g)) expect(['rg_a', 'rg_b', 'rg_f']).not.toContain(id)
    }
    const g = rig({ off: ['ai:甲', 'tg_f'] })
    expect(pool(g)).toEqual(['rg_b', 'rg_c', 'rg_d', 'rg_e', 'rg_g', 'rg_h'])
  })

  it('不足三位照放；一位都沒有也照樣進得去（名單是空的、觸發點照發）', () => {
    const few = rig({ off: ['ai:甲', 'ai:乙', 'ai:丙', 'ai:丁', 'ai:戊', 'ai:己', 'ai:庚'] })
    goFerry(few)
    expect(ais(few)).toEqual(['rg_h'])
    const none = rig({ off: RESIDENTS.map((r) => `ai:${r.name}`) })
    const rs = goFerry(none)
    expect(ais(none)).toEqual([])
    expect(rs[0]!.triggers).toEqual([{ point: 'colony', where: { site: 'ns_ferry', wall: true, ais: [] } }])
    const noKind = rig({ content: { rogue_ai: [], net_site: [wallSite()] } })
    goFerry(noKind)
    expect(ais(noKind)).toEqual([])
    // wall_ais 是規則：改成 2 就抽 2 位、改成 0 一位都不抽
    const two = rig({ content: { colony_rule: [{ id: 'default', wall_ais: 2 }] } })
    goFerry(two)
    expect(ais(two)).toHaveLength(2)
  })

  it('同一次停留名單不變（睡覺、搭話、走動、往固定子網再回來都不重抽）；離開再進才重抽（visit 的 id 換了）', () => {
    const g = rig({ seed: 9, fixed: true })
    goFerry(g)
    const first = [...ais(g)]
    walk(g, [SPOT_X[0]!, 1])
    use(g, `colony.talk:${first[0]}`)
    walk(g, [REST_X, 1])
    use(g, 'colony.rest')
    expect(ais(g)).toEqual(first)
    walk(g, [1, 1])
    use(g, 'colony.route:nm_ferry')
    expect(ais(g)).toEqual(first)
    expect(visit(g)!.id).toBe('c1')
    // 離開再進：visit 的 id 是 c2、名單重抽（多進幾次，至少有一次和上一次不同）
    const lists = new Set<string>([first.join()])
    let prev = visit(g)!.id
    for (let i = 0; i < 8; i++) {
      const h = rig({ seed: 9 + i })
      goFerry(h)
      use(h, 'colony.dive')
      goFerry(h, 'deep')
      expect(visit(h)!.id).toBe('c2')
      lists.add(ais(h).join())
      prev = visit(h)!.id
    }
    expect(prev).toBe('c2')
    expect(lists.size).toBeGreaterThan(1)
  })

  it('同一個種子、同一份狀態抽出來的一定一樣（可重現）；drawAis 是純函式', () => {
    const a = rig({ seed: 21 })
    const b = rig({ seed: 21 })
    goFerry(a)
    goFerry(b)
    expect(ais(a)).toEqual(ais(b))
    const before = stateHash(a.state)
    expect(drawAis(a.k, a.state, 'c9', 3)).toEqual(drawAis(b.k, b.state, 'c9', 3))
    expect(stateHash(a.state)).toBe(before)
    const c = rig({ seed: 22 })
    goFerry(c)
    const other = [21, 22, 23, 24, 25, 26].map((seed) => { const h = rig({ seed }); goFerry(h); return ais(h).join() })
    expect(new Set(other).size).toBeGreaterThan(1)
  })
})

// ===================================================================================================================
// 四、格子：搭話、長休格、攤子、入口
// ===================================================================================================================

describe('流竄 AI 站的格子（rogue_spot）：搭話', () => {
  it('抽到的照標記順序放：第 i 位站第 i 個 rogue_spot；站上去不再從格子動作列「搭話」、改由那個人的 uses 列（M6-people 寅）；搭話發觸發點 colony_ai { site, rogue }', () => {
    const g = rig({ seed: 3 })
    goFerry(g)
    const list = ais(g)
    expect(spotsOf(g.k, wallColony(g.k)!).map((s) => s.marker.id)).toEqual(['$1', '$2', '$3'])
    list.forEach((rogue, i) => {
      walk(g, [SPOT_X[i]!, 1])
      expect(useIds(g)).toEqual([])
      expect(personOf(g, rogue)!.uses![0]).toMatchObject({ id: 'colony.talk', name: '搭話', block: null })
    })
    const r = use(g, `colony.talk:${list[2]}`)
    expect(r[0]!.action).toBe('colony.talk')
    expect(r[0]!.triggers).toEqual([{ point: 'colony_ai', where: { site: 'ns_ferry', rogue: list[2] } }])
    expect(r[0]!.outcome.summary).toContain('搭了話')
    expect(readVisit(g.state)!.ais).toEqual(list)
  })

  it('搭話不限次數；站錯格子或搭別人的話丟錯；名單比格子少時多的格子沒有人', () => {
    const g = rig({ seed: 3, off: ['ai:甲', 'ai:乙', 'ai:丙', 'ai:丁', 'ai:戊', 'ai:己'] })
    goFerry(g)
    expect(ais(g)).toHaveLength(2)
    walk(g, [SPOT_X[0]!, 1])
    use(g, `colony.talk:${ais(g)[0]}`)
    use(g, `colony.talk:${ais(g)[0]}`)
    expect(() => use(g, `colony.talk:${ais(g)[1]}`)).toThrow('這裡沒有人可以搭話。')
    walk(g, [SPOT_X[2]!, 1])
    expect(useIds(g)).toEqual([])
    expect(peopleOf(g).filter((p) => p.by === 'colony').map((p) => p.at)).toEqual([[SPOT_X[0], 1], [SPOT_X[1], 1]])
    expect(() => use(g, 'colony.talk:rg_h')).toThrow('這裡沒有人可以搭話。')
  })
})

describe('長休格（colony_rest）：睡一覺', () => {
  /** 讓每個人受傷、有感載與餘韻、有沉溺。 */
  function hurt(g: G): void {
    const ch: Change[] = []
    for (const id of g.state.party) {
      ch.push({ op: 'actor.track', id, track: 'hp', delta: -(g.state.actors[id]!.hp - 3) }, { op: 'actor.track', id, track: 'load', delta: 4 }, { op: 'actor.track', id, track: 'afterglow', delta: 2 })
    }
    commit(g, ch)
  }
  const hpMax = (g: G, id: string): number => g.k.stats.hasStat('max_hp') ? g.k.stats.stat(g.state, id, 'max_hp') : 20 + g.k.stats.effectiveAttr(g.state, id, 'body') * 2

  it('生命值全滿、感載歸零、餘韻全消、不動沉溺；花 480 分鐘；報告 colony.rest；站上去才列', () => {
    const g = rig({ sink: 30 })
    goFerry(g)
    hurt(g)
    for (const id of g.state.party) {
      expect(g.state.actors[id]!.hp).toBe(3)
      expect(g.state.actors[id]!.load).toBe(4)
      expect(g.state.actors[id]!.afterglow).toBe(2)
    }
    walk(g, [REST_X, 1])
    expect(useIds(g)).toEqual(['colony.rest'])
    expect(usesHere(g)[0]).toMatchObject({ name: '睡一覺', block: null })
    const t0 = g.state.time
    const r = use(g, 'colony.rest')
    expect(r.map((x) => x.action)).toContain('colony.rest')
    for (const id of g.state.party) {
      const a = g.state.actors[id]!
      expect(a.hp).toBe(hpMax(g, id))
      expect(a.load).toBe(0)
      expect(a.afterglow).toBe(0)
      expect(a.sink).toBe(30)
    }
    expect(g.state.time).not.toEqual(t0)
    const after = g.state.time
    const minutes = (t: GameState['time']) => Number((t as unknown as { minutes?: number }).minutes ?? 0)
    void minutes
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(t0))
    expect(reports(g, 'colony.rest')).toHaveLength(1)
    expect(reports(g, 'colony.rest')[0]!.outcome.summary).toContain('8 小時')
    expect(reports(g, 'colony.rest')[0]!.outcome.summary).toContain('沉溺沒有動')
  })

  it('花的時間是 rest_minutes：預設 480、規則表改成 120 就是 120（時間差逐分鐘對）', () => {
    const elapsed = (o: Rig): number => {
      const g = rig(o)
      goFerry(g)
      walk(g, [REST_X, 1])
      const clock = (): number => toTotal(g.state)
      const t0 = clock()
      use(g, 'colony.rest')
      return clock() - t0
    }
    expect(elapsed({})).toBe(480)
    expect(elapsed({ content: { colony_rule: [{ id: 'default', rest_minutes: 120 }] } })).toBe(120)
    expect(elapsed({ content: { colony_rule: [{ id: 'default', rest_minutes: 0 }] } })).toBe(0)
  })

  it('每次走進渡口一次：用過灰掉「這次已經睡過了。」、再按丟 ActionBlocked；離開再進來又能睡', () => {
    const g = rig()
    goFerry(g)
    walk(g, [REST_X, 1])
    expect(restBlock(g.state)).toBeNull()
    use(g, 'colony.rest')
    expect(restBlock(g.state)).toBe(SLEPT)
    expect(SLEPT).toBe('這次已經睡過了。')
    expect(usesHere(g)[0]).toMatchObject({ id: 'colony.rest', block: '這次已經睡過了。' })
    expect(() => use(g, 'colony.rest')).toThrow('這次已經睡過了。')
    expect(reports(g, 'colony.rest')).toHaveLength(1)
    // 回入口、潛入深海、再回渡口
    walk(g, [1, 1])
    use(g, 'colony.dive')
    goFerry(g, 'deep')
    walk(g, [REST_X, 1])
    expect(restBlock(g.state)).toBeNull()
    expect(usesHere(g)[0]!.block).toBeNull()
    use(g, 'colony.rest')
    expect(reports(g, 'colony.rest')).toHaveLength(2)
  })

  it('不是現實的長休：不發 rest 的報告、不寫 ext.rest（上次長休的時間不動）、不清待確認的標籤、不記一週睡了幾次', () => {
    const g = rig()
    commit(g, [{ op: 'ext', key: 'rest', value: { lastSleep: 7, breaths: 2 } }])
    goFerry(g)
    walk(g, [REST_X, 1])
    const countersBefore = JSON.stringify(g.state.counters)
    use(g, 'colony.rest')
    expect(g.state.ext.rest).toEqual({ lastSleep: 7, breaths: 2 })
    expect(JSON.stringify(g.state.counters)).toBe(countersBefore)
    expect(g.state.reports.some((r) => (r.action ?? '').startsWith('rest.'))).toBe(false)
    const triggers = g.state.reports.flatMap((r) => r.triggers ?? [])
    expect(triggers.some((t) => t.point === 'rest')).toBe(false)
  })

  it('不站在長休格上不能睡', () => {
    const g = rig()
    goFerry(g)
    expect(() => use(g, 'colony.rest')).toThrow('要站在長休格上。')
    walk(g, [STALL_X, 1])
    expect(useIds(g)).not.toContain('colony.rest')
  })
})

describe('攤子（colony_stall）：看看攤子', () => {
  it('沒有事件回應：灰掉「攤子上今天什麼也沒有。」、按了丟 ActionBlocked', () => {
    const g = rig()
    goFerry(g)
    walk(g, [STALL_X, 1])
    expect(NO_STALL).toBe('攤子上今天什麼也沒有。')
    expect(stallResponds(g.k, g.state, 'ns_ferry')).toBe(false)
    expect(usesHere(g)).toEqual([expect.objectContaining({ id: 'colony.stall', name: '看看攤子', block: '攤子上今天什麼也沒有。' })])
    expect(() => use(g, 'colony.stall')).toThrow('攤子上今天什麼也沒有。')
    expect(stallBlock(g.k, g.state, 'ns_ferry')).toBe(NO_STALL)
  })

  it('有事件回答 colony_stall（where.site 對得上）：列得出來；發觸發點 colony_stall { site }、導演把那件事開起來', () => {
    const g = rig({ stall: true })
    goFerry(g)
    walk(g, [STALL_X, 1])
    expect(stallResponds(g.k, g.state, 'ns_ferry')).toBe(true)
    expect(usesHere(g)[0]).toMatchObject({ id: 'colony.stall', block: null })
    const rs = use(g, 'colony.stall')
    expect(rs[0]!.action).toBe('colony.stall')
    expect(rs[0]!.triggers).toEqual([{ point: 'colony_stall', where: { site: 'ns_ferry' } }])
    expect(g.state.reports.some((r) => (r.action ?? '').startsWith('event.'))).toBe(true)
  })

  it('事件的 where.site 是別的地方、內容篩選關掉了、requires 不成立：不算回應', () => {
    const other = rig({ content: { event: [STALL_EVENT({ where: { site: 'ns_elsewhere' } })] } })
    expect(stallResponds(other.k, other.state, 'ns_ferry')).toBe(false)
    const anySite = rig({ content: { event: [STALL_EVENT({ where: undefined })] } })
    expect(stallResponds(anySite.k, anySite.state, 'ns_ferry')).toBe(true)
    const listed = rig({ content: { event: [STALL_EVENT({ where: { site: ['ns_x', 'ns_ferry'] } })] } })
    expect(stallResponds(listed.k, listed.state, 'ns_ferry')).toBe(true)
    const off = rig({ off: ['ai:小販'], content: { event: [STALL_EVENT({ tags: ['ai:小販'] })] } })
    expect(stallResponds(off.k, off.state, 'ns_ferry')).toBe(false)
    const need = rig({ content: { event: [STALL_EVENT({ requires: { kind: 'flag', key: 'k_need' } })] } })
    expect(stallResponds(need.k, need.state, 'ns_ferry')).toBe(false)
    commit(need, [{ op: 'flag', key: 'k_need', value: true }])
    expect(stallResponds(need.k, need.state, 'ns_ferry')).toBe(true)
  })

  it('不站在攤子前不能看', () => {
    const g = rig({ stall: true })
    goFerry(g)
    expect(() => use(g, 'colony.stall')).toThrow('要站在攤子前面。')
  })
})

describe('入口 E：潛入深海、拔線、沒有回到海流', () => {
  it('入口列「潛入深海」與「拔線」，沒有「回到海流」；leaveDraft 丟「渡口沒有回到海流的路」', () => {
    const g = rig()
    goFerry(g)
    expect(useIds(g)).toEqual(['colony.dive', 'colony.unplug'])
    expect(usesHere(g).map((u) => u.name)).toEqual(['潛入深海', '拔線'])
    expect(NO_LEAVE).toBe('渡口沒有回到海流的路：要潛入深海，或拔線。')
    expect(() => leaveDraft(g.k, g.state)).toThrow(NO_LEAVE)
    expect(() => use(g, 'colony.leave')).toThrow(NO_LEAVE)
    expect(colonyView(g.k, g.state)!.leave.block).toBe(NO_LEAVE)
  })

  it('往固定子網的路照四軸群落（route.from 是渡口）：入口列「前往<固定子網>」、走完回到入口', () => {
    const g = rig({ fixed: true })
    goFerry(g)
    expect(useIds(g)).toEqual(['colony.dive', 'colony.unplug', 'colony.route:nm_ferry'])
    expect(usesHere(g)[2]).toMatchObject({ name: '前往渡口的原點', block: null })
    use(g, 'colony.route:nm_ferry')
    expect(readRun(g.state)).not.toBeNull()
    expect(visit(g)!.out).toBeDefined()
  })

  it('潛入深海：launch deep { from: colony }、origin { by: colony, ref: 渡口的 id }；渡口關掉（visit 清了、地圖沒了）、activity.end（colony、dive）交回', () => {
    const log: Heard[] = []
    const g = rig({ log })
    goFerry(g)
    const mapId = visit(g)!.map
    use(g, 'colony.dive')
    expect(deepStub(g)).toEqual({ setup: { from: 'colony' }, origin: { by: 'colony', ref: 'ns_ferry' } })
    expect(visit(g)).toBeNull()
    expect(g.state.maps.instances[mapId]).toBeUndefined()
    expect(active(g)).not.toContain('colony')
    expect(active(g)).toContain('deep')
    expect(log.filter((h) => h.kind === 'colony')).toEqual([expect.objectContaining({ outcome: 'dive', origin: ORIGIN_WALL, result: { site: 'ns_ferry', wall: true } })])
    expect(reports(g, 'colony.dive')[0]!.outcome.summary).toContain('潛進深海')
  })

  it('沒有裝深海：「潛入深海」灰掉「海還沒有開。」，按了丟 ActionBlocked，人還在渡口', () => {
    const g = rig({ deep: 'none' })
    goFerry(g)
    expect(NO_SEA).toBe('海還沒有開。')
    expect(diveBlock(g.k, g.state)).toBe('海還沒有開。')
    expect(usesHere(g)[0]).toMatchObject({ id: 'colony.dive', block: '海還沒有開。' })
    expect(() => use(g, 'colony.dive')).toThrow('海還沒有開。')
    expect(visit(g)).not.toBeNull()
  })

  it('不站在入口不能潛入、不能拔線', () => {
    const g = rig()
    goFerry(g)
    walk(g, [REST_X, 1])
    expect(() => use(g, 'colony.dive')).toThrow('要走到渡口的入口才能潛入深海。')
    expect(() => use(g, 'colony.unplug')).toThrow('要走到渡口的入口才能拔線。')
  })
})

describe('拔線（照深海的沉溺拔線規則：意志檢定，DC＝base＋沉溺÷div，最高 cap）', () => {
  /** 找一個讓全隊都過／有人沒過的種子（骰面由種子導出）。 */
  function seedWhere(want: (g: G) => boolean, o: Rig): number {
    for (let seed = 1; seed < 200; seed++) {
      const g = rig({ ...o, seed })
      goFerry(g)
      const rs = use(g, 'colony.unplug')
      if (want(g) && rs.length) return seed
    }
    throw new Error('找不到合適的種子')
  }
  const sinkSite = wallSite({ setup: { region: 'fx_sink', grade: 1 } })

  it('渡口的區有沉溺的拔線數字：DC 照最高的沉溺算；全隊都過就拔得成：渡口關掉、人留在潛入裡（之後從潛入登出）、報告 colony.unplug、activity.end（outcome unplug）', () => {
    const log: Heard[] = []
    const seed = seedWhere((g) => visit(g) === null, { site: sinkSite, sink: 0, deep: 'none' })
    const g = rig({ seed, site: sinkSite, deep: 'none', log })
    goFerry(g)
    const r = use(g, 'colony.unplug')
    expect(r[0]!.action).toBe('colony.unplug')
    expect(r[0]!.outcome.result).toBe('unplugged')
    expect(visit(g)).toBeNull()
    expect(g.state.ext.dive).toBeTruthy()
    expect(active(g)).toEqual(['dive'])
    expect(log.filter((h) => h.kind === 'colony').map((h) => h.outcome)).toEqual(['unplug'])
    expect(r[0]!.timeline.some((b) => b.roll)).toBe(true)
  })

  it('有人沒過：沒過的人沉溺 +fail（1）、渡口這一次不能再拔（灰掉「這一次拔線沒有成功，不能再拔：只能潛入深海。」）、人還在渡口；潛入深海不受影響', () => {
    // 沉溺 100 → DC 20（10＋100÷10）；挑一個有人沒過的種子
    const seed = seedWhere((g) => visit(g)?.unplugFailed === true, { site: sinkSite, sink: 100, deep: 'stub' })
    const g = rig({ seed, site: sinkSite, sink: 100, deep: 'stub' })
    goFerry(g)
    const before = sinkOf(g)
    const r = use(g, 'colony.unplug')
    expect(r[0]!.outcome.result).toBe('unplug_fail')
    expect(visit(g)!.unplugFailed).toBe(true)
    expect(sinkOf(g) + sinkOf(g, 'c1')).toBeGreaterThan(before * 2)
    expect(sinkOf(g) + sinkOf(g, 'c1')).toBeLessThanOrEqual(before * 2 + 2)
    expect(usesHere(g).find((u) => u.id === 'colony.unplug')).toMatchObject({ block: UNPLUG_SPENT })
    expect(() => use(g, 'colony.unplug')).toThrow(UNPLUG_SPENT)
    expect(r[0]!.outcome.summary).toContain('不想走')
    use(g, 'colony.dive')
    expect(deepStub(g)).toBeDefined()
  })

  it('沒有沉溺的拔線數字（渡口的區是一般的追蹤度區）：不用檢定、直接拔得成', () => {
    const g = rig({ deep: 'none' })
    goFerry(g)
    const r = use(g, 'colony.unplug')
    expect(r[0]!.outcome.result).toBe('unplugged')
    expect(r[0]!.timeline.some((b) => b.roll)).toBe(false)
    expect(visit(g)).toBeNull()
  })
})

// ===================================================================================================================
// 五、畫面（colonyView）
// ===================================================================================================================

describe('colonyView：渡口的畫面資料', () => {
  it('名字、入口、這次的三位（位置與名字）、長休格、攤子、潛入與拔線；四軸的群落沒有 wall／ferry 這兩個欄位', () => {
    const g = rig({ seed: 4, stall: true })
    goFerry(g)
    const v = colonyView(g.k, g.state)!
    expect(v).toMatchObject({ site: 'ns_ferry', name: '渡口', axis: null, axisName: '', wall: true, out: false, doors: [], residents: [] })
    expect(v.entrance).toEqual({ cell: 'E1', sheet: 'shore', at: [1, 1] })
    expect(v.ferry!.ais.map((a) => a.rogue)).toEqual(ais(g))
    expect(v.ferry!.ais.map((a) => a.at)).toEqual([[3, 1], [5, 1], [7, 1]])
    expect(v.ferry!.ais.every((a) => a.name.length > 0)).toBe(true)
    expect(v.ferry!.rest).toEqual({ sheet: 'shore', at: [9, 1], slept: false, block: null })
    expect(v.ferry!.stall).toEqual({ sheet: 'shore', at: [11, 1], block: null })
    expect(v.ferry!.dive).toEqual({ block: null })
    expect(v.ferry!.unplug).toEqual({ block: null })
    const before = stateHash(g.state)
    colonyView(g.k, g.state)
    expect(stateHash(g.state)).toBe(before)
    walk(g, [REST_X, 1])
    use(g, 'colony.rest')
    expect(colonyView(g.k, g.state)!.ferry!.rest).toMatchObject({ slept: true, block: SLEPT })
    const h = rig({ sink: 50, deep: 'none' })
    h.launch('colony', { axis: 'relation', back: 'deep' }, ORIGIN_DEEP)
    const hv = colonyView(h.k, h.state)!
    expect(hv.axis).toBe('relation')
    expect('wall' in hv).toBe(false)
    expect('ferry' in hv).toBe(false)
  })
})

// ===================================================================================================================
// 六、過牆（wreck）：先到渡口；沒有渡口就照舊
// ===================================================================================================================

const toTotal = (s: GameState): number => {
  const t = s.time as unknown as { day?: number; hour?: number; minute?: number; minutes?: number; total?: number }
  if (typeof t.total === 'number') return t.total
  if (typeof t.minutes === 'number') return t.minutes
  return (t.day ?? 0) * 1440 + (t.hour ?? 0) * 60 + (t.minute ?? 0)
}

/** 走進沉船帶（買圖、過礁三段）。 */
function intoWreck(o: Rig = {}): G {
  const g = rig({ wreck: true, sink: 50, ...o })
  g.commit(buyDraft(g.k, g.state))
  g.launch('reef', {}, { by: 'core' })
  for (let i = 0; i < 3; i++) {
    if (!readWreck(g.state).passage) break
    g.commit(legDraft(g.k, g.state, { actor: 'pc', attr: 'will' }))
  }
  return g
}
/** 直接站到船心的接縫上。 */
function toSeam(g: G): void {
  const r = readRun(g.state)!
  const sheet = r.layers[3]!
  const grid = gridHere(g.k, g.state)!
  const seam = (grid.map.sheets.find((s) => s.id === sheet)!.cells ?? []).find((m) => m.mark === 'p')!
  commit(g, [{ op: 'map.at', to: { map: r.map, sheet, x: seam.at[0], y: seam.at[1] } }], 'netrun.test')
}
const cross = (g: G): void => {
  toSeam(g)
  g.commit(seamDraft(g.k, g.state))
}

describe('過牆之後（wreck）', () => {
  it('有渡口：過牆 launch 渡口 { from: wall }、origin { by: wreck, ref: wall }；人在渡口（不查 50：渡口自己沒有查）、深海還沒開', () => {
    const g = intoWreck({ deep: 'stub' })
    cross(g)
    expect(reports(g, 'wreck.wall').at(-1)!.outcome.result).toBe('cross')
    expect(g.state.flags['story:wall_crossed']).toBe(true)
    expect(visit(g)).toMatchObject({ site: 'ns_ferry', wall: true, origin: { by: 'wreck', ref: 'wall' } })
    expect(deepStub(g)).toBeUndefined()
    expect(reports(g, 'colony.enter')).toHaveLength(1)
    expect(reports(g, 'colony.enter')[0]!.outcome.summary).toBe('你們穿過了牆，來到渡口。')
    expect(readRun(g.state)).toBeNull()
    expect(readWreck(g.state).ship).toBeUndefined()
  })

  it('沒有渡口（內容裡沒有 colony.wall 的 net_site）：照舊直接 launch 深海 { from: wall }', () => {
    const g = intoWreck({ deep: 'stub', ferry: 'none' })
    cross(g)
    expect(deepStub(g)).toEqual({ setup: { from: 'wall' }, origin: { by: 'wreck', ref: 'wall' } })
    expect(visit(g)).toBeNull()
    expect(reports(g, 'colony.enter')).toHaveLength(0)
  })

  it('沒有群落功能（沒人登記活動 colony）：就算內容裡有渡口，也照舊直接進深海', () => {
    const features: Feature[] = [
      characterFeature, enemiesFeature, defeatFeature, exploreFeature, netrunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, STUBS, ROGUE_STUB, TAG_STUB, wreckFeature, DEEP_STUB,
    ]
    const made = makeGame({
      seed: 5, features, content: [pack({ wreck: true, content: { net_site: [wallSite()], event_scope: undefined, event: undefined } })],
      pc: { attrs: { intellect: 14, resolve: 14, reflex: 14, charm: 14 }, skills: { interface: 3, composure: 3, stealth: 3, negotiate: 3 }, ext: { testdeck: 1 } } as never,
      actors: [makeActor({ id: 'c1', name: '同伴1', role: 'companion', ext: { testdeck: 1 } })],
    })
    const g = made.game as unknown as G
    commit(g, [{ op: 'location', to: { district: 'net', block: 'b_reef', facility: 'F1' } }, { op: 'ext', key: 'dive', value: { since: 0, body: { location: { district: 'd1', block: 'b_street' } }, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } }, { op: 'cash', delta: 3000 }, ...g.state.party.map((id): Change => ({ op: 'actor.track', id, track: 'sink', delta: 50 }))])
    g.commit(buyDraft(g.k, g.state))
    g.launch('reef', {}, { by: 'core' })
    for (let i = 0; i < 3; i++) if (readWreck(g.state).passage) g.commit(legDraft(g.k, g.state, { actor: 'pc', attr: 'will' }))
    cross(g)
    expect(deepStub(g)).toEqual({ setup: { from: 'wall' }, origin: { by: 'wreck', ref: 'wall' } })
  })

  it('沒有深海（沒人登記活動 deep）：接縫仍然只剩勸回頭（有渡口也一樣）', () => {
    const g = intoWreck({ deep: 'none' })
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(reports(g, 'wreck.wall').at(-1)!.outcome.result).toBe('turn_back')
    expect(visit(g)).toBeNull()
  })
})

// ===================================================================================================================
// 七、深海（deep）：從渡口潛入、三選一的「回渡口」
// ===================================================================================================================

describe('深海（deep）：從渡口潛入是深度 1 的新一趟；三選一多「回渡口」', () => {
  const key = (p: [number, number]) => `${p[0]},${p[1]}`
  const here = (g: G) => gridHere(g.k, g.state)!
  const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
  const go = (g: G, p: [number, number]): void => {
    const r = g.gridMove(p)
    if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
  }
  const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
  const dpos = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
  /** 開打：站到這一層的遭遇節點旁邊、開戰、打贏。 */
  async function winFoe(g: G): Promise<void> {
    const foe = marks(g, 'f')[0]!
    const reach = here(g).sheet.reachable({ x: dpos(g)[0], y: dpos(g)[1] })
    const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
    go(g, spot)
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(playOut(g).outcome).toBe('win')
    await g.finishBattle()
  }
  async function clearLayer(g: G, last = false): Promise<void> {
    await winFoe(g)
    for (let i = 0; i < 4 && key(dpos(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
    g.commit(last ? useNode(g.k, g.state, 'pass') : descend(g.k, g.state))
  }
  /** 走完一個海域：之後是海流，等著三選一。 */
  async function finishSea(g: G): Promise<void> {
    await clearLayer(g)
    await clearLayer(g, true)
  }
  const deepRun = (g: G) => readDeep(g.state).run

  it('從渡口潛入：deep 的 start 收 { from: colony }，一趟深度 1、海域兩層；沒有渡口的內容也收（直接 launch）', () => {
    const g = rig({ deep: 'real' })
    goFerry(g)
    use(g, 'colony.dive')
    expect(visit(g)).toBeNull()
    expect(deepRun(g)).toMatchObject({ id: 'd1', depth: 1, layer: 1 })
    expect(reports(g, 'deep.sea')[0]!.outcome.summary).toContain('你們從渡口潛進深海。')
    expect(readRun(g.state)).toMatchObject({ origin: { by: 'deep', ref: 'd1' }, region: 'deep' })
    expect(active(g)).toEqual(expect.arrayContaining(['deep', 'netrun']))
    const h = rig({ deep: 'real', ferry: 'none' })
    h.launch('deep', { from: 'colony' }, { by: 'colony', ref: 'x' })
    expect(readDeep(h.state).run).toMatchObject({ depth: 1 })
    const bad = rig({ deep: 'real' })
    expect(() => bad.launch('deep', { from: 'sky' }, { by: 'colony', ref: 'x' })).toThrow("setup.from 要是 'wall' 或 'colony'")
  })

  it('三選一：有渡口時每個海域都列「回渡口」（最後一個）、不查沉溺（沉溺 0 也列得出、沒有灰）；沒有渡口的內容不列', async () => {
    const g = rig({ deep: 'real' })
    goFerry(g)
    use(g, 'colony.dive')
    await finishSea(g)
    const opts = optionsOf(g.k, g.state)
    expect(opts.map((o) => o.id)).toEqual(expect.arrayContaining(['surface', 'current', 'ferry']))
    expect(opts.at(-1)).toMatchObject({ id: 'ferry', use: 'deep.ferry', name: '回渡口', block: null })
    expect(deepView(g.k, g.state).options.map((o) => o.id)).toContain('ferry')
    expect(sinkOf(g)).toBe(0)
    const none = rig({ deep: 'real', ferry: 'none' })
    none.launch('deep', { from: 'colony' }, { by: 'colony', ref: 'x' })
    await finishSea(none)
    expect(optionsOf(none.k, none.state).map((o) => o.id)).not.toContain('ferry')
    expect(() => useDeep(none.k, none.state, 'deep.ferry')).toThrow('這裡沒有通往渡口的路。')
  })

  it('回渡口：這一趟以收尾 colony 結束（人沒登出、東西在身上）、deep.end 報告照發、launch 渡口 { from: deep }；渡口新的一次停留、能再潛入', async () => {
    const log: Heard[] = []
    const g = rig({ deep: 'real', log })
    goFerry(g)
    use(g, 'colony.dive')
    await finishSea(g)
    const haul = g.state.inventory.map((s) => `${s.id}:${s.qty}`).sort()
    g.commit(useDeep(g.k, g.state, 'deep.ferry'))
    expect(reports(g, 'deep.choice').at(-1)!.outcome.result).toBe('ferry')
    expect(readDeep(g.state).run).toBeUndefined()
    expect(readDeep(g.state).last).toMatchObject({ how: 'colony', depth: 1 })
    expect(readDeep(g.state).seq).toBe(1)
    const end = reports(g, 'deep.end')
    expect(end).toHaveLength(1)
    expect(end[0]!.outcome.result).toBe('colony')
    expect(end[0]!.outcome.summary).toContain('人沒有登出')
    expect(g.state.ext.dive).toBeTruthy()
    expect(g.state.inventory.map((s) => `${s.id}:${s.qty}`).sort()).toEqual(haul)
    // 渡口：新的一次停留（c2）、不查沉溺、從深海來
    expect(visit(g)).toMatchObject({ id: 'c2', wall: true, origin: { by: 'deep', ref: 'd1' } })
    expect(reports(g, 'colony.enter').at(-1)!.outcome.summary).toBe('你們回到了渡口。')
    expect(active(g)).not.toContain('deep')
    expect(log.filter((h) => h.kind === 'colony').map((h) => h.outcome)).toEqual(['dive'])
    expect(deepView(g.k, g.state)).toMatchObject({ active: false, last: { how: 'colony' } })
  })

  it('過牆 → 渡口（沉溺 50 以上）→ 潛入 → 走完一個海域 → 回渡口 → 睡一覺 → 再潛入深海是深度 1 的新一趟（d2）', async () => {
    const g = intoWreck({ deep: 'real' })
    cross(g)
    expect(visit(g)).toMatchObject({ id: 'c1', wall: true, origin: { by: 'wreck', ref: 'wall' } })
    // 受傷、有感載
    commit(g, g.state.party.flatMap((id): Change[] => [{ op: 'actor.track', id, track: 'hp', delta: -2 }, { op: 'actor.track', id, track: 'load', delta: 3 }]))
    use(g, 'colony.dive')
    expect(readDeep(g.state).run).toMatchObject({ id: 'd1', depth: 1 })
    await finishSea(g)
    g.commit(useDeep(g.k, g.state, 'deep.ferry'))
    expect(visit(g)).toMatchObject({ id: 'c2' })
    // 睡一覺
    walk(g, [REST_X, 1])
    use(g, 'colony.rest')
    for (const id of g.state.party) {
      expect(g.state.actors[id]!.load).toBe(0)
      expect(g.state.actors[id]!.sink).toBe(50)
    }
    walk(g, [1, 1])
    use(g, 'colony.dive')
    expect(readDeep(g.state).run).toMatchObject({ id: 'd2', depth: 1, layer: 1 })
    expect(readDeep(g.state).run!.seas).toHaveLength(1)
    expect(readDeep(g.state).seq).toBe(2)
    expect(reports(g, 'deep.sea').at(-1)!.outcome.summary).toContain('第 1 個海域')
    // 走完這個海域、再跟著海流往下是深度 2（同一趟）
    await finishSea(g)
    g.commit(useDeep(g.k, g.state, 'deep.current'))
    expect(readDeep(g.state).run).toMatchObject({ id: 'd2', depth: 2 })
  }, 120000)

  it('三選一的上浮、去群落照舊（渡口的新選項沒有擠掉它們）', async () => {
    const g = rig({ deep: 'real' })
    goFerry(g)
    use(g, 'colony.dive')
    await finishSea(g)
    g.commit(useDeep(g.k, g.state, 'deep.surface'))
    expect(readDeep(g.state).last).toMatchObject({ how: 'surface' })
    expect(visit(g)).toBeNull()
    expect(reports(g, 'deep.end')[0]!.outcome.result).toBe('surface')
  })
})
