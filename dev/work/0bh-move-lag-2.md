# 0bh：走一步卡頓，第二輪（規則表快取、畫面同一份狀態不重算）

- 交給：cpp-feature（2026-12-09，總指揮派工；接 0ba。使用者：「我現在每次移動時都會卡頓」，0ba 之後總指揮重新量過，每步長任務仍 146～294 毫秒）。
- 來源：總指揮對 0ba 之後的正式世界做 CPU 取樣，自身時間最高的：`clone` 64 ms、`sinkRules` 46、`cyberRules` 32、`medicalRules` 25、`snapshot`（畫面對整份狀態 `structuredClone`）21、`productOf` 20、`readProduct` 20、`wreck/model.ts:128` 18、`explain` 14、`flagText` 14、`tuningRules`、perks；另有 Vue 的重算與繪製。
- 規則：不 commit、不 stash、不 push；只改下面列的路徑與對應的測試；**不改規則的結果**；不改 `engine/src/features` 裡成人場景與過載相關的檔（0bf 在改）、`ui/src/dialogs`（0be 在改）；`ui/src/stores/engine.ts` 這一輪由這張單獨佔；不變式寫「(待編號)」；核心（`engine/src/core`、`shell`、`testkit`）要動的只回報「需要的介面」，不繞過。

## 目標

剛開局的正式世界、走一步：畫面「按鍵 → 下一個畫面更新」的中位數 < 100 毫秒；引擎端不再每一步重複複製、驗證規則表。

## 允許改的路徑

- 引擎規則表讀取：`engine/src/features/sink/model.ts`、`cyberware/model.ts`、`medical/model.ts`、`tuning/model.ts`、`wreck/model.ts`（reef、wreck 兩個）、`npcs/street.ts`
- 引擎任務條件：`engine/src/features/quest/convert.ts`、`quest/start.ts`
- 引擎出沒表：`engine/src/features/npcs/model.ts`（`whereIs` 只把挑中的那一筆複本改成淺複製）
- 畫面：`ui/src/stores/engine.ts`（獨佔）、`ui/src/screens/MainScreen.vue`（只動 `hereOpts` 一處）
- 測試：`engine/tests/features/0bh-move-lag-2.test.ts`（結果不變的回歸測試）；基準沿用 `engine/tests/bench/`（0ba 那一份，這一輪沒改）

## 規格出處

沒有行為規格要改：只做快取與去重，結果必須和以前一樣。只用來確認「結果沒變」的：DATA 14.5（任務 requires 轉換、旗標補名字）、ADR 0022 F10、NPC_SYSTEM 5.2（whereIs）、各功能規則表的預設（sink／cyberware／medical／tuning／wreck 各自的 DATA 章節與內建預設）。核心的格子圖／附近的人（`gridView`、`nearbyPeople`、`gridPeople`）沒動。

## 根因（量出來的）

1. **規則表每問一次就複製預設表、驗證一遍內容**：`sinkRules`、`cyberRules`、`medicalRules`、`tuningRules`、`reefRules`、`wreckRules`、`streetRules` 都是「`clone(預設)` → 逐欄驗證內容那一筆 → 蓋上去」。被動效果（`k.passives`）每算一次數值就問一次，一步畫面更新要算上百次數值，所以 `clone` 與這幾個名字在取樣裡排前面。基準（`engine/tests/bench/` 同一個世界、2,000 次平均）：`sinkRules` 44 µs、`cyberRules` 67 µs、`medicalRules` 44 µs、`tuningRules` 12 µs、`reefRules` 96 µs、`wreckRules` 73 µs、`streetRules` 31 µs，改後都低於 0.5 µs。
2. **任務條件的說明（`flagText`）每問一個旗標還要把任務線清單複製、逐條查一遍**：0ba 只快取了每一條線自己的「旗標 → 標題」。街區的任務標記每次重算都對每條線的開頭條件重轉一遍（`convertRequires`）。
3. **畫面同一份狀態重複問同樣的引擎查詢**：`world.grid`、`net.grid`、`sites.grid`、`sites.sheet`、`home.grid` 各自呼叫 `game.gridView()`（內含 `gridPeople`，對全城的人排一遍，其中「設施用途」最貴）；`people.nearby()` 被 `MainScreen`、`NearbyPeople`、`prep.people` 各算一次；`people.counter`、`arena.options`、`media.view`、`dive.view`、`transit.view`、`bills.preview`、`home.listings`、`quest.markerSet`、`partyRows` 都是「每次元件讀就重算一遍」的函式，同一份狀態被好幾個元件讀。
4. **走路送出一步被刷新兩次**：`game.subscribe(onCommit)` 在套用成功時已經 `refresh()`，`walk` 之後又 `refresh()` 一次。

## 改法

引擎（結果不變，只快取）：

