# 0dj：走一步之後每步都重問的查詢（帳單預覽的規則表、媒體視圖、小隊列的衍生數值）與棋子的動畫

- 交給：cpp-architect（2026-12-10，總指揮派工；接 0df「還剩的熱點」）。
- 規則：不 commit、不 stash；**遊戲結果不變、畫面外觀與互動不變**；不為審核處理玩家匯入的東西；不變式寫「(待編號)」。
- 不碰：`engine/src/shell/`（0cw）、`features/quest/`、`world/`、`gear/`、`fixer/`、`enemies/`、`core/battle/`、`combat/`、`netcombat/`（別張單）、`dev/invariants.md`、DECISIONS、待修清單。`ui/src/stores/engine.ts` 只改 `partyRows` 一個查詢（0dg 也在動這個檔）。
- 設計決定：`dev/adr/0096-規則表凍結的複本frozenCopy-被動效果整份狀態重用reuseAll與隔離isolate-嚴格模式命中重算-承受層數只算耐受-棋子改transform.md`（編號待總指揮確認）。

## 目標

0df 量完之後，主畫面走一步剩下的每步查詢：`billPreview`（`planWeek` 每步重建 `mechRules`、`awayRules`、`curtainRules`、garage_rules）、`questMarkers`（約 0.85 ms）、`mediaView`（約 0.55）、`diveView`（約 0.3）、`statParts`（合計約 1.5）；以及棋子 `.tok` 的 `left`／`top` transition。規則表照 0bh 依內容身分快取（回傳凍結物件）；整份狀態的視圖若要重用，只能用證明得了的鍵（狀態物件身分），不猜依賴。

## 量法

兩種，都在同一台機器、同一段時間輪流量改前（工作區複本，我改的檔換回 HEAD）與改後；這台機器同時有別的 session 在跑（負載約 11），數字有雜訊，比的是同一輪。量法腳本是暫時的，沒有留在倉庫。

1. **瀏覽器**（照 0df）：Playwright＋chromium（無頭，`chromium.launch()` 不帶參數），正式世界蜂巢開局、AI 關；`home.exit()`、`quest.skipIntro()` 到街上（四號塔）。
   - 繞圈 28 步（幾乎不捲動）：CPU 取樣（每 0.2 ms），照呼叫者歸每個查詢的時間；`Performance.getMetrics` 的 TaskDuration。
   - 橫著來回走（EW，視窗一直在捲動），按完等 250 ms 與連按兩種：`Performance.getMetrics`（RecalcStyleDuration、LayoutDuration）與 Tracing 的 `UpdateLayoutTree.elementCount`。
2. **node 基準**：`engine/tests/bench/step-queries.bench.test.ts`（新的，不進主套件）。同樣的開局，在街上繞 28 步，每步量 `billPreview`、街區的 `questMarkers`、`mediaView`、`diveView`、小隊列的四個衍生數值、`gridPeople`，每個重複 5 次取中位數。跑法（在 `engine/`）：`npx vitest run --config vitest.bench.config.ts tests/bench/step-queries`；`BENCH_OUT=<檔案>` 寫 JSON。

## 根因

1. **`billPreview` 的規則表**：`planWeek` 每步都問 `mechRules`（裡面再讀一次 garage_rules）、`curtainRules`、`awayRules`，每一個都從預設表複製一份、逐鍵驗證內容（0bh 之前 `tuningRules` 的同一個毛病）。改前剖析：`mechRules` 37%、`curtainRules` 24%、`readGarageRules` 17%、`awayRules` 2.5%（`billRules` 6%、`readHome` 5%）。
2. **`mediaView`**：86% 在衍生數值（`statParts`）與被動效果。它一次問好幾個人好幾個數值，每一個數值都把那個人的被動效果從頭算一遍（每一次都走 gear 的超重判斷、所有來源）；`mediaRules` 6.7%（也沒照內容快取）。
3. **小隊列（畫面的 `partyRows`）**：每個人四個衍生數值（生命上限、感載上限、承受層數、痛覺），同 2 每一個都重算被動效果；其中 lewd 的承受層數（`afterglow_cap` 的 provider）每次用 `bridgeOf` 把四項橋參數的衍生數值都算一遍，只取耐受那一項（`bridgeOf` 佔這一段的 51%）。
4. **棋子**：`.tok` 各自 transition `left`／`top`，捲動與走一步的那 120 ms 每一幀都要重算樣式、重新排版。
5. `questMarkers`、`diveView`：見「還剩的熱點」（根因在不能改的目錄，或量不到改善）。

