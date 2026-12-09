// 驗收測試：dev/work/M5-ui-away-shop.md（cpp-ui）。名冊的派工、帳單裡的派工與店面、家園的店面分頁、打工對話框的「在自己的店工作」、角色頁的親衛隊接上引擎。
// 內容用測試自帶的最小假資料：一條街（兩個住處設施）、三張版面（二級一張圖、三級兩張圖：樓上與一樓店面）、三位名冊上的行者；用引擎真的 away、home、roster、bills、idol；
// 畫面用 Vue 的伺服器端渲染轉成 HTML 來檢查；數字拿另一個獨立的引擎（讀同一份存檔）直接呼叫引擎函式來比。

import { useUi } from '../../src/stores/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { awayChance, awayView, assignBlocks } from '@engine/src/features/away'
import { billPreview } from '@engine/src/features/bills'
import { idolView } from '@engine/src/features/idol'
import { incomeLineId, readHome, shopKinds, shopView } from '@engine/src/features/home'
import { joinChanges, musterBlocks } from '@engine/src/features/roster'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import HomeScreen from '../../src/screens/MainScreen.vue'
import RosterDialog from '../../src/dialogs/RosterDialog.vue'
import BillsDialog from '../../src/dialogs/BillsDialog.vue'
import WorkDialog from '../../src/dialogs/WorkDialog.vue'
import CharacterDialog from '../../src/dialogs/CharacterDialog.vue'
import AwayMenu from '../../src/components/away/AwayMenu.vue'
import AwayLast from '../../src/components/away/AwayLast.vue'
import ShopPanel from '../../src/components/home/ShopPanel.vue'
import ShiftBox from '../../src/components/home/ShiftBox.vue'
import GuardPanel from '../../src/dialogs/character/GuardPanel.vue'
import { estimateRows, kindCards } from '../../src/lib/shopView'
import { lastText, termsText } from '../../src/lib/awayView'
import { useOptions } from '../../src/lib/homeView'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import homeBoardSrc from '../../src/lib/useHomeBoard.ts?raw'
import homeMapSrc from '../../src/components/home/HomeMapPane.vue?raw'
import homeSideSrc from '../../src/components/home/HomeSidePane.vue?raw'
const homeSrc = homeBoardSrc + homeMapSrc + homeSideSrc
import awayViewSrc from '../../src/lib/awayView.ts?raw'
import shopViewSrc from '../../src/lib/shopView.ts?raw'
import menuSrc from '../../src/components/away/AwayMenu.vue?raw'
import shopPanelSrc from '../../src/components/home/ShopPanel.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>

// ---- 內容 ----

