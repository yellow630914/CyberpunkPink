// 白箱 S6 共用的假環境（dev/work/long-run-2026-12-23.md 第二節）：假的 fetch、假的生圖與文字回應、假的畫面。
// 不送任何真的請求、不讀任何金鑰；金鑰都是這裡寫死的假字串。
import { expect } from 'vitest'
import { AiError } from '@engine/src'
import type { AiEvent, AiRequest, ImageProvider, ImageRequest, ImageSource, Provider, ProviderSource } from '@engine/src'
import { makeImageProviders } from '../../src/ai/image'
import type { ImageDeps } from '../../src/ai/image'
import { makeProviders } from '../../src/ai/providers'

export type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

// ---- 假的 fetch ----

export interface Call { url: string; method: string; headers: Headers; body: Rec; form: FormData | null; signal: AbortSignal | null | undefined }
/** 一次回應：回 Response 的函式、要丟出的錯、hang（永遠不回，只有 signal 中斷時才丟中斷錯誤，和真的 fetch 一樣） */
export type Reply = ((c: Call) => Response | Promise<Response>) | Error | 'hang'
const abortError = (): DOMException => new DOMException('This operation was aborted', 'AbortError')

/** 照網址挑回應的 fetch。標頭用真的 Headers 組：不合法的值在這裡就丟 TypeError，和瀏覽器一樣。 */
export function fakeFetch(pick: Reply[] | ((c: Call, n: number) => Reply)): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = []
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init?.headers)
    const text = typeof init?.body === 'string' ? init.body : ''
    let body: Rec = {}
    try { body = text ? (JSON.parse(text) as Rec) : {} } catch { /* 不是 JSON */ }
    const c: Call = { url, method: init?.method ?? 'GET', headers, body, form: init?.body instanceof FormData ? init.body : null, signal: init?.signal }
    const n = calls.push(c) - 1
    if (init?.signal?.aborted) throw abortError()
    const r = typeof pick === 'function' ? pick(c, n) : pick[Math.min(n, pick.length - 1)]!
    if (r === 'hang') return new Promise<Response>((_, no) => { init?.signal?.addEventListener('abort', () => no(abortError()), { once: true }) })
    if (r instanceof Error) throw r
    return r(c)
  }
  return { fetch: f as typeof fetch, calls }
}
export const DOWN = (): Error => new TypeError('Failed to fetch')
export const json = (status: number, body: unknown, headers: Record<string, string> = {}) => (): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
export const HTML = '<!doctype html><html><head><title>Sign in</title></head><body>請先登入</body></html>'
export const html = (status: number) => (): Response => new Response(HTML, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
export const bin = (data: Uint8Array, type = 'image/png', status = 200) => (): Response => new Response(data as BodyInit, { status, headers: { 'content-type': type } })
export const sse = (text: string) => (): Response => new Response(text, { status: 200, headers: { 'content-type': 'text/event-stream' } })
/** 串流：先送這幾段，之後 end 是正常關掉、error 是連線斷掉、hang 是掛住不動 */
export const drip = (parts: string[], then: 'end' | 'error' | 'hang') => (c: Call): Response => {
  let i = 0
  const body = new ReadableStream<Uint8Array>({
    // 和真的 fetch 一樣：中斷之後讀本文會丟中斷錯誤
    start(ctl) { c.signal?.addEventListener('abort', () => { try { ctl.error(abortError()) } catch { /* 已經關了 */ } }, { once: true }) },
    pull(ctl) {
      if (i < parts.length) { ctl.enqueue(new TextEncoder().encode(parts[i++]!)); return }
      if (then === 'end') ctl.close()
      else if (then === 'error') ctl.error(new TypeError('network error'))
      else return new Promise<void>(() => undefined)
    },
  })
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

/** 這個 promise 現在的狀態（讓微任務與計時跑過幾輪再看） */
export async function stateOf(p: Promise<unknown>): Promise<'pending' | 'ok' | 'failed'> {
  let s: 'pending' | 'ok' | 'failed' = 'pending'
  p.then(() => { s = 'ok' }, () => { s = 'failed' })
  for (let i = 0; i < 50; i++) await Promise.resolve()
  return s
}
export async function failure(p: Promise<unknown>): Promise<AiError> {
  const e = await p.then(() => { throw new Error('應該要失敗') }, (x: unknown) => x)
  expect(e).toBeInstanceOf(AiError)
  return e as AiError
}

// ---- 生圖 ----

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
export const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b))
export const NAI: ImageSource = { name: 'nai', provider: 'novelai', apiKey: 'fake-nai-key' }
export const OAI: ImageSource = { name: 'oai', provider: 'openai_image', apiKey: 'fake-oai-key' }
export const COMFY: ImageSource = { name: 'comfy', provider: 'comfyui', baseUrl: 'http://127.0.0.1:8188', options: { profiles: [{ name: 'a', mode: 'checkpoint', checkpoint: 'x.safetensors' }], active: 'a' } }
export const imageOf = (f: { fetch: typeof fetch }, s: ImageSource, deps: Partial<ImageDeps> = {}): ImageProvider => makeImageProviders({ fetch: f.fetch, pageProtocol: 'https:', ...deps })[s.provider]!(s)
export const imgReq = (o: Partial<ImageRequest> = {}): ImageRequest => ({ positive: 'p', params: { w: 1024, h: 1024 }, adult: false, ...o })
export const loadPng = async (): Promise<{ data: Blob; mime: string }> => ({ data: new Blob([PNG as BlobPart], { type: 'image/png' }), mime: 'image/png' })
export function draw(p: ImageProvider, r: ImageRequest = imgReq(), signal: AbortSignal = new AbortController().signal) {
  return p.render(r, { signal, load: loadPng })
}

