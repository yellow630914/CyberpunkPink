// 白箱 S6：四家文字服務的連線（ui/src/ai/providers/；規格 docs/systems/PROMPTS.md 2.13「錯誤的分類」）。
// 玩家會遇到的：斷線、串流中途斷掉、401、429、額度不足、回了網頁、取消、網址多了斜線。假的 fetch，不送真的請求。
import { describe, expect, it, vi } from 'vitest'
import type { AiEvent, ProviderSource } from '@engine/src'
import { AiError, aiErrorText } from '@engine/src'
import { classifyError, connectionHint, loadSources, makeProviders, retryAfterMs, saveSources, addSource, updateSource, toEngineSources } from '../../src/ai/providers'
import type { StoredSource } from '../../src/ai/providers'
import { guessReasoningFormat, reasoningFields, cacheMarkFor, openAiCompletionEvents } from '../../src/ai/providers/openai'
import { anthropicMessageEvents, buildAnthropicBody } from '../../src/ai/providers/anthropic'
import { buildGeminiBody, geminiThinking } from '../../src/ai/providers/gemini'
import { capCacheBreakpoints } from '../../src/ai/providers/common'
import { loadSdk } from '../../src/ai/providers/errors'
import { listSourceModels, testSource, useSourceEditor } from '../../src/ai/providers/useSourceEditor'
import * as H from './S6-helper'

/** 一家服務：開頭、一段字、好好結束 */
const SERVICES: Array<{ name: string; src: ProviderSource; half: string; end: string }> = [
  { name: 'Anthropic', src: H.CLAUDE, half: H.claudeStart + H.claudePart('半句'), end: H.claudeEnd },
  { name: 'OpenAI', src: H.GPT, half: H.chatPart('半句'), end: H.chatPart('', 'stop') + H.chatEnd },
  { name: '相容 OpenAI', src: H.COMPAT, half: H.chatPart('半句'), end: H.chatPart('', 'stop') + H.chatEnd },
  { name: 'Gemini', src: H.GEMINI, half: H.gemPart('半句'), end: H.gemPart('', 'STOP') },
]

for (const s of SERVICES) {
  const go = (r: H.Reply[], got: AiEvent[] = [], signal?: AbortSignal) => H.collect(H.textOf(H.fakeFetch(r), s.src), H.ask(), signal, got)
  describe(`PROMPTS 2.13 錯誤的分類：${s.name}`, () => {
    it('好好結束：字與 done(end) 都收到', async () => {
      const evs = await go([H.sse(s.half + s.end)])
      expect(H.words(evs)).toBe('半句')
      expect(H.doneOf(evs)?.stop).toBe('end')
    })
    it('連不到：network，只打一次（重試是引擎的事），原話在細節', async () => {
      const f = H.fakeFetch([H.DOWN()])
      const e = await H.failure(H.collect(H.textOf(f, s.src)))
      expect(e.kind).toBe('network')
      expect(e.details).toHaveLength(1)
      expect(f.calls).toHaveLength(1)
    })
    it('串流中途連線斷掉：network，前面的字已經交出去，不會冒出 done', async () => {
      const got: AiEvent[] = []
      const e = await H.failure(go([H.drip([s.half], 'error')], got))
      expect(e.kind).toBe('network')
      expect(H.words(got)).toBe('半句')
      expect(H.doneOf(got)).toBeUndefined()
    })
    it('空的回應：network，不當成寫完', async () => {
      expect((await H.failure(go([H.sse('')]))).kind).toBe('network')
    })
    for (const [status, kind] of [[401, 'auth'], [402, 'auth'], [403, 'auth'], [404, 'bad_request'], [408, 'timeout'], [413, 'bad_request'], [429, 'rate_limit'], [500, 'overloaded'], [502, 'overloaded'], [529, 'overloaded']] as const) {
      it(`HTTP ${status} 而且回的是一頁網頁：${kind}，不丟別的例外`, async () => {
        const e = await H.failure(go([H.html(status)]))
        expect(e.kind).toBe(kind)
        expect(e.message).toContain(String(status))
      })
    }
    it('額度用完（429 加原話）：rate_limit，原話在細節；金鑰出現在原話裡要蓋掉', async () => {
      const e = await H.failure(go([H.json(429, { error: { message: `You exceeded your current quota (${s.src.apiKey})`, type: 'insufficient_quota' } }, { 'retry-after': '20' })]))
      expect(e.kind).toBe('rate_limit')
      expect(e.details!.join('')).toContain('exceeded your current quota')
      expect(e.details!.join('')).not.toContain(s.src.apiKey!)
    })
    it('等回應時取消：馬上停，算取消；請求真的帶著中斷的訊號（不變式 4444）', async () => {
      const f = H.fakeFetch(['hang'])
      const ac = new AbortController()
      const p = H.collect(H.textOf(f, s.src), H.ask(), ac.signal)
      await vi.waitFor(() => expect(f.calls).toHaveLength(1))
      ac.abort()
      expect((await H.failure(p)).kind).toBe('cancel')
      expect(f.calls[0]!.signal?.aborted).toBe(true)
    })
    it('寫到一半時取消：連線跟著關掉，不會一直等下去', async () => {
      const f = H.fakeFetch([H.drip([s.half], 'hang')])
      const ac = new AbortController()
      const got: AiEvent[] = []
      const p = H.collect(H.textOf(f, s.src), H.ask(), ac.signal, got).then(() => '結束', (e: AiError) => e.kind)
      await vi.waitFor(() => expect(H.words(got)).toBe('半句'))
      ac.abort()
      // 收尾叫什麼由各家的 SDK 決定（有的把中斷吞掉）；算不算取消是引擎的 collect 判的，這裡只看停得下來
      expect(await p).toBeTruthy()
      expect(f.calls[0]!.signal?.aborted).toBe(true)
    })
    it('列出模型：401 與連不到都照同一張表分類', async () => {
      expect((await H.failure(H.textOf(H.fakeFetch([H.html(401)]), s.src).listModels!({}))).kind).toBe('auth')
      expect((await H.failure(H.textOf(H.fakeFetch([H.DOWN()]), s.src).listModels!({}))).kind).toBe('network')
    })
  })
}

