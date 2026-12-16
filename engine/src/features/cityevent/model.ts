// L6 功能 cityevent 的資料與純函式：內容種類 city_event 的格式、狀態的形狀（state.ext.cityevent）、視圖。
// 規格：dev/work/0cs-1-city-events.md（「二、格式」「介面（0cs 第 0 波定）」）；LIFE 8.2（13 件城市的大事）；EVENTS 165；OPINION 5.3；DATA 14.5。
//
// 內容種類 city_event（owner cityevent，不可蓋；一件大事一筆）：
//   { id, name, text, notice?, announce_days?(0～14，預設 3), days(1～14 或 [最少, 最多]), districts?, states?, start?, cooldown_days?(預設 30), soon_flags?, opinion_card?, tags? }
//   start { when?, chance?, every_days?, first_day?, cooldown_days? }：沒寫 start 的大事只能由效果 city_event 開。
//
// 狀態 state.ext.cityevent：{ soon: { [id]: { at, starts } }, on: { [id]: { from, until } }, last: { [id]: 結束的日子 } }（日子都是 state.time.day；只經由報告裡的 ext 變更寫）。
// 旗標（state.flags；不加 story: 前綴）：預告中 city_event:<id>:soon 與 soon_flags、進行中 city_event:<id>；結束兩種都清掉。

import type { Condition, ContentEntry, GameState, Kernel } from '../../core'
import { hash32, isRecord, isSafeInt } from '../../core'

export const OWNER = 'cityevent'
export const KIND = 'city_event'
export const EXT = 'cityevent'
export const SOON_ACTION = 'cityevent.soon'
export const START_ACTION = 'cityevent.start'
export const END_ACTION = 'cityevent.end'
/** 觸發點：where 帶 event（大事的 id）與 phase（soon、on、end） */
export const POINT = 'city_event'
export const DEFAULT_ANNOUNCE_DAYS = 3
export const DEFAULT_COOLDOWN_DAYS = 30
export const MAX_ANNOUNCE_DAYS = 14
export const MAX_DAYS = 14
/** 一次時間跨好幾天最多補幾天 */
export const MAX_CATCH_UP = 3
export const DEFAULT_NOTICE = '{name}再過 {days} 天。'

export type Phase = 'soon' | 'on'
export type ConditionPhase = Phase | 'any'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

// ---- 內容 ----

export interface CityStateRow {
  state: string
  district?: string
  vars?: Record<string, string>
}

export interface CityStart {
  when?: Condition
  chance?: number
  every_days?: number
  first_day?: number
  cooldown_days?: number
}

export interface CityEventEntry extends ContentEntry {
  name: string
  text: string
  notice?: string
  announce_days?: number
  days: number | [number, number]
  districts?: string[]
  states?: CityStateRow[]
  start?: CityStart
  cooldown_days?: number
  soon_flags?: string[]
  opinion_card?: string
  tags?: string[]
}

const inRange = (v: unknown, lo: number, hi: number): v is number => isSafeInt(v) && v >= lo && v <= hi

function closed(raw: Record<string, unknown>, keys: string[], at: string): string[] {
  return Object.keys(raw).filter((key) => !keys.includes(key)).map((key) => `${at}${key}：沒有這個欄位`)
}

