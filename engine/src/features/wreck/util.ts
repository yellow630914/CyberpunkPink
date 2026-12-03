// L6 功能 wreck 的小工具：報告草稿、效果結算（內建來源）、說到哪一種設施。

import type { ActorId, Change, Effect, GameState, Kernel, Launch, ReportDraft, TimelineBeat } from '../../core'
import { clone, effectCtx } from '../../core'

/** 一份報告草稿（kind netrun，和潛入、網內的報告同一個種類）。 */
export function draftOf(
  state: GameState, action: string, result: string, summary: string, changes: Change[],
  o: { lines?: string[]; timeline?: TimelineBeat[]; launch?: Launch[]; actor?: ActorId } = {},
): ReportDraft {
  const lines = o.lines ?? []
  const actor = o.actor ?? state.pc
  return {
    kind: 'netrun', action, location: clone(state.location), ...(actor ? { actor } : {}), party: [],
    timeline: [...(o.timeline ?? []), { layer: 'net', ...(actor ? { actor } : {}), text: lines.join('') || summary, tag: action }],
    changes, outcome: { result, summary }, ...(lines.length ? { narration: { results: lines } } : {}), ...(o.launch?.length ? { launch: o.launch } : {}),
  }
}

/** 效果換成變更（內建的來源）。沒有人登記的種類、格式錯誤的整筆略過（回傳 skipped 的種類或原因）。 */
export function resolveEffects(k: Kernel, state: GameState, effects: readonly Effect[], actor?: ActorId, grade?: number): { changes: Change[]; lines: string[]; skipped: string[] } {
  const out = { changes: [] as Change[], lines: [] as string[], skipped: [] as string[] }
  const usable = effects.filter((e) => (k.effects.has(e.kind) ? true : (out.skipped.push(e.kind), false)))
  if (!usable.length) return out
  const ctx = effectCtx(k, state, { source: 'builtin', ...(actor ? { actor } : {}), ...(grade ? { grade: grade as never } : {}) })
  const res = k.effects.resolve(clone(usable), ctx)
  if (res.errors.length) {
    out.skipped.push(...res.errors)
    return out
  }
  out.changes.push(...res.changes)
  out.lines.push(...res.lines)
  return out
}

/** 效果裡寫成「五個數字」的（照等級 I～V）換成這一級的那一個。 */
export function scaleByGrade(v: unknown, grade: number): unknown {
  if (Array.isArray(v) && v.length === 5 && v.every((n) => typeof n === 'number')) return v[grade - 1]
  if (Array.isArray(v)) return v.map((x) => scaleByGrade(x, grade))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([key, x]) => [key, scaleByGrade(x, grade)]))
  return v
}

export const rngStep: Change = { op: 'rng', advance: 1 }
