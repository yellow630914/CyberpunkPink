# FIX-ui-3：建角服裝清單排序篩選（0c）、取消放大地圖（0j）、隱形障礙（0h）、開局穿預設化身與同格衝突提示（0aa）

- 交給：cpp-ui（含 `engine/src/features/gear/creation.ts` 與 `creation/catalog.ts` 的小改）
- 規格出處：dev/待修清單.md 0c、0j、0h、0aa；docs/art/UI.md；engine/src/core/grid/model.ts；dev/adr/0077。
- 不變式：2723～2727（dev/invariants.md「FIX-ui-3」）。
- 沒有動 `ui/src/stores/engine.ts`（FIX-scene-said 同時在改）。

## 根本原因與改法

### 0j 取消放大地圖
- 原因：主畫面地圖框的「完整地圖」鈕（Shift+M）打開整頁對話框，蓋住日誌，事件卻在背景寫日誌（使用者裁決 2026-12-06）。
- 改法：刪 `ui/src/dialogs/GridMapDialog.vue`；拿掉 `DialogHost`、`stores/ui.ts`（`DialogName`、標題）、`App.vue`、`lib/keys.ts`（動作、Shift+M 與快捷鍵表那一列；Shift+M 現在和 M 一樣開城市地圖）、`MainScreen.vue`（按鈕與說明文字）。UI.md 地圖那一列改寫。固定視窗（11 x 8，跟著主角捲動）保留。
- 測試：`ui/tests/world/M7-ui-gridmap-viewport.test.ts` 拿掉對話框的三個測試，加「沒有放大地圖的模式」（不變式 2727）。

### 0h 隱形障礙
- 原因（用正式包 69 個街區的圖查）：`ui/src/lib/worldView.ts` 的 `KIND_STYLE` 只認 wall、floor、ground、spot、door、crowd，其餘一律退成 `street`（地板）。正式包街區圖裡走不過去的 `half_cover`（154 格）、`cover`（35 格）、`water`（111 格）、`door_locked`（3 格）全被畫成街，所以畫面看起來能走、實際走不過去。車廂、委託、要地、家園、群落的畫法也各有退成地板的洞（要地的 window、水、掩體退成 floor/door；家園的水與掩體退成房間；群落的單向鏈路、遭遇、機關退成鏈路）。
- 改法：`lib/worldView.ts` 加 `BLOCKED_CELL`（水、窗、掩體、半掩體、鎖著的門、家具各有自己的樣式與說明），街區、車廂、委託（`commissionView.mapCell`）、要地（`siteView`）、家園（`homeView`）、群落（`outsideView.colonyCell`）的最後一步先問它；`GridMap.vue` 加 `.k-water`、`.k-cover`、`.k-window`、`.k-locked`（只用設計代幣）。
- 測試（不變式 2723）：對著引擎的 `CELL_TRAITS`，每種 `walk:false` 的格子在每個畫法都不是看起來走得過去的樣式；正式包 69 個街區圖逐格抽查；`BLOCKED_CELL` 每個樣式在 GridMap 都有樣式表。

### 0c 建角服裝清單排序與篩選
- 原因：`GearStep.vue` 清單固定照引擎順序，沒有排序篩選；「已經有：X」的提醒掛在每張同類卡上，措辭像是已經擁有這張卡，點下去又沒有任何回饋。
- 改法：新 `ui/src/lib/gearPickView.ts`（排序：預設、部位、價格、曝露度；篩選：部位、曝露度、只看買得到的；只整理，不判斷）；`GearStep.vue` 上方加一列排序與篩選。引擎的目錄列多給 `exposure`（`gear/creation.ts`、`creation/catalog.ts` 的型別；0～3 的整數才給），畫面才有曝露度可排，不自己算。卡片多寫部位與曝露度。
- 測試（不變式 2724）：排序與篩選的純函式、目錄列帶曝露度、元件有控制項。

### 0aa 開局穿預設化身、同格衝突提示
- 原因：建角提交（`features/gear/creation.ts`）只穿衣服、護甲、武器，沒寫 `ext.deck.skin`（deck 的建角只把 SKIN 放進背包）；同格衝突的行為是對的（後放的換掉先放的，ADR 0077），但畫面沒說。
- 改法（引擎）：`wearChanges` 之後，白給的第一套 SKIN 寫 `actor.ext.deck`（保留 slots、scripts；已穿著的不蓋）；只認 ext 的格式，不 import deck（功能之間不互相 import）。（介面）卡上寫「選了會換下：…」與「會被後選的…換下」，按買時提示。
- 測試：引擎 `tests/features/FIX-ui-3.test.ts`（不變式 2726，七個出身 x 兩種開法）；介面不變式 2725。選的飾品不自動戴，維持現狀並有測試。

## 驗收

- ui：`tests/fix/FIX-ui-3.test.ts`、`tests/world/M7-ui-gridmap-viewport.test.ts`，加上碰到 `mapCell`、`homeCellOf`、`siteCellOf`、`cellInfo`、`keyAction`、`GearStep`、`DialogHost`、`MainScreen` 的既有測試檔；`vue-tsc`。
- engine：`tests/features/FIX-ui-3.test.ts`、`FIX-wear.test.ts`、`M4-creation-body.test.ts`；`tsc`（剩下的錯在別張單的檔案，見交回）。
- `python3 tools/docs/check.py`。

## 要總指揮決定

- 手機版地圖與日誌是底部分頁切換（`mobileTab`：地圖、紀錄、這裡、工具），不是同時看見；「日誌一直看得到」在手機上做不到同時。要不要在手機地圖分頁底下固定一條最新日誌（需要動版面，另開單）？
- `deckView.skins[].worn` 在沒有甲板的角色身上永遠是 false（`deckOf` 沒甲板時 `skin` 回 null）；開局穿著以 `wornSkin`、`ext.deck.skin` 為準（曝露度與風格的衍生數值讀的是它）。要不要讓內海分頁在沒有甲板時也標出穿著中，是引擎 deck 的決定。
- 這一批規則的小例外：曝露度排序依引擎目錄列的 `exposure`，沒寫曝露度（或寫 `from_skin`）的服裝不給數字，排在最後、篩選不到。

## 總指揮審定（2026-12-09）

收下。FIX-wear 與 M7-ui-gridmap-viewport 已重跑全過。M2-ui-people 那條舊預期（生成 6 位）是 FIX-npc-home 造成的，總指揮改成 12 位。
- 手機版地圖分頁下固定一條最新日誌：列入待修 0ac。
- 沒有甲板時內海分頁不標「穿著中」：列入待修 0ac 附註。
- 曝露度沒寫數字的服裝排在最後：接受。
