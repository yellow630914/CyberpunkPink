// v0.1.9 H12：世界編輯器桌機的「檢查」按鈕（畫面用伺服器端渲染看 HTML；按下去的樣子用瀏覽器看過 1100、1280、1400、1600、390）。
// 不變式 5187：右欄收著時按鈕寫「檢查」，按了打開右欄、停在檢查那一頁；右欄開著時按鈕寫「收起右欄」，不會再有一顆寫「檢查」、按了卻把檢查收掉的按鈕。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContentEntry, WorldPack } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { useEditor } from '../../src/stores/editor'
import WorldEditorScreen from '../../src/screens/WorldEditorScreen.vue'
import source from '../../src/screens/WorldEditorScreen.vue?raw'

// 整個畫面會帶進網頁的路由（要有瀏覽器）：換成空的，測試自己裝一個
vi.mock('../../src/router', () => ({ router: { currentRoute: { value: { path: '/editor' } }, push: () => {}, afterEach: () => {} } }))

const BAD = { id: 'oth_bad', title: '壞任務', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: 'a', kind: 'combat', combat: { foes: ['zz'] } }], endings: [] } as unknown as ContentEntry
const PACK: WorldPack = { format: 'cpp-worldpack', id: 'mine', name: 'mine', version: 1, role: 'player', content: { quest: [BAD] } }
let pinia: Pinia
let ed: ReturnType<typeof useEditor>
beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  ed = useEditor()
  const st = memoryStorage()
  await st.put(PACK)
  ed.useStorage(st)
  ed.useDesignStorage(memoryDesigns())
  await ed.load()
  await ed.open('mine')
})
async function button(): Promise<{ text: string; open: string | undefined; side: boolean }> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)*', component: { template: '<i/>' } }] })
  const html = await renderToString(createSSRApp(WorldEditorScreen).use(pinia).use(router))
  const m = /<button[^>]*data-side-toggle[^>]*>([\s\S]*?)<\/button>/.exec(html)!
  return { text: m[1]!.replace(/<!--.*?-->|<[^>]*>/g, '').trim(), open: /aria-expanded="(\w+)"/.exec(m[0])?.[1], side: /class="panel cut pad side c-side[^>]*>(?:<!--.*?-->)*<div/.test(html) }
}

describe('H12 編輯器的「檢查」按鈕', () => {
  it('右欄收著：寫「檢查」；開著（有錯的自己打開）：寫「收起右欄」', async () => {
    ed.setKind('event')
    const id = ed.page.items[0]!.id
    ed.select('event', id)
    expect(await button()).toEqual({ text: '檢查', open: 'false', side: false })
    ed.select('quest', 'oth_bad')
    expect(ed.selfCounts.errors).toBeGreaterThan(0)
    expect(await button()).toEqual({ text: '收起右欄', open: 'true', side: true })
  })
  it('打開時停在檢查那一頁（系列裡的一筆平常先停在「系列」）', () => {
    const fn = /function flipSide\(\): void \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
    expect(fn).toContain("if (side.value) ed.rightTab = 'check'")
  })
})
