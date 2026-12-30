// studio/world：街頭事件的觸發時機和地點對不上（v0.1.9-hotfix I1）。
// 走進一般街區發 enter_block、走進橋接區發 enter_bridge，兩種都會發 walk；內海的街區三個都不發（features/world/arrive.ts 的 blockTrigger）。純函式，只看資料。

import type { ContentEntry } from '../../core'
import type { WorldProblem, WorldView } from './types'
import { findEntry, titleOf, winnerOf } from './view'

/** 街上的觸發時機；任務設計師的系列三個都寫，哪一種街區都遇得到（studio/designer/series/assemble.ts）。 */
export const STREET_TRIGGERS = ['enter_block', 'enter_bridge', 'walk'] as const
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** 編輯器的提醒：每一種時機在每一個寫的街區都不會發的事件。不算錯、不擋存。 */
export function neverHereWarnings(view: WorldView, event: ContentEntry): WorldProblem[] {
  const triggers = strings(event.triggers)
  const blocks = strings((event.where as { block?: unknown } | undefined)?.block).map((id) => findEntry(view, 'block', id))
  if (triggers.length === 0 || blocks.length === 0 || !triggers.every((t) => (STREET_TRIGGERS as readonly string[]).includes(t))) return []
  const kinds = blocks.map((b) => {
    const e = b && winnerOf(b).entry
    return !e ? undefined : typeof e.net_zone === 'string' ? 'net' : e.kind === 'bridge' ? 'bridge' : 'block'
  })
  const never = kinds.every((k) => k !== undefined && (k === 'net' || (!triggers.includes('walk') && !triggers.includes(k === 'bridge' ? 'enter_bridge' : 'enter_block'))))
  if (!never) return []
  const where = `「${blocks.map((b) => titleOf(undefined, winnerOf(b!).entry)).join('」「')}」`
  const msg = kinds.includes('net') ? `${where}有內海的街區，那裡不發生街頭的事件，這件事永遠不會發生：請換一個街區。`
    : kinds.includes('bridge') ? `${where}是橋接區，走進去算「走進橋接區」，這件事只在「走進一塊街區」時發生，所以永遠不會發生：觸發時機再加上「走進橋接區」。`
      : `${where}不是橋接區，這件事只在「走進橋接區」時發生，所以永遠不會發生：觸發時機再加上「走進一塊街區」。`
  return [{ level: 'warning', source: 'warning', code: 'never', path: 'triggers', msg }]
}
