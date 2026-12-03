// L6 功能 deep 的小工具：報告草稿、固定亂數、物品是不是在內容裡。

import type { ActorId, Change, GameState, Kernel, Launch, ReportDraft, ReportTrigger, TimelineBeat } from '../../core'
import { clone } from '../../core'

/** 一份報告草稿（kind netrun，和潛入、網內的報告同一個種類）。 */
export function draftOf(
  state: GameState, action: string, result: string, summary: string, changes: Change[],
  o: { lines?: string[]; timeline?: TimelineBeat[]; launch?: Launch[]; triggers?: ReportTrigger[]; actor?: ActorId } = {},
): ReportDraft {
  const lines = o.lines ?? []
  const actor = o.actor ?? state.pc
  return {
    kind: 'netrun', action, location: clone(state.location), ...(actor ? { actor } : {}), party: [],
    timeline: [...(o.timeline ?? []), { layer: 'net', ...(actor ? { actor } : {}), text: lines.join('') || summary, tag: action }],
    changes, outcome: { result, summary }, ...(lines.length ? { narration: { results: lines } } : {}),
    ...(o.launch?.length ? { launch: o.launch } : {}), ...(o.triggers?.length ? { triggers: o.triggers } : {}),
  }
}

export const rngStep: Change = { op: 'rng', advance: 1 }

/** 物品的名字（查不到用 id）。 */
export const itemName = (k: Pick<Kernel, 'content'>, id: string): string => (k.content.hasKind('item') ? String(k.content.get<{ id: string; name?: unknown }>('item', id)?.name ?? id) : id)

/** 物品在內容裡嗎（沒有物品這個種類當作都不在：沉積的物品 id 查不到略過）。 */
export const itemExists = (k: Pick<Kernel, 'content'>, id: string): boolean => k.content.hasKind('item') && k.content.has('item', id)
