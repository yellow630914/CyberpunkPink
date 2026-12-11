// 驗收測試：dev/work/M7-ui-net.md（cpp-ui）。把 B5～B7 引擎已做好的東西接到介面：千衣迴廊「換回」帶 kernel、構裝體的啟動鈕與修復畫面（含原廠修）、
// 輔助槽的器靈晶片、帶潛、探索地圖上的快駭（駭門、迴圈監視器）、技能卡的被動欄位與內海技能的灰掉原因。
// 引擎用真的（allFeatures、測試自帶的最小假資料）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的動作（元件的 onclick 只是接上它們）。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, ContentPack } from '@engine/src'
import { laceUnit, netAvatar } from '@engine/src/testkit'
import { readRun } from '@engine/src/features/netrun'
import { useEngine } from '../../src/stores/engine'
import { DIVE_SHOP } from '../../src/data/demo/net'
import { CLAM_SITE, REEF_SITE } from '../../src/data/demo'
import BodyRepairDialog from '../../src/dialogs/BodyRepairDialog.vue'
import NetTab from '../../src/dialogs/character/NetTab.vue'
import NetCombatScreen from '../../src/screens/NetCombatScreen.vue'
import { bodyRepairUse } from '../../src/lib/lifeView'
import { hullLine, lanesOf } from '../../src/lib/skillView'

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
const router = () => createRouter({ history: createMemoryHistory(), routes: ['/', '/subnet', '/outside', '/netcombat'].map((path) => ({ path, component: { render: () => null } })) })
async function render(pinia: Pinia, comp: Component, props: Rec = {}, path = '/'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
const sys2 = (e: Eng, changes: unknown[]) => expect(e.commit({ summary: '測試設定', action: 'ui.test_roster', changes: changes as never }, { attach: true })).toBeNull()
const sys = (e: Eng, changes: unknown[]) => expect(e.commit({ summary: '測試設定', action: 'netrun.test', changes: changes as never })).toBeNull()

// ===================================================================================================================
// 一、千衣迴廊的「換回」要帶 kernel：按了才扣探索回合
// ===================================================================================================================

async function setupDemo(seed = 5): Promise<{ pinia: Pinia; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true, sink: true } })).toEqual([])
  e.setAi({ useAi: false })
  return { pinia, e }
}
/** 0eg：0cu（20a7760）之後 launch 開出來的報告也交給導演，進沉船帶那一步會開出「網內被追蹤」的事件（cm_net_trace30）擋住後面的提交；
 *  這裡的測試要看的是牆外的畫面，不是那個事件，所以先照引擎的選項把它答掉 */
async function clearEvents(e: Eng): Promise<void> {
  for (let i = 0; i < 10 && e.event.view(); i++) await e.event.choose(e.event.view()!.options.find((x) => !x.locked)!.id)
  expect(e.event.view()).toBeNull()
}
async function toDeep(e: Eng): Promise<void> {
  const shop = e.world.entry<{ block: string; facility: string }>('shop', DIVE_SHOP)!
  expect((await e.world.arrive(shop.block, shop.facility)).status).toBe('applied')
  expect((await e.dive.enter()).status).toBe('applied')
  expect((await e.dive.go(CLAM_SITE)).status).toBe('applied')
  expect((await e.reef.buy()).status).toBe('applied')
  expect((await e.dive.go(REEF_SITE)).status).toBe('applied')
  expect(e.reef.start()).toBeNull()
  for (let i = 0; i < 12 && e.reef.view().passage; i++) {
    const p = e.reef.view().passage!
    const best = p.rollers[0]!.options.slice().sort((a, b) => b.chance - a.chance)[0]!
    const r = await e.reef.leg({ actor: p.rollers[0]!.id, attr: best.attr })
    expect(r.status, String(r.reason)).toBe('applied')
  }
  await clearEvents(e)
  const st = e.state as unknown as { maps: { at: { map: string }; instances: Record<string, { gen?: { map: { sheets: Array<{ id: string; cells?: Array<{ mark: string; at: [number, number] }> }> } } }> } }
  const sheets = st.maps.instances[st.maps.at.map]!.gen!.map.sheets
  const last = sheets[sheets.length - 1]!
  const seam = last.cells!.find((c) => c.mark === 'p')!
  sys(e, [{ op: 'map.at', to: { map: st.maps.at.map, sheet: last.id, x: seam.at[0], y: seam.at[1] } }])
  expect((await e.wreck.use('wreck.seam')).status).toBe('applied')
  expect((await e.colony.use('colony.dive')).status).toBe('applied')
}

describe('一、千衣迴廊的換回要花一個探索回合（M7-net-gaps 第 10 節）', () => {
  it('換回：臨時外觀沒了，網內行程的探索回合多一個，報告說花了回合', async () => {
    const { e } = await setupDemo()
    await toDeep(e)
    const pc = e.state.pc!
    const ext = (e.state.ext as unknown as { deep: { run: Rec } & Rec }).deep
    sys(e, [{ op: 'ext', key: 'deep', value: { ...ext, run: { ...ext.run, costume: { [pc]: { style: '舞衣', value: 4 } } } } }])
    expect(e.deep.changeBackBlock()).toBeNull()
    const round0 = readRun(e.state)!.round
    const r = await e.deep.changeBack()
    expect(r.status, r.reason).toBe('applied')
    expect(readRun(e.state)!.round).toBe(round0 + 1)
    expect(e.state.reports.at(-1)!.outcome.summary + (e.state.reports.at(-1)!.narration?.results ?? []).join('')).toContain('探索回合')
  })

  it('原始碼：兩個入口都傳 game.k', async () => {
    const src = (await import('../../src/stores/engine.ts?raw')).default as string
    expect(src).toContain('deepChangeBackBlock(game.state, game.k)')
    expect(src).toContain('deepChangeBackDraft(game.state, game.k)')
  })
})

