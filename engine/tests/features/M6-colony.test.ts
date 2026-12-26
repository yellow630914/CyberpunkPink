// 驗收測試：dev/work/M6-colony.md（cpp-feature）。features/colony：群落（深海旁邊的手畫網內地圖）——從深海走過去、在群落裡走、回海流接著三選一、往固定子網的路、園門、居民的門。
// 規格：CYBERSPACE 8.6 節「生成的海域與群落」、8.9 節（怎麼進去、M6 的範圍）；NPCS 8.3 節；dev/adr/0021 第十節、W80～W82、W97、W111。
// 內容是測試自帶的最小假資料：三個群落（關係／感官／身體；一人高的走廊，入口 E、園門與居民的門是 $ 標記）、固定子網（單格原點、守著一場的原點、上鎖的原點、別的群落的原點）、
//   路線用的區（追蹤度、每層沒有敵人）、流竄 AI 與傾向標籤；不讀 engine/data。
// 替身：深海（活動 deep：只記狀態、放行網內做得了的事）、傾向的條件 tendency_tag（讀 actor.ext.tags）、quest 的敲門（usesOf）、永晝園（只定義它的內容種類）。
//   netrun、dive、enemies、defeat、director 是真的。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, GridUse, Origin, ReportDraft, SheetDef } from '../../src'
import { ContentError, NET_LEGEND, gridView, markersInLayout, openMap, placeMatch, placeOf, placeProblems, validateState } from '../../src'
import { characterFeature } from '../../src/features/character'
import {
  CLOSED_TODAY, COLONY_ALLOW, DEFAULT_COLONY_RULES, NOT_YET, NO_ROAD, colonyFeature, colonyRules, colonyView, deepEnterBlock, doorStatus, enterBlock, leaveDraft, readColony, readVisit, routeDraft, routesOf,
} from '../../src/features/colony'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { descend, logout, netrunFeature, readRun, useNode } from '../../src/features/netrun'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。` }))
const lace = (id: string, rank: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

/** 手畫的圖：標記照版面數出來寫進 cells（每一個要有 name）；extra 是某個標記多帶的欄位（colony_door、rogue_door）。 */
function sheet(id: string, name: string, layout: string[], extra: Record<string, Rec> = {}, legend: Record<string, string> | undefined = undefined): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, ...(legend ? { legend } : {}) } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(extra[m.id] ?? {}) })) }
}

// 群落：一條走廊，入口 E1(1,1)、$1(3,1)、$2(5,1)、$3(7,1)
const COLONY_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const MAP_REL = { id: 'map_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COLONY_LAYOUT, { $1: { colony_door: 'welcome' }, $2: { rogue_door: 'rg_rel' } })] }
const MAP_SENSE = { id: 'map_sense', kind: 'subnet', size: [9, 3], sheets: [sheet('street', '湯屋街', COLONY_LAYOUT, { $1: { colony_door: 'bath' }, $2: { rogue_door: 'rg_sense' } })] }
const MAP_BODY = { id: 'map_body', kind: 'subnet', size: [9, 3], sheets: [sheet('hall', '標本館', COLONY_LAYOUT, { $1: { colony_door: 'specimen' }, $2: { rogue_door: 'rg_body' } })] }

const colony = (axis: string, name: string, map: string, more: Rec = {}): Rec => ({ axis, name, map, ...more })
const COL_REL = { id: 'col_rel', name: '門町', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('relation', '門町', 'map_rel', { doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_rel' }] }) }
const COL_SENSE = { id: 'col_sense', name: '湯屋街', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('sense', '湯屋街', 'map_sense') }
const COL_BODY = { id: 'col_body', name: '標本館', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('body', '標本館', 'map_body') }

// 固定子網：單格（入口就是出口）、守著一場的原點、上鎖的原點；全部從門町出發、前面接一層生成的路線
const CELL = sheet('cell', '單格', ['###', '#E#', '###'], {}, { ...NET_LEGEND })
const FIGHT = sheet('arena', '競技場', ['#######', '#Ef..g#', '#######'], {}, { ...NET_LEGEND })
const MAP_CELL = { id: 'map_cell', kind: 'subnet', size: [3, 3], sheets: [CELL] }
const MAP_FIGHT = { id: 'map_fight', kind: 'subnet', size: [7, 3], sheets: [FIGHT] }
const route = (from: string): Rec => ({ from, region: 'fx_route', layers: 1 })
const GIVEN = { from: 'enemy', id: 'en_given', grade: 1 }
const NM_CELL = { id: 'nm_cell', name: '單格原點', region: 'fx_sub', grade: 1, faction: 'f_a', map: 'map_cell', route: route('col_rel') }
const NM_FIGHT = { id: 'nm_fight', name: '競技場原點', region: 'fx_sub', grade: 1, faction: 'f_a', map: 'map_fight', route: route('col_rel'), foes: { arena: { f1: { foes: [GIVEN] } } } }
const NM_LOCKED = { id: 'nm_locked', name: '上鎖的原點', region: 'fx_sub', grade: 1, map: 'map_cell', route: route('col_rel'), requires: { kind: 'flag', key: 'k_need' } }
const NM_SENSE = { id: 'nm_sense', name: '湯屋的原點', region: 'fx_sub', grade: 1, map: 'map_cell', route: route('col_sense') }

const BASE = { size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22] }
const SUB = { ...BASE, id: 'fx_sub', name: '測試子網', map_kind: 'subnet', pressure: 'trace', layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] } }
/** 路線的區：一層、沒有敵人、沒有陷阱。 */
const ROUTE = { ...BASE, id: 'fx_route', name: '路上', map_kind: 'subnet', pressure: 'trace', layer: { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] } }

const ROGUES = [
  { id: 'rg_rel', name: '毛線披肩的人影', axis: 'relation', filter: 'ai:rel', lore: {} },
  { id: 'rg_rel2', name: '帳房', axis: 'relation', filter: 'ai:rel2', tag: 'tg_rel2', lore: {} },
  { id: 'rg_sense', name: '斗篷的影', axis: 'sense', filter: 'ai:sense', lore: {} },
  { id: 'rg_body', name: '標本師', axis: 'body', filter: 'ai:body', lore: {} },
]
const TAGS = [{ id: 'tg_rel', name: '依戀', axis: 'relation' }, { id: 'tg_sense', name: '被照顧', axis: 'sense' }, { id: 'tg_body', name: '陳列', axis: 'body' }]

const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, default: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [{ id: 'o1', text: '繼續。', outcomes: { any: [] } }] }] } }, ...o })

const PACK: ContentPack = {
  id: 'colony_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [SUB, ROUTE],
    enemy: [lace('en_min', 'minion'), lace('en_given', 'minion')],
    special_map: [MAP_REL, MAP_SENSE, MAP_BODY, MAP_CELL, MAP_FIGHT],
    net_map: [NM_CELL, NM_FIGHT, NM_LOCKED, NM_SENSE],
    net_site: [COL_REL, COL_SENSE, COL_BODY],
    rogue_ai: ROGUES,
    tendency_tag: TAGS,
    defeat_event: [df('df_plain')],
  } as unknown as ContentPack['content'],
}

// ---- 替身 ----

const ORIGIN: Origin = { by: 'deep', ref: 'current' }

/** 深海：只記狀態（test_deep）、放行網內做得了的事；進行中的事件看 ears。 */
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

/** 傾向的條件（讀 actor.ext.tags：has、deep、latent；lewd 沒有裝）。 */
const TENDENCY_STUB: Feature = {
  id: 'tendency_stub',
  install(k) {
    k.content.defineKind({ kind: 'tendency_tag', owner: 'tendency_stub', validate: () => [] })
    k.conditions.register<{ kind: 'tendency_tag'; tag: string; state?: string }>({
      kind: 'tendency_tag', owner: 'tendency_stub', validate: () => [],
      test: (c, { state }) => {
        const tags = (state.pc ? state.actors[state.pc]?.ext.tags : undefined) as Record<string, string> | undefined
        const st = tags?.[c.tag]
        return c.state === undefined ? st === 'has' || st === 'deep' : st === c.state
      },
    })
  },
}
const ROGUE_STUB: Feature = { id: 'rogue_stub', install: (k) => k.content.defineKind({ kind: 'rogue_ai', owner: 'rogue_stub', validate: () => [] }) }
/** quest 的敲門：站在 rogue_door 的格子上列「敲門」。 */
const QUEST_STUB: Feature = {
  id: 'quest_stub',
  install(k) {
    k.grid.usesOf('quest_stub', (_ctx, marker) => {
      const r = (marker as unknown as { rogue_door?: string }).rogue_door
      return r ? [{ id: `quest.knock:${r}`, name: '敲門', block: null }] : []
    })
  },
}
/** 永晝園：只定義它的內容種類（colony 只問有沒有人定義）。 */
const EVERGLEAM_STUB: Feature = { id: 'evergleam_stub', install: (k) => k.content.defineKind({ kind: 'evergleam_zone', owner: 'evergleam_stub', validate: () => [] }) }
const COMBAT: Feature = { id: 'colony_test_combat', install: (k) => k.battle.loadout('colony_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined)) }

/** 耳朵：把每一次 activity.end 記下來。 */
interface Heard { kind: string; outcome: string; origin: Origin; result: Rec }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install: (k) => void k.hooks.on('activity.end', 'ears', (p) => void log.push({ kind: p.kind, outcome: p.outcome, origin: p.origin, result: p.result })),
})

interface Rig {
  seed?: number
  /** 隊伍人數（含主角） */
  party?: number
  /** 沉溺（全隊） */
  sink?: number
  /** 主角的傾向標籤 */
  tags?: Record<string, string>
  /** 要不要真的在潛入與深海裡（預設是；false 是什麼活動都沒有） */
  inDeep?: boolean
  off?: string[]
  log?: Heard[]
  noNetrun?: boolean
  noTendency?: boolean
  evergleam?: boolean
  content?: Rec
  packs?: ContentPack[]
}

function rig(o: Rig = {}) {
  const log = o.log ?? []
  const features: Feature[] = [
    characterFeature, enemiesFeature, defeatFeature, directorFeature, eventRunFeature, diveFeature, TEST_NET_COMBAT, COMBAT, ROGUE_STUB, QUEST_STUB, DEEP_STUB, ears(log),
    ...(o.noNetrun ? [] : [netrunFeature]), ...(o.noTendency ? [] : [TENDENCY_STUB]), ...(o.evergleam ? [EVERGLEAM_STUB] : []), colonyFeature,
  ]
  const pack: ContentPack = o.noNetrun
    ? { id: PACK.id, content: Object.fromEntries(Object.entries(PACK.content).filter(([kind]) => !['net_map', 'net_region'].includes(kind))) as ContentPack['content'] }
    : PACK
  const pack2: ContentPack = o.noTendency ? { id: pack.id, content: Object.fromEntries(Object.entries(pack.content).filter(([kind]) => kind !== 'tendency_tag')) as ContentPack['content'] } : pack
  const extra = o.content ? [{ id: 'colony_extra', content: o.content } as unknown as ContentPack] : []
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion' }))
  const g = makeGame({
    seed: o.seed ?? 5, features, content: [pack2, ...extra, ...(o.packs ?? [])], actors,
    pc: { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3, composure: 3 }, ext: { paths: [{ path: 'netrunner', tier: 1 }] } } as never,
    patch: o.off ? { rules: { contentOff: o.off } as never } : undefined,
  }).game
  const changes: Change[] = []
  for (const id of g.state.party) if (o.sink) changes.push({ op: 'actor.track', id, track: 'sink', delta: o.sink })
  if (o.tags) changes.push({ op: 'actor.ext', id: g.state.pc!, key: 'tags', value: o.tags })
  if (o.inDeep !== false) changes.push({ op: 'ext', key: 'test_deep', value: { pending: 'current', setup: {}, origin: ORIGIN } })
  if (o.inDeep !== false) changes.push({ op: 'ext', key: 'dive', value: { since: 0, body: { location: { ...g.state.location } }, access: { type: 'test', safe: 0 }, deck: 'own' } })
  if (changes.length) commit(g, changes)
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'colony.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]) => g.commit(draftOf(changes))
const sinkOf = (g: G, id: string): number => g.state.actors[id]!.sink
const setSink = (g: G, id: string, n: number) => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n - sinkOf(g, id) }])
const goColony = (g: G, axis = 'relation') => g.launch('colony', { axis, back: 'deep' }, ORIGIN)
const visit = (g: G) => readVisit(g.state)
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const walk = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${p.join(',')}：${r.reason}`)
}
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const use = (g: G, id: string) => g.commit(colonyFeature.useHere(g.k, g.state, id))
const actions = (rs: Array<{ action?: string }>): string[] => rs.map((r) => r.action ?? '')
const active = (g: G): string[] => g.k.activity.active(g.state).map((a) => a.kind)

