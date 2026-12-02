# M5-curtain-board

- 交給：cpp-feature（sonnet；引擎的那一半）與 cpp-ui（sonnet；畫面的那一半，引擎做完再派）　（**第三波**；M4 的 P57 留給 M5 的「檔期榜上別隊的模擬與月榜升席」，2026-11-26 M4 對帳時開的）
- 目標：簾後館的檔期榜與月榜：每週結算當週的總打賞、其他隊由模擬補上、前三名拿一份獎金；月榜前三升一個席次。
- 規格出處：CYBERSPACE 8.8 節「檔期榜」那一條（「每週結算當週總打賞，其他隊由模擬補上。前三名拿一份獎金（等於破關獎金）。月榜前三升席次、拿貴賓邀請。」）與席次的表（貴賓席：館方邀請——月榜前三，或贊助人點名）；dev/adr/0019 第十二節與 P57；dev/adr/0020 文末「M4 對帳」V60；`engine/src/features/curtain/model.ts` 檔頭（`week`、`member`）、`member.ts`、`heat.ts`（`tipsRatio`）。
- 可以改的路徑：`engine/src/features/curtain/`（新檔 `board.ts`；`model.ts`、`index.ts`、`view.ts`、`patch.ts` 加欄位與掛鉤）、`engine/tests/features/M5-curtain-board.test.ts`；畫面：`ui/src/dialogs/CurtainDialog.vue`、`ui/src/components/curtain/`（新增一個榜的元件）、`ui/src/stores/engine.ts`（只加轉接）、`ui/tests/curtain/M5-ui-curtain-board.test.ts`。
- 可以用的介面：curtain 自己的 `readCurtain`、`curtainRules`、`curtain.patch`、`week`（`index`、`tips`、`runs`）、`member`（`tier`、`suspended`、`clears`）、`TIER_IDS`、`tipsRatio`；掛鉤 `time.passed`（這個功能已經在聽：簽的檔期的週結）；`weeklyCrossings`；固定亂數（存檔種子＋週次＋隊的編號，不推進游標）；`cash` 變更。
- 不可以做的事：不 import 別的功能；別隊沒有任何內容（只有代號與一個數字）；不改一趟的結算、場熱、打賞的算法；沒有會員證、停權、或那一週一場都沒上的不上榜、不出報告；共同的規定見 dev/work/M5-plan.md。

## 新的格式與鍵

- `curtain_rule` 多 `board`（暫定，V60）：`{ teams: 7（別隊幾隊）, runs: [1, 3]（每隊一週上幾場）, heat: [25, 95]（每一場結算時的場熱落在哪）, top: 3, month_weeks: 4, names: string[]（別隊的代號，預設「甲隊」～「庚隊」） }`。
- 狀態 `state.ext.curtain.board`：`{ weeks: Array<{ index, tier, mine, rank, others: number[]（由高到低）, prize }>（最近八週）, month: { from: 週, mine: number, others: number[] } }`。
- 報告：`curtain.board`（kind `downtime`）：這一週的名次、前三名的數字、拿到的獎金；月結的那一週多一段。
- 匯出：`boardView(k, state)`（這一週到現在的打賞、上一週的榜、月榜的累計與還剩幾週）、`boardOf`。

## 要做的（引擎）

1. **每週結算**（`time.passed` 跨過週一 06:00；一次跨好幾週各算一次）：剛結束的那一週 `week.index` 對得上而且 `week.runs` 不是空的，才結。自己的數字是 `week.tips`（開過內場直播的加倍已經在裡面）。
2. **別隊的模擬**：每一隊照固定亂數擲場數（`runs` 的範圍），每一場擲一個場熱（`heat` 的範圍），那一場的打賞＝玩家這個席次的破關獎金 × `tipsRatio(場熱)`；合計是那一隊這一週的打賞。同一個存檔、同一週問幾次都一樣。
3. **名次與獎金**：把自己和別隊由高到低排，同分時玩家排前面；前 `top` 名各拿一份獎金＝這個席次的破關獎金（進現金或帳戶：照一趟結算的那一種）。玩家不在前三名就沒有獎金，報告照出（一句名次）。
4. **月榜**：每 `month_weeks` 週一段（從第一次上榜那一週起算），把這幾週自己的與每一隊的打賞各自加總；一段結束時玩家在前三名：席次升一級（`TIER_IDS` 的下一個；已經是最高的不升，改給一份獎金）。升席之後保證金與會費照新席次的算，下一次報名與下一個週一生效。M4 的升席是面談（`member.ts`：一席一席升、要街頭信譽與一次檢定，過了就是 `{ ...member, tier, clears: 0 }`）；月榜的升席不經面談、不看信譽，直接做同一個改動，報告一句「館方把你請到了<席次>。」
5. `boardView` 給畫面：別隊只給代號與數字。

## 要做的（畫面）

簾後館的對話框多一個「檔期榜」分頁：這一週到現在的打賞、上一週的名次與每一隊的數字（自己那一列標出來）、拿到的獎金、月榜的累計與「還有幾週結算」；沒有會員證時不顯示這個分頁。數字全部讀 `boardView`。

