// 驗收測試（pending）：dev/work/M7-ai-providers.md（cpp-ui）。介面的三家服務商（Anthropic、OpenAI、相容 OpenAI）、錯誤的分類與連不上時的提示、來源的存取。
// 規格：dev/work/M7-ai-providers.md「來源的設定」「要做的」「驗收條件」與文末「pending 測試用到的匯出」；PROMPTS 2.13；dev/adr/0024 D6 與文末「實作補記：M7-ai-core」；
//       引擎的介面 engine/src/shell/ai/provider.ts（Provider、AiRequest、AiEvent、AiError、TokenUsage）、settings.ts（sanitizeSources、MAX_SOURCES）、connection.ts（connectionTest）。
// 寫的人：cpp-architect（M7-ai-core 第 8 項）。開工時搬到 ui/tests/ai/M7-ai-providers.test.ts，必須全部通過。
// 跑法（搬之前）：在 ui/ 跑 npx vitest run --config vitest.pending.config.ts M7-ai-providers
//
// 做法：每一家都用 makeProviders({ fetch }) 注入假的 fetch（回 SSE 的文字或錯誤的狀態碼），看送出去的請求（網址、標頭、JSON 本文）與收到的 AiEvent。
// 不打真的網路、不 import SDK 的型別。SDK 的模組用 vi.mock 原樣轉手，只記「有沒有被載入過」（延後載入那一條）。Gemini 與 Vertex 不在這張（第 32 張自己寫）。
//
// 讀法（照這幾條寫的測試；工單的字面沒寫死的地方）：
// - Anthropic 的 stop_details 放在 message_delta 的 delta 裡（和 stop_reason 同一處）。SDK 的版本讀的位置若不同，照 SDK 的型別改假資料，不改斷言。
// - 「schema 被拒絕（400）之後」：帶 schema 的請求回 400，就當這個來源不支援結構化輸出（同一個 makeProviders 之後建的 Provider 的 supports.structured 是 false）。
// - 「舊模型送預算」：claude-haiku-4-5 標 budget；只驗 thinking.type 是 enabled、budget_tokens 是正整數、沒有 output_config.effort（預算多少由寫的人定）。
// - 連不上時的提示句：AiError 的 message 或 details 裡有那一句就算（前後可以多寫）。
// - 相容服務「usage 不完整」的標記：TokenUsage 沒有這個欄位，這裡不驗標記，只驗串流照樣結束。
// 讀不出來、沒寫成測試的條件（做的人用掛載元件的測試自己補）：AI 來源頁的畫面（連線測試的三項顯示、「列出模型」放進選單、Gemini 與 Vertex 灰掉）、
// 「一次建好 Sonnet 5.5 與 Haiku 5.5 兩個來源」那顆按鈕、主要五個任務與成人路由的選單寫進 AiSettings；`npm test`、`vue-tsc` 與 M6 的介面測試照工單最後一條另外跑。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiEvent, AiRequest, Provider, ProviderSource } from '@engine/src'
import { AiError, Game, MAX_SOURCES, connectionTest, packSave, sanitizeSources, saveMeta } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import {
  COMPAT_PRESETS, PROVIDERS, SOURCES_KEY, addSource, claudeModelInfo, connectionHint, loadSources, makeProviders, removeSource, saveSources, switchProvider, toProviderSources, updateSource,
} from '../../src/ai/providers'
import type { StoredSource } from '../../src/ai/providers'

type Rec = Record<string, any>

// ---- SDK 有沒有被載入（vi.mock 原樣轉手，只數次數） ----
const loaded = vi.hoisted(() => ({ anthropic: 0, openai: 0 }))
vi.mock('@anthropic-ai/sdk', async (importOriginal) => { loaded.anthropic++; return await importOriginal() })
vi.mock('openai', async (importOriginal) => { loaded.openai++; return await importOriginal() })

// ---- 假的 fetch ----

