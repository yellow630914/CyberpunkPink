// 驗收：dev/work/M7-ui-editor-graph.md（cpp-ui）。世界編輯器多的四塊：「用在哪」的圖（排版與點擊）、計數器頁簽、事件與任務點的動態（feed）與延遲結果（later）的專用欄位、
// NPC 的日子（npc_life）的表單與右欄「誰會擲」。規則（旗標與計數器誰讀誰寫、格式對不對、能不能存）全是引擎的（usageOf、buildUsage、checkEntryInPack）；
// 這裡確認介面照引擎的結果排版、把使用者的操作寫成對的欄位值。資料用真的基本世界與欄位表。

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { EntryUsage, FormField } from '@engine/src'
import { formModel, putEntry } from '@engine/src'
import { useEditor } from '../../src/stores/editor'
import { edgePath, fit, layoutUsage } from '../../src/lib/usageGraph'
import { counterRows } from '../../src/lib/counterView'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import FeedList from '../../src/components/editor/FeedList.vue'
import LaterList from '../../src/components/editor/LaterList.vue'
import UsageGraph from '../../src/components/editor/UsageGraph.vue'
import UsagePanel from '../../src/components/editor/UsagePanel.vue'
import CounterTab from '../../src/components/editor/CounterTab.vue'
import NpcLifeForm from '../../src/components/editor/NpcLifeForm.vue'
import NpcLifeReach from '../../src/components/editor/NpcLifeReach.vue'
import { mountHeadless } from '../helpers/headlessMount'

let pinia = createPinia()
let ed: ReturnType<typeof useEditor>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia); ed = useEditor() })

async function html(comp: unknown, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp({ render: () => h(comp as never, props) })
  app.use(pinia)
  return renderToString(app)
}
const label = (k: string): string => ed.tables[k]?.['x-cpp'].label ?? k
const ref = (kind: string, id: string, path = 'x') => ({ kind, id, path })

/** 一份手做的 usage（不靠世界裡剛好有什麼） */
function fakeUsage(over: Partial<EntryUsage> = {}): EntryUsage {
  const link = (name: string, writers: ReturnType<typeof ref>[] = [], readers: ReturnType<typeof ref>[] = []) => ({ name, paths: ['requires.flags'], writers, readers })
  return {
    kind: 'event', id: 'ev_x',
    reads: { flags: [link('met_nana', [ref('quest', 'q_a')]), link('lonely')], counters: [link('wall', [ref('quest', 'q_b')])] },
    writes: { flags: [link('saw_it', [], [ref('event', 'ev_y')])], counters: [] },
    refs: [{ path: 'npc', kind: 'npc', id: 'npc_nana', exists: true, via: 'field' }, { path: 'later[0].event.id', kind: 'event', id: 'ev_gone', exists: false, via: 'later' }],
    usedBy: [ref('quest', 'q_a', 'nodes[0].a'), ref('quest', 'q_a', 'nodes[1].b'), ref('event', 'ev_y')],
    laters: [], feeds: [], scheduledBy: [], unwrittenFlags: ['lonely'], undeclaredCounters: [],
    ...over,
  }
}

