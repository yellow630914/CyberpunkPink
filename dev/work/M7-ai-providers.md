# M7-ai-providers（真的服務商・介面那一半；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-ui（sonnet）。
- 目標：
  - 用各家官方的 SDK，在介面寫三家服務商的介接：Anthropic、OpenAI、相容 OpenAI 的服務。三個都要照引擎的 `Provider` 介面寫。
  - 設定的「AI 來源」頁換成真的：最多 8 個來源，金鑰只存在這台機器，可以做連線測試，主要五個任務用哪一個、備用用哪一個。
  - 把來源與服務商傳進 Game。
- 規格出處：
  - PROMPTS 2.13（服務商、最多 8 個來源、備用模型、成人路由、連線測試）、2.14（設定與 AI 工坊的分工）、2.6（匯出時拿掉金鑰與私人網址）。
  - UI 15.1 的「AI 來源」那一列（`ModelSourceEditor`）。
  - AI_TASKS 第 8 節。
  - dev/adr/0024 D6。
  - 引擎的介面：`engine/src/shell/ai/provider.ts`（`Provider`、`AiRequest`、`AiEvent`、`AiError`），M7-ai-core 加的 `TaskParams`、`systemParts`、`setSources`、`GameOptions.providers`、`connectionTest`、`sanitizeSources`。
- 前置：**M6 甲二做完**、M7-ai-core。
- 可以改的路徑：
  - `ui/src/ai/providers/**`（新）
  - `ui/package.json` 與 `package-lock.json`：只加兩個套件，`@anthropic-ai/sdk` 與 `openai`，版本鎖死到確切的版號。
  - `ui/src/stores/engine.ts`：只改建 Game 的地方、來源的存取。
  - `ui/src/lib/engineView.ts`
  - `ui/src/dialogs/SettingsDialog.vue` 的 `src` 分頁，以及新的元件 `ui/src/components/ModelSourceEditor.vue`。
  - M7-ai-core 回報裡列出來、對 `AiErrorKind` 逐一分支的位置。
  - 測試：`ui/tests/ai/M7-ai-providers.test.ts`。開工時把 `ui/tests/pending/M7-ai-providers.test.ts` 搬過來。
- 不可以做的事：
  - 不改 `engine/`。
  - 引擎裡不 import SDK。
  - 金鑰不寫進存檔、匯出、探針或任何 log。
  - 測試不打真的網路。
  - 不做 Gemini 與 Vertex（放進可延後，Q1）。
  - 不做 AI 工坊的路由頁（那是 M7-ui-workshop-b）。
- 不變式：待甲二重編後分配。

## 要做的

1. **Anthropic**（`ui/src/ai/providers/anthropic.ts`）。
   - 用 `@anthropic-ai/sdk`。
   - 建 client 時要帶：`apiKey`、`baseURL`（來源有寫才帶）、`dangerouslyAllowBrowser: true`（Q14）、`maxRetries: 0`、`fetch`（測試注入用）。重試由引擎的 `runTask` 管，SDK 自己不要重試。
   - 用串流（`messages.stream`）。SDK 的事件對到 `AiEvent` 的方式：
     - 文字的增量 → `{ type: 'text' }`
     - 思考的增量 → `{ type: 'thinking' }`
     - 工具呼叫 → `{ type: 'tool_call' }`
     - 結束 → `{ type: 'done' }`。`stop_reason` 的對法：`end_turn` → `end`；`max_tokens` → `max_tokens`；`refusal` → `refusal`。
     - `usage` 對到 `TokenUsage`：input、output、cacheRead、cacheWrite。
   - `max_tokens`：照來源的 `maxTokens` → `params.maxTokens` → 64000 的順序（串流時不要給太小）。
   - `params.effort` 放進 `output_config.effort`。
   - **`temperature` 不送**。現在的 Claude 模型送了會被拒絕（400）。連線測試的報告上要寫一句「這個模型不收溫度，改用 effort。」
   - 不送 `thinking: { type: 'disabled' }`，也不送思考的 token 預算：現在的模型會拒絕。
   - 有 `schema` 時，用結構化輸出（`output_config.format`，JSON Schema）。
     - 欄位名照 SDK 的型別寫，不要自己猜。
     - 服務商因為 schema 不支援而回 400 時，這一個來源之後改走「只回 JSON」的提示，再由引擎解析：記一個旗標，下一次建的 `Provider` 的 `supports.structured` 就是 `false`。
   - 有 `systemParts` 時，`system` 送成區塊的陣列，標了 `cache` 的那幾塊加 `cache_control: { type: 'ephemeral' }`。
   - `tools` 照 SDK 的格式送。**不要強制它一定要用工具**（`tool_choice` 的 `any` 與 `tool` 在現在的模型會被拒絕）。
   - 最後一則一定是 `user`。不送預填（現在的模型會拒絕）。
   - 來源的 `serverFallback` 是 `true` 時，帶伺服器端的拒絕備援：beta `server-side-fallback-2026-07-01`、`fallbacks: 'default'`（Q15）。
     - 回應是由別的模型完成時，`done` 事件的 `model`（M7-ai-core 第 2 項加的欄位）填實際回答的模型。沒有換模型時也照填回應裡的模型名稱。
   - `AiMessage.blocks`（思考區塊）原樣帶回去。現在的任務都是單輪，用不到；只要保證不丟就好。
