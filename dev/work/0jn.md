# 0jn：歡場代班接不下去，與驗證批次的小問題

來源：`dev/待修清單.md` 的 0jn 列；測試 session 的 0jl 驗證報告（`dev/reports/0s-verify/0jl-standin.md` 等，截圖 batch18/048、049）；總指揮追加四件。
新不變式一律寫「（待編號）」，不改 `dev/invariants.md`。

## A. 擋住：歡場代班（org_pleasure）打勾之後沒有下一步

### 重現
夢露「歡場」線：第 2 點選「在半夢代班接待那位編輯」→ 3c「代班」按一下就打勾。之後打工，跳出的是別的打工事件（「陪坐的那一桌」），成功了，日誌沒有目前這一步、左欄任務消失、夢露身上只剩「打工」。

### 根因（五個疊在一起）
1. 3c 是 `story` 點，按一下就 `done`；3e 要等 `org_pleasure_got`（編輯事件成功才設）。中間沒有任何開著的任務點，日誌沒有「目前這一步」、左欄的任務標記也沒有。
2. 事件 `ev_q_org_pleasure_editor` 的 `when.time: [prime, late]` 照「下班之後」的時間判。從 01:16 打兩小時，下班是 03:16（dawn），不放行，隨機打工事件補上。
3. 事件要等玩家按「任務：代班」才排進（`event_seed` 掛在 3c 的成功上）。直接打工遇不到。
4. 打工大失敗照樣接編輯（事件只看時段）。
5. 成人場景的 `goal: info`：結算頁寫「目的『套話』沒有達成」，任務卻照常前進（got 是事件選項檢定成功時設的，與場景的 goal 無關）。

### 改法（最小；一個新的節點欄位、一個新的條件，不加新系統）
- 任務點新欄位 `wait_for { flags, text }`（「等」的一步，DATA 14.4 待補一列）：開著、不能按、`flags` 全立起時掃描（`tick`）自動做完。日誌與左欄顯示「還缺：text」，右欄「下一步」也寫它；夢露沒有「任務：代班」按鈕（`questUses` 略過）。檔：`features/quest/check.ts`（載入檢查）、`nodes.ts`（`waitForOf`）、`run.ts`、`triggers.ts`、`views.ts`（`OpenNodeView.awaits`），`data/schemas/quest.json`。
- 設計書 QUESTS 第 3 點：選「代班接待」時就 `event_seed`（不用先按 3c）；3c 改寫成「等待：`org_pleasure_got`」。選項文字改成「在半夢代班接待那位編輯，要打一班人偶館的班」與「在半夢陪那位編輯喝酒，坐下來聊一次，不用打工」，兩條分得出來。轉換器 `tools/import/quests.py` 認「等待：」一行。
- ADULT_EVENTS：編輯事件拿掉 `when` 時段，改 `requires: shift_not_fumble { job: jb_hanmu_doll }`；新條件 `shift_not_fumble`（`features/work/index.ts` 與 `data/schemas/params/condition/shift_not_fumble.json`）：最近一班不是大失敗（沒上過班也算不是）。大失敗的那一班不接，下一班還會來。
- 兩個場景的 `adult_scene` 拿掉 `goal: info`：結算頁不再寫「目的沒有達成」；任務是否前進看事件選項的檢定，結果句已寫「編輯把話說出口了／沒談出結果」。
- 打工視窗（`ui/src/dialogs/WorkDialog.vue`）：這份工作的地點有「等」的任務點時多一行「任務「…」：…。這裡的班就是那一步：…」，說清楚這就是代班、做多久都行。

### 測試
- `engine/tests/features/0gi-daiban.test.ts`（改寫，5 個）：3c 是等的一步＋日誌 awaits/waiting＋沒有按鈕；直接打工遇編輯、大失敗不接、別的事件成功不讓步驟消失；整條路場景沒有 goal。
- `engine/tests/features/0jn-misc.test.ts`（新）：wait_for 載入檢查、`shift_not_fumble`。
- 跟著改的標籤：0iu-b、0g4、0h5、0iw-a、0jf-goal-text、0hj-0hb-0hc、`tools/import/tests/test_0iu.py`。
- 新不變式（3677～3679；3646 改寫）：①「等」的任務點（wait_for）不能按、旗標立起自動做完、日誌寫還缺什麼；②歡場代班的編輯事件在選項時就排進、不限時段、大失敗不接；③編輯事件的場景不寫 goal。

## B. 小問題逐項

