# 0hs＋0ht 家園畫面與背包、睡覺與打工（舊單 0fh、0fj、0fi、0fk 合併）

來源：dev/reports/review-old-queue.md 的 0fh／0fi／0fj／0fk 小節；使用者 2026-12-11 裁決睡覺規則（可選 4／6／8 小時、再睡間隔改成醒來後 6 小時）。
最高準則：沒有處理任何玩家匯入的東西。提示詞沒有改（沒有新增規則段落，版本號不動）。

## 0hs 家園畫面與背包

| 項目 | 做法 |
|---|---|
| W9 自己的家每次進門重新探索 | `features/home/enter.ts` 新增 `litChanges`：進門（enterDraft）與升級換實例（swapChanges）時，整個版面每一張圖的每一格都標成看過。只動「看過」，視線與人看得到哪一格不變。走路與擺設模式都看得到整個房間。 |
| W10 走路模式點家具只說「切到擺設才能動它」 | `ui/src/lib/useHomeBoard.ts` 的 `toFurniture`：點家具會走到它四個邊上最近、走得到的那一格（走路是引擎的 gridMove），到了說「右欄『這裡』可以選要做什麼」；沒有用途就說可以切到擺設搬動。不替玩家直接做（床是睡一覺，要選時數）。 |
| W19 家的數字看不懂 | `HomeStats.vue`、`PeoplePanel.vue`：「住戶 0／1」改成「同住的人 0・最多 1 位」，「床 1・睡的人 1」改成「床 1 張・睡這裡的 1 位（含你）」，說明也改白話。**舊港房租**：查過，開局的「貨櫃屋的房租」現金 120 本來就進帳單（探針：`currentLines` 有 rent，pay 是 cash，因為舊港住處 `cash_ok: only`）；畫面上「帳戶要付 0」是因為這筆付現金，不是漏算。沒有改引擎。 |
| W20 在家裡按「家園 H」沒反應 | `ui.homeKick`（`stores/ui.ts` 新增計數）：App.vue 的 H 與 MainScreen 的工具列「家園」都加一；`useHomeBoard` 監聽，**人在家裡時在走路與擺設之間切換並說一聲**；不在家裡時照舊只開擺設。 |
| 0fj 存進置物箱把穿著的脫掉 | `features/home/stash.ts`：`stashPutBlock` 擋掉穿著、戴著、帶著的東西（讀各隊員 `actor.ext.gear`，和 trade 一樣只認格式不 import gear）：「…正穿戴在身上，先脫下來才能放進箱子。」；同一種有幾件穿在身上時，能放的數量要扣掉它（「有 N 個穿在身上，能放的只有 M 個；其餘的先脫下來」）；成品看 uid。事後由 gear/stale.ts 寫「脫下來了」的情形不會再發生。 |
| 0fj 箱子與背包兩欄疊在一起 | `StashPanel.vue`：兩欄改 `repeat(auto-fit, minmax(min(100%, 240px), 1fr))`，窄時自動換成一欄；背包列多一行「穿著中（誰）」（讀 `wearerNames`）。 |

## 0ht 睡覺與打工

| 項目 | 做法 |
|---|---|
| 睡一覺可選 4／6／8 小時（預設 8） | `rest_rules.json` 新增 `sleep_choices: [4, 6, 8]`（schema `rest_rule.json` 同步）；`sleep_minutes: 480` 留著，意思改成「預設時數與睡滿的基準」。`sleepDraft(k, state, { hours })`；`sleepLengths(k)` 回傳可選時數（hours、minutes、default、ratio）。不在清單的時數被擋（「睡覺只能選 4、6、8 小時。」）。時間照選的時數走，`rest.done` 的 minutes 也是選的。 |
| 回復量 | **規格沒寫，照時數比例**（暫定）：最後的回復率（睡處＋藥＋舒適度，夾 −50%～100% 之後）乘 `時數 ÷ 8 小時`，4 小時回八小時的一半。感載與餘韻照舊全退；睡處的價錢不分時數（一晚價）；每週睡了幾次的計數器、`rested`、家的溫暖這些「睡一覺」的效果短睡也照給（沒有另外規格）。畫面睡覺區寫「回復量是睡滿 8 小時的 N%」。 |
| 再睡的間隔 | `sleep_gap_hours: 16 → 6`：**上次睡醒**（`lastSleep` 本來就是醒來的時間）後要過 6 小時。擋下的句子本來就寫還要多久（「剛睡醒，要再過 N 才能再睡；累了可以先喘口氣。」）；畫面沒有改這句。 |
| 睡覺時數的畫面 | 休息視窗 `RestDialog.vue`：睡覺區有「睡幾小時」按鈕列（預設選 8）。在家床旁邊的「這裡」、街上設施的「這裡」：睡一覺展開成「睡 8 小時」（排第一，E 做它）「睡 4 小時」「睡 6 小時」（`lifeView.sleepChoices`；設施的價錢照留）。`stores/engine.ts` 只加 `rest.lengths()`、`rest.gapHours()`、`rest.sleep(spot, pay, hours)`。 |
| 中午睡寫「醒來天亮了」 | 兩處：(1) 定案的結果句多一句「醒來時是下午。」（清晨、上午、中午、下午、晚上、深夜；引擎 `wakeText`，AI 關著時固定句也是這句，不帶鐘點數字以免被 H4 擋）；(2) 寫正文請求的 report 多一個鍵 `wake`（「第 3 天 15:00，下午」，睡之前的時間加草稿的 time 變更；`shell/narrated.ts` 的 `wakePart`，只有 `rest.sleep` 的報告有，別的請求逐位元組不變）。請求原本的 `here` 時間是睡之前的時刻。沒有改提示詞，所以沒有新增「wake 是什麼」的規則句：靠結果句寫明；若重驗 AI 還是寫「天亮了」，下一步是在 narrate 的規則多一句（要改提示詞版本）。 |
| W13 打工做完事件蓋掉結果 | 事件是導演在報告提交後照觸發點 `work` 放行的，沒有改導演。畫面：`WorkDialog` 做完時如果事件視窗跟著開了，把這一班的結果（`ui.recap`）寫在**事件視窗最上面**（`EventDialog` 的「剛才的打工」，事件收掉就清）。結果不再要關掉事件後往紀錄下面找。 |
| W14 雇主對不起來 | 原因：打工視窗只寫職稱，第一班才生出雇主（`employer_role`），做完收親密度的是那個生成的人，和玩家面前的「攤主」不是同一位。(1) `WorkDialog` 上班前寫「雇主：賣乾貨的攤主（還沒見過；上完第一班才認識，名字會寫在結果裡）」；(2) 引擎 `work/shift.ts`：生成雇主的工作，每一班的結果多一句「你在這裡認識了{稱呼＋名字}，往後這份工是他派給你的。」（第一班）或「這份工的雇主是{稱呼＋名字}。」，AI 與玩家看到的是同一個人。 |

