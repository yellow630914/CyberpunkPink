# M7-small-18：服裝的後續——外套的藏匿量、少數件的護甲 +1、透明外套與網襪、衣櫃的套裝認服裝、賣掉穿著的那件再買回來

- 交給：cpp-feature（本張已做完）
- 目標：把 M7-small-16「後續」4～7 做完：ITEMS 7.1 節「小屬性」的藏匿量與護甲 +1 進引擎、轉換器轉得出來；衣櫃（效果 `dress`）的 `items` 與 `pick` 認服裝物品；穿著格裡不在背包的服裝與飾品自動脫下。
- 規格出處：dev/work/M7-small-16.md（問題 4、5、6、7 與總指揮審定 Q4）；ITEMS 7.1 節（讀，不改）；EQUIPMENT 第 2、3、5、6.1 節；DOWNTIME 7.1 節。
- 決定：dev/adr/0073。不變式 2692～2696（dev/invariants.md「M7-small-18」）。
- 改的路徑：engine/src/features/gear（model.ts、look.ts、wardrobe.ts、dress.ts、index.ts、stale.ts 新）、engine/data/schemas/item.json、tools/import/items.py（服裝欄）與測試、engine/packs/base/pack.json（經 items.py、build_slice_b.py、`build_all.py --pack-only` 重建）、docs/systems/DATA.md（7.9）、docs/gear/EQUIPMENT.md（第 2 節一句）、dev/。**沒有動核心、沒有動 ui/。**
- 驗收測試：engine/tests/features/M7-small-18.test.ts（24 條）、tools/import/tests/test_m7_small_18.py（9 條）。

## 做了什麼

| 項 | 做法 |
|---|---|
| 1 外套的藏匿量 | 物品多選填欄位 `conceal`（服裝與飾品能寫）。`clothingBlueprint` 把它帶成設計圖的 `conceal`，`concealment` 照 EQUIPMENT 6.1 節算：身上每一件取最大的，外套格那一件敞開時減半（捨去、最少 1）。轉換器：7.1 節「小屬性」的「藏匿量 N」（取最後一個，0 不寫）。正式包 17 件：外套 3 或 5，晚禱修女服 3、師傅作巫女裝束 2、夜宴哥德羅莉塔 2 |
| 2 護甲 +1 | 物品多 `armor`（只有服裝）。轉換器：「護甲 +N」「護甲 N（設計圖）」取最大。正式包 6 件：執事背心、心形開胸女僕上衣、家政課女僕服、男娘乳膠女僕服、燕尾外套、午夜藍斜肩禮服（「護甲 1（設計圖）」） |
| 3 多風格 | 引擎的 `style` 只收一個 `{ tag, value }`，**維持只取第一個**，列進近似（轉換器照舊記 engine-gap） |
| 4 衣櫃的套裝 | `dress` 的 `items`／`fallback_items` 收服裝物品與襪；借來的服裝 uid 是 `lent#…#物品 id`，穿著時照服裝物品讀；`after: keep` 與不鎖留下的服裝進背包不帶 uid；`pick` 候選包含背包裡的服裝物品（連身佔兩格）與襪 |
| 5 賣掉穿著的再買回來 | 新檔 `stale.ts`：掛 `report.after`，穿著格與飾品格裡已經不在背包的服裝與飾品 id 回一份 `gear.stale` 報告清掉。所有離開背包的路徑（賣、丟、被拿走、事件扣掉）都管到，不動 trade |
| 6 透明外套、襪 | 設計書有寫，所以做了：外套 `see_through`（「透明質地：扣上也不蓋住底下，藏匿量 0」）扣上不當外套；腿格上服裝物品的 `exposure` 加在下身那一側。轉換器：外套「透明：不蓋」→ `see_through`；襪小屬性「曝露度 +N」→ `exposure`。正式包 2 件透明外套、3 件襪有 `exposure` |

新欄位三處都加齊：欄位表 `item.json`（`conceal`、`armor`、`see_through`，標 `lenient`：核心不查、gear 的 `ready` 查格式與「只有服裝（`conceal` 加飾品）能寫」；範例也加了；襪的 `exposure` 說明補一句）、設計書 DATA 7.9 與 EQUIPMENT 第 2 節、不變式 2692～2696。沒有新的規則表參數（數字都在資料上）。

## 近似（列進總表用）

