// L6 功能 director 的資料與純函式：內容的格式、狀態的形狀、規則、篩選與權重、對外的檢視。不碰登錄表（登錄在 index.ts、走流程在 flow.ts）。
// 規格：EVENTS 第 1 節、2.1、2.2 節（欄位與條件）、第 3 節（導演）、第 6 節（內容篩選）、第 7 節（設定的樣子）；dev/adr/0016 第四、六節。

import type { ConditionCtx, ContentEntry, GameState, GameTime, Kernel } from '../../core'
import { HABIT_WEIGHT_MULT, clone, districtEventMult, fillPlaceholders, formatCtx, habitTags, isRecord, isSafeInt, toMinutes, usesPlaceholder } from '../../core'
import { castForVersion, eventOpenable, openVersions } from './cast'
import { usesRoleAttr, withRoleAttrs } from './roles'
import { SEAM_KINDS, dropIdleSeams, seamProblems } from './seams'
import type { Tokens } from './tokens'
import { tokensOf } from './tokens'
import type { Condition } from '../../core'

export const OWNER = 'director'
export const EXT = 'director'
export const SCOPE_KIND = 'event_scope'
export const RULE_KIND = 'event_rule'
export const EVENT_KIND = 'event'

/** 類型（EVENTS 3.5 節）：人情、麻煩、機會、傳聞、買賣、慾望。 */
export const CATEGORIES = ['favor', 'trouble', 'opportunity', 'rumor', 'trade', 'desire'] as const
export type EventCategory = (typeof CATEGORIES)[number]

/** 延後的事件、排隊的通知，沒有寫 defer_hours 時最多留幾小時（EVENTS 3.4 節：家園的上門「延後，最多 6 小時」）。 */
export const DEFAULT_DEFER_HOURS = 6
/** 一次跨過好幾天時，daily 與 weekly 各最多補幾次（取最近的幾次）。 */
export const MAX_CATCH_UP = 3

// ---- 內容：範圍、規則、事件 ----

export interface ScopeEntry extends ContentEntry {
  /** 觸發點 → 擲中的機率（0～1） */
  triggers: Record<string, number>
  /** 觸發點 → 編輯器選單上的名字（v0.1.9 E2d；沒寫的顯示原字）。只給編輯器看 */
  trigger_names?: Record<string, string>
  cooldown_hours?: number
  repeat_days?: number
  daily_cap?: number
  /** 小的先；沒有寫的不排順序（同一回合好幾個擲中時隨機留一個） */
  priority?: number
  lost?: 'drop' | 'defer'
  defer_hours?: number
  /** 副本進行中也擲（EVENTS 3.4 節：副本內只擲這種範圍；也不算在城裡每天的上限裡） */
  in_commission?: boolean
  /** 同一件委託裡，同一件事件不重複（EVENTS 3.3 節「單件不重複：同一件委託不重複」；不看天數，看副本的 id） */
  unique_in_commission?: boolean
  /**
   * 這個範圍的某個觸發點，事件在 triggers 裡寫的是另一個名字：{ pressure: 'stage' } 是壓力條跨過門檻那一擲（機率 15%）用的觸發點，
   * 事件寫的還是 stage（EVENTS 3.1 節：stage ＝ 每個階段開始；壓力條跨過 60）。key 與值都要在 triggers 的表裡。
   */
  events_as?: Record<string, string>
  /** 事件視窗擲檢定的人（M2-event-run 讀；導演只驗格式） */
  roller?: 'pc' | 'best'
  dc_plus?: number
}

/** 範圍補上預設值之後的樣子（導演內部用）。 */
export interface Scope {
  id: string
  triggers: Record<string, number>
  cooldown_hours: number
  repeat_days: number
  daily_cap: number | null
  priority: number | null
  lost: 'drop' | 'defer'
  defer_hours: number
  in_commission: boolean
  unique_in_commission: boolean
  events_as: Record<string, string>
}

/**
 * where 的一個值（M6-data-seams 第 3 項）：字串、數字或 true／false。觸發點帶的值照同樣的規則比（數字 2 對得上 '2'、true 對得上 'true'）：
 * 兩邊都換成字串再比，所以資料寫 `passing_ai: true` 或 `depth: 2` 都比得到觸發點的布林與數字。
 */
export type WhereValue = string | number | boolean

export interface EventEntry extends ContentEntry {
  scope: string
  triggers: string[]
  where?: Record<string, WhereValue | WhereValue[]>
  when?: { time?: string[]; weekday?: number[] }
  requires?: Condition | Condition[]
  weight?: number
  weight_mods?: Array<{ if: Condition; mult: number }>
  category?: EventCategory
  /** 要回應才能繼續（預設是）；false 是通知 */
  blocking?: boolean
  /**
   * 只由別的事件帶出來（M7-engine-G BM6；dev/adr/0052 第八節）：true 的不會被範圍的機率擲到，只有指示 chain 與效果 event_seed（長出來的那一回合）開得了。
   * triggers 仍要寫（event_seed 長出來之後等哪一個觸發點）
   */
  chain_only?: boolean
  /**
   * 保底一次（0it；EVENTS 2.1 節）：true 的事件，**requires、where、when、repeat_days 與內容篩選第一次全部成立的那一個觸發點**一定放行（不擲範圍的機率與冷卻），
   * 只保這一次：放行過（保底或隨機抽到，都算）就記在 state.ext.director.guaranteed，之後照原本的機率與 repeat_days。條件沒成立、被篩選關掉的不放行、不記。
   * 自己記得「答過了沒有」的（requires 有「還沒立某支旗標」，那支旗標由它自己的結果立起來；answerFlags）：還沒答過就再保一次，隔 GUARANTEE_AGAIN_DAYS 天。
   */
  guarantee_once?: boolean
  repeat_days?: number
  tags?: string[]
  adult?: boolean
  /** 通知的內文與效果（不擋的事件當場結算；擋住的事件內文由 M2-event-run 定） */
  text?: string
  effects?: Array<Record<string, unknown>>
  /** 動態牆的貼文與延遲的世界結果（DATA 第 4 節；M6-director-seams：結算那一刻換成效果 feed／later，有人註冊才接）。通知事件也收 */
  feed?: Array<Record<string, unknown>>
  later?: Array<Record<string, unknown>>
}

