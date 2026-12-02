// 驗收測試：dev/work/M5-home-links.md（cpp-feature）。M4 的功能認得家園的房間用途與箱子：
//   在家組裝與換零件看工作間（難度 −1、換零件時間減半）、自己修義體看工作間、自己動刀看診療室（侵入度一般以下）、醫療的自己動刀看診療室、
//   診療室睡一覺算傷口處理過、接入室從家裡潛入、安穩的家每週多降沉溺（snug:<週>）、轉播站算剪片的地點、在家組裝時箱子算背包的延伸（craft.stock、home_take uid）。
// 使用者 2026-12-02 定的兩件：搬家時家具與箱子都跟著走（待擺放清單）、rest 睡覺時告訴 hook 睡在哪（家的加成只套在睡在家時）。
// 規格：DOWNTIME 2.2、2.3、7.2、7.4、7.6、7.7；CRAFTING 第 10 節；CYBERWARE 第 2 節；CYBERSPACE 2.2 節；MEDIA 第 3 節。
// 內容一律用測試自帶的最小假資料：一條街、一張 14 × 6 的家（四間房 a～d 並排，E 在 (4,0)；(4,1) 是大門口，家具不能擋）、十來件家具與零件。
// 時間：測試從第 3 天 10:00 開始。

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Condition, ContentPack, Feature, ReportDraft } from '../../src'
import { Rng, toMinutes } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import { assembleBlock, assembleDraft, assemblyPreview, craftFeature, swapBlock, swapDraft, swapPreview } from '../../src/features/craft'
import { cyberwareFeature, installBlock, removeBlock, repairBlock, repairDraft } from '../../src/features/cyberware'
import { HOME_ACCESS_SAFE, diveFeature, diveOptions, enter as diveEnter, exit as diveExit, readDive } from '../../src/features/dive'
import { gearFeature } from '../../src/features/gear'
import { enterDraft, exitDraft, homeFeature, homeView, pickUp, place, placeCheck, readHome, rentDraft, setMainDraft, stashCash, stashTake, stashView } from '../../src/features/home'
import { mediaFeature, editPlace } from '../../src/features/media'
import { medicalFeature, woundSurgeryBlock } from '../../src/features/medical'
import { restFeature, sleepDraft, sleepOptions } from '../../src/features/rest'
import { sinkFeature } from '../../src/features/sink'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 版面 ----

const LAYOUT = ['####E#########', '#............#', '#............#', '#............#', '#............#', '##############']
const ZONES = ['##############', '#aaabbbcccddd#', '#aaabbbcccddd#', '#aaabbbcccddd#', '#............#', '##############']
const ROOMS = { a: { name: '臥室間', slots: 4 }, b: { name: '工作間', slots: 4 }, c: { name: '診療間', slots: 4 }, d: { name: '接入間', slots: 4 } }
const HOME_MAP: Rec = {
  id: 'lk', kind: 'home', size: [14, 6], rooms: ROOMS,
  sheets: [{ id: 'main', name: 'lk', size: [14, 6], layout: LAYOUT, zones: ZONES, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
}
const STREET: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '別處' }, { id: 'F3', at: [5, 1], mark: 'F', name: '野外' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}

// ---- 內容 ----

const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })
const part = (id: string, type: string, over: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...over })
const bp = (id: string, over: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, brand: 'hz', grade: 2, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...over })

const ITEMS: Rec[] = [
  furn('bed1', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2] }),
  furn('bench', '機械工作台', { function: 'workbench', size: [2, 1] }),
  furn('chair', '手術椅', { function: 'surgery', size: [1, 1] }),
  furn('pod', '接入艙', { function: 'netpod', size: [2, 1] }),
  furn('box', '置物箱', { function: 'storage', storage: 12, size: [1, 1] }),
  furn('safe', '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
  furn('plant', '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
]
const PARTS: Rec[] = [
  part('pt_barrel', 'barrel', { price: 200, stats: { hit: 1, damage: 2 } }),
  part('pt_barrel_ka', 'barrel', { price: 200, brand: 'ka', stats: { hit: 2 } }),
  part('pt_action', 'action', { price: 200, stats: { damage: 1 } }),
  part('pt_skin_bio', 'skin', { price: 200, material: 'bio' }),
  part('pt_plate', 'plate', { price: 150, stats: { armor: 2 } }),
  part('pt_act', 'actuator', { price: 150 }),
  part('pt_neuron', 'neuron', { price: 100 }),
]
const BLUEPRINTS: Rec[] = [
  bp('bp_pistol', { kind: 'weapon', name: '手槍', class: 'pistol', carry: 'side', require: [{ type: 'barrel' }, { type: 'action' }], stock: { barrel: 'pt_barrel', action: 'pt_action' } }),
  bp('bp_ears', { kind: 'cyberware', name: '獸耳', slot: 'ear_throat', invasiveness: 'light', sink_cost: 3, grade: 1, needs_bridge: false, require: [{ type: 'skin', material: 'bio' }] }),
  bp('bp_mid', { kind: 'cyberware', name: '義軀', slot: 'torso', invasiveness: 'invasive', sink_cost: 5, needs_bridge: false, require: [{ type: 'skin', material: 'bio' }] }),
  bp('bp_heavy', { kind: 'cyberware', name: '重型義軀', slot: 'torso', invasiveness: 'heavy', sink_cost: 8, needs_bridge: false, require: [{ type: 'skin', material: 'bio' }] }),
  bp('bp_arm', { kind: 'cyberware', name: '義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, require: [{ type: 'plate' }, { type: 'actuator' }, { type: 'neuron' }] }),
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'mechanics', name: '機械', attr: 'tech', desc: '機械。' },
  { id: 'cyberware', name: '義體學', attr: 'tech', desc: '義體學。' }, { id: 'medicine', name: '醫療', attr: 'tech', desc: '醫療。' },
]
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: ['concealable'], attr: 'reflex', skill: 'firearms' }]

