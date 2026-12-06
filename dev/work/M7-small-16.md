# M7-small-16：成品服裝穿得上（物品的 `covers`）；開局住哪、站在哪由引擎照出身決定（出身的 `residence`）

- 交給：cpp-architect（本張由架構自己做完；下面的「後續」是給之後的 cpp-feature／cpp-data 的）
- 目標：（A）正式世界出身白給的 `wear_*` 服裝物品穿得上，穿上之後外觀、風格、曝露度正確、護甲 0；（B）開局的住處與位置由引擎照出身決定，介面拿掉 `formalStartFeature`。
- 規格出處：dev/work/UI-formal-load.md 問題 2、3 與總指揮審定；ADR 0066；EQUIPMENT 第 2、3、5 節；ITEMS 7.1 節（讀，不改）；CHARACTER 第 2 節、2.2 節、2.3 節（新）；DOWNTIME 7.1、7.2 節；DATA 7.9 節。
- 決定：dev/adr/0072。不變式 2685～2689（dev/invariants.md「M7-small-16」）。
- 可以改的路徑：engine/src/core/content（legal.ts、kinds.ts）、engine/src/features/gear、engine/src/features/home、engine/data/schemas（item.json、origin.json）、tools/import（items.py、legacy_copy.py、tests）、engine/packs/base/pack.json（經 build_all）、ui/src/data/formal.ts、ui/src/stores/engine.ts、ui/README.md、ui/tests/formal/UI-formal-load.test.ts、docs/systems（CHARACTER、DATA、DOWNTIME）、docs/gear/EQUIPMENT.md、dev/。
- 不可以做的事：不碰 engine/src/features/creation（M7-small-15 在改出身旗標）、docs/content/QUESTS.md、BOND_QUESTS.md、ADULT_EVENTS.md、NPCS 文件、docs/gear/ITEMS.md、tools/import/quests.py；不 commit、不 stash；只用 Write／Edit 改檔。
- 驗收測試：engine/tests/features/M7-small-16.test.ts（21 條）、tools/import/tests/test_m7_small_16.py（8 條）、ui/tests/formal/UI-formal-load.test.ts。

## A. 服裝穿得上

### 做了什麼

- 物品多三欄（只有 `category: clothing` 能寫，核心 `legal.ts` 的 `clothingWearProblems` 驗）：`covers`（佔哪幾個穿著格，護甲格以外；連身寫上身＋下身）、`exposure`（0～3）、`long`（長外套）。`style { tag, value }` 沿用飾品的寫法。欄位表 `item.json` 都加了。
- gear 把寫了 `covers` 的服裝物品讀成「護甲 0、沒有槽、輕甲」的護甲設計圖（`model.ts` 的 `clothingBlueprint`），穿著格記**物品 id**；`wornStack`、`blueprintOf`、`productOfStack` 認它，所以外觀、風格、曝露度（真空照舊）、長外套、護甲、重量、被動、`has_outfit`、`gear_take`、衣櫃的上鎖都接上。`equip` 收物品 id；`gear.slot` 的驗證照 `covers` 把關。
- 襪（7.1 節「襪」）不寫 `covers`，標籤 `acc:leg`，戴在腿的飾品格。
- 沒寫 `covers`、也不戴在飾品格的服裝：載入警告；要穿時擋「（名字）的資料沒寫穿在哪一格，還不能穿。」。
- 轉換器 `items.py`：7.1 節的小節 → `covers`；「風格」欄第一個標籤＋小屬性的 `風格 ±N` 合計 → `style`；曝露度是單一數字 → `exposure`；外套「扣上：全身」→ `long`；襪加 `acc:leg`。正式包 214 件服裝：203 件有 `covers`，11 件襪有 `acc:leg`，0 件穿不上。

### 後續（這張沒做，給之後的工單）

