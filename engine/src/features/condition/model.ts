// L6 功能 condition 的資料模型：狀態表（內容種類 condition_def）、身上每一筆的附註（actor.ext.condition）、到期的算法（M7-engine-B；EVENTS 2.4.1 節；dev/adr/0038）。
//
// 一個狀態在角色身上是兩樣東西：
//   actor.conditions 的一筆 { id, until?, by: 'condition', note: 名字 }：唯一的事實來源（在不在、到什麼時候）。id 是狀態表那一列的 id（cd_…），習慣是 habit:<傾向>。
//   actor.ext.condition[<id>]（CondMeta）：得到的時間、事件型的到期（休息、長休、戰鬥、場景、只有事件拿掉）、事件的覆寫、「下一次」用過沒、酒意的「再喝一次」。
//   沒有附註的（深潛、永晝園直接寫 habit:<傾向>，或別的功能直接寫 cd_… 的）照表生效。附註只在得到與用掉「下一次」時寫，拿掉狀態時不寫（不必清；下一次得到時整個換掉）。

import type { ActorId, Change, ContentEntry, Effect, GameState, GameTime, Kernel, PassiveEffect } from '../../core'
import { HABIT_PREFIX, MINUTES_PER_DAY, SEGMENT_HOURS, clone, isId, isRecord, isSafeInt, liveConditions, matchByName, segmentDayOf, toMinutes } from '../../core'

export const OWNER = 'condition'
/** 狀態表的內容種類（規則包、可蓋）。 */
export const KIND = 'condition_def'
/** actor.ext 的那一格。 */
export const EXT = 'condition'
/** 時間到、換成下一個狀態的報告。 */
export const END_ACTION = 'condition.end'
/** 習慣那一列的 id（帶參數：habit:<傾向>）。 */
export const HABIT_ROW = 'habit'
/** 「下一次檢定」那幾筆被動效果的名字字尾：檢定的 RollPart 照它認出用掉了哪一個。 */
export const ONCE_SUFFIX = '（下一次）'
/** 休息拿掉時寫在 actor.condition 的 note：休息的掛點只能回變更，那一份報告的 report.before 照它補一行「腿軟退了」。 */
export const REST_NOTE = 'rest'

/** 事件型的到期：rest（任何一種休息）、sleep（長休）、battle（下一場戰鬥結束）、scene（下一場成人場景結束）、removed（只有事件拿掉）。 */
export const END_KINDS = ['rest', 'sleep', 'battle', 'scene', 'removed'] as const
export type EndKind = (typeof END_KINDS)[number]
/** duration.until 能寫的：時刻型（今天結束、明天上午結束）與事件型。 */
export const UNTIL_KINDS = ['day_end', 'next_morning', ...END_KINDS] as const
export type UntilKind = (typeof UNTIL_KINDS)[number]
export const isEndKind = (v: unknown): v is EndKind => (END_KINDS as readonly unknown[]).includes(v)
export const isUntilKind = (v: unknown): v is UntilKind => (UNTIL_KINDS as readonly unknown[]).includes(v)

/** 時間的上限：事件寫的 hours 最多 720（30 天）、days 最多 60。 */
export const MAX_HOURS = 720
export const MAX_DAYS = 60
/** 要夾的來源（AI、玩家要的）：時間最多 24 小時、主要效果的數字最多 ±2。 */
export const CAP_HOURS = 24
export const CAP_AMOUNT = 2
/** 覆寫主要效果的數字最多 ±20（格式的底線）。 */
export const MAX_AMOUNT = 20

/** 狀態表的「帶參數」：只有習慣（habit:<傾向標籤>）。 */
export const PARAMS = ['tendency_tag'] as const
export type ParamKind = (typeof PARAMS)[number]

export interface Duration {
  hours?: number
  days?: number
  until?: UntilKind
}

export interface ConditionDef extends ContentEntry {
  id: string
  name: string
  /** 表的「效果」欄原文（給 AI 與畫面讀；不參與計算） */
  text: string
  effects?: PassiveEffect[]
  once?: PassiveEffect[]
  battle_status?: string
  on_gain?: Effect[]
  on_end?: Effect[]
  again?: string
  duration: Duration
  approx?: string
  ai?: false
  tags?: string[]
  param?: ParamKind
}

