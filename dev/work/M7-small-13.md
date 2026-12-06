# M7-small-13：商店的商品池算進設計圖成品、家用機娘「看家」的條件

- 交給：cpp-feature（sonnet）
- 目標：（A）商店的商品池把有 `stock` 的設計圖成品也算進去；（B）家用機娘設成看家時，事件能問得到。
- 規格出處：dev/work/IMP-43.md 問題 2 與總指揮審定；dev/work/DOC-EV9.md 第 4 節 Q2；TRADE 2 節；ITEMS 3.3、3.5 節；DOWNTIME 7.8、7.10 節。
- 決定：dev/adr/0068。不變式 2668～2671（dev/invariants.md「M7-small-13」）。
- 可以改的路徑：engine/src/features/trade/、engine/src/features/home/（peopleInstall.ts 與註解）、engine/data/schemas/params/、engine/tests/features/M7-small-13.test.ts、docs/systems/（只用 Edit 改需要的幾句）、dev/。
- 不可以做的事：不碰 ui/src/stores/engine.ts、tools/import/、docs/content/；不 commit、不 stash；只用 Write／Edit 改檔。

## A. 商品池算進成品

### 做了什麼

- `engine/src/features/trade/model.ts`
  - `candidatesOf`：商品池 = 物品（照舊）+ 有 `stock` 的設計圖成品（`productItem`，標價 `productPrice`；沒有 `stock` 定不了價，不進池），照 id 排好。成品的篩選：`grade <= grade_max`，類別比對 `catalog`。
  - 新增 `productPoolCategory`（已從 trade 匯出）：武器 `weapon`、護甲 `armor`、基礎護甲 0 的服裝 `clothing`（`blueprintIsClothing`）、義體 `mech`。只用在比對；成品本身（`productItem`）的 `category`、`tags` 不變。比對時成品只帶 `product` 這個標籤。
  - `stockRange`：成品的件數，武器與護甲照 `stock_by_category`（預設 1），義體成品 1 個（不然 `category: part` 會照零件算 2～5 個）。
  - 註解（檔頭、partItem）補一句。
- 不改：`shopView`、`checkout`、`quote`（它們本來就用 `itemOf` 與 `isProductId`，池子裡的成品照 `fixed_products` 的成品買）；`shop.fixed_products` 照舊（不管 `catalog` 與等級，撞到池子裡的同一件不重複）；商店資料（`tools/import/world_trade.py`）不碰。

### 規格怎麼讀（暫定，已補進 TRADE 2 節「成品進商品池」）

| 項目 | 讀法 |
|---|---|
| 類別 | 武器 `weapon`、護甲 `armor`、護甲 0 的服裝 `clothing`、義體 `mech`。槍店 `catalog` 寫了 `part` 也不會列義體；義體只有 `mech` 的店（義體店、冷庫）賣 |
| 等級 | `grade_max`，和物品一樣 |
| 合法性 | 不另外篩（物品的商品池也沒有）；「正規的店只賣到許可」由 `grade_max`（III 級以內）擋；黑市的信譽可見度（`blackVisible`）本來就在貨架與結帳那一層看 `grade`、`legal` |
| 牌子 | 不分。商店資料沒有牌子欄；原廠直營「只賣自家的」暫時讀成什麼牌子都賣（見下面問題 1） |
| 件數 | 武器、護甲照類別規則；義體成品 1 個 |

### 量測：總包 50 間店各列出幾件成品

