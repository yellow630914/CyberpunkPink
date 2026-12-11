# ADR 0087：算回報寫明每一種效果與在場的人、驗證前正規化；走退路留一行日誌；scene_gate 不給模型退路的寫法；收合併用量；思考中放寬閒置

- 工單：dev/work/0aq-ai-quality.md（待修清單 #23、#24、#29、#30、#32；0s 真 AI 白箱第 2 批的回報）；下游：dev/work/0aq-effect-guides.md（cpp-feature）
- 日期：2026-12-09
- 不變式：dev/invariants.md「0aq」（待編號，總指揮協調）
- 改掉的：核心 `engine/src/core/rules/effects.ts`（`EffectDef.guide`、`EffectRegistry.aiGuides`）、`meters.ts`、`coreEffects.ts`、`buzz.ts`、`district.ts`（各自的 guide）、`engine/src/core/state/fold.ts`、`commit.ts`；外殼 `engine/src/shell/ai/rewardFormat.ts`（新）、`freeAction.ts`、`sceneTasks.ts`、`chain.ts`、`tasks.ts`、`provider.ts`、`fakeProvider.ts`、`index.ts`、`engine/src/shell/game.ts`；資料 `engine/data/rules/actions.json`、`engine/data/prompts/`（scene_gate、reward、版本 0.3.4）；服務商 `ui/src/ai/providers/anthropic.ts`、`common.ts`。**存檔格式沒變**（報告多的是 `clamps` 裡的一筆、`narration.usage` 的值）。

## 背景

0s 的真打（Haiku 5.5）在 0an 修好 schema 之後回報：

- **#23**：reward 第一次幾乎都驗證不過（不寫 H14 的 `from`；第二次 source 亂寫、人寫名字、數量是小數、親密度沒寫 key），兩次都不過就走退路，AI 的回報整個不見，玩家看不出來。原因：reward 不送 schema（ADR 0086 第二節），格式只有一句通用的輸出句；`<input>` 只列 50 個種類的 id，沒有欄位、沒有人的 id；`from` 的來源只在 framework 一句帶過。
- **#30**：flirt 判定成功、對象在旁邊，scene_gate 回「不進」，理由是「還沒有成人場景的前提、forced 為 false，依規定不進」。原因：規則寫「不確定就不進」「不把不確定的事當成確定」（那是 AI 關著時程式的退路），`<input>` 送 `forced: false`，成功程度只在 JSON 裡。
- **#29**：`npc_seduce` 沒寫 `chain: adult_action`。
- **#24**：成人場景收合（0e）之後，被收掉的報告的 `narration.usage` 跟著報告一起消失，`logUsage` 比帳本少（ADR 0034 第四節說合計不變）。
- **#32**：閒置逾時只看串流的事件；Anthropic 的思考 `display: omitted` 時模型在想就沒有任何事件，長思考會被當成閒置。

## 一、效果宣告自己的寫法：`EffectDef.guide`（核心）

- 選項：(a) 外殼裡寫一張「種類 → 欄位」的表；(b) 效果在註冊時宣告；(c) 照 `validate` 試出欄位。
- **決定 (b)**：`EffectDef.guide?: { name, fields: { 欄位: 白話說明 } }`，`EffectRegistry.aiGuides()` 照註冊的順序回傳 AI 可以用的每一種（沒寫 guide 的只有 kind）。(a) 會讓外殼知道 L6 的效果（違反分層，新功能加效果要記得改外殼）；(c) 拿不到說明。
- 量表由 `meterGuide(def)` 自動寫（照 `keyed`：人、勢力、區、地圖、沒有鍵）；核心的 cred、cash、time、flag、item、buzz、district_state 手寫。L6 功能的效果（hp、load、sink、afterglow、xp、owed_to_pc、owed、move、rumor、bridge、tendency、relation_tag、memory、meet、npc_known、roster_add、bill、grace、commission_link、record_leak、condition、footage、heat、highlight）派給 cpp-feature（dev/work/0aq-effect-guides.md，驗收測試在 `engine/tests/pending/0aq-effect-guides.test.ts`）。在那之前它們只列名字。
- 之後要接回結構化輸出時（ADR 0086 第二節），guide 的欄位就是每一種的 properties 的來源（還差型別）。

## 二、算回報的輸出那一句與 `<people>`（外殼；`rewardFormat.ts`）

- `rewardOutput(k, form, { said })`：只回 JSON、形狀、**from 的合法來源照形式分**（一般的鏈：degree〔不寫 quote〕、judgment、player；場景收尾：settle〔不寫 quote〕、log，有 `<said>` 才多 player）、一律整數、寫到人的欄位用 `<people>` 的 id、參考範圍的每一筆就是正確寫法、asked、空的寫法、一個例子，最後是每一種效果的寫法表（`aiGuides`）。build 用 `TaskPrompt.output` 換掉 spec 的那一句（`REWARD_OUTPUT` 留著當 spec 的退路）。
- `<people>`：一般的鏈是對象、做的人（不是主角）、隊上的人、掛點 `relate.cast` 的回答，去重、只留狀態裡有的、最多 8 位；場景收尾是這一場的人（主角以外）。
- 後果：reward 的 system 多了一張表（正式世界約 50 行、1,500 字）；它在輸出那一句（system 的尾巴，在快取斷點之後），每一次 reward 多送約 1,000 個沒有快取的輸入 token。同一局同一種形式每次一樣；要省可以把表搬到快取斷點之前（組裝的順序要改，沒做）。

