// M7-ai-providers 的介面那一半（cpp-ui 自己補的）：AI 來源頁的編排（新增、改、刪、連線測試的三項、列出模型、一次建兩個來源）、
// engine store 的來源存取（存進 localStorage、交給引擎）、畫面（掛上元件用伺服器端渲染檢查）、匯出拿掉金鑰、兩家服務商沒有驗收測試涵蓋到的分支。
// 驗收測試本體在 M7-ai-providers.test.ts（cpp-architect 寫的，斷言不動）。不打真的網路。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { AiError, MAX_SOURCES } from '@engine/src'
import type { AiEvent, AiRequest, Provider, ProviderSource } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import ModelSourceEditor from '../../src/components/ModelSourceEditor.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import {
  PROVIDERS, SOURCES_KEY, buildAnthropicBody, classifyError, loadSources, makeProviders, redactSources, reportRows, saveSources, testSource, toEngineSources, uniqueName, useSourceEditor,
} from '../../src/ai/providers'
import type { StoredSource } from '../../src/ai/providers'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const src = (name: string, o: Partial<StoredSource> = {}): StoredSource => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: `key-${name}`, model: 'claude-sonnet-5-5' } }, ...o })
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), map: m } }

// ---- 假的服務商（連線測試用） ----
function stubProvider(source: ProviderSource, o: { structured?: boolean; tools?: boolean; model?: string; failText?: AiError } = {}): Provider {
  return {
    source,
    supports: { structured: o.structured ?? true, tools: o.tools ?? true },
    async *request(req: AiRequest): AsyncGenerator<AiEvent> {
      if (o.failText && !req.schema && !req.tools) throw o.failText
      if (req.tools) yield { type: 'tool_call', id: 't1', name: req.tools[0]!.name, args: {} }
      else yield { type: 'text', text: req.schema ? '{"ok": true}' : '好' }
      yield { type: 'done', stop: 'end', model: o.model ?? source.model }
    },
    async listModels() { return ['m-a', 'm-b'] },
  }
}

