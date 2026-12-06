# M7-small-9：條件 has_item 收合法性 legal（cpp-architect 自己做）

- 交給：cpp-architect（小單，設計與實作一起）
- 目標：「身上帶著違禁品」寫得出來：`has_item { legal: banned }`。EVENTS_CITY「東門的查貨」原本寫 `has_item { tag: 違禁 }`，合法性不在 tags，永遠不成立。
- 規格出處：LIFE 3.1 節（合法性四級）；ITEMS 第 1 節（合法欄，「沒寫的照等級」）；CRAFTING 第 4 節（成品的合法性取設計圖與零件裡最嚴的）；DATA 1.3、7.9 節；dev/adr/0035 第一節（暫定值）；EVENTS_CITY `ev_st_bridge_east_inspect`。
- 決定：dev/adr/0064。不變式 2654～2656（dev/invariants.md 的 M7-small-9 那一節；2657～2659 保留成佔位列）。

## 做了什麼

- **條件 `has_item` 加 `legal`**（`engine/src/core/rules/conditions.ts`）：一個合法性（`free`／`register`／`permit`／`banned`），或它們的非空陣列（任一個）。和 `id`、`tag` 一起寫時寫了的全部要對上；三個至少寫一個。件數 `min` 照舊（對得上的那幾疊合計）。
  - 格式不對（不是合法性、空陣列、陣列裡有一個不對）擋下，訊息有「legal」。
  - 說明句：「要有違禁的東西」「要有 2 件許可或違禁的東西」「要有帶「x」標籤、違禁的東西」「要有違禁的<名字>」；沒寫 legal 的照舊。
  - `registerCoreConditions` 的 `content` 型別多要 `has`（只有 kernel 呼叫，傳完整的登錄表）。
- **核心的 `stackLegal(content, stack)`**（`engine/src/core/rules/product.ts`，從 `engine/src` 匯出）：背包一疊的合法性。物品 → 設計圖做成的成品（`productOf`）→ 零件（`stackPart`，含內嵌的未登錄零件）→ 其餘背包種類（`legal` 是字串才算）；查不到是 undefined。掃描、沒收、送禮之後要問「這一疊合不合法」可以直接用。
- **核心的 `LEGALITY_NAMES`**（`engine/src/core/content/kinds.ts`）：自由、登記、許可、違禁。
- **沒寫 legal 的**：照存進登錄表時補的暫定值 `free`（`provisional.ts`；ADR 0035），和 trade、auction、security、home 讀的是同一個值。引擎沒有照等級推合法性的函式，見問題 S9-1。
- **參數表** `engine/data/schemas/params/condition/has_item.json`：多 `legal`（`oneOf`：一個值或非空陣列，中文標籤）；`id`、`tag`、`legal` 的 `requiredWhen` 都是「另外兩個都沒寫」；help 改寫；例子加 `{ legal: banned }` 與 `{ tag: light, legal: [permit, banned] }`。
- **設計書**：`docs/content/EVENTS_CITY.md` 東門的查貨改成 `has_item { legal: banned }`，括號照舊。

改的檔：
- 核心：`engine/src/core/rules/conditions.ts`、`engine/src/core/rules/product.ts`、`engine/src/core/content/kinds.ts`。
- 資料：`engine/data/schemas/params/condition/has_item.json`。
- 測試：`engine/tests/features/M7-small-9.test.ts`（新）。
- 文件：`dev/adr/0064-…`（新）、`dev/invariants.md`、`docs/content/EVENTS_CITY.md`。
- 沒碰：ui/、tools/、engine/src/features/（含 scene）。

## 驗收測試

- `engine/tests/features/M7-small-9.test.ts`（主套件，已經是綠的；不另開 pending）。

## 下游

