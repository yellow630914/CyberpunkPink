// 「AI 來源」頁的編排（ModelSourceEditor 用）：新增、改、刪、連線測試、列出模型。不寫規則：
// 最多 8 個、名字不重複由 sources.ts（引擎的 MAX_SOURCES）擋；連線測試的流程是引擎的 runConnectionTest（studio/prompts/connection.ts，包 shell 的 connectionTest）；這裡只把它們接起來、把結果轉成要顯示的列。

import { reactive, ref } from 'vue'
import { AiError, aiErrorText, runConnectionTest } from '@engine/src'
import type { ConnectionCheck, ConnectionReport, ProviderFactory, ProviderId } from '@engine/src'
import { claudeModelInfo } from './claudeModels'
import { addSource, switchProvider, toEngineSources, updateSource, removeSource } from './sources'
import type { ProviderConfig, StoredSource } from './sources'

export const PROVIDER_CHOICES: ReadonlyArray<{ id: ProviderId; name: string }> = [
  { id: 'anthropic', name: 'Anthropic（Claude）' },
  { id: 'openai', name: 'OpenAI' },
  { id: 'openai_compatible', name: '相容 OpenAI 的服務' },
  { id: 'gemini', name: 'Google Gemini' },
  { id: 'vertex', name: 'Google Vertex AI' },
]

/** 新建來源時模型欄的預設（DECISIONS「M7 第二批裁決」第 8 條）。 */
export const DEFAULT_MODEL: Partial<Record<ProviderId, string>> = { anthropic: 'claude-sonnet-5-5', gemini: 'gemini-flash-latest', vertex: 'gemini-2.5-flash' }
/** 模型欄的建議清單（Gemini、Vertex）；Anthropic 的在 claudeModels.ts */
export const GOOGLE_MODEL_HINTS: Partial<Record<ProviderId, Array<{ id: string; note?: string }>>> = {
  gemini: [{ id: 'gemini-flash-latest' }, { id: 'gemini-pro-latest' }],
  vertex: [{ id: 'gemini-2.5-flash' }, { id: 'gemini-2.5-pro' }],
}
export const MAIN_SOURCE_NAME = '主力'
export const CHEAP_SOURCE_NAME = '便宜的小模型'
export const NEXT_TICKET = '之後的版本會補上'

export const blankConfig = (provider: ProviderId): ProviderConfig => ({ apiKey: '', model: DEFAULT_MODEL[provider] ?? '' })

export function newStoredSource(name: string, provider: ProviderId = 'anthropic', apiKey = '', model?: string): StoredSource {
  return { name, provider, configs: { [provider]: { ...blankConfig(provider), apiKey, ...(model ? { model } : {}) } } }
}

/** 第一個沒用過的預設名字：「新來源」「新來源 2」…… */
export function uniqueName(list: StoredSource[], base = '新來源'): string {
  if (!list.some((s) => s.name === base)) return base
  for (let i = 2; ; i++) if (!list.some((s) => s.name === `${base} ${i}`)) return `${base} ${i}`
}

// ---- 連線測試的顯示 ----

export interface CheckRow { id: 'text' | 'structured' | 'tools'; label: string; state: 'ok' | 'fail' | 'skip'; text: string }

function rowOf(id: CheckRow['id'], label: string, c: ConnectionCheck): CheckRow {
  if (c.skipped) return { id, label, state: 'skip', text: '不支援' }
  if (c.ok) return { id, label, state: 'ok', text: `✓ ${Math.round(c.ms)} 毫秒` }
  const why = c.error ? `${aiErrorText(c.error.kind)}：${c.error.message}` : ''
  return { id, label, state: 'fail', text: `✕ ${Math.round(c.ms)} 毫秒${why ? `・${why}` : ''}` }
}

/** 連線測試的三項（✓、✕ 或「不支援」，附毫秒數與錯誤句）。 */
export function reportRows(r: ConnectionReport): CheckRow[] {
  return [rowOf('text', '文字', r.text), rowOf('structured', '結構化輸出', r.structured), rowOf('tools', '工具調用', r.tools)]
}

export interface TestResult {
  report?: ConnectionReport
  rows: CheckRow[]
  /** 報告上的補充：這個模型不收溫度之類 */
  notes: string[]
  /** 整個測試沒有跑起來的原因（缺模型、那一家還沒接上） */
  error?: string
}

type Factories = Partial<Record<ProviderId, ProviderFactory>>

function buildProvider(stored: StoredSource, factories: Factories): { provider: ReturnType<ProviderFactory> } | { error: string } {
  const flat = toEngineSources([stored])[stored.name.trim()]
  if (!flat) return { error: '這個來源缺模型名稱。' }
  const factory = factories[flat.provider]
  if (!factory) return { error: `這一家（${PROVIDER_CHOICES.find((p) => p.id === flat.provider)?.name ?? flat.provider}）還沒接上：${NEXT_TICKET}。` }
  return { provider: factory(flat) }
}

