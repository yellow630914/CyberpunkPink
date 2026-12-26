// L6 功能 colony 的資料：名字、狀態 state.ext.colony 的形狀、規則表 colony_rule 的預設與格式檢查、net_site 多讀的 colony 欄位的格式檢查、讀狀態的函式。
// 規格：CYBERSPACE 8.6 節「生成的海域與群落」、8.9 節「怎麼進去」與「M6 的範圍」；NPCS 8.3 節；dev/adr/0021 第十節、W80～W82、W97、W111；dev/work/M6-colony.md。
//
// 這個功能不 import 別的功能：dive 的 net_site 只讀格式（多讀欄位 colony）；deep 只經由活動名字 colony 與 launch；netrun 只經由活動名字與 setup 的格式；
// 傾向只問條件 tendency_tag 與內容種類 tendency_tag；流竄 AI 只讀內容種類 rogue_ai；永晝園只問有沒有人定義 evergleam 的內容種類。
//
// 狀態 state.ext.colony（只經由報告裡的 ext 變更寫）：
//   seq    開過幾次（visit 的 id 用它編）
//   visit  這一次在群落裡（活動 colony 進行中＝有它）：形狀見 Visit
//   沒有 visit 也沒有 seq 的時候整個鍵是 null。

import type { Change, ContentEntry, GameState, GridPos, Kernel, Origin } from '../../core'
import { clone, isRecord, isSafeInt } from '../../core'

export const OWNER = 'colony'
export const EXT = 'colony'
/** 群落的活動（order 53：深海 52 之後、暗礁的通路 55 之前）。 */
export const ACTIVITY = 'colony'
export const ACT_DEEP = 'deep'
export const ACT_DIVE = 'dive'
export const ACT_NETRUN = 'netrun'
export const SITE_KIND = 'net_site'
export const MAP_KIND = 'special_map'
export const NET_MAP_KIND = 'net_map'
export const RULE_KIND = 'colony_rule'
export const ROGUE_KIND = 'rogue_ai'
export const TAG_KIND = 'tendency_tag'
/** 觸發點（範圍 rogue_ai）。 */
export const TRIGGER = 'colony'
/** 永晝園那邊定義的內容種類（有人定義＝有裝 evergleam；只問名字）。 */
export const EVERGLEAM_KINDS: readonly string[] = ['evergleam_rule', 'evergleam_zone']

export const ACTIONS = {
  enter: 'colony.enter', leave: 'colony.leave', go: 'colony.go', back: 'colony.back',
  rest: 'colony.rest', talk: 'colony.talk', stall: 'colony.stall', dive: 'colony.dive', unplug: 'colony.unplug',
} as const
/** 站在格子上能做的事的 id（渡口的：rest 睡一覺、talk:<流竄 AI> 搭話、stall 看看攤子、dive 潛入深海、unplug 拔線）。 */
export const USES = {
  leave: 'colony.leave', route: 'colony.route', door: 'colony.door', rest: 'colony.rest', talk: 'colony.talk', stall: 'colony.stall', dive: 'colony.dive', unplug: 'colony.unplug',
} as const

/** 渡口（牆邊的群落）用到的別的功能的名字：事件的內容種類（攤子問有沒有事件回應）、規則表的區（拔線的數字）、觸發點。深海的活動是 ACT_DEEP。 */
export const EVENT_KIND = 'event'
export const REGION_KIND = 'net_region'
/** 渡口的觸發點（範圍 rogue_ai）：搭話、看攤子。進渡口發的是 colony。 */
export const TRIGGER_AI = 'colony_ai'
export const TRIGGER_STALL = 'colony_stall'
/** 渡口的標記慣例（標記多一個欄位，寫 true）：流竄 AI 站的格子、長休格、攤子。 */
export const MARK_SPOT = 'rogue_spot'
export const MARK_REST = 'colony_rest'
export const MARK_STALL = 'colony_stall'

/**
 * 五位中間人（NPCS 8.2 節：陛下、@all_eyes、還沒好、Ａ子、夜后；沉溺 100 以後才發委託）：渡口抽流竄 AI 時排除。
 * rogue_ai 的內容格式（lure）沒有「是中間人」這個欄位，所以認自稱（name）或 id（DATA 1.1 節：流竄 AI 的 id 是 npc_ 加產品名）。
 */
