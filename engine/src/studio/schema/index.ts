// studio：欄位表（dev/adr/0024 D3 與文末「實作補記：M7-core-schema」；格式見 engine/schemas/README.md、DATA 1.3）。
// 欄位表只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（一致性測試 tests/data/schemas.test.ts 讓兩邊對得上）。
export * from './types'
export { checkEntry, checkNode, resolveNode, safeTest, whenHolds, whenList, whenText } from './check'
export type { CheckOptions, SchemaRoot } from './check'
export { FIELD_TABLE_META, coverageProblems, eachNode, fieldTableProblems } from './meta'
export { blankEntry, blankField } from './blank'
export type { BlankFieldOptions } from './blank'
export { formModel, widgetOf } from './form'
export type { FormField, FormModel, FormOption } from './form'
export { pathText, pickBranch, valueAt, walkEntry, withValue } from './walk'
export type { PathKey, WalkStep } from './walk'
