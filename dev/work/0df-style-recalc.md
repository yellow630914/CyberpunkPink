# 0df：走一步剩下的卡頓（瀏覽器那一側）——樣式重算、每步都算的查詢、音效解鎖

- 交給：cpp-ui（2026-12-10，總指揮派工；接 0cc「還剩的熱點」）。
- 規則：不 commit、不 stash；**遊戲結果不變、畫面外觀與互動不變**；不為審核處理玩家匯入的東西；不變式寫「2891」。

## 目標

0cc 量到走一步之後最大的一塊是瀏覽器自己的樣式重算（街上每步 15～19 ms、約 225 個元素），另有四個每步都重算的查詢（transitView、roomsInfo、homeRules、billPreview，各 1～1.7 ms）和每步一次的音效解鎖。這一張：找出為什麼那些元素每步都被重算、讓沒變的部分不動；四個查詢只在依賴變了才算；音效解鎖只做一次。

## 量法（基準）

Playwright＋chromium（無頭，1280×800），正式世界蜂巢開局（`newGame({ world: 'formal', demo: { on: false } })`）、AI 關；從 pinia 取 `engine` store 開局，`home.exit()` 出門、`quest.skipIntro()` 略過開頭那一幕，到街上（四號塔，13×9，視窗 11×8）。用鍵盤方向鍵一步一步走，每步等兩個 `requestAnimationFrame`，用 CDP 的 `Performance.getMetrics`（RecalcStyleDuration、LayoutDuration、TaskDuration 的差除以步數）與 `Tracing`（`UpdateLayoutTree` 事件的 `elementCount`）取數；另用 `Profiler` 取 CPU 取樣（每 0.2 ms），照呼叫者歸每個查詢的時間。腳本是暫時的，沒有留在倉庫。

四種走法：

- 繞圈（街上來回走 28 步，幾乎不捲動）：看一般的一步。
- 家裡繞圈（24 步）。
- 橫著來回走（`EW`，一路往東走到底、再往西走到底，視窗一直在捲動）：看捲動時的樣式重算。每步另分兩種：按完等 250 ms（讓 120 ms 的位移動畫跑完，是玩家連走時實際的樣子）、不等（連按）。

重現 0cc 的數字：只有「視窗在捲動」時才會出現上百個元素每幀重算；繞圈不捲動時樣式重算只有 0.5 ms。

## 根因

1. **視窗捲動時，每個格子各自 transition `left`／`top`**（`GridMap.vue` 的 `.gm.vp .c`）。視窗往旁邊捲一格，畫出來的 17×13（約 117～221）個格子每一個的 `left`／`top` 都變，各起一個 120 ms 的 transition；每一幀每個元素都要重算樣式、重新排版，再加上棋子與物件。每步樣式重算 30～36 ms（最多一次 246～263 個元素），不在 JavaScript 裡。
2. **`MainScreen` 為了「在不在車上」呼叫 `transit.view()`**：`transitView` 會把每一站的計程車車資（`taxiQuote`、`taxiBlock`）全算一遍，主畫面只取 `.ride`。狀態每步換一份，每步算一次，約 1.1～1.8 ms。
3. **`homeRules`** 每問一次就複製預設表、逐鍵驗證內容（和 0bh 之前的 `tuningRules` 等一樣的毛病，沒有照內容快取）；`roomsInfo`、`residentsOf`、`limitsOf`、`homeView` 等都問它，家裡每步合計約 0.9 ms。
4. **家園畫面的 `rooms`、`stash`、`people` 查詢**沒有 byState：同一份狀態被好幾個元件各問一次（`roomsInfo` 各算各的）。
5. **聲音清單 `audio.manifest()`** 只看內容，卻在每次狀態變（每步）重算一遍並重設播放層的對照表，約 0.3～0.5 ms。
6. **音效解鎖**：量了，**現在就是只做一次**（`audio` store 的 `unlock` 是 `{ once: true }` 的監聽，而且 `unlocked` 之後直接返回；32 步鍵盤，AudioContext 只建一次、`resume` 0 次〔無頭瀏覽器沒有擋自動播放〕）。0cc 寫的「每次按鍵都叫音效解鎖 約 1.2 ms」不是解鎖，這 1.2 ms 實際上是第 5 項那條 watch（清單與音樂候選每步重問）。所以不改解鎖，補一個測試鎖住「只一次」。
7. `billPreview`：見「還剩的熱點」。

## 改了什麼

- `ui/src/components/GridMap.vue`：視窗模式的格子位置固定在整張地圖的座標上（`left = x / w`、`width = 1 / w`，各加原本的縫隙），放進一層 `.pan`（寬高是整張地圖占視窗的幾倍，`transform: translate(-ox / w, -oy / h)`）；捲動只改這一層的 transform，由合成器做 120 ms 的位移動畫（`will-change: transform`）。棋子、物件、區域標籤仍用視窗座標（外觀不變：棋子和格子用同一個 120 ms 線性動畫，淨位移相同）。沒給 viewport 時 `.pan` 是 `display: contents`，格子還是 `.gm` 的格線子項。
- `ui/src/screens/MainScreen.vue`：`ride` 改問 `e.transit.ride()`。
- `engine/src/features/transit/view.ts`、`index.ts`：把 `rideView` 匯出（原本就是 `transitView` 裡算 `ride` 的那個函式，只加 `export`，沒有改行為）。
- `ui/src/stores/engine.ts`：`transit.ride`（byState）；新增 `byStateArg`（同一份狀態、同一個 id 只算一次）用在 `home.rooms`、`home.stash`、`home.people`；`audio.manifest` 照核心（`game.k`）的身分快取，換世界包（`k` 換了）才重算。
- `ui/src/stores/audio.ts`：`refreshManifest` 清單是同一份就不重設播放層。
- `engine/src/features/home/model.ts`：`homeRules` 照內容兩筆（`rest_rule/default`、`home_rule/default`）的物件身分快取，回傳凍結的唯讀物件（和 0bh 的 `tuningRules` 同一個做法；引擎測試全過，沒有地方改它）。
- `ui/tests/world/M7-ui-gridmap-viewport.test.ts`：那一條鎖「格子與棋子用同一個 transition」的原始碼比對改成新的 CSS（格子的動畫搬到 `.pan`）。
- `ui/tests/fix/0df-style-recalc.test.ts`：新測試（10 條，見下）。

