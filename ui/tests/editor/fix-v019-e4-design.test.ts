// v0.1.9 E4：起草面板第一眼只留需求與送出；單條放進世界包之後稿留著、能再放一次；編輯器與 AI 工坊互相連過去；AI 不能用時一打開就看得到。
//   引擎用真的（FakeProvider）；「重新整理」是換一個 pinia、接同一份存的東西。

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, emptyPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useSeriesDesign } from '../../src/stores/seriesDesign'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import EntryList from '../../src/components/editor/EntryList.vue'
import QuestDesignPanel from '../../src/components/editor/QuestDesignPanel.vue'
import SeriesDesignPanel from '../../src/components/editor/SeriesDesignPanel.vue'
import AiWorkshopScreen from '../../src/screens/AiWorkshopScreen.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const mkRouter = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component): Promise<string> {
  const r = mkRouter()
  await r.push('/')
  await r.isReady()
  return (await renderToString(createSSRApp(comp).use(pinia).use(r))).replace(/<!--[\s\S]*?-->/g, '')
}
function browser() {
  const packs = memoryStorage(), rows = new Map<string, unknown>()
  return {
    packs, rows,
    async open(ai = true) {
      const pinia = createPinia(), fake = new FakeProvider()
      setActivePinia(pinia)
      const e = useEngine()
      e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
      expect(e.createCharacter(DRAFT)).toEqual([])
      useSettings() // 先建好：它一建立就把自己的 AI 開關交給引擎
      e.setAi({ useAi: ai })
      const ws = useWorkshop()
      ws.useStorage(memoryPromptsets())
      ws.useUsageStorage(memoryUsage())
      await ws.load()
      const ed = useEditor()
      ed.useStorage(packs)
      ed.useDesignStorage(memoryDesigns(rows))
      await ed.load()
      const panel = () => { const m = mountHeadless(QuestDesignPanel, {}, [pinia, mkRouter()]); return { s: m.setup() as Rec, close: () => m.unmount() } }
      const written = async () => { const p = panel(); p.s.form.request = '找回一箱貨。'; await p.s.outline(); await p.s.rest(); return p }
      return { e, ed, ws, pinia, fake, panel, written }
    },
  }
}
const quests = (ed: Rec): Rec[] => ed.pack.content?.quest ?? []
/** 改一個字：要重新組 */
const retouch = (ed: Rec, s: Rec, text: string): void => { const n = json(ed.design.nodes); n[0].text = text; ed.design = s.editNodes(ed.design, n) }

describe('不變式 5159：單條起草放進世界包之後，稿留著、改了再放是更新同一筆', () => {
  it('放進去：包裡多一筆、稿與面板都在；改一個字再放，還是同一筆', async () => {
    const { ed, written, pinia } = await browser().open()
    const p = await written()
    ed.designOpen = true
    p.s.place()
    expect(quests(ed)).toHaveLength(1)
    const id = quests(ed)[0]!.id
    expect([ed.designOpen, ed.design !== null, ed.designForm.request]).toEqual([true, true, '找回一箱貨。'])
    expect(await render(pinia, QuestDesignPanel)).toContain('已經放進去')
    retouch(ed, p.s, '第二次的字')
    p.s.place()
    expect(quests(ed).map(q => [q.id, q.nodes[0].text])).toEqual([[id, '第二次的字']])
    p.close()
  })

  it('離開再回來（重新整理）稿還在，也還認得上次放的那一筆；重寫大綱之後也是', async () => {
    const b = browser()
    const a = await b.open()
    const p = await a.written()
    p.s.place()
    const id = quests(a.ed)[0]!.id
    p.close()
    await a.ed.flushDesign()
    const c = await b.open()
    expect(c.ed.design!.id).toBe(id)
    const p2 = c.panel()
    await p2.s.outline(true)
    await p2.s.rest()
    p2.s.place()
    expect(quests(c.ed).map(q => q.id)).toEqual([id])
    p2.close()
  })

  it('玩家在編輯器改過那一筆：先問；按蓋掉才蓋', async () => {
    const { ed, written, pinia } = await browser().open()
    const p = await written()
    p.s.place()
    ed.select('quest', quests(ed)[0]!.id)
    ed.setField(['title'], '我改的')
    ed.save()
    expect(ed.design).not.toBeNull()
    retouch(ed, p.s, '又改')
    p.s.place()
    expect([p.s.asking, quests(ed)[0]!.title]).toEqual(['edited', '我改的'])
    p.s.put()
    expect(quests(ed)[0]!.title).not.toBe('我改的')
    expect(await render(pinia, EntryList)).toContain('data-row-drafted')
    p.close()
  })

  it('換了線的種類：問上次放的那一筆要不要拿掉', async () => {
    const { ed, written } = await browser().open()
    const p = await written()
    p.s.place()
    ed.designForm.prefix = 'fc'
    await p.s.outline(true)
    await p.s.rest()
    p.s.place()
    expect(p.s.asking).toBe('old')
    p.s.put(true)
    expect(quests(ed).map(q => q.id.slice(0, 3))).toEqual(['fc_'])
    p.close()
  })

  it('換世界包：各包各的；另起一條之後，放進去的不動', async () => {
    const b = browser()
    await b.packs.put(emptyPack('second', '第二包'))
    await b.packs.put(emptyPack('mine', '第一包'))
    const { ed, written } = await b.open()
    await ed.open('mine'); await ed.flushDesign()
    const p = await written()
    p.s.place()
    await ed.open('second'); await ed.flushDesign()
    expect([ed.design, ed.designPlaced]).toEqual([null, null])
    await ed.open('mine'); await ed.flushDesign()
    expect(ed.designPlaced!.id).toBe(quests(ed)[0]!.id)
    ed.clearDesign()
    expect([ed.design, ed.designPlaced, quests(ed).length]).toEqual([null, null, 1])
    p.close()
  })

  it('沒有記著放過哪一筆的舊稿照樣讀得到', async () => {
    const b = browser()
    const a = await b.open()
    const p = await a.written()
    p.close()
    await a.ed.flushDesign()
    expect(b.rows.get('mine')).not.toHaveProperty('placed')
    b.rows.set('mine', { ...(b.rows.get('mine') as Rec), placed: 7 })
    const c = await b.open()
    expect([c.ed.design!.outline !== null, c.ed.designPlaced]).toEqual([true, null])
  })
})

