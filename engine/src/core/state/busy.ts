// L3 狀態核心：共用的狀況 busy（這個人這一週在忙別的事）的讀法（M5 收尾修正批；MEDIA 4.5、DOWNTIME 4.3 與 7.11、FIXER 第 7 節：一個人一週只做一件事）。
//
// 派工（away）、店面的店長（home）、頻道的編制（channel）都放 busy，原因寫成「他已經在 ○○ 忙了」：放的人在 actor.condition 帶 by（哪個功能放的）與 note
// （給玩家看的「在忙什麼」，一個名詞片語，最長 BUSY_NOTE_MAX 字）；三個功能判斷「這個人現在能不能」都問 busyBy，不各寫各的。
// 沒有 by、note 的舊 busy（舊存檔、別的功能放的）照舊有效：busyBy 回 {}。

import type { GameState, GameTime } from '../types'
import { isRecord } from '../util/sanitize'
import { toMinutes } from '../util/time'

/** 共用的狀況 id。 */
export const BUSY = 'busy'
/** note 最長幾個字。 */
export const BUSY_NOTE_MAX = 40

export interface BusyInfo {
  /** 哪個功能放的；舊的 busy 沒有 */
  by?: string
  /** 給玩家看的「在忙什麼」（名詞片語）；舊的 busy 沒有 */
  note?: string
}

/**
 * 這個人身上沒過期的 busy：回 { by?, note? }（舊的 busy 沒有這兩個欄位時是 {}）；沒有 busy、已經過期（until 到了）、沒有這個人是 null。
 * now 是總分鐘數，或一個時間（GameTime）。純函式。
 */
export function busyBy(state: Pick<GameState, 'actors'>, id: string, now: number | GameTime): BusyInfo | null {
  const a = Object.hasOwn(state.actors, id) ? state.actors[id] : undefined
  if (!a || !Array.isArray(a.conditions)) return null
  const at = typeof now === 'number' ? now : toMinutes(now)
  const c = a.conditions.find((x) => isRecord(x) && x.id === BUSY && (x.until === undefined || x.until > at))
  if (!c) return null
  return { ...(typeof c.by === 'string' && c.by ? { by: c.by } : {}), ...(typeof c.note === 'string' && c.note ? { note: c.note } : {}) }
}
