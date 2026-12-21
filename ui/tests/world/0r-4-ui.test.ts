// 驗收測試：dev/work/0r-4-ui.md（cpp-ui）。0r 設施的小地圖：店裡的畫面、街上的門、顧店的人的選單、打烊請出去的日誌。
// 使用者 2026-12-09 定案；dev/adr/0081；不變式 2776、2777。規格：UI.md 3.16 節；SITES 16.6、17.3、17.4 節。
// 引擎那三張（0r-1-core、0r-2-enter、0r-3-host）做完之前這裡會紅：post 格子、worldView.room／hours、enterFacility、counterOf 是它們加的。
// 內容用測試自帶的最小假資料（不用示意包、不用正式包）：
//   b_a（甲區、甲街）14 × 5：西口 E1 (0,2)、東口 E2 (13,2)；
//     F1 診所 (1,1)：一格的設施，只有下午開；
//     F2 酒吧 (6,1)：內建的通用小房間（map: true），黃金時段～深夜；
//     F3 雜貨店 (12,1)：自己的店面 map_t_room，上午～下午，稱呼「店員」。
//   店面 7 × 5：門口 E1 在 (0,2)（故意和街區西口同一個座標：店裡的門不能拿街區出口的座標比）、服務點 N1 在 (5,3)。
//   時間：上午 10:00（上午是 07:00～11:00）。
// 做完搬到 ui/tests/world/0r-4-ui.test.ts。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { counterOf } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import { BLOCKED_CELL, atCounter, cellInfo, hereItems, placeTitle } from '../../src/lib/worldView'
import { HERE_USE, PERSON_USE_ROUTES, gridTokens, personTag, usePerson } from '../../src/lib/peopleView'
import GridMap from '../../src/components/GridMap.vue'
import gridMapSrc from '../../src/components/GridMap.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import personRowSrc from '../../src/components/people/PersonRow.vue?raw'

// 整頁的元件會 import 路由檔：伺服器端渲染用不到，只留頁面清單
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

// ---- 假資料 ----

