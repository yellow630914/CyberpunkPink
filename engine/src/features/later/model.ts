// L6 功能 later 的資料與格式：狀態 state.ext.later、規則表 later_rule、兩個效果共用的格式檢查（M6-later；DATA 第 4 節；dev/adr/0021 第五節、W39～W44）。
// 純函式與型別，不碰登錄表的登記（登記在 index.ts、effects.ts）。

import type { Condition, ContentEntry, Effect, FlagValue, GameState, GameTime, Kernel, SegmentId } from '../../core'
import { MINUTES_PER_DAY, SEGMENT_HOURS, SEGMENT_IDS, isRecord, isSafeInt, segmentDayOf } from '../../core'

export const OWNER = 'later'
export const EXT = 'later'
export const RULE_KIND = 'later_rule'
export const FIRE_ACTION = 'later.fire'

// ---- 型別 ----

export type FeedAs = 'party' | 'witness'
export const FEED_AS: readonly FeedAs[] = ['party', 'witness']

/** 誰看得到一則貼文（W39）：knows＝主角對他的親密度到門檻、或他在名冊上；district＝主角現在在那一區。兩個都寫要兩個都成立。 */
export interface Audience {
  knows?: string
  district?: string
}

/** 一則貼文的寫法（DATA 第 4 節 feed 的每一則；也是效果 feed 的欄位）。 */
export interface FeedSpec {
  who: string
  as: FeedAs
  text: string
  /** 從「現在」（效果結算那一刻；later 生效時是它的時間）往後算幾小時；沒寫就是現在 */
  delay_hours?: number
  audience?: Audience
  adult?: true
}

export interface FeedPost {
  seq: number
  /** 出現的時間（總分鐘） */
  at: number
  /** 角色 id，或 'passerby' */
  who: string
  /** 路人的名字（who 是 passerby 時，寫的那一刻照固定亂數抽好） */
  name?: string
  as: FeedAs
  text: string
  audience?: Audience
  adult?: true
  tags?: string[]
}

export interface LaterRow {
  seq: number
  /** 生效的時間（總分鐘） */
  at: number
  npc: string
  life?: string
  feed?: FeedSpec[]
  state?: { name: string; hours: number }
  flags?: Record<string, FlagValue>
  event?: { id: string; p?: number }
  /** 到時間才檢查（原樣存：條件或條件的陣列，也可以是 flags／flags_any／flags_none 的簡寫） */
  requires?: unknown
  repeat_days?: number
  /** 只有帶 repeat_days 的可以有，而且只收 affinity */
  effects?: Effect[]
  tags?: string[]
}

export interface LaterState {
  queue: LaterRow[]
  posts: FeedPost[]
  seq: number
}

export const blankLater = (): LaterState => ({ queue: [], posts: [], seq: 0 })

// ---- 規則表 later_rule（id: default；overridable） ----

export interface LaterRules {
  /** 路人的名字表（W40） */
  passerby: string[]
  /** 存檔裡最多留幾則貼文 */
  feed_max: number
  /** knows 的親密度門檻（W39） */
  knows_affinity: number
}

export const DEFAULT_LATER_RULES: LaterRules = {
  passerby: ['阿誠', '小琪', '老何', 'Mia', '阿豪', '小凜', '夜班的店員', '路過的人'],
  feed_max: 60,
  knows_affinity: 20,
}

/** 隊列最多排幾筆（排太多是壞資料或有人亂排；多的整筆不排並提醒）。 */
export const MAX_QUEUE = 200
/** 一次 time.passed 最多生效幾筆（重複的 later 一次快轉很多週時的保險）。 */
export const MAX_FIRES = 1000

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.id !== 'default') p.push('id 要是 default（later_rule 只有一份規則）')
  if (e.passerby !== undefined) {
    if (!Array.isArray(e.passerby) || e.passerby.length === 0 || e.passerby.length > 50) p.push('passerby 要是 1～50 個名字的陣列')
    else if (!e.passerby.every((n) => isText(n) && Array.from(n).length <= 20)) p.push('passerby 的每個名字要是 20 字以內的字串')
  }
  if (e.feed_max !== undefined && !(isSafeInt(e.feed_max) && e.feed_max >= 1 && e.feed_max <= 500)) p.push('feed_max 要是 1～500 的整數')
  if (e.knows_affinity !== undefined && !(isSafeInt(e.knows_affinity) && e.knows_affinity >= -100 && e.knows_affinity <= 100)) p.push('knows_affinity 要是 −100～100 的整數')
  return p
}

