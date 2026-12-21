// 0lj-E 區域地圖的任務標籤與右欄「店與設施」緊湊列表：
// 任務在哪一塊街區是引擎的資料（任務標記、任務日誌、委託）；lib/regionQuests 只對到街區；RegionMap 畫標記、RegionQuestTip 是移上去的說明卡，BlockPanel 右欄也列。
// 引擎用真的（測試自帶的小任務線 cy2d-quest-lane：樓長的鑰匙）；畫面用 Vue 伺服器端渲染轉成 HTML 檢查。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import RegionMap from '../../src/components/RegionMap.vue'
import RegionQuestTip from '../../src/components/RegionQuestTip.vue'
import BlockPanel from '../../src/components/BlockPanel.vue'
import { questsByBlock, TIP_MAX, moreText, type BlockQuests } from '../../src/lib/regionQuests'
import { tidyTitle } from '../../src/lib/displayName'
import { cityMapView } from '../../src/lib/worldView'
import { LANE_BLOCK, MARK_GROCER, MARK_OFFICE, Q_KEYS, lanePack } from '../helpers/cy2d-quest-lane'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const text = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')

function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [lanePack()] })).toEqual([])
  return { e, pinia }
}
const gather = (e: ReturnType<typeof useEngine>) => questsByBlock({
  markers: e.quest.markerSet().block, hereBlock: e.world.view().block?.id ?? null, groups: e.quest.log(),
  jobs: e.fixer.jobs().filter(j => j.status === 'active'), tidy: tidyTitle,
})
async function render(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown>) {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return renderToString(app)
}
beforeEach(() => setActivePinia(createPinia()))

describe('0lj-E lib/regionQuests（純函式）', () => {
  const G = (quests: unknown[]) => [{ line: 'main', name: '主線', quests }] as never
  const q = (id: string, title: string, open: unknown[], extra: Record<string, unknown> = {}) => ({ id, title, status: 'active', open, ...extra })
  it('日誌開著的任務點依 where 對到街區；橋、要地、任務區域、住處照對照；npc、district、沒寫的不標', () => {
    const r = questsByBlock({
      markers: [], hereBlock: null,
      groups: G([
        q('q1', '甲線', [{ node: 'a', title: '去甲街', where: { kind: 'block', id: 'b1', name: '甲街' } }, { node: 'b', title: '過橋', where: { kind: 'bridge', id: 'b2', name: '橋' } }]),
        q('q2', '地點線', [{ node: 'a', title: '進去', where: { kind: 'site', id: 's1', name: '要地' } }, { node: 'b', title: '找人', where: { kind: 'npc', id: 'n', name: '人' } }, { node: 'c', title: '整區', where: { kind: 'district', id: 'd', name: '區' } }, { node: 'd', title: '沒寫', where: null }]),
        q('q3', '回家線', [{ node: 'a', title: '回家', where: { kind: 'home', id: 'main', name: '住處' } }]),
      ]),
      jobs: [], placeBlock: (_k, id) => (id === 's1' ? 'b3' : null), homeBlock: 'b4',
    })
    expect(Object.keys(r).sort()).toEqual(['b1', 'b2', 'b3', 'b4'])
    expect(r.b1!.items[0]!.text).toBe('甲線：去甲街')
    expect(r.b3!.items.map(i => i.text)).toEqual(['地點線：進去'])
  })
  it('委託標在它的街區；期限緊標紅；有可開始的是三角；沒開著的任務點時「下一步」也列、帶還缺什麼；已完成的不列；同一件不重複', () => {
    const r = questsByBlock({
      markers: [{ quest: 'q1', node: 'a', role: 'report', where: { kind: 'block', id: 'b1', name: '甲街' }, status: 'active', priority: 'quest', title: '甲線：去甲街' }, { quest: 'q9', role: 'start', where: { kind: 'block', id: 'b1', name: '甲街' }, status: 'available', priority: 'quest', title: '新任務' }], hereBlock: 'b1',
      groups: G([
        q('q1', '甲線', [{ node: 'a', title: '去甲街', where: { kind: 'block', id: 'b1', name: '甲街' }, deadline: { urgent: true } }]),
        q('q2', '等待線', [], { next: [{ node: 'n', title: '等夜晚', why: '要等到晚上', where: { kind: 'block', id: 'b2', name: '乙街' } }] }),
        { ...q('q3', '完成線', [{ node: 'a', title: 'x', where: { kind: 'block', id: 'b5', name: '丙' } }]), status: 'done' },
      ]),
      jobs: [{ id: 'j1', title: '送貨', commission: { block: 'b2' } }, { id: 'j2', title: '只有區', commission: { district: 'd' } }],
    })
    expect(r.b1).toMatchObject({ count: 2, icon: 'start', urgent: false })
    expect(r.b1!.items.map(i => i.role)).toEqual(['start', 'report'])
    expect(r.b2!.items.map(i => i.text)).toEqual(['等待線：等夜晚', '委託：送貨'])
    expect(r.b2!.items[0]!.waiting).toBe('要等到晚上')
    expect(r.b5).toBeUndefined()
    expect(Object.keys(r)).toEqual(expect.not.arrayContaining(['d']))
  })
  it('說明卡最多 TIP_MAX 條，多的寫「還有 N 件」', () => {
    const items = Array.from({ length: TIP_MAX + 3 }, (_, i) => ({ key: `k${i}`, role: 'report' as const, urgent: false, text: `任務${i}` }))
    const b: BlockQuests = { count: items.length, urgent: false, icon: 'report', items }
    expect(moreText(b)).toBe('還有 3 件')
    expect(moreText({ ...b, count: TIP_MAX })).toBeNull()
  })
})

