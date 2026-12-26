// SD-8（dev/work/quest-designer-v2.md 第 4 節第 2 步；dev/adr/0141；UI 15.2.4）：系列設計的第 2 步可以請 AI 起草一個新的人物。
//   引擎用真的（FakeProvider）；存取用記憶體版，「重新整理」是換一個 pinia、接同一份存的東西。寫法同 SD-7-series-design.test.ts。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, SERIES_NEW_PERSON, SERIES_PERSON_KEY, inputOf } from '@engine/src'
import type { SeriesPerson } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useSeriesDesign } from '../../src/stores/seriesDesign'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { DRAFT, PACK } from '../commission/fixtures'
import SeriesDesignPanel from '../../src/components/editor/SeriesDesignPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
async function render(pinia: Pinia): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(SeriesDesignPanel)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const words = (h: string): string => h.replace(/<[^>]*>/g, ' ')

function browser() {
  const packs = memoryStorage()
  const rows = new Map<string, unknown>(), series = new Map<string, unknown>()
  return {
    series,
    async open(fake = new FakeProvider()) {
      const pinia = createPinia()
      setActivePinia(pinia)
      const e = useEngine()
      e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
      expect(e.createCharacter(DRAFT)).toEqual([])
      e.setAi({ useAi: true })
      const ws = useWorkshop()
      ws.useStorage(memoryPromptsets())
      ws.useUsageStorage(memoryUsage())
      await ws.load()
      const ed = useEditor()
      ed.useStorage(packs)
      ed.useDesignStorage(memoryDesigns(rows, series))
      await ed.load()
      const s = useSeriesDesign()
      await s.open()
      return { e, ed, ws, s, pinia, fake }
    },
  }
}
type Opened = Awaited<ReturnType<ReturnType<typeof browser>['open']>>
const WISH = { request: '替一個修槍的人做一個小系列。', districts: ['hive'], person: SERIES_NEW_PERSON, quests: 1, events: 3 }
const mine = (ed: Rec, kind: string): Rec[] => ed.pack.content?.[kind] ?? []
const stages = (fake: FakeProvider): string[] => [...fake.requestsFor('series_designer'), ...fake.requestsFor('quest_designer')].map(r => String(inputOf<Rec>(r).stage))
async function written(o: Opened): Promise<void> {
  o.s.setForm(WISH)
  await o.s.writePerson()
  await o.s.writePlan()
  await o.s.writeItems()
}

describe('不變式（待編號）：第 2 步選世界裡的人，或請 AI 起草一個新的人', () => {
  it('第 1 步只問需求；第 2 步兩個選項；新的人還沒寫好，到不了大綱', async () => {
    const { s, fake, pinia } = await browser().open()
    expect(s.stepReason(2)).toContain('需求')
    s.setForm({ request: WISH.request, districts: ['hive'] })
    expect(s.stepReason(2)).toBeNull()
    expect(await render(pinia)).not.toContain('data-series-people')
    s.go(2)
    const h = await render(pinia)
    expect(h).toContain('data-series-who-world')
    expect(h).toContain('data-series-who-new')
    expect(h).toContain('data-series-people')
    s.setForm({ person: SERIES_NEW_PERSON })
    expect(s.stepReason(3)).toContain('新的人')
    await s.writePlan()
    expect(stages(fake)).toEqual([])
    const blank = await render(pinia)
    expect(blank).toContain('寫人物')
    expect(blank).not.toContain('data-series-people')
    await s.writePerson()
    expect(stages(fake)).toEqual(['person'])
    expect([s.step, s.stepReason(3), s.design!.person!.name]).toEqual([2, null, '阿假'])
    expect(s.design!.records).toHaveLength(1)
    const card = await render(pinia)
    expect(card).toContain('data-series-card-person')
    expect(card).toContain('阿假')
    expect(card).toContain('（假的服務商）個性')
    // 代號與英文的格子不給玩家看
    expect(words(card)).not.toMatch(/\b(npc_\w+|b_hive\w*|noon|female|gunner|wpn_\w+|haunts|paths)\b/)
  })

  it('改人物卡：不叫 AI，之後送的就是改過的；重寫先問，問過才換掉', async () => {
    const o = await browser().open()
    const { s, fake } = o
    s.setForm(WISH)
    await s.writePerson()
    const p = s.design!.person!
    s.editPerson({ ...p, name: '阿絮', hook: '她在找一把槍。', age: 41 })
    expect(stages(fake)).toEqual(['person'])
    await s.writePlan()
    const sent = JSON.stringify(fake.requestsFor('series_designer').at(-1)!.messages)
    expect(sent.includes('阿絮') && sent.includes('她在找一把槍。')).toBe(true)
    await s.writePerson()
    expect(s.asking).toBe('person')
    expect(s.design!.person!.name).toBe('阿絮')
    await s.writePerson(true)
    expect(s.asking).toBeNull()
    expect(s.design!.person!.name).toBe('阿假')
    expect(stages(fake)).toEqual(['person', 'plan', 'person'])
  })

  it('人物有問題（不滿 18 歲、沒有名字）：說清楚是哪一格，AI 不再往下寫；改好就能寫', async () => {
    const o = await browser().open()
    await written(o)
    const { s, fake, pinia } = o
    const n = stages(fake).length, p = json(s.design!.person!)
    s.go(2)
    s.editPerson({ ...p, age: 17 })
    expect(s.personProblems.join()).toMatch(/年齡.*18/)
    expect(await render(pinia)).toContain('年齡')
    await s.writeItems(['e1'])
    await s.writePlan(true)
    await s.rewriteStage('q1', 'rewards')
    await s.fix()
    expect(stages(fake)).toHaveLength(n)
    s.editPerson(p)
    expect(s.personProblems).toEqual([])
    await s.writeItems(['e1'])
    expect(stages(fake)).toHaveLength(n + 1)
  })

  it('換過人物的介紹：大綱與寫好的提醒可以重寫；換成世界裡的人再換回來，他還在', async () => {
    const o = await browser().open()
    await written(o)
    const { s, pinia } = o
    s.editPerson({ ...json(s.design!.person!), personality: '話變多了。' })
    expect(s.staleKeys).toHaveLength(4)
    s.go(3)
    expect(await render(pinia)).toContain('data-series-plan-stale')
    s.setForm({ person: 'npc_xiaomai' })
    expect(JSON.stringify(s.design!.plan)).not.toContain(SERIES_NEW_PERSON)
    expect(s.packRows.some(r => r.kind === 'npc')).toBe(false)
    s.setForm({ person: SERIES_NEW_PERSON })
    expect(s.design!.person!.personality).toBe('話變多了。')
    expect(s.packRows.some(r => r.kind === 'npc')).toBe(true)
  })
})

