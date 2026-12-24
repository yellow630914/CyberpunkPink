// Gemini 的服務商（官方 SDK @google/genai）。Vertex 的快速模式（API 金鑰）也走這個 SDK，服務帳戶走 vertex.ts 的 fetch；
// 兩邊的請求內容與串流的解讀共用這個檔（buildGeminiBody、geminiEvents）。照引擎的 Provider 介面；SDK 在 request() 第一次用到時才 await import。
// 重試由引擎的 runTask 管，所以 SDK 不重試（retryOptions.attempts: 1）。被拒絕不丟例外：回 done(refusal)。
// 最高準則：提示詞原樣送，安全設定設成最寬，不加詞表、不審核玩家的輸入。

import type { AiEvent, AiMessage, AiRequest, Provider, ProviderFactory, ProviderSource, TaskEffort } from '@engine/src'
import { AiError } from '@engine/src'
import type { GoogleGenAI } from '@google/genai'
import { pageProtocolNow } from './connectionHint'
import { CUT_STREAM, DEFAULT_MAX_TOKENS, jsonOnlyHint, once, reasoningOf, showThinkingOf, sourceKey, streamOf, withSchemaFallback } from './common'
import type { ProviderDeps, ReasoningLevel, UnstructuredSet } from './common'
import { classifyError, loadSdk, replyError } from './errors'

type Rec = Record<string, unknown>

/** 安全設定：最寬（BLOCK_NONE：舊模型也收；2.0 以後的模型另有 OFF）。Vertex 不送 CIVIC_INTEGRITY。 */
const SAFETY_CATEGORIES = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT'] as const
export const safetySettings = (provider: 'gemini' | 'vertex'): Array<{ category: string; threshold: 'BLOCK_NONE' }> =>
  [...SAFETY_CATEGORIES, ...(provider === 'gemini' ? ['HARM_CATEGORY_CIVIC_INTEGRITY'] : [])].map((category) => ({ category, threshold: 'BLOCK_NONE' as const }))

const BUDGET: Record<Exclude<ReasoningLevel, 'off'>, number> = { low: 1024, medium: 8192, high: 24576, xhigh: 24576, max: 24576 }

/** 思考設定：Gemini 3 用 thinkingLevel，其餘用 thinkingBudget；includeThoughts 要回傳思考的摘要。 */
export function geminiThinking(source: ProviderSource, effort: TaskEffort | undefined): Rec | undefined {
  const level = reasoningOf(source, effort)
  const show = showThinkingOf(source)
  const out: Rec = {}
  if (show && level !== 'off') out.includeThoughts = true
  if (level) {
    const m = source.model.toLowerCase()
    if (/gemini-3/.test(m)) out.thinkingLevel = level === 'off' ? (/flash/.test(m) ? 'MINIMAL' : 'LOW') : level === 'low' ? 'LOW' : level === 'medium' ? 'MEDIUM' : 'HIGH'
    else out.thinkingBudget = level === 'off' ? (/pro/.test(m) ? 128 : 0) : BUDGET[level]
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function toContents(messages: AiMessage[]): Rec[] {
  const out: Rec[] = []
  for (const m of messages) {
    if (m.role === 'tool') {
      let result: unknown = m.content
      try { result = JSON.parse(m.content) } catch { /* 純文字 */ }
      out.push({ role: 'user', parts: [{ functionResponse: { name: m.toolCallId ?? '', response: result && typeof result === 'object' && !Array.isArray(result) ? result : { result } } }] })
    } else if (m.content !== '') out.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })
  }
  if (out.length === 0 || out.at(-1)!.role !== 'user') out.push({ role: 'user', parts: [{ text: '請繼續。' }] })
  return out
}

/** 請求的內容（純函式，沒有 SDK）。config 是 SDK 的 config 與 REST 的 generationConfig 共同的欄位。 */
export function buildGeminiBody(source: ProviderSource, req: AiRequest, o: { structured: boolean }): { contents: Rec[]; system: string; config: Rec; tools?: Rec[]; safety: ReturnType<typeof safetySettings> } {
  const provider = source.provider === 'vertex' ? 'vertex' : 'gemini'
  const system = [req.system, req.schema && !o.structured ? jsonOnlyHint(req.schema) : ''].filter((x) => x !== '').join('\n\n')
  const config: Rec = { maxOutputTokens: req.params?.maxTokens ?? source.maxTokens ?? DEFAULT_MAX_TOKENS }
  if (req.params?.temperature !== undefined) config.temperature = req.params.temperature
  if (req.params?.topP !== undefined) config.topP = req.params.topP
  if (req.params?.topK !== undefined) config.topK = req.params.topK
  const thinking = geminiThinking(source, req.params?.effort)
  if (thinking) config.thinkingConfig = thinking
  if (req.schema && o.structured) { config.responseMimeType = 'application/json'; config.responseJsonSchema = req.schema.schema }
  const tools = req.tools && req.tools.length > 0 ? [{ functionDeclarations: req.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }] : undefined
  return { contents: toContents(req.messages), system, config, ...(tools ? { tools } : {}), safety: safetySettings(provider) }
}

