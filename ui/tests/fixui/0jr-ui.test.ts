// 0jr-B：指南疊在最上層、標籤用中文類名、步驟列的「套用」改白話、談按鈕不被切掉、開場小窗擋住時灰掉的原因多一句。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import GuideDialog from '../../src/dialogs/GuideDialog.vue'
import ChainBar from '../../src/components/ChainBar.vue'
import { DRAFT } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Rec = Record<string, unknown>
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const PACK = { id: 'jr_guides', content: { guide: [{ id: 'g_jr', name: 'jr', category: 'commission', title: '打工', summary: 's', trigger: { ui: 'u_jr' }, pages: [{ image: 'x', text: '第一頁。' }] }] } } as unknown as ContentPack
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

describe('0jr-B', () => {
  it('指南：標籤是中文類名、疊在事件／結果視窗上面', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
    const h = await render(pinia, GuideDialog, { entryId: 1, guideId: 'g_jr' })
    expect(h).toMatch(/class="sys"[^>]*>委託</)
    expect(h).not.toContain('>SYS<')
    expect(h).toMatch(/z-index:\s*calc\(var\(--z-dialog\)\s*\+\s*1\)/)
  })
  it('步驟列：「套用」顯示成「寫入結果」', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = await render(pinia, ChainBar, { steps: [{ id: 'apply', status: 'done' }], busy: false, actions: () => ({ retry: 'x', useRules: 'x', reroll: 'x' }), name: () => '套用' })
    expect(h).toContain('寫入結果')
    expect(h).not.toContain('>套用<')
  })
  it('談話框的按鈕區右下留白、不被斜切角切掉', () => {
    const s = readFileSync('src/dialogs/TalkDialog.vue', 'utf8')
    expect(s).toMatch(/\.dock \{ flex: none;[^}]*padding: var\(--space-4\) var\(--space-6\) var\(--space-6\)/)
  })
  it('鎖住的視窗點到狀態列那一帶會說明為什麼不能存讀', () => {
    const s = readFileSync('src/components/Dialog.vue', 'utf8')
    expect(s).toContain('現在不能開存檔與讀檔的視窗')
  })
})
