# ADR 0072：成品服裝穿得上（物品的 `covers`，穿著格記物品 id，當成護甲 0 的設計圖）；開局住哪、站在哪由 home 在建角提交時照出身的 `residence` 決定

- 工單：dev/work/M7-small-16.md（dev/work/UI-formal-load.md 問題 2、3 與總指揮審定）
- 日期：2026-12-06
- 不變式：2685～2689（dev/invariants.md「M7-small-16」）
- 改掉的：核心 `core/content/legal.ts`（`CLOTHING_WEAR_SLOTS`、`clothingWearProblems`）、`core/content/kinds.ts`（`ItemEntry` 三欄與驗證）；`features/gear` 的 `model.ts`、`equip.ts`、`changes.ts`、`take.ts`、`wardrobe.ts`、`creation.ts`、`index.ts`；`features/home/start.ts`（新）、`home/index.ts`；`data/schemas/item.json`、`origin.json`；`tools/import/items.py`、`legacy_copy.py`；`ui/src/data/formal.ts`、`ui/src/stores/engine.ts`

## 背景

1. **服裝穿不上。** 正式世界的出身白給（`kit_free`）給的是 ITEMS 7.1 節的成品服裝（物品 `wear_*`，`category: clothing`，正式包 214 件）。gear 的 `equip` 只收兩種：組出來的成品（背包那一疊帶 uid，設計圖是護甲或武器）與飾品（物品，`category: accessory`）。服裝物品沒有同 id 的設計圖，一律擋「這一件不能穿戴。」。EQUIPMENT 第 2 節本來就說鞋、內衣、內褲是「現成的單件物品」，ITEMS 7.1 節也把上身、下身、外套的成品寫成單件；ADR 0066 已經用 `category: clothing` 認服裝（合法性一律 `free`）。
2. **開局的位置在介面。** 介面的 `formalStartFeature` 在正式世界自己把人放到蜂巢四號塔，七個出身都從蜂巢開場；CHARACTER 第 2 節說每個出身從自己的住處開場。住哪、站在哪是規則，該在引擎；而且引擎的測試、check-pack 與以後的命令列開局都沒有介面那一段。

## 選項

### 服裝

| | 做法 | 好 | 壞 |
|---|---|---|---|
| A | 物品多 `covers`、`exposure`、`long`（`style` 沿用飾品的寫法）；gear 把寫了 `covers` 的服裝物品讀成一張「護甲 0、沒有槽」的設計圖，穿著格記**物品 id** | 讀穿著格的地方（外觀、風格、曝露度、護甲、重量、被動、`has_outfit`、`gear_take`、衣櫃的上鎖）都經 `wornStack`／`blueprintOf`／`productOfStack`，改這三個就全部接上；kit_free、商店、撿到的都是物品，不用多一步 | 穿著格裡有兩種值（uid 與物品 id）；同一件物品同時只能穿一件 |
| B | 轉換器替每件服裝生一張設計圖，建角與商店把它組成成品（uid） | 穿著格只有 uid 一種 | 214 張重複的設計圖；建角的發放、商店、撿到、事件給的都要另外「組」一次；建角的發放是 creation 的同一段（M7-small-15 正在改） |
| C | 服裝當飾品（擴充飾品格） | 不動穿著格 | 違反 EQUIPMENT 第 2 節（上身、下身、外套是穿著格）；外層蓋內層與真空都讀穿著格 |

### 開局

| | 做法 | 好 | 壞 |
|---|---|---|---|
| A | 出身多一欄 `residence`；home 在掛點 `report.before` 對建角提交那一份報告（`creation.commit`）回答：換家、用 world 的效果 `move` 放人 | L6 之間只透過掛點與效果登錄表；換家與放人在同一份報告裡，`report.after`（任務自動開始、名冊）看得到；不碰 creation | 「位置」的判斷（已經放過人沒有）要看草稿裡的變更 |
| B | creation 的 `buildCreationReport` 直接寫家與位置 | 一處就看得到 | creation 要 import home 與 world（L6 互相 import，違反分層）；M7-small-15 正在改同一段 |
| C | 留在介面，照出身放 | 改得最少 | 規則留在介面；引擎、測試、check-pack 都沒有 |
| D | `game.new` 就放 | 現成的掛點 | `game.new` 在建角之前，還不知道出身 |

## 決定

選服裝 A、開局 A。

### 一、服裝物品怎麼穿

