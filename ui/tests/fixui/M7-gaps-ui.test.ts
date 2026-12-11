// 驗收測試：dev/work/M7-gaps-ui.md（cpp-ui）。M6 留下的雜項・介面：標記讀引擎視圖、自動格代按、任務標記只問一次、部位說明讀 hint.desc、大修逐件價、
// 永晝園散場結算頁、車店與我的車走引擎（買賣選修改、後車廂、開車過去）、難度只留畫面。
// 引擎用真的（allFeatures、示意世界包或測試自帶的最小假資料）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的動作。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { vehiclesView, stashView } from '@engine/src/features/vehicles'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { demoPack, demoStartFeature, withDemoOrigins, DEMO_STREET, DEMO_VEHICLE_SHOP, CHUTE_AREA, VAULT_NET } from '../../src/data/demo'
import { blockIdOf, markerOfFacility } from '../../src/data/demo/world'
import { DEMO_QUEST_ON } from '../../src/data/demo'
import { partRows, partPriceText } from '../../src/lib/garageView'
import { pickFlow } from '../../src/lib/battlePicks'
import { effectText, ownedState, traitLines } from '../../src/lib/vehicleView'
import { SETTLE_HOW, settleOf } from '../../src/lib/outsideView'
import { hereItems } from '../../src/lib/worldView'
import { rulesFromUi } from '../../src/lib/engineView'
import { copyPreset } from '../../src/lib/difficulty'
import { mountHeadless } from '../helpers/headlessMount'
import GarageDialog from '../../src/dialogs/GarageDialog.vue'
import CityDialog from '../../src/dialogs/CityDialog.vue'
import EvergleamSettle from '../../src/components/outside/EvergleamSettle.vue'
import SiteScreen from '../../src/screens/SiteScreen.vue'
import engineSrc from '../../src/stores/engine.ts?raw'
import gameSrc from '../../src/stores/game.ts?raw'
import siteScreenSrc from '../../src/screens/SiteScreen.vue?raw'
import garageSrc from '../../src/dialogs/GarageDialog.vue?raw'
import citySrc from '../../src/components/BlockPanel.vue?raw'  // 0dt：城市地圖對話框的右欄拆成 BlockPanel（自己開車、我的車都在這裡）
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import difficultySrc from '../../src/lib/difficulty.ts?raw'
import firstTestSrc from './M6-fix-ui-first.test.ts?raw'
import afterTestSrc from './M6-fix-ui-after.test.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>
type Rec = Record<string, unknown>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: ['/', '/site', '/subnet', '/outside'].map((path) => ({ path, component: { render: () => null } })) })
async function render(pinia: Pinia, comp: Component, props: Rec = {}, path = '/'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

beforeEach(() => setActivePinia(createPinia()))

// ---------------------------------------------------------------- 標記、自動格、任務標記、部位、逐件價

const TOWER = blockIdOf('hive', '四號塔')
const CHUTE = markerOfFacility(TOWER, 'chute')!

async function inChute(): Promise<{ pinia: Pinia; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  expect((await e.world.arrive(TOWER, CHUTE)).status).toBe('applied')
  expect((await e.sites.use(`sites.area:${CHUTE_AREA}`)).status).toBe('applied')
  return { pinia, e }
}

/** 把人直接放到這一層的某一格（做事是引擎的；不走路，路上有遭遇守著） */
function putAt(e: Eng, to: [number, number]): void {
  const a = (e.state as unknown as { maps: { at: { map: string; sheet: string } } }).maps.at
  expect(e.commit({ summary: '站過去', action: 'sites.test', changes: [{ op: 'map.at', to: { map: a.map, sheet: a.sheet, x: to[0], y: to[1] } }] as never })).toBeNull()
}

describe('1 標記：名字、種類、處理過了沒有都是引擎視圖的', () => {
  it('原始碼：store 沒有自己組標記（NET_LEGEND、cells[..].used）', () => {
    const src = code(engineSrc)
    expect(src).not.toMatch(/NET_LEGEND/)
    expect(src).not.toMatch(/sheetState\.cells\[[^\]]*\]\??\.used/)
    expect(src).toContain('markerRowOf')
  })
  it('要地與任務區域：sites.sheet().markers 就是 areaView 的 markers（看過的；沒看過的 kind 是 unknown、不給）', async () => {
    const { e } = await inChute()
    const view = e.sites.area()!.markers
    expect(view.some((m) => m.kind === 'unknown')).toBe(true)
    const seen = view.filter((m) => m.kind !== 'unknown')
    const rows = e.sites.sheet()!.markers
    expect(rows.map((r) => r.id)).toEqual(seen.map((m) => m.id))
    for (const r of rows) {
      const m = seen.find((x) => x.id === r.id)!
      expect([r.name, r.kind, r.used, r.at]).toEqual([m.name ?? '', m.kind, m.used, [m.at.x, m.at.y]])
    }
  })
  it('固定子網：net.sheet().markers 就是 netrunView().markers（名字、種類、處理過了沒有）', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
    e.setAi({ useAi: false })
    expect(e.net.begin({ fixed: VAULT_NET })).toBeNull()
    const view = e.net.view()!.markers
    const rows = e.net.sheet()!.markers
    expect(view.some((m) => m.kind === 'unknown')).toBe(true)
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) {
      const m = view.find((x) => x.id === r.id)!
      expect(m.kind).not.toBe('unknown')
      expect([r.name, r.kind, r.used]).toEqual([m.name ?? '', m.kind, m.used])
    }
  })
})

