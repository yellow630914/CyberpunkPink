# 0o：成人場景開場一進來沒頭沒尾（場景開場加一段交代）

- 交給：cpp-feature（探針查證 + 做）。狀態：做完（2026-12-09），待總指揮提交。
- 來源：使用者 2026-12-07 回報；總指揮 0p 時定過「開場那一行要加『你們還沒有碰到彼此。』」（ADR 0080 第九節，SC-contact 明說留給 0o）。
- 範圍：`engine/src/features/scene/`（新檔 `intro.ts`、`index.ts` 的 `startScene`）、`engine/src/shell/ai/sceneBrief.ts`、`sceneTasks.ts`、提示詞資料（`scene_turn.json`、`version.json`、樣本、`index.ts` 的版本說明）、PROMPTS.md 5.5 節。

## 一、現況（做之前查到的）

### 「試用」是哪一件

- 事件 `ev_ad_drug_nectar_trial`（蜜腺的試用品；`engine/packs/base/pack.json`，設計書 `docs/content/ADULT_EVENTS.md`「蜜腺的試用品」）的選項 4「試用，然後和另一位試用者一起留下來觀察」（誘惑 10，成功才開場景）。
- 選項帶 `adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: none, circles: [[$pc, $a, $b]], place_kind: 'private' }`。沒有 `place`、沒有 `start_position`、沒有任何給玩家看的起因文字。
- 事件的開場文字（推廣員排了一列小瓶子……）和玩家選的選項文字是事件那一份報告的，不在場景裡；場景拿到的 origin 只有 `{ by: 'director', ref: '<事件 id>', ext: { event, caller… } }`（`features/director/run.ts` 的 `launchesOf`）。

### 開場的文字從哪來

- 玩家看到的開場是 `features/scene/index.ts` 的 `startScene` 組的 `scene.start` 那一拍，只有一句：`你和${對象們}進入了這一場（${性質}${，place}）。`。`place` 只有 `setup.place` 有寫才有字；事件幾乎都不寫它，所以多半連地點都沒有。
- 這一句同時是報告的 `outcome.summary`；AI 開著或關著都是同一句（`scene.start` 不走 AI）。
- 結束時收進 `scene.end`（FIX-scene-log、`openingBeats`），日誌顯示戰報時第一行就是它。
- 沒有地點、對象以外的事實：沒有起因（哪件事件、誰主動）、沒有站位與誰在上位、沒有穿著、沒有「還沒碰到彼此」（SC-contact 做完之後，開場一定是未接觸，但畫面沒說）。

### AI 開著時

- 場景進行中只有三種任務會問 AI：scene_gate（進不進，事件 `gate: ai` 走這條）、scene_turn（對方每一步的行動）、scene_talk（說話的判定）。**沒有任何一個任務寫「開場」**：整場的正文要等結束才寫（`narrate`，`scene.end` 那一則）。
- 所以「AI 開著時的開場提示詞」實際是 scene_turn 的第一步：輸入是 `<scene>`（`sceneBrief.ts` 的 `briefOf`：性質、目的、地點（只有 `setup.place` 才有）、體位、每個人的感載與契合、連接）、`<legal>`、`<recent>`（開場時是「（這一場才剛開始）」）、`<input>`。AI 不知道地點、起因、站位、穿著；`<recent>` 在開場時是空的。
- 提示詞資料：`engine/data/prompts/tasks/scene_turn.json`，版本 `engine/data/prompts/version.json` 現在是 0.3.2；規格 `docs/systems/PROMPTS.md` 5.5 節 scene_turn。

### 「你們還沒有碰到彼此。」是否已經有了

- 沒有。查過 `engine/src`、`ui/src`：`還沒有碰到彼此` 只出現在 `play.ts`（主導、迎合被擋的原因）、介面的行動列說明與 `scene_turn` 第 4 條規則；開場那一句沒有（ADR 0080 第九節明寫留給 0o）。SC-contact 已提交（`hasContact`、`contact`），開場一定是未接觸。

## 二、做法

1. **新檔 `engine/src/features/scene/intro.ts`**：`introOf(p: Play): SceneIntro | null`（單人是 null）。只讀、純函式，資料全部從場景狀態與核心登錄表來：
   - 地點：`scene.place`，沒有就問核心的描述登錄表 `k.prompts.desc`（role place 的 `here`，取最內層那一筆的名字）；`place_kind` 轉成「私人的地方／公共場所／外頭」。內海加一句「在內海裡」。
   - 對象：座位上的人。
   - 起因：origin.by 是 director 就查事件的名字（`k.content.get('event', ref)`）；quest、commission、curtain、live 各一句；其餘（玩家的行動、外殼開的）看性質（兩情相悅、交易、工作、契約、被迫、俘虜）。有身分（客人、工作的人、持約人、契約人）加一句。
   - 站位：體位名，加每個人在上位還是下位。
   - 穿著：問核心掛點 `image.subject`（裝備功能回答：穿著格與飾品）。只取「看得到的」（被外套蓋住的不算），現實那一層才有；問不到就不寫那一句。
   - 狀態：主動權在誰手上（`decider()`）、還沒碰到彼此（`hasContact`）。
   - 程式組字：每一句只在有資料時才出現；地點、穿著都查不到時就是簡短版：第一句、起因（照性質）、體位、主動權、「你們還沒有碰到彼此。」。
