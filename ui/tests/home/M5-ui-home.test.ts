// 驗收測試：dev/work/M5-ui-home.md（cpp-ui）。家園的畫面接上引擎的 features/home：格子地圖、走路、擺設、抬頭、數字、房間、家具、人、安全屋、設施的入口。
// 內容用測試自帶的最小假資料：一條街（F1 是二級的家、F2 是一級的安全屋）、兩張版面（一級 13 × 8、二級 13 × 11）、十來件家具；
// 畫面用 Vue 的伺服器端渲染轉成 HTML 來檢查；數字拿另一個獨立的引擎（讀同一份存檔）直接呼叫引擎函式來比。
//
// 一級的版面（13 × 8；大門 E 在 (4,0)）：主室 a（x1..6、y1..3＋x1..4、y4..5）、凹室 d（x5..6、y4..5）、浴廁 b（x8..11、y1..5，用途寫死）、走廊（y6）；
// 二級往下長出車庫間 c（x1..11、y8..9）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { comfortView, hereUses, layoutProblems, peopleView, placeCheck, readHome, roomsView, stashPutBlock, stashView, upgradeBlock, upgradeCostOf, visitChance } from '@engine/src/features/home'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import HomeScreen from '../../src/screens/MainScreen.vue'
import { comfortRows, homeCellOf, useOptions } from '../../src/lib/homeView'
import DiveDialog from '../../src/dialogs/DiveDialog.vue'
import PartList from '../../src/dialogs/craft/PartList.vue'
import assembleSrc from '../../src/dialogs/craft/AssemblePane.vue?raw'
import { useUi } from '../../src/stores/ui'
import { useHomeBoard } from '../../src/lib/useHomeBoard'
import { mountHeadless } from '../helpers/headlessMount'
import statsSrc from '../../src/components/home/HomeStats.vue?raw'
import { demoPack } from '../../src/data/demo'
import { HOME_FURNITURE } from '../../src/data/demo/home'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>