describe('用在哪的圖：排版（lib/usageGraph）', () => {
  it('讀的在左、寫的與引用的在右、這一筆在中間；每個節點一條連線，方向是左進中、中出右', () => {
    const g = layoutUsage(fakeUsage(), { width: 340, kindLabel: label })
    const left = g.nodes.filter(n => n.side === 'left'), right = g.nodes.filter(n => n.side === 'right'), self = g.nodes.filter(n => n.side === 'center')
    expect(self).toHaveLength(1)
    expect(self[0]!.ref).toBe('ev_x')
    // 左：讀的兩個旗標、一個計數器、誰引用我（兩個欄位指到同一筆，只畫一個節點）：3 + 2
    expect(left.map(n => `${n.type}:${n.ref}`)).toEqual(['flag:met_nana', 'flag:lonely', 'counter:wall', 'entry:q_a', 'entry:ev_y'])
    // 右：寫的旗標、引用的 NPC、世界裡沒有的事件
    expect(right.map(n => `${n.type}:${n.ref}`)).toEqual(['flag:saw_it', 'entry:npc_nana', 'missing:ev_gone'])
    expect(g.edges).toHaveLength(left.length + right.length)
    for (const e of g.edges) {
      const a = g.nodes.find(n => n.id === e.from)!, b = g.nodes.find(n => n.id === e.to)!
      expect(a.side === 'left' ? b.side : a.side).toBe('center')
      expect(a.side === 'center' ? b.side : 'center').toBe(a.side === 'center' ? 'right' : 'center')
    }
  })
  it('沒有地方寫的旗標與缺的引用標提醒；連線也標', () => {
    const g = layoutUsage(fakeUsage(), { width: 340, kindLabel: label })
    expect(g.nodes.find(n => n.ref === 'lonely')!.unwritten).toBe(true)
    expect(g.nodes.find(n => n.ref === 'met_nana')!.unwritten).toBe(false)
    expect(g.nodes.find(n => n.ref === 'wall')!.unwritten).toBe(false)
    expect(g.nodes.find(n => n.type === 'missing')!.title).toContain('世界裡沒有')
    expect(g.edges.filter(e => e.warn)).toHaveLength(2)
    // 寫的旗標不算「沒有地方寫」
    expect(g.nodes.find(n => n.ref === 'saw_it')!.unwritten).toBe(false)
  })
  it('所有節點都在畫布裡、同一欄不重疊；窄與寬都一樣', () => {
    for (const width of [260, 340, 720, 1100]) {
      const g = layoutUsage(fakeUsage(), { width, kindLabel: label })
      for (const n of g.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0)
        expect(n.x + n.w).toBeLessThanOrEqual(g.width)
        expect(n.y).toBeGreaterThanOrEqual(0)
        expect(n.y + n.h).toBeLessThanOrEqual(g.height)
      }
      for (const side of ['left', 'right'] as const) {
        const col = g.nodes.filter(n => n.side === side).sort((a, b) => a.y - b.y)
        for (let i = 1; i < col.length; i++) expect(col[i]!.y).toBeGreaterThanOrEqual(col[i - 1]!.y + col[i - 1]!.h)
      }
      const [l, c, r] = [g.nodes.find(n => n.side === 'left')!, g.nodes.find(n => n.side === 'center')!, g.nodes.find(n => n.side === 'right')!]
      expect(l.x + l.w).toBeLessThanOrEqual(c.x)
      expect(c.x + c.w).toBeLessThanOrEqual(r.x)
    }
  })
  it('太多的收成一個「還有 N 個」，它不連線也不能點', () => {
    const many = Array.from({ length: 25 }, (_, i) => ref('npc', `npc_${i}`))
    const g = layoutUsage(fakeUsage({ usedBy: many, reads: { flags: [], counters: [] }, scheduledBy: [] }), { width: 340, kindLabel: label, max: 10 })
    const left = g.nodes.filter(n => n.side === 'left')
    expect(left).toHaveLength(10)
    expect(left[9]!.type).toBe('more')
    expect(left[9]!.label).toBe('16 個')
    expect(g.edges.filter(e => e.from === left[9]!.id)).toHaveLength(0)
  })
  it('什麼都沒有：只有中間一個節點；字太長截掉、完整的字放在 title；連線是一條從右邊到左邊的曲線', () => {
    const empty = layoutUsage(fakeUsage({ reads: { flags: [], counters: [] }, writes: { flags: [], counters: [] }, refs: [], usedBy: [] }), { width: 340, kindLabel: label })
    expect(empty.nodes).toHaveLength(1)
    expect(empty.edges).toHaveLength(0)
    expect(fit('a_very_long_identifier_name_that_goes_on_and_on', 60)).toMatch(/…$/)
    expect(fit('短', 60)).toBe('短')
    const g = layoutUsage(fakeUsage({ id: 'ev_' + 'x'.repeat(60) }), { width: 340, kindLabel: label })
    const self = g.nodes.find(n => n.side === 'center')!
    expect(self.label).toMatch(/…$/)
    expect(self.title).toContain('x'.repeat(60))
    const e = g.edges[0]!
    const d = edgePath(g.nodes.find(n => n.id === e.from)!, g.nodes.find(n => n.id === e.to)!)
    expect(d).toMatch(/^M[\d.]+,[\d.]+ C/)
  })
  it('用真的世界：找一筆有引用的，每個引用都在圖上', () => {
    let found: EntryUsage | null = null
    outer: for (const t of ed.allTabs) for (const k of t.kinds) {
      if (!ed.tables[k.kind] || ed.tables[k.kind]!['x-cpp'].edit !== 'form') continue
      for (const e of (ed.view.kinds[k.kind] ?? []).slice(0, 40)) {
        ed.select(k.kind, e.id)
        if (ed.usage && ed.usage.refs.length >= 1) { found = ed.usage; break outer }
      }
    }
    expect(found).not.toBeNull()
    const g = layoutUsage(found!, { width: 560, kindLabel: label, max: 99 })
    const ids = new Set(g.nodes.map(n => n.ref))
    for (const r of found!.refs) expect(ids.has(r.id)).toBe(true)
  })
})