export interface EventRules {
  per_turn: { blocking: number; notices: number }
  city_daily_blocking: number
  category_recent: number
  category_penalty: number
}
/** 指示 start 可以開的活動的預設（M5-opinion-desk）：只有輿論戰。資料用 event_rule 的 startable 蓋掉（不放在 EventRules 裡：資料檔補上之前逐格對預設的測試不動）。 */
export const DEFAULT_STARTABLE: readonly string[] = ['opinion']
/** 照 EVENTS 第 7 節：每回合一件擋住的加兩則通知、城裡每天 8 件、記最近 6 件的類型、每次 ×0.35。 */
export const DEFAULT_EVENT_RULES: EventRules = { per_turn: { blocking: 1, notices: 2 }, city_daily_blocking: 8, category_recent: 6, category_penalty: 0.35 }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNat = (v: unknown): v is number => isSafeInt(v) && v >= 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

export function scopeProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isRecord(e.triggers)) p.push('triggers 要是 { 觸發點: 機率 }')
  else {
    for (const [point, prob] of Object.entries(e.triggers)) {
      if (!isText(point)) p.push('triggers 的觸發點要是字串')
      if (!(isNum(prob) && prob >= 0 && prob <= 1)) p.push(`triggers.${point}：機率要是 0～1 的數字`)
    }
  }
  if (e.cooldown_hours !== undefined && !(isNum(e.cooldown_hours) && e.cooldown_hours >= 0)) p.push('cooldown_hours 要是 0 以上的數字')
  if (e.repeat_days !== undefined && !isNat(e.repeat_days)) p.push('repeat_days 要是 0 以上的整數')
  if (e.daily_cap !== undefined && !(isSafeInt(e.daily_cap) && e.daily_cap >= 1)) p.push('daily_cap 要是 1 以上的整數')
  if (e.priority !== undefined && !isNum(e.priority)) p.push('priority 要是數字（小的先）')
  if (e.lost !== undefined && e.lost !== 'drop' && e.lost !== 'defer') p.push("lost 只能是 'drop' 或 'defer'")
  if (e.defer_hours !== undefined && !(isNum(e.defer_hours) && e.defer_hours > 0)) p.push('defer_hours 要是大於 0 的數字')
  if (e.in_commission !== undefined && typeof e.in_commission !== 'boolean') p.push('in_commission 要是 true 或 false')
  if (e.unique_in_commission !== undefined && typeof e.unique_in_commission !== 'boolean') p.push('unique_in_commission 要是 true 或 false')
  if (e.events_as !== undefined) {
    if (!isRecord(e.events_as) || Object.values(e.events_as).some((v) => !isText(v))) p.push('events_as 要是 { 觸發點: 事件寫的觸發點 }')
    else if (isRecord(e.triggers)) {
      for (const [from, to] of Object.entries(e.events_as)) {
        if (e.triggers[from] === undefined) p.push(`events_as.${from}：這個觸發點不在 triggers 的表裡`)
        if (e.triggers[to as string] === undefined) p.push(`events_as.${from}：${String(to)} 不在 triggers 的表裡`)
      }
    }
  }
  if (e.roller !== undefined && e.roller !== 'pc' && e.roller !== 'best') p.push("roller 只能是 'pc' 或 'best'")
  p.push(...fightDefaultProblems(e.fight))
  if (e.dc_plus !== undefined && !isSafeInt(e.dc_plus)) p.push('dc_plus 要是整數')
  return p
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.per_turn !== undefined) {
    if (!isRecord(e.per_turn)) p.push('per_turn 要是 { blocking, notices }')
    else {
      // 同一時間只有一個事件視窗，所以擋住型的事件一回合最多一件
      if (e.per_turn.blocking !== undefined && !(e.per_turn.blocking === 0 || e.per_turn.blocking === 1)) p.push('per_turn.blocking 只能是 0 或 1（同一時間只有一個事件視窗）')
      if (e.per_turn.notices !== undefined && !isNat(e.per_turn.notices)) p.push('per_turn.notices 要是 0 以上的整數')
    }
  }
  if (e.city_daily_blocking !== undefined && !isNat(e.city_daily_blocking)) p.push('city_daily_blocking 要是 0 以上的整數')
  if (e.category_recent !== undefined && !isNat(e.category_recent)) p.push('category_recent 要是 0 以上的整數')
  if (e.category_penalty !== undefined && !(isNum(e.category_penalty) && e.category_penalty >= 0 && e.category_penalty <= 1)) p.push('category_penalty 要是 0～1 的數字')
  if (e.startable !== undefined && !isTextList(e.startable)) p.push('startable 要是活動種類的陣列（指示 start 可以開哪些活動）')
  p.push(...fightDefaultProblems(e.fight))
  return p
}

/**
 * 簡寫的戰鬥指示（沒寫 foes）的預設敵人組成（M7-engine-G BL7；dev/adr/0052 第五節）：event_scope 的 fight 先看（這一類事件），
 * 再看 event_rule 的 fight（全部事件），都沒寫是 DEFAULT_FIGHT_RANKS（BALANCE 的一般遭遇：2 雜兵＋1 精英）。
 */
export const DEFAULT_FIGHT_RANKS: readonly string[] = ['minion', 'minion', 'elite']
const FIGHT_RANK_IDS = ['minion', 'elite', 'boss']

function fightDefaultProblems(v: unknown): string[] {
  if (v === undefined) return []
  if (!isRecord(v)) return ['fight 要是 { ranks }（簡寫的戰鬥指示預設的敵人位階）']
  const extra = Object.keys(v).filter((key) => key !== 'ranks')
  if (extra.length > 0) return [`fight 只有 ranks（多了 ${extra.join('、')}）`]
  const r = v.ranks
  if (!Array.isArray(r) || r.length === 0 || r.length > 6 || !r.every((x) => FIGHT_RANK_IDS.includes(x as string))) return ['fight.ranks 要是 1～6 個位階的陣列（minion、elite、boss）']
  return []
}

