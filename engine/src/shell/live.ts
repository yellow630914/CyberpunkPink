// L7 外殼：寫正文的即時狀態與判定卡（M7-live-text；dev/adr/0032；AI_TASKS 2.9 節）。
//
// 任務鏈在「套用」那一步切開之後（shell/ai/chain.ts），玩家看到的有兩件事：
// - 判定卡（JudgingView）：最新一條鏈還在決定結果（running）或停在半路等玩家（paused）時，這一次在判定什麼、骰子與 DC、每一步的白話名字與狀態、
//   正在跑的那一步的思考。畫面照它顯示，不自己判斷；按鈕能不能按照 actions（和任務鏈列同一份 StepActions）。
// - 日誌每一條的正文狀態（LiveText）：套用之後背景寫正文時，那一條的文字一段一段進來、思考、寫作中／寫好／失敗／被停掉。
//   寫好的正文寫回報告（存檔裡只有寫好的）；寫到一半、失敗、被停掉的只在這裡，讀檔之後就沒有了（那一條可以重寫）。
// 這裡只放形狀與純函式；Game 管登錄表（liveTexts、judging）。

import { stripThinking } from './ai/think'
import type { CheckRoll, GameState } from '../core/types'
import type { Kernel } from '../core/kernel'
import type { ActionPending, DegreeOutcome } from '../core/action/action'
import { degreeOutcomes } from '../core/action/action'
import { DEGREE_NAME } from '../core/rules/check'
import { isRecord } from '../core/util/sanitize'
import type { ChainRun, StepStatus } from './ai/chain'

/** 一條日誌的正文狀態：writing 寫作中、done 寫好了（還沒寫回報告的那一刻，例：判定中先留著）、failed 試到最後沒成、cancelled 被停掉。 */
export type LiveTextStatus = 'writing' | 'done' | 'failed' | 'cancelled'

/**
 * 一條日誌正在寫（或沒寫成）的正文（Game.liveTexts）。寫好、寫回報告之後就不在這裡了（畫面改讀報告的 narration）。
 * 正文與思考是模型的原文：**不篩選、不改寫**（使用者 2026-12-05 最高準則）；畫面只拿掉結尾的 <covered>（那是給程式對照的，不是正文）。
 */
export interface LiveText {
  /** 報告的 id；散文槽是 slot:<文字槽>:<ref> */
  key: string
  /** 寫回哪一份報告（散文槽的 ref 不一定是報告：那時是 ref） */
  report: string
  /** 散文槽的 id（一般的正文沒有） */
  slot?: string
  status: LiveTextStatus
  /** 到目前為止的正文（串流中是還沒驗證的原文，寫好是驗證過的） */
  text: string
  /** 思考：judge 是套用之前每一步的（已經跟著報告存了），text 是寫正文的（寫好才存） */
  thinking: { judge?: string; text?: string }
  /** 正在跑的那一步的白話名字（寫正文、潤色） */
  step?: string
  /** 失敗或被停掉的原因（給玩家看） */
  error?: string
}

/** 畫面顯示用的正文：拿掉思考（W3）與結尾的 <covered>（寫到一半時連半個標籤也拿掉）。其餘原樣。 */
export function shownText(raw: string): string {
  return stripThinking(raw).replace(/\n?<covered>[\s\S]*$/, '').replace(/\n?<(?:c(?:o(?:v(?:e(?:r(?:e(?:d)?)?)?)?)?)?)?$/, '')
}

/** 判定卡上的一步。 */
export interface JudgingStep {
  id: string
  /** 白話的名字（stepName） */
  name: string
  status: StepStatus
  /** 這一步在套用之後才跑（寫正文那一段）：判定卡把它列在最後、灰掉 */
  after: boolean
  /** 這一步的思考（串流中即時；只在記憶體） */
  thinking?: string
  /** 失敗的原因 */
  error?: string
}

/** 判定卡的骰子那一塊（有擲骰的鏈才有：自由行動、可能進場景的行動、談判）。 */
export interface JudgingCheck {
  natural: number
  total: number
  dc: number
  /** 參考 DC（判定可以在 ±3 之內調；判定完之前看的是它） */
  refDc: number
  parts: Array<{ label: string; value: number }>
  /** 照骰子算的成功程度（白話）；判定完之後數字、DC、加值與它都是判定定案的那一擲 */
  degree: string
  rerolls: number
  /** 每一種成功程度大概會怎樣（degreeOutcomes；只是參考） */
  outcomes: DegreeOutcome[]
}

