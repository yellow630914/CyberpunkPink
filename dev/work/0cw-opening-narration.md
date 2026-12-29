# 0cw：開局的幾則日誌合成一份開場白；出身線的 door 開頭補找你的人

來源：使用者 2026-12-10（docs/log/DECISIONS.md 2026-12-10「開局的連續日誌合成一份開場白」；dev/待修清單-已完成.md「工單排隊」0cw）：開局時連續跳出的好幾則日誌（建角完成、到家、出身線門口相遇等）合成一份開場白，交給 AI 寫一段開場正文；AI 關或失敗時照現在的日誌顯示（退路）。另外出身線的 `door` 開頭補 `start.npc`：蜂巢與企業 `npc_lian`、車族 `npc_mara`、歡場 `npc_monroe`、舊港 `npc_lubo`、櫻町 `npc_chihaya`、地下 `npc_eliza_varga`。
執行：cpp-architect（總指揮指定：設計與實作同一張）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交；正式包待總指揮重建）
- 交給：cpp-architect（核心 L0、L3 的型別、變更與掛點，外殼 L7 的開場白）＋ L6 `features/{creation,roster,quest}` 各回答一個掛點＋轉換器 `tools/import/quests.py`
- 目標：AI 開著時，開局只有一份寫正文的請求（模式 `opening`），寫回建角那一則；其餘幾則在錨有正文時併進去；AI 關、失敗時日誌和以前一樣。
- 規格出處：`docs/plan/AI_TASKS.md` 3.25 節（新）、2.7、2.8 節；`docs/systems/PROMPTS.md` 5.2 節（模式表 `opening`、`<story>` 的說明句、`next`）；`docs/systems/DATA.md` 14.3 節 `door` 那一列；`docs/content/QUESTS.md`「出身的開場」共通的規則與七條的開頭；`docs/art/UI.md` 3.2 節「開場白」；決定記在 `dev/adr/0095`
- 可以改的路徑：`engine/src/core/types/{report,log}.ts`、`engine/src/core/state/{coreChanges,archive,hooks}.ts`、`engine/src/shell/opening.ts`（新）、`engine/src/shell/game.ts`（在 0cu 還沒提交的改動上面改，不動 `turn.launched`、`launchTurn`）、`engine/src/shell/ai/freeAction.ts`、`engine/src/features/creation/index.ts`、`engine/src/features/roster/index.ts`、`engine/src/features/quest/{triggers,index}.ts`、`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`、版本檢查的三個測試與 `engine/tests/shell/M7-ai-wiring.test.ts` 的模式清單、`tools/import/quests.py`、`tools/import/tests/test_0cw.py`（新）、`docs/content/QUESTS.md`（七條出身線的開頭與共通的規則那一句）、設計書 AI_TASKS、PROMPTS、DATA、UI 對應的那幾句
- 可以用的介面：掛點 `relate.cast`（`engine/src/core/state/hooks.ts`）、`relateCastAnswers`、`storyPart`、`bystandersPart`（`engine/src/shell/ai/freeAction.ts`）、`peopleFor`、`bystandersFor`、`narrateFrame`（`engine/src/shell/ai/people.ts`）、`clipBeats`（`engine/src/shell/battle.ts`）、核心 `joinSentences`／`endSentence`（`engine/src/core/util/text.ts`）、`readGuard`（`engine/src/core/util/clone.ts`）、quest 的 `doorLines`、`startStory`（`engine/src/features/quest/triggers.ts`）、轉換器的 `cx.names.npc`（`tools/import/lib/ev_names.py`）
- 不可以做的事：不改 `ui/`、`engine/packs/`、`tools/import/out/`，不跑 `build_all.py`；不改 `engine/src/core/battle`、`features/combat`、`features/netcombat`；不改 `dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。不變式寫「(待編號)」。
- 最高準則：不因為審核處理任何玩家匯入的東西。玩家建角寫的背景原樣進 `<story>`（不篩選、不改寫、不補句號）；這張只動引擎自己組的句子與給 AI 的規則文字。

## 一、查證：開局到第一次可以操作之間有哪些報告

正式包、蜂巢出身、種子 3、AI 開著（假服務商）。`Game.newGame({ seed, setup })`：

| 順序 | 報告 action | 種類 | 從哪裡來 | 日誌上的字 | 改前寫不寫正文 |
|---|---|---|---|---|---|
| 1 | `game.new` | system | `newGame` | 開新遊戲。 | 不寫；畫面不列（`LOG_HIDDEN_ACTIONS`） |
| 2 | `creation.commit` | system | setup 交的建角草稿；`report.before` 補住處、家具、搬入 | 露的故事從蜂巢開始。（加上生命軌跡的線索句） | 不寫（沒有任務鏈） |
| 3、4 | `roster.join` | social | roster 的 `report.after`（`originRosterDrafts`，出身的名冊每人一份） | 小麥是你出身帶來的夥伴，進了你的名冊。／雷是你出身帶來的夥伴，進了你的名冊。 | 不寫 |
| 5 | `home.enter` | downtime | home 的 `report.after`（建角進門） | 你進了四號塔的單位。（`narration.results` 也是這一句） | 不寫 |

第一次可以操作：主角在家裡、站在門口。改前開局到這裡 **0 個寫正文請求**。

之後第一次出門（不在開場白裡，只是查證）：`home.exit`（日常，不寫）＋ `quest.intro`（`report.after`，出身線開頭那一幕，彈窗「接下來／現在不管」，不寫）；「接下來」：`quest.start`（`narrated`，寫一段，0cn：`<story>` 是「任務「蜂巢的開場」：start.text」）＋ `quest.seen`；「現在不管」：`quest.skip`（日常，不寫）。

其他出身：蜂巢、企業的家是 `rs_hive_tower4`；車族、舊港是 `rs_oldport_container`；歡場 `rs_kabuki42_lower_flat`；櫻町 `rs_sakura_senbon_flat`；地下 `rs_under_bunker`。名冊都有兩位（起始夥伴加雷：蜂巢小麥、企業潘妮、車族真白、歡場琥珀、舊港奈奈、櫻町燈、地下零），報告的順序一樣。

## 二、設計（dev/adr/0095）

1. **合成哪幾份**（`shell/opening.ts` 的 `openingReports`）：`newGame` 的 setup 提交的報告，去掉 `game.new`、被收回的、已經有正文的、自己有散文槽的（`texts` 指到自己）。第一份是**錨**（建角那一份），正文寫回它。沒有 setup 的開局不寫。
2. **只在會寫時才記**（`Game.startOpening`）：AI 與寫正文開著、`hub.resolve` 找得到服務商時，先套用 `{ op: 'narration', report: 錨, covers: { mode: 'opening', reports: 其餘的 id } }`（不另提交報告），再背景寫（`writeFromInput`，即時正文的 key 是錨的 id），寫好寫回錨。AI 關、寫正文關、沒有服務商：什麼都不做，報告逐位元組和以前一樣。
3. **一份請求**（`openingInputOf`，模式 `opening`）：

| 部分 | 內容 |
|---|---|
| `<mode>` | `opening：這是開局的第一段：把 report 裡開局的這幾件事照 timeline 與摘要的順序寫成一段開場，交代主角是誰、從哪裡來、身邊有誰（people 是主角開局時生活裡的人，不一定都在場），收在最後那個地方、主角可以行動的畫面。` |
| `<report>` | `action: 'opening'`；`kind`、`outcome`、`actor` 是錨的；`summary` 是那幾份的摘要照順序接起來（`joinSentences`）；`timeline` 是它們的拍接起來（`clipBeats`）；`people` 是主角、每一份的 actor 與隊伍、每一份的 `relate.cast` 回答、`narrate.opening` 回的人；`next`（有才有）；`protagonist`、`pov`、`day`（`narrateFrame`） |
| `<story>` | `narrate.opening` 回的 `story`，原樣、一行一段 |
| `<results>` | 那幾份的 `narration.results` 照順序接起來 |
| `<bystanders>` | 照一般的算法，排除上面每一個人與隊伍 |
| system | 多一句 `NEXT_RULE`（`<report>` 的 next 不寫它發生，最多留下跡象）；`STORY_RULE` 改成涵蓋建角的字 |

4. **掛點 `narrate.opening`**（核心定義；`OpeningQuery { state, reports }` → `OpeningAnswer { story?, next?, people? }`；每個回答都收、照功能安裝的順序接；處理函式只讀，嚴格模式下 `readGuard` 把關；格式不對丟錯點名是誰）：

| 功能 | 函式 | 回答 |
|---|---|---|
| creation | `creationOpening` | 有 `creation.commit`：`story` =「出身「蜂巢」：巨型公寓裡長大的孩子，現在是大人了。」、「主角的背景：」接玩家寫的字（原樣；沒寫就沒有這一行） |
| roster | `joinedIn` | 那幾份 `roster.join` 報告的 `roster.join` 變更的 `who` → `people` |
| quest | `questOpening` | 那幾份最後一次進出門是 `home.enter`：`doorLines`（和出門時同一個判斷）的每一條線，`next` =「任務「線名」：start.text」，`people` = `start.npc`（有寫才有） |

roster 回 `narrate.opening`、不回 `relate.cast`：`relate.cast` 也是草稿鏈算關係的人選，回答 `roster.join` 會改變別的地方（救過的人、介紹的人）算不算關係。

5. **畫面怎麼知道**：`Game.textInfo(id).coveredBy`（新的選填欄位）= 錨的 id，條件是錨的 `narration.covers` 列了這一份、錨沒收回、錨有正文或正在寫。錨沒有正文時沒有 `coveredBy`，一則一則照現在顯示。封存的一筆多 `LogArchiveEntry.covers`（有正文才有）。不用 `merged` 這個名字：`TextInfo.merged` 已經是「併進上一樓」。
6. **退路與重寫**：寫失敗、被停掉、寫到一半存的檔讀回來：錨沒有正文；`textMissing` 對記了 `covers` 的錨是真（`textInfo` 是 `missing`），可以 `rewriteText`；重寫、續寫照 `covers` 重組（`openingCovered` + `openingInputOf`；不寫意圖的重寫用 `opening` 模式，`continue`／`rewrite` 照它們自己的模式）。重組時問掛點用的是現在的狀態。開場白不潤色。存檔換到更新的狀態時（`carryNarration`）`covers` 跟著正文走。
7. **門口相遇不合進來**：要玩家選，而且是出門才發生。照 0cg、0co 彈，選「接下來」照 0cn 另寫一段。開場白只把它當 `next`。
8. **door 開頭的找你的人**：QUESTS 寫 `` `door`（找你的人：阿蓮） ``；轉換器 `parse_start` 認括號裡的「找你的人：」（兩種間隔號都收，也收 npc id），寫進 `start.npc`；查不到記 `dict-miss`（擋住）。七條的「開頭的相遇」都是那位中間人差人堵在門口，所以叫「找你的人」。
9. **提示詞 0.3.12**：`tasks/narrate.json` 的 `story` 段改字、多一段 `next`；`version.json`；`index.ts` 的 `PROMPT_SOURCES.version`；三個版本檢查的測試放寬（同 0cn 的作法）。

## 三、改動的路徑

- 核心：`engine/src/core/types/report.ts`（`ReportNarration.covers`、`ReportCovers`）、`engine/src/core/types/log.ts`（`LogArchiveEntry.covers`）、`engine/src/core/state/coreChanges.ts`（`narration` 收 `covers`、`coversProblems`）、`engine/src/core/state/archive.ts`（驗證與 `archiveEntryOf`）、`engine/src/core/state/hooks.ts`（`OpeningQuery`、`OpeningAnswer`、`narrate.opening`；`RelateCastQuery` 的說明多一句）。
- 外殼：`engine/src/shell/opening.ts`（新：`OPENING_MODE`、`OPENING_ACTION`、`openingReports`、`openingAnswers`、`openingInputOf`、`openingCovered`）；`engine/src/shell/game.ts`（`newGame` 呼叫 `startOpening`；`moreText` 與 `rewriteFromReport` 改用 `reportInput`；`writeFromInput`（從 `rewriteFromReport` 拆出來，多一個 `chain`）；`textMissing` 認 `covers`；`carryNarration` 帶 `covers`；`TextInfo.coveredBy`、`coveredBy`）；`engine/src/shell/ai/freeAction.ts`（`NARRATE_MODES.opening`、`STORY_RULE`、`NEXT_RULE`、`NARRATE_PROMPT` 的 `next` 段）。
- 功能：`engine/src/features/creation/index.ts`（`CREATION_ACTION`、`creationOpening`、掛 `narrate.opening`）；`engine/src/features/roster/index.ts`（`joinedIn`、掛 `narrate.opening`）；`engine/src/features/quest/triggers.ts`（`ENTER_ACTION`、`questOpening`、`installTriggers` 掛 `narrate.opening`）、`index.ts`（匯出）。
- 提示詞：`engine/data/prompts/tasks/narrate.json`、`version.json`（0.3.11 → 0.3.12）、`index.ts`；版本檢查放寬：`engine/tests/shell/0bi-ai-prose-fixes.test.ts`、`0bp-work-intimacy-dup.test.ts`、`0bq-prose-language.test.ts`；寫正文模式清單的不變式測試 `engine/tests/shell/M7-ai-wiring.test.ts`（不變式 1612 的清單加 `opening`，同 M7-chains 加三種時的作法）。
- 轉換器與設計書內容：`tools/import/quests.py`（`parse_start`）、`docs/content/QUESTS.md`（第 41 行共通的規則、七條的開頭）。
- 設計書：`docs/plan/AI_TASKS.md` 2.7、2.8、3.25 節；`docs/systems/PROMPTS.md` 5.2 節；`docs/systems/DATA.md` 14.3 節；`docs/art/UI.md` 3.2 節。

## 四、驗收測試

- `engine/tests/shell/0cw-opening-narration.test.ts`（不變式 2903）：
  - 正式包（測試自己替 `org_hive` 補 `start.npc`，重建之前同 0cn）：AI 關時沒有請求、沒有正文、沒有 `covers`、沒有 `coveredBy`、`textInfo` 是 `none`；寫正文關掉、沒有建角的開局也什麼都不做；AI 開時只有一份 narrate，`<mode>` 是 opening 那一行，`<report>` 的 action 是 `opening`、摘要依序含每一份的摘要、timeline 有進門那一拍、results 和進門的一樣，`<story>` 有出身的一句話與原樣的背景（含 `*不改* <原樣> #1 🙂`），`next` 是門口那一幕、`<story>` 沒有它，`people` 第一位是主角、有小麥、雷、阿蓮，`<bystanders>` 沒有阿蓮，system 有 `STORY_RULE` 與 `NEXT_RULE`；錨有正文、`covers` 是其餘的 id、其餘沒有正文、其餘的 `coveredBy` 是錨、去掉開場白的東西之後整份報告和 AI 關時一樣；出門選「接下來」總共兩份（第二份是 `quest.start`、`<story>` 有門口那一幕），「現在不管」還是一份；寫失敗：沒有正文、即時正文 failed、`textInfo` missing、沒有 `coveredBy`、報告和 AI 關時一樣、重寫照樣是開場白；寫到一半存檔讀回來：missing、重寫照樣是開場白；正在寫時其餘有 `coveredBy`；七個出身各一局：一份請求、`<story>` 有那個出身的一句話、`next` 是那條線的門口那一幕、`people` 有兩位夥伴；續寫錨帶開場白的內容；沒寫背景、正式包沒寫找你的人：`<story>` 只有出身那一句、`people` 沒有阿蓮、`next` 照樣有；`questOpening` 開局不在家裡不回；`openingReports` 的過濾。
  - 最小資料：沒有人回答 `narrate.opening` 時沒有 `story`、`next`，摘要與 timeline 照順序接；回答的字原樣、空的一段略過；格式不對丟錯點名；處理函式改了狀態丟錯。
  - 核心：`narration.covers` 整份換掉（複製）；形狀不對、空字串、重複、有自己、沒提交的報告擋下來；封存的一筆有正文才帶 `covers`。