## 量改後（同一台機器、同一段時間輪流量；毫秒／步）

這台機器同時有別的 session 在跑，數字有雜訊；比的是同一輪。

### 瀏覽器樣式重算（橫著來回走，視窗一直在捲動）

| | 樣式重算 | 版面 | 主執行緒總時間（TaskDuration） | 單次重算最多元素 |
|---|---|---|---|---|
| 改前，按完等 250 ms（動畫跑完） | 36.6、35.2 | 4.0、4.0 | 76、74 | 246 |
| 改後，按完等 250 ms | 2.4、2.6、2.3 | 3.0、2.6、2.5 | 43、48、43 | 55 |
| 改前，連按（不等） | 30.1、28.3 | 1.9、1.8 | 55.7、53.3 | 263 |
| 改後，連按 | 0.85、0.95、0.95 | 1.1、1.2、1.3 | 21.5、23.5、22.7 | 約 60 |

捲動時的樣式重算約 **35 → 2.4 ms**（約 15 倍），單次重算的元素最多從 246～263 降到 55～60；殘留的是棋子的 `left`／`top` transition 與格子進出視窗那一圈。

### 一般的一步（街上繞圈，幾乎不捲動）

| | 樣式重算 | 主執行緒總時間（TaskDuration） | 呼叫者歸到的查詢（CPU 取樣，28 步每步平均） |
|---|---|---|---|
| 改前 | 0.5 | 28.2、29.5、28.7、27.6 | transitView 1.1、billPreview 0.8、音效清單 0.5 |
| 改後 | 0.5 | 15.7、17.6、26.2（一次雜訊） | transitView 0、billPreview 0.66、音效清單 0.19 |

家裡繞圈（24 步）：主執行緒總時間 29.5 → 17.0、21.2、18.6；`homeRules` 取樣約 0.9 ms → 約 0.03；`roomsInfo` 家園的四處呼叫合計約 1.4 ms → 約 0.25。

## 測試

`ui/tests/fix/0df-style-recalc.test.ts`（10 條，全過）：

1. 視窗往右捲：同一格的 style 不變，只有 `.pan` 的 transform 變。
2. `.pan` 的寬高與格子的位置百分比。
3. 沒給 viewport：`display: contents`、格子沒有 left／top。
4. 動畫在 `.pan`（transform），格子本身沒有 transition（CSS 原始碼）。
5. `transit.ride()` 和 `transit.view().ride` 一樣；同一份狀態只算一次；主畫面問的是它。
6. `audio.manifest()`：同一個核心同一份、走一步不重算、換世界才換、內容一樣。
7. audio store 只在清單換了才重設播放層。
8. `home.rooms／stash／people`：同一份狀態同一處只算一次、不同 id 不互相頂替、狀態換了重算而內容一樣。
9. `homeRules`：同一份內容同一個物件、凍結；換內容換一個；沒有那一筆也共用。
10. 音效解鎖：假的 `window`／`AudioContext`，連按 12 次鍵與點擊，`AudioContext` 只建一次、`resume` 只叫一次。

不變式：2891——「視窗模式的格子位置不隨捲動變，捲動只動 `.pan` 的 transform」「同一份狀態／內容問到的查詢只算一次」「音效解鎖只做一次」。

## 還剩的熱點

- **`billPreview`**（主畫面「進行中」的帳單列，每步 0.7～0.9 ms）：它讀的是整份狀態（每個功能的帳單項目都是 `bill.collect` 掛點回答的），畫面端沒有辦法證明「哪些依賴沒變」，所以沒有快取。建議由引擎端提供依賴的鍵（例如 `bills` 的 `weekKey`：時間的週、錢、各項目來源的版本），或把 `planWeek` 裡每步重建的規則表（`mechRules`、`awayRules`、`curtainRules`、`garage_rules`）照 0bh 的做法照內容快取（約佔一半）。這一張沒做。
- 其他每步都問的查詢（街上）：`questMarkers` 約 0.85、`mediaView` 約 0.55、`diveView` 約 0.3、`statParts`（屬性）合計約 1.5 ms，都是整份狀態的函式，同上沒有快取。
- 棋子（`.tok`）仍然各自 transition `left`／`top`；人多（>30）時可以比照格子搬到合成器，目前每步只有個位數的元素，不動。
- 瀏覽器的繪製與合成（街上每步繪製約 3 ms、合成約 2～3 ms）。
- 引擎走一步本身與 `clone`（0cc 之後約 15 ms 的 JavaScript 裡還佔最大的一塊）。
