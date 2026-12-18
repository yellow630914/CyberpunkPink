// 服務商的錯誤分類（M7-ai-core 第 1 項的表）。照 SDK 的錯誤類別與 HTTP 狀態碼分，種類不比對錯誤訊息的文字；只有畫面的字（0ka）會看訊息認出用量上限並附服務商原句。
// 兩家 SDK（@anthropic-ai/sdk、openai）的 APIError 都有 status、headers、error（回應的 JSON 本文）；這裡只讀這幾個欄位，不 import SDK。

import { AiError } from '@engine/src'
import { connectionHint } from './connectionHint'

export interface ClassifyOpts {
  signal?: AbortSignal
  baseUrl?: string
  pageProtocol: string
  /** 金鑰：出現在錯誤文字裡時蓋掉（不進 log、不進任務鏈列） */
  secret?: string
}

type Rec = Record<string, unknown>
const rec = (v: unknown): Rec | undefined => (v && typeof v === 'object' ? (v as Rec) : undefined)

/** 讀 retry-after（毫秒）：先看 retry-after-ms，再看 retry-after（秒數或日期）。 */
export function retryAfterMs(headers: unknown): number | undefined {
  const get = (k: string): string | undefined => {
    const h = rec(headers)
    if (!h) return undefined
    if (typeof h.get === 'function') {
      const v = (h.get as (k: string) => unknown).call(h, k)
      return typeof v === 'string' ? v : undefined
    }
    const v = h[k] ?? h[k.toLowerCase()]
    return typeof v === 'string' ? v : undefined
  }
  const ms = get('retry-after-ms')
  if (ms !== undefined && ms.trim() !== '' && Number.isFinite(Number(ms)) && Number(ms) >= 0) return Math.round(Number(ms))
  const s = get('retry-after')
  if (s === undefined || s.trim() === '') return undefined
  if (Number.isFinite(Number(s))) return Number(s) >= 0 ? Math.round(Number(s) * 1000) : undefined
  const at = Date.parse(s)
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now())
}

/** 回應本文裡服務商自己的錯誤類型（Anthropic：error.type；OpenAI：error.type／code）。只在沒有狀態碼的串流錯誤用。 */
function bodyType(e: Rec): string | undefined {
  const body = rec(e.error)
  const inner = rec(body?.error) ?? body
  const t = inner?.type
  return typeof t === 'string' ? t : undefined
}

const redact = (text: string, secret?: string): string => (secret && secret.length >= 4 ? text.split(secret).join('***') : text)

/** 服務商給的原話（放 details，方便看；不拿來分類）。 */
function rawMessage(e: unknown, secret?: string): string {
  const r = rec(e)
  const api = rec(rec(r?.error)?.error) ?? rec(r?.error)
  const m = typeof api?.message === 'string' ? api.message : e instanceof Error ? e.message : String(e)
  return redact(m.trim().slice(0, 400), secret)
}

const STATUS_TEXT: Record<string, string> = {
  auth: '金鑰錯誤或沒有權限（也可能是帳單有問題）',
  bad_request: '請求不被接受（模型名稱、參數或請求大小有問題）',
  rate_limit: '太多請求，或用量到上限了',
  overloaded: '服務暫時不行',
  timeout: '服務逾時',
}

/** 服務商本文說的是用量／額度／上限（看本文的 type／code，認不出再看訊息裡的字）。只用來改畫面上的字，不改錯誤種類。 */
const USAGE_RE = /usage[ _-]?limit|quota|credit|billing|rate[ _-]?limit|spend(ing)?[ _-]?limit|limit (reached|exceeded)|exceeded.*limit|用量|額度|配額|上限/i
function isUsageLimit(e: unknown, message: string): boolean {
  const r = rec(e)
  const body = rec(r?.error)
  const inner = rec(body?.error) ?? body
  const tags = [inner?.type, inner?.code, body?.type, body?.code].filter((v): v is string => typeof v === 'string').join(' ')
  return USAGE_RE.test(tags) || USAGE_RE.test(message)
}

