# ADR 0068：商品池算進設計圖成品、成品用自己的類別比對 catalog、看家用條件 home_staff 不用旗標

- 工單：dev/work/M7-small-13.md（dev/work/IMP-43.md 問題 2 與總指揮審定；dev/work/DOC-EV9.md Q2）
- 日期：2026-12-06
- 不變式：2668～2671（dev/invariants.md「M7-small-13」）
- 改掉的：`trade/model.ts` 的 `candidatesOf`（只看 `item`）、`stockRange`（成品照類別算件數）；DOWNTIME 7.8、7.10 節沒有「看家」條件的缺口

## 背景

1. 總包 325 張設計圖都有 `stock`（IMP-43），`productItem` 對每張都定得了價；但商店的商品池只看 `item`，成品只能靠 `shop.fixed_products` 上架，50 間店都沒寫。商店目錄列出的成品是 0 件。
2. EVENTS_CITY 的 `hm_door_assassin` 有個選項要 `flag home:droid_watch`，引擎沒有任何地方立它，選項永遠灰掉。

## 決定

### 一、商品池算進成品

`candidatesOf` 回「物品（照舊）加有 `stock` 的設計圖做出的成品」，一起照 id 排好。成品用 `productItem`（標價 `productPrice`，沒有 `stock` 定不了價就不進池），篩選：等級不超過 `grade_max`，類別比對 `catalog`。

篩選的讀法（TRADE 沒有逐條寫，用最小的讀法，TRADE 2 節補上「成品進商品池」一條，標暫定）：

| 項目 | 讀法 | 為什麼 |
|---|---|---|
| 類別 | 用 `productPoolCategory`：武器 `weapon`、護甲 `armor`、基礎護甲 0 的服裝 `clothing`、義體 `mech` | TRADE 2 的表：槍店賣武器與護甲、義體店與冷庫賣義體（`mech`）、服飾店賣服裝。成品本身的 `category`（義體是 `part`）若直接比，槍店與黑市的 `part` 會把義體也列進來 |
| 標籤 | 比對時成品只帶 `product` | 設計圖的種類 `armor` 若當標籤，服裝會被槍店的 `armor` 吃進去 |
| 等級 | `grade_max`，和物品一樣 | |
| 合法性 | 不另外篩 | 物品的商品池也沒有；TRADE 2「正規的店只賣到許可」由 `grade_max`（III 級以內）擋；黑市的信譽可見度（`blackVisible`）本來就看 `grade` 與 `legal`，貨架與結帳都照舊走它 |
| 牌子 | 不分 | 商店資料沒有牌子欄；原廠直營「只賣自家的」暫時讀成什麼牌子都賣（TRADE 2 註明） |
| 件數 | 武器與護甲照 `stock_by_category`（預設裝備每件 1 個）；義體成品 1 個（`stockRange`：`tags` 有 `product` 的） | TRADE 2「裝備每件 1 個」；義體成品的 `category` 是 `part`，不處理會照零件算 2～5 個 |

`shop.fixed_products` 照舊：不管 `catalog` 與等級，固定放在貨架上；和商品池撞到同一件時不重複。

不改商店資料（`tools/import` 的 `world_trade.py`）：引擎這邊吸收。池子變大之後，每間店每天抽 `list_size`（6～10）種，成品與物品在同一個池子裡抽。量測見工單。

### 二、看家：選條件，不立旗標

兩條路：

- **旗標**：引擎在家用機娘設成看家時立 `home:droid_watch`、改掉時清掉。要接的寫入點：雇（`hireDraft`，`mode: 'alt'`）、辭（`fireDraft`）、被駭（每週一）、換同人韌體（`reflash`）、帳單沒付成不再來（`bill.settled`）、搬家（`ops.ts` 搬 `staff`）、店長與其他職位的替換、充電座被拆，這些都會改變「現在有沒有看家」。漏接一條旗標就和狀態不一致。
- **條件**：`home_staff { job?, effect? }`，現算，讀 `activeJobs`（闖空門先過關的 `hasJobEffect` 讀的同一份）。不用維護，不會脫鉤。只在 `peopleInstall.ts` 登記一個條件，加參數表一個檔。

選條件。家用機娘看家寫成 `home_staff { effect: watch }`：被駭（`ok: false`）、沒有充電座都不算，和闖空門被不被擋是同一個判斷，事件「機娘先擋」的描述和引擎行為一致。

條件的欄位：`job`（職位 id）、`effect`（六種效果之一），至少寫一個，兩個都寫要同一個家務都對上。只看家（主屋）。說明句：「家裡要有家用機娘在看家」。

### 三、EVENTS_CITY 那一行怎麼改（交給總指揮；這張單不改 docs/content/）

`hm_door_assassin` 的選項：

- 原：`need: flag { key: home:droid_watch }`（EVENTS_CITY.md 第 2479 行，附「旗標 `home:droid_watch` 是家用機娘設成看家的狀態；旗標名暫定，同 `home:droid_subscribed` 的寫法」）
- 改：`need: home_staff { effect: watch }`；括號改成「`home_staff { effect: watch }`：家用機娘設成看家，而且沒被駭、有充電座（和闖空門先過關讀同一份）」。

DOC-EV9 Q2 與改寫總表 249 行的「旗標 `home:droid_*`」同步改。順帶一提：`home:droid_subscribed`（EVENTS_CITY 2653 行、DOC-EV1）同樣沒有人立；「付著原廠韌體訂閱」沒有狀態可以讀（`StaffRow` 的 `firmware` 只有 `doujin`），要不要一樣補 `home_staff` 的欄位（例如 `firmware: 'factory'`）留給總指揮決定，這張單不做。

## 後果

- 商店目錄列得出武器、護甲、義體成品（20／50 間店今天有成品；量測見工單）。
- 池子裡的成品照一般流程買，不用 `fixed_products`；`shopView` 與 `checkout` 本來就用 `itemOf`／`isProductId`，沒有改。
- 新的條件要在 `engine/data/schemas/params/condition/home_staff.json` 登記（已加）；DATA 1.3、EVENTS 的條件表各補一句。
- 舊存檔：不用管（project.md「舊存檔」）；商店清單本來就每天重算，不存。
