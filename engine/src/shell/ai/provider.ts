// L7 外殼：AI 服務商的介面（AI_TASKS 第 8 節）。真的服務商（Anthropic、OpenAI、相容 OpenAI 的服務、Gemini、Vertex）
// 與假的服務商實作同一個介面。真的服務商寫在介面（ui/src/ai/providers/，用各家官方的 SDK；dev/adr/0024 D6），
// 由 GameOptions.providers 注入 ProviderHub.factories；引擎只有介面、錯誤分類、備用模型的規則、連線測試的流程與來源的消毒（M7-ai-core）。
// 引擎不碰瀏覽器 API：金鑰、來源的設定由外面（ui 的 store）讀好傳進來。

export type ProviderId = 'anthropic' | 'openai' | 'openai_compatible' | 'gemini' | 'vertex' | 'fake'

/**
 * 一個模型來源（設定頁裡的「主力」「便宜的小模型」「成人路由」各是一個；最多 MAX_SOURCES 個，sanitizeSources 消毒）。
 *
 * 金鑰的規矩：ProviderSource 不進存檔、不進探針、不進匯出（世界包、提示詞組、生圖佇列的快照）。**Vertex 的服務帳戶 JSON 也是金鑰**，放在 apiKey，不放 options。
 */
export interface ProviderSource {
  /** 來源的名字，設定裡每個任務指到它 */
  name: string
  provider: ProviderId
  model: string
  apiKey?: string
  baseUrl?: string
  maxTokens?: number
  /**
   * Anthropic 伺服器端的拒絕備援（Q15；dev/adr/0024 D6）：只對 Anthropic、而且只對能力表上有這個功能的模型有意義。
   * 預設開：沒寫當作開（serverFallbackOf）；玩家可以每個來源關掉。它不離開 Anthropic；我們自己的備用模型照 PROMPTS 2.13「被拒絕不換」。
   */
  serverFallback?: boolean
  /**
   * 各家自己的設定，**引擎不解讀**，原樣交給服務商（ProviderFactory 拿到的 source.options）。內容由介面的服務商定（M7-ai-providers）：
   * 思考的深度（reasoning）、顯示思考（showThinking）、相容服務的思考參數寫法（reasoningFormat）、額外的請求欄位（extraBody）、
   * 快取標記（cacheMark）、Vertex 的區域（region）。普通物件、JSON 不超過 8 KB（sanitizeSources）。
   *
   * **思考深度怎麼疊**：任務的 params.effort（AiRequest.params）優先，沒有時用這裡的來源預設（options.reasoning），都沒有就不送。由服務商照做。
   */
  options?: Record<string, unknown>
}

/** 思考的深度（Anthropic 的 output_config.effort；OpenAI 的 reasoning_effort 由服務商對過去）。 */
export const TASK_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type TaskEffort = (typeof TASK_EFFORTS)[number]

/**
 * 每個任務的參數（PROMPTS 2.13「每個任務的模型」；M7-ai-core 第 3 項）。AiSettings.params 的值；runTask 照「任務自己的 → * → 沒有」逐欄帶進 AiRequest.params。
 * 哪些參數用得上由服務商自己決定：例如現在的 Claude 模型不收 temperature（送了會 400），Anthropic 的服務商就不送。
 */
export interface TaskParams {
  effort?: TaskEffort
  /** 0～2 */
  temperature?: number
  /** 1～128000 的整數 */
  maxTokens?: number
  /** 0～1（M7-st-chat：匯入的酒館預設的 top_p；也可以在設定裡寫） */
  topP?: number
  /** 1 以上的整數（top_k；0 是不設，不收） */
  topK?: number
  /** −2～2（frequency_penalty） */
  frequencyPenalty?: number
  /** −2～2（presence_penalty） */
  presencePenalty?: number
}

export interface TokenUsage {
  input: number
  output: number
  cacheRead?: number
  cacheWrite?: number
}

/** user 訊息的一段（M7-context-core；PROMPTS 3.1 節「場景斷點」）：cache 是 true 的那一段之後是一個快取斷點。 */
export interface MessagePart {
  text: string
  cache?: boolean
}

/** 多輪訊息。blocks 原樣保留服務商的區塊（Anthropic 的思考區塊在多輪之間要帶回去）。 */
export interface AiMessage {
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  blocks?: unknown[]
  /**
   * 分段（M7-context-core）：本次要求那一則 user 有場景層時才有，是場景層的每一塊（一筆一塊；黏著的任務在最後一塊標 cache）加上其餘的段落接成的一段。
   * 有 parts 時 content === parts.map((p) => p.text).join(USER_PART_SEPARATOR)。支援斷點的服務商照它分塊標 cache_control；不支援的讀 content
   */
  parts?: MessagePart[]
}

