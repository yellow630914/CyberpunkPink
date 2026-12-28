// L6 功能 quest：讀檔時開著的任務點不在了（v0.1.7 SD-3）。
// 視窗存的是線與任務點的 id；存檔之後線或任務點從內容裡拿掉了，視窗畫不出來，活動 quest 又擋著別的事。
// 讀檔時和孤兒搬家（index.ts 的 orphanChanges）同一筆變更收掉視窗；線還在的，線的進度留著、照樣進行中。save.repair 那一份報告多一句是哪一步（report.before）。

import type { Kernel } from '../../core'
import { OWNER, questEntry, readStore } from './model'
import type { QuestStore } from './model'
import { titleOfEntry } from './nodes'

/** 開著的視窗指到的任務點在這份內容裡不在了：線的名字（線也不在了用 id）；沒有開著、還在的是 null。 */
export function lostWindow(k: Pick<Kernel, 'content'>, store: QuestStore): string | null {
  const w = store.window
  if (!w) return null
  const e = questEntry(k, w.quest)
  if (!e) return w.quest
  return (Array.isArray(e.nodes) ? e.nodes : []).some((n) => (n as { id?: unknown }).id === w.node) ? null : titleOfEntry(e)
}

export function installLostWindow(k: Kernel): void {
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const name = draft.action === 'save.repair' ? lostWindow(k, readStore(state)) : null
    return name === null ? undefined : { changes: [], lines: [`任務「${name}」正在做的那一步在這份內容裡找不到了（多半是拿掉或改過世界包），已經收起來。`] }
  })
}
