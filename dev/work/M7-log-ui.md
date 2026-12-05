# M7-log-ui（日誌的方向、一次畫 30 則、載入更早的紀錄；M7-log-memory 介面的那一半）

- 交給：cpp-ui（只動 `ui/` 與文件；`engine/` 不動，cpp-architect 同時在做 M7-engine-followups-3）。
- 來源：M7-plan 9.32，使用者 2026-12-05 裁決。
  - **EO**：日誌分「新的在最上面」「新的在最下面」，設定裡隨時切換；判定卡永遠放在最新的那一頭，判定時捲過去。
  - **ES 的畫面層**（照 ElondiaRPG `LogView.vue` 的 `PAGE = 30`、`shown`、`slice(-shown)`）：一次只畫最新 30 則，「載入更早的紀錄（還有 N 筆）」再多畫 30 則。**存檔瘦身（封存成精簡紀錄）要改引擎狀態，這張單不做。**
- 規格：UI 3.2（新增「日誌的方向與分頁」）、UI 第 15 節「顯示」頁。
- 不變式：2025～2029、2040～2044（全部用到，沒有保留）。測試：`ui/tests/log/M7-log-ui.test.ts`（25 個）。

## 一、做法

1. **設定 `logOrder`**（`stores/settings.ts`）：`'newTop'`（預設，等於現狀）｜`'newBottom'`。存進 `cpp-ui-settings-v1`，舊存檔沒有欄位、壞值都退回預設（`normalizeOrder`）。設定的「顯示」頁多一列「日誌方向」（兩顆按鈕），切了馬上生效。
2. **`lib/logWindow.ts`**（新，純函式、不 import 任何東西）：`LOG_PAGE`、`windowCount`、`shownAfterLoad`、`olderLeft`、`olderLabel`、`layoutEntries`、`isFollowing`、`anchorShift`。只管擺法與畫多少，沒有遊戲規則；紀錄內容與順序的來源仍是引擎（store 的 `log`，新的在前）。
3. **`LogView.vue`**：
   - 擺法：`layoutEntries` 取最新 `count` 則，newBottom 倒過來。`latest` 插槽放判定卡（newTop 在最前、newBottom 在最後）；按鈕在較舊的那一頭。
   - `count` = `windowCount(總數, shown, 寫作中最舊的那一則的序號)`：寫作中的那一則比視窗更舊就畫到它。序號從 `eng.liveTexts`（引擎的）找，不逐則問 `liveOf`。
   - 載入更早的紀錄：`shown` 加一頁；換局（`eng.state.run`）回到 30。按鈕標 `data-judge-free`（不送行動，判定中不灰）。
   - 捲動：用錨點記住畫面（`takeSnap`），內容變高變矮時（`ResizeObserver`）補回 `scrollTop`。停在最新那頭（`isFollowing`，160px）時錨點是最新那頭的邊，所以新字、新紀錄、判定卡照常看到；往回翻了錨點是畫面上第一則看得到的紀錄，不被拉回；載入更早的紀錄、展開思考、圖載入之後位置不跳。捲動容器每次現找（桌機是 `.logp`、手機 ≤720px 是 `.main`）；在容器上關掉瀏覽器自己的捲動錨定。記錄之後若 `scrollTop` 又被捲過（記錄過期），這一次不補、重記。
   - 打開與換方向：`revealLatest()` 把最新那一頭帶進畫面（已經看得到就不動）。
   - 插圖只問畫出來的 `rows`。
4. **`MainScreen.vue`**：`<JudgingCard />` 從 LogView 外面搬進 `#latest` 插槽（全頁仍只有一張）。`JudgingCard` 本身不改（捲進視野照舊）。

## 二、改了的檔案

新增：`ui/src/lib/logWindow.ts`、`ui/tests/log/M7-log-ui.test.ts`、本工單。
修改：`ui/src/components/LogView.vue`、`ui/src/screens/MainScreen.vue`、`ui/src/stores/settings.ts`、`ui/src/dialogs/SettingsDialog.vue`、`docs/art/UI.md`（3.2、15 的設定表、15.1）、`docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/M7-plan.md`（9.32 EO、ES 的進度）、`dev/work/M7-live-text-ui-2.md`（保留號碼的註記）。

## 三、測試

`ui/tests/log/M7-log-ui.test.ts`：25 個（純函式、設定的存與讀、LogView 的伺服器端渲染順序、寫作中的那一則、MainScreen 的插槽、捲動與錨點的程式結構、沒有寫死色碼）。另跑了相關的 `M7-live-text-ui-2`、`M7-live-text-ui`、`M7-ui-gaps-ai`、`M7-ui-gaps-b`、`M7-district-ui`、`M7-ui-net`，116 個都過。沒有 DOM 的測試看不到實際捲動，所以另外用真瀏覽器看（第四節）。

## 四、真瀏覽器檢查（Playwright + chromium；vite 5391）

截圖在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/log-ui-shots/`（`desk-` 是 1280×900、`phone-` 是 390×800）：1 新的在最上面、2 按鈕在最後、3 載入之後、4 新的在最下面（打開就在最新那頭）、5 按鈕在最前、6 載入之後、7 串流（往回翻、停在底部）、8 新的在最下面的判定卡、9 新的在最上面的判定卡。93 則紀錄、假服務商（慢慢吐字、可以在判定卡住）。量到的：
- 畫 30 則，按鈕寫「載入更早的紀錄（還有 63 筆）」，兩個方向按鈕分別在最後與最前；兩個方向、桌機與手機都沒有橫向捲動。
- 載入更早的紀錄之後，緊鄰按鈕的那一則紀錄距可視範圍上緣的位置前後一樣（桌機 274→274、184→184，手機 85→85、312→312）：不跳。
- 新的在最下面：串流時停在底部會跟著捲（離底 0～1px）；往回翻（scrollTop 200）串流 1.8 秒，第一則看得到的紀錄與位置都沒變。
- 判定卡：新的在最下面時在最新一則之後、新的在最上面時在最前；兩個方向切換都對。
- 沒有 console 錯誤。
發現的事：判定開始時 `JudgingCard` 的平滑捲動（既有行為，`nearest`）會把畫面帶去卡，所以「使用者往回翻」不拉回只適用串流；按下送出本來就是要看判定。桌機中欄的日誌那塊不高（其他面板佔位），一則紀錄約 325px。

## 五、引擎要補的

無。

## 六、待決題（等使用者；目前照「建議」做了）

- EY. 判定開始時是否仍把判定卡捲進畫面（目前照舊：是，即使使用者正往回翻）。選項：(a) 維持／(b) 往回翻時不捲，改在卡上標「新的判定中」。建議：(a)，因為判定是使用者剛按下送出才開始的。
- EZ. 日誌一次畫 30 則、每次加 30 則的數字（照 Elondia）。要不要放進設定？建議：先不放；ES 的存檔瘦身那張單再一起看（那邊有「完整保留最近 N 則」）。

## 七、沒做的

- ES 的存檔瘦身（超過 N 則封存成精簡紀錄、另外打開看）：要改引擎狀態，另一張單，需要 cpp-architect 設計。
- `ui/src/lib` 裡沒有新發現要搬進引擎的規則（`logWindow.ts` 全是畫面的擺法）。
