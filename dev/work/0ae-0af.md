# 0ae-0af：成人場景收尾的結果任務帶主角說過的話；收合之後從被收的報告 id 找到收它的那一份

- 做的人：cpp-architect（小改，直接實作與測試）。
- 狀態：完成（2026-12-09），待總指揮看下面「要決定的」。
- 出處：dev/待修清單.md 0ae（FIX-scene-said 交回）、0af（FIX-scene-log 交回）。
- 決定：dev/adr/0084。不變式 2785～2790（dev/invariants.md「0ae-0af」）。

## 0ae：收尾的五個結果任務帶 `said`

**為什麼**：FIX-scene-said（dev/adr/0079）只讓場景中途的任務與收尾的寫正文拿到主角整場說的話。收尾的 reward、relate、sex_record、sink、tendency 排在寫正文之前，看不到玩家的原文。H14 又說依據可以是玩家的原話。

**改了什麼**：
- `engine/src/shell/ai/sceneBrief.ts`：
  - `Settled.said` 取 `scene.end` 草稿的 `input`，就是 `sceneSaid`，同樣的截斷：超過 15 句留頭 5 尾 10。
  - `sinkInputOf`、`tendencyInputOf` 帶上它。
- `engine/src/shell/ai/sceneChains.ts`：
  - reward、relate、sex_record 的輸入帶 `said`。
  - `adult(ctx, step)`：reward、relate 這兩步有 `said` 時走成人路由，沒有時照舊走一般。
- `engine/src/shell/ai/sceneTasks.ts`：
  - 五個任務的輸入型別加 `said?`，`build` 送 `<said>`（有才有）。
  - sex_record、sink、tendency 的執行段加 `SAID_RULE`。
  - `SCENE_REWARD_RULE`、`SCENE_RELATE_RULE` 改寫。
  - `sceneRewardCheck` 多收 `from.source: 'player'`：只在有 `said` 時收，引的字要在 `said` 裡。
- 提示詞的預設：
  - `engine/data/prompts/tasks/` 的 reward、relate、sex_record、sink、tendency 各加一句 `<said>`（有才有）。
  - `version.json` 0.3.1 → 0.3.2；`index.ts` 的版本說明。
- 規格：
  - PROMPTS 5.3、5.4、5.6 的「變動後段」表，7.2 的路由表，7.3。
  - AI_TASKS 3.8 表下一段，4.1 的 reward、relate 列，4.2 的 sex_record、sink、tendency 列。

## 0af：`Report.folded` 加查詢（選做法 2）

**為什麼**：
- 戰鬥結束收掉每一步之後，錄影素材的 `source.report`（最後一步的 id）對不到日誌。
- FIX-scene-log 之後，成人場景、輿論戰每一步的任務鏈也對不到它的報告。

**選的做法**：查詢時從被收的 id 找到收它的那一份，不在收合時改寫別處存的 id。
- **分層**：被收的 id 存在媒體功能（L6）與外殼的鏈清單裡，核心不該知道這些地方。
- **存檔**：只多一個選填欄位，版本不升，不用讀檔修復。舊存檔沒有 `folded`，行為照舊。
- **鏈清單沒有可改的 id**：格子不存報告 id，只能查。
- **不動 `coreChanges.ts`**：戰鬥的 `battle` 收合與 `report.fold` 一起涵蓋。

詳見 dev/adr/0084。

**改了什麼**：
- `engine/src/core/types/report.ts`：
  - `Report.folded?: FoldedRef[]`，每筆是 `{ id, chain? }`。
  - `ReportDraft` 不收 `folded`。
- `engine/src/core/state/commit.ts`：`commitTree` 比較試套前後的 `reports`，算出這一份收掉了哪幾份。巢狀的攤平，草稿自己寫的丟掉。
- `engine/src/core/state/fold.ts`，都是唯讀的：
  - `foldRefsOf`
  - `foldedInto(state, id)`
  - `resolveReport(state, id)`：自己，不在就找收它的那一份。
  - `resolveChainReport(state, chain)`
- 規格：
  - AI_TASKS 3.8 節收合那一段。
  - UI.md 的「紀錄」分頁那一列：紅點用 `resolveReport` 對到戰鬥結束那一則，標「⚠ 介面待改」。

**介面的後續（給 cpp-ui，這一輪不能動 `ui/src/stores/engine.ts`）**：
- `media.byReport()` 的鍵改成 `resolveReport(game.state, rep)?.id ?? rep`，`rep` 是 `r.source.report`。這樣戰鬥結束那一則就能放上錄影的記號。
- 任務鏈清單要找某一格的報告時，用 `resolveChainReport(game.state, slot.id)`。

## 測試

- 新檔 `engine/tests/core/0af-fold-refs.test.ts`（不變式 2785～2787）：
  - `folded` 的順序與鏈；沒有收東西時沒有鍵；草稿偽造的不算；巢狀攤平；`foldRefsOf` 不改輸入。
  - 戰鬥接媒體：錄影的 `source.report` 指最後一步，查得到戰鬥結束那一份。
  - 成人場景（假的服務商、`sceneAi: 'full'`）：每一步的 id 與鏈都查得到 `scene.end`。
  - 存讀檔留著 `folded`；舊存檔沒有就查不到；存檔版本不變。
- 新檔 `engine/tests/shell/0ae-closing-said.test.ts`（不變式 2788～2790）：
  - 五個任務的 `<said>` 與輸入的 `said` 等於結束那一份的 `input`；沒說話就沒有鍵也沒有段；18 句時的截斷。
  - 系統段有沒有說話都一樣，快取不失效。
  - reward、relate 有說話走成人、沒有走一般。
  - reward 的 `player` 依據：引在 `said` 裡收；引不在裡面兩次都拒，走退路；沒有 `said` 時拒；`settle` 照舊。
- 跟著改的舊測試：
  - `engine/tests/shell/M4-scene-ai.test.ts` 的 `bare`：`folded` 只比 id。鏈 id 和原本就拿掉的 `chain` 一樣，是任務鏈的記號：AI 開著時每一步有鏈，關著時沒有。
- `sceneRewardCheck` 沒有 `said` 時，錯誤句照原本的「只能是 settle 或 log」；有 `said` 時是「只能是 settle、log 或 player」。`tests/boundary/M4-ai-scene-tasks.boundary.test.ts` 不用改。
- 跑過的，2026-12-09：
  - 相關的 121 個檔：scene、shell/ai、fold、media、quest、戰鬥、輿論、存檔與版本、commit、layers、invariants-doc、提示詞資料、工坊。
    - 第一輪 4449 條裡 3 條紅。兩條是上面兩處，改後重跑 4 個檔 178 條全過。
    - 第三條是 `tests/features/M2-scene.test.ts` 的六十個種子隨機走，機器負載 15 時逾時（60 秒）。單獨重跑過，負載 13 時 55 秒。和這次的改動無關：`foldRefsOf` 每次提交只多比一次報告的 id。
  - `tests/core/layers.test.ts`、`tests/smoke/invariants-doc.test.ts`：34 條全過。
  - `npx tsc --noEmit`（engine）：只剩舊的 formal-full-game 3 個、commission-defeat 1 個。
  - `python3 tools/docs/check.py`：0 個問題。
