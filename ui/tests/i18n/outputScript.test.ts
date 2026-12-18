// 提示詞的輸出語言轉換、設定的預設值與舊設定讀入
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiRequest, Provider, ProviderFactory } from '@engine/src'
import { getOutputLanguage, setOutputLanguage, toOutputRequest, withOutputScript } from '../../src/i18n/outputScript'

const REQ: AiRequest = {
  task: 'narrate',
  system: '規則：正文用繁體中文寫。舊的鍊甲與項鍊。',
  systemParts: [{ text: '規則：正文用繁體中文寫。', cache: true }, { text: '世界書：萊茵堡的鍊金師' }],
  messages: [{ role: 'user', content: '本次要求：寫萊茵堡', parts: [{ text: '場景層：腳鍊' }, { text: '要求' }] }],
  schema: { name: 'out', schema: { properties: { 摘要: { type: 'string' } } } },
  meta: { attempt: 1 },
}

describe('toOutputRequest', () => {
  it('輸出繁體：原物傳回（世界書本來就是繁體）', () => {
    expect(toOutputRequest(REQ, 'zh-Hant')).toBe(REQ)
  })
  it('輸出簡體：system、各段、訊息逐字轉成簡體；語言名稱換成簡體中文；schema 不動', () => {
    const r = toOutputRequest(REQ, 'zh-Hans')
    expect(r.system).toBe('规则：正文用简体中文写。旧的链甲与项链。')
    expect(r.systemParts).toEqual([{ text: '规则：正文用简体中文写。', cache: true }, { text: '世界书：莱茵堡的炼金师' }])
    expect(r.messages[0]!.content).toBe('本次要求：写莱茵堡')
    expect(r.messages[0]!.parts).toEqual([{ text: '场景层：脚链' }, { text: '要求' }])
    expect(r.schema).toBe(REQ.schema)
    expect(REQ.system).toContain('繁體中文') // 原本的請求沒被改
  })
})

describe('withOutputScript：包住服務商', () => {
  beforeEach(() => setOutputLanguage('zh-Hant'))
  afterEach(() => setOutputLanguage('zh-Hant'))
  const make = (seen: AiRequest[]): ProviderFactory => (source) => ({
    source, supports: { structured: true, tools: false },
    request: (req) => { seen.push(req); return (async function* () { yield { type: 'text' as const, text: '治療藥水' } })() },
  } as Provider)

  it('依目前的輸出語言轉請求；AI 回傳的文字原樣交回', async () => {
    const seen: AiRequest[] = []
    const f = withOutputScript({ anthropic: make(seen) }).anthropic!
    const p = f({ name: 'a', provider: 'anthropic', model: 'm' } as never)
    const out: string[] = []
    for await (const e of p.request(REQ, new AbortController().signal)) if (e.type === 'text') out.push(e.text)
    expect(seen[0]).toBe(REQ)
    setOutputLanguage('zh-Hans')
    for await (const e of p.request(REQ, new AbortController().signal)) if (e.type === 'text') out.push(e.text)
    expect(seen[1]!.system).toContain('简体中文')
    expect(out).toEqual(['治療藥水', '治療藥水'])
  })
  it('預設是繁體；不認得的值當繁體', () => {
    expect(getOutputLanguage()).toBe('zh-Hant')
    setOutputLanguage('xx' as never)
    expect(getOutputLanguage()).toBe('zh-Hant')
  })
})

describe('設定：介面語言與 AI 的輸出語言', () => {
  const store = new Map<string, string>()
  beforeEach(async () => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    const { setActivePinia, createPinia } = await import('pinia')
    setActivePinia(createPinia())
  })
  afterEach(() => vi.unstubAllGlobals())

  it('預設兩個都是繁體；舊設定（沒有這兩個鍵）讀進來是繁體', async () => {
    store.set('cpp-ui-settings-v1', JSON.stringify({ fontSize: 'large' }))
    const { useSettings } = await import('../../src/stores/settings')
    const st = useSettings()
    expect(st.defaults.uiLanguage).toBe('zh-Hant')
    expect(st.defaults.language).toBe('zh-Hant')
    expect(st.s.uiLanguage).toBe('zh-Hant')
    expect(st.s.language).toBe('zh-Hant')
    expect(st.s.fontSize).toBe('large')
  })
  it('存下來的簡體讀得回來；亂寫的值回到繁體', async () => {
    store.set('cpp-ui-settings-v1', JSON.stringify({ uiLanguage: 'zh-Hans', language: 'fr' }))
    const { useSettings } = await import('../../src/stores/settings')
    const st = useSettings()
    expect(st.s.uiLanguage).toBe('zh-Hans')
    expect(st.s.language).toBe('zh-Hant')
  })
})