/** 現在生效的規則：資料 later_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function laterRules(k: Pick<Kernel, 'content'>): LaterRules {
  const d = DEFAULT_LATER_RULES
  const out: LaterRules = { passerby: [...d.passerby], feed_max: d.feed_max, knows_affinity: d.knows_affinity }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return out
  if (Array.isArray(e.passerby) && e.passerby.length > 0 && e.passerby.length <= 50 && e.passerby.every((n) => isText(n) && Array.from(n).length <= 20)) out.passerby = [...(e.passerby as string[])]
  if (isSafeInt(e.feed_max) && e.feed_max >= 1 && e.feed_max <= 500) out.feed_max = e.feed_max
  if (isSafeInt(e.knows_affinity) && e.knows_affinity >= -100 && e.knows_affinity <= 100) out.knows_affinity = e.knows_affinity
  return out
}

// ---- 狀態的讀寫（壞形狀當沒有；回傳的是新物件） ----

const nat = (v: unknown): number => (isSafeInt(v) && v > 0 ? v : 0)

function readAudience(v: unknown): Audience | undefined {
  if (!isRecord(v)) return undefined
  const a: Audience = {}
  if (isText(v.knows)) a.knows = v.knows
  if (isText(v.district)) a.district = v.district
  return a.knows !== undefined || a.district !== undefined ? a : undefined
}

function readSpec(v: unknown): FeedSpec | null {
  if (!isRecord(v) || !isText(v.who) || !FEED_AS.includes(v.as as FeedAs) || typeof v.text !== 'string') return null
  const audience = readAudience(v.audience)
  return {
    who: v.who, as: v.as as FeedAs, text: v.text,
    ...(typeof v.delay_hours === 'number' && Number.isFinite(v.delay_hours) && v.delay_hours > 0 ? { delay_hours: v.delay_hours } : {}),
    ...(audience ? { audience } : {}), ...(v.adult === true ? { adult: true as const } : {}),
  }
}

function readRow(v: unknown): LaterRow | null {
  if (!isRecord(v) || !isSafeInt(v.seq) || !isSafeInt(v.at) || !isText(v.npc)) return null
  const feed = Array.isArray(v.feed) ? v.feed.map(readSpec).filter((s): s is FeedSpec => s !== null) : []
  const flags: Record<string, FlagValue> = {}
  if (isRecord(v.flags)) for (const [key, val] of Object.entries(v.flags)) if (Object.hasOwn(v.flags, key) && key !== '__proto__' && ['boolean', 'number', 'string'].includes(typeof val)) flags[key] = val as FlagValue
  const st = isRecord(v.state) && isText(v.state.name) && typeof v.state.hours === 'number' && Number.isFinite(v.state.hours) && v.state.hours > 0 ? { name: v.state.name, hours: v.state.hours } : undefined
  const ev = isRecord(v.event) && isText(v.event.id) ? { id: v.event.id, ...(typeof v.event.p === 'number' && Number.isFinite(v.event.p) ? { p: v.event.p } : {}) } : undefined
  const effects = Array.isArray(v.effects) ? v.effects.filter((e): e is Effect => isRecord(e) && typeof e.kind === 'string') : []
  return {
    seq: v.seq, at: v.at, npc: v.npc,
    ...(isText(v.life) ? { life: v.life } : {}), ...(feed.length > 0 ? { feed } : {}), ...(st ? { state: st } : {}),
    ...(Object.keys(flags).length > 0 ? { flags } : {}), ...(ev ? { event: ev } : {}),
    ...(v.requires !== undefined ? { requires: JSON.parse(JSON.stringify(v.requires)) as unknown } : {}),
    ...(isSafeInt(v.repeat_days) && v.repeat_days > 0 ? { repeat_days: v.repeat_days } : {}),
    ...(effects.length > 0 ? { effects: JSON.parse(JSON.stringify(effects)) as Effect[] } : {}),
    ...(isStrings(v.tags) && v.tags.length > 0 ? { tags: [...v.tags] } : {}),
  }
}

function readPost(v: unknown): FeedPost | null {
  if (!isRecord(v) || !isSafeInt(v.seq) || !isSafeInt(v.at) || !isText(v.who) || !FEED_AS.includes(v.as as FeedAs) || typeof v.text !== 'string') return null
  const audience = readAudience(v.audience)
  return {
    seq: v.seq, at: v.at, who: v.who, as: v.as as FeedAs, text: v.text,
    ...(isText(v.name) ? { name: v.name } : {}), ...(audience ? { audience } : {}), ...(v.adult === true ? { adult: true as const } : {}),
    ...(isStrings(v.tags) && v.tags.length > 0 ? { tags: [...v.tags] } : {}),
  }
}

/** 讀 state.ext.later：沒有、或形狀不對的部分當成空的。 */
export function readLater(state: Pick<GameState, 'ext'>): LaterState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const queue = (Array.isArray(r.queue) ? r.queue : []).map(readRow).filter((x): x is LaterRow => x !== null)
  const posts = (Array.isArray(r.posts) ? r.posts : []).map(readPost).filter((x): x is FeedPost => x !== null)
  return { queue, posts, seq: Math.max(nat(r.seq), ...queue.map((x) => x.seq), ...posts.map((x) => x.seq)) }
}