## 改了什麼

- `engine/src/core/util/clone.ts`：新增 `frozenCopy(v)`＝`structuredCopy` 一份再深層凍結（快取的規則表和內容那一筆、內建預設不共用任何一層）。
- `engine/src/features/mech/model.ts`、`curtain/model.ts`、`away/model.ts`、`media/model.ts`：`mechRules`（含 garage_rules 那一半）、`curtainRules`、`awayRules`、`mediaRules` 照內容那一筆（`<kind>/default`）的物件身分快取（`WeakMap`），沒有那一筆時共用一份；回傳凍結的唯讀物件（0bh 的做法）。原本的建構邏輯原封不動搬進 `build*Rules`。引擎裡沒有地方改這四個的回傳值（相關測試 1540 項全過）。
- `engine/src/core/rules/passive.ts`（`PassiveRegistry`）：
  - `reuseAll(state, fn)`：和 0cc 的 `reuse` 一樣，但這一份狀態的**每一個人**都算：fn 執行期間，同一份狀態物件、不帶 tracks、計算深度和開這一層時一樣的 `of()` 只算一次。
  - `isolate(fn)`：fn 執行期間外面開的 `reuse`／`reuseAll` 都不用（隔離層）；給「在沒有人正在算被動效果時開關、又會讓來源讀到不一樣」的模組層級守門用。
  - 嚴格模式（`k.strict`）下，每一次命中都用本體 `build()` 重算一次比對，對不上就丟錯（抓「包起來的那一段裡狀態被改了、或守門沒隔開」）；重算不經 `compute()`，0cc 數的「真的少算了幾次」不受影響。
  - 先比深度表的人數，一樣才組 depthKey 的字串（`reuseAll` 底下每一次 `of()` 都要比）。
- `engine/src/core/grid/facility.ts`：`facilityUsesHere` 的重入守門 `depth` 開著的那一段用 `k.passives.isolate` 包住。
- `engine/src/features/media/view.ts`：`mediaView` 包 `k.passives.reuseAll(state, …)`（本體搬進 `buildMediaView`）。
- `engine/src/features/lewd/model.ts`、`index.ts`：新增 `bridgePowerOf(k, state, actor, param)`，只算一項，等於 `bridgeOf(...)[param].power`；`afterglow_cap` 的 provider 改用它（bridge 條件、`unit.ready` 沒動）。
- `ui/src/stores/engine.ts`：只改 `partyRows`，整個隊伍包 `game.k.passives.reuseAll(s, …)`（`s` 是 byState 那一份狀態）。
- `ui/src/components/GridMap.vue`：棋子改用 `tokBox`：`left: 0; top: 0`（CSS），寬高一格，位置用 `transform: translate((x − ox) × 100%, (y − oy) × 100%)`（平移自己寬高的幾倍）；`.tok` 的 transition 改成 `transform`。停下來的位置和以前的 `left = (x − ox) / vw` 數學上相同；`prefers-reduced-motion` 照舊不動畫。
- `ui/tests/world/M7-ui-gridmap-viewport.test.ts`：棋子位置與 `.tok` CSS 的兩條斷言改成新的寫法。
- 試過、還原的：`diveView` 包 `reuseAll`。它只問一個數值（頂層一次 `of()`），包了反而多付比對的成本（node 中位數 0.09～0.11 → 0.14 ms），已還原。

## 量改後（毫秒／步）

### node 基準（中位數，5 輪輪流）

