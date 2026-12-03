// L3 狀態核心：提交報告。整個引擎只有這一個地方會改遊戲狀態（dev/invariants.md 第 1、2 條）。
//
// 流程：report.before 掛鉤（可以替這份報告加變更）→ 在一份複製的狀態上照順序套 changes → 把報告記進紀錄 →
// report.after 與 time.passed 掛鉤（可以回傳接著要提交的報告，一樣套在那份複製的狀態上）→
// 整串（原本那份加上所有接著的）全部成功，才一次換進正式的狀態。有任何一筆不合法：整串不套，正式的狀態完全不變。
//
// 「changes 套用之後等於狀態的變化」的精確意思：
//   提交後的狀態 ＝ applyReport(提交前的狀態, 報告)；applyReport 只做三件事：套 changes、把報告放進 reports、流水號加一。
//   （記進 reports 的那一份，任務鏈的細節會拿掉：細節只放在 state.chains，五樓以外的才清得掉。）
// 測試用 expectedAfterCommit() 驗這一條。

import type { GameState, Report, ReportDraft } from '../types'
import { clone, deepEqual, diffPaths, nonFiniteAt, replaceInPlace } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { toMinutes } from '../util/time'
import { ChangeError } from './changes'
import { underageAt } from './coreChanges'
import type { ReportBeforeAnswer } from './hooks'
import type { StateKernel } from './kernel'

/** 掛鉤接著提交的報告最多連幾層，超過就丟錯（防止兩個功能互相觸發個沒完）。 */
export const MAX_FOLLOW_UP_DEPTH = 8

/** 純粹的套用：不跑掛鉤。回退後重播、測試驗不變式都用它。會改 state。 */
export function applyReport(k: StateKernel, state: GameState, report: Report): void {
  k.changes.applyAll(state, report.changes)
  state.reports.push(clone({ ...report, changes: k.changes.forLog(report.changes) }))
  state.seq.report += 1
}

/** 測試用：提交前的狀態加上這份報告，應該得到的狀態。不改傳進來的東西。 */
export function expectedAfterCommit(k: StateKernel, before: GameState, report: Report): GameState {
  const s = clone(before)
  applyReport(k, s, report)
  return s
}

/**
 * 提交一份報告。回傳提交後的報告（補上 id 與時間）。
 * 不合法時丟 ChangeError，狀態完全不變：掛鉤接著提交的報告不合法也一樣，原本那份不會留下一半。
 */
export function commitReport(k: StateKernel, state: GameState, draft: ReportDraft): Report {
  return commitReportAll(k, state, draft)[0]!
}

/** 同 commitReport，但把掛鉤接著提交的報告也一起回傳（第一份是原本那份）。 */
export function commitReportAll(k: StateKernel, state: GameState, draft: ReportDraft): Report[] {
  return commitAtomic(k, state, (tx) => tx.commit(draft))
}

/** 一次提交裡的操作：都作用在同一份複製的狀態上，全部成功才換進正式的狀態。 */
export interface CommitTx {
  /** 複製的狀態：掛鉤看到的是它（唯讀）。它已經包含這次提交到目前為止的每一份報告 */
  readonly work: GameState
  /** 提交一份報告，連同掛鉤接著提交的。回傳這一份與接著的 */
  commit(draft: ReportDraft): Report[]
}

/**
 * 把好幾份報告當成一件事提交：fn 裡的每一次 tx.commit 都套在同一份複製的狀態上，fn 正常結束才換進正式的狀態。
 * 中途丟錯：正式的狀態完全不變。回合流程（commitTurn）、讀檔修復都用它。
 */
export function commitAtomic<T>(k: StateKernel, state: GameState, fn: (tx: CommitTx) => T): T {
  const work = clone(state)
  // 探針的事件先收著：整串成功才送出去（沒有換進去的報告不該出現在觀察的紀錄裡）
  const events: Array<() => void> = []
  const result = fn({ work, commit: (draft) => commitInto(k, work, draft, 0, events) })
  replaceInPlace(state, work)
  for (const emit of events) emit()
  return result
}

/** 嚴格模式：跑一段掛鉤，前後的狀態要一模一樣（掛鉤是唯讀的觀察者）。 */
export function guardHooks<T>(k: StateKernel, state: GameState, names: string, run: () => T): T {
  const guard = k.strict ? clone(state) : null
  const out = run()
  if (guard && !deepEqual(guard, state)) throw new Error(`${names} 的掛鉤直接改了狀態：${diffPaths(guard, state).join('、')}`)
  return out
}

/**
 * 報告上的文字槽代辦與觸發點的格式檢查（報告自己帶的、report.before 的掛鉤補的都用這一套）：
 * texts 是 { slot, ref } 的陣列（兩個都是非空字串）、triggers 是 { point, where? } 的陣列（point 非空字串，where 沒有就算了、有的話要是物件）。
 * 回傳問題的清單（每條一句話）；undefined 與空陣列都算沒事。
 */
export function agendaProblems(texts: unknown, triggers: unknown): string[] {
  const p: string[] = []
  if (texts !== undefined) {
    if (!Array.isArray(texts)) p.push('texts 要是陣列')
    else texts.forEach((t: unknown, i) => {
      if (!isRecord(t) || typeof t.slot !== 'string' || !t.slot || typeof t.ref !== 'string' || !t.ref) p.push(`texts[${i}] 要有 slot 與 ref（都是非空字串）`)
    })
  }
  if (triggers !== undefined) {
    if (!Array.isArray(triggers)) p.push('triggers 要是陣列')
    else triggers.forEach((t: unknown, i) => {
      if (!isRecord(t) || typeof t.point !== 'string' || !t.point) p.push(`triggers[${i}] 要有 point（非空字串）`)
      else if (t.where !== undefined && !isRecord(t.where)) p.push(`triggers[${i}].where 要是物件`)
    })
  }
  return p
}