/** 跑一個來源的連線測試（引擎的 connectionTest：文字、結構化輸出、工具調用）。永遠不丟例外。 */
export async function testSource(stored: StoredSource, factories: Factories, now: () => number = () => performance.now()): Promise<TestResult> {
  const built = buildProvider(stored, factories)
  if ('error' in built) return { rows: [], notes: [], error: built.error }
  const { report } = await runConnectionTest(built.provider, { now })
  const notes: string[] = []
  if (stored.provider === 'anthropic' && !claudeModelInfo(built.provider.source.model).temperature) notes.push('這個模型不收溫度，改用 effort。')
  return { report, rows: reportRows(report), notes }
}

/** 列出這個來源能用的模型 id。失敗丟 Error（訊息是給人看的句子）。 */
export async function listSourceModels(stored: StoredSource, factories: Factories, signal?: AbortSignal): Promise<string[]> {
  const built = buildProvider(stored, factories)
  if ('error' in built) throw new Error(built.error)
  if (!built.provider.listModels) throw new Error('這一家不能列出模型。')
  try {
    return await built.provider.listModels({ signal })
  } catch (e) {
    throw new Error(e instanceof AiError ? e.message : (e as Error)?.message ?? String(e))
  }
}

// ---- 編排 ----

export interface SourceChange {
  name?: string
  provider?: ProviderId
  serverFallback?: boolean
  /** 現在這一家的設定要改的欄位；值是 undefined 就是清掉那一欄 */
  config?: Partial<ProviderConfig>
}

export interface EditorDeps {
  list: () => StoredSource[]
  /** 換一組來源（存起來並交給引擎；回 false 是存不了，這一次照樣用得到） */
  commit: (list: StoredSource[]) => boolean
  factories: Factories
  now?: () => number
}

/** 「AI 來源」頁的狀態與動作。每個動作回錯誤句（沒事是 null），畫面用 toast 顯示。 */
export function useSourceEditor(deps: EditorDeps) {
  const results = reactive<Record<string, TestResult & { running?: boolean }>>({})
  const models = reactive<Record<string, string[]>>({})
  const modelError = reactive<Record<string, string>>({})
  const listing = ref<string | null>(null)

  const apply = (r: { list: StoredSource[]; error: string | null }): string | null => {
    if (r.error) return r.error
    deps.commit(r.list)
    return null
  }
  const find = (name: string): StoredSource | undefined => deps.list().find((s) => s.name === name)

  function add(provider: ProviderId = 'anthropic'): string | null {
    const list = deps.list()
    return apply(addSource(list, newStoredSource(uniqueName(list), provider)))
  }

  /** 一次建好 Sonnet 5.5 與 Haiku 5.5 兩個來源（同一把金鑰；名字用引擎預設任務的「主力」與「便宜的小模型」）。有一個建不了就都不建。 */
  function addPair(apiKey: string): string | null {
    const first = addSource(deps.list(), newStoredSource(MAIN_SOURCE_NAME, 'anthropic', apiKey, 'claude-sonnet-5-5'))
    if (first.error) return first.error
    const second = addSource(first.list, newStoredSource(CHEAP_SOURCE_NAME, 'anthropic', apiKey, 'claude-haiku-5-5'))
    return apply(second)
  }

  function patch(name: string, change: SourceChange): string | null {
    const src = find(name)
    if (!src) return `找不到「${name}」這個來源。`
    let next: StoredSource = src
    if (change.provider && change.provider !== src.provider) {
      next = switchProvider(src, change.provider)
      if (!next.configs[change.provider]) next = { ...next, configs: { ...next.configs, [change.provider]: blankConfig(change.provider) } }
    }
    if (change.config) {
      const cur = (next.configs[next.provider] ?? blankConfig(next.provider)) as unknown as Record<string, unknown>
      const merged: Record<string, unknown> = { ...cur }
      for (const [k, v] of Object.entries(change.config)) { if (v === undefined) delete merged[k]; else merged[k] = v }
      next = { ...next, configs: { ...next.configs, [next.provider]: merged as unknown as ProviderConfig } }
    }
    if (change.serverFallback !== undefined) next = { ...next, serverFallback: change.serverFallback }
    if (change.name !== undefined) next = { ...next, name: change.name }
    return apply(updateSource(deps.list(), name, next))
  }

  function remove(name: string): void {
    deps.commit(removeSource(deps.list(), name))
    delete results[name]; delete models[name]; delete modelError[name]
  }

  async function test(name: string): Promise<void> {
    const src = find(name)
    if (!src) return
    results[name] = { rows: [], notes: [], running: true }
    results[name] = await testSource(src, deps.factories, deps.now)
  }
  const testAll = async (): Promise<void> => { await Promise.all(deps.list().map((s) => test(s.name))) }

  async function listModels(name: string): Promise<void> {
    const src = find(name)
    if (!src) return
    listing.value = name
    delete modelError[name]
    try {
      models[name] = await listSourceModels(src, deps.factories)
    } catch (e) {
      modelError[name] = (e as Error).message
    } finally {
      listing.value = null
    }
  }

  return { results, models, modelError, listing, add, addPair, patch, remove, test, testAll, listModels }
}