// ===================================================================================================================
// 世界：構裝店（F1）、夜鶯的原廠（F2，不是構裝店）、普通商店（F3）；二樓的辦公室（上鎖的門、兩支監視器）
// ===================================================================================================================

const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const FIST = { name: '鐵拳', dice: '3d6', type: 'neural', range: [1, 1], ram: 1, traits: ['melee'] }
const GATE = cs('cs_gate', 'body', { name: '守門人', grade: 2, durability: 60, guard_bonus: 4, weapon: FIST, traits: [], repair_fee: 1300, brand: 'nightingale' })
const GIANT = cs('cs_giant', 'body', { name: '巨大少女', grade: 1, durability: 40, guard_bonus: 3, weapon: FIST, traits: [], repair_fee: 170, brand: 'doujin' })
const COCKPIT = cs('cs_cockpit', 'unique', { name: '駕駛艙', series: 'cockpit' })
const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' }, { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' }, { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '網路孔' }, { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' }, { id: '$1', at: [3, 5], mark: '$', name: '小保險箱' }, { id: '&1', at: [2, 5], mark: '&', name: '人質' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' }, { id: 'K1', at: [7, 7], mark: 'K', name: '員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' }, { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
}
const WORLD: ContentPack = {
  id: 'm7_ui_net',
  content: {
    special_map: [
      { id: 'm_street', kind: 'street', size: [14, 5], sheets: [{ id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '備品庫' }, { id: 'F2', at: [3, 1], mark: 'F', name: '夜鶯的工廠' }, { id: 'F3', at: [5, 1], mark: 'F', name: '雜貨店' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }] }] },
      { id: 'm_office', kind: 'office_small', size: [9, 9], sheets: [OFFICE] },
    ],
    facility_type: [
      { id: 'fac_shop', name: '構裝店', construct_shop: true },
      { id: 'fac_factory', name: '原廠', construct_factory: ['nightingale'] },
      { id: 'fac_plain', name: '商店' },
    ],
    district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t', 'b_o'] }],
    block: [
      { id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_shop', name: '備品庫' }, F2: { type: 'fac_factory', name: '夜鶯的工廠' }, F3: { type: 'fac_plain', name: '雜貨店' } } },
      { id: 'b_o', district: 'd_t', name: '辦公大樓', kind: 'block', map: 'm_office', exits: {}, facilities: {} },
    ],
    construct: [GATE, GIANT, COCKPIT],
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '停用。', until: 'own_turn_end', turns: 1, kind: 'debuff' })).concat([{ id: 'body_heavy', name: '構裝體的重量', desc: '不能換位。', until: 'battle_end', turns: 1, kind: 'debuff' } as never]),
  },
} as unknown as ContentPack

async function startWorld(o: { at?: string; cash?: number; wreck?: string[]; extra?: ContentPack[] } = {}): Promise<{ e: Eng; pinia: Pinia }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [WORLD, ...(o.extra ?? [])] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.state.pc!
  const wreck = o.wreck ?? []
  sys(e, [
    { op: 'cash', delta: (o.cash ?? 5000) - e.money.cash },
    ...wreck.map((id) => ({ op: 'item', id, qty: 1 })),
    ...(wreck.length ? [{ op: 'actor.ext', id: pc, key: 'deck', value: { ...((e.state.actors[pc]!.ext.deck as Rec) ?? {}), wrecked: wreck } }] : []),
  ])
  if (o.at) expect((await e.world.arrive(o.at.split(':')[0]!, o.at.split(':')[1]!)).status).toBe('applied')
  return { e, pinia }
}
const deckExt = (e: Eng): Rec => (e.state.actors[e.state.pc!]!.ext.deck ?? {}) as Rec

