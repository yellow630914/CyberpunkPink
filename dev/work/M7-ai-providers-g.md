# M7-ai-providers-g（Gemini 與 Vertex；介面那一半；第 32 張；寫的人 cpp-ui，2026-12-04）

- 前置：M7-ai-providers（第 6 張，三家已做完）。接口、登記、錯誤分類、來源設定的存取都沿用，不重寫。
- 目標：在 `ui/src/ai/providers/` 加 `gemini.ts` 與 `vertex.ts`，登記進 `PROVIDERS`；AI 來源頁能選這兩家（原本灰掉的選項自動變成可選）。

## 範圍

可以改：`ui/src/ai/providers/**`、`ui/package.json`（只加 `@google/genai`，鎖死版號）、`ui/src/components/ModelSourceEditor.vue`（Vertex 的區域欄、金鑰欄的說明）、設計書裡寫「還沒做」的句子、測試。

不做：不動 `engine/`、不動 `ui/src/stores/engine.ts`（第 38 張在改）、不做生圖的 Gemini／Vertex（第 33 張起）。

## 做的事

1. **Gemini**（`gemini.ts`）：`@google/genai`，在 `request()` 裡才 `await import`。`new GoogleGenAI({ apiKey, httpOptions: { fetch, retryOptions: { attempts: 1 } } })`（不重試，由 `runTask` 管）。`generateContentStream`。
2. **Vertex**（`vertex.ts`）兩種接法，看金鑰欄貼的是什麼：
   - 不是 `{` 開頭 → 快速模式：同一個 SDK，`vertexai: true` 加 API key。不能列模型（Vertex 的列模型只收 OAuth）。
   - 是服務帳戶 JSON（要有 `client_email`、`private_key`、`project_id`）→ 用 `fetch`：瀏覽器的 WebCrypto 簽 RS256 的 JWT（範圍 cloud-platform、1 小時），向 `oauth2.googleapis.com/token` 換 access token，快取到過期前 60 秒；呼叫 `{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/{model}:streamGenerateContent?alt=sse`，收到 401 就清掉快取的 token。區域用 `options.region`，預設 `us-central1`，`global` 用沒有區域前綴的網址。可以列模型（`v1beta1/publishers/google/models`，只收 `gemini*`）。
   - token 快取放在 `makeProviders` 建的物件裡（不是模組全域），測試互不干擾。
3. **請求的組法**（兩家共用一個純函式 `buildGeminiBody`，SDK 與 REST 送同樣的內容）：
   - `systemInstruction` 放 system（有 `systemParts` 就接成一段；Gemini 的隱含快取不用標記）。
   - 訊息：`user` → `user`、`assistant` → `model`、`tool` → `functionResponse`。最後一則不是 user 時補「請繼續。」（跟 Anthropic 一樣不送預填）。
   - `temperature`、`topP`、`topK`、`maxOutputTokens`（`params.maxTokens` → 來源的 `maxTokens` → 64000）照送。
   - 思考：`params.effort` → 來源的 `reasoning` → 不送。Gemini 3 用 `thinkingLevel`，其餘用 `thinkingBudget`；`showThinking` 開且不是 `off` 時 `includeThoughts: true`。
   - 有 `schema`：`responseMimeType: 'application/json'` 加 `responseJsonSchema`。被 400 拒絕後這個來源改走「只回 JSON」（共用旗標，同第 6 張）。
   - `tools`：`functionDeclarations`（`parametersJsonSchema`）。不強制呼叫。
   - **`safetySettings` 一律送，最寬**（`BLOCK_NONE`；見暫定）。提示詞原樣送，不加詞表、不審核。
4. **事件的對法**：`thought: true` 的 part → `thinking`；其餘文字 → `text`；`functionCall` → `tool_call`（沒有 id 時用函式名當 id）。結束：`MAX_TOKENS` → `max_tokens`；`promptFeedback.blockReason` 或 `finishReason` 是 `SAFETY`、`PROHIBITED_CONTENT`、`BLOCKLIST`、`SPII`、`RECITATION`、`IMAGE_SAFETY` → `done(refusal)`，`refusal.category` 放 blockReason／finishReason（不丟例外）；其餘 → `end`。用量：`promptTokenCount - cachedContentTokenCount` → input、`candidatesTokenCount + thoughtsTokenCount` → output、`cachedContentTokenCount` → cacheRead。`done.model` 用回應的 `modelVersion`，沒有就用來源的模型。
5. **錯誤分類**：照第 6 張的 `classifyError`（HTTP 狀態碼，不比對訊息文字）。SDK 的 `ApiError` 有 `status`；REST 失敗丟一個帶 `status`、`headers`、`error`（回應本文）的錯誤再交給 `classifyError`。兩點 Google 專屬、都看結構化欄位不看文字：
   - Gemini 的金鑰無效回 400，本文 `error.details[].reason` 是 `API_KEY_INVALID` → `auth`。
   - 429 的本文 `error.details[]` 有 `RetryInfo.retryDelay`（例 `"33s"`）→ `retryAfterMs`。
   - 服務帳戶 JSON 讀不出、私鑰簽不了、換不到 token：換 token 回 400／401 → `auth`；JSON 或私鑰壞掉 → `auth`（訊息說清楚，不洩漏私鑰）。
