// 驗收測試：dev/work/M6-ui-garage.md（cpp-ui）。機甲整備的對話框從假資料換成引擎：機庫、全身圖與耐久條、三種槽（換裝預覽）、修理估價、大修、
// 升級、備援路線、帳單的整備費、出發前的摘要。
// 引擎用真的（allFeatures 的 mech、world、bills……）；內容是測試自帶的最小假資料（野馬兩級、板材與零件、整備坑與修車廠的設施種類、一張規則表）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 garage 動作（元件的 onclick 只是接上它們）。
// 數字拿另一個獨立的引擎（讀同一份存檔）直接呼叫引擎函式來比。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game, METER_NONE_KEY, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { garageView, mechOf, mechsOf, overhaulQuote, ownView, refitBlock, refitOptions, refitPreview, reframeOptions, repairQuote, routeOffers, upgradeQuote } from '@engine/src/features/mech'
import { partRows } from '../../src/lib/garageView'
import type { MechUnit } from '@engine/src/features/mech'
import { useEngine } from '../../src/stores/engine'
import MechDialog from '../../src/dialogs/MechDialog.vue'
import BillsDialog from '../../src/dialogs/BillsDialog.vue'
import StartSummary from '../../src/components/garage/StartSummary.vue'
import RoutesPanel from '../../src/components/garage/RoutesPanel.vue'
import { billRows } from '../../src/lib/lifeView'
import mechDialogSrc from '../../src/dialogs/MechDialog.vue?raw'
import garageDialogSrc from '../../src/dialogs/GarageDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