- `tools/import/tests/test_0cw.py`：`parse_start` 讀「找你的人」（兩種間隔號、npc id、半形冒號）、查不到記 `dict-miss` 擋住、沒有括號沒有 `npc`、`block` 不讀；QUESTS.md 七條出身線轉成指定的 npc。
- `engine/tests/pending/0cw-origin-door-npc.pack.test.ts`（**目前會失敗**）：正式包的七條 `org_*` 的 `start.npc` 照使用者指定、那位 NPC 在正式包裡。總指揮重建正式包之後會過，過了搬到 `engine/tests/shell/`。

## 五、總指揮：重建正式包

`docs/content/QUESTS.md` 七條出身線的開頭改了（`` `door`（找你的人：…） ``）。照常跑轉換與建包之後，`org_*` 的 `start` 多 `npc`；跑 `npx vitest run --config vitest.pending.config.ts 0cw` 確認，過了把 pending 那一檔搬到 `engine/tests/shell/0cw-opening-narration.pack.test.ts`，`0cw-opening-narration.test.ts` 的 `withLian()` 可以拿掉（留著也不影響）。

## 六、介面要配合（介面單；這張不改 `ui/`）

1. 紀錄列：`textInfo(id).coveredBy` 有值的那一則不另列（摘要、晶片、狀態標記都不畫），讀錨那一則的正文。錨的摘要區照常畫自己的摘要；要不要把併進來那幾則的摘要也列在錨的摘要區（例：建角那一句下面接「小麥、雷進了你的名冊」「你進了四號塔的單位」），介面單決定（建議列，不然 AI 正文漏寫時玩家看不到名冊的事）。
2. 錨正在寫：照一般的即時正文顯示（key 是錨的 id；`liveText(錨)`）；其餘幾則此時已有 `coveredBy`，跟著藏起來。
3. 錨沒有正文（AI 關、失敗、被停掉、讀檔之後）：沒有 `coveredBy`，一則一則照現在顯示；錨的 `textInfo` 是 `missing` 時畫「這一段還沒有正文。」與「重寫」（`rewriteText`；不能的原因 `rewriteBlock`）。AI 關時錨是 `none`，照現在不標。
4. 封存的紀錄：`LogArchiveEntry.covers` 有值的那一則有正文，`covers` 列的那幾則不另畫。
5. 介面的測試：AI 開著（假服務商）用建角開局的，開局會多一個 narrate 請求（模式 opening）；假服務商的 `byTask.narrate` 腳本要多留一份，或照順序找自己的那一份。

