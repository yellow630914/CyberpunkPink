// L6 功能 quest：期限（M6-quest-run；DATA 14.5「期限」、14.11；dev/adr/0021 W30）。
//
// 期限寫在任務點上，一條線最多一個：
//   days        從旗標 from 立起的那一刻算滿 days 天（總分鐘；立起時引擎記在 clocks[from]）。沒有立起之前沒有壓力（任務點照 requires 開著）。
//   city_event  綁在城市的大事上：大事開始之後到結束之前開著；沒有人註冊城市大事的條件時當作沒有開始（任務點不開，載入時警告）。
// on_expire：「wait」這一次作廢、等下一次（days 沒有下一次，維持關著）；或一個結果（結算它，close: true 才關掉那一點）。
// 這裡只放資料的讀法與純函式；到期怎麼結算在 run.ts 的 tick。

import type { Condition, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import type { Outcome } from './convert'
import { convertOutcome } from './convert'
import type { ActiveQuest } from './model'
import { nowMinutes, questRules } from './model'

export type Deadline =
  | { kind: 'days'; from: string; days: number; wait: boolean; outcome: Outcome | null }
  | { kind: 'city_event'; events: string[]; wait: boolean; outcome: Outcome | null }

/** 期限在存檔 clocks 裡記「這一點的大事已經開始」的鍵（城市大事版）。 */
export const cityClock = (nodeId: string): string => `city:${nodeId}`

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 讀資料裡的 deadline（載入檢查早就擋掉了壞的：壞的是 null）。 */
export function deadlineOf(k: Kernel, raw: unknown): Deadline | null {
  if (!isRecord(raw)) return null
  const wait = raw.on_expire === 'wait'
  const outcome = !wait && raw.on_expire !== undefined ? convertOutcome(k, raw.on_expire, { refs: false, expire: true }).outcome : null
  if (raw.kind === 'days') {
    if (!isText(raw.from) || typeof raw.days !== 'number' || !(raw.days > 0)) return null
    return { kind: 'days', from: raw.from, days: raw.days, wait, outcome }
  }
  if (raw.kind === 'city_event') {
    const ids = (Array.isArray(raw.event) ? raw.event : [raw.event]).filter(isText)
    return ids.length > 0 ? { kind: 'city_event', events: ids, wait, outcome } : null
  }
  return null
}

/** 城市大事現在有沒有在發生（任一個）；沒有人註冊 city_event 條件就是沒有。 */
export function cityEventOn(k: Kernel, state: GameState, events: readonly string[]): boolean {
  if (!k.conditions.kinds().includes('city_event')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }
  const conds: Condition[] = events.map((event) => ({ kind: 'city_event', event }))
  return k.conditions.test(conds.length === 1 ? conds[0]! : { kind: 'any', of: conds }, ctx)
}

export type Gate = 'ok' | 'expired' | 'notyet'

/** 期限讓這一點開不開著：ok 開著；expired 過了；notyet 還沒開始（城市大事還沒來、或已經過了）。 */
export function deadlineGate(k: Kernel, state: GameState, a: Pick<ActiveQuest, 'clocks' | 'expired'>, nodeId: string, d: Deadline): Gate {
  if (a.expired?.[nodeId] !== undefined) return 'expired'
  if (d.kind === 'days') {
    const clock = a.clocks[d.from]
    if (clock === undefined) return 'ok'
    return nowMinutes(state) - clock >= d.days * 1440 ? 'expired' : 'ok'
  }
  return cityEventOn(k, state, d.events) ? 'ok' : 'notyet'
}

/** 到期的總分鐘（只有 days 而且計時開始了才有）。 */
export function deadlineEnd(a: Pick<ActiveQuest, 'clocks'>, d: Deadline): number | null {
  if (d.kind !== 'days') return null
  const clock = a.clocks[d.from]
  return clock === undefined ? null : clock + d.days * 1440
}

/** 剩幾天（進位到整天；到期當天算 1，過了是 0）。只有 days 而且計時開始了才有。 */
export function remainingDays(state: GameState, a: Pick<ActiveQuest, 'clocks'>, d: Deadline): number | null {
  const end = deadlineEnd(a, d)
  if (end === null) return null
  return Math.max(0, Math.ceil((end - nowMinutes(state)) / 1440))
}

export interface DeadlineView {
  kind: 'days' | 'city_event'
  /** days：剩幾天 */
  remaining_days?: number
  /** city_event：大事的名字 */
  event_name?: string
  /** 到期前 urgent_days 天起標紅（city_event 沒有倒數，不標） */
  urgent: boolean
}

/** 給日誌與地圖標記用的期限（還沒開始計時的 days 與已經過了的不給）。 */
export function deadlineView(k: Kernel, state: GameState, a: Pick<ActiveQuest, 'clocks' | 'expired'>, nodeId: string, d: Deadline): DeadlineView | null {
  if (deadlineGate(k, state, a, nodeId, d) !== 'ok') return null
  if (d.kind === 'days') {
    const left = remainingDays(state, a, d)
    if (left === null) return null
    return { kind: 'days', remaining_days: left, urgent: left <= questRules(k).urgent_days }
  }
  const id = d.events[0]!
  const e = k.content.hasKind('city_event') ? (k.content.get('city_event', id) as { name?: unknown } | undefined) : undefined
  return { kind: 'city_event', event_name: isText(e?.name) ? e.name : id, urgent: false }
}
