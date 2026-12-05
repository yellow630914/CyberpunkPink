# UI-TUNING-1：調校指定的人、焊死與換成一般版、結算的評價明細

- 交給：cpp-ui　規格：dev/work/M7-tuning-engine.md 第 9 節、dev/adr/0059、dev/work/UI-ENGINE-I-1.md Q2
- 狀態：完成（待驗收）

## 做了什麼

1. **選指定的人**：`TuningPanel` 的清單，`target` 有寫的調校按「裝」先展開選人列，名單是 store 的 `tuning.targetChoices(kind)`（直接轉 `targetChoices`，不篩）；選了才呼叫 `tuning.install(id, target)`。每位候選人的按鈕灰不灰、原因，問 `installBlock` 帶 `target`（store 的 `installBlockFor`）。槽上寫「指定：名字」。
2. **焊死與換成一般版**：槽顯示 `fused.text`，焊死的不畫「拆掉」；`fused.to` 有寫才有「換成〈to_name〉」鈕，字上是 `swapQuote` 的價錢、時間、DC、成功率，灰掉的原因是 `swapBlock`。store 的 `tuning.swap(id)` 回 `{ why, result }`（result 是報告的 `outcome.result`：swapped｜failed），failed 時提示「檢定沒過，沒換成；錢照扣」。
3. **結算框評價明細**：`CommissionScreen` 的結算框接 `PayoutRecord.rating_parts`、`client_upset`；`ratingPartRows(parts, clientUpset?)` 改吃 `Record<string, number>`，只列不是 0 的已知項（`score` 不列），`client_upset` 為真而明細沒有 `client` 項時補一行「雇主不滿 −1」。沒有明細也沒有不滿就不畫。
4. **事件文字代號**：`ui/src` 沒有任何換 `$a` 之類代號的暫時處理（grep 過 lib、dialogs、store），EventDialog 直接顯示 `eventView`。不用拿掉東西，補了測試證明 AI 關閉時畫面沒有 `$`。

改的檔：
- `ui/src/stores/engine.ts`（tuning 一段：`install` 多 `target`、新增 `installBlockFor`、`targetChoices`、`swapQuote`、`swapBlock`、`swap`）
- `ui/src/components/body/TuningPanel.vue`
- `ui/src/lib/commissionView.ts`（`ratingPartRows`）
- `ui/src/screens/CommissionScreen.vue`
- 測試：`ui/tests/body/UI-TUNING-1.test.ts`（6 項）、`ui/tests/commission/UI-TUNING-1.test.ts`（4 項）

## 測試結果

- `npx vitest run tests/body/UI-TUNING-1.test.ts tests/commission/UI-TUNING-1.test.ts`：10 項全過。
- 相關的舊測試 `tests/contract/M4-ui-contract.test.ts`、`tests/commission/M2-ui-commission.test.ts`：55 項全過。
- `npx vue-tsc --noEmit`：0 錯。
- 沒跑全部測試（依指示）。
- 測試沒涵蓋的：選人列的展開／收起是元件內的狀態，伺服器端渲染點不到；改測 store 的 `targetChoices`／`install(id, target)` 與面板初始畫面。

## 問題（交 cpp-architect）

### Q1　要指定人的調校，裝之前的「灰不灰」沒有不帶人的問法
- 前因後果：`installBlock` 沒帶 `target` 時一律回「要指定一個人」，所以「按鈕該不該灰」現在拿第一位候選人去問；清單是空的時，「沒有可以指定的人。」是介面寫的字。
- 選項：(a) 維持；(b) 引擎的 `tuningList` 每列多 `block`（不看人時的原因，沒有就是 null）與 `choices` 是否為空；(c) `installBlock` 的 opts 多 `ignoreTarget`。
- 建議：(b)，介面不必自己湊原因，空名單的那一句也由引擎給。

### Q2　`client_upset` 的「−1」是介面寫死的數字
- 前因後果：入帳紀錄只有 `client_upset: true`；明細裡沒有 `client` 項時，介面補「雇主不滿 −1」（−1 照單子的說法寫）。如果引擎的 `rating_parts.client` 一定會跟著有，這一補就用不到。
- 選項：(a) 維持；(b) 引擎保證 `client_upset` 為真時 `rating_parts.client` 也有（−1 由引擎給）。
- 建議：(b)，介面只讀明細；做完後介面把補行拿掉。

### Q3　換成一般版的報告取法
- 前因後果：store 的 `swap` 讀 `game.commit` 回的最後一份報告的 `outcome.result`；若之後鏈上多接別的報告，取最後一份可能不是調校那份。
- 選項：(a) 維持（現在只有一份）；(b) 引擎給一個從報告取調校結果的小函式。
- 建議：(a)，真的多報告時再說。

## 總指揮審定（2026-12-05）

- 收下：選指定的人、焊死與換成一般版、結算明細、事件文字沒有 `$` 的測試。
- Q1、Q2：選 (b)，交 M7-small-5 在引擎補。補好後，介面拿掉暫時的處理（拿第一位候選人去問、寫死的 −1）。
- Q3：維持。