/** city_event 一筆的格式（欄位、型別、範圍；引用的 id 與條件由 refs、ready 查）。 */
export function eventProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是一段文字（玩家看得到的名字）')
  if (!isText(e.text)) p.push('text 要是一段文字（大事進行中顯示的一兩句）')
  if (e.notice !== undefined && !isText(e.notice)) p.push('notice 要是一段文字（預告的句子；可以用 {name}、{days}）')
  if (e.announce_days !== undefined && !inRange(e.announce_days, 0, MAX_ANNOUNCE_DAYS)) p.push(`announce_days 要是 0～${MAX_ANNOUNCE_DAYS} 的整數`)
  const d = e.days
  if (Array.isArray(d)) {
    if (!(d.length === 2 && d.every((x) => inRange(x, 1, MAX_DAYS)))) p.push(`days 寫範圍時要是 [最少, 最多]，兩個 1～${MAX_DAYS} 的整數`)
    else if ((d[0] as number) > (d[1] as number)) p.push('days 的最少不能大於最多')
  } else if (!inRange(d, 1, MAX_DAYS)) p.push(`days 要是 1～${MAX_DAYS} 的整數，或 [最少, 最多]`)
  if (e.districts !== undefined && !(isTextList(e.districts) && e.districts.length > 0)) p.push('districts 要是區的 id 的陣列（至少一區；沒寫是全城）')
  if (e.states !== undefined) {
    if (!Array.isArray(e.states)) p.push('states 要是 [{ state, district?, vars? }]')
    else {
      e.states.forEach((row, i) => {
        const at = `states[${i}]`
        if (!isRecord(row)) return void p.push(`${at} 要是 { state, district?, vars? }`)
        p.push(...closed(row, ['state', 'district', 'vars'], `${at}.`))
        if (!isText(row.state)) p.push(`${at}.state 要是區域狀態的 id`)
        if (row.district !== undefined && !isText(row.district)) p.push(`${at}.district 要是區的 id`)
        if (row.vars !== undefined && !(isRecord(row.vars) && Object.values(row.vars).every(isText))) p.push(`${at}.vars 要是 { 變數: 選項 id }`)
        if (row.district === undefined && !(isTextList(e.districts) && e.districts.length > 0)) p.push(`${at} 沒寫 district，大事要有 districts（沒寫 district 的狀態套到大事的每一區）`)
      })
    }
  }
  if (e.start !== undefined) {
    const s = e.start
    if (!isRecord(s)) p.push('start 要是 { when?, chance?, every_days?, first_day?, cooldown_days? }')
    else {
      p.push(...closed(s, ['when', 'chance', 'every_days', 'first_day', 'cooldown_days'], 'start.'))
      if (s.when !== undefined && !(isRecord(s.when) && typeof s.when.kind === 'string')) p.push('start.when 要是條件（{ kind, … }）')
      if (s.chance !== undefined && !(isNum(s.chance) && s.chance > 0 && s.chance <= 1)) p.push('start.chance 要是大於 0、最多 1 的數字')
      if (s.every_days !== undefined && !inRange(s.every_days, 1, 3650)) p.push('start.every_days 要是 1～3650 的整數')
      if (s.first_day !== undefined && !inRange(s.first_day, 1, 100000)) p.push('start.first_day 要是 1 以上的整數')
      if (s.cooldown_days !== undefined && !inRange(s.cooldown_days, 0, 3650)) p.push('start.cooldown_days 要是 0～3650 的整數')
    }
  }
  if (e.cooldown_days !== undefined && !inRange(e.cooldown_days, 0, 3650)) p.push('cooldown_days 要是 0～3650 的整數')
  if (e.soon_flags !== undefined && !isTextList(e.soon_flags)) p.push('soon_flags 要是旗標的陣列（預告期間多立的旗標）')
  if (e.opinion_card !== undefined && !isText(e.opinion_card)) p.push('opinion_card 要是城市事件卡（city_card）的 id')
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是題材標籤 id 的陣列')
  return p
}