describe('二、構裝體的修復畫面：送修、自己修、原廠修', () => {
  it('格子上的 deck.body_repair:shop|self|factory:<id> 認得出來；修復入口開修復畫面（不直接做）', async () => {
    expect(bodyRepairUse('deck.body_repair:factory:cs_gate')).toEqual({ how: 'factory', id: 'cs_gate' })
    expect(bodyRepairUse('deck.body_repair:shop:cs_gate')).toEqual({ how: 'shop', id: 'cs_gate' })
    expect(bodyRepairUse('trade.shop:x')).toBeNull()
    const main = (await import('../../src/screens/MainScreen.vue?raw')).default as string
    expect(main).toContain("ui.openRoot('bodyrepair'")
    expect(main).not.toContain('e.repair.body(')
  })

  it('站在構裝店：送修與自己修亮、沒有原廠修；價錢、DC、時間是引擎的 bodyRepairRows', async () => {
    const { e, pinia } = await startWorld({ at: 'b_t:F1', wreck: ['cs_gate', 'cs_giant'] })
    const uses = e.world.grid()!.here.uses.map((u) => u.id)
    expect(uses).toEqual(expect.arrayContaining(['deck.body_repair:shop:cs_gate', 'deck.body_repair:self:cs_gate']))
    const rows = e.repair.bodyRows()
    expect(rows.map((r) => [r.id, r.shop, r.self, r.factory])).toEqual([['cs_gate', 1300, 650, null], ['cs_giant', 170, 85, null]])
    expect(e.repair.bodyBlock('shop', 'cs_gate')).toBeNull()
    expect(e.repair.bodyBlock('self', 'cs_gate')).toBeNull()
    const h = await render(pinia, BodyRepairDialog)
    expect(h).toContain('data-body-shop="cs_gate"')
    expect(h).toContain('data-body-self="cs_giant"')
    expect(h).not.toContain('data-body-factory')
    expect(text(h)).toContain(`DC ${rows[0]!.dc}`)
  })

  it('站在夜鶯的原廠（不是構裝店）：守門人多一顆「原廠修」（價錢 × 1.5），送修與自己修灰掉、原因逐字是引擎的；別的牌子沒有原廠鈕', async () => {
    const { e, pinia } = await startWorld({ at: 'b_t:F2', wreck: ['cs_gate', 'cs_giant'] })
    const uses = e.world.grid()!.here.uses.map((u) => u.id)
    expect(uses).toContain('deck.body_repair:factory:cs_gate')
    expect(uses).not.toContain('deck.body_repair:factory:cs_giant')
    const rows = e.repair.bodyRows()
    expect(rows.map((r) => [r.id, r.factory])).toEqual([['cs_gate', 1950], ['cs_giant', null]])
    expect(e.repair.bodyBlock('factory', 'cs_gate')).toBeNull()
    const shopWhy = e.repair.bodyBlock('shop', 'cs_gate')
    expect(shopWhy).toBe('這裡不能修構裝體：要到大街的構裝店這類設施。')
    expect(e.repair.bodyBlock('self', 'cs_gate')).toBe(shopWhy)
    expect(e.repair.bodyBlock('factory', 'cs_giant')).toBe('這裡不是「巨大少女」的原廠。')
    const h = await render(pinia, BodyRepairDialog)
    expect(h).toContain('data-body-factory="cs_gate"')
    expect(h).not.toContain('data-body-factory="cs_giant"')
    // 灰掉的鈕：aria-disabled 加上原因（title）
    expect(h).toMatch(/aria-disabled="true"[^>]*title="這裡不能修構裝體：要到大街的構裝店這類設施。"[^>]*data-body-shop="cs_gate"/)
    expect(text(h)).toContain('1,950')
  })

  it('按原廠修：付 1.5 倍、當場修好（不花時間）、拿掉打爛的記號、登記；現金不夠時灰掉並說引擎的原因', async () => {
    const { e } = await startWorld({ at: 'b_t:F2', wreck: ['cs_gate'], cash: 1900 })
    expect(e.repair.bodyBlock('factory', 'cs_gate')).toBe('現金不夠：原廠修要 1,950，手上只有 1,900。')
    expect(e.repair.body('factory', 'cs_gate')).toBe('現金不夠：原廠修要 1,950，手上只有 1,900。')
    sys(e, [{ op: 'cash', delta: 1100 }])
    const t0 = e.state.time
    expect(e.repair.body('factory', 'cs_gate')).toBeNull()
    expect(e.money.cash).toBe(1050)
    expect(JSON.stringify(e.state.time)).toBe(JSON.stringify(t0))
    expect(deckExt(e).wrecked ?? []).toEqual([])
    expect(deckExt(e).registered).toEqual(['cs_gate'])
    expect(e.repair.bodyRows()).toEqual([])
  })

  it('在構裝店送修：付表價、過一夜、修好；沒有打爛的時候畫面寫「身上沒有打爛的構裝體」', async () => {
    const { e, pinia } = await startWorld({ at: 'b_t:F1', wreck: ['cs_giant'] })
    const t0 = JSON.stringify(e.state.time)
    expect(e.repair.body('shop', 'cs_giant')).toBeNull()
    expect(e.money.cash).toBe(4830)
    expect(JSON.stringify(e.state.time)).not.toBe(t0)
    expect(deckExt(e).wrecked ?? []).toEqual([])
    expect(text(await render(pinia, BodyRepairDialog))).toContain('身上沒有打爛的構裝體')
  })

  it('元件沒有規則：修復畫面只讀 store 的 bodyRows、bodyBlock，沒有價錢的乘法', async () => {
    const src = (await import('../../src/dialogs/BodyRepairDialog.vue?raw')).default as string
    expect(src).toContain('e.repair.bodyRows()')
    expect(src).toContain('e.repair.bodyBlock(')
    expect(src).not.toMatch(/\*\s*1\.5|factory_mult|atConstructShop/)
  })
})

// ===================================================================================================================
// 三、內海戰鬥：構裝體的啟動鈕（net_body）、拔線的說明
// ===================================================================================================================

const NETSTATE = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'deep', broken: [] as string[], ...o })
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
function netSetup(constructs: unknown[]): BattleSetup {
  const gun = { id: 'nw', name: '測試槍', class: 'rifle', dice: 4, type: 'neural', range: [1, 7], ram: 1, traits: [] }
  const av = (i: number) => netAvatar(i, 1, { weapons: [gun], pools: { ram: { now: 6, max: 10, regen: 2 } }, ap: { now: 6, max: 6, regen: 3 }, skills: { sync: 3 }, ext: { net: NETSTATE(), deck: { grade: 3, firewall: 12, slots: [], constructs } } } as never)
  return { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(av(0)), raw(av(1))], foes: [raw(laceUnit('minion', 1, { ext: { net: NETSTATE({ sync_max: 'standard' }) } } as never))], origin: { escapable: true, place: '測試用的子網' } } as unknown as BattleSetup
}
async function startNet(constructs: unknown[]): Promise<{ e: Eng; pinia: Pinia }> {
  const { e, pinia } = await startWorld()
  e.startBattle(netSetup(constructs))
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  expect(e.battleOptions()?.waiting).toBe('player')
  return { e, pinia }
}
const BODY_OK = [{ id: 'cs_gate', class: 'body', grade: 2 }, { id: 'cs_cockpit', class: 'unique', grade: 1 }]

