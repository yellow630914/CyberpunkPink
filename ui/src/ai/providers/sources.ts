// 模型來源的存取（設定的「AI 來源」頁；dev/work/M7-ai-providers.md「來源的設定」）。
// 每個來源每一家各留一份設定，切換服務商不會把另一家的金鑰清掉。存在這台機器的 localStorage（cpp.ai.sources），金鑰不進存檔、不進匯出。
// 規則的數字（最多幾個來源、哪些欄位合法）是引擎的（MAX_SOURCES、sanitizeSources）；這裡只管存取與攤平。

import type { ProviderId, ProviderSource } from '@engine/src'
import { MAX_SOURCES, sanitizeSources } from '@engine/src'
import { COMPAT_PRESETS } from './presets'

export const SOURCES_KEY = 'cpp.ai.sources'

export type ReasoningChoice = 'off' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type ReasoningFormatChoice = 'auto' | 'reasoning_effort' | 'thinking' | 'openrouter' | 'enable_thinking' | 'none'
export type CacheMarkChoice = 'auto' | 'on' | 'on_1h' | 'off'

export interface ProviderConfig {
  /** Vertex 的服務帳戶 JSON 也放這裡 */
  apiKey: string
  model: string
  /** 相容 OpenAI 必填 */
  baseUrl?: string
  maxTokens?: number
  /** 這個來源的預設思考深度（任務的 params.effort 優先）。Anthropic 的來源不給 off */
  reasoning?: ReasoningChoice
  /** 要不要回傳思考的摘要；預設開 */
  showThinking?: boolean
  /** 串流（M7-live-text）：預設開；關掉改成一次拿整段（不支援串流的相容服務、代理） */
  stream?: boolean
  reasoningFormat?: ReasoningFormatChoice
  /** 相容 OpenAI：加進請求的 JSON 物件 */
  extraBody?: string
  cacheMark?: CacheMarkChoice
  /** Vertex（第 32 張用） */
  region?: string
}

export interface StoredSource {
  name: string
  /** 現在用哪一家 */
  provider: ProviderId
  configs: Partial<Record<ProviderId, ProviderConfig>>
  /** 只對 Anthropic（Q15，預設開） */
  serverFallback?: boolean
}

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

function defaultStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** 讀來源。讀不到、壞掉、丟錯都回 []；形狀不對的那一筆丟掉。 */
export function loadSources(storage: ReadStorage | null = defaultStorage()): StoredSource[] {
  try {
    const raw = storage?.getItem(SOURCES_KEY)
    if (!raw) return []
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v.filter((x): x is StoredSource => isRec(x) && typeof x.name === 'string' && typeof x.provider === 'string' && isRec(x.configs))
  } catch {
    return []
  }
}

/** 存來源。丟錯（私密視窗、容量滿）回 false，不丟例外。 */
export function saveSources(list: StoredSource[], storage: WriteStorage | null = defaultStorage()): boolean {
  try {
    if (!storage) return false
    storage.setItem(SOURCES_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export interface SourcesResult { list: StoredSource[]; error: string | null }

/** 新增。第 9 個、名字空的、名字重複：error 是原因句，list 不變。 */
export function addSource(list: StoredSource[], src: StoredSource): SourcesResult {
  const name = src.name.trim()
  if (!name) return { list, error: '來源要有名字。' }
  if (list.length >= MAX_SOURCES) return { list, error: `最多 ${MAX_SOURCES} 個來源。` }
  if (list.some((s) => s.name === name)) return { list, error: `已經有叫「${name}」的來源。` }
  return { list: [...list, { ...src, name }], error: null }
}

/** 改（也可以改名）。改名撞到別的來源、找不到原本的來源：error，list 不變。 */
export function updateSource(list: StoredSource[], name: string, src: StoredSource): SourcesResult {
  const i = list.findIndex((s) => s.name === name)
  if (i < 0) return { list, error: `找不到「${name}」這個來源。` }
  const next = src.name.trim()
  if (!next) return { list, error: '來源要有名字。' }
  if (list.some((s, j) => j !== i && s.name === next)) return { list, error: `已經有叫「${next}」的來源。` }
  const out = [...list]
  out[i] = { ...src, name: next }
  return { list: out, error: null }
}

export function removeSource(list: StoredSource[], name: string): StoredSource[] {
  return list.filter((s) => s.name !== name)
}

/** 只換 provider；每一家各自的設定原樣留著（切回來金鑰還在）。 */
export function switchProvider(src: StoredSource, provider: ProviderId): StoredSource {
  return { ...src, provider }
}

/** 一個來源現在這一家的設定（沒有就是 undefined）。 */
export const configOf = (src: StoredSource): ProviderConfig | undefined => src.configs[src.provider]

/** 攤平成引擎的 ProviderSource（options 放思考與相容服務的設定）。沒有現在這一家的設定就攤成模型空白，sanitizeSources 會丟掉它。 */
export function toProviderSource(s: StoredSource): ProviderSource {
  const c: Partial<ProviderConfig> = configOf(s) ?? {}
  const options: Record<string, unknown> = {}
  const put = (k: string, v: unknown): void => { if (v !== undefined && v !== '') options[k] = v }
  put('reasoning', c.reasoning)
  put('showThinking', c.showThinking)
  put('stream', c.stream)
  put('reasoningFormat', c.reasoningFormat)
  put('extraBody', c.extraBody)
  put('cacheMark', c.cacheMark)
  put('region', c.region)
  return {
    name: s.name, provider: s.provider, model: c.model ?? '',
    ...(c.apiKey ? { apiKey: c.apiKey } : {}),
    ...(c.baseUrl ? { baseUrl: c.baseUrl } : {}),
    ...(c.maxTokens !== undefined ? { maxTokens: c.maxTokens } : {}),
    ...(s.provider === 'anthropic' && s.serverFallback !== undefined ? { serverFallback: s.serverFallback } : {}),
    ...(Object.keys(options).length > 0 ? { options } : {}),
  }
}

export function toProviderSources(list: StoredSource[]): ProviderSource[] {
  return list.map(toProviderSource)
}

/** 交給引擎（Game.setSources）的樣子：攤平再過 sanitizeSources。 */
export function toEngineSources(list: StoredSource[]): Record<string, ProviderSource> {
  return sanitizeSources(toProviderSources(list))
}

const PUBLIC_URLS = new Set(COMPAT_PRESETS.filter((p) => !p.local).map((p) => p.baseUrl))

/**
 * 匯出用（PROMPTS 2.6）：拿掉金鑰（含 Vertex 的服務帳戶 JSON）與私人網址（不是預設清單裡公開服務的網址都算私人）。
 * 目前沒有任何匯出會帶來源；這個給之後的匯出（AI 工坊的提示詞組、設定備份）用。
 */
export function redactSources(list: StoredSource[]): StoredSource[] {
  return list.map((s) => ({
    ...s,
    configs: Object.fromEntries(Object.entries(s.configs).map(([id, c]) => {
      if (!c) return [id, c]
      const { baseUrl, ...rest } = c
      return [id, { ...rest, apiKey: '', ...(baseUrl && PUBLIC_URLS.has(baseUrl) ? { baseUrl } : {}) }]
    })) as StoredSource['configs'],
  }))
}
