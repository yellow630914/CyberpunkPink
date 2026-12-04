# M7-ai-core（真的服務商・引擎那一半；寫的人 cpp-architect，2026-12-04；同日依 Q1 裁決修訂）

- 交給：**cpp-architect 角色**。改的是 `coreDirs` 裡的 `engine/src/shell`，要用 opus、xhigh 以上。和 `M7-gaps-core.md` 同一次派，先做 gaps-core，再做這一張。
- 目標：讓介面能把真的服務商接進引擎，並寫好給 M7-ai-providers 的 pending 測試。要做的有：
  - 錯誤的新分類。
  - 備用模型。
  - 每個任務的參數。
  - 快取斷點的欄位。
  - 服務商由外面注入；來源可以帶各家自己的設定（`options`）。
  - 連線測試的引擎那一半；列出模型。
- **Q1 已裁決**（DECISIONS 2026-12-04）：參考 ElondiaRPG 的服務商接法。它做了五家（Anthropic、OpenAI、相容 OpenAI、Gemini、Vertex），所以引擎這一半照五家設計；介面分兩張做（M7-ai-providers 三家、M7-ai-providers-g 兩家）。對照與取捨寫在 ADR 0024 D6「和 ElondiaRPG 的對照」。
- 規格出處：
  - PROMPTS 2.13（備用模型、成人路由沒有備用、連線測試）、3.1（請求的順序與快取斷點①②③）、7.2、11.2。
  - AI_TASKS 第 8 節（服務商的介面、錯誤分類、自動重試）、2.6 節（被拒絕）。
  - dev/adr/0024 D6、dev/adr/0006（AI 任務的管線）。
- 前置：**M6 甲二做完、總指揮「己」發布之後**；M7-gaps-core；Q1（已裁決）、Q15（暫照建議）。
- 可以改的路徑：
  - `engine/src/shell/ai/{provider,tasks,settings,index}.ts`
  - `engine/src/shell/ai/connection.ts`（新）
  - `engine/src/shell/game.ts`：只改 `GameOptions` 與建構函式。
  - `engine/src/index.ts`
  - 測試：`engine/tests/shell/M7-ai-core.test.ts`（新）、`ui/tests/pending/M7-ai-providers.test.ts`（新，第 8 項）。
  - `dev/invariants.md`、`dev/adr/0024`（文末補記）。
- 不可以做的事：
  - 不改 `engine/src/core/**`、`engine/src/features/**`、`ui/src/**`、`docs/`。
  - 引擎不 import 任何套件，分層檢查照舊。
  - 不 commit。
- 不變式：待甲二重編後分配。

## 要做的

1. **錯誤的新分類**（AI_TASKS 第 8 節）。`provider.ts` 的 `AiErrorKind` 加四種：

   | 分類 | HTTP | 意思 |
   |---|---|---|
   | `auth` | 401、402、403 | 金鑰錯、沒權限、帳單有問題 |
   | `bad_request` | 400、404、413、422 | 模型名稱錯、參數不收、請求太大 |
   | `rate_limit` | 429 | 太多請求，或用量上限 |
   | `overloaded` | 500、502、503、504、529 | 服務暫時不行 |

   - `tasks.ts` 的 `RETRYABLE` 加 `rate_limit`、`overloaded`：它們和 `network`、`timeout` 一樣會自動重試，也會直接換成備用模型（第 2 項）。
   - `AiError` 加 `retryAfterMs?: number`：服務商回了 `retry-after` 時由介面填。`runTask` 重試 `rate_limit` 前至少等這麼久（上限 60 秒；超過就不等，直接算這一次失敗）。等待用注入的計時，測試不真的睡。
   - `auth`、`bad_request` 不重試，也不換備用。這一步標成失敗，`error.message` 是給玩家看的完整句子：
     - `auth`：「這個來源的金鑰不對，或沒有這個模型的權限。請到設定的 AI 來源檢查。」
     - `bad_request`：「服務商不接受這個請求：<服務商的訊息>」
   - 這兩種的處理方式是暫定的（PROMPTS 2.13 只寫了逾時與網路錯誤）。回報時列進「設計書要跟著改的」。
   - `refusal` 照舊：不重試、不換備用。
   - 匯出 `aiErrorText(kind): string`，給任務鏈列顯示一個分類的簡短名稱（例：`rate_limit` →「太多請求」）。
   - 在 `ui/src` 搜尋對 `AiErrorKind` 逐一分支的 `switch`。這一張不改介面，只把找到的位置列進回報，交給 M7-ai-providers 去改。
   - 和 ElondiaRPG 不同：它不分 HTTP 狀態、SDK 用預設的重試，錯誤一律丟給畫面。我們要分類，因為重試與備用模型由 `runTask` 管。

