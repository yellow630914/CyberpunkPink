# M7-ts-ui（M7-plan 第 44 張；cpp-ui；2026-12-04）

- 目標：蜜腺療養院的診所對話框（`ClinicDialog`）多「身體療程」與「手術」兩個分頁；角色頁看得到療程的進度與狀況（可以停）；成人分頁的私處照器官顯示；`stores/engine.ts` 多一個 `bodywork` 物件轉接引擎。版面照 UI.md 8.5。內容篩選多「性別流動」一項。
- 前置：第 42 張 M7-ts-bodywork（`features/bodywork`）、第 43 張 M7-ts-data（規則表、療養院的 `bodywork` 欄位、事件）。ADR 0024 文末「實作補記：M7-ts-bodywork」與「M7-ts-data」。
- 規格出處：UI 8.5（本張補實作）、CHARACTER 1.2～1.4、DATA 第 8 節末、DECISIONS「M7 第四批裁決」Q30～Q38、LEWD_SYSTEM 第 9 節（篩選）。
- **最高準則（使用者原話）**：「不要因為審核，處理任何玩家匯入的東西」；內容篩選是玩家的偏好，不是審核。全員成年；不寫血腥、不寫懷孕、不寫手術的過程。

## 範圍

1. **`stores/engine.ts` 的 `bodywork`**（只轉接，從 `@engine/src/features/bodywork` 匯入，不碰內部檔）：
   - 讀：`view()`（`bodyworkView`，沒有主角是 null）、`running()`（`readBodywork` 的 `course`：每格的 `steps`，只用來顯示「第 N／M 次」）、`sheet()`（核心的 `bodyOf`：現在的器官、十四欄存的值、私處）、`current(field)`（核心的 `bodyValue`：沒存的照預設）、`rule()`（`bodyworkRule`，只用來顯示「休養 N 天」「最多 N 格」這種規則表上的數字）。
   - 報價：`quote(cells)`（`courseQuote`）、`surgeryQuote(plan)`。回傳物件或引擎的原因句。
   - 動作（都回傳 `string | null`：被擋回引擎的原因，成功是 null）：`course(cells, pay?)`、`stop()`、`receptor(pay?)`、`surgery(plan, pay?)`；各配一個 `*Block`（問引擎「現在做不做得了」，含錢不夠；做法是照做一份草稿看丟不丟 `ActionBlocked`，不提交）。
   - `lastSummary()`：最近一份 `bodywork.*` 報告的 `outcome.summary`（按鈕做完之後的提示用）。
   - `body.clinicGate()`：腳下是療養院（`bodyworkHere` 不是 null）也算開得了。
2. **ClinicDialog**：
   - 分頁多「身體療程」（`course`）與「手術」（`surgery`）；只在 `view().here` 不是 null 時出現；手術分頁再看 `view().surgeryOffered`（篩選關掉時整個不出現，不自己判標籤）。
   - 站在療養院但不是診所（`clinic` 欄位沒有）時，只有這兩個分頁（沒有「誰來做」那一列與義體的分頁）。
   - 深連結參數：`tab=course|surgery`、`cells=欄位:值,欄位:值`（預選的療程格子，測試與截圖用）、`organs=penis,vulva`（手術預選）。
3. **「身體療程」分頁**（`components/body/CoursePanel.vue`）：
   - 沒有療程：十四格照 `BODY_PARTS` 分七組；每格一個勾、現在的值（`current`，沒存的是預設；形狀類沒存寫「（沒存）」）、目標值的下拉（值照 `BODY_FIELDS`；已經是現在那一格的選項灰掉）。勾幾格由引擎的報價決定對不對（原因句在報價卡上，不自己數）。
   - 右邊報價卡（`QuoteCard`）：每格的級數與小計、折扣、總價、長完要幾天、開始那天待多久（`CourseQuote` 的 `cells`、`mult`、`price`、`days`、`minutes`）；付款方式帳戶／現金二選一，預設帳戶；一次付清，沒有分期；按鈕「開始療程」，擋住的原因逐字是引擎的（`quote` 回字串或 `courseBlock`）。
   - 要驗受體（`view().receptorNeeded`）：最上面一列「先驗受體」，價錢與時間用規則表的 `receptor`，按鈕「驗受體」；驗過就消失。有「第一次做療程，要先驗受體。」時報價卡擋住的原因就是這一句。
   - 療程進行中：改成進度（`CourseProgress.vue`）：每格寫開始時的值、現在的值、目標值；已經長了幾次、共幾次（共幾次 = 療程每一格的級數 `steps` 裡最大的；讀 `readBodywork(state).course`，`bodyworkView` 目前沒給這個數，介面只取最大值、不算別的，見回報）、下一次與全部結束的時刻（`nextAt`、`endsAt`，遊戲總分鐘，用核心的 `fromMinutes` 與 `formatTime`）；「停止療程」按鈕，按下先出確認「停下來不退錢，已經長的會留下來」，再按「確定停止」才做。