// ---- 編排 ----
describe('AI 來源頁的編排（useSourceEditor）', () => {
  function editor(start: StoredSource[] = [], factories = { anthropic: (s: ProviderSource) => stubProvider(s) } as Rec) {
    let list = start
    const e = useSourceEditor({ list: () => list, commit: (l) => { list = l; return true }, factories, now: (() => { let t = 0; return () => (t += 10) })() })
    return { e, get list() { return list } }
  }

  it('新增：預設名字不重複；新的 Anthropic 來源模型預設 claude-sonnet-5-5；第 9 個加不進去', () => {
    const h = editor()
    for (let i = 0; i < MAX_SOURCES; i++) expect(h.e.add()).toBeNull()
    expect(h.list.map((s) => s.name)).toContain('新來源 8')
    expect(h.list[0]!.configs.anthropic!.model).toBe('claude-sonnet-5-5')
    expect(h.e.add()).toEqual(expect.any(String))
    expect(h.list).toHaveLength(MAX_SOURCES)
    expect(uniqueName([src('新來源')])).toBe('新來源 2')
  })

  it('改：欄位寫進現在這一家的設定；改名撞名擋下；值是 undefined 清掉那一欄；切換服務商不清另一家的金鑰', () => {
    const h = editor([src('a'), src('b')])
    expect(h.e.patch('a', { config: { maxTokens: 900, reasoning: 'high' } })).toBeNull()
    expect(h.list[0]!.configs.anthropic).toMatchObject({ maxTokens: 900, reasoning: 'high', apiKey: 'key-a' })
    expect(h.e.patch('a', { config: { maxTokens: undefined } })).toBeNull()
    expect('maxTokens' in h.list[0]!.configs.anthropic!).toBe(false)
    expect(h.e.patch('a', { name: 'b' })).toEqual(expect.any(String))
    expect(h.e.patch('a', { name: 'c' })).toBeNull()
    expect(h.list.map((s) => s.name)).toEqual(['c', 'b'])
    expect(h.e.patch('c', { provider: 'openai' })).toBeNull()
    expect(h.list[0]!.provider).toBe('openai')
    expect(h.e.patch('c', { config: { apiKey: 'sk-o', model: 'gpt-x' } })).toBeNull()
    expect(h.e.patch('c', { provider: 'anthropic' })).toBeNull()
    expect(h.list[0]!.configs.anthropic!.apiKey).toBe('key-a')
    expect(h.list[0]!.configs.openai!.apiKey).toBe('sk-o')
    expect(h.e.patch('zzz', { name: 'x' })).toEqual(expect.any(String))
  })

  it('刪；一次建好兩個來源（同一把金鑰，名字是「主力」與「便宜的小模型」）；有空位不夠或名字撞到時一個都不建', () => {
    const h = editor([src('a')])
    h.e.remove('a')
    expect(h.list).toEqual([])
    expect(h.e.addPair('sk-ant-x')).toBeNull()
    expect(h.list.map((s) => [s.name, s.configs.anthropic!.model, s.configs.anthropic!.apiKey])).toEqual([['主力', 'claude-sonnet-5-5', 'sk-ant-x'], ['便宜的小模型', 'claude-haiku-5-5', 'sk-ant-x']])
    expect(h.e.addPair('k2')).toEqual(expect.any(String))
    expect(h.list).toHaveLength(2)
    const full = editor(Array.from({ length: MAX_SOURCES - 1 }, (_, i) => src(`s${i}`)))
    expect(full.e.addPair('k')).toEqual(expect.any(String))
    expect(full.list).toHaveLength(MAX_SOURCES - 1)
  })

  it('連線測試：三項的 ✓、毫秒數與實際回答的模型；不支援的顯示「不支援」；失敗顯示分類與句子；這個模型不收溫度的補充句', async () => {
    const h = editor([src('a')], { anthropic: (s: ProviderSource) => stubProvider(s, { structured: false, model: 'claude-opus-5-5' }) })
    await h.e.test('a')
    const r = h.e.results.a!
    expect(r.rows.map((x) => [x.id, x.state])).toEqual([['text', 'ok'], ['structured', 'skip'], ['tools', 'ok']])
    expect(r.rows[0]!.text).toMatch(/^✓ \d+ 毫秒$/)
    expect(r.rows[1]!.text).toBe('不支援')
    expect(r.report?.model).toBe('claude-opus-5-5')
    expect(r.notes).toContain('這個模型不收溫度，改用 effort。')
    const bad = editor([src('b')], { anthropic: (s: ProviderSource) => stubProvider(s, { failText: new AiError('auth', '金鑰錯誤。') }) })
    await bad.e.test('b')
    const row = bad.e.results.b!.rows[0]!
    expect(row.state).toBe('fail')
    expect(row.text).toContain('✕')
    expect(row.text).toContain('金鑰錯誤。')
    expect(row.text).toContain('金鑰或權限')
  })

  it('連線測試：那一家還沒接上（沒有登記的工廠）、缺模型名稱，說原因而不是跑下去', async () => {
    const g = await testSource({ name: 'g', provider: 'gemini', configs: { gemini: { apiKey: 'k', model: 'gemini-x' } } }, {})
    expect(g.error).toContain('之後的版本會補上')
    const m = await testSource({ name: 'm', provider: 'anthropic', configs: { anthropic: { apiKey: 'k', model: '' } } }, PROVIDERS)
    expect(m.error).toContain('模型')
    expect(reportRows({ text: { ok: true, ms: 1 }, structured: { ok: false, ms: 0, skipped: true }, tools: { ok: false, ms: 5, error: { kind: 'format', message: '沒有呼叫' } } }).map((r) => r.state)).toEqual(['ok', 'skip', 'fail'])
  })

  it('全部測一次；列出模型把清單放進來源的模型清單、失敗時留下原因句', async () => {
    const h = editor([src('a'), src('b')])
    await h.e.testAll()
    expect(Object.keys(h.e.results).sort()).toEqual(['a', 'b'])
    await h.e.listModels('a')
    expect(h.e.models.a).toEqual(['m-a', 'm-b'])
    const none = editor([{ name: 'x', provider: 'gemini', configs: { gemini: { apiKey: 'k', model: 'g' } } }], {})
    await none.e.listModels('x')
    expect(none.e.modelError.x).toContain('之後的版本會補上')
  })
})

