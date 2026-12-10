# 0bz：委託失敗、副本收掉時還在寫的正文被取消（L8）

來源：測試 session 長局（dev/reports/0s-campaign-r3、r4，分支 claude/0s-real-ai）：sakura 第 #12 步（委託第 3 階段失敗、副本收掉）兩輪都有 3 次 `narrate` 被取消，固定種子穩定重現。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 範圍更正（使用者 2026-12-10）：**L3（委託副本打輸不會結束、同一個戰敗事件重複發生）不處理**。玩家一直輸沒關係：不加「輸兩次就算委託失敗」、不限制同一個戰敗事件一趟只發生一次，戰敗行為維持現狀。本單只處理 L8。
- 總指揮裁示：授權動 `engine/src/shell/game.ts`；不要用「先等 AI 寫完再提交」（使用者不要介面卡在等 AI，DECISIONS 2026-12-09「等 AI 的時候先回主畫面」），不動 `commitNarrated` 的等待行為，改成只取消該取消的。
- 改動的路徑：
  - `engine/src/shell/filler.ts`（新增 `Filler.dropRetracted`；在跑的任務記下哪一格、有沒有被作廢）、`engine/src/shell/texts.ts`、`engine/src/shell/forms.ts`（各一個轉接）、`engine/src/shell/game.ts`（`afterRewind` 改呼叫兩者的 `dropRetracted`，不再 `dropFills`）。
  - `engine/src/features/fixer/ai.ts`（`commission_pitch` 的 context：委託做完、失敗仍寫；放棄的照舊不寫）。
  - 測試：`engine/tests/shell/0bz-commission-fail-ai.test.ts`（新，4 條）。
- 不可以做的事：不動 `ui/src/stores/engine.ts`、`tools/import/`、`engine/packs/`、`eventGate.ts`、`sceneTasks.ts`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不新增效果種類、掛點、報告欄位；不變式寫「(待編號)」。
- 最高準則：全部是背景請求的取消時機，不審核、不改寫玩家匯入或寫的任何東西。

## 根因

背景補的字（文字槽，shell/filler.ts）在報告提交後才在背景發請求：報告帶 `texts` 代辦（`fixer.accept` 的 `commission_pitch`、`event.open` 的 `event_open`、`defeat.pending` 的 `defeat_cliffhanger`），`Game.notify` 立刻請外殼去寫，不擋玩家。

委託失敗是「戰敗被接受，同一次提交裡 rewind 到入口快照」（commission/close.ts `failReturn`；`Game.rewindIn`），提交完 `Game.afterRewind()` 呼叫 `dropFills()`，**把所有還在跑的背景請求一律 abort**。測試 session 的 `Player.clear()` 在一步裡接連做完事件、戰鬥、`acceptDefeat`、只在整步結束才等 `textsIdle()`，所以接受戰敗時還有請求在飛，被取消。

用假服務商在正式世界（sakura、第一件委託、第一階段打輸）重現，被取消的有：

1. `commission_pitch`（`fixer.accept`）：這份報告在入口**之前**，rewind 之後仍在、沒被收回，寫回去完全有效，卻被連帶取消。**這是真正的浪費。**
2. `event_open`（副本裡開的事件）：被這次 rewind 收回的報告。

第 1 種還有第二層原因：`commission_pitch` 的 context 要求委託「進行中」，委託失敗之後那件變成 failed，這一格就判成「不在了」。所以光改取消範圍不夠，pitch 的 context 也要放寬（見下）。

## 規格查證

- SERIES 第 6 節、COMBAT_SYSTEM 8.4 節：撤退與戰敗後的回退**保留紀錄**（用一段特別的敘述交代這是被收回的經歷）。沒有規格要求回退時取消背景正在寫的字，更沒有要求取消入口之前的報告的字。
- dev/adr/0027 第三節（`reportProse`）：被收回的報告，散文槽不寫。所以被這次 rewind 收回的報告（`event_open`、`defeat_cliffhanger`）的請求照樣取消，這部分接受（總指揮裁示）。
- 規格與使用者裁決沒有衝突，不改設計書的規則。

## 做法

- `Filler.dropRetracted()`：rewind 做完（狀態已經回到快照）之後，對在跑的、排著的、留著的每一格問 `alive`（和寫回時同一個檢查）：回 false（報告被收回、或對象不在了）的取消或丟掉，其餘不動、世代（epoch）不變，照常寫完、寫回。被取消的不記用量（和以前的 `drop` 一樣）。
- `Game.afterRewind()` 只改這一行（文字槽與填表各呼叫 `dropRetracted`）。`Game.rewind()`（重來這場戰鬥、回到階段）、回退、讀檔、開新局、關掉 AI 仍然是 `dropFills()` 整批取消，沒有動。
- 沒有 rewind 的路徑完全沒動；不等 AI、不阻擋提交。
- `commission_pitch` 的 context：以前要 `job.status === 'active'`，現在只要委託還在（做完、失敗仍寫，那是接案那一刻的開場、報告還在紀錄裡）；放棄的委託（job 被拿掉）照舊不寫（M7-ai-wiring-a 既有測試）。

## 測試

`engine/tests/shell/0bz-commission-fail-ai.test.ts`（假服務商包一層計數：開始數、被 abort 數、哪一種寫法）：
1. sakura 第一階段輸了、字還在飛就接受（算失敗）：`pitch` 沒被取消、正文寫回、那一份沒被收回；被收回的 `event_open` 請求取消、沒有正文。
2. 對照：接受之前先等字寫完，一個都不取消。
3. 存讀檔往返：pitch 寫回之後存檔、讀回，狀態雜湊與正文一樣。
4. 沒有 rewind 的路徑（接受不算失敗的戰敗）：戰敗開頭沒被取消、正文寫回。

修之前（`afterRewind` 還是 `dropFills`）：第 1、3 條失敗（pitch 被取消、沒有正文）。

## 請測試 session 重驗

- sakura 第 #12 步（委託第 3 階段失敗）：取消數應只剩被收回報告的那幾個（`event_open`、`defeat_cliffhanger`），入口之前的 `commission_pitch` 不再被取消。
- 要把取消數降到 0：`Player.clear()` 在 `acceptDefeat`（與撤退）之前 `await this.g.textsIdle()`（做法 A，總指揮另外跟測試 session 說）。
