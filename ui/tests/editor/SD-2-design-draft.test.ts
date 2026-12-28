// SD-2（dev/work/quest-designer-v2.md 第 76、77、304 行與進度第 1 條；使用者 2026-12-26 核准）的介面那一半：
//   設計的稿與需求那幾格存在瀏覽器，關掉面板、重新整理都還在；跑到一半停下來接著做；任務點與報酬在面板看得到、改得了；只重跑報酬；
//   進行中那一局的狀態傳給設計師。引擎用真的（FakeProvider）；存取用記憶體版，「重新整理」是換一個 pinia、接同一份存的東西。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, editOutline, emptyPack, goodReply, inputOf, startDesign } from '@engine/src'
import type { AiRequest } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import QuestDesignPanel from '../../src/components/editor/QuestDesignPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const TASK = 'quest_designer'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const mkRouter = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component): Promise<string> {
  const r = mkRouter()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

/** 一個瀏覽器：存著的包與草稿；open() 是打開（或重新整理）頁面 */
function browser() {
  const packs = memoryStorage()
  const rows = new Map<string, unknown>()
  return {
    packs, rows,
    async open(fake = new FakeProvider(), hero = true) {
      const pinia = createPinia()
      setActivePinia(pinia)
      const e = useEngine()
      e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
      if (hero) expect(e.createCharacter(DRAFT)).toEqual([])
      e.setAi({ useAi: true })
      const ws = useWorkshop()
      ws.useStorage(memoryPromptsets())
      ws.useUsageStorage(memoryUsage())
      await ws.load()
      const ed = useEditor()
      ed.useStorage(packs)
      ed.useDesignStorage(memoryDesigns(rows))
      await ed.load()
      const panel = () => { const m = mountHeadless(QuestDesignPanel, {}, [pinia, mkRouter()]); return { s: m.setup(), close: () => m.unmount() } }
      return { e, ed, ws, pinia, fake, panel }
    },
  }
}
const fill = (s: Rec): void => { Object.assign(s.form, { request: '找回一箱貨。', districts: ['hive'] }) }
const stagesOf = (fake: FakeProvider): string[] => fake.requestsFor(TASK).map(r => String(inputOf<Rec>(r).stage))
const seven = (d: Rec): Rec => { const o = json(d.outline); o.beats = Array.from({ length: 7 }, (_, i) => ({ ...json(o.beats[1]), key: `b${i}`, title: `第${i}件`, after: i ? [`b${i - 1}`] : [] })); return o }