// ===================================================================================================================
// 一、走進群落
// ===================================================================================================================

describe('走進群落（活動 colony 的 start）', () => {
  it('隊上每個人沉溺 50：去得了；站在入口、place 是這個群落、報告 colony.enter 帶觸發點 colony、活動 colony 進行中', () => {
    const g = rig({ sink: 50 })
    const rs = goColony(g)
    expect(actions(rs)).toEqual(['colony.enter'])
    expect(rs[0]!.triggers).toEqual([{ point: 'colony', where: { axis: 'relation', site: 'col_rel' } }])
    expect(rs[0]!.outcome.summary).toBe('你走進了門町。')
    expect(at(g)).toEqual([1, 1])
    expect(g.state.maps.at).toMatchObject({ sheet: 'town' })
    expect(placeOf(g.state)).toEqual({ where: 'net', id: 'col_rel', floor: 1, sheet: 'town' })
    expect(placeMatch(g.state, { where: 'net', net: 'col_rel' })).toBe(true)
    expect(placeMatch(g.state, { where: 'net', net: 'col_sense' })).toBe(false)
    expect(visit(g)).toMatchObject({ id: 'c1', site: 'col_rel', axis: 'relation', origin: ORIGIN })
    expect(active(g)).toEqual(['deep', 'colony', 'dive'])
    expect(g.state.maps.instances[visit(g)!.map]).toMatchObject({ def: 'map_rel', place: { where: 'net', id: 'col_rel', sheets: ['town'] } })
  })

  it('有一個人沉溺 49：整隊都去不了，原因點名那個人（狀態一個字都沒動）', () => {
    const g = rig({ sink: 50 })
    setSink(g, 'c1', 49)
    const before = stateHash(g.state)
    expect(enterBlock(g.k, g.state, 'relation')).toBe('同伴1還不想過去。')
    expect(() => goColony(g)).toThrow('同伴1還不想過去。')
    expect(stateHash(g.state)).toBe(before)
    // 不到的人不只一個：全部點名
    setSink(g, 'pc', 10)
    expect(enterBlock(g.k, g.state, 'relation')).toBe('你、同伴1還不想過去。')
    // 補到 50 就過
    setSink(g, 'pc', 50)
    setSink(g, 'c1', 50)
    expect(enterBlock(g.k, g.state, 'relation')).toBeNull()
  })

  it('沒有那一軸的群落、setup 不對、已經在群落裡：整步不成立、一句話', () => {
    const g = rig({ sink: 60 })
    expect(() => goColony(g, 'look')).toThrow('扮相這一軸旁邊沒有群落。')
    expect(() => g.launch('colony', { axis: 'nope', back: 'deep' }, ORIGIN)).toThrow('setup.axis 要是 relation、sense、body、look 其中一個')
    expect(() => g.launch('colony', { axis: 'relation' }, ORIGIN)).toThrow("setup.back 要是 'deep'")
    expect(() => g.launch('colony', 7, ORIGIN)).toThrow('要去哪一個群落')
    expect(visit(g)).toBeNull()
    goColony(g)
    expect(() => goColony(g, 'sense')).toThrow('你已經在群落裡了。')
    // costume 是 look 的另一種寫法（流竄 AI 與傾向標籤寫 costume）：同一軸，沒有群落一樣
    const h = rig({ sink: 60 })
    expect(() => h.launch('colony', { axis: 'costume', back: 'deep' }, ORIGIN)).toThrow('扮相這一軸旁邊沒有群落。')
  })

  it('enter_sink 是規則表：colony_rule 蓋成 30，沉溺 30 就去得了；預設是 50、65、兩個園區', () => {
    expect(DEFAULT_COLONY_RULES).toEqual({ enter_sink: 50, door_sink: 65, open_zones: ['welcome', 'bath'], wall_ais: 3, rest_minutes: 480, deep_sink: 100 })
    const g = rig({ sink: 30, content: { colony_rule: [{ id: 'default', enter_sink: 30 }] } })
    expect(colonyRules(g.k)).toEqual({ enter_sink: 30, door_sink: 65, open_zones: ['welcome', 'bath'], wall_ais: 3, rest_minutes: 480, deep_sink: 100 })
    goColony(g)
    expect(visit(g)).not.toBeNull()
    const h = rig({ sink: 49 })
    expect(() => goColony(h)).toThrow('還不想過去')
  })

  it('沒有潛入、沒有深海也開得了（活動 colony 不要求別的活動在）', () => {
    const g = rig({ sink: 50, inDeep: false })
    goColony(g)
    expect(active(g)).toEqual(['colony'])
  })
})