const baseContent = (): Record<string, Rec[]> => ({
  special_map: [structuredClone(STREET), structuredClone(HOME_MAP)],
  facility_type: [{ id: 'fac_home', name: '公寓' }, { id: 'fac_clinic', name: '診所', clinic: { grade: 'clinic' } }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
  block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別的公寓' }, F3: { type: 'fac_clinic', name: '診所' } } }],
  residence: [
    { id: 'r_unit', name: '四號塔的單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, rent: 100, layouts: { 2: 'lk' } },
    { id: 'r_small', name: '一級的小屋', district: 'd_hive', block: 'b_hive', facility: 'F2', level: 1, rent: 100, layouts: { 1: 'lk' } },
  ],
  item: structuredClone(ITEMS), part: structuredClone(PARTS), blueprint: structuredClone(BLUEPRINTS), skill: structuredClone(SKILLS), weapon_class: structuredClone(WEAPONS),
  battle_status: [{ id: 'limb_hurt', name: '肢體受創', desc: '肢體受創。', until: 'battle_end', kind: 'wound', mods: { hit: -2 } }],
  bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
})

const packOf = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c = baseContent()
  patch(c)
  return { id: 'home_links_test', content: c as unknown as ContentPack['content'] }
}

/** 替身：條件 ability 永遠成立（abilities 註冊的那個；沒有就沒有自己動刀與工坊）。衍生數值 armor_body（gear 的那個，醫療用）。 */
const STUBS: Feature = {
  id: 'links_stubs',
  install(k) {
    k.conditions.register<Condition>({ kind: 'ability', owner: 'links_stubs', validate: () => [], test: (c) => c.daily !== 'workshop' })
    if (!k.stats.hasStat('armor_body')) k.stats.defineStat({ id: 'armor_body', owner: 'links_stubs', name: '護甲', base: () => 3 })
  },
}

interface Opts {
  pack?: ContentPack
  extra?: Feature[]
  pc?: Rec
  /** 沒有家園（用來驗「家園沒裝」的行為） */
  noHome?: boolean
}

const make = (o: Opts = {}) => {
  // 沒有家園的局：內容不放 residence 與家的版面（那兩種內容種類是 home 定義的）
  const pack = o.pack ?? (o.noHome ? packOf((c) => { delete c.residence; c.special_map = [structuredClone(STREET)] }) : packOf())
  const features: Feature[] = [
    characterFeature, worldFeature, billsFeature, ...(o.noHome ? [] : [homeFeature]), restFeature, gearFeature, craftFeature, cyberwareFeature, medicalFeature, diveFeature, sinkFeature, STUBS, ...(o.extra ?? []),
  ]
  const { game } = makeGame({
    features, content: [pack], seed: 7,
    pc: { hp: 40, attrs: { tech: 14 }, skills: { firearms: 2, mechanics: 2, cyberware: 2, medicine: 2 }, ext: { bridge: { sensitivity: 40, tolerance: 20, craving: 10, docility: 0 } }, ...(o.pc ?? {}) },
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const stand = (g: G, at: string) => { g.commit(arrive(g.k, g.state, 'b_hive', at)) }
const last = (g: G) => g.state.reports[g.state.reports.length - 1]!
const home = (g: G, id = 'r_unit') => readHome(g.state).bases[id]!
const count = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

/** 把每一次 next() 固定成 v，只包住 fn。 */
function withDice<T>(v: number, fn: () => T): T {
  const spy = vi.spyOn(Rng.prototype, 'next')
  spy.mockReturnValue(v)
  try {
    return fn()
  } finally {
    spy.mockRestore()
  }
}
afterEach(() => { vi.restoreAllMocks() })
const NAT14 = 0.65

/** 租好、站在設施上；enter 為 true 就進門。 */
function inHome(o: Opts & { enter?: boolean; id?: string } = {}): G {
  const g = make(o)
  const id = o.id ?? 'r_unit'
  g.commit(rentDraft(g.k, g.state, id))
  stand(g, id === 'r_unit' ? 'F1' : 'F2')
  if (o.enter) g.commit(enterDraft(g.k, g.state))
  return g
}
/** 擺家具（不用在家裡）。 */
const put = (g: G, item: string, x: number, y: number, rot?: 0 | 90 | 180 | 270, base = 'r_unit') => {
  g.state.inventory.push({ id: item, qty: 1 })
  g.commit(place(g.k, g.state, { item, x, y, base, ...(rot !== undefined ? { rot } : {}) }))
  return home(g, base).furniture.at(-1)!.uid
}
const BENCH_AT: [number, number] = [5, 2]
const CHAIR_AT: [number, number] = [8, 2]
const POD_AT: [number, number] = [10, 2]
const uidOf = (g: G, item: string, base = 'r_unit'): string => home(g, base).furniture.find((f) => f.item === item)!.uid
const give = (g: G, id: string, qty = 1) => { g.state.inventory.push({ id, qty }) }
const know = (g: G, ...ids: string[]) => { g.state.ext.craft = { known: ids } }
/** 直接把東西放進一個箱子（箱子的 uid 是家具的 uid）。 */
const fill = (g: G, box: string, stacks: Array<{ id: string; qty: number; data?: Rec }>, base = 'r_unit') => {
  const h = readHome(g.state)
  h.bases[base]!.stash[box] = stacks
  g.state.ext.home = JSON.parse(JSON.stringify(h))
}
const PISTOL_PARTS = { barrel: 'pt_barrel', action: 'pt_action' }
const asm = (o: Rec = {}) => ({ blueprint: 'bp_pistol', parts: PISTOL_PARTS, maker: 'self' as const, ...o })

// ===================================================================================================================
// 工作間（craft）
// ===================================================================================================================

describe('工作間：在家組裝與換零件看家具，不看等級', () => {
  it('二級的家沒擺工作台：在家組裝被擋，原因寫工作間；擺了（工作台在工作間）才做得了', () => {
    const g = inHome()
    know(g, 'bp_pistol')
    give(g, 'pt_barrel')
    give(g, 'pt_action')
    expect(assembleBlock(g.k, g.state, asm())).toContain('工作間')
    put(g, 'bench', ...BENCH_AT)
    expect(assembleBlock(g.k, g.state, asm())).toBeNull()
  })

  it('組裝難度比不在工作間少 1（預覽多一行「工作間」）；不在家了又回到原來的難度（站在別處被擋）', () => {
    const g = inHome()
    know(g, 'bp_pistol')
    give(g, 'pt_barrel')
    give(g, 'pt_action')
    put(g, 'bench', ...BENCH_AT)
    const pv = assemblyPreview(g.k, g.state, asm())
    // 手槍二級：標準 DC 13；工作間 −1
    expect(pv.difficulty).toMatchObject({ base: 13, workroom: -1, total: 12 })
    expect(pv.difficulty!.lines.find((l) => l.id === 'workroom')).toMatchObject({ value: -1 })
    expect(pv.check!.dc).toBe(12)
    // 工作台搬走：又被擋
    g.commit(pickUp(g.k, g.state, uidOf(g, 'bench')))
    expect(assembleBlock(g.k, g.state, asm())).toContain('工作間')
    // 站到別處（不在任何住處）：被擋
    put(g, 'bench', ...BENCH_AT)
    stand(g, 'F3')
    expect(assembleBlock(g.k, g.state, asm())).toContain('工作間')
  })

  it('一級的家只要擺了工作台也行（家園有裝：不看等級）', () => {
    const g = inHome({ id: 'r_small' })
    know(g, 'bp_pistol')
    give(g, 'pt_barrel')
    give(g, 'pt_action')
    put(g, 'bench', ...BENCH_AT, undefined, 'r_small')
    expect(assembleBlock(g.k, g.state, asm())).toBeNull()
  })

  it('換零件：在工作間自己換，花的時間是一半（60 → 30）；沒有工作間被擋', () => {
    const g = inHome()
    g.state.inventory.push({ id: 'bp_pistol', qty: 1, data: { uid: 'pr1', parts: { barrel: 'pt_barrel', action: 'pt_action' }, quality: 'standard', state: 'new' } })
    give(g, 'pt_barrel_ka')
    const opts = { uid: 'pr1', type: 'barrel', part: 'pt_barrel_ka' }
    expect(swapBlock(g.k, g.state, opts)).toContain('工作間')
    put(g, 'bench', ...BENCH_AT)
    expect(swapBlock(g.k, g.state, opts)).toBeNull()
    const pv = swapPreview(g.k, g.state, opts)
    expect(pv.minutes).toBe(30)
    expect(pv.difficulty!.lines.find((l) => l.id === 'workroom')).toMatchObject({ value: -1 })
    const t0 = toMinutes(g.state.time)
    g.commit(withDice(NAT14, () => swapDraft(g.k, g.state, opts)))
    expect(toMinutes(g.state.time) - t0).toBe(30)
  })

  it('craft_rule.home_workshop 蓋掉預設（難度 −2、換零件時間乘 0.25）；格式不對的忽略', () => {
    const g = inHome({ pack: packOf((c) => { c.craft_rule = [{ id: 'default', home_workshop: { dc: -2, swap_time_mult: 0.25 } }] }) })
    know(g, 'bp_pistol')
    give(g, 'pt_barrel')
    give(g, 'pt_action')
    put(g, 'bench', ...BENCH_AT)
    expect(assemblyPreview(g.k, g.state, asm()).difficulty!.total).toBe(11)
    g.state.inventory.push({ id: 'bp_pistol', qty: 1, data: { uid: 'pr1', parts: { barrel: 'pt_barrel', action: 'pt_action' }, quality: 'standard', state: 'new' } })
    give(g, 'pt_barrel_ka')
    expect(swapPreview(g.k, g.state, { uid: 'pr1', type: 'barrel', part: 'pt_barrel_ka' }).minutes).toBe(15)
  })

  it('沒有裝家園：照 M4 原樣（at_home 的 level_min）；問不到 home_use', () => {
    const g = make({ noHome: true })
    know(g, 'bp_pistol')
    give(g, 'pt_barrel')
    give(g, 'pt_action')
    expect(g.k.conditions.kinds()).not.toContain('home_use')
    // 沒有人註冊 at_home：自己組被擋、原因還是二級以上那一句
    expect(assembleBlock(g.k, g.state, asm())).toContain('二級以上')
  })
})

// ===================================================================================================================
// 修義體與動刀（cyberware、medical）
// ===================================================================================================================

describe('診療室：自己動刀看家具，侵入度一般以下', () => {
  const brokenArm = (g: G) => g.commit(draft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: [{ uid: 'a1', bp: 'bp_arm', kind_of: 'blueprint', slot: 'arm_l', parts: { plate: 'pt_plate', actuator: 'pt_act', neuron: 'pt_neuron' }, sink: 5, at: 0, off: { why: 'broken' } }] } }], 'test.put'))
  const ears = (g: G, uid: string, id = 'bp_ears') => g.state.inventory.push({ id, qty: 1, data: { uid, parts: { skin: 'pt_skin_bio' }, quality: 'standard', state: 'new' } })

  it('自己修義體：要有工作間（擺了工作台），不看等級；診所照舊', () => {
    const g = inHome()
    brokenArm(g)
    expect(repairBlock(g.k, g.state, { actor: 'pc', uid: 'a1', via: 'self' })).toContain('工作間')
    put(g, 'bench', ...BENCH_AT)
    expect(repairBlock(g.k, g.state, { actor: 'pc', uid: 'a1', via: 'self' })).toBeNull()
    // 診所不受影響
    stand(g, 'F3')
    expect(repairBlock(g.k, g.state, { actor: 'pc', uid: 'a1', via: 'clinic' })).toBeNull()
    stand(g, 'F1')
    g.commit(withDice(NAT14, () => repairDraft(g.k, g.state, { actor: 'pc', uid: 'a1', via: 'self' })))
    expect(last(g).action).toBe('cyber.repair')
    expect(repairBlock(g.k, g.state, { actor: 'pc', uid: 'a1', via: 'self' })).toBe('義臂沒有壞。')
  })

  it('沒有手術椅：自己動刀被擋（原因寫診療室）；有手術椅：一般以下的裝得上', () => {
    const g = inHome()
    ears(g, 'e1')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'e1', via: 'self' })).toContain('診療室')
    put(g, 'chair', ...CHAIR_AT)
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'e1', via: 'self' })).toBeNull()
    ears(g, 'm1', 'bp_mid')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'm1', via: 'self' })).toBeNull()
  })

  it('heavy 的在家被擋並有那一句；診所不限；拆除照同一條', () => {
    const g = inHome()
    put(g, 'chair', ...CHAIR_AT)
    ears(g, 'h1', 'bp_heavy')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'h1', via: 'self' })).toBe('家裡的診療室只做得了一般以下的手術。')
    stand(g, 'F3')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'h1', via: 'self' })).toBeNull()
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'h1', via: 'clinic' })).toBeNull()
    // 拆除：身上一件 heavy 的，在家拆不了
    g.commit(draft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: [{ uid: 'x1', bp: 'bp_heavy', kind_of: 'blueprint', slot: 'torso', parts: { skin: 'pt_skin_bio' }, sink: 5, at: 0 }, { uid: 'x2', bp: 'bp_ears', kind_of: 'blueprint', slot: 'ear_throat', parts: { skin: 'pt_skin_bio' }, sink: 3, at: 0 }] } }], 'test.put'))
    expect(removeBlock(g.k, g.state, { actor: 'pc', uid: 'x1', via: 'self' })).toBeNull()
    stand(g, 'F1')
    expect(removeBlock(g.k, g.state, { actor: 'pc', uid: 'x1', via: 'self' })).toBe('家裡的診療室只做得了一般以下的手術。')
    expect(removeBlock(g.k, g.state, { actor: 'pc', uid: 'x2', via: 'self' })).toBeNull()
  })

  it('cyber_rule.home_surgery_max 蓋掉預設（改成 light：一般的也被擋）', () => {
    const g = inHome({ pack: packOf((c) => { c.cyber_rule = [{ id: 'default', home_surgery_max: 'light' }] }) })
    put(g, 'chair', ...CHAIR_AT)
    ears(g, 'm1', 'bp_mid')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'm1', via: 'self' })).toBe('家裡的診療室只做得了一般以下的手術。')
    ears(g, 'e1')
    expect(installBlock(g.k, g.state, { actor: 'pc', uid: 'e1', via: 'self' })).toBeNull()
  })

  it('醫療的自己動刀同理：沒有診療室被擋、有手術椅行；診所照舊', () => {
    const g = inHome({ pc: { conditions: [{ id: 'wound_limb' }] } })
    expect(woundSurgeryBlock(g.k, g.state, { target: 'pc', part: 'limb', via: 'self' })).toContain('診療室')
    put(g, 'chair', ...CHAIR_AT)
    expect(woundSurgeryBlock(g.k, g.state, { target: 'pc', part: 'limb', via: 'self' })).toBeNull()
    g.commit(pickUp(g.k, g.state, uidOf(g, 'chair')))
    stand(g, 'F3')
    expect(woundSurgeryBlock(g.k, g.state, { target: 'pc', part: 'limb', via: 'self' })).toBeNull()
  })

  it('不在任何住處、也不在診所：還是原來那一句', () => {
    const g = inHome({ pc: { conditions: [{ id: 'wound_limb' }] } })
    stand(g, 'F3')
    g.commit(draft([{ op: 'location', to: { district: 'd_hive', block: 'b_hive' } }]))
    expect(woundSurgeryBlock(g.k, g.state, { target: 'pc', part: 'limb', via: 'self' })).toBe('自己動刀要在住處或診所。')
  })
})

