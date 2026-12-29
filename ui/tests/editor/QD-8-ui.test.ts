// QD-8（任務設計師真 AI 重驗之後的修正；dev/reports/qd/qd-7.md）的介面驗收：
// 點名名單放進固定高度的框、照區分組、搜尋也比對區名；沒存的新一筆要被換掉時先問（確定才丟）；
// 任務點標題清空的錯誤寫成「第 n 點」、欄位名是中文，不露 key 代號與英文欄位名。
// 不變式：3815～3817
// 引擎用真的；畫面用伺服器端渲染，要改狀態的用 mountHeadless 呼叫面板與 store 的處理函式。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, designerErrorLines, designerPeopleGroups, editOutline, startDesign } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import UnsavedConfirm from '../../src/components/editor/UnsavedConfirm.vue'
import EntryList from '../../src/components/editor/EntryList.vue'
import QuestDesignPanel from '../../src/components/editor/QuestDesignPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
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
async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  ws.useUsageStorage(memoryUsage())
  await ws.load()
  return { e, ed: useEditor(), pinia }
}
const SETTINGS = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth' as const, districts: ['hive'], people: [] as string[], tags: [] as string[] }
const QUEST = { id: 'oth_unsaved', title: '還沒存的', nodes: [] }

describe('不變式 3815：點名名單固定高度、照區分組、搜尋比對區名', () => {
  it('畫面：名單在可捲動的框裡，每區一個小標題；沒選區也分組', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, QuestDesignPanel)
    expect(h).toContain('data-design-people-group')
    expect((h.match(/data-design-people-group/g) ?? []).length).toBeGreaterThan(1)
    expect(h).toMatch(/data-design-people[^>]*class="pbox"|class="pbox"[^>]*data-design-people/)
  })
  it('選兩區：分成兩組，各組只有該區的人；搜尋區名找得到住或出沒在那區的人', async () => {
    const { ed } = await setup()
    const ds = (ed.view.kinds.district ?? []).map(e => String(e.layers[e.layers.length - 1]!.entry.id))
    const two = designerPeopleGroups(ed.view, ['hive', ds.find(d => d !== 'hive')!])
    expect(two.map(g => g.district).filter(d => d !== '').length).toBeGreaterThanOrEqual(1)
    const hive = designerPeopleGroups(ed.view, [], '蜂巢')
    expect(hive.flatMap(g => g.rows).length).toBeGreaterThan(0)
    // 搜區名比搜說明文字找到的多或一樣
    const byName = designerPeopleGroups(ed.view, ['hive'], '縫縫').flatMap(g => g.rows)
    expect(byName.some(r => r.id === 'npc_fengfeng')).toBe(true)
    expect(designerPeopleGroups(ed.view, [], 'zzzz_no_one')).toEqual([])
  })
})

describe('不變式 3816：沒存的新一筆要被換掉時先問', () => {
  it('點左邊別筆：先出現確認，按丟掉才換；按留著草稿還在', async () => {
    const { ed, pinia } = await setup()
    expect(ed.openDraft('quest', QUEST as never)).toBe(true)
    expect(ed.isNew).toBe(true)
    const m = mountHeadless(EntryList, {}, [pinia, mkRouter()])
    const other = ed.page.items.find(i => i.id !== 'oth_unsaved')
    if (other) {
      expect(ed.guard(() => ed.select(other.kind, other.id))).toBe(false)
      expect(ed.draft?.id).toBe('oth_unsaved')
      // v0.1.9 E1：確認只有畫面層的一個浮層（host），面板裡掛的不畫
      expect(ed.asking).toBe(true)
      const asked = await renderToString(createSSRApp({ render: () => h(UnsavedConfirm, { host: true }) }).use(pinia).use(mkRouter()))
      for (const x of ['data-unsaved-save', 'data-unsaved-yes', 'data-unsaved-no']) expect(asked).toContain(x)
      expect(await render(pinia, UnsavedConfirm)).not.toContain('data-unsaved-yes')
      ed.keepDraft()
      expect(ed.draft?.id).toBe('oth_unsaved')
      expect(ed.guard(() => ed.select(other.kind, other.id))).toBe(false)
      ed.confirmDrop()
      expect(ed.draft?.id).toBe(other.id)
      expect(ed.isNew).toBe(false)
    }
    m.unmount()
  })
  it('起草下一份放進編輯器：有未存的先問；沒有未存的直接放', async () => {
    const { ed, pinia } = await setup()
    const m = mountHeadless(QuestDesignPanel, {}, [pinia, mkRouter()])
    const s = m.setup()
    const d = startDesign(ed.view, SETTINGS)
    ed.design = { ...d, quest: { ...QUEST, id: 'oth_second' } as never }
    expect(ed.openDraft('quest', QUEST as never)).toBe(true)
    s.openIt()
    expect(ed.draft?.id).toBe('oth_unsaved')
    expect(ed.design).not.toBeNull()
    ed.confirmDrop()
    expect(ed.draft?.id).toBe('oth_second')
    // SD-2：放進編輯器還沒存，設計的稿留著；存下來才清掉
    expect(ed.design).not.toBeNull()
    ed.save()
    expect(ed.design).toBeNull()
    m.unmount()
  })
})

describe('不變式 3817：錯誤給玩家看的字不露代號與英文欄位名', () => {
  it('任務點標題清空：寫「第 n 點」與「標題」；回送給 AI 的 line 不變', async () => {
    const { ed } = await setup()
    const o = editOutline(startDesign(ed.view, SETTINGS), {
      title: '空', summary: '', slug: 'e', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' },
      beats: [{ key: 'empty_bench', title: '', kind: 'story', gist: 'x', after: [] }], endings: [{ key: 'done', title: '完', summary: '', failed: false }],
    } as never).outline!
    const [p] = designerErrorLines([{ level: 'error', source: 'load', path: 'nodes[0].title', kind: 'quest', id: 'oth_x', pack: 'p', msg: '要寫一段文字（不能是空的）。' } as never], { outline: o, catalog: startDesign(ed.view, SETTINGS).catalog }, 'oth_x')
    expect(p!.shown).toBe('第 1 點 標題：要寫一段文字（不能是空的）。')
    expect(p!.shown).not.toMatch(/empty_bench|title/)
    expect(p!.line).toContain('任務點「empty_bench」')
  })
})
