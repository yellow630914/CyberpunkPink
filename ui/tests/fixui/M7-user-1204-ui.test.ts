// 驗收測試：dev/work/M7-user-1204-fixes.md（使用者 2026-12-04）的介面兩項。
// 1. 戒嚴（bridges.fee 是 null）：引擎不列付錢過，介面不畫付錢過的兩項，硬闖的兩項照舊。
// 2. 生圖年齡段：min 低於 18 的段引擎照舊丟掉；草稿裡留著這樣的段時，那一列旁邊顯示「年齡段要 18 以上，低於 18 的不會存下來。」，沒有就不顯示。介面不擋、不改、不刪。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { GridView } from '@engine/src'
import { fakeImageFactory } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { IMAGE_PROVIDERS } from '../../src/ai/image'
import { hereItems } from '../../src/lib/worldView'
import { patchCell } from '../../src/lib/imagePromptEdit'
import { DRAFT, PACK } from '../commission/fixtures'
import ImagePane from '../../src/components/workshop/ImagePane.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } }
const NOTE = '年齡段要 18 以上，低於 18 的不會存下來。'

beforeEach(() => { vi.unstubAllGlobals() })

describe('M7-user-1204：戒嚴不能付錢過（介面）', () => {
  const grid = (ids: string[]): GridView => ({ here: { uses: ids.map((id) => ({ id, name: id, block: null })) } } as unknown as GridView)
  it('引擎有列 world.pay：拆成現金與帳戶兩項；引擎沒列（fee 是 null）：沒有任何付錢過的項，硬闖的兩項照舊', () => {
    expect(hereItems(grid(['world.go', 'world.pay', 'world.force'])).map((i) => i.id)).toEqual(['world.go', 'world.pay:cash', 'world.pay:cred', 'world.force:intimidate', 'world.force:negotiate'])
    const martial = hereItems(grid(['world.go', 'world.force']))
    expect(martial.map((i) => i.id)).toEqual(['world.go', 'world.force:intimidate', 'world.force:negotiate'])
    expect(martial.some((i) => i.id.startsWith('world.pay'))).toBe(false)
  })
})

describe('M7-user-1204：生圖年齡段的提示', () => {
  async function render() {
    vi.stubGlobal('localStorage', mem())
    vi.stubGlobal('document', { documentElement: { dataset: {} } })
    const pinia = createPinia()
    setActivePinia(pinia)
    ;(IMAGE_PROVIDERS as Rec).fake = fakeImageFactory()
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const ws = useWorkshop()
    ws.useStorage(memoryPromptsets())
    ws.useUsageStorage(memoryUsage())
    await ws.load()
    const html = async (): Promise<string> => {
      const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
      await r.push('/')
      await r.isReady()
      const app = createSSRApp(ImagePane)
      app.use(pinia)
      app.use(r)
      return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
    }
    return { e, ws, html }
  }
  const setAge = (e: ReturnType<typeof useEngine>, ws: ReturnType<typeof useWorkshop>, age: Array<{ min: number; tags: string }>): void => {
    ws.edit((s) => ({ ...s, image: patchCell(ws.draft.image, e.images.defaults(), 'tags.age', age) }))
  }

  it('草稿裡的年齡段都在 18 以上：沒有提示；有一段低於 18：顯示那一句，而且那一列照引擎的清理消失（不擋、不改草稿）', async () => {
    const { e, ws, html } = await render()
    expect(await html()).not.toContain('data-age-note')
    setAge(e, ws, [{ min: 18, tags: 'adult' }])
    let h = await html()
    expect(h).not.toContain('data-age-note')
    expect(h.match(/data-age-band/g)).toHaveLength(1)
    setAge(e, ws, [{ min: 18, tags: 'adult' }, { min: 15, tags: 'x' }])
    h = await html()
    expect(h).toMatch(/data-age-note[^>]*>年齡段要 18 以上，低於 18 的不會存下來。</)
    expect(h.replace(/<[^>]+>/g, '')).toContain(NOTE)
    expect(h.match(/data-age-band/g)).toHaveLength(1)
    // 草稿照原樣留著，介面沒有動它
    expect((ws.draft.image as Rec).tags.age).toEqual([{ min: 18, tags: 'adult' }, { min: 15, tags: 'x' }])
  })
})