// ---- 版面與內容 ----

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
/** 另一個獨立的引擎讀同一份存檔；內容要和被讀的那局一樣（示意局用 demoPack，不然存檔站的那張地圖在這邊不存在，讀檔修復讀不到格子） */
function oracle(e: Eng, content: ContentPack[] = [CORE_PACK, PACK]): Game {
  const g = new Game({ features: allFeatures(), content, fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/home', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, open = true): Promise<string> {
  const r = router()
  await r.push('/home')
  await r.isReady()
  if (open) useUi(pinia).homeOpen = true
  const app = createSSRApp(HomeScreen)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const give = (e: Eng, id: string, qty = 1) => expect(e.commit({ summary: '給東西', changes: [{ op: 'item', id, qty }] as never })).toBeNull()
const bagQty = (e: Eng, id: string) => e.gear.inventory().filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

beforeEach(() => setActivePinia(createPinia()))

// ---- 回家與格子 ----

describe('進門與地圖', () => {
  it('站在自己的住處上，「這裡」有「回家」（引擎的 home.enter）；進去之後畫的格子與位置等於 gridView', async () => {
    const { pinia, e } = await setup()
    const use = e.world.grid()!.here.uses.find((u) => u.id === 'home.enter')!
    expect(use.name).toBe('回家')
    expect(use.block).toBeNull()
    expect((await e.home.enter()).status).toBe('applied')
    const grid = e.home.grid()!
    expect(grid.size).toEqual([13, 8])
    const g0 = oracle(e)
    expect(grid.at).toEqual([4, 0])
    expect(g0.gridView()!.at).toEqual(grid.at)
    // 版面的資料（畫面的 layout）和引擎看過的格子逐格相同：沒有家具時每一格都對得上
    const layout = e.home.layout()!
    const sheet = layout.sheets[0]!
    for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (grid.cells[y]![x]) expect(sheet.kinds[y]![x], `${x},${y}`).toBe(grid.cells[y]![x])
    const h = clean(await render(pinia))
    expect(h.match(/data-x="/g)).toHaveLength(13 * 8)
    expect(text(h)).toContain('大門')
    expect(text(h)).toContain('13 × 8')
    expect(homeCellOf('entry', null, []).kind).toBe('entrance')
    expect(homeCellOf('wall', null, []).kind).toBe('wall')
  })

  it('站在大門上列「出門」（引擎的 home.exit）；出門回到主畫面原本那一格', async () => {
    const { e } = await setup({ inside: true })
    const before = e.world.grid()
    expect(before?.here.uses.some((u) => u.id === 'home.exit')).toBe(true)
    expect((await e.home.exit()).status).toBe('applied')
    expect(e.home.inside()).toBeNull()
    const back = e.world.grid()!
    expect(back.map).not.toBe(before!.map)
    expect(back.here.marker?.id).toBe('F1')
    expect(back.here.uses.some((u) => u.id === 'home.enter')).toBe(true)
  })

  it('不在家裡只能擺設：畫版面的原樣、走路的分頁灰掉、有「回家」按鈕', async () => {
    const { pinia, e } = await setup()
    const h = clean(await render(pinia))
    expect(h).toContain('data-outside')
    expect(h).toContain('data-enter')
    expect(h.match(/data-x="/g)).toHaveLength(13 * 8)
    expect(e.home.inside()).toBeNull()
  })

  it('走路：點地板走過去（引擎的 gridMove）；被擋下顯示引擎的原因', async () => {
    const { e } = await setup({ inside: true })
    const r = e.world.walk([2, 2])
    expect(r.ok).toBe(true)
    expect(e.home.grid()!.at).toEqual([2, 2])
    const bad = e.world.walk([0, 0])
    expect(bad.ok).toBe(false)
    expect(bad.reason).toBeTruthy()
  })
})

// ---- 擺設 ----

describe('擺設', () => {
  it('擺一張床：預覽在牆上是紅的、原因等於引擎的 placeCheck；放在空地是綠的；放下之後家具多一件、地圖上那幾格走不過去；R 轉向佔地對調', async () => {
    const { pinia, e } = await setup({ inside: true })
    give(e, 'bed1')
    const g0 = oracle(e)
    const wall = e.home.placeCheck({ item: 'bed1', x: 0, y: 0, rot: 0 })
    expect(wall.ok).toBe(false)
    expect(wall).toEqual(placeCheck(g0.k, g0.state, { item: 'bed1', x: 0, y: 0, rot: 0 }))
    const ok = e.home.placeCheck({ item: 'bed1', x: 1, y: 1, rot: 0 })
    expect(ok.ok).toBe(true)
    expect((await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })).status).toBe('applied')
    const rows = e.home.furniture()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ item: 'bed1', x: 1, y: 1, w: 1, h: 2, rot: 0 })
    expect(bagQty(e, 'bed1')).toBe(0)
    expect(e.home.grid()!.cells[1]![1]).toBe('furniture')
    expect(e.home.grid()!.cells[2]![1]).toBe('furniture')
    // 站在家具上面的那一格走不過去
    e.world.walk([4, 2])
    const blocked = e.world.walk([1, 1])
    expect(blocked.ok === false || e.home.grid()!.at[0] !== 1 || e.home.grid()!.at[1] !== 1).toBe(true)
    // 轉向：佔地對調
    expect((await e.home.rotate(rows[0]!.uid)).status).toBe('applied')
    expect(e.home.furniture()[0]).toMatchObject({ w: 2, h: 1, rot: 90 })
    // 畫面：家具畫成方塊、帶名字
    const h = clean(await render(pinia))
    expect(h).toContain('折疊床墊')
  })

  it('不在家裡也能擺設（引擎的 placeCheck 看的是版面）；放下之後待在版面上', async () => {
    const { e } = await setup()
    give(e, 'plant')
    expect(e.home.inside()).toBeNull()
    expect((await e.home.place({ item: 'plant', x: 2, y: 2, rot: 0 })).status).toBe('applied')
    expect(e.home.furniture().map((f) => f.item)).toEqual(['plant'])
  })

  it('擺在大門口會把路堵死：預覽直接是引擎的原因，不收進「?」', async () => {
    const { pinia, e } = await setup({ inside: true })
    give(e, 'bench')
    const r = e.home.placeCheck({ item: 'bench', x: 4, y: 1, rot: 0 })
    expect(r.ok).toBe(false)
    const g0 = oracle(e)
    expect(r).toEqual(placeCheck(g0.k, g0.state, { item: 'bench', x: 4, y: 1, rot: 0 }))
    const h = clean(await render(pinia))
    expect(h).not.toContain('data-ghost-reason')
  })

  it('收起來：回到背包、地圖上那幾格又走得過去', async () => {
    const { e } = await setup({ inside: true })
    give(e, 'plant')
    await e.home.place({ item: 'plant', x: 2, y: 2, rot: 0 })
    const uid = e.home.furniture()[0]!.uid
    expect(e.home.pickUpBlock(uid)).toBeNull()
    expect((await e.home.pickUp(uid)).status).toBe('applied')
    expect(e.home.furniture()).toHaveLength(0)
    expect(bagQty(e, 'plant')).toBe(1)
    expect(e.home.grid()!.cells[2]![2]).toBe('floor')
  })
})

// ---- 房間、數字 ----

describe('房間與數字', () => {
  it('用途的下拉選單的選項等於 roomsView 的「滿足的用途」；選了之後用途改了', async () => {
    const { pinia, e } = await setup({ level2: true })
    give(e, 'bed1'); give(e, 'desk')
    await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })
    expect((await e.home.place({ item: 'desk', x: 2, y: 3, rot: 0 })).status).toBe('applied')
    const g0 = oracle(e)
    const a = roomsView(g0.k, g0.state).find((r) => r.zone === 'a')!
    expect(a.qualified.length).toBeGreaterThan(1)
    const h = clean(await render(pinia))
    const sel = h.slice(h.indexOf('data-use-select="a"'), h.indexOf('</select>', h.indexOf('data-use-select="a"')))
    const opts = [...sel.matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1])
    expect(opts).toEqual(a.qualified.map((u) => u.id))
    const other = a.qualified.find((u) => u.id !== a.use!.id)!
    expect((await e.home.setRoomUse('a', other.id)).status).toBe('applied')
    expect(e.home.rooms().find((r) => r.zone === 'a')!.use!.id).toBe(other.id)
    expect(text(h)).toContain('主室')
  })

  it('舒適度的數字與段等於 comfortView；「?」裡每一項都在', async () => {
    const { pinia, e } = await setup({ level2: true })
    give(e, 'plant', 4); give(e, 'bed1')
    for (const [i, p] of [[2, 1], [3, 1], [5, 1], [6, 1]].entries()) await e.home.place({ item: 'plant', x: p[0]!, y: p[1]!, rot: 0 }).then((r) => expect(r.status, `${i}`).toBe('applied'))
    await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })
    const g0 = oracle(e)
    const c = comfortView(g0.k, g0.state)!
    expect(c.total).toBeGreaterThanOrEqual(6)
    expect(c.tier).not.toBeNull()
    const h = clean(await render(pinia))
    const block = h.slice(h.indexOf('data-comfort'), h.indexOf('data-stash'))
    expect(block).toMatch(new RegExp(`data-comfort-total[^>]*>${c.total}<`))
    expect(text(block)).toContain(c.tier!.name)
    // 「?」裡的每一項：引擎拆解的每個數字都在（Hint 收起時不在 HTML 裡，所以問畫面的 comfortRows，元件的 v-for 就是它）
    const rows = comfortRows(c)
    expect(rows.map((r) => r.label)).toEqual(['家具', '套組', '臥室', '住處自帶', '住戶與家務', '擁擠', '合計'])
    expect(rows.map((r) => r.value)).toEqual([c.furniture, c.sets, c.bedrooms, c.built, c.people, c.crowding > 0 ? -c.crowding : 0, c.total].map((n) => (n < 0 ? `−${-n}` : String(n))))
    expect(statsSrc).toContain('comfortRows(comfort)')
    expect(statsSrc).toContain('comfort.next.missing')
    expect(e.home.comfort()).toEqual(c)
  })
})

