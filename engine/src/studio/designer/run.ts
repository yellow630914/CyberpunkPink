// 任務設計師的三個階段編排（dev/adr/0125 決定第 2、3、5 節；QD-2 第 4 部分）：startDesign、runOutline、editOutline、runRest、runFix。
// 都回新的一份、不改傳進來的；永遠不丟錯。AI 交的數字與字原樣收下（不夾值、不掃字；最高準則）。
// 用 Game.prompts.run 跑 quest_designer（請求的 meta.chain 是 designer，用量照正式的算）；提示詞組用玩家目前的（玩家可以在 AI 工坊調它）。

import type { GameState } from '../../core'
import { clone } from '../../core'
import type { Game } from '../../shell'
import type { AiErrorKind } from '../../shell/ai/provider'
import type {
  DesignerOutline, DesignerNode, DesignerRow, DesignerSettings, DesignerSlotReward, DesignerStage, QuestDesignerInput,
} from '../../shell/ai/questDesigner'
import {
  DESIGNER_BATCH_OVER, DESIGNER_BATCH_SIZE, DESIGNER_BEATS_MAX, DESIGNER_STAGES, QUEST_DESIGNER_CHAIN, QUEST_DESIGNER_TASK, checkOutline, isAdultDesign,
} from '../../shell/ai/questDesigner'
import type { RewriteInput } from '../../shell/ai/designerParts'
import { usageRecordsOf } from '../prompts/usage'
import { buildView, takenIds } from '../world/view'
import type { WorldContext, WorldView } from '../world/types'
import { assembleQuest, rewardSlots } from './assemble'
import { designerCatalog } from './catalog'
import { designerErrorBrief, isLineError } from './errors'
import { designerProblems } from './problems'
import type { DesignerProblem, DesignerRunOpts, QuestDesign } from './types'
import { DESIGNER_FEEDBACK_MAX } from './types'