describe('2 自動格：引擎標了 auto 而且 block 是 null，走上那一格就代按一次', () => {
  it('原始碼：SiteScreen 沒有寫死 sites.loot、sites.rest，改讀 GridUse.auto', () => {
    const src = code(siteScreenSrc)
    expect(src).not.toMatch(/sites\.loot|sites\.rest/)
    expect(src).toMatch(/\.auto\b/)
  })
  it('引擎的翻找格有 auto；hereItems 帶出去；入口那一格沒有 auto', async () => {
    const { e } = await inChute()
    expect(hereItems(e.sites.grid()).every((u) => !u.auto)).toBe(true)
    putAt(e, e.sites.sheet()!.scan.find((m) => m.mark === 'L')!.at)
    const use = hereItems(e.sites.grid()).find((u) => u.id.endsWith('loot'))
    expect(use).toMatchObject({ auto: true, reason: null })
  })
  it('掛載 SiteScreen、走上藏貨格：代按一次（報告是引擎的）；之後那一格灰掉，不再按；開畫面時站著不按', async () => {
    const { pinia, e } = await inChute()
    const h = mountHeadless(SiteScreen, {}, [pinia, router()])
    expect(h.errors).toEqual([])
    const n0 = e.state.reports.filter((x) => x.action === 'sites.loot').length
    putAt(e, e.sites.sheet()!.scan.find((m) => m.mark === 'L')!.at)
    for (let i = 0; i < 50 && e.state.reports.filter((x) => x.action === 'sites.loot').length === n0; i++) await new Promise((res) => setTimeout(res, 10))
    expect(e.state.reports.filter((x) => x.action === 'sites.loot').length).toBe(n0 + 1)
    expect(hereItems(e.sites.grid()).find((u) => u.id.endsWith('loot'))?.reason).toBe('已經翻過了。')
    // 走開再走回來：藏貨翻過了，block 不是 null，不代按
    const rest = e.sites.sheet()!.scan.find((m) => m.mark === 'R')?.at
    if (rest) {
      putAt(e, rest)
      await new Promise((res) => setTimeout(res, 30))
    }
    putAt(e, e.sites.sheet()!.scan.find((m) => m.mark === 'L')!.at)
    await new Promise((res) => setTimeout(res, 30))
    expect(e.state.reports.filter((x) => x.action === 'sites.loot').length).toBe(n0 + 1)
    h.unmount()
  })
})