/** 假的 ComfyUI：照「方法 路徑」給一串回應，最後一個重複用。沒寫的路徑回 404。 */
export function comfyServer(routes: Record<string, Reply[]>) {
  const n: Record<string, number> = {}
  const f = fakeFetch((c) => {
    const path = `${c.method} ${new URL(c.url).pathname}`
    const key = Object.keys(routes).find((k) => path === k || path.startsWith(`${k}/`))
    if (!key) return json(404, {})
    const i = n[key] ?? 0
    n[key] = i + 1
    const list = routes[key]!
    return list[Math.min(i, list.length - 1)]!
  })
  return { ...f, paths: () => f.calls.map((c) => `${c.method} ${new URL(c.url).pathname}`) }
}
export const comfyDone = (id: string) => json(200, { [id]: { outputs: { 9: { images: [{ filename: 'a.png', subfolder: '', type: 'output' }] } }, status: { status_str: 'success', completed: true } } })
/** 每一步都正常的 ComfyUI；要弄壞哪一步就蓋掉哪一條 */
export const comfyRoutes = (o: Record<string, Reply[]> = {}): Record<string, Reply[]> => ({
  'GET /object_info': [json(404, {})], 'POST /prompt': [json(200, { prompt_id: 'job1' })], 'GET /history': [comfyDone('job1')], 'GET /view': [bin(PNG)], ...o,
})

// ---- 文字 ----

export const CLAUDE: ProviderSource = { name: 'claude', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'fake-ant-key' }
export const GPT: ProviderSource = { name: 'gpt', provider: 'openai', model: 'gpt-test', apiKey: 'fake-oai-key' }
export const COMPAT: ProviderSource = { name: 'local', provider: 'openai_compatible', model: 'qwen-test', baseUrl: 'https://api.example.com/v1', apiKey: 'fake-key' }
export const GEMINI: ProviderSource = { name: 'gem', provider: 'gemini', model: 'gemini-flash-latest', apiKey: 'fake-gem-key' }
export const textOf = (f: { fetch: typeof fetch }, s: ProviderSource, now?: () => number): Provider => makeProviders({ fetch: f.fetch, pageProtocol: 'https:', ...(now ? { now } : {}) })[s.provider]!(s)
export const ask = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 'narrate', system: '你是旁白。', messages: [{ role: 'user', content: '開始。' }], meta: { attempt: 1 }, ...o })
/** 收完整個串流；丟錯時 got 裡還有前面收到的 */
export async function collect(p: Provider, r: AiRequest = ask(), signal: AbortSignal = new AbortController().signal, got: AiEvent[] = []): Promise<AiEvent[]> {
  for await (const ev of p.request(r, signal)) got.push(ev)
  return got
}
export const words = (evs: AiEvent[]): string => evs.map((e) => (e.type === 'text' ? e.text : '')).join('')
export const doneOf = (evs: AiEvent[]) => evs.find((e): e is Extract<AiEvent, { type: 'done' }> => e.type === 'done')

const ev = (data: unknown, name?: string): string => `${name ? `event: ${name}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`
/** OpenAI 格式的一段 */
export const chatPart = (text: string, finish: string | null = null): string => ev({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'gpt-test', choices: [{ index: 0, delta: text ? { content: text } : {}, finish_reason: finish }] })
export const chatEnd = ev('[DONE]')
export const chatRaw = ev
/** Gemini 格式的一段 */
export const gemPart = (text: string, finish?: string): string => ev({ candidates: [{ content: { parts: text ? [{ text }] : [] }, ...(finish ? { finishReason: finish } : {}) }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 } })
/** Anthropic 格式的開頭、一段字、結尾 */
export const claudeStart = ev({ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, usage: { input_tokens: 5, output_tokens: 1 } } }, 'message_start')
  + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, 'content_block_start')
export const claudePart = (text: string): string => ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }, 'content_block_delta')
export const claudeEnd = ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }, 'message_delta') + ev({ type: 'message_stop' }, 'message_stop')

/** 只有一個檔的壓縮檔（NovelAI 回的那種）。method 0 不壓縮、8 是 deflate；data 是已經壓好的位元組 */
export function zipOf(data: Uint8Array, method: 0 | 8 = 0): Uint8Array {
  const u16 = (n: number): number[] => [n & 255, (n >> 8) & 255]
  const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16(n >>> 16)]
  const name = [97]
  const local = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u32(0), ...u32(0), ...u32(data.length), ...u32(data.length), ...u16(1), ...u16(0), ...name, ...data]
  const central = [...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u32(0), ...u32(0), ...u32(data.length), ...u32(data.length), ...u16(1), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...name]
  return new Uint8Array([...local, ...central, ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(1), ...u16(1), ...u32(central.length), ...u32(local.length), ...u16(0)])
}
export const deflate = async (b: Uint8Array): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