1. **多風格**：7.1 節有些件寫兩個風格（例「女僕、哥德」），引擎的 `style` 只收一個，取第一個；轉換器記 engine-gap。要不要讓服裝帶多個風格標籤，是 LEWD_SYSTEM 第 2 節的規則問題。
2. **透明外套**（`wear_neon_clear_raincoat` 等 2 件）：「扣上也不蓋住底下」引擎沒有，照一般短外套穿；轉換器記 engine-gap。
3. **襪的曝露度**：EQUIPMENT 第 3 節「腿格影響曝露度」，現在襪只算風格。
4. **7.1 節小屬性的其他數字**沒讀：少數件的護甲 +1（家政課女僕服等）、藏匿量（外套 3／5）、社交、媒體加成、隱匿、重量 ±1。外套的藏匿量最影響玩法（EQUIPMENT 6.1 節），建議下一張先做。
5. **衣櫃的套裝**：`wardrobe.ts` 的 `pickCandidates`、`addItems`（約 351、503 行）只認成品（uid），存成套裝的服裝物品換不回來。
6. **賣掉穿著的服裝再買回同一件**：格子記的是物品 id，件數歸 0 時讀不到（等於沒穿），買回來又「自己穿上」。要嘛賣的時候清格子，要嘛件數歸 0 時清。
7. **直接用核心 `blueprintOf` 讀穿著格的功能看不到服裝**（目前沒有，之後寫的人要經 gear 的 `wornStack`／`blueprintOf`）。

## B. 開局的住處與位置

### 做了什麼

- 出身多一個選填欄位 `residence`（住處的 id）。home 的 `ready` 查它是文字、查得到，不然擋載入。
- 新檔 `engine/src/features/home/start.ts`：
  - `game.new`：照舊，`start: true` 的住處當家（沒有建角的開局也有家）。
  - 建角提交那一份報告（`creation.commit`）的 `report.before`：住處＝出身的 `residence`（沒寫用 `start` 的）。家還是起點那一份（或沒有家）就換成這一處（押金 0）；人還沒站在任何街區、報告裡也沒有別人放的位置，就用 world 的效果 `move` 站到家的街區（住處寫了 `facility` 站在設施上，沒寫站在第一個入口）。已經站好的（示意世界在 `game.new` 放人）不動。家被別的功能改過的不換，人站到那個家。
  - **沒有改 creation**；只掛在 home 的 `report.before`。和 M7-small-15 沒有衝突。
- 介面：`ui/src/data/formal.ts` 拿掉 `formalStartFeature`；`ui/src/stores/engine.ts` 不再接它（示意世界的 `demoStartFeature` 照舊）。
- 資料：CHARACTER 新的 2.3 節是出身 → 住處的表，`legacy_copy.py` 讀它補進總包的出身（`parse_residences`、`apply_residences`）。**不寫回 `engine/data/rules/origins.json`**（核心包沒有住處，寫進去會擋載入）；`tools/import/tests/test_imp39.py` 的「和 engine/data 一模一樣」因此多排除 `residence`。

### 七個出身的住處（CHARACTER 2.3 節）

| 出身 | `residence` | 依據 |
|---|---|---|
| 蜂巢 | `rs_hive_tower4` | 設計書寫明（四號塔的單位） |
| 企業 | `rs_hive_tower4` | 同上 |
| 車族 | `rs_oldport_container` | **暫定**：設計書「一台能住的車，停在舊港的車廠」，沒有能住的車；取舊港唯一的住處 |
| 歡場 | `rs_kabuki42_lower_flat` | **暫定**：設計書「番街的隔間」，沒有隔間；取四十二番街唯一的住處（二級、週租 550） |
| 舊港 | `rs_oldport_container` | **暫定**：設計書「舊港的倉庫隔間」；取舊港唯一的住處 |
| 櫻町 | `rs_sakura_senbon_flat` | **暫定**：設計書「櫻町的合租屋」；取櫻町唯一的住處 |
| 地下層 | `rs_under_bunker` | **暫定**：設計書「月台市的鋪位」；取地下層唯一的住處（就在月台市那一塊街區） |

暫定的理由一律是「設計書寫的那種住處，住處表（DOWNTIME 7.2 節）沒有；取出身那一區唯一的住處」（最小讀法）。之後補了住處資料，只改 CHARACTER 2.3 節的表、重建總包，引擎不用改。

### 後續