describe('PROMPTS 2.13：相容服務的網址', () => {
  const urlFor = async (baseUrl: string): Promise<string> => { const f = H.fakeFetch([H.sse(H.chatPart('好', 'stop') + H.chatEnd)]); await H.collect(H.textOf(f, { ...H.COMPAT, baseUrl })); return f.calls[0]!.url }
  it('結尾多一條斜線：照樣接得上，不會變成兩條', async () => {
    expect(await urlFor('https://api.example.com/v1/')).toBe('https://api.example.com/v1/chat/completions')
    expect(await urlFor('https://api.example.com/v1')).toBe('https://api.example.com/v1/chat/completions')
  })
  it('沒填網址：不送，說要填網址；沒寫 http 的網址：說網址的格式不對', async () => {
    const f = H.fakeFetch([H.DOWN()])
    const { baseUrl: _drop, ...none } = H.COMPAT
    expect((await H.failure(H.collect(H.textOf(f, none as ProviderSource)))).message).toBe('請填寫網址。')
    expect(f.calls).toHaveLength(0)
    expect((await H.failure(H.collect(H.textOf(f, { ...H.COMPAT, baseUrl: '127.0.0.1:11434/v1' })))).message).toContain('網址的格式不對')
  })
  it('本機的服務不填金鑰也送得出去', async () => {
    const f = H.fakeFetch([H.sse(H.chatPart('好', 'stop') + H.chatEnd)])
    const { apiKey: _k, ...free } = H.COMPAT
    expect(H.words(await H.collect(H.textOf(f, free as ProviderSource)))).toBe('好')
  })
  it('連不上的提示：區域網路、.local、其他位址各一句', () => {
    for (const u of ['http://10.0.0.2/v1', 'http://172.20.1.1', 'http://192.168.1.5:1234', 'http://nas.local', 'http://[::1]:80', 'http://0.0.0.0:1']) expect(connectionHint(u, 'https:'), u).toContain('CORS')
    expect(connectionHint('http://example.com', 'https:')).toContain('https')
    expect(connectionHint('http://example.com', 'http:')).toContain('連不到這個服務')
    expect(connectionHint('ftp://example.com', 'https:')).toContain('格式不對')
  })
})

