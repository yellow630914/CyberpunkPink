# M7-ai-wiring-c（B3 的功能那一半・店的今天優惠；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-feature（sonnet）。
- 目標：trade 接上 AI 的今天優惠 `flavor_shop`，並讓玩家能買優惠。
  - AI 從候選的貨裡挑 1～3 筆，給折扣（0～20%）、標題與一句話。
  - 優惠只往上加：每筆另外有 1 個，不換掉、不扣架上的貨。
  - 購物車那一列寫 `deal: true` 就是買優惠。
- 規格出處（只讀這幾節）：
  - TRADE 第 10 節（AI 的當日優惠；這一張只做其中「從目錄挑貨、打折、一句話」那一部分，見第五節）。
  - AI_TASKS 3.19 節（進店）、4.4 節（flavor_shop 那一列）。
  - PROMPTS 5.8 節 flavor_shop。
  - dev/adr/0027 第一、七節。
  - dev/work/M7-ai-wiring.md 第四節（共同的規則）。
- 開工條件：現在可以做。M7-economy-gaps（B10）已經提交（fa1488e）；它改了 `trade/` 的 bargain、checkout、index、model、view 與新檔 black，以提交後的版本為準。開工前 `git status` 確認 `engine/src/features/trade/` 沒有別人未提交的修改。
- 驗收測試：`engine/tests/pending/M7-ai-wiring-c.test.ts`（6 條，不變式 1633、1634）。
  - 開工時搬到 `engine/tests/features/M7-ai-wiring-c.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-ai-wiring-c.test.ts`；再跑 trade 自己的測試（`ls engine/tests/features | grep -i "trade\|shop\|economy"`）與 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/trade/`：`model.ts` 的 `TradeState`、`tradeOf`、`tradeChange`；`view.ts` 的 `ShopView`；`checkout.ts` 的 `CartLine`、`planCheckout`、`checkout`；新檔 `deals.ts`；`index.ts` 登記與匯出。
  - trade 自己的測試；`dev/invariants.md`（只改 1633、1634 那兩列的「哪裡驗」路徑）。
- 可以用的介面（都從 `'../../core'` import）：
  - `FormDef`、`FormFields`、`FormOut`、`k.forms.define`。
  - `hash32`（排候選的順序）、`IntentOption`。
  - trade 自己的 `quote`、`candidatesOf`、`blackVisible`、`shopBlock`、`payBlock`、`tradeOf`、`tradeChange`。
- 不可以做的事：
  - 不改核心與外殼。
  - 不 import 別的 L6 功能。
  - 不改資料與欄位表（`engine/data/`）：每間店幾筆、折扣上限用程式常數，標「暫定」。
  - 優惠不動架上的貨：今天的清單、件數、賣掉幾個都照舊。
  - 不加詞表、不檢查字的內容。
  - 不動 `ui/`。

## 一、狀態

- `TradeState` 多一欄 `deals: { [商店 id]: { day: number; rows: DealRow[] } }`。
  - `DealRow` 是 `{ item: string; off: number; title: string; line: string; sold: boolean }`。
- `emptyTrade()` 多 `deals: {}`。
- `tradeOf`：照其他欄的寫法清。格式不對的那一筆丟掉：
  - `off` 要是 0～20 的整數；
  - `title`、`line` 要是字串；
  - `sold` 要是布林。
- `tradeChange`：只留 `day === today` 的那幾間；空的不寫。
- 檔頭的狀態說明補一行 `deals`。

## 二、表 flavor_shop（不變式 1633）

新檔 `trade/deals.ts`，匯出 `registerDeals(k)`，在 trade 的 `install` 呼叫。

1. 常數（暫定）：
   - `DEALS_MAX = 3`：每間店每天最多幾筆。TRADE 第 10 節寫同人攤、黑市 5 筆，之後改成資料。
   - `DEAL_OFF_MAX = 20`：最多打幾折，單位是 %，所以價錢不會低於一般買價的 80%。
   - `DEAL_CANDIDATES = 20`：最多給 AI 幾個候選。
2. 候選 `dealCandidates(k, state, shop)`：純函式。
   - 範圍：這種店的商品池 `candidatesOf(k, type)`，只留 `blackVisible(k, state, entry, it)` 的（黑市照信譽看得到的）。
   - 排序：照 `hash32(state.rng.seed, 'trade/deals', shop, state.time.day, item.id)` 由小到大；同值照 id。
   - 取前 `DEAL_CANDIDATES` 個。
   - 店查不到、種類查不到：`[]`。
3. 登記：
   - `id: 'flavor_shop'`、`owner: 'trade'`、`name: '今天的優惠'`、`group: 'on_demand'`、`size: 'S'`、`submit: 'submit_deals'`、`numbers: true`。
   - `numbers: true`：寫回 `state.ext.trade` 會動到數字。
   - `describe`：`'你替一間店決定今天的優惠：從 <candidates> 挑一到三樣，各給一個折扣（0～20%）、一個短標題與店主口吻的一句話。'`
   - `rules`（框架的程式退路）：
     1. 只能挑 <candidates> 裡的；
     2. 同一樣只能一筆；
     3. 照 <shop> 的店主與行情決定給多少折扣；
     4. 一句話寫為什麼今天有、為什麼這個價。
4. `ctx` 是 `{ ref: <商店 id> }`。
5. `fields(state, ctx)`：
   ```ts
   { deals: { type: 'rows', name: '今天的優惠', min: 1, max: DEALS_MAX, of: {
     item:  { type: 'pick', name: '貨', from: <候選的 { id, name }>, min: 1, max: 1 },
     off:   { type: 'int', name: '折扣（%）', min: 0, max: DEAL_OFF_MAX },
     title: { type: 'text', name: '標題', max: 16 },
     line:  { type: 'text', name: '一句話', max: 40 },
   } } }
   ```
   - 店查不到時候選是空陣列，不丟錯。
6. `input(state, ctx)`：以下任何一條成立就回 `null`：
   - `ctx.ref` 不是字串，或查不到這間店；
   - `shopBlock(k, state, entry)` 不是 null（今天不做你的生意）；
   - 今天已經有優惠（`tradeOf(state).deals[ref]?.day === state.time.day`）；
   - 候選是空的。

   否則回：
   - `sections`：
     - `['shop', '<店名>（<種類名>，<區名>）\n店主：<名字或「沒有」>\n今天的行情：<shopView 的 market 一項一個「名字 ×倍率」，沒有寫「平常」>']`。
     - `['candidates', 每個候選一行「<id>：<名字>，一般價 <quote(...,'buy').price>」]`。
   - `who`：店主的 id（有店主才放）。
7. `refine(state, ctx, out)`：同一樣貨出現兩次以上，回 `['「<名字>」只能有一筆優惠。']`。
8. `fallback`：`null`。AI 不可用時今天沒有優惠，見第五節的待決。
9. `apply(state, ref, out)`：
   - 今天已經有優惠（又填了一次）：回 `[]`。
   - 否則把 `out.deals` 寫成 `rows`：`item` 取陣列的第一個，`sold: false`。
   - 回 `[tradeChange(state, { ...tradeOf(state), deals: { ...舊的, [ref]: { day: today, rows } } }, recover)]`。
     - `recover` 和其他呼叫 `tradeChange` 的地方用同一個。

## 三、畫面資料與買優惠（不變式 1633、1634）

1. `ShopView` 多 `deals: DealView[]`。今天沒有優惠是 `[]`。每一筆：
   ```ts
   { item, name, off, title, line, price, left, block }
   ```
   - `price = Math.max(1, Math.round(normal * (100 - off) / 100))`。`normal` 是 `quote(k, state, shop, item, 'buy').price`：好感、殺價、區、行情都已經算在裡面。
   - `left`：沒賣是 1，賣掉（`sold: true`）是 0。
   - `block`：買不了的原因（一句話），可以買是 null。
2. 匯出 `dealPrice(k, state, shop, item)`：回 number，今天沒有這一筆時回 null。`shopView` 與結帳都用它，算法只寫一次。
3. `CartLine` 多 `deal?: boolean`（只對 `buy` 有意義）。
4. `planCheckout`：`buy` 裡 `deal: true` 的那一列，不查架上（不用 `buyBlock` 的清單與件數那兩條），改查：
   - 今天這間店有這一樣的優惠：沒有就是 `今天這間店沒有「<名字>」的優惠。`
   - 還沒賣掉：賣掉了是 `今天的優惠「<名字>」已經賣掉了。`
   - `qty === 1`：不是的話是 `今天的優惠「<名字>」只能買一個。`
   - 其餘照一般的買：店開不開、看不看得到、登記類、付款方式（`payBlock`）。
   - 價錢用 `dealPrice`；這一列的價錢是總價，不再乘殺價（`normal` 已經算過）。
   - problems 每條一句話，和現在的寫法一樣。
5. `checkout`：
   - 優惠那一列和一般的買一樣進背包、扣錢。
   - 那一筆的 `sold` 改成 true，和其他 trade 的狀態合在同一筆 `tradeChange`。
   - **不改**今天架上賣掉的件數（`shops[shop].sold`）。
6. 同一車可以同時有一般的買與優惠（同一樣貨也可以：一列一般、一列優惠）。

## 四、不在這一張

- 進店時自動問：由介面在進店時叫 `game.fillForms('flavor_shop', [shopId])`（dev/work/M7-ai-wiring.md 第五節）。
- TRADE 第 10 節的其他交易形式（付時間、付人情、拿零件、傳聞、旗標）：等使用者決定，見第五節的待決。

## 五、暫定與待決（寫在程式註解裡，回報時列出）

- 只做「從目錄挑貨 ＋ 打折 ＋ 一句話」；筆數 3、折扣 0～20% 是程式常數。
- AI 關著時沒有優惠，資料也沒有模板的優惠；TRADE 第 10 節的退路寫「照候選與目錄價」。等使用者決定要不要加「程式挑的優惠」。
- 優惠存在 `state.ext.trade.deals`，跨日清掉。

## 完成時回報

- 改了哪些檔；`engine/tests/features/M7-ai-wiring-c.test.ts` 與 trade 自己的測試各幾條通過；tsc 結果。
- 紅燈（有的話）：哪一條、疑似原因。
- dev/invariants.md 1633、1634 的「哪裡驗」改成 `engine/tests/features/M7-ai-wiring-c.test.ts`。
- 要架構師或介面接的事；照規格做不下去、停下來的地方。
