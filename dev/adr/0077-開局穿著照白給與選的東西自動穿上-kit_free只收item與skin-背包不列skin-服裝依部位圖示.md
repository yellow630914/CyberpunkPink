# ADR 0077：開局穿著（建角提交時白給的衣服自動穿上、選的護甲與武器直接帶上）；`kit_free` 只收 item 與 skin；背包不列 SKIN；服裝依部位的圖示

- 工單：dev/work/FIX-wear.md（dev/待修清單.md 0f、0g）
- 日期：2026-12-09
- 不變式：2703～2710（dev/invariants.md「FIX-wear」）
- 改掉的：`engine/src/features/gear/creation.ts`、`engine/src/studio/world/check.ts`；`ui/src/lib/gearView.ts`、`ui/src/dialogs/BagDialog.vue`、`ui/src/dialogs/character/GearTab.vue`。**沒有動核心、沒有動 `ui/src/stores/engine.ts`。**

## 背景（根本原因）

使用者回報蜂巢出身開局：穿著 10 格全空、曝露度 3／3，每格寫「背包裡沒有可以放進這一格的東西」，防彈衣沒出現在護甲格；背包裡 `skin_default_avatar` 顯示成代碼。查到三個原因：

1. **引擎從沒替人穿上**。ADR 0072 讓服裝物品「穿得上」（`equip` 收物品 id），但建角提交（`features/gear/creation.ts`）只把東西放進背包（原註解「沒穿也沒帶，由玩家在遊戲裡整理」），CHARACTER 2.2 節卻寫「讓每個出身一開場就有衣服穿」。結果開局沒穿衣服，曝露度因為上身、下身都是空的而算成 3。
2. **介面的候選只認設計圖做的護甲**。`ui/src/lib/gearView.ts` 的 `slotCandidates` 對穿著格只收「`crafted` 的護甲、`covers` 含這格」，物品類的服裝（category clothing，靠 `covers` 穿）進不了；背包的 `bagEntry` 也只有飾品才有可穿的編號（`what`）；`carriedItem` 對穿著格只用 uid 找，所以引擎記著物品 id 的服裝畫面讀不到（格子會顯示空）；襪（沒寫 `covers`、標籤 `acc:leg`）因為不是 `accessory` 進不了腿格。服裝的圖示沒有對應，一律是問號。
   - 防彈衣 M1（`arm_body_armor_1`）是設計圖做的護甲，本來就在護甲格的候選裡（試跑：護甲格候選有它），使用者看不到是因為截圖的是面部那一格；它沒有穿上是原因 1。
3. **SKIN 在背包裡顯示成代碼**。引擎的 SKIN 是「背包種類」（`skin` 內容種類 `bag: true`）：擁有一套 SKIN 就是背包裡有那一疊，內海分頁的 SKIN 列（`deckView.skins`）、換 SKIN（`skinBlock` 要背包裡有）、商店、染色都讀這份。背包畫面只認物品、設計圖、零件，其餘當雜物、名字顯示 id。

## 決定

### 一、開局穿著（引擎）

- 建角提交那份報告裡，gear 對第 9 步的回答（`creation.step`）在 `item` 變更之後加 `gear.slot` 變更：
  - 白給（`kit_free`）與這次選的東西，各自判斷「放進背包後能不能直接穿、帶」：服裝物品（`clothingBlueprint`，有 `covers`）穿著格記物品 id；襪（`clothingOnAccessorySlot`，標籤 `acc:leg`／`acc:neck`）戴在腿或頸；護甲成品穿在 `covers` 那幾格、記 uid；武器成品帶在 `carry` 那一格、記 uid。同一種的多件只穿第一件。
  - **白給的先放、選的後放；同一格以後放的為準**，後放的佔到的格，前一件整件換掉（連身類佔的每一格一起清，不留半件）。企業出身選了企業套裝（連身護甲），白給的灰西裝上衣與下裝就被換下來，留在背包。
  - **重甲不和外套一起穿**（EQUIPMENT 第 2 節）：放的時候，會變成「重甲加外套」的那一件不穿、留在背包，不丟錯（建角的資格由 `creationBlocks` 擋，這裡只決定穿不穿）。
  - 工具、消耗品、一般飾品、構裝、SKIN 不穿：留在背包（飾品要放通用格的由玩家挑）。