export const MIDDLEMEN_NAMES: readonly string[] = ['陛下', '@all_eyes', '還沒好', 'Ａ子', '夜后']
// rogue_ai 的 id 是 ai_<產品>、殼角色是 npc_<產品>：兩種都認（總指揮 2026-12-06，AUDIT-legacy-ids：原本只寫 npc_，比對 rogue_ai 時一個都比不中，只靠名字撐住）
export const MIDDLEMEN_IDS: readonly string[] = ['npc_sovereign', 'npc_lens', 'npc_morph', 'npc_persona', 'npc_endless', 'ai_sovereign', 'ai_lens', 'ai_morph', 'ai_persona', 'ai_endless']

/** 活動 colony 進行中放行的 doing 前綴：自己的報告與開始、走格子、網內的一趟（固定子網、園門後的永晝園）、戰鬥、事件、戰敗、場景、自由行動；quest 敲居民的門也在這裡。 */
export const COLONY_ALLOW: readonly string[] = [
  'commit:colony.', 'colony.start', 'grid.', 'commit:grid.', 'netrun.start', 'commit:netrun.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry',
  'event.start', 'commit:event.', 'scene.start', 'commit:scene.', 'commit:defeat.', 'commit:gear.', 'commit:drug.', 'commit:medical.', 'chain:free_action',
  'quest.start', 'commit:quest.',
]

export const NOT_YET = '門推不開。居民笑著說還不到時候。'
export const CLOSED_TODAY = '這扇門今天不開。'
export const NO_ROAD = '這扇門後面還沒有路。'
export const BUSY = '正在戰鬥，先把這一場打完。'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && isSafeInt(v)

// ---- 軸與園區 ----

/** 四個軸。流竄 AI 與傾向標籤寫 costume、深海與群落寫 look：兩邊對得上的就是同一軸（deep 同一個做法）。 */
export const AXES = ['relation', 'sense', 'body', 'look'] as const
export type Axis = (typeof AXES)[number]
const AXIS_ALIAS: Record<string, Axis> = { relation: 'relation', sense: 'sense', body: 'body', look: 'look', costume: 'look' }
export const axisOf = (v: unknown): Axis | null => (typeof v === 'string' && Object.hasOwn(AXIS_ALIAS, v) ? AXIS_ALIAS[v]! : null)
export const AXIS_NAME: Record<Axis, string> = { relation: '關係', sense: '感官', body: '身體', look: '扮相' }

/** 園區（永晝園的四個）：一軸一個。M6 只開 open_zones 裡的。 */
export const ZONES = ['welcome', 'bath', 'specimen', 'parade'] as const
export type Zone = (typeof ZONES)[number]
export const isZone = (v: unknown): v is Zone => (ZONES as readonly unknown[]).includes(v)
export const ZONE_AXIS: Record<Zone, Axis> = { welcome: 'relation', bath: 'sense', specimen: 'body', parade: 'look' }
export const ZONE_NAME: Record<Zone, string> = { welcome: '歡迎回來廳', bath: '湯屋', specimen: '標本室', parade: '遊行大道' }

// ---- 規則表 ----

export interface ColonyRules {
  /** 走進群落：隊上每個人的沉溺要到這個數字（W80） */
  enter_sink: number
  /** 園門：沒有標籤的人，沉溺到這個數字也開（W81；EVENTS 4.8 的 65） */
  door_sink: number
  /** M6 開的園區（其餘的門一律推不開） */
  open_zones: Zone[]
  /** 渡口：每次走進去抽幾位流竄 AI（0～10） */
  wall_ais: number
  /** 渡口的長休格睡一覺花幾分鐘（0～1440） */
  rest_minutes: number
  /** 無燈海（colony.deep）：主角的沉溺要到這個數字才走得進去，隊友不看（SPEC-0cl-sea 決定 9；0ct；v0.1.7 決定 8） */
  deep_sink: number
}

export const DEFAULT_COLONY_RULES: ColonyRules = { enter_sink: 50, door_sink: 65, open_zones: ['welcome', 'bath'], wall_ais: 3, rest_minutes: 480, deep_sink: 100 }

