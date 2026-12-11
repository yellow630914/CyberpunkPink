// L6 功能 rest 的資料與純函式：內容的型別與格式檢查、規則（內建的預設加資料蓋掉）、狀態的形狀（state.ext.rest）、睡處的查詢。
// 規格：DOWNTIME 第 1、2 節（2.1 喘口氣、2.2 睡一覺、2.3 睡在哪裡）；EVENTS 3.1 節（rest、sleep_out、home）；CORE_RULES 4.1、4.2 節；dev/adr/0016 第六節；dev/work/M2-rest-housing.md。
// 住處（residence、租與退、房租、欠繳與換鎖）在 M5-home-base 搬到 features/home；這裡問條件 at_home、has_home、home_level、home_locked 決定「睡在自己的住處」。
//
// 不碰登錄表（登記在 index.ts）。
//
// 內容種類：
//   rest_rule   { id: 'default', ... }：蓋掉下面 DEFAULT_REST_RULES 的數字（deposit_weeks、lock_weeks、rent_order 三個鍵已經搬到 home_rule：這裡不再有、舊資料還寫著時 ruleWarnings 給一句警告，不擋載入）
//   facility_type 多讀的欄位（種類本身是 world 的）：sleep: { rate: 0～1 的回復率, cost: 一晚的價錢 }

import type { ContentEntry, GameState, GameTime, Kernel, SegmentId, TimeRules } from '../../core'
import { isRecord, isSafeInt, segmentOf, toMinutes } from '../../core'

export const OWNER = 'rest'
/** state.ext 的鍵 */
export const EXT = 'rest'
export const RULE_KIND = 'rest_rule'
export const BLOCK_KIND = 'block'
/** 衍生數值：睡一覺的回復率再加這麼多個百分點（基礎 0，−50～100；藥的被動效果加 provider；家的舒適度走掛點 rest.sleep_bonus，因為它要看這一覺睡在哪） */
export const SLEEP_RECOVER_PCT = 'sleep_recover_pct'
/** 衍生數值：休息（睡一覺、喘口氣）回的生命值再多幾 %（M7-perk-stats；特質「好得快」+50）：回的量 × (1 + n ÷ 100)，無條件捨去。−90～200 */
export const REST_HEAL_PCT = 'rest_heal_pct'
/** 衍生數值：不在自己的住處睡時，感載只退 (100 + n)%（M7-perk-stats；缺陷「認床」−50）。−100～0 */
export const REST_LOAD_AWAY_PCT = 'rest_load_away_pct'
export const FACILITY_TYPE_KIND = 'facility_type'
export type Pool = 'cred' | 'cash'
export type Level = 0 | 1 | 2 | 3
export const LEVELS: readonly Level[] = [0, 1, 2, 3]
export const POOL_NAME: Record<Pool, string> = { cred: '帳戶', cash: '現金' }

export interface SleepDef {
  /** 回復率：生命值上限的幾成（0～1） */
  rate: number
  /** 一晚的價錢 */
  cost: number
  /** 醫療床：睡在這裡算傷口處理過（診所的病床；旅館、潛艙店不寫）。沒寫是 false */
  treated?: boolean
}

// ---- 規則 ----

export interface RestRules {
  /** 喘口氣花幾分鐘（DOWNTIME 2.1：1 小時） */
  breath_minutes: number
  /** 喘口氣回的生命值是 breath_hp ＋ mod(體格)，最少 breath_hp_min */
  breath_hp: number
  breath_hp_min: number
  /** 兩次睡一覺之間，前幾次喘口氣回生命值 */
  breath_heals: number
  /** 預設睡一覺花幾分鐘（8 小時）；也是「睡滿」的基準：睡得比它短，回復率按時數比例少回（4 小時回一半） */
  sleep_minutes: number
  /** 睡一覺可以選的時數（小時；0hs／0ht，使用者 2026-12-11：4、6、8）。預設的 sleep_minutes 不在裡面時自動算進去 */
  sleep_choices: number[]
  /** 上次睡醒之後要過幾小時才能再睡（使用者 2026-12-11：6 小時；存檔規則可改；先放在規則裡） */
  sleep_gap_hours: number
  /** 露宿的回復率 */
  wild_rate: number
  /** 自己的住處照等級的回復率 */
  home_rates: Record<string, number>
  /** 生命值低於這個比例而且沒有處理過：睡一覺最多回到這個比例（DOWNTIME 2.2 的「一半」） */
  hurt_ratio: number
}