## 三、驗證之前正規化（`normalizeReward`）

只換「照意思只有一種讀法」的寫法，換不了的照舊驗、錯誤回給模型：

- 整份是陣列 → items；`from` 是字串 → source；source 的常見別名（judge、成功程度、結算……）→ 合法的；不合法的 source：quote 在某個合法來源裡找得到就換過去，沒有 quote 補不必引用的那一個，quote 哪裡都找不到原樣留著；source 合法而 quote 在另一個合法來源裡（judgment 與 player 寫反）→ 換過去。
- **沒寫 from → 補成不必引用的那一個（一般的鏈 degree、場景收尾 settle）**。這是對 H14 的讀法（要使用者確認，見工單「要決定的」）：H14 的防線是「引用要對得上」與「數量受上限管」，`{ source: degree }` 本來就合法、模型隨時可以寫，所以缺 from 補 degree 不放寬任何上限；寫了引用而對不上的照舊擋。
- `amount`、`qty`：數字的字串 → 數字，小數四捨五入。`key`、`npc`、`who`：`<people>` 裡只有一位叫這個名字 → 換成 id。照人分開記的量表（`keyed: npc`）沒寫 key 而 `<people>` 只有一位 → 補他（兩位以上不猜）。
- 引用的比對不看空白與標點（模型常把引號、句號一起抄或漏掉）。
- 錯誤句寫具體：念出寫的值與合法的值、引用的字與該去哪一段找、提示「或改成 `{ "source": "degree" }`」。`<previous_error>` 照舊只帶錯誤。
- 假的服務商的對抗模式 `missing_field`（reward）改成拿掉 `kind`（拿掉 from 現在會被補上，不再是壞掉的例子）；dev/test-harness.md 第 3 節同步。

## 四、問了 AI 而沒成、自動走退路的步驟：日誌留一行

- 選項：(a) 只在 reward 的退路寫；(b) 任務鏈在套用時，對每一個「AI 步驟、狀態 fallback、有錯誤、不是玩家按了用規則代替」的步驟在報告的 `clamps` 加一筆。
- **決定 (b)**（`chain.ts` 的 `fallbackNotice`）：path `chain.<步驟的 id>`、from 是錯誤的分類、to 是 `rules`，notice 是白話（「「算獎勵」AI 交回來的格式試了幾次都不對，這一步照規則處理。」；被拒絕、逾時另有說法）。介面的日誌原本就顯示 `clamps[].notice`（`ui/src/lib/engineView.ts`），不用改介面。AI 關著（沒有錯誤）、按了用規則代替、寫正文那一段（套用之後才跑）不留。
- 用 `clamps` 而不是新欄位：存檔格式不變，日誌與報告卡現成。代價：`clamps` 的意思從「被夾的值」擴成「被調整的結果」。

## 五、scene_gate 的規則：不給模型退路的寫法

