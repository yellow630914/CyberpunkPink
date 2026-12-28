// L3 狀態核心：提交報告。整個引擎只有這一個地方會改遊戲狀態（dev/invariants.md 第 1、2 條）。
//
// 流程：report.where 掛鉤（報告的地名，寫進 location.label；dev/adr/0116）→ report.before 掛鉤（可以替這份報告加變更）→ 在一份複製的狀態上照順序套 changes → 把報告記進紀錄 →
// report.after 與 time.passed 掛鉤（可以回傳接著要提交的報告，一樣套在那份複製的狀態上）→
// 整串（原本那份加上所有接著的）全部成功，才一次換進正式的狀態。有任何一筆不合法：整串不套，正式的狀態完全不變。
//
// 「changes 套用之後等於狀態的變化」的精確意思：
//   提交後的狀態 ＝ applyReport(提交前的狀態, 報告)；applyReport 只做三件事：套 changes、把報告放進 reports、流水號加一。
//   （記進 reports 的那一份，任務鏈的細節會拿掉：細節只放在 state.chains，五樓以外的才清得掉。）
// 測試用 expectedAfterCommit() 驗這一條。

import type { Change, GameState, Report, ReportDraft } from '../types'
import { REPORT_SELF } from '../types/report'
import { clone, nonFiniteAt, readGuard, replaceInPlace, shareFrozen } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { joinSentences } from '../util/text'
import { toMinutes } from '../util/time'
import { ChangeError } from './changes'
import { underageAt } from './coreChanges'
import { foldRefsOf, foldedUsageOf } from './fold'
import { addTokens, readTally, zeroTokens } from './tokens'
import type { ReportBeforeAnswer } from './hooks'
import type { StateKernel } from './kernel'
import { labeledLocation, pickReportLabel } from './where'

/** 掛鉤接著提交的報告最多連幾層，超過就丟錯（防止兩個功能互相觸發個沒完）。 */
export const MAX_FOLLOW_UP_DEPTH = 8

/** 純粹的套用：不跑掛鉤。回退後重播、測試驗不變式都用它。會改 state。 */
export function applyReport(k: StateKernel, state: GameState, report: Report): void {
  k.changes.applyAll(state, report.changes)
  logReport(k, state, report)
}

/**
 * applyReport 的後兩件事：把報告記進紀錄（任務鏈的細節照 forLog 拿掉）、流水號加一。commitTree 在試套的結果換進去之後用它（0cc）。
 * 記進紀錄的那一份是凍結的（v0.1.7 E-13）：之後複製整份狀態都放同一份；要改（補正文、標收回）就整份換新的。
 * 任務鏈與登錄過的 ext 欄位同時收成凍結共用的（sealed.ts）。
 */
function logReport(k: StateKernel, state: GameState, report: Report): void {
  state.reports.push(shareFrozen(clone({ ...report, changes: k.changes.forLog(report.changes) })))
  state.seq.report += 1
  k.sealed.apply(state)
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
  const changed = k.strict ? readGuard(state) : null
  const out = run()
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`${names} 的掛鉤直接改了狀態：${paths.join('、')}`)
  return out
}

/**
 * 報告上的文字槽代辦與觸發點的格式檢查（report.before 的掛鉤替報告補的 texts、triggers 用它；報告自己帶的壞代辦照舊由外殼容忍：記一筆探針、不丟錯）：
 * texts 是 { slot, ref } 的陣列（兩個都是非空字串）、triggers 是 { point, where? } 的陣列（point 非空字串，where 沒有就算了、有的話要是物件）。
 * 回傳問題的清單（每條一句話）；undefined 與空陣列都算沒事。
 */
export function agendaProblems(texts: unknown, triggers: unknown, forms?: unknown): string[] {
  const p: string[] = []
  if (forms !== undefined) {
    if (!Array.isArray(forms)) p.push('forms 要是陣列')
    else forms.forEach((t: unknown, i) => {
      if (!isRecord(t) || typeof t.form !== 'string' || !t.form || typeof t.ref !== 'string' || !t.ref) p.push(`forms[${i}] 要有 form 與 ref（都是非空字串）`)
    })
  }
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
  return commitTree(k, work, draft, depth, events).reports
}

/** 同一輪的一批接續草稿：哪一個掛點的第幾個處理函式（owner）回的；重算時用 runOne 只重跑它。 */
interface FollowBatch {
  hook: 'report.after' | 'time.passed'
  index: number
  owner: string
  drafts: ReportDraft[]
}

/** 一串變更宣告整份換掉的鍵（ChangeDef.claims；去重、照出現的順序）。 */
function claimsOfChanges(k: StateKernel, state: GameState, changes: readonly Change[]): string[] {
  const out = new Set<string>()
  for (const c of changes) for (const key of k.changes.claimsOf(c, state)) out.add(key)
  return [...out]
}

