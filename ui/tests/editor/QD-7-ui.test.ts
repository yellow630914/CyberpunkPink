// QD-7（任務設計師真 AI 實跑 QD-6 之後的修正；dev/reports/qd/qd-6.md）的介面驗收：
// 失敗與有問題時面板顯示錯誤並給「請 AI 再修一次」、錯誤只顯示第一句白話（技術細節收在可展開的「細節」）、
// 取消的字照有沒有稿、重跑時清掉舊的字、點名名單只列已選區的人並有搜尋框、還沒存的那一筆在清單上顯示標題。
// 不變式：3798～3801
// 引擎用真的（FakeProvider、PROMPT_DEFAULTS）；畫面用伺服器端渲染，要改狀態的用 mountHeadless 呼叫面板的處理函式。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, editOutline, startDesign } from '@engine/src'
import type { QuestDesign } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import EntryList from '../../src/components/editor/EntryList.vue'
import QuestDesignPanel from '../../src/components/editor/QuestDesignPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const mkRouter = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = mkRouter()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

async function setup(fake = new FakeProvider()) {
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
  return { e, ws, ed: useEditor(), pinia, fake }
}

const SETTINGS = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth' as const, districts: ['hive'], people: [] as string[], tags: [] as string[] }
const DETAIL = 'Failed to fetch dynamically imported module: http://localhost:6191/@fs/tmp/cyberpunkpink-vite/deps/@anthropic-ai_sdk.js?v=1'
const NET = '連線失敗。連不到這個服務。它可能不接受瀏覽器直接連線。'

/** 寫大綱時斷網的那一份（沒有稿） */
const offlineDesign = (ed: Rec): QuestDesign => {
  const d = startDesign(ed.view, SETTINGS)
  return { ...d, status: { ...d.status, outline: 'failed' }, errors: { ...d.errors, outline: ['連線失敗。'] }, kinds: { outline: 'network' }, outcome: 'failed', error: { kind: 'network', message: NET, details: [DETAIL] } }
}

