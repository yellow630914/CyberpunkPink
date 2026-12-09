# ADR 0086：結構化輸出的 schema 照 Anthropic 的規定（動態鍵照輸入算；reward 只回 JSON；被拒絕時當場改只回 JSON 重送）

- 工單：dev/work/0s-f1-schema.md（待修清單 0an）
- 日期：2026-12-09（0s 測試 session 的重要發現 1：分支 claude/0s-real-ai 的 c5d1f26，真 AI 白箱）
- 不變式：dev/invariants.md「0an」2819～2824
- 改掉的：`engine/src/shell/ai/`（新檔 `outputSchema.ts`；`tasks.ts`、`promptRuntime.ts`、`freeAction.ts`、`sceneTasks.ts`、`textTask.ts`、`intentTask.ts`、`formTask.ts`、`promptReview.ts`、`connection.ts`、`fakeProvider.ts`、`provider.ts` 的註解）、`engine/src/shell/image/tasks.ts`；`ui/src/ai/providers/`（`common.ts`、`anthropic.ts`、`openai.ts`、`gemini.ts`）；docs/systems/PROMPTS.md 2.13 節與 5.3 節、docs/plan/AI_TASKS.md 第 4、8 節。**沒有動核心、存檔格式、L6 功能、提示詞資料；沒有新的掛點、效果或變更種類。**

## 背景

真打 Anthropic 時，judge、reward、relate、scene_gate、scene_turn、scene_talk、sex_record、sink、tendency、text、intent、每一張表、image_prompt、storyboard 的請求都被 400 拒絕：「output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false」。prompt_review 另外寫了不支援的 `maxItems`。text 與表用 `additionalProperties: { anyOf: … }` 表示「鍵不固定」，intent 的 `picks` 同理——Anthropic 不收。

後果比單一請求失敗大：`bad_request` 不重試、不換備用，第一個帶 schema 的請求必定停下來等玩家；之後服務商把這個來源記成不支援，所有任務都走「只回 JSON」，結構化輸出從來沒有用上。假的服務商不看 schema，所以一般測試抓不到。

Anthropic 的限制（platform.claude.com 的 Structured outputs「JSON Schema limitations」，2026-12 查）：object 一律 `additionalProperties: false`；支援 `enum`／`const`（原始值）、`anyOf`、`$ref`／`$defs`、`required`、`default`、少數 `format`、陣列的 `minItems` 0 或 1；不支援數字與字串的範圍、`maxItems`、大於 1 的 `minItems`、`oneOf`、`not`、遞迴；`required` 不必列滿，但一次請求所有嚴格 schema 合計選填 ≤ 24、聯集（`anyOf`、`type` 陣列）≤ 16；鍵不固定的建議改成 `[{ key, value }]` 陣列。

## 選項與決定

### 一、鍵不固定的任務（text、intent 的 picks、每一張表）

- 選項：(a) 改成陣列形狀 `[{ key, value }]`，解析端照改；(b) 這幾個不送 schema，只回 JSON；(c) **照這一次的輸入算 schema**——鍵本來就在輸入裡（text 的 `limits`、intent 的 `fields`、表的 `<fields>`），把它們列成 `properties`。
- **決定 (c)**。(a) 要改輸出形狀：check（`checkTextOut`、`checkIntentPicks`、`checkFormOut`）、提示詞的輸出句、預設資料、假的服務商的自動回應、樣本與一堆測試都要跟著換，而且「每一欄一筆」變成模型要自己湊鍵名、拼錯鍵名反而更常見。(b) 丟掉結構化輸出，這三類正好是小模型最常交錯格式的任務。(c) 不改任何輸出形狀，模型照 schema 只交得出該有的鍵，check 一行不用改。
- 寫法：`TaskDef.schema` 可以是函式 `(input) => TaskSchema`，`taskSchemaOf(def, input)` 取；`runTask` 與 `PromptRuntime.preview` 都改用它。三個算法匯出（`textOutputSchema`、`intentOutputSchema`、`formOutputSchema`），給壞掉的輸入也回一份合格的（不丟錯）。全部必填，只有表的 `optional` text 不必填（列裡也一樣）。
- 範圍、個數、字數、清單的 id **不寫進 schema**：前三種 Anthropic 不支援；清單的 id 照狀態算，放 `enum` 會讓格式一直換（服務商的文法快取與提示詞快取都吃不到），而且場景的清單經過內容篩選，被篩掉的值不能出現在請求的任何地方（sceneTasks.ts 檔頭）。同一個槽、同一個判讀、同一張表的鍵不變，schema 就不變。
- 後果：每一次的 schema 可能不同（表的欄位隨狀態變時），改變格式會讓 Anthropic 的提示詞快取失效。鍵通常固定，影響小；要更穩時可以把鍵排序或快取 schema（沒做）。

