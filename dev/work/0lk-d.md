# 0lk-D：長說明收進「?」

## 1. 已改：PortraitFrame
- `ui/src/components/image/PortraitFrame.vue`：不能畫的原因（引擎給的 why）→「現在畫不了」＋「?」；成人路由不能用的原因 →「成人路由不能用」＋「?」；自動畫立繪 → 畫面只留「自動畫立繪：開／關」＋「?」＋「到設定改」，條件句在「?」。按鈕照舊（不能用時灰掉、點了說原因）。
- 測試：改 `tests/image/M7-ui-image-b.test.ts`（沒有服務那條）、`tests/image/0ek-u-image-ui.test.ts`（不變式 12）；新增 `tests/image/0lk-d-portrait-hint.test.ts`。`tests/fixui/0li-a-feedback.test.ts`、`tests/fix/0kl-default-art.test.ts`、`tests/people` 不用動，全過（16 檔 270 條）。
- 不變式 4351 的文字已補。

## 2. 盤點（教玩家怎麼用／規則說明，畫面上直接攤開；只盤點未改）
建議代號：A=收進既有「?」，B=新開「?」，C=保留。路徑都在 `ui/src/`。

| # | 檔案:行 | 目前字 | 畫面 | 建議 |
|---|---|---|---|---|
| 1 | components/CityTransit.vue:135 | 只去搭車上過或下過的車站，車資只收帳戶（…），照距離與目的地物價算… | 城市移動頁・浮空計程車 | B **0lk-E：已收（併入 MoveHint）** |
| 2 | components/CityTransit.vue:147,151,155 | 不付錢，時間看車。到「區域」頁選一塊街區…／關掉地圖，在街區圖上走到出口那一格…／走到街區圖上的車站，按 E… | 城市移動頁（連續三段操作教學） | B，三段併成一個「怎麼移動」 **0lk-E：已收（MoveHint「怎麼移動」）** |
| 3 | components/BlockPanel.vue:119,133 | 浮空計程車的車資只收帳戶，不收現金晶片…／想走路過去：關掉地圖，在街區圖上走到出口那一格… | 街區面板（連續兩段，與 #1、#2 重複） | B，與 #2 同一份說明 **0lk-E：已收（同一份 MoveHint）** |
| 4 | components/image/ComfyPanel.vue:294,297 | MOSS 的 LoRA 只接模型。提示詞是版面：AI 寫的 JSON…／預設的預處理只寫一般的描述… | 設定・生圖・ComfyUI（連續兩段，較長） | B **0lk-E：已收（MOSS 標題旁新 ?、版面寫法 summary 旁 ?）** |
| 5 | components/image/ComfyPanel.vue:352 | 貼上或選一個 API 格式的工作流程（JSON）。可以轉成設定組… | 設定・生圖・自訂工作流程 | B **0lk-E：已收（匯入 summary 旁 ?）** |
| 6 | components/image/ComfyPanel.vue:224,303 | 需要額外節點的模型…請用「自訂工作流程」／自訂流程沒有 LoRA 與高解析修復… | 同上 | B，併進 #4 或 #5 的「?」 **0lk-E：已收（「需要額外節點？」「LoRA 與高解析修復」兩個新 ?）** |
| 7 | components/editor/QuestDesignPanel.vue:167 | 寫下想要的任務，AI 先寫大綱，你可以改，再寫任務點與報酬… | 編輯器・任務設計 | B **0lk-E：已收（標題旁新 ?）** |
| 8 | components/editor/PackIoPanel.vue:120 | 這一步只查包的形狀（標頭、每一筆有沒有 id）。每一筆的欄位對不對… | 編輯器・匯入結果 | B **0lk-E：已收（結果標題旁新 ?）** |
| 9 | components/editor/CheckPanel.vue:32 | 只擋格式錯誤與年齡低於 18 的人物；數值多大、物品多強…都不擋。 | 編輯器・檢查 | B **0lk-E：已收（計數列旁新 ?）** |
| 10 | components/media/PublishPane.vue:118 | 不用掉任何一次，先放在素材庫：之後被勢力抓到的時候…當保命符。 | 素材・處置 | B **0lk-E：已收（「留著」旁新 ?）** |
| 11 | components/live/SlotForm.vue:153 | 走單人場景：不擲檢定，開播之後按「開始表演」，演一場有觀眾的單人場景… | 直播・排程表單 | B **0lk-E：已收（「單人場景」旁新 ?）** |
| 12 | components/live/SlotForm.vue:109,110 | AI 開著：按「開播」時會先照描述判出標籤與方向…／AI 開著時會照描述挑標籤… | 直播・排程表單 | A（併成一句＋「?」） **0lk-E：已收（短標籤＋新 ?）** |
| 13 | components/workshop/UsagePane.vue:66 | 每局、場景、每次的命中率是估計：照每一層的字數比例… | 工坊・用量 | B **0lk-E：已收（併入「用量」標題既有 ?）** |
| 14 | components/workshop/RoutePage.vue:47 | 服務商、金鑰與連線測試、成人路由在上面；下面每個任務一列… | 工坊・路由 | B **0lk-E：已收（標題旁新 ?）** |
| 15 | components/workshop/SetsPage.vue:79 | 這裡匯入的是本遊戲自己的提示詞組檔；SillyTavern 的預設與世界書在「工坊」… | 工坊・提示詞組 | B **0lk-E：已收（併入「匯入」既有 ?）** |
| 16 | components/body/RetreatPanel.vue:34 | 橋關著：這段時間技能不算數、容量是 0，已經學會與裝著的都不會丟… | 備援路線 | C（狀態＋影響，擋操作的原因）；可縮成「橋關著」＋「?」 **0lk-E：保留（橋關著的狀態與影響，擋操作的原因）** |
| 17 | components/commission/TakePanel.vue:146 | 右下的開場小窗還開著；接案沒有反應的話，先按它的「接下來」… | 委託・接案 | C（擋操作的原因） **0lk-E：保留（擋操作的原因）** |
| 18 | components/opinion/OpVisit.vue:24 | 擋得住，這一場照常打；擋不住，編輯台被牽制一回合；對手會抓人的話… | 輿論戰・拜訪 | B（結果規則說明） **0lk-E：已收（標題旁新 ?）** |
| 19 | components/opinion/PrepPanel.vue:91 | 這是決定性的一步：沒贏要三選一（重來、回到這個階段開始、接受結果）。 | 輿論戰・準備 | C（影響決定的警告）；若 UI 規則 5 偏好可放「?」 **0lk-E：保留（影響決定的警告）** |
| 20 | components/contract/BoundPanel.vue:82 | 每天持約人會擲一次要不要下新指令，機率…（佇列最多…） | 契約・持約人 | A/B（有數字，建議短標籤＋「?」） **0lk-E：已收（留數字＋新 ?）** |
| 21 | components/home/HomeMapPane.vue:39 | 想出門的時候：走到大門那一格，按 E（或點右欄…） | 家園地圖（首次） | C（首次提示，短） **0lk-E：保留（首次單句提示）** |
| 22 | components/ImageSourceEditor.vue:178 | 還沒有生圖來源。沒有來源時，不會自動畫圖…遊戲照樣玩得下去。 | 設定・生圖來源（空狀態） | A（留「還沒有生圖來源」，其餘收進「?」） **0lk-E：已收（空狀態留前半句）** |
| 23 | components/ModelSourceEditor.vue:115 | 還沒有來源。沒有來源（或沒有金鑰）時，AI 的步驟走程式的退路… | 設定・AI 來源（空狀態） | A，同 #22 **0lk-E：已收（同 22）** |
| 24 | components/ImageSourceEditor.vue:274 | 這個服務不收成人內容；成人的紀錄不走這裡，要在「成人場景」另外選。 | 設定・生圖來源・用途 | C（約 30 字，單句） **0lk-E：保留（單句約 30 字）** |
| 25 | components/media/RecordsTab.vue:32 | 還沒有任何紀錄。戰鬥、場景、事件結束時…在場的鏡頭會各記一則。 | 媒體・紀錄（空狀態，教怎麼產生） | A（留「還沒有紀錄」，其餘收進「?」） **0lk-E：已收（空狀態留前半句）** |
| 26 | components/media/LensPanel.vue:35 | 現在沒有任何鏡頭在場：沒有人裝著錄影的義體，也沒有… | 媒體・鏡頭（空狀態） | A **0lk-E：已收（空狀態留前半句）** |
| 27 | components/home/HomeSidePane.vue:28 | 走到大門或家具旁邊（床、箱子、工作台…），這裡會列出能做的事。 | 家園右欄（空狀態） | C（短、單句） **0lk-E：保留（短單句空狀態）** |
| 28 | components/NetPlaces.vue:22 | 你的意識在網內，這裡沒有現實的街區圖。網內的地方靠「去處」… | 網內・去處 | C（狀態說明，約 50 字，單段）；可 B **0lk-E：保留（網內狀態說明，單段）** |
| 29 | components/WorldReport.vue:74 | 這個世界包含成人內容。這只是提醒，不是限制：… | 世界報告 | C（提醒本身是內容的一部分） **0lk-E：保留（成人內容提醒）** |
| 30 | components/workshop/ComparePage.vue:51、TrialPanel.vue:34,35,99 | 找不到你照的那一版預設…／AI 現在是關著的：試跑會直接走程式的退路… | 工坊（工程師向，狀態句） | C **0lk-E：保留（工程師向狀態句）** |