// ---- engine store：來源的存取 ----
describe('engine store 的來源', () => {
  let store: ReturnType<typeof mem>
  beforeEach(() => { store = mem(); vi.stubGlobal('localStorage', store) })

  it('存進 localStorage（cpp.ai.sources）、交給引擎（只有過了 sanitizeSources 的）；重開之後讀得回來', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.aiSources).toEqual([])
    const list = [src('主力'), src('壞的', { configs: { anthropic: { apiKey: 'k', model: '' } } })]
    expect(e.setAiSources(list)).toBe(true)
    expect(e.aiSources).toHaveLength(2)
    expect(JSON.parse(store.map.get(SOURCES_KEY)!)).toHaveLength(2)
    expect(Object.keys(toEngineSources(list))).toEqual(['主力'])
    setActivePinia(createPinia())
    expect(useEngine().aiSources.map((s) => s.name)).toEqual(['主力', '壞的'])
  })

  it('localStorage 會丟錯時照樣能用：存回 false、這一次的來源還在', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } })
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.aiSources).toEqual([])
    expect(e.setAiSources([src('a')])).toBe(false)
    expect(e.aiSources.map((s) => s.name)).toEqual(['a'])
  })
})

// ---- 畫面 ----
const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

describe('AI 來源頁的畫面', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

  it('沒有來源：寫「還沒有來源」，沒有假資料列，也沒有「這個參考實作沒有 AI 呼叫」', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = await render(pinia, SettingsDialog, { tab: 'src' })
    expect(h).toContain('data-src-empty')
    expect(h).toContain('模型來源・0／8')
    for (const w of ['便宜的小模型・', '參考實作沒有 AI 呼叫', '本機的伺服器']) expect(h).not.toContain(w)
    expect(h).toContain('更細的在 AI 工坊')
  })

  it('有來源：每個來源一張卡；Gemini 與 Vertex 選得到（第 32 張接上了）；相容服務才有網址與進階；只有 Anthropic 有伺服器端備援', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    e.setAiSources([src('主力'), { name: '本機', provider: 'openai_compatible', configs: { openai_compatible: { apiKey: '', model: 'qwen', baseUrl: 'http://localhost:11434/v1' } } }])
    const h = await render(pinia, ModelSourceEditor)
    expect(h.match(/data-source="/g)).toHaveLength(2)
    expect(h).toContain('模型來源・2／8')
    expect(h.match(/<option value="gemini"[^>]*>/g)!.every((o) => !o.includes('disabled'))).toBe(true)
    expect(h.match(/<option value="vertex"[^>]*>/g)!.every((o) => !o.includes('disabled'))).toBe(true)
    expect(h).not.toContain('下一張工單')
    expect(h.match(/data-f="baseUrl"/g)).toHaveLength(1)
    expect(h.match(/data-advanced/g)).toHaveLength(1)
    expect(h.match(/data-f="serverFallback"/g)).toHaveLength(1)
    expect(h).toContain('type="password"')
    expect(h).toContain('claude-haiku-5-5')
    expect(h).toContain('便宜的任務用')
    expect(h).toContain('一次建好 Sonnet 5.5 與 Haiku 5.5')
  })

  it('路由：主要五個任務各有來源與備用、成人路由五個沒有備用欄；值照設定顯示', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    e.setAiSources([src('主力'), src('便宜的小模型')])
    const st = useSettings()
    st.s.taskSource = { judge: '便宜的小模型' }
    st.s.taskFallback = { judge: '主力' }
    st.s.adultSource = { scene: '主力' }
    const h = await render(pinia, ModelSourceEditor)
    expect(h.match(/data-route="(judge|narrate|reward|relate|flavor_shop)"/g)).toHaveLength(5)
    expect(h.match(/data-route-fb/g)).toHaveLength(5)
    expect(h.match(/data-route-adult/g)).toHaveLength(5)
    expect(h).toContain('預設（主力）')
    expect(h).toContain('預設（便宜的小模型）')
    expect(h).toMatch(/value="便宜的小模型" aria-label="判定的來源"/)
    expect(h).toMatch(/value="主力" aria-label="判定的備用"/)
    expect(h).toMatch(/value="主力" aria-label="成人場景的來源"/)
  })

  it('設定的路由寫進引擎的 AiSettings（src、fb、adult）', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    const st = useSettings()
    st.s.taskSource = { judge: '甲' }; st.s.taskFallback = { judge: '乙' }; st.s.adultSource = { scene: '丙' }
    await Promise.resolve()
    e.setAi(st.s)
    const { aiSettingsFromUi } = await import('../../src/lib/engineView')
    expect(aiSettingsFromUi(st.s)).toMatchObject({ src: { judge: '甲' }, fb: { judge: '乙' }, adult: { scene: '丙' } })
  })
})

