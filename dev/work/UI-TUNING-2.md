# UI-TUNING-2：拿掉調校面板與評價明細的暫時處理

- 交給：cpp-ui　接：[UI-TUNING-1](UI-TUNING-1.md) Q1、Q2；[M7-small-5](M7-small-5.md) 第 3 節 D
- 狀態：完成（待驗收）

## 做了什麼

1. `ui/src/components/body/TuningPanel.vue`：拿掉 `installReason`（拿第一位候選人去問、自己寫「沒有可以指定的人。」）；裝的按鈕直接用引擎 `tuningList` 那一列的 `block`。選人列只在 `targets` 大於 0 時展開；選了人之後每位候選人的按鈕照舊問 `installBlockFor(id, target)`。
2. `ui/src/lib/commissionView.ts`：`ratingPartRows` 拿掉 `clientUpset` 參數與補行，只讀 `rating_parts`。
3. `ui/src/screens/CommissionScreen.vue`：呼叫跟著改，結算框只在有 `rating_parts` 時畫明細。
4. 測試：新增 `ui/tests/body/M7-small-5-ui.test.ts`（工單附的兩項）；`ui/tests/commission/UI-TUNING-1.test.ts` 原本鎖補行的兩處改成「明細有 `client: -1` 就列一行、不補」。
5. 事件的 `event.chain_skip` 報告：沒有特別處理，照一般報告列出。

## 測試結果

- 在 ui/ 跑 `npx vitest run tests/body/M7-small-5-ui.test.ts tests/body/UI-TUNING-1.test.ts tests/commission/UI-TUNING-1.test.ts`：3 檔 12 項全過。
- `npx vue-tsc --noEmit`：0 錯。
- 沒跑全部測試。

## 問題

無。工作樹裡 `tools/import/dict/districts.json` 有改動，不是這張的。

## 總指揮審定（2026-12-05）

- 收下。介面不再暫代：裝的按鈕讀引擎的 `block`，評價明細只讀 `rating_parts`。UI-TUNING-1 的 Q1、Q2 結案。
