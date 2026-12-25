// fix-v016 S5（媒體與住處）的畫面：公演門票的預估與結果、家具的字放不放得下、對話紀錄的字、區域狀態關門的那一格寫原因。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import type { ChannelView } from '@engine/src/features/channel'
import { useEngine } from '../../src/stores/engine'
import { useEpisodeDraft } from '../../src/lib/useEpisodeDraft'
import { cellInfo } from '../../src/lib/worldView'
import { facilityIcon } from '../../src/lib/facilityIcon'
import PreviewPanel from '../../src/components/channel/PreviewPanel.vue'
import GridMap from '../../src/components/GridMap.vue'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'
import { DRAFT } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const PACK = {
  id: 'fix_v016_s5',
  content: {
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }],
    special_map: [{ id: 'm_s5', kind: 'street', size: [6, 5], sheets: [{ id: 'street', name: '街', size: [6, 5], layout: ['######', '#F...#', 'E.12.E', '#....#', '######'],
      cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '小場子' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [3, 2], cover: 'dense' }] }] }],
    district: [{ id: 'd_s5', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_s5'], factions: ['f_a'] }],
    block: [{ id: 'b_s5', district: 'd_s5', name: '測試街', kind: 'block', map: 'm_s5', exits: {}, facilities: { F1: { type: 'livehouse', name: '小場子' } } }],
  },
} as unknown as ContentPack

async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
type Open = Extract<ChannelView, { open: true }>

beforeEach(() => setActivePinia(createPinia()))

describe('公演的門票', () => {
  it('開演前四種評價各列一筆，開完的結果也列一筆；別的節目不出現門票', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const pc = e.state.pc as string
    expect(e.commit({ summary: '偶像', changes: [
      { op: 'cred', delta: 6000 }, { op: 'cash', delta: 2000 },
      { op: 'actor.ext', id: pc, key: 'paths', value: [{ path: 'idol', slot: 'main', tier: 1 }] },
      { op: 'location', to: { district: 'd_s5', block: 'b_s5', facility: 'F1' } },
    ] as never })).toBeNull()
    expect((await e.channel.open('夜班之後')).status).toBe('applied')
    expect((await e.channel.fund({ purse: 'cred', amount: 3000 })).status).toBe('applied')
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(await render(pinia, PreviewPanel, { view: e.channel.view() as Open, draft: d })).not.toContain('data-tickets')
    d.pickShow('concert')
    const h = await render(pinia, PreviewPanel, { view: e.channel.view() as Open, draft: d })
    // live house 300、人氣 0：原價 × 評價 × 0.5
    for (const [g, n] of [['flop', '0'], ['ok', '75'], ['good', '150'], ['hit', '225']] as const) expect(h).toMatch(new RegExp(`data-tickets="${g}"[^>]*>門票 C?\\$?${n}<`))
    await d.air()
    const r = await render(pinia, PreviewPanel, { view: e.channel.view() as Open, draft: d })
    expect(r).toContain('data-result-tickets')
    // 0119：正文那一句寫的是這一間的名字，不是大小的代號
    expect(e.channel.lastEpisode()!.timeline[0]!.text).toContain('站在小場子的舞台上現場演出')
  })
})

describe('家具的字放不放得下（L9 ⑭）', () => {
  it('佔一格的只畫圖示、名字留在說明；一格寬的縮圖示留名字；兩格以上照舊', async () => {
    const o = (id: string, w: number, h: number, icon?: string) => ({ id, x: 0, y: 0, w, h, label: `家具${id}`, ...(icon ? { icon } : {}) })
    const html = await render(createPinia(), GridMap, { w: 6, h: 6, cell: () => ({ kind: 'floor' }), label: '測', pad: false, objects: [o('a', 1, 1, 'ic-x'), o('b', 1, 2, 'ic-x'), o('c', 2, 2, 'ic-x'), o('d', 1, 1)] })
    const btn = (id: string) => html.match(new RegExp(`<button[^>]*aria-label="家具${id}"[\\s\\S]*?</button>`))![0]
    expect(btn('a')).toMatch(/class="[^"]*\bone\b/)
    expect(btn('a')).not.toContain('class="ol"')
    expect(btn('a')).toContain('title="家具a"')
    expect(btn('b')).toMatch(/class="[^"]*\bslim\b/)
    expect(btn('b')).toContain('>家具b<')
    expect(btn('c')).not.toMatch(/class="[^"]*\b(one|slim)\b/)
    expect(btn('c')).toContain('>家具c<')
    // 沒有圖示的一格家具還是要寫名字，不能整格空白
    expect(btn('d')).toContain('>家具d<')
  })
})

describe('對話與地圖的字', () => {
  it('還沒和他說過話：寫「還沒有對話紀錄。」；親密度的數字和階段名不黏在一起', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7 })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const html = await render(pinia, TalkDialog, { entryId: 1, npcId: 'npc_xiaomai' })
    expect(html).toContain('還沒有對話紀錄。')
    expect(html.match(/data-affinity[^>]*>([\s\S]*?)<\/b>/)![1]!.replace(/<[^>]+>/g, '')).toMatch(/^\s*-?\d+ \S/)
  })
  it('開著的店被區域狀態關了門：那一格畫淡並寫原因', () => {
    const fac = (marker: string, x: number, room: boolean, reason: string | null) => ({ marker, name: `店${marker}`, at: [x, 0], room, open: true, reason })
    const grid = { cells: [['facility', 'facility', 'facility']] } as never
    const world = { facilities: [fac('A', 0, true, '幫派火拼中，今天沒開門。'), fac('B', 1, false, '幫派火拼中，今天沒開門。'), fac('C', 2, true, null)], facility: null, exits: [], room: null } as never
    const cell = (x: number) => cellInfo(x, 0, grid, world) as { title?: string; dim?: boolean }
    expect(cell(0)).toMatchObject({ dim: true, title: expect.stringContaining('幫派火拼中') })
    expect(cell(1).title).toContain('幫派火拼中')
    expect(cell(2).dim).toBeUndefined()
    expect(cell(2).title).toBe('店C')
  })
  it('地下室與 live house 用劇場的圖標', () => {
    expect([facilityIcon('basement'), facilityIcon('livehouse')]).toEqual(['ic-fac_theater', 'ic-fac_theater'])
  })
})