- 核心（`legal.ts`）：`CLOTHING_WEAR_SLOTS`＝穿著 10 格扣掉護甲格；`clothingWearProblems` 驗 `covers`（這幾格裡的、至少一格、不重複）、`exposure`（0～3 的整數）、`long`（布林），三欄只有 `category: clothing` 能寫。`ItemEntry` 多這三欄。欄位表 `item.json` 多 `covers`／`exposure`／`long`（`onlyWhen category clothing`）與 `style { tag, value }`。
- gear：`clothingBlueprint` 把寫了 `covers` 的服裝物品讀成 `{ kind: armor, armor: 0, require: [], optional: [], weight_class: light, covers, style?, exposure?, long? }`（重量照物品的 `weight`），快取在 WeakMap；`wornStack` 找不到 uid 時找「這個 id、沒有 uid、件數 > 0」的那一疊；`blueprintOf`、`productOfStack` 照它讀。`equip` 收物品 id，寫進 `covers` 的每一格；`unequip`、`gear.slot` 的驗證、`gear_take`、衣櫃的上鎖照同一條路。
- 襪（7.1 節「襪」）不寫 `covers`，標籤寫 `acc:leg`，走飾品那一條路戴在腿格（EQUIPMENT 第 3 節）。
- 沒寫 `covers`、也不是戴在飾品格的服裝：載入警告（不擋）；要穿時擋「（名字）的資料沒寫穿在哪一格，還不能穿。」。
- 護甲 0：服裝擋不了子彈。7.1 節「小屬性」裡少數寫了「護甲 +1」的件（女僕服等），這一張單不讀（見「後果」）。

### 二、開局的住處與位置

- 出身多一個選填欄位 `residence`（住處的 id；核心的 `OriginEntry` 不收，home 用交集型別讀，和 creation 讀 `fixer` 同一個做法）。`ready` 查它是文字、查得到，不然擋載入。
- `game.new` 照舊：標了 `start` 的住處當家（沒有建角的開局也有家）。
- 建角提交那一份報告的 `report.before`：
  - 住處＝出身的 `residence`，沒寫用 `start` 的那一處。
  - **家**：報告裡沒有別人寫家、家還是 `game.new` 給的那一份（或沒有家）、而且不是這一處 → 換成只有這一處、是家、押金 0。家被別的功能改過的不動。
  - **位置**：人還沒站在任何街區（`location.block` 空的）、報告裡也沒有別人放的位置（`location`、`map.at`）、裝了 world（有效果 `move`）→ `move` 到家的街區（換了家是這一處，沒換是現在的家）；住處寫了 `facility` 就站在設施上，沒寫站在第一個入口。`move` 失敗丟錯（開局放不下人是資料錯，不吞）。已經站在某處的開局（示意世界在 `game.new` 放人）不動。
- 介面拿掉 `formalStartFeature`；示意世界的 `demoStartFeature` 照舊（它在 `game.new` 放人，所以 home 不動位置）。

### 三、資料

- 轉換器 `items.py`：7.1 節的小節決定 `covers`（頭部、面部、上身、下身、連身＝上身＋下身、外套、手、鞋、內衣、內褲），襪加標籤 `acc:leg`；「風格」欄的第一個標籤＋「小屬性」裡 `風格 ±N` 的合計是 `style`；「曝露度」是單一數字 0～3 才寫 `exposure`；外套的曝露度寫「扣上：全身」的是 `long: true`。兩個以上的風格、透明外套記 engine-gap（不猜）。
- 出身的 `residence` 寫在 CHARACTER 2.3 節的表（新），`legacy_copy.py` 讀它補進總包的出身。**不寫回 `engine/data/rules/origins.json`**：核心包沒有住處，寫進去核心包會因查不到住處擋載入；`test_imp39` 的「和 engine/data 一模一樣」因此多排除 `residence`（和 `kit_free`、`suggested` 同一個理由）。
- 七個出身的值：蜂巢、企業 `rs_hive_tower4`（設計書寫明）；其餘五個是「出身所在區唯一的住處」的最小讀法，標暫定（理由在 CHARACTER 2.3 節與工單）。

## 後果

- 正式世界七個出身開局都有家與位置，白給與建議組合裡能穿的每一件都穿得上（工單的試跑：0 件擋下）。
- 穿著格裡有兩種值：成品的 uid 與服裝的物品 id。讀穿著格的程式都經 gear 的三個讀函式；**直接用核心 `blueprintOf` 讀穿著格的別的功能看不到服裝**（目前沒有）。
- 已知的不足（寫在工單的「後續」）：多風格只取第一個；透明外套照一般短外套；襪的「看得到腿時曝露度 +1」沒做；7.1 節小屬性的護甲、藏匿量、社交與媒體加成、重量 −1 都沒讀；衣櫃的套裝（`pickCandidates`、`addItems`）不認服裝物品；賣掉穿著的服裝再買回同一件，格子會「自己穿回去」（格子記的是 id）；家沒有寫設施的住處，人站在街區的入口。
- 歡場的暫定住處（下城的臨街公寓，二級、週租 550）比設計書的「隔間」大也貴；車族沒有「能住的車」，先住舊港的貨櫃屋。之後補住處資料再換表上的 id，引擎不用改。
