// L7 外殼：連線測試的引擎那一半（PROMPTS 2.13、5.11 的 connection_test；M7-ai-core 第 6 項）。
// 設定頁的「測試連線」按鈕：拿一個服務商（ProviderHub 之外，由介面用工廠建好）依序測三項：一般的文字、結構化輸出、工具調用。
// 不經過 runTask：不記進任務鏈、不算進用量、不重試、不換備用模型。

import type { AiErrorKind, AiEvent, AiRequest, Provider, ToolDef } from './provider'
import { AiError } from './provider'
import { parseJsonLoose } from './tasks'

/** 連線測試請求的任務 id（服務商與探針看得到；不在 TaskRegistry 裡）。 */
export const CONNECTION_TEST_TASK = 'connection_test'
/** 每一項的輸出長度上限（ElondiaRPG 的連線測試也是 256；太小的值在會思考的模型上會被截斷）。 */
export const CONNECTION_TEST_MAX_TOKENS = 256
/** 每一項最多等多久（毫秒）；超過算 timeout。 */
export const CONNECTION_TEST_TIMEOUT_MS = 60_000

/** 結構化輸出那一項用的極小 schema。 */
export const CONNECTION_TEST_SCHEMA = {
  name: 'connection_test',
  schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
} as const

/** 工具調用那一項用的假工具。 */
export const CONNECTION_TEST_TOOL: ToolDef = {
  name: 'ping',
  description: '連線測試：請呼叫這個工具，不需要參數。',
  parameters: { type: 'object', properties: {}, additionalProperties: false },
}

export interface ConnectionCheck {
  ok: boolean
  /** 花了多久（毫秒，照 o.now 算） */
  ms: number
  /** 服務商不支援這一項（supports.structured／supports.tools 是 false）：沒有送，不算失敗 */
  skipped?: true
  error?: { kind: AiErrorKind; message: string }
}

export interface ConnectionReport {
  /** 一般的文字：要它回一個字 */
  text: ConnectionCheck
  /** 結構化輸出：給 CONNECTION_TEST_SCHEMA，要回 { ok: boolean } */
  structured: ConnectionCheck
  /** 工具調用：給 CONNECTION_TEST_TOOL，要回 tool_call */
  tools: ConnectionCheck
  /** 第 1 項的 done.model（伺服器實際用的模型）；服務商沒給就沒有 */
  model?: string
}

interface Got {
  text: string
  stop?: string
  model?: string
  toolCalls: string[]
}

function baseRequest(extra: Partial<AiRequest>, content: string): AiRequest {
  return {
    task: CONNECTION_TEST_TASK,
    system: '這是連線測試。照使用者的要求回應，不要多說。',
    messages: [{ role: 'user', content }],
    params: { maxTokens: CONNECTION_TEST_MAX_TOKENS },
    meta: { attempt: 1 },
    ...extra,
  }
}

/** 送一次請求，收完整個串流。逾時、取消、串流中斷照 AiError 的分類丟出。 */
async function send(provider: Provider, req: AiRequest, signal: AbortSignal | undefined, timeoutMs: number): Promise<Got> {
  if (signal?.aborted) throw new AiError('cancel', '取消')
  const ac = new AbortController()
  let timedOut = false
  let rejectAbort: (e: Error) => void = () => {}
  const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
  aborted.catch(() => {})
  const onOuter = () => { ac.abort(); rejectAbort(new AiError('cancel', '取消')) }
  const timer = setTimeout(() => { timedOut = true; ac.abort(); rejectAbort(new AiError('timeout', `超過 ${Math.round(timeoutMs / 1000)} 秒沒有回應`)) }, timeoutMs)
  signal?.addEventListener('abort', onOuter)
  try {
    const it = provider.request(req, ac.signal)[Symbol.asyncIterator]()
    const got: Got = { text: '', toolCalls: [] }
    for (;;) {
      const next = await Promise.race([it.next(), aborted])
      if (next.done) throw new AiError('network', '串流中斷：沒有收到結束的事件')
      const ev: AiEvent = next.value
      if (ev.type === 'text') got.text += ev.text
      else if (ev.type === 'tool_call') got.toolCalls.push(ev.name)
      else if (ev.type === 'done') {
        got.stop = ev.stop
        if (typeof ev.model === 'string' && ev.model !== '') got.model = ev.model
        return got
      }
    }
  } catch (e) {
    if (timedOut && !(e instanceof AiError && e.kind === 'timeout')) throw new AiError('timeout', `超過 ${Math.round(timeoutMs / 1000)} 秒沒有回應`)
    throw e
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onOuter)
  }
}

