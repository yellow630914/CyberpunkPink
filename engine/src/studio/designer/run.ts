// 任務設計師的三個階段編排（dev/adr/0125 決定第 2、3、5 節；QD-2 第 4 部分）：startDesign、runOutline、editOutline、runRest、runFix。
// 都回新的一份、不改傳進來的；永遠不丟錯。AI 交的數字與字原樣收下（不夾值、不掃字；最高準則）。
// 用 Game.prompts.run 跑 quest_designer（請求的 meta.chain 是 designer，用量照正式的算）；提示詞組用玩家目前的（玩家可以在 AI 工坊調它）。

import { clone } from '../../core'
import type { Game } from '../../shell'
import type {
  DesignerNode, DesignerOutline, DesignerSettings, DesignerSlotReward, DesignerStage, QuestDesignerInput,
} from '../../shell/ai/questDesigner'
import {
  DESIGNER_BATCH_OVER, DESIGNER_BATCH_SIZE, QUEST_DESIGNER_CHAIN, QUEST_DESIGNER_TASK, isAdultDesign,
} from '../../shell/ai/questDesigner'
import { usageRecordsOf } from '../prompts/usage'
import { buildView, takenIds } from '../world/view'
import type { WorldContext, WorldView } from '../world/types'
import { assembleQuest, rewardSlots } from './assemble'
import { designerCatalog } from './catalog'
import { designerProblems } from './problems'
import type { DesignerProblem, DesignerRunOpts, QuestDesign } from './types'
import { DESIGNER_FEEDBACK_MAX } from './types'

/** 一個新的設計：切好目錄，三個階段都還沒跑。 */
export function startDesign(view: WorldView, settings: DesignerSettings): QuestDesign {
  return {
    settings: clone(settings),
    catalog: designerCatalog(view, settings),
    outline: null,
    nodes: null,
    slots: [],
    rewards: null,
    status: { outline: 'todo', nodes: 'todo', rewards: 'todo' },
    errors: { outline: [], nodes: [], rewards: [] },
    quest: null,
    problems: [],
    feedback: 0,
    outcome: 'none',
    records: [],
  }
}

/** 大綱換了：任務點與報酬有稿的標成要重跑，組好的與整條檢查的結果清掉。 */
function staleAfterOutline(d: QuestDesign): void {
  if (d.nodes !== null) d.status.nodes = 'stale'
  if (d.rewards !== null) d.status.rewards = 'stale'
  d.quest = null
  d.problems = []
}

/** 玩家改過大綱：換上去（不驗、不跑 AI），大綱算 done，後面的稿標成要重跑。 */
export function editOutline(design: QuestDesign, outline: DesignerOutline): QuestDesign {
  const d = clone(design)
  d.outline = clone(outline)
  d.status.outline = 'done'
  d.errors.outline = []
  d.feedback = 0
  staleAfterOutline(d)
  return d
}

// ---- 跑一次 ----

interface StepOpts {
  feedback: boolean
  batch: number
  batches: number
  previousError?: string[]
}

/**
 * 跑一次任務（一個階段的一批）。成功回交的稿（不動階段狀態，由呼叫的人在全部成功後設）；
 * 其他情況（退路、失敗、取消）把結果記在 d 上、回 undefined，呼叫的人就停。每一次的請求紀錄接在 records 後面。
 */
async function step<V>(game: Game, d: QuestDesign, stage: DesignerStage, input: QuestDesignerInput, o: DesignerRunOpts, s: StepOpts): Promise<V | undefined> {
  if (o.signal?.aborted) {
    d.outcome = 'cancelled'
    d.error = { kind: 'cancel', message: '取消', details: [] }
    return undefined
  }
  o.onProgress?.({ stage, batch: s.batch, batches: s.batches, feedback: s.feedback })
  let outcome
  try {
    outcome = await game.prompts.run(QUEST_DESIGNER_TASK, input, {
      chain: QUEST_DESIGNER_CHAIN,
      adult: isAdultDesign(d.settings),
      ...(s.previousError && s.previousError.length > 0 ? { previousError: s.previousError } : {}),
      ...(o.signal ? { signal: o.signal } : {}),
    })
  } catch (e) {
    // 永遠不丟錯：沒有這個任務之類的程式面問題，當成這一階段失敗
    const message = e instanceof Error ? e.message : String(e)
    d.status[stage] = 'failed'
    d.errors[stage] = [message]
    d.outcome = 'failed'
    d.error = { kind: 'bad_request', message, details: [message] }
    return undefined
  }
  d.records.push(...usageRecordsOf(QUEST_DESIGNER_TASK, outcome, { trial: false, ...(o.save !== undefined ? { save: o.save } : {}) }))
  if (outcome.status === 'done') return clone(outcome.value) as V
  if (outcome.status === 'fallback') {
    // AI 關著或這個任務沒有來源：沒有稿，階段不變，照實說
    d.outcome = 'unavailable'
    if (outcome.error) d.error = clone(outcome.error)
    return undefined
  }
  const error = outcome.error ?? { kind: 'validation' as const, message: '沒有拿到合格的稿', details: [] }
  d.error = clone(error)
  if (error.kind === 'cancel') {
    d.outcome = 'cancelled' // 之前的稿都留著、這一階段不變
    return undefined
  }
  d.status[stage] = 'failed'
  d.errors[stage] = error.details.length > 0 ? [...error.details] : [error.message]
  d.outcome = 'failed'
  return undefined
}

