# 0bi：真 AI 回歸 0aw 之後剩下的三項（#28 睡覺正文、scene_gate 字數、flirt 的性質與目的）

來源：dev/待修清單-已完成.md「測試 session 回歸 8915a65」。上一輪的改法在 dev/work/0aw-ai-followups.md。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 改動的路徑：
  - `engine/src/features/rest/ops.ts`（喘口氣、睡一覺的結果句）、`engine/src/features/sites/areaRun.ts`（營地睡一覺的摘要）、`engine/src/features/colony/ferry.ts`（渡口長休的摘要）。
  - `engine/src/shell/ai/people.ts`（新函式 `narrateFrame`）、`engine/src/shell/narrated.ts`、`engine/src/shell/ai/freeAction.ts`（`narrateInput`、退路文字 `NARRATE_PROMPT`）、`engine/src/shell/battle.ts`：寫正文的 `<report>` 多 `protagonist`、`pov`、`day`。
  - `engine/src/shell/ai/sceneTasks.ts`（`NATURE_HINT`、`GOAL_HINT`、`choiceLine`、`trigger.text`、`gateTriggerLine`、`GATE_RULES` 第 4 條）、`engine/src/shell/ai/sceneChains.ts`（`gateInputOf` 帶 `text`）。
  - `engine/data/prompts/tasks/narrate.json`、`tasks/scene_gate.json`、`version.json`（0.3.6）、`index.ts`（版本說明）。
  - 設計書：`docs/systems/PROMPTS.md`（5.2 execution、5.5 scene_gate、6.7 視角）。
  - 測試：`engine/tests/shell/0bi-ai-prose-fixes.test.ts`（新，13 條）、`tests/shell/0aw-ai-followups.test.ts`（版本檢查改成不低於 0.3.5）、`tests/whitebox/M2-fix-review.whitebox.test.ts`（滿血喘口氣的句子）。
- 不可以做的事：不動 `ui/`（`engine.ts`、AdultSceneScreen、scene 元件、對話框）、`engine/src/features/npcs/`、`quest/`；不改核心（L0～L5）：沒有新增效果種類、掛點或報告草稿欄位；不變式寫「(待編號)」，不動 `dev/invariants.md`。
- 最高準則：只調整「給 AI 的脈絡」與提示詞文字；沒有任何掃詞、過濾、改寫，沒有改 AI 交回來的性質與目的；年齡限制（H5、18 歲）沒有動。

## 1. #28 睡覺正文的「前幾天殘留」與名字混用

**根因（兩個）**

1. 結果句寫死「感載與餘韻都退了」：`rest/ops.ts` 的喘口氣與睡一覺不管感載、餘韻是不是 0 都這樣寫，而這些句子就是 `<results>`（定案的結果）。開局第一晚兩個數值都是 0，AI 拿到「退了」就自己補成「前幾天殘留的感載與餘韻像潮水一樣退去」。營地（`areaRun.ts`）、渡口長休（`colony/ferry.ts`）同一個毛病。
2. 沒有視角與天數：`<report>` 只有 `actor`（名字）與 `people`（名字、關係標籤）；沒有任何一處告訴 AI 哪一位是玩家、用什麼人稱（PROMPTS 6.7 節「預設第二人稱」，但 `{{pov}}` 沒人登記，預設資料也沒寫「你」），也沒有遊戲天數。所以 AI 照名字寫成「露在你單位的房間裡躺下」，並且不知道這是第 1 天。

**改法**

- 結果句只寫真的退掉的東西：看這一份變更裡有沒有感載、餘韻往下的變更；兩種都有寫「感載與餘韻都退了」，只有一種只寫那一種，都沒有就不提（「你在…睡了一覺（8 小時）。」）。營地與渡口同樣處理。
- `shell/ai/people.ts` 新增 `narrateFrame(state)`：回 `{ protagonist, pov: 'second', day }`（沒有主角是空的）；`narrateInputOf`（narrated、場景結束等共用）、自由行動的 `narrateInput`、戰鬥結束的 `narrate` 輸入都放進 `<report>`。day 是行動開始時的天數。
- 提示詞 0.3.5 → 0.3.6：narrate 的 execution 多兩條：「視角是第二人稱：protagonist 一律寫成『你』，不寫他的名字，也不用『他』『她』；別人對白裡叫他的名字不算」「day 第 1 天沒有『前幾天』『昨天』『從前』，不補寫報告與 <results> 沒有的過去」。程式裡的退路文字（`NARRATE_PROMPT` 的 framework）也補一句。