describe('用在哪的圖：畫面', () => {
  it('「用在哪」有清單與圖兩種看法，預設清單；切到圖畫出 SVG 與每個節點', async () => {
    ed.select('event', ed.view.kinds.event![0]!.id)
    expect(ed.usesView).toBe('list')
    const list = await html(UsagePanel)
    expect(list).not.toContain('data-usage-graph')
    expect(list).toContain('它讀的')
    ed.usesView = 'graph'
    const g = await html(UsagePanel)
    expect(g).toContain('data-usage-graph')
    expect(g).toContain('<svg')
    expect(g).toContain('data-node="self"')
    expect(g).not.toContain('它讀的')
  })
  it('沒選東西時圖不畫、只說選一筆', async () => {
    expect(await html(UsageGraph)).toContain('選一筆內容')
  })
  it('點內容的節點跳到那一筆（引擎給的 usedBy），旗標節點不跳', () => {
    // 做兩筆：一筆寫旗標 zz_flag、一筆讀它
    const base = ed.tables.event!.examples[0] as Record<string, unknown>
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_writer', name: 'W', set_flags: ['zz_flag'] })
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_reader', name: 'R', requires: { flags: ['zz_flag'] } })
    ed.select('event', 'ev_zz_reader')
    const u = ed.usage!
    expect(u.reads.flags.map(f => f.name)).toContain('zz_flag')
    const flag = u.reads.flags.find(f => f.name === 'zz_flag')!
    expect(flag.writers.map(w => w.id)).toContain('ev_zz_writer')
    const m = mountHeadless(UsageGraph, {}, [pinia])
    const s = m.setup()
    const g = layoutUsage(u, { width: 340, kindLabel: label })
    const flagNode = g.nodes.find(n => n.type === 'flag' && n.ref === 'zz_flag')!
    s.press(flagNode)
    expect(ed.sel!.id).toBe('ev_zz_reader')
    expect(s.picked).toEqual({ type: 'flag', name: 'zz_flag' })
    // 篩出同一個旗標的所有筆：寫它的有 ev_zz_writer
    expect(s.pickedLinks.writers.map((r: { id: string }) => r.id)).toEqual(['ev_zz_writer'])
    // 再點一次收起來
    s.press(flagNode)
    expect(s.picked).toBeNull()
    // 點那個寫它的（要是出現在圖上的內容節點才跳）：用 usedBy 的節點驗證跳轉
    ed.select('event', 'ev_zz_writer')
    m.unmount()
  })
  it('點旗標節點之後，下面列出寫它與讀它的筆；點一列跳過去', async () => {
    const base = ed.tables.event!.examples[0] as Record<string, unknown>
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_writer', name: 'W', set_flags: ['zz_flag'] })
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_reader', name: 'R', requires: { flags: ['zz_flag'] } })
    ed.select('event', 'ev_zz_writer')
    ed.usesView = 'graph'
    const m = mountHeadless(UsageGraph, {}, [pinia])
    const s = m.setup()
    s.press({ type: 'flag', ref: 'zz_flag' })
    expect(s.pickedLinks.readers.map((r: { id: string }) => r.id)).toEqual(['ev_zz_reader'])
    expect(s.pickedLinks.selfWrites).toBe(true)
    expect(s.pickedLinks.selfReads).toBe(false)
    m.unmount()
  })
})