async function check(o: ConnectionTestOpts, run: () => Promise<void>): Promise<ConnectionCheck> {
  const t0 = o.now()
  try {
    await run()
    return { ok: true, ms: o.now() - t0 }
  } catch (e) {
    const err = e instanceof AiError ? e : new AiError('network', (e as Error)?.message ?? String(e))
    return { ok: false, ms: o.now() - t0, error: { kind: err.kind, message: err.message } }
  }
}

const refused = (got: Got): void => {
  if (got.stop === 'refusal') throw new AiError('refusal', '服務商拒絕了這次請求')
}

export interface ConnectionTestOpts {
  signal?: AbortSignal
  /** 時鐘（毫秒）：算每一項花了多久 */
  now(): number
  /** 每一項最多等多久（預設 CONNECTION_TEST_TIMEOUT_MS） */
  timeoutMs?: number
}

/**
 * 連線測試（PROMPTS 2.13）：依序測三項，每一項都帶 params.maxTokens = 256。
 * 1. text：要它回一個字。收到 done、stop 是 end 或 max_tokens 就算過（會思考的模型可能把 256 用在思考上，仍算連得上）；被拒絕算失敗。
 * 2. structured：給 CONNECTION_TEST_SCHEMA；回應用 parseJsonLoose 讀，要有布林的 ok，否則 format 錯誤。supports.structured 是 false 就 skipped；
 *    送完 supports.structured 變成 false（schema 被拒絕、服務商改「只回 JSON」重送；0an）算 bad_request 失敗。
 * 3. tools：給 CONNECTION_TEST_TOOL；要收到 tool_call，否則 format 錯誤。supports.tools 是 false 就 skipped。
 * 一項失敗不影響下一項；取消之後剩下的各記一個 cancel。永遠不丟錯。
 */
export async function connectionTest(provider: Provider, o: ConnectionTestOpts): Promise<ConnectionReport> {
  const timeoutMs = o.timeoutMs ?? CONNECTION_TEST_TIMEOUT_MS
  let model: string | undefined
  const text = await check(o, async () => {
    const got = await send(provider, baseRequest({}, '只回一個字：好'), o.signal, timeoutMs)
    if (got.model) model = got.model
    refused(got)
  })
  const structured: ConnectionCheck = !provider.supports.structured
    ? { ok: false, ms: 0, skipped: true }
    : await check(o, async () => {
      const got = await send(provider, baseRequest({ schema: { name: CONNECTION_TEST_SCHEMA.name, schema: { ...CONNECTION_TEST_SCHEMA.schema } } }, '回 {"ok": true}'), o.signal, timeoutMs)
      refused(got)
      // 0an：服務商被拒絕之後當場改「只回 JSON」重送，回應照樣拿得到；但送完 supports.structured 變 false 就是結構化輸出被拒絕，這一項算失敗
      if (!provider.supports.structured) throw new AiError('bad_request', '結構化輸出被拒絕：這個來源之後改用「只回 JSON」的提示')
      const raw = parseJsonLoose(got.text) as Record<string, unknown>
      if (typeof raw?.ok !== 'boolean') throw new AiError('format', '結構化輸出少了布林的 ok', ['ok：期望 true 或 false'])
    })
  const tools: ConnectionCheck = !provider.supports.tools
    ? { ok: false, ms: 0, skipped: true }
    : await check(o, async () => {
      const got = await send(provider, baseRequest({ tools: [CONNECTION_TEST_TOOL] }, `請呼叫 ${CONNECTION_TEST_TOOL.name} 這個工具。`), o.signal, timeoutMs)
      refused(got)
      if (!got.toolCalls.includes(CONNECTION_TEST_TOOL.name)) throw new AiError('format', `沒有呼叫 ${CONNECTION_TEST_TOOL.name} 工具`)
    })
  return { text, structured, tools, ...(model ? { model } : {}) }
}