// ===================================================================================================================
// 睡覺：診療室算處理過、睡在哪（rest）
// ===================================================================================================================

describe('睡覺', () => {
  const wounded = (g: G, hp: number) => g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'hp', delta: hp - g.state.actors.pc!.hp }], 'test.hurt'))
  const hpGain = (g: G): number => last(g).changes.filter((c) => c.op === 'actor.track' && (c as Rec).track === 'hp').reduce((n, c) => n + ((c as Rec).delta as number), 0)

  it('在有診療室的家睡一覺：生命低於一半照處理過回復（不被卡在一半）；沒有診療室照舊', () => {
    const plain = inHome()
    put(plain, 'bed1', 1, 1)
    wounded(plain, 10)
    expect(sleepOptions(plain.k, plain.state).find((o) => o.id === 'home')!.treated).toBe(false)
    plain.commit(sleepDraft(plain.k, plain.state))
    expect(plain.state.actors.pc!.hp).toBe(20) // 卡在一半

    const clinic = inHome()
    put(clinic, 'bed1', 1, 1)
    put(clinic, 'chair', ...CHAIR_AT)
    wounded(clinic, 10)
    expect(sleepOptions(clinic.k, clinic.state).find((o) => o.id === 'home')!.treated).toBe(true)
    clinic.commit(sleepDraft(clinic.k, clinic.state))
    expect(clinic.state.actors.pc!.hp).toBeGreaterThan(20)
  })

  it('人在家卻選露宿：不套家的加成（沒有 rested 狀況、回復率只有露宿的），也不算睡在診療室', () => {
    const tier = (c: Record<string, Rec[]>) => { c.home_rule = [{ id: 'default', tiers: [{ at: 1, name: '睡得好', recover_pct: 10, load_cap: 5, composure: 0, sink_decay: 1 }] }] }
    const homeSleep = inHome({ pack: packOf(tier) })
    put(homeSleep, 'bed1', 1, 1)
    put(homeSleep, 'chair', ...CHAIR_AT)
    wounded(homeSleep, 5)
    homeSleep.commit(sleepDraft(homeSleep.k, homeSleep.state, { spot: 'home' }))
    const homeGain = hpGain(homeSleep)
    expect(homeSleep.state.actors.pc!.conditions.some((c) => c.id.startsWith('rested_'))).toBe(true)
    expect(Object.keys(homeSleep.state.counters).some((c) => c.startsWith('snug:'))).toBe(true)

    const wild = inHome({ pack: packOf(tier) })
    put(wild, 'bed1', 1, 1)
    put(wild, 'chair', ...CHAIR_AT)
    wounded(wild, 5)
    wild.commit(sleepDraft(wild.k, wild.state, { spot: 'wild' }))
    // 露宿：回復率 10%（上限 40 → 4）；重傷限制照有效（低於一半、沒處理過）
    expect(hpGain(wild)).toBe(4)
    expect(homeGain).toBeGreaterThan(hpGain(wild))
    expect(wild.state.actors.pc!.conditions.some((c) => c.id.startsWith('rested_'))).toBe(false)
    expect(Object.keys(wild.state.counters).some((c) => c.startsWith('snug:'))).toBe(false)
    expect(last(wild).action).toBe('rest.sleep')
    // 睡在別處也不會殘留旗標
    expect(wild.state.flags['rest.sleeping_at']).toBeUndefined()
  })

  it('舊的狀況：先睡在家拿到 rested_，再露宿一覺：拿掉、不換新的', () => {
    const tier = (c: Record<string, Rec[]>) => { c.home_rule = [{ id: 'default', tiers: [{ at: 1, name: '睡得好', recover_pct: 10, load_cap: 5, composure: 0, sink_decay: 0 }] }] }
    const g = inHome({ pack: packOf(tier) })
    put(g, 'bed1', 1, 1)
    g.commit(sleepDraft(g.k, g.state, { spot: 'home' }))
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'rested_1')).toBe(true)
    advance(g, 17 * 60)
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(g.state.actors.pc!.conditions.some((c) => c.id.startsWith('rested_'))).toBe(false)
  })
})

