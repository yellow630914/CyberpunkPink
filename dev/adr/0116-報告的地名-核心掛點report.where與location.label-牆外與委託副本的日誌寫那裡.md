# ADR 0116：報告的地名——核心掛點 `report.where` 與 `report.location.label`（牆外與委託副本的日誌寫那裡）

- 工單：dev/work/0im-2.md（待修 0im ②）
- 日期：2026-12-11
- 不變式：(待編號) 1～8（寫在工單第三節，總指揮編號）
- 規格：docs/log/DECISIONS.md 2026-12-11（使用者，0il）「日誌每則的地點在牆外時也寫牆外地名（引擎報告帶地名，動 engine.ts，排在 0ik A 之後）」；dev/work/0il-deep-sea.md 第一節 ②（狀態列的 `netPlaceOf`）；dev/work/0ik-a.md 第 2 節（委託副本的地點 `battlePlaceOf`）；docs/GAME_DESIGN.md 第 9 節 `location`。
- 改掉的：核心 `engine/src/core/types/report.ts`、`core/state/hooks.ts`、`core/state/commit.ts`、`core/state/coreChanges.ts`、新 `core/state/where.ts`；功能 deep、wreck、colony、commission 各一個回答（新 `features/{deep,wreck,colony}/where.ts`、`commission/place.ts`）；畫面 `ui/src/stores/engine.ts` 的 `placeName`（2 行）；設計書 GAME_DESIGN 第 9 節。**存檔格式**：報告的 `location` 多選填 `label`；舊檔沒有照常讀，`state.location` 不變。

## 背景

報告的 `location` 是草稿從 `state.location` 複製的（區、街區、設施；竄網時 netrun 的草稿另帶 `subnet`）。人走進牆外（暗礁、沉船帶、深海、群落、無燈海）或委託的現實副本時，`state.location` 還是走進去之前的接入點或店：日誌每一則寫「內海 · 鯨落 · 蚌殼市的老攤」，副本裡的戰鬥寫「阿蓮雜貨」。0il ② 已經讓狀態列改寫牆外地名（畫面自己的 `netPlaceOf`），日誌讀的是報告，畫面補不了（封存的紀錄、讀檔之後的舊報告都要對）。

`location` 的 id 欄位不能改寫成牆外：任務的「走進」（`enteredLines`）、契約的禁區、居家的觸發點、共同記憶的 `whereOf`、生圖的 `placeOf` 都照 `district`／`block`／`facility` 比對，改了會讓「人在深海」被當成「走進了某個街區」。

要取捨的地方有五個：地名放在哪裡；誰寫；用哪一刻的狀態；好幾個功能都回答時取誰；地名會不會跟著 `location` 變更流進 `state.location`。

## 選項與決定

### 一、地名放在哪裡

- (a) 改寫 `district`／`block`／`facility`：上面那幾個讀者會誤判；網內沒有區的 id 可以寫。
- (b) 另開 `report.where` 欄位（報告的頂層）：封存、`archiveRows`、AI 的前文都讀 `location`，要每個讀者再改一次。
- (c) **`location.label: string[]`**（決定）：給玩家看的地名，外到內一格一個（例 `['深海', '鏡潮・海域的中心']`、`['二樓的辦公室']`）。封存原樣照抄 `location`，自動帶到；id 欄位一個字不動；畫面的 `placeName` 有 `label` 就只寫它（一行）。陣列而不是一個字：畫面要短寫（只取最後一格）或換分隔符號時不用拆字。

### 二、誰寫

- (a) 每個功能自己在草稿裡寫：牆外期間提交報告的不只是那個功能（事件、時間流逝、AI 背景補字、任務、帳單、NPC 的日子），每個發起者都要知道「人現在在牆外」，L6 之間就互相 import 了。
- (b) 用 `report.before` 回傳：`report.before` 的回答是變更與文字，不能改草稿的 `location`（核心刻意不讓掛點改草稿），要放寬就是開了「掛點改草稿」的口子。
- (c) **新核心掛點 `report.where`**（決定）：`{ state, draft? } → { rank, label } | void`，核心在提交每一份報告時問一次（`commitTree`，`report.before` 之前），寫進 `d.location.label`。管那件事的功能回答：wreck（暗礁、沉船帶）、deep（深海、等三選一）、colony（群落、渡口、無燈海）、commission（現實副本，用 `battlePlaceOf`）。**草稿自己寫的 `label` 不算**（核心一律重算），所以發起者不用知道有這回事、也不能寫錯。
- 後果：第二、第三個「人不在 `state.location`」的地方（要地、任務區域、迷宮館、永晝園、簾後館）只要在自己的功能裡掛一個回答，不動核心、不動別的功能。