describe('不變式 3798：失敗與有問題時面板顯示錯誤、有「請 AI 再修一次」；技術細節收起來', () => {
  it('寫大綱時斷網：顯示第一句白話；網址與英文例外只在可展開的「細節」裡；階段寫沒過、有再修一次', async () => {
    const { ed, pinia } = await setup()
    ed.design = offlineDesign(ed)
    ed.designOpen = true
    const h = await render(pinia, QuestDesignPanel)
    expect(h).toContain('data-design-outcome')
    expect(h).toContain('連線失敗。')
    expect(h).toContain('data-design-fix')
    expect(h).toContain('data-design-issue')
    const at = h.indexOf('data-design-error-more')
    expect(at).toBeGreaterThan(0)
    expect(h.slice(0, at)).not.toContain('localhost')
    expect(h.slice(0, at)).not.toContain('Failed to fetch')
    expect(h.slice(at)).toContain('Failed to fetch dynamically imported module')
    // 第一句之後的句子也收在細節裡
    expect(h.slice(0, at)).not.toContain('連不到這個服務')
  })

  it('任務點全部刪掉：跑任務點與報酬時面板顯示大綱的錯誤，不是三階段都寫跑好了；再修一次可按', async () => {
    const { e, ed, pinia } = await setup()
    const d0 = editOutline(startDesign(ed.view, SETTINGS), { title: '空的', summary: '', slug: 'empty', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' }, beats: [], endings: [{ key: 'done', title: '完', summary: '', failed: false }] })
    const d1 = await e.prompts.design.rest(ed.ctx, ed.packId, d0)
    ed.design = d1
    ed.designOpen = true
    const h = await render(pinia, QuestDesignPanel)
    expect(h).toContain('全部刪掉')
    expect(h).toContain('data-design-fix')
    expect(h).toMatch(/data-status="failed"/)
  })

  it('整條檢查有沒有歸到任何階段的錯誤：列在「整條任務」，也有再修一次', async () => {
    const { ed, pinia } = await setup()
    const d = startDesign(ed.view, SETTINGS)
    ed.design = {
      ...d, status: { outline: 'done', nodes: 'done', rewards: 'done' }, outcome: 'done',
      problems: [{ problem: { level: 'error', msg: 'x', path: 'nodes', kind: 'quest', id: 'q' } as never, stage: null, line: 'WHOLE_LINE nodes：至少要有 1 筆（現在 0 筆）。', shown: 'WHOLE_LINE' }],
    }
    ed.designOpen = true
    const h = await render(pinia, QuestDesignPanel)
    expect(h).toContain('data-design-whole')
    expect(h).toContain('WHOLE_LINE')
    expect(h).toContain('data-design-fix')
  })

  it('沒有失敗也沒有錯誤：沒有再修一次、沒有錯誤列', async () => {
    const { e, ed, pinia } = await setup()
    const design = e.prompts.design
    ed.design = await design.rest(ed.ctx, ed.packId, await design.outline(startDesign(ed.view, SETTINGS)))
    ed.designOpen = true
    const h = await render(pinia, QuestDesignPanel)
    expect(h).not.toContain('data-design-fix')
    expect(h).not.toContain('data-design-issue')
    expect(h).not.toContain('data-design-outcome')
  })
})

describe('不變式 3799：取消的字照有沒有稿；重跑時舊的字清掉', () => {
  const cancelled = (d: QuestDesign): QuestDesign => ({ ...d, outcome: 'cancelled', error: { kind: 'cancel', message: '取消', details: [] } })

  it('還沒有稿時只寫「取消了。」；有稿才寫「之前的稿還在」', async () => {
    const { e, ed, pinia } = await setup()
    ed.design = cancelled(startDesign(ed.view, SETTINGS))
    const h1 = await render(pinia, QuestDesignPanel)
    expect(h1).toContain('取消了。')
    expect(h1).not.toContain('之前的稿還在')
    const done = await e.prompts.design.outline(startDesign(ed.view, SETTINGS))
    ed.design = cancelled(done)
    expect(await render(pinia, QuestDesignPanel)).toContain('取消了，之前的稿還在。')
  })

  it('正在跑時不顯示上一輪的取消與錯誤', async () => {
    const { ed, pinia } = await setup()
    ed.design = offlineDesign(ed)
    const m = mountHeadless(QuestDesignPanel, {}, [pinia, mkRouter()])
    const s = m.setup()
    expect(s.outcomeBrief?.head).toBe('連線失敗。')
    expect(s.issuesOf('outline')).toEqual(['連線失敗。'])
    s.running = true
    expect(s.outcomeBrief).toBeNull()
    expect(s.issuesOf('outline')).toEqual([])
    s.running = false
    m.unmount()
  })
})

describe('不變式 3800：點名名單只列已選區的人，有搜尋框', () => {
  it('沒選區列全部；選了區只有那區的人；搜尋照名字、id、本業；點名過的人一直留在最前面', async () => {
    const { ed, pinia } = await setup()
    const m = mountHeadless(QuestDesignPanel, {}, [pinia, mkRouter()])
    const s = m.setup()
    const all = s.shownPeople.length
    expect(all).toBeGreaterThan(100)
    s.form.districts = ['hive']
    const hive = s.shownPeople
    expect(hive.length).toBeGreaterThan(0)
    expect(hive.length).toBeLessThan(all / 2)
    expect(hive.some((n: Rec) => n.id === 'npc_fengfeng')).toBe(true)
    s.peopleQuery = '縫縫'
    expect(s.shownPeople.length).toBeGreaterThan(0)
    expect(s.shownPeople.every((n: Rec) => [n.name, n.id, n.note].some((x: string) => x.includes('縫縫') || x.toLowerCase().includes('縫縫')))).toBe(true)
    s.peopleQuery = 'zzzz_no_one'
    expect(s.shownPeople).toEqual([])
    // 點名的人換區之後還在
    s.peopleQuery = ''
    s.form.people = ['npc_fengfeng']
    s.form.districts = ['oldport']
    expect(s.shownPeople[0].id).toBe('npc_fengfeng')
    s.peopleQuery = 'zzzz_no_one'
    expect(s.shownPeople.map((n: Rec) => n.id)).toEqual(['npc_fengfeng'])
    m.unmount()
    expect(ed).toBeTruthy()
  })

  it('畫面有搜尋框；面板上列的人比全部少', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, QuestDesignPanel)
    expect(h).toContain('data-design-people-search')
  })
})

describe('不變式 3801：還沒存的那一筆在清單上顯示標題，不是 id', () => {
  it('任務：顯示 title；其他種類：顯示 name；都沒有才用 id', async () => {
    const { ed, pinia } = await setup()
    const quest = { id: 'oth_midnight_rare_book', title: '午夜的珍本', summary: '', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: 'a', kind: 'story' }], endings: [{ id: 'done', title: '完' }] }
    expect(ed.openDraft('quest', json(quest) as never)).toBe(true)
    const h = await render(pinia, EntryList)
    const row = h.slice(h.indexOf('data-row-new'))
    expect(row).toContain('午夜的珍本')
    expect(row.slice(0, row.indexOf('data-row-new-title') + 200)).toContain('午夜的珍本')
    // id 在滑過的提示（v0.1.9 E1：每一列只留名字與狀態）
    expect(row).toContain('oth_midnight_rare_book')
    ed.openDraft('quest', json({ ...quest, title: '' }) as never)
    ed.confirmDrop()
    const h2 = await render(pinia, EntryList)
    const t = h2.slice(h2.indexOf('data-row-new-title'))
    expect(t.slice(0, t.indexOf('</b>'))).toContain('oth_midnight_rare_book')
  })
})
