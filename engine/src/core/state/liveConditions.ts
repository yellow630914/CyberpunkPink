// L3 狀態核心：角色身上「還沒過期」的狀況的共用讀法（M7-engine-B；EVENTS 2.4、2.4.1 節；dev/adr/0038）。
//
// actor.conditions 是狀況的唯一來源：一筆 { id, until?, by?, note? }，until（總分鐘）沒寫是一直在、寫了就是「到那一刻為止」。
// 過期的那一筆在被誰清掉之前還留在陣列裡，所以讀的人一律看 until > 現在（features/condition 的 time.passed 會清掉自己表上的）。
//
// 暫時的習慣 habit:<傾向>（EVENTS 2.4 節那一行）：一週內那個傾向標籤視為「有」，那一類的蠱惑與事件權重 × HABIT_WEIGHT_MULT。
// 讀傾向的功能（lewd 的條件 tendency_tag、lure、導演的事件權重）各自問 habitTags，不 import 狀態的功能（功能之間不互相 import）。

import type { GameState, GameTime } from '../types'
import { isRecord } from '../util/sanitize'
import { toMinutes } from '../util/time'

/** 暫時的習慣的 id 前綴：habit:<傾向標籤的 id>。 */
export const HABIT_PREFIX = 'habit:'
/** 有習慣時，那一類的蠱惑與事件的權重乘幾倍（EVENTS 2.4 節）。 */
export const HABIT_WEIGHT_MULT = 2

export interface LiveCondition {
  id: string
  until?: number
  by?: string
  note?: string
}

const minutesOf = (now: number | GameTime): number => (typeof now === 'number' ? now : toMinutes(now))

/** 這個人身上還沒過期的狀況（照陣列的順序；同一個 id 只取第一筆）。沒有這個人是空陣列。now 是總分鐘數或一個時間。純函式。 */
export function liveConditions(state: Pick<GameState, 'actors'>, actor: string, now: number | GameTime): LiveCondition[] {
  const a = Object.hasOwn(state.actors, actor) ? state.actors[actor] : undefined
  if (!a || !Array.isArray(a.conditions)) return []
  const at = minutesOf(now)
  const seen = new Set<string>()
  const out: LiveCondition[] = []
  for (const c of a.conditions) {
    if (!isRecord(c) || typeof c.id !== 'string' || seen.has(c.id)) continue
    if (c.until !== undefined && !(typeof c.until === 'number' && c.until > at)) continue
    seen.add(c.id)
    out.push({ id: c.id, ...(typeof c.until === 'number' ? { until: c.until } : {}), ...(typeof c.by === 'string' ? { by: c.by } : {}), ...(typeof c.note === 'string' ? { note: c.note } : {}) })
  }
  return out
}

/** 這個人身上有沒有還沒過期的某個狀況。 */
export const hasLiveCondition = (state: Pick<GameState, 'actors'>, actor: string, id: string, now: number | GameTime): boolean =>
  liveConditions(state, actor, now).some((c) => c.id === id)

/** 這個人身上還沒過期的暫時習慣：傾向標籤的 id（照順序、不重複）。 */
export function habitTags(state: Pick<GameState, 'actors' | 'time'>, actor: string | null | undefined): string[] {
  if (!actor) return []
  return liveConditions(state, actor, state.time).flatMap((c) => (c.id.startsWith(HABIT_PREFIX) && c.id.length > HABIT_PREFIX.length ? [c.id.slice(HABIT_PREFIX.length)] : []))
}

/** 這個人現在有沒有這個傾向的暫時習慣。 */
export const hasHabit = (state: Pick<GameState, 'actors' | 'time'>, actor: string | null | undefined, tag: string): boolean => habitTags(state, actor).includes(tag)
