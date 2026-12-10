# ADR 0091：任務的寫正文請求帶玩家讀到的字；對象走 relate.cast 進 people 並從 bystanders 排除；任務摘要逐句收尾

- 工單：dev/work/0cn-quest-narrate-context.md（待修 Q10：測試 session 真 AI 重驗 0by；範圍追加：出身線門口相遇，使用者 2026-12-10 裁決）
- 日期：2026-12-10
- 不變式：(待編號)
- 改掉的：核心 `engine/src/core/types/report.ts`（`ReportNarration.story`）、`engine/src/core/state/hooks.ts`（只改 `RelateCastQuery` 的說明）；外殼 `engine/src/shell/narrated.ts`、`game.ts`（`reportNarrateInput`）、`ai/freeAction.ts`、`ai/people.ts`、`ai/proseTags.ts`；功能 `engine/src/features/quest/{run,triggers,index,cast,check}.ts`；資料格式 `engine/data/schemas/quest.json`（`door` 開頭多一個選填 `npc`）；提示詞資料 `engine/data/prompts/{tasks/narrate.json,version.json,index.ts}`（0.3.10 → 0.3.11）。**存檔格式**：報告的 `narration` 多一個選填欄位，舊存檔沒有它照常讀。

## 背景

真 AI 重驗 0by 時存了 138 個寫正文請求，任務點的 `text` 與 `text_if` 成立的那一句出現 0 次；`people` 只有主角（小麥線沒有小麥）；`bystanders` 是不相干的路人；摘要「…貼到主角的身邊親密度（小麥）：+4。」少一個句號。

查證（工單第一節）：

- 任務點與選項的字只在任務視窗（`windowView`）與 `quest.open` 那一拍。`quest.open` 走 `Game.launch`，不寫正文；`quest.node`／`quest.act` 的時間線只有擲骰與結果那一句。0by 說「分支的字已經在報告裡，外殼不用改」只對結果成立。
- 任務的草稿 `actor` 是主角、`party` 是空的，`narrateInputOf` 的 `people` 只照 actor 與 party 列，`bystandersFor` 也只排除這些人；對象沒進 `people`，站在格子上看得到時反而被列成路人。
- `draft()` 把摘要接成 `${summary}${joinSentences(lines)}`，摘要最後一句（資料的結果句常常沒有句號）不經 `endSentence`。

## 一、玩家讀到的字怎麼進請求

**選項**：
- (a) 報告的 `narration` 多一個 `story`（功能寫、外殼原樣照抄成 `<story>`）。
- (b) 把任務點的字塞進時間線的拍。
- (c) 外殼讀 quest 的資料自己組。

**決定 (a)**。`ReportNarration.story?: string[]`，一行一段，是「玩家在畫面上剛讀到的那段內容文字」。`narrateInputOf` 原樣照抄成 `NarrateInput.story`（空字串的段落略過；一段都沒有就沒有這個鍵），寫正文的 `build` 在 `<report>` 之後放 `<story>`。system 多一句一直都在的 `STORY_RULE`：照這段敘事寫、不要和它矛盾、不整段照抄、它不是結果。這一句在程式的退路（`NARRATE_PROMPT` 的 extra）與預設的提示詞組（`tasks/narrate.json` 的 `story` 段）一字不差，版本升到 0.3.11。`<results>`、`<covered>` 與驗證都不看它；潤色照舊收整份輸入（`<input>` 的 JSON 裡有），不另開一段。

(b) 會讓時間線的拍多出「玩家讀過的字」，判定卡、日誌、戰鬥的節拍都讀時間線，會重複顯示。(c) 是外殼讀 L6 的資料，違反分層；而且別的功能（事件、場景）之後要帶自己的字也得各寫一份。(a) 是共用的欄位：誰寫了畫面上的字，誰就放進來。

quest 寫的內容（工單第二節的表）：
- 任務點：「任務「線名」的任務點「點名」：本文加成立的 `text_if`」。
- 選了的選項：「你選了「label」：選項的字」，label 的 `$pc` 換成主角的名字。
- 結算的結果：「結果：結果的字」。沒寫字的結果是程式組的一句，不放。
- 開頭（接下來、接牆報、敲門）：線名與開頭那一幕的字。
- 談那件事：開頭那一幕的字，加上接著開的第一個任務點。

讀條件的時刻與函式都和視窗一樣（按下去那一刻、結算之前；`nodeOwnText`、`optionText`，`windowView` 也改用它們），所以和玩家讀到的一字不差。

## 二、任務的對象怎麼進 `people` 並從 `bystanders` 排除

**選項**：
- (a) 用既有的掛點 `relate.cast`：草稿鏈算關係本來就問它「這一份的對象是誰」。
- (b) 新開一個掛點給寫正文。
- (c) 任務的草稿把對象寫進 `party`。

