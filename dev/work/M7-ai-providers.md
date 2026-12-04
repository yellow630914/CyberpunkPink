# M7-ai-providers（真的服務商・介面那一半；寫的人 cpp-architect，2026-12-04；同日依 Q1 裁決修訂）

- 交給：cpp-ui（sonnet）。
- 目標：
  - 用各家官方的 SDK，在介面寫三家服務商的介接：Anthropic、OpenAI、相容 OpenAI 的服務。三個都要照引擎的 `Provider` 介面寫。Gemini 與 Vertex 在 M7-ai-providers-g（第 32 張），這一張只把它們的位置留好（`PROVIDERS` 沒有它們時，設定頁的選項灰掉並寫「下一張工單」）。
  - 設定的「AI 來源」頁換成真的：最多 8 個來源，金鑰只存在這台機器，可以做連線測試、列出模型，主要五個任務用哪一個、備用用哪一個。
  - 把來源與服務商傳進 Game。
- **Q1 已裁決**：參考 ElondiaRPG（`/home/user/yellow630914/elondiarpg`，唯讀）的服務商接法。要讀的檔：`src/narrator/providers.ts`、`src/narrator/providerInfo.ts`、`src/narrator/connectionHint.ts`、`src/stores/settings.ts`。**照搬的是思路與欄位，不是程式**：它的錯誤處理、重試、拒絕和我們不同（見下面每一項的「不同」與 ADR 0024 D6 的對照表）。
- 規格出處：
  - PROMPTS 2.13（服務商、最多 8 個來源、備用模型、成人路由、連線測試）、2.14（設定與 AI 工坊的分工）、2.6（匯出時拿掉金鑰與私人網址）。
  - UI 15.1 的「AI 來源」那一列（`ModelSourceEditor`）。
  - AI_TASKS 第 8 節。
  - dev/adr/0024 D6。
  - 引擎的介面：`engine/src/shell/ai/provider.ts`（`Provider`、`AiRequest`、`AiEvent`、`AiError`），M7-ai-core 加的 `TaskParams`、`systemParts`、`setSources`、`GameOptions.providers`、`ProviderSource.options`、`Provider.listModels`、`connectionTest`、`sanitizeSources`、`AiError.retryAfterMs`、`done.model`、`done.refusal`。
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
  - 不做 Gemini 與 Vertex 的介接（第 32 張）。
  - 不做 AI 工坊的路由頁（那是 M7-ui-workshop-b）。
  - 不複製 ElondiaRPG 的程式碼；欄位名與相容服務的網址可以照用。
- 不變式：待甲二重編後分配。

## 來源的設定（`options`）

每個來源存在瀏覽器裡的樣子（照 ElondiaRPG 的 `ModelSource`：**每一家各留一份設定**，切換服務商不會把另一家的金鑰清掉）：

```ts
// ui/src/ai/providers/sources.ts
interface StoredSource {
  name: string
  provider: ProviderId                     // 現在用哪一家
  configs: Partial<Record<ProviderId, ProviderConfig>>
  serverFallback?: boolean                 // 只對 Anthropic（Q15，預設開）
}
interface ProviderConfig {
  apiKey: string                           // Vertex 的服務帳戶 JSON 也放這裡
  model: string
  baseUrl?: string                         // 相容 OpenAI 必填
  maxTokens?: number
  reasoning?: 'off' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'   // 這個來源的預設思考深度
  showThinking?: boolean                   // 要不要回傳思考的摘要；預設開
  reasoningFormat?: 'auto' | 'reasoning_effort' | 'thinking' | 'openrouter' | 'enable_thinking' | 'none'
  extraBody?: string                       // 相容 OpenAI：加進請求的 JSON 物件
  cacheMark?: 'auto' | 'on' | 'on_1h' | 'off'                       // 相容 OpenAI：要不要標 cache_control
  region?: string                          // Vertex（第 32 張用）
}
```

- 存在 `localStorage` 的 `cpp.ai.sources`。讀寫都要包 try／catch；讀不到就當沒有來源。
- 交給引擎時攤平成 `ProviderSource`：`{ name, provider, model, apiKey, baseUrl, maxTokens, serverFallback, options: { reasoning, showThinking, reasoningFormat, extraBody, cacheMark, region } }`，再過 `sanitizeSources`。
- `reasoning` 的 `off` 只對相容 OpenAI 與 OpenAI 有意義；Anthropic 的來源不給 `off`（現在的 Claude 模型關不掉思考，送了會被拒絕），最低是 `low`。
- 和 ElondiaRPG 不同：它的「思考深度」只有來源一層。我們還有任務的 `params.effort`（M7-ai-core 第 3 項），**任務的優先**，沒有才用來源的 `reasoning`。