// ===================================================================================================================
// 二、在群落裡走：不戰鬥、放行
// ===================================================================================================================

describe('在群落裡', () => {
  it('走格子沒有遭遇（地圖沒有遭遇點）、不開戰；走到每一格都行', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    for (const x of [3, 5, 7]) walk(g, [x, 1])
    expect(at(g)).toEqual([7, 1])
    expect(g.state.battle).toBeNull()
    walk(g, [1, 1])
    expect(g.state.battle).toBeNull()
  })

  it('放行：自己的報告、走格子、網內、戰鬥、事件、戰敗、quest 的敲門都行；交易、休息這類擋下，原因是一句話', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    expect(g.blockOf('grid.move')).toBeNull()
    for (const doing of ['commit:colony.leave', 'colony.start', 'commit:grid.move', 'netrun.start', 'commit:netrun.go', 'battle.act', 'commit:defeat.accept', 'event.start', 'scene.start', 'quest.start', 'commit:quest.knock', 'chain:free_action']) {
      expect(g.k.activity.permits(g.state, 'colony', doing), doing).toBe(true)
    }
    expect(g.blockOf('commit:grid.move')).toBeNull()
    expect(g.k.activity.permits(g.state, 'colony', 'commit:trade.checkout')).toBe(false)
    const alone = rig({ sink: 50, inDeep: false })
    goColony(alone)
    expect(alone.blockOf('commit:trade.checkout')).toBe('你在群落裡，先走回海流那裡。')
    expect(alone.blockOf('rest.start')).toBe('你在群落裡，先走回海流那裡。')
    expect(COLONY_ALLOW).toContain('commit:netrun.')
  })

  it('潛入與深海進行中：群落的開始與報告由 colony 自己放行（深海的替身只放行網內的）', () => {
    const g = rig({ sink: 50 })
    expect(g.k.activity.permits(g.state, 'dive', 'colony.start')).toBe(true)
    expect(g.k.activity.permits(g.state, 'deep', 'commit:colony.leave')).toBe(true)
    expect(g.k.activity.permits(g.state, 'dive', 'commit:colony.leave')).toBe(true)
  })
})

// ===================================================================================================================
// 三、回海流
// ===================================================================================================================

