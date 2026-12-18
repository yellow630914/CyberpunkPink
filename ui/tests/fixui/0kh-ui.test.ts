// 0kh-UI：不變式 3806～3808。
// 3806 服務商的 SDK 載入失敗（動態 import 失敗）要說「載入失敗、請重新整理」，不能被當成「連不到這個服務」。
// 3807 設定頁看到的路由等於引擎實際用的：成人路由的下拉改了，引擎的 textSources 就是那個來源；預設的來源名字不存在時，「預設（…）」寫實際退回的來源。
// 3808 文字模型來源設定改好以後，舊的「還沒設定好」失敗列不再顯示。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { ImageJobView } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { SDK_LOAD_FAILED, classifyError, loadSdk } from '../../src/ai/providers/errors'
import { makeProviders } from '../../src/ai/providers'
import { isStaleNoSource } from '../../src/lib/imageView'
import { routeRows } from '../../src/lib/routeView'
import type { StoredSource } from '../../src/ai/providers'

// SDK 載不進來（開發伺服器重新打包之後舊頁面的檔案雜湊換了，就是這個錯）
vi.mock('openai', () => { throw new Error('Failed to fetch dynamically imported module: http://localhost/@fs/tmp/vite/deps/openai.js?v=abc') })

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } }
const compat = (name: string): StoredSource => ({ name, provider: 'openai_compatible', configs: { openai_compatible: { apiKey: `key-${name}`, model: `m-${name}`, baseUrl: 'https://example.invalid/v1' } } })

describe('1) SDK 載入失敗照實說', () => {
  it('loadSdk：載入失敗是「載入失敗、重新整理」，不是連不到服務；原話放 details', async () => {
    const e = await loadSdk(() => Promise.reject(new Error('Failed to fetch dynamically imported module'))).catch((x: unknown) => x) as { kind: string; message: string; details: string[] }
    expect(e.kind).toBe('network')
    expect(e.message).toBe(SDK_LOAD_FAILED)
    expect(e.message).toContain('重新整理')
    expect(e.message).not.toContain('連不到')
    expect(e.details.join('')).toContain('dynamically imported module')
    // 分類時原樣放行（不會被 classifyError 改寫成「連線失敗。連不到這個服務」）
    expect(classifyError(e, { pageProtocol: 'https:' }).message).toBe(SDK_LOAD_FAILED)
  })
  it('相容 OpenAI 的服務：import 失敗時請求丟出的是載入失敗（原本被說成連不到服務）', async () => {
    const p = makeProviders({ pageProtocol: 'https:' }).openai_compatible!({ name: 'deepseek', provider: 'openai_compatible', model: 'm', apiKey: 'k', baseUrl: 'https://api.deepseek.com' })
    let err: unknown
    try { for await (const _ of p.request({ system: 's', messages: [{ role: 'user', content: 'hi' }], params: {} } as never, new AbortController().signal)) void _ } catch (e) { err = e }
    expect((err as Error).message).toBe(SDK_LOAD_FAILED)
  })
})

describe('2) 設定頁看到的路由等於引擎實際用的', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

  it('成人的圖像選了 deepseek：引擎的成人文字來源就是 deepseek（設定頁與引擎同步）；清掉之後退回一般的並照實寫', async () => {
    setActivePinia(createPinia())
    const eng = useEngine(), st = useSettings()
    eng.setAiSources([compat('deepseek'), compat('OR-Gemini')])
    st.s.adultSource = { image_adult: 'OR-Gemini' }
    await nextTick()
    for (const t of eng.images.textSources(true)) expect(t).toMatchObject({ ok: true, name: 'OR-Gemini' })
    st.s.adultSource = {}
    await nextTick()
    for (const t of eng.images.textSources(true)) expect(t).toMatchObject({ ok: true, name: 'deepseek' })
    expect(eng.images.textSources(true)[0]!.where).toContain('沒有指定')
  })

  it('預設的來源名字不存在：「預設（…）」寫實際退回的來源，不寫不存在的「主力」', async () => {
    setActivePinia(createPinia())
    const eng = useEngine(), st = useSettings()
    eng.setAiSources([compat('deepseek'), compat('OR-Gemini')])
    expect(eng.ai.defaultSource('storyboard')).toBe('deepseek')
    st.s.taskSource = { judge: 'OR-Gemini' }
    await nextTick()
    expect(eng.ai.defaultSource('storyboard')).toBe('OR-Gemini')
    const ctx = { tasks: new Map([['storyboard', { id: 'storyboard', name: '分鏡' }]]), targets: new Map() } as never
    expect(routeRows(ctx, { taskSource: {}, taskFallback: {} }, (id) => eng.ai.defaultSource(id))[0]!.defaultSource).toBe('OR-Gemini')
    expect(routeRows(ctx, { taskSource: {}, taskFallback: {} })[0]!.defaultSource).toBe('主力')
  })
})

describe('3) 設定改好之後，舊的「還沒設定好」失敗列不再顯示', () => {
  const j = (o: Partial<ImageJobView>): ImageJobView => ({ error: '整理插圖的分鏡要用設定「成人路由」裡「成人的圖像」的模型來源（主力），還沒設定好。', text: '', errorKind: 'no_source', adult: true, ...o }) as ImageJobView
  it('現在接得上就過期；還接不上照舊顯示；別種失敗不受影響；預處理與分鏡各看各的', () => {
    expect(isStaleNoSource(j({}), () => true)).toBe(true)
    expect(isStaleNoSource(j({}), () => false)).toBe(false)
    expect(isStaleNoSource(j({ errorKind: 'refusal' }), () => true)).toBe(false)
    const asked: string[] = []
    isStaleNoSource(j({ error: '預處理要用 AI 工坊「模型與路由」裡「x」的模型來源（主力），還沒設定好。', adult: false }), (t, a) => { asked.push(`${t}:${a}`); return true })
    isStaleNoSource(j({}), (t, a) => { asked.push(`${t}:${a}`); return true })
    expect(asked).toEqual(['image_prompt:false', 'storyboard:true'])
  })
})