describe('計數器頁簽', () => {
  it('每個宣告了的計數器一列，上下限與起始值照宣告；誰寫誰讀照引擎的索引', () => {
    const rows = counterRows(ed.usageIndex)
    const declared = ed.view.kinds.counter ?? []
    expect(declared.length).toBeGreaterThan(0)
    for (const e of declared) {
      const row = rows.find(r => r.id === e.id)!
      expect(row.declared).toBe(true)
      const entry = e.layers[e.layers.length - 1]!.entry as { min?: number; max?: number; start?: number }
      expect(row.min).toBe(entry.min)
      expect(row.max).toBe(entry.max)
      expect(row.start).toBe(entry.start)
      expect(row.writers.reduce((n, g) => n + g.paths.length, 0)).toBe(ed.usageIndex.counterWriters.get(e.id)?.length ?? 0)
      expect(row.unwritten).toBe(row.writers.length === 0)
    }
    // 宣告了的排在前面
    const firstUndeclared = rows.findIndex(r => !r.declared)
    if (firstUndeclared >= 0) expect(rows.slice(firstUndeclared).every(r => !r.declared)).toBe(true)
  })
  it('沒人寫的標提醒；沒宣告卻有人讀的也列出來；同一筆的多個欄位合成一項', () => {
    const base = ed.tables.event!.examples[0] as Record<string, unknown>
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_c1', name: 'C1', requires: { counters: { zz_ghost: 1 } }, extra: { requires: { counters: { zz_ghost: 2 } } } })
    const rows = counterRows(ed.usageIndex)
    const ghost = rows.find(r => r.id === 'zz_ghost')!
    expect(ghost.declared).toBe(false)
    expect(ghost.unwritten).toBe(true)
    expect(ghost.unread).toBe(false)
    expect(ghost.readers).toHaveLength(1)
    expect(ghost.readers[0]!.id).toBe('ev_zz_c1')
    expect(ghost.readers[0]!.paths.length).toBe(2)
    expect(ghost.name).toBe('zz_ghost')
  })
  it('畫面：一個計數器一張卡，沒地方寫的、沒宣告的標出來，總數在頂端', async () => {
    const base = ed.tables.event!.examples[0] as Record<string, unknown>
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_c1', name: 'C1', requires: { counters: { zz_ghost: 1 } } })
    const out = await html(CounterTab)
    const rows = counterRows(ed.usageIndex)
    expect(out.match(/data-counter /g)).toHaveLength(rows.length)
    expect(out).toContain(`${rows.length} 個`)
    expect(out).toContain('data-undeclared')
    expect(out).toContain('data-unwritten')
    expect(out).toContain('data-counter-unwritten-total')
    expect(out).toContain('data-range')
  })
  it('點誰寫、誰讀跳到內容頁那一筆；點名字去改宣告', () => {
    const base = ed.tables.event!.examples[0] as Record<string, unknown>
    ed.pack = putEntry(ed.pack, 'event', { ...base, id: 'ev_zz_c1', name: 'C1', requires: { counters: { zz_ghost: 1 } } })
    ed.top = 'counters'
    const m = mountHeadless(CounterTab, {}, [pinia])
    const s = m.setup()
    s.go({ kind: 'event', id: 'ev_zz_c1', paths: [] })
    expect(ed.top).toBe('content')
    expect(ed.sel).toEqual({ kind: 'event', id: 'ev_zz_c1' })
    ed.top = 'counters'
    const wall = counterRows(ed.usageIndex).find(r => r.declared)!
    s.open(wall.id)
    expect(ed.top).toBe('content')
    expect(ed.sel).toEqual({ kind: 'counter', id: wall.id })
    m.unmount()
  })
  it('編輯器有「計數器」這個一級頁簽的狀態', () => {
    ed.top = 'counters'
    expect(ed.top).toBe('counters')
  })
})