- **轉換器（tools/import，cpp-data 或下一張 IMP 單）**：`tools/import/lib/ev_cond.py` 第 69 行寫死「`has_item` 的 id 與 tag 至少寫一個」，只寫 `legal` 的條件會被它當成讀不懂（CondError）。改成 `id`、`tag`、`legal` 至少一個（參數表已經會擋三個都沒寫的，這一行可以直接拿掉）。改完重轉，`ev_st_bridge_east_inspect` 的 `requires` 應該是 `{ kind: has_item, legal: banned }`（現在 `tools/import/out/*.pack.json` 裡還是 `tag: 違禁`）。Python 的 `schema.py` 已經收 `oneOf` 與 `requiredWhen`，不用改。
- **設計書同步（總指揮）**：EVENTS 2.2 節的條件表與 DATA 都沒有 `has_item` 參數的說明（只有參數表）；建議在 EVENTS 2.2 的「角色」或新的一列寫一句「身上帶著東西：`has_item { id?, tag?, legal?, min? }`，`legal` 是合法性或它們的陣列（「身上帶著違禁品」寫 `legal: banned`）」。
- **介面**：不用改；世界編輯器照參數表畫（`oneOf` 的欄位表單是 JSON 格，和連動的 `from` 一樣）。

## 問題（交總指揮）

- **S9-1 沒寫 legal 的要不要照等級**：ITEMS 第 1 節寫「沒寫的照等級：I 自由、II 自由、III 許可、IV 違禁」（外皮、生體件一律自由），引擎的暫定值是一律 `free`（ADR 0035，GP1 時使用者裁決「設計書逐筆補上，暫定值只當保底」）。選項：(a) 照現在，暫定值一律 free；(b) 改 `provisional.ts` 的 fill 照等級補（物品、設計圖、零件都改，trade、掃描、沒收、has_item 一起變；零件的材質是 bio 或 `type: skin` 時 free）。建議 (b)，但這是改全部讀的人的行為，另開小單；設計書既然逐筆補了，實際影響只在玩家匯入、沒寫 legal 的東西。has_item 不自己推，避免同一件東西在條件和商店裡合法性不同。
- **S9-2 括號的說明**：照派工保留「帶著違禁品標籤的東西」，但合法性不是標籤了；建議改成「帶著違禁品」。
- **S9-3 「交出」拿走的不是那件違禁品**：同一則事件的 `gear_take { group: carry }` 是近似（BO），拿走的是攜帶格的一件，不一定是違禁的那件。核心現在沒有「照合法性拿走背包裡的東西」的效果（家裡有 `home_seize { legal }`，身上沒有）。若要做，可以照 `home_seize` 的寫法加一個背包版，用 `stackLegal` 挑；不在這張單。
- **S9-4 快駭的逐級 legal**：快駭的 `legal` 寫成逐級陣列時，背包的一疊不知道是哪一級，`stackLegal` 算 undefined（對不上任何合法性）。快駭目前不放背包（hack 不讀 inventory），先不處理。
- 編號：ADR 0064、不變式 2654～2656，2657～2659 先放佔位列（已通知總指揮，M7-small-8 若要號碼從 0065、2660 起；或用掉佔位列改成自己的一節）。

## 總指揮審定（2026-12-06）

- 收下。ADR 0064、不變式 2654～2656。has_item 收 legal，新增 stackLegal。
- 下游的轉換器已由總指揮改好：ev_cond.py 改成 id、tag、legal 至少寫一個。重轉後事件條件是 `has_item { legal: banned }`，check-pack 0 錯，unittest 552 OK。
- S9-1：開 M7-small-10。沒寫 legal 的物品，暫定值改成照等級推（I、II 自由，III 許可，IV 違禁），所有讀合法性的地方一起照等級。依據是規格 ITEMS 第 1 節，算明確的錯誤。
- S9-2：括號已由總指揮改成「身上帶著違禁品」。
- S9-3：「交出」拿走的不一定是違禁品，列進引擎候補（身上背包照合法性拿走），也記進總表的近似。
- S9-4：快駭的逐級 legal，影響小，列進白箱。
- 又有一次用 heredoc 改檔，tsc 0 錯，收下。