describe('回到海流', () => {
  it('入口那一格列「回到海流」；走開就沒有；不在入口按不下去', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    expect(usesHere(g).filter((u) => u.id.startsWith('colony.')).map((u) => u.id)).toEqual(['colony.leave', 'colony.route:nm_cell', 'colony.route:nm_fight', 'colony.route:nm_locked'])
    expect(usesHere(g).find((u) => u.id === 'colony.leave')).toMatchObject({ name: '回到海流', block: null })
    walk(g, [3, 1])
    expect(useIds(g).some((id) => id === 'colony.leave')).toBe(false)
    expect(() => leaveDraft(g.k, g.state)).toThrow('要走回群落的入口才能回到海流。')
    expect(() => use(g, 'colony.leave')).toThrow('要走回群落的入口才能回到海流。')
  })

  it('回去：活動 colony 結束、地圖關掉、activity.end（kind colony、outcome left）把發起的人的 origin 原樣帶回；深海還在三選一', () => {
    const log: Heard[] = []
    const g = rig({ sink: 50, log })
    const deepBefore = JSON.stringify(g.state.ext.test_deep)
    goColony(g)
    walk(g, [5, 1])
    walk(g, [1, 1])
    const rs = use(g, 'colony.leave')
    expect(actions(rs)).toEqual(['colony.leave'])
    expect(log.filter((h) => h.kind === 'colony')).toEqual([{ kind: 'colony', outcome: 'left', origin: ORIGIN, result: { axis: 'relation', site: 'col_rel', back: 'deep' } }])
    expect(visit(g)).toBeNull()
    expect(g.state.ext.colony).toEqual({ seq: 1 })
    expect(g.state.maps.at).toBeNull()
    expect(Object.keys(g.state.maps.instances)).toEqual([])
    expect(active(g)).toEqual(['deep', 'dive'])
    expect(JSON.stringify(g.state.ext.test_deep)).toBe(deepBefore)
    expect(g.state.ext.test_deep).toMatchObject({ pending: 'current' })
    expect(placeMatch(g.state, { where: 'net', net: 'col_rel' })).toBe(false)
    // 再去一次（回來還在三選一：可以再去）
    goColony(g)
    expect(visit(g)).toMatchObject({ id: 'c2' })
  })

  it('走進來之前站在別的地圖上（深海自己的那一份）：回去把人放回那一格', () => {
    const g = rig({ sink: 50, content: { special_map: [{ id: 'map_prev', kind: 'subnet', size: [5, 3], sheets: [sheet('p', '深海', ['#####', '#E.$#', '#####'])] }] } })
    const opened = openMap(g.k, g.state, 'map_prev', { owner: 'test:prev' })
    commit(g, opened.changes)
    walk(g, [3, 1])
    const prev = { ...g.state.maps.at! }
    goColony(g)
    expect(visit(g)!.from).toEqual(prev)
    expect(g.state.maps.at!.map).not.toBe(prev.map)
    use(g, 'colony.leave')
    expect(g.state.maps.at).toEqual(prev)
    expect(Object.keys(g.state.maps.instances)).toEqual([prev.map])
  })

  it('戰鬥中不能回（原因是一句話）', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    expect(colonyView(g.k, g.state)!.leave).toEqual({ block: null })
    ;(g.state as unknown as { battle: unknown }).battle = { id: 'b1' }
    expect(colonyView(g.k, g.state)!.leave.block).toBe('正在戰鬥，先把這一場打完。')
    expect(() => leaveDraft(g.k, g.state)).toThrow('正在戰鬥，先把這一場打完。')
  })
})

// ===================================================================================================================
// 四、往固定子網的路
// ===================================================================================================================

/** 走過路線的那一層（站到閘門上、往下一層）。 */
function crossRoute(g: G): void {
  const r = readRun(g.state)!
  const inst = g.state.maps.instances[r.map]!
  const sheetId = g.state.maps.at!.sheet
  const gate = (inst.gen!.map.sheets.find((s) => s.id === sheetId)!.cells ?? []).find((m) => m.mark === 'g')!
  walk(g, gate.at)
  g.commit(descend(g.k, g.state))
}

describe('入口列「前往<固定子網>」', () => {
  it('route.from 是這個群落的固定子網各一項；requires 不成立灰掉（原因是條件的說明）；別的群落的不列', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    const rows = usesHere(g).filter((u) => u.id.startsWith('colony.route:'))
    expect(rows).toEqual([
      { id: 'colony.route:nm_cell', name: '前往單格原點', block: null },
      { id: 'colony.route:nm_fight', name: '前往競技場原點', block: null },
      { id: 'colony.route:nm_locked', name: '前往上鎖的原點', block: '還沒有發生過需要的那件事' },
    ])
    expect(routesOf(g.k, g.state, { id: 'col_sense', name: '湯屋街', colony: COL_SENSE.colony } as never)).toEqual([{ id: 'nm_sense', name: '湯屋的原點', block: null }])
    expect(() => use(g, 'colony.route:nm_locked')).toThrow('還沒有發生過需要的那件事')
    commit(g, [{ op: 'flag', key: 'k_need', value: true }])
    expect(usesHere(g).find((u) => u.id === 'colony.route:nm_locked')!.block).toBeNull()
  })

  it('沒有人定義 net_map（沒有 netrun）：不列；入口只有「回到海流」', () => {
    const g = rig({ sink: 50, noNetrun: true, inDeep: false })
    goColony(g)
    expect(useIds(g).filter((id) => id.startsWith('colony.'))).toEqual(['colony.leave'])
    expect(colonyView(g.k, g.state)!.routes).toEqual([])
  })

  it('不在入口（或根本不在群落裡）不能出發；不是這個群落的路、不存在的路：一句話', () => {
    const g = rig({ sink: 50 })
    expect(() => routeDraft(g.k, g.state, 'nm_cell')).toThrow('現在不在群落裡。')
    goColony(g)
    expect(() => routeDraft(g.k, g.state, 'nm_sense')).toThrow('門町沒有通往「nm_sense」的路。')
    expect(() => routeDraft(g.k, g.state, 'nm_nope')).toThrow('門町沒有通往「nm_nope」的路。')
    walk(g, [3, 1])
    expect(() => routeDraft(g.k, g.state, 'nm_cell')).toThrow('要走到群落的入口才能出發。')
  })

  it('出發：一份 colony.go 帶 launch { netrun, setup { fixed, route: true }, origin { by: colony, ref: 群落 } }；提交之後真的開起來，visit.out 記著從哪一格出發', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    const d = routeDraft(g.k, g.state, 'nm_cell')
    expect(d.action).toBe('colony.go')
    expect(d.launch).toEqual([{ kind: 'netrun', setup: { fixed: 'nm_cell', route: true }, origin: { by: 'colony', ref: 'col_rel' } }])
    const rs = g.commit(d)
    expect(actions(rs)).toEqual(['colony.go', 'netrun.enter'])
    expect(readRun(g.state)).toMatchObject({ fixed: 'nm_cell', origin: { by: 'colony', ref: 'col_rel' } })
    expect(visit(g)!.go).toBeUndefined()
    expect(visit(g)!.out).toEqual({ at: expect.objectContaining({ sheet: 'town', x: 1, y: 1 }), fixed: 'nm_cell' })
    expect(active(g)).toEqual(['netrun', 'deep', 'colony', 'dive'])
    // 群落的那份地圖還開著（不是被 netrun 收掉）
    expect(Object.keys(g.state.maps.instances)).toHaveLength(2)
    expect(placeMatch(g.state, { where: 'net', net: 'col_rel' })).toBe(false)
  })

  it('走完（真的 netrun，路線一層加單格）：回到群落入口、visit.out 清掉、群落與深海都還在；origin 原樣帶回 activity.end', () => {
    const log: Heard[] = []
    const g = rig({ sink: 50, log })
    goColony(g)
    use(g, 'colony.route:nm_cell')
    crossRoute(g)
    expect(g.state.maps.at!.sheet).toBe('cell')
    const rs = g.commit(useNode(g.k, g.state, 'pass'))
    expect(log.filter((h) => h.kind === 'netrun').map((h) => [h.outcome, h.origin])).toEqual([['done', { by: 'colony', ref: 'col_rel' }]])
    expect(actions(rs).slice(-2)).toEqual(['netrun.end', 'colony.back'])
    expect(rs.at(-1)!.outcome.summary).toBe('你走完了單格原點，回到群落的入口。')
    expect(readRun(g.state)).toBeNull()
    expect(g.state.maps.at).toMatchObject({ map: visit(g)!.map, sheet: 'town', x: 1, y: 1 })
    expect(visit(g)!.out).toBeUndefined()
    expect(active(g)).toEqual(['deep', 'colony', 'dive'])
    expect(g.state.ext.test_deep).toMatchObject({ pending: 'current' })
    expect(placeMatch(g.state, { where: 'net', net: 'col_rel' })).toBe(true)
    expect(Object.keys(g.state.maps.instances)).toEqual([visit(g)!.map])
    // 回到入口，又可以回海流或再出發
    expect(useIds(g)).toContain('colony.leave')
    expect(useIds(g)).toContain('colony.route:nm_cell')
    use(g, 'colony.leave')
    expect(visit(g)).toBeNull()
  })

  it('退出（拔線登出）：一樣回到群落入口', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    use(g, 'colony.route:nm_cell')
    const rs = g.commit(logout(g.k, g.state))
    expect(actions(rs).slice(-2)).toEqual(['netrun.logout', 'colony.back'])
    expect(rs.at(-1)!.outcome.summary).toBe('你從單格原點拔線退了出來，回到群落的入口。')
    expect(g.state.maps.at).toMatchObject({ map: visit(g)!.map, sheet: 'town', x: 1, y: 1 })
    expect(visit(g)!.out).toBeUndefined()
    expect(active(g)).toEqual(['deep', 'colony', 'dive'])
  })

  it('戰敗（接受結果）：netrun 只收掉這一趟、不另發 activity.end；人被丟回群落入口、群落還在', async () => {
    const log: Heard[] = []
    const g = rig({ sink: 50, log })
    goColony(g)
    use(g, 'colony.route:nm_fight')
    crossRoute(g)
    expect(g.state.maps.at!.sheet).toBe('arena')
    g.commit(useNode(g.k, g.state, 'fight', 'f1'))
    expect(g.state.battle).not.toBeNull()
    g.state.battle!.result = { outcome: 'lose', text: '全隊倒下。' }
    await g.finishBattle()
    g.commit(chooseOption(g.k, g.state, 'o1'))
    const rs = g.commit(acceptDefeat(g.k, g.state))
    expect(rs.map((r) => r.action)).toContain('colony.back')
    expect(log.filter((h) => h.kind === 'netrun')).toEqual([])
    expect(readRun(g.state)).toBeNull()
    expect(g.state.maps.at).toMatchObject({ map: visit(g)!.map, sheet: 'town', x: 1, y: 1 })
    expect(visit(g)!.out).toBeUndefined()
    expect(rs.find((r) => r.action === 'colony.back')!.outcome.summary).toBe('你被丟出了競技場原點，醒來的時候人在群落的入口。')
    expect(active(g)).toEqual(['deep', 'colony', 'dive'])
    expect(g.state.battle).toBeNull()
  })

  it('同一個存檔同一步：種子一樣、操作一樣，狀態雜湊一樣；存檔過得了 validateState', () => {
    const play = (): { hash: string; copy: GameState } => {
      const g = rig({ sink: 50, seed: 9 })
      goColony(g)
      use(g, 'colony.route:nm_cell')
      crossRoute(g)
      return { hash: stateHash(g.state), copy: JSON.parse(JSON.stringify(g.state)) as GameState }
    }
    const a = play()
    expect(a.hash).toBe(play().hash)
    expect(validateState(a.copy as never)).toEqual([])
    expect(readColony(a.copy)).toMatchObject({ seq: 1, visit: { site: 'col_rel', out: { fixed: 'nm_cell' } } })
  })
})