describe('0lj-E 真引擎：有任務的街區有標記，說明卡列出任務名（不變式 4359）', () => {
  it('站在樓長室：這一塊有「開頭」任務，節點旁有三角標記，說明卡有任務名', async () => {
    const { e, pinia } = start()
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    const bq = gather(e)
    expect(bq[LANE_BLOCK]).toMatchObject({ icon: 'start' })
    expect(bq[LANE_BLOCK]!.items.some(i => i.text.includes('樓長的鑰匙'))).toBe(true)
    const view = e.world.region!()!
    const html = await render(pinia, RegionMap, { view, quests: bq })
    const mark = html.slice(html.indexOf('data-quest-mark'))
    expect(html).toContain('data-quest-legend')
    expect(mark).toContain('data-icon="start"')
    expect(html).toContain(`aria-label="${view.nodes.find(n => n.id === LANE_BLOCK)!.name}有 ${bq[LANE_BLOCK]!.count} 件任務"`)
    // 沒有任務的街區沒有標記
    expect(await render(pinia, RegionMap, { view, quests: {} })).not.toContain('data-quest-mark')
    const tip = text(await render(pinia, RegionQuestTip, { name: '樓下的巷子', data: bq[LANE_BLOCK], left: 100, top: 100, pinned: false }))
    expect(tip).toContain('樓下的巷子的任務')
    expect(tip).toContain('樓長的鑰匙')
  })
  it('接了任務、走去別處：日誌裡開著的任務點還是標在它的街區（不用站在那裡）', async () => {
    const { e } = start()
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
    expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
    expect((await e.world.arrive(LANE_BLOCK, MARK_GROCER)).status).toBe('applied')
    const bq = gather(e)
    expect(bq[LANE_BLOCK]!.count).toBeGreaterThan(0)
    expect(bq[LANE_BLOCK]!.items.every(i => i.key.startsWith(Q_KEYS) || i.key.includes('/'))).toBe(true)
  })
})

describe('0lj-E 右欄：任務與店與設施（不變式 4360）', () => {
  const places = Array.from({ length: 8 }, (_, i) => ({ marker: `P${i}`, name: `店${i}`, type: 'clinic', typeName: '診所', hours: i === 0 ? '全天' : '19:00～隔天 3:00', open: i !== 1 }))
  it('任務標籤同一份資料也在右欄；店與設施一行一間，只先列前 4 間，其餘收在 details，資訊不刪', async () => {
    const { e, pinia } = start()
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    const districts = cityMapView(e.world.graph(), (k, id) => e.world.entry<Record<string, unknown>>(k, id), e.world.cityStates())
    const d = districts.find(x => x.blocks.some(b => b.id === LANE_BLOCK))!
    const quests = gather(e)[LANE_BLOCK]!
    const orig = e.world.blockPlaces
    e.world.blockPlaces = () => places
    try {
      const html = await render(pinia, BlockPanel, { districts, target: { district: d.id, block: LANE_BLOCK }, quests, extra: null })
      expect(html).toContain('data-block-quests')
      expect(text(html)).toContain('樓長的鑰匙')
      expect(text(html)).toContain('店與設施（8 間）')
      expect((html.match(/data-place[ >]/g) ?? []).length).toBe(8)
      const head = html.slice(html.indexOf('data-block-places'), html.indexOf('data-places-more'))
      expect((head.match(/data-place[ >]/g) ?? []).length).toBe(4)
      expect(html).toContain('<details')
      expect(text(html)).toContain('還有 4 間（全部 8 間）')
      expect(text(html)).toContain('店7')
      expect(text(html)).toContain('診所')
      expect(text(html)).toContain('・休息')
    } finally { e.world.blockPlaces = orig }
  })
})