const RULE_FIELDS = ['enter_sink', 'door_sink', 'open_zones', 'wall_ais', 'rest_minutes', 'deep_sink'] as const

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of ['enter_sink', 'door_sink', 'deep_sink'] as const) if (e[key] !== undefined && !(isInt(e[key]) && (e[key] as number) >= 0 && (e[key] as number) <= 100)) p.push(`${key} 要是 0～100 的整數`)
  if (e.wall_ais !== undefined && !(isInt(e.wall_ais) && e.wall_ais >= 0 && e.wall_ais <= 10)) p.push('wall_ais 要是 0～10 的整數')
  if (e.rest_minutes !== undefined && !(isInt(e.rest_minutes) && e.rest_minutes >= 0 && e.rest_minutes <= 1440)) p.push('rest_minutes 要是 0～1440 的整數')
  if (e.open_zones !== undefined && !(Array.isArray(e.open_zones) && e.open_zones.every(isZone) && new Set(e.open_zones).size === e.open_zones.length)) p.push(`open_zones 要是園區的陣列、不重複（${ZONES.join('、')}）`)
  for (const f of Object.keys(e)) if (f !== 'id' && f !== 'name' && f !== 'desc' && !(RULE_FIELDS as readonly string[]).includes(f)) p.push(`沒有 ${f} 這個欄位（${RULE_FIELDS.join('、')}）`)
  return p
}

/** 現在生效的規則：資料 colony_rule/default 蓋在預設上（格式不對的欄位退回預設）。 */
export function colonyRules(k: Pick<Kernel, 'content'>): ColonyRules {
  const out = clone(DEFAULT_COLONY_RULES)
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const key of ['enter_sink', 'door_sink', 'wall_ais', 'rest_minutes', 'deep_sink'] as const) if (e[key] !== undefined && !bad.has(key)) out[key] = e[key] as number
  if (e.open_zones !== undefined && !bad.has('open_zones')) out.open_zones = clone(e.open_zones) as Zone[]
  return out
}

// ---- net_site 多讀的欄位 colony ----

export interface ColonyDoor {
  /** 標記的 id（群落地圖上；要在地圖的某一張圖上找得到、標記有 colony_door） */
  cell: string
  zone: Zone
}
export interface ColonyResident {
  cell: string
  /** 流竄 AI 的 id（標記的 rogue_door） */
  rogue: string
}
export interface ColonyDef {
  /** 四軸的群落寫軸；渡口（wall: true）與無燈海（deep: true）不寫 */
  axis?: Axis
  /** 渡口（牆邊的群落）：整份內容最多一筆；不寫 axis、doors、residents */
  wall?: true
  /** 無燈海（更深的地方，SPEC-0cl-sea 決定 9）：整份內容最多一筆；不寫 axis、doors；residents 寫中間人的門。從深海三選一的「往更深處」走進來（主角沉溺到 colony_rule.deep_sink） */
  deep?: true
  name: string
  /** 群落的地圖（special_map 的 id；M6-sites-core 的 placeProblems 讀 colony.map） */
  map: string
  doors?: ColonyDoor[]
  residents?: ColonyResident[]
}

export interface ColonySite extends ContentEntry {
  name: string
  colony: ColonyDef
}

const COLONY_FIELDS = ['axis', 'name', 'map', 'doors', 'residents'] as const
/** 渡口（wall: true）的欄位。 */
const WALL_FIELDS = ['wall', 'name', 'map'] as const
/** 無燈海（deep: true）的欄位。 */
const DEEP_FIELDS = ['deep', 'name', 'map', 'residents'] as const