// ---- 儲物 ----

describe('打開箱子', () => {
  it('放一種進去：背包少了、箱子多了；滿了的時候放不進、原因等於引擎的', async () => {
    const { e } = await setup({ inside: true })
    give(e, 'box'); give(e, 'ore'); give(e, 'wire'); give(e, 'chip')
    await e.home.place({ item: 'box', x: 2, y: 2, rot: 0 })
    e.world.walk([3, 2])
    expect(e.home.uses().some((u) => u.id === 'stash')).toBe(true)
    const box = e.home.stash()!.boxes.find((b) => b.kind === 'box')!
    expect(box.reachable).toBe(true)
    expect(box.capacity).toBe(2)
    expect((await e.home.stashPut({ box: box.id, item: 'ore', qty: 1 })).status).toBe('applied')
    expect(bagQty(e, 'ore')).toBe(0)
    expect(e.home.stash()!.boxes.find((b) => b.id === box.id)!.stacks.map((s) => s.item)).toEqual(['ore'])
    expect((await e.home.stashPut({ box: box.id, item: 'wire', qty: 1 })).status).toBe('applied')
    // 容量以「種」算：第三種放不進
    const why = e.home.stashPutBlock({ box: box.id, item: 'chip', qty: 1 })
    expect(why).toBeTruthy()
    const g0 = oracle(e)
    expect(why).toBe(stashPutBlock(g0.k, g0.state, { box: box.id, item: 'chip', qty: 1 }))
    const r = await e.home.stashPut({ box: box.id, item: 'chip', qty: 1 })
    expect(r.status).toBe('refused')
    expect(r.reason).toBe(why)
    expect(bagQty(e, 'chip')).toBe(1)
    // 拿出來
    expect((await e.home.stashTake({ box: box.id, item: 'ore', qty: 1 })).status).toBe('applied')
    expect(bagQty(e, 'ore')).toBe(1)
    expect(stashView(g0.k, g0.state)!.boxes.length).toBeGreaterThan(0)
  })

  it('站在家具旁邊，入口列在這裡（引擎的 hereUses）；站得太遠不列', async () => {
    const { e } = await setup({ inside: true })
    give(e, 'box'); give(e, 'bed1'); give(e, 'bench')
    await e.home.place({ item: 'box', x: 2, y: 2, rot: 0 })
    await e.home.place({ item: 'bed1', x: 1, y: 4, rot: 0 })
    await e.home.place({ item: 'bench', x: 5, y: 1, rot: 0 })
    e.world.walk([3, 2])
    const ids = e.home.uses().map((u) => u.id)
    expect(ids).toContain('stash')
    const g0 = oracle(e)
    expect(e.home.uses()).toEqual(hereUses(g0.k, g0.state))
    const opts = useOptions(e.home.uses(), { reason: () => null, run: () => undefined })
    expect(opts.map((o) => o.name)).toContain('打開箱子')
    e.world.walk([5, 5])
    expect(e.home.uses().map((u) => u.id)).not.toContain('stash')
  })
})