| 原文 | 引擎現在 | 原因 |
|---|---|---|
| 7.1 節風格欄寫兩個以上（例「女僕、哥德」） | 取第一個 | `style` 只收一個；要收多個牽涉 LEWD_SYSTEM 第 2 節的「風格一致」怎麼算 |
| 網襪「曝露度 +1（只在看得到腿時算）」 | 腿格有網襪時下身一側 +1；長外套扣上時不加；穿褲子時也加 | 資料沒有「這件下身蓋不蓋腿」；「看得到腿」讀成「沒有被扣上的長外套蓋住」 |
| 開襠亮面褲襪「開襠：下身算真空」；開胸女僕服「開胸：上身算真空」等 | 沒做（只轉 `exposure`、`armor`、`conceal`） | 同 M7-small-16：這類「算真空」的特殊文字沒有欄位 |
| 小屬性的社交、媒體、隱匿、重量 ±1、掃不到、「大小 1 以下掃不到」等 | 沒讀 | 同 M7-small-16；不影響藏匿量與護甲 |
| 護甲 +1 的服裝 | 護甲 1，輕甲，不另外加快取格、重量 | 小屬性寫了「重量 +1」，重量沒讀 |

## 驗收結果

- `engine/tests/features/M7-small-18.test.ts`：24 條全過（藏匿量、護甲、透明外套與網襪、dress 的套裝、賣掉再買回來）。
- `tools/import/tests/test_m7_small_18.py`、`test_m7_small_16.py`：17 條全過（test_m7_small_16 的「透明外套記 engine-gap」改成「不再記、是 `see_through`」）。
- gear 相關：M1-gear、M1-gear-edge、M4-gear-m4、M6-dress（含 boundary）、M6-fix-mech-gear、M6-gear.whitebox、M7-small-16、gear-concealment.boundary、gear.whitebox 共 341 條全過；另跑了 tests/features 與 tests/shell 裡用到 gear 的 68 個檔：1838 條過，2 條紅（M2-validators.whitebox 的兩條在滿載時逾時 120 秒，單獨跑、逾時放寬後 5 條全過）；invariants-doc 過；schemas 的 origin 一條紅（別的工單在改 origin 的 `class_note`，範例沒寫到，不是這張單）；m5／m6-layers 過。
- `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題；重建後 `npm run check-pack -- packs/base/pack.json`：`ok: true`、錯誤 0（警告 1050 條，和這張單的欄位無關）。

## 要總指揮決定的問題

1. **賣掉穿著的東西後，報告流多一份 `gear.stale`**（句子「連帽T已經不在背包裡了，脫下來了。」）。要不要在畫面上藏起這種報告是 UI 的決定（沒改 ui/）；如果覺得每次賣穿著的衣服都多一份報告太吵，替代是把清格子併進賣的那一份報告（要預演 `item` 變更，見 ADR 0073 第四節 B），建議先不動。
2. **網襪的「看得到腿」**：現在只有長外套扣上才算看不到。要更準，下身服裝要加「蓋不蓋腿」的欄位（裙子蓋不到、長褲蓋住），建議等內容調整時再說。
3. 欄位表的三欄標了 `lenient`（核心不查、gear 的 `ready` 查）。若想讓核心一起查（匯入的世界編輯器就擋得到），需要核心改 `legal.ts` 的 `clothingWearProblems` 與 `kinds.ts` 的 `ItemEntry`，是 cpp-architect 的事；建議等有第二個功能也讀這些欄位時再搬。
4. 工作樹裡還有別的代理在改的檔（QUESTS、DEFEAT_EVENTS 等）；`engine/packs/base/pack.json` 我只跑 `items.py`、`build_slice_b.py`、`build_all.py --pack-only`（不重跑別的轉換器），合成時會帶進 `tools/import/out/` 裡別人已經寫好的內容。

## 總指揮審定（2026-12-06）

- 收下。這張單做了：外套的藏匿量、6 件服裝的護甲 +1、衣櫃套裝能收服裝、賣掉穿著中的東西時自動脫下、透明外套、襪子的曝露度（ADR 0073）。
- 回報列的近似（多風格、網襪、開襠開胸、小屬性）列進總表。
- Q1：先不動。gear.stale 這行訊息要不要在畫面上藏掉，等試玩再看。
- Q2、Q3：照建議，先維持。
- schemas 的 origin 範例那條紅燈由 FIX-demo（class_note）處理。