// ===================================================================================================================
// 五、園門
// ===================================================================================================================

/** 站到 $1（園門）上。 */
const toDoor = (g: G): void => walk(g, [3, 1])

describe('園門（W81）', () => {
  it('標籤「有」開、標籤「深」開、沉溺 65 開；三個都沒有關（原因是還不到時候）', () => {
    const closed = rig({ sink: 50 })
    expect(doorStatus(closed.k, closed.state, 'welcome')).toEqual({ zone: 'welcome', open: false, block: NOT_YET })
    expect(NOT_YET).toBe('門推不開。居民笑著說還不到時候。')
    const has = rig({ sink: 50, tags: { tg_rel: 'has' } })
    expect(doorStatus(has.k, has.state, 'welcome')).toEqual({ zone: 'welcome', open: true, block: null })
    const deep = rig({ sink: 50, tags: { tg_rel: 'deep' } })
    expect(doorStatus(deep.k, deep.state, 'welcome').open).toBe(true)
    const latent = rig({ sink: 50, tags: { tg_rel: 'latent' } })
    expect(doorStatus(latent.k, latent.state, 'welcome').open).toBe(false)
    const sink = rig({ sink: 65 })
    expect(doorStatus(sink.k, sink.state, 'welcome').open).toBe(true)
    setSink(sink, 'pc', 64)
    expect(doorStatus(sink.k, sink.state, 'welcome')).toMatchObject({ open: false, block: NOT_YET })
  })

  it('標籤要是「那一軸」的：別軸的標籤不開（湯屋街的門要感官軸的標籤）', () => {
    const g = rig({ sink: 50, tags: { tg_rel: 'has', tg_body: 'deep' } })
    expect(doorStatus(g.k, g.state, 'welcome').open).toBe(true)
    expect(doorStatus(g.k, g.state, 'bath').open).toBe(false)
    const h = rig({ sink: 50, tags: { tg_sense: 'has' } })
    expect(doorStatus(h.k, h.state, 'bath').open).toBe(true)
    expect(doorStatus(h.k, h.state, 'welcome').open).toBe(false)
  })

  it('沒有人註冊 tendency_tag：標籤不算、沉溺 65 照開', () => {
    const g = rig({ sink: 50, noTendency: true })
    expect(doorStatus(g.k, g.state, 'welcome')).toMatchObject({ open: false, block: NOT_YET })
    const h = rig({ sink: 65, noTendency: true })
    expect(doorStatus(h.k, h.state, 'welcome').open).toBe(true)
  })

  it('標本室的門 M6 一律不開（open_zones 沒有它）：標籤深、沉溺 100 都一樣；規則表把它加進去才開', () => {
    const g = rig({ sink: 100, tags: { tg_body: 'deep' } })
    expect(doorStatus(g.k, g.state, 'specimen')).toEqual({ zone: 'specimen', open: false, block: NOT_YET })
    expect(doorStatus(g.k, g.state, 'parade').open).toBe(false)
    const h = rig({ sink: 100, tags: { tg_body: 'deep' }, content: { colony_rule: [{ id: 'default', open_zones: ['welcome', 'bath', 'specimen'] }] } })
    expect(doorStatus(h.k, h.state, 'specimen').open).toBe(true)
    // 標本館的門在地圖上的樣子：站上去列灰掉的「推門」
    goColony(g, 'body')
    toDoor(g)
    expect(usesHere(g).filter((u) => u.id.startsWith('colony.door'))).toEqual([{ id: 'colony.door:specimen', name: '推門', block: NOT_YET }])
  })

  it('篩選：某一個園區的流竄 AI 全被篩掉 → 兩扇門都關（原因「這扇門今天不開。」）；只篩掉一位、同軸還有別位就照開', () => {
    const base = { sink: 100, tags: { tg_rel: 'has', tg_sense: 'has' } }
    const ok = rig(base)
    expect(doorStatus(ok.k, ok.state, 'welcome').open).toBe(true)
    expect(doorStatus(ok.k, ok.state, 'bath').open).toBe(true)
    // 感官軸只有一位（ai:sense）：關掉牠，湯屋沒有人 → 兩扇門都關
    const noBath = rig({ ...base, off: ['ai:sense'] })
    expect(doorStatus(noBath.k, noBath.state, 'welcome')).toEqual({ zone: 'welcome', open: false, block: CLOSED_TODAY })
    expect(doorStatus(noBath.k, noBath.state, 'bath')).toEqual({ zone: 'bath', open: false, block: CLOSED_TODAY })
    expect(CLOSED_TODAY).toBe('這扇門今天不開。')
    // 關係軸有兩位：關掉一位（filter）還有一位；兩位的篩選都關（含 tag 那一位）才沒有
    const one = rig({ ...base, off: ['ai:rel'] })
    expect(doorStatus(one.k, one.state, 'welcome').open).toBe(true)
    const tagOff = rig({ ...base, off: ['ai:rel', 'tg_rel2'] })
    expect(doorStatus(tagOff.k, tagOff.state, 'welcome')).toMatchObject({ open: false, block: CLOSED_TODAY })
    const filterOff = rig({ ...base, off: ['ai:rel', 'ai:rel2'] })
    expect(doorStatus(filterOff.k, filterOff.state, 'bath')).toMatchObject({ open: false, block: CLOSED_TODAY })
    // 篩選的原因排在「還不到時候」前面：沒有標籤、沉溺不夠、又被篩掉，說的是「今天不開」
    const both = rig({ sink: 50, off: ['ai:sense'] })
    expect(doorStatus(both.k, both.state, 'welcome').block).toBe(CLOSED_TODAY)
    // 沒有流竄 AI 的內容（沒有 rogue_ai 的資料）：沒有人可以篩，也當作沒有人住
    const none = rig({ ...base, content: { rogue_ai: [] } })
    expect(doorStatus(none.k, none.state, 'welcome').open).toBe(true)
  })

  it('沒有裝 evergleam：門開的條件成立時仍只有灰掉的「推門」、原因「這扇門後面還沒有路。」；按下去丟 ActionBlocked', () => {
    const g = rig({ sink: 50, tags: { tg_rel: 'has' } })
    goColony(g)
    toDoor(g)
    expect(usesHere(g).filter((u) => u.id.startsWith('colony.door'))).toEqual([{ id: 'colony.door:welcome', name: '推門', block: '這扇門後面還沒有路。' }])
    expect(NO_ROAD).toBe('這扇門後面還沒有路。')
    expect(() => use(g, 'colony.door:welcome')).toThrow('這扇門後面還沒有路。')
    const v = colonyView(g.k, g.state)!
    expect(v.doors).toEqual([{ cell: '$1', zone: 'welcome', zoneName: '歡迎回來廳', sheet: 'town', at: [3, 1], open: true, note: '這扇門後面還沒有路。' }])
  })

  it('門關著：灰掉的「推門」、原因是還不到時候；按下去丟 ActionBlocked', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    toDoor(g)
    expect(usesHere(g).filter((u) => u.id.startsWith('colony.door'))).toEqual([{ id: 'colony.door:welcome', name: '推門', block: NOT_YET }])
    expect(() => use(g, 'colony.door:welcome')).toThrow(NOT_YET)
    expect(() => use(g, 'colony.door:nope')).toThrow('這裡沒有「colony.door:nope」可以做。')
    expect(() => use(g, 'colony.nope')).toThrow('這裡沒有「colony.nope」可以做。')
  })

  it('有裝 evergleam 而且門開：這一格由 evergleam 列「走進去」，colony 不列；門關著照樣列灰掉的「推門」', () => {
    const open = rig({ sink: 50, tags: { tg_rel: 'has' }, evergleam: true })
    goColony(open)
    toDoor(open)
    expect(useIds(open).filter((id) => id.startsWith('colony.door'))).toEqual([])
    expect(colonyView(open.k, open.state)!.doors[0]).toMatchObject({ open: true, note: null })
    const closed = rig({ sink: 50, evergleam: true })
    goColony(closed)
    toDoor(closed)
    expect(usesHere(closed).filter((u) => u.id.startsWith('colony.door'))).toEqual([{ id: 'colony.door:welcome', name: '推門', block: NOT_YET }])
    expect(() => use(open, 'colony.door:welcome')).toThrow('要用「走進去」。')
  })

  it('園門只在群落的地圖上列（不是在網內的一趟裡、不是別的地圖）', () => {
    const g = rig({ sink: 50, tags: { tg_rel: 'has' } })
    goColony(g)
    use(g, 'colony.route:nm_cell')
    expect(useIds(g).filter((id) => id.startsWith('colony.'))).toEqual([])
  })
})

