// 驗收測試：dev/work/0cd-item-info-2.md（cpp-ui）。裝備詳細資訊補齊（0bb 的後續）：子網、診所拆除與換零件與修理與鎖、名冊、夥伴穿著、
// 組裝、家園箱子、送禮、建角「身上已經有的」都掛共用的 ItemInfo；橋的容量（引擎的 BridgeCapacity）出現在詳情裡。
// 不變式 2869：列出義體、裝備、武器、道具的畫面都有詳細性能與功用（同一個 ItemInfo）；橋的容量讀引擎、UI 不算；零件的晶片與軟體多列容量與配分（資料上寫的數字）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ClinicDialog from '../../src/dialogs/ClinicDialog.vue'
import NetTab from '../../src/dialogs/character/NetTab.vue'
import RosterDialog from '../../src/dialogs/RosterDialog.vue'
import ItemInfo from '../../src/components/ItemInfo.vue'
import WornInfo from '../../src/components/WornInfo.vue'
import { bridgeCapRows, infoIdOf, itemInfoOf, type InfoNames } from '../../src/lib/itemInfo'
import { wearDeck } from '../helpers/wearDeck'
import clinicSrc from '../../src/dialogs/ClinicDialog.vue?raw'
import netSrc from '../../src/dialogs/character/NetTab.vue?raw'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import dressSrc from '../../src/dialogs/character/PartnerDress.vue?raw'
import partListSrc from '../../src/dialogs/craft/PartList.vue?raw'
import assembleSrc from '../../src/dialogs/craft/AssemblePane.vue?raw'
import stashSrc from '../../src/components/home/StashPanel.vue?raw'
import talkSrc from '../../src/dialogs/TalkDialog.vue?raw'
import ownedSrc from '../../src/components/creation/OwnedList.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const NAMES: InfoNames = { attr: (a) => a, skill: (a) => a, status: () => undefined, brand: (b) => b, content: () => undefined, partType: (t) => t }
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
const give = (id: string, qty = 1, data?: Rec) => ({ op: 'item', id, qty, ...(data ? { data } : {}) }) as never

// ---- 純函式：橋的容量列、零件的晶片與軟體、背包 uid 找回設計圖 ----
describe('橋的容量（lib/itemInfo）', () => {
  const CAP = {
    total: 60, chip: 52,
    split: { meat: 14, net: 16, social: 12, media: 10 },
    from: { meat: { share: 13, floor: 0, affinity: 1 }, net: { share: 16, floor: 0, affinity: 0 }, social: { share: 13, floor: -1, affinity: 0 }, media: { share: 10, floor: 0, affinity: 0 } },
  }
  it('bridgeCapRows：晶片總量加四類各自的容量與組成（是 0 的不寫），數字照引擎給的', () => {
    const rows = bridgeCapRows(CAP)
    const by = Object.fromEntries(rows.map((r) => [r.key, r.value]))
    expect(by['bridge.chip']).toBe('52')
    expect(by['bridge.meat']).toBe('14（分到 13、零件親和 +1）')
    expect(by['bridge.social']).toBe('12（分到 13、補到下限 -1）')
    expect(by['bridge.media']).toBe('10（分到 10）')
    expect(rows.map((r) => r.key)).toEqual(['bridge.chip', 'bridge.meat', 'bridge.net', 'bridge.social', 'bridge.media'])
  })
  it('橋的設計圖帶引擎的容量就多這幾列、isBridge 是真；不是橋沒有', () => {
    const bp = { id: 'b', kind: 'cyberware', name: '橋', desc: '', brand: 'x', grade: 2, legal: 'free', price: 9, size: 0, weight: 0, slot: 'bridge', invasiveness: 'invasive', sink_cost: 4, bridge: { tuning_slots: 2 }, require: [], optional: [] }
    const withCap = itemInfoOf({ blueprint: bp as never, bridge: CAP }, NAMES)!
    expect(withCap.isBridge).toBe(true)
    expect(withCap.rows.filter((r) => r.key.startsWith('bridge.')).map((r) => r.key)).toHaveLength(5)
    expect(withCap.typeName).toBe('橋')
    expect(itemInfoOf({ blueprint: bp as never }, NAMES)!.rows.some((r) => r.key.startsWith('bridge.'))).toBe(false)
    const arm = itemInfoOf({ blueprint: { ...bp, slot: 'arm', bridge: undefined } as never, bridge: CAP }, NAMES)!
    expect(arm.isBridge).toBe(false)
    expect(arm.rows.some((r) => r.key.startsWith('bridge.'))).toBe(false)
  })
  it('零件：晶片寫總容量、軟體寫四類的配分（資料上的數字）', () => {
    const chip = itemInfoOf({ part: { id: 'c', name: '晶片', type: 'chip', material: 'mech', brand: 'x', grade: 2, price: 1, legal: 'free', cells: 1, stats: {}, size: 1, weight: 0, state: 'new', bridge: { capacity: 52 } } as never }, NAMES)!
    expect(chip.rows.find((r) => r.key === 'bridge.capacity')?.value).toBe('52')
    const sw = itemInfoOf({ part: { id: 's', name: '軟體', type: 'software', material: 'mech', brand: 'x', grade: 2, price: 1, legal: 'free', cells: 1, stats: {}, size: 1, weight: 0, state: 'new', bridge: { split: { meat: 1, net: 3, social: 0, media: 1 } } } as never }, NAMES)!
    expect(sw.rows.find((r) => r.key === 'bridge.split')?.value).toBe('肉身 1・內海 3・媒體 1')
  })
  it('infoIdOf：背包用 uid 指組好的成品，找回設計圖的 id；找不到就是原來的', () => {
    const inv = [{ id: 'wpn_x', data: { uid: 'U1' } }, { id: 'it_a' }]
    expect(infoIdOf(inv, 'U1')).toBe('wpn_x')
    expect(infoIdOf(inv, 'it_a')).toBe('it_a')
  })
})

