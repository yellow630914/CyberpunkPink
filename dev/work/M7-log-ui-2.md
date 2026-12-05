# M7-log-ui-2（日誌封存的介面、一次畫幾則、用量、位置切片照 id；M7-log-memory 介面的那一半）

- 交給：cpp-ui（只動 `ui/` 與文件；`engine/`、`tools/` 不動）。
- 來源：dev/work/M7-log-memory.md 第四、五節；M7-plan 9.32 ES、9.34 EZ（使用者：要放進設定）。
- 不變式：2095～2108（2109 保留），dev/invariants.md「M7-log-ui-2」。測試：`ui/tests/log/M7-log-ui-2.test.ts`（含工單給的驗收測試，名字照建議改成 `settings.s.logKeep`／`logPage`／`logMore`）。

## 一、做法

1. **設定**（`stores/settings.ts`、`dialogs/SettingsDialog.vue` 的「顯示」頁，放在「日誌方向」之後）：`logKeep`（預設 200，範圍與夾值是引擎的 `logKeepOf`，步進 50）、`logPage`、`logMore`（預設 30、**範圍 10～200、步進 5**，`lib/logWindow.ts` 的 `LOG_PAGE_RANGE`、`normalizePage`）。存在 `cpp-ui-settings-v1`，壞值讀回來夾回。`logKeep` 改了馬上 `eng.setLogKeep`；store 的 `build()` 包裝（`withSceneMode`）每次建 Game 再 `g.setLogKeep(logKeepNow)`（開新局、測試內容、換包重建都走它；讀檔不重建 Game，值本來就在）。`logPage` 改了日誌回到最新一頁。
2. **封存的紀錄**：store 的 `archived`（`game.logArchive().entries`）、`archivedRows`（`lib/engineView.ts` 的 `archiveRows`，新的在前，過濾共用 `LOG_HIDDEN_ACTIONS`）。`LogView` 新屬性 `archive`（只有 MainScreen 給）：完整的紀錄畫完（`left === 0`）才接一段 `data-log-archived`，標題「封存的紀錄（N 則）」＋「載入封存的紀錄（還有 N 筆）」（`data-judge-free`，一開始一則都不畫，按一次多畫 `logMore` 則）；newTop 在最後面、newBottom 在最前面（較舊的那一頭）。每一則是新元件 `LogArchiveRow.vue`：時間、地點、玩家那一句、簡述（有正文時；沒有正文時簡述就是正文）、正文、沒過格式檢查（無重寫鈕）、成人／已收回標記、思考（收起來，附該則用量一行）、已畫過的插圖（`figuresOf`）。不畫插圖操作、續寫、重寫、變更列表、隊伍。`loadScenes` 把畫出來的封存列也問進去。
3. **用量**：store 的 `usage`（`game.logUsage()`）；設定「AI 開關」頁在「自動重試」下一行「本局存檔記得到的用量」顯示 `total` 四種 token，說明註明失敗的請求不在存檔裡、完整的帳在 AI 工坊。
4. **等摘要**（選做，做了）：`lib/peopleView.ts` 的 `waitingSummary`（`merged` 有值且字還是「合併 N 筆：」開頭），關係對話框的記憶列標「等摘要」。
5. **位置切片照 id**：`stores/engine.ts` 的場景一步、事件選項與 `HolderPanel.vue` 改記 `latestReportId()`、做完用 `reportsAfter(reports, before)`（`lib/engineView.ts`）。

## 二、改了的檔案

新增：`ui/src/components/LogArchiveRow.vue`、`ui/tests/log/M7-log-ui-2.test.ts`、本工單。
修改：`ui/src/stores/engine.ts`、`ui/src/stores/settings.ts`、`ui/src/lib/engineView.ts`、`ui/src/lib/logWindow.ts`、`ui/src/lib/peopleView.ts`、`ui/src/components/LogView.vue`、`ui/src/components/contract/HolderPanel.vue`、`ui/src/screens/MainScreen.vue`、`ui/src/dialogs/SettingsDialog.vue`、`ui/src/dialogs/RelationsDialog.vue`、`ui/tests/log/M7-log-ui.test.ts`（三條原始碼比對跟著改）、`docs/art/UI.md`（3.2、15 設定表）、`docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/M7-plan.md`（9.32、9.34）。

## 三、測試

`ui/tests/log/M7-log-ui-2.test.ts` 25 條；跑了 `tests/log`、`tests/ai`、`tests/gaps`、`tests/scene`、`tests/contract`、`tests/wire`、`tests/people`、`tests/world`、`tests/followups`、`tests/fixui`、`src/stores`：892 條全過；`vue-tsc --noEmit` 沒有錯；`python3 tools/docs/check.py` 0 個問題。

## 四、真瀏覽器（Playwright，vite 5392，已關；deviceScaleFactor 2）

截圖在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/log-ui-2-shots/`（`desk-` 1280×900、`phone-` 390×800）：兩個方向各三張（封存標題、載入之後的封存列、思考展開）、設定「顯示」頁、「AI 開關」頁的用量行。做法：假服務商跑 130 步、把最舊 80 份報告改寫成封存的紀錄塞進存檔再 `load`（引擎在這個固定內容的局裡沒有自己整理，見第六節 HC）。量到：兩個方向封存標題在完整紀錄之後／之前、封存裡沒有工具列、桌機與手機都沒有橫向捲動、console 沒有錯誤。

## 五、引擎要補的

無。ui/src/lib 裡沒有新發現要搬進引擎的規則（這張單只讀過 `logWindow.ts`、`engineView.ts`、`peopleView.ts` 的相關部分）。

## 六、待決（等使用者；目前照「建議」做了）

- HB. 封存的紀錄一開始要不要先畫第一頁：現在完整的紀錄畫完後只露標題與「載入封存的紀錄」按鈕，按了才畫（避免「載入更早」一下子連封存一起灌進來）。(a) 維持／(b) 一露出就畫第一頁。建議 (a)。
- HC. （給 cpp-architect，非使用者）真瀏覽器裡用固定內容的測試局跑 134 份報告、保留數 50，`save()` 沒有整理（`savedReports` 134、封存 0），沒有 `log.archive_skip` 以外的線索可看：可能被 `archiveBlock`（活動進行中）或保護名單擋下，請引擎那邊確認這個局為什麼不整理，免得實機永遠封存不到。
- HD. 用量那一行放在「AI 開關」頁（沒有另開用量統計頁，用量統計在 AI 工坊）。建議維持。