/** 一份請求每一層的字數（M7-context-core；AI 工坊的預覽與用量統計）。照請求的順序；字數用 Array.from().length，空的那一層不列。 */
export const PROMPT_LAYERS = ['system', 'adult', 'tail', 'scene', 'request'] as const
export type PromptLayerId = (typeof PROMPT_LAYERS)[number]
export interface PromptLayer {
  /** system：一般的 system（含匯入的開頭）；adult：成人的 system；tail：輸出格式與 H5；scene：場景層；request：其餘（匯入的對話紀錄、本次要求的其餘部分） */
  layer: PromptLayerId
  chars: number
  /** 這一層的最後是快取斷點 */
  cache: boolean
}

export interface ToolDef {
  name: string
  description: string
  /** JSON Schema */
  parameters: Record<string, unknown>
}

/** system 的一段（PROMPTS 3.1 的快取斷點①②③）：cache 是 true 的那一段之後是一個快取斷點。 */
export interface SystemPart {
  text: string
  cache?: boolean
}

export interface AiRequest {
  /** 任務的 id（judge、narrate、reward……） */
  task: string
  /** 固定前段：規則、工具定義、常駐的世界書。放在前面讓快取命中。有 systemParts 時一定等於 joinSystem(systemParts).system */
  system: string
  /**
   * 固定前段分段（PROMPTS 3.1 的快取斷點①②；M7-ai-core 第 4 項）：照順序接起來就是 system（joinSystem）。最多 MAX_SYSTEM_BREAKPOINTS（2）段標 cache。
   * 支援斷點的服務商（Anthropic、相容服務的 cacheMark）照它分塊標 cache_control；不支援的服務商與探針讀 system。
   * 現在的任務照舊只給 system；從 M7-core-prompts 起才開始填
   */
  systemParts?: SystemPart[]
  /**
   * 這個任務的參數（AiSettings.params 照「任務自己的 → 匯入的酒館預設的取樣（只有寫正文）→ * → 沒有」逐欄合起來的；沒有任何一欄就不給）。
   * 哪些用得上由服務商決定：用不上的不送（例：現在的 Claude 模型不收 temperature、topP、topK）
   */
  params?: TaskParams
  messages: AiMessage[]
  /**
   * 結構化輸出的格式；服務商不支援時改成「只回 JSON」的提示加程式解析，用同一套驗證。
   * 格式照 outputSchemaProblems 的規定（0an：每一層 object 寫 additionalProperties: false……）；介面的服務商帶著它被 400 拒時，當場改「只回 JSON」重送一次（PROMPTS 2.13）
   */
  schema?: { name: string; schema: Record<string, unknown> }
  /** 只在 Agent 模式有 */
  tools?: ToolDef[]
  /** 走成人路由 */
  adult?: boolean
  /** layers：每一層的字數（M7-context-core；composePrompt 算、每一次嘗試照這一次的 messages 重算） */
  meta: { chain?: string; step?: string; attempt: number; layers?: PromptLayer[] }
}

/** 串流是事件流：文字、思考、工具呼叫、工具結果、結束。 */
export type AiEvent =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; id: string; result: unknown }
  /**
   * 連線還活著、但這一刻沒有字可以送（待修 #32；dev/adr/0087 第七節）：服務商收到 message_start、ping、區塊的開始或結束時送。
   * phase 是 thinking：模型開始了一段不串流內容的思考（Anthropic 的思考 display: omitted），runTask 改用思考的閒置上限（THINKING_IDLE_MS），
   * 直到 phase 是 answer 的 alive 或任何有內容的事件；沒有 phase 的（ping）不改上限。只重設計時，沒有內容
   */
  | { type: 'alive'; phase?: 'thinking' | 'answer' }
  | {
    type: 'done'
    stop: 'end' | 'refusal' | 'max_tokens'
    usage?: TokenUsage
    /**
     * 實際回答的模型（M7-ai-core 第 2 項）：服務商回應裡的模型名稱。Anthropic 伺服器端的拒絕備援（Q15）換了模型時，它和來源寫的模型不同。
     * runTask 記進 AttemptLog.served；任務鏈列與用量統計讀那一欄
     */
    model?: string
    /** 被拒絕時服務商給的類別（Anthropic 的 stop_details.category、Gemini 的 blockReason）；runTask 記進 AttemptLog.refusal，任務鏈列顯示「被拒絕（<類別>）」 */
    refusal?: { category?: string }
  }