// ===================================================================================================================
// 接入室（dive）
// ===================================================================================================================

describe('接入室：從家裡潛入', () => {
  it('沒有接入艙不行；擺了接入艙（接入室）站在家裡潛得進去：不收錢、安全度 3、帶 login', () => {
    const g = inHome()
    expect(diveOptions(g.k, g.state).ok).toBe(false)
    expect(diveOptions(g.k, g.state).block).toContain('沒有接入點')
    put(g, 'pod', ...POD_AT)
    const o = diveOptions(g.k, g.state)
    expect(o.ok).toBe(true)
    expect(o.here).toMatchObject({ type: 'home', name: '家裡的接入艙', fee: 0, deposit: 0, safe: HOME_ACCESS_SAFE })
    const cash = g.state.money.cash
    const d = diveEnter(g.k, g.state)
    expect(d.triggers).toEqual([expect.objectContaining({ point: 'login' })])
    g.commit(d)
    expect(g.state.money.cash).toBe(cash)
    expect(readDive(g.state)!.access).toMatchObject({ type: 'home', safe: 3 })
  })

  it('人在家的地圖裡潛入、登出站回原來那一格（回到家裡）', () => {
    const g = inHome({ enter: true })
    put(g, 'pod', ...POD_AT)
    g.commit(draft([{ op: 'map.at', to: { map: g.state.maps.at!.map, sheet: 'main', x: 6, y: 4 } }], 'test.walk'))
    const before = { ...g.state.maps.at! }
    g.commit(diveEnter(g.k, g.state))
    // 潛進去之後人在別處（網內）
    g.state.maps.at = null
    g.commit(diveExit(g.k, g.state))
    expect(g.state.maps.at).toEqual(before)
    expect(readDive(g.state)).toBeNull()
    expect(readHome(g.state).inside).not.toBeNull()
  })

  it('站在帶 dive 的設施上照舊優先（家裡的接入室只在沒有那種設施時才算）', () => {
    const g = inHome({ pack: packOf((c) => { c.facility_type!.push({ id: 'fac_pod', name: '潛艙店', functions: ['dive'], dive: { fee: 30, safe: 1 } }); c.block![0]!.facilities.F3 = { type: 'fac_pod', name: '潛艙店' } }) })
    put(g, 'pod', ...POD_AT)
    stand(g, 'F3')
    const o = diveOptions(g.k, g.state)
    expect(o.here).toMatchObject({ type: 'fac_pod', fee: 30 })
  })

  it('沒有裝家園：不會冒出家裡的接入點', () => {
    const g = make({ noHome: true })
    expect(diveOptions(g.k, g.state).here).toBeNull()
  })
})

