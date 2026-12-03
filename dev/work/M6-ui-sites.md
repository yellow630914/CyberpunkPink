# M6-ui-sites

- 交給：cpp-ui（sonnet）
- 目標：要地、任務區域、固定子網的畫面換成引擎：一個通用的「地點」畫面（多層的格子地圖、層名與第幾層、光線與視野、入口與離開、四種新格子、陷阱與藏貨與短休的結果）；舊的地下城（`DungeonScreen.vue`、`ui/src/lib/dungeon.ts` 的亂數洗牌、`ui/src/data/dungeon.ts`）拿掉；垃圾滑道與一處要地放進示意包；任務標記在要地與固定子網裡也標得出來。
- 規格出處：SITES 1.3、11 節；UI 3.1 節（地圖圖示的優先度）；ART_STYLE 第 5 節（圖示）；M6-sites、M6-areas、M6-net-maps 的「給畫面的」；dev/adr/0021 文末「M6-sites 的讀法」。
- 可以改的路徑：`ui/src/screens/`（新的地點畫面，例 `SiteScreen.vue`；刪 `DungeonScreen.vue`；`MainScreen.vue` 的地下城入口；`SubnetScreen.vue` 顯示固定子網的名字與第幾張）、`ui/src/router.ts`、`ui/src/App.vue`（`IN_GAME` 的路徑）、`ui/src/stores/engine.ts`、`ui/src/stores/game.ts`（拿掉 `dungeonSeed`）、`ui/src/lib/engineSave.ts`（舊存檔的 `dungeonSeed` 讀到就略過，不報錯）、`ui/src/lib/`（刪 `dungeon.ts`、`dungeon.test.ts`；新的檢視轉換檔若需要）、`ui/src/components/GridMap.vue`（四種新格子的圖示）、`ui/src/data/`（刪 `dungeon.ts`；`districts.ts`、`types.ts` 的 `kind: 'dungeon'`）、`ui/src/data/demo/`（新的 `sites.ts`：垃圾滑道、一處兩層的要地、一張固定子網，引擎的格式）、`ui/tests/`（新的測試）。
- 可以用的介面：`siteView`、`siteEntries`、`areaView`（sites）；`netrunView` 的 `fixed`（netrun）；`gridView`／`k.grid.usesOf` 的「這裡」（含「進入…」「離開…」「翻找」「短休」「任務：…」）；`questMarkers` 的 `place` 多 `site`／`area`／`net`／`floor`；`placeOf`（核心）。
- 不可以做的事：不改 `engine/`；**不自己算**看得到哪幾格、陷阱的 DC、藏貨的結果、重擺的位置、任務標記的位置（都讀引擎）；不留任何 `Math.random()`；共同的規定見 dev/work/M6-plan.md（第 11 條示意模式；介面的工單彼此不同時）。

## 要做的

1. **進去**：街上設施的「這裡」已經列引擎的 `usesOf`；確認「進入<要地>：<入口>」「進入<區名>」照常出現、灰掉的顯示原因。拿掉 `MainScreen.vue` 那顆寫死的「地下城」按鈕與 `case 'dungeon'`、`districts.ts` 的 `kind: 'dungeon'`（換成示意包裡街區的設施）。
2. **地點畫面**（要地與任務區域共用；`run` 在時從主畫面切過來，離開或被丟出來時切回）：
   - 格子地圖用既有的 `GridMap.vue` 與 `gridView`（看過的才畫，視野照引擎給的）。
   - 標頭：地點名、層名、第幾層／共幾層（`siteView`／`areaView`）；任務區域另有光線（暗不暗、有沒有光、看得多遠）與刷新的方式。舊畫面的「開燈／關燈」拿掉（W105：有光就亮）。
   - 四種新格子 `lurk`、`snare`、`cache`、`rest_spot` 的圖示（照 ART_STYLE 第 5 節；還沒有圖就用簡單的幾何形狀並在回報列出）；`used` 的格子淡掉。
   - 右欄「這裡」：照 `usesOf` 列（離開、翻找、短休、任務、地下通道的「前往…」）。
   - 陷阱、藏貨、短休、遭遇的結果照報告顯示（擲骰那一拍照既有的檢定顯示）。
