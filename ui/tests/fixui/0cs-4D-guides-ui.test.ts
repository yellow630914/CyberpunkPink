// 0cs-4D：指南的畫面讀引擎。引擎記上一張之後，「跳出指南」開著就跳出對話框、關著只亮紅點；備忘錄照類分組；成人的指南被內容篩選關掉時不列。
// 什麼時候收、收哪一張都是引擎的（features/guides）；這裡只看介面把引擎給的東西顯示出來、照設定決定跳不跳。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useSettings } from '../../src/stores/settings'
import { useGuides } from '../../src/lib/useGuides'
import { DRAFT } from '../commission/fixtures'
import MemoDialog from '../../src/dialogs/MemoDialog.vue'
import GuideDialog from '../../src/dialogs/GuideDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')

const G = (id: string, category: string, ui: string, o: Rec = {}): Rec => ({
  id, name: `${id} 名`, category, title: `${id} 的標題`, summary: `${id} 的一句說明。`, trigger: { ui },
  pages: [{ image: `圖：${id} 的示意圖。`, text: `${id} 的第一頁。` }, { image: '圖：第二張。', text: '第二頁。' }], ...o,
})
const PACK: ContentPack = {
  id: 'cs4d_guides',
  content: { guide: [G('g_u_bag', 'character', 'u_bag'), G('g_u_main', 'basic', 'u_main'), G('g_u_save', 'system', 'u_save'), G('g_u_adult', 'adult', 'u_adult', { tags: ['cs_kink'] })] },
} as unknown as ContentPack

function start(rules: Rec = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, testContent: [PACK], ...(Object.keys(rules).length ? { rules } : {}) })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia, ui: useUi(), st: useSettings() }
}
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  setActivePinia(createPinia())
})
const cats = (h: string) => [...h.matchAll(/class="cat"[^>]*>([^<]+)</g)].map(m => m[1])

describe('0cs-4D 指南讀引擎', () => {
  it('引擎記上一張之後：「跳出指南」開著就跳出對話框', () => {
    const { e, ui, st } = start()
    st.s.guidePopups = true
    const g = useGuides()
    g.prime()
    expect(ui.stack).toHaveLength(0)
    g.triggerUi('u_bag')
    expect(e.guides.log().got).toEqual(['g_u_bag'])
    expect(ui.stack).toHaveLength(1)
    expect(ui.stack[0]).toMatchObject({ name: 'guide', props: { guideId: 'g_u_bag' } })
    // 同一個鍵再來一次：已經收過，不再跳
    ui.closeAll()
    g.triggerUi('u_bag')
    expect(ui.stack).toHaveLength(0)
  })

  it('關著「跳出指南」：只收進備忘錄、亮紅點，不跳出', () => {
    const { e, ui, st } = start()
    st.s.guidePopups = false
    const g = useGuides()
    g.prime()
    g.triggerUi('u_main')
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toEqual(['g_u_main'])
    expect(g.unseen.value).toEqual(['g_u_main'])
  })

  it('一次最多連跳兩張（0ku-2：一張一張來，上一張關掉才跳下一張，不疊在一起），其餘留紅點', () => {
    const { e, ui, st } = start()
    st.s.guidePopups = true
    const g = useGuides()
    g.prime()
    e.guides.markUi('u_bag'); e.guides.markUi('u_main'); e.guides.markUi('u_save')
    g.popNew()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_bag'])
    g.popNew()
    expect(ui.stack).toHaveLength(1)
    ui.close()
    g.popNew()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_main'])
    ui.close()
    g.popNew()
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toHaveLength(3)
    // 這一輪結束之後，新收到的又能跳
    e.guides.markUi('u_adult')
    g.popNew()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_adult'])
  })

  it('0ke-G：別的視窗開著也直接跳、蓋在上面（不變式 3713 改寫）；戰鬥中先不跳', () => {
    const { e, ui, st } = start()
    st.s.guidePopups = true
    const g = useGuides()
    g.prime()
    ui.open('bills')
    g.triggerUi('u_bag')
    expect(e.guides.log().got).toEqual(['g_u_bag'])
    expect(ui.stack.map(d => d.name)).toEqual(['bills', 'guide'])
    // 蓋全畫面的層（事件、任務結果）開著也一樣跳
    ui.closeAll()
    const drop = ui.addLayer({ locked: false, close: () => {} })
    g.triggerUi('u_main')
    expect(ui.stack[0]).toMatchObject({ name: 'guide', props: { guideId: 'g_u_main' } })
    drop()
  })

  it('指南對話框顯示引擎的標題與頁，（0kd 起）不在渲染時就記成看過', async () => {
    const { e, pinia } = start()
    e.guides.markUi('u_bag')
    const h = await render(pinia, GuideDialog, { guideId: 'g_u_bag' })
    const t = text(h)
    expect(t).toContain('g_u_bag 的標題')
    // 0ll-C：頁上的 image 是給畫師的描述、不是圖檔位址時不畫空框，也不把描述當字印出來
    expect(t).not.toContain('g_u_bag 的示意圖')
    expect(h).not.toContain('data-guide-figure')
    expect(t).toContain('g_u_bag 的第一頁')
    expect(t).toContain('1／2')
    // 看過的記法改在 0kd（框真的開著一小段、或按了知道了才記）；伺服端渲染沒有掛載，不記
    expect(e.guides.log().seen).not.toContain('g_u_bag')
  })

  it('備忘錄的「指南」分頁：照類分組，只列收過的，沒看過的有紅點', async () => {
    const { e, pinia } = start()
    e.guides.markUi('u_save'); e.guides.markUi('u_main'); e.guides.markUi('u_bag')
    e.guides.mark('g_u_main', 'seen')
    const h0 = await render(pinia, MemoDialog, { tab: 'guides' })
    const t = text(h0)
    expect(cats(h0)).toEqual(['基礎', '角色', '系統'])
    expect(t).toContain('g_u_main 的標題')
    expect(t).toContain('g_u_bag 的一句說明')
    const h = await render(pinia, MemoDialog, { tab: 'guides' })
    expect((h.match(/aria-label="沒看過"/g) ?? []).length).toBe(2)
  })

  it('成人的指南：內容篩選關掉那個標籤時不收、不列；開著時列在「成人」', async () => {
    const off = start({ contentOff: ['cs_kink'] })
    expect(off.e.guides.markUi('u_adult')).toBe(false)
    expect(off.e.guides.list()).toEqual([])
    expect(text(await render(off.pinia, MemoDialog, { tab: 'guides' }))).not.toContain('g_u_adult')

    const on = start()
    expect(on.e.guides.markUi('u_adult')).toBe(true)
    expect(on.e.guides.list().map(x => x.category)).toEqual(['adult'])
    expect(text(await render(on.pinia, MemoDialog, { tab: 'guides' }))).toContain('g_u_adult 的標題')
  })
})
