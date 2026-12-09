// 驗收測試：dev/work/M7-ai-providers-g.md（cpp-ui，第 32 張）。Gemini（@google/genai）與 Vertex（快速模式走 SDK、服務帳戶走 fetch 加 WebCrypto 簽 JWT）。
// 全部用注入的 fetch，不連真服務。

import { beforeAll, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import type { AiEvent, AiRequest, Provider, ProviderSource } from '@engine/src'
import { AiError } from '@engine/src'
import { PROVIDERS, loadSources, makeProviders, toProviderSources } from '../../src/ai/providers'
import type { StoredSource } from '../../src/ai/providers'
import { blankConfig, newStoredSource } from '../../src/ai/providers'

type Rec = Record<string, any>

const loaded = vi.hoisted(() => ({ genai: 0 }))
vi.mock('@google/genai', async (importOriginal) => { loaded.genai++; return await importOriginal() })

interface Call { url: string; method: string; body: Rec; headers: Headers; raw: string }
type Reply = (() => Response) | Error
function fakeFetch(...replies: Reply[]): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = []
  let i = 0
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const raw = init?.body instanceof URLSearchParams ? init.body.toString() : typeof init?.body === 'string' ? init.body : ''
    let body: Rec = {}
    try { body = raw && !(init?.body instanceof URLSearchParams) ? JSON.parse(raw) : {} } catch { /* 不是 JSON */ }
    const headers = new Headers()
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, unknown>)) if (v !== undefined && v !== null) headers.set(k, String(v))
    if (init?.headers instanceof Headers) init.headers.forEach((v, k) => headers.set(k, v))
    calls.push({ url, method: init?.method ?? 'GET', body, headers, raw })
    const r = replies[Math.min(i++, replies.length - 1)]!
    if (r instanceof Error) throw r
    return r()
  }
  return { fetch: f as typeof fetch, calls }
}
const sse = (chunks: unknown[]): string => chunks.map((c) => `data: ${JSON.stringify(c)}\r\n\r\n`).join('')
const stream = (text: string) => () => new Response(text, { status: 200, headers: { 'content-type': 'text/event-stream' } })
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

interface GemOpts { text?: string[]; thoughts?: string[]; finish?: string; usage?: Rec; model?: string; blockReason?: string; call?: { name: string; args: Rec } }
function gem(o: GemOpts = {}): string {
  const parts = (p: Rec[], finish?: string): Rec => ({ candidates: [{ content: { role: 'model', parts: p }, ...(finish ? { finishReason: finish } : {}) }], modelVersion: o.model ?? 'gemini-test' })
  const out: unknown[] = []
  for (const t of o.thoughts ?? []) out.push(parts([{ text: t, thought: true }]))
  for (const t of o.text ?? ['好']) out.push(parts([{ text: t }]))
  if (o.call) out.push(parts([{ functionCall: o.call }]))
  out.push({ ...parts([{ text: '' }], o.finish ?? 'STOP'), usageMetadata: o.usage ?? { promptTokenCount: 20, candidatesTokenCount: 7, thoughtsTokenCount: 3, cachedContentTokenCount: 5 } })
  if (o.blockReason) return sse([{ promptFeedback: { blockReason: o.blockReason }, usageMetadata: { promptTokenCount: 4 } }])
  return sse(out)
}

const req = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 'narrate', system: '你是旁白。', messages: [{ role: 'user', content: '開始。' }], meta: { attempt: 1 }, ...o })
async function collect(p: Provider, r: AiRequest = req(), signal: AbortSignal = new AbortController().signal): Promise<AiEvent[]> {
  const out: AiEvent[] = []
  for await (const ev of p.request(r, signal)) out.push(ev)
  return out
}
async function failure(p: Provider, r: AiRequest = req()): Promise<AiError> {
  try { await collect(p, r) } catch (e) { expect(e).toBeInstanceOf(AiError); return e as AiError }
  throw new Error('應該丟 AiError')
}
const doneOf = (evs: AiEvent[]) => evs.find((e) => e.type === 'done') as Extract<AiEvent, { type: 'done' }>
const textOf = (evs: AiEvent[]) => evs.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')
const thinkOf = (evs: AiEvent[]) => evs.filter((e) => e.type === 'thinking').map((e) => (e as { text: string }).text).join('')

