// 真的服務商（M7-ai-providers、M7-ai-providers-g）：Anthropic、OpenAI、相容 OpenAI 的服務、Gemini、Vertex。
// stores/engine.ts 建 Game 時把 PROVIDERS 傳進 GameOptions.providers；引擎自己不 import 任何 SDK。

import type { ProviderFactory, ProviderId } from '@engine/src'
import { makeAnthropic } from './anthropic'
import { makeOpenAi } from './openai'
import { makeGemini } from './gemini'
import { makeVertex } from './vertex'
import type { ProviderDeps, UnstructuredSet } from './common'
import { withTimeout } from '../withTimeout'
import { withOutputScript } from '../../i18n/outputScript'

export * from './sources'
export * from './claudeModels'
export * from './presets'
export { connectionHint } from './connectionHint'
export { classifyError, retryAfterMs } from './errors'
export { REASONING_FORMATS, CACHE_MARKS, guessReasoningFormat } from './openai'
export type { ReasoningFormat, CacheMark } from './openai'
export type { ProviderDeps } from './common'

/** 列出模型最多等多久（S6-19）：服務不回時按鈕不會一直轉。 */
const LIST_TIMEOUT_MS = 60_000

/** 列出模型加上限；其他原樣。 */
const limited = (make: ProviderFactory): ProviderFactory => (source) => {
  const p = make(source)
  const list = p.listModels
  if (!list) return p
  const listModels: typeof list = (o = {}) => withTimeout(LIST_TIMEOUT_MS, o.signal, '讀取模型清單逾時：服務沒有回應。', (signal) => list.call(p, { ...o, signal }))
  // supports 是會變的 getter：不能攤開複製
  return Object.create(p, { listModels: { value: listModels, enumerable: true } }) as typeof p
}

/** 建一組服務商。測試注入假的 fetch 與網頁的協定；同一組的工廠共用「這個來源不支援結構化輸出」的旗標。 */
export function makeProviders(deps: ProviderDeps = {}): Partial<Record<ProviderId, ProviderFactory>> {
  const unstructured: UnstructuredSet = new Set()
  const openai = limited(makeOpenAi(deps, unstructured))
  return { anthropic: limited(makeAnthropic(deps, unstructured)), openai, openai_compatible: openai, gemini: limited(makeGemini(deps, unstructured)), vertex: limited(makeVertex(deps, unstructured)) }
}

/** 真的服務商；送出前依設定的「AI 的輸出語言」轉請求（i18n/outputScript.ts；輸出繁體時原樣） */
export const PROVIDERS: Partial<Record<ProviderId, ProviderFactory>> = withOutputScript(makeProviders())
export * from './useSourceEditor'
export { buildAnthropicBody } from './anthropic'
export { buildOpenAiBody } from './openai'
export { buildGeminiBody, safetySettings } from './gemini'
export { parseServiceAccount, signServiceJwt, VERTEX_DEFAULT_REGION } from './vertex'
