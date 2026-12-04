// M7-image-providers 的介面那一半（cpp-ui 自己補的）：生圖來源的清單操作、engine store 的存取（localStorage）與注入、設定頁的「生圖來源」分頁（伺服器端渲染）。
// 驗收測試本體在 M7-image-providers.test.ts。不打真的網路。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { MAX_IMAGE_SOURCES } from '@engine/src'
import type { ImageSource } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import { IMAGE_SETTINGS_KEY, IMAGE_SOURCES_KEY, addImageSource, loadImageSettings, loadImageSources, patchImageSource, removeImageSource, uniqueImageName } from '../../src/ai/image'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), map: m } }
const nai = (name: string): ImageSource => ({ name, provider: 'novelai', apiKey: `key-${name}`, model: 'nai-diffusion-4-5-full' })

describe('生圖來源的清單操作', () => {
  it('新增：名字空的、重複的、第 9 個都擋下；預設名字不重複', () => {
    expect(addImageSource([], nai(' ')).error).toBeTruthy()
    expect(addImageSource([nai('a')], nai('a')).error).toBeTruthy()
    let list: ImageSource[] = []
    for (let i = 0; i < MAX_IMAGE_SOURCES; i++) list = addImageSource(list, nai(`s${i}`)).list
    expect(list).toHaveLength(MAX_IMAGE_SOURCES)
    expect(addImageSource(list, nai('extra')).error).toContain(String(MAX_IMAGE_SOURCES))
    expect(uniqueImageName([nai('生圖來源')])).toBe('生圖來源 2')
  })

  it('改：換服務、清掉欄位、改名；撞名與找不到都不改清單', () => {
    const list = [nai('a'), nai('b')]
    const r = patchImageSource(list, 'a', { provider: 'openai_image', model: '', name: 'c' })
    expect(r.error).toBeNull()
    expect(r.list[0]).toEqual({ name: 'c', provider: 'openai_image', apiKey: 'key-a' })
    expect(patchImageSource(list, 'a', { name: 'b' })).toMatchObject({ list, error: expect.any(String) })
    expect(patchImageSource(list, 'zz', {}).error).toBeTruthy()
    expect(removeImageSource(list, 'a').map((s) => s.name)).toEqual(['b'])
  })
})

describe('engine store 的生圖來源與設定', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

  it('設來源：存進 localStorage、交給引擎（能力表查得到、成人路由的選項看 adult）；設定存起來、引擎收到', () => {
    const store = localStorage as unknown as ReturnType<typeof mem>
    setActivePinia(createPinia())
    const eng = useEngine()
    expect(eng.setImageSources([nai('nai'), { name: 'oai', provider: 'openai_image', apiKey: 'k', model: 'gpt-image-1' }])).toBe(true)
    expect(Object.keys(loadImageSources(store))).toEqual(['nai', 'oai'])
    expect(store.map.get(IMAGE_SOURCES_KEY)).toContain('key-nai')
    expect(eng.imageCaps('nai')?.adult).toBe(true)
    expect(eng.imageCaps('oai')?.adult).toBe(false)
    expect(eng.imageCaps('沒有這個')).toBeNull()
    expect(eng.setImageSettings({ ...eng.imageSettings, route: { general: 'oai', adult: 'nai' }, maxVersions: 5 })).toBe(true)
    expect(loadImageSettings(store).route).toEqual({ general: 'oai', adult: 'nai' })
    expect(store.map.get(IMAGE_SETTINGS_KEY)).not.toContain('key-')
  })

  it('下一次開頁面，來源與設定從 localStorage 讀回來', () => {
    ;(localStorage as unknown as ReturnType<typeof mem>).map.set(IMAGE_SOURCES_KEY, JSON.stringify([nai('x')]))
    setActivePinia(createPinia())
    expect(useEngine().imageSources.map((s) => s.name)).toEqual(['x'])
  })
})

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

describe('設定的「生圖來源」分頁', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

  it('沒有來源：寫「還沒有生圖來源」，兩個路由與自動畫圖的欄位都在', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = await render(pinia, SettingsDialog, { tab: 'img' })
    expect(h).toContain('data-img-empty')
    expect(h).toContain('生圖來源・0／8')
    for (const k of ['data-route-general', 'data-route-adult', 'data-auto-portrait', 'data-auto-scenes', 'data-review', 'data-storage-mb']) expect(h).toContain(k)
  })

  it('有來源：每個來源一張卡、顯示能力表；成人路由只列收成人的；ComfyUI 已接上', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const eng = useEngine()
    eng.setImageSources([nai('nai'), { name: 'oai', provider: 'openai_image', apiKey: 'k' }])
    eng.setImageSettings({ ...eng.imageSettings, route: { general: 'oai', adult: 'nai' } })
    const h = await render(pinia, SettingsDialog, { tab: 'img' })
    expect(h).toContain('data-image-source="nai"')
    expect(h).toContain('data-image-source="oai"')
    expect(h).toContain('可以當成人路由')
    expect(h).toContain('只能當一般路由')
    const adult = h.slice(h.indexOf('data-route-adult'), h.indexOf('自動畫圖'))
    expect(adult).toContain('>nai<')
    expect(adult).not.toContain('>oai<')
    expect(h).toContain('ComfyUI（本機）</option>')
  })
})