function byStatus(status: number): 'auth' | 'bad_request' | 'rate_limit' | 'overloaded' | 'timeout' {
  if (status === 401 || status === 402 || status === 403) return 'auth'
  if (status === 429) return 'rate_limit'
  if (status === 408) return 'timeout'
  if (status >= 500) return 'overloaded'
  return 'bad_request'
}

/**
 * 把 SDK 丟出來的錯誤變成 AiError。
 * - AiError 原樣；取消（signal 已中斷，或 SDK／fetch 的中斷錯誤）→ cancel。
 * - 有狀態碼：401／402／403 → auth；429 → rate_limit（retry-after 換成毫秒）；408 → timeout；400／404／413／422 與其他 4xx → bad_request；5xx → overloaded。
 * - 沒有狀態碼：串流裡服務商送來的 error 事件看它本文的類型（overloaded_error、rate_limit_error）；其餘（連不到、瀏覽器擋掉、串流中斷）→ network，加一句照網址寫的提示。
 */
export function classifyError(e: unknown, o: ClassifyOpts): AiError {
  if (e instanceof AiError) return e
  const r = rec(e)
  const name = typeof r?.name === 'string' ? r.name : ''
  if (o.signal?.aborted || name === 'APIUserAbortError' || name === 'AbortError') return new AiError('cancel', '取消')
  if (name === 'APIConnectionTimeoutError') return new AiError('timeout', '連線逾時。', [rawMessage(e, o.secret)])
  const status = typeof r?.status === 'number' ? r.status : undefined
  if (status !== undefined) {
    const kind = byStatus(status)
    if (kind !== 'rate_limit' && kind !== 'overloaded' && kind !== 'timeout') {
      const raw = rawMessage(e, o.secret)
      if (raw && isUsageLimit(e, raw)) return new AiError(kind, `金鑰的用量到上限了（HTTP ${status}）：${raw}`, [raw])
      // 認不出原因就把服務商原話附上，不只寫猜的
      if (kind === 'bad_request' && raw) return new AiError(kind, `${STATUS_TEXT[kind]}（HTTP ${status}）。服務商說：${raw}`, [raw])
    }
    return new AiError(kind, `${STATUS_TEXT[kind]}（HTTP ${status}）。`, [rawMessage(e, o.secret)], kind === 'rate_limit' ? { retryAfterMs: retryAfterMs(r?.headers) } : {})
  }
  const t = r ? bodyType(r) : undefined
  if (t === 'overloaded_error' || t === 'api_error') return new AiError('overloaded', `${STATUS_TEXT.overloaded}。`, [rawMessage(e, o.secret)])
  if (t === 'rate_limit_error') return new AiError('rate_limit', `${STATUS_TEXT.rate_limit}。`, [rawMessage(e, o.secret)])
  return new AiError('network', `連線失敗。${connectionHint(o.baseUrl, o.pageProtocol)}`, [rawMessage(e, o.secret)])
}

/** 載入失敗的說明（0kh）：這是網頁自己的程式檔沒載進來（例如開發中重新打包、網路中斷），請求根本沒送出，不是服務連不上。 */
export const SDK_LOAD_FAILED = '載入失敗：這個服務商的程式檔沒有載進來，請求還沒有送出（不是服務連不上）。重新整理頁面再試一次。'

/**
 * 動態載入服務商的 SDK（0kh）：載入失敗（程式檔 404、網路中斷、開發伺服器重新打包後舊頁面的檔案雜湊換了）照實說「載入失敗」，
 * 不要被當成連不到服務。種類仍歸 network（可以重試；不新增錯誤種類），原話放 details。
 */
export async function loadSdk<T>(load: () => Promise<T>, secret?: string): Promise<T> {
  try {
    return await load()
  } catch (e) {
    throw new AiError('network', SDK_LOAD_FAILED, [rawMessage(e, secret)])
  }
}