// ===================================================================================================================
// 安穩（sink）
// ===================================================================================================================

describe('安穩：每週的沉溺自然下降再多一點', () => {
  /** 跨過第一個週一（第 7 天 06:00）：上一週（週的編號 0，睡在第一個週一之前）的計數器 sleeps:0、snug:0 照給的寫。 */
  function weekGame(sleeps: number, snug: number, sink: number) {
    const g = make({ pc: { sink } })
    g.commit(draft([
      { op: 'counter', key: 'sleeps:0', delta: sleeps },
      ...(snug > 0 ? [{ op: 'counter', key: 'snug:0', delta: snug } as ReportDraft['changes'][number]] : []),
    ], 'test.counters'))
    const to = toMinutes({ day: 7, hour: 7, minute: 0 })
    advance(g, to - toMinutes(g.state.time))
    return g
  }

  it('上一週 snug 是 2、睡滿了 → 多降 1（2 + 1）；沒有 snug 只降 2', () => {
    expect(weekGame(4, 2, 30).state.actors.pc!.sink).toBe(27)
    expect(weekGame(4, 0, 30).state.actors.pc!.sink).toBe(28)
  })

  it('沒睡滿不降（有 snug 也一樣）；沉溺的下限照擋', () => {
    expect(weekGame(3, 2, 30).state.actors.pc!.sink).toBe(30)
    expect(weekGame(4, 2, 1).state.actors.pc!.sink).toBe(0)
  })

  it('sink_rule.decay.snug 蓋掉預設（改成 3）', () => {
    const g = make({ pc: { sink: 30 }, pack: packOf((c) => { c.sink_rule = [{ id: 'default', decay: { snug: 3 } }] }) })
    g.commit(draft([{ op: 'counter', key: 'sleeps:0', delta: 4 }, { op: 'counter', key: 'snug:0', delta: 1 }], 'test.counters'))
    advance(g, toMinutes({ day: 7, hour: 7, minute: 0 }) - toMinutes(g.state.time))
    expect(g.state.actors.pc!.sink).toBe(25)
  })

  it('在家睡一覺（安穩那一段）才寫 snug；露宿不寫', () => {
    const tier = (c: Record<string, Rec[]>) => { c.home_rule = [{ id: 'default', tiers: [{ at: 1, name: '安穩', recover_pct: 10, load_cap: 5, composure: 0, sink_decay: 1 }] }] }
    const g = inHome({ pack: packOf(tier) })
    put(g, 'bed1', 1, 1)
    g.commit(sleepDraft(g.k, g.state, { spot: 'home' }))
    expect(Object.entries(g.state.counters).filter(([k2]) => k2.startsWith('snug:')).map(([, v]) => v)).toEqual([1])
  })
})