interface Call { url: string; method: string; body: Rec; headers: Headers }
type Reply = (() => Response) | Error
function fakeFetch(...replies: Reply[]): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = []
  let i = 0
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : {}
    const headers = new Headers()
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, unknown>)) if (v !== undefined && v !== null) headers.set(k, String(v))
    if (init?.headers instanceof Headers) init.headers.forEach((v, k) => headers.set(k, v))
    calls.push({ url, method: init?.method ?? 'GET', body, headers })
    if (init?.signal?.aborted) throw new DOMException('This operation was aborted', 'AbortError')
    const r = replies[Math.min(i++, replies.length - 1)]!
    if (r instanceof Error) throw r
    return r()
  }
  return { fetch: f as typeof fetch, calls }
}
const sseText = (events: Array<[string | null, unknown]>): string =>
  events.map(([ev, data]) => `${ev ? `event: ${ev}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`).join('')
const stream = (text: string) => () => new Response(text, { status: 200, headers: { 'content-type': 'text/event-stream' } })
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => () =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

/** Anthropic Messages 的串流（SSE）。 */
function claude(o: {
  model?: string; text?: string[]; thinking?: string[]; tool?: { id: string; name: string; input: Rec }
  stop?: string; stopDetails?: Rec | null; usage?: { input: number; output: number; cacheRead?: number; cacheWrite?: number }
} = {}): string {
  const u = o.usage ?? { input: 12, output: 7, cacheRead: 5, cacheWrite: 3 }
  const ev: Array<[string, unknown]> = [['message_start', {
    type: 'message_start',
    message: { id: 'msg_1', type: 'message', role: 'assistant', model: o.model ?? 'claude-sonnet-5-5', content: [], stop_reason: null, stop_sequence: null,
      usage: { input_tokens: u.input, output_tokens: 1, cache_read_input_tokens: u.cacheRead ?? 0, cache_creation_input_tokens: u.cacheWrite ?? 0 } },
  }]]
  let index = 0
  if (o.thinking) {
    ev.push(['content_block_start', { type: 'content_block_start', index, content_block: { type: 'thinking', thinking: '', signature: '' } }])
    for (const t of o.thinking) ev.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'thinking_delta', thinking: t } }])
    ev.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'signature_delta', signature: 'sig' } }])
    ev.push(['content_block_stop', { type: 'content_block_stop', index }])
    index++
  }
  if (o.text ?? (!o.tool && !o.thinking)) {
    ev.push(['content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } }])
    for (const t of o.text ?? ['好']) ev.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: t } }])
    ev.push(['content_block_stop', { type: 'content_block_stop', index }])
    index++
  }
  if (o.tool) {
    ev.push(['content_block_start', { type: 'content_block_start', index, content_block: { type: 'tool_use', id: o.tool.id, name: o.tool.name, input: {} } }])
    ev.push(['content_block_delta', { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(o.tool.input) } }])
    ev.push(['content_block_stop', { type: 'content_block_stop', index }])
  }
  const stop = o.stop ?? (o.tool ? 'tool_use' : 'end_turn')
  ev.push(['message_delta', { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null, ...(o.stopDetails !== undefined ? { stop_details: o.stopDetails } : {}) }, usage: { output_tokens: u.output } }])
  ev.push(['message_stop', { type: 'message_stop' }])
  return sseText(ev)
}

/** Chat Completions 的串流（SSE）。 */
function chat(o: { model?: string; text?: string[]; reasoning?: string[]; finish?: string; usage?: { prompt: number; completion: number } | null } = {}): string {
  const base = { id: 'c1', object: 'chat.completion.chunk', created: 1, model: o.model ?? 'gpt-test' }
  const chunk = (delta: Rec, finish: string | null = null) => [null, { ...base, choices: [{ index: 0, delta, finish_reason: finish }] }] as [null, unknown]
  const ev: Array<[string | null, unknown]> = [chunk({ role: 'assistant', content: '' })]
  for (const r of o.reasoning ?? []) ev.push(chunk({ reasoning_content: r }))
  for (const t of o.text ?? ['好']) ev.push(chunk({ content: t }))
  ev.push(chunk({}, o.finish ?? 'stop'))
  if (o.usage !== null) ev.push([null, { ...base, choices: [], usage: { prompt_tokens: o.usage?.prompt ?? 10, completion_tokens: o.usage?.completion ?? 5, total_tokens: (o.usage?.prompt ?? 10) + (o.usage?.completion ?? 5) } }])
  ev.push([null, '[DONE]'])
  return sseText(ev)
}

const req = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 'narrate', system: '你是旁白。', messages: [{ role: 'user', content: '開始。' }], meta: { attempt: 1 }, ...o })
async function collect(p: Provider, r: AiRequest = req(), signal: AbortSignal = new AbortController().signal): Promise<AiEvent[]> {
  const out: AiEvent[] = []
  for await (const ev of p.request(r, signal)) out.push(ev)
  return out
}
async function failure(p: Provider, r: AiRequest = req(), signal?: AbortSignal): Promise<AiError> {
  try {
    await collect(p, r, signal)
  } catch (e) {
    expect(e).toBeInstanceOf(AiError)
    return e as AiError
  }
  throw new Error('應該丟 AiError')
}
const doneOf = (evs: AiEvent[]) => evs.find((e) => e.type === 'done') as Extract<AiEvent, { type: 'done' }>
const textOf = (evs: AiEvent[]) => evs.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')
const fullText = (e: AiError) => [e.message, ...(e.details ?? [])].join('\n')

const SONNET: ProviderSource = { name: 'main', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'sk-ant-test' }
const HAIKU: ProviderSource = { name: 'cheap', provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'sk-ant-test' }
const GPT: ProviderSource = { name: 'gpt', provider: 'openai', model: 'gpt-test', apiKey: 'sk-test' }
const COMPAT: ProviderSource = { name: 'local', provider: 'openai_compatible', model: 'qwen-test', baseUrl: 'https://api.example.com/v1', apiKey: 'k' }
const anthropicWith = (f: { fetch: typeof fetch }, src: ProviderSource = SONNET, pageProtocol = 'https:') => makeProviders({ fetch: f.fetch, pageProtocol }).anthropic!(src)
const openaiWith = (f: { fetch: typeof fetch }, src: ProviderSource = GPT, pageProtocol = 'https:') => makeProviders({ fetch: f.fetch, pageProtocol })[src.provider]!(src)

// =====================================================================================================================
// 延後載入（要在任何一次 request 之前跑：放在最前面）
// =====================================================================================================================

describe('延後載入：沒有呼叫 request() 之前，SDK 的模組沒有被載入', () => {
  it('建好 Provider 不載入；第一次 request 才載入那一家的 SDK', async () => {
    const f = fakeFetch(stream(claude()))
    const p = anthropicWith(f)
    const q = openaiWith(fakeFetch(stream(chat())))
    expect(p.supports).toBeDefined()
    expect(q.supports).toBeDefined()
    expect(loaded).toEqual({ anthropic: 0, openai: 0 })
    await collect(p)
    expect(loaded.anthropic).toBe(1)
    expect(loaded.openai).toBe(0)
  })
})

// =====================================================================================================================
// Anthropic
// =====================================================================================================================

describe('Anthropic', () => {
  it('一段文字的串流：text 加 done(end)；usage 四個數字都對（快取不併進 input）；done.model 照回應填；網址是 /v1/messages；SDK 不重試', async () => {
    const f = fakeFetch(stream(claude({ text: ['你', '好'] })))
    const evs = await collect(anthropicWith(f))
    expect(textOf(evs)).toBe('你好')
    expect(doneOf(evs)).toMatchObject({ stop: 'end', usage: { input: 12, output: 7, cacheRead: 5, cacheWrite: 3 }, model: 'claude-sonnet-5-5' })
    expect(f.calls).toHaveLength(1)
    expect(f.calls[0]!.url).toMatch(/\/v1\/messages(\?|$)/)
    expect(f.calls[0]!.body).toMatchObject({ model: 'claude-sonnet-5-5', stream: true })
  })

  it('stop_reason refusal → done(refusal)，refusal.category 是 stop_details.category；stop_details 是 null 時沒有類別；都不丟例外', async () => {
    const a = await collect(anthropicWith(fakeFetch(stream(claude({ text: [], stop: 'refusal', stopDetails: { type: 'refusal', category: 'cyber', explanation: null } })))))
    expect(doneOf(a)).toMatchObject({ stop: 'refusal', refusal: { category: 'cyber' } })
    const b = await collect(anthropicWith(fakeFetch(stream(claude({ text: [], stop: 'refusal', stopDetails: null })))))
    expect(doneOf(b).stop).toBe('refusal')
    expect(doneOf(b).refusal?.category).toBeUndefined()
  })

  it('max_tokens → done(max_tokens)；思考的增量變成 thinking；工具呼叫變成 tool_call', async () => {
    const m = await collect(anthropicWith(fakeFetch(stream(claude({ stop: 'max_tokens' })))))
    expect(doneOf(m).stop).toBe('max_tokens')
    const t = await collect(anthropicWith(fakeFetch(stream(claude({ thinking: ['想', '一下'], text: ['好'] }))), { ...SONNET, options: { showThinking: true } }))
    expect(t.filter((e) => e.type === 'thinking').map((e) => (e as { text: string }).text).join('')).toBe('想一下')
    const tools = [{ name: 'ping', description: '測試', parameters: { type: 'object', properties: {} } }]
    const f = fakeFetch(stream(claude({ tool: { id: 'tu_1', name: 'ping', input: { a: 1 } } })))
    const c = await collect(anthropicWith(f), req({ tools }))
    expect(c.find((e) => e.type === 'tool_call')).toMatchObject({ type: 'tool_call', id: 'tu_1', name: 'ping', args: { a: 1 } })
    expect(f.calls[0]!.body.tools).toEqual([expect.objectContaining({ name: 'ping' })])
    expect(['any', 'tool']).not.toContain(f.calls[0]!.body.tool_choice?.type)
  })

  it('有 schema：請求帶結構化輸出（output_config.format）；schema 被拒絕（400）之後，下一次建的 Provider 的 supports.structured 是 false', async () => {
    const schema = { name: 'judge', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false } }
    const ok = fakeFetch(stream(claude({ text: ['{"ok":true}'] })))
    await collect(anthropicWith(ok), req({ schema }))
    expect(ok.calls[0]!.body.output_config?.format).toMatchObject({ type: 'json_schema', schema: schema.schema })
    const bad = fakeFetch(json(400, { type: 'error', error: { type: 'invalid_request_error', message: 'output_config.format: schema not supported' } }))
    const P = makeProviders({ fetch: bad.fetch, pageProtocol: 'https:' })
    const first = P.anthropic!(SONNET)
    expect(first.supports.structured).toBe(true)
    // 0an：被拒絕之後當場改「只回 JSON」重送一次；重送也 400 才丟 bad_request
    expect((await failure(first, req({ schema }))).kind).toBe('bad_request')
    expect(bad.calls).toHaveLength(2)
    expect(bad.calls[1]!.body.output_config?.format).toBeUndefined()
    expect(P.anthropic!(SONNET).supports.structured).toBe(false)
  })

  it('0an（不變式 2822）：schema 被拒絕（400）時當場改「只回 JSON」重送一次：第二次不帶 output_config.format、system 接 JSON Schema 的提示，重送成功就照常回；之後同一個來源直接走「只回 JSON」', async () => {
    const schema = { name: 'judge', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false } }
    const f = fakeFetch(
      json(400, { type: 'error', error: { type: 'invalid_request_error', message: "output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false" } }),
      stream(claude({ text: ['{"ok":true}'] })),
    )
    const P = makeProviders({ fetch: f.fetch, pageProtocol: 'https:' })
    const c = await collect(P.anthropic!(SONNET), req({ schema }))
    expect(c.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')).toBe('{"ok":true}')
    expect(c.at(-1)).toMatchObject({ type: 'done', stop: 'end' })
    expect(f.calls).toHaveLength(2)
    expect(f.calls[0]!.body.output_config?.format).toMatchObject({ type: 'json_schema' })
    expect(f.calls[1]!.body.output_config?.format).toBeUndefined()
    expect(JSON.stringify(f.calls[1]!.body.system)).toContain('JSON Schema')
    expect(P.anthropic!(SONNET).supports.structured).toBe(false)
    await collect(P.anthropic!(SONNET), req({ schema }))
    expect(f.calls).toHaveLength(3)
    expect(f.calls[2]!.body.output_config?.format).toBeUndefined()
  })

  it('0an：沒帶 schema 的 400、帶 schema 但不是 400 的錯，都不重送', async () => {
    const schema = { name: 'judge', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false } }
    const a = fakeFetch(json(400, { type: 'error', error: { type: 'invalid_request_error', message: 'max_tokens: too large' } }), stream(claude()))
    const Pa = makeProviders({ fetch: a.fetch, pageProtocol: 'https:' })
    expect((await failure(Pa.anthropic!(SONNET), req())).kind).toBe('bad_request')
    expect(a.calls).toHaveLength(1)
    expect(Pa.anthropic!(SONNET).supports.structured).toBe(true)
    const b = fakeFetch(json(429, { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }), stream(claude()))
    const Pb = makeProviders({ fetch: b.fetch, pageProtocol: 'https:' })
    expect((await failure(Pb.anthropic!(SONNET), req({ schema }))).kind).toBe('rate_limit')
    expect(b.calls).toHaveLength(1)
    expect(Pb.anthropic!(SONNET).supports.structured).toBe(true)
  })

  it('systemParts 的 cache 變成 cache_control；沒有 systemParts 時整段 system 一塊、標一個斷點', async () => {
    const f = fakeFetch(stream(claude()))
    await collect(anthropicWith(f), req({ system: '規則\n\n場景', systemParts: [{ text: '規則', cache: true }, { text: '場景' }] }))
    expect(f.calls[0]!.body.system).toEqual([
      { type: 'text', text: '規則', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: '場景' },
    ])
    const g = fakeFetch(stream(claude()))
    await collect(anthropicWith(g))
    expect(g.calls[0]!.body.system).toEqual([{ type: 'text', text: '你是旁白。', cache_control: { type: 'ephemeral' } }])
  })

  it('現在的模型：沒有 temperature、top_p、top_k，沒有預填（最後一則是 user），沒有 thinking.type disabled、沒有 budget_tokens', async () => {
    const f = fakeFetch(stream(claude()))
    await collect(anthropicWith(f, { ...SONNET, options: { reasoning: 'low', showThinking: false } }), req({ params: { temperature: 0.7, effort: 'medium' } }))
    const b = f.calls[0]!.body
    for (const k of ['temperature', 'top_p', 'top_k']) expect(k in b, k).toBe(false)
    expect(b.messages.at(-1).role).toBe('user')
    expect(b.thinking?.type).not.toBe('disabled')
    expect(JSON.stringify(b)).not.toContain('budget_tokens')
  })

  it('思考：showThinking 開著 display summarized、關著 omitted；effort 照「任務的 params.effort → 來源的 options.reasoning → 不送」', async () => {
    const body = async (src: ProviderSource, r: AiRequest = req()) => { const f = fakeFetch(stream(claude())); await collect(anthropicWith(f, src), r); return f.calls[0]!.body }
    expect((await body({ ...SONNET, options: { showThinking: true } })).thinking).toEqual({ type: 'adaptive', display: 'summarized' })
    expect((await body({ ...SONNET, options: { showThinking: false } })).thinking).toEqual({ type: 'adaptive', display: 'omitted' })
    expect((await body({ ...SONNET, options: { reasoning: 'high' } }, req({ params: { effort: 'low' } }))).output_config?.effort).toBe('low')
    expect((await body({ ...SONNET, options: { reasoning: 'high' } })).output_config?.effort).toBe('high')
    expect((await body(SONNET)).output_config?.effort).toBeUndefined()
  })

  it('能力表標 budget 的舊模型（claude-haiku-4-5）：送預算、不送 effort', async () => {
    expect(claudeModelInfo('claude-haiku-4-5').thinking).toBe('budget')
    const f = fakeFetch(stream(claude({ model: 'claude-haiku-4-5' })))
    await collect(anthropicWith(f, { ...SONNET, model: 'claude-haiku-4-5', options: { reasoning: 'high' } }), req({ params: { effort: 'high' } }))
    const b = f.calls[0]!.body
    expect(b.thinking?.type).toBe('enabled')
    expect(Number.isInteger(b.thinking?.budget_tokens) && b.thinking.budget_tokens > 0).toBe(true)
    expect(b.output_config?.effort).toBeUndefined()
  })

  it('能力表：兩款預設的模型在表上（adaptive、不收溫度與預填）；Sonnet 5.5 有伺服器端的拒絕備援、Haiku 5.5 沒有；認不得的名稱照現在的模型', () => {
    expect(claudeModelInfo('claude-sonnet-5-5')).toMatchObject({ thinking: 'adaptive', temperature: false, prefill: false, serverFallback: true })
    expect(claudeModelInfo('claude-haiku-5-5')).toMatchObject({ thinking: 'adaptive', temperature: false, prefill: false, serverFallback: false })
    expect(claudeModelInfo('claude-someday-9')).toMatchObject({ thinking: 'adaptive', temperature: false, prefill: false })
  })

  it('max_tokens 照 params.maxTokens → 來源的 maxTokens → 64000', async () => {
    const mt = async (src: ProviderSource, r: AiRequest = req()) => { const f = fakeFetch(stream(claude())); await collect(anthropicWith(f, src), r); return f.calls[0]!.body.max_tokens }
    expect(await mt({ ...SONNET, maxTokens: 900 }, req({ params: { maxTokens: 500 } }))).toBe(500)
    expect(await mt({ ...SONNET, maxTokens: 900 })).toBe(900)
    expect(await mt(SONNET)).toBe(64000)
  })

  it('伺服器端的拒絕備援：serverFallback 開著（沒寫也算開）、模型在名單裡時帶 beta 與 fallbacks；關著或 Haiku 5.5 不帶；回應的模型不同時 done.model 是回應的那一個', async () => {
    const on = fakeFetch(stream(claude({ model: 'claude-opus-4-8' })))
    const evs = await collect(anthropicWith(on))
    expect(on.calls[0]!.headers.get('anthropic-beta') ?? '').toContain('server-side-fallback-2026-07-01')
    expect(on.calls[0]!.body.fallbacks).toBe('default')
    expect(doneOf(evs).model).toBe('claude-opus-4-8')
    for (const src of [{ ...SONNET, serverFallback: false }, HAIKU]) {
      const off = fakeFetch(stream(claude({ model: src.model })))
      await collect(anthropicWith(off, src))
      expect(off.calls[0]!.headers.get('anthropic-beta') ?? '').not.toContain('server-side-fallback')
      expect('fallbacks' in off.calls[0]!.body).toBe(false)
    }
  })

  it('listModels：用 models.list，回模型 id 的清單', async () => {
    const f = fakeFetch(json(200, { data: [{ type: 'model', id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5', created_at: '2026-01-01T00:00:00Z' }, { type: 'model', id: 'claude-haiku-5-5', display_name: 'Haiku 5.5', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: 'claude-sonnet-5-5', last_id: 'claude-haiku-5-5' }))
    const p = anthropicWith(f)
    expect(await p.listModels!({})).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
    expect(f.calls[0]!.url).toMatch(/\/v1\/models/)
  })

  it('連線測試（引擎的 connectionTest）接得上：三項都過，報告帶實際回答的模型', async () => {
    const f = fakeFetch(stream(claude({ text: ['好'] })), stream(claude({ text: ['{"ok": true}'] })), stream(claude({ tool: { id: 'tu_1', name: 'ping', input: {} } })))
    let t = 0
    const r = await connectionTest(anthropicWith(f), { now: () => (t += 5) })
    expect(r).toMatchObject({ text: { ok: true }, structured: { ok: true }, tools: { ok: true }, model: 'claude-sonnet-5-5' })
    expect(f.calls.every((c) => c.body.max_tokens === 256)).toBe(true)
  })
})

// =====================================================================================================================
// OpenAI 與相容 OpenAI
// =====================================================================================================================

describe('OpenAI 與相容 OpenAI 的服務', () => {
  it('文字串流；reasoning_content 變成 thinking；openai 用 max_completion_tokens 並帶 include_usage；溫度照送', async () => {
    const f = fakeFetch(stream(chat({ reasoning: ['想'], text: ['你', '好'], usage: { prompt: 10, completion: 5 } })))
    const evs = await collect(openaiWith(f), req({ params: { temperature: 0.7, maxTokens: 300 } }))
    expect(textOf(evs)).toBe('你好')
    expect(evs.filter((e) => e.type === 'thinking').map((e) => (e as { text: string }).text).join('')).toBe('想')
    expect(doneOf(evs)).toMatchObject({ stop: 'end', usage: { input: 10, output: 5 } })
    const b = f.calls[0]!.body
    expect(f.calls[0]!.url).toMatch(/\/chat\/completions/)
    expect(b).toMatchObject({ max_completion_tokens: 300, stream: true, stream_options: { include_usage: true }, temperature: 0.7 })
    expect('max_tokens' in b).toBe(false)
  })

  it('相容的服務：用 max_tokens、不帶 stream_options；最後一塊沒有 usage 照樣結束；不帶金鑰也送得出去', async () => {
    const f = fakeFetch(stream(chat({ usage: null })))
    const evs = await collect(openaiWith(f, { ...COMPAT, apiKey: undefined }), req({ params: { maxTokens: 300 } }))
    expect(doneOf(evs).stop).toBe('end')
    expect(f.calls).toHaveLength(1)
    expect(f.calls[0]!.url).toBe('https://api.example.com/v1/chat/completions')
    const b = f.calls[0]!.body
    expect(b.max_tokens).toBe(300)
    expect('max_completion_tokens' in b).toBe(false)
    expect('stream_options' in b).toBe(false)
  })

  it('finish_reason 的三種對法：length → max_tokens、content_filter → refusal、stop → end', async () => {
    for (const [finish, stop] of [['length', 'max_tokens'], ['content_filter', 'refusal'], ['stop', 'end']] as const) {
      expect(doneOf(await collect(openaiWith(fakeFetch(stream(chat({ finish })))))).stop, finish).toBe(stop)
    }
  })

  it('reasoningFormat 的五種寫法（reasoning: high、showThinking 開）', async () => {
    const body = async (fmt: string) => {
      const f = fakeFetch(stream(chat()))
      await collect(openaiWith(f, { ...COMPAT, options: { reasoning: 'high', showThinking: true, reasoningFormat: fmt } }))
      return f.calls[0]!.body
    }
    expect((await body('reasoning_effort')).reasoning_effort).toBe('high')
    expect((await body('thinking')).thinking).toEqual({ type: 'enabled' })
    expect((await body('openrouter')).reasoning).toEqual({ effort: 'high', exclude: false })
    expect((await body('enable_thinking')).enable_thinking).toBe(true)
    const none = await body('none')
    for (const k of ['reasoning_effort', 'thinking', 'reasoning', 'enable_thinking']) expect(k in none, k).toBe(false)
  })

  it('reasoningFormat auto 照網址猜：OpenRouter → reasoning 物件、智譜 → thinking、DashScope → enable_thinking、DeepSeek → 不送', async () => {
    const body = async (baseUrl: string) => {
      const f = fakeFetch(stream(chat()))
      await collect(openaiWith(f, { ...COMPAT, baseUrl, options: { reasoning: 'high', reasoningFormat: 'auto' } }))
      return f.calls[0]!.body
    }
    expect((await body('https://openrouter.ai/api/v1')).reasoning).toMatchObject({ effort: 'high' })
    expect((await body('https://open.bigmodel.cn/api/paas/v4')).thinking).toEqual({ type: 'enabled' })
    expect((await body('https://dashscope.aliyuncs.com/compatible-mode/v1')).enable_thinking).toBe(true)
    const ds = await body('https://api.deepseek.com/v1')
    for (const k of ['reasoning_effort', 'thinking', 'reasoning', 'enable_thinking']) expect(k in ds, k).toBe(false)
  })

  it('extraBody 併進請求；不是 JSON 物件時這一次不送，變成 bad_request「自訂請求參數要是 JSON 物件。」', async () => {
    const f = fakeFetch(stream(chat()))
    await collect(openaiWith(f, { ...COMPAT, options: { extraBody: '{"top_k": 20, "repetition_penalty": 1.1}' } }))
    expect(f.calls[0]!.body).toMatchObject({ top_k: 20, repetition_penalty: 1.1 })
    for (const extraBody of ['[1, 2]', 'not json', '"text"']) {
      const g = fakeFetch(stream(chat()))
      const e = await failure(openaiWith(g, { ...COMPAT, options: { extraBody } }))
      expect(e.kind).toBe('bad_request')
      expect(e.message).toContain('自訂請求參數要是 JSON 物件。')
      expect(g.calls).toHaveLength(0)
    }
  })

  it('cacheMark：on、on_1h 標 cache_control（on_1h 帶 ttl 1h）；auto 照模型名稱（claude 標、deepseek 不標）；off 不標', async () => {
    const sys = async (model: string, cacheMark: string) => {
      const f = fakeFetch(stream(chat()))
      await collect(openaiWith(f, { ...COMPAT, model, options: { cacheMark } }))
      return JSON.stringify(f.calls[0]!.body.messages.find((m: Rec) => m.role === 'system'))
    }
    expect(await sys('qwen-test', 'on')).toContain('"cache_control":{"type":"ephemeral"}')
    expect(await sys('qwen-test', 'on_1h')).toContain('"ttl":"1h"')
    expect(await sys('anthropic/claude-sonnet-5-5', 'auto')).toContain('cache_control')
    expect(await sys('deepseek-chat', 'auto')).not.toContain('cache_control')
    expect(await sys('anthropic/claude-sonnet-5-5', 'off')).not.toContain('cache_control')
  })

  it('listModels：models.list', async () => {
    const f = fakeFetch(json(200, { object: 'list', data: [{ id: 'qwen-a', object: 'model', created: 0, owned_by: 'x' }, { id: 'qwen-b', object: 'model', created: 0, owned_by: 'x' }] }))
    expect(await openaiWith(f, COMPAT).listModels!({})).toEqual(['qwen-a', 'qwen-b'])
  })

  it('相容服務的預設網址：OpenRouter、DeepSeek、智譜、通義千問、Moonshot、Ollama、LM Studio 都在，網址是 http／https', () => {
    expect(COMPAT_PRESETS.length).toBeGreaterThanOrEqual(7)
    for (const p of COMPAT_PRESETS) expect(p.baseUrl).toMatch(/^https?:\/\//)
    const text = JSON.stringify(COMPAT_PRESETS).toLowerCase()
    for (const w of ['openrouter', 'deepseek', 'bigmodel', 'dashscope', 'moonshot', '11434', '1234']) expect(text, w).toContain(w)
  })
})

// =====================================================================================================================
// 錯誤的分類與提示
// =====================================================================================================================

describe('錯誤：照 SDK 的錯誤類別與 HTTP 狀態碼分類；SDK 自己不重試', () => {
  const anthropicErr = (status: number, type: string, headers: Record<string, string> = {}) => json(status, { type: 'error', error: { type, message: `${type} 的訊息` } }, headers)
  const openaiErr = (status: number, headers: Record<string, string> = {}) => json(status, { error: { message: '服務商的訊息', type: 'x', code: null } }, headers)

  for (const [name, make, err] of [
    ['Anthropic', (f: { fetch: typeof fetch }) => anthropicWith(f), anthropicErr],
    ['相容 OpenAI', (f: { fetch: typeof fetch }) => openaiWith(f, COMPAT), (s: number, _t: string, h: Record<string, string> = {}) => openaiErr(s, h)],
  ] as const) {
    it(`${name}：401 → auth、400 → bad_request、429（retry-after 7）→ rate_limit 7000 毫秒、529／503 → overloaded；假 fetch 每次只被叫一次`, async () => {
      const cases: Array<[number, string, string, Record<string, string>?]> = [
        [401, 'authentication_error', 'auth'], [403, 'permission_error', 'auth'], [400, 'invalid_request_error', 'bad_request'], [404, 'not_found_error', 'bad_request'],
        [429, 'rate_limit_error', 'rate_limit', { 'retry-after': '7' }], [529, 'overloaded_error', 'overloaded'], [503, 'api_error', 'overloaded'],
      ]
      for (const [status, type, kind, headers] of cases) {
        const f = fakeFetch(err(status, type, headers ?? {}))
        const e = await failure(make(f))
        expect(e.kind, `${status}`).toBe(kind)
        expect(f.calls, `${status} 不重試`).toHaveLength(1)
        if (status === 429) expect(e.retryAfterMs).toBe(7000)
      }
    })

    it(`${name}：網路錯誤（fetch 丟 TypeError）→ network；取消 → cancel`, async () => {
      const f = fakeFetch(new TypeError('Failed to fetch'))
      const e = await failure(make(f))
      expect(e.kind).toBe('network')
      expect(f.calls).toHaveLength(1)
      const ac = new AbortController()
      ac.abort()
      expect((await failure(make(fakeFetch(stream(claude()))), req(), ac.signal)).kind).toBe('cancel')
    })
  }

  it('沒有狀態碼的錯誤照網址加一句提示（四種情況）；跨來源被擋（本機的網址）是 network 加 CORS 的那一句', async () => {
    expect(connectionHint('ftp://example.com/v1', 'https:')).toContain('網址的格式不對。')
    expect(connectionHint('example.com/v1', 'https:')).toContain('網址的格式不對。')
    expect(connectionHint('http://api.example.com/v1', 'https:')).toContain('網頁是 https，瀏覽器不讓它連 http 的服務。')
    expect(connectionHint('http://localhost:11434/v1', 'https:')).toContain('本機的服務要允許跨來源請求（CORS），並允許從公開網頁連到私人網路。')
    expect(connectionHint('http://192.168.1.5:1234/v1', 'http:')).toContain('本機的服務要允許跨來源請求（CORS）')
    expect(connectionHint('https://api.example.com/v1', 'https:')).toContain('連不到這個服務。它可能不接受瀏覽器直接連線。')
    expect(connectionHint(undefined, 'https:')).toContain('連不到這個服務。它可能不接受瀏覽器直接連線。')
    const cors = await failure(openaiWith(fakeFetch(new TypeError('Failed to fetch')), { ...COMPAT, baseUrl: 'http://127.0.0.1:1234/v1' }))
    expect(cors.kind).toBe('network')
    expect(fullText(cors)).toContain('本機的服務要允許跨來源請求（CORS）')
    const mixed = await failure(openaiWith(fakeFetch(new TypeError('Failed to fetch')), { ...COMPAT, baseUrl: 'http://api.example.com/v1' }, 'https:'))
    expect(fullText(mixed)).toContain('網頁是 https，瀏覽器不讓它連 http 的服務。')
  })
})

// =====================================================================================================================
// 來源的存取（sources.ts）
// =====================================================================================================================

describe('來源的存取：最多 8 個、名字不重複、每一家各留一份設定、存在 localStorage', () => {
  const src = (name: string, o: Partial<StoredSource> = {}): StoredSource => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: `key-${name}`, model: 'claude-sonnet-5-5' } }, ...o })
  const memory = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), map: m }
  }
  beforeEach(() => { vi.restoreAllMocks() })

  it('新增、改、刪；第 9 個加不進去；名字重複擋下', () => {
    let list: StoredSource[] = []
    for (let i = 1; i <= MAX_SOURCES; i++) {
      const r = addSource(list, src(`s${i}`))
      expect(r.error).toBeNull()
      list = r.list
    }
    expect(list).toHaveLength(8)
    const ninth = addSource(list, src('s9'))
    expect(ninth.error).toEqual(expect.any(String))
    expect(ninth.list).toHaveLength(8)
    const dup = addSource(removeSource(list, 's8'), src('s1'))
    expect(dup.error).toEqual(expect.any(String))
    const renamed = updateSource(list, 's2', src('s1'))
    expect(renamed.error).toEqual(expect.any(String))
    const edited = updateSource(list, 's2', src('s2', { configs: { anthropic: { apiKey: 'new', model: 'claude-haiku-5-5' } } }))
    expect(edited.error).toBeNull()
    expect(edited.list.find((s) => s.name === 's2')!.configs.anthropic!.model).toBe('claude-haiku-5-5')
    expect(removeSource(list, 's3').map((s) => s.name)).not.toContain('s3')
  })

  it('切換服務商再切回來，原本那一家的金鑰還在', () => {
    const a = src('main')
    const b = switchProvider(a, 'openai')
    expect(b.provider).toBe('openai')
    const c = switchProvider({ ...b, configs: { ...b.configs, openai: { apiKey: 'sk-openai', model: 'gpt-test' } } }, 'anthropic')
    expect(c.provider).toBe('anthropic')
    expect(c.configs.anthropic!.apiKey).toBe('key-main')
    expect(c.configs.openai!.apiKey).toBe('sk-openai')
  })

  it('攤平成引擎的 ProviderSource（options 放思考與相容服務的設定），過得了 sanitizeSources', () => {
    const s: StoredSource = {
      name: 'local', provider: 'openai_compatible', serverFallback: true,
      configs: { openai_compatible: { apiKey: '', model: 'qwen', baseUrl: 'http://localhost:11434/v1', maxTokens: 4000, reasoning: 'off', showThinking: false, reasoningFormat: 'auto', extraBody: '{"a":1}', cacheMark: 'off' } },
    }
    const [flat] = toProviderSources([s])
    expect(flat).toMatchObject({ name: 'local', provider: 'openai_compatible', model: 'qwen', baseUrl: 'http://localhost:11434/v1', maxTokens: 4000 })
    expect(flat!.options).toMatchObject({ reasoning: 'off', showThinking: false, reasoningFormat: 'auto', extraBody: '{"a":1}', cacheMark: 'off' })
    expect(sanitizeSources([flat]).local).toBeDefined()
  })

  it(`存進 localStorage 的 ${'cpp.ai.sources'}；讀回來一樣；localStorage 會丟錯時照樣能用（讀到空的、存回 false，不丟例外）`, () => {
    expect(SOURCES_KEY).toBe('cpp.ai.sources')
    const m = memory()
    const list = [src('a'), src('b')]
    expect(saveSources(list, m)).toBe(true)
    expect(m.map.has(SOURCES_KEY)).toBe(true)
    expect(loadSources(m)).toEqual(list)
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => { throw new Error('denied') } }
    expect(loadSources(broken)).toEqual([])
    expect(saveSources(list, broken)).toBe(false)
    expect(loadSources(null)).toEqual([])
    const junk = memory()
    junk.setItem(SOURCES_KEY, '{not json')
    expect(loadSources(junk)).toEqual([])
  })
})

// =====================================================================================================================
// 交給 Game 與存檔
// =====================================================================================================================

describe('交給 Game 與存檔', () => {
  it('PROVIDERS 有五家（Gemini、Vertex 在第 32 張接上）；Game 用得到注入的服務商', () => {
    expect(Object.keys(PROVIDERS).sort()).toEqual(['anthropic', 'gemini', 'openai', 'openai_compatible', 'vertex'])
    const P = makeProviders({ fetch: fakeFetch(stream(claude())).fetch, pageProtocol: 'https:' })
    const g = new Game({ features: allFeatures(), content: [CORE_PACK], providers: P, sources: { main: SONNET } })
    expect(g).toBeDefined()
  })

  it('packSave 的輸出裡找不到金鑰的字串（來源不進存檔）', () => {
    const secret = 'sk-ant-SECRET-4242'
    const P = makeProviders({ fetch: fakeFetch(stream(claude())).fetch, pageProtocol: 'https:' })
    const g = new Game({ features: allFeatures(), content: [CORE_PACK], providers: P, sources: { main: { ...SONNET, apiKey: secret } } })
    g.newGame({ seed: 1 })
    const out = packSave(g.state, saveMeta(g.state, 'manual', '2026-12-04T00:00:00Z'))
    expect(out).not.toContain(secret)
    expect(out).not.toContain('sk-ant')
  })
})

// 待修 0aq #32（dev/adr/0087 第七節）：Anthropic 的串流在沒有字的事件送 alive；思考的區塊開始送 phase: thinking、結束送 phase: answer（display: omitted 時中間沒有任何字）
describe('0aq #32：Anthropic 送 alive 讓引擎知道連線還活著、模型在想', () => {
  it('message_start 送 alive；思考區塊開始 alive(thinking)、結束 alive(answer)；文字照舊；alive 不影響 schema 被拒絕的重送判斷', async () => {
    const evs = await collect(anthropicWith(fakeFetch(stream(claude({ thinking: [], text: ['好'] })))))
    const alive = evs.filter((e) => e.type === 'alive') as Array<{ type: 'alive'; phase?: string }>
    expect(evs[0]).toEqual({ type: 'alive' })
    expect(alive.map((e) => e.phase ?? '-')).toEqual(['-', 'thinking', 'answer', '-'])
    const at = (phase: string) => evs.findIndex((e) => e.type === 'alive' && (e as { phase?: string }).phase === phase)
    expect(at('thinking')).toBeLessThan(at('answer'))
    expect(at('answer')).toBeLessThan(evs.findIndex((e) => e.type === 'text'))
    expect(textOf(evs)).toBe('好')
    expect(doneOf(evs).stop).toBe('end')
  })
})