3. **固定子網**：`SubnetScreen.vue` 讀 `netrunView.fixed`：標頭寫固定子網的名字與第幾張／共幾張；在路線上寫「路上（還剩幾層）」。
4. **任務標記**：地點畫面與子網畫面照 `questMarkers` 的 `place`（`site`／`area`／`net` 與 `floor`）標回報點：有 `marker` 標在那一格，沒有就標在這一層掃描順序第一個 `E`（引擎在 `QuestMarker` 的說明寫的規則；位置由引擎的 `where` 給，介面只照 `marker` 找格子）；優先度照 UI 3.1 節（M6-ui-quest 的做法）。
5. **拿掉舊的**：刪 `DungeonScreen.vue`、`ui/src/lib/dungeon.ts`、`ui/src/lib/dungeon.test.ts`、`ui/src/data/dungeon.ts`；`router.ts` 的 `/dungeon` 換成新的地點畫面（路徑例 `/site`）；`App.vue` 的 `IN_GAME` 跟著改；`stores/game.ts` 的 `dungeonSeed` 拿掉；`engineSave.ts` 讀到舊存檔的 `dungeonSeed` 直接略過。`useBattle.ts`、`CombatScreen.vue` 註解裡的 `from=/dungeon` 跟著改。
6. **示意包**（`ui/src/data/demo/sites.ts`）：垃圾滑道（`ui/src/data/dungeon.ts` 的三層照引擎的格式改寫：`S` → `E`、`U` → `<`、`D` → `>`、`E` → `M`、`T` → `P`、`L` → `L`、`R` → `R`；`light: 'dark'`、`refresh: { mode: 'leave' }`；三種遭遇、兩種陷阱、兩種藏貨用示意包已有的敵人與物品；頭燈 `it_5e3de4` 加 `light` 標籤——若物品的標籤由引擎資料給，就在示意包裡補）、一處兩層的要地（兩個入口：一個要旗標）、一張兩層的固定子網（從示意包的一個潛網點進）；接到示意包的世界（`data/demo/world.ts` 的 `fac_dungeon` 那一格）。
7. 測試（`ui/tests/`）：地點畫面照 `siteView`／`areaView` 畫出層名與第幾層；新格子有圖示；陷阱的結果照報告顯示；固定子網的標頭；任務標記標在 `marker` 那一格；掃原始碼：`ui/src` 沒有 `refreshFloor`、`dungeonSeed`、地點畫面沒有 `Math.random`；示意包的三筆過引擎的載入檢查（`demo.test.ts` 的做法）。

## 驗收條件

- 開新局（示意模式）：在蜂巢四號塔的投口進垃圾滑道、走三層、踩陷阱、翻藏貨、短休、出來；再進去 `M`、`L` 換了位置（引擎重擺）。
- 進示意的要地：一個入口灰掉、原因對；換層時標頭跟著換；離開回到街上。
- 從潛網點進示意的固定子網：標頭寫名字與第幾張。
- `ui/src` 裡找不到 `refreshFloor`、`dungeonSeed`、`/dungeon`；地點畫面沒有 `Math.random`。
- `vue-tsc` 0 錯；自己的測試全過；示意包的 `demo.test.ts` 全過。

## 依賴

M6-sites、M6-areas、M6-net-maps；和別的介面工單不同時（都改 `stores/engine.ts`）。

## 完成時回報

改了哪些檔、測試結果、還沒有圖的格子圖示、示意包借用的敵人與物品、引擎少給的欄位（介面要自己算才畫得出來的，列出來給總指揮排）。
