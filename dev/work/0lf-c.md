# 0lf-C：r43 重驗的錯誤（錯誤 3、6 與「另外看到」）

改了 engine（`shell/game.ts`、`shell/ai/provider.ts`、`shell/ai/freeAction.ts`、`data/prompts/tasks/relate.json`、戰鬥與內海戰鬥的幾句紀錄）與 ui。測試在 `ui/tests/fixui/0lf-c.test.ts`、`engine/tests/features/0lf-c.test.ts`。

## 新不變式（4328～4334）
1. （不變式 4328）0lf-C-1 簡體時會跟著狀態換字的提示（例：錄影鈕的 title）切回繁體後是目前的繁體原文。
2. （不變式 4329）0lf-C-2 介面轉簡體的屬性有「簡體整句 → 原文」對照表；節點的記錄掉了時，切回繁體照表換回去（只收屬性、上限 5000 筆、切回繁體時清掉）。
3. （不變式 4330）0lf-C-3 誘惑（或交易）成功進成人場景的確認框，除了一行摘要與擲骰，還畫那一次互動的完整正文（存好的與即時的都有，用 LogLiveText）。
4. （不變式 4331）0lf-C-4 關係頁：在隊上的人寫「和你同行（在隊上）」，不寫位置表上的地點（名冊 0kx-C 已是同一規則）。
5. （不變式 4332）0lf-C-5 任務失敗的原因給玩家看中文：連線類（network、timeout、rate_limit、overloaded、refusal、cancel、bad_request）換成一句中文，不露英文技術訊息與網域；格式、驗證不過的照原本每一條。問做法的原因行不再寫「沒過檢查」。
6. （不變式 4333）0lf-C-6 戰鬥與內海戰鬥的動作句（換武器、換彈、監視、投降、用道具、回填、使用構裝）敵方單位一律帶「敵・」（unitTag）。
7. （不變式 4334）0lf-C-7 算關係（relate）的提示詞：共同記憶裡主角寫「你」，不寫「主角」或名字，成功、失敗、大失敗都一樣。

## 受影響的既有不變式／測試
- 0lc-D 第 1 項（不變式 4280）：邏輯不變，只多了一層保險。
- `ui/src/stores/engine.whitebox.test.ts` 的「不變式第 4 條：回退之後狀態和當時完全相同」：斷言過時，比較時拿掉 `guides` 欄（回退照設計保留指南紀錄，`guideCarryChanges`），另外斷言 g_check 被留下。原因：0cy 2A 預設世界改正式，正式世界第一次行動就收到指南。
- `ui/tests/fixtures/repro/ui-legacy-money-in-save.json`：`reportCount` 4 → 6。原因：0cy 2A 之後預設世界有指南內容，兩次週帳單各帶出一份 guide.mark 系統報告。