describe('3 任務標記：街區只問一次，設施上的點也在裡面', () => {
  it('store 只問一次 questMarkers（不帶設施）；標記有 at', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true, quest: true } })).toEqual([])
    e.setAi({ useAi: false })
    expect(DEMO_QUEST_ON).toBeTruthy()
    const set = e.quest.markerSet()
    expect('byFacility' in set).toBe(false)
    const src = code(engineSrc)
    expect(src).not.toMatch(/facility:\s*f\.marker/)
    // 同一個任務點不會出現兩次
    const keys = set.block.map((m) => `${m.role}|${m.quest}|${m.node ?? ''}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('4 部位的說明：引擎的 hint.desc', () => {
  it('pickFlow 沒有第三個參數；選項的 hint 就是引擎給的', () => {
    const opt = { value: 'arm', label: '武裝臂', blocks: [], hint: { desc: '引擎說的' } }
    const action = { id: 'aim', target: 'foe', targets: [], picks: [{ key: 'hull_part', label: '部位', kind: 'choice', required: false, options: [opt, { value: 'leg', label: '腿', blocks: [] }] }] } as never
    const flow = pickFlow(action, { target: null, pick: {} })
    expect(flow.picks[0]!.options[0]!.hint).toEqual({ desc: '引擎說的' })
    expect(flow.picks[0]!.options[1]!.hint).toBeUndefined()
    expect(pickFlow.length).toBe(2)
    expect(code(engineSrc)).not.toMatch(/pickDesc|hullPartDesc/)
  })
})

describe('5 大修的逐件價', () => {
  it('每一件顯示 price；缺的寫「最便宜的一件 C$N」；沒有 price 的不顯示', () => {
    const need = (label: string) => ({ label, grade: 2, type: 'power' })
    const parts = [
      { need: need('電源'), by: 'part', id: 'p1', name: '電源 II', price: 200 },
      { need: need('致動器'), by: 'scrap', id: 's1', name: '殘件', price: 1500 },
      { need: need('機械神經元'), by: null, price: 300 },
      { need: need('板材（第 1 件）'), by: null },
    ] as never
    const rows = partRows(parts)
    expect(rows.map(partPriceText)).toEqual(['C$200', 'C$1,500', '最便宜的一件 C$300', null])
  })
})

// ---------------------------------------------------------------- 6 永晝園散場結算頁

const sample = (o: Rec = {}) => ({
  how: 'bell', layer: 3, max_layer: 3,
  sink: [{ id: 'pc', name: '露', from: 65, to: 71 }, { id: 'x', name: '小麥', from: 20, to: 20 }],
  got: [{ item: 'it_a', name: '沉積', qty: 2 }], lost: [], ...o,
})
const reportOf = (action: string, data: Rec) => ({ action, timeline: [{ layer: 'net', text: '散場', tag: action, data }], narration: { results: ['散場。'] } })

describe('6 散場結算頁', () => {
  it('settleOf 只認 evergleam.end 與 evergleam.close，讀報告 data', () => {
    expect(settleOf(reportOf('evergleam.close', sample()) as never)).toMatchObject({ how: 'bell', layer: 3, max_layer: 3 })
    expect(settleOf(reportOf('evergleam.end', sample({ how: 'clear' })) as never)?.how).toBe('clear')
    expect(settleOf(reportOf('evergleam.layer', sample()) as never)).toBeNull()
    expect(settleOf({ action: 'evergleam.close', timeline: [] } as never)).toBeNull()
  })
  it('頁面：怎麼結束、走到第 3 層、最深第 3 層、每個人沉溺 從 → 到（兩段 TrackBar）、帶走；沒有丟掉時不列那一段', async () => {
    const data = settleOf(reportOf('evergleam.close', sample()) as never)!
    const h = await render(createPinia(), EvergleamSettle, { data })
    const t = text(h)
    expect(t).toContain(SETTLE_HOW.bell)
    expect(t).toContain('第 3 層')
    expect(t).toContain('65 → 71')
    expect(t).toContain('沉積 ×2')
    expect(h).not.toContain('data-settle-lost')
    expect(h.match(/role="meter"/g)).toHaveLength(4)
    expect(h).toContain('data-settle-ok')
  })
  it('戰敗：有「丟掉」那一段', async () => {
    const data = settleOf(reportOf('evergleam.close', sample({ how: 'defeat', lost: [{ item: 'it_b', name: '電池', qty: 1 }] })) as never)!
    const h = await render(createPinia(), EvergleamSettle, { data })
    expect(h).toContain('data-settle-lost')
    expect(text(h)).toContain('電池')
    expect(text(h)).toContain(SETTLE_HOW.defeat)
  })
  it('引擎真的走一趟：敲出口鈴出來，store 記下結算（和引擎的 last 同一份）；按「好」關掉；讀檔回到那份報告不重開', async () => {
    const { e } = await enterYard()
    expect(e.evergleam.settled()).toBeNull()
    standOn(e, 'b')
    const r = await e.evergleam.use('evergleam.bell')
    expect(r.status, r.reason).toBe('applied')
    const s = e.evergleam.settled()!
    expect(s).toMatchObject({ how: 'bell', layer: 1 })
    expect(s.sink.length).toBeGreaterThan(0)
    const lastView = e.evergleam.view().last!
    expect(lastView).toMatchObject({ how: 'bell', layer: s.layer, max_layer: s.max_layer })
    expect(s.sink).toEqual(lastView.sink)
    expect(s.got).toEqual(lastView.got)
    expect(s.lost).toEqual(lastView.lost)
    e.evergleam.dismissSettled()
    expect(e.evergleam.settled()).toBeNull()
    // 讀檔：回到有這份報告的存檔，不重開
    const save = e.save()
    expect(e.load(save)).toBeNull()
    expect(e.evergleam.settled()).toBeNull()
  })
})

// ---------------------------------------------------------------- 7 車店與我的車

const sheet = {
  id: 'street', name: '街', size: [10, 4],
  layout: ['##########', '#FFF.....#', 'E.1....2.E', '##########'],
  cells: [
    { id: 'F1', at: [1, 1], mark: 'F', name: '車行' }, { id: 'F2', at: [2, 1], mark: 'F', name: '修車廠' }, { id: 'F3', at: [3, 1], mark: 'F', name: '雜貨店' },
    { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
  ],
  spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
}
const MAP = { id: 'm_v', kind: 'street', size: [10, 4], sheets: [sheet] }
const MAP2 = { id: 'm_v2', kind: 'street', size: [10, 4], sheets: [{ ...sheet, id: 'street2' }] }
const PACK = {
  id: 'vehicles_ui_test',
  content: {
    special_map: [MAP, MAP2],
    facility_type: [{ id: 'fac_vshop', name: '車行' }, { id: 'fac_garage', name: '修車廠' }, { id: 'fac_plain', name: '雜貨店' }],
    district: [{ id: 'd_a', name: '甲區', grade: 1, blocks: ['b_a'] }, { id: 'd_b', name: '乙區', grade: 1, blocks: ['b_b'] }],
    block: [
      { id: 'b_a', district: 'd_a', name: '甲街', kind: 'block', map: 'm_v', exits: {}, facilities: { F1: { type: 'fac_vshop', name: '車行' }, F2: { type: 'fac_garage', name: '修車廠' }, F3: { type: 'fac_plain', name: '雜貨店' } } },
      { id: 'b_b', district: 'd_b', name: '乙街', kind: 'block', map: 'm_v2', exits: {}, facilities: { F1: { type: 'fac_plain', name: '雜貨店' } } },
    ],
    vehicle: [
      { id: 'vh_t_bike', name: '測試機車', class: 'motorcycle', brand: 'br_t', grade: 1, price: 3000, trip_min: 20, cargo: 2, cover_hp: 20, seats: 2, traits: [{ id: 'narrow', text: '鑽得進巷子。' }] },
      { id: 'vh_t_sedan', name: '測試轎車', class: 'car', brand: 'br_t', grade: 2, price: 9000, trip_min: 30, cargo: 3, cover_hp: 45 },
    ],
    vehicle_mod: [
      { id: 'vm_t_fast', name: '渦輪', price: 1000, effect: { trip_mult: 0.5 }, desc: '開得快一倍。' },
      { id: 'vm_t_rack', name: '車頂架', price: 500, effect: { cargo_add: 2 } },
    ],
    vehicle_shop: [{ id: 'fac_vshop', sells: ['vh_t_bike', 'vh_t_sedan'], mods: ['vm_t_fast', 'vm_t_rack'] }],
    vehicle_rule: [{ id: 'default', repair_at: ['fac_garage'], district_mult: { d_b: 2 } }],
    item: [{ id: 'it_t_box', name: '箱子', desc: '一個箱子。', category: 'misc', grade: 1, size: 1, legal: 'free' }],
  },
} as unknown as ContentPack

function vstart(o: { rules?: Rec; money?: number; give?: string[] } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], ...(o.rules ? { rules: o.rules } : {}) })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const changes: unknown[] = [{ op: 'cred', delta: (o.money ?? 50_000) - e.money.cred }, { op: 'item', id: 'it_t_box', qty: 3 }, ...(o.give ?? []).map((id) => ({ op: 'vehicle.add', id, since: 0 }))]
  expect(e.commit({ summary: '給東西', changes: changes as never })).toBeNull()
  return { e, pinia }
}
const at = async (e: Eng, block: string, f: string) => expect((await e.world.arrive(block, f)).status).toBe('applied')
const oracle = (e: Eng) => {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const acc = (e: Eng) => e.money.cred
const minutes = (e: Eng) => toMinutes(e.state.time)
const count = (e: Eng, id: string) => e.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

describe('7 車店', () => {
  it('在車店：列這家賣的；買一台，帳戶照引擎扣；賣掉照引擎的賣回價加回來', async () => {
    const { e, pinia } = vstart()
    await at(e, 'b_a', 'F1')
    const v = e.vehicles.view()
    expect(v.shop?.vehicles.map((x) => x.id)).toEqual(['vh_t_bike', 'vh_t_sedan'])
    const h = await render(pinia, GarageDialog)
    expect(h).toContain('data-buy="vh_t_bike"')
    expect(text(h)).toContain('鑽得進巷子。')
    const before = acc(e)
    const r = e.vehicles.buy('vh_t_bike')
    expect(r.why).toBeNull()
    expect(acc(e)).toBe(before - 3000)
    const own = e.vehicles.view().owned
    expect(own).toHaveLength(1)
    const price = own[0]!.sell.price
    expect(price).toBe(vehiclesView(oracle(e).k, oracle(e).state).owned[0]!.sell.price)
    const mid = acc(e)
    expect(e.vehicles.sell(own[0]!.uid).why).toBeNull()
    expect(acc(e)).toBe(mid + price)
    expect(e.vehicles.view().owned).toHaveLength(0)
  })
  it('不在車店：車店分頁寫「要在車店。」；我的車分頁照樣能用', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    await at(e, 'b_a', 'F3')
    expect(e.vehicles.view().shop).toBeNull()
    const h = await render(pinia, GarageDialog)
    expect(h).toContain('data-need-shop')
    expect(text(h)).toContain('要在車店。')
    const mine = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(mine).toContain('data-car="v1"')
    expect(text(mine)).toContain('測試機車')
  })
  it('原因都是引擎的：錢不夠、不在店裡賣', async () => {
    const { e } = vstart({ money: 100, give: ['vh_t_bike'] })
    await at(e, 'b_a', 'F1')
    const why = e.vehicles.view().shop!.vehicles[0]!.why
    expect(why).toMatch(/^帳戶不夠：要 /)
    expect(e.vehicles.buy('vh_t_bike').why).toBe(why)
    await at(e, 'b_a', 'F3')
    expect(e.vehicles.sellBlock('v1')).toBe('要在車店。')
  })
})

describe('7 我的車', () => {
  it('選一台開、顯示引擎的一趟分鐘、後車廂 n／上限、掩體耐久、載不載得下機甲', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike', 'vh_t_sedan'] })
    const [a, b] = e.vehicles.view().owned
    expect(e.vehicles.view().active).toBe(a!.uid)
    expect(e.vehicles.pick(b!.uid).why).toBeNull()
    expect(e.vehicles.view().active).toBe(b!.uid)
    expect(e.state.reports.at(-1)!.action).toBe('vehicle.pick')
    const h = await render(pinia, GarageDialog, { tab: 'mine' })
    const t = text(h)
    expect(t).toContain(`${b!.trip} 分鐘`)
    expect(t).toContain('0／3 種')
    expect(t).toContain(String(b!.cover))
    expect(t).toContain('載得下機甲')
    expect(t).toContain('載不下機甲')
    expect(t).toContain('0／3')
  })
  it('後車廂：放進去、拿出來，背包的數量照引擎變；放不進去的原因是引擎的', async () => {
    const { e } = vstart({ give: ['vh_t_bike'] })
    expect(count(e, 'it_t_box')).toBe(3)
    expect(e.vehicles.stashBlock({ uid: 'v1', put: { item: 'it_t_box', qty: 2 } })).toBeNull()
    expect(e.vehicles.stashDo({ uid: 'v1', put: { item: 'it_t_box', qty: 2 } }).why).toBeNull()
    expect(count(e, 'it_t_box')).toBe(1)
    const rows = e.vehicles.stash('v1')!
    expect(rows).toEqual(stashView(oracle(e).k, oracle(e).state, 'v1'))
    expect(rows).toEqual([{ key: 'it_t_box', name: '箱子', qty: 2 }])
    expect(e.vehicles.stashDo({ uid: 'v1', take: { key: 'it_t_box', qty: 2 } }).why).toBeNull()
    expect(count(e, 'it_t_box')).toBe(3)
    expect(e.vehicles.stash('nope')).toBeNull()
    expect(e.vehicles.stashBlock({ uid: 'v1', take: { key: 'zzz', qty: 1 } })).toBe('後車廂裡沒有這種東西。')
  })
  it('資料不見的車標「這台車的資料不見了」，不能放只能拿', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    const ext = structuredClone(e.state.ext.vehicles as { owned: Array<Rec> })
    ext.owned.push({ uid: 'v9', id: 'vh_gone', since: 0, cargo: [{ id: 'it_t_box', qty: 1 }], mods: [] })
    ;(ext as unknown as { seq: number }).seq = 9
    expect(e.commit({ summary: '放一台壞的', changes: [{ op: 'ext', key: 'vehicles', value: ext }] as never })).toBeNull()
    const gone = e.vehicles.view().owned.find((o) => o.uid === 'v9')!
    expect(gone.missing).toBe(true)
    expect(ownedState(gone)).toBe('這台車的資料不見了')
    const h = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(text(h)).toContain('這台車的資料不見了')
    expect(e.vehicles.stashBlock({ uid: 'v9', put: { item: 'it_t_box', qty: 1 } })).toMatch(/資料不見/)
    expect(e.vehicles.stashBlock({ uid: 'v9', take: { key: 'it_t_box', qty: 1 } })).toBeNull()
  })
  it('打爛的：標「打爛了，要先修好」；站在修車廠按修理，帳戶照引擎扣、標記拿掉；不在修車廠灰掉', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_sedan'] })
    expect(e.commit({ summary: '打爛', changes: [{ op: 'vehicle.wreck', uid: 'v1' }] as never })).toBeNull()
    const w = e.vehicles.view().owned[0]!
    expect(w.wrecked).toBe(true)
    expect(ownedState(w)).toBe('打爛了，要先修好')
    let h = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(text(h)).toContain('打爛了，要先修好')
    expect(h).toContain('data-repair="v1"')
    expect(text(h)).toContain('修理（')
    await at(e, 'b_a', 'F3')
    expect(e.vehicles.repairBlock('v1')).toBe('要在修車廠。')
    await at(e, 'b_a', 'F2')
    expect(e.vehicles.repairHere()).toBe('fac_garage')
    const fee = e.vehicles.view().owned[0]!.repair.price
    expect(fee).toBeGreaterThan(0)
    const before = acc(e)
    expect(e.vehicles.repair('v1').why).toBeNull()
    expect(acc(e)).toBe(before - fee)
    expect(e.vehicles.view().owned[0]!.wrecked).toBe(false)
    h = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(text(h)).not.toContain('打爛了，要先修好')
  })
  it('改裝：在做改裝的店裝一個，n／3 變多、一趟的分鐘數照引擎變；拆掉之後變回來', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    const base = e.vehicles.view().owned[0]!
    expect(e.vehicles.modSlots()).toBe(3)
    expect(e.vehicles.modBlock({ uid: 'v1', add: 'vm_t_fast' })).toBe('要在車店。')
    await at(e, 'b_a', 'F1')
    const shopMod = e.vehicles.view().shop!.mods.find((m) => m.id === 'vm_t_fast')!
    expect(shopMod.price).toBe(1000)
    expect(effectText(shopMod.effect)).toBe('一趟的時間 ×0.5')
    const before = acc(e)
    expect(e.vehicles.mod({ uid: 'v1', add: 'vm_t_fast' }).why).toBeNull()
    expect(acc(e)).toBe(before - 1000)
    const after = e.vehicles.view().owned[0]!
    expect(after.mods.map((m) => m.id)).toEqual(['vm_t_fast'])
    expect(after.trip).toBe(Math.round(base.trip! * 0.5))
    let h = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(text(h)).toContain('1／3')
    expect(text(h)).toContain(`${after.trip} 分鐘`)
    expect(h).toContain('data-mod-remove="vm_t_fast"')
    expect(e.vehicles.mod({ uid: 'v1', remove: 'vm_t_fast' }).why).toBeNull()
    expect(e.vehicles.view().owned[0]!.trip).toBe(base.trip)
    h = await render(pinia, GarageDialog, { tab: 'mine' })
    expect(text(h)).toContain('0／3')
  })
  it('沒有 license_lock、養車費、拖車、自己修、二手的字', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    await at(e, 'b_a', 'F1')
    const t = text(await render(pinia, GarageDialog)) + text(await render(pinia, GarageDialog, { tab: 'mine' }))
    for (const w of ['license_lock', '養車費', '拖車', '自己修', '二手']) expect(t, w).not.toContain(w)
  })
})

describe('7 自己開車（CityDialog）', () => {
  it('有車時可以按；抵達之後人在那塊街區，時間照 driveQuote 走', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    await at(e, 'b_a', 'F3')
    const q = e.vehicles.driveQuote('b_b')!
    expect(q.minutes).toBe(40) // 20 分鐘 × 乙區 2 倍（引擎的 district_mult）
    expect(e.vehicles.driveBlock('b_b')).toBeNull()
    const h = await render(pinia, CityDialog, { block: 'b_b' })
    expect(h).toContain('data-drive-go')
    expect(text(h)).toContain('40 分鐘')
    expect(text(h)).toContain('測試機車')
    const t0 = minutes(e)
    const r = await e.vehicles.drive('b_b')
    expect(r.status, r.reason).toBe('applied')
    expect(e.world.view().block?.id).toBe('b_b')
    expect(minutes(e) - t0).toBe(q.minutes)
    expect(e.state.reports.slice(-2).map((x) => x.action)).toEqual(['vehicle.drive', 'vehicle.drive'])
  })
  it('沒有車：灰掉，原因「你沒有車。」', async () => {
    const { e, pinia } = vstart()
    expect(e.vehicles.driveBlock('b_b')).toBe('你沒有車。')
    const h = await render(pinia, CityDialog, { block: 'b_b' })
    expect(text(h)).toContain('你沒有車。')
    expect(h).toMatch(/data-drive-go[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-drive-go/)
    expect((await e.vehicles.drive('b_b')).reason).toBe('你沒有車。')
  })
  it('存檔規則關掉快速移動：灰掉', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'], rules: { fastTravel: false } })
    const why = e.vehicles.driveBlock('b_b')
    expect(why).toBe('存檔規則關掉了快速移動，不能開車過去。')
    expect(text(await render(pinia, CityDialog, { block: 'b_b' }))).toContain(why!)
  })
  it('開的那一台打爛了：灰掉，原因是引擎的', async () => {
    const { e, pinia } = vstart({ give: ['vh_t_bike'] })
    expect(e.commit({ summary: '打爛', changes: [{ op: 'vehicle.wreck', uid: 'v1' }] as never })).toBeNull()
    const why = e.vehicles.driveBlock('b_b')
    expect(why).toMatch(/打爛/)
    expect(text(await render(pinia, CityDialog, { block: 'b_b' }))).toContain(why!)
  })
  it('原始碼：兩個畫面沒有 NO_CAR、upkeep、license_lock；背包與城市地圖各有「我的車」', () => {
    for (const src of [garageSrc, citySrc]) {
      const c = code(src)
      expect(c).not.toMatch(/NO_CAR|upkeep|license_lock|Math\.random/)
    }
    expect(citySrc).not.toContain('自己的車還沒有接上引擎')
    expect(citySrc).toContain('我的車')
    expect(bagSrc).toContain("tab: 'mine'")
  })
})

describe('7 資料與存檔', () => {
  it('data/vehicles.ts 不存在；game store 沒有 vehicles 與 wrecked；舊存檔的這兩個欄位略過', async () => {
    const files = import.meta.glob('../../src/data/vehicles.ts')
    expect(Object.keys(files)).toEqual([])
    setActivePinia(createPinia())
    const g = useGame()
    expect('vehicles' in g).toBe(false)
    expect('wrecked' in g).toBe(false)
    expect(g.serialize()).not.toHaveProperty('vehicles')
    expect(g.serialize()).not.toHaveProperty('wrecked')
    g.hydrate({ vehicles: ['veh_street:used'], wrecked: ['veh_street'] })
    expect('vehicles' in g).toBe(false)
    expect(code(gameSrc)).not.toMatch(/\bwrecked\s*=\s*ref|\bvehicles\s*=\s*ref/)
  })
  it('兩份例外清單沒有 GarageDialog 與 vehicles.ts', () => {
    expect(firstTestSrc).not.toMatch(/GarageDialog|data\/vehicles/)
    expect(afterTestSrc).not.toMatch(/GarageDialog|data\/vehicles/)
  })
  it('整個 ui/src 掃 Math.random：只剩彈幕、Hint、直播畫面的抖動、開新局隨機名字', () => {
    const files = import.meta.glob(['../../src/**/*.ts', '../../src/**/*.vue', '!../../src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const hits = Object.entries(files).filter(([, src]) => /Math\.random/.test(code(src))).map(([f]) => f.replace('../../src/', '')).sort()
    expect(hits).toEqual(['components/Hint.vue', 'components/combat/Danmaku.vue', 'lib/liveView.ts', 'screens/NewGameScreen.vue'])
  })
})

describe('7 示意模式', () => {
  it('開新局：示意模式有一台普通的街車（沒打爛）；不是示意模式沒有車', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
    const v = e.vehicles.view()
    expect(v.owned.map((o) => [o.id, o.wrecked, o.missing])).toEqual([[DEMO_STREET, false, false]])
    expect(v.active).toBe(v.owned[0]!.uid)
    const p2 = createPinia()
    setActivePinia(p2)
    const plain = useEngine()
    expect(plain.newGame({ seed: 5, draft: DRAFT })).toEqual([])
    expect(plain.vehicles.view().owned).toEqual([])
  })
  it('示意的車店在修車廠（設施種類與機甲整備同一種）；顯示用的特性字來自 traits', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
    expect(DEMO_VEHICLE_SHOP).toBe('fac_mech_shop')
    const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
    expect(g.load(e.save())).toBeNull()
    expect(traitLines([{ text: '一句' }, { desc: '二句' }, {}])).toEqual(['一句', '二句'])
  })
})

// ---------------------------------------------------------------- 8 難度

describe('8 難度', () => {
  it('difficulty.ts 沒有規則函式；數字 import 引擎', () => {
    for (const name of ['scaleEnemy', 'prPoints', 'dcWith', 'applyDifficulty', 'tableFor']) expect(difficultySrc, name).not.toMatch(new RegExp(`export (function|const) ${name}\\b`))
    for (const name of ['DIFFICULTY_ENEMY_COEF', 'DIFFICULTY_DC_OFFSET', 'DIFFICULTY_PR_OFFSET', 'CUSTOM_COEF_RANGE', 'CUSTOM_DC_OFFSET_RANGE', 'CUSTOM_PR_OFFSET_RANGE']) expect(difficultySrc, name).toContain(name)
  })
  it('自訂難度存進引擎的 rules：enemyCoef 與 prOffset 與 dcOffset', () => {
    const t = copyPreset('困難')
    t.boss.hp = 2
    t.low3.dmg = 1.7
    t.pr = 2
    t.dc = -3
    const r = rulesFromUi({ difficulty: '自訂', customDiff: t })
    expect(r).toMatchObject({ difficulty: 'custom', dcOffset: -3, prOffset: 2 })
    expect((r.enemyCoef as { boss: { hp: number }; minions: Array<{ dmg: number }> }).boss.hp).toBe(2)
    expect((r.enemyCoef as { minions: Array<{ dmg: number }> }).minions[1]!.dmg).toBe(1.7)
    setActivePinia(createPinia())
    const e = useEngine()
    e.newGame({ seed: 7, rules: r })
    expect(e.state.rules).toMatchObject({ difficulty: 'custom', dcOffset: -3, prOffset: 2 })
    expect(e.state.rules.enemyCoef.boss.hp).toBe(2)
    expect(e.state.rules.enemyCoef.minions[1]!.dmg).toBe(1.7)
  })
  it('預設難度不送係數', () => {
    expect(rulesFromUi({ difficulty: '困難', customDiff: copyPreset('普通') })).toEqual({ difficulty: 'hard' })
  })
})

// ---------------------------------------------------------------- 6 的輔助（歸在這裡，避免上面的段落太長）

type Sheet = { id: string; cells?: Array<{ id: string; mark: string; at: [number, number] }> }
type Inst = { gen?: { map: { sheets: Sheet[] } } }
type St = { maps: { at: { map: string; sheet: string; x: number; y: number }; instances: Record<string, Inst> } }
const st = (e: Eng) => e.state as unknown as St
const sheetNow = (e: Eng): Sheet => st(e).maps.instances[st(e).maps.at.map]!.gen!.map.sheets.find((s) => s.id === st(e).maps.at.sheet)!
const cells = (e: Eng, mark: string) => (sheetNow(e).cells ?? []).filter((c) => c.mark === mark)
function standOn(e: Eng, mark: string): void {
  const c = cells(e, mark)[0]!.at
  const a = st(e).maps.at
  expect(e.commit({ summary: '站過去', action: 'evergleam.test', changes: [{ op: 'map.at', to: { map: a.map, sheet: a.sheet, x: c[0], y: c[1] } }] as never })).toBeNull()
}
async function fightOut(e: Eng): Promise<string> {
  for (let i = 0; i < 3000 && e.battleOptions()?.waiting !== 'over'; i++) if (e.battleNext({ anyone: true }).status !== 'applied') break
  expect(e.battleOptions()?.waiting).toBe('over')
  const outcome = e.state.battle?.result?.outcome ?? ''
  expect((await e.finishBattle()).status).toBe('applied')
  return outcome
}
async function walkTo(e: Eng, to: [number, number]): Promise<void> {
  for (let i = 0; i < 6; i++) {
    const r = e.net.walk(to)
    if (r.ok) return
    if (!e.inBattle) throw new Error(r.reason ?? '走不到。')
    expect(await fightOut(e)).toBe('win')
  }
}
/** 從門町走進永晝園（沉溺 65）：潛入 → 深海海域走完 → 去群落 → 園門（和 M6-ui-evergleam 的測試同一條路） */
async function enterYard(): Promise<{ e: Eng; pinia: Pinia }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true, sink: true } })).toEqual([])
  e.setAi({ useAi: false })
  const { DIVE_SHOP } = await import('../../src/data/demo/net')
  const s = e.world.entry<{ block: string; facility: string }>('shop', DIVE_SHOP)!
  expect((await e.world.arrive(s.block, s.facility)).status).toBe('applied')
  expect((await e.dive.enter()).status).toBe('applied')
  const run = { id: 'd1', since: 0, depth: 1, seas: ['sea_1'], sea: 'sea_1', state: 'calm', layer: 2, boss: null, float1: false, seed: 7, pending: 'current' }
  expect(e.commit({ summary: '測試', action: 'deep.test', changes: [{ op: 'ext', key: 'deep', value: { seq: 1, run } }] as never })).toBeNull()
  expect((await e.deep.use('deep.colony')).status).toBe('applied')
  await walkTo(e, e.colony.view()!.doors[0]!.at)
  const r = await e.evergleam.use('evergleam.enter:welcome')
  expect(r.status, r.reason).toBe('applied')
  return { e, pinia }
}
