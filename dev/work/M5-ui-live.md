# M5-ui-live

- 交給：cpp-ui（sonnet）
- 目標：直播的畫面接上引擎：疊在戰鬥、成人場景、委託副本上的頂列與目標小窗（活動直播），和主畫面開的時段直播對話框；觀看數、熱度、目標、亮點、打賞都讀引擎，彈幕留在畫面當氣氛；舊的 `LivePanel` 假邏輯拿掉。
- 規格出處：docs/art/UI.md 1.1 節「怎麼分」那一條（直播是通用的容器：頂部單獨一行、彈幕飄過、目標的浮動小窗、手機版）、6.3 節（照 MEDIA 讀：沒有「日常」模板，V55）；MEDIA 1.2、1.3 節；EVENTS 4.11 節；dev/adr/0020 第三、十二節、V21～V28；dev/work/M5-live.md、M5-live-slot.md 的匯出；dev/work/M5-core-seams.md（`Game.undoBlock`）。
- 可以改的路徑：`ui/src/components/LivePanel.vue`、`ui/src/components/combat/LiveWindow.vue`、`ui/src/dialogs/LiveDialog.vue`、`ui/src/components/combat/BattleBoard.vue`、`ui/src/screens/AdultSceneScreen.vue`、`CommissionScreen.vue`、`MainScreen.vue`（只加頂列與入口）、`ui/src/lib/`（新增 `liveView.ts`；`liveEvents.ts` 只留彈幕用的對照）、`ui/src/lib/useBattle.ts`（拿掉自己算亮點的部分）、`ui/src/stores/engine.ts`（只加轉接）、`ui/src/data/demo/`、`ui/tests/live/`；刪 M5-ui-media 暫放的 `ui/src/lib/liveLegacy.ts` 與 `data/media.ts` 剩下的部分。
- 可以用的介面：`@engine/src/features/live` 的 `livePreview`、`goLive`、`cutLive`、`liveView`、`slotOptions`、`slotPreview`、`slotStart`、`slotEnd`、`SLOT_TAGS`、`SLOT_DIRECTIONS`；`Game.commit`／`commitNarrated`、`Game.undoBlock`；報告每一拍的事件標籤（彈幕用）。
- 不可以做的事：不改 `engine/`；熱度、觀看數的中心值、目標有沒有達成、訂閱與打賞都讀引擎，畫面不算；彈幕與 ±5% 的起伏只是氣氛，不影響任何數字、不寫回引擎；直播中不提供回退的按鈕；共同的規定見 dev/work/M5-plan.md。

## 要做的

1. **開播的入口**（活動直播）：戰鬥畫面、成人場景、副本頁在 `livePreview` 說可以開的時候顯示一顆「開播」（成人場景上它和 M4 的「略過場景」是同一個時機：還沒有做任何行動）；點開是一張小卡——模板的名字、這一場的目標（一到三條，開播時就定好）、風險一行（例：敵對值增加 ×1.5；副本直播：不能走潛行的路線）——確認才送 `goLive`。不能開時按鈕灰掉、原因用引擎的句子（例：「這一場已經開打了，來不及開播。」）。有多抽的目標要挑掉時（`live_goal_extra`）在這張卡上挑。
2. **頂列**（直播中，五個畫面共用一個元件）：「● LIVE」、觀看數（引擎的中心值，畫面每幾秒在 ±5% 裡起伏、不累加）、熱度、最近的亮點、這一場的打賞；級距（冷清、熱、爆）換一個顏色。戰鬥裡在先攻條的上一行。
3. **目標小窗**：每條目標、達成的打勾與加了多少熱度；可以縮成一條、拖標題列移動、拉右下角改大小；手機上固定在底部、開播後自動縮成一條。偷播（`secret`）時小窗上一個小標。
4. **彈幕**：照每一份新報告的事件標籤放預寫的句子（現有的 `danmakuOf` 與句子池留著，搬到 `lib/liveView.ts`），從右往左飄、不擋點擊。句子池不進引擎。
5. **收播**：宿主結束時引擎已經結算；畫面顯示一張結算卡（熱度、達成幾條目標、訂閱 +多少、打賞多少、「留下了一則紀錄」連到素材對話框）。提早收播一顆按鈕（`cutLive`，先確認）。
6. **時段直播**（主畫面工具列的「直播」→ 對話框）：四種的卡（不能開的灰掉並有原因）、時長 1～3 小時、選填的描述（一兩句話；下面一行小字：「AI 開著時會照描述挑標籤與方向；現在照你選的。」——第三波之前標籤與方向是兩個選填的下拉）、預覽（檢定的每一項、難度、四種結果的機率與熱度、上限 12）；「開播」送 `slotStart`；之後對話框變成進行中的樣子（頂列、熱度、「播到一半」），有直播事件時現有的事件視窗會疊上來；「收播」送 `slotEnd`、顯示結算卡。進行中關不掉對話框（引擎擋住別的事），Esc 說原因。
7. **回退的按鈕**：直播中工具列與選單的回退灰掉，原因讀 `Game.undoBlock()`。
8. `useBattle.ts` 與 `LivePanel.vue` 裡照紀錄文字或標籤自己算熱度、目標、訂閱的函式全部拿掉。
9. **示意包**：三個模板用引擎的預設；五條直播目標（照 `data/media.ts` 原本那五條的意思，改成引擎的 `stream_goal` 格式）。開播要先有頻道：示意模式的開新局選項裡「開好的頻道」是 M5-ui-channel 做的那一個。