const UP = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#...........#', '#...........#', '#############']
const UPZ = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#...........#', '#...........#', '#############']
const SHOPL = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const SHOPZ = ['#############', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#...........#', '#############']
const ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }
const homeMap2: Rec = { id: 'home_l2', kind: 'home', size: [13, 8], rooms: ROOMS, sheets: [{ id: 'up', name: '二級', size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }] }
const homeMap3: Rec = {
  id: 'home_l3', kind: 'home', size: [13, 8], rooms: { ...ROOMS, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } },
  sheets: [
    { id: 'up', name: '樓上', size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }], links: [{ at: [[6, 6]], to: 'shop', land: [6, 5] }] },
    { id: 'shop', name: '一樓', size: [13, 8], layout: SHOPL, zones: SHOPZ, links: [{ at: [[6, 6]], to: 'up', land: [6, 5] }] },
  ],
}
const STREET: Rec = {
  id: 'm_street', kind: 'block', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '四號塔的單位' }, { id: 'F2', at: [3, 1], mark: 'F', name: '另一間公寓' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK: ContentPack = {
  id: 'away_shop_ui_test',
  content: {
    special_map: [structuredClone(STREET), structuredClone(homeMap2), structuredClone(homeMap3)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '另一間公寓' } } }],
    residence: [
      { id: 'r_up', name: '四號塔的單位', district: 'hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 3, rent: 100, conceal: 1, layouts: { 2: 'home_l2', 3: 'home_l3' }, shop_ok: ['bar', 'workshop'] },
    ],
    item: [],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const ANN = makeActor({ id: 'r_ann', name: '安', role: 'npc', skills: { negotiate: 3, streetwise: 2, stealth: 1, perform: 1 } })
const BOB = makeActor({ id: 'r_bob', name: '鮑', role: 'npc', skills: { negotiate: 1, streetwise: 1 } })

type Eng = ReturnType<typeof useEngine>
interface Opts { level3?: boolean; shopOpen?: boolean; roster?: boolean }

/** 開一局：租下 r_up、（level3 時升到三級）、站在它的設施上；名冊上有安與鮑 */
async function setup(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  // NPC 的日子（nl_poached）會在跨週時把忠誠低的 r_ann 挖走（引擎行為正確，不是這個測試要看的）：把「幾天擲一次」關掉（0）
  expect((await e.people.setLifeSettings({ npcLifeEvery: 0 })).status).toBe('applied')
  e.ledger([{ op: 'cred', delta: 200000 - e.money.cred }, { op: 'cash', delta: 5000 - e.money.cash }])
  expect((await e.home.rent('r_up')).status).toBe('applied')
  if (o.level3) {
    const h = structuredClone(readHome(e.state))
    h.bases.r_up!.level = 3
    expect(e.commit({ summary: '升到三級', changes: [{ op: 'ext', key: 'home', value: h }] as never })).toBeNull()
  }
  expect((await e.world.arrive('b_hive', 'F1')).status).toBe('applied')
  if (o.roster !== false) {
    expect(e.commit({ summary: '兩位行者', changes: [{ op: 'actor.add', actor: ANN }, { op: 'actor.add', actor: BOB }] as never })).toBeNull()
    for (const id of ['r_ann', 'r_bob']) expect(e.commit({ summary: `${id}進名冊`, changes: joinChanges(oracle(e).k, e.state, id, {}) })).toBeNull()
  }
  if (o.shopOpen) expect((await e.shop.open({ base: 'r_up', kind: 'bar' })).status).toBe('applied')
  return { pinia, e }
}
/** 另一個獨立的引擎讀同一份存檔 */
function oracle(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/home', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = { entryId: 1 }): Promise<string> {
  const r = router()
  await r.push('/home')
  await r.isReady()
  if (comp === HomeScreen) useUi(pinia).homeOpen = true
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const crossMonday = (e: Eng) => e.ledger([{ op: 'time', minutes: 8 * 1440 }])
const minutesOf = (e: Eng) => toMinutes(e.state.time)

beforeEach(() => setActivePinia(createPinia()))

// ---- 名冊的派工 ----

describe('名冊的派工', () => {
  it('派工的選單等於引擎的 awayView：每件事、每個等級的成功率與預估的錢', async () => {
    const { pinia, e } = await setup()
    const g = oracle(e)
    const v = e.away.view()
    expect(v).toEqual(awayView(g.k, g.state))
    const ann = v.rows.find((r) => r.who === 'r_ann')!
    expect(ann.jobs.length).toBeGreaterThan(0)
    const gig = ann.jobs.find((j) => j.id === 'small_gig')!
    expect(gig.graded).toBe(true)
    const dom = clean(await html(pinia, AwayMenu, { who: 'r_ann' }))
    for (const j of ann.jobs) expect(dom).toContain(`data-away-job="${j.id}"`)
    for (const r of gig.rows) {
      expect(dom).toContain(`data-away-pick="small_gig:${r.grade}"`)
      const c = awayChance(g.k, g.state, 'r_ann', 'small_gig', r.grade)!
      expect(r.chance).toBe(c.chance)
      expect(r.mine_full).toBe(c.money.success.mine)
    }
    expect(text(dom)).toContain(`${Math.round(gig.rows[0]!.chance)}%`)
    expect(e.away.chance('r_ann', 'small_gig', 1)).toEqual(awayChance(g.k, g.state, 'r_ann', 'small_gig', 1))
  })

  it('派出去之後那張卡顯示「在派工（週一回來）」、標題旁邊寫派出去幾人、召集選不到他（原因是引擎的）', async () => {
    const { pinia, e } = await setup()
    expect(text(await html(pinia, RosterDialog))).toContain('這一週派出去 0 人')
    expect((await e.away.assign({ who: 'r_ann', job: 'small_gig', grade: 1 })).status).toBe('applied')
    const v = e.away.view()
    expect(v.rows.find((r) => r.who === 'r_ann')!.out).toMatchObject({ job: 'small_gig', grade: 1 })
    const dom = clean(await html(pinia, RosterDialog))
    expect(text(dom)).toContain('在派工（週一回來）')
    expect(text(dom)).toContain('這一週派出去 1 人')
    expect(dom).toContain('data-away-out')
    // 已經派出去的卡上是「叫回來」，不是「派工」
    expect(dom).toContain('data-recall="r_ann"')
    expect(dom).not.toContain('data-away="r_ann"')
    expect(dom).toContain('data-away="r_bob"')
    const g = oracle(e)
    const blocks = musterBlocks(g.k, g.state, { party: ['r_ann'] })
    expect(blocks.length).toBeGreaterThan(0)
    expect(blocks.join('')).toContain('安')
  })

  it('灰掉的帶引擎的原因：同一個人一週一件、派出去之後再派被擋下', async () => {
    const { pinia, e } = await setup()
    expect((await e.away.assign({ who: 'r_ann', job: 'small_gig', grade: 1 })).status).toBe('applied')
    const again = await e.away.assign({ who: 'r_ann', job: 'small_gig', grade: 1 })
    expect(again.status).toBe('refused')
    const g = oracle(e)
    expect(again.reason).toBe(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 1)[0])
    expect(e.away.blocks('r_ann', 'small_gig', 1)).toEqual(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 1))
    const dom = text(await html(pinia, AwayMenu, { who: 'r_ann' }))
    for (const b of e.away.view().rows.find((r) => r.who === 'r_ann')!.blocks) expect(dom).toContain(b)
  })

  it('叫回來要先確認（元件有確認的一步，按鈕本身不送）；確認之後狀況恢復、這一週的選單是灰的、不能再派', async () => {
    expect(rosterSrc).toMatch(/data-recall-confirm/)
    expect(rosterSrc).toMatch(/data-recall=.*@click="recalling = recalling === m\.id \? null : m\.id"/)
    const { pinia, e } = await setup()
    expect((await e.away.assign({ who: 'r_ann', job: 'small_gig', grade: 1 })).status).toBe('applied')
    expect(e.away.recallBlock('r_ann')).toBeNull()
    expect((await e.away.recall('r_ann')).status).toBe('applied')
    const row = e.away.view().rows.find((r) => r.who === 'r_ann')!
    expect(row.out).toBeNull()
    expect(row.can).toBe(false)
    expect(row.blocks.join('')).toContain('這一週')
    expect(row.jobs.every((j) => j.block !== null || row.blocks.length > 0)).toBe(true)
    const dom = clean(await html(pinia, RosterDialog))
    expect(text(dom)).not.toContain('在派工（週一回來）')
    expect(e.away.recallBlock('r_ann')).toBeTruthy()
  })

  it('篩選多一個「在派工」；契約人那一列沒有出場費，寫照契約分帳（他拿幾成）', async () => {
    expect(rosterSrc).toContain("'在派工'")
    expect(termsText({ terms: { label: '契約人', fee_share: 0.4 } })).toBe('照契約分帳（他拿 40%）')
    expect(termsText({ terms: null })).toBeNull()
    const { pinia } = await setup()
    expect(text(await html(pinia, AwayMenu, { who: 'r_ann' }))).toContain('出場費')
  })
})

