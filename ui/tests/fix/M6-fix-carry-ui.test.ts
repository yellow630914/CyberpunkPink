// M6-fix-carry-ui：引擎已經給的欄位接上、介面裡的規則判斷換掉、LiveGoals 夾回、媒體與結算的新欄位。
// 引擎用真的（AI 關著），內容是測試自帶的最小假資料；沒有 DOM，畫面用 renderToString、原始碼用 ?raw 掃。
import { useUi } from '../../src/stores/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { layoutProblems, readHome, roomsView } from '@engine/src/features/home'
import { OPINION_SLOTS } from '@engine/src/features/opinion'
import { useEngine } from '../../src/stores/engine'
import HomeScreen from '../../src/screens/MainScreen.vue'
import { clampWindow, LIVE_WIN_MIN } from '../../src/lib/liveWindow'
import { opinionRewardText } from '../../src/lib/commissionView'
import { slotName } from '../../src/lib/opinionView'
import homeLibSrc from '../../src/lib/home.ts?raw'
import homeBoardSrc from '../../src/lib/useHomeBoard.ts?raw'
import homeMapSrc from '../../src/components/home/HomeMapPane.vue?raw'
import homeSideSrc from '../../src/components/home/HomeSidePane.vue?raw'
const homeScreenSrc = homeBoardSrc + homeMapSrc + homeSideSrc
import peopleSrc from '../../src/components/home/PeoplePanel.vue?raw'
import basesSrc from '../../src/components/home/BasesPanel.vue?raw'
import prepSrc from '../../src/components/opinion/PrepPanel.vue?raw'
import lensSrc from '../../src/components/media/LensPanel.vue?raw'
import goalsSrc from '../../src/components/live/LiveGoals.vue?raw'
import budgetSrc from '../../src/components/channel/BudgetPanel.vue?raw'
import commissionSrc from '../../src/screens/CommissionScreen.vue?raw'
import avatarSrc from '../../src/components/scene/AvatarEditor.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>