describe('三、內海戰鬥：構裝體的啟動鈕與拔線的說明', () => {
  it('有構裝體與駕駛艙：機體面板有「啟動構裝體」鈕、沒有灰掉；按了就穿上（機體條出現）', async () => {
    const { e, pinia } = await startNet(BODY_OK)
    const opt = e.battleOptions()!.actions.find((a) => a.id === 'net_body')!
    expect(opt).toBeTruthy()
    const h = await render(pinia, NetCombatScreen, {}, '/netcombat')
    expect(h).toMatch(/data-mech-panel[\s\S]*data-action="net_body"/)
    expect(h).not.toMatch(/is-unavailable[^>]*data-action="net_body"/)
    expect(text(h)).toContain('構裝體')
    const r = await e.battleAct({ action: 'net_body' })
    expect(r.status).toBe('applied')
    const me = Object.values(e.battle!.units).find((u) => u.side === 'ally' && u.hull)
    expect(me?.hull?.name).toBe('守門人')
  })

  it('構裝體還沒修好：啟動鈕灰掉，原因是引擎的那一句，畫面逐字顯示', async () => {
    const { e, pinia } = await startNet([{ id: 'cs_gate', class: 'body', grade: 2, wrecked: true }, BODY_OK[1]])
    const opt = e.battleOptions()!.actions.find((a) => a.id === 'net_body')!
    const why = e.blockOf?.('net_body') ?? null
    void why
    const h = await render(pinia, NetCombatScreen, {}, '/netcombat')
    expect(h).toMatch(/is-unavailable[^>]*data-action="net_body"|data-action="net_body"[^>]*aria-disabled="true"/)
    expect(h).toMatch(/data-activate-why[^>]*>[^<]*構裝體還沒修好。/)
    expect(opt.id).toBe('net_body')
  })

  it('拔線的說明用行動的 desc（引擎已改：沉溺區要先過意志檢定），行動圓環讀它', async () => {
    const { e, pinia } = await startNet(BODY_OK)
    const jack = e.battleOptions()!.actions.find((a) => a.id === 'net_jack_out')!
    expect(jack.desc).toContain('意志檢定')
    const h = await render(pinia, NetCombatScreen, {}, '/netcombat')
    // 拔線鈕（長按）的 title 是引擎的 desc；灰掉時 title 是原因
    expect(h).toMatch(new RegExp(`title="${jack.desc.slice(0, 16)}[^"]*"[^>]*data-action="net_jack_out"`))
    const board = (await import('../../src/components/combat/BattleBoard.vue?raw')).default as string
    expect(board).toContain(':desc="a.desc"')
  })
})

// ===================================================================================================================
// 四、輔助槽的器靈晶片（spirit_chip）：列表會出現，效果文字是引擎給的那一句
// ===================================================================================================================

const MECH_PACK: ContentPack = {
  id: 'm7_ui_net_mech',
  content: {
    special_map: [{ id: 'm_yard', kind: 'street', size: [10, 5], sheets: [{ id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '整備坑' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }] }] }],
    facility_type: [{ id: 'fac_yard', name: '整備坑', mech_service: 'yard' }],
    district: [{ id: 'd_y', name: '蜂巢', grade: 1, blocks: ['b_yard'] }],
    block: [{ id: 'b_yard', district: 'd_y', name: '車廠街', kind: 'block', map: 'm_yard', exits: {}, facilities: { F1: { type: 'fac_yard', name: '整備坑' } } }],
    mech_weapon: [{ id: 'mw_t_gun', name: '衝鋒機砲', class: 'lmg', grade: 2, dice: 4, type: 'physical', range: [2, 5], mag: 3, cover_mult: 1, traits: [], price: 3600 }],
    mech_frame: [{ id: 'mf_t_mustang_2', name: '野馬', grade: 2, series: 'mustang', durability: 43, armor_bonus: 3, ap_bonus: 2, duration: '2+sync', hardpoints: [1, 1, 2], backlash: [10, 20, 30, 50], repair_coef: 0.7, stock: ['mw_t_gun'], frame_price: 5040 }],
    part: [
      { id: 'pt_t_chip', name: '器靈晶片', type: 'spirit_chip', material: 'mech', brand: '星旗', grade: 2, price: 200, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} },
      { id: 'pt_t_sensor', name: '感測器 II', type: 'sensor', material: 'mech', brand: '星旗', grade: 2, price: 200, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} },
    ],
  },
} as unknown as ContentPack