6. **列模型**：Gemini：`models.list()`，留支援 `generateContent` 的，去掉 `models/` 前綴。Vertex 快速模式：丟 `bad_request`，訊息「Vertex 的 API 金鑰不能列出模型，請直接輸入模型名稱。」；服務帳戶：見上。
7. **設定頁**：`PROVIDER_CHOICES` 已有兩家，登記後自動可選。新建時模型預設 `gemini-flash-latest`（Gemini）、`gemini-2.5-flash`（Vertex）；模型建議清單各兩個；Vertex 加「區域」欄（只有 Vertex 顯示）；Vertex 的金鑰欄說明「API 金鑰，或貼服務帳戶的 JSON（只存在這台機器）」。「顯示思考」、「思考深度」兩欄沿用。
8. **金鑰的規矩**：服務帳戶 JSON 與 token 不進 log、不進錯誤的 details（`classifyError` 的 `secret` 蓋掉整段 JSON，另外也蓋掉 `private_key`）；`redactSources` 已經把 `apiKey` 清掉。

## 資料格式

沿用 `StoredSource` / `ProviderConfig`（第 6 張）：Gemini 用 `apiKey`、`model`、`maxTokens`、`reasoning`、`showThinking`；Vertex 多一個 `region`（已在 `ProviderConfig`）。不加新欄位。

## 暫定

- `safetySettings` 的門檻用 `BLOCK_NONE`（舊模型也收；2.0 以後的模型有 `OFF` 可以連過濾都關掉）。類別：騷擾、仇恨、性、危險內容；Gemini 另加 `CIVIC_INTEGRITY`（Vertex 不送）。ElondiaRPG 實際上沒有送 `safetySettings`（見回報），這是照使用者「設成最寬」的指示。
- 思考對照：Gemini 3 的 `thinkingLevel`：`off` → flash 用 `MINIMAL`、其他用 `LOW`；`low` → `LOW`、`medium` → `MEDIUM`、`high`／`xhigh`／`max` → `HIGH`。其餘模型的 `thinkingBudget`：`off` 0（Pro 不能關，給 128）、`low` 1024、`medium` 8192、`high`／`xhigh`／`max` 24576。
- 多輪的工具結果：Gemini 沒有呼叫 id，用函式名；現在的任務都是單輪。
- Gemini 的 `thoughtSignature` 不帶回（單輪用不到）。

## 驗收（`ui/tests/ai/M7-ai-providers-g.test.ts`，注入 fetch，不連真服務）

- Gemini：文字串流、思考分流、用量四欄、請求網址與金鑰標頭、`safetySettings` 在請求裡、`maxOutputTokens`、思考設定（3 與 2.5 各一）、schema、tools、`blockReason` 與 `finishReason: SAFETY` 變 refusal、`MAX_TOKENS`；SDK 沒重試（fetch 只被叫一次）。
- Vertex 快速模式：網址是 `aiplatform.googleapis.com`、`vertexai`。
- Vertex 服務帳戶：用測試現產的 RSA 金鑰，驗 JWT 的標頭、內容、簽章；token 快取（兩次請求只換一次、過期前 60 秒重換）；401 清快取重換；區域與 `global` 的網址；JSON 壞掉的錯誤；金鑰不出現在錯誤裡。
- 錯誤：401、`API_KEY_INVALID`、429 帶 `RetryInfo`、503、網路錯誤。
- 延後載入：沒呼叫 `request()` 時 `@google/genai` 沒被載入。
- 登記與設定頁：`PROVIDERS` 有兩家；來源頁選得到、Vertex 有區域欄；`toProviderSource` 帶 `region`。
- `npx vitest run tests/ai`、`npx vue-tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 問題。
