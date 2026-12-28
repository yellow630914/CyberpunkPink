// SD-7（dev/work/quest-designer-v2.md 第 1、4 節與 6.2 節；dev/adr/0141）：系列設計的介面。
//   引擎用真的（FakeProvider）；存取用記憶體版，「重新整理」是換一個 pinia、接同一份存的東西。入口的開關用假的模組打開。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, emptyPack, goodReply, inputOf } from '@engine/src'
import type { AiRequest } from '@engine/src'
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
import EntryList from '../../src/components/editor/EntryList.vue'

const gate = vi.hoisted(() => ({ open: true }))
vi.mock('../../src/lib/seriesGate', () => ({ get SERIES_DESIGN_OPEN() { return gate.open } }))
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const mkRouter = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component = SeriesDesignPanel): Promise<string> {
  const r = mkRouter()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const count = (h: string, a: string): number => (h.match(new RegExp(`${a}(?=[\\s=>/])`, 'g')) ?? []).length
/** 畫面上看得到的字（標籤與屬性拿掉） */
const words = (h: string): string => h.replace(/<[^>]*>/g, ' ')

function browser() {
  const packs = memoryStorage()
  const rows = new Map<string, unknown>(), series = new Map<string, unknown>()
  return {
    packs, rows, series,
    async open(fake = new FakeProvider(), fromList = false) {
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
      if (fromList) ed.seriesOpen = true // 清單上的按鈕：面板掛上才有這個 store
      const s = useSeriesDesign()
      if (fromList) await s.flush()
      else await s.open()
      return { e, ed, ws, s, pinia, fake }
    },
  }
}
type Opened = Awaited<ReturnType<ReturnType<typeof browser>['open']>>
const WISH = { request: '替小麥做一個小系列。', districts: ['hive'], person: 'npc_xiaomai', quests: 1, events: 3 }
async function written(o: Opened): Promise<void> {
  o.s.setForm(WISH)
  await o.s.writePlan()
  await o.s.writeItems()
}
const mine = (ed: Rec, kind: string): Rec[] => ed.pack.content?.[kind] ?? []
const tasksOf = (fake: FakeProvider): string[] => [...fake.requestsFor('series_designer'), ...fake.requestsFor('quest_designer')].map(r => String(inputOf<Rec>(r).stage))

describe('不變式 4930：入口用一個開關擋著；單條任務設計不受影響', () => {
  it('關著：任務清單只有「請 AI 起草一條」；打開才有「請 AI 起草一個系列」', async () => {
    const { ed, pinia } = await browser().open()
    ed.setCategory('quests' as never)
    ed.setKind('quest')
    gate.open = false
    const off = await render(pinia, EntryList)
    gate.open = true
    const on = await render(pinia, EntryList)
    expect(off).toContain('請 AI 起草一條')
    expect(off).not.toContain('請 AI 起草一個系列')
    expect(on).toContain('請 AI 起草一個系列')
  })

  it('實際的開關是關著的（v0.1.7 發版之後才打開）', async () => {
    const real = await vi.importActual<Rec>('../../src/lib/seriesGate')
    expect(real.SERIES_DESIGN_OPEN).toBe(false)
  })
})

describe('不變式 4931：五步走完；只編排，請求照引擎的順序送', () => {
  it('沒填齊之前寫不了大綱；填好之後大綱、任務、事件都寫好，用量一次請求記一筆', async () => {
    const o = await browser().open()
    const { s, fake, pinia } = o
    expect(s.formReason).toContain('需求')
    s.setForm({ request: '替小麥做一個小系列。', districts: ['hive'] })
    expect(s.formReason).toContain('人')
    s.setForm({ person: 'npc_xiaomai', quests: 0, events: 0 })
    expect(s.formReason).toContain('至少')
    await s.writePlan()
    expect(tasksOf(fake)).toEqual([])
    s.setForm(WISH)
    expect(s.formReason).toBeNull()
    s.go(2)
    expect(await render(pinia)).toContain('介紹：')
    await s.writePlan()
    expect(s.step).toBe(3)
    expect(s.design!.plan!.items).toHaveLength(4)
    const h3 = await render(pinia)
    expect(count(h3, 'data-series-item')).toBe(4)
    s.go(4)
    expect(count(await render(pinia), 'data-series-card')).toBe(4)
    await s.writeItems()
    expect(tasksOf(fake)).toEqual(['plan', 'events', 'outline', 'nodes', 'rewards'])
    expect(s.design!.records).toHaveLength(5)
    expect(s.pending).toEqual([])
    const h4 = await render(pinia)
    expect(count(h4, 'data-series-event')).toBe(3)
    expect(h4).toContain('data-design-nodes')
    // 代號不給玩家看
    expect(words(h4)).not.toMatch(/\b(street|facility|lead|any|good|bad|cash|b_hive\w*)\b/)
  })

  it('整份大綱重寫先問；答應之後代號對得上的稿留著', async () => {
    const o = await browser().open()
    await written(o)
    const { s, fake } = o
    const n = fake.requestsFor('series_designer').length
    const text = s.design!.events.e1!.text
    await s.writePlan()
    expect(s.asking).toBe('plan')
    expect(fake.requestsFor('series_designer')).toHaveLength(n)
    await s.writePlan(true)
    expect(fake.requestsFor('series_designer')).toHaveLength(n + 1)
    expect(s.design!.events.e1!.text).toBe(text)
  })

  it('改了區：目錄照新的重切，下一次請求帶的是新的區', async () => {
    const { s, fake } = await browser().open()
    s.setForm(WISH)
    await s.writePlan()
    s.setForm({ districts: ['oldport'] })
    expect(s.design!.catalog.blocks.every(b => b.district === 'oldport')).toBe(true)
    await s.writeItems(['e1'])
    const sent = JSON.stringify(fake.requestsFor('series_designer').at(-1)!.messages)
    expect(sent.includes('區：oldport') && !sent.includes('區：hive')).toBe(true)
  })
})

describe('不變式 4932：改大綱不用重叫 AI；加一件只跑那一件', () => {
  it('加一件：代號不撞，只送那一件；刪掉的稿收進沒用到的，放得回來', async () => {
    const o = await browser().open()
    await written(o)
    const { s, fake, pinia } = o
    s.addItem('event')
    const added = s.design!.plan!.items.at(-1)!
    const before = s.problems.length // 標題還沒寫
    s.edit({ op: 'item', key: added.key, patch: { title: '多的一件', gist: '再遇到一次。' } })
    expect(s.problems.length).toBeLessThan(before)
    const n = fake.requestsFor('series_designer').length
    await s.writeItems()
    const sent = fake.requestsFor('series_designer').slice(n)
    expect(sent).toHaveLength(1)
    expect(Object.keys(s.design!.events)).toContain(added.key)
    s.edit({ op: 'remove', key: added.key })
    expect(s.design!.unused).toHaveLength(1)
    s.addItem('event')
    const again = s.design!.plan!.items.at(-1)!
    expect(again.key).not.toBe(added.key)
    s.go(3)
    expect(await render(pinia)).toContain('data-series-unused')
    s.restore(0, again.key)
    expect(s.design!.events[again.key]!.text).toBe(o.s.design!.events[again.key]!.text)
    expect(s.design!.unused).toHaveLength(0)
    s.move(again.key, -1)
    expect(s.design!.plan!.items.at(-2)!.key).toBe(again.key)
  })

  it('改了標題只標那一件；指到已經有的任務線就不寫它', async () => {
    const o = await browser().open()
    await written(o)
    const { s, pinia, ed } = o
    s.edit({ op: 'item', key: 'e2', patch: { title: '換了標題' } })
    expect(s.design!.stale).toEqual({ e2: ['item'] })
    s.go(4)
    expect(await render(pinia)).toContain('建議重寫')
    const quest = ed.view.kinds.quest![0]!.id
    s.edit({ op: 'link', key: 'q1', quest })
    s.go(3)
    expect(await render(pinia)).toContain('已經有的任務')
    s.go(5)
    s.place()
    expect(mine(ed, 'quest')).toEqual([])
    expect(mine(ed, 'series')[0]!.members.map((m: Rec) => m.id)).toContain(quest)
  })
})

describe('不變式 4933：只重寫任務的一部分；沒寫成時原本的稿還在', () => {
  it('只重寫內容、只重寫報酬：只送那幾個階段', async () => {
    const o = await browser().open()
    await written(o)
    const { s, fake } = o
    const stages = (): string[] => fake.requestsFor('quest_designer').map(r => String(inputOf<Rec>(r).stage))
    const n = stages().length
    await s.rewriteStage('q1', 'rewards')
    expect(stages().slice(n)).toEqual(['rewards'])
    await s.rewriteStage('q1', 'nodes')
    expect(stages().slice(n + 1)).toEqual(['nodes', 'rewards'])
    expect(s.pending).toEqual([])
  })

  it('只重寫內容失敗：原本的稿照樣算寫好，原因列在那一件', async () => {
    let bad = false
    const reply = (req: AiRequest) => (bad ? { json: { nodes: [] } } : goodReply(req))
    const o = await browser().open(new FakeProvider({ byTask: { quest_designer: Array.from({ length: 20 }, () => reply) } }))
    await written(o)
    const { s } = o
    const was = json(s.design!.quests.q1!.nodes)
    s.edit({ op: 'item', key: 'q1', patch: { gist: '改過的說明' } })
    bad = true
    await s.rewriteStage('q1', 'nodes')
    expect(s.design!.quests.q1!.nodes).toEqual(was)
    expect(s.pending).toEqual([])
    expect(s.design!.errors.q1!.length).toBeGreaterThan(0)
    expect(s.design!.stale.q1).toEqual(['item'])
  })
})

describe('不變式 4934：整組放進世界包；再放一次是更新同一筆', () => {
  it('放進去：系列、任務、事件、線索都在包裡、沒有錯；原樣再放一次不多一份', async () => {
    const o = await browser().open()
    await written(o)
    const { s, ed, pinia } = o
    s.go(5)
    expect(s.packRows.map(r => r.state)).toEqual(['new', 'new', 'new', 'new', 'new', 'new'])
    expect(s.errorCount).toBe(0)
    expect(count(await render(pinia), 'data-series-entry')).toBe(6)
    expect(s.place()).toBe(true)
    expect(['series', 'quest', 'event', 'lead'].map(k => mine(ed, k).length)).toEqual([1, 1, 3, 1])
    expect(ed.errorTotal).toBe(0)
    expect(s.design!.ids!.items.q1).toBe(mine(ed, 'quest')[0]!.id)
    expect(s.packRows.every(r => r.state === 'same')).toBe(true)
    s.edit({ op: 'item', key: 'q1', patch: { affinity: 55 } })
    expect(s.packRows.filter(r => r.state === 'update').map(r => r.kind)).toEqual(['quest'])
    s.place()
    expect(mine(ed, 'quest')).toHaveLength(1)
    expect(JSON.stringify(mine(ed, 'quest')[0]!.start)).toContain('55')
  })

  it('在編輯器改過的：先選蓋掉還是留著，沒選之前放不了', async () => {
    const o = await browser().open()
    await written(o)
    const { s, ed, pinia } = o
    s.go(5)
    s.place()
    const id = s.design!.ids!.items.e1!
    ed.select('event', id)
    expect(ed.seriesOpen).toBe(false) // 選了一筆就讓出編輯區，稿還在
    ed.setField(['text'], '玩家自己改的。')
    ed.save()
    await s.open()
    s.go(5)
    expect(s.packRows.find(r => r.id === id)!.state).toBe('edited')
    expect(await render(pinia)).toContain('data-series-edited')
    expect(s.placeReason).toContain('1 筆')
    expect(s.place()).toBe(false)
    s.answer('event', id, 'keep')
    expect(s.place()).toBe(true)
    expect(mine(ed, 'event').find(e => e.id === id)!.text).toBe('玩家自己改的。')
    s.answer('event', id, 'take')
    expect(s.place()).toBe(true)
    expect(mine(ed, 'event').find(e => e.id === id)!.text).toContain('（假的服務商）')
  })

  it('取消勾選與刪掉的：不放；上次放過的先問要不要拿掉', async () => {
    const o = await browser().open()
    await written(o)
    const { s, ed } = o
    s.go(5)
    s.toggle('e2')
    s.place()
    expect(mine(ed, 'event')).toHaveLength(2)
    s.toggle('e2')
    s.place()
    expect(mine(ed, 'event')).toHaveLength(3)
    const e2 = s.design!.ids!.items.e2!, e3 = s.design!.ids!.items.e3!, lead = s.design!.ids!.leads.e3!
    s.toggle('e2')
    s.edit({ op: 'remove', key: 'e3' })
    expect(s.gone.map(r => r.id).sort()).toEqual([e2, e3, lead].sort())
    expect(s.place()).toBe(false)
    s.answer('event', e2, 'keep')
    s.answer('event', e3, 'take')
    s.answer('lead', lead, 'take')
    expect(s.place()).toBe(true)
    expect(mine(ed, 'event').map(e => e.id)).toContain(e2)
    expect(mine(ed, 'event').map(e => e.id)).not.toContain(e3)
    expect(mine(ed, 'lead')).toEqual([])
    expect(s.gone).toEqual([]) // 說過留著的不再問
  })

  it('有錯：列在那一件，請 AI 再修一次只送那一件', async () => {
    const o = await browser().open()
    await written(o)
    const { s, fake, pinia } = o
    const e = json(s.design!.events.e1!)
    e.options[0]!.success = [{ kind: 'item', who: '', amount: 0, item: 'no_such_item', qty: 1 }]
    s.editEvent('e1', e)
    s.go(5)
    expect(s.errorCount).toBe(1)
    const h = await render(pinia)
    expect(h).toContain('no_such_item')
    expect(h).toContain('請 AI 再修一次')
    const n = fake.requestsFor('series_designer').length
    await s.fix()
    expect(fake.requestsFor('series_designer')).toHaveLength(n + 1)
    expect(s.errorCount).toBe(0)
  })
})

describe('不變式 4935：系列的稿存在瀏覽器，一個世界包可以有好幾份；第一版的草稿不受影響', () => {
  it('重新整理：每一份都在，停在原本那一步；第一版的草稿照樣讀得到', async () => {
    const b = browser()
    const a = await b.open()
    await written(a)
    a.s.go(4)
    a.ed.designForm.request = '單條的需求'
    const events = json(a.s.design!.events)
    a.s.add()
    a.s.setForm({ request: '第二個系列。' })
    await a.s.flush()
    await a.ed.flushDesign()
    expect(b.series.size).toBe(2)
    const c = await b.open()
    expect(c.ed.designForm.request).toBe('單條的需求')
    expect(c.s.rows).toHaveLength(2)
    expect(c.s.form.request).toBe('第二個系列。')
    c.s.pick(c.s.rows.find(r => r.design)!.id)
    expect(c.s.step).toBe(4)
    expect(c.s.design!.events).toEqual(events)
    await c.s.remove(c.s.row!.id)
    await c.s.flush()
    expect(b.series.size).toBe(1)
  })

  it('從清單的按鈕進來（面板掛上時已經是開著的）：存著的稿照樣讀進來', async () => {
    const b = browser()
    const a = await b.open()
    a.s.setForm({ request: '上次寫的。' })
    await a.s.flush()
    const c = await b.open(new FakeProvider(), true)
    expect(c.s.form.request).toBe('上次寫的。')
  })

  it('空白的不存；讀不懂的說一句，不蓋掉，玩家刪了才不見', async () => {
    const b = browser()
    b.series.set('mine/old', { v: 99 })
    const { s, pinia } = await b.open()
    await s.flush()
    expect([...b.series.keys()]).toEqual(['mine/old'])
    expect(await render(pinia)).toContain('data-series-unread')
    s.setForm({ request: '新的' })
    await s.flush()
    expect(b.series.get('mine/old')).toEqual({ v: 99 })
    await s.dropUnread()
    await s.flush()
    expect(b.series.has('mine/old')).toBe(false)
    expect(b.series.size).toBe(1)
  })

  it('換世界包、刪世界包：各有各的；跑到一半換包，寫好的存回原本那個', async () => {
    const b = browser()
    await b.packs.put(emptyPack('second', '第二包'))
    await b.packs.put(emptyPack('mine', '第一包'))
    const { s, ed, fake } = await b.open()
    await ed.open('mine')
    await s.flush()
    s.setForm(WISH)
    await s.writePlan()
    const job = s.writeItems()
    await ed.open('second')
    await job
    await s.flush()
    expect(s.running).toBe(false)
    expect(s.design).toBeNull()
    expect(tasksOf(fake)).not.toContain('rewards')
    expect([...b.series.keys()].every(k => k.startsWith('mine/'))).toBe(true)
    expect(([...b.series.values()][0] as Rec).design.plan.items).toHaveLength(4)
    await ed.open('mine')
    await s.flush()
    expect(s.design!.plan!.items).toHaveLength(4)
    await ed.remove('mine')
    await s.flush()
    expect(b.series.size).toBe(0)
  })

  it('跑的時候切到另一個系列：結果寫回原本那一份', async () => {
    const { s } = await browser().open()
    s.setForm(WISH)
    const id = s.row!.id
    const job = s.writePlan()
    s.add()
    await job
    expect(s.design).toBeNull()
    expect(s.rows.find(r => r.id === id)!.design!.plan).not.toBeNull()
  })

  it('取消：之前的稿還在，接著寫只送剩下的', async () => {
    const { s, fake } = await browser().open()
    s.setForm(WISH)
    await s.writePlan()
    const job = s.writeItems()
    s.cancel()
    await job
    expect(s.design!.outcome).toBe('cancelled')
    expect(s.design!.plan).not.toBeNull()
    await s.writeItems()
    expect(s.pending).toEqual([])
    expect(tasksOf(fake).filter(x => x === 'plan')).toHaveLength(1)
  })
})