4. **「手術」分頁**（`components/body/SurgeryPanel.vue`）：
   - 上面寫現在的器官（陰莖、陰部、兩者都有）；下面兩個勾（陰莖、陰部）選做完之後的組合；新裝的器官（現在沒有的）才出現大小與類型的下拉（選項是核心 `ORGANS`）。
   - 報價卡：種類（裝、拆、換）、價錢（不打折）、手術時間、術後休養天數（規則表）、**做完之後的性別**（`SurgeryQuote.gender`，用核心的 `genderLabel`；只顯示，不給選）。按鈕「做手術」，擋住的原因逐字是引擎的（療程進行中、術後休養中、義體擋、好感不夠、要先選大小與類型）。
   - 術後休養中（`recoveryUntil`）：上面一行「術後休養到 第 N 天 hh:mm」。
5. **角色頁**：
   - 角色卡（左欄）：療程進行中多一列「長合中・第 N／M 次」與「停止療程」鈕（不必在療養院，走 `stop`，同樣先確認）；術後休養中多一列「術後休養・到…」。兩者只用在描寫，沒有數值。
   - 身體分頁多「體態」一塊（`components/body/BodyShape.vue`）：十四格現在的值；療程進行中，有在長的格子旁標「長合中 第 N／M 次」。
   - 成人分頁的私處：器官照 `sheet().organs`（明寫了照器官、沒寫照性別，是核心的 `organsOf`）；選項群組、組字都照器官；面板加 `data-organs`。
6. **內容篩選**：`ui/src/lib/engineView.ts` 的 `FILTER_TAGS` 加 `filterFluid: ['tendency:性別流動']`；`FILTER_ORDER`、設定的預設（`stores/settings.ts`）一起加；名字「性別流動」，說明寫「關掉時，手術分頁不出現，標了這個題材的事件與傾向的選項也不出現」。
7. **示意世界包**：`data/districts.ts` 的刀巷多一處「蜜腺療養院」（服務「身體療程與手術」開診所對話框）；`data/demo/world.ts` 的設施種類多 `fac_sanatorium`（`therapy` 與 `bodywork: {}`）。
8. **版面**：手機（390）與桌機（1440）；顏色、間距、斷點用設計代幣；不寫死色碼。

## 不做

- 療程每天的系統紀錄（「療程第 N 天」）不顯示（M7-plan 9.4 的 U，暫定）。
- 立繪框的「身體變了，要重畫嗎？」是第 38 張（M7-ui-image-b）的事，這一張不動。
- 不碰 `engine/**`；不在介面算價錢、天數、好感門檻、性別、能不能做。
- 不做 NPC 的療程、分期、退錢。

## 驗收

- `ui/tests/body/M7-ts-ui.test.ts`（原本在 `tests/pending`，全過後搬過來）：store 轉接與引擎相同、分頁的出現與消失（療養院、診所、篩選關掉）、療程的報價與原因句逐字相同、受體、進度與停止、手術的報價與性別、擋住的原因、角色卡與體態與成人分頁、篩選設定、示意世界包有療養院、原始碼沒有寫死的價錢與天數與色碼。
- `npx vitest run tests/body tests/pending/M7-ts-ui.test.ts`（做完搬走後只跑 tests/body）、`npx vue-tsc --noEmit`、`python3 tools/docs/check.py`。不跑全套。
- 截圖（1440 與 390，deviceScaleFactor 1）：療程選格與報價、進度、手術、角色卡的狀況與體態。

## 完成時回報

- 暫定與等使用者：見 UI.md 8.5「還沒定」；性別流動標籤 id（M7-plan 9.7 的 AA）；`privateOptions` 不吃器官（引擎給 `organs` 參數會更乾淨）。