- 原本的規則（PROMPTS 5.5）「不確定就不進」是 AI 關著或交不出時程式的做法，給了模型就變成「沒有明寫就不進」。
- **決定**：規則改寫成「會問到你，表示前提已經成立（觸發它的那件事成了、對方在場、內容篩選允許）；順著情境走，沒有具體的原因就進；不進要寫出具體的原因（關係很差、傾向相反、被打斷或拒絕、場所不可能）」，明說「主角主動示好而成功，對方也在，就是走到了這一步」。程式的退路文字（`GATE_RULES`）與預設資料 `tasks/scene_gate.json` 同步；版本 0.3.4。
- `<trigger>` 改成「行動（成功程度的中文）：摘要」，下一行場所；情境本來就是被迫的（而且被迫在清單裡）再接一句。`<input>` 的 `forced` 只在是 true 時送（false 會被讀成不進的理由）。被內容篩選關掉時照舊哪裡都不出現。
- **最高準則**：只改判斷的方向（前提成立就順著走），不加任何審核；內容篩選與年齡限制照舊由程式在請求之前刪（清單裡沒有的性質不出現）。
- 沒改：scene_gate 照舊帶成人區塊 `adult_scene`（PROMPTS 5.5 的表寫三個場景任務都帶）。那一段是寫正文的規則，對判斷沒有用，約 1,500 字；要不要拿掉列在工單「要決定的」。
- **引擎的「可能」判斷（0g8，2026-12-10，使用者裁決照規格補上）**：NPC_SYSTEM 6.5 節的「誘惑成功之後引擎先判斷可能，可能才問 scene_gate」原本沒做（`gate_possible` 只看成功程度與有沒有對象），規則改寬之後親密度很低也會問到 AI。現在補上：
  - 判斷放在 L6 的 `features/npcs/seduce.ts`（`seduceGate`，純函式、不改狀態；不動核心）；外殼 `sceneChains.ts` 的 `gate_possible` 只照結果（`seduceGateOf`）決定問不問，`apply` 在 AI 開著、本來會問、引擎說不可能時於 `clamps` 加一行（path `chain.gate`）「這一次沒有進場景：<原因>」。
  - 可能 ＝ 對方對主角的親密度 ≥ 門檻（原本寫死 20；0gl〔2026-12-11〕改成設定項，預設 10，存在 `state.ext.npcs.seduceAt`，玩家在設定頁調；以下「20」都是 0g8 當時的寫法）（看這一次行動開始之前、套完起手「認識」的值，誘惑自己的 +3 不算），**或**傾向相合：對方「有」「深」的標籤（心底的「潛在」不算）至少一個也是主角的傾向標籤（條件 `tendency_tag`），或是主角現在穿著的風格（條件 `style`；扮相軸直接用服裝風格）。讀實際的狀態，不看主角知不知道對方的傾向。
  - 只管誘惑（`npc_seduce`、資料裡的 `flirt`）而且對象是 npcs 認得的人；呼叫端有給 `maybe`、行動帶明寫的場景設定 `scene`（性交易、場所的工作、寫好的事件）、多人 `with`、沒有載入 npcs 的，照舊不經過這一步。
  - AI 關著（總開關或場景 AI off）行為不變：本來就不問、不進場景，也不多寫那一行。
  - 暫定（規格只寫了名字）：「情境」讀成主角自己的傾向與穿著；20 是常數 `SCENE_AFFINITY`（沒放進規則表 `npc_interact_rule`，要調再搬）；「雙方都在可以發生的地方」靠互動本來就要相鄰、「內容篩選允許」靠誘惑按鈕與 scene_gate 清單本來就會刪，這一步不重複。
  - 後果：新角色（親密度 0、通常沒有共同傾向）誘惑成功也不會進場景，要先把關係養到 20（聊天、送禮）或找傾向相合的人；測試 session 走 B 路時要先養關係。已有測試（0aq、0aw、0bi、0ca、0g4 的路 B）因此在誘惑之前先把親密度設到 20。工作紀錄：dev/work/0g8-seduce-gate.md。

## 六、收合時用量併進收它的那一份（核心）

- `commit.ts`：提交時這一份收掉了報告（`foldRefsOf` 有東西），就把被收掉的每一份的 `narration.usage` 加進這一份（`foldedUsageOf(before, after)`，純函式，只看「前有、後沒有」）。封存不算變更，不會被算進去。
- `game.ts`：寫正文挪到後面、還沒寫完那一份就被收掉了（例：戰鬥最後一回合的小段還在寫，戰鬥就結束了）→ 正文不寫，用量照樣記到收它的那一份（`foldedInto`）。
- 還漏的：寫正文那一段**失敗或被取消**的用量（`textEnd` 只在寫完時排進來）。要記得把失敗的那一份也寫回報告，介面的「寫失敗」狀態要跟著改，沒做。

## 七、思考中放寬閒置（#32）

- 選項：(a) 收到任何事件（message_start、ping）就重設計時；(b) 再加「模型在想」：思考的區塊開始到結束之間用較長的上限。
- **決定 (a)＋(b)**：`AiEvent` 加 `{ type: 'alive'; phase?: 'thinking' | 'answer' }`。Anthropic 的服務商在 message_start、ping、區塊開始送 alive；思考的區塊開始送 `phase: 'thinking'`、結束送 `phase: 'answer'`。`runTask` 收到 thinking 之後改用 `THINKING_IDLE_MS`（暫定 10 分鐘，和 SDK 不串流的上限一樣），直到 answer 或任何有內容的事件；沒有 phase 的 alive 只重設計時。`withSchemaFallback` 不把 alive 算成「收到東西」。
- 只有 (a) 不夠：display: omitted 的思考中間沒有任何事件（ping 不保證有）。OpenAI、Gemini 沒改（它們的思考有串流內容或沒有這個問題）。

## 八、#29

- `engine/data/rules/actions.json` 的 `npc_seduce` 加 `chain: adult_action`（和 flirt 一樣）。發現：還不是角色的人（第一次互動之前）走這條鏈時 `castIds` 是空的，問不到 scene_gate——那是待修 #27（對象要是已經在場的角色），不在這一張。

## 後果

- reward 第一次就過的機會大很多（缺 from、名字、小數、單人沒寫 key 都照收）；過不了的錯誤句寫得具體；真的走退路時玩家看得到一行。要 0s 的測試 session 重跑確認。
- scene_gate 會比較常進場景；要 0s 用 Haiku 與 Sonnet 各跑一次比較。
- L6 的效果補 guide 之前，reward 的表裡那幾種只有名字。