/** 格式合格的大事，照 id 排序（格式壞的不會進登錄表；這裡再擋一次，內容載入前後都能呼叫）。 */
export function cityEvents(k: Pick<Kernel, 'content'>): CityEventEntry[] {
  if (!k.content.hasKind(KIND)) return []
  return k.content.list<CityEventEntry>(KIND).filter((e) => eventProblems(e).length === 0).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export const announceDaysOf = (e: CityEventEntry): number => e.announce_days ?? DEFAULT_ANNOUNCE_DAYS
export const cooldownOf = (e: CityEventEntry): number => e.start?.cooldown_days ?? e.cooldown_days ?? DEFAULT_COOLDOWN_DAYS

/** 這件大事這一次開始時擲出的天數（只看種子、大事、開始那天）。 */
export function rollDays(seed: number, e: CityEventEntry, day: number): number {
  if (typeof e.days === 'number') return e.days
  const [lo, hi] = e.days
  return lo + ((hash32(seed, 'city_event', e.id, day, 'days') >>> 0) % (hi - lo + 1))
}

/** 這一天擲中 chance 嗎（同一個種子、大事、日子同一個結果）。 */
export const chanceHit = (seed: number, e: CityEventEntry, day: number, chance: number): boolean => chance >= 1 || (hash32(seed, 'city_event', e.id, day, 'start') >>> 0) / 4294967296 < chance

export const fill = (template: string, vars: Record<string, string | number>): string => template.replace(/\{(\w+)\}/g, (_m, name: string) => String(vars[name] ?? ''))
export const noticeText = (e: CityEventEntry, days: number): string => fill(e.notice ?? DEFAULT_NOTICE, { name: e.name, days })

/** 一個條件（任何深度的 all、any、not）裡寫到的城市大事 id。 */
export function eventRefsOf(cond: unknown, out: string[] = []): string[] {
  if (!isRecord(cond)) return out
  if (cond.kind === 'all' || cond.kind === 'any') {
    if (Array.isArray(cond.of)) for (const c of cond.of) eventRefsOf(c, out)
  } else if (cond.kind === 'not') eventRefsOf(cond.of, out)
  else if (cond.kind === 'city_event') {
    const ids = Array.isArray(cond.event) ? cond.event : [cond.event]
    for (const id of ids) if (isText(id)) out.push(id)
  }
  return out
}

// ---- 狀態 ----

export interface CityEventState {
  soon: Record<string, { at: number; starts: number }>
  on: Record<string, { from: number; until: number }>
  last: Record<string, number>
}

export const blankCityEvents = (): CityEventState => ({ soon: {}, on: {}, last: {} })

/** 讀 state.ext.cityevent：沒有、或形狀不對的部分當成空的（回傳的是複製品）。 */
export function readCityEvents(state: Pick<GameState, 'ext'>): CityEventState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = blankCityEvents()
  if (isRecord(r.soon)) for (const [id, v] of Object.entries(r.soon)) if (isRecord(v) && isSafeInt(v.at) && isSafeInt(v.starts)) out.soon[id] = { at: v.at, starts: v.starts }
  if (isRecord(r.on)) for (const [id, v] of Object.entries(r.on)) if (isRecord(v) && isSafeInt(v.from) && isSafeInt(v.until)) out.on[id] = { from: v.from, until: v.until }
  if (isRecord(r.last)) for (const [id, v] of Object.entries(r.last)) if (isSafeInt(v)) out.last[id] = v
  return out
}

/** 把狀態寫成一筆 ext 變更。 */
export const writeChange = (s: CityEventState): { op: 'ext'; key: string; value: Record<string, unknown> } => ({ op: 'ext', key: EXT, value: s as unknown as Record<string, unknown> })

// ---- 旗標 ----

export const soonFlag = (id: string): string => `city_event:${id}:soon`
export const onFlag = (id: string): string => `city_event:${id}`

// ---- 視圖 ----

export interface CityEventView {
  id: string
  name: string
  text: string
  phase: Phase
  /** 預告中是離開始還有幾天、進行中是離結束還有幾天 */
  days_left: number
  /** 哪幾區；沒寫是空陣列（全城） */
  districts: string[]
}

/** 預告中與進行中的大事（照 id 排序）；介面與牆報用。純函式。 */
export function cityEventsView(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext' | 'time'>): CityEventView[] {
  const s = readCityEvents(state)
  const out: CityEventView[] = []
  for (const e of cityEvents(k)) {
    const soon = s.soon[e.id]
    const on = s.on[e.id]
    if (!soon && !on) continue
    out.push({
      id: e.id, name: e.name, text: e.text, phase: on ? 'on' : 'soon',
      days_left: Math.max(0, on ? on.until - state.time.day : soon!.starts - state.time.day), districts: [...(e.districts ?? [])],
    })
  }
  return out
}

/** 現在進行中而且寫了 opinion_card 的第一件（照 id 排序）的卡；沒有是 null。 */
export function opinionCardNow(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext'>): string | null {
  const s = readCityEvents(state)
  for (const e of cityEvents(k)) if (s.on[e.id] && e.opinion_card !== undefined) return e.opinion_card
  return null
}