/** 一個新的設計：切好目錄，三個階段都還沒跑。state 是進行中那一局的狀態（沒有局給 null）。 */
export function startDesign(view: WorldView, settings: DesignerSettings, state: GameState | null = null): QuestDesign {
  return {
    settings: clone(settings),
    catalog: designerCatalog(view, settings, state),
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

/** 目錄照現在的世界與現在的這一局重切（接著跑之前；草稿不存目錄，放了一陣子的稿也不會拿著別局揭露的介紹去問）。 */
export function recutDesign(view: WorldView, design: QuestDesign, state: GameState | null = null): QuestDesign {
  return { ...design, catalog: designerCatalog(view, design.settings, state) }
}

/** 大綱換了：任務點與報酬有稿的標成要重跑，組好的與整條檢查的結果清掉。 */
function staleAfterOutline(d: QuestDesign): void {
  if (d.nodes !== null) d.status.nodes = 'stale'
  if (d.rewards !== null) d.status.rewards = 'stale'
  delete d.partial
  d.quest = null
  d.problems = []
}

/** 名字出現在文字裡的人（目錄的 npcs；名字至少 2 個字）：照出現的先後，同一處取較長的名字、重複的人只算一次。 */
function mentionedIds(text: string, rows: readonly DesignerRow[]): string[] {
  const hits: Array<{ at: number; end: number; id: string }> = []
  for (const r of rows) {
    const name = typeof r.name === 'string' ? r.name.trim() : ''
    if (Array.from(name).length < 2 || name === r.id) continue
    const at = text.indexOf(name)
    if (at >= 0) hits.push({ at, end: at + name.length, id: r.id })
  }
  hits.sort((a, b) => a.at - b.at || b.end - a.end)
  const out: string[] = []
  let end = -1
  for (const h of hits) {
    if (h.at < end) continue // 被前面較長的名字蓋住
    end = h.end
    if (!out.includes(h.id)) out.push(h.id)
  }
  return out
}

/**
 * 綁定跟著大綱（QD-7）：玩家改過標題或說明的任務點，文字裡寫到的人（目錄的名字）就是這一點的人：who 換成他們；
 * 這一點綁在人身上（at 是 npc）時，綁的人也換成寫到的第一位（原本綁的人也有被寫到就不動）。沒改過的、文字裡沒有人名的不動。
 */
function followNames(before: DesignerOutline | null, outline: DesignerOutline, rows: readonly DesignerRow[]): void {
  for (const b of outline.beats) {
    const old = before?.beats.find((x) => x.key === b.key)
    if (old && old.title === b.title && old.gist === b.gist) continue
    const ids = mentionedIds(`${b.title}\n${b.gist}`, rows)
    if (ids.length === 0) continue
    b.who = ids
    if (b.at.where === 'npc' && !ids.includes(b.at.id)) b.at = { ...b.at, id: ids[0]! }
  }
}

/** 玩家改過大綱：換上去（不驗、不跑 AI），大綱算 done，後面的稿標成要重跑。改過的任務點的人跟著文字（followNames）。 */
export function editOutline(design: QuestDesign, outline: DesignerOutline): QuestDesign {
  const d = clone(design)
  const next = clone(outline)
  followNames(d.outline, next, d.catalog.npcs)
  d.outline = next
  d.status.outline = 'done'
  d.errors.outline = []
  delete d.kinds?.outline
  d.feedback = 0
  staleAfterOutline(d)
  return d
}

/** 結果格照目前的任務點重列；格子變了，寫好的報酬標成要重跑。 */
function relist(d: QuestDesign): void {
  const ids = (list: ReadonlyArray<{ slot: string }>): string => list.map((s) => s.slot).join()
  const slots = d.outline && d.nodes ? rewardSlots(d.outline, d.nodes) : []
  if (d.rewards !== null && d.status.rewards === 'done' && ids(slots) !== ids(d.slots)) d.status.rewards = 'stale'
  d.slots = slots
}

/** 玩家改過任務點的內容：換上去（不驗、不跑 AI、不動階段狀態）。組好的與檢查的結果清掉，要用時再組（assembleDesign）。 */
export function editNodes(design: QuestDesign, nodes: readonly DesignerNode[]): QuestDesign {
  const d = clone(design)
  d.nodes = clone([...nodes])
  delete d.partial
  relist(d)
  return unassembled(d)
}

/** 玩家改過報酬：同 editNodes。 */
export function editRewards(design: QuestDesign, rewards: readonly DesignerSlotReward[]): QuestDesign {
  const d = clone(design)
  d.rewards = clone([...rewards])
  return unassembled(d)
}

function unassembled(d: QuestDesign): QuestDesign {
  d.quest = null
  d.problems = []
  d.feedback = 0
  return d
}

/** 三個階段都跑好了（可以組成一條任務線）。 */
export const designReady = (d: QuestDesign): boolean =>
  d.outline !== null && d.outline.beats.length > 0 && d.nodes !== null && d.rewards !== null && DESIGNER_STAGES.every((s) => d.status[s] === 'done')

/** 組起來、整條檢查（玩家改過內容、或草稿讀回來之後；不跑 AI）。還沒跑好時原樣回。 */
export function assembleDesign(ctx: WorldContext, packId: string, design: QuestDesign): QuestDesign {
  if (!designReady(design)) return design
  const d = clone(design)
  assemble(ctx, packId, d)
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
    // 永遠不丟錯：沒有這個任務之類的程式面問題，當成這一階段失敗（原本的英文例外只放細節，不當成給玩家的話）
    const raw = e instanceof Error ? e.message : String(e)
    const message = '這一階段沒有跑成。'
    failStage(d, stage, 'bad_request', [message])
    d.error = { kind: 'bad_request', message, details: [raw] }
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
  // 驗證不過、格式不對：errors 是一條一句的檢查結果（回送時當 previous_error）；其他（斷網、金鑰、拒絕……）只留第一句白話，技術細節留在 d.error.details
  failStage(d, stage, error.kind, isLineError(error.kind) && error.details.length > 0 ? [...error.details] : [designerErrorBrief(error).head])
  return undefined
}

/** 這一階段失敗了：記狀態、錯誤一句一條、是哪一種錯。 */
function failStage(d: QuestDesign, stage: DesignerStage, kind: AiErrorKind, lines: string[]): void {
  d.status[stage] = 'failed'
  d.errors[stage] = lines
  d.kinds = { ...d.kinds, [stage]: kind }
  d.outcome = 'failed'
}

/** 這一階段跑完了：稿存好，錯誤清空。 */
function stageDone(d: QuestDesign, stage: DesignerStage): void {
  d.status[stage] = 'done'
  d.errors[stage] = []
  delete d.kinds?.[stage]
}

/** 交一份目前的稿給介面存（這一次還沒跑完：上一次的結果不算數）。 */
function tellDraft(d: QuestDesign, o: DesignerRunOpts): void {
  if (!o.onDraft) return
  const now: QuestDesign = { ...clone(d), outcome: 'none' }
  delete now.error
  o.onDraft(now)
}

const baseInput = (d: QuestDesign) => ({ settings: d.settings, catalog: d.catalog, ...(d.series ? { series: d.series } : {}) })

/** 重寫時這一階段多帶的（上一版與玩家想怎麼改）；第一次寫、回送都沒有。 */
function rewriteOf<S extends DesignerStage>(d: QuestDesign, o: DesignerRunOpts, stage: S, pick: (was: NonNullable<QuestDesign[S]>) => unknown): RewriteInput {
  if (!o.rewrite) return {}
  const was = (o.rewrite.last ?? d)[stage], last = was === null ? undefined : pick(was as NonNullable<QuestDesign[S]>)
  return { ...(last !== undefined ? { last: clone(last) } : {}), wish: o.rewrite.wish }
}
/** 上一版裡還對得上的那幾筆；一筆都沒有就不帶。 */
const someOf = <T>(list: readonly T[], keep: (x: T) => boolean): T[] | undefined => { const out = list.filter(keep); return out.length > 0 ? out : undefined }

/** 跑大綱。draft、previousError 是回送時帶的（目前的大綱與那幾條錯）。成功回 true。 */
async function outlineStep(game: Game, d: QuestDesign, o: DesignerRunOpts, again: { previousError: string[] } | null): Promise<boolean> {
  const input: QuestDesignerInput = { stage: 'outline', ...baseInput(d), ...(again ? (d.outline ? { draft: clone(d.outline) } : {}) : rewriteOf(d, o, 'outline', (x) => x)) }
  const value = await step<DesignerOutline>(game, d, 'outline', input, o, { feedback: again !== null, batch: 1, batches: 1, ...(again ? { previousError: again.previousError } : {}) })
  if (value === undefined) return false
  d.outline = value
  stageDone(d, 'outline')
  staleAfterOutline(d)
  tellDraft(d, o)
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

/** 任務點的稿：每一批都成功才回 true。lines 是回送時每一批要帶的錯（沒有的批不重跑）；null 是第一次，每批都跑，上一次停在半路時（partial）寫好的批不重跑。 */
async function nodesStep(game: Game, d: QuestDesign, o: DesignerRunOpts, lines: ((keys: string[]) => string[]) | null): Promise<boolean> {
  const outline = d.outline!
  const batches = batchesOf(outline)
  const old = d.nodes ?? []
  const parts = new Map<string, DesignerNode>()
  for (const n of old) parts.set(n.key, n)
  const fresh = new Map((lines ? [] : d.partial ?? []).map((n) => [n.key, n]))
  for (const n of fresh.values()) parts.set(n.key, n)
  for (let i = 0; i < batches.length; i++) {
    const keys = batches[i]!
    if (keys.every((k) => fresh.has(k))) continue
    const errs = lines ? lines(keys) : []
    if (lines && errs.length === 0) continue
    const input: QuestDesignerInput = {
      stage: 'nodes', ...baseInput(d), outline: clone(outline), keys: [...keys],
      ...(lines ? { draft: keys.map((k) => parts.get(k)).filter((n): n is DesignerNode => n !== undefined).map((n) => clone(n)) }
        : rewriteOf(d, o, 'nodes', (was) => someOf(was, (n) => keys.includes(n.key)))),
    }
    const value = await step<{ nodes: DesignerNode[] }>(game, d, 'nodes', input, o, { feedback: lines !== null, batch: i + 1, batches: batches.length, previousError: errs })
    if (value === undefined) return false // 任何一批失敗或取消就停，nodes 保持原來的
    for (const n of value.nodes) parts.set(n.key, n)
    if (!lines && i < batches.length - 1) {
      for (const n of value.nodes) fresh.set(n.key, n)
      d.partial = clone([...fresh.values()])
      tellDraft(d, o)
    }
  }
  delete d.partial
  d.nodes = outline.beats.map((b) => parts.get(b.key)).filter((n): n is DesignerNode => n !== undefined)
  relist(d)
  if (!lines && d.rewards !== null) d.status.rewards = 'stale'
  d.quest = null // 之前組好的是舊的任務點（回送那一輪跑完會再組）
  d.problems = []
  stageDone(d, 'nodes')
  tellDraft(d, o)
  return true
}

/** 報酬：照目前的任務點列結果格、跑一次。成功回 true。 */
async function rewardsStep(game: Game, d: QuestDesign, o: DesignerRunOpts, again: { previousError: string[] } | null): Promise<boolean> {
  const outline = d.outline!
  const nodes = d.nodes!
  const slots = rewardSlots(outline, nodes)
  const input: QuestDesignerInput = {
    stage: 'rewards', ...baseInput(d), outline: clone(outline), nodes: clone(nodes), slots: clone(slots),
    ...(again ? (d.rewards ? { draft: clone(d.rewards) } : {}) : rewriteOf(d, o, 'rewards', (was) => someOf(was, (r) => slots.some((s) => s.slot === r.slot)))),
  }
  const value = await step<{ slots: DesignerSlotReward[] }>(game, d, 'rewards', input, o, { feedback: again !== null, batch: 1, batches: 1, ...(again ? { previousError: again.previousError } : {}) })
  if (value === undefined) return false
  d.slots = slots
  d.rewards = value.slots
  stageDone(d, 'rewards')
  tellDraft(d, o)
  return true
}

/** 組成任務線、整條檢查（錯誤與警告都在 problems）。 */
function assemble(ctx: WorldContext, packId: string, d: QuestDesign): void {
  const quest = assembleQuest({ settings: d.settings, outline: d.outline!, nodes: d.nodes!, rewards: d.rewards ?? [], catalog: d.catalog }, takenIds(buildView(ctx), 'quest'), d.id)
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

/** 大綱本身的格式與引用有問題的話（和 AI 交的大綱同一套檢查，一條一句）；沒有問題是空的。任務點數量只擋 0 個（玩家刪到剩 1 個以上，引擎照樣組得起來）。 */
export function outlineProblems(d: Pick<QuestDesign, 'outline' | 'settings' | 'catalog'>): string[] {
  const o = d.outline
  if (o === null) return ['還沒有大綱。']
  const beats = Array.isArray(o.beats) ? o.beats.length : 0
  if (beats === 0) return ['大綱的任務點全部刪掉了，至少要留 1 個。']
  const r = checkOutline(o, { stage: 'outline', settings: d.settings, catalog: d.catalog })
  if (r.ok) return []
  const count = /^beats：要有 \d+～\d+ 個任務點/
  return r.errors.filter((e) => !(count.test(e) && beats >= 1 && beats <= DESIGNER_BEATS_MAX))
}

/** 大綱不合格：這一階段記成沒過（錯誤是檢查結果，重跑時帶回去給 AI），不送 AI。 */
function outlineBad(d: QuestDesign, lines: string[]): void {
  failStage(d, 'outline', 'validation', lines)
  d.error = { kind: 'validation', message: '驗證不過', details: [...lines] }
}

/** 任務點、報酬、組合、整條檢查與自動回送：from 是從哪一階段開始跑（nodes 跑完報酬一定要重跑）。失敗或取消回 false（結果記在 d 上）。 */
async function restSteps(game: Game, ctx: WorldContext, packId: string, d: QuestDesign, o: DesignerRunOpts, from: 'nodes' | 'rewards'): Promise<boolean> {
  if (from === 'nodes' && !(await nodesStep(game, d, o, null))) return false
  if (!(await rewardsStep(game, d, o, null))) return false
  assemble(ctx, packId, d)
  if (d.feedback < DESIGNER_FEEDBACK_MAX && (await feedbackRound(game, ctx, packId, d, o)) === 'stopped') return false
  finish(d)
  return true
}

/**
 * 大綱 done 之後的兩個階段：任務點（超過 6 個分批）、報酬、組合、整條檢查，錯誤歸到任務點或報酬時自動回送最多 1 輪
 * （大綱不自動回送）。o.only 是 rewards 時只跑報酬（runRewards）。大綱不是 done 時原樣回；大綱本身不合格（任務點全刪了、引用查不到……）時不送 AI，大綱記成沒過（玩家按「請 AI 再修一次」回送大綱）。
 */
export async function runRest(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  if (o.only === 'rewards') return runRewards(game, ctx, packId, design, o)
  const d = clone(design)
  if (d.status.outline !== 'done' || d.outline === null) return d
  const bad = outlineProblems(d)
  if (bad.length > 0) {
    outlineBad(d, bad)
    return d
  }
  await restSteps(game, ctx, packId, d, o, 'nodes')
  return d
}

/**
 * 只跑報酬（任務點寫好之後接著跑，或只重寫報酬）：任務點一個字都不動。組好、檢查，錯誤歸到報酬時自動回送 1 次。
 * 大綱或任務點還沒跑好時原樣回；大綱不合格時同 runRest。
 */
async function runRewards(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  const d = clone(design)
  if (d.status.outline !== 'done' || d.outline === null || d.status.nodes !== 'done' || d.nodes === null) return d
  const bad = outlineProblems(d)
  if (bad.length > 0) {
    outlineBad(d, bad)
    return d
  }
  delete d.partial
  if (!(await rewardsStep(game, d, o, null))) return d
  assemble(ctx, packId, d)
  const errs = errorsAt(d, 'rewards').map((p) => p.line)
  if (errs.length > 0) {
    if (!(await rewardsStep(game, d, o, { previousError: errs }))) return d
    assemble(ctx, packId, d)
  }
  finish(d)
  return d
}

/** 整條檢查裡歸到大綱的錯誤，加上沒有歸到任何階段的（程式寫的欄位出錯，源頭多半在大綱）；有歸到任務點或報酬的錯誤時，後者不算。 */
function outlineLines(d: QuestDesign): string[] {
  const errs = d.problems.filter((p) => p.problem.level === 'error')
  const lines = errs.filter((p) => p.stage === 'outline').map((p) => p.line)
  if (errs.some((p) => p.stage === 'nodes' || p.stage === 'rewards')) return lines
  return [...lines, ...errs.filter((p) => p.stage === null).map((p) => p.line)]
}

/**
 * 玩家按「請 AI 再修一次」：照現在哪裡不對，重跑對應的那一階段（不受 DESIGNER_FEEDBACK_MAX 管）。
 * ①大綱沒有、失敗、或有錯（驗證不過的檢查結果、整條檢查歸到大綱或沒歸到階段的）：重跑大綱（有稿時帶目前的大綱當 draft 與那幾條錯；斷網之類沒有可帶的錯就單純重跑），
 *   任務點與報酬標成要重跑，停在大綱；
 * ②任務點或報酬失敗（斷網、驗證不過）或還沒跑：從失敗的那一階段接著跑完（任務點重跑了報酬也要重跑），組好、檢查、自動回送；
 * ③組好了但整條檢查有歸到任務點或報酬的錯：回送一輪。都沒有時原樣回。
 */
export async function runFix(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o: DesignerRunOpts = {}): Promise<QuestDesign> {
  const d = clone(design)
  if (d.outline === null) {
    if (await outlineStep(game, d, o, null)) {
      d.feedback = 0
      finish(d)
    }
    return d
  }
  // 後面的階段失敗了（問題是新的）：舊的整條檢查結果不算，先把失敗的階段跑完
  const laterFailed = d.status.nodes === 'failed' || d.status.rewards === 'failed'
  const lines = [
    ...(d.status.outline === 'failed' && isLineError(d.kinds?.outline) ? d.errors.outline : []),
    ...(laterFailed ? [] : outlineLines(d)),
  ]
  if (lines.length > 0 || d.status.outline === 'failed') {
    if (await outlineStep(game, d, o, lines.length > 0 ? { previousError: lines } : null)) {
      if (lines.length > 0) d.feedback += 1
      finish(d)
    }
    return d
  }
  const nodesOpen = d.status.nodes !== 'done' || d.nodes === null
  if (nodesOpen || d.status.rewards !== 'done' || d.rewards === null) {
    if (d.status.outline !== 'done') return d
    const bad = outlineProblems(d)
    if (bad.length > 0) {
      outlineBad(d, bad)
      return d
    }
    await restSteps(game, ctx, packId, d, o, nodesOpen ? 'nodes' : 'rewards')
    return d
  }
  if (d.quest === null || (errorsAt(d, 'nodes').length === 0 && errorsAt(d, 'rewards').length === 0)) return d
  if ((await feedbackRound(game, ctx, packId, d, o)) === 'done') finish(d)
  return d
}