// ---- 串流的解讀（SDK 的回應與 REST 的 JSON 形狀相同） ----

export interface GeminiChunk {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean; functionCall?: { id?: string; name?: string; args?: unknown } }> }; finishReason?: string }>
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number }
  promptFeedback?: { blockReason?: string }
  modelVersion?: string
  /** 有的轉接服務用 200 回錯誤（S6-8；SDK 會把這一欄濾掉，自己送的 Vertex 看得到） */
  error?: unknown
}

const REFUSAL_FINISH = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT'])
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** streaming：是串流的回應（沒有結束的原因就是沒收到結束記號；S6-10）。一次拿整段的不給。 */
export async function* geminiEvents(chunks: AsyncIterable<GeminiChunk>, source: ProviderSource, streaming = false): AsyncGenerator<AiEvent> {
  let seen = false
  let answered = false
  let finish: string | undefined
  let block: string | undefined
  let model: string | undefined
  let usage: GeminiChunk['usageMetadata']
  for await (const chunk of chunks) {
    seen = true
    const wrong = replyError(chunk, { baseUrl: source.baseUrl, pageProtocol: pageProtocolNow(), secret: source.apiKey })
    if (wrong) throw wrong
    if (chunk.modelVersion) model = chunk.modelVersion
    if (chunk.usageMetadata) usage = chunk.usageMetadata // 每一段都帶累計的用量，取最後一段
    if (chunk.promptFeedback?.blockReason) block = chunk.promptFeedback.blockReason
    const cand = chunk.candidates?.[0]
    if (cand) answered = true
    for (const part of cand?.content?.parts ?? []) {
      if (part.functionCall?.name) yield { type: 'tool_call', id: part.functionCall.id ?? part.functionCall.name, name: part.functionCall.name, args: part.functionCall.args ?? {} }
      else if (part.text) yield part.thought ? { type: 'thinking', text: part.text } : { type: 'text', text: part.text }
    }
    if (cand?.finishReason) finish = cand.finishReason
  }
  if (!seen) throw new AiError('network', '串流中斷：沒有收到任何內容。')
  // 一次拿整段卻什麼都沒有：不當成寫完的空白正文（S6-8）
  if (!streaming && !answered && !block) throw new AiError('network', '回應不完整：沒有任何內容。')
  if (streaming && !finish && !block) throw new AiError('network', CUT_STREAM, [], { cut: true })
  const cached = num(usage?.cachedContentTokenCount)
  const tokens = { input: Math.max(0, num(usage?.promptTokenCount) - cached), output: num(usage?.candidatesTokenCount) + num(usage?.thoughtsTokenCount), cacheRead: cached, cacheWrite: 0 }
  const served = model ?? source.model
  if (block) yield { type: 'done', stop: 'refusal', usage: tokens, model: served, refusal: { category: block } }
  else if (finish && REFUSAL_FINISH.has(finish)) yield { type: 'done', stop: 'refusal', usage: tokens, model: served, refusal: { category: finish } }
  else yield { type: 'done', stop: finish === 'MAX_TOKENS' ? 'max_tokens' : 'end', usage: tokens, model: served }
}

// ---- 錯誤 ----

/** 讀 Google 錯誤本文裡的結構化欄位（error.details 的 reason、RetryInfo.retryDelay）。不比對 message 的文字。 */
function googleDetails(e: unknown): Rec[] {
  const r = e as Rec | null
  let body: unknown = r && typeof r === 'object' ? r.error : undefined
  if (!body && e instanceof Error) { try { body = JSON.parse(e.message) } catch { /* 不是 JSON */ } }
  const inner = body && typeof body === 'object' ? ((body as Rec).error ?? body) : undefined
  const d = inner && typeof inner === 'object' ? (inner as Rec).details : undefined
  return Array.isArray(d) ? (d.filter((x) => x && typeof x === 'object') as Rec[]) : []
}

