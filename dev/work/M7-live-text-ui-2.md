# M7-live-text-ui-2（判定中全部灰掉並說原因、戰鬥／場景／事件視窗的即時正文；M7-live-text 的介面續單）

- 交給：cpp-ui（只動 `ui/`；引擎與外殼不動，架構師同時在做 M7-engine-followups-3）。
- 目標：
  1. 主畫面以外所有「送行動給引擎」的入口，判定中一律灰掉並寫原因（`e.judgeWhy`，引擎的 `JUDGING_BLOCK`）。
  2. 戰鬥、成人場景、事件與任務視窗也看得到即時正文（串流、游標、停止、重寫、思考），共用 `LogLiveText`。
  3. 畫面層的自動測試（假服務商）；真瀏覽器檢查並截圖；補 Gemini 非串流的測試。
- 規格出處：AI_TASKS 2.9 節、UI 3.1、3.2 節、`dev/work/M7-live-text.md` 第五節（「介面還缺什麼」）、dev/adr/0032、M7-plan 9.28 ③。
- 最高準則（dev/project.md）：不審核。正文與思考原樣顯示、原樣存，只有既有的年齡限制。
- 不變式：1964～1969、2020～2024（2025～2029 後來由 M7-log-ui 使用）。測試：`ui/tests/ai/M7-live-text-ui-2.test.ts`（31 個）。

## 一、做法（三層）

1. 知道自己是行動的元件，自己綁 `e.judgeWhy`（宣告式、可以用 SSR 測）：`aria-disabled`、`title`、點了吐司說原因、處理函式先擋。
2. `ReasonButton` 統一跟著 `judgeWhy`；不送行動的畫面（編輯器、生圖、AI 工坊、來源編輯、開新局、指南）明說 `free`。
3. 執行期安全網 `ui/src/lib/judgeLock.ts`（`App.vue` 安裝）：判定連續 250ms 之後，把散在各處的普通按鈕標 `aria-disabled`，捕獲階段擋點擊並吐司原因。免鎖：`[data-judge-free]`、tab、`aria-pressed／selected／expanded／haspopup`、`summary`、`a[href]`。`data-judge-free` 標在：對話框標頭、狀態列、工具列、手機底部分頁列、地圖、判定卡、正文的操作、原因條。
   - 偏離「一顆一顆接」：全專案約 675 個 `@click`、173 個改狀態的動作，逐顆接容易漏；所以明確的入口自己接，其餘交給安全網（見待決 ES）。

## 二、接了哪些入口

- 地點與附近的人：`HereOptions`、`PersonRow`（走過去）、`MainScreen` 出口與自由行動。
- 事件視窗 `EventBody`：選項、自由行動、輸入框、掃描；結果卡與「開場」顯示即時正文（`event.openReport()`）。
- 任務視窗 `QuestDialog`：選項、動作、繼續；結果卡顯示即時正文（`questResult.report`）。
- 戰鬥：`useBattle`（`reasonOf`、`submit`、`settle`、`retry`）、`BattleBoard`（結束回合、動作、結算、重開；每回合一小段正文）、`SpoilsPanel`、`DefeatPanel`（`defeatStoryId`）、`SceneGate`。
- 成人場景：`AdultSceneScreen`、`SceneActions`、`SceneDebrief`（整場正文即時顯示；`Debrief.report`）。
- 輿論戰：`OpinionScreen`、`OpHand`。
- 原因條 `JudgeNote`：主畫面以外的全頁與疊在上面的對話框才顯示。

## 三、改了的檔案

新增：`ui/src/lib/judgeLock.ts`、`ui/src/components/JudgeNote.vue`、`ui/tests/ai/M7-live-text-ui-2.test.ts`。
修改：`ui/src/App.vue`、`ReasonButton.vue`、`HereOptions.vue`、`LogLiveText.vue`（`showText`、思考框跟著捲到底）、`LogView.vue`、`JudgingCard.vue`、`EventBody.vue`、`QuestDialog.vue`、`people/PersonRow.vue`、`MainScreen.vue`、`GridMap.vue`、`Dialog.vue`、`StatusBar.vue`、`ToolRow.vue`、`lib/useBattle.ts`、`lib/engineView.ts`、`lib/afterBattleView.ts`、`lib/scene/sceneView.ts`、`combat/{BattleBoard,DefeatPanel,SpoilsPanel,SceneGate}.vue`、`scene/{SceneActions,SceneDebrief}.vue`、`AdultSceneScreen.vue`、`OpinionScreen.vue`、`opinion/OpHand.vue`、`stores/engine.ts`（只加 `event.openReport()` 與 `questResult.report`，不加規則）；`<ReasonButton free` 加在 13 個檔案。
文件：`docs/art/UI.md`、`docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/M7-plan.md`。

## 四、真瀏覽器檢查（Playwright + chromium；vite 5319）

截圖在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/live-text-shots/`：判定卡（01）、判定中開背包看原因條與灰掉的按鈕（02）、串流（03）、思考展開（04）、手機 390px（10–13 phone）、減少動態（10–13 reduced）。
發現並修好：
- 手機底部分頁列（地圖、紀錄、這裡、工具）被安全網鎖住，判定中切不了分頁 → 分頁列標 `data-judge-free`。
- 寫作中的思考框長出新行不會跟著捲、展開時停在最前面 → 跟著捲到底（使用者往上翻就不拉回）。
- 瀏覽器內假服務商要用 `testContent` 才會接上，用示意世界時被忽略（只影響截圖腳本）。
減少動態：游標、判定卡圓點動畫皆為 none；原因條淡入縮到 0（保留延遲，避免閃一下）。手機與桌機皆無橫向捲動。

## 五、引擎要補的

無。`liveOf`（`key` 或 `report`）與 `judgeWhy` 已經夠用。觀察：`battleAct` 是同步的、不經 `busy`，戰鬥中真正會判定的只有結算（`finishBattle`）。

## 六、待決題（等使用者；目前照「建議」做了）

- EV. 判定鎖用「明確入口自己接 + 執行期安全網」而不是逐顆接。建議：維持；若要逐顆接，另開一張。
- EW. 編輯器、生圖、AI 工坊、來源編輯、開新局、指南的按鈕不鎖（不送行動給引擎）。建議：維持。
- EX. 判定中點被鎖的按鈕：吐司說原因；非主畫面另有固定的原因條。建議：維持。

## 七、沒做的

- 沒有逐顆檢查每一個對話框的每個普通按鈕（交給安全網）；`ui/src/lib` 裡沒有新發現要搬進引擎的規則。
- 真瀏覽器沒有接真服務商（用頁內假服務商）。
