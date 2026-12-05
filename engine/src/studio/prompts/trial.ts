// studio/prompts：試跑（M7-studio-trial；PROMPTS 2.8；dev/work/M7-core-prompts.md「第 23 張、第 24 張」）。
// 在任務的頁上用「現在編輯中的提示詞組」重跑一次：
//   trialSources   列出可以重跑的輸入：最近五樓裡這個任務跑過的每一步（Game.prompts.recent），加上呼叫端給的樣本情境（data/prompts/samples）
//   runTrial       用一個輸入和一組提示詞跑一次，回「這次的請求、回答、檢查結果、和原本那次的差別」，另附這一次的請求紀錄（trial 標記，給用量統計）
// 試跑不改遊戲狀態、不寫存檔、不進任務鏈（Game.prompts.trial；請求的 meta.chain 是 trial）；結果照樣經過驗證、夾值、自動重試與退路。
// 最近的輸入組提示詞時讀那一步開始時的狀態（stepStateOf；Game.prompts.recent 的 state），和原本那次比才公平；樣本讀現在的狀態。
// 可以取消（signal）。純函式的部分（原本那次的差別）不碰 Game。不做詞表檢查。

import type { ClampNote, GameState } from '../../core'
import { clone, isRecord } from '../../core'
import type { AiErrorKind, AttemptLog, Game, PromptRunOpts, StepRecord, TaskOutcome } from '../../shell'
import type { PreviewRow } from './preview'
import { buildPreview } from './preview'
import type { FieldChange } from '../world/diff'
import { diffEntries, sameJson } from '../world/diff'
import type { UsageRecord } from './usage'
import { usageRecordsOf } from './usage'

/** 一個可以重跑的輸入。 */
export interface TrialSource {
  kind: 'recent' | 'sample'
  /** 穩定的鍵：recent:<鏈>:<步驟>、sample:<id> */
  key: string
  task: string
  /** 給人看的一句話 */
  label: string
  /** 鏈開始時的樓層（recent） */
  floor?: number
  chain?: string
  step?: string
  /** 任務鏈的模板（free_action……；recent） */
  template?: string
  adult: boolean
  /** 組裝提示詞用的那一份輸入 */
  input: unknown
}

export interface TrialSample {
  id: string
  name: string
  input: unknown
  adult?: boolean
}

/**
 * 列出可以重跑的輸入：最近五樓裡這個任務跑過的每一步（新的在前；只在記憶體，讀檔之後就沒了），後面接樣本情境。
 * 沒有 task 時列所有任務的最近輸入（不含樣本）。
 */
export function trialSources(game: Game, task?: string, o: { samples?: readonly TrialSample[] } = {}): TrialSource[] {
  const out: TrialSource[] = game.prompts.recent(task).map((r): TrialSource => ({
    kind: 'recent', key: `recent:${r.chain}:${r.step}`, task: r.task, label: `第 ${r.floor} 樓之後的 ${r.template}／${r.step}`,
    floor: r.floor, chain: r.chain, step: r.step, template: r.template, adult: r.adult, input: r.input,
  }))
  if (task) {
    for (const s of o.samples ?? []) {
      out.push({ kind: 'sample', key: `sample:${s.id}`, task, label: `樣本：${s.name}`, adult: s.adult === true, input: s.input })
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------------------
// 原本那次

/** 原本那次（一個任務鏈步驟留下的紀錄；沒有任務鏈的樣本沒有）。 */
export interface TrialOriginal {
  status: StepRecord['status']
  model?: string
  /** 當時驗證過、夾過值的結果 */
  value?: unknown
  /** 當時的最後一次回應原文 */
  raw: string
  /** 當時送出的 user 那一則（固定的前段不重複存，所以比不到 system） */
  prompt: string
  clamps: ClampNote[]
  marks: string[]
  error?: { kind: string; message: string; details: string[] }
}

/** 找一個 recent 來源當時的紀錄：最新的鏈先看 lastRun（可能還沒套用），再看存檔裡留的鏈細節（最近五樓）。找不到（已清理、換了檔）是 null。 */
export function originalOf(game: Game, source: Pick<TrialSource, 'kind' | 'chain' | 'step'>): TrialOriginal | null {
  if (source.kind !== 'recent' || !source.chain || !source.step) return null
  let steps: readonly StepRecord[] | undefined
  const last = game.lastRun
  if (last && last.id === source.chain) steps = last.steps
  else {
    const slot = game.state.chains.find((c) => c.id === source.chain)
    const detail = isRecord(slot?.detail) ? slot!.detail : undefined
    if (isRecord(detail) && Array.isArray(detail.steps)) steps = detail.steps as StepRecord[]
  }
  const s = steps?.find((x) => x.id === source.step)
  if (!s || s.kind !== 'ai') return null
  const a = s.attempts?.[s.attempts.length - 1]
  return {
    status: s.status, ...(s.model !== undefined ? { model: s.model } : {}), ...(s.result !== undefined ? { value: clone(s.result) } : {}),
    raw: a?.raw ?? '', prompt: s.attempts?.[0]?.prompt ?? '', clamps: clone(s.clamps ?? []), marks: [...s.marks],
    ...(s.error ? { error: { kind: s.error.kind, message: s.error.message, details: [...s.error.details] } } : {}),
  }
}

/** 逐行的差別。 */
export interface LineDiff {
  op: 'same' | 'add' | 'del'
  text: string
}

const LCS_MAX = 600

/** 逐行比（最長共同子序列）。兩邊都超過 LCS_MAX 行時不細比：整段刪、整段加。純函式。 */
export function diffLines(before: string, after: string): LineDiff[] {
  const a = before === '' ? [] : before.split('\n'), b = after === '' ? [] : after.split('\n')
  if (a.length > LCS_MAX || b.length > LCS_MAX) return [...a.map((text): LineDiff => ({ op: 'del', text })), ...b.map((text): LineDiff => ({ op: 'add', text }))]
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  const out: LineDiff[] = []
  let i = 0, j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) out.push({ op: 'same', text: a[i++]! }), j++
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ op: 'del', text: a[i++]! })
    else out.push({ op: 'add', text: b[j++]! })
  }
  while (i < a.length) out.push({ op: 'del', text: a[i++]! })
  while (j < b.length) out.push({ op: 'add', text: b[j++]! })
  return out
}

