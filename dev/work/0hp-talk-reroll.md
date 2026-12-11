# 0hp：說話視窗、稱呼與重擲（原 0fb、0fn C2／C3／C4、0fq、0f4）

- 做的人：cpp-ui（2026-12-11）。來源：`dev/reports/review-old-queue.md` 的 0fb、0fn、0fq、0f4 節；原始報告 `dev/reports/0s-feature/create-save.md`、`net-event-free.md`（`origin/claude/0s-real-ai`）。
- 不變式：3092。測試 `ui/tests/fix/0hp-talk-reroll.test.ts`。

## 工單

1. TalkDialog、PeoplePanel 寫死「他」改成照角色性別（使用者裁決：他／她不要限太死；AI 正文人稱不處理）。
2. 建角換性別時稱呼跟著換。
3. 親密度旁的「生」寫全名與起點。
4. 找不到重擲（0fq）。
5. 自由行動後日誌的「重試」「重擲」看得到點不到（0f4）。

## 已做

### 1 他／她／對方
- 根因：`TalkDialog.vue`、`components/home/PeoplePanel.vue` 的字串寫死「他」。
- 修法：`ui/src/lib/peopleView.ts` 新增 `heOf(npc)`，用引擎固定的對照表 `PRONOUN_OF_GENDER`、`NEUTRAL_PRONOUN`（`engine/src/features/director/seams.ts`，從 director 的 index 匯出，和事件文字 0h7 同一張：女、TS、扶他「她」，男、男娘「他」，沒有性別「對方」）。TalkDialog 用 `he`（npc 的性別）；PeoplePanel 用 `heId(id)`（查 `e.people.npc`）。涵蓋：認識他、還不認識他、他的模樣、想請他幫什麼、他最近、請他搬走、他會搬走、留他過夜、請他留宿、請他同居、帶他回來、請他來做、請他做。
- 沒動：`engine.ts` 裡的動作名（`'請他住進來'`、`'請他搬走'` 只是失敗訊息的前綴）、註解裡的「他」；`equip.ts` 的「請他卸下」屬 0hj。

### 2 建角稱呼跟著性別
- 根因：`NewGameScreen.vue` 稱呼預設「她」，換性別沒有人改。
- 修法：新增 `pronounTouched`；玩家自己動過稱呼下拉就不再自動換（「祂」「自訂」照玩家選），沒動過時 `watch(basic.gender)` 依引擎的 `PRONOUN_OF_GENDER` 換。對照表沒有的性別不動。

### 3 「生」
- `TalkDialog.vue` 的親密度旁改寫「生（陌生）」，滑鼠提示寫「陌生（−19 起）」；「?」說明裡每段寫成「生＝陌生（−19 起）」。全名表 `STAGE_FULL`（`peopleView.ts` 的 `stageFull`）只是畫面用字，門檻照引擎的 `STAGES`。
- 沒做（0hc）：出身夥伴開局親密度 0，使用者裁決要起始給熟識；那是引擎資料，併 0hc。

### 4、5 重擲（0fq、0f4）
- 根因：重擲按鈕只掛在任務鏈列的「現在那一步」上，而那一步多半是「套用」或「正文」，不能重擲；擲骰那一步收在「其他 N 步」裡要展開才看到。任務鏈列在「出錯時展開」設定下平常也不顯示（預設是「一直展開」）。回退旁邊沒有任何說明。
- 修法：
  - 新元件 `ui/src/components/live/RerollButton.vue`，放在主畫面工具列「回退」旁（`MainScreen.vue`）。挑出 `stepActions(s.id).reroll === null`（引擎說能重擲）的那一步呼叫 `e.reroll(id)`；不能按時用 ReasonButton 說原因（沒擲過、整條鏈同一個原因就照引擎的句子、否則「這一樓沒有擲骰可以重擲」）。提示寫「回退不會重擲」。
  - `ChainBar.vue` 的 `reroll` 事件改帶步驟 id，`MainScreen.vue` 傳給 `e.reroll(id)`。
  - `0as U31` 的測試規定現在那一步只放兩顆鈕（重試、用規則），所以沒有把擲骰那一步的重擲搬到現在那一步。
- 0f4：原報告要瀏覽器重驗；靜態判斷成因同 0fq（點不到的是被收起來的步驟上的鈕，加上「現在那一步」不能重試的 apply）。工具列這顆鈕不依賴任務鏈列顯示，視為一併處理，仍請測試 session 在瀏覽器重驗。

## 改動檔
- `ui/src/lib/peopleView.ts`、`ui/src/dialogs/TalkDialog.vue`、`ui/src/components/home/PeoplePanel.vue`
- `ui/src/screens/NewGameScreen.vue`
- `ui/src/components/live/RerollButton.vue`（新）、`ui/src/components/ChainBar.vue`、`ui/src/screens/MainScreen.vue`
- `ui/src/stores/engine.ts`：只改一行，`reroll` 多收一個選填的步驟 id（`game.reroll(id)`；沒給就是引擎預設的 `'roll'`）。
- `ui/tests/fix/0hp-talk-reroll.test.ts`（新）

## 沒做、回報
- 0fn C2（小請託按「做」直接擲骰、沒讓玩家說要請什麼）：TalkDialog 的「請他幫一個大忙」已有輸入欄，小請託那一列要不要加欄，需要規格；未動。
- 0fn C3（「提議關係（要你確認）」找不到確認鈕、待處理 0）：要先查引擎有沒有「提議」的確認入口（`e.people` 沒有看到對應動作），回報 cpp-architect；未動。
- 0fn C4 開局親密度：併 0hc。
- AI 正文人稱：依使用者裁決不處理。
- 沒有在 ui/ 裡發現新的規則寫在畫面；`heOf` 與 `PRONOUN_OF_GENDER` 都是引擎的表。

## 驗證
見交回簡報。瀏覽器重驗（重擲鈕位置、手機工具列放不放得下，會收進「更多」）請測試 session 做。
