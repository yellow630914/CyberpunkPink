# M7-gaps-ui（M6 留下的雜項・介面；寫的人 cpp-architect，2026-12-04；同日依 Q11 與第二批裁決改第 7 項）

- 交給：cpp-ui（sonnet）。
- 目標：介面改讀 M7-gaps-feature 與 M7-vehicles 給的引擎欄位，拿掉介面裡自己組的規則。內容如下：
  - 標記、自動格、任務標記、部位的說明、大修的逐件價。
  - 永晝園的散場結算頁。
  - 車店與自己的車走引擎（買、賣、選一台、開車過去、後車廂；第二批裁決加回：掩體耐久的顯示、打爛與修理、改裝）；刪掉 `ui/src/data/vehicles.ts` 與 `Math.random` 的例外。
  - 難度只留畫面，規則與數字用引擎的。
- 規格出處：
  - dev/work/M7-plan.md 第 2 節第 7 張。
  - M7-gaps-feature 與 M7-vehicles 的「新的格式與鍵」、視圖。
  - UI 3.1（地圖與任務標記）、9.x（機甲整備、大修的零件清單）、15.1（設定、自訂難度）；UI 裡永晝園那一節；CYBERSPACE 8.9。
  - DECISIONS 2026-12-04「M7 開工前的裁決」Q11 與「M7 第二批裁決」第 1、2 條（載具；ITEMS 14.3、CRAFTING 15.6 還沒改，以裁決與 M7-vehicles 為準）。CRAFTING 15.7。
  - BALANCE 7.2、7.3。
  - DECISIONS 2026-12-04 第一批第 12 條：示意的街車只在示意模式出現（示意給一台普通、沒打爛的街車；原本「打爛的街車」的示意拿掉）。
- 前置：**M6 甲二做完**（介面要穩定，含 M6-people-ui）；M7-gaps-feature、M7-vehicles。
- 可以改的路徑：
  - `ui/src/stores/engine.ts`、`ui/src/stores/game.ts`、`ui/src/lib/engineView.ts`
  - `ui/src/screens/SiteScreen.vue`、`ui/src/screens/SubnetScreen.vue`、地圖元件
  - `ui/src/dialogs/{GarageDialog,MechDialog,CityDialog,DifficultyDialog}.vue`
  - 戰鬥選目標的元件（瞄準部位的那一段）
  - `ui/src/components/RuleFields.vue`
  - `ui/src/lib/difficulty.ts` 與它的測試
  - `ui/src/data/vehicles.ts`（刪掉）、`ui/src/data/demo/**`
  - 新元件 `ui/src/components/outside/EvergleamSettle.vue`
  - `ui/tests/fixui/M6-fix-ui-first.test.ts` 的 `KNOWN_TEMP`、`ui/tests/fixui/M6-fix-ui-after.test.ts` 約 279 行的例外清單：只能刪項目。
  - 新測試 `ui/tests/fixui/M7-gaps-ui.test.ts`。
- 不可以做的事：
  - 不改 `engine/`。
  - 畫面不擲骰、不算錢、不寫規則數字。
  - 例外清單只能減、不能加。
  - 開車過去的時間、能不能去，全部用引擎的 `driveTargets`；畫面不算分鐘。
- 不變式：待甲二重編後分配。

## 要做的

1. **標記**。`stores/engine.ts` 的 `net.sheet`（約 1283 行）不再從 `Sheet` 自己組 `name`、`kind`、`used`，改讀引擎視圖 `MarkerView` 的這三欄。要地的地圖也一樣。拿掉因此不再用到的 `NET_LEGEND` import。
2. **自動格**。`SiteScreen.vue` 約 74 行：不再寫死 `sites.loot`、`sites.rest`，改成：看到 `GridUse.auto`、而且 `block` 是 null，就在玩家走上那一格時代按一次。
3. **任務標記**。街區圖改成只問一次街區（不帶 `facility`），用回來的 `at` 畫在設施的 F 格上。拿掉逐一問每個設施的程式（如果有）。
4. **部位的說明**。瞄準部位的選單，說明文字改讀選項的 `hint.desc`。拿掉介面自己寫的部位說明。
5. **大修的逐件價**。MechDialog 的大修「要換的零件」清單，每一件顯示 `price`。缺的那一件顯示「最便宜的一件 C$N」；沒有 `price` 的不顯示價格。
6. **永晝園的散場結算頁**（新元件 `EvergleamSettle.vue`）。
   - 收到 `evergleam.end` 或 `evergleam.close` 的報告時，打開結算頁，顯示：
     - 怎麼結束的。
     - 走到第幾層、最深到第幾層。
     - 每個人的沉溺「從 → 到」，用 `TrackBar` 畫兩段。
     - 帶走的、丟掉的。
   - 讀 `report.data`，不自己算。
   - 按「好」關掉。讀檔回到這份報告時不重開。