describe('不變式 4924：需求與稿存在瀏覽器：關掉面板、重新整理都還在；一個世界包一份', () => {
  it('只打了需求：關掉面板再開還在；重新整理還在', async () => {
    const b = browser()
    const a = await b.open()
    const p1 = a.panel()
    fill(p1.s)
    Object.assign(p1.s.form, { adult: true, tags: ['female_partner'], people: ['npc_xiaomai'], prefix: 'fx' })
    p1.close()
    const p2 = a.panel()
    expect(p2.s.form.request).toBe('找回一箱貨。')
    p2.close()
    await a.ed.flushDesign()
    const c = await b.open()
    expect(json(c.ed.designForm)).toEqual({ request: '找回一箱貨。', prefix: 'fx', districts: ['hive'], people: ['npc_xiaomai'], adult: true, tags: ['female_partner'] })
  })

  it('跑好的稿：重新整理之後大綱、任務點、報酬都在，直接放得進編輯器；存下來之後草稿清掉', async () => {
    const b = browser()
    const a = await b.open()
    const p = a.panel()
    fill(p.s)
    await p.s.outline()
    await p.s.rest()
    const was = json(a.ed.design!)
    p.close()
    await a.ed.flushDesign()
    const c = await b.open()
    const p2 = c.panel()
    for (const k of ['outline', 'nodes', 'rewards', 'status'] as const) expect(c.ed.design![k], k).toEqual(was[k])
    p2.s.openIt()
    expect(c.ed.draft).toEqual(was.quest)
    expect(c.ed.design).not.toBeNull() // 還沒存下來，稿留著
    c.ed.save()
    expect(c.ed.design).toBeNull()
    expect(c.ed.designForm.request).toBe('')
    await c.ed.flushDesign()
    expect(b.rows.size).toBe(0)
    p2.close()
  })

  it('換世界包：各有各的草稿；刪掉世界包，草稿一起刪', async () => {
    const b = browser()
    await b.packs.put(emptyPack('second', '第二包'))
    await b.packs.put(emptyPack('mine', '第一包'))
    const { ed } = await b.open()
    await ed.open('mine')
    await ed.flushDesign()
    ed.designForm.request = '第一包的'
    await ed.open('second')
    await ed.flushDesign()
    expect(ed.designForm.request).toBe('')
    ed.designForm.request = '第二包的'
    await ed.open('mine')
    await ed.flushDesign()
    expect(ed.designForm.request).toBe('第一包的')
    await ed.remove('mine')
    await ed.flushDesign()
    expect([...b.rows.keys()]).toEqual(['second'])
    expect(ed.designForm.request).toBe('第二包的')
  })

  it('讀不懂的舊草稿：編輯器照樣打得開、說一句；玩家刪掉之前不蓋掉它', async () => {
    const b = browser()
    b.rows.set('mine', { v: 99, what: 1 })
    const { ed, pinia } = await b.open()
    expect(ed.designUnread).toBe(true)
    ed.designForm.request = '新的'
    await ed.flushDesign()
    expect(b.rows.get('mine')).toEqual({ v: 99, what: 1 })
    expect(await render(pinia, QuestDesignPanel)).toContain('data-design-unread')
    ed.dropUnread()
    await ed.flushDesign()
    expect((b.rows.get('mine') as Rec).form.request).toBe('新的')
  })

  it('存著的草稿裡沒有 API 金鑰', async () => {
    const b = browser()
    const { e, ed, panel } = await b.open()
    e.setAiSources([{ name: '假的', provider: 'openai', configs: { openai: { apiKey: 'sk-top-secret-key', model: 'x' } } }] as never)
    const p = panel()
    fill(p.s)
    await p.s.outline()
    await ed.flushDesign()
    expect(b.rows.size).toBe(1)
    expect(JSON.stringify([...b.rows])).not.toMatch(/sk-top-secret|"key":"sk/)
    p.close()
  })
})

describe('不變式 4896：跑到一半停下來，接著做；關掉面板不中斷', () => {
  it('關掉面板照樣跑完；每一次請求記一筆', async () => {
    const { ed, panel, fake } = await browser().open()
    const p = panel()
    fill(p.s)
    const job = p.s.outline()
    p.close()
    expect(ed.designRunning).toBe(true)
    await job
    expect(ed.designRunning).toBe(false)
    expect(ed.design!.status.outline).toBe('done')
    const p2 = panel()
    await p2.s.rest()
    expect(ed.design!.records).toHaveLength(fake.requestsFor(TASK).length)
    p2.close()
  })

  it('第一批寫好、第二批跑到一半就重新整理：寫好的還在，接著跑只送剩下的', async () => {
    const b = browser()
    let hold = true
    const slow = new FakeProvider({ byTask: { [TASK]: Array.from({ length: 9 }, () => (req: AiRequest) => {
      const i = inputOf<Rec>(req)
      return i.stage === 'nodes' && i.keys.includes('b5') && hold ? { json: { nodes: [] } } : goodReply(req)
    }) } })
    const a = await b.open(slow)
    const p = a.panel()
    fill(p.s)
    await p.s.outline()
    a.ed.design = editOutline(a.ed.design!, seven(a.ed.design!) as never)
    await p.s.rest()
    hold = false
    p.close()
    await a.ed.flushDesign()
    const c = await b.open()
    const h = await render(c.pinia, QuestDesignPanel)
    expect(h).toContain('寫到一半（4／7）')
    expect(h).toContain('接著寫任務點與報酬')
    const p2 = c.panel()
    await p2.s.rest()
    expect(c.fake.requestsFor(TASK).map(r => inputOf<Rec>(r)).filter(i => i.stage === 'nodes').map(i => i.keys)).toEqual([['b4', 'b5', 'b6']])
    expect(c.ed.design!.nodes).toHaveLength(7)
    expect(c.ed.design!.quest).not.toBeNull()
    p2.close()
  })

  it('跑到一半換世界包：停下來，寫好的存回原本那個包', async () => {
    const b = browser()
    await b.packs.put(emptyPack('second', '第二包'))
    await b.packs.put(emptyPack('mine', '第一包'))
    const { ed, panel, fake } = await b.open()
    await ed.open('mine')
    await ed.flushDesign()
    const p = panel()
    fill(p.s)
    await p.s.outline()
    const job = p.s.rest()
    await ed.open('second')
    await job
    await ed.flushDesign()
    expect(ed.design).toBeNull()
    expect(stagesOf(fake)).not.toContain('rewards')
    expect((b.rows.get('mine') as Rec).form.request).toBe('找回一箱貨。')
    expect((b.rows.get('mine') as Rec).design.outline).not.toBeNull()
    expect(b.rows.has('second')).toBe(false)
    p.close()
  })
})

describe('不變式 4897：任務點與報酬在面板看得到、改得了；只重寫報酬', () => {
  it('畫面列出每一點與每一格報酬的內容；沒跑完之前沒有', async () => {
    const { ed, panel, pinia } = await browser().open()
    const p = panel()
    fill(p.s)
    await p.s.outline()
    expect(await render(pinia, QuestDesignPanel)).not.toContain('data-design-nodes')
    await p.s.rest()
    const h = await render(pinia, QuestDesignPanel)
    const count = (a: string): number => (h.match(new RegExp(`${a}(?=[\\s=>/])`, 'g')) ?? []).length
    expect(count('data-design-node')).toBe(ed.design!.nodes!.length)
    expect(count('data-design-reward')).toBe(ed.design!.slots.length)
    expect(h).toContain('（假的服務商）你到了這裡。')
    expect(h).toContain('只重寫報酬')
    // 代號不給玩家看
    expect(h.replace(/<[^>]*>/g, ' ')).not.toMatch(/beat:|end:|\b(first|second|done|cash)\b/)
    p.close()
  })

  it('改過之後：放進編輯器的是改過的；有錯先列出來，再按一次照樣放', async () => {
    const { ed, panel, pinia } = await browser().open()
    const p = panel()
    fill(p.s)
    await p.s.outline()
    await p.s.rest()
    const nodes = json(ed.design!.nodes!)
    nodes[0]!.text = '玩家改過的字'
    ed.design = p.s.editNodes(ed.design!, nodes)
    expect(await render(pinia, QuestDesignPanel)).toContain('data-design-check')
    const rewards = json(ed.design!.rewards!)
    rewards[0]!.effects = [{ kind: 'item', who: '', amount: 0, item: 'no_such_item', qty: 1 }]
    ed.design = p.s.editRewards(ed.design!, rewards)
    p.s.openIt()
    expect(ed.isNew).toBe(false)
    expect(p.s.issuesOf('rewards').join()).toContain('no_such_item')
    p.s.openIt()
    expect(ed.isNew).toBe(true)
    expect((ed.draft as Rec).nodes[0].text).toBe('玩家改過的字')
    p.close()
  })

  it('只重寫報酬：只多一次報酬的請求，任務點不變', async () => {
    const { ed, panel, fake } = await browser().open()
    const p = panel()
    fill(p.s)
    await p.s.outline()
    await p.s.rest()
    const nodes = json(ed.design!.nodes!)
    const n = stagesOf(fake).length
    await p.s.rewards()
    expect(stagesOf(fake).slice(n)).toEqual(['rewards'])
    expect(ed.design!.nodes).toEqual(nodes)
    p.close()
  })

  it('已經有大綱時按重寫大綱、清掉重來：先問一次', async () => {
    const { ed, panel, fake } = await browser().open()
    const p = panel()
    fill(p.s)
    await p.s.outline()
    const was = ed.design
    await p.s.outline()
    expect(p.s.asking).toBe('outline')
    expect(ed.design).toBe(was)
    expect(stagesOf(fake)).toEqual(['outline'])
    p.s.clear()
    p.s.answer()
    expect(ed.design).toBeNull()
    expect(ed.designForm.request).toBe('')
    p.close()
  })
})

describe('不變式 4899：設計時把進行中那一局的狀態傳給設計師', () => {
  const introOf = (ed: Rec): string => ed.design.catalog.people[0].text
  const rogueOf = (ed: Rec, high: Rec): string => (ed.view.kinds.npc as Rec[]).map(x => x.layers.at(-1).entry).filter(n => n.rogue_ai)
    .map(n => String(n.id)).find(id => startDesign(ed.view, { request: 'x', prefix: 'oth', districts: ['hive'], people: [id], tags: [] }, high as never).catalog.people[0]!.text.includes('介紹：'))!

  it('流竄 AI：這一局沉溺不到，請求裡沒有介紹；到了就有；沒有局也沒有', async () => {
    const b = browser()
    const { e, ed, panel, fake } = await b.open()
    const st = e.state as Rec
    const high = { ...st, actors: { ...st.actors, [st.pc]: { ...st.actors[st.pc], sink: 100 } } }
    const rogue = rogueOf(ed, high)
    const p = panel()
    fill(p.s)
    p.s.form.people = [rogue]
    await p.s.outline()
    expect(introOf(ed)).not.toContain('介紹：')
    st.actors[st.pc].sink = 100
    await p.s.rest() // 接著跑之前重切：照現在的這一局
    expect(introOf(ed)).toContain('介紹：')
    expect(JSON.stringify(fake.requestsFor(TASK).at(-1)!.messages)).toContain('介紹：')
    p.close()
    await ed.flushDesign()
    const c = await b.open(new FakeProvider(), false)
    const p2 = c.panel()
    await p2.s.rest()
    expect(introOf(c.ed)).not.toContain('介紹：')
    p2.close()
  })
})
