# M6-sites-core

- 交給：cpp-architect 角色（**改的是核心**；可以改 `engine/src/core/types/grid.ts`、`engine/src/core/grid/model.ts`、`engine/src/core/grid/walk.ts`、`engine/src/core/grid/registry.ts`、`engine/src/core/grid/gen.ts`、`engine/src/core/state/place.ts`、`engine/src/core/state/coreChanges.ts`（`map.open` 與讀檔時 `state.maps` 的檢查）、`engine/src/core/index.ts`（匯出）、`engine/tests/core/sites-core-m6.test.ts`（新）、`engine/tests/core/seams-m6.test.ts`（`site`、`area` 原本「一律 false」的斷言跟著改）、`engine/tests/core/grid-m3.test.ts`（圖例或格子種類的清單有斷言的話跟著改）、dev/invariants.md（1003～1014））。和 M6-core-gaps 同一步、同一位，做完那張再做這張。
- 目標：讓引擎認得「人在哪一處要地的哪一層、哪一個任務區域、哪一張固定子網」：地圖實例帶地點 `place`；`placeMatch`／`placeProblems` 認 `site`（含 `floor`）、`area`、`net` 的固定子網與群落；要地與任務區域的地圖種類；任務區域的四種格子；換圖的掛點；照明的掛點；手畫的網內地圖導出節點圖（固定子網用）。
- 規格出處：DATA 14.4 節（`at` 的表）；SITES 1.3、11、15 節；CYBERSPACE 3 節（企業環礁的手工子網）；QUESTS 第 2756 行（流竄 AI 線 ① 的 `rg_<id>_origin`）；dev/status.md「M6 第五步後的使用者裁決」；dev/adr/0021「實作補記：M6-core-seams」的「做不到的」1～3，與文末「M6-sites 的讀法」W93～W97、W104、W105、W110、W113。
- 可以用的介面：既有的 `openMap`、`closeMap`、`gridHere`、`gridView`、`gridWalk`、`Sheet`、`sheetProblems`、`specialMapProblems`、`markersInLayout`、`sightOf`、`generateSheet` 裡的 `analyze`、`NET_LEGEND`、`isNetMapKind`；`k.grid` 的登錄表；內容的 `get`／`hasKind`。
- 不可以做的事：不寫 `site`、`area`、`net_map` 的內容種類（那是 M6-sites、M6-areas、M6-net-maps）；不改 `block`、`bridge`、網內街區 `net` 的比對結果（既有的 `seams-m6` 測試那幾條原樣過）；不改 `generateSheet` 的輸出（同一個種子生成出來的逐位元組相同）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **地圖實例的地點**（W96）：`MapInstance` 多 `place?: { where: 'site' | 'area' | 'net'; id: string; sheets: string[] }`。`sheets` 是「這個地點的樓層」，照順序（第 1 層、第 2 層……），是實例的圖的子集（固定子網前面接一段生成的路線時，路線那幾張不算，見 M6-net-maps）。
   - `OpenMapOpts` 多 `place?: { where; id; sheets?: string[] }`；`sheets` 沒寫是定義的全部 `sheets`，照定義的順序。`openMap` 把它放進 `map.open` 的實例。
   - `map.open` 驗：`where` 是三種之一、`id` 是非空字串、`sheets` 是不重複、非空的陣列而且每一張都在這份實例的定義裡（有 `gen` 看 `gen.map.sheets`，沒有就查內容的 `special_map`）。讀檔時 `state.maps` 的檢查一樣認它。
   - 匯出 `placeOf(state): { where; id; floor: number; sheet: string } | null`：`state.maps.at` 指的實例有 `place` 而且站的這一張在 `place.sheets` 裡時給（`floor` 從 1 起算），否則 null。純函式。
2. **`placeMatch`**（`core/state/place.ts`）：
   - `site`、`area`：`placeOf(state)` 的 `where` 與 `id` 對得上；寫了 `floor` 時再看樓層（W93）：整數是 `place.sheets` 的第幾張（從 1 起）、字串是圖的 id、陣列是任一個。
   - `net`：**原本的**（`state.location.block === net`）成立就成立；否則照上一條比 `placeOf`（`where: 'net'`）。
   - `marker`（W94，選填，`site`／`area`／`net` 才有）：`placeMatch` **不看**（它沒有內容，認不出標記在哪）；文件寫清楚：「`marker` 由回答格子的人（`k.grid.usesOf` 拿得到站的那個標記）自己比」。
   - `block`、`bridge`、`npc` 照舊。格式不對照舊回 false、不丟錯。