資料：`tools/import/out/all.pack.json`（2026-12-06 02:54 的版本，IMP-44／45 還在改，數字會跟著變）。腳本：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/measure-shops.ts`（用 `node …/scratchpad/run-verify.mjs measure-shops` 跑；總包 + 規則包開一局，`candidatesOf`、`stockOf`、`shopView`）。

欄位：「池內成品」= 商品池裡的成品數（武／甲／體）；「今天」= 起始日（第 3 天以外的預設日）這間店今天的清單裡的成品件數；「14 天平均」= 連續 14 天每天清單裡成品件數的平均；「看得到」= `shopView` 的貨架上的成品數（黑市要信譽，看不到的被濾掉）。

| 店 | 種類 | 池內成品（武／甲／體） | 今天 | 14 天平均 | 看得到 |
|---|---|---|---|---|---|
| s_hive_west_f3 | cyber_shop | 0／0／122 | 8 | 8.1 | 8 |
| s_hive_east_f7 | black_market | 82／0／0 | 6 | 5.8 | 1 |
| s_kabuki42_upper_f6 | apparel_shop_cash | 0／55／0 | 2 | 1.2 | 2 |
| s_kabuki42_knife_alley_f6 | cyber_shop | 0／0／122 | 7 | 8.4 | 7 |
| s_kabuki42_knife_alley_f7 | cyber_shop | 0／0／122 | 6 | 8.1 | 6 |
| s_kabuki42_knife_alley_f8 | cyber_shop | 0／0／122 | 6 | 8.0 | 6 |
| s_kabuki42_knife_alley_f9 | cyber_shop | 0／0／122 | 8 | 7.4 | 8 |
| s_kabuki42_knife_alley_f10 | cyber_shop | 0／0／122 | 7 | 7.9 | 7 |
| s_sakuramachi_theater_f3 | apparel_shop | 0／55／0 | 1 | 0.9 | 1 |
| s_sakuramachi_denki_f1 | maker_direct | 59／80／0 | 2 | 3.1 | 2 |
| s_sakuramachi_denki_f6 | cyber_shop | 0／0／122 | 9 | 7.7 | 9 |
| s_crown_plaza_f6 | maker_direct | 59／80／0 | 3 | 2.1 | 3 |
| s_crown_plaza_f7 | maker_direct | 59／80／0 | 1 | 2.1 | 1 |
| s_crown_plaza_f8 | maker_direct | 59／80／0 | 2 | 2.1 | 2 |
| s_oldport_night_market_f1 | black_market | 82／0／0 | 9 | 5.9 | 7 |
| s_oldport_night_market_f4 | black_market | 82／0／0 | 6 | 6.5 | 5 |
| s_oldport_night_market_f6 | gun_shop | 59／25／0 | 6 | 6.9 | 6 |
| s_oldport_warehouse_f1 | cold_storage | 0／0／146 | 10 | 8.4 | 10 |
| s_glass_shore_club_street_f4 | apparel_shop | 0／55／0 | 0 | 1.6 | 0 |
| s_under_drain_hall_f1 | black_market | 82／0／0 | 6 | 5.7 | 6 |
| s_under_bookstreet_f2 | black_market | 82／0／0 | 8 | 5.6 | 7 |

其餘 30 間（超商 5、市場攤販 10、扭蛋 3、電器街 6、帶子街 1、藥局 1、同人攤 2、月台市集 1、……）池內成品 0，清單與以前一樣。

- 今天有列出成品的店：20／50；今天成品合計 113 件。
- 依種類（店數；每間池內成品；每間 14 天平均列出）：義體店 7；122；8.0。冷庫 1；146；8.4。黑市 5；82；5.9。槍店 1；84（武 59、甲 25）；6.9。原廠直營 4；139（武 59、甲 80）；2.4。服飾店（含現金）3；55（都是服裝）；1.2。
- 義體店本來池子是空的（義體成品只能靠 `fixed_products`），現在 7 間每天各列 6～9 件；冷庫 10 件。

### 觀察

- 義體店與冷庫、黑市的清單幾乎全是成品；原廠直營與服飾店池子裡有 283 件物品（服裝等）和 55～139 張成品混在一起抽（每天抽 6～10 種），所以每天只列 1～3 件成品，而且沒有牌子限制（見問題 1）。
- 黑市（IV 級以內）：池內 82 張武器；`blackVisible` 在信譽低時只看得到 III 級以內，所以「看得到」比「今天」少（例：`s_hive_east_f7` 6 件裡只看得到 1 件）。

## B. 看家

### 選的做法：條件 `home_staff`，不立旗標

兩條路比較（細節見 ADR 0068 第二節）：旗標要在雇、辭、被駭、換同人韌體、帳單沒付成、搬家、拆充電座這幾處都接線，漏一處就和狀態不一致；條件現算，讀的是闖空門先過關那個判斷（`activeJobs` 的 `ok`），不會脫鉤。選條件。

- `home_staff { job?, effect? }`（`engine/src/features/home/peopleInstall.ts`）：主屋有一個家務現在作用中（`activeJobs` 裡 `ok` 的）。`job` 是 `staff_job` 的 id，`effect` 是 `comfort`／`watch`／`fed`／`guard`／`shop`／`chores`，至少寫一個。家用機娘看家是 `{ effect: watch }`。被駭的機娘、沒有充電座都不算。說明句「家裡要有家用機娘在看家」。
- 參數表：`engine/data/schemas/params/condition/home_staff.json`，登記在 `params/index.ts`。
- 檔頭註解（peopleInstall.ts、home/index.ts）補一條。

### 要請總指揮改 EVENTS_CITY 那一行（這張單不改 docs/content/）

`docs/content/EVENTS_CITY.md` 第 2479 行（`hm_door_assassin` 的選項）：

- 原：`家用機娘在看家（`need: flag { key: home:droid_watch }`）：機娘先擋，戰鬥從對方的第二回合開始（旗標 `home:droid_watch` 是家用機娘設成看家的狀態；旗標名暫定，同 `home:droid_subscribed` 的寫法）。`
- 改：`家用機娘在看家（`need: home_staff { effect: watch }`）：機娘先擋，戰鬥從對方的第二回合開始（`home_staff { effect: watch }` 是家用機娘設成看家，而且沒被駭、有充電座；和闖空門先過關讀同一份）。`

同步：`dev/work/DOC-EV9.md` 第 25、42、71、94 行與 `dev/review/改寫總表.md` 第 249 行寫的「旗標 `home:droid_*`」。轉換器那邊（IMP 系列）若把 `hm_door_assassin` 的 `need` 轉成 `flag`，也要改成 `home_staff`。

## 改了哪些檔

- engine/src/features/trade/model.ts、engine/src/features/trade/index.ts（匯出 `productPoolCategory`）
- engine/src/features/home/peopleInstall.ts、engine/src/features/home/index.ts（註解）
- engine/data/schemas/params/condition/home_staff.json（新）、engine/data/schemas/params/index.ts
- engine/tests/features/M7-small-13.test.ts（新，13 條）
- docs/systems/TRADE.md（2 節新增一條）、docs/systems/DATA.md（條件表）、docs/systems/EVENTS.md（條件表）、docs/systems/DOWNTIME.md（7.10 一句）、docs/gear/ITEMS.md（3.5 一句）
- dev/invariants.md（2668～2671）、dev/adr/0068、dev/work/M7-small-13.md（本檔）

## 驗收

- 新測試 `engine/tests/features/M7-small-13.test.ts`：
  - 2668：有 `stock` 的設計圖進合條件的店，價格等於 `productPrice`（480、180），報價第一步等於 `productPrice`；不合條件的店（食物店、服飾店）不列、等級超過 `grade_max` 不列、沒有 `stock` 的哪一間都不列；沒有設計圖的內容池子只有物品；池子裡的成品直接買得到。
  - 2669：槍店 `catalog` 有 `part` 也不列義體；義體只進 `mech` 的店並受 `grade_max` 限制；服裝只進服飾店；件數（武器照規則、義體 1 個）；`fixed_products` 照舊。
  - 2670：看家的反面（沒雇、雇了沒設看家、沒有充電座）與正面（設成看家、職位對不上、辭掉）；被駭不算、換同人韌體又算、拆充電座不算；沒有家不成立。
  - 2671：格式與參數表。
- 結果見下面「完成時回報」。

## 完成時回報

- 測試：`M7-small-13` 13 條全過；相關的 trade／craft／home／data 測試 27 檔 1141 條，只有 M4-craft「一次買兩把」一條紅（成品件數一度不照 `stock_by_category`，已修正：武器與護甲照類別規則），修正後全綠。
- `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題；`npm run check-pack -- ../tools/import/out/all.pack.json` 0 錯（706 警告，不是這張單的；IMP-44／45 進行中）。
- invariants-doc、schemas、layers 通過（見回報）。

