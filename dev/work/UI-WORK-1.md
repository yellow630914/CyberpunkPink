# UI-WORK-1（打工面板顯示生成雇主的稱呼）

- 來由：[M7-small-6](M7-small-6.md) 第 3 節 B、ADR 0062。

## 做了什麼

- `ui/src/dialogs/WorkDialog.vue`（雇主那個標籤，加 `data-employer`）：
  - `employer` 有值、`employer_role` 也有：「雇主：店長 阿凜・親密度 N」。
  - 只有 `employer_role`（`employer` 為 null）：「雇主：店長（還沒見過）」。
  - 沒有 `employer_role`（固定雇主）：照舊。
  - 只讀 `jobView`，沒有寫規則。
- `ui/tests/life/M7-small-6-ui.test.ts`：工單的驗收，加一項（稱呼在名字前、固定雇主照舊）。

## 測試結果

- 從 `ui/`：`npx vitest run tests/life/M7-small-6-ui.test.ts tests/life/M2-ui-life.test.ts`：2 檔 23 項全過。
- `npx vue-tsc --noEmit`：1 錯，不是這張單的：`../engine/src/index.ts(8,1) TS2308 Module './core' has already exported a member named 'StyleRow'`。工作樹裡有別人未提交的 `engine/src/core/rules/styleRefs.ts`、`core/kernel.ts`、`core/rules/index.ts`，看起來是那邊的 `StyleRow` 與 `core/content/styles.ts` 的同名匯出重複。ui/ 沒有錯。

## 問題（交 cpp-architect）

1. 上面的 `StyleRow` 重複匯出要由改 `core/rules` 的人處理（`vue-tsc` 0 錯要等它修好）。
2. 引擎沒缺函式；`jobView.employer_role` 已有。
3. 測試是讀原始碼的字串檢查（照工單）；畫面上的實際顯示沒有掛載測試。

## 總指揮審定（2026-12-05）

- 收下。雇主標籤：稱呼放在名字前面，沒見過的寫「（還沒見過）」，固定雇主照舊。
- 測試是讀原始碼字串，沒有掛載元件，先接受；白箱規劃時列入「介面掛載測試」。
- vue-tsc 的 1 個錯（`StyleRow` 重複匯出）是 M7-small-7 進行中的改動造成的，已交給那張單收尾時修。