/** 這件事件的簡寫戰鬥預設的敵人位階：範圍的 fight、規則的 fight、內建的預設（照這個順序）。 */
export function fightRanksFor(k: Pick<Kernel, 'content'>, scope: string | undefined): string[] {
  const s = scope ? k.content.get<ContentEntry & { fight?: unknown }>(SCOPE_KIND, scope) : undefined
  const r = k.content.get<ContentEntry & { fight?: unknown }>(RULE_KIND, 'default')
  for (const e of [s, r]) if (e && fightDefaultProblems(e.fight).length === 0 && isRecord(e.fight)) return [...(e.fight.ranks as string[])]
  return [...DEFAULT_FIGHT_RANKS]
}

/** 現在生效的規則：資料 event_rule/default 蓋掉內建的預設。 */
export function eventRules(k: Pick<Kernel, 'content'>): EventRules {
  const e = k.content.get<ContentEntry & Partial<EventRules>>(RULE_KIND, 'default')
  const d = DEFAULT_EVENT_RULES
  return {
    per_turn: { blocking: e?.per_turn?.blocking ?? d.per_turn.blocking, notices: e?.per_turn?.notices ?? d.per_turn.notices },
    city_daily_blocking: e?.city_daily_blocking ?? d.city_daily_blocking,
    category_recent: e?.category_recent ?? d.category_recent,
    category_penalty: e?.category_penalty ?? d.category_penalty,
  }
}

/** 指示 start 現在可以開哪些活動：資料 event_rule/default 的 startable，沒寫是預設（只有 opinion）。 */
export function startableActivities(k: Pick<Kernel, 'content'>): string[] {
  const e = k.content.get<ContentEntry & { startable?: unknown }>(RULE_KIND, 'default')
  return isTextList(e?.startable) ? [...e.startable] : [...DEFAULT_STARTABLE]
}

const normalScope = (e: ScopeEntry): Scope => ({
  id: e.id, triggers: { ...e.triggers },
  cooldown_hours: e.cooldown_hours ?? 0, repeat_days: e.repeat_days ?? 0, daily_cap: e.daily_cap ?? null, priority: e.priority ?? null,
  lost: e.lost ?? 'drop', defer_hours: e.defer_hours ?? DEFAULT_DEFER_HOURS, in_commission: e.in_commission === true,
  unique_in_commission: e.unique_in_commission === true, events_as: { ...(e.events_as ?? {}) },
})

/** 每個範圍（照內容載入的順序）。 */
export function scopesOf(k: Pick<Kernel, 'content'>): Scope[] {
  return k.content.list<ScopeEntry>(SCOPE_KIND).map(normalScope)
}

export function scopeOf(k: Pick<Kernel, 'content'>, id: string): Scope | undefined {
  const e = k.content.get<ScopeEntry>(SCOPE_KIND, id)
  return e ? normalScope(e) : undefined
}

// ---- 事件表頭的格式 ----

type Cx = Pick<Kernel, 'conditions'>

function conditionProblems(k: Cx, raw: unknown, path: string): string[] {
  if (Array.isArray(raw)) return raw.flatMap((c, i) => k.conditions.validate(c, `${path}[${i}]`))
  return k.conditions.validate(raw, path)
}

/** 事件的內文裡，每一筆沒寫 days 的 hostility_floor 的位置（一路找進 versions、stages、options、outcomes）。 */
export function floorWithoutDays(v: unknown, at = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => floorWithoutDays(x, `${at}[${i}]`))
  if (!isRecord(v)) return []
  const here = v.kind === 'hostility_floor' && v.days === undefined ? [at || '(根)'] : []
  return [...here, ...Object.entries(v).flatMap(([key, x]) => floorWithoutDays(x, at ? `${at}.${key}` : key))]
}

/**
 * 契約事件（範圍 contract）的下限一定要寫 days（EVENTS 2.4 節：戰敗與契約事件的 +10 版「必須寫持續天數」，沒寫的算格式錯誤）。
 * 不看 blocking：通知的 effects 也算。
 */
export function contractFloorProblems(e: Record<string, unknown>): string[] {
  if (e.scope !== 'contract') return []
  const { id: _id, scope: _scope, triggers: _triggers, ...body } = e
  void _id; void _scope; void _triggers
  return floorWithoutDays(body).map((where) => `${where}：契約事件的敵對值下限（hostility_floor）一定要寫 days（持續幾天，到期解除）`)
}

/** 事件表頭的格式（內文的檢查由 addEventBodyCheck 掛上去的函式管；範圍、觸發點與效果要看別的內容，在 directorProblems）。 */
export function eventProblems(k: Cx, e: Record<string, unknown>): string[] {
  const p: string[] = [...contractFloorProblems(e)]
  if (!isText(e.scope)) p.push('scope 要是範圍的 id')
  if (!(isTextList(e.triggers) && e.triggers.length > 0)) p.push('triggers 要是觸發點的陣列（至少一個）')
  if (e.where !== undefined) {
    if (!isRecord(e.where)) p.push('where 要是 { 鍵: 值或值的陣列 }')
    else for (const [key, v] of Object.entries(e.where)) if (!(isWhereValue(v) || (Array.isArray(v) && v.length > 0 && v.every(isWhereValue)))) p.push(`where.${key} 要是字串、數字、true／false，或它們的陣列`)
  }
  if (e.when !== undefined) {
    if (!isRecord(e.when)) p.push('when 要是 { time?, weekday? }')
    else {
      for (const key of Object.keys(e.when)) if (key !== 'time' && key !== 'weekday') p.push(`when.${key}：只有 time（時段）與 weekday（星期，0 是週一）`)
      p.push(...k.conditions.validate({ kind: 'time', ...(e.when.time !== undefined ? { segment: e.when.time } : {}), ...(e.when.weekday !== undefined ? { weekday: e.when.weekday } : {}) }, 'when'))
    }
  }
  if (e.requires !== undefined) p.push(...conditionProblems(k, e.requires, 'requires'))
  if (e.weight !== undefined && !(isNum(e.weight) && e.weight >= 0)) p.push('weight 要是 0 以上的數字')
  if (e.weight_mods !== undefined) {
    if (!Array.isArray(e.weight_mods)) p.push('weight_mods 要是 [{ if: 條件, mult }]')
    else {
      e.weight_mods.forEach((m, i) => {
        if (!isRecord(m)) return void p.push(`weight_mods[${i}]：要是 { if, mult }`)
        p.push(...k.conditions.validate(m.if, `weight_mods[${i}].if`))
        if (!(isNum(m.mult) && m.mult >= 0)) p.push(`weight_mods[${i}].mult 要是 0 以上的數字`)
      })
    }
  }
  if (e.category !== undefined && !(CATEGORIES as readonly unknown[]).includes(e.category)) p.push(`category 只能是 ${CATEGORIES.join('、')}`)
  if (e.blocking !== undefined && typeof e.blocking !== 'boolean') p.push('blocking 要是 true 或 false')
  if (e.repeat_days !== undefined && !isNat(e.repeat_days)) p.push('repeat_days 要是 0 以上的整數')
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是字串的陣列')
  if (e.adult !== undefined && typeof e.adult !== 'boolean') p.push('adult 要是 true 或 false')
  if (e.chain_only !== undefined && typeof e.chain_only !== 'boolean') p.push('chain_only 要是 true 或 false（true：只由 chain、event_seed 帶出來）')
  if (e.guarantee_once !== undefined && typeof e.guarantee_once !== 'boolean') p.push('guarantee_once 要是 true 或 false（true：條件第一次成立的那個觸發點一定放行一次）')
  if (e.guarantee_once === true && e.chain_only === true) p.push('guarantee_once 與 chain_only 不能同時寫（chain_only 的事件不由觸發點放行，保底沒有意義）')
  return p
}