| 查詢 | 改前 | 改後 |
|---|---|---|
| billPreview | 0.35～0.44 | 0.06～0.07 |
| mediaView | 0.35～0.46 | 0.08～0.10 |
| 小隊列的四個衍生數值 | 0.36～0.46 | 0.07～0.09 |
| questMarkers | 0.43～0.54 | 0.41～0.52（沒改） |
| diveView | 約 0.1 | 約 0.1（沒改） |
| gridPeople | 1.3～1.8 | 1.3～1.8（沒改） |

### 瀏覽器，街上繞圈 28 步（三輪，改前 → 改後）

| | 改前 | 改後 |
|---|---|---|
| partyRows（呼叫者歸到的） | 4.08、3.42、1.97 | 1.51、0.51、0.92 |
| bills.preview | 1.63、0.64、1.13 | 0.27、0.24、0.48 |
| media.view | 2.15、3.85、2.70 | 0.55、0.66、0.25 |
| statParts 合計 | 6.7、6.6、5.6 | 3.3、2.1、2.5 |
| quest.markerSet | 1.41、1.17、1.81 | 0.73、1.26、0.83（沒改，雜訊） |
| 主執行緒總時間（TaskDuration） | 71.7、68.0、71.4 | 67.5、67.0、58.6 |

### 瀏覽器，橫著來回走（視窗一直在捲動）

| | 版面（Layout） | 樣式重算 | 每步重算的元素合計 | 主執行緒總時間 |
|---|---|---|---|---|
| 改前，按完等 250 ms | 3.01、2.78 | 2.79、3.49 | 54.6、55.5 | 84.6、87.1 |
| 改後，按完等 250 ms | 1.03、1.03 | 2.89、2.69 | 49.3、49.2 | 76.8、78.2 |
| 改前，連按 | 1.42、1.50 | 1.08、1.45 | 27.5 | 64.9、64.6 |
| 改後，連按 | 0.76、0.75 | 1.46、1.05 | 27.6、26.2 | 60.6、62.2 |

棋子搬到合成器之後，動畫那 120 ms 不再每幀重新排版（版面約 3.0 → 1.0 ms）；樣式重算的元素數幾乎沒變（棋子只有個位數；單次最多仍是 82 個元素，剩下的沒再細分，大概是格子進出視窗那一圈與別的元件）。

## 測試

- `engine/tests/features/0dj-step-queries.test.ts`（35 條，全過）：
  1. 四個規則表：同一筆同一個凍結的物件、沒有那一筆共用一份、空的一筆等於預設但不是同一個物件、寫了的欄位蓋掉預設、內容那一筆與內建預設（含 `DEFAULT_GARAGE_RULES`）不被凍結不被改、改回傳值丟錯；`mechRules` 的 garage 那一半也在。
  2. `frozenCopy`：等於 `structuredClone`、深層凍結、不和來源共用、來源不被凍結。
  3. `reuseAll`：每個人在開層時的深度只算一次、結果一樣、回的陣列是新的；不同的狀態物件、帶 tracks、繞回來的照算；fn 丟錯時層會收掉；和 `reuse` 巢狀。
  4. `isolate`：外面的層在裡面不用、裡面算的不記到外面、裡面自己開的照常；沒有任何層時直接執行；`facilityUsesHere` 的 `depth` 那一段用 `isolate` 包住（原始碼）。
  5. 嚴格模式：包起來的那一段改了狀態，命中時丟錯；不嚴格照用記下的；命中的重算不算進 `compute` 的次數。
  6. 正式世界走幾步（嚴格模式）：`mediaView`、隊伍每個人的全部衍生數值、屬性、`statParts`、被動效果，包與不包逐項一樣；被動效果真的少算。
  7. `bridgePowerOf`：四項、各種基本值與來源，等於 `bridgeOf` 的效力；承受層數 = 3 + ⌊耐受效力 ÷ 每層⌋；沒有橋、沒有這個人是 null。
  8. **模組層級可變狀態的清單**：掃 `engine/src` 最外層的 `let` 與空的 `new Set／Map／WeakSet／WeakMap`，每一個都要寫明它為什麼不會讓 `reuse`／`reuseAll` 的結果和不包不一樣（`*_DEFAULT`、`*_BY_ENTRY` 照名字放行）；清單裡也不能有已經不存在的。之後誰加了新的模組層級狀態，這一條會失敗，提醒要不要用 `isolate`。
