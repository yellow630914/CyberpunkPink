// L6 功能 bodywork 的時間（time.passed，順序 18）：療程每 days_per_step 天長一級，以及療程期間每天一個 bodywork_day 觸發點。
// 規格：CHARACTER 1.4 節；DECISIONS「M7 第四批裁決」Q31、Q32；dev/adr/0016 G3；dev/work/M7-ts-bodywork.md。
// 沒有用到亂數：長的時刻只看療程的 start。處理函式只讀（嚴格模式）：用複製出來的模擬狀態一份一份往下算。

import type { Change, GameState, GameTime, Kernel, ReportDraft, ReportTrigger } from '../../core'
import { BODY_FIELD_LABELS, bodyIndex, bodyOf, bodyPatch, bodyToward, bodyValue, clone, dailyCrossings, genderLabel, isGradedField, toMinutes } from '../../core'
import { draftOf } from './course'
import { BODY_CHANGE_POINT, BODYWORK_DAY_POINT, DAY_ACTION, GROWING, GROW_ACTION, MAX_DAY_CATCH_UP, MINUTES_PER_DAY, bodyworkRule, nameOf, readBodywork, stepDays, totalOf, writeBodywork } from './model'

/**
 * body_change 的 where.dir：有級數的欄位往級數高的方向長是 up、往低的是 down（照 BODY_FIELDS 清單的順序）；
 * 形狀類沒有高低，不帶 dir（事件不寫 dir 就對得上）。
 */
function dirOf(m: { field: Parameters<typeof isGradedField>[0]; from: string | null; to: string }): { dir?: 'up' | 'down' } {
  if (!isGradedField(m.field) || m.from === null) return {}
  return { dir: bodyIndex(m.field, m.to) > bodyIndex(m.field, m.from) ? 'up' : 'down' }
}

/**
 * 長一次：這個人（主角或夥伴）每一格往目標走一級。回傳報告草稿；改不了（body.block 擋）回傳 null。
 * 做完的那一次：車庫的療程若擲到變異，多改那一格（多長或縮一級）。夥伴的不帶 body_change（那些事件是第二人稱寫主角的身體）。
 */
function growDraft(k: Kernel, sim: GameState, who: string): ReportDraft | null {
  const self = who === sim.pc
  const name = nameOf(sim, who)
  const ext = readBodywork(sim, who)
  const course = ext.course
  const sheet = bodyOf(k, sim, who)
  if (!course || !sheet) return null
  const done = course.grown + 1 >= totalOf(course)
  const patchBody: Record<string, string> = {}
  const moved: Array<{ field: (typeof course.cells)[number]['field']; from: string | null; to: string }> = []
  for (const c of course.cells) {
    const now = bodyValue(sheet.body, c.field, sheet.gender)
    if (now === c.to) continue
    const next = bodyToward(c.field, now, c.to, sheet.gender)
    patchBody[c.field] = next
    moved.push({ field: c.field, from: now, to: next })
  }
  let mutated: { field: (typeof course.cells)[number]['field']; from: string | null; to: string } | null = null
  if (done && course.mutate) {
    const m = course.mutate
    const now = bodyValue(sheet.body, m.field, sheet.gender)
    if (now !== m.to && patchBody[m.field] === undefined) {
      patchBody[m.field] = m.to
      mutated = { field: m.field, from: now, to: m.to }
      moved.push(mutated)
    }
  }
  let changes: Change[] = []
  if (moved.length > 0) {
    const r = bodyPatch(k, sim, who, { body: patchBody })
    if (typeof r === 'string') return null
    changes = r
  }
  const rest = { ...ext }
  if (done) delete rest.course
  else rest.course = { ...course, grown: course.grown + 1 }
  changes.push(writeBodywork(sim, rest, who) as Change)
  if (done) changes.push({ op: 'actor.condition', id: who, condition: GROWING, remove: true, by: 'bodywork' } as Change)
  const genderChanged = changes.find((c) => c.op === 'actor.gender') as (Change & { gender?: string }) | undefined
  const parts = moved.filter((m) => m !== mutated).map((m) => `${BODY_FIELD_LABELS[m.field]}${m.from ?? ''}→${m.to}`)
  const head = self ? '身體療程又長了一級' : `${name}的身體療程又長了一級`
  const lines = [parts.length > 0 ? `${head}：${parts.join('、')}。` : self ? '這一次沒有要長的地方，身體已經是你選的樣子。' : `這一次沒有要長的地方，${name}的身體已經是選的樣子。`]
  if (mutated) lines.push(`車庫的配方出了點岔子，${self ? '' : `${name}的`}${BODY_FIELD_LABELS[mutated.field]}多變了一級：${mutated.from ?? ''}→${mutated.to}。`)
  if (genderChanged?.gender) lines.push(`${self ? '你' : name}現在是${genderLabel(genderChanged.gender)}。`)
  if (done) lines.push('療程做完了。')
  const text = lines.join('')
  const draft = draftOf(sim, GROW_ACTION, 'system', changes, done ? 'done' : 'grown', text, {
    ...(self ? { triggers: moved.map((m): ReportTrigger => ({ point: BODY_CHANGE_POINT, where: { field: m.field, from: m.from, to: m.to, kind: 'course', ...dirOf(m) } })) } : {}),
  })
  draft.timeline = lines.map((t, i) => ({ layer: 'meat' as const, actor: who, text: t, tag: i === 0 ? GROW_ACTION : 'bodywork.note' }))
  draft.narration = { results: lines }
  return draft
}