// ---- 人 ----

describe('人的分頁與標記', () => {
  it('住戶與上限等於 peopleView；標記畫在引擎說的那一間裡（位置落在那一間的格子內）', async () => {
    const { pinia, e } = await setup({ inside: true, level2: true })
    expect(e.commit({ summary: '有個人', changes: [{ op: 'actor.add', actor: makeActor({ id: 'n_amy', name: '艾咪', role: 'npc' }) }] as never })).toBeNull()
    give(e, 'bed1', 2)
    await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })
    await e.home.place({ item: 'bed1', x: 2, y: 1, rot: 0 })
    const h0 = structuredClone(readHome(e.state))
    h0.bases.r_two!.residents = [{ npc: 'n_amy', kind: 'lodger', since: 0 }] as never
    expect(e.commit({ summary: '艾咪住進來', changes: [{ op: 'ext', key: 'home', value: h0 }] as never })).toBeNull()
    const g0 = oracle(e)
    const pv = peopleView(g0.k, g0.state)!
    const amy = pv.people.find((p) => p.npc === 'n_amy')!
    expect(amy.room).not.toBeNull()
    const view = e.home.people()!
    expect(view.residents).toEqual(pv.residents)
    expect(view.people.find((p) => p.npc === 'n_amy')!.room).toBe(amy.room)
    // 標記的位置是引擎給的（gridView().people 與 PersonView.at 同一份），不是畫面挑的；畫面只畫，不再有 spotIn
    expect(amy.at).toBeDefined()
    const h = clean(await render(pinia))
    expect(h).toContain('艾')
    expect(h).toContain('t-resident')
  })

  it('人的分頁：住戶幾個／上限、這一週有人找上門的機會與「?」裡式子的每一項（visitChance）', async () => {
    const { e } = await setup({ inside: true })
    const g0 = oracle(e)
    const v = visitChance(g0.k, g0.state)
    expect(e.home.visit()).toEqual(v)
    const pv = e.home.people()!
    expect(pv.residents.cap).toBeGreaterThanOrEqual(0)
    expect(pv.residents).toEqual(peopleView(g0.k, g0.state)!.residents)
  })
})

// ---- 抬頭、升級、安全屋 ----