// ---- 上一週的結果與帳單 ----

describe('過了週一', () => {
  it('「上一週的結果」有那個人的一列、數字等於引擎的 last；帳單的收入有他那一筆', async () => {
    const { pinia, e } = await setup()
    expect((await e.away.assign({ who: 'r_ann', job: 'small_gig', grade: 1 })).status).toBe('applied')
    // 派出去的那一週：帳單預覽的收入裡有「派工：安」
    const pre = billPreview(oracle(e).k, oracle(e).state)
    const line = pre.lines.find((l) => l.id === 'away:r_ann')!
    expect(line.kind).toBe('income')
    expect(line.name).toContain('派工')
    expect(line.name).toContain('安')
    const bills = clean(await html(pinia, BillsDialog))
    expect(bills).toContain('data-income="away:r_ann"')
    expect(text(bills)).toContain('派工：安')
    expect(crossMonday(e)).toBeNull()
    const g = oracle(e)
    const last = awayView(g.k, g.state).last
    expect(last).toHaveLength(1)
    expect(e.away.view().last).toEqual(last)
    const r = last[0]!
    const dom = clean(await html(pinia, AwayLast))
    expect(dom).toContain('data-last-row="r_ann"')
    const t = text(dom)
    expect(t).toContain(`擲 ${r.roll}（合計 ${r.total}）對 DC ${r.dc}`)
    expect(t).toContain(lastText(r).outcome)
    // 結算那一份帳單報告有他那一筆
    const settle = e.state.reports.filter((x) => x.action === 'bill.settle').at(-1)!
    const lines = settle.timeline.filter((b) => b.tag === 'bill.line').map((b) => b.data as Rec)
    expect(lines.some((l) => l.id === 'away:r_ann' && l.kind === 'income')).toBe(true)
    // 他回來了：狀況恢復、可以再派
    expect(e.away.view().rows.find((x) => x.who === 'r_ann')!.out).toBeNull()
  })

  it('沒有人派工時不顯示「上一週」那一條', async () => {
    const { pinia } = await setup()
    expect(clean(await html(pinia, AwayLast))).not.toContain('data-away-last')
  })
})

