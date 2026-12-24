// OpenAI 與相容 OpenAI 的服務的服務商（官方 SDK openai，Chat Completions 的串流）。照引擎的 Provider 介面；SDK 在 request() 第一次用到時才 await import。
// 重試由引擎的 runTask 管，所以 SDK 的 maxRetries 是 0。

import type { AiEvent, AiMessage, AiRequest, Provider, ProviderFactory, ProviderSource } from '@engine/src'
import { AiError } from '@engine/src'
import type OpenAI from 'openai'
import { pageProtocolNow } from './connectionHint'
import { CUT_STREAM, DEFAULT_MAX_TOKENS, capCacheBreakpoints, jsonOnlyHint, optionOf, reasoningOf, showThinkingOf, sourceKey, streamOf, userBlocks, withSchemaFallback } from './common'
import type { ProviderDeps, ReasoningLevel, UnstructuredSet } from './common'
import { classifyError, loadSdk, replyError } from './errors'

type Rec = Record<string, unknown>
interface Chunk { model?: string; choices?: Array<{ delta?: Rec; finish_reason?: string | null }>; usage?: Rec | null }

export const REASONING_FORMATS = ['auto', 'reasoning_effort', 'thinking', 'openrouter', 'enable_thinking', 'none'] as const
export type ReasoningFormat = (typeof REASONING_FORMATS)[number]
export const CACHE_MARKS = ['auto', 'on', 'on_1h', 'off'] as const
export type CacheMark = (typeof CACHE_MARKS)[number]

/** auto：照網址猜思考參數的寫法。 */
export function guessReasoningFormat(baseUrl = ''): Exclude<ReasoningFormat, 'auto'> {
  const u = baseUrl.toLowerCase()
  if (u.includes('openrouter.ai')) return 'openrouter'
  if (u.includes('bigmodel.cn') || u.includes('z.ai') || u.includes('moonshot')) return 'thinking'
  if (u.includes('dashscope')) return 'enable_thinking'
  if (u.includes('deepseek')) return 'none'
  return 'reasoning_effort'
}

/** 要不要標 cache_control、保留多久（只對相容的服務）。auto：名稱有 gemini、claude、anthropic，或 DashScope 上的 qwen 才標。 */
export function cacheMarkFor(source: ProviderSource): { ttl?: '1h' } | null {
  if (source.provider !== 'openai_compatible') return null
  const mark = optionOf(source, 'cacheMark', CACHE_MARKS) ?? 'auto'
  if (mark === 'off') return null
  if (mark === 'auto') {
    const model = source.model.toLowerCase()
    const guess = /gemini|claude|anthropic/.test(model) || (/dashscope|aliyuncs/.test(source.baseUrl ?? '') && /qwen/.test(model))
    if (!guess) return null
  }
  return mark === 'on_1h' ? { ttl: '1h' } : {}
}

/** 一般的服務只認 low／medium／high。 */
const generic = (l: Exclude<ReasoningLevel, 'off'>): 'low' | 'medium' | 'high' => (l === 'xhigh' || l === 'max' ? 'high' : l)

/** 思考的請求欄位（reasoning → 各家的寫法）。 */
export function reasoningFields(source: ProviderSource, level: ReasoningLevel | undefined): Rec {
  const show = showThinkingOf(source)
  if (source.provider === 'openai') {
    if (!level) return {}
    return { reasoning_effort: level === 'off' ? 'minimal' : level === 'max' ? 'xhigh' : level }
  }
  const given = optionOf(source, 'reasoningFormat', REASONING_FORMATS) ?? 'auto'
  const format = given === 'auto' ? guessReasoningFormat(source.baseUrl) : given
  switch (format) {
    case 'reasoning_effort': return level && level !== 'off' ? { reasoning_effort: generic(level) } : {}
    case 'thinking': return level ? { thinking: { type: level === 'off' ? 'disabled' : 'enabled' } } : {}
    case 'openrouter':
      if (level === 'off') return { reasoning: { enabled: false } }
      if (level) return { reasoning: { effort: generic(level), exclude: !show } }
      return show ? {} : { reasoning: { exclude: true } }
    case 'enable_thinking': return level ? { enable_thinking: level !== 'off' } : {}
    default: return {}
  }
}

export const EXTRA_BODY_ERROR = '自訂請求參數要是 JSON 物件。'

/** extraBody：JSON 物件；不是物件就丟 bad_request（這一次請求不送）。沒寫是空物件。 */
export function parseExtraBody(text: unknown): Rec {
  if (typeof text !== 'string' || text.trim() === '') return {}
  let v: unknown
  try { v = JSON.parse(text) } catch { throw new AiError('bad_request', EXTRA_BODY_ERROR) }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new AiError('bad_request', EXTRA_BODY_ERROR)
  return v as Rec
}