## 要做的

1. **Anthropic**（`ui/src/ai/providers/anthropic.ts`）。
   - 用 `@anthropic-ai/sdk`。**在 `request()` 裡第一次用到時才 `await import(...)`**（ElondiaRPG 的做法），不要放在檔頭；這樣沒有用 Anthropic 的玩家不必下載它。
   - 建 client 時要帶：`apiKey`、`baseURL`（來源有寫才帶）、`dangerouslyAllowBrowser: true`（Q14）、`maxRetries: 0`、`fetch`（測試注入用）。重試由引擎的 `runTask` 管，SDK 自己不要重試。（和 ElondiaRPG 不同：它用 SDK 預設的重試。）
   - 用串流（`messages.stream`）。SDK 的事件對到 `AiEvent` 的方式：
     - 文字的增量 → `{ type: 'text' }`
     - 思考的增量 → `{ type: 'thinking' }`（`showThinking` 關著時，請求就不要摘要，這裡自然沒有）
     - 工具呼叫 → `{ type: 'tool_call' }`
     - 結束 → `{ type: 'done' }`。`stop_reason` 的對法：`end_turn` → `end`；`max_tokens` → `max_tokens`；`refusal` → `refusal`，並把 `stop_details.category` 放進 `done.refusal.category`（`stop_details` 只在被拒絕時有值，讀之前要檢查）。
     - `usage` 對到 `TokenUsage`：input、output、cacheRead、cacheWrite **分開記**（ElondiaRPG 把快取併進 input，我們不併）。
   - **被拒絕不丟例外**：回 `done(refusal)`，由引擎決定怎麼處理。（ElondiaRPG 是丟 `NarrationRefusedError`。）
   - `max_tokens`：照 `params.maxTokens` → 來源的 `maxTokens` → 64000 的順序（串流時不要給太小）。
   - **模型的能力表**（`ui/src/ai/providers/claudeModels.ts`）：照模型名稱的樣式，記每一款：
     - 思考怎麼送：`adaptive`（現在的模型）或 `budget`（舊的模型，例：Haiku 4.5）。
     - 不送 `thinking` 時會不會思考（Opus 4.7、4.8 不會，要明確送 `adaptive`）。
     - 收不收 `temperature`、`top_p`、`top_k`（現在的模型一律不收）。
     - 有沒有伺服器端的拒絕備援（第 9 點）。
     - 認不得的模型名稱，照「現在的模型」處理：`adaptive`、不送溫度、不送預填。
     - 兩款預設的模型一定要在表上：`claude-sonnet-5-5`（`adaptive`；不送 `effort` 時是 `high`；有伺服器端的拒絕備援，用 `fallbacks: 'default'`）、`claude-haiku-5-5`（`adaptive`；不送 `effort` 時是 `medium`；**沒有**伺服器端的拒絕備援）。兩款都不收溫度、不收預填、不收 `budget_tokens`。
     - 這張表會過時：寫一句註解指向 Anthropic 的 Models API（`models.list` 回的 `capabilities`），之後可以改成執行時查。
   - **思考**：
     - `adaptive` 的模型送 `thinking: { type: 'adaptive', display: showThinking ? 'summarized' : 'omitted' }`。現在的模型預設 `omitted`（串流裡思考是空的）；要在思考欄顯示就要明確要 `summarized`。
     - 深度放 `output_config.effort`（照「任務的 `params.effort` → 來源的 `reasoning` → 不送」）。注意 Opus 5.5 不送時預設是 `medium`。
     - **不送** `thinking: { type: 'disabled' }`，也不送 `budget_tokens`：現在的模型會拒絕（400）。只有能力表標 `budget` 的舊模型才送預算。
     - （ElondiaRPG 的 `anthropicThinking` 對部分 Claude 5 的模型會送 `disabled`，對 Sonnet 5.5 會被拒絕；我們不照抄這一段。）
   - **`temperature` 不送**（能力表說不收的模型）。連線測試的報告上要寫一句「這個模型不收溫度，改用 effort。」
   - 有 `schema` 時，用結構化輸出（`output_config.format`，JSON Schema）。
     - 欄位名照 SDK 的型別寫，不要自己猜。
     - 服務商因為 schema 不支援而回 400 時，這一個來源之後改走「只回 JSON」的提示，再由引擎解析：記一個旗標，下一次建的 `Provider` 的 `supports.structured` 就是 `false`。
   - 有 `systemParts` 時，`system` 送成區塊的陣列，標了 `cache` 的那幾塊加 `cache_control: { type: 'ephemeral' }`。沒有時整段 `system` 當一塊、標一個斷點（ElondiaRPG 的做法）。
   - `tools` 照 SDK 的格式送。**不要強制它一定要用工具**（`tool_choice` 的 `any` 與 `tool` 在現在的模型會被拒絕）。
   - 最後一則一定是 `user`。不送預填（現在的模型會拒絕）。
   - **伺服器端的拒絕備援**：來源的 `serverFallback` 是 `true`、而且能力表說這款模型有備援時，帶 beta `server-side-fallback-2026-07-01`、`fallbacks: 'default'`（Q15）。其他模型不帶（ElondiaRPG 也是只對名單裡的模型帶）。
     - 回應是由別的模型完成時，`done.model` 填實際回答的模型。沒有換模型時也照填回應裡的模型名稱。
   - `AiMessage.blocks`（思考區塊）原樣帶回去。現在的任務都是單輪，用不到；只要保證不丟就好。
   - `listModels`：用 SDK 的 `models.list`，回模型 id 的清單。