describe('四、輔助槽的器靈晶片', () => {
  it('候選裡有器靈晶片；每一件候選的效果是引擎套在換上去之後的整備視圖的句子；裝著的槽顯示同一句', async () => {
    const { SlotsPanel } = { SlotsPanel: (await import('../../src/components/garage/SlotsPanel.vue')).default }
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [MECH_PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const pc = e.pc!.id
    const unit = { id: 'm1', frame: 'mf_t_mustang_2', grade: 2, core: 'core_1', pilot: pc, where: 'carried', overhauled: true, durability_now: 43, state: 'intact', mounts: { weapons: ['mw_t_gun'], plates: [null], aux: [null, null] }, broken: [], upkeep_owed: 0, since: 0 }
    sys(e, [{ op: 'cred', delta: 9000 }, { op: 'item', id: 'pt_t_chip', qty: 1 }, { op: 'item', id: 'pt_t_sensor', qty: 1 }, { op: 'mech.put', unit, seq: 1 }])
    expect((await e.world.arrive('b_yard', 'F1')).status).toBe('applied')
    const choices = e.garage.refitChoices('m1', 'aux', 0)
    expect(choices.map((c) => c.item)).toEqual(expect.arrayContaining(['pt_t_chip', 'pt_t_sensor']))
    expect(choices.find((c) => c.item === 'pt_t_chip')!.block).toBeNull()
    const sentence = '每回合第一次換彈不花行動點（可以被駭）'
    expect(e.garage.refitPreview('m1', 'aux', 0, 'pt_t_chip')!.slots.aux[0]!.effect).toBe(sentence)
    // 換上去：槽的小字就是這句；預覽的列也有它
    expect(e.garage.refit('m1', 'aux', 0, 'pt_t_chip').why ?? null).toBeNull()
    const h = await render(pinia, SlotsPanel, { view: e.garage.view('m1')! })
    expect(text(h)).toContain('器靈晶片')
    expect(text(h)).toContain(sentence)
    const src = (await import('../../src/components/garage/SlotsPanel.vue?raw')).default as string
    expect(src).toContain('refitPreview(props.view.id, slot, index, c.item)')
  })
})

// ===================================================================================================================
// 五、帶潛：借出構裝、被帶的人的甲板顯示「借來的」
// ===================================================================================================================

const LEND_PACK: ContentPack = {
  id: 'm7_ui_net_lend',
  content: {
    deck: [{ id: 'dk_ii', name: '測試甲板 II', desc: '甲板。', grade: 2, slots: 4, firewall: 12, ram: { max: 2, regen: 1 }, legal: 'free' }],
    weapon_class: [{ id: 'melee', name: '近戰', dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 0, traits: ['melee'], attr: 'body', skill: 'brawl' }],
    construct: [
      cs('cs_blade', 'weapon', { name: '光刃', legal: 'register', type: 'neural', ram: 1, archetype: 'melee' }),
      cs('cs_guard_2', 'defense', { name: '護盾二', guard: 2 }),
      cs('cs_guard_4', 'defense', { name: '護盾四', guard: 4 }),
      cs('cs_admin', 'hack', { name: '破城槌', legal: 'banned', admin: { crack: 2 } }),
    ],
  },
} as unknown as ContentPack

async function startLend(): Promise<{ e: Eng; pinia: Pinia; pc: string }> {
  const { wearDeck } = await import('../helpers/wearDeck')
  const { makeActor } = await import('@engine/src/testkit')
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [LEND_PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.state.pc!
  sys(e, [
    { op: 'item', id: 'dk_ii', qty: 1, data: { uid: 'D1' } },
    ...['cs_blade', 'cs_guard_2', 'cs_guard_4', 'cs_admin'].map((id) => ({ op: 'item', id, qty: 1 })),
    { op: 'actor.add', actor: makeActor({ id: 'm1', name: '小葵', role: 'companion' } as never) },
    { op: 'party', id: 'm1' },
  ])
  expect(wearDeck(e as never, 'D1')).toBeNull()
  sys(e, [{ op: 'actor.ext', id: pc, key: 'deck', value: { slots: ['cs_blade', 'cs_guard_2', 'cs_guard_4', 'cs_admin'], scripts: [] } }])
  return { e, pinia, pc }
}

describe('五、帶潛', () => {
  it('隊友列表：沒有甲板的隊友；借的原因是引擎的 lendBlock（快駭程式、超過上限、沒裝在甲板上、不在隊伍裡）', async () => {
    const { e } = await startLend()
    expect(e.deck.lend.mates()).toEqual([{ id: 'm1', name: '小葵', deck: 'none', from: null, fromName: null }])
    expect(e.deck.lend.now()).toBeNull()
    expect(e.deck.lend.block('m1', ['cs_blade', 'cs_guard_2'])).toBeNull()
    expect(e.deck.lend.block('m1', ['cs_admin'])).toBe('借來的槽不能裝快駭程式。')
    expect(e.deck.lend.block('m1', ['cs_blade', 'cs_guard_2', 'cs_guard_4'])).toBe('最多借 2 槽。')
    expect(e.deck.lend.block('m1', ['cs_none'])).toBe('那一件沒有裝在你的甲板上。')
    expect(e.deck.lend.block('nobody', ['cs_blade'])).toBe('nobody 不在隊伍裡。')
    expect(e.deck.lend.set('m1', ['cs_admin'])).toBe('借來的槽不能裝快駭程式。')
  })

  it('借出去：隊友的甲板是借來的（來自你）、你自己少那幾槽；收回來就恢復', async () => {
    const { e, pc } = await startLend()
    const cap0 = e.deck.view()!.deck.capacity
    expect(e.deck.lend.set('m1', ['cs_blade', 'cs_guard_2'])).toBeNull()
    expect(e.deck.lend.now()).toEqual({ to: 'm1', toName: '小葵', ids: ['cs_blade', 'cs_guard_2'], names: ['光刃', '護盾二'], slots: 2 })
    expect(e.deck.lend.mates()[0]).toMatchObject({ id: 'm1', deck: 'borrowed', from: pc })
    expect(e.deck.lend.borrowedOf('m1')).toMatchObject({ from: pc, slots: 2 })
    expect(e.deck.view()!.deck.capacity).toBe(cap0 - 2)
    expect(e.deck.lend.block('m1', [])).toBeNull()
    expect(e.deck.lend.set('m1', [])).toBeNull()
    expect(e.deck.lend.now()).toBeNull()
    expect(e.deck.lend.mates()[0]!.deck).toBe('none')
    expect(e.deck.view()!.deck.capacity).toBe(cap0)
  })

  it('內海分頁：有「帶潛」區（隊友、能借的構裝，快駭程式灰掉並寫引擎的原因）；借了之後寫借給誰', async () => {
    const { e, pinia } = await startLend()
    let h = await render(pinia, NetTab)
    expect(h).toContain('data-lend-head')
    expect(h).toContain('data-mate="m1"')
    expect(h).toContain('data-lend-row="cs_blade"')
    expect(h).toMatch(/data-lend-row="cs_admin"[\s\S]*借來的槽不能裝快駭程式。/)
    expect(h).toContain('data-lend')
    expect(h).not.toContain('data-recall')
    expect(e.deck.lend.set('m1', ['cs_blade'])).toBeNull()
    h = await render(pinia, NetTab)
    expect(h).toContain('data-lent-now')
    expect(text(h)).toContain('借給小葵：光刃')
    expect(h).toContain('data-recall')
    // 借出去的那件不在「甲板上裝著」的槽，仍然出現在可以選的列（整份換掉時可以再選）
    expect(h).toContain('data-lend-row="cs_blade"')
  })

  it('被帶的人的甲板顯示「借來的」，並說明借的槽不能自己換、由誰帶（角色卡內海分頁）', async () => {
    const { makeActor } = await import('@engine/src/testkit')
    const { e, pinia, pc } = await startLend()
    sys(e, [{ op: 'actor.add', actor: makeActor({ id: 'pc2', name: '小凜', role: 'pc' } as never) }, { op: 'party', id: 'pc2' }])
    expect(e.deck.lend.set('pc2', ['cs_blade', 'cs_guard_2'])).toBeNull()
    sys(e, [{ op: 'pc', id: 'pc2' }])
    expect(e.state.pc).toBe('pc2')
    const v = e.deck.view()!
    expect(v.deck).toMatchObject({ has: true, source: 'borrowed', from: pc })
    // 借來的槽不能自己換：引擎的 installBlock 說「要請露收回去」（引擎的 removeBlock 目前只說「沒有裝在槽裡」，見回報）；畫面卸下鈕讀前者
    expect(e.deck.installBlock('cs_blade')).toBe('借來的槽不能自己換，要請露收回去。')
    expect(v.equipped.map((x) => x.piece.id)).toEqual(['cs_blade', 'cs_guard_2'])
    const h = await render(pinia, NetTab)
    expect(h).toMatch(/data-deck-source[^>]*data-source="borrowed"[^>]*>借來的甲板/)
    expect(h).toContain('data-borrowed')
    expect(text(h)).toContain('露帶你潛')
    // 借的人看不到「帶潛」區（他沒有自己的甲板）
    expect(h).not.toContain('data-lend-head')
  })

  it('元件沒有規則：帶潛區的原因全來自 store（lend.block）；沒有槽數、快駭程式的判斷', async () => {
    const src = (await import('../../src/dialogs/character/NetTab.vue?raw')).default as string
    expect(src).toContain('eng.deck.lend.block(')
    expect(src).not.toMatch(/carry_slots|isHackPiece|class === 'hack'/)
    // 卸下的原因讀引擎的 removeBlock（借來的槽也是它回的，和裝上同一句），元件不再自己改讀裝上的原因
    expect(src).toContain('selPiece.removeBlock')
    expect(src).not.toContain('eng.deck.installBlock(pieceId)')
  })
})

// ===================================================================================================================
// 六、探索地圖上的快駭：駭門、迴圈監視器
// ===================================================================================================================

async function startOffice(o: { master?: boolean; dc?: number; at?: [number, number] } = {}): Promise<{ e: Eng; map: string }> {
  const { makeActor } = await import('@engine/src/testkit')
  const { e } = await startWorld()
  sys(e, [
    { op: 'actor.skill', id: e.state.pc!, skill: 'interface', delta: 5 } as never,
    ...(o.master === false ? [] : [{ op: 'actor.add', actor: makeActor({ id: 'm1', name: '小葵', role: 'companion', ext: { paths: [{ path: 'netrunner', tier: 2 }] } } as never) }, { op: 'party', id: 'm1' }]),
  ].filter(Boolean))
  expect((await e.world.arrive('b_o', 'E3')).status).toBe('applied')
  const map = e.world.grid()!.map
  const [x, y] = o.at ?? [5, 6]
  sys(e, [
    { op: 'map.ext', map, value: { dc_base: o.dc ?? 1 } },
    { op: 'map.sheet', map, sheet: 'office', seen: Array.from({ length: 9 }, () => '111111111') },
    { op: 'map.at', to: { map, sheet: 'office', x, y } },
  ])
  return { e, map }
}
const DOOR: [number, number] = [4, 6]

describe('六、探索地圖上的快駭', () => {
  it('隊上有人會主控：master() 回那一位；駭門沒有擋、也不必有甲板或程式；沒有人會：master 是 null，駭門的原因是引擎的', async () => {
    const yes = await startOffice()
    expect(yes.e.commission.master()).toEqual({ id: 'm1', name: '小葵' })
    expect(yes.e.commission.unlockBlock(DOOR, 'hack')).toBeNull()
    const no = await startOffice({ master: false })
    expect(no.e.commission.master()).toBeNull()
    expect(no.e.commission.unlockBlock(DOOR, 'hack')).toBe('沒有人會快駭（要有「主控」）。')
  })

  it('駭開上鎖的門：按了就是引擎的 unlock(…, hack)：門開了、報告是 grid.unlock「駭開」；站得不對時原因是引擎的', async () => {
    const { e, map } = await startOffice()
    const r = await e.commission.unlock(DOOR, 'hack')
    expect(r.status, r.reason).toBe('applied')
    expect(e.state.reports.at(-1)!.action).toBe('grid.unlock')
    expect(e.state.reports.at(-1)!.outcome.summary).toContain('駭開成功，門開了')
    expect(e.state.maps.instances[map]!.sheets.office!.cells['4,6']).toMatchObject({ kind: 'door' })
    const far = await startOffice({ at: [6, 7] })
    expect(far.e.commission.unlockBlock(DOOR, 'hack')).toBe('要站在上鎖的門旁邊才能動手。')
  })

  it('看得到的監視器列出來，每支的原因是引擎的 loopBlock：站得不對、沒有人會快駭；站在那一區的可以迴圈，成功後再按就說已經迴圈了', async () => {
    const { e } = await startOffice({ at: [6, 7] })
    expect(e.commission.cameras().map((c) => [c.id, c.name])).toEqual([['S1', '開放座位的監視器'], ['S2', '接待區的監視器']])
    const cams = e.commission.cameras()
    expect(cams[1]!.block).toBeNull()
    expect(cams[0]!.block).toBe('要站在「開放座位的監視器」拍得到的那一區。')
    const r = await e.commission.loop('S2')
    expect(r.status, r.reason).toBe('applied')
    expect(e.state.reports.at(-1)!.action).toBe('explore.loop')
    expect(e.state.reports.at(-1)!.outcome.result).toBe('looped')
    expect(e.commission.cameras()[1]!.block).toBe('這支監視器已經迴圈了。')
    const none = await startOffice({ master: false, at: [6, 7] })
    expect(none.e.commission.cameras()[0]!.block).toBe('沒有人會快駭（要有「主控」）。')
  })

  it('還沒看過的監視器不列（不洩露位置）', async () => {
    const { e, map } = await startOffice({ at: [6, 7] })
    sys(e, [{ op: 'map.sheet', map, sheet: 'office', seen: Array.from({ length: 9 }, () => '000000000') }])
    expect(e.commission.cameras()).toEqual([])
  })

  it('副本畫面（RunHere）：身邊上鎖的門多一顆「駭開」；沒有主控時灰掉並寫引擎的原因，隊上有人會主控時亮、寫出手的人', async () => {
    const { setup, html, CREW } = await import('../commission/fixtures')
    const run = async (master: boolean) => {
      const { pinia, e } = setup({ crew: 1 })
      const crew = CREW[0]!.id
      if (master) sys2(e, [{ op: 'actor.ext', id: crew, key: 'paths', value: [{ path: 'netrunner', tier: 2 }] }, { op: 'party', id: crew }])
      expect((await e.fixer.accept({ id: 'of_ui_b', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
      expect((await e.fixer.go('of_ui_b')).status).toBe('applied')
      expect((await e.commission.chooseFace('meat')).status).toBe('applied')
      expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
      expect(e.world.walk([4, 1]).ok).toBe(true)
      return { e, h: await html(pinia, (await import('../commission/runPage')).RunPage) }
    }
    const no = await run(false)
    expect(no.h).toContain('data-unlock="hack"')
    expect(no.h).toMatch(/aria-disabled="true"[^>]*title="沒有人會快駭（要有「主控」）。"[^>]*data-unlock="hack"/)
    expect(no.e.commission.master()).toBeNull()
    const yes = await run(true)
    expect(yes.e.commission.master()?.id).toBe(CREW[0]!.id)
    expect(yes.h).toMatch(/<button(?![^>]*aria-disabled)[^>]*data-unlock="hack"/)
    expect(yes.h).toContain('data-hacker')
    expect(text(yes.h)).toContain(`快駭由${CREW[0]!.name}出手`)
  })

  it('原始碼：RunHere 的駭開與迴圈鈕只讀 store；沒有 master_tier、擲骰、DC 的判斷', async () => {
    const src = (await import('../commission/runPage')).runSrc as string
    expect(src).toContain(':data-unlock="w.how"') // 撬鎖、破門、駭開一個 v-for 畫，駭開那顆也是
    expect(src).toContain(':reason="w.block"') // 原因是引擎 doorView 的 block（unlockBlock 同一句）
    expect(src).toContain('data-loop')
    expect(src).toContain('e.commission.loop(c.id)')
    expect(src).not.toMatch(/master_tier|rollCheck|dcBase/)
  })
})

// ===================================================================================================================
// 七、技能卡：被動的機體欄位（hull_hp、hull_turns）、內海戰鬥的撞過去、同步衝刺、女武神
// ===================================================================================================================

describe('七、技能卡的被動欄位', () => {
  it('hullLine：機體耐久與持續回合寫成一句，數字照內容、不算；負的寫減號；沒有這兩欄是空字串', () => {
    expect(hullLine({ hull_hp: 4 })).toBe('機體耐久 +4')
    expect(hullLine({ hull_turns: 1 })).toBe('持續 +1 回合')
    expect(hullLine({ hull_hp: 4, hull_turns: 2 })).toBe('機體耐久 +4／持續 +2 回合')
    expect(hullLine({ hull_hp: -3, hull_turns: -1 })).toBe('機體耐久 −3／持續 −1 回合')
    expect(hullLine({ text: '別的', hull_hp: 0 })).toBe('')
    expect(hullLine({})).toBe('')
  })

  it('神經硬化（hull_hp）與人機一體（hull_turns）：卡片的內海欄寫「機體耐久 +N」「持續 +N 回合」，N 是內容的值', async () => {
    const { NET_TREES } = await import('@engine/tests/fixtures/skills')
    const tree = NET_TREES.pilot!
    const abilities = tree.abilities as unknown as Array<{ id: string; kind: string; net: Rec | null; meat: Rec | null; path: string }>
    const path = tree.path as never
    const hard = abilities.find((a) => a.id === 'sk_pilot_neural_hardening')!
    const man = abilities.find((a) => a.id === 'sk_pilot_man_machine')!
    expect(hard.net!.hull_hp).toBe(4)
    expect(man.net!.hull_turns).toBe(1)
    const net = (a: typeof hard) => lanesOf(a as never, path).find((l) => l.key === 'net')!
    expect(net(hard).line).toContain(`機體耐久 +${hard.net!.hull_hp}`)
    expect(net(man).line).toContain(`持續 +${man.net!.hull_turns} 回合`)
    expect(net(hard).line).not.toContain('持續')
    // 不是被動的不加
    const ram = abilities.find((a) => a.id === 'sk_pilot_ram_in')!
    expect(net(ram).line).not.toMatch(/機體耐久|持續 [+−]/)
  })
})

describe('七、內海戰鬥：撞過去、同步衝刺、女武神照引擎的灰掉原因顯示', () => {
  it('還沒有構裝體：三個技能灰掉，畫面逐字顯示引擎的原因；啟動之後撞過去的原因換成引擎說的下一條', async () => {
    const pilotIds = ['sk_pilot_formation', 'sk_pilot_ram_in', 'sk_pilot_sync_dash', 'sk_pilot_valkyrie']
    const { e, pinia } = await (async () => {
      // 機師樹已在引擎的內建資料（M7-skill-net-data），不再另載測試包
      const w = await startWorld()
      const gun = { id: 'nw', name: '測試槍', class: 'rifle', dice: 4, type: 'neural', range: [1, 7], ram: 1, traits: [] }
      const av = (i: number) => netAvatar(i, 1, {
        weapons: [gun], pools: { ram: { now: 6, max: 10, regen: 2 } }, ap: { now: 12, max: 12, regen: 3 }, load: { now: 0, max: 100 }, skills: { sync: 3, firearms: 2, brawl: 2 },
        ext: { abilities: { equipped: pilotIds, tiers: { pilot: 5 } }, net: NETSTATE(), deck: { grade: 3, firewall: 12, slots: [], constructs: BODY_OK } },
      } as never)
      w.e.startBattle({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(av(0))], foes: [raw(laceUnit('minion', 1, { ext: { net: NETSTATE({ sync_max: 'standard' }) } } as never))], origin: { escapable: true, place: '測試用的子網' } } as unknown as BattleSetup)
      for (let i = 0; i < 100 && w.e.battleOptions()?.waiting === 'ai'; i++) w.e.battleNext()
      return w
    })()
    expect(e.battleOptions()?.waiting).toBe('player')
    // 撞過去！的現實欄選 overlay、內海欄選敵人：M7-skill-keys 放寬兩欄同目標種類的檢查並寫進內建資料（M7-plan DJ）。
    const SHOWN = ['同步衝刺', '女武神', '撞過去！']
    const acts = () => e.battleOptions()!.actions.filter((a) => ['撞過去！', '同步衝刺', '女武神'].includes(a.name))
    expect(acts().map((a) => a.name).sort()).toEqual([...SHOWN].sort())
    for (const a of acts()) expect(a.ok, a.name).toBe(false)
    // 技能清單（畫面的 skillList）：三個都列、灰掉，原因逐字是引擎的 blocks；啟動構裝體之後原因跟著換
    const { defineComponent, h: vh } = await import('vue')
    const { useBattle } = await import('../../src/lib/useBattle')
    let bt!: ReturnType<typeof useBattle>
    const Probe = defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => true, enc: () => undefined, fallback: false }); return () => vh('div') } })
    await render(pinia, Probe)
    const shown = () => Object.fromEntries(bt.skillList.value.filter((x) => ['撞過去！', '同步衝刺', '女武神'].includes(x.a.name)).map((x) => [x.a.name, bt.reasonOf(x.a)]))
    const engineSays = () => Object.fromEntries(acts().map((a) => [a.name, a.blocks.length ? a.blocks.join('\n') : null]))
    expect(Object.keys(shown()).sort()).toEqual([...SHOWN].sort())
    expect(shown()).toEqual(engineSays())
    for (const a of acts()) expect(a.blocks.length, a.name).toBeGreaterThan(0)
    const before = { ...shown() }
    const r = await e.battleAct({ action: 'net_body' })
    expect(r.status).toBe('applied')
    expect(shown()).toEqual(engineSays())
    expect(shown()['同步衝刺']).not.toBe(before['同步衝刺'])
    // 畫面的清單把 disabledReason 印出來（不自己換句子）
    const board = (await import('../../src/components/combat/BattleBoard.vue?raw')).default as string
    expect(board).toContain('{{ disabledReason(a) }}')
  })
})