2. **OpenAI 與相容 OpenAI 的服務**（`ui/src/ai/providers/openai.ts`）。
   - 用 `openai` 套件，Chat Completions 的串流。
   - 建 client 時要帶：`apiKey`（相容的服務可以空）、`baseURL`、`dangerouslyAllowBrowser: true`、`maxRetries: 0`、`fetch`。
   - `params.temperature`、`params.maxTokens` 照送。
   - 有 `schema` 時用 `response_format` 的 `json_schema`；相容的服務不支援時，照 Anthropic 那一條的做法退回「只回 JSON」。
   - 結束的原因怎麼對：`finish_reason` 是 `length` → `max_tokens`；是 `content_filter` → `refusal`；其餘 → `end`。
3. **錯誤的分類**（M7-ai-core 第 1 項的表）。
   - 用 SDK 的錯誤類別與 HTTP 狀態碼分。**不要比對錯誤訊息的文字**。
   - 對法：401／402／403 → `auth`；400／404／413／422 → `bad_request`；429 → `rate_limit`；500／502／503／504／529 → `overloaded`；連不上 → `network`；`AbortSignal` 中斷 → `cancel`。
   - 瀏覽器擋掉跨來源請求時，`fetch` 會丟 `TypeError`。這種歸 `network`，訊息寫「連不到這個服務。它可能不接受瀏覽器直接連線。」
4. **服務商的登記**：匯出 `PROVIDERS: Partial<Record<ProviderId, ProviderFactory>>`。`stores/engine.ts` 建 Game 時傳 `providers: PROVIDERS`、`sources`。
5. **AI 來源頁**（SettingsDialog 的 `src` 分頁 → `ModelSourceEditor`）。
   - 列出來源。每一個可以新增、改、刪，最多 8 個；名字不能重複。
   - 欄位：名字、服務商（三選一）、模型、金鑰、網址（只有相容 OpenAI 的才顯示）、`maxTokens`、伺服器端備援（只有 Anthropic 才顯示，Q15）。
   - 新建 Anthropic 來源時，預設的模型是「主力」`claude-opus-5-5`、「便宜的小模型」`claude-haiku-5-5`（Q1）。
   - 金鑰存進 `localStorage`，鍵是 `cpp.ai.sources`。讀寫都要包 try／catch；讀不到就當沒有來源。
   - 存之前過 `sanitizeSources`。
   - 改完呼叫 `game.setSources`。
   - **連線測試**：每個來源一顆按鈕，加一顆「全部測一次」。照 `connectionTest` 的三項顯示 ✓、✕ 或「不支援」，附上毫秒數與錯誤句。
   - 主要五個任務（判定、寫正文、算回報、算關係、今天的貨）用哪一個來源、備用用哪一個：寫進 `AiSettings.src` 與 `fb`。
   - 成人路由的五個來源：寫進 `AiSettings.adult`，這五個沒有備用欄。
   - 「更細的在 AI 工坊」那顆按鈕照舊。
   - 拿掉現在的假資料列，也拿掉「這個參考實作沒有 AI 呼叫」的原因句。
6. **匯出與存檔**：存檔匯出（SaveDialog）照舊不含來源。確認 `packSave` 的結果裡沒有任何來源的欄位，並寫成一條測試。

## 驗收條件（`ui/tests/ai/M7-ai-providers.test.ts`，用注入的 `fetch` 回假的 SSE 文字）

- **Anthropic**：
  - 一段文字的串流，變成 `text` 加 `done(end)`，`usage` 的四個數字都對。
  - `stop_reason: refusal` → `done(refusal)`。
  - 有 `schema` 時，請求裡帶結構化輸出；schema 被拒絕（400）之後，下一次的 `supports.structured` 是 `false`。
  - `systemParts` 的 `cache` 變成 `cache_control`。
  - 請求裡沒有 `temperature`，也沒有預填。
  - `serverFallback` 開著時帶 beta 與 `fallbacks`，關著時不帶；回應的模型和來源不同時，`done.model` 是回應的那一個。
- **OpenAI 與相容的**：
  - 文字串流。
  - `finish_reason` 的三種對法。
  - 相容的服務不帶金鑰也送得出去。
- **錯誤**：401、400、429、529、網路錯誤、跨來源被擋，各自變成正確的 `AiError` 分類；SDK 自己沒有重試（假 fetch 只被叫一次）。
- **AI 來源頁**：
  - 新增、改、刪；第 9 個加不進去；名字重複擋下。
  - 存進 `localStorage`；`localStorage` 會丟錯時照樣能用。
  - 連線測試的三項顯示。
- **存檔**：`packSave` 的輸出裡找不到金鑰的字串。
- `npm test`（ui）與 `vue-tsc` 0 錯；M6 的介面測試全部通過。

## 完成時回報

- 改了哪些檔、加了哪兩個套件與它們的版號、測試的結果。
- 相容 OpenAI 的服務裡，有哪些常見的服務擋瀏覽器直接連線。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。