## 驗收條件（`ui/tests/live/M5-ui-live.test.ts`；用引擎真的 `live`，戰鬥用 testkit 的情境）

- 戰鬥剛開始：有「開播」；卡片上的目標等於 `livePreview`；確認之後頂列出現、引擎有進行中的直播。打過一手之後另一場戰鬥沒開播：按鈕是灰的、原因是引擎的句子。
- 打出要害：頂列的熱度等於 `liveView().heat`；畫面沒有自己加。
- 觀看數顯示的值落在引擎中心值的 ±5% 內；等十次更新之後的平均不偏離中心值超過 5%。
- 打完：結算卡的訂閱與打賞等於引擎那一拍 `live.end` 的 `data`。
- 時段直播：四種的灰與原因等於 `slotOptions`；開播之後主畫面走路被擋（顯示引擎的原因）；收播之後時間過了選的時數。
- 直播中回退的按鈕灰掉、原因對；收播後恢復。
- 掃原始碼：`LivePanel.vue`、`useBattle.ts` 沒有 `liveHighlights`、`liveSettle`、`setInterval(` 裡改觀看數累加的寫法；`ui/src/data/media.ts` 與 `lib/liveLegacy.ts` 不存在；`ui/src` 沒有「日常直播」四個字。
- `npm test` 與 `vue-tsc` 全過。

## 依賴

M5-live、M5-live-slot、M5-core-seams。排在 M5-ui-channel 之後。

## M4 對帳（2026-11-26）

- **成人場景的畫面是 M4 的座位版**（M4-ui-scene）：場景的每一步經 `Game.sceneStep`／`sceneFinish`（AI 開著時是任務鏈），頂列與目標小窗只是疊上去，不要繞過那幾個入口自己提交 `scene.*`。開播（`live.go`）是另一份報告，用一般的 `Game.commit`。
- **單人場景上開播**：引擎的 `sceneOptions` 會把「說話」與要觀眾的技能從灰的變成可以用（M5-live 第 9 項），畫面照引擎給的顯示就好，不用自己判斷有沒有觀眾。
- 視窗插進來的選項（M4 的 `SceneOptions.inserted`、自由行動的 `actionWindow`）照 M4-ui-followups 做好的顯示；直播不往裡面加東西（彈幕只是氣氛）。
- 簾後館與迷宮館畫面上的直播（第三波）不在這一張：M5-live-houses 的畫面那一半接，這一張的頂列元件要做成它們放得進去的樣子（不依賴戰鬥畫面的版位）。

## 完成時回報

改了哪些檔、測試結果、成人場景與副本頁接上去時引擎少給了什麼、UI 6.3 節要跟著改的地方。

## core-seams 留下的（2026-11-26）
- 回退按鈕：`canUndo` 而且 `game.undoBlock() === null`；被擋時用 `undoBlock()` 的句子當按鈕說明。

## 做完了（cpp-ui，2026-12-02）

