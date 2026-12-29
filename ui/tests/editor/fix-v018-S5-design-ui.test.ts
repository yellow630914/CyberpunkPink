// v0.1.8 S5（使用者 2026-12-28「都照建議」）：兩個設計師的格式補強，畫面那一半。
//   引擎用真的（FakeProvider）；畫面用 SSR，按鈕用面板的事件接的那幾支函式。請求與接線的規則在引擎的 fix-v018-s5-designer-format。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, sectionOf, seriesCatalog, startDesign } from '@engine/src'
import type { AiRequest, DesignerOutline, SeriesEventDraft, SeriesPlanItem } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useSeriesDesign } from '../../src/stores/seriesDesign'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { itemLine } from '../../src/lib/designView'
import { DRAFT, PACK } from '../commission/fixtures'
import DesignBeats from '../../src/components/editor/DesignBeats.vue'
import QuestDesignPanel from '../../src/components/editor/QuestDesignPanel.vue'
import SeriesDesignPanel from '../../src/components/editor/SeriesDesignPanel.vue'
import SeriesEvent from '../../src/components/editor/SeriesEvent.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp({ render: () => h(comp, props) })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
async function open() {
  const fake = new FakeProvider(), pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  const ed = useEditor()
  ed.useStorage(memoryStorage())
  ed.useDesignStorage(memoryDesigns(new Map(), new Map()))
  await ed.load()
  const s = useSeriesDesign()
  await s.open()
  return { ed, s, pinia, fake }
}
const count = (x: string, a: string): number => x.split(a).length - 1
const WISH = '他要更冷淡一點，不要道歉。'
const has = (r: AiRequest): Array<string | boolean> => [sectionOf(r, 'wish') ?? '', (sectionOf(r, 'last') ?? null) !== null]

describe('不變式 5048：每一個重寫都有「想怎麼改」，寫的字原樣送出，附上一版', () => {
  it('系列的大綱、事件、任務；第一次寫沒有', async () => {
    const { s, pinia, fake } = await open()
    s.setForm({ request: '替小麥做一個小系列。', districts: ['hive'], person: 'npc_xiaomai', quests: 1, events: 1 })
    await s.writePlan()
    await s.writeItems()
    expect(fake.requests.map(has).filter(x => x[0] !== '' || x[1])).toEqual([])
    const key = (kind: string): string => s.design!.plan!.items.find(x => x.kind === kind)!.key

    s.go(4)
    expect(count(await render(pinia, SeriesDesignPanel), 'data-rewrite-wish')).toBe(s.design!.plan!.items.length)
    fake.requests.length = 0
    await s.writeItems([key('event')], WISH)
    expect(has(fake.requests[0]!)).toEqual([WISH, true])
    fake.requests.length = 0
    await s.rewriteStage(key('quest'), 'rewards', WISH)
    expect(has(fake.requests[0]!)).toEqual([WISH, true])
    fake.requests.length = 0
    await s.rewriteStage(key('quest'), 'nodes', '')
    expect(has(fake.requests[0]!)).toEqual(['', true])

    s.go(3)
    await s.writePlan()
    expect(await render(pinia, SeriesDesignPanel)).toContain('data-rewrite-wish')
    fake.requests.length = 0
    await s.writePlan(true, WISH)
    expect(has(fake.requests[0]!)).toEqual([WISH, true])
  })

  it('一條任務的面板：寫過任務點之後才有那一格', async () => {
    const { ed, pinia } = await open()
    const { design } = useEngine().prompts
    ed.design = await design.outline(startDesign(ed.view, { request: '找回備用鑰匙。', prefix: 'oth', districts: ['hive'], people: [], tags: [] }))
    expect(await render(pinia, QuestDesignPanel)).not.toContain('data-rewrite-wish')
    ed.design = await design.rest(ed.ctx, ed.packId, ed.design!)
    expect(await render(pinia, QuestDesignPanel)).toContain('data-rewrite-wish')
  })
})

describe('不變式 5049：時段、先不要、全部或任一都可以改', () => {
  const item = (o: Partial<SeriesPlanItem> = {}): SeriesPlanItem => ({ key: 'a', kind: 'event', title: '甲', gist: '', moment: 'street', block: '', facility: '', after: [], on: 'any', affinity: 0, who: [], ...o })
  it('大綱收合的那一行寫得出限哪個時段；沒限的不寫；線索那一件沒有時段可選', async () => {
    expect(itemLine(item({ time: ['prime', 'dawn'] }), [], [])).toBe('在街上・清晨、黃金時段・一開始就有')
    expect(itemLine(item(), [], [])).toBe('在街上・一開始就有')
  })

  const option = (o: Record<string, unknown> = {}) => ({ text: '做', check: { skill: 'negotiate', dc: 12 }, success: [], fail: [], ...o })
  const event = (options: unknown[], lead = false) => async () => {
    const { pinia, s } = await open()
    s.setForm({ request: '一', districts: ['hive'] })
    const draft = { key: 'a', text: '正文', hint: '', options } as unknown as SeriesEventDraft
    return render(pinia, SeriesEvent, { draft, lead, catalog: seriesCatalog(useEditor().view, { request: '一', districts: ['hive'], person: '', quests: 1, events: 1, tags: [] }) })
  }
  it('先不要：一件最多一個；勾了就沒有檢定與結果；線索那一件也有（v0.1.9 H1）', async () => {
    const free = await event([option(), option()])()
    expect([count(free, 'data-f="later"'), count(free, 'data-f="skill"')]).toEqual([2, 2])
    const one = await event([option(), option({ later: true })])()
    expect([count(one, 'data-f="later"'), count(one, 'data-f="skill"')]).toEqual([1, 1])
    expect(count(await event([option(), option()], true)(), 'data-f="later"')).toBe(2)
  })

  it('任務點：每一點都能限時段；接在兩點後面的才有全部或任一', async () => {
    const { pinia } = await open()
    const beat = (key: string, after: string[]) => ({ key, title: key, kind: 'story', at: { where: '', id: '', facility: '', floor: 0 }, who: [], after, gist: '' })
    const outline = { beats: [beat('a', []), beat('b', ['a']), beat('c', ['a', 'b'])] } as unknown as DesignerOutline
    const x = await render(pinia, DesignBeats, { outline })
    expect([count(x, 'data-time="深夜"'), count(x, 'data-f="need"')]).toEqual([3, 1])
    expect(x).toContain('「a」「b」')
  })
})
