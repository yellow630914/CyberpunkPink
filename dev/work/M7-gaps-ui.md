# M7-gaps-ui（M6 留下的雜項・介面；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-ui（sonnet）。
- 目標：介面改讀 M7-gaps-feature 與 M7-vehicles 給的引擎欄位，拿掉介面裡自己組的規則。內容如下：
  - 標記、自動格、任務標記、部位的說明、大修的逐件價。
  - 永晝園的散場結算頁。
  - 修車廠走引擎；刪掉 `ui/src/data/vehicles.ts` 與 `Math.random` 的例外。
  - 難度只留畫面，規則與數字用引擎的。
- 規格出處：
  - dev/work/M7-plan.md 第 2 節第 7 張。
  - M7-gaps-feature 與 M7-vehicles 的「新的格式與鍵」、視圖。
  - UI 3.1（地圖與任務標記）、9.x（機甲整備、大修的零件清單）、15.1（設定、自訂難度）；UI 裡永晝園那一節；CYBERSPACE 8.9。
  - ITEMS 14.3、CRAFTING 15.6、15.7。
  - BALANCE 7.2、7.3。
  - DECISIONS 2026-12-04 第一批第 12 條：示意的被打爛街車只在示意模式出現。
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
  - 不做自己開車：CityDialog 的「自己開車」照舊灰掉。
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
7. **修車廠走引擎**。
   - `GarageDialog.vue` 改讀 `vehiclesView`，買、買二手、賣、選出門的那一台、送修、自己修，都呼叫引擎的入口。照 MechDialog 走引擎的寫法。
   - 灰掉的原因、價格、修理的估價、DC 與成功率，都用引擎給的。
   - 特性的說明照 `traits` 寫字，例：`license_lock` →「授權鎖：只有登記的車主發得動」、`mech_carry` →「載得下一具摺起來的機甲」。
   - 刪掉 `ui/src/data/vehicles.ts`，以及 GarageDialog 裡的 `Math.random`。
   - 從兩份例外清單拿掉這兩個檔。
   - `stores/game.ts`：
     - 拿掉 `vehicles`（現在預設給每個人一台二手街車）與 `wrecked`。
     - 讀到舊存檔的這兩個欄位就略過，照「舊存檔的假機甲」那樣處理。
     - 舊存檔裡的車不搬進引擎，在回報裡寫一句。
   - **示意模式**：開新局時，用 `vehicle_grant { id: <街車>, used: true, wrecked: true }` 給一台被打爛的二手街車，寫在 `ui/src/data/demo/` 的開局裡。示意包要帶一筆街車的 `vehicle` 資料；`engine/data` 的正式資料由 M7-data-rules 補。
   - `CityDialog.vue`：「自己開車」照舊灰掉。原因改成兩種：沒有車時是「你沒有車。」；有車時是「自己開車還沒有做。」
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
- 修車廠：
  - 用引擎買一台街車，帳戶的錢照引擎扣。
  - 送修被打爛的車。
  - 自己修的結果，同一個種子一樣。
  - `ui/src/data/vehicles.ts` 不存在。
  - 兩份例外清單裡沒有 GarageDialog 與 `vehicles.ts`。
  - 整個 `ui/src` 掃描 `Math.random`，只剩下和規則無關的那幾處（彈幕、Hint 的 id、直播畫面的抖動、開新局的隨機名字），而且這幾處本來就不在例外清單裡。
- 示意模式開新局，有一台被打爛的二手街車；不是示意模式時沒有車。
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
