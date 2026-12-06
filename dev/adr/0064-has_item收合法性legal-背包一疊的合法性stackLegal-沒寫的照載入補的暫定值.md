# ADR 0064：has_item 收合法性 legal、背包一疊的合法性 stackLegal、沒寫的照載入補的暫定值

- 工單：dev/work/M7-small-9.md（總指揮 2026-12-05）
- 日期：2026-12-06
- 不變式：2654～2656（dev/invariants.md「M7-small-9」）

## 背景

EVENTS_CITY「東門的查貨」（`ev_st_bridge_east_inspect`）寫 `requires: has_item { tag: 違禁 }`，意思是身上帶著違禁品。但物品的合法性放在欄位 `legal`（`free`／`register`／`permit`／`banned`，LIFE 3.1 節、ITEMS 第 1 節），不是 `tags`；沒有任何東西帶「違禁」標籤，這件事件永遠不會觸發。

引擎別處早就用 `legal === 'banned'`（trade 的黑市與結帳、auction、home 的沒收 `home_seize { legal }`、npcs 的送禮、security 的掃描），只有條件寫不出來。

## 一、寫法：has_item 加 `legal`

**選項**：
- (a) `has_item` 加參數 `legal`（一個值或陣列），和 `id`、`tag` 並列，寫了的全部要對上。
- (b) 新的條件 `has_contraband` 之類：只問違禁。
- (c) 載入時把 `legal` 抄進 tags（`legal:banned`），沿用 `tag`。

**決定**：(a)。
- 「身上帶著某種合法性的東西」和「身上帶著某標籤的東西」是同一個問題，件數（`min`）、和 id 的組合都一樣；另開條件要重寫一次這些。
- 陣列和 `home_seize` 的 `legal` 同一種寫法（「許可或違禁」寫 `[permit, banned]`），寫內容的人只學一次。
- (c) 會讓 tags 混進衍生的值，成品（設計圖＋零件）的合法性是組起來才知道的，抄不進 tags。

格式：`legal` 是 `LEGALITIES` 的一個值，或非空的陣列（每一個都是 `LEGALITIES`）；`id`、`tag`、`legal` 至少寫一個。說明句的合法性用中文名（核心新增 `LEGALITY_NAMES`：自由、登記、許可、違禁）：「要有違禁的東西」「要有 2 件許可或違禁的東西」「要有帶「x」標籤、違禁的東西」「要有違禁的<名字>」。

## 二、一疊東西的合法性：核心的 `stackLegal`

背包裡一疊可能是物品、設計圖做成的成品（`stack.id` 是設計圖，`data` 是零件）、零件（含內嵌的未登錄零件），或其他背包種類（構裝、SKIN、快駭）。trade 有自己的 `itemOf`（L6，條件在 L4 不能用）。

**決定**：在 `core/rules/product.ts` 加 `stackLegal(content, stack)`，照這個順序第一個找得到的算：物品的 `legal` → 成品的 `productOf(...).legal`（設計圖與零件裡最嚴、全生體一律 free；這是 CRAFTING 第 4 節的規則，引擎原本就有）→ 零件 `stackPart(...).legal` → 其餘背包種類那一筆的 `legal`（是字串才算）。值不在 `LEGALITIES` 或查不到是 `undefined`，對不上任何合法性。

放在核心而不是條件裡：第二個、第三個要問「這一疊合不合法」的地方（掃描、沒收、送禮）都可以直接用，不必各自寫物品／成品／零件三條路。

**沒涵蓋**：快駭的 `legal` 寫成逐級陣列時（不知道這一疊是哪一級）算 `undefined`；甲板、裝在身上的義體與穿著的裝備不在背包，`has_item` 本來就不數它們。

## 三、沒寫 legal 的：照載入時補的暫定值

ITEMS 第 1 節寫「沒寫的照等級：I 自由、II 自由、III 許可、IV 違禁」。引擎**沒有**照等級推合法性的函式；物品、設計圖、零件沒寫 `legal` 的，存進登錄表時由 `provisional.ts` 補 `PROVISIONAL_LEGAL = 'free'`（dev/adr/0035 第一節）。使用者對 GP1 的裁決（DECISIONS 2026-12-05）是「設計書缺的欄全部逐筆補上，引擎的暫定值只當保底」。

**選項**：
- (a) `has_item` 照登錄表裡的值（補過的），和 trade、auction、security、home 讀的是同一個。
- (b) `has_item` 自己照等級推一次。

**決定**：(a)。(b) 會讓同一件東西在條件裡是違禁、在商店與掃描裡是自由，兩邊對不上。要照等級，應該改 `provisional.ts` 的 fill（一處改、所有讀的人一起變），這是另一個題目，列在工單的問題 S9-1。

**後記（M7-small-10，2026-12-06）**：S9-1 照 (b) 做了——fill 改成照等級推（dev/adr/0065）。has_item 照舊讀登錄表裡的值，不自己推，所以跟著一起變。

## 後果

- 東門的查貨改寫 `has_item { legal: banned }`，引擎讀得懂。
- 參數表 `condition/has_item` 多 `legal`（`oneOf`：一個值或陣列），三個參數的 `requiredWhen` 都寫「另外兩個都沒寫」。
- 轉換器 `tools/import/lib/ev_cond.py` 還寫死「id 與 tag 至少一個」，只寫 `legal` 的條件會被它擋下（下游，工單列出）。
- `registerCoreConditions` 的 `content` 型別多要 `has`（只有 kernel 呼叫，傳的是完整的登錄表）。