3. **`placeProblems(content, where)`**：
   - 型別：`site`、`area`、`net` 各多選填 `floor?: number | string | Array<number | string>`、`marker?: string`；仍然不收別的鍵。
   - `site` 查內容種類 `site`、`area` 查 `area`（內容種類沒有人定義也是一條，照 `block` 的寫法）；拿掉原本「寫了就一定有一條問題」那一段。
   - `net` 的 id 要在 `block`（原本的）、`net_map`（固定子網）、或 `net_site` 而且那一筆有 `colony`（群落）三者之一（W97）；同一個 id 出現在兩種以上也是一條（「網內的地名 X 同時是……，任務點分不出是哪一個」）。
   - `floor`、`marker` 要解得出來：內容的慣例是 `site`、`area`、`net_map` 的那一筆有 `map`（`special_map` 的 id），樓層就是那張地圖的 `sheets`（W96；群落的樓層是 `net_site` 的地圖，欄位照 M6-colony 寫的那個鍵，查不到就只能不寫 `floor`）。整數要在 1～張數、字串要是其中一張的 id；`marker` 要和單一的 `floor` 一起寫、而且那一張的 `cells` 列得到這個 id（`place.ts` 在 L3，不能 import `core/grid` 的 `markersInLayout`；`sheetProblems` 已經保證 `cells` 和版面一一對應）。網內街區（`block`）的 `net` 寫 `floor`／`marker` 是一條。
4. **地圖的種類**：`SITE_MAP_KINDS = ['site', 'area']`、`isSiteMapKind`（匯出）。`specialMapProblems`：這兩種不要求遭遇點（`minSpots: 0`）；版面上**不能有** `F`（設施：街區的位置記在 `state.location.facility`，要地裡的同名標記會讓別的功能以為人站在那個設施上）與 `X`（撤離：探索在非網內、非家的地圖上都會回答「離開」副本）。原因句各一句。
5. **任務區域的四種格子**（W104；SITES 第 11 節）：`CELL_TRAITS` 多四種、`DEFAULT_LEGEND` 多四個字元，都是走得上去、看得穿的標記：`lurk`（`M`，遭遇）、`snare`（`P`，陷阱）、`cache`（`L`，藏貨）、`rest_spot`（`R`，安全點）。`MarkerDef.kind` 照舊是選填字串（M6-areas 用它對到資料的鍵）。確認既有的資料（`engine/data` 與 `ui/src/data/demo` 的版面）沒有用到這四個字元而沒寫圖例的；有的話回報。
6. **換圖的掛點** `k.grid.onSheet(owner, (ctx) => GridEffect | void)`：`gridWalk` 走上連接格、換到另一張圖的那一刻（現在 `lines.push(到了…)` 那裡），用**新的那一張與落腳的那一格**的 `ctx` 問一次，結果照 `apply` 併進這一步（可以給變更、觸發點、`stop`、開打）。`openMap` 不問（開的人自己處理第一層）。要地拿它在換層時寫那一層的守備與發 `enter_floor`；netrun 之後也可以用（不必改）。
7. **照明的掛點** `k.grid.lightOf(owner, (ctx) => number | void)`（W113）：看得多遠＝`max(sightOf(那一張), 每個回答)`，夾在 1～9；回答**只能把視野調遠**（比圖的預設小的回答當沒有）。`gridWalk` 的 `reveal`、`openMap` 第一格的 `reveal`、`gridView` 都改用這個半徑（匯出 `sightHere(k, ctx)`）。沒有人回答時逐位元組照舊。
8. **手畫的網內地圖導出節點圖**（W110；`core/grid/gen.ts`）：匯出 `fixedNetProblems(def: SheetDef): string[]` 與 `analyzeNetSheet(def: SheetDef): GenResult`（有問題丟錯）。
   - 版面的圖例要帶 `NET_LEGEND`（`o` 是迴圈碎片，不是半掩體；沒帶是一條）；恰好一個 `E`；沒有 `v`（單向的鏈路：M6 不收，原因「固定子網還不能畫單向的鏈路。」）；所有不是牆的格子都從 `E` 連得到。
   - 節點與鏈路照 `generateSheet` 用的同一個 `analyze`（入口、每一個標記、岔路與死路是節點；兩個節點之間的格子是一條鏈路）；鏈路上有 `x` 的是 `fragile`；標記的節點 `id` 是標記的 id、沒標記的是 `n1`……；`kind` 是格子的種類；`trap` 是 `net_alarm`、`net_loop`。
   - `hidden` 是空的（手畫的沒有藏起來的東西）。
   - `safe_path`：從 `E` 到出口、不經過有陷阱的節點的最短一條（出口：掃描順序第一個 `g`；沒有 `g` 是離入口最遠的節點）；走不到是一條問題。
   - 同一份版面導出的結果永遠一樣（純函式）。`generateSheet` 改成和它共用轉換的那一段，輸出不變（拿既有的生成測試與種子當對照）。
9. 不變式（1003～1014）：`placeMatch` 仍是純函式、`block`／`bridge`／網內街區的結果不變；`place.sheets` 一定是實例的圖的子集；`placeOf` 不是 null 時 `floor` 在 1～張數；照明只會調遠；`analyzeNetSheet` 同一份版面同一個結果、`safe_path` 不踩陷阱；沒有人回答 `onSheet`、`lightOf` 時走格子逐位元組照舊。
10. 寫 dev/adr/0021 文末「實作補記：M6-sites-core」：實際的型別、`placeProblems` 的每一句、和 W93～W97、W104、W105、W110、W113 不一樣的地方。

## 驗收條件（`engine/tests/core/sites-core-m6.test.ts`；測試自帶一張 `site` 種類的三層地圖、一張 `area` 種類的兩層地圖、兩張手畫的網內圖）

