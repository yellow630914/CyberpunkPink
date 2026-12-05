// L6 功能 roster 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3）。
// 名冊上的人身上有 injured 或 arrested（核心共用的 actor.conditions）一人一列：id roster:<角色 id>、ref 是那個人、不擋路、沒有期限。
// busy、lying_low 不算出事。唯讀。

import type { GameState, PendingEntry } from '../../core'
import { BUSY_TEXT, hasCondition, nameOf, readRoster } from './model'

const TROUBLE = ['arrested', 'injured'] as const

export function pendingAnswer(state: GameState): PendingEntry[] {
  const out: PendingEntry[] = []
  for (const id of Object.keys(readRoster(state).members).sort()) {
    if (!Object.hasOwn(state.actors, id)) continue
    const name = nameOf(state, id)
    const hit = TROUBLE.filter((c) => hasCondition(state, id, c))
    if (hit.length === 0) continue
    out.push({ id: `roster:${id}`, kind: 'roster', title: hit.map((c) => BUSY_TEXT[c](name)).join(''), blocking: false, due: null, ref: id })
  }
  return out
}
