// 任務設計師的 studio 那一半（dev/adr/0125；QD-2）：切目錄、組合、整條檢查與錯誤字、三個階段的編排（run.ts）
export type { DesignerOutcome, DesignerProblem, DesignerRunOpts, DesignerStageStatus, QuestDesign } from './types'
export { DESIGNER_ENEMIES_MAX, DESIGNER_FEEDBACK_MAX, DESIGNER_ITEMS_MAX, DESIGNER_ITEM_CATEGORIES } from './types'
export type { DesignerPeopleGroup } from './catalog'
export { designerCatalog, designerPeopleChoices, designerPeopleGroups, designerSettingsProblems } from './catalog'
export type { DesignerErrorBrief } from './errors'
export { designerErrorBrief, designerNeedsFix, isLineError } from './errors'
export { assembleQuest, resolvePlaces, rewardSlots } from './assemble'
export { designerErrorLines, designerProblems, stageOfPath } from './problems'
export { assembleDesign, designReady, editNodes, editOutline, editRewards, recutDesign, runFix, runOutline, runRest, startDesign } from './run'
export type { DesignDraft, DesignerForm } from './draft'
export { DESIGN_DRAFT_VERSION, emptyDesignerForm, packDraft, unpackDraft } from './draft'
// 系列設計師（任務設計師第二版；dev/adr/0141；SD-6）：大綱的修改、分步驟寫、接線、整組檢查與回送、草稿
export * from './series'
