// 三家服務商共用的小東西。不 import 任何 SDK（SDK 只在 request() 裡才 await import）。

import type { AiError, AiEvent, AiMessage, AiRequest, ProviderSource, TaskEffort } from '@engine/src'
import { MAX_CACHE_BREAKPOINTS, TASK_EFFORTS } from '@engine/src'

/** 測試注入用：假的 fetch 與網頁的協定（連不上時的提示要看）。沒給用全域的。 */
export interface ProviderDeps {
  fetch?: typeof fetch
  pageProtocol?: string
  /** 現在的時間（毫秒）；Vertex 服務帳戶的 token 快取與 JWT 用。測試注入；沒給用 Date.now */
  now?: () => number
}

/** 「這個來源不支援結構化輸出」的旗標：同一個 makeProviders 的工廠共用。 */
export type UnstructuredSet = Set<string>

export const sourceKey = (s: Pick<ProviderSource, 'name' | 'provider' | 'model' | 'baseUrl'>): string => `${s.provider}|${s.name}|${s.model}|${s.baseUrl ?? ''}`

export type ReasoningLevel = 'off' | TaskEffort

/** 來源的 options 裡讀一個欄位（引擎不解讀 options，這裡自己驗型別）。 */
export function optionOf<T extends string>(source: ProviderSource, key: string, allowed: readonly T[]): T | undefined {
  const v = source.options?.[key]
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined
}

/** 思考深度：任務的 params.effort 優先，沒有才用來源的 reasoning（可以是 off），都沒有就是 undefined（不送）。 */
export function reasoningOf(source: ProviderSource, effort: TaskEffort | undefined): ReasoningLevel | undefined {
  if (effort) return effort
  return optionOf(source, 'reasoning', ['off', ...TASK_EFFORTS] as const)
}

/** 顯示思考：沒寫是開。 */
export const showThinkingOf = (source: ProviderSource): boolean => source.options?.showThinking !== false

/** 串流（M7-live-text）：沒寫是開。關掉時服務商送不串流的請求，整段回來之後照同樣的事件順序（思考、正文、工具、結束）交給引擎。 */
export const streamOf = (source: ProviderSource): boolean => source.options?.stream !== false

/** 把一次拿到的整段回應包成只有一段的串流（Gemini、Vertex 的解讀共用串流的那一份）。 */
export async function* once<T>(value: T): AsyncGenerator<T> {
  yield value
}

/**
 * 帶 schema 的請求（0an；PROMPTS 2.13「不支援結構化輸出時」）：先用結構化輸出送；還沒收到任何事件就被 HTTP 400 拒絕（bad_request）時，
 * 這個來源記成「不支援結構化輸出」，**當場**改「只回 JSON」的提示再送一次（只一次；再失敗就照常丟那一次的錯誤，不換回結構化）。
 * 請求沒帶 schema、或這個來源已經記成不支援時，照原本送一次。四家服務商（Anthropic、OpenAI 與相容服務、Gemini、Vertex）共用。
 * - run(structured)：送一次請求的串流（structured 是 false 時本文不帶 schema、system 接 jsonOnlyHint）
 * - classify：把丟出來的東西換成 AiError（HTTP 狀態碼另外從原本的例外讀）
 */
export async function* withSchemaFallback(
  req: Pick<AiRequest, 'schema'>, key: string, unstructured: UnstructuredSet,
  run: (structured: boolean) => AsyncIterable<AiEvent>, classify: (e: unknown) => AiError,
): AsyncGenerator<AiEvent> {
  const structured = !unstructured.has(key)
  let yielded = false
  try {
    // alive（待修 #32）不算收到東西：只是連線還活著
    for await (const ev of run(structured)) { if (ev.type !== 'alive') yielded = true; yield ev }
    return
  } catch (e) {
    const err = classify(e)
    const status = (e as { status?: unknown } | null)?.status
    if (!req.schema || !structured || yielded || err.kind !== 'bad_request' || status !== 400) throw err
    unstructured.add(key)
  }
  try {
    yield* run(false)
  } catch (e) {
    throw classify(e)
  }
}

/** 沒有 schema 能用時，改成「只回 JSON」的提示（再由引擎解析、驗證）。 */
export function jsonOnlyHint(schema: { name: string; schema: Record<string, unknown> }): string {
  return `只回一個 JSON 物件，不要加說明、不要用程式碼區塊。格式要符合這個 JSON Schema（${schema.name}）：\n${JSON.stringify(schema.schema)}`
}

export const DEFAULT_MAX_TOKENS = 64000

type Block = Record<string, unknown>

/** user 訊息的 parts 轉成內容陣列：每一段一個 text 區塊，cache 的那一段加 cache_control（不帶 ttl；ttl 只加在 system）。 */
export function userBlocks(m: Pick<AiMessage, 'parts'>): Block[] | null {
  if (!m.parts || m.parts.length === 0) return null
  return m.parts.filter((p) => p.text !== '').map((p) => (p.cache ? { type: 'text', text: p.text, cache_control: { type: 'ephemeral' } } : { type: 'text', text: p.text }))
}

let warned = false
/**
 * 整份請求標了 cache_control 的區塊不超過引擎的 MAX_CACHE_BREAKPOINTS：照順序（system 先、再 messages）多的從後面拿掉，主控台警告一次。
 * 就地改。傳進來的是 system 區塊的陣列與組好的 messages（content 是陣列的才看）。
 */
export function capCacheBreakpoints(system: Block[] | undefined, messages: Array<{ content?: unknown }>, max = MAX_CACHE_BREAKPOINTS): void {
  const marked: Block[] = []
  const take = (blocks: unknown): void => {
    if (!Array.isArray(blocks)) return
    for (const b of blocks as Block[]) if (b && typeof b === 'object' && 'cache_control' in b) marked.push(b)
  }
  take(system)
  for (const m of messages) take(m.content)
  if (marked.length <= max) return
  for (const b of marked.slice(max)) delete b.cache_control
  if (!warned) { warned = true; console.warn(`cache_control 超過 ${max} 個，後面的已拿掉。`) }
}

/** 串流收完卻沒有任何結束記號時的句子（S6-10；引擎照常重試，最後還是這樣就留著收到的字）。 */
export const CUT_STREAM = '串流中斷：沒有收到結束的記號。這個服務如果每次都這樣，到來源設定把串流關掉。'