// ---- 診所：拆除、換零件、修理、鎖；身上的橋的容量 ----
const part = (id: string, type: string, o: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const PARTS: Rec[] = [
  part('pt_plate', 'plate', { stats: { armor: 2 } }), part('pt_act', 'actuator'), part('pt_neuron', 'neuron'), part('pt_lens', 'sensor'),
  part('pt_chip52', 'chip', { bridge: { capacity: 52 } }), part('pt_sw_even', 'software', { bridge: { split: { meat: 1, net: 1, social: 1, media: 1 } } }),
]
const bp = (id: string, o: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, require: [], optional: [], ...o })
const STOCK: Record<string, Rec> = { bp_arm: { plate: 'pt_plate', actuator: 'pt_act', neuron: 'pt_neuron' }, bp_bridge: { chip: 'pt_chip52', software: 'pt_sw_even' } }
const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{ id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }] }],
}
const BODY_PACK = {
  id: 'info2_test',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fac_clinic', name: '正規診所', clinic: { grade: 'clinic' } }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_clinic', name: '清和診所' } } }],
    part: PARTS,
    blueprint: [
      bp('bp_arm', { name: '義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, grade: 3, effects: [{ attr: 'body', amount: 1 }], require: [{ type: 'plate' }, { type: 'actuator' }, { type: 'neuron' }] }),
      bp('bp_bridge', { name: '通用橋', slot: 'bridge', invasiveness: 'invasive', sink_cost: 4, grade: 2, bridge: { tuning_slots: 2 }, require: [{ type: 'chip' }, { type: 'software' }] }),
    ],
    item: [{ id: 'it_shirt', name: '襯衫', desc: '一件襯衫。', category: 'clothing', grade: 1, size: 1, legal: 'free', covers: ['upper'], exposure: 1 }],
    cyber_rule: [{ id: 'default', self_requires: [] }],
  },
} as unknown as ContentPack

async function startBody() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [BODY_PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.pc!.id
  const pieces = [{ uid: 'B_START', bp: 'bp_bridge', kind_of: 'blueprint', slot: 'bridge', parts: STOCK.bp_bridge, sink: 4, at: 0, registered: true }]
  expect(e.commit({ summary: '給東西', changes: [{ op: 'cred', delta: 20000 - e.money.cred }, give('it_shirt'), give('bp_arm', 1, { uid: 'P_ARM', parts: STOCK.bp_arm }), { op: 'actor.ext', id: pc, key: 'cyber', value: { pieces } }] as never })).toBeNull()
  expect((await e.world.arrive('b_street', 'F1')).status).toBe('applied')
  expect(e.body.install({ uid: 'P_ARM', via: 'clinic', side: 'l' })).toBeNull()
  return { e, pinia, pc }
}

describe('診所：拆除、換零件、修理、鎖都有詳情', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('拆下：選了一件身上的義體，右欄的報價底下有那一件的詳細性能', async () => {
    const { pinia } = await startBody()
    const h = await render(pinia, ClinicDialog, { entryId: 1, tab: 'remove', uid: 'P_ARM', via: 'clinic' })
    expect(h).toContain('data-remove-info')
    expect(h).toContain('data-iinfo="bp_arm"')
    expect(h).toContain('data-key="sink"')
  })
  it('拆下：沒選就沒有詳情；原始碼的換零件、修理、鎖三處也掛了（要先點選才出現，這裡看掛點）', async () => {
    const { pinia } = await startBody()
    const h = await render(pinia, ClinicDialog, { entryId: 1, tab: 'remove' })
    expect(h).not.toContain('data-remove-info')
    for (const k of ['data-modify-info', 'data-modify-part-info', 'data-repair-info', 'data-lock-info']) expect(clinicSrc, k).toContain(k)
  })
})

