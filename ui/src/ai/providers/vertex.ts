// Vertex AI 的服務商。兩種接法，看金鑰欄貼的是什麼：
// - API 金鑰（快速模式）：和 Gemini 同一個 SDK（@google/genai，vertexai: true）。
// - 服務帳戶 JSON：用 fetch。瀏覽器的 WebCrypto 用 JSON 裡的私鑰簽 RS256 的 JWT，向 oauth2.googleapis.com 換 access token（快取到過期前），
//   再帶著它呼叫 Vertex。兩個端點都允許瀏覽器跨網域呼叫。JSON、私鑰與 token 都只在這台機器，不進 log、不進錯誤。
// 請求內容與串流的解讀和 Gemini 共用（gemini.ts）。

import type { AiEvent, AiRequest, Provider, ProviderFactory, ProviderSource } from '@engine/src'
import { AiError } from '@engine/src'
import { buildGeminiBody, classifyGoogleError, geminiEvents, sdkStream, wrapRequest } from './gemini'
import type { GeminiChunk } from './gemini'
import { pageProtocolNow } from './connectionHint'
import { once, sourceKey, streamOf } from './common'
import type { ProviderDeps, UnstructuredSet } from './common'

export interface ServiceAccount { client_email: string; private_key: string; project_id: string }

export const VERTEX_DEFAULT_REGION = 'us-central1'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPE = 'https://www.googleapis.com/auth/cloud-platform'
/** 提前這麼久重換 token（毫秒） */
const REFRESH_EARLY_MS = 60_000

/** 金鑰欄貼的是服務帳戶 JSON 時解析出來；不是（API 金鑰）回 undefined；是 JSON 但欄位不全丟 auth。 */
export function parseServiceAccount(text: string | undefined): ServiceAccount | undefined {
  const t = text?.trim()
  if (!t?.startsWith('{')) return undefined
  let j: Partial<ServiceAccount>
  try { j = JSON.parse(t) as Partial<ServiceAccount> } catch { throw new AiError('auth', '服務帳戶的 JSON 讀不出來，請重新貼上整份金鑰檔。') }
  if (typeof j.client_email !== 'string' || typeof j.private_key !== 'string' || typeof j.project_id !== 'string') throw new AiError('auth', '服務帳戶的 JSON 缺少 client_email、private_key 或 project_id。')
  return { client_email: j.client_email, private_key: j.private_key, project_id: j.project_id }
}

export function vertexHost(region: string): string {
  return region === 'global' ? 'https://aiplatform.googleapis.com' : `https://${region}-aiplatform.googleapis.com`
}

/** stream 是 false（來源的串流關掉；M7-live-text）時改走 generateContent：一次回整段 JSON。 */
export function vertexModelUrl(sa: ServiceAccount, region: string, model: string, stream = true): string {
  return `${vertexHost(region)}/v1/projects/${sa.project_id}/locations/${region}/publishers/google/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`
}

const regionOf = (source: ProviderSource): string => (typeof source.options?.region === 'string' && source.options.region.trim() ? source.options.region.trim() : VERTEX_DEFAULT_REGION)

const b64url = (bytes: Uint8Array): string => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const b64urlText = (s: string): string => b64url(new TextEncoder().encode(s))

function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '')
  const bin = atob(body)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

/** 簽一張換 token 用的 JWT（RS256，一小時有效，範圍 cloud-platform）。 */
export async function signServiceJwt(sa: ServiceAccount, nowSec: number): Promise<string> {
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = b64urlText(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }))
  let key: CryptoKey
  try {
    key = await crypto.subtle.importKey('pkcs8', pemToPkcs8(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  } catch {
    throw new AiError('auth', '服務帳戶 JSON 的 private_key 讀不出來，請重新下載金鑰檔。')
  }
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`))
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`
}

/** 帶狀態碼的 HTTP 錯誤（classifyError 讀 status、headers、error）。 */
class HttpError extends Error {
  constructor(public readonly status: number, public readonly headers: Headers, public readonly error: unknown, message: string) { super(message); this.name = 'HttpError' }
}
async function httpError(res: Response): Promise<HttpError> {
  const text = await res.text().catch(() => '')
  let body: unknown
  try { body = JSON.parse(text) } catch { body = undefined }
  return new HttpError(res.status, res.headers, body, text.slice(0, 400))
}

/** access token 的快取（同一個 makeProviders 一份）。 */
export type TokenCache = Map<string, { token: string; until: number }>

async function accessToken(sa: ServiceAccount, deps: ProviderDeps, cache: TokenCache, signal: AbortSignal | undefined): Promise<string> {
  const now = deps.now ?? Date.now
  const hit = cache.get(sa.client_email)
  if (hit && hit.until > now()) return hit.token
  const f = deps.fetch ?? globalThis.fetch.bind(globalThis)
  const res = await f(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await signServiceJwt(sa, Math.floor(now() / 1000)) }),
    ...(signal ? { signal } : {}),
  })
  if (!res.ok) {
    // 換 token 的 400／401 是帳戶或私鑰的問題（invalid_grant 等），算 auth
    const e = await httpError(res)
    throw res.status === 400 || res.status === 401 ? new AiError('auth', `服務帳戶換不到 access token（HTTP ${res.status}）。`, [e.message.replace(sa.private_key, '***')]) : e
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number }
  if (!data.access_token) throw new AiError('auth', '服務帳戶換不到 access token。')
  cache.set(sa.client_email, { token: data.access_token, until: now() + Math.max(0, (data.expires_in ?? 3600) * 1000 - REFRESH_EARLY_MS) })
  return data.access_token
}