## 要總指揮決定的問題

1. **原廠直營「只賣自家的」沒有做。** 背景：TRADE 2 的表寫原廠直營賣「自家的 I～III 成品」，但商店資料沒有牌子欄（`maker_direct` 的 4 間店只有名稱「織女原廠店」「企業大廳（一）」，`backer` 沒填），引擎的商品池也沒有牌子的篩選；現在 4 間原廠直營什麼牌子的成品都賣。選項：(a) 先不管（暫定，已寫進 TRADE 2）；(b) `shop` 補一個 `brand` 欄、`candidatesOf` 對有 `brand` 的店只收設計圖 `brand` 相同的成品（引擎小改、資料要寫 4 間店的牌子，交 IMP）。建議 (b)，等 IMP-44／45 做完再開。
2. **合法性沒有另外篩。** 背景：TRADE 2 寫「正規的店只賣到許可」，引擎的物品池也沒有這個篩選（靠 `grade_max` ≤ III）；成品的 `legal` 是設計圖與零件裡最嚴的，所以一張 III 級以內、但裝了違禁零件的成品（stock 規則生成時不會挑，但玩家組出來、或之後換 stock 可能有）會出現在正規店。選項：(a) 維持（暫定）；(b) 非黑市的店不收 `legal: banned` 的成品與物品（引擎小改，連物品一起）。建議 (a)，等有實例再說。
3. **池子變大後，原廠直營與服飾店每天只列 1～3 件成品**（283 件物品與 55～139 張成品混在一起，每天抽 6～10 種）。想讓槍店、義體店、原廠直營成品多一點，可以用 `trade_rule.list_size` 或 `stock_by_tag.product`（`tags` 有 `product`），資料可調、這張單不動；平衡時看。
4. **`home:droid_subscribed` 也沒有人立**（EVENTS_CITY 2653 行 `requires`、DOC-EV1）。「付著原廠韌體的訂閱」沒有狀態可讀（`StaffRow.firmware` 只有 `doujin`）。選項：`home_staff` 補 `firmware: 'factory' | 'doujin'` 欄位（引擎小改）。建議開下一張小單，不併進這張。

## 總指揮審定（2026-12-06）

- 收下。商品池算進了有 stock 的設計圖成品；看家改用條件 `home_staff`（ADR 0068）。EVENTS_CITY 第 2479 行已由總指揮改成 `need: home_staff { effect: watch }`，轉換器照常讀，rejected 仍為 0。
- Q1 原廠直營只賣自家：開 M7-small-14，給 shop 補 `brand`。
- Q2：維持現狀。
- Q3：留給平衡。
- Q4：`home:droid_subscribed` 沒有人立旗標，併入 M7-small-14，給 `home_staff` 補 `firmware`（原廠訂閱）。