1. 七個規則表讀取照「內容那一筆（`rule_kind/default`）的物件身分」快取（`WeakMap`），沒有那一筆時共用一份預設；回傳的物件**凍結**（深層唯讀；以前每次一份新的，沒有呼叫的人會改它；為了日後有人改到共用的那一份。每個功能各自一小段 `deepFreeze`，因為 L6 功能之間不互相 import）。原本的建構邏輯整段搬進 `build…Rules(e)`，沒改。內容換了（讀檔、換包）就是另一個物件，舊的由 WeakMap 自己放掉；`ContentRegistry.get()` 回傳的物件身分穩定（`setEntry` 才存新複本）。
2. `quest/convert.ts` `flagText`：全部任務線合起來的「旗標 → 第一個寫它的任務點標題」照任務線清單的內容快取（`WeakMap<Kernel, …>`，清單的每一個元素和上次相同才沿用；增、刪、取代任務線就重算）。順序和 0ba 一樣（先任務線、再任務點）。
3. `quest/start.ts`：一條線開頭的 `requires` 轉好的結果照內容那一筆快取（同 `nodes.ts` 的 `compiledNode` 前例）。
4. `npcs/model.ts` `whereIs`：回傳挑中那一筆的複本，從 `clone()`（JSON 來回）改成淺複製加兩個陣列（`time`、`weekday`）複製，結果一樣、仍然不是內容或存檔裡的那一個。

畫面（行為不變）：

5. `ui/src/stores/engine.ts` 新增 `byState(f)`：以 `state.value` 的物件身分記一份結果，同一份狀態內重複呼叫只算一次，狀態換了（`refresh()`）才重算。套用在上面第 3 點列的那些函式；`gridNow` 讓所有格子圖相關的查詢共用同一個 `gridView()`；`prep.people` 改由 `people.nearby()` 推出（本來是另算一遍）。
6. `walk`：只在 `onCommit` 沒有刷新過（被拒絕的步）時才 `refresh()`。
7. `MainScreen.vue` `hereOpts`：只有這一格真的有「進競技場」那一項才問 `arena.options()`（以前每次都算）。

**共用結果的呼叫端不可以改回傳的物件**（`byState` 回的是同一個物件）；現有呼叫端都只讀。

## 沒動的（量到了但不值得或在核心）

- `homeRules`（兩個內容依賴、預設是共用的凍結物件）、`curtainRules`、`deepRules` 的疊加、`gearRules`、`readRoster`：每次問的成本都小於 5 µs 或牽涉兩筆內容，風險大於好處。
- 核心的熱點只回報，見下面「需要的介面」。

## 驗收

- 回歸（結果不變）：`engine/tests/features/0bh-move-lag-2.test.ts`——七個規則表讀取（同一筆同一個凍結物件、沒有那一筆時共用預設、空的一筆等於預設但是各自的物件、寫了的欄位蓋掉預設、格式不對的欄位忽略、內容那一筆與內建預設不被改到）；合併過的旗標說明（順序、取代／新增／拿掉任務線重算、兩個遊戲不串）；開頭條件（原因句和每次重轉一樣、寫壞的、旗標成立後放行）；`whereIs` 回傳的時段與星期陣列是複本。
- 0ba 的回歸測試照舊全過（`engine/tests/features/0ba-move-lag.test.ts`）。
- 基準（不進主套件）：`cd engine && npx vitest run --config vitest.bench.config.ts tests/bench/move-lag`；`BENCH_OUT=<檔案>` 寫 JSON。
- 相關測試：features 的 M2-、M4-、M5-home、M5-media、M6-quest、M6-npc、M6-people、M7-npc、M7-district、reef、wreck、deep、M6-data-seams、`tests/data`、`tests/core/layers`；`npx tsc --noEmit`（src 沒有新錯）；`cd ui && npx vue-tsc --noEmit`；`python3 tools/docs/check.py` 0 問題。

## 交回的數字

### 引擎（同一台機器、同一個種子、剛開局蜂巢、AI 關、不開嚴格模式；機器同時有別的 session 在跑，數字有雜訊）

| | 改前（HEAD） | 改後 |
| --- | --- | --- |
| `sinkRules`／`cyberRules`／`medicalRules` 每次 | 44／67／44 µs | < 0.5 µs（快取命中） |
| `tuningRules`／`reefRules`／`wreckRules`／`streetRules` 每次 | 12／96／73／31 µs | < 0.5 µs |
| `convertRequires`（旗標條件）每次 | 43 µs | 34 µs |
| 街區的任務標記 `questMarkers` 中位數 | 18.1 ms | 4.6 ms（基準：11.6 → 4.1～6.5） |
| 0ba 基準每步合計中位數（走路＋四個查詢） | 35.8 ms（最大 64、第一步 61） | 28～41 ms（最大 65～128、第一步 51～104）；差不多：這個基準沒涵蓋畫面另外會問的查詢（媒體、能力、部隊列等）與 `snapshot`，剩下的時間主要在 `gridPeople`（見下） |