### 三、用哪一刻的狀態

- (a) 套完變更之後的狀態（「做完之後在哪」）：一份報告裡如果結束了活動（拔線、回海流），地名就是現實的店，和 `location` 的 id 欄位（做之前）不一致。
- (b) **這一份開始時的狀態**（決定；和草稿的 `location` 同一刻）：`location` 整欄都是「做之前在哪」。畫面本來就有「移動類報告改寫做完之後的 `to`」的規則（`logEntryOf`），那條規則讀 `location` 變更，不受影響。接著提交的報告（`report.after`、`time.passed`）各自用自己開始時的狀態問，所以走進深海之後的事件已經寫深海。
- (c) 開始時沒有人回答就用套完變更之後的狀態再問一次（「走進去的那一份寫裡面」）：一般的報告也都要多問一次，嚴格模式下每一份報告多一次整份狀態的比對（測試變慢），而且 `report.before` 看到的與記下來的不同。沒有採用；之後若很多功能都要這個例外再考慮。
- 例外由回答的功能自己處理，核心不改規則：處理函式拿得到這一份草稿。deep 開一趟的那一份（`deep.sea`，從渡口或牆進來）開始時還沒有一趟、出發的渡口或牆在上一份已經收掉了，照「開始時」問會沒有人回答，日誌在「渡口」與「深海」中間冒出一則潛入點；所以 deep 認得自己的 `deep.sea` 草稿，照它寫進的那一趟回答（第一個海域的外圍）。
- 後果：轉場的那一則寫出發的地方（渡口的「潛入深海」寫渡口、「往更深處」寫鏡潮、離開深海的那一則寫深海、開始過礁那一則寫潛入點）；只有開一趟深海的那一則寫深海。要不要全部改成做完之後是待決定（工單第四節第 1 點）。

### 四、好幾個功能都回答

- 牆外的活動會疊：深海三選一走進無燈海時，deep 的那一趟還在、colony 的 visit 也在，兩邊都會回答。（暗礁與沉船帶是同一個功能 wreck，由它自己決定先寫沉船帶。）
- (a) 第一個回答的算數（`route.hops` 的做法）：結果看安裝順序，換順序就換地名。
- (b) **`rank` 外到內，取最大的；同 rank 取先安裝的**（決定）：委託的現實副本 10、暗礁 20、沉船帶 25、深海 30、群落 40（網內的與 `ai.net` 同一個方向：小的在外）。各功能的 rank 是自己的常數，核心只比大小。
- 格式不對（不是 `{ rank: 數字, label: 文字的陣列 }`）丟 `ChangeError` 點名是誰，整串不套（和 `report.before` 一樣）；`label` 去掉頭尾空白、拿掉空的格子，全空當沒回答。內容的名字原樣照抄，不篩選、不改寫（最高準則）。

### 五、地名會不會流進 `state.location`

- 有功能拿報告的 `location`（或 `state.location` 的複製）當 `location` 變更的 `to`。如果 `to` 帶了 `label`，`state.location` 就會記住舊的地名，之後每一份草稿都複製到它（雖然核心會重算蓋掉，存檔裡卻留著一個沒有人維護的欄位）。
- **決定**：核心的 `location` 變更套用時拿掉 `label`。`label` 只在報告上。

### 六、嚴格模式

- `report.where` 和 `report.before` 在同一個 `guardHooks` 裡（各複製一次狀態太貴）；訊息「report.where／report.before 的掛鉤直接改了狀態」，既有白箱測試的比對不受影響。畫面與測試要「現在這一刻的地名」用 `reportLabelOf`（另外檢查處理函式沒有改狀態）。

## 後果

- 一般的現實與一般的子網沒有人回答：報告和以前逐位元組相同；重播固定檔（`tests/fixtures/repro`）只比狀態，不用重產。
- 牆外與委託副本裡的報告帶 `label`；日誌、封存的紀錄寫它。狀態列仍用畫面的 `netPlaceOf`，兩邊寫法對齊（測試守著日誌的地點等於狀態列）；之後可改成狀態列也讀引擎的 `reportLabelOf`，畫面那份規則就能拿掉。
- 委託在選面的步驟（`step: 'face'`）沿用剛做完那一段的圖名（`battlePlaceOf`，和戰鬥結算頁一致）；還沒選面的第一段、內海面、輿論面不回答。
- AI 的請求另有 `ai.net` 與注入資料的 `hereRunRow`，這次沒改；生圖的 `placeOf` 也沒用 `label`。
- 存檔：舊檔的報告沒有 `label`，照舊寫區、街區、設施；不做遷移（舊的報告補不出當時在哪）。