/** 身上一筆的附註。 */
export interface CondMeta {
  /** 第一次得到的時間（總分鐘；再得一次不變） */
  since: number
  /** 這一次用的時間（事件覆寫的，或表上的）：事件型的到期看它的 until */
  dur: Duration
  effects?: PassiveEffect[]
  once?: PassiveEffect[]
  /** 「下一次」已經用掉了 */
  used?: true
  /** 還沒到期又得到一次：到期時換成表上 again 那一列 */
  again?: true
  /**
   * 只對這個人（M7-DD7，GNS-1；效果 condition 的 vs）：這一筆只剩檢定的被動效果，而且只在檢定的對象（CheckCtx.target）是他時算；
   * 屬性、衍生數值、戰鬥的修正、單位標籤那幾筆不算。再得一次照這一次寫的（沒寫就拿掉）
   */
  vs?: ActorId
}

const ROW_KEYS = ['id', 'name', 'text', 'effects', 'once', 'battle_status', 'on_gain', 'on_end', 'again', 'duration', 'approx', 'ai', 'tags', 'param'] as const
const DURATION_KEYS = ['hours', 'days', 'until'] as const

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isIntIn = (v: unknown, min: number, max: number): v is number => isSafeInt(v) && v >= min && v <= max

/** 一個時間的格式問題（狀態表與效果共用）。 */
export function durationProblems(d: unknown, path: string): string[] {
  if (!isRecord(d)) return [`${path} 要是 { hours?, days?, until? }`]
  const p: string[] = []
  for (const f of Object.keys(d)) if (!(DURATION_KEYS as readonly string[]).includes(f)) p.push(`${path}.${f}：沒有這個欄位（hours、days、until）`)
  if (d.hours !== undefined && !isIntIn(d.hours, 1, MAX_HOURS)) p.push(`${path}.hours 要是 1～${MAX_HOURS} 的整數`)
  if (d.days !== undefined && !isIntIn(d.days, 1, MAX_DAYS)) p.push(`${path}.days 要是 1～${MAX_DAYS} 的整數`)
  if (d.until !== undefined && !isUntilKind(d.until)) p.push(`${path}.until 要是 ${UNTIL_KINDS.join('、')} 其中一個`)
  if (d.hours === undefined && d.days === undefined && d.until === undefined) p.push(`${path} 要寫 hours、days、until 至少一個`)
  return p
}

const effectList = (v: unknown, path: string): string[] =>
  Array.isArray(v) && v.every((e) => isRecord(e) && isText(e.kind)) ? [] : [`${path} 要是效果的陣列（每一筆 { kind, … }）`]

/** 狀態表一列的格式（載入時）。被動效果、效果、戰鬥狀態查不查得到在 ready 查（conditionReadyProblems）。 */
export function rowProblems(raw: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const f of Object.keys(raw)) if (!(ROW_KEYS as readonly string[]).includes(f)) p.push(`${f}：沒有這個欄位`)
  if (!isId(raw.id) || String(raw.id).includes(':')) p.push('id 要是小寫英數與底線（不能有冒號）')
  if (!isText(raw.name)) p.push('name 要寫狀態的名字（事件用它找這一列）')
  else if ((raw.name as string).startsWith(HABIT_PREFIX)) p.push(`name 不能用 ${HABIT_PREFIX} 開頭`)
  if (!isText(raw.text)) p.push('text 要寫效果的說明（給 AI 與畫面讀）')
  for (const f of ['effects', 'once'] as const) {
    if (raw[f] === undefined) continue
    if (!Array.isArray(raw[f]) || !(raw[f] as unknown[]).every(isRecord)) p.push(`${f} 要是被動效果的陣列`)
    else if (f === 'once' && (raw[f] as unknown[]).length === 0) p.push('once 不能是空的（沒有就不寫）')
  }
  if (raw.battle_status !== undefined && !isId(raw.battle_status)) p.push('battle_status 要是戰鬥狀態的 id')
  for (const f of ['on_gain', 'on_end'] as const) if (raw[f] !== undefined) p.push(...effectList(raw[f], f))
  if (raw.again !== undefined && (!isId(raw.again) || raw.again === raw.id)) p.push('again 要是另一列的 id')
  p.push(...durationProblems(raw.duration, 'duration'))
  if (raw.approx !== undefined && !isText(raw.approx)) p.push('approx 要是一句說明')
  if (raw.ai !== undefined && raw.ai !== false) p.push('ai 只能寫 false（AI 與玩家要的不能用）')
  if (raw.tags !== undefined && !(Array.isArray(raw.tags) && raw.tags.every(isId))) p.push('tags 要是 id 的陣列')
  if (raw.param !== undefined && !(PARAMS as readonly unknown[]).includes(raw.param)) p.push(`param 只能是 ${PARAMS.join('、')}`)
  if (raw.param !== undefined && raw.id !== HABIT_ROW) p.push(`帶參數的只有 ${HABIT_ROW} 那一列`)
  return p
}

