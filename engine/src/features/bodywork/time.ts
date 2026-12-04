// L6 功能 bodywork 的時間（time.passed，順序 18）：療程每 days_per_step 天長一級，以及療程期間每天一個 bodywork_day 觸發點。
// 規格：CHARACTER 1.4 節；DECISIONS「M7 第四批裁決」Q31、Q32；dev/adr/0016 G3；dev/work/M7-ts-bodywork.md。
// 沒有用到亂數：長的時刻只看療程的 start。處理函式只讀（嚴格模式）：用複製出來的模擬狀態一份一份往下算。

import type { Change, GameState, GameTime, Kernel, ReportDraft, ReportTrigger } from '../../core'
import { BODY_FIELD_LABELS, bodyIndex, bodyOf, bodyPatch, bodyToward, bodyValue, clone, dailyCrossings, genderLabel, isGradedField, toMinutes } from '../../core'
import { draftOf } from './course'
import { BODY_CHANGE_POINT, BODYWORK_DAY_POINT, DAY_ACTION, GROWING, GROW_ACTION, MAX_DAY_CATCH_UP, MINUTES_PER_DAY, bodyworkRule, readBodywork, totalOf, writeBodywork } from './model'

/**
 * body_change 的 where.dir：有級數的欄位往級數高的方向長是 up、往低的是 down（照 BODY_FIELDS 清單的順序）；
 * 形狀類沒有高低，不帶 dir（事件不寫 dir 就對得上）。
 */
function dirOf(m: { field: Parameters<typeof isGradedField>[0]; from: string | null; to: string }): { dir?: 'up' | 'down' } {
  if (!isGradedField(m.field) || m.from === null) return {}
  return { dir: bodyIndex(m.field, m.to) > bodyIndex(m.field, m.from) ? 'up' : 'down' }
}

/** 長一次：每一格往目標走一級。回傳報告草稿；改不了（body.block 擋）回傳 null。 */
function growDraft(k: Kernel, sim: GameState): ReportDraft | null {
  const pc = sim.pc
  const ext = readBodywork(sim)
  const course = ext.course
  const sheet = pc ? bodyOf(k, sim, pc) : null
  if (!pc || !course || !sheet) return null
  const patchBody: Record<string, string> = {}
  const moved: Array<{ field: (typeof course.cells)[number]['field']; from: string | null; to: string }> = []
  for (const c of course.cells) {
    const now = bodyValue(sheet.body, c.field, sheet.gender)
    if (now === c.to) continue
    const next = bodyToward(c.field, now, c.to, sheet.gender)
    patchBody[c.field] = next
    moved.push({ field: c.field, from: now, to: next })
  }
  let changes: Change[] = []
  if (moved.length > 0) {
    const r = bodyPatch(k, sim, pc, { body: patchBody })
    if (typeof r === 'string') return null
    changes = r
  }
  const done = course.grown + 1 >= totalOf(course)
  const rest = { ...ext }
  if (done) delete rest.course
  else rest.course = { ...course, grown: course.grown + 1 }
  changes.push(writeBodywork(sim, rest) as Change)
  if (done) changes.push({ op: 'actor.condition', id: pc, condition: GROWING, remove: true, by: 'bodywork' } as Change)
  const genderChanged = changes.find((c) => c.op === 'actor.gender') as (Change & { gender?: string }) | undefined
  const parts = moved.map((m) => `${BODY_FIELD_LABELS[m.field]}${m.from ?? ''}→${m.to}`)
  const lines = [moved.length > 0 ? `身體療程又長了一級：${parts.join('、')}。` : '這一次沒有要長的地方，身體已經是你選的樣子。']
  if (genderChanged?.gender) lines.push(`你現在是${genderLabel(genderChanged.gender)}。`)
  if (done) lines.push('療程做完了。')
  const text = lines.join('')
  const draft = draftOf(sim, GROW_ACTION, 'system', changes, done ? 'done' : 'grown', text, {
    triggers: moved.map((m): ReportTrigger => ({ point: BODY_CHANGE_POINT, where: { field: m.field, from: m.from, to: m.to, kind: 'course', ...dirOf(m) } })),
  })
  draft.timeline = lines.map((t, i) => ({ layer: 'meat' as const, actor: pc, text: t, tag: i === 0 ? GROW_ACTION : 'bodywork.note' }))
  draft.narration = { results: lines }
  return draft
}

/**
 * time.passed：長與每日事件。
 * G3：進行中的活動不放行 commit:bodywork.grow（委託副本之類）時這一次什麼都不出；下一次時間往前走再算（長的補上，每日事件不補）。
 */
export function timeDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const last = state.reports[state.reports.length - 1]
  if (!last || last.rewind) return []
  const course = readBodywork(state).course
  if (!course || !state.pc) return []
  if (k.activity.blockOf(state, `commit:${GROW_ACTION}`)) return []
  const rule = bodyworkRule(k)
  const period = rule.course.days_per_step * MINUTES_PER_DAY
  const total = totalOf(course)
  const due = Math.min(total, Math.floor((toMinutes(to) - course.start) / period))
  const out: ReportDraft[] = []
  let sim = state
  for (let n = course.grown; n < due; n++) {
    const draft = growDraft(k, sim)
    if (!draft) break
    out.push(draft)
    sim = clone(sim)
    k.changes.applyAll(sim, draft.changes)
  }
  // 每日事件：療程中（開始之後、結束之前）每跨過一個 08:00 一個，最多補最近 3 個，全部放在一份報告上
  const end = course.start + total * period
  const days = dailyCrossings(from, to).map(toMinutes).filter((m) => m > course.start && m < end).slice(-MAX_DAY_CATCH_UP)
    .map((m) => Math.floor((m - course.start) / MINUTES_PER_DAY) + 1)
  if (days.length > 0) {
    const first = days[0]!
    const lastDay = days[days.length - 1]!
    const text = first === lastDay ? `身體療程第 ${first} 天。` : `身體療程第 ${first}～${lastDay} 天。`
    out.push(draftOf(state, DAY_ACTION, 'system', [], 'day', text, { triggers: days.map((day): ReportTrigger => ({ point: BODYWORK_DAY_POINT, where: { day } })) }))
  }
  return out
}