describe('不變式 5160：起草面板第一眼只有需求與送出', () => {
  it('單條與系列：其餘設定都在收著的「更多設定」裡；只寫需求就送得出去', async () => {
    const { ed, panel, pinia, fake } = await browser().open()
    for (const [comp, more, rest] of [[QuestDesignPanel, 'data-design-more', ['data-design-prefix', 'data-design-district', 'data-design-people-search', 'data-design-adult']],
      [SeriesDesignPanel, 'data-series-more', ['data-series-district', 'data-series-quests', 'data-series-adult']]] as const) {
      const h = await render(pinia, comp)
      const at = h.indexOf(more)
      const fold = h.slice(h.lastIndexOf('<details', at), at)
      expect(at).toBeGreaterThan(0)
      expect(fold).not.toMatch(/ open/)
      for (const x of rest) expect(h.indexOf(x), x).toBeGreaterThan(at)
    }
    const p = panel()
    p.s.form.request = '從舊港開始的一件事'
    expect(p.s.startReason).toBeNull()
    expect(ed.designForm.districts).toEqual([])
    await p.s.outline()
    expect(ed.designForm.districts).toEqual(['oldport'])
    expect(fake.requests).toHaveLength(1)
    p.close()
    const s = useSeriesDesign()
    await s.open()
    s.setForm({ request: '從舊港開始的系列', person: 'npc_xiaomai' })
    await s.writePlan()
    expect(s.form.districts).toEqual(['oldport'])
  })
})

describe('不變式 5161：AI 不能用時，起草面板一打開就看得到，旁邊就是解決的按鈕', () => {
  it('總開關關著：打開 AI；開著就什麼都不畫', async () => {
    const off = await browser().open(false)
    expect(await render(off.pinia, QuestDesignPanel)).toContain('data-design-ai-on')
    expect(await render(off.pinia, SeriesDesignPanel)).toContain('data-design-ai-on')
    const on = await browser().open()
    expect(on.e.ai.ready('quest_designer')).toBe(true)
    expect(await render(on.pinia, QuestDesignPanel)).not.toContain('data-design-gate')
  })
})

describe('不變式 5162：編輯器與 AI 工坊互相連過去，有沒存的先問', () => {
  it('工坊這一組沒存：先問；留著就不走，丟掉才走', async () => {
    const { ws, pinia } = await browser().open()
    const r = mkRouter()
    await r.push('/workshop')
    const push = vi.spyOn(r, 'push')
    const m = mountHeadless(AiWorkshopScreen, {}, [pinia, r])
    const s = m.setup() as Rec
    s.toEditor()
    expect(push).toHaveBeenLastCalledWith('/editor')
    push.mockClear()
    ws.edit(d => ({ ...d, name: '改過的' }))
    expect(ws.dirty).toBe(true)
    s.toEditor()
    expect([s.leaving, push.mock.calls.length]).toEqual([true, 0])
    s.toEditor('drop')
    expect([s.leaving, ws.dirty, push.mock.calls.length]).toEqual([false, false, 1])
    m.unmount()
  })
  it('兩邊的按鈕都在', () => {
    const src = (n: string): string => readFileSync(new URL(`../../src/screens/${n}.vue`, import.meta.url), 'utf8')
    expect(src('WorldEditorScreen')).toContain('data-to-workshop')
    expect(src('AiWorkshopScreen')).toContain('data-to-editor')
  })
})