// ===================================================================================================================
// 六、居民的門
// ===================================================================================================================

describe('居民的門（W82）', () => {
  it('標記 rogue_door 讀得到：colonyView 列位置與牠的名字；替身（quest）回答的「敲門」出現在那一格，colony 自己不在那一格列任何項目', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    walk(g, [5, 1])
    expect(usesHere(g)).toEqual([{ id: 'quest.knock:rg_rel', name: '敲門', block: null }])
    expect(g.state.battle).toBeNull()
    const v = colonyView(g.k, g.state)!
    expect(v.residents).toEqual([{ cell: '$2', rogue: 'rg_rel', name: '毛線披肩的人影', sheet: 'town', at: [5, 1] }])
    // 感官的群落沒有寫 residents 清單：照標記導出
    const h = rig({ sink: 50 })
    goColony(h, 'sense')
    expect(colonyView(h.k, h.state)!.residents).toEqual([{ cell: '$2', rogue: 'rg_sense', name: '斗篷的影', sheet: 'street', at: [5, 1] }])
  })

  it('居民不戰鬥：站到居民的門上、整條走廊走完都不開戰；入口之外沒有「回到海流」', () => {
    const g = rig({ sink: 50 })
    goColony(g)
    for (const x of [3, 5, 7]) walk(g, [x, 1])
    expect(g.state.battle).toBeNull()
    expect(active(g)).not.toContain('battle')
  })
})

// ===================================================================================================================
// 七、給畫面的
// ===================================================================================================================

describe('colonyView', () => {
  it('不在群落裡是 null；在群落裡有名字、軸、入口、門、居民、路、回海流', () => {
    const g = rig({ sink: 50, tags: { tg_rel: 'has' }, evergleam: true })
    expect(colonyView(g.k, g.state)).toBeNull()
    goColony(g)
    const before = stateHash(g.state)
    expect(colonyView(g.k, g.state)).toEqual({
      site: 'col_rel', name: '門町', axis: 'relation', axisName: '關係', entrance: { cell: 'E1', sheet: 'town', at: [1, 1] },
      doors: [{ cell: '$1', zone: 'welcome', zoneName: '歡迎回來廳', sheet: 'town', at: [3, 1], open: true, note: null }],
      residents: [{ cell: '$2', rogue: 'rg_rel', name: '毛線披肩的人影', sheet: 'town', at: [5, 1] }],
      routes: [{ id: 'nm_cell', name: '單格原點', block: null }, { id: 'nm_fight', name: '競技場原點', block: null }, { id: 'nm_locked', name: '上鎖的原點', block: '還沒有發生過需要的那件事' }],
      out: false, leave: { block: null },
    })
    expect(stateHash(g.state)).toBe(before)
    use(g, 'colony.route:nm_cell')
    expect(colonyView(g.k, g.state)).toMatchObject({ out: true, leave: { block: '現在不在群落裡（人在網內的一趟裡）。' } })
  })
})