### 瀏覽器（Playwright、chromium、正式世界蜂巢開局、AI 關、連按 24 步；自己開的 vite，不用 5199／5317）

「按鍵 → 下一個畫面更新（下一幀）」的中位數／最大值，同一台機器、輪流跑：

| | 中位數 | 最大 | 主執行緒長任務（>50 ms）次數／24 步 |
| --- | --- | --- | --- |
| 動工前第一次重現 | 131 ms | 288 ms | — |
| HEAD（改前）4 次 | 87、97、105、105 ms | 143～203 ms | 約 44 |
| 改後 4 次 | 39、42、46、63 ms | 75～127 ms | 6～21 |

中位數的中位數：改前約 101 ms → 改後約 44 ms，目標 < 100 ms 達成；最大值偶爾仍有 90～130 ms 的長任務（機器忙時；剩下的熱點見下）。

## 剩下的熱點與建議

1. **`gridPeople` 每一份狀態呼叫三次**（`gridView`、`counterOf`、`nearbyPeople` 各自排一遍全城的人，其中 `facilityUsesHere`（npcs `roomPeople`）約佔 70%）。這是核心的格子圖（`engine/src/core/grid`）與附近的人的介面：建議核心提供「每個狀態（或每個回合）快取一次 `gridPeople`」，或讓 `nearbyPeople`／`counterOf`／`gridView` 共用同一份。
2. **屬性檢定的被動鏈**：`stat()` → `k.passives`，裝備的 `weightPassives` 每次還要再算兩次 `overweight`（各自再走一遍 `stat`）；`wornPassives` → `productOf` → `readProduct` 每步重讀。建議核心／gear 對 `productOf`／`readProduct` 以內容那一筆身分快取，以及讓 `overweight` 在同一次計算內不重入。
3. **`commitAtomic` 整份狀態 JSON 複製**（交易需要），以及畫面每次 `refresh()` 的整份狀態 `structuredClone`（`snapshot()`）：建議核心提供比整份複製便宜的交易與（或）唯讀凍結的快照。
4. **`mediaView`**：每次三次 `lensesOf`；只有媒體畫面開著才會問，主畫面不受影響。
5. **瀏覽器原生的版面與繪製**（約 40 ms/步 追蹤）：`GridMap.vue` 每次繪製重新建立全部格子的檢視物件；可改成只重算有變的格子，這一輪沒動（效益不確定，要另外量）。

## 需要的介面（核心，這張單不動）

- 什麼：`k.grid.peopleOn` 的回答每個狀態（或回合）只算一次的快取，或 `gridView`／`nearbyPeople`／`counterOf` 共用的入口。為什麼：同一份狀態重複三次、佔每步引擎時間的一半以上。規格出處：dev/adr/0023（附近的人）、NPC_SYSTEM 5.3。
- 什麼：`productOf`／`readProduct` 照內容那一筆快取；`overweight` 在同一次 `stat` 計算內不重入。為什麼：每次屬性檢定與被動效果的來源。規格出處：ITEMS 重量與過載章節（0bf 在改過載，要和它協調）。
- 什麼：交易（`commitAtomic`）不整份 JSON 複製。為什麼：每次提交 60 ms 級。規格出處：CORE_RULES 提交與還原。

## 其他

- 不變式：沒有新的不變式（只快取）。「規則表讀取回傳唯讀的共用物件」若要寫成不變式，編號 (待編號)。
- 驗證結果：引擎 0bh／0ba／layers 72 項全過；M6-quest、M6-npc、M6-people、M7-npc、M7-district、M5-home、M5-media、M6-data-seams、reef、wreck、deep、`tests/data` 共 69 檔 1,866 項全過；UI（world、net、quest、gaps、home、channel、commission）392 項中 2 項失敗，皆不是這張單造成（見下）；`python3 tools/docs/check.py` 0 問題。`npx tsc --noEmit` 與 `vue-tsc --noEmit` 的 src 部分只剩 `engine/src/features/rest/ops.ts(52,110)`（別的單改的，`c.delta` 是 unknown），沒有這張單動的檔案的錯。
- 範圍外已知失敗（不是這張單造成）：`M2-rest-housing`（0au 改了訊息，測試還在等「10 小時」）；`M2-scout.boundary` 在機器忙時逾時（單獨跑過）；UI `tests/world/M2-ui-world.test.ts`「標題寫還有幾件延後的」（`EventDialog.vue` 已是「還有 N 件事稍後會回來」，測試還在等「還有 1 件延後的」，已提交的程式與測試不一致）；UI `tests/quest/M6-ui-quest.test.ts`「失敗再試」在機器負載 24 時逾時（單獨跑過）。
