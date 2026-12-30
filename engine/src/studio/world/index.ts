// studio/world：世界編輯器的引擎那一半（M7-studio-world；dev/work/M7-studio-world.md；UI 15.2）。
// 清單與頁簽的筆數（list）、空白與複製（view）、檢查（check）、用在哪（usage）、搜尋（search）、差異與還原（diff）、世界包的匯入與匯出（io）。
// 全部是純函式；欄位表與功能表由呼叫端放進 WorldContext（studio 不 import 功能、不讀 engine/data）。
export type { EntryRef, EntryStatus, ProblemSource, WorldContext, WorldEntry, WorldLayer, WorldPackInfo, WorldProblem, WorldView } from './types'
export { keepEnding } from './questEnd'
export { questPrefixes, regroupInPack, regroupQuest, renameQuest, replaceQuest } from './questGroup'
export type { QuestPrefix } from './questGroup'
export { changeSteps, editStep, stepFlag, stepFlagNames } from './questSteps'
export {
  buildView, copyEntry, copyId, dropEntry, emptyPack, entriesOf, findEntry, kindsOfPack, nameKeyOf, newEntry, putEntry, removeFromPack, renameQuestFlags, replacePack, takenIds, titleKeyOf, titleOf, uniqueId, winnerOf, withEntry,
} from './view'
export { GROUP_FIELDS, NO_GROUP, PAGE_SIZE, groupOf, groupableOf, listEntries, tabCounts } from './list'
export type { CategoryTab, GroupBy, KindTab, ListItem, ListOptions, ListPage, ListScope } from './list'
export { checkEntryInPack, checkEntryQuick, checkWorld, entryCheckOf, entryKey, errorCount, problemAt, problemsOf } from './check'
export type { NewEntryOptions } from './view'
export type { CheckEntryOptions, CheckWorldOptions, EntryCheck, PackCheckRow, WorldCheck } from './check'
export { buildUsage, flagName, scanEntry, undeclaredCounterMsg, usageOf } from './usage'
export type { EntryScan, EntryUsage, FeedUse, LaterUse, NameLinks, NameUse, RefUse, UndeclaredCounter, UsageIndex, WorldRef } from './usage'
export { searchWorld } from './search'
export type { SearchHit, SearchOptions } from './search'
export { diffAgainstBase, diffEntries, revertField, sameJson } from './diff'
export type { FieldChange, OverrideDiff } from './diff'
export { exportPack, packToJson, parsePackJson, readPack } from './io'
export type { ExportBad, ExportResult, ImportProblem, ImportResult } from './io'
export { FILL_PACK_ID, PACK_CHECK_FORMAT, PACK_CHECK_VERSION, PLAYER_ID_PREFIX, runPackCheck } from './cli'
export type { PackCheckCounts, PackCheckEnv, PackCheckInputRow, PackCheckMode, PackCheckOptions, PackCheckProblem, PackCheckReport, PackInput } from './cli'
export { exportSeries, listSeries, seriesFlags, seriesMembers } from './series'
export type { SeriesFlag, SeriesFlagRef, SeriesFlags, SeriesListRow, SeriesMemberRow, SeriesMemberType, SeriesMembers, SeriesSectionRows } from './series'
