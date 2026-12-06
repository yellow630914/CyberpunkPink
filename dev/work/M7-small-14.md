# M7-small-14：原廠直營只賣自家牌子（shop.brand）、家用機娘的原廠韌體訂閱（home_staff 的 firmware）

- 交給：cpp-feature（sonnet）
- 目標：（A）`shop` 補選填欄位 `brand`，商品池對有寫牌子的店只收同牌子的；（B）`home_staff` 補 `firmware` 參數，讓 `hm_res_droid` 問得到「付著原廠韌體的訂閱」。
- 規格出處：dev/work/M7-small-13.md 問題 1、4 與總指揮審定；TRADE 2 節；DOWNTIME 7.8、7.10 節；DATA 1.3、7.8 節。
- 決定：dev/adr/0069。不變式 2672～2675（dev/invariants.md「M7-small-14」）。
- 可以改的路徑：engine/src/features/trade/、engine/src/features/home/（peopleInstall.ts 與註解）、engine/data/schemas/（shop.json、params/condition/home_staff.json）、engine/tests/features/M7-small-14.test.ts（連同 M7-small-13 測試裡一句改了的錯誤訊息）、tools/import/world_trade.py 與它的字典（dict/shop_places.json）和測試（tests/test_world.py）、docs/systems/（只用 Edit）、docs/content/EVENTS_CITY.md（只改 `hm_res_droid` 那一行）、dev/。
- 不可以做的事：不碰 ui/、quests.py、BOND_QUESTS.md、ADULT_EVENTS.md、QUESTS.md、build_all.py 的輸出路徑；不 commit、不 stash；只用 Write／Edit 改檔。

## A. shop.brand

### 做了什麼

- `engine/src/features/trade/model.ts`
  - `ShopEntry.brand?: string | string[]`；`shopProblems` 檢查（不空的文字，或不空的文字陣列，至少一個）；新增匯出 `brandList`（把 `brand` 轉成牌子清單，沒寫或寫錯是 undefined）。
  - `candidatesOf(k, type, brand?)` 多一個選填的第三個參數：有牌子時，成品比設計圖的 `brand`、物品比自己的 `brand` 欄。`stockOf`（今天的清單）與 `deals.ts` 的 `dealCandidates`（AI 的當日優惠候選）都傳店的 `brand`。
  - 檔頭與 `candidatesOf` 的註解補一條。
- `engine/src/features/trade/index.ts`：匯出 `brandList`、`shopProblems`（測試用）。
- `engine/data/schemas/shop.json`：多 `brand`（`oneOf` 字串或陣列，`x-cpp` 有標籤與說明）、範例補一筆。
- 不改：`shopView`、`checkout`、`quote`；`fixed`、`fixed_products` 照舊不管牌子。

### 讀法（暫定，已補進 TRADE 2 節「只賣自家的牌子」）

| 項目 | 讀法 |
|---|---|
| 成品的牌子 | 設計圖的 `brand`。不看選配零件的牌子（`productOf().brands` 是設計圖加所有零件的集合，裝了別家零件不該變別家的貨） |
| 物品的牌子欄 | **查了：物品沒有牌子欄**（`ItemEntry`、`item.json` 都沒有；總包的物品只有轉換器自己留的 `brand_doc`，不是引擎的欄位）。所以 `candidatesOf` 讀 `item.brand`（有欄才比），之後物品補了欄就自然生效 |
| 沒有牌子的物品要不要收 | **不收**（最小讀法）：「自家的」要有牌子可比才算；收進來就是原廠直營還賣一堆不知道誰家的衣服與飾品。後果：寫了 `brand` 的店只列成品，見下面問題 1 |
| 沒寫 `brand` | 完全照舊（量測：46 間池子有變的 0 間） |
| `brand` 寫陣列 | 那幾個牌子都收 |
| 牌子 id 查不查得到 | 不查（沒有「牌子」內容種類，設計圖與零件的 `brand` 也是自由的文字）；對不上任何貨的店是空的 |

### 資料：4 間原廠直營的牌子

`tools/import/world_trade.py` 讀 `tools/import/dict/shop_places.json` 的 `brands`（逐間寫牌子、依據、是不是暫定），轉出 `brand`；`maker_direct` 沒寫牌子的在 unresolved 列 `brand-missing`；暫定的列 `brand-provisional`；`shop.src.json` 多 `brand_basis`。

| 店 | brand | 依據 |
|---|---|---|
| `s_sakuramachi_denki_f1` 織女原廠店 | `orihime` | 設施名寫了織女；SITES、DISTRICTS、FACTIONS 都說「織女的原廠店」。**設計書有寫** |
| `s_crown_plaza_f6／f7／f8` 企業大廳（一）（二）（三） | `['hizakura', 'starbelle', 'kaleido']` | **暫定**。設計書沒寫是哪家，名字也對不到牌子；SITES 中央廣場的設施列提到的企業只有三家（星旗領事樓、萬華鏡球體的基座、緋櫻塔的正門），三間大廳一律賣這三家。不硬分一間一家：設計書沒有一對一的對應 |

