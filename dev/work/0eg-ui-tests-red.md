# 0eg：ui 測試 8 條在 HEAD 失敗

來源：`dev/待修清單.md` 0eg。執行：cpp-ui。結論：8 條都是測試的預期過時（引擎／畫面的行為是照設計改的），沒有真的壞掉的程式，只改了測試。

## 二分的結果

用 git worktree 在 8dc99af 往前找：8dc99af～100 全綠；6b3e09c～1 全綠。失敗分三批，各自的起點：

| 測試 | 第一個變紅的提交 | 原因 | 判斷 | 處理 |
|---|---|---|---|---|
| tests/scene/NS-FOLLOW-1-ui.test.ts（1 條） | 6b3e09c 0cp（不變式 2888） | 完整版的說話（use: talk）與其標籤選項不用選部位，程式自己挑；選項上沒有必選的 picks，`needsPick` 變 false | 預期過時 | 斷言改 false；送出時不帶部位，引擎自己挑；測試標題與註解註明 0cp |
| tests/net/M3-ui-subnet.test.ts（2 條） | 5cbf7e7 0dj（不變式 2908～2911） | 網內地圖的棋子從 `left/top` 改成 `transform: translate(...)`（地圖捲動交給合成器）；沒給視窗時原點 (0,0)，寬高是一格的百分比 | 預期過時 | 斷言改成 `width` 與 `transform:translate(x*100%, y*100%)`，旁註 0dj |
| tests/net/M6-ui-outside.test.ts（3 條）、tests/net/M7-ui-net.test.ts（1 條） | 20a7760 0cu（ADR 0094） | launch 開出來的報告也交給導演；進沉船帶那一步帶「網內被追蹤」觸發點，開出事件 cm_net_trace30，後面測試直接提交（`netrun.test`）被事件視窗擋下，回「眼前有一件事要先回應…」 | 預期過時（0cu 的設計就是這樣；牆外畫面測試要看的不是那個事件） | 測試的 `toWreck`／`toDeep` 走完三段後加 `clearEvents`：照引擎的選項（第一個沒鎖的）把開著的事件答掉 |
| tests/contract/M4-ui-contract.test.ts（1 條） | 20a7760 0cw | 開局合成一份開場白，背景寫回報告 1 的 `narration.text`（假服務商，會在渲染期間寫好），比對前後的存檔 JSON 多了這兩個欄位；面板本身沒有改狀態 | 預期過時（時序） | 取 `before`／`b0` 前先 `await e.textIdle()` |

## 驗證

- 這 5 個檔 105 條全過；ui 整套與 `vue-tsc --noEmit`、`python3 tools/docs/check.py` 見回報。
- 沒有行為改動，不需要新的不變式（待編號：無）。

## 給總指揮的備註

- M6／M7 的測試現在會答掉「網內被追蹤」事件；種子 5 的流程若再變動，`clearEvents` 會讓它仍然成立。
