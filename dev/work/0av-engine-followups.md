# 0av：0s 真 AI 白箱的引擎後續（U29 走出口的到達、U26 摘要接句子、沒寫進正文的用量、#25 judge_work；回歸三項：skill "none"、旗標進摘要、親密度加兩次）

- 交給：cpp-architect（2026-12-09，總指揮派工；核心與外殼的修正由架構師直接做，這份是做完的紀錄與給下游的後續）。
- 目標：0s 回報的 U29、U26，0aq 交回的第 4 點（寫正文沒寫成的用量），待修 #25 的查證；總指揮追加 0s 回歸（分支 `claude/0s-real-ai` 提交 a296406）的三項；說明 #24 的用量缺口有沒有補上。
- 發現出處：分支 `claude/0s-real-ai` 的 `dev/reports/0s-ui-2026-12-09.md`（U26、U29）、`dev/reports/0s-formal-game-2026-12-09.md`（#24、#25）、`dev/reports/0s-campaign/hive-prose.md`；dev/work/0aq-ai-quality.md、0as 的交回。
- 規格出處：[DATA](../../docs/systems/DATA.md) 14.3 節任務點「走進」的定義（報告的 `location` 是動身前；dev/work/0au-rest-move.md 第 3 節）；不變式 1252（接句子）；[AI_TASKS](../../docs/plan/AI_TASKS.md) 第 1 節第 2 條、3.13 節、4.1 節；[PROMPTS](../../docs/systems/PROMPTS.md) 5.4 節；DATA 14.5 節（旗標的說明句不露鍵名）；dev/adr/0034 第四節（用量）、0087 第三節（正規化只在一種讀法時）。
- 決定：[dev/adr/0088](../adr/0088-走地圖的接續照走過去之後的狀態算-摘要接句子與轉折去重-沒寫進正文的用量也記-旗標不寫成一行-同一個人的親密度只算一次.md)。
- 不變式：dev/invariants.md「0av」一節，2832～2837。
- 改了的路徑：
  - 核心：`engine/src/core/grid/registry.ts`（`GridFollowUp`）、`grid/walk.ts`、`core/rules/effects.ts`（`render`；describe 回空字串不列）、`core/rules/coreEffects.ts`（旗標）、`core/action/action.ts`（摘要、`noSkill`）、`core/util/text.ts`（`sameSentence`、`sentenceInLine`）。
  - 外殼：`engine/src/shell/game.ts`（`followUpDraft`、`gen`、`spendUsage`／`applySpend`、textEnd／moreText／rewriteFromReport 的用量）、`shell/filler.ts`（`FillHost.spent`）、`shell/ai/chain.ts`（`ChainEnv.textSpent`、重寫時交舊的那一輪）、`shell/ai/freeAction.ts`（`rewardAfterRelate`、`rewardWithoutAffinity`）、`shell/ai/sceneChains.ts`（finalDraft 一處，和 0aw 同檔、不同函式）、`shell/draftChains.ts`、`shell/battle.ts`（接句子）。
  - 功能（一行）：`engine/src/features/world/index.ts` 出口的 followUp 改成函式。
  - 測試：`engine/tests/shell/0av-engine-followups.test.ts`（新，24 條）；`tests/shell/M4-scene-ai.test.ts`（新 1 條：場景收尾）；跟著改期望的 `tests/whitebox/rules.whitebox.test.ts`（旗標不列）、`tests/features/M6-director-seams.test.ts`（旗標不列）、`tests/shell/M7-chains.test.ts`（「。。」變「。」）。
- 不可以做的事（這張單守的）：沒改 `ui/`、`engine/data/prompts`、`tools/import`、`engine/packs`；沒打真的 API；沒跑 tests/long；存檔格式沒變。
- 最高準則：這張單沒有任何掃詞、過濾或改寫玩家匯入的東西；旗標不列是「內部記號不給玩家看」，不是審核；年齡限制沒動。

## 1. U29 走出口之後的到達寫成動身前的地點

**根因**：world 的進格掛點在走上出口時回 `followUps: [arrive(k, ctx.state, …)]`。gridWalk 一格一格問掛點、不套變更，`ctx.state` 是動身前的狀態，所以到達那一份的 `location`（照規格是「動身前」，對到達來說應該是出口那一格）寫成走路之前站的設施，要關的小地圖、地圖實例、開店也照動身前算。日誌與封存的地點列跟著錯一格。