| 項目 | 處理 | 根因與改法 |
|---|---|---|
| 委託頁「原因寫在左邊」左邊沒營業時間 | 0ji 已修，已確認 | `fixerAway` 寫營業時間（`0r-3-host.test.ts`）。另補：沒有店營業時間的中間人，改寫她平常在店的時段（`fixer/shop.ts` `presenceHoursText`、`board.ts`）。 |
| 店內「下一步」回家，人不動 | 已修 | `MainScreen.goToPlace` 人在店裡時沒先離店就帶路。改成先 `leaveShop()` 再帶路；目的地就是這間店時只說「你已經在…了」。 |
| 北街區圖看不到半夢的門 | 沒修（設計） | 迷霧：`fogOf` 只認引擎格子已看過的；任務標記不畫在沒看過的格。右欄「下一步」「帶我去」可導引。要不要讓任務目的地破霧，交使用者決定。 |
| 戰敗事件快速讀檔停在「現在沒有進行中的戰鬥」 | 已修 | `BattleBoard.vue` 監看 `noBattle`：從有戰鬥變成沒有時自動 `leave()`。 |
| 阿蓮雜貨開場視窗蓋住店選項 | 0ji 讓位，0jn 依使用者決定再改 | 見 C。 |
| 夢露「任務：代班」彈窗標題「結果」 | 隨 A 消失 | 該按鈕已不存在（等的一步不列按鈕）。 |
| 開場彈窗與備忘錄疊在一起 | 已修 | `QuestDialog` 備忘錄開著時不跳開場，關掉再出現。 |
| 正文頂端「套用 完成／其他 18 步」看不懂 | 已修 | `ChainBar.vue`：「前面的 N 步（M 步完成；點開看）」，目前這一步前加「目前這一步：」。 |
| 17:16 睡醒到 22:47 仍說剛睡醒 | 已修 | `rest/ops.ts` `sleepGapBlock`：兩小時內才說「剛睡醒」，之後寫「距離上次睡醒已經過了 X，要再過 Y才能再睡」。測試 `0jn-misc.test.ts`。 |
| 讀檔後 Esc 主選單蓋住右欄 | 沒修（設計） | Esc 開主選單是 UI.md 1.1 的快捷鍵，選單是下拉浮層，點外面或再按 Esc 關。沒有 bug；若要改成讀檔後不吃 Esc，要使用者決定。 |
| 打工後右欄捲到一半字被切 | 沒修 | 只有截圖；右欄（`MainScreen .col { overflow: auto }`）內容橫向溢出時才會切左邊，沒有瀏覽器重現不出來，不盲改。 |
| 輿論戰結算卡「後果」寫兩次 | 0ji 已修，已確認 | 摘要只留結果句（`opinion/turn.ts`，`M5-opinion.test.ts`）。 |
| 已修不再開 | 出口說明（0jm）、標題讀檔一閃（0ji）、流動體驗（0jj）、「我的世界包 1」（既有設計） | |

## C. 總指揮追加

1. 伊萊莎 17:11 不在書店：句子帶上她在店的時段（`presenceHoursText`，讀 NPC 的 `haunts`，同 block／設施的時段合併）。`0r-3-host.test.ts` 的期望是「阿蓮現在不在店裡（她平常在店裡的時間：03:00～15:00）。」
2. 流動體驗的結果小窗疊在成人場景結算頁上：`QuestDialog` 的 `elsewhere` 加 `scene.debrief() !== null`，結算頁關掉再出現。
3. 路上事件（貓道）結果小窗標題只寫「事件」：`EventDialog.vue` 標題用事件名（結果出來事件已結束時記住最後的名字）。
4. 阿蓮雜貨開場視窗拿掉全畫面遮罩（使用者已決定）：`Dialog.vue` 新增 `free`（遮罩沒有底色、`pointer-events: none`，只有視窗本身吃點擊，縮在右下角、最高 48% 畫面高）；`QuestDialog` 開場用 `free`，並且不再因中間人的店在最上面而讓出。測試：`ui/tests/quest/M6-ui-quest.test.ts`（取代 0ji 的 3646 那一條：店開著時開場照樣出現且是 free，遮罩不吃點擊）。

## 設計書與規格要跟著動
- DATA 14.4 任務點欄位加 `wait_for`；14.5 條件加 `shift_not_fumble`。
- `docs/log/DECISIONS.md` 記一筆：代班改為「選項時排事件、3c 等待」。
- 不變式 3646（0ji：開頭小窗不蓋店）被 0jn 取代，由總指揮在 invariants 裡改寫（這張單不改）。
