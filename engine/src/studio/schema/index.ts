// studio：欄位表（dev/adr/0024 D3 與文末「實作補記：M7-core-schema」；格式見 engine/schemas/README.md、DATA 1.3）。
// 欄位表只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（一致性測試 tests/data/schemas.test.ts 讓兩邊對得上）。
export * from './types'
export { checkEntry, checkNode, resolveNode, safeTest, whenHolds, whenList, whenText } from './check'
export type { CheckOptions, SchemaRoot } from './check'
export { FIELD_TABLE_META, PARAM_TABLE_META, coverageProblems, eachNode, fieldTableProblems, paramTableProblems } from './meta'
export { blankEntry, blankField, blankItem } from './blank'
export type { BlankFieldOptions } from './blank'
export { DESC_GROUP_LABEL, fieldsOfNode, formModel, widgetOf } from './form'
// 效果與條件的種類清單與參數表（M7-engine-followups 第 5 項）
export { CONDITION_GROUPS, battleEffectKinds, commonFirst, conditionKinds, effectKinds, kindCatalog, outcomeKinds, paramIndex, paramKey } from './kinds'
export type { KindCatalog, KindInfo, KindSource, ParamTables } from './kinds'
export type { FormField, FormModel, FormOption, FormVariant } from './form'
// 表單的分層與檢定的三格（v0.1.9 E2a）
export { AUTO_GROUP_LABEL, isFilled, layoutFor, layoutOf, splitFields } from './layout'
export type { FieldSplit, MoreGroup } from './layout'
export { dcOptions, readCheck, writeCheck } from './checks'
export type { CheckModel, CheckValue, DcOption } from './checks'
// 條件的選單（v0.1.9 E2c）
export { FLAG_KEYS, addCond, canFlip, condChoices, condKinds, dropCond, flipCond, joinConds, putCond, readConds } from './conds'
export type { CondKind, CondList, CondRow, CondShape } from './conds'
export { pathText, pickBranch, valueAt, walkEntry, withValue } from './walk'
export type { PathKey, WalkStep } from './walk'