/** 有療程在進行的人：主角在前，夥伴照 id 排。 */
function holders(state: GameState): string[] {
  const ids = Object.keys(state.actors).filter((id) => readBodywork(state, id).course !== undefined)
  return [...ids.filter((id) => id === state.pc), ...ids.filter((id) => id !== state.pc).sort()]
}

/**
 * time.passed：長與每日事件。
 * G3：進行中的活動不放行 commit:bodywork.grow（委託副本之類）時這一次什麼都不出；下一次時間往前走再算（長的補上，每日事件不補）。
 * 主角與夥伴各自長（每個人的療程記在自己身上）；每日事件只替主角出（夥伴的不出）。
 */
export function timeDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const last = state.reports[state.reports.length - 1]
  if (!last || last.rewind) return []
  const who = holders(state)
  if (who.length === 0) return []
  if (k.activity.blockOf(state, `commit:${GROW_ACTION}`)) return []
  const rule = bodyworkRule(k)
  const out: ReportDraft[] = []
  let sim = state
  for (const id of who) {
    const course = readBodywork(sim, id).course!
    const period = stepDays(rule, course) * MINUTES_PER_DAY
    const total = totalOf(course)
    const due = Math.min(total, Math.floor((toMinutes(to) - course.start) / period))
    for (let n = course.grown; n < due; n++) {
      const draft = growDraft(k, sim, id)
      if (!draft) break
      out.push(draft)
      sim = clone(sim)
      k.changes.applyAll(sim, draft.changes)
    }
  }
  // 每日事件：主角的療程中（開始之後、結束之前）每跨過一個 08:00 一個，最多補最近 3 個，全部放在一份報告上
  const mine = state.pc ? readBodywork(state).course : undefined
  if (mine) {
    const end = mine.start + totalOf(mine) * stepDays(rule, mine) * MINUTES_PER_DAY
    const days = dailyCrossings(from, to).map(toMinutes).filter((m) => m > mine.start && m < end).slice(-MAX_DAY_CATCH_UP)
      .map((m) => Math.floor((m - mine.start) / MINUTES_PER_DAY) + 1)
    if (days.length > 0) {
      const first = days[0]!
      const lastDay = days[days.length - 1]!
      const text = first === lastDay ? `身體療程第 ${first} 天。` : `身體療程第 ${first}～${lastDay} 天。`
      out.push(draftOf(state, DAY_ACTION, 'system', [], 'day', text, { triggers: days.map((day): ReportTrigger => ({ point: BODYWORK_DAY_POINT, where: { day } })) }))
    }
  }
  return out
}