2. **OpenAI 與相容 OpenAI 的服務**（`ui/src/ai/providers/openai.ts`）。
   - 用 `openai` 套件，Chat Completions 的串流。一樣在 `request()` 裡才 `await import(...)`。
   - 建 client 時要帶：`apiKey`（相容的服務可以空；SDK 不收空字串時給一個佔位字，例：`'not-needed'`）、`baseURL`、`dangerouslyAllowBrowser: true`、`maxRetries: 0`、`fetch`。
   - 參數的差別（照 ElondiaRPG 踩過的）：
     - `openai`：長度用 `max_completion_tokens`，並帶 `stream_options: { include_usage: true }`。
     - 相容的服務：長度用 `max_tokens`；`stream_options` **不帶**（不少服務收到會報錯）。最後一個區塊有 `usage` 就讀，沒有就記 0 並標 `usage` 不完整。
     - `params.temperature` 照送。
   - **思考的參數**（`reasoning` → 請求的欄位）：
     - `openai`：`reasoning_effort`（`off` 送最低的那一級）。
     - 相容的服務照 `reasoningFormat`：`reasoning_effort`、`thinking`（`{ type: 'enabled' | 'disabled' }`）、`openrouter`（`reasoning: { effort, exclude }`）、`enable_thinking`（布林）、`none`。
     - `auto`：照 `baseUrl` 猜（openrouter → `openrouter`；智譜、Z.ai、Moonshot → `thinking`；DashScope → `enable_thinking`；DeepSeek → `none`；其餘 → `reasoning_effort`）。
     - `extraBody`：JSON 物件，最後併進請求；不是物件時這一次請求不送，丟 `bad_request`，訊息「自訂請求參數要是 JSON 物件。」
   - **思考的增量**：串流的 delta 裡 `reasoning_content` 或 `reasoning` 有字時 → `{ type: 'thinking' }`。
   - **快取標記**（`cacheMark`，只對相容的服務）：`on`／`on_1h` 時在 system 的區塊上標 `cache_control`（`on_1h` 加 `ttl: '1h'`）；`auto` 照模型名稱猜（名稱有 gemini、claude、anthropic，或 DashScope 上的 qwen 才標）；`off` 不標。有 `systemParts` 時照它的 `cache` 標，沒有時整段一塊。
   - 有 `schema` 時用 `response_format` 的 `json_schema`；相容的服務不支援時，照 Anthropic 那一條的做法退回「只回 JSON」。
   - 結束的原因怎麼對：`finish_reason` 是 `length` → `max_tokens`；是 `content_filter` → `refusal`；其餘 → `end`。
   - `listModels`：`models.list`。本機的服務（Ollama、LM Studio）大多支援。
3. **錯誤的分類**（M7-ai-core 第 1 項的表）。
   - **先看 SDK 的錯誤類別與 HTTP 狀態碼**。對法：401／402／403 → `auth`；400／404／413／422 → `bad_request`；429 → `rate_limit`（有 `retry-after` 就換算成 `retryAfterMs`）；500／502／503／504／529 → `overloaded`；SDK 的連線錯誤 → `network`；`AbortSignal` 中斷 → `cancel`。
   - **不要比對錯誤訊息的文字來分類**。只有一種例外：沒有狀態碼的錯誤（瀏覽器擋掉、連不到），歸 `network`，再照**網址**（不是訊息）加一句提示（照 ElondiaRPG `connectionHint.ts` 的四種情況，用我們自己的字）：
     - 網址不是 http／https 或解析不了：「網址的格式不對。」
     - 網頁是 https、網址是 http 而且不是本機：「網頁是 https，瀏覽器不讓它連 http 的服務。」
     - 網址是本機（localhost、127.0.0.1、區網）：「本機的服務要允許跨來源請求（CORS），並允許從公開網頁連到私人網路。」
     - 其餘：「連不到這個服務。它可能不接受瀏覽器直接連線。」