/** net_site 的 colony 欄位的格式（不查別的內容）。 */
export function colonyDefProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['colony 要是 { axis, name, map, doors?, residents? }、渡口的 { wall: true, name, map } 或無燈海的 { deep: true, name, map, residents? }']
  const p: string[] = []
  if (v.wall !== undefined && v.wall !== true) p.push('colony.wall 只能寫 true（渡口）')
  if (v.deep !== undefined && v.deep !== true) p.push('colony.deep 只能寫 true（無燈海）')
  if (v.wall === true && v.deep === true) p.push('colony.wall 與 colony.deep 只能寫一個（渡口或無燈海）')
  if (v.wall === true) {
    for (const key of ['axis', 'doors', 'residents'] as const) if (v[key] !== undefined) p.push(`渡口（colony.wall）不寫 ${key}`)
  } else if (v.deep === true) {
    for (const key of ['axis', 'doors'] as const) if (v[key] !== undefined) p.push(`無燈海（colony.deep）不寫 ${key}`)
  } else if (!(AXES as readonly unknown[]).includes(v.axis)) p.push(`colony.axis 要是 ${AXES.join('、')} 其中一個`)
  if (!isText(v.name)) p.push('colony.name 要是群落的名字')
  if (!isText(v.map)) p.push('colony.map 要是地圖的 id（special_map）')
  if (v.doors !== undefined) {
    if (!Array.isArray(v.doors)) p.push('colony.doors 要是 { cell, zone } 的陣列')
    else v.doors.forEach((d, i) => {
      if (!isRecord(d) || !isText(d.cell) || !isZone(d.zone)) p.push(`colony.doors[${i}] 要是 { cell: 標記的 id, zone: ${ZONES.join(' 或 ')} }`)
      else for (const key of Object.keys(d)) if (key !== 'cell' && key !== 'zone') p.push(`colony.doors[${i}].${key} 不是這個欄位（cell、zone）`)
    })
  }
  if (v.residents !== undefined) {
    if (!Array.isArray(v.residents)) p.push('colony.residents 要是 { cell, rogue } 的陣列')
    else v.residents.forEach((d, i) => {
      if (!isRecord(d) || !isText(d.cell) || !isText(d.rogue)) p.push(`colony.residents[${i}] 要是 { cell: 標記的 id, rogue: 流竄 AI 的 id }`)
      else for (const key of Object.keys(d)) if (key !== 'cell' && key !== 'rogue') p.push(`colony.residents[${i}].${key} 不是這個欄位（cell、rogue）`)
    })
  }
  const fields: readonly string[] = v.wall === true ? WALL_FIELDS : v.deep === true ? DEEP_FIELDS : COLONY_FIELDS
  for (const key of Object.keys(v)) {
    if (key === 'wall' && v.wall !== true) continue
    if (key === 'deep' && v.deep !== true) continue
    if (key === 'deep' && v.wall === true) continue
    if (v.wall === true && ['axis', 'doors', 'residents'].includes(key)) continue
    if (v.deep === true && ['axis', 'doors'].includes(key)) continue
    if (!fields.includes(key)) p.push(`colony.${key} 不是這個欄位（${fields.join('、')}）`)
  }
  return p
}

