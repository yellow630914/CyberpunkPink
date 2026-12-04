# M7-post-prompts

- 交給：cpp-data
- 目標：發文的後果與閒話用到的提示詞資料。敘事（narrate）讀得到 `{{buzz}}`，NPC 會自己提到最近在傳的事。判讀 `post_take` 有自己的規則（它挑的是數字，情況描述是引擎寫的，不是玩家的字）。intent 的樣本情境裡有一個 `post_take`。
- 規格出處：dev/adr/0026 第三節、7.3 節、第八節「NPC 嘴裡」；PROMPTS 2.8、2.9 節；AI_TASKS 4.8 節；`engine/data/prompts/README.md`；不變式 1558。
- 相依（全部提交之後才開工）：
  - M7-post-core：變數 `buzz` 要先登記，否則 `unknownVars` 會報。
  - M7-post-social：判讀 `post_take` 要先登記；樣本的情況描述要照 `postTakeText` 實際的輸出寫。
  - M7-engine-followups-2：它正在改 `engine/data/prompts/`。
  - M7-prompt-samples：`samples/intent.json` 的格式與檢查以它為準。
- 不能和 M7-post-ui 以外的 M7-post 工單平行；可以和 M7-post-ui 平行（檔不重疊）。
- 可以改的路徑：
  - `engine/data/prompts/tasks/narrate.json`（加 `{{buzz}}`）
  - 新檔 `engine/data/prompts/tasks/intent__post_take.json`，並在 `engine/data/prompts/index.ts` 登記（照 `text__footage_caption.json` 的寫法：import 一行、`tasks` 陣列加一項）
  - `engine/data/prompts/samples/intent.json`（換一個樣本）
  - `engine/data/prompts/README.md`（若檔案清單或樣本那一節要補一句）
  - 做完把 `engine/tests/pending/M7-post-prompts.test.ts` 搬到 `engine/tests/data/M7-post-prompts.test.ts`（import 的相對路徑不變）
- 可以用的介面：`sanitizePromptDefaults`、`unknownVars`、`promptSampleProblems`；`game.prompts.vars()` 看變數的字典；`postTakeText(k, state, ref)`（social）與 `k.intents.get('post_take').fields(state, ctx)`、`.fallback(state, ctx)` 抄樣本的輸入。

## 要做的

### 1. narrate 讀得到 `{{buzz}}`

在 `narrate.json` 的某一段（建議 `bystanders` 或 `direction`）加一句，例：「城裡最近在傳的事（可能是真的，也可能是假的；路人或對方想到時可以順口提一句，不要每次都提）：\n{{buzz}}」。

- 寫在段落或 `post`，**不寫在 `pre`**。`buzz` 是每次都會變的變數，寫在前段會讓快取重建（PROMPTS 2.9 節）。
- 沒有閒話時 `{{buzz}}` 是空字串，這一句要讀得通（或寫成空的時候整句看起來也不突兀）。
- 只加這一處。`scene_talk` 等成人任務不加（ADR 0026 只說對話的提示詞；要加的話另開題目）。

### 2. 判讀 `post_take` 自己的規則（`tasks/intent__post_take.json`）

```json
{
  "task": "intent:post_take",
  "source": "暫定：dev/adr/0026 第三節（使用者 2026-12-04：AI 判讀後提議數字，夾在範圍內）；只寫 role、framework、execution，其餘用 intent 那一份",
  "sections": { "role": "…", "framework": ["…"], "execution": ["…"] },
  "hard": {},
  "pre": "",
  "post": ""
}
```

要寫明的意思（用自己的話寫，不照抄這裡）：

- `<request>` 不是玩家的字，是引擎寫的這一篇貼文的情況：素材的標題、類型、角度、視角、畫面裡有沒有主角、提到的人與勢力現在的數字。
- 每一欄的值是這一篇對那個對象的影響量（親密度、敵對值、聲望、人氣的增減；`e` 是互動分的加減；`tone` 是這一篇的語氣），只能從清單裡挑一個。引擎會再夾值，挑大的不會比較好。
- 照素材的內容判斷：誇人的捧，爆料、醜聞、罪證多半是嗆；同一篇對不同的人可以不一樣（例如爆甲幫的料，對被拍到的受害者可能是幫他說話）。
- 段落的鍵只能用 `intent.json` 有的（`role`、`framework`、`execution`、`negative`）。`framework` 要蓋掉 intent 那一份的第 3 條（「不給數字」），因為這個判讀挑的就是數字。

### 3. 樣本情境（`samples/intent.json`）

- 每個任務 2～3 個樣本，intent 現在有 3 個。換掉 `live_tech`，留 `live_late` 與 `cut_angle_expose`。這樣仍然至少有兩種不同的 `input.id`。
- 新樣本：`id` 例如 `post_take_expose`，`name` 例如「發文：爆一支幫派收保護費的片」。`input` 是 `IntentInput` 的形狀：
  - `id: 'post_take'`；
  - `describe` 照判讀宣告的；
  - `fields` 有 `tone`（`praise`、`share`、`slam`）、`e`、一個 `npc:<id>`、一組 `hostility:<f>` 與 `standing:<f>`；
  - `text` 是 `postTakeText` 的輸出；
  - `fallback` 是同一件素材固定表的值。
- 做法：用 `makeGame`（`features: allFeatures()`、`content: [CORE_PACK]`）放一件罪證的片，呼叫 `postTakeText` 與判讀的 `fields`、`fallback`，把結果抄進 JSON。名字用內容裡有的人與勢力。

## 不可以做的事

- 不改 `engine/src/**`。
- 不改 `version.json`（發行前各批都沒升；要升由架構師統一決定）。
- 不加任何字詞過濾或審核的句子。

## 驗收測試

- `engine/tests/pending/M7-post-prompts.test.ts` 全過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-post-prompts`。
- 另跑：`npx vitest run tests/data/M7-prompt-data*.test.ts tests/data/M7-prompt-samples.test.ts tests/shell/` 照舊過。

## 完成時回報

改了哪些檔、測試結果；`{{buzz}}` 放在哪一段、為什麼；樣本用的是哪一件素材。
