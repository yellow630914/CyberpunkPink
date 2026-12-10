# 0cn：任務的寫正文請求帶玩家讀到的任務文字與對象（待修 Q10）

來源：測試 session 真 AI 重驗 0by（分支 `claude/0s-real-ai` 的 `dev/待修清單.md` Q10，2026-12-10）：存了 138 個 narrate 請求，**任務點的主文（`text`）與 0by 的 `text_if` 成立句出現 0 次**；quest.node 的請求只有 summary、results、timeline；`people` 只有主角，沒有任務對象（小麥線沒有小麥）；`bystanders` 是不相干的路人。AI 的正文看不到玩家剛在任務視窗讀的敘事（0bx、0cb 補寫的任務點正文），會對不上。另外摘要少一個句號：「…貼到主角的身邊親密度（小麥）：+4。歷練點 +20…」。
執行：cpp-architect（總指揮指定：設計與實作同一張）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 交給：cpp-architect（核心 L0、L3 的型別與掛點說明，外殼 L7 的寫正文輸入）＋ L6 `features/quest`
- 規格出處：`docs/plan/AI_TASKS.md` 2.7、2.8 節；`docs/systems/PROMPTS.md` 5.2 節；`docs/systems/DATA.md` 14.4 節（`text_if` 那一列）；決定記在 `dev/adr/0091`
- 可以改的路徑：`engine/src/core/types/report.ts`、`engine/src/core/state/hooks.ts`（只改說明）、`engine/src/shell/narrated.ts`、`engine/src/shell/ai/{freeAction,people,proseTags}.ts`、`engine/src/features/quest/{run,triggers,index,cast,check}.ts`、`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`、`engine/data/schemas/quest.json`（door 的 `npc`）、版本檢查的三個測試、設計書 AI_TASKS、PROMPTS、DATA 對應的那幾句；範圍追加之後（移動卡頓單交回）另外可以改 `engine/src/shell/game.ts`
- 可以用的介面：掛點 `relate.cast`（`engine/src/core/state/hooks.ts` 的 `RelateCastQuery`）、外殼 `castStateOf`（`engine/src/shell/ai/eventGate.ts`）、`relateCastAnswers`（`engine/src/shell/ai/freeAction.ts`）、核心 `endSentence`／`joinSentences`（`engine/src/core/util/text.ts`）、quest 的 `textWith`（`convert.ts`）
- 不可以做的事：不改 `ui/src/stores/engine.ts`、`engine/src/shell/game.ts`（範圍追加之後放行，只改了 `reportNarrateInput`）、`engine/src/core/grid/`、`engine/src/core/state/commit.ts`、`engine/src/core/util/clone.ts`、`engine/src/core/rules/passive.ts`、`engine/src/features/fixer/`、`engine/src/core/battle/`、`engine/packs/`、`tools/import/`、`docs/content/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。不變式寫「(待編號)」。
- 最高準則：不因為審核處理任何玩家匯入的東西。`<story>` 是資料與玩家世界包的字原樣照抄，不篩選、不改寫；這張只動引擎自己組的句子與給 AI 的規則文字。

## 一、查證：任務的報告怎麼變成寫正文的請求

| 報告 | 怎麼提交 | 寫不寫正文 | 改前請求裡有什麼 |
|---|---|---|---|
| `quest.open`（開任務點的視窗；story 點直接結算成 `quest.node`） | 介面 `quest.open` → `Game.launch('quest', …)` → 活動的 `start` → `openNode` | **不寫**（launch 不走任務鏈） | — |
| `quest.act`（重試、開出去的戰鬥／輿論戰／委託）、`quest.node`（選項或單一動作結算） | 介面 `quest.act` → `commitDrafts` → `Game.commitNarrated` → 沒登記路由，走通用的鏈 `narrated` → `narrateInputOf`（`engine/src/shell/narrated.ts`） | 寫 | `report`（摘要、時間線的拍、`people`、`party: []`）、`results`、`bystanders` |
| `quest.start`（接下來、談那件事、接牆報、敲門） | 同上 | 寫 | 同上 |
| `quest.intro`（開頭那一幕）、`quest.start`（auto）、`quest.deadline`／`closed`／`seen`（tick） | `report.after` 的草稿，跟著觸發的那一份一起提交 | 不寫 | — |
| `quest.leave`、`quest.skip`、`quest.seen` | 路由到 `daily` | 不寫 | — |

- **主文為什麼不在**：任務點的 `text`（加 `text_if`）只在 `quest.open` 那一拍與 `windowView().text`；`quest.open` 不寫正文。選了的選項的 `text`（加 `text_if`）只在 `windowView().options[].text`，任何報告都沒有。`quest.node` 的時間線只有擲骰那一拍與結果那一句（`settleNode` 的 `outText`）。所以 0by 工單第四節「分支的字已經在報告裡，外殼不用改」只對「結果」成立，對任務點與選項不成立。
- **`people` 為什麼只有主角**：`narrateInputOf` 的 `people` 是 `peopleFor(主角, draft.actor, draft.party)`。任務的草稿 `actor` 是主角、`party: []`，任務的對象（`at: npc`、場景的 `with`／`circles`、開頭找人談的 `start.npc`）沒有人放進來。對象只在摘要的「（對象：…）」（失敗時，0bs）。
- **`bystanders` 為什麼是不相干的路人**：`bystandersFor` 照 AI_TASKS 2.8 節取主角看得到的人、依距離最多 4 位，排除主角、隊伍、`draft.actor` 與 `draft.party`。路人本來就可以是背景（2.8 節的規則），問題是**對象沒有被排除**：對象剛好站在格子上看得到時，反而被列成「只當背景、不讓他說話」的路人，和 `people` 缺他是同一個根因。
- **摘要少句號**：`textWith` 沒有成立的分支時原樣回傳 `text`；正式包的結果句大多沒有句號（「她念到第三行就停下來，貼到主角的身邊」）。`draft()` 接成 `${summary}${joinSentences(lines)}`，`summary` 結尾沒有句號就和第一行結果黏在一起。

## 二、設計（dev/adr/0091）

1. **玩家讀到的字寫在報告上**：核心 `ReportNarration` 多一個選填 `story?: string[]`（一行一段）。功能在草稿上寫「玩家在畫面上剛讀到的那段內容文字」，跟著報告存。外殼 `narrateInputOf` 原樣照抄成 `NarrateInput.story`，寫正文的請求多一段 `<story>`（在 `<report>` 之後；有才有，沒有時請求逐位元組和以前一樣），system 多一句一直都在的 `STORY_RULE`：「`<story>`（有才有）是玩家剛在畫面上讀到的那段敘事（任務點、選項與結果寫好的字）：照這段敘事寫，不要和它矛盾；玩家已經讀過，不整段照抄。它不是結果，不改 `<results>`。」`<results>`、`<covered>`、驗證都不看它；潤色照舊收整份輸入（`<input>` 的 JSON 裡有），不另開一段。
2. **對象走既有的掛點 `relate.cast`**：`narrateInputOf` 照套過草稿的狀態（`castStateOf`）問一次 `relate.cast`（和草稿鏈算關係的 `draftCast` 同一個問法），回答的人接在 `people` 的後面、從 `<bystanders>` 排除。quest 回答它（`features/quest/cast.ts` 的 `questCast`）：讀草稿的拍（`quest.open`／`act`／`roll`／`node` 的 `{ quest, node, option|branch }`、`quest.start` 的 `{ quest }`）與接著開的任務點視窗（launch `quest`），對象照摘要用的同一份（`run.ts` 的 `targetIds`）。還不是角色的固定 NPC：`peopleFor` 照 npcs 的 `npcView` 列名字與關係標籤。
3. **摘要的句子**：`draft()` 改 `joinSentences([summary, ...lines])`；`settleDraft` 的摘要改 `joinSentences([擲骰程度, 選了的選項, 結果句])`；story 點的結算、開出去的那一句的選項也照 `endSentence` 收尾。選項的 label 的 `$pc` 換成主角的名字（`causeOfOption`，和失敗時的 `stepLabel` 一樣）。

### `<story>` 寫什麼（quest）

| 草稿 | story |
|---|---|
| `quest.node`（選項或單一動作結算）、`quest.act`（重試、開出去） | 「任務「線名」的任務點「點名」：任務點的 `text` 加成立的 `text_if`」；有選項時「你選了「label」：選項的 `text` 加成立的 `text_if`」；結算的再接「結果：結果的 `text` 加成立的 `text_if`」（沒寫 `text` 時是程式組的一句，不放） |
| `quest.open`、story 點的 `quest.node`（launch 提交，現在不寫正文；照樣帶，之後寫正文就用得到） | 同上（沒有選項） |
| `quest.start`（接下來、接牆報、敲門） | 「任務「線名」：開頭那一幕的字」（`introText`：`start.text`，沒寫是線的 `summary`） |
| `quest.start`（談那件事） | 同上，加上接著開的第一個任務點那一段（視窗和正文同時出現） |

讀條件的時刻和視窗一樣（按下去那一刻、結算之前），用同一組函式（`nodeOwnText`、`optionText`，`windowView` 也改用它們），所以和玩家讀到的一字不差。

## 三、改動的路徑

- 核心：`engine/src/core/types/report.ts`（`ReportNarration.story`）、`engine/src/core/state/hooks.ts`（`RelateCastQuery` 的說明：寫正文也問、任務的對象、可以回還不是角色的固定 NPC）。
- 外殼：`engine/src/shell/narrated.ts`（`narrateInputOf`：`castStateOf` + `relateCastAnswers` 進 `people` 與 `bystanders` 的排除、`story`）；`engine/src/shell/ai/freeAction.ts`（`NarrateInput.story`、`STORY_RULE`、`storyPart`、`NARRATE_PROMPT` 的 `story` 段、`build` 的 `<story>`）；`engine/src/shell/ai/people.ts`（`peopleFor` 對不在狀態裡、npcs 查得到的人照列）；`engine/src/shell/ai/proseTags.ts`（`REQUEST_TAGS` 加 `story`）。
- 功能：`engine/src/features/quest/run.ts`（`targetIds` 拆出來並匯出、`nodeOwnText`／`optionText`／`nodeStory`／`nodeStoryOf`、`Run.story`、`draft()` 的摘要與 `narration.story`、`settleDraft`／`checkDraft`／`launchDraft`／`openNode` 的 story 與句子）；`triggers.ts`（`startStory`；接下來、談那件事、接牆報、敲門帶 story）；`cast.ts`（新，`questCast`）；`index.ts`（掛 `relate.cast`、匯出 `questCast`）。
- 提示詞：`engine/data/prompts/tasks/narrate.json`（`story` 段、`source`）、`version.json`（0.3.10 → 0.3.11）、`index.ts`（`PROMPT_SOURCES.version`）；版本檢查放寬：`engine/tests/shell/0bi-ai-prose-fixes.test.ts`、`0bp-work-intimacy-dup.test.ts`、`0bq-prose-language.test.ts`。
- 設計書：`docs/plan/AI_TASKS.md` 2.7、2.8 節；`docs/systems/PROMPTS.md` 5.2 節；`docs/systems/DATA.md` 14.4 節 `text_if` 那一列最後一句（原本寫「分支的字在請求裡，外殼不用改」）、14.3 節 `door` 那一列（`npc`、接下來寫一小段正文）。
- 範圍追加（第七節）：`engine/src/shell/game.ts` 的 `reportNarrateInput` 帶 `story`；quest `check.ts`（door 的 `npc` 查得到人）、`run.ts` 的 `targetIds` 與 `cast.ts`（door 的 `npc` 算對象）；`engine/data/schemas/quest.json`（door 多一個選填 `npc`）。

## 四、驗收測試

`engine/tests/shell/0cn-quest-narrate-context.test.ts`（不變式 2886）：

- 正式包 `bq_mugi` 的 `bq_mugi_1`（小麥「收件人」，choice，任務點有兩段 `text_if`）：設 `cp_mugi_end_swap`，選「請她念給你聽」擲成功 → 寫正文請求的 `<story>` 有任務點的主文、成立的那一句（「她說自己的那封還在包裡，先給主角。」）、選項、結果句；**沒有**不成立的那一句（「這是第二封」）；`people` 有小麥（`npc_xiaomai`）；`<bystanders>` 沒有小麥；摘要沒有句子黏在一起（「貼到主角的身邊。親密度…」）。
- 最小假資料：`narrateInputOf` 沒有 story 的草稿請求沒有 `<story>`（逐位元組和以前一樣：沒有 `story` 鍵）；system 一直有 `STORY_RULE`；有 story 時 `<story>` 一行一段、原樣照抄；`questCast` 對非任務草稿是空的。
- 開頭：`talkQuest` 的草稿 story 有線的開頭與接著開的任務點；`acceptIntro` 的 story 是開頭那一幕的字。
- 門口相遇（第七節）：正式包 `org_hive`，在家裡出門 → 開頭那一幕；「接下來」的 `quest.start` 有一份寫正文的請求、`<story>` 帶 `start.text`，`start.npc`（測試的那一份補上阿蓮）在 `people`、不在 `<bystanders>`；出門、開頭那一幕、「現在不管」、之後平常的進出門都沒有寫正文的請求。

跑：`npx vitest run tests/shell/0cn-quest-narrate-context.test.ts tests/shell tests/features/M6-quest* tests/features/0by* tests/features/0b[rstu]* tests/data/M7-prompt-data.test.ts tests/data/M7-context*.test.ts tests/data/M7-post-prompts.test.ts tests/smoke`、`npm run layers`、`python3 tools/docs/check.py`。

## 五、不在這張的（需要別的檔，列給總指揮）

1. **讀檔之後或較早的報告「照報告重寫」**：`engine/src/shell/game.ts` 的 `reportNarrateInput(report, mode)`（續寫、重寫、`rewriteFromReport` 用）**範圍追加時已補上 `story`**（`...storyPart(report.narration?.story)`）。還是沒有 `people`、`bystanders`（照報告算的時候人可能已經不在，另案）。最近一條鏈整段重跑（`ChainRun.retryText`）走 `narrateInputOf`，本來就有。
2. **戰鬥、輿論戰、委託交回時結算的任務點**（`run.ts` 的 `onEnd`）：結算寫在活動結束那一份報告裡，`ActivityEndReturn`（`core/state/hooks.ts`）只有 changes、lines、beats、launch、rewind，沒有 story；戰鬥結束的寫正文輸入是 `shell/battle.ts` 自己組的。結果那一句已經在 beats（時間線）裡。要帶任務點的主文得在 `ActivityEndReturn` 加 `story`、`attachActivityEnd` 併進草稿的 `narration.story`、各活動結束鏈讀它（戰鬥在 `core/battle`，另一張單在改）。
3. **`quest.open` 與 story 點不寫正文**：它們走 `Game.launch`（不經任務鏈）。這張照樣在草稿上帶 story，之後要寫正文時外殼直接讀得到。

## 六、要請測試 session 用真 AI 重驗

1. 走一次任務點的選項（建議 `bq_mugi` 的 `bq_mugi_1`，設 `cp_mugi_end_keep` 或 `cp_mugi_end_swap`）：narrate 請求有 `<story>`，裡面有任務點主文、成立的 `text_if`、選了的選項與結果句；正文不和任務視窗的字矛盾（信是誰的、第幾封、小麥做了什麼）。
2. 同一個請求的 `<report>` 的 `people` 有任務的對象（小麥），`<bystanders>` 沒有她；`bystanders` 若還有路人，確認都是看得到的人、只當背景。
3. 任務點結算的摘要（日誌與 `<report>` 的 summary）：結果句與「親密度（小麥）：+4」「歷練點 +20」之間有句號，沒有句子黏在一起。
4. 談那件事（`npc` 開頭）、接下來（`block`／`door` 開頭）的寫正文請求有 `<story>`（線的開頭；談那件事另有第一個任務點），正文和接著開的任務視窗對得上。
5. 統計：138 個 narrate 請求那一類樣本裡，`<story>` 出現的次數與任務報告數一致；正文裡整段照抄 `<story>` 的比例（規則寫了「不整段照抄」）。
6. 門口相遇（重跑 `tests/real-ai/origin-door.test.ts`）：七個出身「接下來」的 `quest.start` 正文寫的是門口那一幕（誰堵在門口、說了什麼、要你去哪），不再是學校後巷之類無關的開場；「現在不管」、`home.exit`、`home.enter` 仍沒有正文。資料補上 `start.npc` 之後，再看 `people` 有沒有那個人。
7. 從報告重寫（讀檔之後、或較早的一份按重寫）：任務報告的請求也有 `<story>`。

## 七、範圍追加：出身線門口相遇接下來時寫一小段正文（使用者 2026-12-10 裁決）

- 要求：0cg 的 `door` 開頭，玩家選「接下來」、`quest.start` 記進任務簿的那一刻，AI 寫一小段正文（誰堵在門口、說了什麼）；請求帶那條線的 `start.text` 與任務對象。「現在不管」與平常出門（`home.exit`）照舊不寫。
- 查證：路由不用改。`acceptIntro` 的 `quest.start` 沒有登記路由，介面經 `commitDrafts` → `commitNarrated` 走 `narrated`，本來就寫正文；`home.exit`、`home.enter`（home 登記到 `daily`）與 `quest.skip`（quest 登記到 `daily`）的 `daily` 鏈 `text: false`，本來就不寫；`quest.intro` 是 `home.exit` 的 `report.after` 草稿，跟著那一份走 `daily`。測試 session 的紀錄（`dev/reports/0s-origin-door/run-prose.md`）裡，接下來的 `quest.start` 其實有正文，只是和門口的相遇毫無關係（學校後巷、咖啡、碼頭清晨），因為請求裡沒有 `start.text` 也沒有對象。
- 做法：第二節的 `story` 已經讓 `acceptIntro` 帶「任務「線名」：`start.text`」；這裡補任務對象。`door` 的 `start` 多一個選填 `npc`（找你的人：堵在門口的人或託人來找你的人），載入檢查查得到人，`targetIds`／`questCast` 把它當對象（和 `npc` 開頭的 `start.npc` 一樣），寫正文時進 `people`、不列進 `<bystanders>`。不從 `start.text` 猜人。
- **資料要補（不在這張：`engine/packs/`、`tools/import/`、`docs/content/` 不可改）**：七條出身線的 `start` 加 `npc`。按「開頭的相遇」的字，建議蜂巢與企業寫 `npc_lian`（阿蓮），車族寫 `npc_mara`（瑪拉），歡場寫 `npc_monroe`（夢露），舊港寫 `npc_lubo`（陸伯），櫻町寫 `npc_chihaya`（白鷺千早），地下層寫 `npc_eliza_varga`（伊萊莎·瓦爾加）。另外要改轉換器 `tools/import/quests.py`，讓它讀「開頭的相遇」的人（或另開一欄「找你的人」），也要改 `docs/content/QUESTS.md`。在補上之前，請求只帶 `start.text`，`people` 沒有那個人。
- 「一小段」：這次沒有另外限長度。寫正文照一般的篇幅；`<story>` 的規則要求照門口的相遇寫、不整段照抄。若真 AI 重驗後覺得太長，可以另開一張，替這一份帶篇幅提示（例如草稿層的字數上限，和散文槽的 `max` 同一種）。

## 完成時回報

- 驗收：`tests/shell/0cn-quest-narrate-context.test.ts` 14 條全過（正式包小麥線 4 條、門口相遇 4 條、最小資料 5 條、外殼排除 1 條）。
- 回歸（2026-12-10，最後一次改完重跑）：`tests/shell` 全部、`tests/features` 的 M6-quest*／0br／0bs／0bt／0bu／0by／0cb／0cg、`tests/data` 的提示詞與 schemas、`tests/smoke`：88 個檔、1747 條全過；另外讀寫正文 `people`／`bystanders` 的 18 個檔（M6-people*、M7-context-features、M5-crowd、M2-scene、chain-pipeline 邊界……）590 條全過。`npm run layers` 30 條過。`npx tsc --noEmit`：src 0 個錯；tests 的錯都在別張單的檔（0ba、0bh、0br、0bv、0by、0ce、long、probe），這張的測試沒有。`python3 tools/docs/check.py`：0 個問題。
- 規格問題：AI_TASKS 2.8 節寫 `<bystanders>`「放在 `<continuity>` 之後、`<report>` 之前」，實際送的順序是 `<report>`、`<story>`、`<bystanders>`、`<results>`（PROMPTS 5.2 節的「實際送的」對）；這張沒改那一句，請總指揮決定以哪邊為準。