1. **正式包的住處都沒寫 `facility`**：人站在街區的第一個入口；DOWNTIME 7.1 節「回家」只在住處寫了設施時才列，所以正式世界現在**沒有「回家」**。要在住處資料（DOWNTIME 7.2 節的表或 world 的轉換器）補 `facility`，引擎會自己站上去。
2. 車族的「能住的車」、歡場的「隔間」、舊港的「倉庫隔間」、櫻町的「合租屋」、地下層的「鋪位」都還沒有住處資料。

## 改了哪些檔

- 核心：engine/src/core/content/legal.ts、kinds.ts
- gear：engine/src/features/gear/model.ts、equip.ts、changes.ts、take.ts、wardrobe.ts、outfit.ts（註解）、creation.ts、index.ts
- home：engine/src/features/home/start.ts（新）、index.ts
- 欄位表：engine/data/schemas/item.json、origin.json
- 轉換器：tools/import/items.py、legacy_copy.py；tools/import/tests/test_m7_small_16.py（新）、test_imp39.py（期望值）
- 總包：engine/packs/base/pack.json、tools/import/out/（build_all 重建）
- 介面：ui/src/data/formal.ts、ui/src/stores/engine.ts、ui/README.md、ui/tests/formal/UI-formal-load.test.ts
- 測試：engine/tests/features/M7-small-16.test.ts（新）
- 文件：docs/systems/CHARACTER.md（2.3 節）、DATA.md（7.9 節、出身的開局住處一列）、DOWNTIME.md（7.1 節起點）、docs/gear/EQUIPMENT.md（第 2 節一條）
- dev/invariants.md（2685～2689）、dev/adr/0072、dev/work/M7-small-16.md（本檔）

## 驗收

- `engine/tests/features/M7-small-16.test.ts` 21 條：2685 穿上、脫下、連身、`gear.slot` 把關；2686 風格、曝露度（真空、內衣、長外套扣上）、護甲 0、重量、`has_outfit`、`gear_take`；2687 襪、穿不上的訊息與警告、核心格式；2688 七個出身各開一局都有家與位置、設施、沒寫 `residence`、已經站好、家被改過、沒建角、擋載入；2689 正式包與 CHARACTER 2.3 節一致、每件服裝穿得上、介面沒有 `formalStartFeature`。
- 正式世界試跑（規則包＋正式包，七個出身各開一局，穿白給與建議組合裡能穿的每一件）：七個都有家（押金 0）與位置，**0 件擋下**。

| 出身 | 位置（區／街區） | 家 | 穿上 |
|---|---|---|---|
| 蜂巢 | hive／b_hive_tower4 | rs_hive_tower4 | 3 件衣服＋手槍、護甲 |
| 企業 | hive／b_hive_tower4 | rs_hive_tower4 | 3 件衣服＋手槍、企業套裝 |
| 車族 | oldport／b_oldport_container_city | rs_oldport_container | 3 件衣服＋防砂斗篷（長外套）、霰彈槍 |
| 歡場 | kabuki42／b_kabuki42_lower | rs_kabuki42_lower_flat | 3 件衣服＋晚禮服（連身）、手槍、電擊鞭 |
| 舊港 | oldport／b_oldport_container_city | rs_oldport_container | 3 件衣服＋手槍、護甲 |
| 櫻町 | sakuramachi／b_sakuramachi_senbon | rs_sakura_senbon_flat | 3 件衣服＋浴衣（連身）、刀 |
| 地下層 | under／b_under_platform_market | rs_under_bunker | 3 件衣服＋手槍 |

## 總指揮審定（2026-12-06）

- 收下。服裝寫了 covers 就能穿，正式包的 214 件都穿得上。開局的住處照出身的 residence 決定，由 home 在建角提交時換家並把人放過去（ADR 0072）。七個出身試跑，擋下 0 件。
- Q1：住處補 facility，讓「回家」出現。開 IMP-52（資料單）。
- Q2：車族維持住舊港。
- Q3：歡場的住處維持暫定，之後補番街的隔間。這筆列進近似。
- Q4：服裝的後續（外套的藏匿量等）等內容都進包後開 M7-small-18，先做藏匿量；其餘列進近似。
- Q5：接受。
- Q6：m5-layers B043 併進 UI-formal-2，把正式包加進允許清單。
- check-pack 的 quest 錯誤來自 DOC-Q5 還在改的 rg 線，等它收尾重建後再驗。