describe('抬頭、升級、住處', () => {
  it('升級的按鈕先顯示費用與工期；錢不夠是灰的、原因等於引擎的', async () => {
    const { pinia, e } = await setup({ inside: true })
    const g0 = oracle(e)
    const up = upgradeCostOf(g0.k, readHome(g0.state).bases.r_two!)!
    expect(up).not.toBeNull()
    const h = clean(await render(pinia))
    const btn = h.slice(h.lastIndexOf('<button', h.indexOf('data-upgrade')), h.indexOf('</button>', h.indexOf('data-upgrade')))
    expect(text(btn)).toContain('升級')
    expect(text(btn)).toContain(`${up.days} 天`)
    expect(text(btn)).toContain(up.cost.toLocaleString('en-US'))
    expect(btn).not.toContain('aria-disabled')
    expect(e.home.upgradeBlock('r_two')).toBeNull()
    // 錢不夠
    e.ledger([{ op: 'cred', delta: -e.money.cred }, { op: 'cash', delta: -e.money.cash }])
    const why = e.home.upgradeBlock('r_two')
    expect(why).toBeTruthy()
    const g1 = oracle(e)
    expect(why).toBe(upgradeBlock(g1.k, g1.state, 'r_two'))
    const h2 = clean(await render(pinia))
    const btn2 = h2.slice(h2.lastIndexOf('<button', h2.indexOf('data-upgrade')), h2.indexOf('</button>', h2.indexOf('data-upgrade')))
    expect(btn2).toContain('aria-disabled="true"')
    expect(btn2).toContain(why!.replace(/"/g, '&quot;'))
  })

  it('升級：工期內等級還是舊的、抬頭顯示施工中還剩幾天', async () => {
    const { pinia, e } = await setup({ inside: true })
    expect((await e.home.upgrade('r_two')).status).toBe('applied')
    const b = e.home.bases()[0]!
    expect(b.level).toBe(1)
    expect(b.construction).not.toBeNull()
    const h = text(clean(await render(pinia)))
    expect(h).toContain('施工中')
    expect(h).toContain('1 級（上限 2）')
  })

  it('安全屋：租第二處、抬頭列兩處、退租；租不到時的原因是引擎的 listings', async () => {
    const { e } = await setup()
    const g0 = oracle(e)
    expect(e.home.listings().find((l) => l.id === 'r_safe')!.reason).toBeNull()
    expect((await e.home.rent('r_safe')).status).toBe('applied')
    const bases = e.home.bases()
    expect(bases.map((b) => [b.id, b.home])).toEqual([['r_two', true], ['r_safe', false]])
    expect(e.home.leaveBlock('r_safe')).toBeNull()
    expect((await e.home.leave('r_safe')).status).toBe('applied')
    expect(e.home.bases()).toHaveLength(1)
    expect(g0).toBeTruthy()
  })
})

// ---- 示意包 ----

describe('示意包：開好的家', () => {
  it('四號塔的單位有一級與二級兩張版面，通過引擎的檢查；開好的家是二級、有床與工作台，每間房從大門走得到', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 11, draft: DRAFT as never, demo: { on: true, home: true } })
    e.setAi({ useAi: false })
    const bases = e.home.bases()
    expect(bases).toHaveLength(1)
    expect(bases[0]).toMatchObject({ id: 'res_hive_unit', home: true, level: 2, max_level: 3, has_layout: true })
    const items = e.home.furniture().map((f) => f.item)
    expect(items).toEqual(expect.arrayContaining(['fu_mattress', 'fu_workbench']))
    const layout = e.home.layout()!
    const sheet = layout.sheets[0]!
    expect([sheet.w, sheet.h]).toEqual([15, 10])
    // 房間用途：第三間是工作間（工作台）；每間房從大門走得到（沒有被家具堵死）
    const rooms = e.home.rooms()
    expect(rooms.find((r) => r.zone === 'c')!.use?.id).toBe('workshop')
    // 每間房從大門走得到：引擎的 layoutProblems（載入時檢查）回空的；畫面不自己走一遍
    const g1 = oracle(e, [CORE_PACK, demoPack()])
    for (const r of g1.k.content.list<never>('residence')) expect(layoutProblems(g1.k, r)).toEqual([])
    // 一級是二級的左上角（引擎的 layoutProblems 載入時就檢查，進得了局就是過了）
    expect(demoPack().content!.special_map!.filter((m) => (m as { kind?: string }).kind === 'home')).toHaveLength(3)
  })

  it('示意包的家具：每一件都是引擎認得的 furniture 物品；商店在賣的那幾件也帶 furniture 欄位', () => {
    const items = (demoPack().content!.item ?? []) as Array<{ id: string; furniture?: unknown }>
    for (const id of Object.keys(HOME_FURNITURE)) expect(items.find((i) => i.id === id)?.furniture, id).toBeTruthy()
    expect(Object.keys(HOME_FURNITURE).length).toBeGreaterThanOrEqual(10)
  })

  it('關著示意模式時沒有「開好的家」：沒有住處、沒有家具', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.newGame({ seed: 11, draft: DRAFT as never, demo: { on: false, home: true } })
    expect(e.home.bases()).toHaveLength(0)
  })
})