2. **備用模型**（PROMPTS 2.13）。
   - `ProviderHub` 加 `resolveFallback(settings, task, o: { adult?: boolean }): Provider | null`。下面幾種情況回 `null`：
     - 走成人路由（`adult`）：一律沒有備用。
     - `settings.fb[task]` 沒設。
     - 指到的來源沒有金鑰，或沒有那一家的服務商。
     - 指到的來源和主要的來源是同一個名字。
   - `runTask` 的規則（**暫定**，寫成註解）：
     1. 有設備用時，自動重試的最後一次一定改用備用（`maxAttempts > 1` 時才有「最後一次重試」）。
     2. 遇到連線類的錯誤（`timeout`、`network`、`rate_limit`、`overloaded`）之後，剩下的每一次都改用備用。
     3. 如果連線類的錯誤發生在最後一次，而且這個任務還沒用過備用，就多給一次用備用的機會。只多這一次。所以重試 0 次的任務，網路錯誤之後也會用備用試一次。
     4. 被拒絕、`auth`、`bad_request`：不換。
   - `AttemptLog` 加 `fallback?: true`。每一次都要記實際用了哪個來源（`model`）；`TaskOutcome.model` 記最後成功那一次的模型。
   - `AiEvent` 的 `done` 加兩個欄位：
     - `model?: string`：實際回答的模型。Anthropic 伺服器端的拒絕備援（Q15）換了模型時，它和來源寫的模型不同。`runTask` 把它記進 `AttemptLog.served`，任務鏈列與用量統計讀這一欄。
     - `refusal?: { category?: string }`：被拒絕時服務商給的類別（Anthropic 的 `stop_details.category`、Gemini 的 `blockReason`）。`runTask` 記進 `AttemptLog`，任務鏈列顯示「被拒絕（<類別>）」。
   - 探針發一條 `shell/ai/tasks` 的 `task.fallback_model { task, from, to, reason }`。
   - `softFail` 的行為不變。

3. **每個任務的參數**（PROMPTS 2.13「溫度等參數」）。
   - 新型別：

     ```ts
     TaskParams {
       effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
       temperature?: number   // 0～2
       maxTokens?: number     // 1～128000 的整數
     }
     ```
   - `AiSettings` 加 `params: Record<string, TaskParams>`。鍵是任務的 id；鍵 `*` 是沒有另外設定的任務用的。
   - `sanitizeAiSettings` 丟掉不合法的值。
   - `AiRequest` 加 `params?: TaskParams`。`runTask` 照「任務自己的 → `*` → 沒有」的順序帶進去。
   - 哪些參數用得上，由服務商自己決定。例如現在的 Claude 模型不收 `temperature`，見 M7-ai-providers。
   - **和來源的預設怎麼疊**：ElondiaRPG 把「思考的深度」放在來源上（每個來源一個）。我們兩邊都有：任務的 `params.effort` 優先，沒有時用來源 `options` 裡的預設（第 5 項），都沒有就不送。這條順序寫進 `provider.ts` 的註解，由服務商照做。
   - 設定怎麼存照現在 `AiSettings` 的存法，不進存檔。

4. **快取斷點的欄位**（PROMPTS 3.1 的①②③）。
   - `AiRequest` 加 `systemParts?: Array<{ text: string; cache?: boolean }>`。
   - 有給 `systemParts` 時，`system` 一定要等於它們接起來的全文。不支援斷點的服務商與探針讀 `system`。
   - 匯出 `joinSystem(parts)`：照順序接起來，最多留 3 個 `cache: true`（PROMPTS 3.1；Anthropic 的上限是 4），超過的拿掉 `cache`。
   - 這一張只加欄位。現在的任務照舊只給 `system`；從 M7-core-prompts 起才開始填 `systemParts`。
   - 和 ElondiaRPG 不同：它把整段 system 當成一塊、只標一個斷點，相容 OpenAI 的服務另有一個 `cacheMark` 開關。我們照 PROMPTS 3.1 分三段；相容服務要不要標由來源的 `options.cacheMark` 決定（M7-ai-providers）。

5. **服務商由外面注入；來源的各家設定**。
   - `GameOptions` 加 `providers?: Partial<Record<ProviderId, ProviderFactory>>`。建構時寫進 `hub.factories`。
   - `Game` 加 `setSources(sources: Record<string, ProviderSource>)`：設定頁改了來源以後，不必重開局；要清掉 hub 的快取。
   - `ProviderHub.resolve` 的條件改成：「有金鑰，**或**是 `openai_compatible` 而且寫了 `baseUrl`」。本機跑的服務（Ollama、LM Studio）常常不要金鑰。
   - `ProviderSource` 加：
     - `serverFallback?: boolean`（只對 Anthropic 有意義，Q15）。預設值照 Q15（暫照建議：開）。
     - `options?: Record<string, unknown>`：**各家自己的設定，引擎不解讀**，原樣交給服務商。M7-ai-providers 定義裡面放什麼（思考的深度、顯示思考、思考參數的格式、額外的請求欄位、快取標記、Vertex 的區域）。照 ElondiaRPG 的 `ProviderConfig` 的那幾欄。
   - `Provider` 加一個選填的方法 `listModels?(o: { signal?: AbortSignal }): Promise<string[]>`：設定頁的「列出模型」按鈕用。沒有就不顯示按鈕。
   - `settings.ts` 匯出：
     - `PROVIDER_IDS`：五家（`anthropic`、`openai`、`openai_compatible`、`gemini`、`vertex`）。`fake` 不在設定頁出現。
     - `MAX_SOURCES = 8`（PROMPTS 2.13）。
     - `sanitizeSources(raw): Record<string, ProviderSource>`：
       - 名字不能是空的、不能重複、最多 8 個；`provider` 要是合法的值；`baseUrl` 只收 http 或 https；`maxTokens` 是 1～128000 的整數。
       - `options` 要是普通物件，`JSON.stringify` 之後不超過 8 KB；超過或不是物件就丟掉整個 `options`。
       - 不檢查 `options` 裡面的鍵（那是服務商的事）。
   - 金鑰的規矩照舊：`ProviderSource` 不進存檔、不進探針。Vertex 的服務帳戶 JSON 也是金鑰，放在 `apiKey`，不放 `options`（寫進 `provider.ts` 的註解）。