2. **`startScene`**：開場那一拍的字改成 `introOf(p).text`（第一句和原本逐字一樣，後面接新的句子）；`outcome.summary` 同；結果存進 `SceneRaw.intro`（開場那一刻算好，之後不變；單人與舊存檔沒有）。
3. **AI 開著**：`briefOf` 多 `opening`（讀 `s.intro`，同一份）；`scene_turn` 的 build 多一塊 `<opening>`（就是同一段字），放在 `<scene>` 前面；提示詞資料與程式裡的退路文字各加一句「<opening> 是這一場開場時的情況，照它寫，不要和它矛盾」。版本 0.3.2 → 0.3.3；PROMPTS.md 5.5 節同步。
4. 不改核心、director、gear、UI；存檔只多一個可選欄位 `SceneRaw.intro`（沒升版本、沒寫遷移：舊存檔沒有它就不送 `<opening>`）。

## 三、檔案

- 新：`engine/src/features/scene/intro.ts`、`engine/tests/features/0o-scene-opening.test.ts`、本檔。
- 改：`engine/src/features/scene/model.ts`（`SceneRaw.intro`）、`index.ts`（`startScene`、匯出）；`engine/src/shell/ai/sceneBrief.ts`、`sceneTasks.ts`；`engine/data/prompts/tasks/scene_turn.json`、`version.json`、`index.ts`（版本說明）、`samples/scene_turn.json`；`docs/systems/PROMPTS.md`（5.5 節）、`docs/systems/LEWD_SYSTEM.md`（3.5 節表多一列）；`dev/invariants.md`（2812～2816）、`dev/待修清單.md`（0o 移到已修）。

## 三、回報

見交回的訊息（改了哪些檔、測試結果、問題）。

## 後續（使用者 2026-12-09）：起因寫玩家選的選項文字

以前導演開的場景，起因只寫事件名稱（「起因是事件「蜜腺的試用品」」）；改成寫玩家選的那個選項的文字（「起因是：試用，然後和另一位試用者一起留下來觀察」）。

- 導演（`features/director/run.ts` 的 `launchesOf`）開場景時，把選項的 `text`（`fillNames` 換上登場角色的名字、去頭尾空白）放進場景的 `origin.ext.cause`；沒有字就不帶。沿用 Origin 既有的 `ext`，沒有改核心、沒有改 `adult_scene` 或場景 setup 的欄位（事件資料不用動）。director 不 import scene。`gate: ai` 的換設定（`applyGate`）只換 setup，origin 原樣，所以 `cause` 還在；chain 同寫時 `cause` 與 `then` 同在 origin 裡。
- `intro.ts`：`causeOf` 先看 `origin.ext.cause`（任何發起人帶了都優先，不限導演），有就寫「起因是：<文字>」；沒有（舊存檔、沒帶、空白、不是字串）才退回事件名或照性質。文字經 `causeText` 收下：去句尾的。.！!？?…與空白、最多 `NOTE_LEN`（80）字照字算（和場景其他「一句話」同一個上限，不加刪節號）。`intro.cause`、`<opening>`、`scene.opening.cause` 同一份，所以 AI 開著時自動帶。
- 存檔：只多了 origin.ext 的一個可選鍵與開場文字不同；`SceneRaw.intro` 是開場那一刻算好的，舊存檔不變。
- 測試：`tests/features/0o-scene-opening.test.ts`（「試用」走導演寫出選項文字、沒有 cause 退回事件名、`causeText` 的標點與截短、AI 開著的 `<opening>`）；不變式 2817（暫編：invariants-doc 要求編號連續，2817～2829 目前空著，所以沒有從 2830 起；總指揮提交時重排）。
- 文件：LEWD_SYSTEM 3.5 節「開場的交代」、PROMPTS 5.5 節第 8 條、DATA 第 4 節（一段說明，沒有新欄位）。
- 留給總指揮：任務選項（`quest` 的 `adult_scene`）與戰敗、俘虜等其他發起人現在仍寫任務名／照性質；要不要也帶選項文字，見回報。

## 後續二（使用者 2026-12-09 同意）：任務選項也帶選項文字

- `features/quest/run.ts` 的 `settleNode`（任務點結算開 `adult_scene` 處）：玩家選了選項才開的，把選項的 `label` 放進場景的 `origin.ext.cause`（`roles.ts` 的 `causeOfOption`：主角代號 `$pc` 換成名字、去頭尾空白；沒有選項或去空白後是空字串就不帶）。其餘 origin 不變。quest 不 import scene，照導演的做法只放進 origin.ext。任務點自己帶場景（沒有選項）不帶，開場照舊寫任務名。
- 順手修：`scene/intro.ts` 的 `causeOf` 查任務名用 `.name`，但任務內容的欄位是 `title`，所以「起因是任務「<名>」」從來沒有出現過（一律退成「起因是你正在做的任務」）。改成 `name` 沒有就取 `title`（事件寫 `name`、任務寫 `title`）。
- 幕（curtain）：合演（`orders.ts` duet）是接館方的點單、補演（`fall.ts` replay）是戰敗事件之後的一鍵開演，都不是玩家選了一段選項文字，所以不帶；戰敗、俘虜（`enemies/capture.ts`）同。
- 測試：`tests/features/0o-scene-opening.test.ts` 新的 describe「不變式 2818」兩個 it（選了帶場景的選項、沒有選項／空 label）；不變式 `dev/invariants.md` 末一列「(待編號)」，需要 1 個號碼（總指揮與測試 session 協調後填；invariants-doc 看的是數字列，所以待編號列不會讓它紅）。
- 文件：LEWD_SYSTEM 3.5「開場的交代」一列補「任務選項」。
