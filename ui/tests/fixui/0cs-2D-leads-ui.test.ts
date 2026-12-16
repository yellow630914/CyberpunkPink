// 0cs-2D：線索的介面（備忘錄「線索」頁、地圖標記、牆報貼文、向中間人買）。
// 資料用正式包；哪些線索已知、過期、公開在牆報、標在哪一格、買不買得到全是引擎的，這裡只看介面把它們顯示出來。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { CreationDraft } from '@engine/src/features/creation'
import { useEngine } from '../../src/stores/engine'
import MemoDialog from '../../src/dialogs/MemoDialog.vue'
import BoardDialog from '../../src/dialogs/BoardDialog.vue'
import GridMap from '../../src/components/GridMap.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 120_000 })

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
const text = (s: string) => s.replace(/<[^>]+>/g, '')

let pinia = createPinia()
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })

function startFormal(): ReturnType<typeof useEngine> {
  const e = useEngine()
  e.pickWorld('formal')
  const sg = e.creation.suggested(DRAFT)
  const d = { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
  expect(e.newGame({ seed: 7, run: 'r', draft: d, world: 'formal' })).toEqual([])
  e.setAi({ useAi: false })
  return e
}

/** 站到天井市場的牆報板（b_hive_atrium F7）上 */
async function atBoard(e: Rec): Promise<void> {
  const r = await e.world.arrive('b_hive_atrium', 'F7')
  expect(r.status).toBe('applied')
}

describe('0cs-2D 備忘錄的線索頁', () => {
  it('一開始是空的：引擎的 leadLog 空，頁面寫怎麼得知', async () => {
    const e = startFormal()
    expect(e.leads.log()).toEqual({ known: [], done: [], gone: [] })
    const h = await render(pinia, MemoDialog, { tab: 'leads' })
    expect(h).toContain('data-lead-journal')
    expect(h).toContain('data-lead-empty')
    expect(h).not.toContain('data-lead-id=')
  })

  it('列出已知、做完、過期；已知的寫離過期還有幾天與得知的管道，過期的不再顯示天數', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    for (const b of e.leads.board()) expect((await e.leads.read(b.id)).status).toBe('applied')
    const now = 100000
    expect(e.commit({ summary: '線索進度', action: 'test.leads', changes: [{ op: 'lead.done', id: 'l_hive_tower_nine', at: now }, { op: 'lead.gone', id: 'l_hive_gacha_stall', at: now }] } as never)).toBeNull()
    const log = e.leads.log()
    expect(log.known.map((r: Rec) => r.id)).toEqual(['l_hive_market_crate'])
    expect(log.done.map((r: Rec) => r.id)).toEqual(['l_hive_tower_nine'])
    expect(log.gone.map((r: Rec) => r.id)).toEqual(['l_hive_gacha_stall'])
    const html = await render(pinia, MemoDialog, { tab: 'leads' })
    expect(html.match(/data-lead-section/g)).toHaveLength(3)
    expect(html).toMatch(/data-lead-id="l_hive_market_crate" data-state="known"/)
    expect(html).toMatch(/data-lead-id="l_hive_tower_nine" data-state="done"/)
    expect(html).toMatch(/data-lead-id="l_hive_gacha_stall" data-state="gone"/)
    const known = html.slice(html.indexOf('data-lead-id="l_hive_market_crate"'), html.indexOf('data-lead-id="l_hive_tower_nine"'))
    expect(text(known)).toContain('天井市場有個沒人認領的小箱子')
    expect(text(known)).toContain('牆報')
    expect(known).toContain('data-lead-left')
    expect(html.match(/data-lead-left/g)).toHaveLength(1)
    // 備忘錄的其他頁沒動
    expect(await render(pinia, MemoDialog, { tab: 'guides' })).not.toContain('data-lead-journal')
    expect(await render(pinia, MemoDialog, { tab: 'quests' })).not.toContain('data-lead-journal')
  })
})

