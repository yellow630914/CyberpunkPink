// L6 功能 bills 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3；dev/adr/0030 第二節）。
//   bills:overdue  欠繳週數大於 0：期限是下一個週一（下一次結算）；body 寫還沒併成債的欠款
//   bills:held     人在副本裡，到期的週一先記著還沒結（readBills(...).due 不是空的）：期限是最早的那一個；出了副本就結
// 都不擋路。唯讀。

import type { GameState, Kernel, PendingEntry } from '../../core'
import { nextMondayMinutes, readBills } from './model'

export function pendingAnswer(k: Pick<Kernel, 'timeRules'>, state: GameState): PendingEntry[] {
  const b = readBills(state)
  const out: PendingEntry[] = []
  if (b.overdue > 0) {
    out.push({
      id: 'bills:overdue', kind: 'bill', title: `帳單欠繳 ${b.overdue} 週`, ...(b.arrears > 0 ? { body: `還有 ${b.arrears} 的欠款沒補上。` } : {}),
      blocking: false, due: nextMondayMinutes(k, state),
    })
  }
  if (b.due.length > 0) {
    out.push({ id: 'bills:held', kind: 'bill', title: `有 ${b.due.length} 個週一的帳還沒結`, body: '出了副本就結。', blocking: false, due: b.due[0]! })
  }
  return out
}