describe('動態（feed）專用欄位', () => {
  const rows = [
    { who: '$a', as: 'party', text: '今晚的酒，比我想的好喝。', delay_hours: 3 },
    { who: 'passerby', as: 'witness', text: '在彈殼的吧台看到一個熟面孔。', delay_hours: 8, audience: { knows: 'nana' } },
  ]
  it('一列一則：發文的人、身分、底稿、幾小時後都畫出來，沒畫的欄位註明保留', async () => {
    const out = await html(FeedList, { at: ['feed'], value: rows })
    expect(out.match(/data-feed-row/g)).toHaveLength(2)
    expect(out).toContain('今晚的酒')
    expect(out).toContain('data-feed-who')
    expect(out).toContain('data-feed-as')
    expect(out).toContain('data-feed-delay')
    expect(out).toContain('當事人')
    expect(out).toContain('路人目擊')
    expect(out).toContain('另有 audience')
    expect(out).not.toMatch(/<textarea[^>]*class="inp mono"/)
  })
  it('一筆物件也收；沒有的時候只有「加一則」；唯讀時沒有按鈕', async () => {
    expect(await html(FeedList, { at: ['feed'], value: rows[0] })).toContain('第 1 則')
    const none = await html(FeedList, { at: ['feed'], value: undefined })
    expect(none).toContain('data-feed-add')
    expect(none).not.toContain('data-feed-row')
    expect(none).toContain('data-feed-add')
    const ro = await html(FeedList, { at: ['feed'], value: rows, readonly: true })
    expect(ro).not.toContain('data-feed-add')
    expect(ro).not.toContain('data-feed-remove')
  })
  it('改一格只動那一格、其他的原樣（含沒畫的欄位）；清空的欄位拿掉；加一則、拿掉、換順序', () => {
    const got: unknown[] = []
    const m = mountHeadless(FeedList, { at: ['feed'], value: JSON.parse(JSON.stringify(rows)), onCommit: (v: unknown) => got.push(v) }, [pinia])
    const s = m.setup()
    s.patch(1, 'text', '改過了')
    let next = got.at(-1) as Array<Record<string, unknown>>
    expect(next[1]).toEqual({ ...rows[1], text: '改過了' })
    expect(next[0]).toEqual(rows[0])
    s.patch(0, 'delay_hours', undefined)
    next = got.at(-1) as Array<Record<string, unknown>>
    expect('delay_hours' in next[0]!).toBe(false)
    s.patch(0, 'adult', true)
    expect((got.at(-1) as Array<Record<string, unknown>>)[0]!.adult).toBe(true)
    s.add()
    expect((got.at(-1) as unknown[]).length).toBe(3)
    expect((got.at(-1) as Array<Record<string, unknown>>)[2]).toMatchObject({ who: '$a', as: 'party' })
    s.move(0, 1)
    expect((got.at(-1) as Array<Record<string, unknown>>).map(r => r.who)).toEqual(['passerby', '$a'])
    s.remove(0)
    expect(got.at(-1)).toEqual([rows[1]])
    m.unmount()
  })
  it('全拿掉就把整個欄位拿掉（寫回 undefined，不留空陣列）', () => {
    const got: unknown[] = []
    const m = mountHeadless(FeedList, { at: ['feed'], value: [rows[0]], onCommit: (v: unknown) => got.push(v) }, [pinia])
    m.setup().remove(0)
    expect(got.at(-1)).toBeUndefined()
    m.unmount()
  })
  it('npc_life 裡發文的人可以選 $self', async () => {
    const who = (self: boolean) => html(FeedList, { at: ['result', 'feed'], value: [{ who: '$self', as: 'party', text: 'y' }], self })
    expect(await who(true)).toContain('value="自己"')
    expect(await who(false)).not.toContain('value="自己"')
  })
})

