// 驗收測試：dev/work/M7-engine-followups-6.md 的介面那一半（CU1～CU3 換上引擎的新欄位）。不變式 2393。
// 描述的中文名（DescriberInfo.name）、句數的建議（FormField.listSuggest）、任務寫不寫正文（PromptTaskInfo.prose）都是引擎給的；這裡只確認介面照它們畫。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, formModel } from '@engine/src'
import { FIELD_TABLES } from '@engine/data/schemas'
import { recipeRows } from '../../src/lib/recipeView'
import { descCountOf } from '../../src/lib/descView'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { DRAFT, PACK } from '../commission/fixtures'
import RecipePanel from '../../src/components/workshop/RecipePanel.vue'
import TaskPage from '../../src/components/workshop/TaskPage.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Pinia = ReturnType<typeof createPinia>

beforeEach(() => { setActivePinia(createPinia()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, props); app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
async function setup() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const ws = useWorkshop(); ws.useStorage(memoryPromptsets()); ws.useUsageStorage(memoryUsage()); await ws.load()
  return { e, ws, pinia }
}

describe('2393 介面讀引擎的中文名、句數建議、寫不寫正文', () => {
  it('配方表每一組欄位帶描述的中文名（DescriberInfo.name），畫面顯示中文名', async () => {
    const { e, ws, pinia } = await setup()
    const ds = e.prompts.describers()
    const place = recipeRows(ws.ctx.defaults, ws.draft, 'narrate', ds).find((r) => r.kind === 'place_desc')!
    const district = place.descs.find((d) => d.kind === 'district')!
    expect(district.name).toBe(ds.find((d) => d.kind === 'district')!.name)
    expect(district.name).toBe('區')
    const h = await render(pinia, RecipePanel, { tkey: 'narrate' })
    expect(h).toMatch(/data-recipe-desc-name[^>]*>區</)
    expect(h).toMatch(/data-recipe-desc-name[^>]*>街區</)
  })

  it('台詞的「N／建議 K 句」讀 FormField.listSuggest：不給登錄表的欄位也算得出來', () => {
    const lines = formModel(FIELD_TABLES.npc!)!.fields.find((f) => f.key === 'lines')!
    expect(lines.listSuggest).toBe(4)
    const v = descCountOf(lines, ['一', '二', '三', '四', '五'], undefined)!
    expect(v.text).toBe('5／建議 4 句')
    expect(v.over).toBe(true)
    expect(descCountOf(lines, ['一', '二'], undefined)!.over).toBe(false)
  })

  it('任務頁的「全文／短版」預設照 PromptTaskInfo.prose：預設資料沒寫 form 的寫正文任務（潤色）是全文，判定是短版', async () => {
    const { ws, pinia } = await setup()
    expect(ws.ctx.tasks.get('polish')!.prose).toBe(true)
    expect((ws.ctx.defaults.tasks.polish as { lore?: unknown } | undefined)?.lore).toBeUndefined()
    const polish = await render(pinia, TaskPage, { tkey: 'polish' })
    expect(polish).toMatch(/<input[^>]*checked[^>]*data-lore-form-full/)
    expect(polish).not.toMatch(/<input[^>]*checked[^>]*data-lore-form-brief/)
    const judge = await render(pinia, TaskPage, { tkey: 'judge' })
    expect(judge).toMatch(/<input[^>]*checked[^>]*data-lore-form-brief/)
  })
})