describe('0cs-2D 牆報的線索貼文', () => {
  it('站在牆報板上列出這一區這一批公開的線索，點「讀」之後變成已知、從貼文裡撤下', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    const before = e.leads.board().map((b: Rec) => b.id)
    expect(before.length).toBeGreaterThan(0)
    const h = await render(pinia, BoardDialog)
    expect(h.match(/data-board-post="lead"/g)).toHaveLength(before.length)
    expect(h).toContain(`data-lead="${before[0]}"`)
    expect(h).toContain('data-board-read')
    expect(e.leads.log().known).toEqual([])
    const r = await e.leads.read(before[0])
    expect(r.status).toBe('applied')
    expect(e.leads.log().known.map((x: Rec) => x.id)).toEqual([before[0]])
    expect(e.leads.board().map((b: Rec) => b.id)).not.toContain(before[0])
    const h2 = await render(pinia, BoardDialog)
    expect(h2).not.toContain(`data-lead="${before[0]}"`)
  })

  it('不在牆報板前沒有線索貼文；已經讀過的再讀被引擎擋下，原因帶出來', async () => {
    const e = startFormal() as Rec
    expect(e.leads.board()).toEqual([])
    await atBoard(e)
    const id = e.leads.board()[0].id
    await e.leads.read(id)
    const again = await e.leads.read(id)
    expect(again.status).toBe('refused')
    expect(again.reason).toBeTruthy()
  })
})

describe('0cs-2D 地圖上的線索標記', () => {
  it('讀了牆報之後，這一塊街區上有標記（位置是引擎的 cell）；GridMap 在那一格畫出標記，其他格沒有', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    expect(e.leads.markers()).toEqual([])
    for (const b of e.leads.board()) await e.leads.read(b.id)
    const marks = e.leads.markers()
    expect(marks.length).toBeGreaterThan(0)
    const m = marks[0]
    const cell = (x: number, y: number) => (x === m.cell[0] && y === m.cell[1] ? { kind: 'floor', lead: { hint: m.hint } } : { kind: 'floor' })
    const html = await render(pinia, GridMap, { w: 8, h: 8, cell, label: '街區圖', pad: false })
    expect(html.match(/data-lead-mark/g)).toHaveLength(marks.filter((x: Rec) => x.cell[0] < 8 && x.cell[1] < 8).length || 1)
    expect(html).toContain(m.hint)
  })

  it('useBlockGrid 把引擎的標記接到那一格：cellView 帶 lead 與說明', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    for (const b of e.leads.board()) await e.leads.read(b.id)
    const m = e.leads.markers()[0]
    const { useBlockGrid } = await import('../../src/lib/useBlockGrid')
    let got: Rec = {}, other: Rec = {}
    const C = { setup() { const g = useBlockGrid(); got = g.cellView(m.cell[0], m.cell[1]); other = g.cellView(0, 0); return () => null } }
    await render(pinia, C as never)
    expect(got.lead?.hint).toBe(m.hint)
    expect(got.title).toContain('線索：')
    expect(other.lead).toBeUndefined()
  })

  it('做完（走到那一格找到）之後標記消失', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    for (const b of e.leads.board()) await e.leads.read(b.id)
    const id = e.leads.markers()[0].lead
    expect(e.commit({ summary: '做完', action: 'test.leads', changes: [{ op: 'lead.done', id, at: 1 }] } as never)).toBeNull()
    expect(e.leads.markers().find((x: Rec) => x.lead === id)).toBeUndefined()
  })
})

describe('0cs-2D 向人買消息', () => {
  it('站在賣消息的設施上（牆報板也賣）：買一條，得知的管道記 fixer', async () => {
    const e = startFormal() as Rec
    await atBoard(e)
    const r = await e.leads.buy()
    expect(r.status).toBe('applied')
    const known = e.leads.log().known
    expect(known).toHaveLength(1)
    expect(known[0].from).toBe('fixer')
  })

  it('不站在設施上（街上空地）：引擎擋下，原因是引擎的那一句', async () => {
    const e = startFormal() as Rec
    const r = await e.leads.buy()
    expect(r.status).toBe('refused')
    expect(r.reason).toBe('這裡沒有人賣消息。')
  })
})
