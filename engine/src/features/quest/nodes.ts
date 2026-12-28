// L6 功能 quest：任務點的讀法（M6-quest-run；DATA 14.4、14.5；dev/adr/0021 第四節、W22、W23、W29、W35）。
// 把資料裡的一個任務點「編譯」成執行器要的樣子（條件、結果、選項、隊友、標籤），算「這一點現在開不開著」「站的地方對不對」「還缺哪些隊友」。
// 都是純函式，不改狀態。轉換用 convert.ts 那一份（載入檢查與執行器同一套）；編譯的結果照核心與任務點物件快取（內容載入之後不會變）。

import type { ActorId, BattleEntryBlock, BattleEntryOpts, Condition, ContentEntry, Effect, GameState, Kernel } from '../../core'
import { NO_BRIDGE_LACK, battleEntrants, effectCtx, entryWho, gridHere, instanceDef, isFacilityMapKind, isHomeMapKind, isRecord, isStreetMapKind, netBurnLeft, placeMatch, tagsAllowed } from '../../core'
import type { ExtraOutcome, Outcome, TextIf } from './convert'
import { convertExtra, convertOutcome, convertRequires, convertTextIf, outcomeFlags, requiresWhy } from './convert'
import { blockedFlags, nodeBlocked } from './exclusive'
import { deadlineGate, deadlineOf } from './deadline'
import type { Deadline } from './deadline'
import { variantsOf } from './legend'
import type { Variant } from './legend'
import type { ActiveQuest, QuestEntry } from './model'
import { pcIds } from './roles'
import { deckRest, deckTip, weaponTip } from './sources'

export type Raw = Record<string, unknown>

/** 任務點與選項可以接的動作（DATA 14.4）。 */
export const ACTION_KINDS = ['check', 'combat', 'netfight', 'opinion', 'commission'] as const
export type ActionKind = (typeof ACTION_KINDS)[number]

/** 動作要的玩法沒有裝時給玩家看的原因。 */
export const NO_PLAY = '這一步要的玩法沒有裝。'

export interface CompiledOption {
  raw: Raw
  label: string
  requires: Condition[]
  allies: string[]
  tags: string[]
  /** 條件分支的字（0by；接在選項的 text 後面） */
  text_if: TextIf[]
  success?: Outcome
  fail?: Outcome
  alt?: Outcome
  extra: Array<ExtraOutcome & { tags: string[] }>
  /** 接的動作（沒接是 null） */
  action: ActionKind | null
  /** 這個選項寫得出來的旗標（success、fail、alt、extra 的聯集） */
  flags: string[]
}