// ---- 店面 ----

describe('店面的分頁', () => {
  it('二級時分頁不出現；三級沒開店時分頁出現，面板是開店的面板：種類的灰與原因等於 shopKinds', async () => {
    {
      const { pinia } = await setup()
      await Promise.resolve()
      expect(clean(await html(pinia, HomeScreen, {}))).not.toMatch(/role="tab"[^>]*>\s*店面/)
    }
    const { pinia, e } = await setup({ level3: true })
    expect(clean(await html(pinia, HomeScreen, {}))).toMatch(/role="tab"[^>]*>\s*店面/)
    const g = oracle(e)
    const kinds = shopKinds(g.k, g.state, 'r_up')
    expect(e.shop.kinds('r_up')).toEqual(kinds)
    const dom = clean(await html(pinia, ShopPanel, { base: 'r_up' }))
    expect(dom).toContain('data-kind="bar"')
    for (const k of kinds) {
      expect(dom).toContain(`data-kind="${k.id}"`)
      if (!k.ok) expect(text(dom)).toContain(k.why!)
    }
    expect(kinds.some((k) => !k.ok)).toBe(true)
    expect(kinds.find((k) => k.id === 'bar')!.ok).toBe(true)
    const cards = kindCards(kinds, e.shop.kindTable(), (id) => id)
    expect(cards.find((c) => c.id === 'bar')!.base).toBe(600)
  })

  it('開店先確認（面板有確認的一步）；開了之後預估的營收等於 shopView，式子的每一項都在', async () => {
    expect(shopPanelSrc).toMatch(/data-open-confirm/)
    const { pinia, e } = await setup({ level3: true })
    const before = e.money.cred
    expect((await e.shop.open({ base: 'r_up', kind: 'bar' })).status).toBe('applied')
    expect(e.money.cred).toBeLessThan(before)
    const g = oracle(e)
    const v = shopView(g.k, g.state, 'r_up')!
    expect(e.shop.view('r_up')).toEqual(v)
    const dom = clean(await html(pinia, ShopPanel, { base: 'r_up' }))
    for (const row of estimateRows(v)) expect(dom).toContain(`data-est="${row.key}"`)
    expect(text(dom)).toContain(String(v.estimate.plan.basic))
    expect(text(dom)).toContain(v.name)
    // 沒有店長、你也沒待滿一班：不營業
    expect(v.estimate.plan.operating).toBe(false)
    expect(dom).toContain('data-shop-closed')
    expect(e.shop.openBlock({ base: 'r_up', kind: 'bar' })).toBeTruthy()
  })

  it('店長：換成名冊上的人之後他算派出去了（busy）、預估的營收有了檢定的機率；雇來的與放走的原因都是引擎的', async () => {
    const { pinia, e } = await setup({ level3: true, shopOpen: true })
    const g0 = oracle(e)
    expect(e.shop.managerBlock({ base: 'r_up', npc: 'r_ann' })).toBeNull()
    expect((await e.shop.setManager({ base: 'r_up', npc: 'r_ann' })).status).toBe('applied')
    const g = oracle(e)
    const v = shopView(g.k, g.state, 'r_up')!
    expect(v.manager).toMatchObject({ kind: 'roster', npc: 'r_ann' })
    expect(v.estimate.plan.operating).toBe(true)
    expect(v.estimate.roll).not.toBeNull()
    expect(e.shop.view('r_up')).toEqual(v)
    const dom = clean(await html(pinia, ShopPanel, { base: 'r_up' }))
    for (const d of ['critical', 'success', 'fail', 'fumble']) expect(dom).toContain(`data-odds="${d}"`)
    expect(dom).toContain('data-manager')
    // 名冊上這個人現在在派工那邊也是 busy：派不出去
    expect(e.away.view().rows.find((r) => r.who === 'r_ann')!.can).toBe(false)
    void g0
    expect(e.shop.managerBlock({ base: 'r_up', clear: true })).toBeNull()
  })

  it('三級的地圖有兩張圖：店面分頁開著時畫一樓（前場與後場），站在家具旁邊的入口 shop 在「這裡」列出', async () => {
    const { e } = await setup({ level3: true, shopOpen: true })
    expect(e.shop.sheet('r_up')).toBe('shop')
    expect(e.shop.hereBase()).toBe('r_up')
    const layout = e.home.layout('r_up')!
    expect(layout.sheets.map((s) => s.id)).toEqual(['up', 'shop'])
    expect(Object.values(layout.rooms).map((r) => r.name)).toEqual(expect.arrayContaining(['前場', '後場']))
    expect(homeSrc).toContain("sideTab.value === 'shop' ? shopSheet.value")
    // hereUses 的 shop 入口：開店面的分頁
    const opts = useOptions([{ id: 'shop', furniture: null, item: null, name: '店面' }], { reason: () => null, run: () => {} })
    expect(opts).toHaveLength(1)
    expect(opts[0]!.name).toBe('在自己的店工作')
  })

  it('在自己的店工作一班：時間過了、這一週的班數 +1、預估的營收跟著變；時數選項是引擎的', async () => {
    const { pinia, e } = await setup({ level3: true, shopOpen: true })
    const v0 = e.shop.view('r_up')!
    expect(v0.hours).toEqual([2, 4, 6, 8])
    expect(v0.week.shifts).toBe(0)
    expect(e.shop.shiftBlock(8, 'r_up')).toBeNull()
    const t0 = minutesOf(e)
    expect((await e.shop.shift(8, 'r_up')).status).toBe('applied')
    expect(minutesOf(e) - t0).toBeGreaterThanOrEqual(480)
    const v1 = e.shop.view('r_up')!
    expect(v1.week.minutes).toBe(480)
    expect(v1.week.shifts).toBeGreaterThanOrEqual(1)
    expect(v1.estimate.plan.bonus).toBeGreaterThan(v0.estimate.plan.bonus)
    expect(v1.estimate.plan.operating).toBe(true)
    const g = oracle(e)
    expect(v1).toEqual(shopView(g.k, g.state, 'r_up'))
    const dom = clean(await html(pinia, ShiftBox, { base: 'r_up' }))
    for (const h of v1.hours) expect(dom).toContain(`data-shift-hours="${h}"`)
    expect(text(dom)).toContain('小時')
  })

  it('打工的對話框在自己的店裡多列「在自己的店工作」；不在自己的店就沒有', async () => {
    const { pinia, e } = await setup({ level3: true, shopOpen: true })
    expect(clean(await html(pinia, WorkDialog))).toContain('data-own-shop')
    expect((await e.world.arrive('b_hive', 'F2')).status).toBe('applied')
    expect(clean(await html(pinia, WorkDialog))).not.toContain('data-own-shop')
    const { pinia: p2 } = await setup({ level3: true })
    expect(clean(await html(p2, WorkDialog))).not.toContain('data-own-shop')
  })

  it('帳單：開了店、店長在、經過週一之後營收那一列有「?」的式子；週帳單預覽有店面的一列', async () => {
    const { pinia, e } = await setup({ level3: true, shopOpen: true })
    expect((await e.shop.setManager({ base: 'r_up', npc: 'r_ann' })).status).toBe('applied')
    const g = oracle(e)
    const pre = billPreview(g.k, g.state)
    const id = incomeLineId({ id: 'r_up' })
    expect(pre.lines.some((l) => l.id === id)).toBe(true)
    const dom = clean(await html(pinia, BillsDialog))
    expect(dom).toContain(`data-income="${id}"`)
    expect(dom).toContain('data-bill-detail')
    expect(Object.keys(e.shop.lineViews())).toContain(id)
    expect(crossMonday(e)).toBeNull()
    const last = e.shop.view('r_up')!.last!
    expect(last.week).toBeGreaterThanOrEqual(1)
  })
})