// ===================================================================================================================
// 剪片（media）與轉播站
// ===================================================================================================================

describe('剪片：自己的轉播站也算地點（有人註冊 at_own_shop 才問）', () => {
  const SHOP_STUB = (on: () => boolean): Feature => ({
    id: 'shop_stub',
    install(k) {
      k.conditions.register<Condition & { shop?: string }>({ kind: 'at_own_shop', owner: 'shop_stub', validate: () => [], test: (c) => on() && (c.shop === undefined || c.shop === 'relay') })
    },
  })

  it('站在自己的轉播站裡：剪得了；沒有人註冊那個條件：不在住處就不行', () => {
    let at = false
    const withStub = make({ noHome: true, extra: [mediaFeature, TEST_COMBAT, SHOP_STUB(() => at)] })
    expect(editPlace(withStub.k, withStub.state)).toBeNull()
    at = true
    expect(editPlace(withStub.k, withStub.state)).toEqual({ kind: 'shop', shop: 'relay' })
    const without = make({ noHome: true, extra: [mediaFeature, TEST_COMBAT] })
    expect(editPlace(without.k, without.state)).toBeNull()
  })
})

// ===================================================================================================================
// 箱子算背包的延伸（craft.stock、home_take uid）
// ===================================================================================================================

describe('在家組裝時，箱子算背包的延伸', () => {
  /** 二級的家：工作台、箱子（在 a 房）；箱子裡一個槍管；背包只有機構。 */
  function boxGame(o: Opts = {}) {
    const g = inHome(o)
    put(g, 'bench', ...BENCH_AT)
    const box = put(g, 'box', 3, 3)
    know(g, 'bp_pistol')
    give(g, 'pt_action')
    fill(g, box, [{ id: 'pt_barrel', qty: 1 }])
    return { g, box }
  }

  it('箱子裡有零件、背包沒有：預覽列得出來（標在家裡的箱子）、做得了；做完箱子少了、背包沒動', () => {
    const { g, box } = boxGame()
    const key = `${box}:pt_barrel`
    const pv = assemblyPreview(g.k, g.state, asm({ parts: { barrel: key, action: 'pt_action' } }))
    expect(pv.stock).toEqual([{ key, id: 'pt_barrel', name: 'pt_barrel', qty: 1, label: '在家裡的箱子' }])
    expect(pv.problems).toEqual([])
    expect(pv.slots.find((s) => s.type === 'barrel')!.picked[0]).toMatchObject({ key, stock: '在家裡的箱子' })
    // 不指名就是背包裡沒有：箱子不會自己被用掉
    expect(assemblyPreview(g.k, g.state, asm()).block).toContain('背包裡沒有')
    const invBefore = count(g, 'pt_barrel')
    g.commit(withDice(NAT14, () => assembleDraft(g.k, g.state, asm({ parts: { barrel: key, action: 'pt_action' } }))))
    expect(home(g).stash[box]).toBeUndefined()
    expect(count(g, 'pt_barrel')).toBe(invBefore)
    expect(count(g, 'pt_action')).toBe(0)
    expect(count(g, 'bp_pistol')).toBe(1)
  })

  it('同一疊的個數夠就能放兩次（兩個槍管）；不夠被擋', () => {
    const { g, box } = boxGame()
    fill(g, box, [{ id: 'pt_barrel', qty: 1 }])
    // 手槍只有一個槍管槽：放兩個超過
    const pv = assemblyPreview(g.k, g.state, asm({ parts: { barrel: [`${box}:pt_barrel`, `${box}:pt_barrel`], action: 'pt_action' } }))
    expect(pv.problems.some((p) => p.includes('最多放'))).toBe(true)
  })

  it('人不在家時不列（箱子跟背包無關）；沒有工作間也不列', () => {
    const { g, box } = boxGame()
    stand(g, 'F3')
    const away = assemblyPreview(g.k, g.state, asm({ parts: { barrel: `${box}:pt_barrel`, action: 'pt_action' } }))
    expect(away.stock).toBeUndefined()
    expect(away.problems.length).toBeGreaterThan(0)
    stand(g, 'F1')
    g.commit(pickUp(g.k, g.state, uidOf(g, 'bench')))
    expect(assemblyPreview(g.k, g.state, asm({ parts: { barrel: `${box}:pt_barrel`, action: 'pt_action' } })).stock).toBeUndefined()
  })

  it('保險箱與暗格裡的不算', () => {
    const g = inHome()
    put(g, 'bench', ...BENCH_AT)
    const safe = put(g, 'safe', 3, 3)
    know(g, 'bp_pistol')
    give(g, 'pt_action')
    fill(g, safe, [{ id: 'pt_barrel', qty: 1 }])
    expect(assemblyPreview(g.k, g.state, asm({ parts: { barrel: `${safe}:pt_barrel`, action: 'pt_action' } })).stock).toBeUndefined()
  })

  it('換零件也從箱子拿：換下去的零件從箱子少一個、換下來的二手零件進背包', () => {
    const { g, box } = boxGame()
    g.state.inventory.push({ id: 'bp_pistol', qty: 1, data: { uid: 'pr1', parts: { barrel: 'pt_barrel', action: 'pt_action' }, quality: 'standard', state: 'new' } })
    fill(g, box, [{ id: 'pt_barrel_ka', qty: 2 }])
    const key = `${box}:pt_barrel_ka`
    const opts = { uid: 'pr1', type: 'barrel', part: key }
    expect(swapBlock(g.k, g.state, opts)).toBeNull()
    g.commit(withDice(NAT14, () => swapDraft(g.k, g.state, opts)))
    expect(home(g).stash[box]![0]).toMatchObject({ id: 'pt_barrel_ka', qty: 1 })
    expect(g.state.inventory.some((s) => s.id === 'pt_barrel' && s.data?.state === 'used')).toBe(true)
  })

  it('有實例資料 uid 的零件（二手）用它自己的 uid 指名', () => {
    const { g, box } = boxGame()
    fill(g, box, [{ id: 'pt_barrel', qty: 1, data: { uid: 'us9', state: 'used' } }])
    const pv = assemblyPreview(g.k, g.state, asm({ parts: { barrel: 'us9', action: 'pt_action' } }))
    expect(pv.stock?.[0]).toMatchObject({ key: 'us9' })
    expect(pv.problems).toEqual([])
    g.commit(withDice(NAT14, () => assembleDraft(g.k, g.state, asm({ parts: { barrel: 'us9', action: 'pt_action' } }))))
    expect(home(g).stash[box]).toBeUndefined()
  })

  it('home_take { uid, qty }：只拿那一疊、不夠縮成有的；保險箱裡的拿不到；原本的 { item, qty } 照舊', () => {
    const { g, box } = boxGame()
    fill(g, box, [{ id: 'pt_barrel', qty: 2 }, { id: 'pt_action', qty: 5 }])
    const res = g.k.effects.resolve([{ kind: 'home_take', uid: `${box}:pt_action`, qty: 9 }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true } as never)
    expect(res.errors).toEqual([])
    expect(res.clamps.length).toBe(1)
    g.commit(draft(res.changes, 'test.take'))
    expect(home(g).stash[box]!.map((s) => `${s.id}×${s.qty}`)).toEqual(['pt_barrel×2'])
    const bad = g.k.effects.validate([{ kind: 'home_take', qty: 1 }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true } as never)
    expect(bad.length).toBeGreaterThan(0)
  })

  it('家園沒有 craft.stock 的回答者（home 沒裝）：只看背包', () => {
    const g = make({ noHome: true })
    know(g, 'bp_pistol')
    give(g, 'pt_action')
    expect(assemblyPreview(g.k, g.state, asm()).stock).toBeUndefined()
  })
})