6. **連線測試的引擎那一半**（PROMPTS 2.13、5.11 的 `connection_test`）。新檔 `shell/ai/connection.ts`：
   - 簽名：`connectionTest(provider: Provider, o: { signal?: AbortSignal; now(): number }): Promise<ConnectionReport>`。
   - 測三項：
     1. 一般的文字：要它回一個字。`params.maxTokens` 給 256（ElondiaRPG 的連線測試也是 256；太小的值在會思考的模型上會被截斷）。
     2. 結構化輸出：給一個極小的 schema。
     3. 工具調用：給一個假的工具，看它回不回 `tool_call`。
   - 每一項的結果是 `{ ok: boolean; ms: number; skipped?: true; error?: { kind; message } }`。
   - `provider.supports.structured` 或 `supports.tools` 是 `false` 的那一項，標 `skipped`，不算失敗。
   - 報告另外帶 `model?`：第 1 項的 `done.model`（伺服器實際用的模型）。
   - 不經過 `runTask`：不記進任務鏈，也不算進用量。

7. **用量的欄位**：`TokenUsage` 的 `cacheRead`、`cacheWrite` 照舊分開記，不併進 `input`（ElondiaRPG 是併進去的）。PROMPTS 2.11 的用量統計要分開顯示。這一項只確認現在的欄位，不改。

8. **給 M7-ai-providers 的 pending 測試** `ui/tests/pending/M7-ai-providers.test.ts`。
   - 照 M7-ai-providers 的驗收條件寫。
   - 從 `../../src/ai/providers` import。這個檔現在還不存在，所以測試照預期是紅的。
   - 用介接的 `fetch` 選項注入假的回應：SSE 的文字、錯誤的狀態碼。
   - 不 import 任何 SDK 的型別。
   - Gemini 與 Vertex 不寫 pending 測試：M7-ai-providers-g 由做的人照它的驗收自己寫（M6 的慣例）。

## 驗收條件（`engine/tests/shell/M7-ai-core.test.ts`，用假服務商）

- **分類**：假服務商丟出每一種新分類，重試的次數、換不換備用，都照第 1 項；`rate_limit` 帶 `retryAfterMs` 時，下一次在那之後才送（看注入的計時）；超過 60 秒時不等。
- **備用模型**：
  - 重試 1 次的任務：第二次用備用（看 `attempts[1].model`、`fallback`）。
  - 重試 0 次的任務：第一次網路錯誤之後，多一次用備用；備用也失敗時，照 `onExhausted` 處理。
  - 被拒絕：不換；`done.refusal.category` 記進 `AttemptLog`。
  - `done.model` 和來源的模型不同時，記進 `served`。
  - 成人路由：`fb` 有設也不換。
  - `fb` 指到沒有金鑰的來源：照舊用主要的來源重試。
- **參數**：照「任務自己的 → `*` → 沒有」的順序；`sanitize` 會丟掉不合法的值。
- **`joinSystem`**：照順序接起來；超過 3 個斷點時只留前 3 個。
- **注入**：
  - `new Game({ providers: { anthropic: f }, sources })` 會用到 `f`。
  - `setSources` 之後改用新的來源。
  - 沒有金鑰時照舊用假的服務商（現在的行為不變）。
  - `openai_compatible` 有 `baseUrl`、沒有金鑰：會用真的。
  - `options` 原樣交到工廠手上；超過 8 KB 的 `options` 被 `sanitizeSources` 丟掉，其餘欄位留著。
  - `PROVIDER_IDS` 有五家，沒有 `fake`。
- **連線測試**：三項各自的成功、失敗、不支援；報告帶 `model`。
- 既有的 AI 測試（`tests/shell/**`、`tests/core/ai-m5.test.ts`、`tests/core/chain.test.ts`、`tests/core/settings.test.ts`）全部通過；`npx tsc --noEmit` 0 錯。

## 完成時回報

- 改了哪些檔、測試的結果。
- `ui/src` 裡對 `AiErrorKind` 逐一分支的位置。
- 備用模型的三條規則，有沒有和 PROMPTS 2.13 的字面不一致的地方。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。
