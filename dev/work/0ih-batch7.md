# 0ih：批七驗出沒過的與新發現（返工與整理）

- 交給：cpp-feature（總指揮派工，2026-12-11）。狀態：做完，待總指揮驗收。工作區改動，沒有 commit、沒有 stash、沒有動 `dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`、核心（`engine/src/core`）。
- 來源：測試 session 批七重驗（`dev/reports/0s-verify/batch7-*.md`）與 0i8 留下的小項。
- 最高準則照舊：沒有任何一項新增審核；斷線、破解器、跟拍蜂這些都只是照規則算數字與寫對字。

## 一、每一項的原因與修法

### A 返工

| 項 | 原因 | 修法（檔案） |
|---|---|---|
| 1 回家的下一步 | 任務日誌的 `next`（只差時間、在家這類條件的下一點）沒有 `where`，右欄與「帶我去」沒東西可帶 | `quest/views.ts`：`NextNodeView.where`；缺的條件是 `at_home` 又沒寫在哪時是 `HOME_WHERE`。`QuestJournal.vue`、`questNext.ts` 把 `next` 也列成一列、有「帶我去」 |
| 2 內海重來從標題繼續 | 從標題「繼續」讀到打到一半的內海戰鬥，網址是 `from=/title`，拆出來是 `/`，行程還在也丟到主畫面 | `netrunView.ts` `netBattleLeaveTo`：from 拆不出一頁時，行程或結算還在就回 `/subnet` |
| 3 備忘錄「帶我去」第一次只跳「正在判定」 | `guide()` 在引擎還沒看過那個任務點前就查位置 | `QuestJournal.vue`：`guide()` 改 async，先 `await eng.quest.see` 再導覽 |
| 4 破解器 +2 不加在電子鎖 | 駭開電子鎖與接管的擲骰沒帶 `crack` 標籤，`tool_cracker` 的被動效果認這個標籤 | `explore/uses.ts`：`hack`、`seize` 的檢定標籤加 `crack`；`tools/import/consumables.py` 說明寫「電子鎖也加」並重建包 |
| 5 攝影臂戴不上通用格 | 畫面端的 `wearGroupOf` 沒算 `camera: 'arm'`（引擎的 `wearsOnAccessorySlot` 早就算了） | `gearView.ts` |
| 6 醫療包不顯示剩幾次 | 醫療包「不消耗」，沒有次數的概念 | 規則表 `medical_rule.aid.kit_uses`（5；0 是不限）；`medical/aid.ts` 用計數器 `kit_use:<id>`，用滿才拿掉一包，摘要寫「還剩 N 次」；`itemInfo.ts` 說明多一列「剩下的次數」；`engine.ts` 的 `gear.info` 帶 `usesLeft`；`kitIn` 改取等級最高的一包 |
| 7 區域圖 5 區標籤疊在一起 | 出口的字固定放圓的右上角，壓到隔壁的圓、◆數字、別的出口字，也被圖的邊界切掉 | `mapView.ts` `regionLayout` 重寫：四個斜角、一行一行往外疊，找不壓到任何東西的位置，邊界照字撐大；`RegionMap.vue` 照新座標畫 |

### B 城市路網

| 項 | 原因 | 修法 |
|---|---|---|
| 步行估算 8 分一塊、實際 16～26 分 | 估算寫死每塊 8 分；實際走是每格每區的 `step_minutes` | `transit_rule` 新四格：`walk_steps_per_block` 10、`walk_step_minutes` 1、`walk_max_blocks` 3、`platform_minutes` 4；步行分鐘 = 步數 × 步分 × 那一區的 `step_minutes`。數字在規則表，不在程式裡 |
| 換車次數把走路也算 | `transfers` 數的是段數 | 只數搭車的段減一 |
| 骨場到遊艇碼頭繞 154 分 | 同上（走路低估、換月台沒算、最多走的塊數沒限制） | 估算改實際後 Dijkstra 選到 100 分的路（搭 1 段加走 3 塊）；`walk_max_blocks` 限制 |
| 去過的站寫「沒去過」 | 只看搭過 | `networkView(k, state, seen)`：搭過或那一塊街區看過都算；`engine.ts` 把 `world.visited` 傳進去 |
| 同名站兩筆 | 同街區同名的兩個月台各列一筆 | 站合併（`keys` 是全部的月台 key）；起迄任一月台都行 |
| 深夜沒路只寫「沒有路」 | | 原因寫哪幾條線停駛、「要到 HH:00 才恢復」、可以改搭計程車或走路 |
| 等車「20～20 分」 | | `lineFacts`：最少最多一樣只寫一個數字 |
| 設施名那一欄太窄 | | `BlockPanel.vue` |

### C 0i8 的小項

