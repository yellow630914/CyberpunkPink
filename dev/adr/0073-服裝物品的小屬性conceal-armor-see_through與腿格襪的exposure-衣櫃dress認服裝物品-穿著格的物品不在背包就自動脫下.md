# ADR 0073：服裝物品的小屬性（`conceal`、`armor`、`see_through`、襪的 `exposure`）；衣櫃（`dress`）認服裝物品；穿著格裡不在背包的服裝與飾品自動脫下

- 工單：dev/work/M7-small-18.md（dev/work/M7-small-16.md 後續 4～7 與總指揮審定的 Q4）
- 日期：2026-12-06
- 不變式：2692～2696（dev/invariants.md「M7-small-18」）
- 改掉的：`features/gear` 的 `model.ts`（`clothingBlueprint`）、`look.ts`、`wardrobe.ts`、`dress.ts`、`index.ts`、`stale.ts`（新）；`data/schemas/item.json`；`tools/import/items.py`。**沒有改核心**（`core/` 一個字都沒動）。

## 背景

ADR 0072 讓成品服裝穿得上，護甲 0、沒有藏匿量，並把 ITEMS 7.1 節「小屬性」欄的其餘數字、衣櫃的套裝、賣掉再買回來的問題記成後續。總指揮（2026-12-06）要先做外套的藏匿量，其餘列進近似。

## 決定

### 一、小屬性寫在物品上，讀進「服裝設計圖」

物品多三個選填欄位，`clothingBlueprint`（0072 的「護甲 0、沒有槽的設計圖」）把它們帶過去，已經讀設計圖的地方就都接上，不另寫一份：

| 欄位 | 誰能寫 | 意思 | 讀的地方 |
|---|---|---|---|
| `conceal` | 服裝、飾品 | 藏匿量（0 以上的整數）。外套 3／5，寬袖、長袍、裙撐 2～3 | `concealment`（`numbers.ts`）：身上每一件設計圖的 `conceal` 取最大的，外套格的那一件敞開時減半。飾品的 `conceal` 照舊加在總量上。**這個欄位飾品本來就在讀，只是欄位表與驗證沒有它** |
| `armor` | 服裝 | 護甲（0 以上的整數），「護甲 +1」的少數件寫 1 | `pieceArmor` 的 `bp.armor`：全身取身上最高的一件，不疊（COMBAT_SYSTEM 第 4 節） |
| `see_through` | 服裝（外套） | 透明外套 | `look.ts` 的 `layersOf`：不收它當外套 |

- **服裝的 `conceal` 當設計圖的 `conceal`，不當 `conceal_add`。** 「藏匿量 +2」（裝甲制服的內藏槽，疊加）是設計圖（3.3 節）的寫法，7.1 節成品服裝寫的都是「藏匿量 N」（取最大）；兩種不混。
- **`armor` 不叫 `armor_bonus`**：服裝本來就是「護甲設計圖」，同名同義，讀的地方不用改。`armor` 與 `weight_class: 'light'` 並存不影響別的：重甲的互斥、快取格加成都看設計圖的 `weight_class` 與 `quick`，服裝沒有。
- **驗證放在 gear 的 `ready`，不碰核心。** 核心 `legal.ts` 的 `clothingWearProblems` 只管 `covers`、`exposure`、`long`（ADR 0072）；新欄位的格式、「只有服裝（`conceal` 加飾品）能寫」由 `features/gear` 載入時查（和 `style` 同一個做法），欄位表的三欄標 `x-cpp.lenient`。理由：這張單不動核心（`conceal` 對飾品本來就是 gear 在讀的）；以後要把它搬進核心的 `ItemEntry` 是另一件事。

### 二、透明外套與襪

- **透明外套**（ITEMS 7.1 節兩件）：「透明質地：扣上也不蓋住底下，藏匿量 0」。`see_through: true` 的外套在 `layersOf` 裡不當外套（`coat` 不收它）：外套扣上對曝露度（上身算 0、長外套全身最多 1）、被蓋住的格、風格看得到的那幾件都沒有作用；這種外套不寫 `conceal`，所以沒有藏匿量。它還是穿在外套格、看得到，風格與曝露度（資料寫的 `exposure`）照舊。轉換器：外套的「曝露度」欄寫「透明：不蓋」→ `see_through`；不再記 engine-gap。
- **襪的曝露度**：EQUIPMENT 第 3 節「腿格影響曝露度與風格」，ITEMS 7.1 節只有網襪寫了「曝露度 +1（只在看得到腿時算）」。腿格（`acc.leg`）上服裝物品的 `exposure`（`look.ts` 的 `legExposure`）加在下身那一側（夾在 `naked` 內），「看得到腿」讀成「沒有被扣上的長外套蓋住」（EQUIPMENT 第 5 節：長外套蓋住下身，腿與鞋還看得到；這裡取最小讀法：長外套才算蓋住腿）。一般的襪沒寫 `exposure`，不動曝露度。**近似**：褲子（下身曝露度 0）穿在網襪外面時，網襪還是 +1，因為資料沒有「這件下身蓋不蓋腿」；之後下身加欄位再改。

