// 0li-B 城市頁的全城圖：給定引擎狀態，標出現在的區、住處、進行中任務與委託的目標、已知線索；地下層沒有位置時放側欄；點區切到區域頁。
// 資料全是引擎現有的（worldView、residence 內容、questLog、fixer.jobs、leadLog）；lib/cityOverview 只做街區 → 區的對照。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import CityOverview from '../../src/components/CityOverview.vue'
import CityDialog from '../../src/dialogs/CityDialog.vue'
import dialogSrc from '../../src/dialogs/CityDialog.vue?raw'
import { overviewDistricts, type OverviewInput } from '../../src/lib/cityOverview'

const graph = {
  districts: [
    { id: 'd_a', name: '甲區', grade: 1, blocks: ['b_a', 'b_x'] },
    { id: 'd_b', name: '乙區', grade: 1, blocks: ['b_b'] },
    { id: 'd_u', name: '地下層', grade: 1, blocks: ['b_u'] },
  ],
  blocks: [
    { id: 'b_a', name: '甲街', district: 'd_a', kind: 'block' as const },
    { id: 'b_x', name: '甲橋', district: 'd_a', kind: 'bridge' as const },
    { id: 'b_b', name: '乙街', district: 'd_b', kind: 'block' as const },
    { id: 'b_u', name: '地下街', district: 'd_u', kind: 'block' as const },
  ],
}
const POS: Record<string, { x: number | null; y: number | null }> = { d_a: { x: 400, y: 300 }, d_b: { x: 900, y: 700 }, d_u: { x: null, y: null } }
const base = (over: Partial<OverviewInput> = {}): OverviewInput => ({ graph, position: (d) => POS[d]!, hereDistrict: 'd_a', homeDistrict: 'd_b', quests: [], leads: [], ...over })
const kinds = (v: ReturnType<typeof overviewDistricts>, id: string) => v.find(d => d.id === id)!.marks.map(m => m.kind)

describe('0li-B lib/cityOverview：把引擎的資料對到區', () => {
  it('你在哪一區、住處在哪一區各標一個；沒有住處不標', () => {
    const v = overviewDistricts(base())
    expect(kinds(v, 'd_a')).toEqual(['here'])
    expect(kinds(v, 'd_b')).toEqual(['home'])
    expect(kinds(v, 'd_u')).toEqual([])
    expect(kinds(overviewDistricts(base({ homeDistrict: null })), 'd_b')).toEqual([])
    expect(kinds(overviewDistricts(base({ hereDistrict: 'd_b' })), 'd_b')).toEqual(['here', 'home'])
  })
  it('任務：開著的任務點寫在街區、橋、區、回家、地點的，標在那一區；沒寫位置（npc、net、null）的不標、不推算', () => {
    const q = (title: string, where: { kind: string; id: string } | null) => ({ title, open: [{ where }] })
    const v = overviewDistricts(base({
      quests: [q('甲線', { kind: 'block', id: 'b_a' }), q('橋線', { kind: 'bridge', id: 'b_x' }), q('區線', { kind: 'district', id: 'd_u' }), q('回家線', { kind: 'home', id: 'main' }), q('跟人', { kind: 'npc', id: 'n' }), q('沒寫', null), q('地點線', { kind: 'site', id: 's1' })],
      placeDistrict: (_k, id) => (id === 's1' ? 'd_u' : null),
    }))
    expect(v.find(d => d.id === 'd_a')!.marks.find(m => m.kind === 'quest')!.names).toEqual(['甲線', '橋線'])
    expect(v.find(d => d.id === 'd_u')!.marks.find(m => m.kind === 'quest')!.names).toEqual(['區線', '地點線'])
    expect(v.find(d => d.id === 'd_b')!.marks.find(m => m.kind === 'quest')!.names).toEqual(['回家線'])
  })
  it('不變式 4413：沒有開著的任務點時標「下一步」；有開著的就只標開著的', () => {
    const next = [{ where: { kind: 'block', id: 'b_u' } }]
    const v = overviewDistricts(base({ quests: [{ title: '下一步線', open: [], next }, { title: '進行線', open: [{ where: { kind: 'block', id: 'b_a' } }], next }] }))
    expect(v.find(d => d.id === 'd_u')!.marks).toMatchObject([{ kind: 'quest', names: ['下一步線'] }])
    expect(v.find(d => d.id === 'd_a')!.marks.find(m => m.kind === 'quest')!.names).toEqual(['進行線'])
  })
  it('委託不標（不變式 4404）；線索標它的 district，沒寫區的不標', () => {
    const v = overviewDistricts(base({
      leads: [{ hint: '有人在找貨', district: 'd_b' }, { hint: '傳聞', district: null }],
    }))
    expect(v.find(d => d.id === 'd_b')!.marks.map(m => [m.kind, m.names])).toEqual([['home', []], ['lead', ['有人在找貨']]])
    expect(v.some(d => d.marks.some(m => m.kind === 'quest'))).toBe(false)
  })
})