export interface CompiledNode {
  raw: Raw
  id: string
  title: string
  kind: string
  requires: Condition[]
  allies: string[]
  tags: string[]
  /** 條件分支的字（0by；接在任務點的 text 後面） */
  text_if: TextIf[]
  success?: Outcome
  fail?: Outcome
  alt?: Outcome
  extra: Array<ExtraOutcome & { tags: string[] }>
  options: CompiledOption[]
  /** 這一點寫得出來的旗標（node 的 success、fail、alt、extra 的聯集；choice 看各選項） */
  flags: string[]
  deadline: Deadline | null
  /** 傳奇終幕的版本（M6-legend；kind commission 寫了 variants 才有，否則 null） */
  variants: Variant[] | null
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const textList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/**
 * 流竄 AI 的線（start.kind: rogue）沒寫 at 的任務點（v0.1.7 C7 甲）：街上照舊能做，那位居民的門所在的群落裡也能做。
 * 讀任務點時補上這個寫法（只有 hereMatches 認得；whereOf 查不到種類，日誌與標記照舊當作沒寫在哪）；內容資料不動，載入檢查讀的是原本的。
 */
export const DOOR_PLACE = 'rogue_door'
/** 只在自己的住處做得了（requires.at_home）、沒寫 at 的任務點：站在門口的街上照舊能做，進了家裡也能做（v0.1.8 G9 乙 6）。和 DOOR_PLACE 同一個做法：讀的時候補，只有 hereMatches 認得。 */
export const HOME_PLACE = 'own_home'
/** 要開委託副本的步驟不補：副本的現實面要身體在場，意識在網內開不成，照舊只在街上。 */
const opensCommission = (n: Raw): boolean => n.kind === 'commission' || (Array.isArray(n.options) && n.options.some((o) => isRecord(o) && o.commission !== undefined))
const DOORS_BY_ENTRY = new WeakMap<object, Raw[]>()

/** 一條線的任務點（讀法只有這一份）。 */
export function nodeList(entry: QuestEntry): Raw[] {
  if (!Array.isArray(entry.nodes)) return []
  const start = isRecord(entry.start) ? entry.start : null
  const rogue = start?.kind === 'rogue' && isText(start.rogue) ? start.rogue : null
  // 補過的要是同一個物件（compiledNode 照任務點物件快取）
  let list = DOORS_BY_ENTRY.get(entry.nodes)
  if (!list) {
    DOORS_BY_ENTRY.set(entry.nodes, (list = entry.nodes.filter(isRecord).map((n) => {
      if (n.at !== undefined || opensCommission(n)) return n
      if (rogue !== null) return { ...n, at: { where: DOOR_PLACE, rogue } }
      return isRecord(n.requires) && n.requires.at_home !== undefined ? { ...n, at: { where: HOME_PLACE } } : n
    })))
  }
  return list
}
export const findNode = (entry: QuestEntry, id: string): Raw | undefined => nodeList(entry).find((n) => n.id === id)
/** 這一點的「等」（0jn）：不是按一下就做完，要等別處立起這幾個旗標；沒寫 wait_for 是 null。 */
export function waitForOf(n: Raw): { flags: string[]; text: string } | null {
  const w = n.wait_for
  if (!isRecord(w) || !isText(w.text)) return null
  const flags = textList(w.flags)
  return flags.length > 0 ? { flags, text: w.text } : null
}
export const titleOfNode = (n: Raw): string => (isText(n.title) ? n.title : String(n.id ?? ''))
export const titleOfEntry = (e: ContentEntry & { title?: unknown }): string => (isText(e.title) ? e.title : e.id)

const cache = new WeakMap<Kernel, WeakMap<object, CompiledNode>>()

function outcomeOf(k: Kernel, raw: unknown): Outcome | undefined {
  return raw === undefined ? undefined : convertOutcome(k, raw, { refs: false }).outcome
}

function extrasOf(k: Kernel, raw: unknown): CompiledNode['extra'] {
  if (!Array.isArray(raw)) return []
  return raw.map((e) => ({ ...convertExtra(k, e, { refs: false }).extra, tags: isRecord(e) ? textList(e.tags) : [] }))
}

function unionFlags(parts: Array<Outcome | undefined>, extras: CompiledNode['extra']): string[] {
  const out = new Set<string>()
  for (const o of [...parts, ...extras.map((e) => e.outcome)]) if (o) for (const f of outcomeFlags(o)) out.add(f)
  return [...out]
}

/** 一個任務點編譯好的樣子（轉換不會丟錯：壞的欄位當成沒有，載入檢查早就擋掉了）。 */
export function compiledNode(k: Kernel, node: Raw): CompiledNode {
  let per = cache.get(k)
  if (!per) cache.set(k, (per = new WeakMap()))
  const hit = per.get(node)
  if (hit) return hit
  const options: CompiledOption[] = (Array.isArray(node.options) ? node.options.filter(isRecord) : []).map((o) => {
    const extra = extrasOf(k, o.extra)
    const action = ACTION_KINDS.find((a) => o[a] !== undefined) ?? null
    const success = outcomeOf(k, o.success), fail = outcomeOf(k, o.fail), alt = outcomeOf(k, o.alt)
    return {
      raw: o, label: String(o.label ?? ''), requires: convertRequires(k, o.requires, { refs: false }).conditions, allies: textList(o.allies), tags: textList(o.tags), text_if: convertTextIf(k, o.text_if, { refs: false }).items,
      ...(success ? { success } : {}), ...(fail ? { fail } : {}), ...(alt ? { alt } : {}), extra, action, flags: unionFlags([success, fail, alt], extra),
    }
  })
  const extra = extrasOf(k, node.extra)
  const success = outcomeOf(k, node.success), fail = outcomeOf(k, node.fail), alt = outcomeOf(k, node.alt)
  const flags = node.kind === 'choice'
    ? [...new Set(options.flatMap((o) => o.flags))]
    : unionFlags([success, fail, alt], extra)
  const c: CompiledNode = {
    raw: node, id: String(node.id ?? ''), title: titleOfNode(node), kind: String(node.kind ?? ''), requires: convertRequires(k, node.requires, { refs: false }).conditions,
    allies: textList(node.allies), tags: textList(node.tags), text_if: convertTextIf(k, node.text_if, { refs: false }).items, ...(success ? { success } : {}), ...(fail ? { fail } : {}), ...(alt ? { alt } : {}), extra, options, flags,
    deadline: node.deadline === undefined ? null : deadlineOf(k, node.deadline),
    variants: node.kind === 'commission' ? variantsOf(k, node.variants) : null,
  }
  per.set(node, c)
  return c
}

// ---- 這一點現在開不開著（W29、W30、W35） ----

export type Availability =
  | { open: true }
  | { open: false; why: 'done' | 'closed' | 'excluded' | 'stalled' | 'requires' | 'deadline'; reason: string }

/**
 * 一個任務點現在開不開著：線在進行（呼叫的人給 active）、這一點沒有 done 或 closed、線的題材沒被關（W35）、沒被互斥或可錯過關掉（W29）、
 * requires 成立、期限讓它開著（W30）。不開著回傳原因（一句完整的話；excluded 是永久的，由 sweep 寫成 closed）。
 */
export function availability(k: Kernel, state: GameState, entry: QuestEntry, a: ActiveQuest, node: Raw, blocked?: ReadonlySet<string>): Availability {
  const c = compiledNode(k, node)
  const st = a.nodes[c.id]
  if (st === 'done') return { open: false, why: 'done', reason: '這一步已經做完了。' }
  if (st === 'closed') return { open: false, why: 'closed', reason: '這一步已經錯過了。' }
  if (!tagsAllowed(state.rules, entry.tags)) return { open: false, why: 'stalled', reason: '這條任務線的題材被你的內容篩選關掉了。' }
  if (nodeBlocked(entry, c, state, blocked ?? blockedFlags(entry, state))) return { open: false, why: 'excluded', reason: '這一步已經錯過了。' }
  const why = requiresWhy(k, state, c.requires, '現在還不到這一步的時候。')
  if (why) return { open: false, why: 'requires', reason: why }
  if (c.deadline) {
    const gate = deadlineGate(k, state, a, c.id, c.deadline)
    if (gate !== 'ok') return { open: false, why: 'deadline', reason: gate === 'expired' ? '這一步的期限過了。' : '這一步還沒有開始。' }
  }
  return { open: true }
}

// ---- 只差城市的大事（v0.1.7 C2b、決定 12） ----

const CITY_FLAG = 'city_event:'
type CondCtx = Parameters<Kernel['conditions']['test']>[1]

/** 這個條件就是「某件城市的大事進行中」嗎：旗標 city_event:<id>（不含預告的 :soon），或條件 city_event（phase 不是 soon）。回那幾件大事的 id；不是就是空的。 */
export function cityEventsOf(c: unknown): string[] {
  if (!isRecord(c)) return []
  if (c.kind === 'flag') {
    const id = typeof c.key === 'string' && c.key.startsWith(CITY_FLAG) ? c.key.slice(CITY_FLAG.length) : ''
    return id !== '' && !id.includes(':') && (c.eq === undefined || c.eq === true) ? [id] : []
  }
  return c.kind === 'city_event' && c.phase !== 'soon' ? (Array.isArray(c.event) ? c.event : [c.event]).filter(isText) : []
}

/** 條件的任何深度（all、any）裡有沒有寫到大事進行中（只看資料，便宜）。 */
const readsCity = (c: unknown): boolean => cityEventsOf(c).length > 0 || (isRecord(c) && (c.kind === 'all' || c.kind === 'any') && Array.isArray(c.of) && c.of.some(readsCity))
/** 等一等就會到的條件（鐘點、星期、時段）：大事開著的那幾天裡會遇到，不算差。 */
const WAITS: readonly unknown[] = ['time', 'hour_range']

/** 這個條件只差哪幾件大事開始就成立：已經成立是 []；還差別的是 null。any 取第一條做得到的。 */
function cityLack(k: Kernel, c: Condition, ctx: CondCtx): string[] | null {
  if (k.conditions.test(c, ctx)) return []
  const city = cityEventsOf(c)
  if (city.length > 0) return [city[0]!]
  if (WAITS.includes(c.kind)) return []
  const of = (c as { of?: unknown }).of
  if (c.kind === 'all' && Array.isArray(of)) {
    const parts = of.map((x) => cityLack(k, x as Condition, ctx))
    return parts.some((x) => x === null) ? null : [...new Set(parts.flatMap((x) => x!))]
  }
  if (c.kind === 'any' && Array.isArray(of)) return of.map((x) => cityLack(k, x as Condition, ctx)).find((x) => x !== null) ?? null
  return null
}

/** 大事來過、玩家沒去做的，隔這麼多天再排（triggers.ts 的 cityEventDraft）。 */
export const CITY_RETRY_DAYS = 14
/** 城市大事沒寫 announce_days 時的預告天數（和 cityevent 的 DEFAULT_ANNOUNCE_DAYS 同一個數字）。 */
const CITY_ANNOUNCE_DAYS = 3

/**
 * 沒成立的條件裡有「等大事開始」而那件大事還沒在預告時，補一句要等多久（v0.1.7 重驗；玩家以為要等它自己再來，新年參拜 120 天一次）：
 * 大事由任務排（cityEventDraft），別的條件都到了之後預告幾天就開始；剛錯過一次的要先隔 CITY_RETRY_DAYS 天。不是這種條件、已經在預告（說明句自己寫了幾天）是空字串。
 */
export function cityWaitText(k: Kernel, state: GameState, requires: readonly Condition[], x: Condition): string {
  if (!readsCity(x) || !k.effects.has('city_event')) return ''
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  const id = cityLack(k, x, ctx)?.[0]
  if (id === undefined || k.conditions.test({ kind: 'city_event', event: id, phase: 'soon' } as Condition, ctx)) return ''
  const def = k.content.get<ContentEntry & { announce_days?: unknown }>('city_event', id)
  const days = Math.max(1, typeof def?.announce_days === 'number' ? def.announce_days : CITY_ANNOUNCE_DAYS)
  if (requires.some((r) => cityLack(k, r, ctx) === null)) return `（別的條件都到了之後 ${days} 天內開始）`
  const now = k.effects.resolve([{ kind: 'city_event', id, cooldown_days: CITY_RETRY_DAYS } as Effect], effectCtx(k, state, { source: 'builtin' }))
  return `（最多再 ${now.changes.length > 0 ? days : CITY_RETRY_DAYS + days} 天）`
}

/**
 * 進行中的線上，這一點只差城市的大事開始就能做（前面的步驟、好感、信譽……都到了）：回要開的那幾件；不是這樣就是空的。
 * 這一點已經做得了、只有某個選項在等大事的也算（選項沒成立時畫面不列，不排就永遠看不到；v0.1.7 重驗）。
 * 做完、錯過、被互斥或期限或題材關掉的不算。
 */
export function cityWait(k: Kernel, state: GameState, entry: QuestEntry, a: ActiveQuest, node: Raw, blocked: ReadonlySet<string>): string[] {
  const c = compiledNode(k, node)
  const waiting = c.options.filter((o) => o.requires.some(readsCity) && tagsAllowed(state.rules, o.tags))
  if (!c.requires.some(readsCity) && waiting.length === 0) return []
  if (a.nodes[c.id] === 'done' || a.nodes[c.id] === 'closed' || !tagsAllowed(state.rules, entry.tags) || nodeBlocked(entry, c, state, blocked)) return []
  const lackOf = (requires: readonly Condition[]): string[] | null => cityLack(k, { kind: 'all', of: requires } as unknown as Condition, { state, stats: k.stats, timeRules: k.timeRules })
  let lack = lackOf(c.requires)
  if (lack?.length === 0) lack = waiting.map((o) => lackOf(o.requires)).find((x) => x !== null && x.length > 0) ?? null
  if (!lack || lack.length === 0) return []
  return c.deadline && deadlineGate(k, state, a, c.id, c.deadline) !== 'ok' ? [] : lack
}

// ---- 站的地方、隊友、玩法有沒有裝 ----

/** 隊友還沒到齊：缺的 id（不在 state.party 的）。 */
export function alliesMissing(state: GameState, allies: readonly string[]): string[] {
  return allies.filter((id) => !state.party.includes(id))
}

export function alliesReason(k: Kernel, missing: readonly string[]): string {
  const name = (id: string): string => {
    const e = k.content.hasKind('npc') ? (k.content.get('npc', id) as (ContentEntry & { name?: unknown }) | undefined) : undefined
    return isText(e?.name) ? e.name : id
  }
  return `要帶著${missing.map(name).join('、')}。`
}

/** 回報要當面：先問 npc_near（相鄰；M6-people），沒有人註冊才退回 npc_here（同一處）；兩個都沒有是 false。 */
export const npcNear = (k: Kernel, state: GameState, npc: string): boolean => {
  const kinds = k.conditions.kinds()
  const kind = kinds.includes('npc_near') ? 'npc_near' : kinds.includes('npc_here') ? 'npc_here' : null
  return kind !== null && k.conditions.test({ kind, npc }, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' })
}

/** 現在開著的格子地圖的種類；沒有開著格子地圖是 null（讀存檔、沒有版面的局）。地圖沒寫 kind 是空字串。 */
export function currentMapKind(k: Kernel, state: GameState): string | null {
  const at = state.maps?.at
  if (!at) return null
  const inst = state.maps.instances[at.map]
  if (!inst) return null
  try { return instanceDef(k, inst).kind ?? '' } catch { return null }
}

/** 人現在就在這一間店裡面（設施的小地圖；站在門口不算）。 */
export function insideFacility(k: Kernel, state: GameState, block: string, marker: string): boolean {
  return state.location.block === block && state.location.facility === marker && isFacilityMapKind(currentMapKind(k, state))
}

/**
 * 人現在站的地方對得上這一點的 at 嗎（W22）。沒寫 at 是哪裡都行（只算街區地圖）。
 * block、bridge 只在街區地圖上對（isStreetMapKind；W95：人在要地、委託、網內時 state.location 還是門外的街區，不擋的話每一層都會冒出街區的任務）；
 * 流竄 AI 的線沒寫 at 的（DOOR_PLACE，nodeList 補的）：街上，或有那位居民的門的群落地圖；
 * npc 用條件 npc_near（相鄰；沒有人註冊退回 npc_here）或那個人在隊上；site、area、net 與 block 的比法都交給核心的 placeMatch；
 * site、area、net 寫了 marker 時再比站的那一格的標記 id（marker：usesOf 拿到的那一格；沒給就看現在站的；M6-sites）。
 */
export function hereMatches(k: Kernel, state: GameState, at: unknown, mapKind: string | null, marker?: string): boolean {
  // null：現在沒有開著任何格子地圖（讀存檔、沒有版面的局）——沒有「不是街區」的地圖擋著，照街區算
  // 店裡（設施的小地圖；0r）也算在街區：任務點掛在顧店的人身上時才對得上
  const street = mapKind === null || isStreetMapKind(mapKind) || isFacilityMapKind(mapKind)
  if (at === undefined) return street
  if (!isRecord(at)) return false
  if (at.where === HOME_PLACE) return street || isHomeMapKind(mapKind)
  if (at.where === DOOR_PLACE) return street || gridHere(k, state)?.map.sheets.some((sh) => (sh.cells ?? []).some((c) => (c as unknown as Raw).rogue_door === at.rogue)) === true
  if (at.where === 'npc') {
    const npc = typeof at.npc === 'string' ? at.npc : ''
    return npc !== '' && (state.party.includes(npc) || npcNear(k, state, npc))
  }
  if ((at.where === 'block' || at.where === 'bridge') && !street) return false
  if (!placeMatch(state, at as unknown as Parameters<typeof placeMatch>[1])) return false
  // site、area、net 的 marker（W94）：placeMatch 不看，這裡比站的那一格的標記 id（k.grid.usesOf 拿到的、沒有就看現在站的那一格）；沒寫 marker 是這一層的每一個標記都算
  if (typeof at.marker === 'string') {
    const here = gridHere(k, state)
    return (marker ?? here?.sheet.markerAt(here.at.x, here.at.y)?.id) === at.marker
  }
  return true
}

/** 戰鬥的任務點開的是哪一個戰場（combat 現實、netfight 內海）；不是戰鬥是 null。 */
export const fightMode = (kind: string | null): 'meat' | 'net' | null => (kind === 'combat' ? 'meat' : kind === 'netfight' ? 'net' : null)

// ---- netfight 的帶潛（0dn；dev/adr/0099；CYBERSPACE 2.3 節「被帶潛」） ----

/** escort 的預設：借來的位置 I 級、防火牆 10（和「甲板沒寫防火牆是 10」同一個慣例）。 */
export const ESCORT_DEFAULTS = { grade: 1, firewall: 10 } as const

/** 一個 netfight 的帶潛，換好人之後：帶的人的名字（開戰那一拍用）、借來的位置。 */
export interface EscortSpec {
  /** 帶的人（換好的 id） */
  id: string
  /** 帶的人的名字（角色在場用角色的名字，不然用 NPC 資料的名字，都沒有用 id） */
  by: string
  grade: number
  firewall: number
  constructs: string[]
}

/**
 * 這一步（任務點或選項的 raw）的 netfight.escort 換好人之後的樣子；沒寫、不是 netfight、by 的代號換不到（例：$pc.fixer_npc 而主角沒有出身的中間人）是 null。
 * by 是 NPC 的 id，或主角的屬性代號 $pc.<屬性>（問 director.role，和效果的 $pc.fixer_npc 同一條；roles.ts）。
 */
export function escortOf(k: Kernel, state: GameState, raw: Raw | null | undefined): EscortSpec | null {
  const nf = raw && isRecord(raw.netfight) ? raw.netfight : null
  const e = nf && isRecord(nf.escort) ? nf.escort : null
  if (!e || !isText(e.by)) return null
  const by = e.by.trim()
  const id = by.startsWith('$pc.') ? pcIds(k, state)[by.slice(1)] : by.startsWith('$') ? undefined : by
  if (!id) return null
  const npc = k.content.hasKind('npc') ? (k.content.get('npc', id) as (ContentEntry & { name?: unknown }) | undefined) : undefined
  const name = state.actors[id]?.name || (isText(npc?.name) ? npc.name : id)
  const grade = typeof e.grade === 'number' ? e.grade : ESCORT_DEFAULTS.grade
  const firewall = typeof e.firewall === 'number' ? e.firewall : ESCORT_DEFAULTS.firewall
  return { id, by: name, grade, firewall, constructs: textList(e.constructs) }
}

/** 問 battleEntrants 時的選項：這一步寫了帶潛（換得到人）就帶主角（一位帶一位，和 deck.lend 一樣只帶一個人）。 */
export const escortEntryOpts = (state: GameState, escort: EscortSpec | null): BattleEntryOpts => (escort && state.pc ? { escort: [state.pc as ActorId] } : {})

/** 他缺的是甲板本身：有橋、沒在燒傷、也不是裝上了還在休養。 */
const lacksDeck = (k: Kernel, state: GameState, x: BattleEntryBlock): boolean => x.lack !== NO_BRIDGE_LACK && netBurnLeft(state, x.id) === 0 && deckRest(k, state, x.id) === null

/** 上不了內海的人缺什麼（「你沒有甲板」）：甲板裝上了、還在休養的寫還要多久（v0.1.6 S4）。擋下的原因是燒傷時照燒傷那一句，不看甲板（v0.1.7 F17）。 */
export function lackText(k: Kernel, state: GameState, x: BattleEntryBlock): string {
  const who = entryWho(state, x.id)
  if (x.lack !== NO_BRIDGE_LACK && netBurnLeft(state, x.id) === 0) {
    const rest = deckRest(k, state, x.id)
    if (rest !== null) return `${who}的甲板還在休養，還要 ${rest}`
  }
  return `${who}${x.lack}`
}
/** 一個都上不了內海時的原因：每個人一句接起來；有人缺的是甲板，最後接哪裡買得到（v0.1.8 G4）。 */
export const netOutWhy = (k: Kernel, state: GameState, out: readonly BattleEntryBlock[]): string =>
  `${out.map((x) => `${lackText(k, state, x)}，不能在內海戰鬥。`).join('')}${out.some((x) => lacksDeck(k, state, x)) ? deckTip(k, state) : ''}`

/** 這個人在內海打得了人嗎（條件 has_deck 的 weapon，甲板的功能註冊；沒有人註冊當作可以）。 */
export const netArmed = (k: Kernel, state: GameState, actor: string): boolean =>
  !k.conditions.kinds().includes('has_deck') || k.conditions.test({ kind: 'has_deck', weapon: true } as unknown as Condition, { state, stats: k.stats, timeRules: k.timeRules, actor })

/**
 * 這個動作現在做不做得了（玩法與人）：opinion 與 commission 要有人登記那種活動；netfight 開的是核心的內海戰場（一定有），
 * 但隊上要有人進得了內海（核心的 battleEntrants：有橋、有甲板；0dk，dev/adr/0097，CYBERSPACE 2.3 節）——一個都進不去時原因是每個人那一句接起來。
 * 進得去的人一件武器構裝都沒裝也擋（進去只能拔線；v0.1.6 S4）。兩種原因後面都接哪裡買得到（sources.ts；v0.1.8 G4）。
 * netfight 寫了 escort（0dn）：沒有甲板的主角由帶的人帶潛、有甲板沒裝武器構裝的借武器構裝，照樣進得去（c 是這一步的任務點或選項）。
 * 錢不夠付也擋（payBlock；v0.1.7，使用者「錢不夠就不能選」）。
 * 其餘一定做得了。沒問題是 null。「這裡」的灰掉、視窗的 locked、actNode 都讀它。
 */
export function playBlock(k: Kernel, state: GameState, kind: string | null, c: Payer): string | null {
  if (kind === 'opinion' || kind === 'commission') {
    if (!k.activity.get(kind)) return NO_PLAY
  }
  if (kind === 'netfight') {
    const spec = escortOf(k, state, c.raw)
    const e = battleEntrants(k, state, state.party, 'net', escortEntryOpts(state, spec))
    if (e.in.length === 0 && e.out.length > 0) return netOutWhy(k, state, e.out)
    if (e.in.length > 0 && !e.in.some((id) => (spec !== null && id === state.pc) || netArmed(k, state, id))) {
      return `${e.in.length === 1 ? `${entryWho(state, e.in[0]!)}的甲板上沒有裝武器構裝，不能在內海戰鬥。` : '進得了內海的人甲板上都沒有裝武器構裝，不能在內海戰鬥。'}${weaponTip(k, state)}`
    }
  }
  return payBlock(state, kind, c)
}

type Payer = Pick<CompiledOption, 'raw' | 'success' | 'fail' | 'alt'>

/** 一種結果要先備好多少錢（照效果的順序扣與加，最低的那一刻差多少）；不扣是 0。 */
function dueOf(o: Outcome | undefined, wallet: 'cash' | 'cred'): number {
  let sum = 0, low = 0
  for (const e of o?.effects ?? []) {
    if (e.kind !== wallet || typeof e.amount !== 'number') continue
    sum += e.amount
    low = Math.min(low, sum)
  }
  return -low
}

/**
 * 錢不夠付這一步的原因（和事件選項的 moneyShort 同一種句子）：這一步走得到的每一種結果都會扣現金（或帳戶）時，取扣得最少的那一種比；
 * 有任何一種結果不扣就不擋。沒有動作的只有 success（寫 goes: alt 的是 alt）；檢定、戰鬥……是 success 與 fail（沒寫 fail 是不扣的「再試」），檢定寫了 alt_on 再加 alt。extra 有條件，不算。
 */
function payBlock(state: GameState, kind: string | null, c: Payer): string | null {
  const check = c.raw.check
  const ends: Array<Outcome | undefined> = kind === null ? [c.raw.goes === 'alt' && c.alt ? c.alt : c.success]
    : [c.success, c.fail, ...(c.alt && isRecord(check) && check.alt_on !== undefined ? [c.alt] : [])]
  for (const [wallet, name] of [['cash', '現金'], ['cred', '帳戶']] as const) {
    const due = Math.min(...ends.map((o) => dueOf(o, wallet)))
    if (due > state.money[wallet]) return `${name}不夠（要 ${due}，現在 ${state.money[wallet]}）。`
  }
  return null
}

/** 這個任務點的動作種類（choice 是 null，動作在選項上）。 */
export const nodeAction = (c: CompiledNode): ActionKind | null => ((ACTION_KINDS as readonly string[]).includes(c.kind) ? (c.kind as ActionKind) : null)

/** choice 的選項現在看得到嗎（requires、allies、自己的標籤都過、沒被互斥關掉）；看不到的不出現。 */
export function optionVisible(k: Kernel, state: GameState, o: CompiledOption, blocked: ReadonlySet<string>): boolean {
  if (requiresWhy(k, state, o.requires) !== null) return false
  if (alliesMissing(state, o.allies).length > 0) return false
  if (!tagsAllowed(state.rules, o.tags)) return false
  return !o.flags.some((f) => blocked.has(f))
}

/** 這一步的動作現在做不了的原因（playBlock）：choice 是看得到的選項每一個都做不了時的第一個原因；做得了是 null。 */
export function stepBlock(k: Kernel, state: GameState, c: CompiledNode, blocked: ReadonlySet<string>): string | null {
  if (c.kind !== 'choice') return playBlock(k, state, nodeAction(c), c)
  const reasons = c.options.filter((o) => optionVisible(k, state, o, blocked)).map((o) => playBlock(k, state, o.action, o))
  return reasons.length > 0 && reasons.every((r) => r !== null) ? reasons[0]! : null
}