// ---- 內文的檢查：留給 M2-event-run 再掛 ----

/** 內文檢查：回傳錯誤訊息。phase 是 load（載入這一筆時，只看這一筆）或 ready（所有內容都載入之後，可以查引用）。 */
export type EventBodyCheck = (k: Kernel, entry: EventEntry, phase: 'load' | 'ready') => string[]
const bodyChecks = new WeakMap<object, EventBodyCheck[]>()

/** 掛一個內文檢查（選項、檢定、結果的格式；M2-event-run 用）。每個核心各自的清單。 */
export function addEventBodyCheck(k: Kernel, fn: EventBodyCheck): void {
  bodyChecks.set(k, [...(bodyChecks.get(k) ?? []), fn])
}

export function runBodyChecks(k: Kernel, e: EventEntry, phase: 'load' | 'ready'): string[] {
  return (bodyChecks.get(k) ?? []).flatMap((fn) => fn(k, e, phase))
}

/** 通知（blocking: false）的內文：text 是一句話，effects 是效果的陣列。擋住型事件的內文不在這裡看。 */
export function noticeBodyProblems(e: Record<string, unknown>): string[] {
  if (e.blocking !== false) return []
  const p: string[] = []
  if (e.text !== undefined && !isText(e.text)) p.push('text 要是一句話')
  if (e.effects !== undefined && !(Array.isArray(e.effects) && e.effects.every(isRecord))) p.push('effects 要是效果（物件）的陣列')
  for (const key of SEAM_KINDS) if (e[key] !== undefined && !(Array.isArray(e[key]) && (e[key] as unknown[]).every(isRecord))) p.push(`${key} 要是 { ... } 的陣列`)
  return p
}

// ---- 狀態：state.ext.director ----

export interface Queued {
  event: string
  scope: string
  trigger: string
  /** 什麼時候排進去的（總分鐘） */
  from: number
  /** 到這一刻還沒放行就作廢（總分鐘） */
  until: number
  /** 觸發點帶來的代號（where 的字串值，例：faction；M6-data-seams，見 tokens.ts）；沒有是沒有這個欄位 */
  tokens?: Record<string, string>
  /** 找上家門的（討債、勢力上門；v0.1.7 F22）：等主角在自己的住處才放行；沒有是哪裡都行 */
  home?: true
}

export interface ScopeState {
  /** 冷卻到什麼時候（總分鐘）：這一刻之前不擲 */
  until: number
  /** 下面的 count 是哪一天的 */
  day: number
  /** 那一天放行了幾件 */
  count: number
}

export interface DirectorState {
  scopes: Record<string, ScopeState>
  /** 每件事上次放行的日子 */
  seen: Record<string, number>
  /** 最近放行的類型（舊的在前），最多 category_recent 個 */
  recent: string[]
  deferred: Queued[]
  notices: Queued[]
  /** 城裡這一天放行了幾件擋住型（不含副本內的範圍） */
  city: { day: number; blocking: number }
  /** 這一回合（key 是那個行動的報告 id）已經放行了幾件擋住型、幾則通知 */
  turn: { key: string; blocking: number; notices: number }
  /**
   * 現在這件委託（id 是委託的副本 id）裡已經放行過的事件（unique_in_commission 的範圍用）。換了一件委託就整份換掉，不留舊的；
   * 回到進去之前（撤退、失敗）時狀態整份回去，所以重來一趟不算「重複」。
   */
  in_commission?: { id: string; events: string[] }
  /**
   * 開著的那一件事件（事件視窗，M2-event-run 管；形狀見 run.ts 的 OpenEvent）。沒有開著的沒有這個欄位。
   * 導演自己不讀它，只在改寫 state.ext.director 時原樣帶著走（整份是一個 ext 變更，不帶就等於把事件視窗關掉）。
   */
  open?: Record<string, unknown>
  /**
   * 「長出來」的事件（效果 event_seed；W42）：那件事件下一次它的觸發點出現時直接放行（略過範圍的機率與冷卻、通知的每回合上限），放行一次就拿掉。
   * 不過期；沒有的時候沒有這個欄位（沒人用 event_seed 的存檔和以前逐位元組一樣）。
   */
  seeded?: Seeded[]
  /** 已經放行過的 guarantee_once 事件的 id（保底只送一次；0it）。沒有的時候沒有這個欄位。 */
  guaranteed?: string[]
  /**
   * 車上「看窗外」看過的站（M7-engine-followups-feature；ride.ts）：`<線>:<站>:<日>`，同一站同一天只看一次；只留今天的。沒有的時候沒有這個欄位。
   */
  looked?: string[]
}