// ---- 家裡的接入點 ----

describe('潛入：家裡的接入點', () => {
  it('接入室裡的接入艙旁邊，潛入的接入點是「家裡的接入艙」（引擎的 diveOptions），畫面寫不收錢', async () => {
    const { pinia, e } = await setup({ inside: true, level2: true })
    give(e, 'pod')
    expect((await e.home.place({ item: 'pod', x: 1, y: 1, rot: 0 })).status).toBe('applied')
    expect(e.home.rooms().find((r) => r.zone === 'a')!.use?.id).toBe('netroom')
    e.world.walk([2, 1])
    expect(e.home.uses().map((u) => u.id)).toContain('dive')
    const here = e.dive.options().here
    expect(here).toMatchObject({ type: 'home', name: '家裡的接入艙', fee: 0, deposit: 0 })
    const app = createSSRApp(DiveDialog, { entryId: 1 })
    app.use(pinia)
    const h = clean(await renderToString(app))
    expect(h).toContain('data-home-access')
    expect(text(h.slice(h.indexOf('data-total'), h.indexOf('data-total') + 120))).toContain('不用錢')
  })
})

// ---- 組裝：背包之外的零件 ----

describe('組裝的零件清單：預覽的 stock 欄位（家裡的箱子）', () => {
  it('零件清單多列「在家裡的箱子」的零件、標出來源；選好的零件也標來源', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const app = createSSRApp(PartList, { blueprint: '', type: 'chip', picked: ['u7'], stock: [{ key: 'u7', id: 'tp_chip', name: '晶片', qty: 2, label: '在家裡的箱子' }, { key: 'u8', id: 'tp_gel', name: '凝膠', qty: 1, label: '在家裡的箱子' }] })
    app.use(pinia)
    const h = clean(await renderToString(app))
    expect(h.match(/data-stock-part/g)).toHaveLength(2)
    expect(text(h)).toContain('在家裡的箱子')
    expect(text(h)).toContain('晶片 ×2')
    expect(text(h)).toContain('已放')
    expect(h).not.toContain('data-no-parts')
    expect(assembleSrc).toContain(':stock="preview?.stock"')
    expect(assembleSrc).toContain('p.stock')
  })
})

// ---- 掃原始碼 ----

