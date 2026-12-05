// 三家服務商共用的小東西。不 import 任何 SDK（SDK 只在 request() 裡才 await import）。

import type { ProviderSource, TaskEffort } from '@engine/src'
import { TASK_EFFORTS } from '@engine/src'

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

/** 沒有 schema 能用時，改成「只回 JSON」的提示（再由引擎解析、驗證）。 */
export function jsonOnlyHint(schema: { name: string; schema: Record<string, unknown> }): string {
  return `只回一個 JSON 物件，不要加說明、不要用程式碼區塊。格式要符合這個 JSON Schema（${schema.name}）：\n${JSON.stringify(schema.schema)}`
}

export const DEFAULT_MAX_TOKENS = 64000
