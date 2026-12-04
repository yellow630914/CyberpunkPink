# M6-people-ui（NPC 站在格子上・介面；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-ui**（sonnet）。
- 目標：地圖畫出引擎給的人（同一格多人加角標）；「這裡的人」改名「附近的人」，能互動的展開、其他折疊並寫引擎給的原因，帶「走過去」；任務的開啟點與回報點蓋在人身上；車廂與家裡都是格子畫面；網內的人節點與渡口的流竄 AI 從「附近的人」做。**畫面不挑任何人的格子、不判斷相鄰**：位置、距離、能不能做、原因都是引擎的。
- 規格出處：**dev/adr/0023**（P4、P5、P8、P9、P11～P13）；docs/DECISIONS.md 最末「NPC 站在格子上」（裁決 2：改名與折疊）；UI.md 3.1（地圖、「這裡的人」、任務標記放哪一格）、3.4（手機版）、3.14（搭車）、第 12 節（家園）、子網一節；`dev/work/M6-people.md`（引擎的匯出：子組第 6 項 `nearbyPeople`、丑組第 3、8 項、寅組第 2、3 項）。
- **前置**：子、丑、寅三組與 `M6-fix-ui.md` 的【後】都回來（兩張都改 `MainScreen.vue`、`HomeScreen.vue`、`SubnetScreen.vue`）。
- 可以改的路徑：`ui/src/**`、`ui/tests/**`、`ui/README.md`。**不改 `engine/`**（要的匯出都由引擎的組加好；缺的停下來回報）。不改 `docs/`；不 commit、不 push。
- 不變式：**1355～1357**（先讀檔尾再追加）。
- 一覽：10 項。

## 要做的

1. **引擎的入口**（`stores/engine.ts`）：
   - `people.nearby()` → npcs 的 `nearbyPeople(game.k, game.state)`（照現有 `people.here` 的寫法讀 `state.value` 觸發重算）。`people.here()` 保留（別的畫面可能用），但「附近的人」不再用它。
   - `grid.approach(at)` → 核心的 `approachOf`；「走過去」用現有的 `grid.move(to)`（`gridMove` 收座標）。
   - 人的格子動作：`by` 是 `netrun` → `netrun.use(useId, ref)`（已有）；`by` 是 `colony` → `colony.use(useId, ref)`（寅組給 `useHere` 加了第四個參數 `at`，這裡加 `at?` 傳下去）；其他 `by` 的 `uses` 先顯示、按了 toast「這件事還沒有畫面。」（之後的功能照這個表加）。路由寫成一張表 `PERSON_USE_ROUTES`（`lib/peopleView.ts`），不要散在各畫面。
2. **共用元件 `components/NearbyPeople.vue`**（裁決 2）：
   - 標題「附近的人」。
   - `near`（能互動的）每人一列：名字、身分的小字（`role` 對到的中文：`npc` 不寫、`resident` 住戶、`visitor` 訪客、`staff` 家務、`passenger` 乘客、`net` 網內的人、`rogue` 流竄 AI）、認識的人的親密度與關係標籤（引擎給的 `known`、`affinity`、`rel`）。具名的人（`npc: true`）點了照現在「這裡的人」的做法打開互動（談、主動行動帶入對象、誘惑、交易）；其他人列出 `uses` 的按鈕，有 `block` 的灰掉、原因放在泡泡說明。
   - `folded`（不能互動的）預設收起：一行「還有 N 位在附近（現在不能互動）」，點開每人一列：名字、引擎給的 `why`、`approach` 有而且 `steps > 0` 時一個「走過去」（點了 `grid.move(approach.to)`）。展開與否記在 `localStorage`（讀寫包 try/catch，讀不到照預設收起）。
   - `near` 與 `folded` 都空時：「附近沒有人。」
   - 名單、順序、原因全照引擎，元件不排序、不過濾。
3. **地圖畫人**（`components/GridMap.vue` 與用到它的畫面）：
   - 人的來源只有 `gridView().people`（引擎只給看得到的人）。`role` 對到 `MapToken.kind`：`npc`、`net`、`rogue`、`passenger` → `npc`；`resident`、`visitor`、`staff` 照名；`MapToken` 的 `kind` 若要加新的值，同時補 `ART_STYLE` 對應的顏色（沒有就沿用 `npc`）。
   - 同一格好幾個人：畫一個人加數字角標（和任務標記的角標同一套樣式）；點那一格（或長按）列出那一格的人，點名字等於在「附近的人」點他。主角和人同一格時，主角畫在上面、角標照樣顯示人的數目。
   - 相鄰（`near`）的人加一圈細框，讓玩家看得出誰現在能說話。
   - 時段換了位置變了：可以做 200ms 以內的位移動畫（純外觀，`prefers-reduced-motion` 時不做）。