describe('不變式（待編號）：新的人物和整組一起放進世界包、存進草稿', () => {
  it('放進去：多一筆人物，沒有錯；再放一次是更新同一筆', async () => {
    const o = await browser().open()
    await written(o)
    const { s, ed, pinia } = o
    s.edit({ op: 'item', key: 'e1', patch: { who: [SERIES_NEW_PERSON] } }) // 假的服務商寫的大綱用的是目錄第一位
    s.go(5)
    expect(s.errorCount).toBe(0)
    const h = await render(pinia)
    expect(h).toContain('人物')
    expect(h).toContain('阿假')
    expect(s.place()).toBe(true)
    expect(mine(ed, 'npc')).toHaveLength(1)
    expect(ed.errorTotal).toBe(0)
    const id = mine(ed, 'npc')[0]!.id
    expect(id).toBe('npc_fake_person')
    expect(JSON.stringify(ed.pack.content)).not.toContain(SERIES_NEW_PERSON)
    expect(JSON.stringify(mine(ed, 'event'))).toContain(id)
    s.editPerson({ ...json(s.design!.person!), name: '阿絮', slug: 'other' })
    expect(s.packRows.filter(r => r.state === 'update').map(r => r.kind)).toEqual(['npc'])
    s.place()
    expect(mine(ed, 'npc').map(n => [n.id, n.name])).toEqual([[id, '阿絮']])
    expect(s.packRows.every(r => r.state === 'same')).toBe(true)
  })

  it('人物有錯：錯列在他那一列', async () => {
    const o = await browser().open()
    await written(o)
    const { s, pinia } = o
    s.editPerson({ ...json(s.design!.person!), kit: ['wpn_nope'], home: 'b_nowhere' } as SeriesPerson)
    s.go(5)
    expect(s.issuesOf(SERIES_PERSON_KEY).length).toBeGreaterThan(0)
    expect(s.errorCount).toBeGreaterThan(0)
    expect(await render(pinia)).toContain('「阿假」的住處')
  })

  it('重新整理：他還在、還認得，接著寫得下去', async () => {
    const b = browser()
    const a = await b.open()
    a.s.setForm(WISH)
    await a.s.writePerson()
    const was = json(a.s.design!.person!)
    await a.s.flush()
    const c = await b.open()
    expect([c.s.step, c.s.form.person, c.s.design!.person]).toEqual([a.s.step, SERIES_NEW_PERSON, was])
    await c.s.writePlan()
    expect(c.s.design!.plan!.items.length).toBeGreaterThan(0)
    expect(JSON.stringify(c.fake.requestsFor('series_designer')[0]!.messages)).toContain('阿假')
  })

  it('沒寫成：說原因，可以再試；取消也一樣', async () => {
    const { s, pinia } = await browser().open(new FakeProvider({ byTask: { series_designer: [{ json: {} }, { json: {} }, { json: {} }] } }))
    s.setForm(WISH)
    s.go(2)
    await s.writePerson()
    expect(s.design!.person).toBeNull()
    expect(await render(pinia)).toContain('data-series-outcome')
    await s.writePerson()
    expect(s.design!.person!.name).toBe('阿假')
  })
})
