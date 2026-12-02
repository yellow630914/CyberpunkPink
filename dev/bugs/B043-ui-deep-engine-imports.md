# B043：ui 的兩個非測試檔案直接 import 引擎功能的內部檔案
- 發現者：cpp-tester-smoke（M5 冒煙，分層檢查）
- 嚴重度：小問題（行為沒錯；只是 ui 對引擎的依賴面比約定的寬）
- 規格出處：dev/work/M5-smoke.md 第 5 點「`ui/` 的引擎入口只經由 `@engine/src`」；docs/art/UI.md 1.1 節（ui 的 store 包住引擎）
- 實際行為：`ui/src/lib/awayView.ts:2` import `@engine/src/features/away/model`（`OUTCOME_NAME`、`TROUBLE_NAME`）；`ui/src/lib/skillView.ts:8-9` import `@engine/src/features/abilities/types`（`CATEGORIES`、`CATEGORY_NAME`、`Category`）。這兩個是功能的內部檔案，不是各功能的 index。另外 `ui/src/stores/engine.ts`、`ui/src/data/demo/*.ts` 用 `@engine/src/features`（總表）與 `@engine/data`，`ui/src/screens/AdultSceneScreen.vue` 用 `@engine/src/core`：這幾種冒煙視為允許（總表、資料、核心型別），只記在這裡。
- 重現：`engine/tests/smoke/m5-layers.test.ts` 的 `it.fails('B043：…')`（掃 `ui/src` 非測試檔案的 `@engine/…` import，找不到的格式就列出：目前兩筆）。沒有種子（靜態檢查，不涉及亂數）。
- 可能的位置（只寫推測，不改）：這四個名字從各功能的 index 重新匯出（`features/away/index.ts` 已匯出 `AWAY_*` 一批但沒有 `OUTCOME_NAME`、`TROUBLE_NAME`；`features/abilities/index.ts` 的 `CATEGORIES`），ui 改從 index 拿。
- 狀態：開著。