describe('PROMPTS 2.13：等待時間與錯誤的細節', () => {
  it('retry-after：毫秒、秒、日期、壞的、負的、空的；標頭可以是普通物件', () => {
    expect(retryAfterMs(new Headers({ 'retry-after-ms': '1500', 'retry-after': '9' }))).toBe(1500)
    expect(retryAfterMs(new Headers({ 'retry-after-ms': 'x', 'retry-after': '2' }))).toBe(2000)
    expect(retryAfterMs({ 'retry-after': '3' })).toBe(3000)
    expect(retryAfterMs({ 'retry-after': 3 })).toBeUndefined()
    expect(retryAfterMs(new Headers({ 'retry-after': '-1' }))).toBeUndefined()
    expect(retryAfterMs(new Headers({ 'retry-after': '' }))).toBeUndefined()
    expect(retryAfterMs(new Headers({ 'retry-after': 'later' }))).toBeUndefined()
    const soon = retryAfterMs(new Headers({ 'retry-after': new Date(Date.now() + 5000).toUTCString() }))!
    expect(soon).toBeGreaterThan(3000)
    expect(soon).toBeLessThanOrEqual(5000)
    expect(retryAfterMs(new Headers({ 'retry-after': new Date(0).toUTCString() }))).toBe(0)
    expect(retryAfterMs(undefined)).toBeUndefined()
  })
  it('Gemini：金鑰無效雖然是 400，仍算金鑰錯；限流的等待秒數從本文讀', async () => {
    const g = (status: number, error: unknown) => H.failure(H.collect(H.textOf(H.fakeFetch([H.json(status, { error })]), H.GEMINI)))
    expect((await g(400, { code: 400, message: 'API key not valid', details: [{ reason: 'API_KEY_INVALID' }] })).kind).toBe('auth')
    expect((await g(429, { code: 429, message: 'x', details: [{ '@type': 'RetryInfo', retryDelay: '12.5s' }] })).retryAfterMs).toBe(12500)
    expect((await g(429, { code: 429, message: 'x', details: '不是清單' })).retryAfterMs).toBeUndefined()
  })
  it('串流裡服務商自己送來的錯誤（Anthropic）：過載、限流各歸各類', async () => {
    const mid = (type: string) => H.failure(H.collect(H.textOf(H.fakeFetch([H.sse(H.claudeStart + H.chatRaw({ type: 'error', error: { type, message: 'x' } }, 'error'))]), H.CLAUDE)))
    expect((await mid('overloaded_error')).kind).toBe('overloaded')
    expect((await mid('api_error')).kind).toBe('overloaded')
    expect((await mid('rate_limit_error')).kind).toBe('rate_limit')
  })
  it('丟出來的不是 Error（字串、空的）也分得出來，不丟別的例外；沒打開的 SDK 說載入失敗', async () => {
    expect(classifyError('壞了', { pageProtocol: 'https:' })).toMatchObject({ kind: 'network', details: ['壞了'] })
    expect(classifyError(undefined, { pageProtocol: 'https:' }).kind).toBe('network')
    expect(classifyError(Object.assign(new Error('x'), { name: 'APIConnectionTimeoutError' }), { pageProtocol: 'https:' }).kind).toBe('timeout')
    const e = await H.failure(loadSdk(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))))
    expect(e.message).toContain('載入失敗')
    expect(aiErrorText('network')).toBeTruthy()
  })
})

