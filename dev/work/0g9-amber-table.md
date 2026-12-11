# 0g9 琥珀的桌子打不開

## 症狀
0g4 的路徑 A 在第 ② 步卡住：任務 `org_pleasure` 的節點 2「琥珀的桌子」不會開，沒有 toast、沒有 console 錯誤。
附帶 A2（半夢的後門只在白天店門口找得到，看不出 19:00 才開）與 A3（備忘錄沒寫琥珀在哪、幾點）。

## 根因（A1）
- 節點 2 的 `at` 是 `{where:'npc', npc:'npc_amber'}`。
- 玩家能按到的任務入口只有兩個：標記格上的「任務：<節點>」（`k.grid.usesOf` -> `questUses`，只有站在標記格才列），以及對話裡的「談那件事」（只處理尚未開始、起點為 npc 的線）。
- 琥珀是流動的訪客，站在普通地板；設施的 `uses` 只掛在店的 host（夢露）身上。所以「琥珀的桌子」在任何地方都沒有按鈕。備忘錄與地圖標記只會帶玩家走到她旁邊，按了沒有任何反應，剛好符合測試 session 的描述。

## 為什麼 0g4 的引擎測試是綠的
- 它直接 `g.launch('quest', {quest:'org_pleasure', node:'2'})`，跳過了玩家真正會按的入口（use 清單、對話選單），所以「沒有入口」的洞完全沒被碰到。
- 它用 `arrive(..., 'F1')` 進店，這個捷徑不檢查營業時間，且 08:00 就把人放進店裡；玩家實際上白天只能走到打烊的店門口（走上有房間的店門不會設定 `location.facility`），所以 A2 也被藏住。
- 它用 `walkBeside` 直接把人傳到琥珀旁邊，沒有檢查畫面上有沒有任何入口。

## 修法
1. 對話入口（主修）：`npcs.topics` 掛鉤新增列「任務：<節點名>」（`act: quest.node`，topic id 維持 `quest:<線>`，UI 的 `TalkDialog` 不用改）。條件：該線進行中、有開著的節點 `at` 為 npc 且是這個人。不在身邊時列灰並說原因；遠端（訊息）一律「這要當面說。」。按下後走 `talkQuest` -> 開 `QUEST_ACTIVITY` 視窗（和按「任務：…」use 同一條路）。
2. `run.ts` 抽出 `nodeOpenBlock`（原 `openNode` 的前置檢查，順序與文字不變），讓列表與實際開啟用同一份判斷。
3. 提示（A2、A3）：新檔 `quest/hint.ts`，從內容資料的 `npc.haunts`、設施營業時段產生玩家看得懂的句子。
   - 琥珀：「平常：03:00～15:00 在下城的臨街公寓（下城段）；15:00～19:00 在下城段；19:00～03:00 在半夢（中城段・北）」。
   - 半夢的後門：「營業 19:00～07:00；沒開的時候進不去，這一步要進店才做得了」。
   - 放在 `QuestWhere.hint`（views.ts），UI 三處顯示：`QuestJournal.vue`（備忘錄）、`QuestMarkerList.vue`（右側任務欄）、`QuestDialog.vue`（任務視窗）。
4. `MainScreen.vue` 的 `pickMarker`：標記是 npc 且人就在附近時，直接開對話；走不到時的 toast 附上 hint。
- 沒改 `ui/src/stores/engine.ts`，沒改核心，沒改資料（`pack.json` 不用重建）。

## 變更檔案
- `engine/src/features/quest/run.ts`、`triggers.ts`、`views.ts`、`index.ts`、`hint.ts`（新）
- `engine/tests/features/0g9-amber-table.test.ts`（新，4 個測試）
- `ui/src/components/quest/QuestJournal.vue`、`QuestMarkerList.vue`、`ui/src/dialogs/QuestDialog.vue`、`ui/src/screens/MainScreen.vue`
- 沒動 0g4 的測試檔。

## 不變式
3007：只要任務有一個開著的、`at` 為 npc 的節點，玩家在該 npc 身邊時，這個 npc 的對話選單必須有「任務：<節點名>」可按，按下會開出該節點視窗。

## 驗證
- `0g9-amber-table.test.ts` 4/4；任務相關回歸（M6-quest-run/start/quest/whitebox、M6-fix-quest-people、0bt-quest-always-gate）共 213 項全過。
- 變異檢查：把 `topicRows` 的 `nodesAt` 拿掉，測試 2、3 會失敗（「對話選單沒有『任務：琥珀的桌子』」）。
- Playwright 真實 UI（正式世界、AI 關、歡場）：19:48 進半夢 -> 做節點 1 -> 點右側「琥珀的桌子」走到她旁邊 -> 開談話 -> 按「任務：琥珀的桌子」的「談」-> 跳出「琥珀的桌子」視窗（智識・街頭直覺 DC 10 成功率 70%）。console 無錯誤。
- `npm run -s layers` 通過；`npx tsc --noEmit` src 0 錯誤（舊測試檔的既有錯誤不是這張單的）；`vue-tsc --noEmit` 無錯誤；`python3 tools/docs/check.py` 0 個問題。

## 沒做 / 建議
- 若希望「任務：…」直接出現在「附近的人」的人物列上（不用先開對話），需要核心掛鉤讓人物的 `uses` 能帶任務節點。需要的介面：`k.grid.peopleOn` 的 uses 來源要能由功能註冊（目前只有設施 host）。這張單沒做。
- `docs/`（DATA、STORY_QUESTS、UI）可補一句：npc 節點走對話的「任務：…」列，以及 `where.hint`。由總指揮決定。

## 給測試 session 的確切步驟
正式世界、AI 關、出身歡場。
1. 新遊戲：出身選「歡場」，橋選 `cyb_hive_generic_100`，開始。
2. 出門 -> 接下來（門口簡介）-> 往中城段・南 -> 往中城段・北（帶子街中北段）。此時是白天，右側任務欄與備忘錄的「半夢的後門」下面會寫「營業 19:00～07:00；沒開的時候進不去，這一步要進店才做得了」。
3. 等到 19:00 以後：按「休息」-> 「喘口氣（1 小時）」，重複到時鐘過 19:00（會跳隨機事件就先處理掉）。
4. 點右側任務欄「回報：歡場的開場：半夢的後門」：會走到半夢門口並自動進店。在店內門口格（E1）按「任務：半夢的後門」，結果卡按「好」。
5. 琥珀 19:00～03:00 在半夢。右側任務欄會出現「回報：歡場的開場：琥珀的桌子」，下面有她平常的時間地點。點這一列：人在附近就直接開和她的談話，不在就走過去，再點一次。也可從「附近的人」開她。
6. 談話視窗往下找「任務：琥珀的桌子」，按它右邊的「談」：跳出「琥珀的桌子」視窗，街頭直覺 DC 10，擲骰（失敗可再試，每次花 1 小時）。
7. 成功後節點 3 會開：選「🔞 在半夢代班接待那位編輯」，接著做節點 3c「代班」，到半夢上班（清醒模式、2 小時），事件 `ev_q_org_pleasure_editor` 選「不戴晶片，清醒地代班」。