- `ui/tests/fix/0dj-step-queries.test.ts`（7 條，全過）：
  1. 同一個種子的兩局，一局 `reuseAll` 照常、一局換成直接跑：開局、走幾步、受傷之後 `partyRows` 每一列都一樣；包的那一局被動效果算的次數比較少；原始碼的 `partyRows` 包 `reuseAll`。
  2. GridMap 棋子：style 沒有 `left`／`top`，只有一格寬高與 transform；捲動時同一個棋子只有 transform 變；停下來的位置（平移 × 寬）等於以前的 `left`／`top`（視窗中間、兩個邊、地圖比視窗小、沒給 viewport）；`.tok` 的 transition 只動 transform、別的 `.tok` 規則不碰 transform、`prefers-reduced-motion` 照舊。
- 另跑過：`ui/tests/world/M7-ui-gridmap-viewport.test.ts`（8 條）；引擎 0ba、0bh、0cc、M4-core-passive、grid 三份、M2-lewd、M2-bills（含邊界）；mech／curtain／away／media／gear／dive／lewd／M2-closeout／scene-sync 與 `tests/data` 的規則表測試（54 個檔、1540 項）；`tests/smoke`＋`tests/core`（104 個檔、2199 項）。

不變式（2908～2911）：

- 2908「`k.passives.reuse`／`reuseAll` 包起來的那一段，結果和不包完全一樣；嚴格模式下每一次命中都重算比對。會在沒有人正在算被動效果時開關、又會讓來源讀到不一樣的模組層級守門，要用 `k.passives.isolate` 隔開；模組層級的可變狀態都列在 0dj 的清單裡。」
- 2909「規則表的讀取照內容那一筆的物件身分快取，回傳凍結的唯讀物件；內建預設與內容那一筆不被凍結。」（0bh 已有的那一條擴到 mech／curtain／away／media）
- 2910「畫面包 `reuseAll` 的查詢，結果和不包完全一樣。」
- 2911「棋子的位置用 transform 平移，停下來的位置和以前的 left／top 相同。」

## 還剩的熱點

- **`questMarkers`**（node 約 0.45 ms、瀏覽器 0.7～1.3）：`startBlock → questOf → peekStore → readStore`，每條任務線都重讀一次任務的 store（約 35%），另有 `requiresWhy`／`explain`。在 `features/quest`（這一張不能改）：建議 `questMarkers` 一開始讀一次 store 傳下去，或照狀態物件身分快取 `readStore`。
- **`diveView`**（約 0.1 ms）：`ownsDeck` 那一次衍生數值的被動效果、gear 的 `gearRules` 每次重建（diveView 自身時間的 15%）、`homeAccess → readHome`、`conditions`。包 `reuseAll` 沒有好處（只有一次頂層 `of()`）。
- **gear**：`overweight`／`gearRules`／`wornPassives` 是每次算被動效果的大宗；`gearRules` 沒照內容快取（gear 這一張不能改），照 0bh 的做法可以再省。
- **`syncRuleOf`**（核心 `core/rules/sync.ts`）：合約寫「回傳的是新的一份」，呼叫的地方 31 處，要改成凍結得逐一確認沒有人改它。
- **`billRules`**：`tests/features/M2-closeout.test.ts` 會改它的回傳值（`rules.debt_pay.eden = 'cash'`），要先改那個測試才能照 0bh 快取。
- 其他每步都問的畫面查詢：audio 的 `music` 約 0.85、`home.listings` 約 0.75、log 的 computed 約 1.1 ms。
- 引擎走一步本身約 5～8 ms（node），瀏覽器的繪製與合成。

## 完成時回報

改的檔（上面「改了什麼」）、前後數字（上面兩張表）、測試結果、還剩的熱點；ADR 編號 0096 請總指揮確認。