- 為什麼不是「只穿白給的」：CHARACTER 5.4 節的建議組合是玩家按一下就選好的起始裝備，防彈衣放在背包裡就是缺一步；使用者 0g 明說「裝備、武器也照規格」。選的衣服也穿上，建議組合才有意義（歡場、櫻町的 II 級服裝）。
- 曝露度：歡場的建議組合是一件曝露度 3 的禮服（`wear_champagne_sequin_gown`，資料寫的），所以歡場選建議組合後曝露度 3 是對的；只拿白給時七個出身都 ≤ 2。

### 二、`kit_free` 只收 item 與 skin（check-pack 與世界編輯器）

- 世界檢查（`studio/world/check.ts` 的 `checkWorld`，`npm run check-pack` 與世界編輯器共用）對每個出身的 `kit_free` 每一項查：id 要是物品（item）或 SKIN（skin）；是別的種類（設計圖、構裝、快駭、甲板、零件、載具）報「白給只收物品或 SKIN」，查不到報「查不到」。路徑 `kit_free[i].id`，error。
- **放在 `studio` 而不是 gear 的 `ready`**：`ready` 擋載入，測試自帶的小世界（`M4-creation-body` 的 `kit_free` 寫了構裝、設計圖與不存在的 id，驗「認不得的略過」）會因此整包載不進去；check-pack 是報告、不改載入規則（「只查格式與引用，不審核內容」）。引擎給白給時照舊：物品與設計圖照給，構裝與 SKIN 由 deck 給，認不得的略過。

### 三、SKIN 收藏與背包（介面；引擎資料模型不變）

- **引擎沒有獨立的「SKIN 收藏」，也不新增**：SKIN 是背包種類，擁有＝背包裡有那一疊（deck 的 `skinBlock`、`deckView.skins`、商店、染色都靠這個）。要把它移出 `state.inventory` 要動 deck、trade、dye、curtain 與存檔格式（舊存檔另議），不在這張單；也不符合「收束」。
- 所以 0f 的「放進 SKIN 收藏、不進背包」做成：**資料照舊在 `state.inventory`（它就是 SKIN 收藏），介面的背包列表與件數不列 SKIN**，SKIN 在內海分頁的 SKIN 列管理與換穿。判斷「這一疊是不是 SKIN」問查內容的介面（`GearLookup.other`，`withOtherKinds` 用 store 現成的 `contentName` 補），不寫 id 前綴的判斷。
- 同一個查法讓構裝、快駭、甲板顯示名字與類別（原本也是代碼、分在雜物）；它們仍在背包列表裡（甲板與構裝要在背包選、裝上）。

### 四、介面的服裝（`ui/src/lib/gearView.ts`）

- `wearGroupOf(item)`：服裝寫了 `covers` → 穿著格（`worn`）；服裝標籤 `acc:leg`／`acc:neck`、飾品 → 飾品格（`acc`）。只決定「屬於哪一組格子」，能不能穿與原因仍問引擎（`equipBlock`）。
- `bagEntry.what`：可穿的服裝是物品 id；`slotCandidates`：穿著格收「`covers` 含這格的服裝物品」與護甲成品；飾品格（腿、頸）收飾品與襪；`carriedItem` 對穿著格也用物品 id 找沒有 uid 的那一疊。
- 圖示：服裝依 `covers` 第一格（上身、下身、外套、鞋、頭、面、手、內衣、內褲），襪是腿；工具、成人道具、藥、SKIN、構裝、甲板有自己的圖示（背包裡沒有 `ic-unknown`）。

## 後果

- 正式世界七個出身開局都穿著日常服裝；蜂巢的防彈衣穿在護甲格、手槍帶在副武器格。`ui/src/stores/engine.ts` 沒改（`withOtherKinds` 用既有的 `contentName`）。
- 開局的 SKIN 沒有自動穿上（內海外觀由玩家到接入點換；`deck` 的 `ext.skin` 開局是空的）：要不要開局預設穿 `skin_default_avatar` 是另一個決定。
- 示意世界的 `kit_free`（日常服裝加兩樣）也會自動穿上日常服裝；示意世界的舊測試若假設開局沒穿衣服會紅（試跑沒有）。
- 已知的不足：選的飾品（戒指、耳環）不自動戴；多件同種只穿一件；建議組合選到兩件互相佔格的衣服，後選的換掉先選的，沒有提示。
