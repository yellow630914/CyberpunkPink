// 0cs-3D：備忘錄「任務」頁的系列分組與成員狀態；世界編輯器的系列資料夾、成員清單、旗標讀寫與匯出。
// 資料用正式包（8 個委託系列、2 個生活系列）；哪些系列看得到、成員什麼狀態、旗標誰讀誰寫全是引擎的，這裡只看介面把它們顯示出來。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { CreationDraft } from '@engine/src/features/creation'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import MemoDialog from '../../src/dialogs/MemoDialog.vue'
import SeriesFolders from '../../src/components/editor/SeriesFolders.vue'
import SeriesPanel from '../../src/components/editor/SeriesPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp({ render: () => h(comp as never, { entryId: 1, ...props }) })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')

let pinia = createPinia()
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })

function startFormal(): ReturnType<typeof useEngine> {
  const e = useEngine()
  e.pickWorld('formal')
  const sg = e.creation.suggested(DRAFT)
  const draft = { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
  expect(e.newGame({ seed: 7, run: 'r', draft, world: 'formal' })).toEqual([])
  e.setAi({ useAi: false })
  return e
}

describe('0cs-3D 備忘錄的系列分組', () => {
  it('engine.series.log 轉接引擎：一開始沒有系列可見', () => {
    const e = startFormal()
    expect(e.series.log()).toEqual({})
  })

  it('任務頁：委託系列與生活系列照種類分組，成員寫類型、名字與狀態；還沒開始的成員不列', async () => {
    const e = startFormal()
    // iou：委託 c_collect 已完成、事件 e_hallway 走過；生活系列 life_family 綁了一位家人、第一件事件走過
    expect(e.commit({ summary: '系列進度', action: 'test.series', changes: [{ op: 'ext', key: 'series', value: { bound: { life_family: 'npc_family' }, done: { c_collect: 'done' }, seen: ['e_hallway', 'ev_lf_msg'] } }] } as never)).toBeNull()
    const log = e.series.log()
    expect(Object.keys(log).sort()).toEqual(['commission_series', 'life'])
    const iou = log.commission_series!.find(r => r.id === 'iou')!
    expect(iou.sections.flatMap(s => s.members.map(m => [m.id, m.status]))).toEqual([['c_collect', 'done'], ['e_hallway', 'seen']])

    const h = await render(pinia, MemoDialog, { tab: 'quests' })
    const t = text(h)
    expect(h).toContain('data-series-journal')
    expect(t).toContain('委託系列')
    expect(t).toContain('生活系列')
    // 每個種類一個標題
    expect(h.match(/data-series-kind/g)!.length).toBe(2)
    const card = h.slice(h.indexOf('data-series-id="iou"'))
    const iouCard = card.slice(0, card.indexOf('data-series-id', 10) > 0 ? card.indexOf('data-series-id', 10) : undefined)
    expect(text(iouCard)).toContain('欠條')
    expect(text(iouCard)).toContain('阿蓮在偷偷把住戶的債買回來')
    expect(iouCard).toMatch(/data-member="c_collect" data-status="done"/)
    expect(iouCard).toMatch(/data-member="e_hallway" data-status="seen"/)
    expect(text(iouCard)).toContain('完成')
    expect(text(iouCard)).toContain('見過了')
    // 沒開始的成員不列（無人機的窩、把帳攤開還沒到）
    expect(iouCard).not.toContain('data-member="c_drone_nest"')
    expect(h).toContain('data-series-id="life_family"')
    expect(h).toMatch(/data-member="ev_lf_msg" data-status="seen"/)
    // 故事系列是上面任務日誌的一條線一組，不在這裡重複
    expect(h).not.toContain('data-kind="story"')
    // 指南分頁沒動
    expect(await render(pinia, MemoDialog, { tab: 'guides' })).not.toContain('data-series-journal')
  })
})

describe('0cs-3D 世界編輯器的系列', () => {
  it('資料夾：照種類分，iou 在委託系列；任務線推出來的故事系列也在', async () => {
    const ed = useEditor()
    const rows = ed.seriesRows
    expect(rows.filter(r => r.kind === 'commission_series')).toHaveLength(8)
    expect(rows.filter(r => r.kind === 'life')).toHaveLength(2)
    expect(rows.some(r => r.derived && r.kind === 'story')).toBe(true)
    ed.setKind('series')
    const h = await render(pinia, SeriesFolders)
    expect(text(h)).toContain('委託系列（8）')
    expect(text(h)).toContain('生活系列（2）')
    expect(h).toContain('data-series="iou"')
    expect(h).toContain('data-kind="story"')
  })

  it('打開 iou：5 個成員（照分段）與旗標讀寫，沒有孤兒旗標、沒有缺的成員', async () => {
    const ed = useEditor()
    ed.select('series', 'iou')
    expect(ed.seriesId).toBe('iou')
    const info = ed.seriesInfo!
    expect(info.members.map(m => m.id)).toEqual(['c_collect', 'e_hallway', 'l_drone_nest', 'c_drone_nest', 'c_rent_expose'])
    const h = await render(pinia, SeriesPanel)
    expect(h.match(/data-series-member /g)).toHaveLength(5)
    expect(text(h)).toContain('收回欠條')
    expect(text(h)).toContain('無人機的窩')
    expect(h).not.toContain('data-series-member-missing')
    // 旗標：s:iou:collect_done 由 c_collect 寫（系列自己的 on_done）
    expect(h).toContain('data-flag="s:iou:collect_done"')
    expect(h.match(/data-series-flag /g)!.length).toBeGreaterThan(3)
    expect(h).toContain('data-flag-writers')
    expect(h).toContain('data-flag-readers')
    expect(h).not.toContain('data-series-orphan-read')
    expect(h).not.toContain('data-series-orphan-write')
    expect(h).not.toContain('data-series-missing-list')
    expect(h).toContain('data-series-export')
  })

  it('匯出一個系列：系列本身加成員的內容；任務線推出來的故事系列也能選、也能匯出', () => {
    const ed = useEditor()
    ed.select('series', 'iou')
    const ex = ed.exportSeriesJson('iou')!
    const pack = JSON.parse(ex.json) as Rec
    expect(ex.name).toBe('series_iou')
    expect(pack.content.series.map((e: Rec) => e.id)).toEqual(['iou'])
    expect(pack.content.commission.length).toBe(3)
    const derived = ed.seriesRows.find(r => r.derived && r.kind === 'story')!
    ed.select('quest', derived.id)
    expect(ed.seriesId).toBe(derived.id)
    expect(ed.seriesInfo!.derived).toBe(true)
    expect(ed.exportSeriesJson(derived.id)).not.toBeNull()
    // 選別的種類就不是系列
    ed.select('item', ed.view.kinds.item![0]!.id)
    expect(ed.seriesId).toBeNull()
  })
})