### 量測（重跑 build_all.py 後；腳本 `scratchpad/measure-brand.ts`，用 run-verify.mjs 跑）

總包 50 間店，`brand` 4 間；其餘 46 間池子有變的 0 間。

| 店 | 舊池子（不分牌子） | 新池子 | 牌子 | 14 天平均每天列 | 不是這間店牌子的 |
|---|---|---|---|---|---|
| s_sakuramachi_denki_f1 | 422（成品 139、物品 283） | 19 件（成品 19、物品 0；護甲 13、武器 6） | orihime 19 | 7.8 種 | 0 |
| s_crown_plaza_f6 | 422 | 39 件（成品 39；護甲 21、武器 18） | starbelle 29、hizakura 8、kaleido 2 | 8.2 種 | 0 |
| s_crown_plaza_f7 | 422 | 39 件（同上） | 同上 | 7.9 種 | 0 |
| s_crown_plaza_f8 | 422 | 39 件（同上） | 同上 | 8.1 種 | 0 |

- 4 間店 14 天列過的每一件，設計圖牌子都在店的 `brand` 裡（0 件例外）；今天的清單與 `shopView` 貨架一致（10、10、10、7 件）。
- 原廠直營從「今天列 1～3 件成品混在 283 件物品裡」變成「清單全是同牌子的成品」。池子縮小（19～39 件），每天抽 6～10 種，所以每天看到的成品比 M7-small-13 多很多，也有重複的機會比較高（織女一間 19 張設計圖、每天列 8 件左右）。
- 織女原廠店的池子只有武器 6、護甲 13：織女的 43 張設計圖有 22 張是義體（III 級以內的，另有 1 張義體與 2 張護甲超過 III 級），原廠直營的 `catalog` 沒有 `mech`，所以不列義體。TRADE 2 表寫原廠直營賣「成品、零件、設計圖授權」，義體算不算「成品」是表裡沒寫清楚的，見問題 2。

## B. home_staff 的 firmware

### 做了什麼

- `engine/src/features/home/peopleInstall.ts`：`home_staff` 多 `firmware: 'maker' | 'doujin'`；`job`、`effect`、`firmware` 至少寫一個；不寫 `firmware` 的舊寫法完全照舊。檔頭與 `home/index.ts` 的註解補一條。
- `engine/data/schemas/params/condition/home_staff.json`：多 `firmware`（有中文標籤）、三個欄位互相 `requiredWhen`、範例補一筆。
- `engine/tests/features/M7-small-13.test.ts`：只改一句（「至少寫一個」的錯誤句多了 firmware）。

### 讀法（暫定，已補進 DATA 1.3、EVENTS、DOWNTIME 7.10；ADR 0069 第三節）

引擎沒有「原廠訂閱」的狀態（`StaffRow.firmware` 只有 `doujin`），用最小的讀法，不加狀態：

| 項目 | 讀法 |
|---|---|
| `firmware: maker` | 花錢雇的、`staff_job.hackable` 的職位（家用機娘）有一筆在職，而且 `row.firmware` 不是 `doujin`。工錢 180 就是那筆訂閱（DOWNTIME 7.8：「6,000 的 3% 韌體訂閱，固定成週薪」），沒付成就辭了，所以在職就是付著 |
| `firmware: doujin` | 有一筆家用機娘換過同人韌體（`reflash`） |
| 被駭、沒有充電座 | 不影響：訂閱照付（`hm_res_droid`「更新韌體後怪怪的」正好包含被駭的機娘） |
| 女僕、廚師等 | 沒有 `hackable`，沒有韌體，不算；契約人做的家務不付工錢，不算 |
| 和 `job`、`effect` 一起寫 | 看的是**那一個機娘**：`effect` 是它現在的模式（設成看家是 `watch`、預設是 `comfort`），不是 `activeJobs` 的合計 |
| 旗標 | **不立 `home:droid_subscribed`**（同 ADR 0068：雇、辭、換韌體、搬家都會改，條件現算不脫鉤） |

### EVENTS_CITY 的修改

`docs/content/EVENTS_CITY.md` 第 2653 行（`hm_res_droid`，只用 Edit 改這一行）：

- 原：`requires: flag { key: home:droid_subscribed }`（有家用機娘，付著原廠韌體的訂閱；旗標名見 BM9）。
- 改：`requires: home_staff { firmware: maker }`（家裡有家用機娘，付著原廠韌體的訂閱；`home_staff { firmware: maker }` 是在職、沒換成同人韌體的家用機娘，被駭或沒有充電座也還在付訂閱；換成同人韌體之後是 `firmware: doujin`）。