| 項 | 修法 |
|---|---|
| 保險櫃寫「走到」但人已站在上面 | `goal.ts`：站在目標那一格時寫「你在X：動手一次（…）」 |
| explore 的 `grid.roll` 不顯示基本功名 | **不用改核心**。`rollBeat` 在 beat data 帶 `skill`、`skill_name`（UI 的 `logEntryOf` 本來就認，和 `commission.roll` 同一個做法）。根因是核心 `makeCheck` 把值 0 的零件濾掉（0 級基本功就沒有那一項）；若要在核心補，交 cpp-architect：骰值零件保留 0 值的基本功項。目前不需要 |
| 內海斷線戰敗頁的後果列 | `defeat/flow.ts`：斷線的 `accept.money_max` 0、`gear_taken` false，畫面照實寫「不會被拿」 |
| 阿蓮營業時間跟著日程（使用者同意） | `docs/world/SITES.md` 16.6 表多一列 `b_hive_atrium` F1 `time: dawn、morning、noon、prime、late`（下午不營業）；`fixer_shop` 種類不寫 hours、營業時間在那一間的 `open`；匯入重建 |
| cm_ 事件冷卻（使用者同意） | `tools/import/events.py`、`commission_events.py`：型別行寫「同一件委託不重複」的事件加 `repeat_days: 3`（60 件 cm_ 全有） |
| `--stage-bar-h` 沒定義 | `tokens.css` 新增 `--stage-bar-h: 44px`；元件裡的 `var(--stage-bar-h, 44px)` 後備值留著（0i8-a 的測試要它） |

### D 紅的長測試與重播

- `long/formal-shift-affinity`：舊測試過時。班後的事件選項（叫縫縫起床）本來就 -1 親密度；測試改成每次提交前後量，`clear()` 前也量。
- `long/formal-full-game`：舊前提過時，改了測試（不是引擎）：新角的計程車只載到去過的站；0eh 之後任務視窗會擋住別的操作，每一步先離開視窗、跳過開場；BOND 的第一點不能在 `site` 上、時間不到要先過；公車只收現金；「地下」出身沒有地鐵；守衛站被鎖或擋住時算撤退；投降步驟擋下算正常。7 項全過。
- `tests/repro/replay`：四個固定檔重新產生（m2-commission 現金 2044 到 1427、m3-net-commission 1669 到 1514、m3-dive 時間差 5 分、m4-scene 時間 10:00 到 10:45）。原因：m2/m3-net 是小隊人數放大遭遇（B119、dev/adr/0075，commit 2aeddbb，二分法找到）；m4-scene 是 0hr 的場景每回合 5 分、最少 15 分（commit 8d3dbcb）。m3-dive 只差 5 分，沒找到單一原因，已記在這裡讓總指揮判斷是否要追。

### E 其他新發現

| 項 | 處理 |
|---|---|
| 人在店裡按「跟著」只說先出門、人不動 | `MainScreen.vue`：`goExit` 遇到被擋的出口、人在店裡時，先走到店門離開再繼續 |
| 店裡跟琥珀「那一格站不上去」 | `MainScreen.vue` `goToPerson`：在店裡且她在這間店的設施標記，提示「現在在這間店裡，但你附近沒看到她」；不在則先出店再帶路 |
| 同一任務點左右欄各一次 | 右欄「任務」只列有位置的（`placedRows`）；左邊「這一塊的任務」照舊 |
| 灰掉的路仍寫成功率 | `StageDialog.vue`：被擋的分支不寫成功率與失敗句 |
| 說話視窗停在最舊 | `engine.ts` `talkLog`：取最近 limit 則並新的在前（LogView 的順序） |
| 重來後構裝仍破損 | **未驗證**：`Game.retryBattle` 還原整份戰前快照，讀程式看不出會留下破損；需要在瀏覽器重現（可能是戰前本來就是破損的）。請測試 session 附存檔 |
| 角色卡露 first_aid、crack、inspect 與 medkit | `bodyView.ts` 檢定標籤對照加三個；`itemInfo.ts` 物品標籤對照加 `medkit` |
| 跟拍蜂隊友進隊後變兩台、標題露 `cm_fx_alian__2__2` | `media/lens.ts`：跟拍蜂是背包工具、全隊共用，只算一個鏡頭（給隊伍裡排前面、有等級的人）；`commission/run.ts` 里程碑那一拍帶 `name`，`media/record.ts` 階段標題優先用它 |
| 蜜月三處資料不一 | **沒改**：店裡的設計圖、組好的成品、診所報價三個地方各算各的（合法性「自由」對「登記」、效果、價格 1,300／2,182／2,424）。要決定以哪一個為準，見第四節 |
| 「減五成」與「打 9.5 折」不一致 | 標題與一句話是 AI 寫的字，折扣欄是數字；`trade/deals.ts` 的 AI 規則加一行：標題與一句話不要寫折扣的數字，由畫面的折扣欄顯示 |
| 建角義體「義體・未命名」 | `gearView.ts`：建角的 `owned.slots` 是部位 id（`arm_l` 等），部位名字表補左右手臂與腿 |
| 帳單下坡仍寫「訂閱」 | `bills/model.ts` 鎖義體的說明改「帶授權鎖的件都鎖住」 |
| 0hb 露出 | 已不成立（80e2171 修過） |

## 二、測試