**做了什麼**：直播整個接上引擎的 `live`，舊的假直播（`LivePanel`、`combat/LiveWindow`、`lib/liveLegacy.ts`、`lib/liveReact.test.ts`）全拿掉；`data/media.ts` 在 M5-ui-media 時已經不在。
- `stores/engine.ts` 加 `live` 轉接（`view`、`preview`、`go`、`cutBlock`、`cut`、`slotOptions`、`slotPreview`、`slotStart`、`slotEndBlock`、`slotEnd`、`rules`、`lenses`、`settled`／`dismissSettled`）與 `undoWhy`（沒有可退的步驟，或 `Game.undoBlock()` 的句子；null 才能按）。收播的結算卡由 store 在直播進行中抄一份目標的字、收掉時和引擎記的 `liveView().log` 最後一筆配成（數字全是引擎的那一筆）。
- `components/live/`：`LiveBar`（頂列，五個畫面共用：● LIVE、模板、觀看數 ±5% 起伏、級距顏色、熱度、最近亮點、打賞、偷播與第一人稱的小標、提早收播先確認）、`LiveGoals`（目標小窗：縮成一條、拖標題列、拉右下角、手機固定底部且開播後自動縮成一條）、`LiveLayer`（彈幕疊層＋小窗；彈幕照每份報告的事件標籤放預寫的句子）、`LiveGo`（「開播」按鈕與小卡：模板、目標、風險、同意、鏡頭、第一人稱的修正、多抽時挑掉；不能開時灰掉、原因用 `livePreview.blocks`）、`LiveSettle`（結算卡）、`SlotForm`（時段直播的表單）、`UndoButton`。
- 接到的畫面：`BattleBoard`（現實與內海：頂列在先攻條上一行；開播入口只在現實戰鬥）、`AdultSceneScreen`（標題列的入口取代「直播：關」；確認框 `SceneConfirm` 也有一顆）、`RunTab`（副本頁，取代灰掉的勾選）、`MainScreen`（頂列、回退按鈕）、`StatusBar` 選單（回退一步）、`DialogHost`（收播後浮在右下的結算卡）、`LiveDialog`（時段直播：表單／進行中／結算卡；進行中鎖住、Esc 說原因）。
- `lib/liveView.ts`（新）：觀看數的起伏 `jitterOf`、級距顏色、預寫的句子池與 `reactTo`／`reactionsOf`、內海氣氛用的 `danmakuOf`（從 `liveEvents.ts` 搬來；`liveEvents.ts` 只剩從報告標籤整理事件的對照）。`useBattle.ts` 拿掉自己累積事件、算亮點的部分。
- 示意包 `data/demo/live.ts`：五條 `stream_goal`（兩次要害、讓敵人過載兩次、不讓隊友倒下〔`ally_down` 最多 0〕、打倒或制伏三個、打倒或制伏至少一個）；三個模板用引擎預設。
- 新增 `ui/tests/live/M5-ui-live.test.ts`（23 條）；改了三條既有的測試（場景的「直播：關」、副本的「還沒有開放」、`M3-ui-netcombat` 的 `danmakuOf` 改從 `liveView` import）。

**給設計書要改的地方**：
- UI 6.3：「抬頭」的模板沒有「日常」（V55，只有戰鬥、副本、成人；時段直播另有種類）；彈幕寫「由下往上捲」與 1.1 節的「從右往左飄」不一致，實作照 1.1；「風險」旁的收播按鈕改成頂列的「提早收播」（先確認），時段直播的收播在對話框裡；加一段「時段直播的對話框」（表單、進行中、結算卡）與「開播的小卡」。
- UI 第 10 節（成人場景）表格的「直播」一欄：改成標題列的「開播」＋頂列＋小窗；UI 7.4 副本抬頭的「副本直播開關」改成「開播」（點開是小卡）。
- UI 3.1／選單與工具列：多了「回退」（工具列的按鈕與選單的「回退一步」），直播中灰掉、原因讀 `Game.undoBlock()`。
- MEDIA 1.2：「結算」寫成一則「留下了一則紀錄」連到素材與剪片，結算卡要寫的欄位（熱度、達成幾條目標、訂閱、打賞、紀錄）。

**引擎少給的**（不改 `engine/src`，回報給 cpp-architect／cpp-feature）：
1. 宿主結束時收播沒有 `live.end` 那一拍（M5-live 補記第 3 點）：結算卡讀的是同一份報告的 `live.close` 變更與 `liveView().log` 最後一筆；要的話 `ActivityEndReturn` 多 `beats?`。
2. `Settled` 沒有這一場的目標總數與每條的字／有沒有達成：畫面在直播進行中抄一份（`liveMemo`），讀檔後收播的那一場沒有目標清單（只有 `goals_done`）。要的話 `Settled` 多 `goals: Array<{ text; done }>`。
3. 內海戰鬥的開播入口沒開（`BattleBoard` 只在現實戰鬥放 `LiveGo`）：MEDIA 第 6 節「內海開播追蹤度會持續上升」引擎還沒做，等引擎定案（宿主種類、風險句）再開；頂列在內海戰鬥照樣會出現（只要引擎有進行中的直播）。
4. 時段直播的 `live_mid` 事件：`event_scopes.json` 還沒有 `live` 範圍（M5-data-rules），所以進行中看不到事件視窗疊上來；畫面這邊現有的事件視窗已經會接。
5. 示意包沒有帶 `stream_goals` 的副本（`commission.enter` 那一拍要 M5-commission-opinion）：副本直播現在沒有目標。
6. 沒有針孔的內容物品（示意包與 `engine/data` 都沒有）：「只有針孔時開不了」的測試用測試自帶的物品。

**測試**：`ui/tests/live/M5-ui-live.test.ts` 23 條全綠；`vue-tsc --noEmit` 乾淨；全套 `vitest run`：970 過、16 紅——已知的 fixui/M2-fix-ui-b 4 條與 parts/M4-ui-parts 1 條，另外 `tests/commission/M2-ui-commission.test.ts` 11 條（開頭的 `fixer.go` 被擋：「這件副本的資料有問題：opinion_setup 要寫……」，是引擎的輿論資料檢查變嚴，我改動之前就紅；所以副本頁的「開播」入口只有 `RunTab` 的來源碼與 `LiveGo` 的測試佐證，沒有整頁渲染的驗證）。