describe('PROMPTS 2.13：回應裡少了東西、收尾的原因', () => {
  it('OpenAI 串流：工具的參數一段一段來、壞掉的參數照原文；被過濾、寫到上限、拒絕', async () => {
    const tool = (i: number | undefined, o: H.Rec) => H.chatRaw({ choices: [{ delta: { tool_calls: [{ ...(i === undefined ? {} : { index: i }), ...o }] } }] })
    const evs = await H.collect(H.textOf(H.fakeFetch([H.sse(
      H.chatRaw({ choices: [{ delta: { reasoning: '想' } }] }) + tool(1, { id: 'b', function: { name: 'two', arguments: '{壞' } }) + tool(undefined, { id: 'a', function: { name: 'one', arguments: '{"x":' } })
      + tool(0, { function: { arguments: '1}' } }) + H.chatRaw({ choices: [] }) + H.chatRaw({ choices: [{ finish_reason: 'length' }], usage: { prompt_tokens: 9, prompt_tokens_details: { cached_tokens: 4, cache_write_tokens: 2 }, completion_tokens: 3 } }) + H.chatEnd)]), H.COMPAT))
    expect(evs.filter((e) => e.type === 'tool_call')).toEqual([{ type: 'tool_call', id: 'a', name: 'one', args: { x: 1 } }, { type: 'tool_call', id: 'b', name: 'two', args: '{壞' }])
    expect(evs[0]).toEqual({ type: 'thinking', text: '想' })
    expect(H.doneOf(evs)).toMatchObject({ stop: 'max_tokens', usage: { input: 5, output: 3, cacheRead: 4, cacheWrite: 2 } })
    const end = async (d: H.Rec, finish: string | null) => H.doneOf(await H.collect(H.textOf(H.fakeFetch([H.sse(H.chatRaw({ choices: [{ delta: d, finish_reason: finish }] }) + H.chatEnd)]), H.GPT)))?.stop
    expect(await end({ refusal: '不行' }, 'stop')).toBe('refusal')
    expect(await end({ content: '字' }, 'content_filter')).toBe('refusal')
  })
  it('OpenAI 不串流：同樣的順序；缺欄位不丟錯；沒有內容算 network', () => {
    const evs = [...openAiCompletionEvents({ model: 'm', choices: [{ finish_reason: 'stop', message: { reasoning: '想', content: '字', tool_calls: [{}, { id: 'a', function: { name: 'f', arguments: '{壞' } }] } }], usage: { prompt_cache_hit_tokens: 2, prompt_tokens: 5 } })]
    expect(evs.map((e) => e.type)).toEqual(['thinking', 'text', 'tool_call', 'tool_call', 'done'])
    expect(evs[2]).toEqual({ type: 'tool_call', id: '', name: '', args: {} })
    expect(evs[3]).toMatchObject({ args: '{壞' })
    expect(evs[4]).toMatchObject({ model: 'm', usage: { input: 3, output: 0, cacheRead: 2 } })
    expect([...openAiCompletionEvents({ choices: [{ message: { refusal: '不' } }] })]).toMatchObject([{ stop: 'refusal' }])
    expect([...openAiCompletionEvents({ choices: [{ finish_reason: 'length' }] })]).toMatchObject([{ stop: 'max_tokens' }])
    expect(() => [...openAiCompletionEvents({ choices: [] })]).toThrow('回應不完整')
  })
  it('Anthropic 不串流：工具、換了模型、拒絕的類別、上下文滿了；沒有結束的原因算 network', () => {
    const one = (m: H.Rec) => [...anthropicMessageEvents({ type: 'message', ...m } as never, H.CLAUDE)]
    const evs = one({ content: [{ type: 'thinking', thinking: '想' }, { type: 'tool_use', id: 1, name: 'f' }, { type: 'fallback', to: { model: '別的' } }, null], stop_reason: 'refusal', stop_details: { category: 'x' } })
    expect(evs).toEqual([{ type: 'thinking', text: '想' }, { type: 'tool_call', id: '1', name: 'f', args: {} }, { type: 'done', stop: 'refusal', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, model: '別的', refusal: { category: 'x' } }])
    expect(one({ stop_reason: 'refusal', stop_details: null })).toMatchObject([{ refusal: {}, model: 'claude-sonnet-5-5' }])
    expect(one({ stop_reason: 'model_context_window_exceeded' })).toMatchObject([{ stop: 'max_tokens' }])
    expect(() => one({ content: '不是清單' })).toThrow('回應不完整')
  })
  it('Anthropic 串流：壞掉的工具參數照原文；沒有字的增量、多出來的結束都不出錯', async () => {
    const part = (d: H.Rec) => H.chatRaw(d, d.type)
    const evs = await H.collect(H.textOf(H.fakeFetch([H.sse(H.claudeStart + H.claudePart('')
      + part({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 't', name: 'f' } }) + part({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{壞' } })
      + part({ type: 'content_block_delta', index: 9, delta: { type: 'input_json_delta', partial_json: 'x' } }) + part({ type: 'content_block_stop', index: 1 }) + part({ type: 'content_block_stop', index: 7 }) + H.claudeEnd)]), H.CLAUDE))
    expect(evs.filter((e) => e.type === 'tool_call')).toEqual([{ type: 'tool_call', id: 't', name: 'f', args: '{壞' }])
  })
})

describe('PROMPTS 2.13：關掉串流也照樣讀得到', () => {
  it('Anthropic 開了伺服器備援、又關掉串流：走測試版的端點，換了模型寫實際的那一個；串流時換模型、心跳、思考也讀得到', async () => {
    const src: ProviderSource = { ...H.CLAUDE, model: 'claude-fable-5', serverFallback: true, options: { stream: false } }
    const f = H.fakeFetch([H.json(200, { id: 'm', type: 'message', role: 'assistant', model: 'claude-fable-5', content: [{ type: 'text', text: '好' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } })])
    expect(H.words(await H.collect(H.textOf(f, src)))).toBe('好')
    expect(f.calls[0]!.body.stream).not.toBe(true)
    const part = (d: H.Rec) => H.chatRaw(d, d.type)
    const evs = await H.collect(H.textOf(H.fakeFetch([H.sse(H.claudeStart + part({ type: 'ping' }) + part({ type: 'content_block_start', index: 3, content_block: { type: 'fallback', to: { model: '別的模型' } } })
      + part({ type: 'content_block_start', index: 4, content_block: { type: 'thinking' } }) + part({ type: 'content_block_delta', index: 4, delta: { type: 'thinking_delta', thinking: '想' } }) + part({ type: 'content_block_stop', index: 4 }) + H.claudePart('好') + H.claudeEnd)]), H.CLAUDE))
    expect(H.words(evs)).toBe('好')
    expect(evs.some((e) => e.type === 'thinking')).toBe(true)
    expect(H.doneOf(evs)?.model).toBe('別的模型')
  })
})

describe('PROMPTS 2.13：來源的設定送出去的樣子', () => {
  const o = (options: Record<string, unknown>, extra: Partial<ProviderSource> = {}): ProviderSource => ({ ...H.COMPAT, ...extra, options })
  it('思考的寫法照網址猜；每一種寫法開、關、不寫', () => {
    expect(['https://openrouter.ai/api/v1', 'https://open.bigmodel.cn/x', 'https://api.moonshot.cn/v1', 'https://dashscope.aliyuncs.com', 'https://api.deepseek.com', undefined].map((u) => guessReasoningFormat(u)))
      .toEqual(['openrouter', 'thinking', 'thinking', 'enable_thinking', 'none', 'reasoning_effort'])
    const f = (fmt: string, level: 'off' | 'low' | 'max' | undefined, show = true) => reasoningFields(o({ reasoningFormat: fmt, showThinking: show }), level)
    expect([f('reasoning_effort', 'max'), f('reasoning_effort', 'off')]).toEqual([{ reasoning_effort: 'high' }, {}])
    expect([f('thinking', 'off'), f('thinking', 'low'), f('thinking', undefined)]).toEqual([{ thinking: { type: 'disabled' } }, { thinking: { type: 'enabled' } }, {}])
    expect([f('openrouter', 'off'), f('openrouter', 'low', false), f('openrouter', undefined), f('openrouter', undefined, false)]).toEqual([{ reasoning: { enabled: false } }, { reasoning: { effort: 'low', exclude: true } }, {}, { reasoning: { exclude: true } }])
    expect([f('enable_thinking', 'off'), f('enable_thinking', undefined), f('none', 'low')]).toEqual([{ enable_thinking: false }, {}, {}])
    expect([reasoningFields(H.GPT, 'off'), reasoningFields(H.GPT, 'max'), reasoningFields(H.GPT, undefined)]).toEqual([{ reasoning_effort: 'minimal' }, { reasoning_effort: 'xhigh' }, {}])
  })
  it('要不要標快取：官方的不標；自動照模型名；一小時的帶 ttl', () => {
    expect(cacheMarkFor(H.GPT)).toBeNull()
    expect(cacheMarkFor(o({}))).toBeNull()
    expect(cacheMarkFor(o({}, { model: 'x/Claude-3' }))).toEqual({})
    expect(cacheMarkFor(o({}, { baseUrl: 'https://dashscope.aliyuncs.com' }))).toEqual({})
    expect([cacheMarkFor(o({ cacheMark: 'off' }, { model: 'claude' })), cacheMarkFor(o({ cacheMark: 'on_1h' }))]).toEqual([null, { ttl: '1h' }])
  })
  it('自訂請求參數不是 JSON 物件：這一次不送，說清楚', async () => {
    for (const extraBody of ['{壞', '[1]', 'null']) {
      const f = H.fakeFetch([H.DOWN()])
      expect(await H.failure(H.collect(H.textOf(f, o({ extraBody }))))).toMatchObject({ kind: 'bad_request', message: '自訂請求參數要是 JSON 物件。' })
      expect(f.calls).toHaveLength(0)
    }
  })
  it('Anthropic：上限太小放不下思考的預算就不思考，溫度照送；最後一則不是玩家的就補一句', () => {
    const old = { ...H.CLAUDE, model: 'claude-haiku-4-5', options: { reasoning: 'low' } }
    const { body } = buildAnthropicBody(old, H.ask({ params: { maxTokens: 500, temperature: 0.5 }, messages: [{ role: 'user', content: '' }, { role: 'assistant', content: '字' }, { role: 'assistant', content: '', blocks: [{ type: 'text' }] } as never] }), { structured: true })
    expect(body.thinking).toBeUndefined()
    expect(body.temperature).toBe(0.5)
    expect((body.messages as H.Rec[]).at(-1)).toEqual({ role: 'user', content: '請繼續。' })
  })
  it('Gemini：思考深度照模型的代數；工具的結果不是 JSON 也包得起來；沒有訊息時補一句', () => {
    const t = (model: string, reasoning: string) => geminiThinking({ ...H.GEMINI, model, options: { reasoning } }, undefined)
    expect(t('gemini-3-flash', 'off')).toEqual({ thinkingLevel: 'MINIMAL' })
    expect(t('gemini-3-pro', 'off')).toEqual({ thinkingLevel: 'LOW' })
    expect(['low', 'medium', 'max'].map((r) => t('gemini-3-pro', r)!.thinkingLevel)).toEqual(['LOW', 'MEDIUM', 'HIGH'])
    expect([t('gemini-2.5-pro', 'off')!.thinkingBudget, t('gemini-2.5-flash', 'off')!.thinkingBudget]).toEqual([128, 0])
    expect(geminiThinking({ ...H.GEMINI, options: { showThinking: false } }, undefined)).toBeUndefined()
    const b = buildGeminiBody(H.GEMINI, H.ask({ messages: [{ role: 'tool', toolCallId: 'f', content: '純文字' }, { role: 'tool', content: '{"a":1}' }], params: { topP: 0.9, topK: 5 } }), { structured: false })
    expect(b.contents[0]).toEqual({ role: 'user', parts: [{ functionResponse: { name: 'f', response: { result: '純文字' } } }] })
    expect(b.contents[1]).toEqual({ role: 'user', parts: [{ functionResponse: { name: '', response: { a: 1 } } }] })
    expect(b.config).toMatchObject({ topP: 0.9, topK: 5 })
    expect(buildGeminiBody(H.GEMINI, H.ask({ messages: [] }), { structured: true }).contents).toEqual([{ role: 'user', parts: [{ text: '請繼續。' }] }])
  })
  it('快取的標記太多：後面的拿掉，只在主控台警告一次', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const mk = () => Array.from({ length: 6 }, () => ({ type: 'text', cache_control: { type: 'ephemeral' } } as H.Rec))
    const a = mk(); const b = mk()
    capCacheBreakpoints(a, [{ content: '字' }])
    capCacheBreakpoints(undefined, [{ content: b }])
    expect([a, b].map((l) => l.filter((x) => 'cache_control' in x).length)).toEqual([4, 4])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('PROMPTS 2.13：Vertex 的服務帳戶', () => {
  const sa = (o: H.Rec = {}): string => JSON.stringify({ client_email: 'a@b.iam', private_key: KEY, project_id: 'proj', ...o })
  let KEY = ''
  const src = (o: Partial<ProviderSource> = {}): ProviderSource => ({ name: 'v', provider: 'vertex', model: 'gemini-2.5-flash', apiKey: sa(), ...o })
  const key = async (): Promise<void> => {
    if (KEY) return
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
    KEY = `-----BEGIN PRIVATE KEY-----\n${H.b64(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)))}\n-----END PRIVATE KEY-----`
  }
  const token = H.json(200, { access_token: 'fake-token', expires_in: 3600 })
  const route = (rest: H.Reply) => (c: H.Call): H.Reply => (c.url.includes('oauth2') ? token : rest)

  it('換 token 被拒、連不到、回的東西沒有 token：各自的說法，私鑰不外流', async () => {
    await key()
    const bad = await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(400, { error: 'invalid_grant', error_description: KEY })]), src())))
    expect(bad).toMatchObject({ kind: 'auth', message: '服務帳戶換不到 access token（HTTP 400）。' })
    expect((await H.failure(H.collect(H.textOf(H.fakeFetch([H.DOWN()]), src())))).kind).toBe('network')
    expect((await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(200, {})]), src())))).kind).toBe('auth')
    expect((await H.failure(H.collect(H.textOf(H.fakeFetch([H.html(503)]), src())))).kind).toBe('overloaded')
  })
  it('貼壞的 JSON、缺欄位、私鑰壞掉：說是金鑰檔的問題，一個請求都不送', async () => {
    await key()
    for (const apiKey of ['{壞', '{"client_email":"x"}', sa({ private_key: '不是私鑰' })]) {
      const f = H.fakeFetch([token])
      expect((await H.failure(H.collect(H.textOf(f, src({ apiKey }))))).kind).toBe('auth')
      expect(f.calls).toHaveLength(0)
    }
  })
  it('串流：最後一段沒有空行也讀得到；斷在一段中間算 network；token 只換一次；401 之後重換', async () => {
    await key()
    let mode: H.Reply = H.sse((H.gemPart('一') + H.gemPart('二', 'STOP')).trimEnd())
    const f = H.fakeFetch((c) => (c.url.includes('oauth2') ? token : mode))
    const p = H.textOf(f, src({ options: { region: 'global' } }))
    expect(H.words(await H.collect(p))).toBe('一二')
    expect(f.calls[1]!.url).toContain('https://aiplatform.googleapis.com/')
    mode = H.sse(`${H.gemPart('一')}data: {"candidates":[{"con`)
    const got: AiEvent[] = []
    expect((await H.failure(H.collect(p, H.ask(), undefined, got))).kind).toBe('network')
    expect(H.words(got)).toBe('一')
    const swaps = () => f.calls.filter((c) => c.url.includes('oauth2')).length
    expect(swaps()).toBe(1)
    mode = H.html(401)
    expect((await H.failure(H.collect(p))).kind).toBe('auth')
    mode = H.sse(H.gemPart('好', 'STOP'))
    await H.collect(p)
    expect(swaps()).toBe(2)
  })
  it('取消：換 token 時、等回應時都停得下來', async () => {
    await key()
    for (const hangAt of ['oauth2', 'aiplatform']) {
      const f = H.fakeFetch((c) => (c.url.includes(hangAt) ? 'hang' : token))
      const ac = new AbortController()
      const p = H.collect(H.textOf(f, src()), H.ask(), ac.signal)
      await vi.waitFor(() => expect(f.calls.at(-1)?.url).toContain(hangAt))
      ac.abort()
      expect((await H.failure(p)).kind, hangAt).toBe('cancel')
    }
  })
  it('關掉串流：一次收完；沒有本文的失敗照狀態碼', async () => {
    await key()
    const f = H.fakeFetch(route(H.json(200, { candidates: [{ content: { parts: [{ text: '好' }] }, finishReason: 'STOP' }] })))
    expect(H.words(await H.collect(H.textOf(f, src({ options: { stream: false } }))))).toBe('好')
    expect(f.calls[1]!.url).toContain(':generateContent')
  })
  it('列出模型：翻頁、只留 gemini、最多五頁；失敗照同一張表', async () => {
    await key()
    const f = H.fakeFetch(route(H.json(200, { publisherModels: [{ name: 'publishers/google/models/gemini-b' }, { name: 'publishers/google/models/imagen' }, {}], nextPageToken: 'n' })))
    expect(await H.textOf(f, src()).listModels!({ signal: new AbortController().signal })).toEqual(['gemini-b'])
    expect(f.calls.filter((c) => c.url.includes('publishers')).length).toBe(5)
    expect((await H.failure(H.textOf(H.fakeFetch(route(H.html(403))), src()).listModels!({}))).kind).toBe('auth')
  })
})