function toMessages(req: AiRequest, source: ProviderSource, jsonHint: string | null): Rec[] {
  const out: Rec[] = []
  const mark = cacheMarkFor(source)
  const cc = (): Rec => ({ type: 'ephemeral', ...(mark?.ttl ? { ttl: mark.ttl } : {}) })
  if (mark) {
    // 標記快取：system 拆成區塊；有 systemParts 照它的 cache 標，沒有時整段一塊、標一個斷點
    const parts = req.systemParts && req.systemParts.length > 0 ? req.systemParts : req.system !== '' ? [{ text: req.system, cache: true }] : []
    const content: Rec[] = parts.map((p) => (p.cache ? { type: 'text', text: p.text, cache_control: cc() } : { type: 'text', text: p.text }))
    if (jsonHint) content.push({ type: 'text', text: jsonHint })
    if (content.length > 0) out.push({ role: 'system', content })
  } else {
    const text = [req.system, jsonHint].filter((x): x is string => !!x).join('\n\n')
    if (text !== '') out.push({ role: 'system', content: text })
  }
  // user 的分段：標了快取、而且不是 Gemini（它只用隱式快取）才送成內容陣列；場景那一塊不帶 ttl
  const splitUser = !!mark && !source.model.toLowerCase().includes('gemini')
  for (const m of req.messages as AiMessage[]) {
    if (m.role === 'tool') out.push({ role: 'tool', tool_call_id: m.toolCallId ?? '', content: m.content })
    else if (m.content !== '') out.push({ role: m.role, content: (m.role === 'user' && splitUser ? userBlocks(m) : null) ?? m.content })
  }
  capCacheBreakpoints(undefined, out as Array<{ content?: unknown }>) // system 也在 out 裡，順序就是 system 先
  return out
}

/** 組請求的本文（純函式；沒有 SDK）。extraBody 不是物件時丟 bad_request。 */
export function buildOpenAiBody(source: ProviderSource, req: AiRequest, o: { structured: boolean }): Rec {
  const compat = source.provider === 'openai_compatible'
  const maxTokens = req.params?.maxTokens ?? source.maxTokens ?? DEFAULT_MAX_TOKENS
  const extra = compat ? parseExtraBody(source.options?.extraBody) : {}
  const jsonHint = req.schema && !o.structured ? jsonOnlyHint(req.schema) : null
  const stream = streamOf(source)
  const body: Rec = { model: source.model, messages: toMessages(req, source, jsonHint), stream }
  if (compat) body[ 'max_tokens'] = maxTokens
  else { body.max_completion_tokens = maxTokens; if (stream) body.stream_options = { include_usage: true } } // 相容的服務收到 stream_options 不少會報錯：不帶
  if (req.params?.temperature !== undefined) body.temperature = req.params.temperature
  Object.assign(body, reasoningFields(source, reasoningOf(source, req.params?.effort)))
  if (req.tools && req.tools.length > 0) body.tools = req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
  if (req.schema && o.structured) body.response_format = { type: 'json_schema', json_schema: { name: req.schema.name, schema: req.schema.schema, strict: true } }
  return { ...body, ...extra }
}

/** 回的是網頁（多半是網址少了 /v1，服務回首頁；S6-12）。 */
export const HTML_REPLY = '服務回的是網頁，不是 API 的回應：請檢查網址（多半少了 /v1）。'

/** 這一次回應看到的幾件 SDK 不會告訴我們的事。 */
interface Seen {
  /** 串流裡有 data: [DONE]（SDK 自己吃掉了） */
  end: boolean
  /** 回的是網頁 */
  html: boolean
  /** 要串流卻用 200 回了一份 JSON（多半是錯誤本文；S6-8） */
  json?: unknown
}

const DONE_LINE = /\ndata:[ \t]*\[DONE\]/