/** 一筆「長出來」的事件。 */
export interface Seeded {
  id: string
  /** 什麼時候長出來的（總分鐘） */
  since: number
  /** 放行時帶著的代號（0js-A：同一條線再來的還是同一位，例 { a: <那位編輯的 id> }）；沒寫沒有這個欄位 */
  tokens?: Record<string, string>
}

export const emptyDirector = (): DirectorState => ({ scopes: {}, seen: {}, recent: [], deferred: [], notices: [], city: { day: 0, blocking: 0 }, turn: { key: '', blocking: 0, notices: 0 } })

const isQueued = (v: unknown): v is Queued => isRecord(v) && isText(v.event) && isText(v.scope) && typeof v.trigger === 'string' && isSafeInt(v.from) && isSafeInt(v.until)

/** 排隊的一筆讀回來：代號只留字串值（形狀不對的代號拿掉，那一筆照留）。 */
function readQueued(q: Queued): Queued {
  const out: Queued = { event: q.event, scope: q.scope, trigger: q.trigger, from: q.from, until: q.until, ...(q.home === true ? { home: true as const } : {}) }
  if (isRecord(q.tokens)) {
    const tokens = Object.fromEntries(Object.entries(q.tokens).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0))
    if (Object.keys(tokens).length > 0) out.tokens = tokens
  }
  return out
}

/** 讀 state.ext.director：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。 */
export function directorOf(state: Pick<GameState, 'ext'>): DirectorState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = emptyDirector()
  if (isRecord(r.scopes)) {
    for (const [id, s] of Object.entries(r.scopes)) if (isRecord(s) && isSafeInt(s.until) && isSafeInt(s.day) && isSafeInt(s.count)) out.scopes[id] = { until: s.until, day: s.day, count: s.count }
  }
  if (isRecord(r.seen)) for (const [id, day] of Object.entries(r.seen)) if (isSafeInt(day)) out.seen[id] = day
  if (Array.isArray(r.recent)) out.recent = r.recent.filter(isText)
  if (Array.isArray(r.deferred)) out.deferred = r.deferred.filter(isQueued).map(readQueued)
  if (Array.isArray(r.notices)) out.notices = r.notices.filter(isQueued).map(readQueued)
  if (isRecord(r.city) && isSafeInt(r.city.day) && isSafeInt(r.city.blocking)) out.city = { day: r.city.day, blocking: r.city.blocking }
  if (isRecord(r.turn) && typeof r.turn.key === 'string' && isSafeInt(r.turn.blocking) && isSafeInt(r.turn.notices)) out.turn = { key: r.turn.key, blocking: r.turn.blocking, notices: r.turn.notices }
  if (isRecord(r.open)) out.open = clone(r.open)
  if (Array.isArray(r.seeded)) {
    const rows = r.seeded.filter((x): x is Seeded => isRecord(x) && isText(x.id) && isSafeInt(x.since)).map((x) => {
      const tokens = isRecord(x.tokens) ? Object.fromEntries(Object.entries(x.tokens).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0)) : {}
      return { id: x.id, since: x.since, ...(Object.keys(tokens).length > 0 ? { tokens } : {}) }
    })
    if (rows.length > 0) out.seeded = rows
  }
  if (Array.isArray(r.guaranteed)) {
    const rows = r.guaranteed.filter(isText)
    if (rows.length > 0) out.guaranteed = rows
  }
  if (Array.isArray(r.looked)) {
    const rows = r.looked.filter(isText)
    if (rows.length > 0) out.looked = rows
  }
  if (isRecord(r.in_commission) && isText(r.in_commission.id) && isTextList(r.in_commission.events)) out.in_commission = { id: r.in_commission.id, events: [...r.in_commission.events] }
  return out
}

/** 現在「長出來」等著的事件（效果 event_seed 記的）。 */
export const seededOf = (state: Pick<GameState, 'ext'>): Seeded[] => (directorOf(state).seeded ?? []).map((x) => ({ ...x }))

/** 這個範圍在這一天放行了幾件。 */
export const scopeCountToday = (d: DirectorState, scope: string, day: number): number => (d.scopes[scope]?.day === day ? d.scopes[scope]!.count : 0)
/** 城裡這一天放行了幾件擋住型。 */
export const cityBlockingToday = (d: DirectorState, day: number): number => (d.city.day === day ? d.city.blocking : 0)

// ---- 篩選與權重 ----

const condCtx = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState): ConditionCtx => ({ state, stats: k.stats, timeRules: k.timeRules })

/** where 的一個值合不合格：非空字串、有限的數字、true／false。 */
export const isWhereValue = (v: unknown): v is WhereValue => isText(v) || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))

/** 比 where 用的寫法：字串原樣，數字與布林換成字串（2 → '2'、true → 'true'）；別的（物件、null）比不到。 */
const whereKey = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'boolean' ? String(v) : null)

/**
 * where 的每一個鍵對觸發點的 where 與 state.location（陣列是任一個）；鍵寫複數（blocks）時也認單數（block）。
 * 值換成字串再比（whereKey）：資料寫 true 比得到觸發點的 true，也比得到 'true'；寫 2 比得到 2 與 '2'。
 */
export function matchesWhere(where: EventEntry['where'], trigger: Record<string, unknown> | undefined, location: Record<string, unknown>): boolean {
  if (!where) return true
  for (const [key, want] of Object.entries(where)) {
    const pick = (src: Record<string, unknown> | undefined): unknown => src?.[key] ?? (key.endsWith('s') ? src?.[key.slice(0, -1)] : undefined)
    const actual = pick(trigger) ?? pick(location)
    if (actual === undefined || actual === null) return false
    const wants = (Array.isArray(want) ? want : [want]).map(whereKey)
    const actuals = (Array.isArray(actual) ? actual : [actual]).map(whereKey).filter((a): a is string => a !== null)
    if (!actuals.some((a) => wants.includes(a))) return false
  }
  return true
}

/** when：時段與星期（照核心的 time 條件：深夜跨過午夜算前一天）。 */
export function matchesWhen(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, when: EventEntry['when']): boolean {
  if (!when) return true
  const cond: Condition = { kind: 'time', ...(when.time !== undefined ? { segment: when.time } : {}), ...(when.weekday !== undefined ? { weekday: when.weekday } : {}) }
  return k.conditions.test(cond, condCtx(k, state))
}

