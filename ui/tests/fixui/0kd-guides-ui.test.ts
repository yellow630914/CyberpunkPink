// 0kd-A：指南跳出的錯誤（測試 session 報告 dev/reports-gt2.md）。內容沿用 0cs-4D 的假指南。
// 不變式 3721～3725：寫在各條測試的標題。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useSettings } from '../../src/stores/settings'
import { POP_DELAY_MS, useGuides } from '../../src/lib/useGuides'
import { DRAFT } from '../commission/fixtures'
import GuideDialog from '../../src/dialogs/GuideDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const G = (id: string, category: string, ui: string): Rec => ({
  id, name: `${id} 名`, category, title: `${id} 的標題`, summary: `${id} 的一句說明。`, trigger: { ui },
  pages: [{ image: `圖：${id}。`, text: `${id} 的第一頁。` }],
})
const PACK = { id: 'kd_guides', content: { guide: [G('g_u_a', 'basic', 'u_a'), G('g_u_b', 'basic', 'u_b'), G('g_u_c', 'basic', 'u_c'), G('g_u_editor', 'system', 'editor')] } } as unknown as ContentPack

function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  const st = useSettings()
  st.s.guidePopups = true
  return { e, pinia, ui: useUi(), st }
}
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers() })

describe('0kd-A 指南跳出', () => {
  it('不變式 3721：每一局只 prime 一次：戰鬥、委託流程裡收到的紅點，回主畫面重新掛載後不被吃掉、補跳出來', async () => {
    const { e, ui } = start()
    useGuides().watchPopups() // 第一次進主畫面
    ui.open('bills') // 離開主畫面做事（流程視窗開著）時收到
    e.guides.markUi('u_a')
    await nextTick()
    vi.advanceTimersByTime(POP_DELAY_MS)
    ui.closeAll()
    useGuides().watchPopups() // 回主畫面：重新掛載
    vi.advanceTimersByTime(POP_DELAY_MS)
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_a'])
  })

  it('不變式 3722：讀檔（loadSeq 變）時舊紅點記成已提議、不跳', async () => {
    const { e, ui } = start()
    e.guides.markUi('u_a')
    e.loadSeq++
    useGuides().watchPopups()
    await nextTick()
    vi.advanceTimersByTime(POP_DELAY_MS)
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toEqual(['g_u_a'])
  })

  it('不變式 3723：新收到的先等一小段再判斷忙不忙：同一個動作帶出來的視窗晚一拍開，指南留著不蓋上去', async () => {
    const { e, ui } = start()
    useGuides().watchPopups()
    e.guides.markUi('u_a')
    await nextTick()
    vi.advanceTimersByTime(POP_DELAY_MS - 100)
    ui.open('bills') // 同一個動作帶出來、晚一拍才開
    await nextTick()
    vi.advanceTimersByTime(POP_DELAY_MS)
    expect(ui.stack.map(d => d.name)).toEqual(['bills'])
    ui.closeAll()
    await nextTick()
    vi.advanceTimersByTime(POP_DELAY_MS)
    expect(ui.stack[0]).toMatchObject({ name: 'guide', props: { guideId: 'g_u_a' } })
  })

  it('不變式 3724：從標題進世界編輯器：只跳「世界編輯器」，局裡留著的舊紅點不搶位', () => {
    const { e, ui } = start()
    e.guides.markUi('u_a'); e.guides.markUi('u_b'); e.guides.markUi('u_c') // 舊的未看
    const g = useGuides()
    g.triggerUi('editor')
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_editor'])
  })

  it('不變式 3725：指南框被換頁關掉、還沒看就不記成看過，也不算提議過（回主畫面再跳）；伺服端渲染不記看過', async () => {
    const { e, pinia, ui } = start()
    const g = useGuides()
    g.primeOnce()
    e.guides.markUi('u_a')
    g.popNew()
    expect(ui.stack[0]).toMatchObject({ props: { guideId: 'g_u_a' } })
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await r.push('/'); await r.isReady()
    const app = createSSRApp(GuideDialog, { entryId: 1, guideId: 'g_u_a' })
    app.use(pinia); app.use(r)
    await renderToString(app)
    expect(e.guides.log().seen).not.toContain('g_u_a')
    // 換頁關掉：unoffer 之後再 popNew 又跳
    ui.closeAll()
    g.popNew()
    expect(ui.stack).toHaveLength(0)
    g.unoffer('g_u_a')
    g.popNew()
    expect(ui.stack[0]).toMatchObject({ props: { guideId: 'g_u_a' } })
  })
})
