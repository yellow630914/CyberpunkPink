// 驗收測試：dev/work/0es-part-traits.md（cpp-feature）。規格：CYBERWARE 第 5 節（授權鎖三種買法）；CRAFTING 8.1 節（生體件要養）；DOWNTIME 5.1 節（帳單的順序：2 義體訂閱、4 生體件營養劑）。
// 內容一律用測試自帶的最小假資料：企業的義眼（帶 license_lock 的零件，成品價 600）、生體獸耳（帶 upkeep 的生體零件）、機械的保養零件、橋；
// 店用 fixed_products 放成品；診所用真的 world 的設施；帳單用真的 bills。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ReportDraft } from '../../src'
import { ActionBlocked, productPrice, toMinutes } from '../../src'
import type { SpecialMapEntry } from '../../src'
import { billsFeature, billPreview } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import { cyberOf, cyberwareFeature, installDraft, lockView, payLockDraft, upkeepCost } from '../../src/features/cyberware'
import { checkout, planCheckout, shopView, tradeFeature } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

const MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '診所' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}

const part = (id: string, type: string, over: Rec = {}): Rec => ({
  id, name: id, type, material: 'mech', brand: 'f1', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...over,
})
const PARTS = [
  part('pt_lens', 'sensor', { price: 500 }),
  part('pt_lens_lock', 'sensor', { price: 500, traits: ['license_lock'] }),
  part('pt_chip_lock', 'chip', { price: 1000, traits: ['license_lock'] }),
  part('pt_skin_up', 'skin', { price: 200, material: 'bio', traits: ['upkeep'] }),
  part('pt_skin_plain', 'skin', { price: 200, material: 'bio' }),
  part('pt_plate_up', 'plate', { price: 300, traits: ['upkeep'] }),
  part('pt_lens_both', 'sensor', { price: 500, material: 'bio', traits: ['license_lock', 'upkeep'] }),
]