## 2. scene_gate 的請求字數

**查證**：flirt → `adult_action` 鏈 → `scene_gate` 步驟走的就是 `sceneTasks.ts` 的 `gateTask`，`adult: []` **有生效**：用假的服務商跑真的鏈（預設資料與退路文字兩種），送出的 system 沒有 `<adult_scene>`，也沒有那一塊的任何一行（測試鎖住）。預設資料的 `adult_scene` 實際是 1,020 字，不是 0aw 寫的 1,500 字（0aw、PROMPTS 5.5 的數字寫大了，已改）。

**為什麼測試 session 只看到少約 30 token（推測）**：系統提示詞各層有快取斷點（general、adult、tail 各一個）。成人區塊在 adult 層；拿掉它之後，少掉的是 `cacheWrite`（第一次）與 `cacheRead`（之後），不是 `input`。如果測試 session 比的是用量裡的 `input`（沒快取的那一小段：user 訊息），自然只差幾十 token。請它比 `input + cacheRead + cacheWrite` 的總和，或比 `scene_gate` 與 `scene_talk` 的請求全文字數。

**沒有改程式**：沒有 bug。測試只是把「真的鏈」的請求字數與有無 `adult_scene` 鎖起來（原本 0aw 只鎖預覽那條路）。順帶看到 `<input>` 的 JSON 又重複了 `trigger`、`natures`、`goals`（它們已經在各自的標籤裡），約 500 字，是 user 訊息裡沒快取的部分；要拿掉得連假的服務商（讀 `<input>` 的 natures）一起改，這張單沒做，列在回報給總指揮決定。

## 3. flirt 成功後 scene_gate 回 trade、info

**根因**：scene_gate 的輸入脈絡不足，不是程式判錯。
- `<trigger>` 只有「誘惑、搭訕（成功）：判定的理由」：玩家寫的原話（`input.text`）只在判定沒給理由時才當摘要，平常 scene_gate 看不到。
- `<natures>`、`<goals>` 只有「id：名字」，提示詞也沒說各項是什麼意思。「交易」「套話」光看名字可以被讀成「在街上跟人搭話、探口風」。

**改法（只補脈絡，不改 AI 的判斷，沒有任何程式改它的答案）**
- `<natures>`、`<goals>` 的每一項後面接一句什麼時候選（`NATURE_HINT`、`GOAL_HINT`）：例如 mutual「雙方自願、沒有條件；調情、搭訕、示好、互相有意思，成功了多半是這一種」、trade「……<trigger> 或玩家的原話寫了價碼、報酬、交換才選」、info「這一場是為了打聽消息；<trigger> 或玩家的原話寫了要打聽什麼才選」。說明跟著清單走，只寫自己、不提別的選項，所以被內容篩選關掉的性質連它的說明都不會出現在請求裡（測試鎖住）。
- `<trigger>` 多一行「玩家寫的：原話」（`trigger.text`；和摘要一樣不重複）。
- 規則第 4 條（資料與退路同步）：「每一項括號裡的說明是什麼時候選；<trigger> 與玩家的原話沒有明確的目的就不寫，不要為了填欄位硬選一個。」

## 請測試 session 重驗

1. 第 1 天（開局第一晚）睡覺：正文不再有「前幾天」「殘留」，主角全程是「你」；`<results>` 沒有「感載與餘韻都退了」。再試一次有感載的睡覺（先打一場或做一次會加感載的事）：照常寫退了。
2. 喘口氣、營地睡一覺、渡口長休：同上。
3. 戰鬥結束、自由行動、場景結束的正文：主角用「你」。
4. scene_gate：用 `input + cacheRead + cacheWrite` 的總量或請求全文字數比，而不是只看 `input`；看 `<trigger>` 有「玩家寫的：…」、`<natures>`、`<goals>` 各項有括號說明。
5. flirt 成功：nature 是不是 mutual、goal 是不是沒填（玩家沒寫打聽什麼時）。如果還是 trade／info，把 `<trigger>` 全文與 AI 的 reason 記回待修清單。
