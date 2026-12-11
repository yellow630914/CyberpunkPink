# 0hx：玩家包被剔除的原因看得懂（原 0f1）

- 狀態：做完（2026-12-11），待總指揮驗收；不 commit、不 stash（工作副本 `.claude/worktrees/agent-af86df3564eedcd17`，分支 `worktree-agent-af86df3564eedcd17`，已先 reset 到 `claude/stoic-gauss-lqlz0t` 的 eae326f）。
- 來源：`dev/待修清單.md` 0hx（原 0f1）；`dev/reports/review-old-queue.md` 0f1 節、N9。
- 執行：cpp-feature＋cpp-ui（子代理）。
- 最高準則：**只改格式驗證不過時的說明文字**。沒有新增任何內容檢查、沒有改任何剔除條件（錯誤與警告的判斷、哪一筆被剔除、輪數都和以前一樣；`0e4` 原有 29 條測試一條沒改全過）。
- 規格：不涉及規則；DATA 15.3／15.5（載入報告）只是換字的顯示，沒有改欄位。

## 一、問題

玩家匯入的包有一筆被剔除時，報告上寫的原因是開發用的資料路徑，兩種樣子：

1. 事件角色檢查（`features/director/roleCheck.ts`，0e4）：「stages[0].options[1].outcomes.success[0].who 等 2 處 用到 $a」。
2. 其他格式檢查（`features/director/body.ts` 等）的句首路徑：「event/ev_x：stages[0].options[1]：沒有 check 的選項只寫 any……」「options[0].text 要是選項的一句話」「versions.masc.stages[1]……」。

另外玩家包的警告和內建世界的一長串警告混在一起。

## 二、做法

### 引擎：`engine/src/features/director/roleCheck.ts`（只改兩種訊息的字）

- 開頭仍是 `kind/id：`（逐筆剔除靠它歸屬到哪一筆，不能動）。
- 接著白話：「事件名」（有 `name` 用名字、沒有用 id）、「（X 版）」、第幾段、**選項的字**（太長截 14 字）、選了之後哪一種結果（成功、失敗、大成功、大失敗、不論成敗）或出現條件、場景對象、requires；共幾處；缺哪個角色；chain 前一件是誰（名字加 id）；後果；**補法**（在 cast 加 `{ role: 'a', gen: {} }`，有 chain 前一件時再加「或讓每一件 chain 到它的事件都帶來這個人」；警告另加「或把文字裡的 $a 改成名字」）。
- 資料路徑收在句尾 `【技術細節：stages[0].options[1].outcomes.success[0].who 等 2 處；角色 a】`。介面看到這個記號收進可展開的「技術細節」。記號常數在 `roleCheck.ts` 與 `ui/src/lib/packView.ts` 各一份（註解互相指）。
- 實例（舊 → 新）：
  - 舊：`event/ev_rain：stages[0].options[1].outcomes.success[0].who 等 2 處 用到 $a，可是這一版的 cast 沒有 a（效果會整筆略過、場景會被拒「找不到對象」；要在 cast 或這一版的 cast 寫 { role: 'a', ... }）`
  - 新：`event/ev_rain：「雨夜來客」的選項「躲在門後面不出聲。」選了之後，成功時的效果（共 2 處）用到了 $a，可是這一版沒有安排 a 這個人。沒有人可以代入 $a：用到它的效果會被整筆略過、場景會因為找不到對象被拒絕，所以這件事件不能載入。補法：在這件事件的 cast 加一位 { role: 'a', gen: {} }（也可以指定 npc 或 known）。【技術細節：stages[0].options[1].outcomes.success[0].who 等 2 處；角色 a】`

### 介面（`ui/`）

- `ui/src/lib/packView.ts`：新增 `plainPath`（路徑換白話：`stages[0].options[1].outcomes.success[0]` → `第 1 段 › 第 2 個選項 › 成功時的第 1 筆效果`）、`splitReason`（句子拆成白話與技術細節：認引擎的 `【技術細節：…】`；沒有的就看句首「種類/id：」之後是不是路徑，是就換白話、原路徑放進細節，其餘的字與句首原樣；不是路徑的句子原樣）、`entryName`（用玩家自己包裡的 `name` 欄標出是哪一筆；只讀名字）。
- 新元件 `ui/src/components/ReasonText.vue`：白話在前，細節收進 `<details>「技術細節」`。
- `WorldReport.vue`：被剔除的每一筆多顯示「名字」（有給 `packs` 且查得到才有；`kind/id（op）` 照舊）；原因走 ReasonText；**警告分兩區**：「你的世界包的警告」（`w.pack` 是玩家的包）在前、「內建世界的警告」另放（沒有玩家的包的警告時仍是原本一區「警告」）。每條仍是 `data-warning`。
- 呼叫端：`NewGameScreen.vue`（傳 `chosenPacks`；被擋的包的整包原因走 ReasonText）、`PackReportDialog.vue`（載入時讀存在瀏覽器的包只拿來查名字）、`PackIoPanel.vue`（匯入、匯出的問題清單走 ReasonText）。
- 沒有動 `ui/src/stores/engine.ts`；沒有新增引擎的報告欄位（`LoadReport` 型別不變）。

## 三、不變式3094

- 3094　玩家的包被剔除時，原因句要讓玩家看得懂：事件角色檢查的訊息寫出事件名、哪個選項（它的字）、哪一種結果、缺哪個角色與補法，資料路徑只在句尾「【技術細節：…】」；介面把句首是資料路徑的原因換成白話的路徑說明，原路徑收進可展開的細節。只是說明文字，不改檢查、不改剔除條件。測試：`engine/tests/features/0e4-event-role-check.test.ts`「原因寫成白話（0hx）」、`ui/tests/editor/0hx-pack-reasons.test.ts`。

## 四、驗證

- `engine/tests/features/0e4-event-role-check.test.ts`：34 條全過（原 29 條沒改；新增 5 條）。
- `ui/tests/editor/0hx-pack-reasons.test.ts`：9 條全過（新）；`ui/tests/editor/M7-ui-editor-io.test.ts`：27 條全過（含「載入報告的畫面」原句原樣顯示那條）。
- engine `npx tsc --noEmit`：0 錯。ui `npx vue-tsc --noEmit`：0 錯。
- engine `npx vitest run tests/smoke src/features/director`：37 檔 460 條全過（含分層檢查）。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。
- 正式包 `npm run check-pack -- packs/base/pack.json`：ok、0 錯（警告 1045 條，含的訊息格式已換）。

## 五、沒做的與留給總指揮決定的

1. **只有句首是路徑的句子才會被換白話**：路徑出現在句子中間的原因（例如訊息裡夾著別處的欄位名）不處理；句首路徑帶 `.欄位` 的有處理（`options[0].text 要是…` → 「第 1 個選項 › 文字（text）：要是…」）。更廣的整理要逐個驗證器重寫字，不在這張單。
2. **名字**只在玩家自己的包裡查得到時才標（介面讀包內的 `name` 欄）；被剔除的筆沒有 `name` 就只有 `kind/id`。若想引擎端的報告直接帶 `name`，要在 `shell/packs.ts` 的 `PackReportRow.excluded` 加一個選填欄位（屬於「報告欄位」，這張單沒做；需要的話開給 cpp-architect）。
3. `dropped`（只丟某一欄）那一區的 `msg` 沒有改，只多了名字。
4. 工作副本裡 `engine/node_modules`、`ui/node_modules` 是指到主工作區的符號連結（`git status` 會顯示未追蹤，不要提交）。