// ---- 匯出 ----
describe('匯出拿掉金鑰與私人網址', () => {
  it('redactSources：金鑰清空、本機與自訂的網址拿掉、預設清單裡公開服務的網址留著', () => {
    const list: StoredSource[] = [
      src('a'),
      { name: 'b', provider: 'openai_compatible', configs: { openai_compatible: { apiKey: 'sk-1', model: 'm', baseUrl: 'http://192.168.1.5:1234/v1' }, openai: { apiKey: 'sk-2', model: 'g' } } },
      { name: 'c', provider: 'openai_compatible', configs: { openai_compatible: { apiKey: 'sk-3', model: 'm', baseUrl: 'https://openrouter.ai/api/v1' } } },
    ]
    const out = redactSources(list)
    const text = JSON.stringify(out)
    for (const k of ['key-a', 'sk-1', 'sk-2', 'sk-3', '192.168']) expect(text).not.toContain(k)
    expect(out[2]!.configs.openai_compatible!.baseUrl).toBe('https://openrouter.ai/api/v1')
    expect(out[1]!.configs.openai_compatible!.baseUrl).toBeUndefined()
    expect(out[0]!.configs.anthropic!.model).toBe('claude-sonnet-5-5')
    expect(list[0]!.configs.anthropic!.apiKey).toBe('key-a')
  })

  it('存取的壞資料：不是陣列、有形狀不對的一筆，都不丟例外', () => {
    const m = mem()
    m.setItem(SOURCES_KEY, JSON.stringify({ a: 1 }))
    expect(loadSources(m)).toEqual([])
    m.setItem(SOURCES_KEY, JSON.stringify([src('ok'), { name: 3 }, null]))
    expect(loadSources(m).map((s) => s.name)).toEqual(['ok'])
    expect(saveSources([], null)).toBe(false)
  })
})