## 改了哪些檔

- engine：`src/features/home/enter.ts`、`src/features/home/stash.ts`、`src/features/rest/model.ts`、`src/features/rest/ops.ts`、`src/features/rest/index.ts`、`src/features/work/shift.ts`、`src/shell/narrated.ts`；`data/rules/rest_rules.json`、`data/schemas/rest_rule.json`。
- ui：`src/lib/useHomeBoard.ts`、`src/lib/lifeView.ts`、`src/stores/ui.ts`、`src/stores/engine.ts`（只加三個轉接）、`src/App.vue`、`src/screens/MainScreen.vue`、`src/dialogs/RestDialog.vue`、`src/dialogs/WorkDialog.vue`、`src/dialogs/EventDialog.vue`、`src/components/home/{HomeStats,PeoplePanel,StashPanel}.vue`。
- 文件：`docs/systems/DOWNTIME.md`（開頭時間的一行、2.2 節睡一覺）。DECISIONS 由總指揮寫。
- 測試：新 `engine/tests/features/0ht-sleep-length.test.ts`；改 `M2-rest-housing`、`M2-rest.boundary`（16 小時改 6 小時）；`M5-home-furnish`（全亮、穿著的不能存）；`ui/tests/home/M5-ui-home.test.ts`（W10、W20、睡覺選時數、畫面字）。

## 新不變式（3106～3110）

1. 3106：自己的家進門與升級後，家的地圖每一格都是看過的。
2. 3107：睡一覺的時數只能是 `sleep_choices`（預設 4、6、8）；回復量按時數比例；再睡的間隔是上次睡醒後 6 小時。
3. 3108：睡一覺的結果句與正文請求（`wake`）帶醒來的時段。
4. 3109：穿著、戴著、帶著的東西不能存進置物箱。
5. 3110：生成雇主的打工，每班結果寫出雇主的稱呼與名字。

## 給測試 session 的重驗步驟（瀏覽器）

1. 家：進門就整個房間都看得到（不是只有門口一圈）；出門再進門、擺設模式也全亮。
2. 走路模式點床：人走到床邊，toast 說「你在折疊床墊旁邊。右欄『這裡』…」；右欄「這裡」列「睡 8 小時／睡 4 小時／睡 6 小時」。不再出現「切到擺設才能動它」。
3. 在家裡按 H（也試工具列「家園」）：切到擺設並說一聲，再按 H 回到走路。不在家裡按 H 照舊開擺設。
4. 「同住的人」那格與「人」分頁的數字是白話。舊港開局看帳單：貨櫃屋的房租現金 120 有在。
5. 置物箱：穿著的衣服那一列顯示「穿著中」、「放 1」灰掉並寫先脫下來；兩欄在窄的右欄裡不疊。
6. 睡覺：休息視窗選 4 小時，時間只過 4 小時、回復約一半；剛睡完再睡被擋，寫「要再過 N」；睡滿 6 小時可以睡。中午睡 4 小時，結果句與正文寫醒在下午，不寫天亮（AI 開著時看正文）。
7. 打工做完碰到事件：事件視窗最上面先寫這一班的結果；第一次打工後結果裡有「你在這裡認識了…」，之後親密度也是這個人。

## 沒做的與原因

- W14 的根本沒改（打工視窗按的是地圖上的攤主，卻是另一位生成的雇主做事）。這次只讓字與結果一致。**要使用者決定**：是否改成「雇主就是面前那位具名 NPC」（要動 `work` 與 `npcs` 的生成方式，也影響已寫好的 19 份工作資料）。
- W13 的根本（導演在報告後馬上放行事件）沒動導演：沒有新增掛點。事件與打工結果的內容不搭（大成功卻罐頭砸下來）是事件資料的事。
- 第 2 階段條件「另外的條件」沒寫是什麼（world-shop-work 的同一段）：不在這張單的範圍，沒動。
- 畫面睡覺時數沒有記住上次選的（每次預設 8）；按設計列三個選項最直接。
- 提示詞沒有改（沒有新規則句、版本號不動）；若 AI 仍寫「天亮了」再補（見上）。
