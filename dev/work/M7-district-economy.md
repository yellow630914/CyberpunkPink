# M7-district-economy

- 交給：cpp-feature
- 目標：區域狀態接到交易（物價、店開不開、店的畫面列出狀態）、打工的時薪、二手義體的惡意韌體機率、診所的清除費。
- 規格出處：DOWNTIME 6.2 節（火拼、斷電、祭典、貨到港、斷貨、清倉、蠕蟲潮、掃蕩、抗議那幾列）、6.3 節；TRADE 4.2 節；dev/adr/0025（第四、五節）；不變式 1503～1505。
- 相依：核心那一半已經做完。不靠 M7-district-data（驗收測試自帶假資料）。可以和 M7-district-street、M7-district-move、M7-event-effects、M7-district-aftermath 平行（改的檔不重疊）。
- 可以改的路徑：
  - `engine/src/features/trade/model.ts`（`QuoteStep.id` 加 `'district_state'`；`quote`）、`engine/src/features/trade/checkout.ts`（`shopBlock`）、`engine/src/features/trade/view.ts`（`ShopView.districtStates`）
  - `engine/src/features/work/shift.ts`（`hourlyWage`）
  - `engine/src/features/cyberware/used.ts`（新增並使用 `usedMalwareChance`）、`engine/src/features/cyberware/index.ts`（匯出它）
  - `engine/src/features/malware/clean.ts`（診所的價錢）
  - 做完把 `engine/tests/pending/M7-district-economy.test.ts` 搬到 `engine/tests/features/M7-district-economy.test.ts`
- 可以用的介面（都從 `'../../core'` import；`engine/src/core/rules/district.ts`）：
  - `districtPriceMults(k, state, place, item)` → `Array<{ state: ActiveDistrictState; mult }>`：每個對上的狀態一筆（倍率是 1 的不列）。`place = { district, block }`，`item = { category, legal?, item_category?, tags?, used?, shop_type? }`。
  - `districtShopClosed(k, state, { id, district, block?, type?, backer? })` → 讓它關門的那個狀態（`ActiveDistrictState`，有 `name`）或 `null`。
  - `districtMods(k, state, place?)` → 合起來的倍率（`work_mult`、`malware_mult`、`clean_fee`……；沒給 place 是主角所在的區與街區）。
  - `districtStateView(k, state, district)` → `{ district, name, rows: DistrictStateRow[] }`。
  - 店的「種類」在區域狀態裡指的是**設施種類**（例：`black_market`），不是 `shop_type`：`k.content.get('block', shop.block)?.facilities?.[shop.facility]?.type`（店沒寫 block 或 facility 時是 undefined）。

## 要做的

1. **報價**（`quote`，`trade/model.ts`）：買與賣都在 `push('category', …)` 之後、下一步之前，算區域狀態的倍率：
   - `rows = districtPriceMults(k, state, { district: entry.district, ...(entry.block ? { block: entry.block } : {}) }, { category: tradeCategoryOf(k, it), legal: it.legal, item_category: it.category, tags: it.tags ?? [], used: <見下>, shop_type: <設施種類> })`。
   - `ds = rows 的 mult 相乘`；`ds === 1`（或沒有 rows）時**不加這一步**。
   - 否則 `mult = Number((clampMarket(rules, cat × ds) ÷ cat).toFixed(6))`，其中 `cat` 是剛才「類別的行情」那一步的 mult（`categoryMult` 的回傳值）。`clampMarket` 已經在同一個檔（注意它會先套 `market_scale`：這裡要的是「夾」，所以寫一個只夾不縮放的小函式 `clampTotal(rules, v) = Number(Math.min(rules.market_max, Math.max(rules.market_min, v)).toFixed(6))`，用它而不是 clampMarket）。
   - `push('district_state', '區域狀態：' + rows 的狀態名字用「、」接起來, mult)`。
   - `used`：賣的時候 `goodsOf` 拿到的那一件，背包那一疊的 `data.state === 'used'` 是 true；買的時候 false。看 `goodsOf` 與 `readProduct` 怎麼拿 data（成品的 `data.state`）。
   - 更新 `quote` 的註解（買與賣的步驟順序各加「→ 區域狀態」）與 `categoryMult`、`marketMult` 註解裡「區域狀態 M2 沒有，乘 1」那句。
2. **店關門**（`shopBlock`，`trade/checkout.ts`）：在「種類查不到」之後、敵對值之前：`const s = districtShopClosed(k, state, { id: entry.id, district: entry.district, ...(entry.block ? { block: entry.block } : {}), ...(type ? { type } : {}), ...(entry.backer ? { backer: entry.backer } : {}) })`（type 是上面的設施種類）；有的話回 `` `${s.name}：${entry.name}今天沒開門。` ``。
3. **店的畫面**（`shopView`，`trade/view.ts`）：`ShopView` 加 `districtStates: DistrictStateRow[]`（型別從 core 匯入），值是 `districtStateView(k, state, entry.district).rows`。欄位的註解寫「這間店所在那一區現在的區域狀態（名字、一句話、剩多久）；畫面列在行情旁邊（DOWNTIME 6.3 節）」。
4. **時薪**（`hourlyWage`，`work/shift.ts`）：原本的值（`mode.wage` 或公式或 `job.wage`）乘 `districtMods(k, state).work_mult`，`Math.max(0, Math.round(v))`。註解寫出處 DOWNTIME 6.2 節火拼、祭典。
5. **二手義體的惡意韌體**（`cyberware/used.ts`）：新增並匯出 `usedMalwareChance(k: Kernel, state: GameState): number` ＝ `Math.min(1, cyberRules(k).used_malware × districtMods(k, state).malware_mult)`；`usedExtras` 原本的 `rules.used_malware` 兩處（`> 0` 的判斷與 `< rules.used_malware` 的比較）都改用它。在 `cyberware/index.ts` 的匯出加上它。
6. **清除費**（`malware/clean.ts` 的 `plan`，via 是 clinic 的那一段）：`route.price = Math.round(rules.clean_price × (stage + 1) × districtMods(k, state).clean_fee)`。

## 不可以做的事

- 不改 `engine/src/core/**`（核心的查詢不夠用時停下來回報給 cpp-architect）。
- 功能之間不互相 import（只從 `'../../core'` import 區域狀態的查詢）。
- 不改既有測試的判準。沒有區域狀態時，每一個既有的數字都要和以前一樣（`npx vitest run tests/features/M2-trade.test.ts tests/features/M2-work.test.ts tests/features/M4-malware.test.ts` 要照舊全過）。
- 不做「黑市件的惡意韌體」：目前沒有黑市件帶惡意韌體的機制（只有二手義體），在回報裡寫一句即可。

## 驗收測試

- `engine/tests/pending/M7-district-economy.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-district-economy`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M2-trade.test.ts tests/features/M2-work.test.ts tests/features/M4-malware.test.ts tests/features/M4-cyber*.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方。