// ---- 假資料 ----
const frame = (id: string, name: string, grade: number, o: Rec = {}): Rec => ({
  id, name, grade, durability: 40, armor_bonus: 3, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 2], backlash: [10, 20, 30, 50], repair_coef: 0.7, stock: ['mw_t_gun'], frame_price: 5000, ...o,
})
const FRAMES = [
  frame('mf_t_mustang_2', '野馬', 2, { series: 'mustang', durability: 43, frame_price: 5040 }),
  frame('mf_t_mustang_3', '野馬', 3, { series: 'mustang', durability: 54, frame_price: 6480 }),
  frame('mf_t_hound_2', '獵犬', 2, { durability: 40, repair_coef: 1, frame_price: 4800 }),
  frame('mf_t_scout_1', '偵察機', 1, { durability: 33, repair_coef: 1, frame_price: 1800, hardpoints: [1, 2, 1] }),
]
const GUN = { id: 'mw_t_gun', name: '衝鋒機砲', class: 'lmg', grade: 2, dice: 4, type: 'physical', range: [2, 5], mag: 3, cover_mult: 1, traits: [], price: 3600 }
const RAM = { id: 'mw_t_ram', name: '撞角', class: 'melee', grade: 2, dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 4000 }
const part = (id: string, name: string, type: string, grade: number): Rec => ({ id, name, type, material: 'mech', brand: '星旗', grade, price: 100 * grade, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
const PARTS = [
  part('pt_t_plate_2', '板材 II', 'plate', 2), part('pt_t_plate_3', '板材 III', 'plate', 3), part('pt_t_sensor_2', '感測器 II', 'sensor', 2),
  part('pt_t_power_2', '電源 II', 'power', 2), part('pt_t_actuator_2', '致動器 II', 'actuator', 2), part('pt_t_neuron_2', '機械神經元 II', 'neuron', 2),
  part('pt_t_power_3', '電源 III', 'power', 3), part('pt_t_actuator_3', '致動器 III', 'actuator', 3), part('pt_t_barrel', '槍管', 'barrel', 2),
]
const MAP = {
  id: 'm_garage', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '修車廠' }, { id: 'F2', at: [3, 1], mark: 'F', name: '整備坑' }, { id: 'F3', at: [5, 1], mark: 'F', name: '雜貨店' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK = {
  id: 'garage_ui_test',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fac_shop', name: '修車廠', mech_service: 'shop' }, { id: 'fac_yard', name: '整備坑', mech_service: 'yard' }, { id: 'fac_plain', name: '雜貨店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_garage'] }],
    block: [{ id: 'b_garage', district: 'd_hive', name: '車廠街', kind: 'block', map: 'm_garage', exits: {}, facilities: { F1: { type: 'fac_shop', name: '修車廠' }, F2: { type: 'fac_yard', name: '整備坑' }, F3: { type: 'fac_plain', name: '雜貨店' } } }],
    mech_weapon: [GUN, RAM], mech_frame: FRAMES, part: PARTS,
    item: [{ id: 'mech_scrap_mf_t_mustang_2', name: '野馬殘件', desc: '殘件。', category: 'misc', grade: 2, size: 1, legal: 'free', kind: 'mech_scrap', frame: 'mf_t_mustang_2' }],
    mech_rule: [{ id: 'default', routes: { yard: { pool: ['mf_t_scout_1', 'mf_t_mustang_2', 'mf_t_hound_2', 'mf_t_mustang_3'] }, retire: { pool: ['mf_t_mustang_3'], guarantors: [] }, exclude: [] } }],
  },
} as unknown as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_t_mustang_2', grade: 2, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 43, state: 'intact',
  mounts: { weapons: ['mw_t_gun', null], plates: [null, null, null], aux: [null, null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
const give = (id: string, qty = 1) => ({ op: 'item', id, qty }) as never
const BAG = [give('pt_t_plate_2', 8), give('pt_t_plate_3', 2), give('pt_t_sensor_2'), give('pt_t_power_2'), give('pt_t_actuator_2', 2), give('pt_t_neuron_2', 2), give('pt_t_power_3'), give('pt_t_actuator_3'), give('mw_t_ram'), give('pt_t_barrel')]

function start(o: { mech?: Partial<MechUnit> | null; money?: number; at?: 'F1' | 'F2' | 'F3' } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.pc!.id
  const changes = [
    { op: 'cred', delta: (o.money ?? 60000) - e.money.cred },
    ...BAG,
    ...(o.mech === null ? [] : [{ op: 'mech.put', unit: unit({ pilot: pc, ...(o.mech ?? {}) }), seq: 1 }]),
  ]
  expect(e.commit({ summary: '給東西', changes: changes as never })).toBeNull()
  return { e, pinia, pc }
}
async function stand(e: Eng, at: 'F1' | 'F2' | 'F3'): Promise<void> {
  const r = await e.world.arrive('b_garage', at)
  expect(r.status).toBe('applied')
}
/** 另一個獨立的引擎讀同一份存檔：直接呼叫引擎函式，當標準答案 */
function oracle(e: Eng, content: ContentPack[] = [PACK]) {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, ...content], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const count = (e: Eng, id: string): number => e.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const minutes = (e: Eng) => toMinutes(e.state.time)
const unitOf = (e: Eng, id = 'm1'): MechUnit => mechOf(e.state, id)!

beforeEach(() => setActivePinia(createPinia()))

describe('機庫與整備視圖', () => {
  it('每一列、全身圖、耐久條、槽位都是引擎的數字；渲染出來有該有的記號', async () => {
    const { e, pinia, pc } = start({ mech: { durability_now: 30, state: 'damaged' } })
    await stand(e, 'F1')
    const g = oracle(e)
    const v = e.garage.view('m1')!
    expect(v).toEqual(garageView(g.k, g.state, 'm1'))
    expect(e.garage.list()).toEqual(ownView(g.k, g.state))
    expect(v.pilot.id).toBe(pc)
    const h = clean(await render(pinia, MechDialog, { entryId: 1 }))
    expect(h).toContain('data-mech-row="m1"')
    expect(text(h)).toContain(`${v.hull.now}`)
    expect(h).toContain('data-hull')
    expect(h).toContain('data-slot="weapons:0"')
    expect(h).toContain('data-slot="plates:2"')
    expect(h).toContain('data-slot="aux:1"')
    // 沒有機甲時：空的提示
    const empty = start({ mech: null })
    const h2 = clean(await render(empty.pinia, MechDialog, { entryId: 1 }))
    expect(h2).toContain('data-bay-empty')
  })
})

describe('修理與大修', () => {
  it('兩欄估價和引擎的 repairQuote 一樣；送修之後耐久、錢、板材、時間都照引擎變', async () => {
    const { e } = start({ mech: { durability_now: 13, state: 'heavy' } })
    await stand(e, 'F1')
    const g = oracle(e)
    const q = e.garage.repairQuote('m1', 25)!
    expect(q).toEqual(repairQuote(g.k, g.state, 'm1', 25, e.pc!.id))
    expect(q.shop.block).toBeNull()
    expect(q.shop.money).toBeGreaterThan(0)
    expect(q.shop.plates).toBe(2)
    const money0 = e.money.cred, plates0 = count(e, 'pt_t_plate_2') + count(e, 'pt_t_plate_3'), t0 = minutes(e)
    const r = e.garage.repair('m1', 25, 'shop')
    expect(r.why).toBeNull()
    expect(unitOf(e).durability_now).toBe(38)
    expect(e.money.cred).toBe(money0 - q.shop.money)
    expect(count(e, 'pt_t_plate_2') + count(e, 'pt_t_plate_3')).toBe(plates0 - q.shop.plates)
    expect(minutes(e) - t0).toBe(q.shop.minutes)
  })
  it('不在能修的地方：兩欄都灰掉，原因是引擎的同一句；按下去被擋、什麼都不變', async () => {
    const { e, pinia } = start({ mech: { durability_now: 13, state: 'heavy' } })
    await stand(e, 'F3')
    const q = e.garage.repairQuote('m1')!
    expect(q.self.block).toBeTruthy()
    expect(q.shop.block).toBeTruthy()
    const money0 = e.money.cred
    const r = e.garage.repair('m1', 10, 'shop')
    expect(r.why).toBe(q.shop.block)
    expect(e.money.cred).toBe(money0)
    expect(unitOf(e).durability_now).toBe(13)
    const h = clean(await render(pinia, MechDialog, { entryId: 1 }))
    expect(text(h)).toContain(q.shop.block!)
  })
  it('只修一部分：點數照給的算；損毀的機甲要先大修，大修之後可以啟動', async () => {
    const { e, pinia } = start({ mech: { durability_now: 0, state: 'wrecked', overhauled: false } })
    await stand(e, 'F1')
    expect(e.garage.repair('m1', 5, 'shop').why).toContain('大修')
    const g = oracle(e)
    const oh = e.garage.overhaulQuote('m1')!
    expect(oh).toEqual(overhaulQuote(g.k, g.state, 'm1', e.pc!.id))
    expect(oh.shop.block).toBeNull()
    const h = clean(await render(pinia, MechDialog, { entryId: 1 }))
    expect(h).toContain('data-overhaul-parts')
    const rows = partRows(oh.shop.parts)
    expect(rows.reduce((n, r) => n + r.qty, 0)).toBe(oh.shop.parts.length)
    expect(text(h)).toContain('要換的零件')
    expect(text(h)).toContain(rows[0]!.label)
    expect(h).toContain('data-oh-cost')
    const money0 = e.money.cred
    expect(e.garage.overhaul('m1', 'shop').why).toBeNull()
    expect(e.money.cred).toBe(money0 - oh.shop.money)
    const u = unitOf(e)
    expect(u.overhauled).toBe(true)
    expect(u.state).toBe('intact')
    expect(u.durability_now).toBe(e.garage.view('m1')!.hull.max)
  })
})

describe('換裝與升級', () => {
  it('換一件板材：預覽的耐久上限和實際一樣；拆下來的回背包；級太高的灰掉', async () => {
    const { e } = start()
    await stand(e, 'F1')
    const before = e.garage.view('m1')!
    const choices = e.garage.refitChoices('m1', 'plates', 0)
    // 候選、灰掉的原因、預覽全是引擎的 refitOptions／refitPreview（介面不再自己用零件種類篩）
    const g0 = oracle(e)
    expect(choices).toEqual(refitOptions(g0.k, g0.state, 'm1', 'plates', 0).map((o) => ({ item: o.part, name: o.name, qty: o.qty, grade: o.grade, block: o.block })))
    expect(e.garage.refitPreview('m1', 'plates', 0, 'pt_t_plate_2')).toEqual(refitPreview(g0.k, g0.state, { id: 'm1', slot: 'plates', index: 0, item: 'pt_t_plate_2' }))
    expect(e.garage.refitPreview('m1', 'plates', 0, 'pt_t_plate_3')).toBeNull()
    expect(choices.find((c) => c.item === 'pt_t_plate_3')!.block).toBe(refitBlock(g0.k, g0.state, { id: 'm1', slot: 'plates', index: 0, item: 'pt_t_plate_3' }))
    expect(e.garage.reframeChoices('m1')).toEqual(reframeOptions(g0.k, g0.state, 'm1'))
    expect(choices.map((c) => c.item).sort()).toEqual(['pt_t_plate_2', 'pt_t_plate_3'])
    expect(choices.find((c) => c.item === 'pt_t_plate_2')!.block).toBeNull()
    expect(choices.find((c) => c.item === 'pt_t_plate_3')!.block).toBeTruthy()
    const pv = e.garage.refitPreview('m1', 'plates', 0, 'pt_t_plate_2')!
    expect(pv.hull.max).toBeGreaterThan(before.hull.max)
    // 預覽不動存檔
    expect(unitOf(e).mounts.plates[0]).toBeNull()
    const bag = count(e, 'pt_t_plate_2')
    expect(e.garage.refit('m1', 'plates', 0, 'pt_t_plate_2').why).toBeNull()
    const after = e.garage.view('m1')!
    expect(after.hull.max).toBe(pv.hull.max)
    expect(after.hull.now).toBe(pv.hull.now)
    expect(after.slots.plates[0]!.item).toBe('pt_t_plate_2')
    expect(count(e, 'pt_t_plate_2')).toBe(bag - 1)
    // 拆下來：回背包、上限回到原來
    expect(e.garage.refit('m1', 'plates', 0, null).why).toBeNull()
    expect(count(e, 'pt_t_plate_2')).toBe(bag)
    expect(e.garage.view('m1')!.hull.max).toBe(before.hull.max)
  })
  it('放不進去的灰掉並寫引擎的原因（零件的級高過骨架）；輔助槽的預覽讀引擎的效果', async () => {
    const { e } = start()
    await stand(e, 'F1')
    const aux = e.garage.refitChoices('m1', 'aux', 0)
    expect(aux.map((c) => c.item)).toContain('pt_t_power_3')
    const hi = aux.find((c) => c.item === 'pt_t_power_3')!
    expect(hi.block).toBeTruthy()
    expect(e.garage.refit('m1', 'aux', 0, 'pt_t_power_3').why).toBe(hi.block)
    const base = e.garage.view('m1')!
    const pv = e.garage.refitPreview('m1', 'aux', 0, 'pt_t_power_2')!
    expect(pv.summary.duration).toBe(base.summary.duration + 1)
    expect(e.garage.refit('m1', 'aux', 0, 'pt_t_power_2').why).toBeNull()
    expect(e.garage.view('m1')!.summary.duration).toBe(pv.summary.duration)
    // 武器格只列機甲武器
    expect(e.garage.refitChoices('m1', 'weapons', 1).map((c) => c.item)).toEqual(['mw_t_ram'])
  })
  it('升級：估價是引擎的，升完骨架與級都換了', async () => {
    const { e } = start()
    await stand(e, 'F1')
    const g = oracle(e)
    const up = e.garage.view('m1')!.upgrade!
    expect(up).toEqual(upgradeQuote(g.k, g.state, 'm1', e.pc!.id))
    expect(up.shop.block).toBeNull()
    const money0 = e.money.cred
    expect(e.garage.upgrade('m1', 'shop').why).toBeNull()
    expect(unitOf(e).frame).toBe('mf_t_mustang_3')
    expect(unitOf(e).grade).toBe(3)
    expect(e.money.cred).toBe(money0 - up.shop.money)
    expect(e.garage.view('m1')!.upgrade).toBeNull()
  })
})

describe('備援路線與放哪', () => {
  it('墳場的三具與引擎的 routeOffers 一樣；沒有信譽灰掉；有了買得下來，機師是指定的人、重啟核心拿掉殘響', async () => {
    const { e, pc } = start({ mech: null })
    await stand(e, 'F2')
    const g = oracle(e)
    const r = e.garage.routes()!
    expect(r).toEqual(routeOffers(g.k, g.state))
    expect(r.yard.offers).toHaveLength(3)
    expect(r.pilots.map((p) => p.id)).toEqual([pc])
    const o = r.yard.offers[0]!
    expect(o.block ?? r.yard.block).toBeTruthy() // 信譽不夠
    expect(e.commit({ summary: '信譽', changes: [{ op: 'meter', kind: 'rep', key: METER_NONE_KEY, delta: 60 }] as never })).toBeNull()
    const o2 = e.garage.routes()!.yard.offers[0]!
    const buyOpts = { route: 'yard' as const, key: o2.key, pilot: pc }
    expect(e.garage.buyBlock(buyOpts)).toBeNull()
    const money0 = e.money.cred
    expect(e.garage.buy(buyOpts).why).toBeNull()
    expect(e.money.cred).toBe(money0 - o2.price)
    const rows = e.garage.list()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.where).toBe('yard')
    expect(rows[0]!.echo).toBe(true)
    expect(rows[0]!.pilot.id).toBe(pc)
    // 在整備坑領走、重啟核心
    const id = rows[0]!.id
    expect(e.garage.takeBlock(id)).toBeNull()
    expect(e.garage.take(id).why).toBeNull()
    expect(e.garage.list()[0]!.where).toBe('carried')
    const rb = e.garage.reboot(id)
    expect(rb.why).toBeNull()
    expect(['rebooted', 'failed']).toContain(rb.result)
    expect(e.garage.list()[0]!.echo).toBe(rb.result === 'failed')
  })
  it('fix-v015 Q8：每一列寫掛著什麼武器；名單只列主角與有機師路數的隊友，只剩主角也照常選得到、買得了', async () => {
    const { e, pinia, pc } = start({ mech: null })
    await stand(e, 'F2')
    const actor = (id: string, name: string, paths: Rec[]) => ({ id, name, role: 'companion', age: 25, gender: 'female', perks: [], hp: 40, load: 0, afterglow: 0, sink: 0, conditions: [], attrs: { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: {}, ext: { paths } })
    const join = (a: Rec) => expect(e.commit({ summary: '隊友', changes: [{ op: 'actor.add', actor: a }, { op: 'party', id: a.id }] as never })).toBeNull()
    expect(e.commit({ summary: '信譽', changes: [{ op: 'meter', kind: 'rep', key: METER_NONE_KEY, delta: 60 }] as never })).toBeNull()
    join(actor('a_medic', '小醫', [{ path: 'medic', slot: 'main', tier: 3 }]))
    const radios = (h: string) => [...h.matchAll(/data-pilot="([^"]+)"/g)].map((m) => m[1])
    let h = clean(await render(pinia, RoutesPanel))
    expect(radios(h)).toEqual([pc])
    expect(h).toContain('aria-checked="true"')
    expect(h).not.toContain('data-no-pilot')
    for (const o of e.garage.routes()!.yard.offers) {
      expect(o.weapons.map((w) => w.name)).toEqual(['衝鋒機砲'])
      expect(e.garage.buyBlock({ route: 'yard', key: o.key, pilot: pc })).toBeNull()
    }
    expect(text(h).match(/武器：衝鋒機砲/g)).toHaveLength(3)
    join(actor('a_pilot', '小飛', [{ path: 'gunner', slot: 'main', tier: 3 }, { path: 'pilot', slot: 'sub', tier: 1 }]))
    h = clean(await render(pinia, RoutesPanel))
    expect(radios(h)).toEqual([pc, 'a_pilot'])
    expect(e.garage.buyBlock({ route: 'yard', key: '0', pilot: 'a_medic' })).toBe('小醫沒有機師路數，開不了機甲。')
    // 標售日的那幾列寫不帶武器
    expect(e.commit({ summary: '等到週五', changes: [{ op: 'time', minutes: ((4 - e.state.time.day) * 1440) }] as never })).toBeNull()
    expect(text(clean(await render(pinia, RoutesPanel)))).toContain('不帶武器')
  })
  it('fix-v015b R3：寫明先扣帳戶、不夠整筆用現金；價錢的圖示照實際會付的那一種', async () => {
    const { e, pinia } = start({ mech: null })
    await stand(e, 'F2')
    expect(e.commit({ summary: '信譽', changes: [{ op: 'meter', kind: 'rep', key: METER_NONE_KEY, delta: 60 }] as never })).toBeNull()
    const icons = (h: string) => [...h.matchAll(/data-offer="yard[^>]*>[\s\S]*?class="money (acc|cash)"/g)].map((m) => m[1])
    let h = clean(await render(pinia, RoutesPanel))
    expect(text(h)).toContain('付款先扣帳戶；帳戶不夠，整筆改用現金。')
    expect(icons(h)).toEqual(['acc', 'acc', 'acc'])
    expect(e.commit({ summary: '換錢', changes: [{ op: 'cred', delta: 10 - e.money.cred }, { op: 'cash', delta: 60000 }] as never })).toBeNull()
    h = clean(await render(pinia, RoutesPanel))
    expect(icons(h)).toEqual(['cash', 'cash', 'cash'])
    const cash0 = e.money.cash
    const o = e.garage.routes()!.yard.offers[0]!
    const res = e.garage.buy({ route: 'yard', key: o.key })
    expect(res.why).toBeNull()
    expect(res.lines[0]).toContain('（付現金）')
    expect([e.money.cred, cash0 - e.money.cash]).toEqual([10, o.price])
  })
  it('標售只在標售日；沒有可以當機師的人時整頁灰掉、原因句對', async () => {
    const { e, pinia } = start()
    await stand(e, 'F2')
    const r = e.garage.routes()!
    expect(r.pilots).toEqual([])
    expect(r.yard.block).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    expect(r.retire.block).toBeTruthy()
    expect(e.garage.buyBlock({ route: 'yard', key: '0' })).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    const h = clean(await render(pinia, RoutesPanel))
    expect(h).toContain('data-no-pilot')
    // 同一句只寫一次（fix-v015b R3）
    expect(text(h).split('你已經有機甲了').length - 1).toBe(1)
    expect(text(h)).toContain('你已經有機甲了，隊上也沒有別的機師可以接。')
  })
  it('車庫的入口在沒有自己的車庫時灰掉，原因是引擎的句子', async () => {
    const { e } = start()
    const v = e.garage.view('m1')!
    const into = v.moves.find((m) => m.to === 'garage')!
    expect(into.block).toBeTruthy()
    expect(e.garage.moveBlock('m1', 'garage')).toBe(into.block)
    expect(e.garage.move('m1', 'garage').why).toBe(into.block)
    expect(unitOf(e).where).toBe('carried')
  })
})

describe('緊急處理', () => {
  it('損毀的修不了；有板材做得到，用掉一件板材', async () => {
    const { e } = start({ mech: { durability_now: 20, state: 'damaged' } })
    expect(e.garage.patchBlock('m1')).toBeNull()
    const plates0 = count(e, 'pt_t_plate_2') + count(e, 'pt_t_plate_3')
    const r = e.garage.patch('m1')
    expect(r.why).toBeNull()
    expect(count(e, 'pt_t_plate_2') + count(e, 'pt_t_plate_3')).toBe(plates0 - 1)
    expect(e.garage.patchBlock('m1')).toContain('緊急處理過了')
    const w = start({ mech: { durability_now: 0, state: 'wrecked' } })
    expect(w.e.garage.patchBlock('m1')).toContain('損毀')
  })
})

describe('帳單的整備費', () => {
  it('每週帳單多「<機甲名>整備」一行，欠的週數讀引擎', async () => {
    const { e, pinia } = start({ mech: { upkeep_owed: 2, since: 0 } })
    // 取得之後的第二個週一起才收：先過一週
    expect(e.commit({ summary: '過一週', changes: [{ op: 'time', minutes: 8 * 1440 }] as never })).toBeNull()
    const p = e.bills.preview()
    const row = billRows(p).dues.find((d) => d.id === 'mech_upkeep:m1')
    expect(row).toBeTruthy()
    expect(row!.name).toBe('野馬整備')
    expect(e.garage.owedOf('mech_upkeep:m1')).toBe(2)
    expect(e.garage.owedOf('rent')).toBeNull()
    const h = clean(await render(pinia, BillsDialog, { entryId: 1 }))
    expect(h).toContain('data-bill="mech_upkeep:m1"')
    expect(text(h)).toContain('欠了 2 週')
  })
})

describe('出發前的機甲', () => {
  it('每位機師帶著哪一具、五項各自的結果與原因都是引擎的 ownView', async () => {
    const { e, pinia, pc } = start({ mech: { where: 'garage' } })
    const rows = e.garage.list()
    expect(rows[0]!.pilot.id).toBe(pc)
    expect(rows[0]!.checks.map((c) => c.key)).toEqual(['own', 'formation', 'sync', 'carried', 'battle'])
    const carried = rows[0]!.checks.find((c) => c.key === 'carried')!
    expect(carried.ok).toBe(false)
    const h = clean(await render(pinia, StartSummary))
    expect(h).toContain('data-start-row="m1"')
    expect(h).toContain('data-check="m1:carried"')
    expect(text(h)).toContain(carried.reason!)
    // 沒有機甲：不佔位置
    const none = start({ mech: null })
    expect(clean(await render(none.pinia, StartSummary))).not.toContain('data-start-summary')
  })
})

describe('掃原始碼', () => {
  it('GarageDialog、MechDialog 與整備的元件不再 import 舊的假資料、沒有修理費或耐久上限的算式', async () => {
    const files = import.meta.glob('../../src/components/garage/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const all = { MechDialog: mechDialogSrc, ...files }
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(6)
    // 修車廠（載具）的對話框只要不再讀舊的機甲假資料；載具的修理還沒有搬進引擎（回報裡有）
    expect(garageDialogSrc).not.toMatch(/data\/garage['"]/)
    expect(garageDialogSrc).not.toMatch(/MECH_WEAPONS|MechState|mechMax|START_MECH/)
    for (const [name, src] of Object.entries(all)) {
      expect(src, name).not.toMatch(/data\/garage['"]/)
      expect(src, name).not.toMatch(/REPAIR_PER_PT|UPKEEP_WEEK|MECH_CAP|PLATE_HP|MUSTANG_FRAME|START_MECH|mechMax\(/)
      expect(src, name).not.toMatch(/repair_base|repair_per|\*\s*0\.08|\*\s*0\.4|Math\.random/)
      expect(src, name).not.toMatch(/g\.mech\b/)
    }
    expect(mechDialogSrc).toContain('e.garage')
    expect(mechsOf(oracle(start().e).state)).toHaveLength(1)
  })
})