/** 這一階段跑完了：稿存好，錯誤清空。 */
function stageDone(d: QuestDesign, stage: DesignerStage): void {
  d.status[stage] = 'done'
  d.errors[stage] = []
}

const baseInput = (d: QuestDesign) => ({ settings: d.settings, catalog: d.catalog })

/** 跑大綱。draft、previousError 是回送時帶的（目前的大綱與那幾條錯）。成功回 true。 */
async function outlineStep(game: Game, d: QuestDesign, o: DesignerRunOpts, again: { previousError: string[] } | null): Promise<boolean> {
  const input: QuestDesignerInput = { stage: 'outline', ...baseInput(d), ...(again && d.outline ? { draft: clone(d.outline) } : {}) }
  const value = await step<DesignerOutline>(game, d, 'outline', input, o, { feedback: again !== null, batch: 1, batches: 1, ...(again ? { previousError: again.previousError } : {}) })
  if (value === undefined) return false
  d.outline = value
  stageDone(d, 'outline')
  staleAfterOutline(d)
  return true
}

/** 跑大綱（第一個階段）。成功時任務點與報酬如果已經有稿就標成要重跑，組好的清掉。 */
export async function runOutline(game: Game, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  const d = clone(design)
  if (await outlineStep(game, d, o, null)) {
    d.feedback = 0
    d.outcome = 'done'
    delete d.error
  }
  return d
}

// ---- 任務點、報酬 ----

/** 任務點分批：超過 DESIGNER_BATCH_OVER 個時每批 DESIGNER_BATCH_SIZE 個，照大綱的順序。 */
function batchesOf(outline: DesignerOutline): string[][] {
  const keys = outline.beats.map((b) => b.key)
  if (keys.length <= DESIGNER_BATCH_OVER) return [keys]
  const out: string[][] = []
  for (let i = 0; i < keys.length; i += DESIGNER_BATCH_SIZE) out.push(keys.slice(i, i + DESIGNER_BATCH_SIZE))
  return out
}

/** 一批任務點的稿：全部成功才回 true。lines 是回送時每一批要帶的錯（沒有的批不重跑）；null 是第一次，每批都跑。 */
async function nodesStep(game: Game, d: QuestDesign, o: DesignerRunOpts, lines: ((keys: string[]) => string[]) | null): Promise<boolean> {
  const outline = d.outline!
  const batches = batchesOf(outline)
  const old = d.nodes ?? []
  const parts = new Map<string, DesignerNode>()
  for (const n of old) parts.set(n.key, n)
  for (let i = 0; i < batches.length; i++) {
    const keys = batches[i]!
    const errs = lines ? lines(keys) : []
    if (lines && errs.length === 0) continue
    const input: QuestDesignerInput = {
      stage: 'nodes', ...baseInput(d), outline: clone(outline), keys: [...keys],
      ...(lines ? { draft: keys.map((k) => parts.get(k)).filter((n): n is DesignerNode => n !== undefined).map((n) => clone(n)) } : {}),
    }
    const value = await step<{ nodes: DesignerNode[] }>(game, d, 'nodes', input, o, { feedback: lines !== null, batch: i + 1, batches: batches.length, previousError: errs })
    if (value === undefined) return false // 任何一批失敗或取消就停，nodes 保持原來的
    for (const n of value.nodes) parts.set(n.key, n)
  }
  d.nodes = outline.beats.map((b) => parts.get(b.key)).filter((n): n is DesignerNode => n !== undefined)
  stageDone(d, 'nodes')
  return true
}

/** 報酬：照目前的任務點列結果格、跑一次。成功回 true。 */
async function rewardsStep(game: Game, d: QuestDesign, o: DesignerRunOpts, again: { previousError: string[] } | null): Promise<boolean> {
  const outline = d.outline!
  const nodes = d.nodes!
  const slots = rewardSlots(outline, nodes)
  const input: QuestDesignerInput = {
    stage: 'rewards', ...baseInput(d), outline: clone(outline), nodes: clone(nodes), slots: clone(slots),
    ...(again && d.rewards ? { draft: clone(d.rewards) } : {}),
  }
  const value = await step<{ slots: DesignerSlotReward[] }>(game, d, 'rewards', input, o, { feedback: again !== null, batch: 1, batches: 1, ...(again ? { previousError: again.previousError } : {}) })
  if (value === undefined) return false
  d.slots = slots
  d.rewards = value.slots
  stageDone(d, 'rewards')
  return true
}