/** 分類 Gemini／Vertex 丟出的錯誤。HTTP 狀態碼照 classifyError；另外兩個 Google 專屬的結構化欄位：API_KEY_INVALID（400 但其實是金鑰）、RetryInfo。 */
export function classifyGoogleError(e: unknown, o: Parameters<typeof classifyError>[1]): AiError {
  const err = classifyError(e, o)
  const status = (e as { status?: unknown } | null)?.status
  const details = googleDetails(e)
  if (err.kind === 'bad_request' && status === 400 && details.some((d) => d.reason === 'API_KEY_INVALID')) return new AiError('auth', '金鑰錯誤（HTTP 400：API_KEY_INVALID）。', err.details)
  if (err.kind === 'rate_limit' && err.retryAfterMs === undefined) {
    const delay = details.map((d) => d.retryDelay).find((x): x is string => typeof x === 'string')
    const m = delay && /^(\d+(?:\.\d+)?)s$/.exec(delay)
    if (m) return new AiError('rate_limit', err.message, err.details, { retryAfterMs: Math.round(Number(m[1]) * 1000) })
  }
  return err
}

// ---- 服務商 ----

export interface SdkOptions { vertexai?: boolean }

/** 用 SDK 建 client（Gemini 與 Vertex 的快速模式共用）。 */
export async function sdkClient(source: ProviderSource, deps: ProviderDeps, o: SdkOptions = {}): Promise<GoogleGenAI> {
  const mod = await loadSdk(() => import('@google/genai'))
  return new mod.GoogleGenAI({
    apiKey: source.apiKey ?? '',
    ...(o.vertexai ? { vertexai: true } : {}),
    httpOptions: { retryOptions: { attempts: 1 }, ...(deps.fetch ? { fetch: deps.fetch } : {}), ...(source.baseUrl ? { baseUrl: source.baseUrl } : {}) },
  })
}

/** 用 SDK 串流一次請求（Gemini 與 Vertex 的快速模式共用）。 */
export async function* sdkStream(source: ProviderSource, req: AiRequest, signal: AbortSignal, deps: ProviderDeps, structured: boolean, o: SdkOptions = {}): AsyncGenerator<AiEvent> {
  const b = buildGeminiBody(source, req, { structured })
  const ai = await sdkClient(source, deps, o)
  const params = {
    model: source.model,
    contents: b.contents as never,
    config: { ...b.config, ...(b.system ? { systemInstruction: b.system } : {}), ...(b.tools ? { tools: b.tools } : {}), safetySettings: b.safety, abortSignal: signal } as never,
  }
  // 串流關掉（M7-live-text）：一次拿整段，回應的形狀和串流的每一段相同，照同一份解讀
  if (!streamOf(source)) {
    const res = await ai.models.generateContent(params)
    yield* geminiEvents(once(res as unknown as GeminiChunk), source)
    return
  }
  const stream = await ai.models.generateContentStream(params)
  yield* geminiEvents(stream as AsyncIterable<GeminiChunk>, source, true)
}

/** 共用的 request 外殼：錯誤分類；schema 被 400 拒絕時記旗標、當場改「只回 JSON」重送一次（0an；withSchemaFallback）。 */
export function wrapRequest(source: ProviderSource, deps: ProviderDeps, unstructured: UnstructuredSet, run: (req: AiRequest, signal: AbortSignal, structured: boolean) => AsyncGenerator<AiEvent>): Provider['request'] {
  const key = sourceKey(source)
  return (req, signal) => withSchemaFallback(req, key, unstructured, (structured) => run(req, signal, structured),
    (e) => classifyGoogleError(e, { signal, baseUrl: source.baseUrl, pageProtocol: deps.pageProtocol ?? pageProtocolNow(), secret: source.apiKey }))
}

export function makeGemini(deps: ProviderDeps, unstructured: UnstructuredSet): ProviderFactory {
  return (source: ProviderSource): Provider => {
    const key = sourceKey(source)
    return {
      source,
      get supports() { return { structured: !unstructured.has(key), tools: true } },
      request: wrapRequest(source, deps, unstructured, (req, signal, structured) => sdkStream(source, req, signal, deps, structured)),
      async listModels({ signal } = {}) {
        try {
          const ai = await sdkClient(source, deps)
          const ids: string[] = []
          const pager = await ai.models.list({ config: { abortSignal: signal } as never })
          for await (const m of pager) {
            if (m.name && (m.supportedActions ?? ['generateContent']).includes('generateContent')) ids.push(m.name.replace(/^models\//, ''))
          }
          return ids.sort()
        } catch (e) {
          throw classifyGoogleError(e, { signal, baseUrl: source.baseUrl, pageProtocol: deps.pageProtocol ?? pageProtocolNow(), secret: source.apiKey })
        }
      },
    }
  }
}
