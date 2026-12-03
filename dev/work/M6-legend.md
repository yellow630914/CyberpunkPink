# M6-legend

- 交給：cpp-feature（sonnet）
- 目標：傳奇終幕的選版：`kind: commission` 的任務點寫 `variants` 時，進入口那一刻照計數器挑版本、記 `picked`、開那一版的委託；入口只預告一句；撤退回入口重選；載入時保證選得出來；結局立世界旗標。
- 規格出處：DATA 14.9 節（全部）、14.7 節（世界旗標的命名）；STORY_QUESTS 第 2 節；SERIES 第 6 節（撤退回到入口前的快照）；dev/adr/0021 第四節「傳奇的選版」、W37。
- 可以改的路徑：`engine/src/features/quest/`（`legend.ts`、`check.ts` 補 `variants` 的檢查、`run.ts` 接上）、`engine/tests/features/M6-legend.test.ts`（新）、dev/invariants.md（1005～1009）。
- 可以用的介面：M6-quest-run 的 `commission` 任務點與 `activity.end kind commission`；M6-quest 的 `convertRequires`、`storyCounter`、`counter` 內容；`story_rule.legend_hint`；commission 的撤退（回到入口前的快照；存檔回退本來就會）。
- 不可以做的事：不改核心、不改 commission；不寫終幕與前兩個任務的正文（內容）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **選版**：任務點 `kind: 'commission'` 有 `variants` 時，「進入」那一步（M6-quest-run 原本 `launch` 委託的地方）由上而下取第一個 `when` 成立的版本，沒有就取預設版（不寫 `when` 的那一個）；`picked[<線>][<點>] = 版本 id` 與 `launch` 委託（那一版的 `commission`）寫在**同一份報告**（W37）；委託做完照那一版的 `ending` 結算（結局的 `reward.set_flags` 立 `end_<計數器>_<版本>`）。
2. **入口的預告**：任務點的視窗只顯示 `story_rule.legend_hint`（一句，例「這一趟會照你走到哪裡而不同。」），**不給計數器的數字、不列版本**；`questLog` 也不給。
3. **撤退與重來**：撤退回到入口前的快照時 `picked` 跟著回去，重新進入重新讀計數器；副本內戰敗後重來那個階段不重選（`picked` 還在）。
4. **載入檢查**（DATA 14.12 的 `variants` 列）：讀的計數器範圍內每一個整數恰好落在一個版本（沒有預設版時不可漏、不可重疊；有預設版時只擋重疊）；預設版只能一個、只能放最後；`commission`、`ending` 查得到；世界包改了計數器的範圍之後重新檢查（`ready`）。傳奇線（`end_` 前綴）不准寫 `exclusive`、`missable`、`deadline`。
5. 傳奇線的開頭照 DATA 14.9（`auto`、`rep` 最高階）由 M6-quest-start 處理；這一張只確認四條內建計數器的對照（`wall` ≤ 4／≥ 5 等）寫成測試資料跑得通。

## 驗收條件（`engine/tests/features/M6-legend.test.ts`）

- `wall` 是 4 → 封、5 → 開；邊界的每一個整數各一次；沒有成立又沒有預設版時載入就擋。
- `picked` 和委託的 `launch` 在同一份報告；撤退之後 `picked` 不在、推了計數器再進入選到另一版；副本內戰敗重來不重選。
- 視窗與日誌沒有數字、沒有版本名。
- 漏、重疊、預設版不在最後、兩個預設版、傳奇線寫了 `deadline` 各自被擋。
- 結局立 `story:end_wall_open`（或 `_seal`）。
- `npx tsc --noEmit` 0 錯；M6-quest 系列的測試全過。

## 依賴

M6-quest-run。

## 完成時回報

改了哪些檔、測試結果、DATA 14.9 要跟著改的句子。
