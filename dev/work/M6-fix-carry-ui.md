# M6-fix-carry-ui

- 交給：cpp-ui（sonnet）
- 目標：M5 收尾之後留下的介面欠帳：引擎已經給了、介面還沒接的欄位接上；`ui/src/lib` 與 `ui/src/stores/engine.ts` 裡和引擎重複的規則判斷盤點並換掉；LiveGoals 視窗縮放夾回。
- 規格出處：dev/work/M5-closeout-notes.md 末節「M5 收尾之後留下的」（介面沒接、測試沒驗到、盤點）；UI 第 6、12 節；dev/adr/0020「實作補記：M5 收尾修正批・丙組」的 view 欄位對照；dev/invariants.md 第 810 條（丙組 view 欄位）。
- 可以改的路徑：`ui/src/`（`lib/home.ts`、`lib/homeView.ts`、`lib/opinionView.ts`、`stores/engine.ts`、家園與輿論戰的元件與對話框、LiveGoals 的元件）、`ui/tests/fix/M6-fix-carry-ui.test.ts`（新）、與改動有關的既有 ui 測試。
- 可以用的介面：`engine/src/features/home` 匯出的 `roomsView`（`tiles`、`rects`）、`PersonView.job_id`／`mode`、`Listing.facility`、`SocialOdds`、`layoutProblems`；opinion 匯出的 `OPINION_SLOTS`、`MoveView.links`、`reserve`／`passives` 的 `need`／`out`、對手步驟的標籤、`TopicLike`；M6-fix-carry 做好的 `seatsBlock`（還沒做好就留一個 TODO 句子，回報）；既有的 `stores/engine.ts` 包法。
- 不可以做的事：不改 `engine/`；不在元件裡寫規則（CODESCAN 2.8）；不加新畫面；共同的規定見 dev/work/M6-plan.md（第 11 條示意模式）。

## 要做的

1. **接上引擎已經給的欄位**：家園地圖的房間外框改讀 `roomsView` 的 `tiles`／`rects`；住戶與家務列讀 `PersonView.job_id`、`mode`；租屋清單顯示 `Listing.facility`；上門機率用匯出的 `SocialOdds` 型別；版面檢查改呼叫 `layoutProblems`（每間房從大門走得到）。輿論戰：時段名用 `OPINION_SLOTS`、招的 `MoveView.links`、保留點與被動的 `need`／`out` 細節、對手步驟的標籤、議題用 `TopicLike` 型別；「編輯台最多坐 N 個人。」改讀 `seatsBlock`（不自己拼句子）。
2. **盤點並換掉介面裡的規則判斷**：
   - `ui/src/lib/home.ts` 與引擎重複的判斷（堵死句、家具位、路徑相對檢查、倉庫加成逐箱捨去、後場看 `rooms.store`、擁擠算主角）：逐一改成呼叫引擎匯出的函式或讀 view；引擎沒有對應的列在回報（給 cpp-architect）。
   - `ui/src/stores/engine.ts` 的 `prepOf`、`candidates` 與其他算規則的函式（搜 `stores/engine.ts` 裡做比較、算數字、拼原因句的地方）：做一張表放進回報（函式、做什麼、引擎有沒有對應、這一張換了沒有）。**這一張只換掉引擎已經有對應的**；沒有對應的不動，列給 cpp-architect。
3. **LiveGoals 視窗縮放夾回**：直播目標小窗拖出可視範圍或拉到比最小尺寸還小時，放手後夾回畫面內與最小尺寸（UI 1.1 的直播容器）；補測試。
4. **`episodePreview.events`**：引擎沒有，畫面上那一格拿掉（或顯示「—」），不要假的數字；寫進回報。

## 驗收條件（`ui/tests/fix/M6-fix-carry-ui.test.ts` 與既有的家園、輿論戰測試）

- 家園地圖的房間外框、住戶的家務、清單的設施、上門機率、版面檢查都讀引擎的欄位（測試用引擎跑的狀態，不用假資料）。
- `ui/src/lib/home.ts` 裡被換掉的判斷，原本的函式拿掉或改成轉呼叫引擎；掃原始碼的測試：`lib/home.ts` 不再有那六種判斷的關鍵字（測試自己寫清單）。
- 輿論戰畫面的時段名、招的連結、待扣細節、對手步驟標籤來自引擎；編輯台坐滿的句子和引擎回的一樣。
- LiveGoals 拖出畫面、縮到太小，放手後夾回。
- `npm test`（ui 自己的那幾個檔）、`vue-tsc` 0 錯。

## 依賴

M6-fix-carry 的 `seatsBlock`（沒有也能先做其餘的）。

## 完成時回報

改了哪些檔、測試結果、`stores/engine.ts` 規則判斷的盤點表、引擎還缺的欄位（給 cpp-architect）、UI 第 6、12 節要跟著改的地方。

## 做完了（2026-12-03，cpp-ui）

- 接上引擎欄位：家園房間外框與人的標記格讀 `roomsView` 的 `tiles`／`rects`（`GridMap` 的 `MapArea` 加選填 `w`、`h` 畫外框）；`lib/home.ts` 拿掉 `roomCells`／`roomCorner`／`floorOf`；家務列用 `job_id`（辭人、key）與 `mode`；租屋清單顯示 `Listing.facility`；`HomeOdds` 換成 `SocialOdds`；版面檢查改在測試裡呼叫 `layoutProblems`（原本自己 BFS 的拿掉）。輿論戰：回合圓點的時段名用 `OPINION_SLOTS`、招的連動選項（`MoveView.links`）顯示連動名、`bring` 用 `TopicLike`、編輯台坐滿的句子改讀 `seatsBlock`（store `opinion.seatsBlock`）。
- M6-fix-carry 的介面那半：`LensPanel` 的「換到這裡」換成「收回」「拆掉」（`CamRow.retrieve` 當原因、store `media.retrieveCamera` 取代 `dropCamera`）；化身的說明字改 SKIN 店（原因句本來就是引擎的 `avatar.block`；示意包的潛艙店設施種類加 `avatar: true`）；結算框顯示 `PayoutRecord.opinion_reward`；頻道預算的超領說明讀 `channel_rule.overdraw`。
- LiveGoals：新 `lib/liveWindow.ts` 的 `clampWindow`；放手（拖完、拉完大小）與視窗縮放時夾回畫面內與最小尺寸。
- `episodePreview.events`：介面上本來就沒有那一格，不用拿。
- 測試：`ui/tests/fix/M6-fix-carry-ui.test.ts`（新，13 條）；改了 `M5-ui-media`、`M5-ui-home`、`M4-ui-followups`、`M4-ui-scene` 的字面。ui 全部 73 檔 1135 條過；`vue-tsc --noEmit` 0 錯。紅 0。
- 引擎缺的與盤點表見回報。