## 七、要請測試 session 用真 AI 重驗

1. 開新遊戲（七個出身各一次，建角時寫一段背景）：開局只有一份 narrate 請求，`<mode>` 是 opening；之後第一次出門前沒有別的寫正文請求。
2. 開場白的正文：交代主角是誰、出身、身邊的夥伴；收在家裡、主角可以行動的畫面；`next` 那一幕最多只有跡象（門外有人、腳步聲），**不寫相遇發生、不寫那個人說了什麼**；和 `<story>` 的出身與背景不矛盾、不整段照抄背景。
3. 背景原樣：玩家寫的字（含標點、符號、英文）一字不改地出現在請求的 `<story>`。
4. `people`：重建正式包之前有兩位夥伴；重建之後多找你的人（阿蓮、瑪拉、夢露、陸伯、白鷺千早、伊萊莎·瓦爾加）。`<bystanders>` 不列他們。
5. 出門選「接下來」：`quest.start` 那一段寫門口那一幕，和開場白銜接（不重複開場白已經寫過的家裡、不和它矛盾）。
6. 退路：把寫正文的服務商設成會失敗（或中途按停止）：日誌照舊一則一則（建角、兩位夥伴、進門），建角那一則可以重寫，重寫的請求和第一次相同。
7. 長度：開場白合了四份報告，看篇幅是否合適（現在沒有另外限長度）。