/**
 * commitInto 的本體：另外回傳這一份與它接著的報告（遞迴）宣告整份換掉的鍵，給上一層的同輪重算比。
 * claims 是「鍵 → 經手的 owner」：這一份自己的鍵沒有 owner（由上一層補上回它的那一批的 owner）；接著的報告的鍵帶著回它們的那幾批的 owner（一路往下都算）。
 *
 * 同輪接續草稿的重算（dev/adr/0022 F1；B113、B114）：report.after 與 time.passed 的回答都從同一份 work 算、之後才依序提交。
 * 每一批（一個處理函式回的那幾份草稿）提交之前，把它的草稿宣告的鍵合起來；若有鍵已經被這一輪、別的 owner 先提交的報告（含它們接著的報告）
 * 換過，就用現在的 work 重跑那一個處理函式（payload 其餘不變），用重跑的結果取代這一批；一批最多重跑一次，同一個 owner 的批次之間不比。
 * 「別的 owner」看經手的每一個：先提交的那一批的 owner，加上它接著的報告是誰回的（例：quest 的一批接著 director 回了一份也換 ext.quest，
 * quest 下一批照樣重算）。沒有撞鍵時不重跑：提交的順序與內容和以前逐位元組相同。
 */
function commitTree(k: StateKernel, work: GameState, draft: ReportDraft, depth: number, events: Array<() => void>): { reports: Report[]; claims: Map<string, Set<string>> } {
  if (depth > MAX_FOLLOW_UP_DEPTH) throw new Error(`掛鉤接著提交的報告超過 ${MAX_FOLLOW_UP_DEPTH} 層，可能是兩個功能互相觸發`)
  // 報告裡不能有 NaN、Infinity：JSON 寫不出來，複製與存檔會把它們悄悄變成 null（先擋，再複製）
  const notFinite = (v: unknown) => {
    const bad = nonFiniteAt(v)
    if (bad.length) throw new ChangeError([`報告裡有不是有限的數字（${bad.slice(0, 3).join('、')}）`])
  }
  notFinite(draft)
  const d: ReportDraft = clone(draft)
  // report.where 與 report.before 在同一個嚴格模式檢查裡（各複製一次狀態太貴）；訊息照舊以 report.before 那一段為準
  guardHooks(k, work, 'report.where／report.before', () => {
    // 報告的地名（0im ②；dev/adr/0116）：用這一份開始時的狀態（和草稿的 location 同一刻）問 report.where，寫進 location.label；草稿自己寫的不算。
    // 先於 report.before：它們讀到的草稿已經有地名。沒有人回答時 location 原樣（報告逐位元組不變）
    d.location = labeledLocation(d.location, pickReportLabel(k, work, d))
    // 掛鉤給的前導句（ReportBeforeAnswer.lead；0ll-F）：照掛鉤的順序收著，全部跑完才接在摘要最前面（後面的掛鉤讀到的摘要還是原本的開頭）
    const lead: string[] = []
    for (const { owner, result } of k.hooks.run('report.before', { state: work, draft: d })) {
      notFinite(result)
      // 回傳變更的陣列，或 { changes, lines, lead, texts, triggers }：lines 接在這份報告的結果與摘要後面、lead 接在摘要最前面（掛點不可以自己改草稿的正文）；
      // texts、triggers 接在這份報告自己的後面（不去重；格式照 agendaProblems，壞的整份不收，訊息點名是誰回的）
      const answer: ReportBeforeAnswer = Array.isArray(result) ? { changes: result } : result
      d.changes.push(...clone(answer.changes ?? []))
      if (answer.texts !== undefined || answer.triggers !== undefined || answer.forms !== undefined) {
        const bad = agendaProblems(answer.texts, answer.triggers, answer.forms)
        if (bad.length) throw new ChangeError([`report.before（${owner}）回傳的${bad.join('、')}`])
        if (answer.texts?.length) d.texts = [...(d.texts ?? []), ...clone(answer.texts)]
        if (answer.triggers?.length) d.triggers = [...(d.triggers ?? []), ...clone(answer.triggers)]
        if (answer.forms?.length) d.forms = [...(d.forms ?? []), ...clone(answer.forms)]
      }
      const lines = (answer as { lines?: string[] }).lines?.filter((l) => typeof l === 'string' && l.length > 0) ?? []
      if (lines.length > 0) {
        d.narration = { ...(d.narration ?? {}), results: [...(d.narration?.results ?? []), ...lines] }
        d.outcome = { ...d.outcome, summary: `${d.outcome.summary}${lines.join('')}` }
      }
      const ahead = (answer as { lead?: unknown }).lead
      if (Array.isArray(ahead)) lead.push(...ahead.filter((l): l is string => typeof l === 'string' && l.trim().length > 0))
    }
    if (lead.length > 0) d.outcome = { ...d.outcome, summary: `${joinSentences(lead)}${d.outcome.summary}` }
  })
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
  // 代辦的 ref 寫 REPORT_SELF 的換成這一份自己的 id（散文槽寫這一份的正文；dev/adr/0027 第三節）
  if (Array.isArray(d.texts) && d.texts.some((t) => t?.ref === REPORT_SELF)) d.texts = d.texts.map((t) => (t?.ref === REPORT_SELF ? { ...t, ref: id } : t))
  if (Array.isArray(d.forms) && d.forms.some((t) => t?.ref === REPORT_SELF)) d.forms = d.forms.map((t) => (t?.ref === REPORT_SELF ? { ...t, ref: id } : t))
  if (k.probe.active) {
    const before = clone(work)
    events.push(() => k.probe.emit('core/state/commit', 'report.before', { id, draft: d, state: before }))
  }
  // 先在複本上套一次（不合法就丟，work 完全沒動）：結束的時間、收掉了哪幾份都要套了才知道
  const trial = clone(work)
  k.changes.applyAll(trial, d.changes)
  // 這一份收掉了哪幾份（待修 0af；dev/adr/0084）：套用前有、套用後沒有的（report.fold、戰鬥的 battle fold）。草稿自己寫的 folded 不算
  const { folded: _draftFolded, ...rest } = d as ReportDraft & { folded?: unknown }
  void _draftFolded
  const folded = foldRefsOf(work, trial)
  const report: Report = { ...rest, id, time: d.time ?? { start, end: clone(trial.time) }, ...(folded.length > 0 ? { folded } : {}) }
  // 收掉的那幾份用掉的 token 併進這一份（待修 #24；dev/adr/0087 第六節）：日誌與封存的合計不因收合變少（dev/adr/0034「合計不變」）
  const spent = folded.length > 0 ? foldedUsageOf(work, trial) : null
  if (spent) report.narration = { ...report.narration, usage: addTokens(readTally(report.narration?.usage) ?? zeroTokens(), spent) }
  // 這份報告宣告整份換掉的鍵（在套用之前的狀態上問）
  const claims = new Map<string, Set<string>>(claimsOfChanges(k, work, d.changes).map((key) => [key, new Set<string>()]))
  // 這份報告讓時間往前走的話，記下開始之前的狀態給 time.passed 的掛鉤看（唯讀；不走時間的報告不給）。
  // 0cc：不再另外複製一份。下一行把試套的結果整份換進 work（work 這個物件不變，裡面的東西換成 trial 的），
  // 換進去之前 work 裡的那些物件從此沒有人會再改，它們的淺複本就是「開始之前的狀態」。
  const before = toMinutes(report.time.end) > toMinutes(start) ? { ...work } : undefined
  // 套用（applyReport 的三件事）：changes 已經在 trial 上套好了（ChangeDef.apply 是決定性的：同一個狀態、同一串變更一定得到同一個結果，
  // 所以和在 work 上再套一遍得到的一樣），換進 work；再把報告記進紀錄、流水號加一。少一次整份複製與一遍套用（0cc）。
  replaceInPlace(work, trial)
  logReport(k, work, report)
  if (k.probe.active) {
    const after = clone(work)
    events.push(() => k.probe.emit('core/state/commit', 'report.after', { id, report, state: after }))
  }

  const out: Report[] = [report]
  const batches: FollowBatch[] = []
  const afterPayload = { state: work, report }
  const passed = toMinutes(report.time.end) > toMinutes(start)
  const passedPayload = { state: work, from: start, to: report.time.end, ...(before ? { before } : {}) }
  guardHooks(k, work, 'report.after／time.passed', () => {
    for (const { owner, index, result } of k.hooks.run('report.after', afterPayload)) batches.push({ hook: 'report.after', index, owner, drafts: result })
    if (passed) {
      for (const { owner, index, result } of k.hooks.run('time.passed', passedPayload)) batches.push({ hook: 'time.passed', index, owner, drafts: result })
    }
  })
  // 這一輪先提交的批次換過的鍵 → 換過它的 owner
  const taken = new Map<string, Set<string>>()
  for (const b of batches) {
    let drafts = b.drafts
    if (taken.size > 0) {
      const hit = claimsOfChanges(k, work, drafts.flatMap((f) => (Array.isArray(f?.changes) ? f.changes : []))).filter((key) => [...(taken.get(key) ?? [])].some((o) => o !== b.owner))
      if (hit.length > 0) {
        // 用現在的 work 重跑那一個處理函式（state 就是 work 本身：它已經套了這一輪先提交的報告）
        const again = guardHooks(k, work, b.hook, () => (b.hook === 'report.after' ? k.hooks.runOne('report.after', b.index, afterPayload) : k.hooks.runOne('time.passed', b.index, passedPayload)))
        drafts = again?.result ?? []
        const rerun = { hook: b.hook, owner: b.owner, keys: hit, report: id, drafts: drafts.length }
        events.push(() => k.probe.emit('core/state/commit', 'commit.rerun', rerun))
      }
    }
    for (const f of drafts) {
      const sub = commitTree(k, work, f, depth + 1, events)
      out.push(...sub.reports)
      for (const [key, by] of sub.claims) {
        for (const map of [taken, claims]) {
          const owners = map.get(key) ?? new Set<string>()
          owners.add(b.owner)
          for (const o of by) owners.add(o)
          map.set(key, owners)
        }
      }
    }
  }
  return { reports: out, claims }
}