不列：`empty-note` 的單句空狀態、錯誤與灰掉原因（`data-why`）、資料內容與日誌。盤點是用 grep 掃單行 `<p>/<div>/<span>` 的說明性 class，多行段落或用字串變數的可能漏掉；總計約 30 條（含合併項）。

## 最值得收的前 10 條
1. #2＋#3＋#1：城市移動與街區面板重複三段的移動教學（連續多段、也重複）。
2. #4＋#6：ComfyUI 的 MOSS／預處理兩段長說明。
3. #5：自訂工作流程的轉換說明。
4. #7：任務設計開頭長段。
5. #8：匯入只查形狀的長段。
6. #10：素材「放著當保命符」。
7. #11＋#12：直播排程表單的場景與 AI 說明。
8. #13：用量命中率估計。
9. #22＋#23：生圖／AI 來源的空狀態長句（尾半句收進「?」）。
10. #25＋#26：紀錄與鏡頭的空狀態教學句。

備註：未逐條確認旁邊是否已有 Hint 可併入（多數面板標題旁有或沒有，需要施工時看）。


## 3. 0lk-E 處理結果

- 盤點 30 條：已收 21 條、保留 9 條（#16、17、19、21、24、27、28、29、30）。
- 新開 ?：約 22 個（MoveHint 1 個共用於城市移動頁與街區面板；ComfyPanel 4；任務設計、匯入結果、檢查、素材「留著」、直播單人場景、直播 AI 標籤 2 處、工坊路由、輿論戰拜訪、契約每日機率、各空狀態 4 個等）；併入既有 ? 3 個（#13 用量、#15 提示詞組匯入、#2/#3 街區面板「車站」）。
- 多行／單行掃漏的同類，一併處理：頻道 OpenForm「還沒有頻道」、DiveDialog 家裡接入室、SeriesPanel 推出來的系列。
- 同類但保留：PendingParts（交貨停半路，狀態＋可做的事）、DissectPane／AdultSceneScreen 空狀態（條件，擋操作原因）、LiveDialog 收播被擋、CheckPanel「改到一半」括號（狀態）、DiffPanel／PreviewPane（工程師向狀態）、SceneGate／SceneConfirm（成人內容提醒）、ComfyPanel 模式一句說明（每模式一句）。