/**
 * 錯誤的分類；自動重試看這個決定要不要重試（AI_TASKS 第 8 節；M7-ai-core 第 1 項）。真的服務商**照 SDK 的錯誤類別與 HTTP 狀態碼**分類，不比對訊息的文字：
 *
 * | 分類 | HTTP | 意思 | runTask |
 * |---|---|---|---|
 * | timeout | — | 閒置超過 3 分鐘 | 重試、換備用 |
 * | network | 沒有狀態碼 | 連不到、串流中斷、瀏覽器擋掉 | 重試、換備用 |
 * | rate_limit | 429 | 太多請求、用量上限（retryAfterMs：服務商的 retry-after） | 重試（先等 retryAfterMs，上限 60 秒）、換備用 |
 * | overloaded | 500、502、503、504、529 | 服務暫時不行 | 重試、換備用 |
 * | format、validation | — | 回應讀不出來、驗證不過 | 重試（帶 previous_error） |
 * | auth | 401、402、403 | 金鑰錯、沒權限、帳單有問題 | 不重試、不換備用（**暫定**） |
 * | bad_request | 400、404、413、422 | 模型名稱錯、參數不收、請求太大 | 不重試、不換備用（**暫定**） |
 * | refusal | — | 被服務商拒絕（done 的 stop: 'refusal'） | 不重試、不換備用 |
 * | cancel | — | 取消（AbortSignal） | 不重試 |
 */
export const AI_ERROR_KINDS = ['timeout', 'network', 'format', 'validation', 'refusal', 'cancel', 'auth', 'bad_request', 'rate_limit', 'overloaded'] as const
export type AiErrorKind = (typeof AI_ERROR_KINDS)[number]

/** 每一種錯誤的簡短名稱（任務鏈列顯示一個分類用；aiErrorText）。 */
const AI_ERROR_TEXT: Record<AiErrorKind, string> = {
  timeout: '逾時', network: '連線錯誤', format: '格式不對', validation: '驗證不過', refusal: '被拒絕', cancel: '取消',
  auth: '金鑰或權限', bad_request: '請求不被接受', rate_limit: '太多請求', overloaded: '服務忙碌',
}
/**
 * 任務失敗時給玩家看的原因（0lf-C）：格式不對、驗證不過的是 AI 寫的東西沒過檢查，原本的每一條照給；
 * 其他是連線類的失敗，服務商的原訊息（英文的技術訊息、網域）不給玩家，換成一句中文（原訊息還在任務紀錄與探針裡）。
 */
export function aiFailReasons(err: { kind: AiErrorKind; message: string; details: string[] }): string[] {
  switch (err.kind) {
    case 'format':
    case 'validation': return err.details.length > 0 ? err.details : [err.message]
    case 'network': return ['連不上 AI（網路或服務中斷）']
    case 'timeout': return [/[\u4e00-\u9fff]/.test(err.message) ? err.message : 'AI 太久沒有回應（逾時）'] // 引擎自己寫的逾時訊息是中文（閒置超過 N 秒）
    case 'rate_limit': return ['AI 服務的請求太多，稍後再試']
    case 'overloaded': return ['AI 服務現在忙碌，稍後再試']
    case 'refusal': return ['AI 拒絕了這個請求']
    case 'cancel': return ['已取消']
    case 'bad_request': return ['AI 服務不接受這個請求（模型名稱或參數有誤）']
    case 'auth': return [err.message]
    default: return [err.message]
  }
}

/** 一種錯誤的簡短名稱（任務鏈列；例：rate_limit →「太多請求」）。不認得的分類原樣回傳。 */
export function aiErrorText(kind: AiErrorKind | string): string {
  return (AI_ERROR_TEXT as Record<string, string>)[kind] ?? String(kind)
}

export class AiError extends Error {
  /**
   * 服務商回了 retry-after 時由介面的服務商填（毫秒，0 以上的有限數字；其他值當沒有）。runTask 重試 rate_limit 前至少等這麼久；超過 60 秒（RETRY_AFTER_MAX_MS）就不等，
   * 這一個來源不再重試（換備用的照換）。
   */
  readonly retryAfterMs?: number
  /**
   * 串流收完了卻沒有任何結束的記號（S6-10）：分不出是服務不給記號、還是半路斷掉。runTask 照常重試；最後還是這樣，收到的字照用並標記「可能沒寫完」。
   * 連線直接斷掉（讀取丟錯）的不算。
   */
  readonly cut?: true
  /** cut 的那一次收到的正文（外殼收串流時填） */
  partial?: string

  constructor(public readonly kind: AiErrorKind, message: string, public readonly details: string[] = [], o: { retryAfterMs?: number; cut?: boolean } = {}) {
    super(message)
    this.name = 'AiError'
    if (typeof o.retryAfterMs === 'number' && Number.isFinite(o.retryAfterMs) && o.retryAfterMs >= 0) this.retryAfterMs = o.retryAfterMs
    if (o.cut) this.cut = true
  }
}

