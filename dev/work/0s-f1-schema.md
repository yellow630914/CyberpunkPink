# 0an：結構化輸出的 schema 合 Anthropic 的規定（0s 測試 session 的重要發現 1）

- 交給：cpp-architect（2026-12-09，總指揮派工；發現：分支 claude/0s-real-ai 的 c5d1f26，真 AI 白箱）。
- 目標：每一個送出的 output schema 合 Anthropic 結構化輸出的規定；之後新任務寫錯在一般測試就紅；服務商在 schema 被 400 拒絕時當場改「只回 JSON」重送一次。
- 規格出處：[PROMPTS](../../docs/systems/PROMPTS.md) 2.13 節（新列「結構化輸出的 schema」、「不支援結構化輸出時」、「連線測試」）、5.3 節 reward 的「輸出」；[AI_TASKS](../../docs/plan/AI_TASKS.md) 第 4、8 節；dev/adr/0086。
- 不變式：dev/invariants.md「0an」2819～2824。
- 改的路徑：`engine/src/shell/ai/outputSchema.ts`（新）、`tasks.ts`、`promptRuntime.ts`、`freeAction.ts`、`sceneTasks.ts`、`textTask.ts`、`intentTask.ts`、`formTask.ts`、`promptReview.ts`、`connection.ts`、`fakeProvider.ts`、`provider.ts`（註解）、`index.ts`；`engine/src/shell/image/tasks.ts`；`ui/src/ai/providers/common.ts`、`anthropic.ts`、`openai.ts`、`gemini.ts`；測試；docs 與 dev 記錄。**沒有動核心、存檔格式、L6 功能、提示詞資料（engine/data/prompts）。**

## 0. 發現（0s）

真打 Anthropic：多數任務 HTTP 400「output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false」。受影響：freeAction 的 judge、reward、relate；sceneTasks 的 scene_gate、scene_turn、scene_talk、sex_record、sink、tendency；text、每一張表（`additionalProperties` 是 schema 物件）；intent 的 `picks`。另外查到：prompt_review 寫了不支援的 `maxItems`；image_prompt、storyboard 也沒寫 `additionalProperties`。`bad_request` 不重試、不換備用 → 鏈停下等玩家；服務商把來源記成不支援之後全走「只回 JSON」。假的服務商不看 schema，抓不到。

## 1. 規定與檢查（`outputSchema.ts`）

- `outputSchemaProblems(schema): string[]`：白名單的關鍵字；每一層 object `additionalProperties: false` 與 `properties`；`required` 只寫有的鍵；`enum`、`const` 只放原始值；`format` 只收 Anthropic 支援的；`anyOf` 不和 `type`、`properties` 同層；array 要 `items`、`minItems` 只收 0、1；選填整份 ≤ 24（`OUTPUT_SCHEMA_MAX_OPTIONAL`）、聯集 ≤ 16（`OUTPUT_SCHEMA_MAX_UNIONS`）；根要是 object。訊息開頭是位置（`(root).moves[]`）。
- 輔助：`objectSchema(properties, required = 全部的鍵)`、`STRING_LIST`。
- `required` **不**強制列滿（Anthropic 不要求；理由見 ADR 第三節）。

## 2. 任務的 schema

- `TaskDef.schema?: TaskSchema | ((input) => TaskSchema)`；`taskSchemaOf(def, input)`；`runTask` 與 `PromptRuntime.preview` 用它。`TaskRegistry.register` 檢查固定的那一份，不合格丟錯。
- 固定的：judge（`JUDGE_SCHEMA`，`degree` 是四個成功程度的 enum，必填只有 degree）、relate（`RELATE_SCHEMA`）、scene_gate／scene_turn／scene_talk／sex_record／sink／tendency（`GATE_SCHEMA`……`TENDENCY_SCHEMA`；字串不放 enum）、prompt_review（拿掉 `maxItems`）、image_prompt、storyboard。
- 照輸入算的：text（`textOutputSchema(limits)`）、intent（`intentOutputSchema(fields)`）、每一張表（`formOutputSchema(fields)`）。全部必填；表的 `optional` text 例外；清單 id、範圍、字數不寫進 schema。
- reward 不送 schema；輸出那一句（`REWARD_OUTPUT`）寫明 JSON 的形狀。PROMPTS 5.3 節已註明。

## 3. 假的服務商

- `FakeProviderOpts.strictSchema`（預設開）：`supports.structured` 是 true 而且請求帶的 schema 不合規定 → 丟 `AiError('bad_request')`（請求照樣記下；劇本不用掉）。dev/test-harness.md 第 3 節已補。

## 4. 服務商（ui）

- `withSchemaFallback(req, key, unstructured, run(structured), classify)`（`common.ts`）：見 ADR 第四節。Anthropic、OpenAI 與相容服務、Gemini、Vertex（經 `wrapRequest`）都用它。
- 連線測試（`engine/src/shell/ai/connection.ts`）：結構化輸出那一項送完 `supports.structured` 變 false 算 `bad_request` 失敗。

## 驗證

- 新測試 `engine/tests/shell/0s-f1-schema.test.ts`（17 條）。
- 既有測試跟著改：`ui/tests/ai/M7-ai-providers.test.ts`（schema 被拒絕那一條改成兩次請求，新加兩條 0an）、`M7-ai-providers-g.test.ts`、`M7-ai-providers-ui.test.ts`（被拒絕之後重送成功）。
- 跑過：engine `tests/shell` 全部、所有用到假的服務商或 AI 任務的測試（tests/long 以外 44 個檔）、`tests/data` 的提示詞資料測試、layers、`npx tsc --noEmit`；ui `tests/ai` 全部、`npx vue-tsc --noEmit`；`python3 tools/docs/check.py`。結果見交回。
- 沒有打真的 API：0s 的真 AI 白箱要重跑一次確認每一個任務都送得出去。