驗證：`python3 tools/import/events.py --out <scratchpad>/ev14`：753 件進包、暫不進包（rejected）0 件；`hm_res_droid` 的 `requires` 是 `{ "kind": "home_staff", "firmware": "maker" }`。總包（`all.pack.json`）裡同樣是這個條件。

### docs/content 裡其他沒人立的 `home:` 旗標（只列，不改）

| 旗標 | 位置 | 狀況 | 建議 |
|---|---|---|---|
| `home:guard` | EVENTS_CITY 2565 行，`requires: not flag { key: home:guard }`（沒有看門的） | **讀、沒人立**：永遠成立，有看門的也照樣發生 | 引擎已有條件：改成 `not home_staff { job: guard }`（`home_staff` 讀 `activeJobs`，要家具的才算作用中；看門的不要家具，在職就算）。一行改，不用補引擎 |
| `home:guest_overnight` | EVENTS_CITY 2594 行，`requires: all [ home_resident { type: cohabit }, flag { key: home:guest_overnight } ]`（上一次有別的訪客在這裡過夜） | **讀、沒人立**：整件事永遠不會發生 | 引擎有訪客的 `overnight` 資料（`Visitor.overnight`）但沒有條件讀它。選項：(a) 補一個條件（例：`home_visitor { overnight: true }`，引擎小改）；(b) 事件改成別的觸發（例：訪客留下過夜的那一晚的 `where` 帶記號）；(c) 事件的 `home_visitor` 效果（事件帶人上門）帶 `flags` 立旗標。先問總指揮要不要 |
| `home:collector_inventory` | EVENTS_CITY 2408 行（談延期失敗：他記下你家裡有什麼） | 只被事件結果立，**沒有人讀**：無害，但那句後果沒有下文 | 留著；之後要有「討債的人知道你家有什麼」的後續事件再接 |
| `home:neighbor_returned` | EVENTS_CITY 2488 行（問鄰居成功：鄰里幫你把東西要回來；「要回的那一件沒有寫法，暫定先立旗標」） | 只被事件結果立，沒有人讀 | 同上，暫定 |
| `home:visitor_gift` | EVENTS_CITY 2677、2679 行（熟人帶東西來；「交給 AI 挑」） | 只被事件結果立，沒有人讀 | 同上 |

（找法：`grep -rno "home:[a-z_]*" docs/content`；原先的 `home:droid_watch`（M7-small-13）與 `home:droid_subscribed`（本單）都已改成條件。）

## 改了哪些檔