// ===================================================================================================================
// 八、資料格式（載入時 ready 查）：dive 的 net_site 認得多的欄位；沒有裝 colony 照樣載得進來
// ===================================================================================================================

describe('net_site 的 colony 欄位', () => {
  const site = (o: Rec, id = 'col_bad'): Rec => ({ id, name: '壞的群落', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: colony('look', '壞的群落', 'map_bad', o) })
  const bad = (colonyOver: Rec, content: Rec = {}) => () => rig({ inDeep: false, content: { net_site: [site(colonyOver)], ...content } })
  const withMap = (s: SheetDef, kind = 'subnet'): Rec => ({ special_map: [{ id: 'map_bad', kind, size: [9, 3], sheets: [s] }] })
  const okSheet = (extra: Record<string, Rec> = {}): SheetDef => sheet('a', '甲', COLONY_LAYOUT, extra)

  it('dive 沒改：net_site 多一個 colony 欄位照樣收（沒有裝 colony 也載得進來；dive 的格式檢查不擋）', () => {
    const g = makeGame({ seed: 1, features: [diveFeature, ROGUE_STUB], content: [{ id: 'only_dive', content: { net_site: [COL_REL] } } as unknown as ContentPack] }).game
    expect(g.k.content.get('net_site', 'col_rel')).toMatchObject({ colony: { axis: 'relation' } })
    // 有裝 colony、地圖查不到
    expect(() => makeGame({ seed: 1, features: [diveFeature, colonyFeature], content: [{ id: 'x', content: { net_site: [COL_REL], special_map: [] } } as unknown as ContentPack] })).toThrow('colony.map map_rel 查不到（special_map）')
  })

  it('沒有 colony 的 net_site（一般的潛網點）不受影響', () => {
    const g = rig({ inDeep: false, content: { net_site: [{ id: 'site_plain', name: '一般的潛網點', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 } }] } })
    expect(g.k.content.get('net_site', 'site_plain')).toBeDefined()
  })

  it('格式：axis、name、map、doors、residents、多的欄位', () => {
    expect(bad({ axis: 'nope' })).toThrow(ContentError)
    expect(bad({ axis: 'nope' })).toThrow('net_site/col_bad：colony.axis 要是 relation、sense、body、look 其中一個')
    expect(bad({ name: '' })).toThrow('colony.name 要是群落的名字')
    expect(bad({ map: undefined })).toThrow('colony.map 要是地圖的 id（special_map）')
    expect(bad({ doors: [{ cell: '$1', zone: 'attic' }] })).toThrow('colony.doors[0] 要是 { cell: 標記的 id, zone: welcome 或 bath 或 specimen 或 parade }')
    expect(bad({ doors: 'x' })).toThrow('colony.doors 要是 { cell, zone } 的陣列')
    expect(bad({ residents: [{ cell: '$1' }] })).toThrow('colony.residents[0] 要是 { cell: 標記的 id, rogue: 流竄 AI 的 id }')
    expect(bad({ extra: 1 })).toThrow('colony.extra 不是這個欄位（axis、name、map、doors、residents）')
    expect(() => rig({ inDeep: false, content: { net_site: [{ ...site({}), colony: 5 }] } })).toThrow('colony 要是 { axis, name, map, doors?, residents? }')
  })

  it('地圖：要是網內的地圖種類、第一張圖要有入口 E', () => {
    expect(bad({}, withMap(okSheet(), 'block'))).toThrow('net_site/col_bad：地圖 map_bad 的 kind 要是網內的地圖')
    const noE = { ...sheet('a', '甲', ['#####', '#.$.#', '#####']), links: [{ to: 'b', at: [[1, 1]] }] } as SheetDef
    const twoSheets = { special_map: [{ id: 'map_bad', kind: 'subnet', size: [9, 3], sheets: [noE, sheet('b', '乙', COLONY_LAYOUT)] }] }
    expect(bad({}, twoSheets)).toThrow('net_site/col_bad：地圖 map_bad 的第一張圖要有入口（E）')
    expect(bad({}, withMap(okSheet()))).not.toThrow()
  })

  it('標記：colony_door 要是園區、rogue_door 要是文字；doors 與 residents 的清單和標記要對得起來（兩邊都查）', () => {
    expect(bad({}, withMap(okSheet({ $1: { colony_door: 'attic' } })))).toThrow('的標記 $1 的 colony_door 要是園區')
    expect(bad({}, withMap(okSheet({ $1: { rogue_door: 7 } })))).toThrow(/rogue_door 要是流竄 AI 的 id/)
    expect(bad({ axis: 'relation', doors: [{ cell: '$9', zone: 'welcome' }] }, withMap(okSheet()))).toThrow('doors 的標記 $9 在地圖 map_bad 上找不到')
    expect(bad({ axis: 'relation', doors: [{ cell: '$1', zone: 'welcome' }] }, withMap(okSheet({ $1: { colony_door: 'bath' } })))).toThrow('doors 的標記 $1 的 colony_door 不是 welcome')
    expect(bad({ axis: 'relation', doors: [{ cell: '$1', zone: 'bath' }] }, withMap(okSheet({ $1: { colony_door: 'bath' } })))).toThrow('doors 的園區 bath 屬於 sense 軸，不是這個群落的 relation 軸')
    expect(bad({ axis: 'relation', doors: [] }, withMap(okSheet({ $1: { colony_door: 'welcome' } })))).toThrow('標記 $1 有 colony_door，卻不在 colony.doors 裡')
    expect(bad({ residents: [{ cell: '$2', rogue: 'rg_rel' }] }, withMap(okSheet({ $2: { rogue_door: 'rg_sense' } })))).toThrow('residents 的標記 $2 的 rogue_door 不是 rg_rel')
    expect(bad({ residents: [{ cell: '$2', rogue: 'rg_nope' }] }, withMap(okSheet({ $2: { rogue_door: 'rg_nope' } })))).toThrow('residents 的流竄 AI rg_nope 查不到（rogue_ai）')
    expect(bad({ residents: [] }, withMap(okSheet({ $2: { rogue_door: 'rg_rel' } })))).toThrow('標記 $2 有 rogue_door，卻不在 colony.residents 裡')
  })

  it('同一軸兩個群落：載入時擋下（深海分不出要走哪一個）', () => {
    const dup = { ...COL_REL, id: 'col_rel_b', name: '另一個門町' }
    expect(() => rig({ inDeep: false, content: { net_site: [dup] } })).toThrow('relation 這一軸有 2 個群落（col_rel、col_rel_b）')
  })

  it('placeProblems 認得群落（colony.map）：at { net: 群落 } 查得到、樓層對得上；查不到的 id 一句話', () => {
    const g = rig({ inDeep: false })
    expect(placeProblems(g.k.content, { where: 'net', net: 'col_rel' } as never)).toEqual([])
    expect(placeProblems(g.k.content, { where: 'net', net: 'col_rel', floor: 'town' } as never)).toEqual([])
    expect(placeProblems(g.k.content, { where: 'net', net: 'col_nope' } as never).join('')).toContain('查不到內海的固定區 col_nope')
  })
})

