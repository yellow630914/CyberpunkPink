// L6 功能 director 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3）。
//   director:open:<事件>              開著的事件視窗：擋路、沒有期限、ref 是事件 id
//   director:deferred:<事件>:<since>  排隊的擋住型事件（deferred，還沒過期）：不擋路、期限是 until、ref 是事件 id
// kind：事件的範圍（scope）是 channel 寫 channel，其餘寫 event。人情被討、頻道的事件都是導演的事件，各自帶自己的 scope，不另列。
// 導演排隊的通知（notices）不列：介面另外顯示件數。照 pending.ts 的 pendingOf 一個範圍一個範圍走（不分範圍就是每個出現過的範圍各走一遍）。唯讀。

import type { GameState, Kernel, PendingEntry } from '../../core'
import { isRecord } from '../../core'
import type { EventEntry } from './model'
import { EVENT_KIND, directorOf } from './model'
import { pendingOf } from './pending'
import { openEventOf } from './run'

const kindOf = (scope: string): string => (scope === 'channel' ? 'channel' : 'event')

export function pendingAnswer(k: Pick<Kernel, 'content'>, state: GameState): PendingEntry[] {
  const scopes: string[] = []
  const add = (s: unknown): void => { if (typeof s === 'string' && !scopes.includes(s)) scopes.push(s) }
  const open = openEventOf(state)
  if (open) {
    if (isRecord(open.inline) && typeof open.inline.scope === 'string') add(open.inline.scope)
    else if (k.content.hasKind(EVENT_KIND)) add(k.content.get<EventEntry>(EVENT_KIND, open.event)?.scope)
  }
  for (const q of directorOf(state).deferred) add(q.scope)

  const out: PendingEntry[] = []
  for (const scope of scopes) {
    for (const e of pendingOf(k, state, scope)) {
      if (e.state === 'open') out.push({ id: `director:open:${e.id}`, kind: kindOf(scope), title: e.name, blocking: true, due: null, ref: e.id })
      else if (e.state === 'deferred') out.push({ id: `director:deferred:${e.id}:${e.since}`, kind: kindOf(scope), title: e.name, ...(e.home ? { body: '回到自己的住處才會來。' } : {}), blocking: false, due: e.until, ref: e.id })
    }
  }
  return out
}