/** 這一次和原本那次的差別。 */
export interface TrialDiff {
  original: TrialOriginal
  /** 結果的狀態不一樣（done→failed 之類） */
  statusChanged: { from: string; to: string } | null
  /** 結果（驗證過的值）逐欄的差別；值是字串（寫正文）時看 text */
  value: FieldChange[]
  /** 結果是文字時逐行的差別（不是文字就是空的） */
  text: LineDiff[]
  /** 送出的 user 那一則不一樣（世界書觸發的不同、重試帶的錯誤不同……；輸入一樣時代表提示詞或世界書改了） */
  promptChanged: boolean
  /** 夾值的記號不一樣 */
  clampsChanged: boolean
  /** 全部一樣（結果、狀態、夾值） */
  identical: boolean
}

const textOf = (v: unknown): string | null => (typeof v === 'string' ? v : isRecord(v) && typeof v.text === 'string' ? v.text : null)

/** 比這一次和原本那次（純函式）。 */
export function diffTrial(original: TrialOriginal, now: { status: string; value?: unknown; prompt: string; clamps: readonly ClampNote[] }): TrialDiff {
  const value = diffEntries(original.value, now.value)
  const a = textOf(original.value), b = textOf(now.value)
  const statusChanged = original.status === now.status ? null : { from: original.status, to: now.status }
  const clampsChanged = !sameJson(original.clamps.map((c) => c.path), now.clamps.map((c) => c.path))
  return {
    original, statusChanged, value, text: a !== null && b !== null ? diffLines(a, b) : [], promptChanged: original.prompt !== now.prompt, clampsChanged,
    identical: statusChanged === null && value.length === 0 && !clampsChanged,
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// 試跑

export interface TrialOpts {
  /** 這一組提示詞（還沒存的、或另一組）；沒給用遊戲現在用的；null 是全部照預設 */
  promptset?: unknown
  /** 走成人路由（輸入來自成人的步驟時預設跟著；任務自己寫了 adult 的一定走） */
  adult?: boolean
  signal?: AbortSignal
  /** 請求紀錄上的存檔編號 */
  save?: string
  /** 請求紀錄的來源名字（介面用任務的路由查）；沒給是「服務商/模型」 */
  sourceName?: string | ((log: AttemptLog) => string)
}

/** 這一次送出的請求。 */
export interface TrialRequest {
  /** 提示詞組裡的鍵（任務的 id，或 text:<槽>） */
  target: string
  adult: boolean
  system: string
  /** 第一次嘗試實際送出的 user 那一則 */
  user: string
  chars: { system: number; user: number; total: number }
  /** 逐塊的整理（預覽同一份） */
  rows: PreviewRow[]
}

export interface TrialAttempt {
  n: number
  model: string
  served?: string
  fallbackModel: boolean
  ms: number
  usage?: AttemptLog['usage']
  error?: { kind: AiErrorKind; message: string; details: string[] }
}

export interface TrialResult {
  task: string
  source: Pick<TrialSource, 'kind' | 'key' | 'label'>
  /** done 驗證通過；fallback 用了退路；failed 失敗；cancelled 取消；invalid 輸入不合這個任務（沒有送） */
  status: 'done' | 'fallback' | 'failed' | 'cancelled' | 'invalid'
  /** 這一次送的請求；輸入不合這個任務時沒有 */
  request: TrialRequest | null
  /** 回答：最後一次嘗試的原文，和驗證、夾值之後的結果 */
  answer: { raw: string; value?: unknown; model?: string; served?: string }
  /** 檢查結果：驗證有沒有過、夾了什麼、記號、嘗試的次數與各次的錯誤 */
  check: {
    ok: boolean
    clamps: ClampNote[]
    marks: string[]
    error?: { kind: AiErrorKind; message: string; details: string[] }
    attempts: TrialAttempt[]
    usedFallback: boolean
    ms: number
  }
  /** 和原本那次的差別；沒有原本那次（樣本、已清理、換了檔）是 null */
  diff: TrialDiff | null
  /** 這一次的請求紀錄（trial 標記）：交給用量統計 */
  records: UsageRecord[]
}

/** 一個 recent 來源那一步開始時的狀態（Game.prompts.recent 的 state）；樣本、已清理、換了檔是 undefined（退回現在的狀態）。 */
export function stepStateOf(game: Game, source: Pick<TrialSource, 'kind' | 'task' | 'chain' | 'step'>): GameState | undefined {
  if (source.kind !== 'recent') return undefined
  return game.prompts.recent(source.task).find((r) => r.chain === source.chain && r.step === source.step)?.state
}

/**
 * 試跑一次（見檔頭）。永遠不丟錯：輸入不合這個任務（build 丟錯）回 invalid，取消回 cancelled。
 * 不改遊戲狀態（狀態、報告、回退的步數、存檔都不動）；不改傳進來的提示詞組與輸入。
 */
export async function runTrial(game: Game, source: TrialSource, o: TrialOpts = {}): Promise<TrialResult> {
  const task = source.task
  const info = { kind: source.kind, key: source.key, label: source.label }
  // 最近的輸入：組提示詞讀那一步開始時的狀態（不是現在的；正文寫進去之後 continuity 之類的資料會不一樣；M7-engine-followups 第二輪第 15 項）
  const at = stepStateOf(game, source)
  const run: PromptRunOpts = { adult: o.adult ?? source.adult, ...(o.promptset !== undefined ? { promptset: o.promptset } : {}), ...(at ? { state: at } : {}) }
  const empty = (status: TrialResult['status'], error?: { kind: AiErrorKind; message: string; details: string[] }): TrialResult => ({
    task, source: info, status, request: null, answer: { raw: '' }, check: { ok: false, clamps: [], marks: [], ...(error ? { error } : {}), attempts: [], usedFallback: false, ms: 0 }, diff: null, records: [],
  })
  if (o.signal?.aborted) return empty('cancelled', { kind: 'cancel', message: '取消', details: [] })
  let view: ReturnType<typeof buildPreview>
  try {
    view = buildPreview(game, task, clone(source.input), run)
  } catch (e) {
    return empty('invalid', { kind: 'validation', message: `這份輸入不合 ${task} 這個任務：${(e as Error).message}`, details: [] })
  }
  const outcome: TaskOutcome = await game.prompts.trial(task, clone(source.input), { ...run, ...(o.signal ? { signal: o.signal } : {}) })
  const attempts = outcome.attempts
  const last = attempts[attempts.length - 1]
  const cancelled = outcome.status === 'failed' && outcome.error?.kind === 'cancel'
  const user = attempts[0]?.prompt ?? view.preview.request.messages[0]?.content ?? ''
  const system = view.preview.request.system
  const request: TrialRequest = {
    target: view.target, adult: view.adult, system, user, chars: { system: system.length, user: user.length, total: system.length + user.length }, rows: view.rows,
  }
  const status: TrialResult['status'] = cancelled ? 'cancelled' : outcome.status
  const t0 = attempts[0]?.start ?? 0
  const original = originalOf(game, source)
  return {
    task, source: info, status, request,
    answer: { raw: last?.raw ?? '', ...(outcome.value !== undefined ? { value: clone(outcome.value) } : {}), ...(outcome.model !== undefined ? { model: outcome.model } : {}), ...(last?.served !== undefined ? { served: last.served } : {}) },
    check: {
      ok: outcome.status === 'done', clamps: clone(outcome.clamps), marks: [...outcome.marks], ...(outcome.error ? { error: clone(outcome.error) } : {}),
      attempts: attempts.map((a): TrialAttempt => ({
        n: a.n, model: a.model, ...(a.served !== undefined ? { served: a.served } : {}), fallbackModel: a.fallback === true, ms: Math.max(0, a.end - a.start),
        ...(a.usage ? { usage: { ...a.usage } } : {}), ...(a.error ? { error: { ...a.error, details: [...a.error.details] } } : {}),
      })),
      usedFallback: outcome.status === 'fallback', ms: last ? Math.max(0, last.end - t0) : 0,
    },
    diff: original && !cancelled ? diffTrial(original, { status: outcome.status, ...(outcome.value !== undefined ? { value: outcome.value } : {}), prompt: user, clamps: outcome.clamps }) : null,
    records: usageRecordsOf(task, outcome, { trial: true, ...(o.save !== undefined ? { save: o.save } : {}), ...(o.sourceName !== undefined ? { source: o.sourceName } : {}) }),
  }
}