export interface Provider {
  source: ProviderSource
  /**
   * 能力。prefill：收「最後一則是 assistant」的預填（M7-st-chat；沒寫是不收：匯入的預填改成本次要求最後一段指示）。
   * 現在的 Claude 模型不收；部分相容 OpenAI 的服務收，由那一家的服務商照能力表設（M7-ai-providers）
   */
  supports: { structured: boolean; tools: boolean; prefill?: boolean }
  /**
   * 送出一次請求。逾時、取消、網路錯誤與服務商的錯誤用 AiError 丟出（分類見 AiErrorKind 的表）；被拒絕是 done 事件的 stop: 'refusal'，不丟例外。
   * 服務商自己不重試（SDK 的 maxRetries: 0）：重試與備用模型由 runTask 管。
   */
  request(req: AiRequest, signal: AbortSignal): AsyncIterable<AiEvent>
  /** 列出這個來源能用的模型 id（設定頁的「列出模型」按鈕）。沒有這個方法就不顯示按鈕 */
  listModels?(o: { signal?: AbortSignal }): Promise<string[]>
}

export type ProviderFactory = (source: ProviderSource) => Provider

/** 伺服器端的拒絕備援開不開（ProviderSource.serverFallback；Q15 暫照建議：沒寫是開）。 */
export const serverFallbackOf = (source: Pick<ProviderSource, 'serverFallback'>): boolean => source.serverFallback !== false

/** system 最多幾個快取斷點（PROMPTS 3.1 的①②；M7-context-core）。 */
export const MAX_SYSTEM_BREAKPOINTS = 2
/** 整份請求最多幾個快取斷點（Anthropic 的上限是 4）：①、②、場景斷點，③ 留給 Agent 模式（PROMPTS 3.1 節；dev/adr/0036）。 */
export const MAX_CACHE_BREAKPOINTS = 4
/** joinSystem 接段落用的字（段落之間空一行）。 */
export const SYSTEM_PART_SEPARATOR = '\n\n'
/** user 訊息的分段接起來用的字（段落之間空一行；M7-context-core）。 */
export const USER_PART_SEPARATOR = '\n\n'

/**
 * 把 system 的分段接起來（PROMPTS 3.1；M7-ai-core 第 4 項）：照順序、段落之間接 SYSTEM_PART_SEPARATOR；空的段落拿掉。
 * 標 cache 的最多留前 MAX_SYSTEM_BREAKPOINTS 個，之後的拿掉 cache。回傳接好的全文與清過的分段（AiRequest 的 system 與 systemParts 就填這兩個）。
 */
export function joinSystem(parts: readonly SystemPart[]): { system: string; systemParts: SystemPart[] } {
  let marks = 0
  const out: SystemPart[] = []
  for (const p of parts) {
    if (!p || typeof p.text !== 'string' || p.text === '') continue
    const cache = p.cache === true && marks < MAX_SYSTEM_BREAKPOINTS
    if (cache) marks++
    out.push(cache ? { text: p.text, cache: true } : { text: p.text })
  }
  return { system: out.map((p) => p.text).join(SYSTEM_PART_SEPARATOR), systemParts: out }
}

/** 同時跑的請求數上限（AI_TASKS 2.2、第 8 節）。 */
export const MAX_CONCURRENT_REQUESTS = 3

/** 排隊：同時最多 max 個在跑，超過的等前面的結束。排著的取消得掉（signal）：馬上丟 cancel、讓出位置，請求沒有送出。 */
export class Limiter {
  private running = 0
  private queue: Array<() => void> = []
  /** 觀察用：到目前為止同時跑過最多幾個 */
  peak = 0

  constructor(public readonly max = MAX_CONCURRENT_REQUESTS) {}

  get active(): number {
    return this.running
  }

  get waiting(): number {
    return this.queue.length
  }

  async run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    // 排隊的輪到時名額直接交過來（不先減再加：空隙裡新來的會插進去，同時跑的超過上限）
    if (this.running >= this.max) await this.turn(signal)
    else this.running++
    this.peak = Math.max(this.peak, this.running)
    try {
      return await fn()
    } finally {
      const next = this.queue.shift()
      if (next) next()
      else this.running--
    }
  }

  private turn(signal?: AbortSignal): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (signal?.aborted) return reject(new AiError('cancel', '取消'))
      const go = (): void => { signal?.removeEventListener('abort', stop); resolve() }
      const stop = (): void => {
        const at = this.queue.indexOf(go)
        if (at >= 0) this.queue.splice(at, 1)
        reject(new AiError('cancel', '取消'))
      }
      this.queue.push(go)
      signal?.addEventListener('abort', stop, { once: true })
    })
  }
}