const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########']
const L2 = [...L1, '#...........#', '#...........#', '#############']
const Z1 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const Z2 = [...Z1, '#ccccccccccc#', '#ccccccccccc#', '#############']
const R1 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 } }
const R2 = { ...R1, c: { name: '車庫間', slots: 6, garage: true } }
const homeMap = (id: string, layout: string[], zones: string[], rooms: Rec): Rec => ({
  id, kind: 'home', size: [layout[0]!.length, layout.length], rooms,
  sheets: [{ id: 'main', name: id, size: [layout[0]!.length, layout.length], layout, zones, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const STREET: Rec = {
  id: 'm_street', kind: 'block', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '四號塔的單位' }, { id: 'F2', at: [3, 1], mark: 'F', name: '另一間公寓' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', price: 100, ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })
const ITEMS: Rec[] = [
  furn('bed1', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2], style: 'work' }),
  furn('desk', '直播桌', { function: 'stream', size: [2, 1] }),
  furn('bench', '工作台', { function: 'workbench', size: [2, 1] }),
  furn('plant', '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
  furn('box', '置物箱', { function: 'storage', storage: 2, size: [1, 1] }),
  furn('safe', '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
  furn('pod', '接入艙', { function: 'netpod', comfort: 1, size: [1, 2] }),
  item('ore', '礦料'), item('wire', '電線'), item('chip', '晶片'), item('gel', '凝膠'),
]
const PACK: ContentPack = {
  id: 'home_ui_test',
  content: {
    special_map: [structuredClone(STREET), homeMap('home_l1', L1, Z1, R1), homeMap('home_l2', L2, Z2, R2)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t'] }],
    block: [{ id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '另一間公寓' } } }],
    residence: [
      { id: 'r_two', name: '四號塔的單位', district: 'd_t', block: 'b_t', facility: 'F1', level: 1, max_level: 2, rent: 100, conceal: 1, layouts: { 1: 'home_l1', 2: 'home_l2' } },
      { id: 'r_safe', name: '另一間公寓', district: 'd_t', block: 'b_t', facility: 'F2', level: 1, rent: 80, layouts: { 1: 'home_l1' } },
    ],
    item: structuredClone(ITEMS),
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

type Eng = ReturnType<typeof useEngine>
/** 開一局：租下 r_two（家、一級）、站在它的設施上；opts.level 2 時升到二級（寫進狀態，不走施工）、opts.inside 進門 */
async function setup(o: { cred?: number; inside?: boolean; level2?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cred', delta: (o.cred ?? 50000) - e.money.cred }, { op: 'cash', delta: 3000 - e.money.cash }])
  expect((await e.home.rent('r_two')).status).toBe('applied')
  if (o.level2) {
    const h = structuredClone(readHome(e.state))
    h.bases.r_two!.level = 2
    expect(e.commit({ summary: '升到二級', changes: [{ op: 'ext', key: 'home', value: h }] as never })).toBeNull()
  }
  expect((await e.world.arrive('b_t', 'F1')).status).toBe('applied')
  if (o.inside) expect((await e.home.enter()).status).toBe('applied')
  return { pinia, e }
}
function oracle(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/home', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = router()
  await r.push('/home')
  await r.isReady()
  useUi(pinia).homeOpen = true
  const app = createSSRApp(HomeScreen)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')

beforeEach(() => setActivePinia(createPinia()))

describe('家園讀引擎的欄位', () => {
  it('房間外框來自 roomsView 的 rects（人的格子是引擎給的 gridView().people，不再讀 tiles）；畫面畫出每間房的外框', async () => {
    const { pinia, e } = await setup({ inside: true })
    const rooms = e.home.rooms()
    expect(rooms.length).toBeGreaterThan(0)
    for (const r of rooms) { expect(r.tiles.length).toBe(r.cells); expect(r.rects.length).toBeGreaterThan(0) }
    const g = oracle(e)
    expect(rooms).toEqual(roomsView(g.k, g.state))
    const html = clean(await render(pinia))
    expect((html.match(/data-area-box/g) ?? []).length).toBe(rooms.filter((r) => r.rects.some((x) => x.sheet === 'main')).length)
    expect(homeScreenSrc).toContain('r.rects')
    // M6-people-ui：人站哪一格是引擎給的（gridView().people），畫面不再用房間的 tiles 自己挑格子
    expect(homeScreenSrc).not.toContain('.tiles')
  })

  it('住戶與家務列：job_id、mode 是引擎的欄位（辭人用 job_id）；租屋清單帶 facility', async () => {
    const { e } = await setup({ inside: true })
    const pv = e.home.people()!
    expect(Array.isArray(pv.people)).toBe(true)
    expect(peopleSrc).toContain('job_id')
    expect(peopleSrc).toContain('p.mode')
    const l = e.home.listings().find((x) => x.id === 'r_safe')!
    expect(l.facility).toBe('F2')
    expect(basesSrc).toContain('l.facility')
  })

  it('每間房從大門走得到：版面檢查是引擎的 layoutProblems（畫面與 lib 不自己走）', async () => {
    const { e } = await setup()
    const g = oracle(e)
    for (const r of g.k.content.list<never>('residence')) expect(layoutProblems(g.k, r)).toEqual([])
    expect(homeScreenSrc).not.toContain('floorOf')
  })

  it('lib/home.ts 沒有那六種判斷的關鍵字（堵死句、家具位、路徑相對檢查、倉庫加成、後場、擁擠）', () => {
    for (const w of ['堵死', '家具位', 'slots', 'rooms.store', 'store', '倉庫', 'warehouse', 'crowd', '擁擠', '從大門', 'reachable', 'blockedBy', 'comfort']) expect(homeLibSrc, w).not.toContain(w)
    // 房間的格子不在 lib 算：沒有 roomCells／roomCorner
    expect(homeLibSrc).not.toContain('roomCells')
    expect(homeLibSrc).not.toContain('roomCorner')
  })
})

describe('輿論戰：編輯台坐滿的句子是引擎的', () => {
  it('seatsBlock：超過座位數回引擎的句子，畫面不拼句子', async () => {
    const { e } = await setup()
    const ids = ['a', 'b', 'c']
    const why = e.opinion.seatsBlock(ids)
    expect(why).toMatch(/^編輯台最多坐 \d+ 個人。$/)
    expect(prepSrc).not.toContain('編輯台最多坐 ${')
    expect(prepSrc).toContain('seatsBlock')
    expect(e.opinion.seatsBlock([])).toBeNull()
  })
  it('時段名用 OPINION_SLOTS', () => {
    expect(slotName(1)).toBe(OPINION_SLOTS[0])
    expect(slotName(OPINION_SLOTS.length)).toBe(OPINION_SLOTS[OPINION_SLOTS.length - 1])
  })
})

describe('媒體、化身、結算、頻道預算', () => {
  it('在場的鏡頭：「收回」「拆掉」讀 CamRow.retrieve，不再有「換到這裡」', () => {
    expect(lensSrc).not.toContain('換到這裡')
    expect(lensSrc).toContain('c.retrieve')
    expect(lensSrc).toContain('retrieveCamera')
  })
  it('化身畫面的說明改成 SKIN 店', () => {
    expect(avatarSrc).toContain('SKIN 店')
  })
  it('結算框顯示 opinion_reward；頻道預算的超領說明讀 channel_rule.overdraw', () => {
    expect(commissionSrc).toContain('opinion_reward')
    expect(opinionRewardText({ subs: 120, credibility: 4, grade: 'major' })).toBe('大勝：訂閱 +120、公信力 +4')
    expect(budgetSrc).toContain('rules.overdraw.per')
    expect(budgetSrc).not.toContain('rules.over_step')
  })
})

describe('LiveGoals 視窗夾回', () => {
  const view = { w: 1000, h: 700 }
  it('拖出畫面：夾回畫面內', () => {
    expect(clampWindow({ x: 900, y: 650, w: 300, h: 200 }, view)).toEqual({ x: 700, y: 500, w: 300, h: 200 })
    expect(clampWindow({ x: -80, y: -20, w: 300, h: 200 }, view)).toEqual({ x: 0, y: 0, w: 300, h: 200 })
  })
  it('拉到比最小尺寸還小：夾回最小尺寸', () => {
    const r = clampWindow({ x: 10, y: 10, w: 40, h: 20 }, view)
    expect(r.w).toBe(LIVE_WIN_MIN.w)
    expect(r.h).toBe(LIVE_WIN_MIN.h)
  })
  it('拉得比畫面還大：夾成畫面大小；在範圍內不動', () => {
    expect(clampWindow({ x: 0, y: 0, w: 5000, h: 5000 }, view)).toEqual({ x: 0, y: 0, w: 1000, h: 700 })
    expect(clampWindow({ x: 20, y: 30, w: 300, h: 200 }, view)).toEqual({ x: 20, y: 30, w: 300, h: 200 })
  })
  it('小窗放手時呼叫夾回', () => {
    expect(goalsSrc).toContain('clampWindow')
    expect(goalsSrc).toContain("addEventListener('pointerup', clampIntoView)")
  })
})