4. **服務商的登記**：匯出 `PROVIDERS: Partial<Record<ProviderId, ProviderFactory>>`。`stores/engine.ts` 建 Game 時傳 `providers: PROVIDERS`、`sources`。
5. **相容服務的預設網址**：`ui/src/ai/providers/presets.ts`，給設定頁的下拉選單：OpenRouter、DeepSeek、智譜 GLM（BigModel、Z.ai）、通義千問（DashScope）、Moonshot、Ollama（本機）、LM Studio（本機）。網址照各家的官方文件（ElondiaRPG `providerInfo.ts` 有一份可以對照）。
6. **AI 來源頁**（SettingsDialog 的 `src` 分頁 → `ModelSourceEditor`）。
   - 列出來源。每一個可以新增、改、刪，最多 8 個；名字不能重複。
   - 欄位：名字、服務商（五選一；Gemini 與 Vertex 在第 32 張做完前灰掉）、模型（可以打字，也可以按「列出模型」挑）、金鑰、網址（只有相容 OpenAI 的才顯示，旁邊是預設網址的下拉）、`maxTokens`、思考的深度、顯示思考、伺服器端備援（只有 Anthropic 才顯示，Q15）。
   - 「進階」摺起來：思考參數的格式、自訂請求參數（`extraBody`）、快取標記。只有相容 OpenAI 的才顯示。
   - 新建 Anthropic 來源時，模型欄預設 `claude-sonnet-5-5`（**已裁決**：DECISIONS「M7 第二批裁決」第 8 條）。便宜的任務用 `claude-haiku-5-5`：模型的建議清單把這兩款放最前面，Haiku 那一項註明「便宜的任務用（AI_TASKS 第 4 節標「小」的）」；「新增來源」旁邊多一顆「一次建好 Sonnet 5.5 與 Haiku 5.5 兩個來源」（同一把金鑰）。小任務改指到 Haiku 那個來源的一鍵設定在第 26 張（工坊的路由頁），這一張不做。
   - 存之前過 `sanitizeSources`；改完呼叫 `game.setSources`。
   - **連線測試**：每個來源一顆按鈕，加一顆「全部測一次」。照 `connectionTest` 的三項顯示 ✓、✕ 或「不支援」，附上毫秒數、錯誤句、實際回答的模型。
   - 主要五個任務（判定、寫正文、算回報、算關係、今天的貨）用哪一個來源、備用用哪一個：寫進 `AiSettings.src` 與 `fb`。
   - 成人路由的五個來源：寫進 `AiSettings.adult`，這五個沒有備用欄。
   - 「更細的在 AI 工坊」那顆按鈕照舊。
   - 拿掉現在的假資料列，也拿掉「這個參考實作沒有 AI 呼叫」的原因句。
7. **匯出與存檔**：存檔匯出（SaveDialog）照舊不含來源。確認 `packSave` 的結果裡沒有任何來源的欄位，並寫成一條測試。

## 驗收條件（`ui/tests/ai/M7-ai-providers.test.ts`，用注入的 `fetch` 回假的 SSE 文字）

- **Anthropic**：
  - 一段文字的串流，變成 `text` 加 `done(end)`，`usage` 的四個數字都對（快取不併進 input）。
  - `stop_reason: refusal` → `done(refusal)`，`refusal.category` 是 `stop_details.category`；不丟例外。
  - 有 `schema` 時，請求裡帶結構化輸出；schema 被拒絕（400）之後，下一次的 `supports.structured` 是 `false`。
  - `systemParts` 的 `cache` 變成 `cache_control`。
  - 請求裡沒有 `temperature`、沒有預填、沒有 `thinking.type: 'disabled'`、沒有 `budget_tokens`（現在的模型）。
  - `showThinking` 開著時 `display: 'summarized'`，關著時 `omitted`；`effort` 照「任務 → 來源」的順序。
  - 能力表標 `budget` 的舊模型：送預算、不送 `effort`。
  - `serverFallback` 開著、模型在名單裡時帶 beta 與 `fallbacks`；關著，或模型不在名單（例：Haiku 5.5）時不帶；回應的模型和來源不同時，`done.model` 是回應的那一個。
