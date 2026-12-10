# 0f7 自動存檔與「繼續」

## 根因
- `ui/src/stores/saves.ts` 的 `autosave()` 只有讀檔對話框的「現在自動存一次」按鈕會呼叫，遊戲過程中從來沒有人叫它：自動格永遠是空的（「0 個自動存檔」）。引擎的局只在記憶體裡，重新整理就沒了，只剩使用者手動存的那一格（08:00、1 則紀錄）。
- 標題的「繼續」在沒有局時讀「存檔時間最新的一格」（`TitleScreen.vue` 的 `newest`），跟「上次在玩哪一局」無關，所以會跳到別的角色。

## 規格與 Elondia 出處
- 規格 `docs/art/UI.md` 約第 55 行（啟動流程）原本寫「繼續：有局回主畫面，沒有就讀最新的存檔」；讀檔對話框的提示寫「長休之後與抵達一個新的區時各存一次，留最近的兩份」（沒人實作）。
- Elondia（`/home/user/yellow630914/elondiarpg/src/stores/game.ts`）：
  - 進行中的遊戲 `resume`（約 274、316 行）：每次動作 `run()` 後 `saveSoon()`（約 380–440 行），`pagehide` 與 `visibilitychange: hidden` 立刻寫（約 402 行）；首頁「繼續」`continueGame()`（約 969 行）讀的是這一份，不是最新存檔。
  - `autoSave(reason)`（約 910 行）：長休、抵達（約 464–465 行）、讀檔前（約 1006 行）；輪替 `AUTO_SLOTS` 格。
- 規格與 Elondia 不一致：UI.md 的「讀最新存檔」與 Elondia「讀進行中的那一局」不同。依使用者要求以 Elondia 為準，已改 UI.md；沒有最近一局時才退回規格原本的「最新一格」。
- Elondia 另有「讀檔前／開新局前把進行中的局備份進自動格」，這次沒做（見下方未做）。

## 改法（全在 ui/，沒有動 engine.ts）
- `ui/src/stores/saves.ts`
  - 新增 `current`（鍵 `cpp-engine-current-v1`，一格完整存檔）、`currentWarning`、`saveCurrent()`、`flushCurrent()`。沒有主角時不寫（建角中、標題畫面不會蓋掉上一局）。
  - `watch(e.state)`：引擎狀態每換一份就排一次寫入，節流 800 ms（連續動作只寫一次）；`pagehide` 與 `visibilitychange hidden` 立刻寫。
  - `watch(e.feed)`：報告的 action 是 `rest.sleep`（長休）或 outcome 是 `arrived`（抵達）時呼叫 `autosave()`（輪替兩格）。
  - `loadFrom` 多一個 `'current'`。寫不進 localStorage 時不丟例外，`currentWarning` 留原因。
- `ui/src/screens/TitleScreen.vue`：「繼續」先讀 `sv.current`，沒有才退回最新一格；副標寫「接上次玩的：…」；自動存檔計數把最近一局算進去。
- `ui/src/dialogs/SaveDialog.vue`：自動存檔區多一列「最近一局」（可讀取）；提示文字更新。
- `ui/src/App.vue`：setup 時建立 `useSaves()`（store 要先存在，watch 才會跑）。
- `docs/art/UI.md`：啟動流程段改寫。
- `ui/src/stores/saves.test.ts`：新增「最近一局（0f7）」6 個測試。

## 驗證
- ui：`saves.test.ts` 22 過、`tests/flow/0ap-ui-flow`、`tests/creation/M7-fix-creation-start` 30 過。`engine` 的 `npm run layers` 30 過；`tools/docs/check.py` 0 個問題。
- `npx vue-tsc --noEmit`：只有一個錯 `engine/src/features/trade/black.ts(180,59)`（別張單正在改的檔），ui 這邊 0 錯。
- Playwright（AI 關，埠 5437，腳本在 scratchpad `e2e.js`）：建角甲、休息兩次（10:00）、重新整理 → 標題「接上次玩的：第 1 天 10:00」，按繼續回到 10:00、角色是甲。接著建角乙、休息一次（09:00）、重新整理 → 繼續是乙 09:00（甲那份存檔時間較早或較晚都不影響）。截圖在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/shots/0f7/`。current 一份約 130 KB。

## 請測試 session 重驗
1. 建角 → 出門 → 自由行動 → 重新整理 → 繼續：時間與紀錄則數要是重新整理前的。
2. 甲存第 1 格、乙存第 3 格、讀第 1 格（甲）、重新整理 → 繼續是甲。
3. 標題「N 個自動存檔」不再是 0；讀檔對話框的自動存檔區有「最近一局」。
4. 睡一覺、抵達目的地後，自動 1／2 格有新的。
5. 關分頁（不是重新整理）再開也一樣。
6. 私密視窗或空間滿：不當機（目前只有 `currentWarning`，沒有畫面提示，見下）。

## 使用者裁決（第二輪）
- 開新局之前把「最近一局」備份進自動存檔格第一格（`saves.ts` 的 `backupCurrent()`，`watch(e.newGameSeq)`；照 Elondia 的 `backupResume`）。第一格已是同一份資料就不重複存；沒有最近一局不備份。
- 讀別格存檔前不備份（維持現在的行為）。
- 自動格維持兩份。
- 新增 3 個測試（備份、不重複、讀檔不備份、沒有最近一局不備份）；`saves.test.ts` 共 25 過。
- 已知限制：備份用的是最近一局最後一次寫入的內容，開新局前 800 ms 內還沒落地的最後一步不在裡面。

## 未做
- `currentWarning` 還沒有畫面提示（Elondia 是常駐警告條）。建議之後在狀態列顯示。
- 一份約 130 KB，加上三手動格、兩自動格、快速格約七份，離 localStorage 5 MB 有餘裕，長局後紀錄變大要留意。

## 不變式
2979：標題的「繼續」讀的是上次在玩的那一局（最近一局），不是存檔時間最新的格子；有主角的局每個動作之後最晚 800 ms 內、離開頁面時立刻寫進最近一局；沒有主角時不寫。