// ---- 親衛隊 ----

describe('親衛隊', () => {
  const makeIdol = (e: Eng) => e.commit({ summary: '偶像', changes: [{ op: 'actor.ext', id: e.state.pc!, key: 'paths', value: [{ path: 'idol', slot: 'main', tier: 1 }] }] as never })
  const setPop = (e: Eng, v: number) => e.ledger([{ op: 'meter', kind: 'popularity', key: e.state.pc!, set: v } as never])

  it('人氣 19 不顯示、20 顯示；顯示的數字等於 idolView', async () => {
    const { pinia, e } = await setup({ roster: false })
    expect(makeIdol(e)).toBeNull()
    expect(setPop(e, 19)).toBeNull()
    expect(clean(await html(pinia, GuardPanel, {}))).not.toContain('data-guard')
    expect(setPop(e, 20)).toBeNull()
    const g = oracle(e)
    const v = idolView(g.k, g.state)
    expect(e.idol.view()).toEqual(v)
    const dom = clean(await html(pinia, GuardPanel, {}))
    expect(dom).toContain('data-guard')
    expect(text(dom)).toContain(v.look)
    expect(text(dom)).toContain(`${v.uses.left}／${v.uses.max}`)
    expect(dom).toContain('data-guard-use="ask"')
    expect(dom).toContain('data-guard-use="errand"')
    // 角色頁的左邊卡片有它
    expect(clean(await html(pinia, CharacterDialog, { entryId: 1, tab: 'sum' }))).toContain('data-guard')
  })

  it('次數用完按鈕灰掉（原因是引擎的 guardBlocks）；動用一次之後剩的次數少一', async () => {
    const { e } = await setup({ roster: false })
    expect(makeIdol(e)).toBeNull()
    expect(setPop(e, 20)).toBeNull()
    const v0 = e.idol.view()!
    expect(v0.uses.left).toBe(1)
    const ask = v0.jobs.find((j) => j.id === 'ask')!
    expect(ask.can).toBe(true)
    expect((await e.idol.useGuard('ask')).status).toBe('applied')
    const v1 = e.idol.view()!
    expect(v1.uses.left).toBe(0)
    const ask1 = v1.jobs.find((j) => j.id === 'ask')!
    expect(ask1.can).toBe(false)
    expect(ask1.why).toBeTruthy()
    const again = await e.idol.useGuard('ask')
    expect(again.status).toBe('refused')
  })
})

