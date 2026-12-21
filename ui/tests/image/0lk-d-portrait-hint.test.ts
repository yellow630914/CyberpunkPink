import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fakeImageFactory } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { IMAGE_PROVIDERS } from '../../src/ai/image'
import { DRAFT, PACK } from '../commission/fixtures'
import PortraitFrame from '../../src/components/image/PortraitFrame.vue'

/** 0lk-D：立繪框的長說明（沒有服務、成人路由不能用、自動畫立繪的條件）收進「?」，畫面上只留短狀態 */
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Rec = Record<string, any>
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } }
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
let seedNo = 900

async function setup(sources: boolean) {
  vi.stubGlobal('localStorage', mem())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const pinia = createPinia()
  setActivePinia(pinia)
  ;(IMAGE_PROVIDERS as Rec).fake = fakeImageFactory()
  const e = useEngine()
  if (sources) {
    e.setImageSources([{ name: '假的', provider: 'fake' }])
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的' } })
  } else {
    e.setImageSources([])
    e.setImageSettings({ ...e.imageSettings, route: {} })
  }
  e.newGame({ seed: seedNo++, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia, subject: { kind: 'player', id: e.state.pc as string } }
}
beforeEach(() => { vi.unstubAllGlobals() })

describe('0lk-D 立繪框：長說明在「?」裡、不攤在畫面上', () => {
  it('沒有生圖服務：畫面上只有「現在畫不了」與「?」；引擎的原因句不出現在畫面文字', async () => {
    const { e, pinia, subject } = await setup(false)
    const why = (e.images.route('general') as { reason: string }).reason
    expect(why.length).toBeGreaterThan(20)
    const h = await render(pinia, PortraitFrame, { subject })
    expect(h).toContain('aria-disabled="true"')
    expect(h).toMatch(/data-why[^>]*><span class="hint-wrap"/)
    expect(text(h)).not.toContain(why)
    expect(text(h)).not.toContain('生圖來源')
  })
  it('自動畫立繪：畫面上只有開／關與「到設定改」；條件句在「?」', async () => {
    const { e, pinia, subject } = await setup(true)
    e.setImageSettings({ ...e.imageSettings, auto: { ...e.imageSettings.auto, portrait: true } })
    const h = await render(pinia, PortraitFrame, { subject })
    expect(text(h)).toContain('自動畫：開')
    expect(text(h)).not.toContain('第一次和對方')
    expect(text(h)).not.toContain('性別變了')
    expect(h).toMatch(/data-auto-note[^>]*><button[^>]*data-open-settings[^>]*>自動畫：開<\/button><span class="hint-wrap"/)
    expect(h).toContain('data-open-settings')
  })
  it('原始碼：三段長句都是 Hint 的內容', () => {
    const s = readFileSync(new URL('../../src/components/image/PortraitFrame.vue', import.meta.url), 'utf8')
    expect(s).toContain('${adultRoute.reason}')
    expect(s).toContain('${why}')
    expect(s).toContain(':text="AUTO_HINT"')
    expect(s).not.toMatch(/<small[^>]*>\{\{ (why|adultRoute\.reason) \}\}<\/small>/)
  })
})