async function* sseJson(body: ReadableStream<Uint8Array>): AsyncGenerator<GeminiChunk> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  const dataOf = (event: string): string => event.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')
  for (;;) {
    const { done, value } = await reader.read()
    if (value) buf += decoder.decode(value, { stream: true })
    let m: RegExpExecArray | null
    while ((m = /\r?\n\r?\n/.exec(buf))) {
      const data = dataOf(buf.slice(0, m.index))
      buf = buf.slice(m.index + m[0].length)
      if (data) yield JSON.parse(data) as GeminiChunk
    }
    if (done) break
  }
  const rest = dataOf(buf)
  if (rest) yield JSON.parse(rest) as GeminiChunk
}

async function* serviceStream(source: ProviderSource, sa: ServiceAccount, req: AiRequest, signal: AbortSignal, deps: ProviderDeps, cache: TokenCache, structured: boolean): AsyncGenerator<AiEvent> {
  const b = buildGeminiBody(source, req, { structured })
  const f = deps.fetch ?? globalThis.fetch.bind(globalThis)
  const token = await accessToken(sa, deps, cache, signal)
  const stream = streamOf(source)
  const res = await f(vertexModelUrl(sa, regionOf(source), source.model, stream), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: b.contents,
      ...(b.system ? { systemInstruction: { parts: [{ text: b.system }] } } : {}),
      generationConfig: b.config,
      ...(b.tools ? { tools: b.tools } : {}),
      safetySettings: b.safety,
    }),
    signal,
  })
  if (!res.ok || !res.body) {
    if (res.status === 401) cache.delete(sa.client_email) // token 失效：下一次重換
    throw await httpError(res)
  }
  if (!stream) {
    yield* geminiEvents(once((await res.json()) as GeminiChunk), source)
    return
  }
  yield* geminiEvents(sseJson(res.body), source, true)
}

/** 服務帳戶列模型（Model Garden 的 publishers/google/models，只收 OAuth）。最多翻 5 頁，只留 gemini*。 */
async function listServiceModels(source: ProviderSource, sa: ServiceAccount, deps: ProviderDeps, cache: TokenCache, signal: AbortSignal | undefined): Promise<string[]> {
  const f = deps.fetch ?? globalThis.fetch.bind(globalThis)
  const token = await accessToken(sa, deps, cache, signal)
  const ids = new Set<string>()
  let page = ''
  for (let i = 0; i < 5; i++) {
    const res = await f(`${vertexHost(regionOf(source))}/v1beta1/publishers/google/models?pageSize=100${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, {
      headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': sa.project_id },
      ...(signal ? { signal } : {}),
    })
    if (!res.ok) throw await httpError(res)
    const data = (await res.json()) as { publisherModels?: Array<{ name?: string }>; nextPageToken?: string }
    for (const m of data.publisherModels ?? []) {
      const id = m.name?.split('/').pop()
      if (id && /^gemini/.test(id)) ids.add(id)
    }
    if (!data.nextPageToken) break
    page = data.nextPageToken
  }
  return [...ids].sort()
}

export function makeVertex(deps: ProviderDeps, unstructured: UnstructuredSet): ProviderFactory {
  const cache: TokenCache = new Map()
  return (source: ProviderSource): Provider => {
    const key = sourceKey(source)
    return {
      source,
      get supports() { return { structured: !unstructured.has(key), tools: true } },
      request: wrapRequest(source, deps, unstructured, (req, signal, structured) => {
        const sa = parseServiceAccount(source.apiKey)
        return sa ? serviceStream(source, sa, req, signal, deps, cache, structured) : sdkStream(source, req, signal, deps, structured, { vertexai: true })
      }),
      async listModels({ signal } = {}) {
        try {
          const sa = parseServiceAccount(source.apiKey)
          if (!sa) throw new AiError('bad_request', 'Vertex 的 API 金鑰不能列出模型，請直接輸入模型名稱。')
          return await listServiceModels(source, sa, deps, cache, signal)
        } catch (e) {
          throw classifyGoogleError(e, { signal, pageProtocol: deps.pageProtocol ?? pageProtocolNow(), secret: source.apiKey })
        }
      },
    }
  }
}