// ---- 示意包 ----

describe('示意包', () => {
  it('四號塔的單位可以升到三級、三級有一樓店面那張圖；示意名冊有人可以派', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 11, draft: DRAFT as never, demo: { on: true, home: true } })
    e.setAi({ useAi: false })
    const b = e.home.bases()[0]!
    expect(b).toMatchObject({ id: 'res_hive_unit', level: 2, max_level: 3 })
    expect(e.shop.sheet('res_hive_unit')).toBeNull()
    const h = structuredClone(readHome(e.state))
    h.bases.res_hive_unit!.level = 3
    expect(e.commit({ summary: '升到三級', changes: [{ op: 'ext', key: 'home', value: h }] as never })).toBeNull()
    expect(e.shop.sheet('res_hive_unit')).toBe('shop')
    expect(e.home.layout('res_hive_unit')!.sheets.map((s) => s.id)).toEqual(['main', 'shop'])
    e.ledger([{ op: 'cred', delta: 100000 - e.money.cred }])
    expect(e.shop.kinds('res_hive_unit').some((k) => k.id === 'bar' && k.ok)).toBe(true)
    expect(e.away.view().rows.length).toBeGreaterThan(0)
  })
})

// ---- 掃原始碼 ----

describe('不寫規則', () => {
  it('RosterDialog、HomeScreen、派工與店面的元件沒有自己算成功率或營收的函式', () => {
    for (const [f, s] of Object.entries({ rosterSrc, homeSrc, awayViewSrc, shopViewSrc, menuSrc, shopPanelSrc })) {
      expect(s, f).not.toMatch(/function\s+(successRate|calcChance|chanceOf|shopIncome|weekIncome|revenue|calcRevenue|operatingCost)\b/)
      expect(s, f).not.toMatch(/Math\.random|rollD20|d20\(/)
    }
  })
  it('RosterDialog 與 HomeScreen 不 import data/roster、data/weekly 的假資料', () => {
    for (const [f, s] of Object.entries({ rosterSrc, homeSrc })) expect(s, f).not.toMatch(/data\/roster|data\/weekly/)
  })
})