### 二、reward 不送 schema

- `items` 的每一筆照效果種類有不同的欄位，效果的登錄表（`core/rules/effects.ts`）沒有宣告每一種的欄位，列不出封閉的 object；`anyOf` 每一種一個分支又會超過 16 個聯集的上限。
- **決定**：reward 不送 schema（`output: json` 而沒有 schema 的只有它），格式寫在引擎接的輸出那一句（`REWARD_OUTPUT`：「只回一個 JSON 物件……{ "items": [ { "kind": …, "from": { "source", "quote" } } ] }」），回來的字照樣解析、驗證。和「不支援結構化輸出的服務商」走的是同一條路。
- 之後要接回結構化輸出：效果宣告自己的欄位（例：`EffectDef.fields`），reward 用它組 `anyOf`（要先處理聯集上限）。這是核心的介面變更，另開單。

### 三、共用的檢查：`outputSchemaProblems`（白名單）

- 新檔 `engine/src/shell/ai/outputSchema.ts`：只認白名單的關鍵字（`type`、`properties`、`required`、`additionalProperties`、`items`、`enum`、`const`、`anyOf`、`description`、`title`、`default`、`format`、`minItems`），比 Anthropic 嚴一點（`$ref`、`$defs`、`allOf` 我們不用，也算問題）；每一層 object 要 `additionalProperties: false`、`properties`；`required` 只能寫有的鍵；選填 ≤ 24、聯集 ≤ 16；根要是 object。輔助：`objectSchema(properties, required?)`（預設全部必填）、`STRING_LIST`。
- **`required` 不強制列滿**：Anthropic 不要求（OpenAI 的 strict 才要求，見「要決定的」）。judge、relate、scene_* 的選填欄位本來就是選填，硬改成必填會逼模型編值。
- 三道防線：`TaskRegistry.register` 對固定的 schema 檢查、不合格丟錯（新任務寫錯時任何建 Game 的測試都紅）；假的服務商 `strictSchema`（預設開）收到不合格的 schema 丟 `bad_request`（動態的 schema 在跑的時候抓到）；`engine/tests/shell/0s-f1-schema.test.ts` 走過每一個任務的固定 schema 與照樣本輸入算出來的 schema。

### 四、服務商：被拒絕時當場改「只回 JSON」重送一次

- 選項：(a) 只在 Anthropic 加；(b) 四家共用一個外殼。
- **決定 (b)**：`ui/src/ai/providers/common.ts` 的 `withSchemaFallback`。帶 schema、來源還沒記成不支援、還沒收到任何事件、分類是 `bad_request` 而且 HTTP 400 → 記成不支援、第二次不帶格式參數（system 接 `jsonOnlyHint`）；重送再失敗丟那一次的錯，不再試。OpenAI 與相容服務、Gemini、Vertex 原本就有同一個「400 → 記成不支援」，只差沒當場重送；四家行為一致。
- 只看狀態碼、不比對訊息的文字（PROMPTS 2.13「錯誤的分類」的規矩）。代價：別的原因的 400（例：`max_tokens` 太大、模型不收某個參數）也會多送一次「只回 JSON」的請求，並把來源記成不支援（這一點和原本一樣）。
- 連線測試跟著改：結構化輸出那一項回應拿得到，但送完 `supports.structured` 變成 false，就算 ✕（`bad_request`）。不然重送會把「這個來源不收 schema」藏起來。

### 五、其他順手修的

- promptReview 拿掉 `maxItems`（check 原本就只留前 12 條）。
- image_prompt、storyboard 的 schema 補 `additionalProperties: false`（`rating` 的 `enum` 是固定的三個評級，留著）。
- scene_* 的 schema 補齊每一層：`moves` 的元素列出 `SceneInput` 的欄位（`kind` 必填，其餘選填），`circles` 是一串字串陣列；性質、目的、行動的種類都是字串，不放 `enum`。

## 後果

- 真打 Anthropic 時每一個帶 schema 的任務都送得出去（0s 的白箱要重跑一次確認；我們沒有打真的 API）。
- 寫新任務的人：固定 schema 用 `objectSchema`；鍵不固定的寫成函式；`TaskRegistry.register` 會擋寫錯的。
- 測試：假的服務商預設會擋不合格的 schema；要測「寫壞的 schema」以外的情況時才關 `strictSchema`。