// 0ct（SPEC-0cl-sea 決定 9）：群落的第三種寫法 colony.deep（無燈海）：不屬於任何一軸、不畫園門、住著中間人；從深海三選一的「往更深處」走進來
const MAP_ABYSS = { id: 'map_abyss', kind: 'subnet', size: [9, 3], sheets: [sheet('black', '無燈海', COLONY_LAYOUT, { $2: { rogue_door: 'rg_rel' } })] }
const COL_ABYSS = { id: 'col_abyss', name: '無燈海', kind: 'netrun', need: 'any', setup: { region: 'fx_sub', grade: 1 }, colony: { deep: true, name: '無燈海', map: 'map_abyss', residents: [{ cell: '$2', rogue: 'rg_rel' }] } }
const ABYSS = { special_map: [MAP_ABYSS], net_site: [COL_ABYSS] }
const goAbyss = (g: G) => g.launch('colony', { deep: true, back: 'deep' }, ORIGIN)

describe('無燈海（colony.deep；0ct）', () => {
  it('主角沉溺到 deep_sink（預設 100）才去得了、同伴不看（v0.1.7 決定 8）；不到的一句話；沒有無燈海一句話', () => {
    const g = rig({ sink: 100, content: ABYSS })
    setSink(g, 'c1', 0)
    setSink(g, g.state.pc!, 99)
    expect(deepEnterBlock(g.k, g.state)).toBe('沉溺要到 100：你還不夠。')
    expect(() => goAbyss(g)).toThrow('沉溺要到 100：你還不夠。')
    setSink(g, g.state.pc!, 100)
    expect(deepEnterBlock(g.k, g.state)).toBeNull()
    const h = rig({ sink: 100 })
    expect(deepEnterBlock(h.k, h.state)).toBe('海流再往下沒有路了。')
    expect(() => h.launch('colony', { deep: true }, ORIGIN)).toThrow("setup.back 要是 'deep'")
    // 規則表蓋成 80
    const x = rig({ sink: 80, content: { ...ABYSS, colony_rule: [{ id: 'default', deep_sink: 80 }] } })
    expect(deepEnterBlock(x.k, x.state)).toBeNull()
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', deep_sink: 101 }] } })).toThrow('deep_sink 要是 0～100 的整數')
  })

  it('走進去：觸發點 colony 的 where 是 { site, deep: true }（事件的 where.site 分地點）；visit 記 deep、不記 axis；colonyView 有 deep；回去 activity.end 的 result 帶 deep', () => {
    const log: Heard[] = []
    const g = rig({ sink: 100, content: ABYSS, log })
    const rs = goAbyss(g)
    expect(actions(rs)).toEqual(['colony.enter'])
    expect(rs[0]!.triggers).toEqual([{ point: 'colony', where: { site: 'col_abyss', deep: true } }])
    expect(rs[0]!.outcome.summary).toContain('這裡是無燈海')
    expect(visit(g)).toMatchObject({ site: 'col_abyss', deep: true })
    expect(visit(g)!.axis).toBeUndefined()
    const v = colonyView(g.k, g.state)!
    expect(v).toMatchObject({ site: 'col_abyss', name: '無燈海', axis: null, axisName: '', deep: true })
    expect(v.doors).toEqual([])
    // 居民的門（中間人）照樣列敲門
    walk(g, [5, 1])
    expect(useIds(g)).toContain('quest.knock:rg_rel')
    walk(g, [1, 1])
    use(g, 'colony.leave')
    expect(log.filter((h) => h.kind === 'colony').map((h) => h.result)).toEqual([{ axis: null, site: 'col_abyss', back: 'deep', deep: true }])
  })

  it('載入時：無燈海最多一筆、不寫 axis 與 doors、地圖上不畫園門', () => {
    const dup = { ...COL_ABYSS, id: 'col_abyss_b' }
    expect(() => rig({ inDeep: false, content: { special_map: [MAP_ABYSS], net_site: [COL_ABYSS, dup] } })).toThrow('無燈海（colony.deep）有 2 個（col_abyss、col_abyss_b）')
    expect(() => rig({ inDeep: false, content: { special_map: [MAP_ABYSS], net_site: [{ ...COL_ABYSS, colony: { ...COL_ABYSS.colony, axis: 'relation' } }] } })).toThrow('無燈海（colony.deep）不寫 axis')
    const withDoor = { ...MAP_ABYSS, sheets: [sheet('black', '無燈海', COLONY_LAYOUT, { $1: { colony_door: 'welcome' }, $2: { rogue_door: 'rg_rel' } })] }
    expect(() => rig({ inDeep: false, content: { special_map: [withDoor], net_site: [COL_ABYSS] } })).toThrow('無燈海的地圖不能畫園門')
  })
})

describe('colony_rule（規則表）', () => {
  it('格式：數字 0～100、open_zones 是不重複的園區；壞的欄位載入時擋下', () => {
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', enter_sink: 101 }] } })).toThrow('enter_sink 要是 0～100 的整數')
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', door_sink: 1.5 }] } })).toThrow('door_sink 要是 0～100 的整數')
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', open_zones: ['welcome', 'welcome'] }] } })).toThrow('open_zones 要是園區的陣列、不重複')
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', open_zones: ['attic'] }] } })).toThrow('open_zones 要是園區的陣列')
    expect(() => rig({ inDeep: false, content: { colony_rule: [{ id: 'default', extra: 1 }] } })).toThrow('沒有 extra 這個欄位')
  })

  it('門檻蓋掉：door_sink 40 時沉溺 40 就開；open_zones 空的時候每一扇門都關、原因是還不到時候', () => {
    const g = rig({ sink: 40, content: { colony_rule: [{ id: 'default', door_sink: 40 }] } })
    expect(doorStatus(g.k, g.state, 'welcome').open).toBe(true)
    const h = rig({ sink: 100, tags: { tg_rel: 'has' }, content: { colony_rule: [{ id: 'default', open_zones: [] }] } })
    expect(doorStatus(h.k, h.state, 'welcome')).toMatchObject({ open: false, block: NOT_YET })
  })
})

describe('拿掉別的功能', () => {
  it('拿掉 deep、dive（沒有潛入也沒有深海）：活動 colony 自己開得起來；拿掉 colony：net_site 的 colony 欄位只是欄位，沒有活動 colony', () => {
    const g = rig({ sink: 50, inDeep: false })
    goColony(g)
    expect(active(g)).toEqual(['colony'])
    const none = makeGame({ seed: 1, features: [diveFeature, ROGUE_STUB], content: [{ id: 'only_dive', content: { net_site: [COL_REL] } } as unknown as ContentPack] }).game
    expect(none.k.activity.get('colony')).toBeUndefined()
    expect(() => none.launch('colony', { axis: 'relation', back: 'deep' })).toThrow('沒有「colony」這種活動')
  })
})