4. **任務標記蓋在人身上**（P9）：`lib/questView.ts` 的 `markerLayout`：`where.kind` 是 `npc` 的標記，在 `gridView().people` 裡找得到那個 id 就放在他的格子（優先度照 UI 3.1：任務圖示蓋過人的圖示，人退到格子說明與「附近的人」）；找不到（不在這張圖、看不到）照舊放「這一塊的任務」那一條。`markerLayout` 多收一個 `people` 參數（`Array<{ id; at }>`），兩個呼叫的地方（`MainScreen.vue` 第 69 行、子網與地點若有）一起改。同一個任務在問街區與問設施時重複出現的，照 `quest` 加 `node` 去重。
5. **主畫面**（`screens/MainScreen.vue`）：右欄「這裡的人」那一段（第 340 行起）換成 `NearbyPeople`；第 79 行的 `tokens` 加上人；第 200～201 行的 `people` 改讀 `people.nearby()`；檔頭與第 286 行的說明（`Hint`）補「地圖上畫出附近的人；站到人旁邊（含斜角）才能說話，右欄『附近的人』只列現在能互動的人，其他人收在下面」。手機的「這裡」分頁裡的同一段一起換。
6. **家**（`screens/HomeScreen.vue`、`lib/homeView.ts`）：拿掉 `spotIn` 與第 255～305 行用 `ticker` 換位置的亂數；人的格子讀引擎（`gridView().people`，或 `PersonView.at`）。家裡的畫面也放 `NearbyPeople`（側欄的住戶管理照舊，不要相鄰）。`homeView.ts` 裡 `spotIn` 若沒有別人用就刪掉，連同它的測試。
7. **車廂**（`components/RidePanel.vue`、`MainScreen.vue` 的搭車段）：在車上（`gridView().kind` 是 `ride`；格甲一加的欄位）時畫車廂的格子圖（月台或車廂，照引擎），可以用方向鍵走；旁邊放 `NearbyPeople`（乘客）。RidePanel 檔頭「車廂裡的人還沒做」的註解拿掉。「等車」「下一站」「下車」的按鈕照舊。
8. **網內**（`screens/SubnetScreen.vue`；渡口在哪個畫面就改哪個，先 `grep -rn "rogue_spot\|ferry" ui/src`）：人節點不再從 `hereOptions` 出現（引擎不列了），改在 `NearbyPeople` 做；地圖上的人節點照 `gridView().people` 畫成人（原本的標記圖示若重複就不畫標記）。渡口的流竄 AI 同。`OutsideScreen.vue` 第 106 行「在這裡歇腳」那一行照舊（那是渡口的介紹）。
9. **改名**：`ui/src` 與 `ui/tests` 裡「這裡的人」全部改成「附近的人」（`lib/peopleView.ts`、`MainScreen.vue`、`tests/people/M2-ui-people.test.ts`；`lib/lorebook.ts` 裡若是世界書的正文、不是介面文字，不改，回報寫一句）。空的時候的句子「這裡沒有認識的人。」改成「附近沒有人。」
10. **測試**（`ui/tests/people/M6-people-ui.test.ts`，新）：`NearbyPeople` 照假的 `nearbyPeople` 結果畫出 `near` 的每一位、`folded` 預設收起、點開看得到 `why` 與「走過去」，點「走過去」呼叫 `grid.move` 帶 `approach.to`；`GridMap` 同一格三個人畫一個加角標「3」；`markerLayout` 把 `npc` 標記放在人的格子、找不到人時進 `unplaced`；負向檢查：`HomeScreen.vue`、`homeView.ts` 沒有 `Math.random` 也沒有 `spotIn`；`ui/src` 沒有「這裡的人」四個字（`lorebook.ts` 除外）。

## 驗收

- `cd ui && npm run build`（或專案的型別檢查）0 錯；`npx vitest run` 全綠。
- 用示意存檔看一次（`run` skill 或專案的預覽）：主畫面地圖上有人、站到旁邊右欄才列出來；家裡的人站在格子上、重新整理不會跳；搭車時有車廂的格子與乘客；子網的人節點站旁邊能交涉。回報附截圖的路徑（沒辦法跑的寫原因）。
- 不變式（介面）：
  - 1355 **畫面不挑人的格子**：地圖上每一個人的位置都來自引擎的 `gridView().people`；介面沒有決定位置的亂數。
  - 1356 **「附近的人」只照引擎的分組**：`near` 與 `folded` 的名單、順序、原因都是 `nearbyPeople` 給的，介面不另外過濾或排序。
  - 1357 **人的格子動作走同一張路由表**：按了人的 `uses`，由 `PERSON_USE_ROUTES` 依 `by` 交給那個功能的入口，原因照引擎顯示。

## 設計書要跟著改的（總指揮同步）

- UI.md 第 3 節開頭的三欄描述與版面示意（右欄「這裡的人」→「附近的人」）；3.1 表格「這裡的人」那一列（改名、折疊、走過去、`NearbyPeople`）；第 189～190 行（任務標記：開啟點蓋在人身上；刪掉「地圖上沒有人的格子，所以不會蓋在人身上」那一句；同一格多人用角標）；3.4 手機版「這裡」分頁的內容名稱；3.14 搭車（車廂的格子圖與乘客、可以走）；第 12 節家園（人的格子由引擎給、每個住處都有版面）；子網一節（人節點相鄰交涉）。
- ART_STYLE 第 5 節：人的圖示、相鄰的細框、同格角標（若加了新的 `MapToken` 種類）。
