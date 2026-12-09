// 0as U33：Anthropic 的金鑰一律走 x-api-key（SDK 1.17 對 apiKey 預設送 Authorization: Bearer，有的代理會 401「x-api-key header is required」）。
// 攔 fetch 看標頭；測試用的金鑰是假的，也不印出來。
import { describe, expect, it } from 'vitest'
import type { AiRequest, ProviderSource } from '@engine/src'
import { makeProviders } from '../../src/ai/providers'

const REQ = { task: 'narrate', meta: {}, system: '', messages: [{ role: 'user', content: 'hi' }] } as unknown as AiRequest
const KEY = 'sk-ant-test-0as-key'
const SRC: ProviderSource = { name: 'main', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: KEY }

function spy(res: () => Response): { fetch: typeof fetch; heads: Headers[] } {
  const heads: Headers[] = []
  const f = async (_: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const h = new Headers()
    if (init?.headers instanceof Headers) init.headers.forEach((v, k) => h.set(k, v))
    else for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, unknown>)) if (v != null) h.set(k, String(v))
    heads.push(h)
    return res()
  }
  return { fetch: f as typeof fetch, heads }
}
const sse = (events: Array<[string, unknown]>): string => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('')
const okStream = () => new Response(sse([
  ['message_start', { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], usage: { input_tokens: 1, output_tokens: 1 } } }],
  ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } }],
  ['message_stop', { type: 'message_stop' }],
]), { status: 200, headers: { 'content-type': 'text/event-stream' } })

describe('U33 Anthropic 金鑰標頭', () => {
  it('request：x-api-key 是金鑰、沒有 Authorization、有瀏覽器直連的標頭與 anthropic-version', async () => {
    const s = spy(okStream)
    const p = makeProviders({ fetch: s.fetch, pageProtocol: 'https:' }).anthropic!(SRC)
    for await (const _ of p.request(REQ, new AbortController().signal)) void _
    expect(s.heads).toHaveLength(1)
    const h = s.heads[0]!
    expect(h.get('x-api-key')).toBe(KEY)
    expect(h.get('authorization')).toBeNull()
    expect(h.get('anthropic-dangerous-direct-browser-access')).toBe('true')
    expect(h.get('anthropic-version')).toBeTruthy()
  })

  it('listModels 也一樣', async () => {
    const s = spy(() => new Response(JSON.stringify({ data: [{ id: 'claude-x', type: 'model' }], has_more: false }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const p = makeProviders({ fetch: s.fetch, pageProtocol: 'https:' }).anthropic!(SRC)
    expect(await p.listModels!({})).toEqual(['claude-x'])
    expect(s.heads[0]!.get('x-api-key')).toBe(KEY)
    expect(s.heads[0]!.get('authorization')).toBeNull()
  })

  it('401：AiError 是 auth，畫面文字寫「金鑰錯誤或沒有權限」，不含金鑰', async () => {
    const s = spy(() => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: `invalid key ${KEY}` } }), { status: 401, headers: { 'content-type': 'application/json' } }))
    const p = makeProviders({ fetch: s.fetch, pageProtocol: 'https:' }).anthropic!(SRC)
    let err: any
    try { for await (const _ of p.request(REQ, new AbortController().signal)) void _ } catch (e) { err = e }
    expect(err?.kind).toBe('auth')
    expect(err.message).toContain('金鑰錯誤或沒有權限')
    expect(JSON.stringify([err.message, err.details])).not.toContain(KEY)
  })
})