// ---- 查表 ----

export const conditionDefs = (k: Pick<Kernel, 'content'>): ConditionDef[] => (k.content.hasKind(KIND) ? k.content.list<ConditionDef>(KIND) : [])

/** 一個引用（列的 id、名字或 habit:<傾向>）對到的列與身上的 id。對不到是 null。 */
export interface CondRef {
  row: ConditionDef
  /** 寫在 actor.conditions 的 id */
  id: string
  /** 習慣的傾向標籤 */
  tag?: string
}

/**
 * 名字對列時，寫法完全相同的優先，沒有才比繁簡不分的比對鍵（k.textFold；dev/adr/0129：AI 的輸出語言是簡體時，效果 condition 的 id 寫的是簡體的名字）；
 * 只靠比對鍵對上的要只有一列才算。
 * 對到的照舊回列的 id（身上記的是 id，不是 AI 寫的字）。
 */
export function resolveRef(k: Pick<Kernel, 'content' | 'textFold'>, ref: unknown): CondRef | null {
  if (typeof ref !== 'string' || !ref.trim() || !k.content.hasKind(KIND)) return null
  if (ref.startsWith(HABIT_PREFIX)) {
    const tag = ref.slice(HABIT_PREFIX.length)
    const row = k.content.get<ConditionDef>(KIND, HABIT_ROW)
    return row && isId(tag) && !tag.includes(':') ? { row, id: ref, tag } : null
  }
  const byId = k.content.get<ConditionDef>(KIND, ref)
  if (byId) return byId.param ? null : { row: byId, id: byId.id }
  const hits = matchByName(conditionDefs(k), ref, (r) => r.name, k.textFold)
  // 寫法一樣的照舊取第一列；只靠比對鍵對上的要只有一列（乾／幹這類兩列撞在一起不猜）
  const byName = hits.length === 1 || hits[0]?.name === ref ? hits[0] : undefined
  return byName && !byName.param ? { row: byName, id: byName.id } : null
}

/** 身上的 id 對到的列（只認 id 與 habit:<傾向>，不認名字）。 */
export function rowOfId(k: Pick<Kernel, 'content'>, id: string): CondRef | null {
  if (id.startsWith(HABIT_PREFIX)) return resolveRef(k, id)
  const row = k.content.hasKind(KIND) ? k.content.get<ConditionDef>(KIND, id) : undefined
  return row && !row.param ? { row, id } : null
}

/** 給玩家看的名字：習慣是「習慣（傾向的名字）」，傾向查不到名字用「習慣」。 */
export function displayName(k: Pick<Kernel, 'content'>, ref: CondRef): string {
  if (ref.tag === undefined) return ref.row.name
  const tagName = k.content.hasKind('tendency_tag') ? k.content.get<ContentEntry & { name?: string }>('tendency_tag', ref.tag)?.name : undefined
  return tagName ? `${ref.row.name}（${tagName}）` : ref.row.name
}

// ---- 身上的 ----

export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

/** actor.ext.condition（複製；格式不對的那一筆略過）。 */
export function readExt(state: Pick<GameState, 'actors'>, actor: ActorId): Record<string, CondMeta> {
  const raw = state.actors[actor]?.ext[EXT]
  if (!isRecord(raw)) return {}
  const out: Record<string, CondMeta> = {}
  for (const [id, m] of Object.entries(raw)) {
    if (!isRecord(m) || !isSafeInt(m.since) || !isRecord(m.dur)) continue
    out[id] = clone(m) as unknown as CondMeta
  }
  return out
}

export const writeExt = (actor: ActorId, ext: Record<string, CondMeta>): Change => ({ op: 'actor.ext', id: actor, key: EXT, value: Object.keys(ext).length > 0 ? ext : null })

export interface LiveEntry extends CondRef {
  until?: number
  meta: CondMeta | null
}