**改法**：`GridEffect.followUps` 收 `GridFollowUp = ReportDraft | ((state) => ReportDraft)`；`Game.gridMove` 在同一筆提交裡套完走路與前面幾份之後，用 `tx.work` 叫函式（`followUpDraft`；嚴格模式用 `readGuard` 把關，函式直接改狀態丟錯、整步不成立）。world 的出口改成函式；進店、出店仍是草稿（ADR 0088 第一節說明為什麼）。

**測試**：到達的 location 是出口那一格；路上開事件（walk）順序是 走路 → 開事件 → 到達、一到就開（enter_block）是 走路 → 到達 → 開事件，兩種的 `location`、`worldBlockAt`、`worldView`、`gridView.at` 都對得上；函式拿到的是走過去之後的狀態；直接改狀態的函式丟錯。

**給介面的（不在這張單）**：`gridMove` 不經 ui store 的 `run()`，任務鏈列在走地圖之後不會更新。0ax（提交 d595774）已在 store 的 `walk` 補上 `refresh()`，這一項已處理，不用再開單。

## 2. U26 摘要「同一句。。」

**根因**：`buildActionReport` 每一行自己加「。」，行尾已經有句號的變成「。。」；轉折和傳聞（AI 把轉折寫成傳聞的內容）各寫一次。`draftChains.ts`（算關係接在摘要後）與 `battle.ts`（戰鬥結束）也是自己加「。」。

**改法**：三處改用 `joinSentences`；轉折和某一行結果「是同一句」（`sentenceInLine`：整行，或「標籤：內容」的內容；去掉頭尾空白與句末標點後整句相同）就不寫轉折。`narration.results` 不變。介面的 tidySummary 留著當安全網。

**給 cpp-feature 參考（L6，這張單沒改）**：功能裡還有自己接 `${l}。` 的三處——`engine/src/features/work/shift.ts:381`、`features/work/partner.ts:191`、`features/home/shopPartner.ts:79`。行尾已經有句號的結果會變「。。」，改用 `joinSentences`（`engine/src/core/util/text.ts`）即可，不必另開單，下次碰到這幾個檔時順手改。

## 3. 寫正文沒寫成、被停掉的用量（0aq 第 4 點、#24）

**根因**：ADR 0034 第四節只記寫進報告的；`textEnd` 的 failed、cancelled 帶著 usage 卻沒人記；寫作中重寫被換掉的那一輪沒有 `textEnd`；文字槽寫好時那一份已經被收掉（'gone'）就整份丟掉。

**改法**：一律經 `Game.spendUsage(report, chain, usage, gen)` 往上加在那一份報告的 `narration.usage`（不動正文；被收掉的加在 `foldedInto`）；判定中先留著；chain 對不上不記；換過局（`Game.gen`）之後才回來的不記。接點：`textEnd` 的 failed／cancelled 與 drop、`ChainRun.retryText`（`ChainEnv.textSpent`）、`applyText` 對不上、`stopAllText` 留著的、`moreText`／`rewriteFromReport` 沒成的、`FillHost.spent`（文字槽與填表沒寫回去）。`logUsage` 的合計規則（不變式 2052）不變。

**#24 的缺口有沒有補上**：0s 長局帳本 142,845 對 `logUsage` 119,215，差 23,630。逐筆對過，這 23,630 是 **14 次 `battle_round` 散文槽**：寫好時那一回合已經被戰鬥結束收掉，Filler 的 settle 回 'gone'、整份丟掉。只修 `textEnd` 補不到；`FillHost.spent` 把它們記到戰鬥結束那一份，測試照這個情境寫（「文字槽還在寫、那一份就被收掉」）。理論上這一條就補齊這一局的差距，但要 0s 重跑同一種長局確認。之後如果還有差，可能在：
- 回退掉的報告（設計如此，不記）；
- 任務鏈套用之前被重試、重擲、改用規則重設的步驟（`ChainRun` 的 `reset` 刪掉 attempts，那幾次的量沒有交出來）；
- 取消或放著不管的鏈（沒有報告可以記）；
- `readForm`、`readIntent`（讀表與判讀不寫任何報告）；
- 填表的 ref 不是報告 id 的。

前兩項要記的話需要「沒有報告可記的用量」的去處（例如存檔上一個獨立的累計），是格式的事，這張單沒做；0s 重跑之後若差距還在、且量大，再開單。