/** 代號換成 id 用的表：這件事的代號加上 $pc（M7-engine-H BN14：requires 與 weight_mods 也換）。 */
const idsFor = (state: GameState, tokens: Tokens | undefined): Record<string, string> => ({ ...(tokens ?? {}), pc: state.pc ?? 'pc' })

/**
 * requires 換過代號再驗（M7-engine-H BN14；沒用到代號的照原樣驗；換不到的代號原樣留著，照舊不成立）。
 * $a.faction 這種屬性代號（M7-engine-I BP8）用到時才問 director.role（roles.ts）；ids 給了就用它（開事件時：登場角色 ＋ 代號）。
 */
export function requiresOk(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules' | 'hooks'>, state: GameState, requires: EventEntry['requires'], tokens?: Tokens, ids?: Record<string, string>): boolean {
  if (!requires) return true
  const raw = Array.isArray(requires) ? requires : [requires]
  const base = ids ?? idsFor(state, tokens)
  const list = usesPlaceholder(raw) ? fillPlaceholders(raw, usesRoleAttr(raw) ? withRoleAttrs(k, state, base) : base) : raw
  return list.every((c) => k.conditions.test(c, condCtx(k, state)))
}

/**
 * 這件事現在抽得到的版本（M7-engine-I IM5；dev/adr/0056 第一節）：內容篩選開得了（openVersions），而且版本物件寫的 requires 成立（代號照這件事的）。
 * 沒分版本的只有 default（事件本身的 requires 另外看）。
 */
export function versionsOpen(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules' | 'hooks'>, state: GameState, e: { versions?: unknown; cast?: readonly unknown[] }, tokens?: Tokens, ids?: Record<string, string>): string[] {
  const open = openVersions(state.rules, e as Parameters<typeof openVersions>[1])
  if (!isRecord(e.versions)) return open
  const vs = e.versions
  return open.filter((v) => {
    const req = isRecord(vs[v]) ? (vs[v] as { requires?: EventEntry['requires'] }).requires : undefined
    return req === undefined || requiresOk(k, state, req, tokens, ids)
  })
}

/**
 * cast 寫了 known 或 pick（認識的人、名冊上的人、停在門檻的人……）的每一位，現在都找得到人嗎（0lz：需要的人不在場就不抽）。
 * 找不到還開的話只會換臨時角色頂上，陌生人被寫成「認識的那個人」。其餘寫法（gen、npc、trigger）一律算有。純函式。
 */
export function castPresent(k: Pick<Kernel, 'hooks'>, state: GameState, e: { id: string; cast?: unknown; versions?: unknown }, version: string): boolean {
  for (const c of castForVersion(e as Parameters<typeof castForVersion>[0], version)) {
    const { role, carry: _carry, ...spec } = c as unknown as Record<string, unknown> & { role: string }
    if (spec.known === undefined && spec.pick === undefined) continue
    const found = k.hooks.run('director.cast', { state, event: e.id, role, spec: clone(spec) }).some((r) => typeof (r.result as { actor?: unknown } | undefined)?.actor === 'string')
    if (!found) return false
  }
  return true
}

/** 這件事現在抽得到的版本裡，有沒有一版要的人都在（castPresent）。 */
export function peopleHere(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules' | 'hooks'>, state: GameState, e: { id: string; cast?: unknown; versions?: unknown }, tokens?: Tokens): boolean {
  const open = e.versions === undefined ? ['default'] : versionsOpen(k, state, e as { versions?: unknown }, tokens)
  return open.some((v) => castPresent(k, state, e, v))
}

/**
 * 這件事的代號有幾組候選（M7-engine-H BN14、BO7；dev/adr/0054 第三節）：問掛點 director.bind。
 *   回答是陣列：幾組候選（管那個範圍的功能答；contract 答 contract）；所有陣列回答的候選照順序接起來。
 *   回答是一個物件：底子（發那個觸發點的功能答；world 在自己的觸發點答那一區的主要勢力 { faction }），疊在每一組候選的底下（後答的蓋掉先答的）。
 *   每一組 ＝ 底子 → 候選 → 觸發點 where 的代號（後面的蓋掉前面同名的）。沒有任何候選就只有「底子 ＋ where」那一組。
 * 照順序試，requires 過得了的第一組就是這件事的代號。
 */
export function bindCandidates(k: Pick<Kernel, 'hooks'>, state: GameState, scope: string, point: string, where: Record<string, unknown> | undefined, e: EventEntry): Tokens[] {
  const base = tokensOf(where) ?? {}
  let under: Tokens = {}
  const alts: Tokens[] = []
  for (const { result } of k.hooks.run('director.bind', { state, scope, point, ...(where ? { where: clone(where) } : {}), event: e })) {
    if (Array.isArray(result)) {
      for (const alt of result) {
        const t = tokensOf(alt)
        if (t) alts.push(t)
      }
    } else {
      const t = tokensOf(result)
      if (t) under = { ...under, ...t }
    }
  }
  return (alts.length > 0 ? alts : [{}]).map((alt) => ({ ...under, ...alt, ...base }))
}

/** 保底過、還沒答過的事件，隔幾天再保底一次（日子照作息算：跨過午夜還沒天亮算前一天）。 */
export const GUARANTEE_AGAIN_DAYS = 1

/** 這件事件的「答過了」旗標：requires 頂層（陣列或 all）寫了「還沒立」、而且它自己的結果會立起來的。選「先不要」「做別的」都不會立。純函式。 */
export function answerFlags(e: EventEntry): string[] {
  const { requires, ...body } = e
  const list = Array.isArray(requires) ? requires : isRecord(requires) && requires.kind === 'all' && Array.isArray(requires.of) ? (requires.of as unknown[]) : requires ? [requires] : []
  const asked = (list as unknown[]).flatMap((c) => (isRecord(c) && c.kind === 'not' && isRecord(c.of) && c.of.kind === 'flag' && isText(c.of.key) ? [c.of.key] : []))
  if (asked.length === 0) return []
  const raised = new Set<unknown>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk)
    else if (isRecord(v)) {
      if (v.kind === 'flag' && v.value === true) raised.add(v.key)
      Object.values(v).forEach(walk)
    }
  }
  walk(body)
  return asked.filter((key) => raised.has(key))
}