// ---- 服務商：驗收測試沒涵蓋到的分支 ----
describe('服務商的其他分支', () => {
  const stream = (text: string) => () => new Response(text, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  const sse = (events: Array<[string | null, unknown]>) => events.map(([ev, d]) => `${ev ? `event: ${ev}\n` : ''}data: ${typeof d === 'string' ? d : JSON.stringify(d)}\n\n`).join('')
  const fakeFetch = (...replies: Array<() => Response>) => {
    const calls: Rec[] = []
    let i = 0
    const f = (async (_u: unknown, init?: RequestInit) => { calls.push({ body: typeof init?.body === 'string' ? JSON.parse(init.body) : {} }); return replies[Math.min(i++, replies.length - 1)]!() }) as typeof fetch
    return { fetch: f, calls }
  }
  const chat = (text = '好') => sse([[null, { id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }] }], [null, { id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }], [null, '[DONE]']])
  const req = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 't', system: '系統。', messages: [{ role: 'user', content: 'hi' }], meta: { attempt: 1 }, ...o })
  const drain = async (p: Provider, r: AiRequest): Promise<AiEvent[]> => { const out: AiEvent[] = []; for await (const e of p.request(r, new AbortController().signal)) out.push(e); return out }
  const SONNET: ProviderSource = { name: 'main', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'sk-ant-secret-1' }

  it('結構化輸出被拒絕時當場改「只回 JSON」重送一次（0an，不變式 2822）：第二次不送 response_format，system 多一段 JSON Schema 提示；那個來源之後也走「只回 JSON」', async () => {
    const f = fakeFetch(() => new Response(JSON.stringify({ error: { message: 'bad schema' } }), { status: 400, headers: { 'content-type': 'application/json' } }), stream(chat('{"ok":true}')))
    const P = makeProviders({ fetch: f.fetch, pageProtocol: 'https:' })
    const src: ProviderSource = { name: 'c', provider: 'openai_compatible', model: 'q', baseUrl: 'https://api.example.com/v1' }
    const schema = { name: 'judge', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, additionalProperties: false } }
    const evs = await drain(P.openai_compatible!(src), req({ schema }))
    expect(evs.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')).toBe('{"ok":true}')
    expect(f.calls[0]!.body.response_format).toMatchObject({ type: 'json_schema' })
    expect('response_format' in f.calls[1]!.body).toBe(false)
    expect(JSON.stringify(f.calls[1]!.body.messages[0])).toContain('JSON')
    const again = P.openai_compatible!(src)
    expect(again.supports.structured).toBe(false)
    await drain(again, req({ schema }))
    expect(f.calls).toHaveLength(3)
    expect('response_format' in f.calls[2]!.body).toBe(false)
  })

  it('錯誤文字裡的金鑰蓋掉；沒有狀態碼的串流錯誤看回應本文的類型（overloaded_error）', () => {
    const e = Object.assign(new Error('bad key sk-ant-secret-1 here'), { status: 401, headers: new Headers() })
    const a = classifyError(e, { pageProtocol: 'https:', secret: 'sk-ant-secret-1' })
    expect(a.kind).toBe('auth')
    expect([a.message, ...a.details].join('')).not.toContain('sk-ant-secret-1')
    const s = classifyError(Object.assign(new Error('x'), { error: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } }), { pageProtocol: 'https:' })
    expect(s.kind).toBe('overloaded')
    expect(classifyError(Object.assign(new Error('x'), { status: 408 }), { pageProtocol: 'https:' }).kind).toBe('timeout')
    expect(classifyError(Object.assign(new Error('x'), { status: 422 }), { pageProtocol: 'https:' }).kind).toBe('bad_request')
  })

  it('Anthropic 請求本文：工具不強制、最後一則不是 user 時補一則 user（不送預填）、tool 訊息變成 tool_result、assistant 的區塊原樣帶回', () => {
    const msgs = buildAnthropicBody(SONNET, req({
      messages: [
        { role: 'user', content: '開始' },
        { role: 'assistant', content: '', blocks: [{ type: 'thinking', thinking: '想', signature: 's' }, { type: 'tool_use', id: 'tu', name: 'ping', input: {} }] },
        { role: 'tool', content: '好', toolCallId: 'tu' },
        { role: 'assistant', content: '接著寫' },
      ],
      tools: [{ name: 'ping', description: 'd', parameters: { type: 'object' } }],
    }), { structured: true }).body
    const m = msgs.messages as Rec[]
    expect(m.at(-1)!.role).toBe('user')
    expect(m[1]!.content[0]).toMatchObject({ type: 'thinking', signature: 's' })
    expect(m[2]!.content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu' })
    expect('tool_choice' in msgs).toBe(false)
    expect((msgs.tools as Rec[])[0]).toMatchObject({ name: 'ping', input_schema: { type: 'object' } })
  })

  it('Anthropic 舊模型：預算放不下 max_tokens 時不送 thinking；收溫度的舊模型沒開思考才送溫度', () => {
    const old: ProviderSource = { ...SONNET, model: 'claude-haiku-4-5', options: { reasoning: 'high' } }
    const small = buildAnthropicBody(old, req({ params: { maxTokens: 500 } }), { structured: true }).body
    expect('thinking' in small).toBe(false)
    expect(small.max_tokens).toBe(500)
    const warm = buildAnthropicBody({ ...old, options: {} }, req({ params: { temperature: 0.4 } }), { structured: true }).body
    expect(warm.temperature).toBe(0.4)
    const hot = buildAnthropicBody(old, req({ params: { temperature: 0.4 } }), { structured: true }).body
    expect('temperature' in hot).toBe(false)
  })

  it('OpenAI 與 Anthropic 的 off：Anthropic 的 reasoning off 當沒寫（不送 disabled）；OpenAI 的 off 送最低的一級', async () => {
    const a = buildAnthropicBody({ ...SONNET, options: { reasoning: 'off' } }, req(), { structured: true }).body
    expect(a.thinking).toMatchObject({ type: 'adaptive' })
    expect('output_config' in a).toBe(false)
    const f = fakeFetch(stream(chat()))
    await drain(makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).openai!({ name: 'g', provider: 'openai', model: 'gpt-x', apiKey: 'k', options: { reasoning: 'off' } }), req())
    expect(f.calls[0]!.body.reasoning_effort).toBe('minimal')
  })
})
