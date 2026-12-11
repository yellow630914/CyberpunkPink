// 驗收測試：dev/work/0es-part-traits.md、dev/work/0ie-license-fee.md（cpp-feature）。規格：CYBERWARE 第 5 節（授權鎖：一律照售價買、每週授權費、欠款時全部一起鎖、付清解鎖）；CRAFTING 8.1 節（生體件要養）；DOWNTIME 5.1 節（帳單的順序：2 義體的授權費、4 生體件營養劑）與 5.2 節。
// 內容一律用測試自帶的最小假資料：企業的義眼（帶 license_lock 的零件，成品價 600）、生體獸耳（帶 upkeep 的生體零件）、機械的保養零件、橋；
// 店用 fixed_products 放成品；診所用真的 world 的設施；帳單用真的 bills。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ReportDraft } from '../../src'
import { productPrice, toMinutes } from '../../src'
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
  part('pt_plate_plain', 'plate', { price: 300, material: 'bio' }),
  part('pt_plate_up', 'plate', { price: 300, traits: ['upkeep'] }),
  part('pt_lens_both', 'sensor', { price: 500, material: 'bio', traits: ['license_lock', 'upkeep'] }),
]

const bp = (id: string, over: Rec = {}): Rec => ({
  id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'f1', grade: 1, legal: 'free', price: 900, require: [], optional: [], needs_bridge: false, invasiveness: 'light', sink_cost: 2, ...over,
})
const BLUEPRINTS = [
  bp('bp_corp_eye', { name: '企業義眼', slot: 'eye', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens_lock' } }),
  bp('bp_corp_ear', { name: '企業耳機', slot: 'ear_throat', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens_lock' } }),
  bp('bp_corp_skin', { name: '企業貼片', slot: 'skin', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens_lock' } }),
  bp('bp_plain_eye', { name: '普通義眼', slot: 'eye', require: [{ type: 'sensor' }], stock: { sensor: 'pt_lens' } }),
  bp('bp_bio_ears', { name: '生體獸耳', slot: 'ear_throat', require: [{ type: 'skin', material: 'bio' }], stock: { skin: 'pt_skin_up' } }),
  bp('bp_bio_plain', { name: '免保養獸耳', slot: 'ear_throat', require: [{ type: 'skin', material: 'bio' }], stock: { skin: 'pt_skin_plain' } }),
  bp('bp_bio_double', { name: '雙層活皮', slot: 'skin', require: [{ type: 'skin', material: 'bio', count: 2 }], stock: { skin: ['pt_skin_up', 'pt_skin_up'] } }),
  // 設計圖寫了每週營養劑（甲殼背甲：零件沒有 upkeep 特性、金額寫在設計圖上；0if）
  bp('bp_shell_back', { name: '甲殼背甲', slot: 'torso', require: [{ type: 'plate' }], stock: { plate: 'pt_plate_plain' }, upkeep_weekly: 40 }),
  bp('bp_bio_written', { name: '寫了金額的獸耳', slot: 'ear_throat', require: [{ type: 'skin', material: 'bio' }], stock: { skin: 'pt_skin_up' }, upkeep_weekly: 80 }),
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
const buy = (g: G, item: string) => {
  const before = cred(g)
  g.commit(checkout(g.k, g.state, 's_cyb', { buy: [{ item, qty: 1 }], pay: 'cred' }))
  const stack = g.state.inventory.filter((s) => s.id === item).at(-1)!
  return { stack, paid: before - cred(g), uid: stack.data!.uid as string }
}
/** 去診所、把背包裡這一件裝上；回傳花的手術費 */
const install = (g: G, uid: string, side?: 'l' | 'r') => {
  if (g.state.location.block !== 'b_street') g.commit(arrive(g.k, g.state, 'b_street', 'F1'))
  const before = cred(g)
  g.commit(installDraft(g.k, g.state, { actor: 'pc', uid, via: 'clinic', ...(side ? { side } : {}) }))
  return before - cred(g)
}
const dueLines = (g: G) => billPreview(g.k, g.state).lines.filter((l) => l.kind === 'due')
const pieces = (g: G) => cyberOf(g.state, 'pc')
const pieceOf = (g: G, uid: string) => pieces(g).find((p) => p.uid === uid)!
/** 把帳戶設成剛好 n */
const setCred = (g: G, n: number) => g.commit(draft([{ op: 'cred', delta: n - cred(g) }], 'test.cred'))

describe('授權鎖：一律照售價買、買下掛上鎖', () => {
  it('帶授權鎖的義體照售價 600 買、貨架沒有買法可選（ShelfRow 沒有 license、價格拆解沒有「授權」步驟）', () => {
    const g = make()
    const row = shopView(g.k, g.state, 's_cyb').shelf.find((r) => r.item === 'bp_corp_eye')!
    expect(productPrice(g.k.content, 'bp_corp_eye')).toBe(600)
    expect(row.price).toBe(600)
    expect('license' in row).toBe(false)
    expect(row.quote.steps.map((s) => s.id)).not.toContain('license')
  })

  it('買下：付全額、成品帶 lock { kind: subscription, holder: 鎖握在誰手上, owed: 0 }；報告不寫買法', () => {
    const g = make()
    const a = buy(g, 'bp_corp_eye')
    expect(a.paid).toBe(600)
    expect(a.stack.data!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
    const r = g.state.reports.at(-1)!
    expect(r.outcome.summary).toContain('企業義眼 ×1')
    expect(r.outcome.summary).not.toMatch(/訂閱|買斷|契約/)
    expect((r.timeline![0]!.data as Rec).buy).toEqual([{ item: 'bp_corp_eye', qty: 1, unit: 600 }])
  })

  it('沒有授權鎖的、橋不掛鎖；又鎖又養的義體掛鎖', () => {
    const g = make()
    for (const id of ['bp_plain_eye', 'bp_bio_ears', 'bp_bio_plain', 'bp_mech_up', 'bp_corp_bridge']) expect(buy(g, id).stack.data!.lock).toBeUndefined()
    expect(buy(g, 'bp_both_eye').stack.data!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
  })

  it('購物車已經沒有 license 這一欄：多寫的欄位不影響結果、買到的一樣掛鎖', () => {
    const g = make()
    const plan = planCheckout(g.k, g.state, 's_cyb', { buy: [{ item: 'bp_corp_eye', qty: 1, license: 'contract' } as never], pay: 'cred' })
    expect(plan.problems).toEqual([])
    expect(plan.buy[0]!.total).toBe(600)
    expect(plan.buy[0]!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
    expect('license' in plan.buy[0]!).toBe(false)
  })

  it('cyberware 沒裝時照原價買、沒有鎖', () => {
    const { game } = makeGame({
      features: [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, tradeFeature],
      content: [METER_CONTENT, pack()], seed: 7, pc: { hp: 40 }, patch: { money: { cred: 5000, cash: 0 } },
    })
    game.commit(checkout(game.k, game.state, 's_cyb', { buy: [{ item: 'bp_corp_eye', qty: 1 }], pay: 'cred' }))
    const stack = game.state.inventory.filter((x) => x.id === 'bp_corp_eye').at(-1)!
    expect(5000 - game.state.money.cred).toBe(600)
    expect(stack.data!.lock).toBeUndefined()
  })
})

describe('授權費：裝上之後的每週帳單', () => {
  it('裝上後每週帳單多一項「企業義眼授權費」，成品價的 3%（18）、順序 2、扣帳戶', () => {
    const g = make()
    const a = buy(g, 'bp_corp_eye')
    install(g, a.uid)
    expect(pieces(g)[0]!.lock).toEqual({ kind: 'subscription', holder: 'f1', owed: 0 })
    expect(dueLines(g).map((l) => [l.id, l.name, l.amount, l.order, l.pool, l.owner])).toEqual([[`cyber_sub.${a.uid}`, '企業義眼授權費', 18, 2, 'cred', 'cyberware']])
  })

  it('付得起：週一扣 18、不鎖；沒付成：那一件鎖住（off lock）、欠的記進 owed、補繳之後解開、下一週照常付', () => {
    const g = make()
    const a = buy(g, 'bp_corp_eye')
    install(g, a.uid)
    const afterInstall = cred(g)
    goTo(g, 7, 7)
    expect(settles(g)).toHaveLength(1)
    expect(cred(g)).toBe(afterInstall - 18)
    expect(pieces(g)[0]!.off).toBeUndefined()

    setCred(g, 0)
    goTo(g, 14, 7)
    expect(pieces(g)[0]!.off).toEqual({ why: 'lock' })
    expect(pieces(g)[0]!.lock).toMatchObject({ kind: 'subscription', owed: 18 })
    expect(lockView(g.k, g.state, 'pc')[0]).toMatchObject({ kind: 'subscription', weekly: 18, owed: 18, locked: true })
    expect(lockView(g.k, g.state, 'pc')[0]!.note).toContain('授權')

    // 補繳：付清欠的、鎖開（這一件的鎖是授權費的鎖，不是債務下坡的 debt）
    setCred(g, 100)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: a.uid }))
    expect(cred(g)).toBe(82)
    expect(pieces(g)[0]!.lock).toMatchObject({ owed: 0 })
    expect(pieces(g)[0]!.off).toBeUndefined()
    goTo(g, 21, 7)
    expect(cred(g)).toBe(64)
    expect(pieces(g)[0]!.off).toBeUndefined()
  })

  it('欠繳第一週：帳單的債務下坡也發鎖（debt），欠的授權費那一件還是 lock，補繳就解得開（0es 回報的問題）', () => {
    const g = make()
    const a = buy(g, 'bp_corp_eye')
    install(g, a.uid)
    setCred(g, 0)
    goTo(g, 7, 7)
    expect(settles(g)[0]!.outcome.result).toBe('short')
    expect(pieceOf(g, a.uid).off?.why).toBe('lock')
    setCred(g, 100)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: a.uid }))
    expect(pieceOf(g, a.uid).off).toBeUndefined()
  })

  it('欠款時所有有授權鎖的件一起鎖：一件沒付成，三件都鎖住；沒欠的那幾件不記欠款', () => {
    const g = make()
    const uids = ['bp_corp_eye', 'bp_corp_ear', 'bp_corp_skin'].map((id) => buy(g, id).uid)
    uids.forEach((u) => install(g, u))
    expect(dueLines(g).map((l) => l.amount)).toEqual([18, 18, 18])
    setCred(g, 18)
    goTo(g, 7, 7)
    const ps = uids.map((u) => pieceOf(g, u))
    expect(ps.every((p) => p.off?.why === 'lock')).toBe(true)
    expect(ps.filter((p) => (p.lock as Rec).owed > 0)).toHaveLength(2)
    expect(ps.filter((p) => (p.lock as Rec).owed === 0)).toHaveLength(1)
    expect(lockView(g.k, g.state, 'pc').every((v) => v.locked)).toBe(true)
  })

  it('補繳：還有人欠著，一起鎖的不解開；最後一筆欠款付清，全部一起解開', () => {
    const g = make()
    const uids = ['bp_corp_eye', 'bp_corp_ear', 'bp_corp_skin'].map((id) => buy(g, id).uid)
    uids.forEach((u) => install(g, u))
    setCred(g, 18)
    goTo(g, 7, 7)
    const [owing1, owing2] = uids.filter((u) => (pieceOf(g, u).lock as Rec).owed > 0) as [string, string]
    const free = uids.find((u) => (pieceOf(g, u).lock as Rec).owed === 0)!
    setCred(g, 1000)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: owing1 }))
    expect(pieceOf(g, owing1).off).toBeUndefined()
    expect(pieceOf(g, owing2).off?.why).toBe('lock')
    expect(pieceOf(g, free).off?.why).toBe('lock')
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: owing2 }))
    expect(pieces(g).every((p) => p.off === undefined)).toBe(true)
    expect(g.state.reports.at(-1)!.outcome.summary).toContain('一起鎖住的')
  })

  it('欠款沒補繳：下一週照常付新的授權費也不解（欠的還在）；補繳之後全部解開', () => {
    const g = make()
    const uids = ['bp_corp_eye', 'bp_corp_ear'].map((id) => buy(g, id).uid)
    uids.forEach((u) => install(g, u))
    setCred(g, 18)
    goTo(g, 7, 7)
    expect(pieces(g).every((p) => p.off?.why === 'lock')).toBe(true)
    // 欠的那一件不補繳，直接把帳戶補滿：下一週照常付，欠款仍在 owed 裡 → 沒付清就還鎖著
    setCred(g, 10000)
    goTo(g, 14, 7)
    expect(pieces(g).every((p) => p.off?.why === 'lock')).toBe(true)
    const owing = uids.find((u) => (pieceOf(g, u).lock as Rec).owed > 0)!
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: owing }))
    expect(pieces(g).every((p) => p.off === undefined)).toBe(true)
  })

  it('玩家停掉一件的授權費：只鎖那一件（不算欠），不連累別件', () => {
    const g = make()
    const [a, b] = ['bp_corp_eye', 'bp_corp_ear'].map((id) => buy(g, id).uid) as [string, string]
    install(g, a)
    install(g, b)
    g.commit(draft([{ op: 'ext', key: 'bills', value: { stopped: [`cyber_sub.${a}`] } }], 'test.stop'))
    goTo(g, 7, 7)
    expect(pieceOf(g, a).off?.why).toBe('lock')
    expect((pieceOf(g, a).lock as Rec).owed).toBe(0)
    expect(pieceOf(g, b).off).toBeUndefined()
  })

  it('欠的是別的帳（保養費）：授權鎖的件全部被債務下坡鎖住（debt）、欠繳歸零才解；沒有授權鎖的生體件不鎖', () => {
    const g = make()
    const uids = ['bp_corp_eye', 'bp_corp_ear'].map((id) => buy(g, id).uid)
    const ears = buy(g, 'bp_bio_ears').uid
    ;[...uids, ears].forEach((u) => install(g, u))
    setCred(g, 36)
    goTo(g, 7, 7)
    expect(settles(g)[0]!.outcome.result).toBe('short')
    for (const u of uids) expect(pieceOf(g, u).off).toEqual({ why: 'debt' })
    expect((pieceOf(g, uids[0]!).lock as Rec).owed).toBe(0)
    expect(pieceOf(g, ears).off).toBeUndefined()
    // 補齊：下一週全付清、欠繳歸零，債務的鎖解開
    setCred(g, 10000)
    goTo(g, 14, 7)
    expect(pieces(g).every((p) => p.off === undefined)).toBe(true)
  })

  it('先被債務下坡鎖住（debt），之後自己的授權費也沒付成：換成 lock，補繳就解得開', () => {
    const g = make()
    const uids = ['bp_corp_eye', 'bp_corp_ear'].map((id) => buy(g, id).uid)
    const ears = buy(g, 'bp_bio_ears').uid
    ;[...uids, ears].forEach((u) => install(g, u))
    setCred(g, 36)
    goTo(g, 7, 7)
    for (const u of uids) expect(pieceOf(g, u).off?.why).toBe('debt')
    setCred(g, 0)
    goTo(g, 14, 7)
    for (const u of uids) {
      expect(pieceOf(g, u).off?.why).toBe('lock')
      expect((pieceOf(g, u).lock as Rec).owed).toBe(18)
    }
    setCred(g, 1000)
    for (const u of uids) g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: u }))
    expect(uids.every((u) => pieceOf(g, u).off === undefined)).toBe(true)
  })

  it('金額比例在規則表：subscription_rate 改了，每週授權費跟著變', () => {
    const g = make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', subscription_rate: 0.05 }] }) })
    install(g, buy(g, 'bp_corp_eye').uid)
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

  it('設計圖寫了每週營養劑：那就是整件的金額（甲殼背甲的零件沒有 upkeep 特性也收 40）；寫的取代零件合計、不雙算（0if 項 4a）', () => {
    const g = make()
    const a = buy(g, 'bp_shell_back')
    install(g, a.uid)
    expect(dueLines(g).map((l) => [l.id, l.name, l.amount, l.order])).toEqual([[`cyber_upkeep.${a.uid}`, '甲殼背甲保養', 40, 4]])
    expect(upkeepCost(g.k, pieceOf(g, a.uid))).toMatchObject({ amount: 40, bio: 0, mech: 0, fixed: 40 })
    // 零件本身帶 upkeep（40）、設計圖又寫 80：只收 80
    const h = make()
    install(h, buy(h, 'bp_bio_written').uid)
    expect(dueLines(h).map((l) => l.amount)).toEqual([80])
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

  it('授權費與保養可以同時在一件上：兩項各自一行、各在表上的第 2 與第 4 項', () => {
    const g = make()
    const a = buy(g, 'bp_both_eye')
    install(g, a.uid)
    expect(dueLines(g).map((l) => [l.order, l.name])).toEqual([[2, '又鎖又養授權費'], [4, '又鎖又養保養']])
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
    // 保養自己不鎖東西（先只記欠款）；債務下坡只鎖有授權鎖的件，這件生體獸耳沒有授權鎖
    expect(cyberOf(g.state, 'pc')[0]!.off).toBeUndefined()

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
  it('upkeep_weekly 格式不對載入時就被擋下；內建預設是 生體 40、機械 0、授權費 3%', () => {
    expect(() => make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', upkeep_weekly: { bio: -1 } }] }) })).toThrow('upkeep_weekly.bio')
    expect(() => make({ pack: pack((c) => { c.cyber_rule = [{ id: 'default', name: '義體規則', upkeep_weekly: { bio: 1.5 } }] }) })).toThrow('upkeep_weekly.bio')
    const g = make()
    install(g, buy(g, 'bp_corp_eye').uid)
    install(g, buy(g, 'bp_bio_ears').uid)
    expect(dueLines(g).map((l) => [l.order, l.amount])).toEqual([[2, 18], [4, 40]])
  })
})
