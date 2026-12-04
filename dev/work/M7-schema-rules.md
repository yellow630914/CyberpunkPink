# M7-schema-rules（欄位表：規則表與其餘種類；寫的人總指揮，2026-12-04）

- 交給：**cpp-data**。量大：可以寫產生腳本放 scratchpad（不進專案），但每一張都要讀過那個功能的 validate。
- 目標：替 `engine/tests/data/schemas.test.ts` 的 `PENDING` 剩下的 70 種全部寫欄位表，寫完 `PENDING` 是空的。
  - 名字帶 `_rule` 的規則表、`away_job`、`home_mod`、`pr_action`、`shop_type`、`staff_job`、`topic_kind`：category `rules`（或照 UI 15.2.2 歸類），`edit: form`，id 多半是 `default`、不寫 `prefix`。
  - 沒歸類的七種 `action_kind`、`battle_mode`、`battle_status`、`damage_type`、`effect_cap`、`shop_kind`、`weapon_class`：歸 rules（DATA 1.2.1）。
  - **規則數值不開放編輯**（UI 15.2.3）：**數字欄一律 `readonly: true`**；清單、文字、引用那一部分可以編。
  - 結構很深、表單畫不清楚的格，用 `json` 元件；不必每一格都拆。
  - 這一張以「分類正確、數字唯讀、和 validate 對得上」為主，不求每一格都有漂亮的表單。
  - 「看上一層」的限制寫不出來時照 schema-people 的做法：欄位表寬一點、在 description 註明，回報列出。
- 規格出處：
  - `engine/schemas/README.md`（格式，附 vehicle.json 全文）、`engine/schemas/field-table.schema.json`。
  - 三張示範：`engine/data/schemas/{vehicle,item,quest}.json`。
  - DATA 1.2.1（分類）、1.3（欄位表）、各種類的章節；dev/adr/0024 D1、D3；UI 15.2.1～15.2.3。
  - 各功能的 validate（`features/<名>/kinds.ts`、`model.ts`、`check.ts`）。**照 validate 寫，不照 DATA 寫**：DATA 比 validate 嚴的地方不要抄。
- 每寫一張做三件事：
  1. 寫 `engine/data/schemas/<kind>.json`。
  2. 在 `engine/data/schemas/index.ts` 加 import，放進 `FIELD_TABLES`。
  3. 從 `engine/tests/data/schemas.test.ts` 檔頭的 `PENDING` 刪掉那一種。
  - 跑 `npx vitest run tests/data/schemas.test.ts`（在 engine/）。
- 寫法：
  - 兩筆例子：`examples[0]` 只寫 required 的最外層鍵；`examples[1]` 每一格每一個欄位至少寫一次，陣列至少一筆，`additionalProperties` 是一格的至少寫一個鍵，`oneOf` 寫一支。id 照 `prefix`，引用盡量用 engine/data 裡真的 id。
  - 用 `cpp:effects` 一定寫 `x-cpp.dialect`（event 或 battle），用 `cpp:requires` 一定寫（story 或 condition）。
  - validate 對多的鍵只警告的，最外層不寫 `additionalProperties: false`。
  - 一格一格畫的物件寫成平的一格、列出全部的鍵；真的有好幾種寫法才用 `oneOf`，每支用 const 的 kind 或各自必填的鍵分開，並寫 `additionalProperties: false`。
  - 規則表：category 寫 rules（或照 UI 15.2.2 的分類），`edit: form`，數字欄 `readonly: true`，id 多半是 `default`，不寫 `prefix`。
  - **互斥或看種類才必填的欄位**：一律用 `x-cpp.requiredWhen`／`onlyWhen`，值可以是 null 的用型別陣列（M7-schema-fix）；範例照 `net_region.json`、`auction_lot.json`、`job.json`。不要寫「請在 JSON 分頁寫」，也不要為了最小例子把條件必填寫成 lenient。
  - 欄位表沒辦法和 validate 對上時：validate 該擋卻沒擋的，記下來回報（不要改功能）；不該擋的，拿掉那條限制，或在那一格寫 `x-cpp.lenient` 並寫原因。
- 可以改的路徑：`engine/data/schemas/**`、`engine/tests/data/schemas.test.ts` 檔頭的 `PENDING`（只能刪）。
- 不可以做的事：
  - 不改 meta-schema、`PENDING_BASELINE`、testkit、`engine/src/**`、`features/**`、`ui/`、`docs/`。要新的關鍵字或元件，回報給總指揮。
  - 不改壞 `schemas.test.ts` 裡「弄壞的欄位表」那幾條用到的 vehicle、item 欄位。
  - 不 commit、不 git stash。
- 不變式：不加。
- 驗收：
  - 70 種都從 `PENDING` 刪掉（`PENDING` 變空陣列），`tests/data/schemas.test.ts` 全綠。
  - `npx tsc --noEmit` 0 錯；`tests/data` 全綠。
  - 回報：每種一行（寫了哪些欄位、用了 lenient 的地方與原因）；validate 和 DATA 對不上的地方；設計書要跟著改的地方。
