// 0kd-A：指南跳出的錯誤（測試 session 報告 dev/reports-gt2.md）。內容沿用 0cs-4D 的假指南。
// 不變式 3721～3725（3723、3725 已改成新行為，0ke-G）：寫在各條測試的標題。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, nextTick, ref } from 'vue'
import { readFileSync } from 'node:fs'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useSettings } from '../../src/stores/settings'
import { GUIDE_PAGES, useGuides } from '../../src/lib/useGuides'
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
    useGuides().watchPopups(() => false) // 第一次：在不能跳的頁面（標題、編輯器）
    e.guides.markUi('u_a')
    await nextTick()
    useGuides().watchPopups() // 回遊戲頁面：重新掛載
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_a'])
  })

  it('不變式 3722：讀檔（loadSeq 變）時舊紅點記成已提議、不跳', async () => {
    const { e, ui } = start()
    e.guides.markUi('u_a')
    e.loadSeq++
    useGuides().watchPopups()
    await nextTick()
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toEqual(['g_u_a'])
  })

  it('不變式 3723：收到就跳：別的視窗開著也直接蓋上去，不等；換頁（closeAll(true)）時指南留著，其他視窗關掉', async () => {
    const { e, ui } = start()
    useGuides().watchPopups()
    ui.open('bills')
    e.guides.markUi('u_a')
    await nextTick()
    expect(ui.stack.map(d => d.name)).toEqual(['bills', 'guide'])
    expect(ui.stack[1]!.props.guideId).toBe('g_u_a')
    ui.closeAll(true) // 換頁
    expect(ui.stack.map(d => d.name)).toEqual(['guide'])
  })

  it('不變式 3741：App 一直掛著跳指南：canPop 為否（標題、編輯器等頁）不跳，變成可以時補跳；戰鬥中先不跳也不算提議過，結束後再跳', async () => {
    const { e, ui } = start()
    const can = ref(false)
    useGuides().watchPopups(() => can.value)
    e.guides.markUi('u_a')
    await nextTick()
    expect(ui.stack).toHaveLength(0)
    can.value = true
    await nextTick()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_a'])
  })

  it('不變式 4395：委託頁也是收到就跳的頁面（接案後馬上換到委託頁，「踩點」指南不再等回主畫面才跳；r47）；標題、編輯器照舊不跳', async () => {
    expect([...GUIDE_PAGES].sort()).toEqual(['/', '/commission', '/outside', '/site', '/subnet'])
    const { e, ui } = start()
    const path = ref('/')
    useGuides().watchPopups(() => GUIDE_PAGES.has(path.value))
    path.value = '/commission' // 接案：先換頁，指南才收到
    e.guides.markUi('u_a')
    await nextTick()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_a'])
  })
  it('不變式 3742：指南的遮罩點了不關（Dialog 的 noBackdropClose）、只能按指南上的按鈕；按「知道了」或卸載才記成看過', () => {
    const dlg = readFileSync('src/components/Dialog.vue', 'utf8')
    expect(dlg).toContain('@mousedown.self="!noBackdropClose && close($event)"')
    const gd = readFileSync('src/dialogs/GuideDialog.vue', 'utf8')
    expect(gd).toContain('no-backdrop-close')
    expect(gd).not.toContain('unoffer')
    expect(gd).not.toContain('SEEN_MS')
  })

  it('不變式 3724：從標題進世界編輯器：只跳「世界編輯器」，局裡留著的舊紅點不搶位', () => {
    const { e, ui } = start()
    e.guides.markUi('u_a'); e.guides.markUi('u_b'); e.guides.markUi('u_c') // 舊的未看
    const g = useGuides()
    g.triggerUi('editor')
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_u_editor'])
  })

  it('不變式 3725：伺服端渲染指南框不記成看過；按「知道了」關掉才記', async () => {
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
    g.markSeen('g_u_a')
    expect(e.guides.log().seen).toContain('g_u_a')
  })
})