/** 寫回的值（ext 變更用）。 */
export const laterValue = (s: LaterState): LaterState => JSON.parse(JSON.stringify(s)) as LaterState

// ---- 時間 ----

/** `at: { day_offset, slot }` 指到哪一刻（總分鐘）：那一天（照時段的算法，深夜跨午夜算前一天的最後一段）的那個時段開始。 */
export function slotStartMinutes(time: GameTime, rules: Kernel['timeRules'], dayOffset: number, slot: SegmentId): number {
  const day = segmentDayOf(time, rules) + dayOffset
  return (day - 1) * MINUTES_PER_DAY + (rules.dawnHour + SEGMENT_IDS.indexOf(slot) * SEGMENT_HOURS) * 60
}

// ---- 格式 ----

const LATER_KEYS = ['kind', 'asked', 'after_hours', 'at', 'npc', 'life', 'feed', 'state', 'flags', 'event', 'requires', 'repeat_days', 'effects', 'tags']
const FEED_KEYS = ['kind', 'asked', 'who', 'as', 'text', 'delay_hours', 'audience', 'adult', 'tags']
const SPEC_KEYS = FEED_KEYS.filter((f) => f !== 'kind' && f !== 'asked' && f !== 'tags')
export const MAX_TEXT = 300
const MAX_DELAY_HOURS = 24 * 365
const isHours = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_DELAY_HOURS

type Cond = Condition & { kind: string }
const FLAG_KEYS = ['flags', 'flags_any', 'flags_none']
const isFlagNeed = (v: unknown): v is { flags?: string[]; flags_any?: string[]; flags_none?: string[] } =>
  isRecord(v) && typeof v.kind !== 'string' && Object.keys(v).length > 0 && Object.keys(v).every((f) => FLAG_KEYS.includes(f))

/** requires 展開成一串條件（flags／flags_any／flags_none 的簡寫換成核心的 flag 條件；格式不對的略過，載入時已經擋過）。 */
export function conditionsOf(requires: unknown): Cond[] {
  if (requires === undefined || requires === null) return []
  const out: Cond[] = []
  for (const r of Array.isArray(requires) ? requires : [requires]) {
    if (isFlagNeed(r)) {
      for (const f of r.flags ?? []) out.push({ kind: 'flag', key: f })
      if (r.flags_any && r.flags_any.length > 0) out.push({ kind: 'any', of: r.flags_any.map((f) => ({ kind: 'flag', key: f })) })
      for (const f of r.flags_none ?? []) out.push({ kind: 'not', of: { kind: 'flag', key: f } })
    } else if (isRecord(r) && typeof r.kind === 'string') out.push(r as Cond)
  }
  return out
}