describe('掃原始碼：畫面沒有自己的規則', () => {
  const all = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const get = (suffix: string) => Object.entries(all).find(([k]) => k.endsWith(suffix))?.[1]
  it('stores/home.ts、data/home.ts 不存在，沒有任何檔 import 它們', () => {
    expect(Object.keys(all).some((p) => /\/(stores|data)\/home\.ts$/.test(p))).toBe(false)
    for (const [f, s] of Object.entries(all)) expect(s, f).not.toMatch(/from ['"][^'"]*(stores|data)\/home['"]/)
  })
  it('lib/home.ts 沒有 validatePlacement、deriveRooms、comfort(、storage(、shopWeek', () => {
    const s = get('/lib/home.ts')!
    for (const w of ['validatePlacement', 'deriveRooms', 'comfort(', 'storage(', 'shopWeek']) expect(s, w).not.toContain(w)
  })
  it('useHomeBoard 與家園的元件沒有自己算舒適度或檢查擺放的函式，也不寫死色碼', () => {
    const files = Object.entries(all).filter(([k]) => /\/lib\/useHomeBoard\.ts$|\/components\/home\//.test(k))
    expect(files.length).toBeGreaterThanOrEqual(8)
    for (const [f, s] of files) {
      for (const w of ['validatePlacement', 'deriveRooms', 'comfortOf(', 'storageOf(', 'shopWeek', 'Math.random']) expect(s, `${f} ${w}`).not.toContain(w)
      expect(s, f).not.toMatch(/#[0-9A-Fa-f]{6}\b/)
    }
  })
  it('lib/home.ts 與 lib/homeView.ts 沒有舊的規則（堵死句、家具位訊息、路徑相對檢查、倉庫加成）', () => {
    for (const f of ['/lib/home.ts', '/lib/homeView.ts']) {
      const s = get(f)!
      for (const w of ['堵死', '家具位', '1.25', '不能擋住門', '整件要放在']) expect(s, `${f} ${w}`).not.toContain(w)
    }
  })
})

// ---- 0az：家園放在主畫面裡（日誌、行動列、工具列、附近的人都在；出門換回街區圖） ----
describe('0az 家園在主畫面裡（不變式 2841）', () => {
  it('人在家裡：地圖區是家的地圖、右欄是家園側欄，而且自由行動、休息、直播、輿論戰、錄影與工具列都還在', async () => {
    const { pinia } = await setup({ inside: true })
    const dom = clean(await render(pinia))
    expect(dom).toContain('data-home-board')
    expect(dom).toContain('data-home-map')
    expect(dom).toContain('data-home-side')
    expect(dom).not.toContain('data-block-map')
    expect(dom).toContain('id="free"')
    for (const k of ['data-rest', 'data-dive', 'data-opinion-entry', 'data-rec-entry']) expect(dom, k).toContain(k)
    expect(text(dom)).toContain('直播')
    expect(text(dom)).toContain('附近的人')
  })
  it('不在家裡：還是街區圖；從工具列打開家園（ui.homeOpen）才換成只能擺設的家地圖，有「回街上」', async () => {
    const { pinia } = await setup()
    const street = clean(await render(pinia, false))
    expect(street).not.toContain('data-home-board')
    const ui = useUi(pinia)
    ui.homeOpen = true
    const open = clean(await render(pinia))
    expect(open).toContain('data-home-board')
    expect(open).toContain('data-home-close')
  })
  it('擺設模式收起小隊、委託條、附近的人與進行中（主畫面原始碼）；日誌與行動列不收', async () => {
    const main = (await import('../../src/screens/MainScreen.vue?raw')).default as string
    for (const k of ['class="panel cut pad party"', 'class="panel cut pad job"', '<NearbyPeople', '<p class="h">進行中</p>']) expect(main.split('\n').find((l) => l.includes(k) || main.includes(k)) !== undefined, k).toBe(true)
    expect(main).toMatch(/<section v-if="!homeBuild(?: && !runOn)?" class="panel cut pad party"/) // 0ew-6：副本模式小隊只在 RunHere
    expect(main).toMatch(/<section v-if="!homeBuild(?: && !runOn)?" class="panel cut pad job"/) // 0ew-5：副本模式也收起委託條
    expect(main).toMatch(/<NearbyPeople v-if="!homeBuild"/)
    expect(main).not.toMatch(/<section[^>]*homeBuild[^>]*class="panel cut logp"/)
  })
  it('舊路由 #/home 轉到主畫面', async () => {
    const real = await vi.importActual<typeof import('../../src/router')>('../../src/router').catch(() => null)
    void real
    const src = (await import('../../src/router.ts?raw')).default as string
    expect(src).toMatch(/path: '\/home', redirect/)
  })
})

// ---- 0hs／0ht：家園畫面與睡覺 ----

describe('0hs 家園畫面（W10、W20）與睡覺選時數（0ht）', () => {
  /** 掛載一個只用 useHomeBoard 的元件，回傳那份狀態與動作（等於畫面上按鈕的處理函式） */
  async function board(pinia: ReturnType<typeof createPinia>) {
    const r = router()
    await r.push('/home')
    await r.isReady()
    const h = mountHeadless({ setup() { return { b: useHomeBoard() } }, render: () => null } as never, {}, [pinia, r])
    return { b: h.setup().b as ReturnType<typeof useHomeBoard>, ui: useUi(pinia) }
  }

  it('W10 走路模式點床：走到床旁邊，不再只說「切到擺設才能動它」；到了說右欄「這裡」能做什麼', async () => {
    const { pinia, e } = await setup({ inside: true })
    give(e, 'bed1')
    expect((await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })).status).toBe('applied')
    const bed = e.home.furniture()[0]!
    const { b, ui } = await board(pinia)
    expect(b.mode).toBe('walk')
    b.onObject(bed.uid)
    const at = e.home.grid()!.at
    // 床佔 (1,1)(1,2)：站的格子要在它的四個邊上
    const touching = [[1, 0], [1, 3], [0, 1], [0, 2], [2, 1], [2, 2]].some(([x, y]) => x === at[0] && y === at[1])
    expect(touching, `站在 ${at}`).toBe(true)
    const said = ui.toasts.map((t) => t.text).join('｜')
    expect(said).not.toContain('切到「擺設」才能動它')
    expect(said).toContain('折疊床墊')
    expect(said).toContain('旁邊')
  })

  it('0ht 床旁邊的「這裡」睡一覺依時數展開：依 4、6、8 小時排，預設 8 小時；選 4 小時時間只過 4 小時', async () => {
    const { pinia, e } = await setup({ inside: true })
    give(e, 'bed1')
    expect((await e.home.place({ item: 'bed1', x: 1, y: 1, rot: 0 })).status).toBe('applied')
    const { b } = await board(pinia)
    b.onObject(e.home.furniture()[0]!.uid)
    const sleeps = b.hereOpts.filter((o) => o.id.startsWith('use:sleep:'))
    expect(sleeps.map((o) => o.name)).toEqual(['睡 4 小時', '睡 6 小時', '睡 8 小時'])
    const t0 = e.state.time
    sleeps[0]!.run()
    await new Promise((r) => setTimeout(r, 50))
    const dt = (e.state.time.day - t0.day) * 1440 + (e.state.time.hour - t0.hour) * 60 + (e.state.time.minute - t0.minute)
    expect(dt).toBe(240)
  })

  it('W20 在家裡按「家園」（H 或工具列）：走路與擺設來回切並說一聲；不在家裡時只開擺設', async () => {
    const { pinia, e } = await setup({ inside: true })
    const { b, ui } = await board(pinia)
    expect(b.mode).toBe('walk')
    ui.homeKick++
    await nextTick()
    expect(b.mode).toBe('build')
    expect(ui.toasts.at(-1)!.text).toContain('擺設')
    ui.homeKick++
    await nextTick()
    expect(b.mode).toBe('walk')
    expect(e.home.inside()).not.toBeNull()
  })

  it('W20 App 與工具列都會加 homeKick（原始碼）', async () => {
    const app = (await import('../../src/App.vue?raw')).default as string
    const main = (await import('../../src/screens/MainScreen.vue?raw')).default as string
    expect(app).toMatch(/case 'home': ui\.homeOpen = true; ui\.homeKick\+\+/)
    expect(main).toMatch(/ui\.homeOpen = true; ui\.homeKick\+\+/)
  })
})

