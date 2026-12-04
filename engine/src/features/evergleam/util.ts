// L6 功能 evergleam 的小工具：報告草稿、固定亂數的步進。

import type { ActorId, Change, GameState, Launch, ReportDraft, ReportTrigger, TimelineBeat } from '../../core'
import { clone } from '../../core'

/** 一份報告草稿（kind netrun，和潛入、網內、深海的報告同一個種類）。 */
export function draftOf(
  state: GameState, action: string, result: string, summary: string, changes: Change[],
  o: { lines?: string[]; timeline?: TimelineBeat[]; launch?: Launch[]; triggers?: ReportTrigger[]; actor?: ActorId; data?: Record<string, unknown> } = {},
): ReportDraft {
  const lines = o.lines ?? []
  const actor = o.actor ?? state.pc
  return {
    kind: 'netrun', action, location: clone(state.location), ...(actor ? { actor } : {}), party: [],
    timeline: [...(o.timeline ?? []), { layer: 'net', ...(actor ? { actor } : {}), text: lines.join('') || summary, tag: action, ...(o.data ? { data: o.data } : {}) }],
    changes, outcome: { result, summary }, ...(lines.length ? { narration: { results: lines } } : {}),
    ...(o.launch?.length ? { launch: o.launch } : {}), ...(o.triggers?.length ? { triggers: o.triggers } : {}),
  }
}

export const rngStep: Change = { op: 'rng', advance: 1 }
