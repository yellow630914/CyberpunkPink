// L6 功能 contract 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3）。
// 每一份契約裡狀態是 sent 或 doing 的指令一列：id contract:<指令 id>、kind contract、不擋路、期限是指令的 deadline、ref 是指令 id。
// forced（已被強制）不列。唯讀。

import type { GameState, PendingEntry } from '../../core'
import { ORDER_NAME, extOf } from './model'

export function pendingAnswer(state: GameState): PendingEntry[] {
  const x = extOf(state)
  const out: PendingEntry[] = []
  for (const c of [x.mine, ...Object.values(x.held)]) {
    if (!c) continue
    for (const o of c.queue) {
      if (o.state !== 'sent' && o.state !== 'doing') continue
      out.push({ id: `contract:${o.id}`, kind: 'contract', title: `${ORDER_NAME[o.kind]}（照做或抗拒）`, blocking: false, due: o.deadline, ref: o.id })
    }
  }
  return out
}
