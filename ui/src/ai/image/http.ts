// 生圖服務共用的小東西：錯誤分類（和文字的服務商同一張表）、等待的上限、位元組與 base64 的轉換、是不是圖片格式。不 import 任何 SDK。
// H5：這裡不看、不改提示詞；引擎組好什麼就原樣送。

import { AiError, MaybePaidError } from '@engine/src'
import type { ImageRef, ImageRenderOpts } from '@engine/src'
import { pageProtocolNow } from '../providers/connectionHint'
import { classifyError } from '../providers/errors'

/** 測試注入用：假的 fetch 與網頁的協定（連不上時的提示要看）。沒給用全域的。 */
export interface ImageDeps {
  fetch?: typeof fetch
  pageProtocol?: string
  /** ComfyUI 輪詢用（測試換成不等的）：等 ms 毫秒，signal 中斷就丟出中斷錯誤 */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  /** ComfyUI 每隔幾毫秒問一次 /history（預設 1000） */
  pollMs?: number
  /** ComfyUI 最多等幾毫秒（預設 10 分鐘） */
  timeoutMs?: number
  /** OpenAI 的遮罩轉換（測試換成假的；預設用畫布）：白色要重畫 → 透明要重畫 */
  convertMask?: (bytes: Uint8Array, mime: string) => Promise<{ bytes: Uint8Array; mime: string }>
}

export interface CallCtx {
  deps: ImageDeps
  baseUrl?: string
  secret?: string
  signal: AbortSignal
}

/** NovelAI、OpenAI 一張圖最多等多久（送出到拿到圖；W1）。 */
export const IMAGE_TIMEOUT_MS = 5 * 60_000

/**
 * 服務已經回了 2xx（多半已經畫好、收了費）之後讀圖的那一段：任何失敗都歸「請求不被接受」（引擎不自動重送），原因寫清楚。取消照舊。
 * what 是失敗時的第一句。
 */
export async function afterAccepted<T>(c: CallCtx, what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    if (c.signal.aborted) throw classifyError(e, ctxOf(c))
    if (e instanceof AiError && e.kind === 'bad_request') throw e
    const cause = classifyError(e, ctxOf(c))
    throw new AiError('bad_request', `${what}沒有自動重送（服務可能已經收費），要再畫請按「重試」。`, [cause.message, ...cause.details])
  }
}

/** 回應本文裡服務自己寫的錯誤原話（有些轉接服務用 200 回錯誤）；沒有是 undefined。金鑰蓋掉。 */
export function serviceMessage(body: unknown, secret?: string): string | undefined {
  if (!body || typeof body !== 'object') return undefined
  const r = body as { error?: unknown; message?: unknown }
  const nested = r.error && typeof r.error === 'object' ? (r.error as { message?: unknown }).message : r.error
  const text = typeof nested === 'string' ? nested : typeof r.message === 'string' ? r.message : ''
  const clean = secret && secret.length >= 4 ? text.split(secret).join('***') : text
  return clean.trim().slice(0, 400) || undefined
}

/** 打一次請求（不重試：重試由引擎的佇列做）。不是 2xx 就依狀態碼丟 AiError；連不到、中斷也分類後丟出。 */
export async function send(url: string, init: RequestInit, c: CallCtx): Promise<Response> {
  const f = c.deps.fetch ?? globalThis.fetch.bind(globalThis)
  let res: Response
  try {
    res = await f(url, { ...init, signal: c.signal })
  } catch (e) {
    throw classifyError(e, ctxOf(c))
  }
  if (res.ok) return res
  let text = ''
  try { text = await res.text() } catch { /* 讀不到本文就只用狀態碼 */ }
  throw classifyError(failure(res, text), ctxOf(c))
}

/**
 * 送生圖的請求給照張數收費的服務（OpenAI、NovelAI）。送出後斷線、或服務回 5xx 時，圖可能已經畫好、收了費：引擎不自動重送，玩家自己按重試。
 * 服務明說太忙的（429 限流、503 與 529 過載）沒有畫，照舊自動重送。
 */
export async function sendPaid(url: string, init: RequestInit, c: CallCtx): Promise<Response> {
  let status: number | undefined
  const f = c.deps.fetch ?? globalThis.fetch.bind(globalThis)
  const watched: typeof fetch = async (...a) => { const res = await f(...a); status = res.status; return res }
  try {
    return await send(url, init, { ...c, deps: { ...c.deps, fetch: watched } })
  } catch (e) {
    if (!(e instanceof AiError) || (e.kind !== 'network' && e.kind !== 'overloaded') || status === 503 || status === 529) throw e
    throw new MaybePaidError(e.kind, `${e.message}圖可能已經畫好、收了費，所以沒有自動重送；要再畫請按「重試」。`, e.details)
  }
}

export const ctxOf = (c: CallCtx) => ({ signal: c.signal, baseUrl: c.baseUrl, pageProtocol: c.deps.pageProtocol ?? pageProtocolNow(), secret: c.secret })

/** 把失敗的回應變成 classifyError 讀得懂的樣子：status、headers、error（本文）。 */
export function failure(res: Response, text: string): Error {
  let body: unknown
  try { body = JSON.parse(text) } catch { body = undefined }
  const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined
  const error = rec && rec.error && typeof rec.error === 'object' ? rec : { error: { message: typeof rec?.message === 'string' ? rec.message : text.trim().slice(0, 300) } }
  return Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, headers: res.headers, error })
}

/** 在 render 的外面包一層：任何丟出來的東西都變成 AiError。 */
export async function guarded<T>(fn: () => Promise<T>, c: CallCtx): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    throw classifyError(e, ctxOf(c))
  }
}

export async function bytesOf(data: unknown): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (typeof Blob !== 'undefined' && data instanceof Blob) return new Uint8Array(await data.arrayBuffer())
  throw new AiError('bad_request', '底圖的格式不認得。')
}

export function toBase64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromBase64(text: string): Uint8Array {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/** 讀請求裡指到的圖（init、mask、refs）。 */
export async function loaded(o: ImageRenderOpts, ref: ImageRef): Promise<{ bytes: Uint8Array; mime: string }> {
  if (!o.load) throw new AiError('bad_request', '這個請求要用到底圖，但沒有讀圖的方法。')
  const got = await o.load(ref)
  if (!got) throw new AiError('bad_request', '找不到要用的底圖。')
  return { bytes: await bytesOf(got.data), mime: got.mime ?? (typeof Blob !== 'undefined' && got.data instanceof Blob && got.data.type ? got.data.type : 'image/png') }
}

export const isPng = (b: Uint8Array): boolean => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47

/** 照檔頭認圖片格式（只看格式，不看內容）；不是瀏覽器顯示得出來的圖片檔回 null。 */
export function imageMimeOf(b: Uint8Array): string | null {
  const at = (i: number, text: string): boolean => [...text].every((ch, k) => b[i + k] === ch.charCodeAt(0))
  if (isPng(b)) return 'image/png'
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 12 && at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp'
  if (b.length > 6 && (at(0, 'GIF87a') || at(0, 'GIF89a'))) return 'image/gif'
  if (b.length > 12 && at(4, 'ftyp') && (at(8, 'avif') || at(8, 'avis'))) return 'image/avif'
  if (b.length > 26 && at(0, 'BM')) return 'image/bmp'
  return null
}