- **OpenAI 與相容的**：
  - 文字串流；`reasoning_content` 變成 `thinking`。
  - `openai` 用 `max_completion_tokens` 並帶 `include_usage`；相容的用 `max_tokens`、不帶 `stream_options`。
  - `reasoningFormat` 的五種寫法各一條；`auto` 照網址猜對三個例子。
  - `extraBody` 併進請求；不是物件時這一次不送，變成 `bad_request`。
  - `cacheMark` 的 `on`、`on_1h`、`auto`、`off`。
  - `finish_reason` 的三種對法。
  - 相容的服務不帶金鑰也送得出去。
- **錯誤**：401、400、429（帶 `retry-after`）、529、網路錯誤、跨來源被擋，各自變成正確的 `AiError` 分類；四種網址的提示句各一條；SDK 自己沒有重試（假 fetch 只被叫一次）。
- **延後載入**：沒有呼叫 `request()` 之前，SDK 的模組沒有被載入（用 `vi.mock` 看）。
- **AI 來源頁**：
  - 新增、改、刪；第 9 個加不進去；名字重複擋下。
  - 切換服務商再切回來，原本那一家的金鑰還在。
  - 存進 `localStorage`；`localStorage` 會丟錯時照樣能用。
  - 連線測試的三項顯示；「列出模型」把清單放進模型的選單。
- **存檔**：`packSave` 的輸出裡找不到金鑰的字串。
- `npm test`（ui）與 `vue-tsc` 0 錯；M6 的介面測試全部通過。

## 完成時回報

- 改了哪些檔、加了哪兩個套件與它們的版號、測試的結果。
- 相容 OpenAI 的服務裡，有哪些常見的服務擋瀏覽器直接連線。
- 能力表列了哪些模型、哪幾款有伺服器端的備援。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。

## pending 測試用到的匯出（cpp-architect，2026-12-04，寫 `ui/tests/pending/M7-ai-providers.test.ts` 時補；名字以這裡為準）
- `ui/src/ai/providers/index.ts` 匯出（`sources.ts`、`claudeModels.ts`、`presets.ts` 的也從這裡轉出）：
  ```ts
  export function makeProviders(deps?: { fetch?: typeof fetch; pageProtocol?: string }): Partial<Record<ProviderId, ProviderFactory>>
  //   測試注入假的 fetch 與網頁的協定（connectionHint 用）；沒給用全域的 fetch 與 location.protocol。同一個 makeProviders 的工廠共用「這個來源不支援結構化輸出」的旗標
  export const PROVIDERS: Partial<Record<ProviderId, ProviderFactory>>   // = makeProviders()；這一張只有 anthropic、openai、openai_compatible
  export function connectionHint(baseUrl: string | undefined, pageProtocol: string): string   // 「要做的」第 3 項的四種句子（可以前後多寫）
  export function claudeModelInfo(model: string): { thinking: 'adaptive' | 'budget'; defaultEffort?: string; temperature: boolean; prefill: boolean; serverFallback: boolean }
  export const COMPAT_PRESETS: Array<{ id: string; name: string; baseUrl: string }>
  export const SOURCES_KEY = 'cpp.ai.sources'
  export type StoredSource, ProviderConfig                                // 「來源的設定」那一段的形狀
  export function loadSources(storage?: Pick<Storage, 'getItem'> | null): StoredSource[]          // 讀不到、壞掉、丟錯都回 []
  export function saveSources(list: StoredSource[], storage?: Pick<Storage, 'setItem'> | null): boolean   // 丟錯回 false
  export function addSource(list, src): { list: StoredSource[]; error: string | null }           // 第 9 個、名字重複：error 是原因句，list 不變
  export function updateSource(list, name, src): { list: StoredSource[]; error: string | null }  // 改名撞到別的來源：error
  export function removeSource(list, name): StoredSource[]
  export function switchProvider(src, provider: ProviderId): StoredSource                         // 只換 provider，configs 每一家各自留著
  export function toProviderSources(list: StoredSource[]): ProviderSource[]                       // 攤平（options 帶 reasoning、showThinking、reasoningFormat、extraBody、cacheMark、region）
  ```
- AiError 的提示句放在 `message` 或 `details` 都可以（測試兩處一起找）。
- pending 測試的讀法與沒寫成測試的條件（AI 來源頁的畫面由做的人用掛載元件的測試自己補），見該檔檔頭。
