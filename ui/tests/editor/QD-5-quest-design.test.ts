// QD-5（dev/work/QD-5.md；dev/adr/0125；UI 15.2.4）的驗收測試：世界編輯器「任務」類的「請 AI 起草一條」。
// 已搬到 ui/tests/editor（QD-5 做完）。
// 依賴 QD-1、QD-2（引擎的任務與 studio 的編排）。
//
// 規格：組好的一筆在設計面板按「放進世界包」才寫進包（v0.1.9 E4）。
// 跑 AI 只經過 useEngine().prompts.design（不改遊戲狀態）；面板的元素帶 data-*。引擎用真的（FakeProvider、PROMPT_DEFAULTS），畫面用伺服器端渲染。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as engineSrc from '@engine/src'
import { FakeProvider } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { DRAFT, PACK } from '../commission/fixtures'
import EntryList from '../../src/components/editor/EntryList.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const TASK = 'quest_designer'
const PANEL_PATH = '../../src/components/editor/QuestDesignPanel.vue'
/** 面板還沒有時是空的（import.meta.glob 找不到檔案不丟錯）。 */
const PANELS = import.meta.glob('../../src/components/editor/QuestDesignPanel.vue')

const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
/** 還沒做的函式或欄位：做完之前是 undefined，測試照預期失敗。 */
function need<T>(obj: unknown, name: string, who: string): T {
  const v = (obj as Rec | undefined)?.[name]
  if (v === undefined) throw new Error(`還沒做：${name}（${who}）`)
  return v as T
}

async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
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

const SETTINGS = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] as string[] }
/** 一筆合格的任務線（同 QD-2 測試的 EXPECTED 縮短版）。 */
const QUEST = {
  id: 'oth_qd5_test', title: '被偷的貨', summary: '阿蓮的一箱貨不見了。', line: 'other',
  start: { kind: 'npc', npc: 'npc_lian' },
  nodes: [
    { id: '1', title: '問問看', kind: 'check', at: { where: 'block', block: 'b_hive_atrium', facility: 'F1' }, text: '你在雜貨店門口問了一圈。', check: { attr: 'intellect', skill: 'investigate', dc: 13 }, success: { text: '有人看到扒手。', set_flags: ['oth_qd5_test_1'] } },
    { id: '2', title: '交貨', kind: 'story', requires: { flags: ['oth_qd5_test_1'] }, text: '阿蓮點了點。', success: { text: '她點頭。', complete: 'done' } },
  ],
  endings: [{ id: 'done', title: '貨回來了' }],
}
const inPack = (ed: Rec, id: string): boolean => ((ed.pack.content.quest ?? []) as Rec[]).some((q) => q.id === id)
const studio = (name: string) => need<(...a: unknown[]) => any>(engineSrc, name, 'QD-2')

describe('不變式 3772：AI 起草的任務線按「放進世界包」才寫進包；放進去的是另一份，之後改稿不會動到它', () => {
  it('放之前包裡沒有；放了多一筆、內容一樣；清單上選得到，改稿不影響包裡那一份', async () => {
    const { ed } = await setup()
    expect(ed.placeDesign()).toBe(false)
    ed.design = { ...engineSrc.startDesign(ed.view, SETTINGS as never), quest: json(QUEST) as never }
    expect(inPack(ed, 'oth_qd5_test')).toBe(false)
    expect(ed.placeDesign()).toBe(true)
    expect(inPack(ed, 'oth_qd5_test')).toBe(true)
    ed.select('quest', 'oth_qd5_test')
    expect([ed.isNew, ed.dirty]).toEqual([false, false])
    expect(ed.draft).toEqual(QUEST)
    ed.design = { ...ed.design!, quest: { ...json(QUEST), title: '改過的稿' } as never }
    expect((ed.pack.content.quest as Rec[]).find((q) => q.id === 'oth_qd5_test')!.title).toBe('被偷的貨')
  })
})

describe('不變式 3773：任務設計師只經過 useEngine().prompts.design 跑 AI，不改遊戲狀態、不自動存', () => {
  it('outline → rest：拿到大綱與組好的一筆；遊戲狀態不變、編輯器的包沒變', async () => {
    const { e, ed, fake } = await setup()
    const design = need<Rec>(e.prompts, 'design', 'QD-5')
    const before = JSON.stringify(e.state)
    const d0 = studio('startDesign')(ed.view, SETTINGS)
    const d1 = await design.outline(d0)
    expect(d1.status.outline).toBe('done')
    const d2 = await design.rest(ed.ctx, ed.packId, d1)
    expect(d2.quest?.id).toMatch(/^oth_/)
    expect(fake.requestsFor(TASK).length).toBeGreaterThanOrEqual(3)
    expect(JSON.stringify(e.state)).toBe(before)
    expect(inPack(ed, d2.quest.id)).toBe(false)
    expect(typeof design.fix).toBe('function')
  })
})

describe('面板與入口（UI 15.2.4）', () => {
  const panel = async (): Promise<Component> => {
    const load = PANELS[PANEL_PATH]
    if (!load) throw new Error('還沒有 ui/src/components/editor/QuestDesignPanel.vue（QD-5）')
    return ((await load()) as { default: Component }).default
  }

  it('任務線的清單有「請 AI 起草一條」；別的種類沒有', async () => {
    const { ed, pinia } = await setup()
    const tab = ed.allTabs.find((t: Rec) => t.kinds.some((k: Rec) => k.kind === 'quest'))!
    ed.setCategory(tab.id as never)
    ed.setKind('quest')
    expect(await render(pinia, EntryList)).toContain('data-design-start')
    const other = ed.allTabs.flatMap((t: Rec) => t.kinds).find((k: Rec) => k.kind === 'npc')!
    ed.setCategory(ed.allTabs.find((t: Rec) => t.kinds.includes(other))!.id as never)
    ed.setKind('npc')
    expect(await render(pinia, EntryList)).not.toContain('data-design-start')
  })

  it('剛打開：需求、線的種類、區、成人的勾選框、寫大綱；沒勾成人時沒有題材標籤；還沒有大綱與組好的一筆', async () => {
    const { ed, pinia } = await setup()
    ed.designOpen = true
    const h = await render(pinia, await panel())
    for (const d of ['data-design-request', 'data-design-prefix', 'data-design-district', 'data-design-adult', 'data-design-outline']) expect(h, d).toContain(d)
    for (const d of ['data-design-tags', 'data-design-place', 'data-design-cancel', 'data-design-beat']) expect(h, d).not.toContain(d)
  })

  it('跑完之後：大綱每一點一列、三個階段的狀態、「放進世界包」', async () => {
    const { e, ed, pinia } = await setup()
    const design = need<Rec>(e.prompts, 'design', 'QD-5')
    const d = await design.rest(ed.ctx, ed.packId, await design.outline(studio('startDesign')(ed.view, SETTINGS)))
    ed.design = d
    ed.designOpen = true
    const h = await render(pinia, await panel())
    const count = (attr: string) => (h.match(new RegExp(`${attr}(?=[\\s=>/])`, 'g')) ?? []).length
    expect(count('data-design-beat')).toBe(d.outline.beats.length)
    expect(count('data-design-stage')).toBe(3)
    expect(h).toContain('data-design-place')
  })
})