**決定 (a)**。`narrateInputOf` 照套過草稿的狀態（`castStateOf`，和 `draftCast` 同一份）問一次 `relate.cast`，回答的人接在 `people` 的後面，`bystandersFor` 的排除名單也加上他們。quest 回答它（`cast.ts` 的 `questCast`）：讀草稿的拍（`{ quest, node, option|branch }`、`quest.start` 的 `{ quest }`）與接著開的任務點視窗（launch `quest` 的 setup），對象和摘要用的是同一份（`run.ts` 的 `targetIds`：任務點掛的人、場景設定列的人、找人談的開頭那個人）。`questCast` 不讀進度，所以結算之後線已經完成，再問也是同一個答案。

固定 NPC 在「變成角色」之前不在 `state.actors`（例：小麥線開頭時的小麥）。`peopleFor` 遇到不在狀態裡的 id，npcs 有裝而且 `npcView` 查得到，就照它的名字與關係標籤列；其他情況照舊略過。

(b) 和 (a) 問的是同一件事，多一個掛點，功能就得回答兩次。(c) 會讓 `party` 的意思變成「在場的人」，而 `party` 是隊伍，`calls`、成人路由、日誌的參與者都讀它。

**後果**：其他回答 `relate.cast` 的功能（director、commission、work、opinion）在走 `narrated` 這一條鏈時，它們的對象也會進 `people`、從 `bystanders` 排除。這符合 AI_TASKS 2.8 節（排除報告的當事人與對象），以前是漏的。走草稿鏈（event、gig_end、work_shift、pr_end）的寫正文也經過 `narrateInputOf`，一樣適用。quest 的報告沒有路由到草稿鏈，所以這張沒有改到算關係的人選。

## 三、任務摘要逐句收尾

`draft()` 改成 `joinSentences([summary, ...lines])`；`settleDraft` 的摘要改成 `joinSentences([擲骰程度, 選了的選項, 結果句])`。story 點的結算、開出去的那一句也照 `endSentence` 收尾。選項照 `causeOfOption` 換掉 `$pc`，和失敗時的 `stepLabel` 一樣。

## 四、出身線門口相遇：接下來時寫一小段正文（範圍追加）

**背景**：使用者 2026-12-10 裁決：0cg 的 `door` 開頭，玩家選「接下來」時由 AI 寫一小段正文（誰堵在門口、說了什麼），請求帶 `start.text` 與任務對象；選「現在不管」與平常出門不寫，不讓每次出門都等 AI。

**查證**：路由不用改。接下來的 `quest.start` 沒有登記路由，本來就走 `narrated`、寫正文；`home.exit`、`home.enter`、`quest.skip` 登記在 `daily`（`text: false`），`quest.intro` 跟著 `home.exit` 那一份走，本來就不寫。真 AI 的紀錄裡，接下來的正文其實寫了，只是和門口的相遇無關，因為請求沒有相遇的字、也沒有對象。

**選項**：
- (a) 資料寫出「找你的人」：`door` 的 `start` 加選填 `npc`。
- (b) 從 `start.text` 的字裡找 NPC 的名字。
- (c) 拿這條線之後第一個掛在人身上的任務點的人。

**決定 (a)**：相遇的字由第一節的 `story` 帶（「任務「線名」：`start.text`」）。對象只認資料寫明的 `start.npc`，和 `npc` 開頭同一個欄位名，`targetIds`／`questCast` 一起算，進 `people`、不列進 `<bystanders>`；載入檢查要查得到人。(b) 是掃字、猜人，容易猜錯；我們不對字做判斷。(c) 的人不一定是堵門的那一位，出身線第一個任務點都在街區上，也找不到人。

**後果**：正式包七條出身線還沒寫 `npc`，在補上之前請求只帶相遇的字，`people` 只有主角那一邊。補資料要改 `engine/packs/`、`tools/import/quests.py` 與 `docs/content/QUESTS.md`，交給內容那一邊（工單第七節有建議的人）。「一小段」沒有另外限長度。

## 不在這張的

1. **從報告重寫、續寫**：`game.ts` 的 `reportNarrateInput` 已補上 `story`（範圍追加時 `game.ts` 放行），還是沒有 `people`、`bystanders`：照報告算的時候人可能已經不在，另案。
2. **活動交回時結算的任務點**（戰鬥、輿論戰、委託結束）：`ActivityEndReturn` 沒有 `story`。要帶的話，得在它那裡加上，再由 `attachActivityEnd` 併進草稿。戰鬥結束的寫正文由 `shell/battle.ts` 自己組。
3. **`quest.open` 與 story 點不寫正文**（走 launch）：草稿上照樣帶 story，之後要寫正文時讀得到。