7. **車店與自己的車走引擎**（M7-vehicles 的視圖與入口）。
   - `GarageDialog.vue` 改讀 `vehiclesView`，分兩個分頁：
     - **車店**：站在車店時（`view.shop` 不是 null）列這家賣的，可以買；`owned` 的每一台可以賣。不在車店時這一頁寫「要在車店。」二手車行只是另一家店，畫面不分「新」與「二手」。
     - **車店**也列這家做的改裝（`view.shop.mods`）：名字、說明、效果、價（打折時標「折扣價」）。
     - **我的車**：任何地方都能打開。選一台開（`vehicle.pick`）、看後車廂（`stashView`）、放進去與拿出來（`vehicle.stash`）。資料不見的車標「這台車的資料不見了」，只能拿東西出來。
       - 每一台顯示引擎算好的一趟分鐘數、後車廂上限、掩體耐久、載不載得下機甲。
       - **打爛的**（`wrecked`）標「打爛了，要先修好」；站在修車廠時有「修理（C$N）」按鈕送 `vehicle.repair`，灰掉原因用引擎的。
       - **改裝**：列已裝的（最多 3 個，「n／3」照引擎給的）；站在車店時每一個有「拆掉」（`vehicle.mod { remove }`），車店分頁的改裝可以選一台車「裝上」（`vehicle.mod { add }`）。灰掉原因用引擎的。
   - 從哪裡打開：街區服務的「買車」照舊打開車店分頁；城市地圖（CityDialog）與背包畫面各加一顆「我的車」，打開我的車分頁（背包畫面的檔名照現在的寫，加進可以改的路徑）。
   - 灰掉的原因、價格、賣回價、修理費、改裝費、分鐘數、後車廂的「n／上限 種」、掩體耐久，都用引擎給的。
   - 特性的說明照 `traits` 寫字；不再有 `license_lock`、養車費、拖車、自己修、二手的字。
   - 刪掉 `ui/src/data/vehicles.ts`，以及 GarageDialog 裡的 `Math.random` 與自己算的修理估價、擲骰。
   - 從兩份例外清單拿掉這兩個檔。
   - `stores/game.ts`：
     - 拿掉 `vehicles`（現在預設給每個人一台二手街車）與 `wrecked`（打爛改由引擎的 `ext.vehicles` 記）。
     - 讀到舊存檔的這兩個欄位就略過，照「舊存檔的假機甲」那樣處理。
     - 舊存檔裡的車不搬進引擎，在回報裡寫一句。
   - **示意模式**：開新局時，用 `vehicle_grant { id: <街車> }` 給一台普通的街車，寫在 `ui/src/data/demo/` 的開局裡。示意包要帶一筆街車的 `vehicle` 資料與一筆 `vehicle_shop`；`engine/data` 的正式資料由 M7-data-rules 補。
   - `CityDialog.vue`：**「自己開車」打開**。
     - 選了街區之後，顯示引擎 `driveQuote` 的分鐘數與現在開的那一台；按鈕的灰掉原因用 `driveBlock`（存檔規則關掉快速移動、沒有車、車打爛了、到不了那一區……）。
     - 按下去照計程車的流程：先提交出發那一份，再用 `driveArrival` 照當下的狀態重做抵達那一份提交（照 `callTaxi` 現在的寫法）。
     - 拿掉常數 `NO_CAR` 與「自己的車還沒有接上引擎。」那一句；Hint 的說明補一句「自己的車：不付錢，時間看車」。