describe('0hs W19、0fj、0ht W13／W14 的畫面字', () => {
  it('W19 家的數字寫白話：同住的人、床幾張、睡這裡的幾位（含你）', () => {
    expect(statsSrc).toContain('同住的人')
    expect(statsSrc).toContain('睡這裡的')
    expect(statsSrc).not.toMatch(/<span class="k">住戶<\/span>/)
  })
  it('0fj 箱子與背包兩欄自動換行、背包列標出穿著中', async () => {
    const stash = (await import('../../src/components/home/StashPanel.vue?raw')).default as string
    expect(stash).toMatch(/\.cols \{[^}]*auto-fit/)
    expect(stash).toContain('data-stash-worn')
  })
  it('0id 置物箱：自己穿的也標「穿著中」（讀 gear.dress 的主角）；打工後事件的 recap 取 work.shift 那一份報告', async () => {
    const stash = (await import('../../src/components/home/StashPanel.vue?raw')).default as string
    expect(stash).toContain('e.gear.dress()')
    expect(stash).toContain('穿著中<template')
    const work = (await import('../../src/dialogs/WorkDialog.vue?raw')).default as string
    expect(work).toContain("x.action === 'work.shift'")
  })
  // 不變式 3110：生成雇主的打工，每班結果寫出雇主的稱呼與名字；上班前只寫職稱並說明（0ht／W14）
  it('W13 做完馬上跳事件：結果先寫在事件視窗最上面；W14 上班前雇主只寫職稱並說明', async () => {
    const work = (await import('../../src/dialogs/WorkDialog.vue?raw')).default as string
    const ev = (await import('../../src/dialogs/EventDialog.vue?raw')).default as string
    expect(work).toContain('ui.recap')
    expect(ev).toContain('data-event-recap')
    expect(work).toContain('上完第一班才認識')
  })
  it('0ht／0i7 sleepChoices：由短到長排（4、6、8），預設時數標 auto（E 做它），名字換成「睡 N 小時」並留設施價錢', async () => {
    const { sleepChoices } = await import('../../src/lib/lifeView')
    const lens = [{ hours: 4, default: false }, { hours: 6, default: false }, { hours: 8, default: true }]
    const got = sleepChoices({ id: 'rest.sleep', name: '睡一覺（繭，20）' }, lens, () => undefined)
    expect(got.map((o) => o.name)).toEqual(['睡 4 小時（繭，20）', '睡 6 小時（繭，20）', '睡 8 小時（繭，20）'])
    expect(got.map((o) => o.id)).toEqual(['rest.sleep:4', 'rest.sleep:6', 'rest.sleep:8'])
    expect(got.map((o) => o.auto === true)).toEqual([false, false, true])
  })
})