const html = (props: Record<string, unknown>) => renderToString(createSSRApp(CityOverview, props))
describe('0li-B CityOverview 畫面', () => {
  it('有位置的區在地圖上、沒位置的（地下層）在虛線側欄；標記有形狀加文字', async () => {
    const v = overviewDistricts(base({ quests: [{ title: '甲線', open: [{ where: { kind: 'block', id: 'b_a' } }] }], leads: [{ hint: '傳聞甲', district: 'd_a' }] }))
    const out = await html({ districts: v })
    expect(out).toContain('city-map.svg')
    expect((out.match(/data-ov-district/g) ?? []).length).toBe(3)
    const side = out.slice(out.indexOf('data-ov-side'), out.indexOf('data-ov-list'))
    expect(side).toContain('地下層')
    expect(side).not.toContain('甲區')
    const map = out.slice(0, out.indexOf('data-ov-side'))
    expect(map).toContain('left:25%')
    for (const t of ['你在這', '住處', '任務', '線索']) expect(out).toContain(t)
    for (const g of ['◆', '⌂', '▲', '●']) expect(out).toContain(g)
    expect(out).toContain('甲線')
    expect(out).toContain('傳聞甲')
  })
})

// ---- 真引擎：站在甲區、住處在乙區 ----
const E = [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }]
const mapOf = (id: string) => ({ id, kind: 'street', size: [14, 5], sheets: [{ id: 'street', name: '街', size: [14, 5], layout: ['##############', '#............#', 'E.1........2.E', '#............#', '##############'], cells: [...E], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }] }] })
const PACK: ContentPack = {
  id: 'overview_test',
  content: {
    special_map: [mapOf('m_a'), mapOf('m_b')],
    district: [
      { id: 'd_a', name: '甲區', grade: 1, price_mult: 1, blocks: ['b_a'], map_x: 400, map_y: 300 },
      { id: 'd_b', name: '乙區', grade: 1, price_mult: 1, blocks: ['b_b'], map_x: 900, map_y: 700 },
    ],
    block: [
      { id: 'b_a', district: 'd_a', name: '甲街', kind: 'block', map: 'm_a', exits: { E2: { to: 'b_b', arrive: 'E1' } }, facilities: {} },
      { id: 'b_b', district: 'd_b', name: '乙街', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_a', arrive: 'E2' } }, facilities: {} },
    ],
    residence: [{ id: 'rs_hive_tower4', name: '乙區的單位', district: 'd_b', block: 'b_b', level: 1, rent: 100, start: true }],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
beforeEach(() => setActivePinia(createPinia()))
describe('0li-B 城市頁（真引擎）（不變式 4350）', () => {
  it('站在甲區、住處在乙區：城市頁的全城圖標出你在甲區、住處在乙區；點乙區切到區域頁', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 11, testContent: [PACK] })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    expect((await e.world.arrive('b_a', 'E1')).status).toBe('applied')
    const app = createSSRApp(CityDialog, { entryId: 1, tab: 'city' })
    app.use(pinia)
    const out = await renderToString(app)
    expect(out).toContain('data-city-overview')
    const rowOf = (id: string) => { const i = out.indexOf(`data-ov-row data-id="${id}"`); return i < 0 ? '' : out.slice(i, out.indexOf('</li>', i)) }
    expect(rowOf('d_a')).toContain('你在這')
    expect(rowOf('d_b')).toContain('住處')
    expect(rowOf('d_b')).not.toContain('你在這')
    expect(out).toContain('data-tab-city')
    expect(dialogSrc).toMatch(/@district="openDistrict"/)
    expect(dialogSrc).toMatch(/function openDistrict[^}]*tab\.value = 'region'[^}]*switchDistrict/)
  })
})