## 4. 旗標進了給玩家看的摘要（回歸 (2)）

**根因**：核心 flag 效果的 describe 寫 `記下：<key>`，key 是內部記號（`ai:stranger_saw_notes`、`coldstore_serial`）。

**改法**：flag 的 describe 回空字串；`EffectRegistry.resolve` 不列空字串的那一筆。變更照套；摘要、`<results>`、報告卡都沒有。給旗標登記玩家看得懂的名字要改內容格式與 AI 輸出，沒做（ADR 0088 第四節）。

## 5. 親密度（田中美月）+2 出現兩次（回歸 (3)）

**查證**：**真的加了兩次**，不是只顯示兩次。自由行動的鏈裡 reward 的 AI 給了美月 +2（affinity 效果），relate 也給了 +2，兩份變更都套上去，各自的單次上限各管各的。

**依規格決定**：人和主角的關係是 relate 的事（AI_TASKS 第 1 節第 2 條、4.1 節；PROMPTS 5.4 節）。relate 交了某人的親密度時，reward 給同一個人的不算（`rewardAfterRelate`，`EffectRegistry.render` 找到一模一樣的整筆才連那一行一起拿掉）。relate 沒給的人照 reward；AI 關著時規則表的親密度照舊。成人場景的收尾也一樣（每一個對象由場景的結束算）。事件、打工等功能的結算加上 relate 的照舊相加（那是內容的結果加上 AI 的判斷）。

**副作用**：relate 給 +1、規則表給 +2 時結果是 +1。reward 的提示詞沒改，模型可能照樣交親密度、只是被拿掉；要省 token 可在 reward 的 `<people>` 旁註明「親密度由算關係算」（提示詞資料是 cpp-feature 的）。

## 6. judge 的 `skill: "none"`（回歸 (1)）

**改法**：`sanitizeJudgment` 先過 `noSkill`：`null`、空字串、只有空白、`"none"`（不分大小寫、頭尾空白不算）當成不用基本功；這一局真的有一項 id 叫 `none` 的基本功時照那一項算（ADR 0087 第三節：只有一種讀法才換）。沒寫 skill 照行動種類的；不存在的其他值照舊是錯。

## 7. #25 judge_work 開關沒有東西接（不決定）

AI_TASKS 3.13 節明寫打工的判定與小費照 dev/adr/0016 G15 由程式，`judge_work` 開關「還沒有東西接；等使用者」（dev/work/M7-chains.md 題 1）。規格把它留給使用者，這張單沒有接。

## 要決定的

### judge_work 要不要接、怎麼接

- **前因**：設定頁有「打工的判定交給 AI」（`judge_work`）的開關，打開沒有任何效果（0s 長局 #25）。打工一班的流程目前是程式擲骰、程式算小費，AI 只寫正文與算關係。
- **選項**（dev/work/M7-plan.md 的 CL）：
  - (a) 維持程式判定，把開關拿掉或標成「尚未提供」。最省事；玩家不會再以為打開有用。
  - (b) 程式照舊擲骰，AI 判讀這一班的情況（加減值、轉折），work 功能經一個重算掛點照 AI 的判讀重算這一班的結果與小費。種子重播不受影響（擲骰仍是程式的），要一個新掛點與 work 的重算函式。
  - (c) 打工的一班改成一種行動，整個走 judge 鏈。最一致，但一班裡的多個判定合成一次，種子重播與現有存檔的打工紀錄要跟著改。
- **建議**：M7 收尾前先做 (a) 的後半（開關在介面標「尚未提供」，不拿掉設定，免得存檔的設定欄位變動）；M7 之後再做 (b)。(c) 改動面太大，不建議。

## 完成時回報

- 測試：`engine/tests/shell/0av-engine-followups.test.ts` 24 條全過；`tests/core`、`tests/whitebox`、`tests/shell` 全部，與摘要、世界、交通、房間、行動相關的 features 測試全過；`npx tsc --noEmit`（engine）只剩這張單之前就有的 `tests/long`、`tests/probe` 兩處。
- 沒打真的 API：要 0s 重跑確認——U29（走出口後的地點三邊一致）、23,630 的缺口、judge 寫 `"none"` 不再失敗、摘要沒有旗標 id 也沒有重複的親密度行。
