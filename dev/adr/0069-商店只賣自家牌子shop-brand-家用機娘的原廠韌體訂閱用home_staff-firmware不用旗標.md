# ADR 0069：商店只賣自家牌子（shop.brand）、家用機娘的原廠韌體訂閱用 home_staff 的 firmware 不用旗標

- 工單：dev/work/M7-small-14.md（M7-small-13 的問題 1、4 與總指揮審定）
- 日期：2026-12-06
- 不變式：2672～2675（dev/invariants.md「M7-small-14」）
- 改掉的：`trade/model.ts` 的 `ShopEntry`、`shopProblems`、`candidatesOf`（多一個牌子參數）；`home/peopleInstall.ts` 的 `home_staff`；`tools/import/world_trade.py`

## 背景

1. TRADE 2 的表寫原廠直營賣「自家的 I～III 成品」，M7-small-13 把成品算進商品池之後，4 間原廠直營什麼牌子的成品都賣（`shop` 沒有牌子欄、商品池沒有牌子篩選）。
2. EVENTS_CITY 的 `hm_res_droid` 要 `flag home:droid_subscribed`（「家裡有家用機娘，付著原廠韌體的訂閱」），引擎沒有任何地方立它，事件永遠不會發生。`StaffRow.firmware` 只有 `'doujin'`（換成同人韌體），沒有「原廠訂閱」的狀態。

## 決定

### 一、`shop.brand`

- `shop` 多一個選填欄位 `brand`：牌子的 id，或牌子 id 的陣列。沒寫不分牌子（舊行為）。
- `candidatesOf(k, type, brand?)` 多一個選填的第三個參數（店的 `brand`）；`stockOf` 與 `dealCandidates`（AI 的當日優惠候選）都傳店的 `brand`。為什麼是參數、不是改成收店：商品池本來就是「這種店」的函式（`type`），別的呼叫處（測試、量測腳本）只有種類；牌子是這間店自己的。
- **成品**比設計圖的 `brand`。成品的牌子就是設計圖的牌子，不看選配零件的牌子（`productOf().brands` 是設計圖加所有零件的牌子的集合，「自家的」不該因為裝了別家的零件就算別家）。
- **物品**比物品自己的 `brand` 欄。**物品現在沒有牌子欄**（`ItemEntry` 與 `item.json` 都沒有；總包的物品只有轉換器自己留的 `brand_doc`，不是引擎的欄位），讀法選最小的一種：**沒有牌子的物品不收**。理由：「只賣自家的」要有牌子可比才算自家的；收進來就是原廠直營還賣一堆不知道誰家的衣服與飾品，違背欄位的目的。後果是寫了 `brand` 的店只列成品（量測：4 間原廠直營的池子，成品 19～39 件、物品 0 件）。以後物品有了牌子欄，這一行不用改。
- `fixed`、`fixed_products` 照舊不管牌子（資料明寫放什麼就放什麼）；`catalog`、`grade_max` 照舊。
- 不檢查牌子 id 查不查得到：沒有「牌子」這個內容種類（設計圖與零件的 `brand` 也是自由的文字），店的 `brand` 對不上任何貨時店是空的。

### 二、資料：4 間原廠直營的 `brand`

轉換器 `tools/import/world_trade.py` 讀 `tools/import/dict/shop_places.json` 的 `brands`（逐間寫牌子與依據），轉出 `brand`；`maker_direct` 沒有牌子的會在 unresolved 列一條 `brand-missing`。

| 店 | brand | 依據 |
|---|---|---|
| `s_sakuramachi_denki_f1` 織女原廠店 | `orihime` | 設施名寫了織女；SITES、DISTRICTS、FACTIONS 都說「織女的原廠店」。**設計書有寫** |
| `s_crown_plaza_f6／f7／f8` 企業大廳（一）（二）（三） | `['hizakura', 'starbelle', 'kaleido']` | 設計書沒寫是哪一家，名字也對不到牌子。**暫定**：SITES 中央廣場的設施列提到的企業只有三家：星旗領事樓、萬華鏡球體的基座、緋櫻塔的正門，三間大廳一律賣這三家的貨（不硬分一間一家：設計書沒有一對一的對應）。轉換器在 unresolved 標 `brand-provisional` |

### 三、`home_staff` 補 `firmware`

- 條件加參數 `firmware: 'maker' | 'doujin'`（`job`、`effect`、`firmware` 至少寫一個；舊寫法照舊）。
- **引擎沒有「原廠訂閱」的狀態**。DOWNTIME 7.8：家用機娘「向織女買，另付韌體訂閱」，工錢 180 就是那筆 3% 的訂閱（帳單第 7 項；沒付成就辭了）；7.10：換同人韌體（`reflash`）花一次錢、清掉被駭、以後不再被駭、不能再換。所以用最小的讀法，不加狀態：**花錢雇的、`staff_job.hackable` 的職位（家用機娘）在職、而且沒換成同人韌體，就是付著原廠訂閱**（`firmware: maker`）；換過的是 `firmware: doujin`。
- 不看被駭（被駭了訂閱照付，`hm_res_droid` 的場景「韌體更新後怪怪的」正好包含這種機娘）、不看充電座（訂閱不看家具）。
- 契約人做的家務不付工錢、沒有訂閱，不算。女僕、廚師這類沒有 `hackable` 的職位沒有韌體，不算。
- 寫了 `firmware` 時，`job`、`effect` 看的是**那一個機娘**（`effect` 是它現在的模式：設成看家是 `watch`、預設是 `comfort`），不是 `activeJobs` 的合計——所以「付著原廠訂閱而且設成看家」是 `{ firmware: maker, effect: watch }`。
- **不立旗標 `home:droid_subscribed`**：同 ADR 0068 的理由（雇、辭、換韌體、搬家、帳單沒付成都會改這件事，旗標要接很多處；條件現算不會脫鉤）。
- EVENTS_CITY 的 `hm_res_droid`：`requires: home_staff { firmware: maker }`（本單改，docs/content 唯一動的一行）。

## 後果

- 4 間原廠直營的清單全是同牌子的成品，沒有物品；每天列的種類比 M7-small-13 多（池子從 422 件縮到 19～39 件，抽 6～10 種）。
- 沒寫 `brand` 的 46 間店池子與清單不變（量測：池子有變的 0 間）。
- `hm_res_droid` 從「永遠不發生」變成雇了家用機娘就可能發生。
- 舊存檔：不用管（商店清單每天重算，不存；條件現算）。

| # | 不變式 | 工單 |
|---|---|---|
| 2672～2675 | 見 dev/invariants.md「M7-small-14」 | M7-small-14 |