8. **難度**。
   - `ui/src/lib/difficulty.ts` 拿掉沒有人呼叫的規則函式：`scaleEnemy`、`prPoints`、`dcWith`、`applyDifficulty`，以及刪完以後也沒有人用的 `tableFor`。
   - 五個預設難度的係數、DC 偏移、公關點偏移，以及自訂難度的範圍，改 import 引擎的常數：`DIFFICULTY_ENEMY_COEF`、`DIFFICULTY_DC_OFFSET`、`DIFFICULTY_PR_OFFSET`、`CUSTOM_COEF_RANGE`、`CUSTOM_DC_OFFSET_RANGE`、`CUSTOM_PR_OFFSET_RANGE`。
   - 介面不再留一份數字。
   - DifficultyDialog 與設定的 `customDiff` 照舊能編輯。
   - `rulesFromUi`（`lib/engineView.ts`）在自訂難度時，傳 `enemyCoef` 與 `prOffset`。現在只傳了 `dcOffset`。
   - `lib/difficulty.test.ts` 跟著改：刪掉測已刪函式的；加一條「介面的預設表和引擎的常數一樣」。

## 驗收條件（`ui/tests/fixui/M7-gaps-ui.test.ts`，以及改過的舊測試）

- `stores/engine.ts` 與 `SiteScreen.vue` 的原始碼裡，找不到 `sites.loot`、`sites.rest` 寫死的判斷，也找不到自己組 `used` 的程式（用原始碼掃描的測試，照 M6-fix-ui 的寫法）。
- 子網的標記清單讀得到引擎給的 `name`、`kind`、`used`；沒看過的只有 `kind: 'unknown'`。
- 街區圖上，設施的任務標記畫在 F 格上。
- 瞄準部位的說明和引擎的 `hint.desc` 一樣。
- 大修清單的每一件有價格，缺的那一件寫「最便宜的一件」。
- 永晝園：從第 3 層用出口鈴離開，結算頁顯示第 3 層、每個人沉溺的變化；戰敗時有「丟掉」那一段。
- 車店與自己的車：
  - 在車店用引擎買一台街車，帳戶的錢照引擎扣；賣掉照引擎的賣回價加回來。
  - 不在車店時，車店分頁寫「要在車店。」，我的車分頁照樣能用。
  - 後車廂放一樣東西進去、拿出來，背包的數量照引擎變。
  - CityDialog：有車時「自己開車」可以按，抵達之後人在那一塊街區，時間照 `driveQuote` 走；沒有車時灰掉，原因是「你沒有車。」；存檔規則關掉快速移動時灰掉；開的那一台打爛了時灰掉，原因用引擎的。
  - 打爛與修理：讀一份 `ext.vehicles` 裡有一台 `wrecked: true` 的存檔，我的車分頁標「打爛了」；站在修車廠按修理，帳戶照引擎扣、標記拿掉。
  - 改裝：在做改裝的店裝一個，我的車分頁的「n／3」變多、一趟的分鐘數照引擎變；拆掉之後變回來。
  - `ui/src/data/vehicles.ts` 不存在；GarageDialog 與 CityDialog 的原始碼裡找不到 `NO_CAR`、`upkeep`、`license_lock`；`stores/game.ts` 沒有 `vehicles` 與 `wrecked` 欄位。
  - 兩份例外清單裡沒有 GarageDialog 與 `vehicles.ts`。
  - 整個 `ui/src` 掃描 `Math.random`，只剩下和規則無關的那幾處（彈幕、Hint 的 id、直播畫面的抖動、開新局的隨機名字），而且這幾處本來就不在例外清單裡。
- 示意模式開新局，有一台街車；不是示意模式時沒有車。
- 難度：
  - `difficulty.ts` 沒有 `scaleEnemy`、`prPoints`、`dcWith`、`applyDifficulty`。
  - 自訂難度存進引擎的 `rules` 有 `enemyCoef` 與 `prOffset`。
  - 五個預設難度的表和引擎的常數一樣。
- `npm test`（ui）與 `vue-tsc` 0 錯；M6 的介面測試全部通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- 例外清單刪掉了哪幾項。
- 舊存檔裡的 `vehicles` 與 `wrecked` 怎麼處理。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。UI 要補永晝園的散場結算頁，以及 9.x 的大修逐件價。