/**
 * 判定卡（Game.judging）：最新一條鏈還在決定結果（running）或停在半路（paused）時才有。套用了（寫正文在背景）就沒有：判定卡收起來，日誌那一條接著寫。
 */
export interface JudgingView {
  status: 'running' | 'paused'
  /** 任務鏈的 id */
  chain: string
  run: string
  /** 這一次在做什麼（行動或事件的名字；回退選單上那一步的名字） */
  title: string
  /** 對象的名字（有對象的行動） */
  target?: string
  /** 玩家的原話 */
  text?: string
  check?: JudgingCheck
  steps: JudgingStep[]
  /** 正在判定的那一步的白話名字（判定中才有） */
  current?: string
  /** 正在判定的那一步的思考（判定中才有；服務商沒回傳就沒有） */
  thinking?: string
  /** 停在哪一步（paused 才有） */
  failed?: string
}

/** 鏈的草稿裡的擲骰（自由行動、可能進場景的行動、談判的 roll 那一步交的 ActionPending）。 */
function pendingOf(run: ChainRun): ActionPending | undefined {
  const p = run.draft.roll
  return isRecord(p) && isRecord(p.roll) && isRecord(p.input) && typeof p.refDc === 'number' ? (p as unknown as ActionPending) : undefined
}

/**
 * 判定定案的那一擲（judge、judge_by_rules 的結果；還沒判定就沒有）：判定可以換屬性、基本功與難度，程式用同一顆骰重算（sanitizeJudgment）。
 * 判定卡的數字、難度與成功程度都要出自同一份（v0.1.9 H12：數字是先擲的智識 12 對 DC 13，成敗卻是判定的「成功」）。
 */
function judgedRoll(run: ChainRun): CheckRoll | undefined {
  for (const id of ['judge', 'judge_by_rules']) {
    const j = run.draft[id] as { judgment?: { roll?: CheckRoll } } | undefined
    const r = j?.judgment?.roll
    if (isRecord(r) && Object.hasOwn(DEGREE_NAME, String(r.degree))) return r as unknown as CheckRoll
  }
  return undefined
}

/**
 * 組判定卡（純函式：只讀鏈、kernel 與狀態）。outcomes 由呼叫的人快取（同一顆骰子算一次）。
 * label 是 Game 開這條鏈時給的名字（回退選單那一步的名字）。
 */
export function judgingOf(k: Kernel, state: GameState, run: ChainRun, label: string, cache?: Map<string, DegreeOutcome[]>): JudgingView | null {
  if (run.status !== 'running' && run.status !== 'paused') return null
  const steps: JudgingStep[] = run.steps.filter((s) => s.kind !== 'apply').map((s) => ({
    id: s.id, name: run.stepName(s.id), status: s.status, after: run.isTextStep(s.id),
    ...(s.thinking ? { thinking: s.thinking } : {}), ...(s.error ? { error: s.error.message } : {}),
  }))
  const running = steps.find((s) => s.status === 'running' && !s.after) ?? steps.find((s) => s.status === 'running')
  const failed = steps.find((s) => s.status === 'failed')
  const view: JudgingView = { status: run.status, chain: run.template.chain, run: run.id, title: label, steps }
  const pending = pendingOf(run)
  const input = pending?.input ?? (isRecord(run.input) && isRecord((run.input as { action?: unknown }).action) ? (run.input as { action: ActionPending['input'] }).action : undefined)
  if (input?.target && typeof input.target === 'string') {
    const who = state.actors[input.target]?.name
    if (who) view.target = who
  }
  if (input?.text && typeof input.text === 'string') view.text = input.text
  if (pending) {
    const key = `${pending.input.kind}:${pending.roll.natural}:${pending.reroll}`
    let outcomes = cache?.get(key)
    if (!outcomes) {
      outcomes = degreeOutcomes(k, state, pending)
      cache?.set(key, outcomes)
    }
    const roll = judgedRoll(run) ?? pending.roll
    view.check = {
      natural: roll.natural, total: roll.total, dc: roll.dc, refDc: pending.refDc,
      parts: roll.parts.map((p) => ({ label: p.label, value: p.value })),
      degree: DEGREE_NAME[roll.degree], rerolls: pending.reroll, outcomes,
    }
  }
  if (run.status === 'running' && running) {
    view.current = running.name
    if (running.thinking) view.thinking = running.thinking
  }
  if (run.status === 'paused' && failed) view.failed = failed.id
  return view
}