export const DEFAULT_REST_RULES: RestRules = {
  breath_minutes: 60, breath_hp: 2, breath_hp_min: 1, breath_heals: 2,
  sleep_minutes: 480, sleep_choices: [4, 6, 8], sleep_gap_hours: 6,
  wild_rate: 0.1, home_rates: { 0: 0.25, 1: 0.55, 2: 0.6, 3: 0.6 }, hurt_ratio: 0.5,
}

const INT_FIELDS: Array<[keyof RestRules, number, number]> = [
  ['breath_minutes', 1, 1440], ['breath_hp', 0, 1000], ['breath_hp_min', 0, 1000], ['breath_heals', 0, 1000],
  ['sleep_minutes', 1, 1440], ['sleep_gap_hours', 0, 1000],
]
/** 睡一覺可選的時數：每個是 1～24 的整數小時 */
const isChoices = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.every((h) => isSafeInt(h) && h >= 1 && h <= 24)
const RATIO_FIELDS: Array<keyof RestRules> = ['wild_rate', 'hurt_ratio']

const isRatio = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 搬到 home_rule 的三個鍵（M5-data-rules；DOWNTIME 7.2、5.1 節）。 */
export const MOVED_RULE_KEYS = ['deposit_weeks', 'lock_weeks', 'rent_order'] as const

/** 舊資料包的 rest_rule 還寫著搬走的鍵時，每個鍵一句警告（不擋載入：舊資料才載得進來）。純函式。 */
export function ruleWarnings(e: Record<string, unknown>): string[] {
  return MOVED_RULE_KEYS.filter((key) => e[key] !== undefined).map((key) => `${RULE_KIND}/${String(e.id)}：${key} 這個鍵搬到 home_rule 了（rest 不再讀它；請改寫在 home_rule 裡，home 在 home_rule 沒寫時暫時還會退回讀這裡的值）。`)
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of INT_FIELDS) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  for (const key of RATIO_FIELDS) if (e[key] !== undefined && !isRatio(e[key])) p.push(`${key} 要是 0～1 的數字`)
  if (e.sleep_choices !== undefined && !isChoices(e.sleep_choices)) p.push('sleep_choices 要是 1～24 的整數小時組成的清單（至少一個）')
  if (e.home_rates !== undefined) {
    if (!isRecord(e.home_rates)) p.push('home_rates 要是 { 等級: 回復率 }（等級 0～3）')
    else {
      for (const [key, v] of Object.entries(e.home_rates)) {
        if (!(LEVELS as readonly number[]).includes(Number(key))) p.push(`home_rates.${key}：等級只有 0～3`)
        else if (!isRatio(v)) p.push(`home_rates.${key} 要是 0～1 的數字`)
      }
    }
  }
  return p
}

/** 現在生效的規則：資料 rest_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function restRules(k: Pick<Kernel, 'content'>): RestRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: RestRules = { ...DEFAULT_REST_RULES, sleep_choices: [...DEFAULT_REST_RULES.sleep_choices], home_rates: { ...DEFAULT_REST_RULES.home_rates } }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const key of Object.keys(out) as Array<keyof RestRules>) {
    if (e[key] === undefined || bad.has(key)) continue
    if (key === 'sleep_choices') out.sleep_choices = [...new Set(e.sleep_choices as number[])].sort((a, b) => a - b)
    else if (key === 'home_rates') {
      for (const [lv, v] of Object.entries(e.home_rates as Record<string, unknown>)) if ((LEVELS as readonly number[]).includes(Number(lv)) && isRatio(v)) out.home_rates[lv] = v
    } else (out[key] as unknown) = e[key]
  }
  return out
}

// ---- 內容的格式檢查 ----

export function sleepProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['sleep 要是 { rate, cost }']
  const p: string[] = []
  if (!isRatio(v.rate)) p.push('sleep.rate 要是 0～1 的數字（生命值上限的幾成）')
  if (!(isSafeInt(v.cost) && v.cost >= 0)) p.push('sleep.cost 要是 0 以上的整數')
  if (v.treated !== undefined && typeof v.treated !== 'boolean') p.push('sleep.treated 要是 true 或 false（醫療床：睡在這裡算傷口處理過）')
  return p
}

// ---- 狀態 ----

export interface RestState {
  /** 上次睡一覺做完的時間（總分鐘）；沒睡過是 null */
  lastSleep: number | null
  /** 上次睡一覺之後喘過幾次氣 */
  breaths: number
}