describe('UI 15「AI 來源」頁的編排：失敗都變成一句話', () => {
  const stored = (o: Partial<StoredSource> = {}): StoredSource => ({ name: '甲', provider: 'openai_compatible', configs: { openai_compatible: { apiKey: 'fake', model: 'm', baseUrl: 'https://a.b/v1' } }, ...o })
  const editor = (f: { fetch: typeof fetch }, list: StoredSource[] = [stored()]) => {
    let cur = list
    return { ed: useSourceEditor({ list: () => cur, commit: (l) => { cur = l; return true }, factories: makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }), now: () => 0 }), now: () => cur }
  }
  it('列出模型失敗：寫錯誤句、按鈕回到可以按；再按成功就清掉', async () => {
    let reply: H.Reply = H.DOWN()
    const { ed } = editor(H.fakeFetch(() => reply))
    await ed.listModels('甲')
    expect(ed.modelError['甲']).toContain('連線失敗')
    expect(ed.listing.value).toBeNull()
    reply = H.json(200, { object: 'list', data: [{ id: 'm1' }] })
    await ed.listModels('甲')
    expect(ed.modelError['甲']).toBeUndefined()
    expect(ed.models['甲']).toEqual(['m1'])
    await ed.listModels('沒有')
    await ed.test('沒有')
    expect(ed.results['沒有']).toBeUndefined()
  })
  it('測試連線：全部失敗也不丟例外，每一項寫 ✕ 與原因；缺模型、沒接上的那一家各一句', async () => {
    const { ed } = editor(H.fakeFetch([H.html(401)]))
    await ed.testAll()
    expect(ed.results['甲']!.rows.map((r) => r.state)).toEqual(['fail', 'fail', 'fail'])
    expect(ed.results['甲']!.running).toBeUndefined()
    expect((await testSource(stored({ configs: {} }), {})).error).toBe('這個來源缺模型名稱。')
    expect((await testSource(stored(), {})).error).toContain('還沒接上')
    await expect(listSourceModels(stored(), {})).rejects.toThrow('還沒接上')
    await expect(listSourceModels(stored(), { openai_compatible: (s) => ({ source: s, supports: { structured: true, tools: true }, request: () => { throw new Error('x') } }) })).rejects.toThrow('不能列出模型')
    await expect(listSourceModels(stored(), { openai_compatible: (s) => ({ source: s, supports: { structured: true, tools: true }, request: () => { throw new Error('x') }, listModels: () => Promise.reject('一段字') }) })).rejects.toThrow('一段字')
  })
  it('改、刪不存在的來源、名字撞到或空的：回一句原因，清單不動', () => {
    const { ed, now } = editor(H.fakeFetch([H.DOWN()]), [stored(), stored({ name: '乙' })])
    expect(ed.patch('沒有', {})).toContain('找不到')
    expect(ed.patch('甲', { name: '乙' })).toContain('已經有')
    expect(ed.patch('甲', { name: ' ' })).toContain('要有名字')
    expect(ed.patch('甲', { serverFallback: false, config: { baseUrl: undefined } })).toBeNull()
    expect(now()[0]!.configs.openai_compatible!.baseUrl).toBeUndefined()
    ed.remove('沒有')
    expect(now()).toHaveLength(2)
    expect(addSource(now(), stored({ name: '' })).error).toContain('要有名字')
    expect(updateSource(now(), '沒有', stored()).error).toContain('找不到')
  })
  it('存來源：存不了回 false；存的東西壞掉、不是清單：當作沒有，不丟錯', () => {
    expect(saveSources([], null)).toBe(false)
    expect(saveSources([], { setItem: () => { throw new Error('QuotaExceededError') } })).toBe(false)
    expect(loadSources({ getItem: () => '{}' })).toEqual([])
    expect(loadSources({ getItem: () => { throw new Error('SecurityError') } })).toEqual([])
    expect(loadSources({ getItem: () => JSON.stringify([null, { name: 1 }, stored()]) })).toHaveLength(1)
    expect(toEngineSources([{ name: '空', provider: 'gemini', configs: {} }])).toEqual({})
  })
})