type Fx = Record<string, unknown>
const STREET = {
  id: 'm_a', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', '#F....F.....F#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '診所' }, { id: 'F2', at: [6, 1], mark: 'F', name: '酒吧' }, { id: 'F3', at: [12, 1], mark: 'F', name: '雜貨店' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
const ROOM = {
  id: 'map_t_room', name: '店面', kind: 'facility', indoor: true, size: [7, 5],
  sheets: [{
    id: 'main', name: '店裡', size: [7, 5],
    layout: ['#######', '#..o..#', 'E.....#', '#....N#', '#######'],
    cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '門口' }, { id: 'N1', at: [5, 3], mark: 'N', post: 'host', name: '櫃台' }],
  }],
}
const FAC: Fx[] = [
  { id: 'fac_t_clinic', name: '診所' },
  { id: 'fac_t_bar', name: '酒吧', map: true, hours: { time: ['prime', 'late'] } },
  { id: 'fac_t_shop', name: '商店', map: 'map_t_room', staff: '店員', hours: { time: ['morning', 'noon', 'afternoon'] } },
]
const PACK: ContentPack = {
  id: 'room_ui_test',
  content: {
    special_map: [STREET, ROOM],
    facility_type: FAC,
    district: [{ id: 'd_a', name: '甲區', grade: 1, price_mult: 1, blocks: ['b_a'], map_x: 300, map_y: 400 }],
    block: [{
      id: 'b_a', district: 'd_a', name: '甲街', kind: 'block', map: 'm_a', exits: {},
      facilities: {
        F1: { type: 'fac_t_clinic', name: '診所', open: { time: ['afternoon'] } },
        F2: { type: 'fac_t_bar', name: '酒吧' },
        F3: { type: 'fac_t_shop', name: '雜貨店' },
      },
    }],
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

/** 讓時間過到下一個 hour:00（只過時間，不進紀錄；回合結束照常跑） */
function until(e: Eng, hour: number): void {
  const t = e.state.time
  const now = t.hour * 60 + t.minute
  const m = (hour * 60 - now + 1440) % 1440 || 1440
  expect(e.commit({ summary: '時間過去了。', action: 'ui.time', changes: [{ op: 'time', minutes: m }] as never })).toBeNull()
}
/** 開一局：測試自帶的內容、建好角色、上午 10:00、站在甲街西口 */
async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  until(e, 10)
  const r = await e.world.arrive('b_a', 'E1')
  expect(r.status).toBe('applied')
  return { pinia, e }
}
/** 另一個獨立的引擎讀同一份存檔：直接呼叫引擎函式，當標準答案 */
function oracle(e: Eng) {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 走進雜貨店（走上 F3，引擎接著 world.enter） */
function enterShop(e: Eng) {
  expect(e.world.walk([12, 1]).ok).toBe(true)
  expect(e.world.view().room?.marker).toBe('F3')
}
const summaries = (e: Eng): string[] => e.log.map((x) => x.summary ?? '')
/** 整張圖的格子種類照版面填滿（cellInfo 只讀 cells[y][x]；不靠迷霧看過沒有）。N 是 0r-1 加的 post */
const LEGEND: Record<string, string> = { '#': 'wall', '.': 'floor', F: 'facility', E: 'entry', N: 'post', o: 'half_cover', 1: 'spot', 2: 'spot' }
const seeAll = <G extends { cells: Array<Array<string | null>> }>(g: G, layout: string[]): G => ({ ...g, cells: layout.map((r) => [...r].map((ch) => LEGEND[ch] ?? 'floor')) })

beforeEach(() => setActivePinia(createPinia()))

// ===================================================================================================================

describe('不變式 2776：櫃台的格子', () => {
  it('BLOCKED_CELL.post 是櫃台（擋住的樣子），GridMap 有 .k-counter 的樣式', () => {
    expect(BLOCKED_CELL.post).toEqual({ kind: 'counter', title: '櫃台' })
    expect(gridMapSrc).toContain('.k-counter {')
  })
})

describe('不變式 2776：店裡的畫面', () => {
  it('進門之後：標題是「甲街・雜貨店」加營業時間；在街上只有街區名', async () => {
    const { e } = await setup()
    expect(placeTitle(e.world.view())).toEqual({ title: '甲街', hours: null })
    enterShop(e)
    expect(placeTitle(e.world.view())).toEqual({ title: '甲街・雜貨店', hours: '上午～下午（07:00～19:00）' })
  })

  it('店裡的門口 E 畫成「回到街上」（不拿街區西口的座標比：店裡的門也在 (0,2)，不可以寫成「往…」）', async () => {
    const { e } = await setup()
    enterShop(e)
    const live = e.world.grid()!
    expect(live.kind).toBe('facility')
    expect(live.at).toEqual([0, 2])
    expect(live.cells[2]![0]).toBe('entry')
    const grid = seeAll(live, ROOM.sheets[0]!.layout)
    expect(cellInfo(0, 2, grid, e.world.view())).toEqual({ kind: 'exit', mark: '↩', title: '回到街上' })
    // 服務點是櫃台
    expect(cellInfo(5, 3, grid, e.world.view())).toEqual({ kind: 'counter', title: '櫃台' })
  })

  it('剛進門站在 E 上：「這裡」是引擎的「回到街上」；進門、出門照引擎的摘要進紀錄', async () => {
    const { e } = await setup()
    enterShop(e)
    expect(hereItems(e.world.grid())).toEqual([{ id: 'world.leave', name: '回到街上', reason: null }])
    expect(e.world.walk([3, 2]).ok).toBe(true)
    expect(e.world.walk([0, 2]).ok).toBe(true)
    expect(e.world.view().room).toBeNull()
    expect(e.world.grid()!.at).toEqual([12, 1])
    expect(summaries(e)).toContain('走進雜貨店。')
    expect(summaries(e)).toContain('從雜貨店出來，回到街上。')
  })

  it('站在店裡的 E 上按「回到街上」：e.world.leave() 回街上那一格；主畫面把 world.leave 交給它；不在店裡 refused', async () => {
    const { e } = await setup()
    enterShop(e)
    const r = await e.world.leave()
    expect(r.status).toBe('applied')
    expect(e.world.view().room).toBeNull()
    expect(e.world.grid()!.at).toEqual([12, 1])
    expect(mainSrc).toContain("'world.leave'")
    expect(mainSrc).toContain('e.world.leave()')
    const again = await e.world.leave()
    expect(again.status).toBe('refused')
    expect(again.reason).toBe('你不在店裡。')
  })
})

describe('不變式 2776：街上的門', () => {
  it('有小地圖的 F 畫成門：開著寫店名；關著灰掉（dim）並寫引擎的原因；一格的設施照舊', async () => {
    const { e } = await setup()
    const grid = seeAll(e.world.grid()!, STREET.sheets[0]!.layout)
    const v = e.world.view()
    expect(cellInfo(12, 1, grid, v)).toEqual({ kind: 'door', glyph: '雜', title: '雜貨店' })
    expect(cellInfo(6, 1, grid, v)).toEqual({ kind: 'door', glyph: '酒', title: '酒吧（現在沒有開。營業時間：黃金時段～深夜（19:00～隔天 03:00）。）', dim: true })
    expect(cellInfo(1, 1, grid, v)).toMatchObject({ kind: 'fac', title: '診所（現在沒有開。營業時間：下午（15:00～19:00）。）' })
  })

  it('GridMap 把 dim 畫成一個 class（灰掉），樣式表有 .dim', async () => {
    const app = createSSRApp(GridMap, { w: 2, h: 1, cell: (x: number) => (x === 0 ? { kind: 'door', title: '酒吧', dim: true } : { kind: 'door', title: '雜貨店' }), label: '測', pad: false })
    app.use(createPinia())
    const h = (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
    expect(h.match(/\bdim\b/g)?.length).toBe(1)
    expect(gridMapSrc).toMatch(/\.dim\b[^{}]*\{/)
  })

  it('站在門上：「這裡」只有引擎的「進去：雜貨店」；e.world.enter() 進得去', async () => {
    const { e } = await setup()
    enterShop(e)
    e.world.walk([3, 2])
    e.world.walk([0, 2])
    expect(hereItems(e.world.grid())).toEqual([{ id: 'world.enter', name: '進去：雜貨店', reason: null }])
    const r = await e.world.enter()
    expect(r.status).toBe('applied')
    expect(e.world.view().room?.marker).toBe('F3')
  })

  it('關著的門：走上去停在門上，「進去」灰掉帶引擎的原因；e.world.enter() 回同一句', async () => {
    const { e } = await setup()
    expect(e.world.walk([6, 1]).ok).toBe(true)
    expect(e.world.view().room).toBeNull()
    expect(e.world.grid()!.at).toEqual([6, 1])
    const reason = '現在沒有開。營業時間：黃金時段～深夜（19:00～03:00）。'
    expect(hereItems(e.world.grid())).toEqual([{ id: 'world.enter', name: '進去：酒吧', reason }])
    const r = await e.world.enter()
    expect(r.status).toBe('refused')
    expect(r.reason).toBe(reason)
  })

  it('不在門上 e.world.enter()：refused、狀態不動', async () => {
    const { e } = await setup()
    const loc = { ...e.state.location }
    const n = e.state.reports.length
    const r = await e.world.enter()
    expect(r.status).toBe('refused')
    expect(r.reason).toBeTruthy()
    expect(e.state.location).toEqual(loc)
    expect(e.state.reports.length).toBe(n)
  })

  it('主畫面的「這裡」把 world.enter 交給 e.world.enter()', () => {
    expect(mainSrc).toContain("'world.enter'")
    expect(mainSrc).toContain('e.world.enter()')
  })
})

describe('不變式 2777：顧店的人', () => {
  it('e.people.counter()：不在店裡是 null；店裡是引擎的 counterOf（誰顧、近不近、原因）', async () => {
    const { e } = await setup()
    expect(e.people.counter()).toBeNull()
    enterShop(e)
    const far = { host: { id: 'npcs:clerk:b_a:F3:host', name: '店員', kind: 'staff' }, near: false, reason: '要站到店員旁邊才行。' }
    expect(e.people.counter()).toEqual({ ...far, reason: expect.stringMatching(/要站到店員旁邊才行。$/) })  // 0hk：原因句前面多寫人在哪、離幾格
    const o = oracle(e)
    expect(counterOf(o.k, o.state)).toEqual(e.people.counter())
    expect(e.world.walk([4, 2]).ok).toBe(true)
    expect(e.people.counter()).toEqual({ ...far, near: true, reason: null })
  })

  it('atCounter：介面自己組的設施服務在店裡照 counterOf 灰掉（已經有原因的照舊；近了、不在店裡不動）', () => {
    const items = [{ id: 'svc:clinic', name: '裝義體與調校' }, { id: 'svc:garage', name: '買車', reason: '錢不夠。' }]
    const far = { host: { id: 'x', name: '醫師', kind: 'staff' as const }, near: false, reason: '要站到醫師旁邊才行。' }
    expect(atCounter(items, far)).toEqual([{ id: 'svc:clinic', name: '裝義體與調校', reason: '要站到醫師旁邊才行。' }, { id: 'svc:garage', name: '買車', reason: '錢不夠。' }])
    expect(atCounter(items, { ...far, near: true, reason: null })).toEqual(items)
    expect(atCounter(items, null)).toEqual(items)
  })

  it('人的格子動作路由表有 npcs：交給 here.use（和格子上點一樣走 runUse），原因照傳', async () => {
    expect(PERSON_USE_ROUTES.npcs).toBeTypeOf('function')
    const calls: string[] = []
    const api = {
      net: { use: async () => ({ status: 'refused', reason: '不是這條路。' }) },
      colony: { use: async () => ({ status: 'refused', reason: '不是這條路。' }) },
      here: { use: async (id: string) => { calls.push(id); return id === 'bad' ? { status: 'refused', reason: '現在沒有開。' } : { status: 'applied' } } },
    }
    expect(await usePerson(api, { by: 'npcs', ref: 'host' }, 'trade.shop:s_t')).toBeNull()
    expect(await usePerson(api, { by: 'npcs', ref: 'host' }, 'bad')).toBe('現在沒有開。')
    expect(calls).toEqual(['trade.shop:s_t', 'bad'])
  })

  it('主畫面提供 HERE_USE（包 runUse），人那一列取用它', () => {
    expect(typeof HERE_USE === 'symbol' || typeof HERE_USE === 'string').toBe(true)
    expect(mainSrc).toContain('provide(HERE_USE')
    expect(personRowSrc).toContain('inject(HERE_USE')
  })

  it('身分的小字：具名顧店的寫「顧店」；店員與設施本身不寫（名字就是稱呼）；家裡的 staff 照舊是「家務」', () => {
    expect(personTag({ role: 'npc', by: 'npcs', ref: 'host' })).toBe('顧店')
    expect(personTag({ role: 'staff', by: 'npcs', ref: 'host' })).toBe('')
    expect(personTag({ role: 'fixture', by: 'npcs', ref: 'host' })).toBe('')
    expect(personTag({ role: 'npc', by: 'npcs' })).toBe('')
    expect(personTag({ role: 'staff', by: 'home' })).toBe('家務')
    expect(personTag({ role: 'resident', by: 'home' })).toBe('住戶')
  })

  it('設施本身不畫代幣（role fixture）；店員照畫', () => {
    const people = [
      { id: 'npcs:fixture:b_a:F9', name: '獻花台', at: [5, 3] as [number, number], role: 'fixture', by: 'npcs', dist: 2, near: false },
      { id: 'npcs:clerk:b_a:F3:host', name: '店員', at: [1, 3] as [number, number], role: 'staff', by: 'npcs', dist: 1, near: true },
    ]
    const toks = gridTokens(people, [0, 2])
    expect(toks.filter((t) => t.person).map((t) => [t.x, t.y])).toEqual([[1, 3]])
  })
})

describe('不變式 2777：打烊請出去', () => {
  it('人在店裡時打烊：被請回街上的門，紀錄照引擎原文一行', async () => {
    const { e } = await setup()
    enterShop(e)
    until(e, 20)
    expect(e.world.view().room).toBeNull()
    expect(e.world.grid()!.at).toEqual([12, 1])
    expect(summaries(e).filter((s) => s === '雜貨店打烊了，你被請回街上。')).toHaveLength(1)
  })
})
