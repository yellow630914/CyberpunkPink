// 任務設計師的 studio 那一半（dev/adr/0125；QD-2）：切目錄、組合、整條檢查與錯誤字、三個階段的編排（run.ts）
export type { DesignerOutcome, DesignerProblem, DesignerRunOpts, DesignerStageStatus, QuestDesign } from './types'
export { DESIGNER_ENEMIES_MAX, DESIGNER_FEEDBACK_MAX, DESIGNER_ITEMS_MAX, DESIGNER_ITEM_CATEGORIES } from './types'
export { designerCatalog, designerSettingsProblems } from './catalog'
export { assembleQuest, rewardSlots } from './assemble'
export { designerErrorLines, designerProblems, stageOfPath } from './problems'
export { editOutline, runFix, runOutline, runRest, startDesign } from './run'