function requiresProblems(k: Pick<Kernel, 'conditions'>, requires: unknown, path: string): string[] {
  const list = Array.isArray(requires) ? requires : [requires]
  const p: string[] = []
  list.forEach((r, i) => {
    const at = Array.isArray(requires) ? `${path}[${i}]` : path
    if (isFlagNeed(r)) {
      for (const f of FLAG_KEYS) if (r[f as 'flags'] !== undefined && !isStrings(r[f as 'flags'])) p.push(`${at}.${f} 要是旗標的陣列`)
    } else if (!isRecord(r)) p.push(`${at}：要是條件（物件）`)
    else p.push(...k.conditions.validate(r, at))
  })
  return p
}

export function audienceProblems(v: unknown, path: string): string[] {
  if (!isRecord(v)) return [`${path} 要是 { knows? , district? }`]
  const p: string[] = []
  const keys = Object.keys(v)
  if (keys.length === 0) p.push(`${path} 至少寫 knows 或 district 其中一個`)
  for (const key of keys) {
    if (key !== 'knows' && key !== 'district') p.push(`${path}.${key}：只有 knows、district`)
    else if (!isText(v[key])) p.push(`${path}.${key} 要是字串`)
  }
  return p
}

/** 一則貼文的欄位（feed 效果與 later.feed 的每一則共用）。 */
export function specProblems(raw: Record<string, unknown>, path: string, closed: readonly string[]): string[] {
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!closed.includes(key)) p.push(`${path}.${key}：沒有這個欄位（可以寫的：${closed.filter((f) => f !== 'kind' && f !== 'asked').join('、')}）`)
  if (!isText(raw.who)) p.push(`${path}.who 要是發文的人（角色 id，或 passerby）`)
  if (!FEED_AS.includes(raw.as as FeedAs)) p.push(`${path}.as 要是 ${FEED_AS.join(' 或 ')}`)
  if (!(isText(raw.text) && Array.from(raw.text).length <= MAX_TEXT)) p.push(`${path}.text 要是 ${MAX_TEXT} 字以內的一句話`)
  if (raw.delay_hours !== undefined && !(typeof raw.delay_hours === 'number' && Number.isFinite(raw.delay_hours) && raw.delay_hours >= 0 && raw.delay_hours <= MAX_DELAY_HOURS)) p.push(`${path}.delay_hours 要是 0～${MAX_DELAY_HOURS} 的小時數`)
  if (raw.audience !== undefined) p.push(...audienceProblems(raw.audience, `${path}.audience`))
  if (raw.adult !== undefined && raw.adult !== true && raw.adult !== false) p.push(`${path}.adult 要是 true 或 false`)
  if (raw.tags !== undefined && !isStrings(raw.tags)) p.push(`${path}.tags 要是字串的陣列`)
  return p
}

export const feedProblems = (raw: Record<string, unknown>): string[] => specProblems(raw, '', FEED_KEYS).map((m) => m.replace(/^\./, ''))

