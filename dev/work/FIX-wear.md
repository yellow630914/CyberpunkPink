# FIX-wear：正式世界衣服穿不上、開局沒穿衣服（0g）；白給的 SKIN 被當物品放進背包（0f）

- 交給：cpp-ui（含 creation 與 check-pack 的小改，總指揮同意）
- 目標：（0g）七個出身開局穿著衣服、護甲與武器也照規格穿上帶上；換衣的候選收服裝物品；襪、防彈衣、圖示都對。（0f）白給的 SKIN 不顯示在背包、不顯示成代碼；`kit_free` 只收 item 與 skin。
- 規格出處：dev/待修清單.md 0f、0g；CHARACTER 2.2 節、5.4 節；EQUIPMENT 第 2、3 節；dev/adr/0072、0073；dev/adr/0077。
- 決定：dev/adr/0077；不變式 2703～2710（dev/invariants.md「FIX-wear」）。
- 可以改的路徑：engine/src/features/gear/creation.ts、engine/src/studio/world/check.ts、ui/src/lib/gearView.ts、ui/src/dialogs/BagDialog.vue、ui/src/dialogs/character/GearTab.vue、測試、docs、dev。
- 不可以做的事：不改 `ui/src/stores/engine.ts`（FIX-ui-1）、不改 HomeScreen 與住處、不 commit、不 stash、不跑整套測試。

## 根本原因

1. **引擎建角只把東西放進背包，沒有穿上**（`features/gear/creation.ts` 的註解寫「沒穿也沒帶」）。M7-small-16（ADR 0072）讓服裝物品「穿得上」走的是 `equip(物品 id)`／`gear.slot`（格子記物品 id，服裝讀成護甲 0、沒有槽的設計圖），但沒有人在開局呼叫它；CHARACTER 2.2 節卻寫「一開場就有衣服穿」。所以穿著 10 格全空、曝露度算成 3。
2. **介面的候選與背包只認設計圖做的護甲與飾品**（`gearView.ts`）：`slotCandidates` 對穿著格要 `crafted` 的護甲；`bagEntry.what` 只有飾品有；`carriedItem` 對穿著格只用 uid 找（引擎記物品 id 的服裝畫面讀不到）；襪（無 `covers`、標籤 `acc:leg`）不是 `accessory`；服裝沒有圖示（問號）。
3. **防彈衣 M1** 是設計圖的成品，本來就在護甲格的候選裡（試跑確認），沒穿上是原因 1；使用者看到的「面部那格」本來就沒有東西能放。
4. **SKIN** 是背包種類（`bag: true`），擁有＝背包裡有那一疊（`deckView.skins`、`skinBlock`、商店、染色都靠它）；背包畫面只認物品、設計圖、零件，其餘當雜物顯示 id。沒有獨立的「SKIN 收藏」可放。

## 做了什麼

- **引擎**（`features/gear/creation.ts`）：建角第 9 步的回答在 `item` 變更後加 `gear.slot`：白給與選的服裝、襪、護甲成品、武器成品直接穿上、帶上；白給先放、選的後放，同格後放的為準（連身類整件換）；重甲不配外套；其餘留在背包。
- **世界檢查**（`studio/world/check.ts`）：出身的 `kit_free` 每個 id 要是 item 或 skin，其他種類與查不到的報錯（`npm run check-pack`、世界編輯器共用）。放這裡而不是 `ready`，因為 `ready` 會擋載入、動到測試自帶小世界的「認不得的略過」。
- **介面**（`lib/gearView.ts`、`BagDialog.vue`、`GearTab.vue`）：`wearGroupOf`、服裝的可穿編號與候選、`carriedItem` 認物品 id、依部位的圖示、`withOtherKinds`（SKIN 不列背包、構裝與甲板顯示名字；用既有的 `eng.contentName`，沒動 store）。
- 文件：CHARACTER 2.2 節與 5.4 節、EQUIPMENT 第 2 節、ADR 0077、不變式 2703～2710。

## 驗收

- `engine/tests/features/FIX-wear.test.ts`（引擎，正式包七個出身）、`ui/tests/fix/FIX-wear.test.ts`（介面，正式世界）。
- vue-tsc、`cd engine && npm run check-pack -- packs/base/pack.json`（0 error）、`python3 tools/docs/check.py`（0）。

## 沒做／留給總指揮決定

- **SKIN 沒有搬出 `state.inventory`**：引擎沒有獨立收藏；介面不列在背包。要做獨立收藏要動 deck、trade、dye、curtain 與存檔，另開單。
- 開局沒有自動穿 `skin_default_avatar`（內海外觀；`ext.deck.skin` 空）。
- 選的飾品（戒指、耳環）不自動戴。
- 歡場選建議組合後曝露度 3（建議的禮服資料寫曝露度 3）；只拿白給時七個出身都 ≤ 2。
- 背包裡的構裝（`cs_support_hotline_1`）原本就在背包（deck 的白給放背包），這張只讓它顯示名字。

## 總指揮審定（2026-12-09）

收下。
- SKIN 留在 `state.inventory`，背包畫面不列，不另開搬遷單。
- 開局自動穿 `skin_default_avatar`：列入待修 0aa（小），預設要穿。
- 不變式 2703～2710 沒和同批工單撞號（IMP-57、IMP-58 沒加不變式）。