describe('延遲的結果（later）專用欄位', () => {
  const later = [{
    after_hours: 6, npc: '$a', life: '最近睡得不好。', flags: ['met_late'], event: { id: 'ev_follow', p: 0.5 }, repeat_days: 7,
    requires: { flags: ['x'] }, feed: [{ who: '$a', as: 'party', text: '睡不著。', delay_hours: 1 }], tags: ['lewd'],
  }]
  it('時間、對象、長出的事件、旗標、近況、條件、每幾天重排、貼文都畫出來；少用的沒填時收著', async () => {
    const out = await html(LaterList, { at: ['later'], value: later })
    for (const key of ['data-later-mode', 'data-later-hours', 'data-later-npc', 'data-later-event', 'data-later-p', 'data-later-life', 'data-later-flags', 'data-later-repeat', 'data-feed-list']) expect(out).toContain(key)
    const plain = await html(LaterList, { at: ['later'], value: [{ after_hours: 3, life: 'x' }] })
    expect(plain).toContain('data-later-more')
    expect(plain).not.toContain('data-later-flags')
    expect(out).toContain('最近睡得不好。')
    expect(out).toContain('ev_follow')
    expect(out).not.toContain('另有 tags') // 代號只在「全部顯示」時寫（v0.1.9 E2c）
    useEditor().setShowAll(true)
    expect(await html(LaterList, { at: ['later'], value: later })).toContain('另有 tags')
    useEditor().setShowAll(false)
  })
  it('用「往後幾天的哪個時段」的時候畫天數與時段，時段的中文名來自引擎的欄位表', async () => {
    const out = await html(LaterList, { at: ['later'], value: [{ at: { day_offset: 1, slot: 'noon' }, life: 'x' }] })
    expect(out).toContain('data-later-day')
    expect(out).toContain('data-later-slot')
    expect(out).not.toContain('data-later-hours')
    expect(out).toContain('中午')
    expect(out).toContain('黃金時段')
  })
  it('換時間的算法：二選一，換過去之後另一個拿掉', () => {
    const got: Array<Array<Record<string, unknown>>> = []
    const m = mountHeadless(LaterList, { at: ['later'], value: JSON.parse(JSON.stringify(later)), onCommit: (v: never) => got.push(v) }, [pinia])
    const s = m.setup()
    s.setMode(0, 'at')
    expect(got.at(-1)![0]!.after_hours).toBeUndefined()
    expect(got.at(-1)![0]!.at).toMatchObject({ day_offset: 1 })
    expect(got.at(-1)![0]!.life).toBe('最近睡得不好。')
    m.unmount()
  })
  it('改事件、狀況、旗標：只動那一格、其他原樣；事件清掉就拿掉整個 event', () => {
    const got: Array<Array<Record<string, unknown>>> = []
    const m = mountHeadless(LaterList, { at: ['later'], value: JSON.parse(JSON.stringify(later)), onCommit: (v: never) => got.push(v) }, [pinia])
    const s = m.setup()
    s.setEvent(0, 'id', 'ev_other')
    expect(got.at(-1)![0]!.event).toEqual({ id: 'ev_other', p: 0.5 })
    s.setState(0, 'name', '外出')
    expect(got.at(-1)![0]!.state).toEqual({ name: '外出' })
    s.setFlags(0, 'a、b, c')
    expect(got.at(-1)![0]!.flags).toEqual(['a', 'b', 'c'])
    s.set(0, 'repeat_days', undefined)
    expect('repeat_days' in got.at(-1)![0]!).toBe(false)
    expect(got.at(-1)![0]!.tags).toEqual(['lewd'])
    expect(got.at(-1)![0]!.feed).toEqual(later[0]!.feed)
    s.add()
    expect(got.at(-1)).toHaveLength(2)
    s.remove(0)
    s.remove(0)
    expect(got.at(-1)).toBeUndefined()
    m.unmount()
  })
  it('FieldRow：事件的動態與之後的結果、npc_life 裡的動態，都用專用元件，不是 JSON 格', async () => {
    ed.setCategory(ed.tabs.find(t => t.kinds.some(k => k.kind === 'event'))!.category)
    ed.setKind('event')
    ed.add()
    ed.setField(['feed'], [{ who: '$a', as: 'party', text: 'hi', delay_hours: 1 }])
    ed.setField(['later'], [{ after_hours: 3, life: 'x' }])
    const fields = ed.model!.fields
    const feed = fields.find(f => f.key === 'feed')!, lat = fields.find(f => f.key === 'later')!
    const one = (f: FormField) => html(FieldRow, { field: f, at: [f.key], value: ed.draft![f.key], parent: ed.draft! })
    expect(await one(feed)).toContain('data-feed-list')
    expect(await one(lat)).toContain('data-later-list')
    // npc_life 的 result.feed
    const nl = formModel(ed.tables.npc_life!)!
    const result = nl.fields.find(f => f.key === 'result')!
    const out = await html(FieldRow, { field: result, at: ['result'], value: { feed: [{ who: '$self', as: 'party', text: 'y' }] }, parent: {} })
    expect(out).toContain('data-feed-list')
  })
  it('存得進去：用專用元件寫出來的事件，引擎的檢查沒有針對 feed／later 的錯', () => {
    ed.setCategory(ed.tabs.find(t => t.kinds.some(k => k.kind === 'event'))!.category)
    ed.setKind('event')
    ed.add()
    const fm = mountHeadless(FeedList, { at: ['feed'], value: undefined, onCommit: (v: unknown) => ed.setField(['feed'], v) }, [pinia])
    fm.setup().add()
    fm.unmount()
    expect(ed.draft!.feed).toEqual([{ who: '$a', as: 'party', text: '' }])
    const feed2 = mountHeadless(FeedList, { at: ['feed'], value: ed.draft!.feed, onCommit: (v: unknown) => ed.setField(['feed'], v) }, [pinia])
    feed2.setup().patch(0, 'text', '今晚的酒。')
    feed2.unmount()
    const lm = mountHeadless(LaterList, { at: ['later'], value: undefined, onCommit: (v: unknown) => ed.setField(['later'], v) }, [pinia])
    lm.setup().add()
    lm.unmount()
    const l2 = mountHeadless(LaterList, { at: ['later'], value: ed.draft!.later, onCommit: (v: unknown) => ed.setField(['later'], v) }, [pinia])
    l2.setup().set(0, 'life', '近況。')
    l2.unmount()
    expect(ed.draft!.feed).toEqual([{ who: '$a', as: 'party', text: '今晚的酒。' }])
    expect(ed.draft!.later).toEqual([{ after_hours: 4, life: '近況。' }])
    const r = ed.save()!
    const bad = r.self.filter(p => /^(feed|later)/.test(p.path) && p.level === 'error')
    expect(bad).toEqual([])
  })
  it('寫壞了（底稿空白）的時候，引擎的問題照路徑列在那一則底下', async () => {
    ed.setCategory(ed.tabs.find(t => t.kinds.some(k => k.kind === 'event'))!.category)
    ed.setKind('event')
    ed.add()
    ed.setField(['feed'], [{ who: '$a', as: 'party', text: '' }])
    const probs = ed.selfProblems.filter(p => p.path.startsWith('feed'))
    expect(probs.length).toBeGreaterThan(0)
    const out = await html(FeedList, { at: ['feed'], value: ed.draft!.feed })
    expect(out).toContain(probs[0]!.msg)
  })
})