## 完成時回報

- 驗收：`tests/shell/0cw-opening-narration.test.ts` 19 條全過（含七個出身各一局）；`tools/import/tests/test_0cw.py` 6 條過（`test_0cg.py` 6 條、`test_0co.py` 8 條照舊過）；`tests/pending/0cw-origin-door-npc.pack.test.ts` 照預期失敗（正式包還沒重建）。
- 回歸與檢查（2026-12-10）：`tests/shell` 與 `tests/smoke` 71 個檔 1135 條，紅 1 是 `M7-ai-wiring.test.ts` 的模式清單（加 `opening` 之後過）；`tests/features` 的 quest（0br、0bs、0bt、0bu、0by、0cb、0cg、0co、M6-quest*、M6-fix-quest-people）、creation、roster、people、M7-log-memory 與 `tests/data` 的提示詞、schemas 共 34 個檔 1048 條過（`M2-roster.boundary` 的性質測試在並行時逾時一次，單獨重跑過）；介面 `ui/src/stores` 的 engine、game.engine、engine.fix、engine.followups、engine.whitebox 5 個檔 84 條過；`npm run layers` 30 條過；`npx tsc --noEmit`：src 0 個錯，這張的測試 0 個錯；`python3 tools/docs/check.py` 0 個問題。
- 規格問題：hive 的「開頭的相遇」寫的是「走廊上就有人堵著，手裡捏著阿蓮雜貨的條子」——堵門的是跑腿、找你的是阿蓮；七條都是這種寫法，所以欄位叫「找你的人」，`people` 列的是阿蓮本人（她不一定在場）。開場白的 mode 說了 people「不一定都在場」。
