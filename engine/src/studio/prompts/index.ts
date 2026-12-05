// studio/prompts：AI 工坊的引擎那一半（M7-studio-prompts；dev/work/M7-studio-prompts.md；PROMPTS 第 2 節）。
// 預覽（逐塊的位置、來源、字數、快取斷點、成人區塊，世界書每一條的狀態與字數，各段總字數與預算）、三方比較與合併、變數字典、靜態檢查。
// 全部是純函式：環境（預設、舊版預設、任務與文字槽）由呼叫端用 promptsCtx(game) 取；不改狀態、不改傳進來的提示詞組；不做詞表檢查。
// 試跑、用量統計、連線測試與請 AI 看一下是 M7-studio-trial（第 24 張）：trial.ts、usage.ts、connection.ts、review.ts。
export type { PromptGroup, PromptTargetInfo, PromptTaskInfo, PromptTreeGroup, PromptsCtx } from './ctx'
export { hasTarget, promptTree, promptsCtx, targetLabel, taskIdOf } from './ctx'
export type { PreviewBudget, PreviewGroup, PreviewGroupTotal, PreviewLoreRow, PreviewRow, PreviewView, SceneKindId } from './preview'
export { GROUP_LABEL as PREVIEW_GROUP_LABEL, LORE_OFF_LABEL, LORE_STATUS_LABEL, PROMPT_BUDGETS, SCENE_BLOCK_LABEL, layerOf, SOURCE_LABEL as BLOCK_SOURCE_LABEL, buildPreview, groupOf as previewGroupOf, loreCharsOf, previewProblems, previewView } from './preview'
export type { CompareGroup, CompareKind, CompareResolution, CompareRow, CompareStatus, PromptCompare } from './compare'
export { COMPARE_GROUP_LABEL, changedRows, comparePrompts, mergeNewDefaults, rowsByGroup } from './compare'
// 文風的編輯（M7-engine-followups 第 11 項）
export type { StyleEditField, StyleRow } from './styles'
export { STYLE_EDIT_FIELDS, moveStyle, styleRows, withStyle } from './styles'
export type { OutsideVar, PromptVarsView } from './vars'
export { knownVarsFor, outsideVarsOf, promptVarsView } from './vars'
export type { PromptText } from './texts'
export { promptTexts } from './texts'
export type { ProblemLevel, PromptProblem, PromptProblemCode } from './check'
export { REGEX_LONG, STYLE_CATEGORIES, checkPrompts, problemCounts, slowRegexReason } from './check'
export type { TrialAttempt, TrialDiff, TrialOpts, TrialOriginal, TrialRequest, TrialResult, TrialSample, TrialSource, LineDiff } from './trial'
export { diffLines, diffTrial, originalOf, runTrial, stepStateOf, trialSources } from './trial'
export type {
  LayerHit, UsageHint, UsagePrice, UsageQuery, UsageRecord, UsageRecordOpts, UsageRow, UsageScope, UsageSourceRow, UsageSummary, UsageTotals,
} from './usage'
export { CACHE_HINT_MIN_REQUESTS, CACHE_HINT_RATE, USAGE_KEEP_DAYS, dayOf, layerHits, pruneUsage, summarizeUsage, usageRecordsOf } from './usage'
// 任務的樣本情境（M7-engine-followups-2 第 8 項；資料 engine/data/prompts/samples/，PROMPT_SAMPLES）
export type { PromptSampleFile, PromptSamples, SampleProblem } from './samples'
export { SAMPLES_PER_TASK, SAMPLE_ID, SAMPLE_NAME_MAX, promptSampleProblems, samplesFor } from './samples'
// 任務頁的「世界書的範圍」（M7-engine-followups-2 第 10 項）
export type { TaskLoreMode, TaskLoreView } from './lore'
export { LORE_MODE_NAMES, TASK_LORE_MODES, taskLoreOf } from './lore'
export type { ConnectionItemId, ConnectionRow, ConnectionView } from './connection'
export { CONNECTION_ITEMS, connectionView, runConnectionTest } from './connection'
export type { PromptReviewBlock, PromptReviewInput, PromptReviewResult, ReviewItem, ReviewKind, ReviewOpts, ReviewPlan, ReviewSuggestion } from './review'
export { PROMPT_REVIEW_TASK, REVIEW_BLOCK_CHARS, REVIEW_CHAIN, REVIEW_KINDS, REVIEW_KIND_LABEL, REVIEW_MAX_BLOCKS, ensurePromptReviewTask, reviewInputOf, runPromptReview } from './review'