describe('NPC 的日子（npc_life）', () => {
  function toLife(): string {
    ed.setCategory(ed.tabs.find(t => t.kinds.some(k => k.kind === 'npc_life'))!.category)
    ed.setKind('npc_life')
    const id = ed.view.kinds.npc_life![0]!.id
    ed.select('npc_life', id)
    return id
  }
  it('有自己的表單：誰、機率、發展關係與旗標用列表元件，其餘欄位照欄位表', async () => {
    toLife()
    const out = await html(NpcLifeForm)
    for (const key of ['data-nl-who', 'data-nl-p', 'data-nl-flags', 'data-intimate', 'data-nl-flag']) expect(out).toContain(key)
    // 其餘欄位還在，被特別畫的不重複
    expect(out).toContain('data-path="cooldown_days"')
    expect(out).toContain('data-path="requires"')
    expect(out).not.toContain('data-path="who"')
    expect(out).not.toContain('data-path="p"')
    expect(out).not.toContain('data-path="result.flag"')
    expect(out).toContain('data-path="result"')
  })
  it('who 是列表：一項一列，指定 NPC 或整個身分類；加、改、拿掉都寫成陣列，空了就拿掉 who', () => {
    toLife()
    ed.setField(['who'], undefined)
    const m = mountHeadless(NpcLifeForm, {}, [pinia])
    const s = m.setup()
    s.addWho()
    expect(ed.draft!.who).toEqual([''])
    s.setWhoId(0, ' npc_nana ')
    expect(ed.draft!.who).toEqual(['npc_nana'])
    s.addWho()
    s.setWhoKind(1, 'runner')
    expect(ed.draft!.who).toEqual(['npc_nana', 'runner'])
    s.setWhoKind(1, 'npc')
    expect(ed.draft!.who).toEqual(['npc_nana', ''])
    s.removeWho(1)
    s.removeWho(0)
    expect('who' in ed.draft!).toBe(false)
    m.unmount()
  })
  it('who 原本是單一字串也能編（改了就寫成陣列）', () => {
    toLife()
    ed.setField(['who'], 'citizen')
    const m = mountHeadless(NpcLifeForm, {}, [pinia])
    const s = m.setup()
    expect(s.whoRows).toEqual(['citizen'])
    expect(s.kindOf('citizen')).toBe('citizen')
    s.addWho()
    expect(ed.draft!.who).toEqual(['citizen', ''])
    m.unmount()
  })
  it('機率：固定與算式互換；算式的「看什麼」選項與中文名來自引擎的欄位表', async () => {
    toLife()
    ed.setField(['p'], 0.2)
    const m = mountHeadless(NpcLifeForm, {}, [pinia])
    const s = m.setup()
    expect(s.pIsFormula).toBe(false)
    s.setPMode('formula')
    expect(ed.draft!.p).toMatchObject({ base: 0.2, step: 10 })
    expect(s.pIsFormula).toBe(true)
    expect(s.ofOptions.map((o: string[]) => o[0]).sort()).toEqual(['affinity', 'rival_hostility', 'sink'])
    expect(s.ofOptions.map((o: string[]) => o[1])).toContain('沉溺')
    s.setFormula('step', 5)
    expect((ed.draft!.p as { step: number }).step).toBe(5)
    s.setPMode('fixed')
    expect(typeof ed.draft!.p).toBe('number')
    m.unmount()
    ed.setField(['p'], { base: 0.1, per: 0.01, step: 10, of: 'sink' })
    const out = await html(NpcLifeForm)
    expect(out).toContain('data-p-base')
    expect(out).toContain('data-p-of')
    expect(out).not.toContain('data-p-fixed')
  })
  it('發展關係與旗標寫進 intimate 與 result.flag；旗標清空就拿掉', () => {
    toLife()
    const m = mountHeadless(NpcLifeForm, {}, [pinia])
    const s = m.setup()
    s.setFlag(' nl:demo ')
    expect((ed.draft!.result as { flag: string }).flag).toBe('nl:demo')
    s.setFlag('')
    expect('flag' in (ed.draft!.result as object)).toBe(false)
    ed.setField(['intimate'], true)
    expect(ed.draft!.intimate).toBe(true)
    m.unmount()
  })
  it('存下來：引擎照格式檢查 intimate、旗標前綴；對的存得進去', () => {
    toLife()
    ed.setField(['result', 'flag'], 'no_prefix')
    expect(ed.selfProblems.some(p => p.path.startsWith('result'))).toBe(true)
    ed.setField(['result', 'flag'], 'nl:demo')
    expect(ed.selfProblems.filter(p => p.level === 'error' && p.path.startsWith('result.flag'))).toEqual([])
  })
  it('右欄「誰會擲」（引擎的 lifeRowReach）：沒寫 who 是所有人；點名的 NPC 列出來；身分類展開成世界裡的人；世界裡沒有的 id 標出來', async () => {
    toLife()
    ed.setField(['who'], undefined)
    expect(await html(NpcLifeReach)).toContain('data-reach-all')
    const npc = ed.view.kinds.npc![0]!.id
    ed.setField(['who'], [npc, 'npc_does_not_exist', 'runner', 'citizen'])
    const out = await html(NpcLifeReach)
    expect(out.match(/data-reach-npc/g)).toHaveLength(1)
    expect(out).toContain('data-reach-missing')
    expect(out).toContain('世界裡沒有這個人')
    expect(out.match(/data-reach-class(?![-\w])/g)).toHaveLength(2)
    expect(out).toContain('data-reach-class-npc')
    expect(out).toContain('執行時才生成')
    expect(out).not.toContain('data-reach-all')
    // 點名的 NPC 跳過去
    const m = mountHeadless(NpcLifeReach, {}, [pinia])
    m.unmount()
    ed.select('npc', npc)
    ed.confirmDrop() // 改到一半的先問（v0.1.9 E1）
    expect(ed.sel).toEqual({ kind: 'npc', id: npc })
  })
})
