// L6 功能 defeat 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3）。
// 等著選的戰敗（defeatOf 不是 null）一列：id defeat:<戰鬥 id>、kind defeat、擋路、沒有期限、ref 是那一場戰鬥。唯讀。

import type { GameState, Kernel, PendingEntry } from '../../core'
import { KIND, defeatOf } from './model'
import type { DefeatEventEntry } from './model'

export function pendingAnswer(k: Pick<Kernel, 'content'>, state: GameState): PendingEntry[] {
  const p = defeatOf(state)
  if (!p) return []
  const entry = k.content.hasKind(KIND) ? k.content.get<DefeatEventEntry>(KIND, p.event) : undefined
  const name = typeof entry?.name === 'string' && entry.name.trim() ? entry.name : null
  return [{
    id: `defeat:${p.battle}`, kind: 'defeat', title: name ? `${name}：還沒決定怎麼收場` : '戰敗之後的事還沒決定', blocking: true, due: null, ref: p.battle,
  }]
}