export interface EligibleOpts {
  /** 觸發點帶的 where */
  where?: Record<string, unknown>
  /** 現在（算 repeat_days 用）；沒給就是 state.time */
  at?: GameTime
  /** 不抽的事件 id（已經排在延後或通知佇列裡的） */
  exclude?: ReadonlySet<string>
  /** 資料以外的候選（掛點 director.pool 的回答換成的事件；M6-director-seams）：和資料裡的事件過同一條篩選 */
  extra?: readonly EventEntry[]
  /** 長出來的事件（event_seed）那一條路：只由別的事件帶出來的（chain_only）也收（M7-engine-G BM6） */
  seeded?: boolean
  /** 給了就只看這幾件（保底：只查 guarantee_once 還沒送過的；0it） */
  only?: ReadonlySet<string>
  /** 這幾件不看範圍預設的 repeat_days（保底過、還沒答過、又欠一次的）；事件自己寫了 repeat_days 的照看 */
  again?: ReadonlySet<string>
  /** 給了就記下每一件通過的事件綁到的代號（事件 id → 代號；M7-engine-H BN14）。沒有代號的不記 */
  bound?: Map<string, Tokens>
}

/** 這一次觸發，這個範圍的候選事件：scope 與觸發點對得上，過了內容篩選、不重複天數、where、when、requires。 */
export function eligibleEvents(k: Kernel, state: GameState, scope: Scope, point: string, o: EligibleOpts = {}): EventEntry[] {
  const d = directorOf(state)
  const day = (o.at ?? state.time).day
  // 事件寫的觸發點：有 events_as 的（壓力條那一擲）事件寫的是另一個名字，兩種寫法都收
  const as = scope.events_as[point]
  // 同一件委託不重複：現在進行中的委託（活動 commission 的 id）這一趟已經放行過的事件
  const commission = scope.unique_in_commission ? k.activity.active(state).find((a) => a.kind === 'commission')?.id : undefined
  const done = commission !== undefined && d.in_commission?.id === commission ? d.in_commission.events : []
  const all = o.extra && o.extra.length > 0 ? [...k.content.list<EventEntry>(EVENT_KIND), ...o.extra] : k.content.list<EventEntry>(EVENT_KIND)
  return all.filter((e) => {
    if (e.scope !== scope.id || !(e.triggers.includes(point) || (as !== undefined && e.triggers.includes(as)))) return false
    if (done.includes(e.id)) return false
    if (o.only && !o.only.has(e.id)) return false
    if (o.exclude?.has(e.id)) return false
    // 只由別的事件帶出來的（chain_only）：範圍的擲骰不抽，event_seed 長出來的那一條路（o.seeded）才收
    if (e.chain_only === true && o.seeded !== true) return false
    // 標籤被關掉、或登場角色的性別全被關掉（沒有一個版本開得了；M7-engine-A）
    if (!eventOpenable(state.rules, e)) return false
    // 長出來的事件（event_seed）略過冷卻（seed.ts：「略過範圍的機率與冷卻」）：repeat_days 是範圍的機率擲到它的冷卻，
    // 事件自己用 event_seed 重新排進去（接待失敗、下一班還會來）時不該被它擋 7 天（0i2 ③）
    const repeat = e.repeat_days ?? (o.again?.has(e.id) ? 0 : scope.repeat_days)
    const last = d.seen[e.id]
    if (o.seeded !== true && last !== undefined && day - last < repeat) return false
    if (!(matchesWhere(e.where, o.where, state.location as Record<string, unknown>) && matchesWhen(k, state, e.when))) return false
    // 代號（M7-engine-H BN14）：每一組候選換進 requires 再驗，過得了的第一組記下來
    for (const tokens of bindCandidates(k, state, scope.id, point, o.where, e)) {
      if (!requiresOk(k, state, e.requires, tokens)) continue
      // 分版本的事件：至少一版的 requires 成立（M7-engine-I IM5），而且那一版要認識的人（cast 的 known、pick）找得到（0lz）
      if (!peopleHere(k, state, e, tokens)) continue
      if (Object.keys(tokens).length > 0) o.bound?.set(e.id, tokens)
      return true
    }
    return false
  })
}

/** 主角現在在不在自己的住處（條件 at_home 由 home 註冊；沒裝就當在，不擋）。找上家門的事件等這個（v0.1.7 F22）。 */
export const atOwnHome = (k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState): boolean =>
  !k.conditions.kinds().includes('at_home') || k.conditions.test({ kind: 'at_home' }, condCtx(k, state))

/** 類型平衡：最近放行的 category_recent 件裡，這個類型出現過幾次，權重就 × category_penalty 幾次。 */
export function categoryFactor(k: Pick<Kernel, 'content'>, state: GameState, category: string | undefined): number {
  if (!category) return 1
  const rules = eventRules(k)
  const recent = rules.category_recent > 0 ? directorOf(state).recent.slice(-rules.category_recent) : []
  return rules.category_penalty ** recent.filter((c) => c === category).length
}

/**
 * 一件候選事件現在的權重 ＝ weight ×（成立的 weight_mods 的倍率）× 類型平衡 × 區域狀態的事件倍率 × 暫時習慣的倍率（tags 對上主角的 habit:<傾向>）。敵對值、豔名這類共通的修正寫在資料的 weight_mods 裡。
 * 區域狀態（火拼、扒手、祭典……的 events；EVENTS 3.7 節；dev/adr/0025）照主角所在的區與街區算：事件發生在主角身邊；沒有狀態是 1。
 */
export function eventWeight(k: Kernel, state: GameState, e: EventEntry, tokens?: Tokens): number {
  let w = e.weight ?? 1
  // weight_mods 的條件也換代號（M7-engine-H BN14）
  for (const m of e.weight_mods ?? []) if (k.conditions.test(usesPlaceholder(m.if) ? fillPlaceholders(m.if, usesRoleAttr(m.if) ? withRoleAttrs(k, state, idsFor(state, tokens)) : idsFor(state, tokens)) : m.if, condCtx(k, state))) w *= m.mult
  const mult = districtEventMult(k, state, { id: e.id, scope: e.scope, ...(e.category ? { category: e.category } : {}), ...(e.tags ? { tags: e.tags } : {}) })
  // 暫時的習慣 habit:<傾向>（EVENTS 2.4 節；M7-engine-B）：事件的 tags 有主角正在養的那個傾向標籤，權重 ×2（幾個習慣都對上也只乘一次）
  const habits = e.tags?.length ? habitTags(state, state.pc) : []
  const habit = habits.length > 0 && e.tags!.some((t) => habits.includes(t)) ? HABIT_WEIGHT_MULT : 1
  return w * categoryFactor(k, state, e.category) * mult * habit
}