/** 包一層 fetch：看回應是不是網頁、串流有沒有 [DONE]；本文原樣交給 SDK。 */
function watchFetch(f: typeof fetch, seen: Seen, streaming: boolean): typeof fetch {
  return async (input, init) => {
    const res = await f(input, init)
    const type = res.headers.get('content-type') ?? ''
    if (type.includes('text/html')) seen.html = true
    if (streaming && res.ok && type.includes('application/json')) {
      const text = await res.text()
      try { seen.json = JSON.parse(text) } catch { /* 不是 JSON：照原樣交給 SDK */ }
      return new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers })
    }
    if (!res.ok || !res.body || !type.includes('text/event-stream')) return res
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    // 前面補一個換行：第一行也認得；只留尾巴，[DONE] 切在兩段中間也認得
    let tail = '\n'
    const body = new ReadableStream<Uint8Array>({
      async pull(ctl) {
        const { done, value } = await reader.read()
        if (done) return ctl.close()
        const text = tail + decoder.decode(value, { stream: true })
        if (DONE_LINE.test(text)) seen.end = true
        tail = text.slice(-32)
        ctl.enqueue(value)
      },
      cancel: (reason) => reader.cancel(reason),
    })
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
  }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** 用量（串流的最後一塊與不串流的回應同一個形狀）：相容的服務不一定有，沒有就記 0。 */
function usageOf(usage: Rec | undefined): { input: number; output: number; cacheRead?: number; cacheWrite?: number } {
  const prompt = num(usage?.prompt_tokens) ?? 0
  const details = (usage?.prompt_tokens_details ?? {}) as Rec
  const cacheRead = num(details.cached_tokens) ?? num(usage?.prompt_cache_hit_tokens) ?? 0
  const cacheWrite = num(details.cache_write_tokens) ?? 0
  return { input: Math.max(0, prompt - cacheRead), output: num(usage?.completion_tokens) ?? 0, ...(cacheRead > 0 ? { cacheRead } : {}), ...(cacheWrite > 0 ? { cacheWrite } : {}) }
}

/**
 * 不串流（來源的串流關掉；M7-live-text）：一次拿到的整個回應照串流的順序換成事件——思考、正文、工具呼叫、結束。
 * 思考讀 reasoning_content 或 reasoning（和串流時一樣）。
 */
export function* openAiCompletionEvents(res: Rec): Generator<AiEvent> {
  const choice = Array.isArray(res.choices) ? (res.choices[0] as Rec | undefined) : undefined
  if (!choice) throw new AiError('network', '回應不完整：沒有任何內容。')
  const m = (choice.message ?? {}) as Rec
  const thinking = typeof m.reasoning_content === 'string' && m.reasoning_content ? m.reasoning_content : typeof m.reasoning === 'string' ? m.reasoning : ''
  if (thinking) yield { type: 'thinking', text: thinking }
  if (typeof m.content === 'string' && m.content) yield { type: 'text', text: m.content }
  for (const tc of (Array.isArray(m.tool_calls) ? m.tool_calls : []) as Array<{ id?: string; function?: { name?: string; arguments?: string } }>) {
    const raw = tc.function?.arguments ?? ''
    let args: unknown = {}
    if (raw.trim() !== '') { try { args = JSON.parse(raw) } catch { args = raw } }
    yield { type: 'tool_call', id: tc.id ?? '', name: tc.function?.name ?? '', args }
  }
  const finish = choice.finish_reason as string | null | undefined
  const refused = typeof m.refusal === 'string' && m.refusal !== ''
  const stop = refused || finish === 'content_filter' ? 'refusal' : finish === 'length' ? 'max_tokens' : 'end'
  yield { type: 'done', stop, usage: usageOf(res.usage as Rec | undefined), ...(typeof res.model === 'string' && res.model ? { model: res.model } : {}) }
}

