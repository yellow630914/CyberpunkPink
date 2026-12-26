// L6 功能 director：讀檔時開著的那一件事件不在了（v0.1.7 SD-3）。
// 事件視窗存的是事件的 id、版本、第幾段；存檔之後那一件事件（或它的那個版本、那一段）從內容裡拿掉或改掉了，畫視窗與選選項都會丟錯，活動 event 又擋著別的事。
// 讀檔時（save.loaded）收掉那一件，導演自己的紀錄（冷卻、看過的、排隊的）原樣留著；save.repair 那一份報告多一句是哪一件（report.before）。
// 內容整筆存在存檔裡的（open.inline：掃橋、戰敗、升階、被俘）不靠內容，不會不見。收著等成人場景做完的（after_scene）也看：放開之後一樣會卡住。

import type { GameState, Kernel } from '../../core'
import type { EventBodyFields } from './body'
import { resolveBody } from './body'
import { EVENT_KIND, OWNER, directorOf } from './model'
import { openChange, readOpen } from './run'

/** 開著的事件在這份內容裡打不開了：它的名字（查不到用 id）；打得開、沒有開著的是 null。 */
export function lostEvent(k: Pick<Kernel, 'content'>, state: GameState): string | null {
  const open = readOpen(directorOf(state).open)
  if (!open) return null
  const entry = open.inline ? (open.inline as EventBodyFields) : k.content.get<EventBodyFields>(EVENT_KIND, open.event)
  if (!entry) return open.event
  const body = resolveBody(entry, open.version)
  if (typeof body !== 'string' && body.stages[open.stage]) return null
  return typeof entry.name === 'string' && entry.name ? entry.name : open.event
}

export function installLostEvent(k: Kernel): void {
  k.hooks.on('save.loaded', OWNER, ({ state }) => (lostEvent(k, state) !== null ? [openChange(state, null)] : undefined))
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const name = draft.action === 'save.repair' ? lostEvent(k, state) : null
    return name === null ? undefined : { changes: [], lines: [`開著的事件「${name}」在這份內容裡找不到了（多半是拿掉或改過世界包），已經收起來。`] }
  })
}