- engine/src/features/trade/model.ts、deals.ts、index.ts
- engine/src/features/home/peopleInstall.ts、index.ts（註解）
- engine/data/schemas/shop.json、engine/data/schemas/params/condition/home_staff.json
- engine/tests/features/M7-small-14.test.ts（新，14 條）、engine/tests/features/M7-small-13.test.ts（一句錯誤訊息）
- tools/import/world_trade.py、tools/import/dict/shop_places.json（`brands`）、tools/import/tests/test_world.py（`test_maker_direct_has_brand`）
- docs/systems/TRADE.md（2 節新增一條）、DATA.md（`home_staff`、`shop` 兩處）、EVENTS.md（條件表）、DOWNTIME.md（7.10 一句）；docs/content/EVENTS_CITY.md（`hm_res_droid` 一行）
- dev/invariants.md（2672～2675）、dev/adr/0069、dev/work/M7-small-14.md（本檔）
- 跑 build_all.py 產出的 tools/import/out/*、engine/packs/base/pack.json（照 build_all 自己的輸出路徑，沒有改路徑）

## 驗收

- 新測試 `engine/tests/features/M7-small-14.test.ts`（14 條）：
  - 2672：`shop.brand` 的格式（字串、陣列、空的、非文字的各一句話；`brandList`）。
  - 2673：有 `brand` 的店只列同牌子（單一牌子、陣列、對不上任何貨的店是空的）；沒寫 `brand` 的店照舊（含第三個參數給 undefined）；物品有自己的 `brand` 欄才比、沒有牌子的物品不收；`fixed`／`fixed_products` 照舊不管牌子、`catalog` 照舊；列出的同牌子成品買得到、AI 優惠候選只有同牌子；同一天看幾次一樣。
  - 2674：`firmware` 的反面（沒機娘、只有女僕）、正面（雇了就是原廠；辭掉就沒有；配 `job`、`effect`）、換同人韌體後原廠停掉、同人成立；被駭與拆充電座還付訂閱；沒有家不成立。
  - 2675：格式。
- 結果：
  - `M7-small-14` 14 條全過；相關測試 14 檔 568 條（M7-small-13／14、M2-trade、M4-craft、M7-economy-gaps、M7-npc-gaps、M5-home-people、M4-part-unreg、invariants-doc、schemas、M7-data-params-2、core/layers、m5-layers、m6-layers）只有 1 條紅，**不是這張單的**：`tests/smoke/m5-layers.test.ts` B043，`ui/` 的 `data/formal.ts` import 了 `@engine/packs/base/pack.json`（UI-formal-load 進行中的檔案）。
  - `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題（63 個檔案）；`npm run check-pack -- ../tools/import/out/all.pack.json` 0 錯（759 警告，IMP-44／45／46 進行中，不是這張單的）。
  - tools/import 的 unittest：629 條，2 條紅，**都不是這張單的**：`test_imp33` 的「docs/world/NPCS.md 的雜湊變了」（文件被別人改過，世界書的出處要重對）、`test_world.test_people_skeleton`（npc 骨架 83 筆，測試寫 80；別人加了 npc）。新加的 `test_maker_direct_has_brand` 通過。

## 要總指揮決定的問題

1. **寫了 `brand` 的店不列任何物品。** 背景：物品沒有牌子欄，我讀成「沒有牌子的物品不收」（最小讀法；TRADE 2 已寫明，暫定）。結果是原廠直營的清單只剩成品，原本物品池裡屬於 `weapon、armor、clothing、accessory、blueprint` 的 283 件物品（服裝、飾品、設計圖……）都不列了。選項：(a) 維持（原廠直營 = 純成品店）；(b) 沒有牌子的物品照收（原廠直營還賣一般的服裝與飾品，只有成品分牌子）；(c) 給物品補選填的 `brand` 欄（核心的 `ItemEntry` 要改，要 cpp-architect；轉換器有 `brand_doc` 可以接）。建議 (a)：原廠直營的設計本來就是「自家的成品、零件、設計圖授權」；等有人想讓原廠店賣自家的服裝與飾品，再走 (c)。
2. **企業大廳（一）（二）（三）的牌子是暫定。** 背景：設計書沒寫三間大廳各是哪家；現在三間一律是 `['hizakura', 'starbelle', 'kaleido']`（SITES 中央廣場提到的三家企業）。萬華鏡（`kaleido`）只有 11 張設計圖、`catalog` 範圍內只有 2 張，近乎看不到。選項：(a) 維持三間一樣；(b) 一間一家（一緋櫻、二星旗、三萬華鏡），三間不一樣但等於我來定對應；(c) 加進更多家企業（例：崑崙、蜜腺、伊甸，它們在冠冕區也有塔）。建議 (a)，要改在 `tools/import/dict/shop_places.json` 一處，重跑 build_all 即可，不用動引擎。
3. **織女原廠店看不到義體。** 背景：原廠直營的 `catalog` 沒有 `mech`，織女 43 張設計圖有一半是義體（III 級以內 21 張，另 1 張超過 III 級），池子只剩 19 件武器與護甲。TRADE 2 表寫原廠直營賣「自家的 I～III 成品、零件、設計圖授權」，`catalog` 欄是 `weapon、armor、clothing、accessory、part、blueprint`，義體（`mech`）不在內。選項：(a) 維持（義體只有義體店、冷庫賣）；(b) `maker_direct` 的 `catalog` 加 `mech`（資料改一個字，但 4 間店都會多賣義體，冠冕區的企業大廳賣緋櫻、星旗的義體）。建議 (a)；要的話交 IMP 改 `shop_types.json`。
4. **`firmware: maker` 的「原廠訂閱」是現算、不是狀態**：在職的家用機娘沒換同人韌體就算。要是以後加了「訂閱欠繳」或「家用機娘自己的訂閱帳單」，那時才需要狀態。目前不用開單。
5. **`home:guard`、`home:guest_overnight` 兩個旗標沒人立卻有人讀**（見上面表）：前者一行就能改成 `not home_staff { job: guard }`（可以併進下一張改 EVENTS_CITY 的單）；後者要選做法，等總指揮決定。

## 總指揮審定（2026-12-06）

- 收下。shop.brand 和 home_staff.firmware 都已完成（ADR 0069）。
- Q1：原廠直營維持只賣成品；物品要等之後有了牌子欄再說。
- Q2：企業大廳的牌子維持暫定。
- Q3：織女原廠店不賣義體，維持。義體走義體店。
- Q4：
  - `home:guard`：總指揮已把 EVENTS_CITY 那一行改成 `not home_staff { job: guard }`，重轉後 rejected 仍是 0。
  - `home:guest_overnight`：選 (a)，補條件 `home_visitor { overnight: true }`，併進 M7-small-15。
- unittest 的 2 條紅燈（test_imp33 的 NPCS 雜湊、test_people_skeleton 83/80）是 DOC-Q3 補 NPC 造成的，等 DOC-Q3 交回後一起更新。