export function makeOpenAi(deps: ProviderDeps, unstructured: UnstructuredSet): ProviderFactory {
  return (source: ProviderSource): Provider => {
    const key = sourceKey(source)
    const pageProtocol = (): string => deps.pageProtocol ?? pageProtocolNow()
    const compat = source.provider === 'openai_compatible'

    async function client(seen: Seen, streaming = false): Promise<OpenAI> {
      if (compat && !source.baseUrl) throw new AiError('bad_request', '請填寫網址。')
      const mod = await loadSdk(() => import('openai'))
      const Ctor = (mod.default ?? (mod as unknown as { OpenAI: typeof mod.default }).OpenAI) as typeof OpenAI
      return new Ctor({
        // SDK 不收空字串；本機的服務不檢查金鑰，給一個佔位字
        apiKey: source.apiKey || 'not-needed',
        ...(source.baseUrl ? { baseURL: source.baseUrl } : {}),
        dangerouslyAllowBrowser: true,
        maxRetries: 0,
        fetch: watchFetch(deps.fetch ?? ((input, init) => globalThis.fetch(input, init)), seen, streaming),
      })
    }

    async function* run(req: AiRequest, signal: AbortSignal, structured: boolean): AsyncGenerator<AiEvent> {
      const body = buildOpenAiBody(source, req, { structured }) // 先驗 extraBody：不是物件就不送
      const seenReply: Seen = { end: false, html: false }
      const c = await client(seenReply, streamOf(source))
      const said = (body: unknown): AiError | undefined => replyError(body, { signal, baseUrl: source.baseUrl, pageProtocol: pageProtocol(), secret: source.apiKey })
      if (!streamOf(source)) {
        const res = (await c.chat.completions.create(body as unknown as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming, { signal })) as unknown as Rec
        if (seenReply.html) throw new AiError('network', HTML_REPLY)
        const wrong = Array.isArray(res.choices) && res.choices.length > 0 ? undefined : said(res)
        if (wrong) throw wrong
        yield* openAiCompletionEvents(res)
        return
      }
      const stream = (await c.chat.completions.create(body as unknown as OpenAI.Chat.ChatCompletionCreateParamsStreaming, { signal })) as unknown as AsyncIterable<Chunk>
      let model: string | undefined
      let finish: string | null | undefined
      let refused = false
      let seen = false
      let usage: Rec | undefined
      const calls = new Map<number, { id: string; name: string; args: string }>()
      for await (const chunk of stream) {
        seen = true
        if (typeof chunk.model === 'string' && chunk.model) model = chunk.model
        if (chunk.usage) usage = chunk.usage
        const choice = chunk.choices?.[0]
        if (!choice) continue
        const d = choice.delta ?? {}
        const thinking = typeof d.reasoning_content === 'string' && d.reasoning_content ? d.reasoning_content : typeof d.reasoning === 'string' ? d.reasoning : ''
        if (thinking) yield { type: 'thinking', text: thinking }
        if (typeof d.content === 'string' && d.content) yield { type: 'text', text: d.content }
        if (typeof d.refusal === 'string' && d.refusal) refused = true
        if (Array.isArray(d.tool_calls)) {
          for (const tc of d.tool_calls as Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>) {
            const i = tc.index ?? 0
            const cur = calls.get(i) ?? { id: '', name: '', args: '' }
            if (tc.id) cur.id = tc.id
            if (tc.function?.name) cur.name += tc.function.name
            if (tc.function?.arguments) cur.args += tc.function.arguments
            calls.set(i, cur)
          }
        }
        if (choice.finish_reason) finish = choice.finish_reason
      }
      const wrong = said(seenReply.json)
      if (wrong) throw wrong
      if (!seen) throw new AiError('network', seenReply.html ? HTML_REPLY : '串流中斷：沒有收到任何內容。')
      // 沒有結束的原因、也沒有 [DONE]：分不出寫完沒有，不當成寫完（S6-10）。有 [DONE] 只是沒給原因的照舊算寫完
      if (!finish && !refused && !seenReply.end) throw new AiError('network', CUT_STREAM, [], { cut: true })
      for (const [, c2] of [...calls.entries()].sort((a, b) => a[0] - b[0])) {
        let args: unknown = {}
        if (c2.args.trim() !== '') { try { args = JSON.parse(c2.args) } catch { args = c2.args } }
        yield { type: 'tool_call', id: c2.id, name: c2.name, args }
      }
      // 用量：相容的服務最後一塊不一定有 usage，沒有就記 0
      const tokens = usageOf(usage)
      const stop = refused || finish === 'content_filter' ? 'refusal' : finish === 'length' ? 'max_tokens' : 'end'
      yield { type: 'done', stop, usage: tokens, ...(model ? { model } : {}) }
    }

    return {
      source,
      get supports() { return { structured: !unstructured.has(key), tools: true } },
      // 帶 schema 的請求被 400 拒絕（服務不支援 json_schema，或 strict 不收這份 schema）：這個來源記成不支援，當場改「只回 JSON」重送一次（0an）
      request: (req, signal) => withSchemaFallback(req, key, unstructured, (structured) => run(req, signal, structured),
        (e) => classifyError(e, { signal, baseUrl: source.baseUrl, pageProtocol: pageProtocol(), secret: source.apiKey })),
      async listModels({ signal } = {}) {
        const seenReply: Seen = { end: false, html: false }
        try {
          const page = await (await client(seenReply)).models.list({ signal })
          if (seenReply.html) throw new AiError('network', HTML_REPLY)
          return page.data.map((m) => m.id)
        } catch (e) {
          if (seenReply.html && (e as { status?: unknown } | null)?.status === undefined) throw new AiError('network', HTML_REPLY)
          throw classifyError(e, { signal, baseUrl: source.baseUrl, pageProtocol: pageProtocol(), secret: source.apiKey })
        }
      },
    }
  }
}