export const blankRest = (): RestState => ({ lastSleep: null, breaths: 0 })

/** 讀 state.ext.rest：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。舊存檔裡的 home 欄位由 features/home 在讀檔時搬走，這裡不看。 */
export function readRest(state: Pick<GameState, 'ext'>): RestState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  return { lastSleep: isSafeInt(r.lastSleep) && r.lastSleep >= 0 ? r.lastSleep : null, breaths: isSafeInt(r.breaths) && r.breaths > 0 ? r.breaths : 0 }
}

// ---- 查詢 ----

type Cx = Pick<Kernel, 'content'>

/** 現在站的設施有沒有 sleep（潛艙店的隔間、膠囊旅館）：回傳設施的名字與 sleep；不在設施上、或那種設施沒寫 sleep 回傳 null。 */
export function sleepFacilityAt(k: Cx, state: Pick<GameState, 'location'>): { name: string; type: string; sleep: SleepDef } | null {
  const { block, facility } = state.location
  if (!block || !facility) return null
  const b = k.content.get<ContentEntry & { facilities?: Record<string, { type?: unknown; name?: unknown }> }>(BLOCK_KIND, block)
  const f = b && isRecord(b.facilities) ? b.facilities[facility] : undefined
  if (!f || !isText(f.type)) return null
  const type = k.content.get<ContentEntry & { sleep?: unknown }>(FACILITY_TYPE_KIND, f.type)
  if (!type || type.sleep === undefined || sleepProblems(type.sleep).length > 0) return null
  const sleep = type.sleep as SleepDef
  return { name: isText(f.name) ? f.name : f.type, type: f.type, sleep: { rate: sleep.rate, cost: sleep.cost, ...(sleep.treated === true ? { treated: true } : {}) } }
}

/** 付一筆錢用哪一種：指定的就用指定的（不夠回 null）；沒指定先帳戶、不夠再現金。 */
export function payFor(money: GameState['money'], cost: number, want?: Pool, allowed: Pool[] = ['cred', 'cash']): Pool | null {
  if (cost <= 0) return want ?? allowed[0] ?? 'cred'
  const pools = want ? [want] : allowed
  return pools.find((p) => allowed.includes(p) && money[p] >= cost) ?? null
}

/** 生命值上限：有 max_hp 就用它；沒有人註冊時（只有核心的測試）照 CORE_RULES 4.1 節的 20 ＋ 體格 × 2。 */
export function maxHpOf(k: Pick<Kernel, 'stats'>, state: GameState, id: string): number {
  return k.stats.hasStat('max_hp') ? k.stats.stat(state, id, 'max_hp') : 20 + k.stats.effectiveAttr(state, id, 'body') * 2
}

/** 有沒有一個還沒到期的狀況（處理過 treated 之類）。 */
export function hasCondition(state: GameState, id: string, condition: string): boolean {
  const now = toMinutes(state.time)
  return !!state.actors[id]?.conditions.some((c) => c.id === condition && (c.until === undefined || c.until > now))
}

/** 把分鐘寫成「6 小時」「5 小時 30 分」「45 分」。 */
export function spanText(minutes: number): string {
  const m = Math.max(0, Math.ceil(minutes))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h === 0) return `${r} 分`
  return r === 0 ? `${h} 小時` : `${h} 小時 ${r} 分`
}

/** 睡一覺可選的時數（小時，由短到長）：規則的 sleep_choices，再把預設的 sleep_minutes 對應的時數算進去（預設不在清單裡也選得到）。 */
export function sleepHours(rules: Pick<RestRules, 'sleep_choices' | 'sleep_minutes'>): number[] {
  return [...new Set([...rules.sleep_choices, rules.sleep_minutes / 60])].filter((h) => Number.isFinite(h) && h > 0).sort((a, b) => a - b)
}

/** 睡醒時是一天的哪一段，寫成一句給玩家與正文看的話（不帶鐘點；清晨、上午、中午、下午、晚上、深夜）。 */
const WAKE_SLOT: Record<SegmentId, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '晚上', late: '深夜' }
export function wakeText(wake: GameTime, rules?: TimeRules): string {
  return `醒來時是${WAKE_SLOT[segmentOf(wake, rules)]}。`
}