// ---- 載入之後的整體檢查 ----

/**
 * 載入之後的整體檢查：scope 查得到、每個觸發點都在那個範圍的表裡、通知的效果格式對（效果要在內容都載入之後才查得到引用）、內文檢查（phase ready）。
 * 回傳問題的清單，每一條寫出是哪一件事件（空的就是沒問題）。
 */
export function directorProblems(k: Kernel): string[] {
  const p: string[] = []
  const ctx = formatCtx(k)
  for (const e of k.content.list<EventEntry>(EVENT_KIND)) {
    // 一件事件的檢查丟錯（引擎的檢查函式沒防到的情況）只算這一件的問題，其餘照查（M7-engine-H BN10、BO10）
    try {
      p.push(...readyProblemsOf(k, e, ctx))
    } catch (err) {
      p.push(`event/${e.id}：檢查這一件時出錯了（${err instanceof Error ? err.message : String(err)}）；這是引擎的問題，不是內容寫錯`)
    }
  }
  return p
}

/** 一件事件載入之後的檢查（directorProblems 的一件）。 */
function readyProblemsOf(k: Kernel, e: EventEntry, ctx: ReturnType<typeof formatCtx>): string[] {
  const p: string[] = []
  const scope = k.content.get<ScopeEntry>(SCOPE_KIND, e.scope)
  if (!scope) p.push(`event/${e.id}：scope ${e.scope} 查不到（沒有這個範圍）`)
  else for (const t of e.triggers) if (scope.triggers[t] === undefined) p.push(`event/${e.id}：觸發點 ${t} 不在範圍 ${e.scope} 的表裡（那個範圍的觸發點：${Object.keys(scope.triggers).join('、') || '沒有'}）`)
  if (e.blocking === false && e.effects !== undefined) p.push(...k.effects.validate(dropIdleSeams(k, e.effects), ctx, 'effects').map((m) => `event/${e.id}：${m}`))
  if (e.blocking === false) p.push(...seamProblems(k, e as unknown as Record<string, unknown>, '', ctx).map((m) => `event/${e.id}：${m}`))
  p.push(...runBodyChecks(k, e, 'ready').map((m) => `event/${e.id}：${m}`))
  return p
}

/** 事件裡沉溺單次的增量超過這個數字，在沉溺區裡會被夾到它（dev/adr/0022 F11；M6-trace-scope 的沉溺區單次上限）。 */
export const SINK_ZONE_STEP = 6

/** 一份事件資料裡所有沉溺增量的最大值（找 { kind: 'sink' | 'sink_floor' | 'actor.track'（track sink）, amount | delta }）；沒有是 0。 */
function maxSinkStep(v: unknown): number {
  if (Array.isArray(v)) return v.reduce<number>((m, x) => Math.max(m, maxSinkStep(x)), 0)
  if (!isRecord(v)) return 0
  let m = 0
  const sinky = v.kind === 'sink' || v.kind === 'sink_floor' || (v.kind === 'actor.track' && v.track === 'sink')
  if (sinky) for (const key of ['amount', 'delta']) if (isNum(v[key])) m = Math.max(m, v[key] as number)
  for (const x of Object.values(v)) m = Math.max(m, maxSinkStep(x))
  return m
}

/**
 * 載入之後的警告（不擋載入；Feature.warnings）：
 * (a) 範圍是 net 的事件沒寫 where：任何網內的觸發點都會抽到它；
 * (b) 事件的效果裡沉溺的增量大於 SINK_ZONE_STEP：沉溺區裡會被夾在單次上限。
 */
export function directorWarnings(k: Kernel): string[] {
  const out: string[] = []
  for (const e of k.content.list<EventEntry>(EVENT_KIND)) {
    if (e.scope === 'net' && (e.where === undefined || (isRecord(e.where) && Object.keys(e.where).length === 0))) {
      out.push(`event/${e.id}：範圍是 net 但沒寫 where（任何網內的觸發點都會抽到它；要限定哪一種網請寫 where）`)
    }
    const step = maxSinkStep(e)
    if (step > SINK_ZONE_STEP) out.push(`event/${e.id}：沉溺一次加 ${step}，大於 ${SINK_ZONE_STEP}（沉溺區裡會被夾在單次上限 ${SINK_ZONE_STEP}）`)
  }
  return out
}

// ---- 對外的檢視（介面與探針用） ----

export interface DirectorView {
  /** 延後的事件有幾件 */
  deferred: number
  /** 排隊等著的通知有幾則 */
  notices: number
  today: {
    day: number
    /** 今天各範圍加起來放行了幾件（擋住的加通知） */
    released: number
    /** 城裡今天放行了幾件擋住型（不含副本內的範圍；這個數字到 city_daily_blocking 就不再放行） */
    city_blocking: number
  }
  /** 每個放行過的範圍：冷卻還剩幾分鐘（0 是已經可以擲）、今天放行了幾件 */
  scopes: Record<string, { cooldown_left: number; today: number }>
}

export function directorView(state: GameState): DirectorView {
  const d = directorOf(state)
  const now = toMinutes(state.time)
  const day = state.time.day
  const scopes: DirectorView['scopes'] = {}
  let released = 0
  for (const [id, s] of Object.entries(d.scopes)) {
    const today = s.day === day ? s.count : 0
    released += today
    scopes[id] = { cooldown_left: Math.max(0, s.until - now), today }
  }
  return {
    deferred: d.deferred.filter((q) => q.until > now).length,
    notices: d.notices.filter((q) => q.until > now).length,
    today: { day, released, city_blocking: cityBlockingToday(d, day) },
    scopes,
  }
}
