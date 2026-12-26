// L6 功能 quest：渡口搭話由任務線回答（0cr；SPEC-0cl 決定 8；CYBERSPACE 8.6 節「搭話」；dev/adr/0092）。
//
// 渡口的搭話（colony 的 talkDraft）發觸發點 colony_ai { site, rogue }，渡口自己不寫對話：「由那位的任務線與事件回答」。
// 這裡是任務線那一半：搭話等於敲牠的門（triggers.ts 的 knockDoor）——
//   牠的線還沒開（或 repeatable 的走完了）、題材沒關：
//     開頭的條件成立（不看傾向標籤，how: ferry）→ 接一份草稿開線（via: rogue，和敲門一樣），帶寫正文的 <story>；
//     只差開頭的條件 → 接一份草稿，一句「<名字>還不打算對你開口：<原因>」，不改狀態。
//   線已經在進行、走完、錯過、題材關掉：不回答（牠的線與事件自己回答）。
// 掛在 report.after（order 5，排在 tick 與 triggers.ts 的開頭之後）。ext.quest 是整份換，所以在「套了 tick 的草稿之後」的狀態上算（和 triggers.ts 的 afterTick 同一個做法）。
// 不 import 別的 L6：觸發點只認名字 colony_ai 與 where.rogue 的格式。

import type { GameState, Kernel, Report, ReportDraft, TimelineBeat } from '../../core'
import { clone, endSentence, isRecord } from '../../core'
import type { QuestEntry } from './model'
import { START_ACTION, questEntries, questEntry } from './model'
import { tick } from './run'
import { notYetLine, rogueNameOf, startBlock, startPending, startPlan } from './start'
import { START_TAG, firstSteps, startStory } from './triggers'

const OWNER = 'quest'
/** 渡口搭話的觸發點（features/colony 的 TRIGGER_AI；只認名字） */
export const FERRY_TALK_POINT = 'colony_ai'
/** 開不了時那一份報告的 action（不改狀態，只有一句話） */
export const FERRY_REFUSE_ACTION = 'quest.ferry_refuse'
/** 搭話開線記的開頭方式：不看傾向標籤（start.ts 的 TAGLESS） */
const HOW = 'ferry'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 這一份報告搭話的對象（觸發點 colony_ai 的 where.rogue）；不是搭話是空的。 */
export function ferryTalkTargets(report: Pick<Report, 'triggers'>): string[] {
  const out: string[] = []
  for (const t of report.triggers ?? []) {
    if (t.point !== FERRY_TALK_POINT || !isRecord(t.where)) continue
    const r = (t.where as Record<string, unknown>).rogue
    if (isText(r) && !out.includes(r)) out.push(r)
  }
  return out
}

/** 這位流竄 AI 的線（start.kind rogue、start.rogue 對得上；照內容的順序）。 */
export function linesOfRogue(k: Kernel, rogue: string): QuestEntry[] {
  return questEntries(k).filter((e) => isRecord(e.start) && e.start.kind === 'rogue' && e.start.rogue === rogue)
}

function draftOf(state: GameState, action: string, result: string, summary: string, changes: ReportDraft['changes'], beats: TimelineBeat[], extra: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'event', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result, summary }, ...extra,
  }
}

/**
 * 搭話一位流竄 AI 的回答（純函式）：開得了 → 開線的草稿；只差開頭的條件 → 一句話的草稿；不必回答是 null。
 * state 是「套了這一份報告之後、tick 的草稿也套上去」的狀態。
 */
export function ferryTalkDraft(k: Kernel, state: GameState, rogue: string): ReportDraft | null {
  const lines = linesOfRogue(k, rogue).filter((e) => startPending(k, state, e.id))
  if (lines.length === 0) return null
  const open = lines.find((e) => startBlock(k, state, e.id, HOW) === null)
  if (open) {
    const plan = startPlan(k, state, open.id, 'rogue', undefined, HOW)!
    const text = `${rogueNameOf(k, open) ?? '牠'}開口了。「${plan.title}」開始了。`
    const beat: TimelineBeat = { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text, tag: START_TAG, data: { quest: open.id, via: 'rogue', how: HOW } }
    const entry = questEntry(k, open.id)!
    const next = firstSteps(k, state, entry, plan.changes)
    return draftOf(state, START_ACTION, 'started', text, plan.changes, [beat], { narration: { story: startStory(entry), ...(next.length > 0 ? { next } : {}) } })
  }
  const line = notYetLine(k, state, lines[0]!.id, HOW)
  if (line === null) return null
  const beat: TimelineBeat = { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: line, tag: FERRY_REFUSE_ACTION, data: { quest: lines[0]!.id, rogue } }
  return draftOf(state, FERRY_REFUSE_ACTION, 'not_yet', endSentence(line), [], [beat], { narration: { results: [line] } })
}

/** report.after：這一份報告是渡口搭話（觸發點 colony_ai）時，每一位搭話的對象回答一份草稿。回退與撤回的報告不看；沒有主角不看。 */
export function onFerryTalk(k: Kernel, state: GameState, report: Report): ReportDraft[] {
  if (report.rewind || report.retracted) return []
  if (!state.pc || !state.actors[state.pc]) return []
  const targets = ferryTalkTargets(report)
  if (targets.length === 0) return []
  // tick（期限、互斥……）的草稿在同一輪先提交：在它套完的狀態上算，才不會把它對 ext.quest 的變更整份蓋掉
  let work = clone(state)
  for (const d of tick(k, state, report)) k.changes.applyAll(work, d.changes)
  const out: ReportDraft[] = []
  for (const rogue of targets) {
    const d = ferryTalkDraft(k, work, rogue)
    if (!d) continue
    out.push(d)
    if (d.changes.length > 0) {
      work = clone(work)
      k.changes.applyAll(work, d.changes)
    }
  }
  return out
}

export function installFerryTalk(k: Kernel): void {
  k.hooks.on('report.after', OWNER, ({ state, report }) => {
    const out = onFerryTalk(k, state, report)
    return out.length > 0 ? out : undefined
  }, 5)
}
