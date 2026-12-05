// L6 功能 fixer 回答核心的待處理清單（掛點 pending.list；M7-engine-followups-feature 第一節、UI 3.3）。
//   fixer:end:<委託>                   做完等入帳的（state.ext.fixer.pending）：kind commission、ref 是那一件委託
//   fixer:pushed:<中間人>:<offer id>   還沒過期的指名委託（state.ext.fixer.pushed）：期限是 until、ref 是 offer id
// 都不擋路。唯讀。

import type { GameState, Kernel, PendingEntry } from '../../core'
import { toMinutes } from '../../core'
import type { FixerEntry } from './model'
import { KIND, readFixer } from './model'

export function pendingAnswer(k: Pick<Kernel, 'content'>, state: GameState): PendingEntry[] {
  const f = readFixer(state)
  const out: PendingEntry[] = []
  for (const p of f.pending) {
    const job = f.jobs.find((j) => j.id === p.job)
    out.push({ id: `fixer:end:${p.job}`, kind: 'commission', title: job?.title ? `${job.title}：等著入帳` : '一件委託等著入帳', blocking: false, due: null, ref: p.job })
  }
  const now = toMinutes(state.time)
  for (const x of f.pushed ?? []) {
    if (x.until <= now) continue
    const fx = k.content.hasKind(KIND) ? k.content.get<FixerEntry>(KIND, x.fixer) : undefined
    out.push({ id: `fixer:pushed:${x.fixer}:${x.offer.id}`, kind: 'commission', title: `${fx?.name ?? x.fixer}指名找你`, ...(x.why ? { body: x.why } : {}), blocking: false, due: x.until, ref: x.offer.id })
  }
  return out
}