/** 這個人身上還沒過期、對得到狀態表的每一筆。 */
export function liveEntries(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'time'>, actor: ActorId): LiveEntry[] {
  if (!state.actors[actor]) return []
  const ext = readExt(state, actor)
  const out: LiveEntry[] = []
  for (const c of liveConditions(state, actor, state.time)) {
    const ref = rowOfId(k, c.id)
    if (!ref) continue
    out.push({ ...ref, ...(c.until !== undefined ? { until: c.until } : {}), meta: ext[c.id] ?? null })
  }
  return out
}

/** 這一筆現在的被動效果：一直生效的與「下一次」（用過的是空的）。 */
export function effectsOf(e: Pick<LiveEntry, 'row' | 'meta'>): { effects: PassiveEffect[]; once: PassiveEffect[] } {
  return {
    effects: e.meta?.effects ?? e.row.effects ?? [],
    once: e.meta?.used ? [] : (e.meta?.once ?? e.row.once ?? []),
  }
}

/** 這一筆的事件型到期（沒有是 undefined）。 */
export const endKindOf = (e: Pick<LiveEntry, 'row' | 'meta'>): EndKind | undefined => {
  const u = (e.meta?.dur ?? e.row.duration).until
  return isEndKind(u) ? u : undefined
}

/**
 * 時間型的到期（總分鐘；沒有是 undefined）：hours、days 從 now 算；day_end 是這個遊戲日結束（下一個清晨，CORE_RULES 7.4 節）、
 * next_morning 是下一個遊戲日的上午結束（清晨 + 兩個時段）。都寫的取先到的。
 */
export function endsAt(k: Pick<Kernel, 'timeRules'>, t: GameTime, d: Duration): number | undefined {
  const now = toMinutes(t)
  const at: number[] = []
  if (d.hours !== undefined) at.push(now + d.hours * 60)
  if (d.days !== undefined) at.push(now + d.days * MINUTES_PER_DAY)
  if (d.until === 'day_end' || d.until === 'next_morning') {
    const day = segmentDayOf(t, k.timeRules)
    const dawn = day * MINUTES_PER_DAY + k.timeRules.dawnHour * 60
    at.push(d.until === 'day_end' ? dawn : dawn + 2 * SEGMENT_HOURS * 60)
  }
  return at.length > 0 ? Math.min(...at) : undefined
}

/** 一個時間的白話（「4 小時」「3 天」「到下次休息」…；好幾個用「或」接）。 */
export function durationText(d: Duration): string {
  const parts: string[] = []
  if (d.hours !== undefined) parts.push(d.hours % 24 === 0 ? `${d.hours / 24} 天` : `${d.hours} 小時`)
  if (d.days !== undefined) parts.push(`${d.days} 天`)
  if (d.until !== undefined) parts.push(UNTIL_TEXT[d.until])
  return parts.join('或')
}

export const UNTIL_TEXT: Record<UntilKind, string> = {
  day_end: '到今天結束', next_morning: '到明天上午', rest: '到下次休息', sleep: '到下次長休', battle: '到下一場戰鬥結束', scene: '到下一場成人場景', removed: '到解除為止',
}

/**
 * 被動效果的 if 用到的條件種類都有人登記嗎（all、any、not 往下看）。拿掉某個功能（例：world 的 in_district）時，
 * 用到它的那一筆不生效、載入時也不查它的 if（狀態表是規則包，拿掉功能的測試世界照樣載它）。
 */
export function ifKnown(k: Pick<Kernel, 'conditions'>, list: unknown): boolean {
  if (list === undefined) return true
  if (!Array.isArray(list)) return false
  const kinds = new Set(k.conditions.kinds())
  const ok = (c: unknown): boolean => {
    if (!isRecord(c)) return false
    if (c.kind === 'all' || c.kind === 'any') return Array.isArray(c.of) && c.of.every(ok)
    if (c.kind === 'not') return ok(c.of)
    return typeof c.kind === 'string' && kinds.has(c.kind)
  }
  return list.every(ok)
}

/** 主要效果：effects 裡第一筆檢定效果的位置；沒有就是 once 的第一筆檢定效果。事件的 skills、amount 改它。 */
export function mainEffect(row: Pick<ConditionDef, 'effects' | 'once'>): { list: 'effects' | 'once'; index: number } | null {
  for (const list of ['effects', 'once'] as const) {
    const i = (row[list] ?? []).findIndex((e) => isRecord(e) && 'check' in e)
    if (i >= 0) return { list, index: i }
  }
  return null
}