- 新：`engine/tests/features/0ih-batch7.test.ts`（路網、深夜沒路、下一步帶路、醫療包次數、正式包資料）、`ui/tests/fix/0ih-batch7.test.ts`（畫面端十四條，含正式包每一個現實區的出口字不重疊）。
- 加在既有檔：`M5-media-pov`（跟拍蜂一台）、`M7-netrun-ext`（擲骰那一拍帶基本功名）、`M7-engine-followups-5`（斷線後果列）、`0ew-3-commission`（站著不寫走到）、`M2-commission-run`（里程碑帶名字）、`0r-5-data` 與 `tools/import/tests/test_0r5.py`（阿蓮雜貨的 open）、`M5-commission-opinion`（里程碑資料多 `name`）、`0dt-0du-maps`（出口在圓的斜上角，右上被佔就左上）。
- 重新產生：`engine/tests/fixtures/repro/` 四個。

## 三、新不變式（3203～3215）

編號交給總指揮與其他 session 協調後再填；每條對應的測試如下。

1. 3203：任務日誌的 `next`：下一點缺的是「在自己的住處」又沒寫在哪時，`where` 是回家；畫面右欄與日誌都列成一列。測試：`0ih-batch7`（引擎）的「任務日誌的下一步帶路」、`ui/tests/fix/0ih-batch7` 的 nextStepMarkers。
2. 3204：路網的步行估算（每塊步數、一步分鐘、最多走幾塊、月台分鐘）在 `transit_rule`；換車次數只數搭車的段；同街區同名的站合成一筆。測試：`0ih-batch7`（引擎）「路網（正式包）」。
3. 3205：路網的「去過」：搭過或那一塊街區看過。測試：同上。
4. 3206：深夜因停駛沒路時，原因寫停駛的線與幾點恢復。測試：`0ih-batch7`（引擎）「深夜沒路」。
5. 3207：醫療包一包可以用 `aid.kit_uses` 次，用滿才拿掉一包；摘要與說明寫剩幾次；規則表 0 是不限。測試：`0ih-batch7`（引擎）「醫療包的剩餘次數」、`M4-data-rules`（資料等於預設）。
6. 3208：斷線的戰敗不拿現金與裝備，戰敗頁的後果列寫 `money_max` 0、`gear_taken` false。測試：`M7-engine-followups-5`。
7. 3209：隊上共用的跟拍蜂只算一個鏡頭。測試：`M5-media-pov`。
8. 3210：委託里程碑那一拍帶委託的名字，錄影的階段標題用它。測試：`M2-commission-run`、`M5-commission-opinion`。
9. 3211：explore 的擲骰那一拍帶 `skill`、`skill_name`；駭開與接管帶 `crack` 標籤（破解器的加值認它）。測試：`M7-netrun-ext`。標籤本身沒有直接的測試（核心的 `CheckRoll` 不帶標籤），破解器的加值由 `0ic-items-engine` 的被動效果測試涵蓋。
10. 3212：站在目標那一格上時，目標句不寫「走到」。測試：`0ew-3-commission`。
11. 3213：阿蓮雜貨的營業時間跟著阿蓮的日程（`b_hive_atrium` F1 的 `open.time`）；cm_ 事件都有 `repeat_days`。測試：`0r-5-data`、`test_0r5.py`、`0ih-batch7`（引擎）「正式包的資料」。
12. 3214：區域圖：任何一個現實區，出口的字不壓到圓、不壓到別的出口字，也不超出圖。測試：`ui/tests/fix/0ih-batch7`。
13. 3215：攝影臂算飾品通用格；建角的義體部位（左右手臂、腿）有中文名；灰掉的路不寫成功率；說話視窗新的在前。測試：`ui/tests/fix/0ih-batch7`。

## 四、等使用者決定的事

1. **步行估算的數字**（暫定：每塊 10 步、一步 1 分、最多走 3 塊、換月台 4 分）：骨場到遊艇碼頭降到 100 分。建議先用，玩家覺得太貴或太省再調規則表，不用改程式。
2. **醫療包每包 5 次**（暫定，規則表 `aid.kit_uses`，不在物品資料）：建議先用；若要三個等級不同次數，要加物品欄位，請決定。
3. **授權起始裝備不收費**（batch7-items 問題 4、5）：這一批沒動，維持 0if 的做法。
4. **阿蓮雜貨下午不營業**：SITES.md 16.6 加了一列、改了 `fixer_shop` 的說明（使用者同意的做法，行文由我寫）；請總指揮看一眼措辭。
5. **cm_ 事件冷卻 3 天**（使用者同意要冷卻，天數暫定）：建議先用。
6. **跟拍蜂鏡頭合併**會連帶讓「每個人各自裝備的無人機」也合成一台（目前正式包的無人機都是背包工具，沒有影響；若以後有人身上的無人機義體，要改成只合併工具來源）。
7. **蜜月三處不一致**：要決定以哪一處為準（建議以「組好的成品」為準，設計圖與診所報價都從成品算），再由 cpp-feature 接。
8. **重來後構裝仍破損**：需要存檔或瀏覽器重現，現在沒有證據是引擎問題。
9. 順帶的觀察（工單之外）：計程車的 `km` 表是空的，任兩區都當 10 公里算；之後想讓遠近有差，要補表。