/** 效果 later 的欄位（格式；引用的事件、條件、affinity 的細節問各自的登錄表）。 */
export function laterProblems(k: Pick<Kernel, 'conditions' | 'effects'>, raw: Record<string, unknown>, ctx: Parameters<Kernel['effects']['validate']>[1]): string[] {
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!LATER_KEYS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：${LATER_KEYS.filter((f) => f !== 'kind' && f !== 'asked').join('、')}）`)
  // 時間：二選一
  const hasHours = raw.after_hours !== undefined, hasAt = raw.at !== undefined
  if (hasHours === hasAt) p.push('after_hours 與 at 要寫其中一個（二選一）')
  else if (hasHours && !isHours(raw.after_hours)) p.push(`after_hours 要是大於 0、不超過 ${MAX_DELAY_HOURS} 的小時數`)
  else if (hasAt) {
    const a = raw.at
    if (!isRecord(a)) p.push('at 要是 { day_offset, slot }')
    else {
      if (!(isSafeInt(a.day_offset) && a.day_offset >= 0 && a.day_offset <= 365)) p.push('at.day_offset 要是 0～365 的整數')
      if (!SEGMENT_IDS.includes(a.slot as SegmentId)) p.push(`at.slot 要是時段 id（${SEGMENT_IDS.join('、')}）`)
      for (const key of Object.keys(a)) if (key !== 'day_offset' && key !== 'slot') p.push(`at.${key}：只有 day_offset、slot`)
    }
  }
  if (!isText(raw.npc)) p.push('npc 要是固定 NPC 的 id（$a、$b 在事件結算時已經換成 id）')
  if (raw.life !== undefined && !(isText(raw.life) && Array.from(raw.life).length <= 200)) p.push('life 要是 200 字以內的一句近況')
  if (raw.feed !== undefined) {
    if (!Array.isArray(raw.feed) || !raw.feed.every(isRecord) || raw.feed.length > 10) p.push('feed 要是貼文（物件）的陣列，最多 10 則')
    else raw.feed.forEach((f, i) => p.push(...specProblems(f, `feed[${i}]`, SPEC_KEYS)))
  }
  if (raw.state !== undefined) {
    const s = raw.state
    if (!isRecord(s)) p.push('state 要是 { name, hours }')
    else {
      if (!(isText(s.name) && Array.from(s.name).length <= 20)) p.push('state.name 要是 20 字以內的字串')
      if (!isHours(s.hours)) p.push('state.hours 要是大於 0、不超過一年的小時數')
      for (const key of Object.keys(s)) if (key !== 'name' && key !== 'hours') p.push(`state.${key}：只有 name、hours`)
    }
  }
  if (raw.flags !== undefined) {
    const f = raw.flags
    const keys = isStrings(f) ? f : isRecord(f) ? Object.keys(f) : null
    if (keys === null || keys.length === 0) p.push('flags 要是旗標鍵的陣列，或 { 鍵: 值 }')
    else {
      if (isRecord(f)) for (const [key, v] of Object.entries(f)) if (!['boolean', 'number', 'string'].includes(typeof v) || (typeof v === 'number' && !Number.isFinite(v))) p.push(`flags.${key} 要是布林、數字或字串`)
      // later 的旗標不用來推進任務（DATA 第 4 節）：劇情的旗標（story: 開頭）整筆擋下
      for (const key of keys) if (key.startsWith('story:')) p.push(`flags：later 的旗標不用來推進任務，story: 開頭的「${key}」不能寫`)
    }
  }
  if (raw.event !== undefined) {
    const e = raw.event
    if (!isRecord(e) || !isText(e.id)) p.push('event 要是 { id, p? }')
    else {
      if (e.p !== undefined && !(typeof e.p === 'number' && Number.isFinite(e.p) && e.p >= 0 && e.p <= 1)) p.push('event.p 要是 0～1 的數字')
      for (const key of Object.keys(e)) if (key !== 'id' && key !== 'p') p.push(`event.${key}：只有 id、p`)
      // 事件查得到：有人註冊 event_seed 就問它（長出來的事件要在資料裡）
      if (k.effects.has('event_seed')) p.push(...k.effects.validate([{ kind: 'event_seed', id: e.id, ...(e.p !== undefined ? { p: e.p } : {}) }], ctx, 'event').map((m) => m.replace(/^event\[0\]/, 'event')))
    }
  }
  if (raw.requires !== undefined) p.push(...requiresProblems(k, raw.requires, 'requires'))
  if (raw.repeat_days !== undefined && !(isSafeInt(raw.repeat_days) && raw.repeat_days >= 1 && raw.repeat_days <= 365)) p.push('repeat_days 要是 1～365 的整數')
  if (raw.effects !== undefined) {
    if (raw.repeat_days === undefined) p.push('effects 只有帶 repeat_days 的 later 可以寫（唯一的例外：每週重複的，而且只收 affinity）')
    if (!Array.isArray(raw.effects) || raw.effects.length === 0 || !raw.effects.every(isRecord)) p.push('effects 要是效果（物件）的陣列')
    else {
      raw.effects.forEach((e, i) => { if (e.kind !== 'affinity') p.push(`effects[${i}].kind：later 的 effects 只收 affinity（拿到 ${JSON.stringify(e.kind)}）`) })
      if (raw.effects.every((e) => e.kind === 'affinity') && k.effects.has('affinity')) p.push(...k.effects.validate(raw.effects, ctx, 'effects'))
    }
  }
  if (raw.tags !== undefined && !isStrings(raw.tags)) p.push('tags 要是字串的陣列')
  if (!['life', 'feed', 'state', 'flags', 'event', 'effects'].some((f) => raw[f] !== undefined)) p.push('life、feed、state、flags、event、effects 至少要寫一個（沒有後續就不用排）')
  return p
}