- `openMap(..., { place: { where: 'site', id: 's1' } })`：實例的 `place.sheets` 是三張、照定義的順序；`sheets` 寫了定義裡沒有的圖、`where` 寫錯、空陣列都被 `map.open` 擋下。
- `placeMatch`：站在 `s1` 第 2 層時 `{ site: 's1' }`、`{ site: 's1', floor: 2 }`、`{ site: 's1', floor: '<第二張的 id>' }`、`{ site: 's1', floor: [1, 2] }` 成立；`floor: 3`、`{ site: 's2' }`、`{ area: 's1' }` 不成立；不在格子地圖上、在沒有 `place` 的實例上都不成立；呼叫前後狀態逐位元組相同。
- `net`：網內街區的那幾條（`seams-m6`）照舊；固定子網的實例（`place.where: 'net'`）上成立；`place.sheets` 只列後兩張時站在第一張不成立。
- `placeProblems`：查不到的 `site`／`area`／`net`、`floor` 超出範圍或不是那張地圖的圖、`marker` 不在那一層、`marker` 沒配單一的 `floor`、`net` 的 id 撞名、網內街區寫 `floor` 各一條；寫對的沒有問題。
- `site`／`area` 種類的地圖：沒有遭遇點照樣過；畫了 `F` 或 `X` 各一條原因。四種新格子：走得上去、是標記、`markersInLayout` 給 `M1`、`P1`、`L1`、`R1`。
- `onSheet`：走上樓梯換到第 2 層時回答拿到的 `ctx.at.sheet` 是第 2 層、給的觸發點出現在這一步的報告；沒有人回答時報告和之前逐位元組相同。
- `lightOf`：`dark` 的圖視野 1；回答 3 → 3；回答 0 或 −1 → 仍是 1；亮的圖（5）回答 3 → 仍是 5。
- `analyzeNetSheet`：兩張手畫的圖導出節點與鏈路（數量、入口、`fragile`）；`safe_path` 繞過 `w`；有 `v`、兩個 `E`、斷開的格子、到不了出口各一條問題；同一份版面跑兩次結果相同；既有的生成測試（同一個種子）原樣全過。
- `npm test`（核心的那幾個檔）、`npx tsc --noEmit`、分層檢查全過。

## 依賴

M6-core-gaps（同一位，先做那張）；M6-core-seams 已做完。

## 完成時回報

改了哪些檔、測試結果、匯出的名字與型別（M6-sites、M6-areas、M6-net-maps、M6-colony 的補充照這裡寫）、既有資料有沒有撞到四個新字元、`generateSheet` 抽共用那一段有沒有動到輸出、ADR 做不到的地方（寫進 0021 文末「實作補記：M6-sites-core」）。

## 做完了（2026-12-03，cpp-architect）

- 改的檔：`engine/src/core/types/grid.ts`（`MAP_PLACE_WHERES`、`MapPlace`、`MapInstance.place`）、`engine/src/core/state/place.ts`（`placeOf`、`placeMatch`／`placeProblems` 的 `site`、`area`、`net` 與 `floor`、`marker`）、`engine/src/core/state/coreChanges.ts`（`mapPlaceProblems`、`map.open` 查 `place`）、`engine/src/shell/save.ts`（讀檔查 `place` 的形狀；清單外，讀檔的檢查在這裡）、`engine/src/core/grid/model.ts`（`SITE_MAP_KINDS`、`isSiteMapKind`、四種格子、`site`／`area` 地圖的檢查）、`engine/src/core/grid/registry.ts`（`onSheet`、`lightOf`、`GridSheetCtx`）、`engine/src/core/grid/walk.ts`（`OpenMapOpts.place`、`sightHere`、`SIGHT_RANGE`、`GridView.sight`、換圖時叫 `onSheet`）、`engine/src/core/grid/gen.ts`（抽出 `toGraph`；`FIXED_NET_TRAPS`、`fixedNetProblems`、`analyzeNetSheet`）。匯出走既有的 `export *`，`core/index.ts` 不必改。
- 測試：新的 `engine/tests/core/sites-core-m6.test.ts` 30 條全過；`seams-m6` 的 `site`、`area` 兩條與 `floor` 格式那一行、`grid` 的預設圖例清單（多 M、P、L、R）跟著改。核心與地圖相關的 14 個檔 386 條只紅分層檢查一條（`features/quest/model.ts` 的 `window?:` 欄位沒加引號，M6-quest-run 進行中的檔）；`npx tsc --noEmit` 乾淨。
- `generateSheet` 的輸出沒變（2400 個規格與種子的組合，抽之前與之後逐位元組相同；`mapgen` 原樣過）。
- 既有資料：`engine/data` 與 `ui/src/data/demo` 沒有用到 M、P、L、R；`ui/src/data/dungeon.ts` 的圖例 E、T 和引擎相反（見 ADR）。
- 細節、每一句問題訊息、和 W93～W97、W104、W105、W110、W113 不一樣的地方：dev/adr/0021 文末「實作補記：M6-sites-core」。不變式：dev/invariants.md 第 1003～1014 條。