const bp = (id: string, over: Rec = {}): Rec => ({
  id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'f1', grade: 1, legal: 'free', price: 900, require: [], optional: [], needs_bridge: false, invasiveness: 'light', sink_cost: 2, ...over,
})
const BLUEPRINTS = [
  bp('bp_corp_eye', { name: '企業義眼', slot: 'eye', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens_lock' } }),
  bp('bp_plain_eye', { name: '普通義眼', slot: 'eye', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens' } }),
  bp('bp_bio_ears', { name: '生體獸耳', slot: 'ear_throat', require: [{ type: 'skin', material: 'bio' }], stock: { skin: 'pt_skin_up' } }),
  bp('bp_bio_plain', { name: '免保養獸耳', slot: 'ear_throat', require: [{ type: 'skin', material: 'bio' }], stock: { skin: 'pt_skin_plain' } }),
  bp('bp_bio_double', { name: '雙層活皮', slot: 'skin', require: [{ type: 'skin', material: 'bio', count: 2 }], stock: { skin: ['pt_skin_up', 'pt_skin_up'] } }),
  bp('bp_mech_up', { name: '要保養的板', slot: 'torso', require: [{ type: 'plate' }], stock: { plate: 'pt_plate_up' } }),
  bp('bp_both_eye', { name: '又鎖又養', slot: 'eye', require: [{ type: 'sensor', material: 'bio' }], stock: { sensor: 'pt_lens_both' } }),
  bp('bp_corp_bridge', { name: '企業橋', slot: 'bridge', invasiveness: 'invasive', bridge: { tuning_slots: 2 }, require: [{ type: 'chip' }], stock: { chip: 'pt_chip_lock' }, needs_bridge: false }),
]
const FIXED = BLUEPRINTS.map((b) => b.id)

const pack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP) as unknown as Rec],
    facility_type: [{ id: 'fac_clinic', name: '診所', clinic: { grade: 'clinic' } }],
    faction: [{ id: 'f1', name: '第一企業', short: '一企', class: 'corp' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_clinic', name: '正規診所' } } }],
    part: structuredClone(PARTS),
    blueprint: structuredClone(BLUEPRINTS),
    shop_type: [{ id: 't_cyb', name: '義體店', catalog: ['part'], buys: ['part'], grade_max: 5, cash: true, shop_mult: 1, temper: 0 }],
    shop: [{ id: 's_cyb', type: 't_cyb', name: '企業櫃檯', district: 'd_hive', fixed_products: FIXED }],
    trade_rule: [{ id: 'default', stock_by_tag: { product: [9, 9] } }],
  }
  patch(c)
  return { id: 'license_test', content: c as unknown as ContentPack['content'] }
}

const make = (o: { pack?: ContentPack; cred?: number; cash?: number } = {}) => {
  const features: Feature[] = [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, cyberwareFeature, tradeFeature, billsFeature]
  const { game } = makeGame({
    features, content: [METER_CONTENT, o.pack ?? pack()], seed: 7, pc: { hp: 40 },
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: o.cred ?? 20000, cash: o.cash ?? 0 } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const settles = (g: G) => g.state.reports.filter((r) => r.action === 'bill.settle')
const cred = (g: G): number => g.state.money.cred
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}
const buy = (g: G, item: string, license?: 'buyout' | 'subscription' | 'contract') => {
  const before = cred(g)
  g.commit(checkout(g.k, g.state, 's_cyb', { buy: [{ item, qty: 1, ...(license ? { license } : {}) }], pay: 'cred' }))
  const stack = g.state.inventory.filter((s) => s.id === item).at(-1)!
  return { stack, paid: before - cred(g), uid: stack.data!.uid as string }
}
/** 去診所、把背包裡這一件裝上；回傳花的手術費 */
const install = (g: G, uid: string, side?: 'l' | 'r') => {
  g.commit(arrive(g.k, g.state, 'b_street', 'F1'))
  const before = cred(g)
  g.commit(installDraft(g.k, g.state, { actor: 'pc', uid, via: 'clinic', ...(side ? { side } : {}) }))
  return before - cred(g)
}
const dueLines = (g: G) => billPreview(g.k, g.state).lines.filter((l) => l.kind === 'due')

describe('授權鎖買法：貨架與結帳', () => {
  it('帶授權鎖的義體貨架有三種買法：買斷全額、訂閱與契約先付 0；訂閱列每週 3%（成品價 600 的 18）', () => {
    const g = make()
    const row = shopView(g.k, g.state, 's_cyb').shelf.find((r) => r.item === 'bp_corp_eye')!
    expect(productPrice(g.k.content, 'bp_corp_eye')).toBe(600)
    expect(row.license!.map((o) => [o.kind, o.name, o.price, o.weekly])).toEqual([['buyout', '買斷', 600, 0], ['subscription', '訂閱', 0, 18], ['contract', '契約', 0, 0]])
    expect(row.license!.every((o) => o.text.length > 0)).toBe(true)
    // 每一種的價錢拆解多一步「授權」（買斷不加）
    expect(row.quote.steps.map((s) => s.id)).not.toContain('license')
  })

  it('沒有授權鎖的、免保養的、橋不給選（只有買斷）', () => {
    const g = make()
    const shelf = shopView(g.k, g.state, 's_cyb').shelf
    for (const id of ['bp_plain_eye', 'bp_bio_ears', 'bp_bio_plain', 'bp_mech_up', 'bp_corp_bridge']) expect(shelf.find((r) => r.item === id)!.license).toBeUndefined()
    const plan = planCheckout(g.k, g.state, 's_cyb', { buy: [{ item: 'bp_plain_eye', qty: 1, license: 'subscription' }], pay: 'cred' })
    expect(plan.problems[0]).toBe('普通義眼沒有「訂閱」這種買法。')
    expect(planCheckout(g.k, g.state, 's_cyb', { buy: [{ item: 'bp_plain_eye', qty: 1, license: 'buyout' }], pay: 'cred' }).problems).toEqual([])
    expect(planCheckout(g.k, g.state, 's_cyb', { buy: [{ item: 'bp_corp_bridge', qty: 1, license: 'contract' }], pay: 'cred' }).problems[0]).toBe('企業橋沒有「契約」這種買法。')
  })

  it('買斷：付全額、成品上沒有 lock、不寫 license 也是買斷', () => {
    const g = make()
    const a = buy(g, 'bp_corp_eye', 'buyout')
    expect(a.paid).toBe(600)
    expect(a.stack.data!.lock).toBeUndefined()
    const b = buy(g, 'bp_corp_eye')
    expect(b.paid).toBe(600)
    expect(b.stack.data!.lock).toBeUndefined()
  })

  it('訂閱：先付 0、成品帶 lock { kind: subscription, holder: 鎖握在誰手上, owed: 0 }；報告與購物車寫出買法', () => {
    const g = make()
    const s = buy(g, 'bp_corp_eye', 'subscription')
    expect(s.paid).toBe(0)
    expect(s.stack.data!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
    const r = g.state.reports.at(-1)!
    expect(r.outcome.summary).toContain('企業義眼 ×1（訂閱）')
    expect((r.timeline![0]!.data as Rec).buy).toEqual([{ item: 'bp_corp_eye', qty: 1, unit: 0, license: 'subscription' }])
  })

  it('契約：先付 0、成品帶 lock { kind: contract }', () => {
    const g = make()
    const c = buy(g, 'bp_corp_eye', 'contract')
    expect(c.paid).toBe(0)
    expect(c.stack.data!.lock).toEqual({ kind: 'contract', holder: 'f1', owed: 0 })
  })

  it('買法不同的列是不同的列，一起結；其中一列不成立整車不結', () => {
    const g = make()
    const cart = { buy: [{ item: 'bp_corp_eye', qty: 1, license: 'subscription' as const }, { item: 'bp_corp_eye', qty: 1 }], pay: 'cred' as const }
    const plan = planCheckout(g.k, g.state, 's_cyb', cart)
    expect(plan.problems).toEqual([])
    expect(plan.buy.map((l) => [l.license ?? 'buyout', l.total])).toEqual([['subscription', 0], ['buyout', 600]])
    expect(reasonOf(() => checkout(g.k, g.state, 's_cyb', { buy: [{ item: 'bp_corp_eye', qty: 1, license: 'subscription' }, { item: 'bp_plain_eye', qty: 1, license: 'contract' }], pay: 'cred' }))).toBe('普通義眼沒有「契約」這種買法。')
  })
})

describe('授權鎖買法：裝上之後的每週帳單', () => {
  it('訂閱：裝上後每週帳單多一項「企業義眼訂閱」，成品價的 3%（18）、順序 2；買斷與契約沒有每週費用', () => {
    const g = make()
    const sub = buy(g, 'bp_corp_eye', 'subscription')
    install(g, sub.uid)
    expect(cyberOf(g.state, 'pc')[0]!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
    const lines = dueLines(g)
    expect(lines.map((l) => [l.id, l.name, l.amount, l.order, l.owner])).toEqual([[`cyber_sub.${sub.uid}`, '企業義眼訂閱', 18, 2, 'cyberware']])

    const h = make()
    install(h, buy(h, 'bp_corp_eye', 'buyout').uid)
    expect(dueLines(h)).toEqual([])
    const c = make()
    install(c, buy(c, 'bp_corp_eye', 'contract').uid)
    expect(dueLines(c)).toEqual([])
  })

  it('訂閱付得起：週一扣 18、不鎖；沒付成：那一件鎖住（off lock）、功能停止、欠的記進 owed、補繳之後解開', () => {
    const g = make()
    const sub = buy(g, 'bp_corp_eye', 'subscription')
    install(g, sub.uid)
    const afterInstall = cred(g)
    goTo(g, 7, 7)
    expect(settles(g)).toHaveLength(1)
    expect(cred(g)).toBe(afterInstall - 18)
    expect(cyberOf(g.state, 'pc')[0]!.off).toBeUndefined()

    // 帳戶不夠：下一週沒付成
    g.commit(draft([{ op: 'cred', delta: -cred(g) }], 'test.broke'))
    expect(cred(g)).toBe(0)
    goTo(g, 14, 7)
    const piece = cyberOf(g.state, 'pc')[0]!
    expect(piece.off).toBeTruthy()
    expect(piece.lock).toMatchObject({ kind: 'subscription', owed: 18 })
    expect(lockView(g.k, g.state, 'pc')[0]).toMatchObject({ kind: 'subscription', weekly: 18, owed: 18 })

    // 補繳：付清欠的、鎖開；下一週照常付，欠繳歸零
    g.commit(draft([{ op: 'cred', delta: 100 }], 'test.pay'))
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: sub.uid }))
    expect(cred(g)).toBe(82)
    expect(cyberOf(g.state, 'pc')[0]!.lock).toMatchObject({ owed: 0 })
    goTo(g, 21, 7)
    expect(cred(g)).toBe(64)
    expect(cyberOf(g.state, 'pc')[0]!.off).toBeUndefined()
  })

  it('契約有標記與說明：lockView 寫出 contract 與說明，不收每週費；破解 / 偽造才能拿掉鎖', () => {
    const g = make()
    install(g, buy(g, 'bp_corp_eye', 'contract').uid)
    const v = lockView(g.k, g.state, 'pc')[0]!
    expect(v).toMatchObject({ kind: 'contract', holder: 'f1', weekly: 0, owed: 0, locked: false })
    expect(v.note).toContain('契約')
    expect(v.note).toContain('接管')
    goTo(g, 7, 7)
    expect(cyberOf(g.state, 'pc')[0]!.off).toBeUndefined()
  })

  it('金額比例在規則表：subscription_rate、license_upfront 改了，貨架與帳單跟著變', () => {
    const g = make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', subscription_rate: 0.05, license_upfront: { buyout: 1, subscription: 0.1, contract: 0.02 } }] }) })
    const row = shopView(g.k, g.state, 's_cyb').shelf.find((r) => r.item === 'bp_corp_eye')!
    expect(row.license!.map((o) => [o.kind, o.price, o.weekly])).toEqual([['buyout', 600, 0], ['subscription', 60, 30], ['contract', 12, 0]])
    const sub = buy(g, 'bp_corp_eye', 'subscription')
    expect(sub.paid).toBe(60)
    install(g, sub.uid)
    expect(dueLines(g)[0]!.amount).toBe(30)
  })
})

describe('保養費：生體件裝著每週進帳單', () => {
  it('生體獸耳（一個要保養的生體零件）每週 40、順序 4、扣帳戶；沒有 upkeep 的免保養獸耳沒有這一項', () => {
    const g = make()
    const a = buy(g, 'bp_bio_ears')
    install(g, a.uid)
    const lines = dueLines(g)
    expect(lines.map((l) => [l.id, l.name, l.amount, l.order, l.pool, l.owner])).toEqual([[`cyber_upkeep.${a.uid}`, '生體獸耳保養', 40, 4, 'cred', 'cyberware']])
    expect(lines[0]!.detail).toContain('生體零件 1 個 × 40')

    const h = make()
    install(h, buy(h, 'bp_bio_plain').uid)
    expect(dueLines(h)).toEqual([])
  })

  it('每個要保養的零件各收一份（兩個零件 80）；機械零件的 upkeep 預設不進每週（每場之後要保養是另一回事）', () => {
    const g = make()
    install(g, buy(g, 'bp_bio_double').uid)
    expect(dueLines(g).map((l) => l.amount)).toEqual([80])
    expect(upkeepCost(g.k, cyberOf(g.state, 'pc')[0]!)).toMatchObject({ amount: 80, bio: 2, mech: 0 })
    const m = make()
    install(m, buy(m, 'bp_mech_up').uid)
    expect(dueLines(m)).toEqual([])
  })

  it('金額在規則表：upkeep_weekly 改了照改，機械件也可以收', () => {
    const g = make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', upkeep_weekly: { bio: 55, mech: 10 } }] }) })
    install(g, buy(g, 'bp_bio_ears').uid)
    install(g, buy(g, 'bp_mech_up').uid)
    expect(dueLines(g).map((l) => [l.name, l.amount])).toEqual([['生體獸耳保養', 55], ['要保養的板保養', 10]])
  })

  it('訂閱與保養可以同時在一件上：兩項各自一行、各在表上的第 2 與第 4 項', () => {
    const g = make()
    const a = buy(g, 'bp_both_eye', 'subscription')
    install(g, a.uid)
    expect(dueLines(g).map((l) => [l.order, l.name])).toEqual([[2, '又鎖又養訂閱'], [4, '又鎖又養保養']])
  })

  it('週一照扣；沒付成就只記欠款與連續幾週沒養（成熟度還沒有），付清之後清掉', () => {
    const g = make()
    const a = buy(g, 'bp_bio_ears')
    install(g, a.uid)
    const before = cred(g)
    goTo(g, 7, 7)
    expect(cred(g)).toBe(before - 40)
    expect(cyberOf(g.state, 'pc')[0]!.upkeep).toBeUndefined()

    g.commit(draft([{ op: 'cred', delta: -cred(g) }], 'test.broke'))
    goTo(g, 14, 7)
    expect(cyberOf(g.state, 'pc')[0]!.upkeep).toEqual({ owed: 40, missed: 1 })
    goTo(g, 21, 7)
    expect(cyberOf(g.state, 'pc')[0]!.upkeep).toEqual({ owed: 80, missed: 2 })
    // 保養自己不鎖東西（先只記欠款）；身上那件被鎖住是帳單欠繳第 1 週的下坡路（原因 debt，不是授權鎖 lock）
    expect(cyberOf(g.state, 'pc')[0]!.off?.why).not.toBe('lock')

    g.commit(draft([{ op: 'cred', delta: 1000 }], 'test.income'))
    goTo(g, 28, 7)
    expect(cyberOf(g.state, 'pc')[0]!.upkeep).toBeUndefined()
  })

  it('玩家把這一項停掉：不算欠款，只記沒養的週數', () => {
    const g = make()
    const a = buy(g, 'bp_bio_ears')
    install(g, a.uid)
    g.commit(draft([{ op: 'ext', key: 'bills', value: { stopped: [`cyber_upkeep.${a.uid}`] } }], 'test.stop'))
    goTo(g, 7, 7)
    expect(cyberOf(g.state, 'pc')[0]!.upkeep).toEqual({ owed: 0, missed: 1 })
    expect(settles(g)[0]!.outcome.result).toBe('paid')
  })
})

describe('規則表格式', () => {
  it('license_upfront、upkeep_weekly 格式不對載入時就被擋下；內建預設是 買斷 1、訂閱 0、契約 0、生體 40、機械 0、訂閱 3%', () => {
    expect(() => make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', license_upfront: { buyout: 'x' }, upkeep_weekly: { bio: -1 } }] }) })).toThrow('license_upfront.buyout')
    expect(() => make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', upkeep_weekly: { bio: 1.5 } }] }) })).toThrow('upkeep_weekly.bio')
    const g = make()
    const row = shopView(g.k, g.state, 's_cyb').shelf.find((r) => r.item === 'bp_corp_eye')!
    expect(row.license!.map((o) => [o.kind, o.price, o.weekly])).toEqual([['buyout', 600, 0], ['subscription', 0, 18], ['contract', 0, 0]])
    install(g, buy(g, 'bp_bio_ears').uid)
    expect(dueLines(g).map((l) => l.amount)).toEqual([40])
  })

  it('cyberware 沒裝時買斷照原價、沒有選擇', () => {
    const { game } = makeGame({
      features: [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, tradeFeature],
      content: [METER_CONTENT, pack()], seed: 7, pc: { hp: 40 }, patch: { money: { cred: 5000, cash: 0 } },
    })
    const row = shopView(game.k, game.state, 's_cyb').shelf.find((r) => r.item === 'bp_corp_eye')!
    expect(row.license).toBeUndefined()
  })
})