### 三、衣櫃（效果 `dress`）認服裝物品

0072 讓 `dress` 收納與換回（`dropLocks`）認服裝物品，這張補上另外三處：

- `dress.ts` 的 `itemListProblems`：`items`、`fallback_items` 收飾品、寫了 `covers` 的服裝物品、戴在飾品格的服裝（襪）；擋下的訊息改為「不是飾品，也不是穿得上的服裝」（仍含「不是飾品」，舊測試的子字串照過）。
- `wardrobe.ts` 的 `addItems`：借來的服裝物品的 uid 用 `lentUid(seq, n, 物品 id)`（`lent#流水號#序號#物品 id`）；`lentStack` 還原成 `{ id: 物品 id, qty: 1 }`、`blueprintOf` 找不到設計圖時走 `clothingBlueprint`，所以讀得到護甲、風格、曝露度、藏匿量，不用另外記。襪（`acc:leg`）走飾品那一條路（`wearsOnAccessorySlot`）。
- `wardrobe.ts` 的 `pickCandidates`：背包裡寫了 `covers` 的服裝物品也是候選（`slots` 是 `covers`、`acc: false`，穿著格記物品 id）；件數扣掉每個人穿著的（連身只算一件）與收納裡的（`plainFree`）；襪當飾品挑。
- `lentGive`：借來的東西真的進背包時（`after: keep`、不鎖），成品帶 `uid` 與零件，服裝物品只加一件（沒有 `data`）。

### 四、穿著格裡不在背包的服裝與飾品自動脫下

穿著格與飾品格記物品 id，賣掉（件數歸 0）後格子還記著，再買回來就「自己穿回去」。選項：

| | 做法 | 壞 |
|---|---|---|
| A | 賣的時候清（trade 或掛點 `item.block` 配合） | 要動 trade（L6 不互相 import），丟掉、被拿走、事件扣掉各是一條路，漏一條就漏 |
| B | 件數歸 0 的那一刻清（`report.before` 看草稿裡的 `item` 變更） | 要預演同一份報告所有 `item` 變更；`item` 變更的種類（數量、`data`、同一份裡賣了又買）不容易全算對 |
| **C** | **`report.after`：每份報告之後，gear 自己掃一遍穿著格與飾品格，已經不在背包的清掉（`stale.ts`）** | 賣的當下那份報告後面多一份 `gear.stale` 報告（句子「連帽T已經不在背包裡了，脫下來了。」）；同一份報告裡賣了又買（淨件數不變）不清 |

選 C：不管用什麼路徑讓東西離開背包，格子都會清；只有一個地方、一個掛點，只動 gear。只處理服裝物品 id 與飾品 id；成品（uid，獨一無二、賣掉就不會再出現）、借來的衣物（`lent#…`）與被鎖借來的飾品（鎖的 `lent` 有 `acc#格#id`）不動，也不影響原本「件數歸 0 讀不到」的行為（只是格子不再留著）。

### 五、沒做的（列進近似）

- **多風格**：`style` 仍只收一個 `{ tag, value }`，7.1 節兩個以上的取第一個（轉換器照舊記 engine-gap）。要收多個是 LEWD_SYSTEM 第 2 節的規則問題（「全部同一個風格標籤時有一致的加成」要怎麼算多標籤的件），不是格式問題。
- 7.1 節小屬性的其餘數字（社交、媒體加成、隱匿、重量 ±1、掃不到、「大小 1 以下掃不到」等）：沒讀，同 0072。
- 上面第二節的「網襪在褲子外面也 +1」。

## 後果

- 正式包 214 件服裝：外套與寬袖、長袍、裙撐的服裝有 `conceal`（3 或 5、2、3），6 件寫了 `armor: 1`，2 件透明外套 `see_through`，1 件網襪 `exposure: 1`（數量見工單的重建結果）。
- 外套扣上與敞開的藏匿量在正式世界生效：長外套敞開 2、扣上 5；沒穿外套 1。
- 賣掉穿著的服裝或飾品後，賣的那一份報告後面多一份 `gear.stale`；UI 的報告流會多一行。介面不用改（沿用報告的 `outcome.summary`）；要不要藏起這種報告是 UI 的決定。