// ===================================================================================================================
// 搬家：家具與箱子都跟著走
// ===================================================================================================================

describe('搬家：家具與箱子都跟著走（使用者 2026-12-02）', () => {
  function twoHomes() {
    const g = make()
    g.commit(rentDraft(g.k, g.state, 'r_unit'))
    g.commit(rentDraft(g.k, g.state, 'r_small'))
    stand(g, 'F1')
    const bed = put(g, 'bed1', 1, 1)
    const box = put(g, 'box', 3, 3)
    const safe = put(g, 'safe', 2, 3)
    const plant = put(g, 'plant', 1, 3)
    fill(g, box, [{ id: 'pt_barrel', qty: 3 }, { id: 'pt_action', qty: 1, data: { uid: 'us1', state: 'used' } }])
    g.state.money.cash = 5000
    return { g, bed, box, safe, plant }
  }

  it('舊家的家具全收進新家的待擺放清單，舊家變空；箱子內容一起搬', () => {
    const { g, bed, box, safe, plant } = twoHomes()
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    expect(home(g, 'r_unit').furniture).toEqual([])
    expect(home(g, 'r_unit').stash).toEqual({})
    expect(home(g, 'r_small').pending.map((p) => p.uid).sort()).toEqual([bed, box, safe, plant].sort())
    expect(home(g, 'r_small').stash[box]!.map((s) => `${s.id}×${s.qty}`)).toEqual(['pt_barrel×3', 'pt_action×1'])
    expect(last(g).outcome.summary).toContain('4 件家具')
    expect(homeView(g.k, g.state).find((b) => b.id === 'r_small')!.pending.map((p) => p.item).sort()).toEqual(['bed1', 'box', 'plant', 'safe'])
  })

  it('保險箱的現金一起搬', () => {
    const { g, safe } = twoHomes()
    g.commit(enterDraft(g.k, g.state))
    g.commit(draft([{ op: 'map.at', to: { map: g.state.maps.at!.map, sheet: 'main', x: 2, y: 4 } }], 'test.walk'))
    g.commit(stashCash(g.k, g.state, { amount: 1500, box: safe }))
    expect(home(g).safe_cash).toBe(1500)
    g.commit(draft([{ op: 'map.at', to: { map: g.state.maps.at!.map, sheet: 'main', x: 4, y: 0 } }], 'test.walk'))
    g.commit(exitDraft(g.k, g.state))
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    expect(home(g, 'r_unit').safe_cash).toBe(0)
    expect(home(g, 'r_small').safe_cash).toBe(1500)
  })

  it('請人搬：按搬過去的件數收費（4 件 × 50 = 200）；自己搬不收費', () => {
    const { g } = twoHomes()
    const cred = g.state.money.cred
    g.commit(setMainDraft(g.k, g.state, 'r_small', { hire: true }))
    expect(g.state.money.cred).toBe(cred - 200)
    const { g: h } = twoHomes()
    const cred2 = h.state.money.cred
    h.commit(setMainDraft(h.k, h.state, 'r_small'))
    expect(h.state.money.cred).toBe(cred2)
  })

  it('搬回去：待擺放的也算件數（搬走再搬回，件數照搬）', () => {
    const { g } = twoHomes()
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    const cred = g.state.money.cred
    g.commit(setMainDraft(g.k, g.state, 'r_unit', { hire: true }))
    expect(g.state.money.cred).toBe(cred - 200)
    expect(home(g, 'r_unit').pending).toHaveLength(4)
    expect(home(g, 'r_small').pending).toEqual([])
  })

  it('從待擺放擺下去：保留原本的 uid，箱子裡的東西還在；擺下去之後不再待擺放；不動背包', () => {
    const { g, box } = twoHomes()
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    stand(g, 'F2')
    const inv = g.state.inventory.map((s) => `${s.id}×${s.qty}`)
    g.commit(place(g.k, g.state, { base: 'r_small', pending: box, x: 3, y: 3 }))
    expect(home(g, 'r_small').furniture.map((f) => f.uid)).toEqual([box])
    expect(home(g, 'r_small').pending.some((p) => p.uid === box)).toBe(false)
    expect(g.state.inventory.map((s) => `${s.id}×${s.qty}`)).toEqual(inv)
    expect(stashView(g.k, g.state, 'r_small')!.boxes.find((b) => b.id === box)!.stacks.map((s) => s.item).sort()).toEqual(['pt_action', 'pt_barrel'])
    // 待擺放裡沒有的東西、擺不下的：原因一句
    expect(placeCheck(g.k, g.state, { base: 'r_small', pending: 'nope', x: 3, y: 3 })).toEqual({ ok: false, reason: '待擺放清單裡沒有這件家具。' })
    const bed = home(g, 'r_small').pending.find((p) => p.item === 'bed1')!
    expect(placeCheck(g.k, g.state, { base: 'r_small', pending: bed.uid, x: 3, y: 3 })).toMatchObject({ ok: false })
  })

  it('擺好之前箱子裡的東西可以取用（人在新家的地圖裡，不用站在旁邊）', () => {
    const { g, box } = twoHomes()
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    stand(g, 'F2')
    g.commit(enterDraft(g.k, g.state, 'r_small'))
    const view = stashView(g.k, g.state, 'r_small')!
    expect(view.boxes.find((b) => b.id === box)).toMatchObject({ reachable: true, used: 2 })
    g.commit(stashTake(g.k, g.state, { base: 'r_small', box, item: 'pt_barrel', qty: 2 }))
    expect(count(g, 'pt_barrel')).toBe(2)
    expect(home(g, 'r_small').stash[box]!.find((s) => s.id === 'pt_barrel')!.qty).toBe(1)
  })

  it('沒有東西的舊家搬家：照舊（沒有待擺放、不收費）', () => {
    const g = make()
    g.commit(rentDraft(g.k, g.state, 'r_unit'))
    g.commit(rentDraft(g.k, g.state, 'r_small'))
    g.commit(setMainDraft(g.k, g.state, 'r_small', { hire: true }))
    expect(home(g, 'r_small').pending).toEqual([])
    expect(last(g).outcome.summary).not.toContain('件家具')
  })

  it('搬到新家之後，新家的用途從重新擺出來的家具算（待擺放的不算）', () => {
    const { g, bed } = twoHomes()
    put(g, 'chair', ...CHAIR_AT)
    g.commit(setMainDraft(g.k, g.state, 'r_small'))
    expect(g.k.conditions.test({ kind: 'home_use', use: 'clinic' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(false)
    stand(g, 'F2')
    g.commit(place(g.k, g.state, { base: 'r_small', pending: home(g, 'r_small').pending.find((p) => p.item === 'chair')!.uid, x: CHAIR_AT[0], y: CHAIR_AT[1] }))
    expect(g.k.conditions.test({ kind: 'home_use', use: 'clinic' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(bed).toBeTruthy()
  })
})