/** 每一個有 colony 的 net_site（照 id 排）；沒有 net_site 這個內容種類是空的。格式不對的略過（ready 擋它）。 */
export function colonySites(k: Pick<Kernel, 'content'>): ColonySite[] {
  if (!k.content.hasKind(SITE_KIND)) return []
  return k.content.list<ContentEntry & { name?: unknown; colony?: unknown }>(SITE_KIND)
    .filter((s) => s.colony !== undefined && colonyDefProblems(s.colony).length === 0 && isText(s.name))
    .map((s) => s as unknown as ColonySite)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** 這一軸的群落（同一軸有兩個時取 id 排前面的；ready 擋了重複）。 */
export const colonyOfAxis = (k: Pick<Kernel, 'content'>, axis: Axis): ColonySite | null => colonySites(k).find((s) => s.colony.axis === axis) ?? null

export const colonyById = (k: Pick<Kernel, 'content'>, id: string): ColonySite | null => colonySites(k).find((s) => s.id === id) ?? null

// ---- 狀態 ----

export interface Visit {
  id: string
  /** net_site 的 id（群落） */
  site: string
  /** 四軸的群落有；渡口沒有（用 wall） */
  axis?: Axis
  /** 渡口（牆邊的群落） */
  wall?: true
  /** 無燈海（更深的地方） */
  deep?: true
  /** 渡口：這一次停留抽到的流竄 AI（rogue_ai 的 id；照 rogue_spot 標記的順序放；離開再進才重抽） */
  ais?: string[]
  /** 渡口：這一次已經睡過了 */
  slept?: true
  /** 渡口：這一次拔線失敗過了，不能再拔（只能潛入深海） */
  unplugFailed?: true
  /** 地圖實例的 id */
  map: string
  /** 走進群落之前站的位置（回海流時放回去；那份實例還在才放） */
  from?: GridPos
  /** 回海流之後交回給誰：發起的人原樣的 origin（activity.end 原樣帶回） */
  origin: Origin
  since: number
  /** 剛按了「前往」、固定子網還沒開起來：只在同一次提交裡存在（netrun.enter 的 report.before 看到它就轉成 out） */
  go?: { fixed: string }
  /** 人在網內的一趟裡：站在群落的哪一格走出去的（走完、退出、戰敗之後放回這一格）、是哪個固定子網 */
  out?: { at: GridPos; fixed?: string }
}

export interface ColonyState {
  seq: number
  visit?: Visit
}

const isPos = (v: unknown): v is GridPos => isRecord(v) && isText(v.map) && isText(v.sheet) && isSafeInt(v.x) && isSafeInt(v.y) && v.x >= 0 && v.y >= 0

/** 讀 state.ext.colony：壞的欄位當沒有。回傳的是複製品。 */
export function readColony(state: Pick<GameState, 'ext'>): ColonyState {
  const raw = state.ext[EXT]
  const out: ColonyState = { seq: 0 }
  if (!isRecord(raw)) return out
  if (isInt(raw.seq) && raw.seq >= 0) out.seq = raw.seq
  const v = raw.visit
  if (isRecord(v) && isText(v.id) && isText(v.site) && isText(v.map) && (axisOf(v.axis) || v.wall === true || v.deep === true) && isRecord(v.origin) && isText(v.origin.by)) {
    const o = v.origin
    out.visit = {
      id: v.id, site: v.site, map: v.map, since: isSafeInt(v.since) && v.since >= 0 ? v.since : 0,
      ...(axisOf(v.axis) ? { axis: axisOf(v.axis)! } : {}),
      ...(v.wall === true ? { wall: true as const } : {}),
      ...(v.deep === true && v.wall !== true ? { deep: true as const } : {}),
      ...(Array.isArray(v.ais) ? { ais: v.ais.filter(isText) } : {}),
      ...(v.slept === true ? { slept: true as const } : {}),
      ...(v.unplugFailed === true ? { unplugFailed: true as const } : {}),
      origin: { by: o.by as string, ...(typeof o.ref === 'string' ? { ref: o.ref } : {}), ...(isRecord(o.ext) ? { ext: clone(o.ext) } : {}) },
      ...(isPos(v.from) ? { from: { map: v.from.map, sheet: v.from.sheet, x: v.from.x, y: v.from.y } } : {}),
      ...(isRecord(v.go) && isText(v.go.fixed) ? { go: { fixed: v.go.fixed } } : {}),
      ...(isRecord(v.out) && isPos(v.out.at) ? { out: { at: { map: v.out.at.map, sheet: v.out.at.sheet, x: v.out.at.x, y: v.out.at.y }, ...(isText(v.out.fixed) ? { fixed: v.out.fixed } : {}) } } : {}),
    }
  }
  return out
}

export const readVisit = (state: Pick<GameState, 'ext'>): Visit | null => readColony(state).visit ?? null

/** 寫狀態的變更；沒有 visit 而且沒開過是清掉（null）。 */
export function colonyChange(c: ColonyState): Change {
  const empty = !c.visit && c.seq === 0
  return { op: 'ext', key: EXT, value: empty ? null : (clone(c) as unknown as Record<string, unknown>) }
}

/** 同一份草稿裡最後寫的 visit（沒有寫過就是現在的）。 */
export function visitAfter(state: GameState, changes: readonly Change[]): ColonyState {
  let last: ColonyState | null = null
  for (const c of changes) if (c.op === 'ext' && c.key === EXT) last = readColony({ ext: { [EXT]: c.value } })
  return last ?? readColony(state)
}

export const nameOfSite = (k: Pick<Kernel, 'content'>, id: string): string => colonyById(k, id)?.colony.name ?? id
export const nameOf = (state: GameState, id: string): string => state.actors[id]?.name ?? id
/** 進群落與渡口的人（照隊伍的順序）：隊上有角色資料、有橋的（ext.bridge 明寫 null 才是沒有橋，和核心的 battleEntryBlock 同一條）；沒有橋的隊友留在艙外，不擲骰、不上場、不加沉溺、不算人數。 */
export const partyIds = (state: GameState): string[] => state.party.filter((id) => !!state.actors[id] && state.actors[id]!.ext.bridge !== null)

/** 一個人的生命上限（角色功能註冊的 max_hp；沒有人註冊時照設計書的公式）。 */
export function maxHpOf(k: Pick<Kernel, 'stats'>, state: GameState, id: string): number {
  return k.stats.hasStat('max_hp') ? k.stats.stat(state, id, 'max_hp') : 20 + k.stats.effectiveAttr(state, id, 'body') * 2
}

/** 渡口（有 colony.wall 的 net_site；最多一筆，ready 擋了多的；多的時候取 id 排前面的）。 */
export const wallColony = (k: Pick<Kernel, 'content'>): ColonySite | null => colonySites(k).find((s) => s.colony.wall === true) ?? null

/** 無燈海（有 colony.deep 的 net_site；最多一筆，ready 擋了多的；多的時候取 id 排前面的）。 */
export const deepColony = (k: Pick<Kernel, 'content'>): ColonySite | null => colonySites(k).find((s) => s.colony.deep === true) ?? null
