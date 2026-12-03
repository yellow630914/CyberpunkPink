// L6 功能 home 的報告草稿共用函式（從 ops.ts 拆出來，讓 stash、rooms、place、depot 不必為了它 import ops，避免循環）。

import type { Change, GameState, Kernel, ReportDraft, ReportKind, ReportTrigger, TimelineBeat } from '../../core'
import { clone } from '../../core'

export function draftOf(
  state: GameState, action: string, changes: Change[], result: string, summary: string,
  o: { kind?: ReportKind; beats?: TimelineBeat[]; triggers?: ReportTrigger[]; data?: Record<string, unknown> } = {},
): ReportDraft {
  const beats: TimelineBeat[] = o.beats ?? [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: action, ...(o.data ? { data: o.data } : {}) }]
  return {
    kind: o.kind ?? 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result, summary }, narration: { results: beats.map((b) => b.text) }, ...(o.triggers?.length ? { triggers: o.triggers } : {}),
  }
}

/** 活動（委託副本、戰鬥……）擋住時的原因；沒擋是 null。 */
export const activityBlock = (k: Pick<Kernel, 'activity'>, state: GameState, action: string, draft?: ReportDraft): string | null => k.activity.blockOf(state, `commit:${action}`, draft)