describe('橋的容量出現在詳情裡（身上的橋：引擎的 bridgeCapacityOf）', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('身上那一座橋的 ItemInfo 有晶片總量與四類容量，數字就是引擎的 capacity', async () => {
    const { e, pinia } = await startBody()
    const cap = e.body.capacity()!
    expect(cap.chip).toBe(52)
    const h = await render(pinia, ItemInfo, { id: 'bp_bridge' })
    expect(h).toContain('data-key="bridge.chip"')
    for (const c of ['meat', 'net', 'social', 'media'] as const) {
      expect(h, c).toContain(`data-key="bridge.${c}"`)
      expect(h, c).toMatch(new RegExp(`data-key="bridge\\.${c}"[^>]*><span[^>]*>[^<]*</span><b[^>]*>${cap.split[c]}（`))
    }
  })
  it('不是橋的東西沒有橋容量的列；零件（晶片）有總容量、軟體有配分', async () => {
    const { pinia } = await startBody()
    expect(await render(pinia, ItemInfo, { id: 'bp_arm' })).not.toContain('data-key="bridge.')
    expect(await render(pinia, ItemInfo, { id: 'pt_chip52' })).toContain('data-key="bridge.capacity"')
    expect(await render(pinia, ItemInfo, { id: 'pt_sw_even' })).toContain('data-key="bridge.split"')
  })
})

describe('名冊與夥伴穿著', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('WornInfo：身上穿著的每一格有名字與詳情（引擎的 gear.dress 與 gear.info）', async () => {
    const { e, pinia, pc } = await startBody()
    expect(e.gear.equip('it_shirt')).toBeNull()
    const h = await render(pinia, WornInfo, { actor: pc })
    expect(h).toContain('data-worn-info')
    expect(h).toContain('data-worn-slot=')
    expect(h).toContain('data-iinfo="it_shirt"')
    expect(h).toContain('襯衫')
  })
  it('名冊：成員卡有「裝備」鈕（展開 PartnerDress：可脫、可換、看得到手上帶的）；對話框照常畫', async () => {
    const { pinia } = await startBody()
    const h = await render(pinia, RosterDialog, { entryId: 1 })
    expect(h).toContain('data-members')
    expect(rosterSrc).toContain('<PartnerDress')
    expect(rosterSrc).toContain('data-worn=')
  })
})

// ---- 子網：甲板、構裝、腳本、SKIN ----
const NET_PACK = {
  id: 'info2_net',
  content: {
    weapon_class: [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }],
    deck: [{ id: 'dk_ii', name: '測試甲板 II', desc: '甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free', ram: { max: 2, regen: 1 } }],
    construct: [{ id: 'cs_b', class: 'weapon', name: '乙', grade: 1, legal: 'register', type: 'neural', ram: 1, archetype: 'rifle' }],
    skin: [{ id: 'sk_a', name: '甲衣', style: 'x', style_value: 1, exposure: 0, cut: 'neutral', adult: false }],
    item: [{ id: 'it_s', name: '退熱貼', desc: '退熱貼。', category: 'consumable', grade: 1, size: 0, legal: 'free', tags: ['script'] }],
  },
} as unknown as ContentPack

describe('子網（NetTab）：甲板、構裝、腳本、SKIN 都有詳情', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('裝著的甲板、裝著的構裝（選到時）、腳本、每一套 SKIN 都有詳細性能的摺疊', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e: Eng = useEngine()
    e.newGame({ seed: 7, testContent: [NET_PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    expect(e.commit({ summary: '給東西', changes: [give('dk_ii', 1, { uid: 'D1' }), give('cs_b'), give('sk_a'), give('it_s', 2)] as never })).toBeNull()
    expect(wearDeck(e, 'D1')).toBeNull()
    expect(e.deck.install('cs_b')).toBeNull()
    const h = await render(pinia, NetTab)
    expect(h).toContain('data-deck-info')
    expect(h).toContain('data-iinfo="dk_ii"')
    expect(h).toContain('data-skin-info')
    expect(h).toContain('data-iinfo="sk_a"')
    expect(h).toContain('data-script-info')
    expect(h).toContain('data-iinfo="it_s"')
    for (const k of ['data-construct-info', 'data-cand-info', 'data-bagdeck-info']) expect(netSrc, k).toContain(k)
  })
})

describe('其餘列出義體、裝備、道具的畫面都掛 ItemInfo', () => {
  it('夥伴穿著、組裝（設計圖與零件）、家園箱子、送禮、建角已經有的', () => {
    for (const [name, src] of [['PartnerDress', dressSrc], ['PartList', partListSrc], ['AssemblePane', assembleSrc], ['StashPanel', stashSrc], ['TalkDialog', talkSrc], ['OwnedList', ownedSrc]] as const) {
      expect(src, name).toContain('<ItemInfo')
    }
    expect(partListSrc).toContain(':part="r.part"')
  })
  it('元件不寫規則：ItemInfo 之外沒有自己拼容量或規格', () => {
    for (const src of [netSrc, clinicSrc, rosterSrc]) expect(src).not.toMatch(/capacityOfProduct|stockFacts/)
  })
})