/** 組成任務線、整條檢查（錯誤與警告都在 problems）。 */
function assemble(ctx: WorldContext, packId: string, d: QuestDesign): void {
  const quest = assembleQuest({ settings: d.settings, outline: d.outline!, nodes: d.nodes!, rewards: d.rewards ?? [] }, takenIds(buildView(ctx), 'quest'))
  d.quest = quest
  d.problems = designerProblems(ctx, packId, quest, d)
}

const errorsAt = (d: QuestDesign, stage: DesignerStage): DesignerProblem[] => d.problems.filter((p) => p.problem.level === 'error' && p.stage === stage)

/**
 * 回送一輪（ADR 決定第 5 節第 3 點）：有歸到任務點或報酬的錯誤時，有錯的最早那一階段重跑（帶 <draft> 與那幾條錯）；
 * 它後面的報酬在結果格變了、或本身有錯時才重跑。重跑完再組、再檢查。回 done 是回送過了（不論改好沒有）；none 是沒有可送的；stopped 是中途失敗或取消（結果記在 d 上）。
 */
async function feedbackRound(game: Game, ctx: WorldContext, packId: string, d: QuestDesign, o: DesignerRunOpts): Promise<'done' | 'none' | 'stopped'> {
  const nodeErrs = errorsAt(d, 'nodes')
  const rewardErrs = errorsAt(d, 'rewards')
  if (nodeErrs.length === 0 && rewardErrs.length === 0) return 'none'
  if (nodeErrs.length > 0) {
    const before = JSON.stringify(d.slots)
    const lines = (keys: string[]): string[] => nodeErrs.filter((p) => keys.some((k) => p.line.includes(`任務點「${k}」`))).map((p) => p.line)
    // 對不到任何一批的錯（路徑指到大綱沒有的任務點）：每一批都帶全部的
    const matched = batchesOf(d.outline!).some((keys) => lines(keys).length > 0)
    if (!(await nodesStep(game, d, o, matched ? lines : () => nodeErrs.map((p) => p.line)))) return 'stopped'
    if (JSON.stringify(rewardSlots(d.outline!, d.nodes!)) !== before || rewardErrs.length > 0) {
      if (!(await rewardsStep(game, d, o, { previousError: rewardErrs.map((p) => p.line) }))) return 'stopped'
    }
  } else if (!(await rewardsStep(game, d, o, { previousError: rewardErrs.map((p) => p.line) }))) return 'stopped'
  assemble(ctx, packId, d)
  d.feedback += 1
  return 'done'
}

/** 任務點與報酬跑完之後：成功就算跑完（有沒有錯都算；錯誤在 problems）。 */
function finish(d: QuestDesign): void {
  d.outcome = 'done'
  delete d.error
}

/**
 * 大綱 done 之後的兩個階段：任務點（超過 6 個分批）、報酬、組合、整條檢查，錯誤歸到任務點或報酬時自動回送最多 1 輪
 * （大綱不自動回送）。大綱不是 done 時原樣回。
 */
export async function runRest(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  const d = clone(design)
  if (d.status.outline !== 'done' || d.outline === null) return d
  if (!(await nodesStep(game, d, o, null))) return d
  if (!(await rewardsStep(game, d, o, null))) return d
  assemble(ctx, packId, d)
  if (d.feedback < DESIGNER_FEEDBACK_MAX && (await feedbackRound(game, ctx, packId, d, o)) === 'stopped') return d
  finish(d)
  return d
}

/**
 * 玩家按「請 AI 再修一次」：有歸到大綱的錯誤時重跑大綱（帶目前的大綱當 draft 與那幾條錯），任務點與報酬標成要重跑，停在大綱；
 * 否則回送一輪任務點或報酬（不受 DESIGNER_FEEDBACK_MAX 管）。沒有錯誤時原樣回。
 */
export async function runFix(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  const d = clone(design)
  const outlineErrs = errorsAt(d, 'outline')
  if (outlineErrs.length > 0 && d.outline !== null) {
    if (await outlineStep(game, d, o, { previousError: outlineErrs.map((p) => p.line) })) {
      d.feedback += 1
      finish(d)
    }
    return d
  }
  if (d.quest === null || d.outline === null || d.nodes === null) return d
  if (errorsAt(d, 'nodes').length === 0 && errorsAt(d, 'rewards').length === 0) return d
  if ((await feedbackRound(game, ctx, packId, d, o)) === 'done') finish(d)
  return d
}
