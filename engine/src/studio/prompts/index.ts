// studio/prompts：AI 工坊的引擎那一半（M7-studio-prompts；dev/work/M7-studio-prompts.md；PROMPTS 第 2 節）。
// 預覽（逐塊的位置、來源、字數、快取斷點、成人區塊，世界書每一條的狀態與字數，各段總字數與預算）、三方比較與合併、變數字典、靜態檢查。
// 全部是純函式：環境（預設、舊版預設、任務與文字槽）由呼叫端用 promptsCtx(game) 取；不改狀態、不改傳進來的提示詞組；不做詞表檢查。
// 試跑、用量、連線測試與請 AI 看一下是 M7-studio-trial（第 24 張）。
export type { PromptTaskInfo, PromptsCtx } from './ctx'
export { hasTarget, promptsCtx, taskIdOf } from './ctx'
export type { PreviewBudget, PreviewGroup, PreviewGroupTotal, PreviewLoreRow, PreviewRow, PreviewView } from './preview'
export { GROUP_LABEL as PREVIEW_GROUP_LABEL, LORE_STATUS_LABEL, PROMPT_BUDGETS, SOURCE_LABEL as BLOCK_SOURCE_LABEL, buildPreview, groupOf as previewGroupOf, loreCharsOf, previewProblems, previewView } from './preview'
export type { CompareGroup, CompareKind, CompareResolution, CompareRow, CompareStatus, PromptCompare } from './compare'
export { COMPARE_GROUP_LABEL, changedRows, comparePrompts, mergeNewDefaults, rowsByGroup } from './compare'
export type { OutsideVar, PromptVarsView } from './vars'
export { knownVarsFor, outsideVarsOf, promptVarsView } from './vars'
export type { PromptText } from './texts'
export { promptTexts } from './texts'
export type { ProblemLevel, PromptProblem, PromptProblemCode } from './check'
export { REGEX_LONG, STYLE_CATEGORIES, checkPrompts, problemCounts, slowRegexReason } from './check'
