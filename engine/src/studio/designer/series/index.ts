// studio/designer/series 的公開介面（dev/adr/0141；SD-6）。每個函式的規格在 types.ts 的 SeriesDesigner。
export * from './types'
export { seriesCatalog } from './catalog'
export { editPerson, recutSeries, seriesPersonNotes, seriesPersonProblems, seriesSettingsProblems } from './person'
export { editItem, editPlan, itemStatus, pendingItems, planProblems, restoreDraft, startSeries } from './plan'
export { assembleSeries } from './assemble'
export { checkSeries } from './check'
export { runItems, runSeriesFix, runSeriesPerson, runSeriesPlan } from './run'
export { SERIES_DRAFT_VERSION, packSeries, unpackSeries } from './draft'