/** 在 work 上提交一份報告與掛鉤接著提交的。失敗時 work 可能套了一半：呼叫的人丟掉 work。 */
function commitInto(k: StateKernel, work: GameState, draft: ReportDraft, depth: number, events: Array<() => void>): Report[] {
  if (depth > MAX_FOLLOW_UP_DEPTH) throw new Error(`掛鉤接著提交的報告超過 ${MAX_FOLLOW_UP_DEPTH} 層，可能是兩個功能互相觸發`)
  // 報告裡不能有 NaN、Infinity：JSON 寫不出來，複製與存檔會把它們悄悄變成 null（先擋，再複製）
  const notFinite = (v: unknown) => {
    const bad = nonFiniteAt(v)
    if (bad.length) throw new ChangeError([`報告裡有不是有限的數字（${bad.slice(0, 3).join('、')}）`])
  }
  notFinite(draft)
  const d: ReportDraft = clone(draft)
  guardHooks(k, work, 'report.before', () => {
    for (const { owner, result } of k.hooks.run('report.before', { state: work, draft: d })) {
      notFinite(result)
      // 回傳變更的陣列，或 { changes, lines, texts, triggers }：lines 接在這份報告的結果與摘要後面（掛點不可以自己改草稿的正文）；
      // texts、triggers 接在這份報告自己的後面（不去重；格式照 agendaProblems，壞的整份不收，訊息點名是誰回的）
      const answer: ReportBeforeAnswer = Array.isArray(result) ? { changes: result } : result
      d.changes.push(...clone(answer.changes ?? []))
      if (answer.texts !== undefined || answer.triggers !== undefined) {
        const bad = agendaProblems(answer.texts, answer.triggers)
        if (bad.length) throw new ChangeError([`report.before（${owner}）回傳的${bad.join('、')}`])
        if (answer.texts?.length) d.texts = [...(d.texts ?? []), ...clone(answer.texts)]
        if (answer.triggers?.length) d.triggers = [...(d.triggers ?? []), ...clone(answer.triggers)]
      }
      const lines = (answer as { lines?: string[] }).lines?.filter((l) => typeof l === 'string' && l.length > 0) ?? []
      if (lines.length > 0) {
        d.narration = { ...(d.narration ?? {}), results: [...(d.narration?.results ?? []), ...lines] }
        d.outcome = { ...d.outcome, summary: `${d.outcome.summary}${lines.join('')}` }
      }
    }
  })
  // 報告的文字槽代辦與觸發點（自己帶的加上掛鉤補的）：格式不對整份不收
  const agenda = agendaProblems(d.texts, d.triggers)
  if (agenda.length) throw new ChangeError([`報告的${agenda.join('、')}`])
  // 所有角色都是成年人：報告裡任何深度有低於 18 的年齡，整份不收（和讀檔同一條底線，所以提交得進去的一定讀得回來）
  const young = underageAt(d)
  if (young.length) throw new ChangeError([`所有角色都是成年人：報告裡有低於 18 的年齡（${young.slice(0, 3).join('、')}）`])

  // 報告的代辦（dev/adr/0016 第二節）：rewind 要寫清楚回到哪一種快照；launch 之後不會再有 rewind，兩個都寫的整份不收
  if (d.rewind !== undefined) {
    if (!isRecord(d.rewind) || typeof d.rewind.kind !== 'string' || !d.rewind.kind || typeof d.rewind.summary !== 'string') throw new ChangeError(['rewind 要有 kind（回到哪一種快照）與 summary（寫成報告的那一句）'])
    if (d.rewind.fresh !== undefined && typeof d.rewind.fresh !== 'boolean') throw new ChangeError(['rewind.fresh 要是 true 或 false'])
    if (d.launch?.length) throw new ChangeError(['同一份報告不能同時帶 launch 與 rewind：launch 之後不會再有 rewind（要撤退就不要再開新的活動）'])
  }

  const start = clone(work.time)
  const id = `r${work.seq.report + 1}`
  if (k.probe.active) {
    const before = clone(work)
    events.push(() => k.probe.emit('core/state/commit', 'report.before', { id, draft: d, state: before }))
  }
  // 先算出結束的時間：套一次才知道
  const trial = clone(work)
  k.changes.applyAll(trial, d.changes)
  const report: Report = { ...d, id, time: d.time ?? { start, end: clone(trial.time) } }
  // 這份報告讓時間往前走的話，記下開始之前的狀態給 time.passed 的掛鉤看（唯讀的複製；不走時間的報告不複製）
  const before = toMinutes(report.time.end) > toMinutes(start) ? clone(work) : undefined
  applyReport(k, work, report)
  if (k.probe.active) {
    const after = clone(work)
    events.push(() => k.probe.emit('core/state/commit', 'report.after', { id, report, state: after }))
  }

  const out: Report[] = [report]
  const followUps: ReportDraft[] = []
  guardHooks(k, work, 'report.after／time.passed', () => {
    for (const { result } of k.hooks.run('report.after', { state: work, report })) followUps.push(...result)
    if (toMinutes(report.time.end) > toMinutes(start)) {
      for (const { result } of k.hooks.run('time.passed', { state: work, from: start, to: report.time.end, ...(before ? { before } : {}) })) followUps.push(...result)
    }
  })
  for (const f of followUps) out.push(...commitInto(k, work, f, depth + 1, events))
  return out
}