## 驗收條件

引擎（`engine/tests/features/M5-curtain-board.test.ts`；用 M4 冒煙的簾後館情境，直接用 `curtain.patch` 把 `week.tips` 設成要的數字）：

- 同一個種子、同一週，`boardView` 問兩次別隊的數字相同；換一週不同。
- 自己的打賞比每一隊都高：第一名、拿到一份等於破關獎金的錢；剛好第四名：沒有錢、報告有名次。
- 這一週沒上場：沒有 `curtain.board`；停權中：沒有。
- 一次跨兩個週一：結兩次，第二次因為沒上場不出報告。
- 月榜：四週累計在前三名 → 席次升一級；已經是貴賓席改拿獎金；不在前三名什麼都沒有；下一段從頭算。
- 存檔讀回來榜還在；`weeks` 只留最近八筆。
- M4 簾後館的測試原樣全過；`npm test`、`npx tsc --noEmit`、分層檢查全過。

畫面（`ui/tests/curtain/M5-ui-curtain-board.test.ts`）：分頁上的名次、每一隊的數字、獎金等於 `boardView`；沒有會員證時沒有這個分頁；`ui` 的 `npm test` 與 `vue-tsc` 全過。

## 依賴

M4 的簾後館。排在 M5-live-houses 之後（都改 `features/curtain`；那一張的內場直播加倍會進 `week.tips`）；不依賴 `live`。

## 完成時回報

改了哪些檔、測試結果、V60 的暫定數字實際寫進規則表的樣子（給 M5-data-rules 與平衡的 session）、升席走的是哪一條路、「貴賓邀請」這一張的讀法（升到貴賓席就是邀請）和設計書對不對得上。

## 做完了（引擎那一半）（2026-12-02）

改了：`engine/src/features/curtain/board.ts`（新）、`model.ts`（`board` 規則與型別、`BoardWeek`／`BoardMonth`／`BoardState`、`readCurtain` 讀 `board`、格式檢查）、`patch.ts`（`board`、`promote` 兩個欄位）、`index.ts`（`time.passed` 順序 12 的掛鉤與匯出）；測試 `engine/tests/features/M5-curtain-board.test.ts`（23 個）。畫面那一半（`ui/`）還沒做。

- `curtain_rule.board` 預設：`{ teams: 7, runs: [1, 3], heat: [25, 95], top: 3, month_weeks: 4, names: ['甲隊'…'庚隊'] }`（names 不夠用天干、再多用序號）。
- 報告 `curtain.board`（kind `downtime`）；匯出 `boardView`、`boardOf`、`rivalsOf`（`curtainRivals`）、`rankRows`、`settleWeek`。
- 升席走的是 `curtain.patch` 的 `promote`（`{ ...member, tier, clears: 0 }`，和面談同一個改動，不經面談、不看信譽）；不整筆覆蓋 `curtainChange`，因為同一個週一帳單的 `feeSettled` 已經先寫了會員（會費、停權）。
- 暫定讀法與設計書對照（逐條）見回報。


## 做完了（畫面那一半）（2026-12-02）

引擎沒動（`engine/`、`docs/` 都沒改）。測試：`ui/tests/curtain/M5-ui-curtain-board.test.ts` 7 個全過；ui 全套 70 個檔、1089 個全過；`vue-tsc --noEmit` 0 個錯。紅燈 0。

- `stores/engine.ts`：`curtain.board()` 轉接 `boardView`。
- 新元件 `components/curtain/BoardPanel.vue`：「這一週」（到現在的打賞、上了幾場、沒上場寫明不上榜）、「上一次的榜」（第幾週與席次、你的名次、獎金或「沒有（前 N 名才有）」、含你與別隊的排名清單：自己那一列標「你」、前 N 名有記號，別隊只有代號與數字）、「月榜」（這一段的累計、還有幾週結算、目前名次、前 N 名的獎勵是升席或獎金、排名清單）、「最近幾週」（名次與獎金）。全部讀 `boardView`，元件裡沒有排名、獎金、亂數的運算（測試掃原始檔）。
- `dialogs/CurtainDialog.vue`：`boardView.active` 為真（有會員證且沒停權）才多「檔期榜」分頁；`initial` 多收 `'board'`。
- 測試是真的走過一個週一：把這一週寫成打賞很大（第一名、拿一份獎金）或 0 但上了場（第四名以後、沒有獎金），時間推到引擎自己結出一份榜，再和 `boardView` 逐格比；沒有會員證時沒有分頁也沒有 `data-board`。

**沒做到的／限制**：月榜升席的當下沒有專屬提示（引擎報告「館方把你請到了<席次>。」走一般的報告提示）；沒測四週跑完的升席，那是引擎測試的事。

**引擎缺的**：沒有。

**UI 設計書要跟著改**（簾後館的對話框那一節，請標「暫定」）：分頁多「檔期榜」（有會員證且沒停權才有）；內容四塊：這一週、上一次的榜（名次、獎金、含自己的由高到低排名清單，前三有記號）、月榜（累計、還剩幾週、前三的獎勵：升一席或獎金）、最近八週的名次與獎金。別隊只顯示代號與數字。