const GEM: ProviderSource = { name: 'g', provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIza-test-key' }
const GEM3: ProviderSource = { ...GEM, model: 'gemini-3-pro-preview' }
const VEX_KEY: ProviderSource = { name: 'v', provider: 'vertex', model: 'gemini-2.5-flash', apiKey: 'vertex-express-key' }
const gemWith = (f: { fetch: typeof fetch }, src = GEM) => makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).gemini!(src)

// ---- 服務帳戶（測試現產一把 RSA 金鑰） ----
let SA_JSON = ''
let SA_PUBLIC: Parameters<typeof webcrypto.subtle.verify>[1]
let SA_PRIVATE_PEM = ''
beforeAll(async () => {
  const pair = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  SA_PUBLIC = pair.publicKey
  const pkcs8 = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64')
  SA_PRIVATE_PEM = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`
  SA_JSON = JSON.stringify({ type: 'service_account', client_email: 'bot@proj-1.iam.gserviceaccount.com', private_key: SA_PRIVATE_PEM, project_id: 'proj-1' })
})
const VEX_SA = (): ProviderSource => ({ name: 'vs', provider: 'vertex', model: 'gemini-2.5-pro', apiKey: SA_JSON })
const tokenReply = (expiresIn = 3600, token = 'ya29.token') => json(200, { access_token: token, expires_in: expiresIn, token_type: 'Bearer' })
const decodeB64 = (s: string) => JSON.parse(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))

// 延後載入：要排在所有會呼叫 request() 的測試之前
describe('延後載入', () => {
  it('建好服務商、沒呼叫 request() 之前，@google/genai 沒被載入；呼叫之後才載入', async () => {
    const f = fakeFetch(stream(gem()))
    const providers = makeProviders({ fetch: f.fetch })
    const g = providers.gemini!(GEM)
    providers.vertex!(VEX_KEY)
    expect(loaded.genai).toBe(0)
    await collect(g)
    expect(loaded.genai).toBe(1)
  })
})

describe('Gemini（SDK）', () => {
  it('文字與思考分流、用量四欄、模型名取回應的', async () => {
    const f = fakeFetch(stream(gem({ thoughts: ['想'], text: ['你', '好'], model: 'gemini-2.5-flash-002' })))
    const evs = await collect(gemWith(f))
    expect(textOf(evs)).toBe('你好')
    expect(thinkOf(evs)).toBe('想')
    const d = doneOf(evs)
    expect(d.stop).toBe('end')
    expect(d.usage).toEqual({ input: 15, output: 10, cacheRead: 5, cacheWrite: 0 })
    expect(d.model).toBe('gemini-2.5-flash-002')
  })

  it('請求：網址、金鑰標頭、system、安全設定最寬、不重試', async () => {
    const f = fakeFetch(stream(gem()))
    await collect(gemWith(f), req({ system: '規則', params: { temperature: 0.7, topP: 0.9, topK: 40, maxTokens: 1234 } }))
    expect(f.calls).toHaveLength(1)
    const c = f.calls[0]!
    expect(c.url).toContain('generativelanguage.googleapis.com')
    expect(c.url).toContain('gemini-2.5-flash:streamGenerateContent')
    expect(c.headers.get('x-goog-api-key')).toBe('AIza-test-key')
    expect(c.body.systemInstruction.parts[0].text).toBe('規則')
    expect(c.body.contents).toEqual([{ role: 'user', parts: [{ text: '開始。' }] }])
    expect(c.body.generationConfig).toMatchObject({ temperature: 0.7, topP: 0.9, topK: 40, maxOutputTokens: 1234 })
    const s = c.body.safetySettings as Array<{ category: string; threshold: string }>
    expect(s.map((x) => x.category)).toEqual(expect.arrayContaining(['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']))
    expect(s.every((x) => x.threshold === 'BLOCK_NONE')).toBe(true)
  })

  it('提示詞原樣送：不加詞表、不改寫（含玩家輸入裡的敏感字）', async () => {
    const f = fakeFetch(stream(gem()))
    const wild = '任何字都照送 <script> 暴力 性 毒品'
    await collect(gemWith(f), req({ system: wild, messages: [{ role: 'user', content: wild }] }))
    expect(f.calls[0]!.body.systemInstruction.parts[0].text).toBe(wild)
    expect(f.calls[0]!.body.contents[0].parts[0].text).toBe(wild)
  })

  it('最後一則不是 user 時補「請繼續。」（不送預填）；assistant 變 model', async () => {
    const f = fakeFetch(stream(gem()))
    await collect(gemWith(f), req({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }))
    const c = f.calls[0]!.body.contents
    expect(c.map((x: Rec) => x.role)).toEqual(['user', 'model', 'user'])
  })

  it('思考設定：2.5 用 thinkingBudget、3 用 thinkingLevel；任務的 effort 優先；showThinking 關就不要摘要', async () => {
    const f = fakeFetch(stream(gem()))
    await collect(gemWith(f, { ...GEM, options: { reasoning: 'low' } }), req({ params: { effort: 'high' } }))
    expect(f.calls[0]!.body.generationConfig.thinkingConfig).toEqual({ includeThoughts: true, thinkingBudget: 24576 })
    const f2 = fakeFetch(stream(gem()))
    await collect(gemWith(f2, { ...GEM3, options: { reasoning: 'medium', showThinking: false } }))
    expect(f2.calls[0]!.body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MEDIUM' })
    const f3 = fakeFetch(stream(gem()))
    await collect(gemWith(f3, { ...GEM, options: { reasoning: 'off' } }))
    expect(f3.calls[0]!.body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 })
    const f4 = fakeFetch(stream(gem()))
    await collect(gemWith(f4), req())
    expect(f4.calls[0]!.body.generationConfig.thinkingConfig).toEqual({ includeThoughts: true })
  })

  it('schema：結構化輸出；被 400 拒絕時當場改「只回 JSON」重送一次（0an，不變式 2822），這個來源之後也走「只回 JSON」', async () => {
    const schema = { name: 'out', schema: { type: 'object', properties: { a: { type: 'string' } }, additionalProperties: false } }
    const bad = () => json(400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'schema' } })()
    const f = fakeFetch(stream(gem({ text: ['{}'] })), bad, stream(gem({ text: ['{"a":"x"}'] })), stream(gem({ text: ['{}'] })))
    const providers = makeProviders({ fetch: f.fetch })
    const p = providers.gemini!(GEM)
    await collect(p, req({ schema }))
    expect(f.calls[0]!.body.generationConfig.responseMimeType).toBe('application/json')
    expect(f.calls[0]!.body.generationConfig.responseJsonSchema).toEqual(schema.schema)
    expect(p.supports.structured).toBe(true)
    const evs = await collect(p, req({ schema }))
    expect(evs.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')).toBe('{"a":"x"}')
    expect(f.calls[1]!.body.generationConfig.responseJsonSchema).toEqual(schema.schema)
    expect(f.calls[2]!.body.generationConfig.responseMimeType).toBeUndefined()
    expect(f.calls[2]!.body.systemInstruction.parts[0].text).toContain('JSON')
    expect(providers.gemini!(GEM).supports.structured).toBe(false)
    await collect(providers.gemini!(GEM), req({ schema }))
    expect(f.calls).toHaveLength(4)
    expect(f.calls[3]!.body.generationConfig.responseMimeType).toBeUndefined()
    // 重送也 400：照常丟 bad_request，不再送第三次
    const g = fakeFetch(bad, bad, stream(gem({ text: ['{}'] })))
    const p2 = makeProviders({ fetch: g.fetch }).gemini!(GEM)
    expect((await failure(p2, req({ schema }))).kind).toBe('bad_request')
    expect(g.calls).toHaveLength(2)
  })

  it('tools：functionDeclarations；functionCall 變 tool_call', async () => {
    const f = fakeFetch(stream(gem({ text: [], call: { name: 'roll', args: { n: 2 } } })))
    const evs = await collect(gemWith(f), req({ tools: [{ name: 'roll', description: '擲骰', parameters: { type: 'object', properties: { n: { type: 'number' } } } }] }))
    expect(f.calls[0]!.body.tools[0].functionDeclarations[0]).toMatchObject({ name: 'roll', description: '擲骰' })
    expect(evs.find((e) => e.type === 'tool_call')).toEqual({ type: 'tool_call', id: 'roll', name: 'roll', args: { n: 2 } })
  })

  it('拒絕不丟例外：blockReason 與 finishReason: SAFETY 變 done(refusal)；MAX_TOKENS 變 max_tokens', async () => {
    const a = doneOf(await collect(gemWith(fakeFetch(stream(gem({ blockReason: 'PROHIBITED_CONTENT' }))))))
    expect(a.stop).toBe('refusal')
    expect(a.refusal).toEqual({ category: 'PROHIBITED_CONTENT' })
    const b = doneOf(await collect(gemWith(fakeFetch(stream(gem({ finish: 'SAFETY' }))))))
    expect(b.stop).toBe('refusal')
    expect(b.refusal?.category).toBe('SAFETY')
    expect(doneOf(await collect(gemWith(fakeFetch(stream(gem({ finish: 'MAX_TOKENS' })))))).stop).toBe('max_tokens')
  })

  it('錯誤分類：401、400 API_KEY_INVALID、429 帶 RetryInfo、503、網路錯誤；SDK 沒有重試', async () => {
    const err = (status: number, details?: unknown[]) => json(status, { error: { code: status, message: 'x', status: 'E', ...(details ? { details } : {}) } })
    const cases: Array<[Reply, string]> = [
      [err(401), 'auth'],
      [err(403), 'auth'],
      [err(400, [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }]), 'auth'],
      [err(400), 'bad_request'],
      [err(404), 'bad_request'],
      [err(503), 'overloaded'],
      [new TypeError('fetch failed'), 'network'],
    ]
    for (const [reply, kind] of cases) {
      const f = fakeFetch(reply)
      expect((await failure(gemWith(f))).kind).toBe(kind)
      expect(f.calls).toHaveLength(1)
    }
    const f = fakeFetch(err(429, [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '33s' }]))
    const e = await failure(gemWith(f))
    expect(e.kind).toBe('rate_limit')
    expect(e.retryAfterMs).toBe(33000)
    expect(f.calls).toHaveLength(1)
  })

  it('金鑰不出現在錯誤文字裡', async () => {
    const f = fakeFetch(json(401, { error: { code: 401, message: 'bad key AIza-test-key' } }))
    const e = await failure(gemWith(f))
    expect([e.message, ...e.details].join('\n')).not.toContain('AIza-test-key')
  })

  it('取消：signal 中斷 → cancel', async () => {
    const ac = new AbortController()
    ac.abort()
    const f = fakeFetch(new DOMException('aborted', 'AbortError'))
    try { await collect(gemWith(f), req(), ac.signal) } catch (e) { expect((e as AiError).kind).toBe('cancel'); return }
    throw new Error('應該丟 cancel')
  })

  it('列出模型：只留能 generateContent 的，去掉 models/ 前綴', async () => {
    const f = fakeFetch(json(200, { models: [
      { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
    ] }))
    const ids = await gemWith(f).listModels!({})
    expect(ids).toContain('gemini-2.5-flash')
    expect(ids).not.toContain('embedding-001')
  })
})

describe('Vertex 快速模式（API 金鑰，SDK）', () => {
  it('網址是 aiplatform.googleapis.com；文字與安全設定', async () => {
    const f = fakeFetch(stream(gem({ text: ['嗨'] })))
    const evs = await collect(makeProviders({ fetch: f.fetch }).vertex!(VEX_KEY))
    expect(textOf(evs)).toBe('嗨')
    expect(f.calls[0]!.url).toContain('aiplatform.googleapis.com')
    expect(f.calls[0]!.url).toContain('gemini-2.5-flash:streamGenerateContent')
    expect(f.calls[0]!.body.safetySettings.every((x: Rec) => x.threshold === 'BLOCK_NONE')).toBe(true)
    expect(f.calls[0]!.body.safetySettings.some((x: Rec) => x.category === 'HARM_CATEGORY_CIVIC_INTEGRITY')).toBe(false)
    expect(f.calls).toHaveLength(1)
  })

  it('不能列出模型：bad_request 並說明', async () => {
    const e = await makeProviders({ fetch: fakeFetch(json(200, {})).fetch }).vertex!(VEX_KEY).listModels!({}).catch((x) => x as AiError)
    expect(e).toBeInstanceOf(AiError)
    expect((e as AiError).kind).toBe('bad_request')
  })
})

describe('Vertex 服務帳戶（fetch 加 WebCrypto）', () => {
  it('簽的 JWT：標頭、內容、RS256 簽章都對；換 token 的請求格式對', async () => {
    const f = fakeFetch(tokenReply(), stream(gem({ text: ['好'] })))
    const evs = await collect(makeProviders({ fetch: f.fetch, now: () => 1_700_000_000_000 }).vertex!(VEX_SA()))
    expect(textOf(evs)).toBe('好')
    const t = f.calls[0]!
    expect(t.url).toBe('https://oauth2.googleapis.com/token')
    expect(t.method).toBe('POST')
    const form = new URLSearchParams(t.raw)
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer')
    const [h, p, s] = form.get('assertion')!.split('.') as [string, string, string]
    expect(decodeB64(h)).toEqual({ alg: 'RS256', typ: 'JWT' })
    expect(decodeB64(p)).toEqual({ iss: 'bot@proj-1.iam.gserviceaccount.com', scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: 1_700_000_000, exp: 1_700_003_600 })
    const ok = await webcrypto.subtle.verify('RSASSA-PKCS1-v1_5', SA_PUBLIC, Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), new TextEncoder().encode(`${h}.${p}`))
    expect(ok).toBe(true)
  })

  it('呼叫 Vertex：網址帶專案與區域、Bearer token、請求是 REST 的形狀、安全設定最寬', async () => {
    const f = fakeFetch(tokenReply(3600, 'ya29.abc'), stream(gem()))
    await collect(makeProviders({ fetch: f.fetch }).vertex!({ ...VEX_SA(), options: { region: 'europe-west4' } }), req({ system: '規則', params: { maxTokens: 99 } }))
    const c = f.calls[1]!
    expect(c.url).toBe('https://europe-west4-aiplatform.googleapis.com/v1/projects/proj-1/locations/europe-west4/publishers/google/models/gemini-2.5-pro:streamGenerateContent?alt=sse')
    expect(c.headers.get('authorization')).toBe('Bearer ya29.abc')
    expect(c.body.systemInstruction.parts[0].text).toBe('規則')
    expect(c.body.generationConfig.maxOutputTokens).toBe(99)
    expect(c.body.safetySettings.every((x: Rec) => x.threshold === 'BLOCK_NONE')).toBe(true)
  })

  it('預設區域 us-central1；global 用沒有區域前綴的網址', async () => {
    const f = fakeFetch(tokenReply(), stream(gem()), stream(gem()))
    const p = makeProviders({ fetch: f.fetch }).vertex!
    await collect(p(VEX_SA()))
    expect(f.calls[1]!.url).toContain('https://us-central1-aiplatform.googleapis.com/v1/projects/proj-1/locations/us-central1/')
    await collect(p({ ...VEX_SA(), options: { region: 'global' } }))
    expect(f.calls[2]!.url).toContain('https://aiplatform.googleapis.com/v1/projects/proj-1/locations/global/')
  })

  it('token 快取到過期前一分鐘：之前不重換，之後重換', async () => {
    let now = 0
    const f = fakeFetch(tokenReply(3600, 't1'), stream(gem()), stream(gem()), tokenReply(3600, 't2'), stream(gem()))
    const p = makeProviders({ fetch: f.fetch, now: () => now }).vertex!(VEX_SA())
    await collect(p)
    now = 3_539_000 // 到期前 61 秒
    await collect(p)
    expect(f.calls.filter((c) => c.url.includes('oauth2')).length).toBe(1)
    expect(f.calls[2]!.headers.get('authorization')).toBe('Bearer t1')
    now = 3_541_000 // 到期前 59 秒
    await collect(p)
    expect(f.calls.filter((c) => c.url.includes('oauth2')).length).toBe(2)
    expect(f.calls[4]!.headers.get('authorization')).toBe('Bearer t2')
  })

  it('401：清掉快取的 token，下一次重換；錯誤是 auth', async () => {
    const f = fakeFetch(tokenReply(3600, 't1'), json(401, { error: { code: 401, message: 'expired' } }), tokenReply(3600, 't2'), stream(gem()))
    const p = makeProviders({ fetch: f.fetch }).vertex!(VEX_SA())
    expect((await failure(p)).kind).toBe('auth')
    await collect(p)
    expect(f.calls.filter((c) => c.url.includes('oauth2')).length).toBe(2)
    expect(f.calls[3]!.headers.get('authorization')).toBe('Bearer t2')
  })

  it('換 token 失敗（400 invalid_grant）→ auth，錯誤裡沒有私鑰；其他錯誤照狀態碼', async () => {
    const e = await failure(makeProviders({ fetch: fakeFetch(json(400, { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' })).fetch }).vertex!(VEX_SA()))
    expect(e.kind).toBe('auth')
    expect([e.message, ...e.details].join('\n')).not.toContain('PRIVATE KEY')
    expect((await failure(makeProviders({ fetch: fakeFetch(json(503, {})).fetch }).vertex!(VEX_SA()))).kind).toBe('overloaded')
  })

  it('JSON 壞掉、欄位不全、私鑰讀不出來 → auth，訊息不含私鑰', async () => {
    const f = fakeFetch(tokenReply())
    const p = makeProviders({ fetch: f.fetch }).vertex!
    expect((await failure(p({ ...VEX_SA(), apiKey: '{ 壞掉' }))).kind).toBe('auth')
    expect((await failure(p({ ...VEX_SA(), apiKey: JSON.stringify({ client_email: 'a@b' }) }))).kind).toBe('auth')
    const bad = await failure(p({ ...VEX_SA(), apiKey: JSON.stringify({ client_email: 'a@b', project_id: 'x', private_key: '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----' }) }))
    expect(bad.kind).toBe('auth')
    expect(f.calls).toHaveLength(0)
  })

  it('串流裡的 refusal 與用量照 Gemini 的規則；JSON 的 private_key 不出現在任何請求的網址或標頭', async () => {
    const f = fakeFetch(tokenReply(), stream(gem({ finish: 'PROHIBITED_CONTENT' })))
    const d = doneOf(await collect(makeProviders({ fetch: f.fetch }).vertex!(VEX_SA())))
    expect(d.stop).toBe('refusal')
    for (const c of f.calls) expect(c.url + [...c.headers.values()].join('')).not.toContain('PRIVATE KEY')
  })

  it('列出模型：翻頁、只留 gemini*、帶 Bearer 與專案標頭', async () => {
    const f = fakeFetch(
      tokenReply(),
      json(200, { publisherModels: [{ name: 'publishers/google/models/gemini-2.5-pro' }, { name: 'publishers/google/models/imagen-4' }], nextPageToken: 'p2' }),
      json(200, { publisherModels: [{ name: 'publishers/google/models/gemini-2.5-flash' }] }),
    )
    const ids = await makeProviders({ fetch: f.fetch }).vertex!(VEX_SA()).listModels!({})
    expect(ids).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro'])
    expect(f.calls[1]!.url).toContain('us-central1-aiplatform.googleapis.com/v1beta1/publishers/google/models')
    expect(f.calls[1]!.headers.get('x-goog-user-project')).toBe('proj-1')
    expect(f.calls[2]!.url).toContain('pageToken=p2')
  })

  it('schema 與 tools：服務帳戶路徑也送', async () => {
    const f = fakeFetch(tokenReply(), stream(gem({ text: ['{}'] })))
    await collect(makeProviders({ fetch: f.fetch }).vertex!(VEX_SA()), req({ schema: { name: 's', schema: { type: 'object' } }, tools: [{ name: 't', description: 'd', parameters: { type: 'object' } }] }))
    expect(f.calls[1]!.body.generationConfig.responseJsonSchema).toEqual({ type: 'object' })
    expect(f.calls[1]!.body.tools[0].functionDeclarations[0].name).toBe('t')
  })
})

describe('登記與來源', () => {
  it('PROVIDERS 有 gemini 與 vertex', () => {
    expect(PROVIDERS.gemini).toBeTypeOf('function')
    expect(PROVIDERS.vertex).toBeTypeOf('function')
  })

  it('Vertex 的來源攤平時帶 region；新建預設模型', () => {
    const s: StoredSource = { name: 'v', provider: 'vertex', configs: { vertex: { apiKey: 'k', model: 'gemini-2.5-flash', region: 'asia-east1' } } }
    expect(toProviderSources([s])[0]!.options).toMatchObject({ region: 'asia-east1' })
    expect(blankConfig('gemini').model).toBe('gemini-flash-latest')
    expect(newStoredSource('x', 'vertex').configs.vertex!.model).toBe('gemini-2.5-flash')
    expect(loadSources(null)).toEqual([])
  })
})
