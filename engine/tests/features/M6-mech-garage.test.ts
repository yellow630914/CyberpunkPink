// M6-mech-garage：機甲在戰鬥之外（dev/work/M6-mech-garage.md；CRAFTING 15.1～15.5、15.7；ITEMS 14.1、14.6；COMBAT_SYSTEM 9.4；LIFE 1.3；dev/adr/0021 第三節、W17～W19、W83～W85）。
// 內容用測試自帶的最小假資料（骨架、機甲武器、零件、殘件、設施種類、規則表）。家園、帳單以外的條件（at_facility、home_use、at_home、in_roster）用測試裡的替身；
// 帳單用真的 bills、量表（街頭信譽 rep、敵對值 hostility、親密度 affinity）用 testkit 借的；委託副本是替身活動（旗標 in_run）。
//
// 數字對照（CRAFTING 15.5 以 15.3 的公式為準，使用者 2026-12-04）：III 級野馬、修理係數 0.7 → 規則表寫 repair_base III 1600（每點 89.6；15.5 例子寫的 91 是舊數）、
// elite_hp III 167（板材連骨架最多 66；例子寫的 70 超過）；LIFE 1.3 的 III 級每週固定開銷 2400 × 0.25 ＝ 600，× 0.7 ＝ 420（CRAFTING 15.2 寫 I 60、II 180 與 LIFE 1.3 的 62.5、175 對不上，這裡照 LIFE 1.3）。

import { describe, expect, it } from 'vitest'
import type { Actor, BattleUnit, Change, ContentPack, Feature, GameState, ItemStack, Report, ReportDraft } from '../../src'
import { ActionBlocked, METER_NONE_KEY, clone, effectCtx, meterOf, setupBattle, toMinutes, BattleRun as Run, performAction } from '../../src'
import { billsFeature } from '../../src/features/bills'
import {
  AUCTION_EFFECT, DEFAULT_GARAGE_RULES, GARAGE_ACTION, REFRAME_ACTION, REPAIR_ACTION, UPGRADE_ACTION, auxTypes, buyBlock, buyDraft, garageBlock, garageDraft, garageView,
  mechFeature, mechOf, mechRules, mechsOf, overhaulDraft, overhaulQuote, patchBlock, patchDraft, plateBonus, readMech, readyFor, rebootBlock, rebootDraft, refitBlock, refitDraft,
  reframeBlock, reframeDraft, reframeQuote, repairBlock, repairDraft, repairQuote, retireDay, routeOffers, upgradeBlock, upgradeDraft, upgradeQuote, upkeepDue, upkeepLines, yardWeek, hullMax, readyOf,
} from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { garageRuleProblems } from '../../src/features/mech/garage_rules'
import { ruleProblems } from '../../src/features/mech/model'
import { DRONE_CAP_BY_SYNC, capOf } from '../../src/features/summons/drones'
import { summonsFeature } from '../../src/features/summons'
import { TEST_COMBAT, enemyUnit, makeActor, makeGame, meterFeature, METER_CONTENT, testMeter } from '../../src/testkit'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'], price: 1000 }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 500 }
const frame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'f_alpha', frame_price: 2000, ...o })
const STD1 = frame('mf_std_1', '標準機', 1, { series: 'std' })
const STD2 = frame('mf_std_2', '標準機改', 2, { series: 'std', durability: 40, frame_price: 6000 })
const MUSTANG3 = frame('mf_mustang_3', '野馬', 3, { durability: 55, repair_coef: 0.7, frame_price: 9000 })
const MUSTANG4 = frame('mf_mustang_4', '野馬改', 4, { durability: 62, repair_coef: 0.7, frame_price: 30000 })
const M40_2 = frame('mf_m40_2', 'M-40', 2, { brand: 'f_beta', durability: 40, frame_price: 5000 })
const M40_3 = frame('mf_m40_3', 'M-40 二型', 3, { brand: 'f_beta', durability: 50, frame_price: 8000 })
const UNIQ3 = frame('mf_unique_3', '獨特機', 3, { durability: 55, frame_price: 9000 })
const ASSEMBLE1 = frame('mf_assemble_1', '拼裝機', 1, { traits: ['overspec'] })
const FRAMES = [STD1, STD2, MUSTANG3, MUSTANG4, M40_2, M40_3, UNIQ3, ASSEMBLE1]

const part = (id: string, type: string, grade: number, brand = 'f_alpha') => ({ id, name: `${type}${grade}`, type, material: 'mech', brand, grade, price: 100 * grade, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
const PARTS = [
  part('pl_1', 'plate', 1), part('pl_2', 'plate', 2), part('pl_3', 'plate', 3), part('pl_4', 'plate', 4), part('pl_2_beta', 'plate', 2, 'f_beta'), part('pl_3_beta', 'plate', 3, 'f_beta'),
  part('ac_2', 'actuator', 2), part('ac_3', 'actuator', 3), part('ac_4', 'actuator', 4), part('pw_2', 'power', 2), part('pw_3', 'power', 3), part('pw_4', 'power', 4),
  part('nr_2', 'neuron', 2), part('nr_3', 'neuron', 3), part('se_1', 'sensor', 1), part('se_3', 'sensor', 3), part('nr_1', 'neuron', 1), part('pw_1', 'power', 1), part('ac_1', 'actuator', 1),
]
const scrap = (frameId: string, grade: number) => ({ id: `mech_scrap_${frameId}`, name: `${frameId}殘件`, desc: '一件機甲殘件。', category: 'misc', grade, size: 1, legal: 'free', kind: 'mech_scrap', frame: frameId })
const SCRAPS = [scrap('mf_mustang_3', 3), scrap('mf_std_1', 1)]

/** 規則表：照 CRAFTING 15.3 的公式寫（repair_base III 1600、elite_hp III 167；15.5 以 15.3 為準）；路線的型號清單與授權鎖。 */
const RULE = {
  id: 'default', repair_base: [150, 500, 1600, 6000, 19000], elite_hp: [110, 130, 167, 207, 250], locked_brands: ['f_beta'],
  routes: { yard: { pool: ['mf_std_1', 'mf_std_2', 'mf_mustang_3', 'mf_m40_2', 'mf_m40_3', 'mf_mustang_4'] }, retire: { pool: ['mf_mustang_3', 'mf_m40_2', 'mf_mustang_4'], guarantors: ['npc_ann'] }, exclude: ['exile'] },
}
const PACK = (rule: Rec = RULE): ContentPack => ({
  id: 'mech_garage_test',
  content: { mech_weapon: [GUN, BLADE], mech_frame: FRAMES, mech_rule: [rule], part: PARTS, item: SCRAPS, facility_type: [{ id: 'fac_rack', name: '自家整備架' }, { id: 'fac_shop', name: '卡麥隆修車廠', mech_service: 'shop' }, { id: 'fac_yard', name: '整備坑', mech_service: 'yard' }, { id: 'fac_factory', name: '原廠', mech_service: 'factory' }, { id: 'fac_bar', name: '酒吧' }] } as unknown as ContentPack['content'],
})

// 替身：at_facility（站的設施種類 state.ext.test_here）、home_use／at_home（state.ext.test_garage／test_home）、in_roster（state.ext.test_roster）；副本（旗標 in_run）
const STUBS = (o: { home?: boolean; roster?: boolean } = { home: true, roster: true }): Feature => ({
  id: 'garage_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'garage_stubs', validate: () => [] })
    k.conditions.register({ kind: 'at_facility', owner: 'garage_stubs', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
    if (o.home) {
      k.conditions.register({ kind: 'home_use', owner: 'garage_stubs', validate: () => [], test: (c, { state }) => c.use === 'garage' && state.ext.test_garage === true })
      k.conditions.register({ kind: 'at_home', owner: 'garage_stubs', validate: () => [], test: (c, { state }) => c.use === 'garage' && state.ext.test_garage === true && state.ext.test_home === true })
    }
    if (o.roster) k.conditions.register({ kind: 'in_roster', owner: 'garage_stubs', validate: () => [], test: (c, { state }) => Array.isArray(state.ext.test_roster) && (state.ext.test_roster as string[]).includes(String(c.who)) })
    k.activity.define({
      kind: 'commission', owner: 'garage_stubs', order: 90,
      active: (s) => (s.flags.in_run === true ? { id: 'c1', label: '委託副本' } : null),
      allow: ['commit:test.'], reason: () => '委託副本進行中，先把它做完。',
    })
  },
})
// 帳單用真的 bills：測試的時間從第 3 天 10:00 起，第 7、14、21、28 天的 06:00 是週一（第 1～4 週）
const METERS = meterFeature(
  testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'rep', owner: 'fixer', name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none' }),
  testMeter({ kind: 'affinity', owner: 'roster', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' }),
)
const BILL_PACK: ContentPack = { id: 'bills_test', content: { bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }] } as unknown as ContentPack['content'] }

const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_mustang_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 55, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
const storeOf = (...units: MechUnit[]) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), seq: units.length })
const companion = (id: string, name: string, tier = 3): Actor => makeActor({ id, name, role: 'companion', skills: { mechanics: 2 }, ext: { paths: [{ path: 'pilot', slot: 'sub', tier }] } })
const JOE = companion('joe', '喬', 3)
const EXILE = companion('exile', '流亡者', 4)

interface Rig {
  mechs?: MechUnit[]; actors?: Actor[]; inventory?: ItemStack[]; cred?: number; cash?: number; here?: string; garage?: boolean; home?: boolean; roster?: string[]
  rule?: Rec; party?: string[]; pc?: Rec; time?: GameState['time']; rep?: number; noHome?: boolean; ext?: Rec; features?: Feature[]
}
const PLATES = (n: number, id = 'pl_2'): ItemStack => ({ id, qty: n })
function rig(o: Rig = {}) {
  const ext: Rec = { ...(o.mechs ? { mech: storeOf(...o.mechs) } : {}), ...(o.here ? { test_here: o.here } : {}), ...(o.garage ? { test_garage: true } : {}), ...(o.home ? { test_home: true } : {}), ...(o.roster ? { test_roster: o.roster } : {}), ...(o.ext ?? {}) }
  const { game } = makeGame({
    features: [STUBS(o.noHome ? { roster: true } : { home: true, roster: true }), METERS, TEST_COMBAT, mechFeature, billsFeature, summonsFeature, ...(o.features ?? [])], content: [METER_CONTENT, BILL_PACK, PACK(o.rule ?? RULE)], seed: 11,
    pc: { skills: { mechanics: 3, sync: 3, negotiate: 3 }, ...(o.pc ?? {}) } as never, actors: o.actors ?? [],
    patch: { time: o.time ?? { day: 3, hour: 10, minute: 0 }, money: { cred: o.cred ?? 0, cash: o.cash ?? 0 }, ext, inventory: clone(o.inventory ?? []), ...(o.party ? { party: o.party } : {}) },
  })
  if (o.rep !== undefined) game.commit({ kind: 'action', action: 'test.rep', location: clone(game.state.location), party: [], timeline: [], changes: [{ op: 'meter', kind: 'rep', key: METER_NONE_KEY, delta: o.rep }], outcome: { result: 'ok', summary: '測試' } })
  return game
}
type G = ReturnType<typeof rig>

const put = (g: G, changes: Change[], action = 'test.step') => g.commit({ kind: 'action', action, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const run = (g: G, d: ReportDraft): Report => { const rs = g.commit(d); return rs.find((r) => r.action === d.action) ?? rs[0]! }
const DAY = 1440
const advance = (g: G, minutes: number) => put(g, [{ op: 'time', minutes }], 'test.wait')
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const cred = (g: G): number => g.state.money.cred
const nowMin = (g: G): number => toMinutes(g.state.time)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { expect(e).toBeInstanceOf(ActionBlocked); return (e as ActionBlocked).reason }
  throw new Error('應該被擋下，卻成立了')
}
const count = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const m = (g: G, id = 'm1'): MechUnit => mechOf(g.state, id)!
const rolls = (r: Report) => (r.timeline ?? []).filter((b) => b.tag === 'mech.roll')
const failedRolls = (r: Report): number => rolls(r).filter((b) => (b.data as Rec).degree === 'fail' || (b.data as Rec).degree === 'fumble').length
const billLines = (g: G, week: number) => g.k.hooks.run('bill.collect', { state: g.state, week }).flatMap((r) => r.result as unknown as Rec[]).filter((l) => l.owner === 'mech')

// ===================================================================================================================
describe('整備費：每週一行、取得之後的第二個週一起收', () => {
  it('取得那一週與下一個週一不收、之後收；LIFE 1.3 的 III 級每週 2400 × 0.25 × 修理係數 0.7 ＝ 420', () => {
    const g = rig({ mechs: [unit({ since: toMinutes({ day: 3, hour: 10, minute: 0 }) })] })
    expect(billLines(g, 1)).toEqual([])
    expect(billLines(g, 2)).toHaveLength(1)
    expect(billLines(g, 2)[0]).toMatchObject({ id: 'mech_upkeep:m1', name: '野馬整備', kind: 'due', amount: 420, pay: 'cred', order: 10 })
    expect(upkeepDue(g.k, g.state, m(g), 1)).toBe(0)
    expect(upkeepDue(g.k, g.state, m(g), 2)).toBe(420)
    expect(upkeepLines(g.k, g.state, 3)).toHaveLength(1)
  })

  it('每一級的固定開銷用 LIFE 1.3 的表（I 250、II 700、III 2400、IV 7800、V 25000 × 0.25）', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_std_1', grade: 1, durability_now: 33 })] })
    const amounts = [1, 2, 3, 4, 5].map((grade) => {
      put(g, [{ op: 'mech.patch', id: 'm1', patch: { grade, frame: 'mf_std_1' } }])
      return billLines(g, 2)[0]!.amount
    })
    expect(amounts).toEqual([63, 175, 600, 1950, 6250])
  })

  it('每具各一行；夥伴的寫人名；夥伴離隊（不在名冊）不收、回來又收', () => {
    const g = rig({ actors: [JOE], roster: ['joe'], mechs: [unit(), unit({ id: 'm2', pilot: 'joe', core: 'core_2', frame: 'mf_std_1', grade: 1, durability_now: 33 })] })
    const lines = billLines(g, 3)
    expect(lines.map((l) => [l.id, l.name, l.amount])).toEqual([['mech_upkeep:m1', '野馬整備', 420], ['mech_upkeep:m2', '喬的標準機整備', 63]])
    put(g, [{ op: 'flag', key: 'x', value: true }])
    g.state.ext.test_roster = []
    expect(billLines(g, 3).map((l) => l.id)).toEqual(['mech_upkeep:m1'])
    g.state.ext.test_roster = ['joe']
    expect(billLines(g, 3)).toHaveLength(2)
  })

  it('真的過週一：付了就付、欠兩週耐久上限 −10、補付回來歸零；欠三週封頂 −15', () => {
    const g = rig({ mechs: [unit({ since: toMinutes({ day: 3, hour: 10, minute: 0 }) })], cred: 420 })
    goTo(g, 7, 7)
    expect(cred(g)).toBe(420)
    goTo(g, 14, 7)
    expect(cred(g)).toBe(0)
    expect(m(g).upkeep_owed).toBe(0)
    goTo(g, 21, 7)
    expect(m(g).upkeep_owed).toBe(1)
    goTo(g, 28, 7)
    expect(m(g).upkeep_owed).toBe(2)
    expect(hullMax(g.k, g.state, m(g))).toBe(55 - 10)
    expect(readyFor(g.k, g.state, 'pc')?.ready.max_cut).toBe(-10)
    put(g, [{ op: 'cred', delta: 100000 }])
    goTo(g, 35, 7)
    expect(m(g).upkeep_owed).toBe(0)
    expect(hullMax(g.k, g.state, m(g))).toBe(55)
    const h = rig({ mechs: [unit({ upkeep_owed: 3 })] })
    put(h, [{ op: 'mech.patch', id: 'm1', patch: { upkeep_owed: 3 } }])
    expect(hullMax(h.k, h.state, m(h))).toBe(40)
  })
})

// ===================================================================================================================
describe('修理：CRAFTING 15.5（以 15.3 的公式為準）逐項對（III 級野馬，剩 18 點，滿 66）', () => {
  const base = (o: Rig = {}) => rig({ mechs: [unit({ durability_now: 18, state: 'heavy', mounts: { weapons: ['mw_gun', 'mw_blade'], plates: ['pl_3', 'pl_3', 'pl_3'], aux: [null, null, null, null] } })], inventory: [PLATES(3, 'pl_2')], cred: 100000, ...o })

  it('滿是 55 ＋ 三塊 III 級板材 11（被板材上限夾住）＝ 66（elite_hp III 167 × 0.4 ＝ 66）', () => {
    const g = base({ here: 'fac_shop' })
    expect(plateBonus(g.k, m(g))).toBe(11)
    expect(hullMax(g.k, g.state, m(g))).toBe(66)
  })

  it('送修（修車廠）：48 點 × 89.6 ＝ 4,301、板材三件、12 小時、不擲', () => {
    const g = base({ here: 'fac_shop' })
    const q = repairQuote(g.k, g.state, 'm1')!
    expect(q.missing).toBe(48)
    expect(q.shop).toMatchObject({ how: 'shop', service: 'shop', points: 48, money: Math.round(48 * 89.6), plates: 3, minutes: 12 * 60, check: null, block: null })
    const t0 = nowMin(g)
    const r = run(g, repairDraft(g.k, g.state, { id: 'm1' }))
    expect(r.action).toBe(REPAIR_ACTION)
    expect(cred(g)).toBe(100000 - Math.round(48 * 89.6))
    expect(count(g, 'pl_2')).toBe(0)
    expect(nowMin(g) - t0).toBe(12 * 60)
    expect(m(g)).toMatchObject({ durability_now: 66, state: 'intact' })
    expect(rolls(r)).toHaveLength(0)
  })

  it('自己在整備架修：材料 48 點 × 44.8 ＝ 2,150、板材照扣三件、機械 DC 16 擲三次、每 20 點 8 小時（24 小時，失敗一次多 8 小時）', () => {
    const g = base({ garage: true, home: true })
    const q = repairQuote(g.k, g.state, 'm1')!
    expect(q.self).toMatchObject({ how: 'self', service: 'rack', money: Math.round(48 * 44.8), plates: 3, minutes: 24 * 60, block: null })
    expect(q.self.check).toMatchObject({ dc: 16, rolls: 3 })
    expect(q.self.check!.chance).toBeGreaterThan(0)
    const t0 = nowMin(g)
    const r = run(g, repairDraft(g.k, g.state, { id: 'm1' }))
    expect(rolls(r)).toHaveLength(3)
    expect(rolls(r).every((b) => b.roll !== undefined)).toBe(true)
    expect(nowMin(g) - t0).toBe(24 * 60 + failedRolls(r) * 8 * 60)
    expect(cred(g)).toBe(100000 - Math.round(48 * 44.8))
    expect(count(g, 'pl_2')).toBe(0)
    expect(m(g).durability_now).toBe(66)
    expect(g.state.rng.cursor).toBeGreaterThan(0)
  })

  it('內建的預設（repair_base III 1600、elite_hp III 167，和上面的規則表同值）：每點 89.6 → 4,301；板材連骨架最多 66', () => {
    const g = base({ here: 'fac_shop', rule: { id: 'default' } })
    expect(plateBonus(g.k, m(g))).toBe(11)
    expect(hullMax(g.k, g.state, m(g))).toBe(66)
    expect(repairQuote(g.k, g.state, 'm1')!.shop.money).toBe(Math.round(48 * 89.6))
  })

  it('只修一部分：points 20 → 一件板材、一個 20 點的時間；不滿 20 點也算一件；多寫的夾在缺的點數', () => {
    const g = base({ here: 'fac_shop', inventory: [PLATES(4, 'pl_2')] })
    run(g, repairDraft(g.k, g.state, { id: 'm1', points: 20 }))
    expect(m(g).durability_now).toBe(38)
    expect(count(g, 'pl_2')).toBe(3)
    expect(cred(g)).toBe(100000 - Math.round(20 * 89.6))
    run(g, repairDraft(g.k, g.state, { id: 'm1', points: 5 }))
    expect(m(g).durability_now).toBe(43)
    expect(count(g, 'pl_2')).toBe(2)
    run(g, repairDraft(g.k, g.state, { id: 'm1', points: 999 }))
    expect(m(g).durability_now).toBe(66)
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toMatch(/已經是滿的/)
  })

  it('整備坑 ×1 不擲；原廠 ×1.5、每 20 點 2 小時，只收登記在案的', () => {
    const y = base({ here: 'fac_yard' })
    expect(repairQuote(y.k, y.state, 'm1')!.shop).toMatchObject({ service: 'yard', money: Math.round(48 * 89.6), minutes: 12 * 60 })
    const f = base({ here: 'fac_factory' })
    expect(repairBlock(f.k, f.state, { id: 'm1' })).toMatch(/登記在案/)
    put(f, [{ op: 'mech.patch', id: 'm1', patch: { registered: true } }])
    expect(repairBlock(f.k, f.state, { id: 'm1' })).toBeNull()
    const t0 = nowMin(f)
    run(f, repairDraft(f.k, f.state, { id: 'm1' }))
    expect(cred(f)).toBe(100000 - Math.round(48 * 89.6 * 1.5))
    expect(nowMin(f) - t0).toBe(3 * 2 * 60)
  })

  it('擋下：沒有修理的地方、戰鬥中、錢不夠、板材不夠（授權鎖只吃同牌子）、損毀要先大修', () => {
    const none = base()
    expect(repairBlock(none.k, none.state, { id: 'm1' })).toMatch(/整備架、修車廠或整備坑/)
    const poor = base({ here: 'fac_shop', cred: 1000 })
    expect(repairBlock(poor.k, poor.state, { id: 'm1' })).toMatch(/錢不夠|不夠/)
    const noPlate = base({ here: 'fac_shop', cred: 100000 })
    put(noPlate, [{ op: 'item', id: 'pl_2', qty: -3 }])
    expect(repairBlock(noPlate.k, noPlate.state, { id: 'm1' })).toMatch(/缺板材/)
    // 授權鎖：M-40（f_beta）只吃 f_beta 的板材
    const lock = rig({ mechs: [unit({ frame: 'mf_m40_3', durability_now: 20, state: 'damaged' })], inventory: [PLATES(2, 'pl_2')], cred: 100000, here: 'fac_shop' })
    expect(repairBlock(lock.k, lock.state, { id: 'm1' })).toMatch(/缺板材/)
    put(lock, [{ op: 'item', id: 'pl_2_beta', qty: 2 }])
    expect(repairBlock(lock.k, lock.state, { id: 'm1' })).toBeNull()
    run(lock, repairDraft(lock.k, lock.state, { id: 'm1', points: 20 }))
    expect(count(lock, 'pl_2_beta')).toBe(1)
    expect(count(lock, 'pl_2')).toBe(2)
    const wreck = rig({ mechs: [unit({ durability_now: 0, state: 'wrecked', overhauled: false })], here: 'fac_shop', cred: 100000 })
    expect(repairBlock(wreck.k, wreck.state, { id: 'm1' })).toMatch(/大修/)
    expect(reasonOf(() => repairDraft(wreck.k, wreck.state, { id: 'm1' }))).toMatch(/大修/)
  })

  it('板材可以用機甲殘件一件抵兩件', () => {
    const g = base({ here: 'fac_shop', inventory: [{ id: 'mech_scrap_mf_mustang_3', qty: 2 }] })
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toBeNull()
    run(g, repairDraft(g.k, g.state, { id: 'm1' }))
    // 三件板材要用掉兩件殘件（一件抵兩件）
    expect(count(g, 'mech_scrap_mf_mustang_3')).toBe(0)
    expect(m(g).durability_now).toBe(66)
  })
})

// ===================================================================================================================
describe('大修：損毀或沒大修過的那一具', () => {
  const wrecked = (o: Partial<MechUnit> = {}) => unit({ durability_now: 0, state: 'wrecked', overhauled: false, broken: ['mw_gun'], mounts: { weapons: [null, 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, ...o })
  const parts: ItemStack[] = [{ id: 'ac_2', qty: 1 }, { id: 'pw_2', qty: 1 }, { id: 'nr_2', qty: 1 }, PLATES(3)]

  it('錢 ＝ 修滿的修理費 × 2 ＋ 壞掉那件武器價的 20%；修車廠 3 天、零件各一件', () => {
    const g = rig({ mechs: [wrecked()], inventory: parts, cred: 100000, here: 'fac_shop' })
    const q = overhaulQuote(g.k, g.state, 'm1')!
    // 55 點 × 89.6 × 2 ＝ 9,856；壞掉的雙聯機槍 1000 × 0.2 ＝ 200
    expect(q.shop).toMatchObject({ service: 'shop', money: 9856 + 200, minutes: 3 * DAY, block: null })
    const t0 = nowMin(g)
    run(g, overhaulDraft(g.k, g.state, { id: 'm1' }))
    expect(cred(g)).toBe(100000 - (9856 + 200))
    expect(nowMin(g) - t0).toBe(3 * DAY)
    expect(m(g)).toMatchObject({ overhauled: true, durability_now: 55, state: 'intact', broken: [] })
    expect(['ac_2', 'pw_2', 'nr_2', 'pl_2'].map((id) => count(g, id))).toEqual([0, 0, 0, 0])
    expect(readyFor(g.k, g.state, 'pc')).not.toBeNull()
  })

  it('自己修：錢減半、7 天、機械 DC 擲一次；零件缺了擋下，殘件一件抵兩件', () => {
    const g = rig({ mechs: [wrecked()], inventory: [{ id: 'mech_scrap_mf_mustang_3', qty: 3 }, { id: 'ac_2', qty: 0 }].filter((s) => s.qty > 0), cred: 100000, garage: true, home: true })
    const q = overhaulQuote(g.k, g.state, 'm1')!
    expect(q.self).toMatchObject({ service: 'rack', money: 4928 + 200, minutes: 7 * DAY })
    expect(q.self.check).toMatchObject({ dc: 16 })
    // 致動器、電源、機械神經元、板材 3 件共 6 件，殘件 3 件剛好抵 6 件
    expect(q.self.block).toBeNull()
    const t0 = nowMin(g)
    const r = run(g, overhaulDraft(g.k, g.state, { id: 'm1' }))
    expect(nowMin(g) - t0).toBe(7 * DAY + failedRolls(r) * 8 * 60)
    expect(count(g, 'mech_scrap_mf_mustang_3')).toBe(0)
    expect(m(g).overhauled).toBe(true)
    const poor = rig({ mechs: [wrecked()], inventory: [{ id: 'ac_2', qty: 1 }], cred: 100000, here: 'fac_shop' })
    expect(reasonOf(() => overhaulDraft(poor.k, poor.state, { id: 'm1' }))).toMatch(/缺/)
  })

  it('沒大修過但耐久不是 0 的也能大修；已經大修過而且完好的不用', () => {
    const g = rig({ mechs: [unit({ overhauled: false })], inventory: parts, cred: 100000, here: 'fac_shop' })
    expect(overhaulQuote(g.k, g.state, 'm1')!.shop.block).toBeNull()
    const ok = rig({ mechs: [unit()], inventory: parts, cred: 100000, here: 'fac_shop' })
    expect(overhaulQuote(ok.k, ok.state, 'm1')!.shop.block).toMatch(/不用大修|已經/)
  })
})

// ===================================================================================================================
describe('換裝：板材加耐久（夾在 0.4）、輔助槽的四種效果', () => {
  const g0 = (o: Rig = {}) => rig({ mechs: [unit()], inventory: [PLATES(3, 'pl_3'), { id: 'se_1', qty: 1 }, { id: 'pw_1', qty: 1 }, { id: 'ac_1', qty: 1 }, { id: 'nr_1', qty: 1 }, { id: 'mw_gun', qty: 1 }], cred: 5000, here: 'fac_shop', ...o })

  it('板材：裝上耐久上限與現在的耐久一起加、拆下來回背包；1 小時；只在 rack／shop／yard', () => {
    const g = g0()
    const t0 = nowMin(g)
    run(g, refitDraft(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_3' }))
    expect(nowMin(g) - t0).toBe(60)
    expect(m(g).mounts.plates).toEqual(['pl_3', null, null])
    expect(count(g, 'pl_3')).toBe(2)
    expect(hullMax(g.k, g.state, m(g))).toBe(60)
    expect(m(g).durability_now).toBe(60)
    run(g, refitDraft(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: null }))
    expect(count(g, 'pl_3')).toBe(3)
    expect(m(g).durability_now).toBe(55)
    const away = g0({ here: 'fac_bar' })
    expect(refitBlock(away.k, away.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_3' })).toMatch(/整備架、修車廠或整備坑/)
  })

  it('板材連骨架最多是同級精英生命 × 0.4：III 級 167 × 0.4 ＝ 66（15.3 的公式），三塊 III 級板材加到 66、IV 級板材三塊 18 也只加到 66', () => {
    const g = rig({ mechs: [unit({ mounts: { weapons: ['mw_gun', null], plates: ['pl_4', 'pl_4', 'pl_4'], aux: [null, null, null, null] } })], here: 'fac_shop' })
    // IV 級板材一塊 6：骨架 55 ＋ 18 ＝ 73，夾在 66
    expect(hullMax(g.k, g.state, m(g))).toBe(66)
    const d = rig({ mechs: [unit({ mounts: { weapons: ['mw_gun', null], plates: ['pl_4', 'pl_4', 'pl_4'], aux: [null, null, null, null] } })], here: 'fac_shop', rule: { id: 'default' } })
    expect(hullMax(d.k, d.state, m(d))).toBe(66)
  })

  it('零件的級不能高過骨架的級；帶「過頭」招牌的拼裝機高一級可以；不是板材放不進板槽', () => {
    const g = g0({ inventory: [{ id: 'pl_4', qty: 1 }, { id: 'ac_4', qty: 1 }, { id: 'pl_2', qty: 1 }] })
    expect(refitBlock(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_4' })).toMatch(/高過/)
    expect(refitBlock(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'ac_4' })).toMatch(/不是板材/)
    expect(refitBlock(g.k, g.state, { id: 'm1', slot: 'plates', index: 5, item: 'pl_2' })).toMatch(/只有 3 格/)
    expect(refitBlock(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_1' })).toMatch(/沒有 pl_1/)
    const a = rig({ mechs: [unit({ frame: 'mf_assemble_1', grade: 1, durability_now: 33 })], inventory: [{ id: 'pl_2', qty: 1 }, { id: 'pl_3', qty: 1 }], here: 'fac_shop' })
    expect(refitBlock(a.k, a.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_2' })).toBeNull()
    expect(refitBlock(a.k, a.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_3' })).toMatch(/高過/)
  })

  it('武器換裝 2 小時；壞掉的武器換掉就沒了、不回背包', () => {
    const g = g0()
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { broken: ['mw_blade'] } }])
    const t0 = nowMin(g)
    run(g, refitDraft(g.k, g.state, { id: 'm1', slot: 'weapons', index: 1, item: 'mw_gun' }))
    expect(nowMin(g) - t0).toBe(120)
    expect(m(g).mounts.weapons).toEqual(['mw_gun', 'mw_gun'])
    expect(m(g).broken).toEqual([])
    expect(count(g, 'mw_blade')).toBe(0)
    const g2 = g0()
    run(g2, refitDraft(g2.k, g2.state, { id: 'm1', slot: 'weapons', index: 1, item: 'mw_gun' }))
    expect(count(g2, 'mw_blade')).toBe(1)
  })

  it('輔助槽四種：mech_turns_bonus、mech_backlash_pct 的衍生數值，感測器與致動器進 mech_ready.aux（同一種只算一件）', () => {
    const g = g0({ inventory: [{ id: 'se_1', qty: 1 }, { id: 'se_3', qty: 1 }, { id: 'pw_1', qty: 1 }, { id: 'ac_1', qty: 1 }, { id: 'nr_1', qty: 1 }] })
    expect(g.k.stats.stat(g.state, 'pc', 'mech_turns_bonus')).toBe(0)
    for (const [i, id] of ['se_1', 'se_3', 'pw_1', 'ac_1'].entries()) run(g, refitDraft(g.k, g.state, { id: 'm1', slot: 'aux', index: i, item: id }))
    expect(auxTypes(g.k, m(g))).toEqual(['sensor', 'power', 'actuator'])
    expect(g.k.stats.stat(g.state, 'pc', 'mech_turns_bonus')).toBe(1)
    expect(g.k.stats.stat(g.state, 'pc', 'mech_backlash_pct')).toBe(0)
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { mounts: { ...m(g).mounts, aux: ['se_1', 'se_3', 'nr_1', 'ac_1'] } } }])
    expect(g.k.stats.stat(g.state, 'pc', 'mech_backlash_pct')).toBe(-5)
    expect(readyFor(g.k, g.state, 'pc')!.ready.aux).toEqual(['sensor', 'actuator', 'neuron'])
  })

  it('下一場啟動時出現：mech_ready.aux、機體 ext.aux、持續與回灌', () => {
    const g = rig({ mechs: [unit({ mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux: ['se_1', 'pw_1', 'ac_1', 'nr_1'] } })], cred: 0 })
    const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
    const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
    const u: BattleUnit = battle.units.a1!
    expect(readyOf(u)).toMatchObject({ source: 'own', ref: 'm1', aux: ['sensor', 'power', 'actuator', 'neuron'] })
    const rn = new Run(g.k, g.state, battle)
    u.ap.now = 6
    performAction(rn, u, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
    expect(u.hull?.ext?.aux).toEqual(['sensor', 'power', 'actuator', 'neuron'])
  })
})

// ===================================================================================================================
describe('升級骨架：同系列下一級', () => {
  const up = (o: Rig = {}) => rig({ mechs: [unit({ frame: 'mf_std_1', grade: 1, durability_now: 33 })], inventory: [PLATES(1, 'pl_2'), { id: 'ac_2', qty: 1 }, { id: 'pw_2', qty: 1 }], cred: 100000, here: 'fac_shop', ...o })

  it('修車廠：錢 ＝ 下一級的骨架價 × 3、三件零件、3 天；耐久差距不變', () => {
    const g = up()
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 25, state: 'damaged' } }])
    const q = upgradeQuote(g.k, g.state, 'm1')!
    expect(q).toMatchObject({ from: { id: 'mf_std_1' }, to: { id: 'mf_std_2', grade: 2 }, sync_need: 2 })
    expect(q.shop).toMatchObject({ money: 18000, minutes: 3 * DAY, block: null })
    expect(q.shop.parts).toHaveLength(3)
    const t0 = nowMin(g)
    const r = run(g, upgradeDraft(g.k, g.state, { id: 'm1' }))
    expect(r.action).toBe(UPGRADE_ACTION)
    expect(cred(g)).toBe(100000 - 18000)
    expect(nowMin(g) - t0).toBe(3 * DAY)
    expect(m(g)).toMatchObject({ frame: 'mf_std_2', grade: 2, durability_now: 32 })
    expect(['pl_2', 'ac_2', 'pw_2'].map((id) => count(g, id))).toEqual([0, 0, 0])
    expect(garageView(g.k, g.state, 'm1')!.hull.max).toBe(40)
  })

  it('自己升級（整備架）：7 天，機械 DC 照新的級（10 ＋ 2 × 2 ＝ 14）擲一次', () => {
    const g = up({ here: undefined, garage: true, home: true })
    const q = upgradeQuote(g.k, g.state, 'm1')!
    expect(q.self).toMatchObject({ minutes: 7 * DAY, block: null })
    expect(q.self.check).toMatchObject({ dc: 14 })
    const t0 = nowMin(g)
    const r = run(g, upgradeDraft(g.k, g.state, { id: 'm1' }))
    expect(nowMin(g) - t0).toBe(7 * DAY + failedRolls(r) * 8 * 60)
    expect(rolls(r)).toHaveLength(1)
  })

  it('擋下：獨特機甲、沒有更高一級、沒大修、零件不夠', () => {
    const uq = rig({ mechs: [unit({ frame: 'mf_std_1', grade: 1, unique: true })], here: 'fac_shop', cred: 100000 })
    expect(upgradeBlock(uq.k, uq.state, { id: 'm1' })).toMatch(/獨特/)
    const top = rig({ mechs: [unit({ frame: 'mf_mustang_4', grade: 4, durability_now: 62 })], here: 'fac_shop', cred: 100000 })
    expect(upgradeBlock(top.k, top.state, { id: 'm1' })).toMatch(/沒有更高/)
    const raw = up()
    put(raw, [{ op: 'mech.patch', id: 'm1', patch: { overhauled: false } }])
    expect(upgradeBlock(raw.k, raw.state, { id: 'm1' })).toMatch(/大修/)
    const miss = up({ inventory: [PLATES(1, 'pl_2')] })
    expect(upgradeBlock(miss.k, miss.state, { id: 'm1' })).toMatch(/缺/)
  })
})

// ===================================================================================================================
describe('換骨架：核心接過去', () => {
  const rf = (o: Rig = {}) => rig({ mechs: [unit({ frame: 'mf_std_1', grade: 1, durability_now: 33, mounts: { weapons: ['mw_gun', 'mw_blade'], plates: ['pl_1', null, null], aux: [null, null, null, null] } })], cred: 100000, here: 'fac_shop', ...o })

  it('成功：舊骨架賣回一半、新骨架照骨架價、掛件回背包、新骨架是損毀的要大修；DC ＝ 10 ＋ 級 × 2', () => {
    const g0 = rf({ pc: { skills: { sync: 6, mechanics: 3 } } })
    const q = reframeQuote(g0.k, g0.state, { id: 'm1', frame: 'mf_mustang_3' })!
    expect(q).toMatchObject({ buy: 9000, sell: 1000, net: 8000, dc: 16 })
    expect(q.chance).toBeGreaterThan(0.5)
    // 骰子從存檔種子導出：找一個擲得過的存檔
    let done = false
    for (let seed = 1; seed < 60 && !done; seed++) {
      const g = rf({ pc: { skills: { sync: 6, mechanics: 3 } } })
      g.state.rng.seed = seed
      const t0 = nowMin(g)
      const r = run(g, reframeDraft(g.k, g.state, { id: 'm1', frame: 'mf_mustang_3' }))
      expect(r.action).toBe(REFRAME_ACTION)
      expect(rolls(r)).toHaveLength(1)
      expect(nowMin(g) - t0).toBe(240)
      if (r.outcome.result !== 'reframed') continue
      done = true
      expect(cred(g)).toBe(100000 - 8000)
      expect(m(g)).toMatchObject({ frame: 'mf_mustang_3', grade: 3, overhauled: false, state: 'wrecked', durability_now: 0, core: 'core_1', pilot: 'pc' })
      expect(m(g).mounts).toEqual({ weapons: [null, null], plates: [null, null, null], aux: [null, null, null, null] })
      expect(['mw_gun', 'mw_blade', 'pl_1'].map((id) => count(g, id))).toEqual([1, 1, 1])
    }
    expect(done).toBe(true)
  })

  it('失敗：什麼都不變（錢、機甲、掛件），那一天不能再試，隔天可以', () => {
    // 同步 0、DC 16：難成功。找一個失敗的存檔種子
    let g: G | undefined
    let r: Report | undefined
    for (let seed = 1; seed < 60 && !g; seed++) {
      const t = rf({ pc: { skills: { sync: 0, mechanics: 3 } } })
      t.state.rng.seed = seed
      const rep = run(t, reframeDraft(t.k, t.state, { id: 'm1', frame: 'mf_mustang_3' }))
      if (rep.outcome.result === 'failed') { g = t; r = rep }
    }
    expect(g).toBeDefined()
    expect(r!.outcome.result).toBe('failed')
    expect(cred(g!)).toBe(100000)
    expect(m(g!)).toMatchObject({ frame: 'mf_std_1', grade: 1, overhauled: true })
    expect(m(g!).retry).toEqual({ reframe: g!.state.time.day })
    expect(reframeBlock(g!.k, g!.state, { id: 'm1', frame: 'mf_mustang_3' })).toMatch(/今天已經試過/)
    goTo(g!, g!.state.time.day + 1, 10)
    expect(reframeBlock(g!.k, g!.state, { id: 'm1', frame: 'mf_mustang_3' })).toBeNull()
  })

  it('獨特機甲不能換；沒有地方、同一副骨架、錢不夠、查不到骨架都擋下', () => {
    const uq = rf({ mechs: [unit({ frame: 'mf_unique_3', unique: true })] })
    expect(reframeBlock(uq.k, uq.state, { id: 'm1', frame: 'mf_mustang_3' })).toMatch(/獨特/)
    const away = rf({ here: 'fac_bar' })
    expect(reframeBlock(away.k, away.state, { id: 'm1', frame: 'mf_mustang_3' })).toMatch(/整備架、修車廠或整備坑/)
    const g = rf()
    expect(reframeBlock(g.k, g.state, { id: 'm1', frame: 'mf_std_1' })).toMatch(/已經是這副骨架/)
    expect(reframeBlock(g.k, g.state, { id: 'm1', frame: 'mf_nothing' })).toMatch(/查不到/)
    const poor = rf({ cred: 100 })
    expect(reframeBlock(poor.k, poor.state, { id: 'm1', frame: 'mf_mustang_3' })).toMatch(/不夠/)
  })
})

// ===================================================================================================================
describe('緊急處理 mech.patch', () => {
  const pg = (o: Rig = {}) => rig({ mechs: [unit({ durability_now: 20, state: 'damaged' })], inventory: [PLATES(2, 'pl_2')], ...o })

  it('1 小時、一件板材、機械 DC 10 ＋ 級 × 2，成功回 10 點；每次休息一次，休息後歸零', () => {
    // 找一個會成功的存檔種子
    let g: G | undefined
    for (let seed = 1; seed < 60 && !g; seed++) {
      const t = pg()
      t.state.rng.seed = seed
      const tt = nowMin(t)
      const r = run(t, patchDraft(t.k, t.state, { id: 'm1' }))
      if (r.outcome.result === 'patched') { g = t; expect(nowMin(t) - tt).toBe(60); expect(rolls(r)).toHaveLength(1) }
    }
    expect(g).toBeDefined()
    expect(m(g!).durability_now).toBe(30)
    expect(count(g!, 'pl_2')).toBe(1)
    expect(m(g!).patched).toBe(true)
    expect(patchBlock(g!.k, g!.state, { id: 'm1' })).toMatch(/休息/)
    const rest = g!.k.hooks.run('rest.done', { state: g!.state, kind: 'sleep', spot: 'bed' } as never).flatMap((x) => (x.result ?? []) as Change[])
    put(g!, rest)
    expect(m(g!).patched).toBeUndefined()
    expect(patchBlock(g!.k, g!.state, { id: 'm1' })).toBeNull()
  })

  it('副本裡兩個階段之間做得到（放行 commit:mech.patch）、其他整備照擋；戰鬥中做不到；損毀修不了', () => {
    const g = pg({ here: 'fac_shop', cred: 100000 })
    put(g, [{ op: 'flag', key: 'in_run', value: true }])
    expect(patchBlock(g.k, g.state, { id: 'm1' })).toBeNull()
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toMatch(/委託副本進行中/)
    put(g, [{ op: 'flag', key: 'in_run', value: null }])
    const wreck = pg({ mechs: [unit({ durability_now: 0, state: 'wrecked', overhauled: false })] })
    expect(patchBlock(wreck.k, wreck.state, { id: 'm1' })).toMatch(/損毀/)
    const noPlate = pg({ inventory: [] })
    expect(patchBlock(noPlate.k, noPlate.state, { id: 'm1' })).toMatch(/缺板材/)
    const full = pg({ mechs: [unit()] })
    expect(patchBlock(full.k, full.state, { id: 'm1' })).toMatch(/滿/)
    const fighting = pg()
    const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
    fighting.state.battle = clone(setupBattle(fighting.k, fighting.state, setup as never).battle)
    expect(patchBlock(fighting.k, fighting.state, { id: 'm1' })).toMatch(/戰鬥/)
    expect(reasonOf(() => patchDraft(fighting.k, fighting.state, { id: 'm1' }))).toMatch(/戰鬥/)
  })
})

// ===================================================================================================================
describe('車庫與整備坑', () => {
  it('背著的放進車庫（要有自己的車庫、人在家）、帶出來；整備坑的領走在 M6-mech-own', () => {
    const g = rig({ mechs: [unit()], garage: true, home: true })
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'garage' })).toBeNull()
    const r = run(g, garageDraft(g.k, g.state, { id: 'm1', to: 'garage' }))
    expect(r.action).toBe(GARAGE_ACTION)
    expect(m(g).where).toBe('garage')
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'garage' })).toMatch(/已經在車庫/)
    g.state.ext.test_home = false
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'carried' })).toMatch(/回到有車庫的住處/)
    g.state.ext.test_home = true
    run(g, garageDraft(g.k, g.state, { id: 'm1', to: 'carried' }))
    expect(m(g).where).toBe('carried')
  })

  it('沒有家園的功能：車庫的入口灰掉（要有自己的車庫），其餘（修理、整備坑修理）照常', () => {
    const g = rig({ mechs: [unit({ durability_now: 18, state: 'heavy' })], noHome: true, here: 'fac_shop', cred: 100000, inventory: [PLATES(3)] })
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'garage' })).toBe('要有自己的車庫。')
    expect(reasonOf(() => garageDraft(g.k, g.state, { id: 'm1', to: 'garage' }))).toBe('要有自己的車庫。')
    expect(garageView(g.k, g.state, 'm1')!.moves.find((x) => x.to === 'garage')!.block).toBe('要有自己的車庫。')
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toBeNull()
    run(g, repairDraft(g.k, g.state, { id: 'm1' }))
    expect(m(g).durability_now).toBe(55)
    // 機甲已經放在車庫、家園整個拿掉：帶得出來
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'garage' } }])
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'carried' })).toBeNull()
  })

  it('有家園但住處沒有車庫：要有自己的車庫；整備架也不算', () => {
    const g = rig({ mechs: [unit()], home: true })
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'garage' })).toBe('要有自己的車庫。')
    const r = rig({ mechs: [unit({ durability_now: 18, state: 'heavy' })], home: true, inventory: [PLATES(3)] })
    expect(repairQuote(r.k, r.state, 'm1')!.self.block).toMatch(/整備架/)
  })
})

// ===================================================================================================================
describe('備援路線一：墳場修殘骸', () => {
  const yard = (o: Rig = {}) => rig({ here: 'fac_yard', cred: 100000, rep: 20, ...o })

  it('這一週的三具固定：同一個存檔同一週一樣、換週才換、型號不超過 III 級', () => {
    const g = yard()
    const a = routeOffers(g.k, g.state).yard.offers.map((x) => x.frame)
    expect(a).toHaveLength(3)
    expect(new Set(a).size).toBe(3)
    expect(routeOffers(g.k, g.state).yard.offers.map((x) => x.frame)).toEqual(a)
    expect(yardWeek(g.k, g.state, 1).map((f) => f.id)).toEqual(yardWeek(g.k, g.state, 1).map((f) => f.id))
    for (const id of a) expect(['mf_std_1', 'mf_std_2', 'mf_mustang_3', 'mf_m40_2', 'mf_m40_3']).toContain(id)
    const weeks = new Set<string>()
    for (let w = 1; w <= 12; w++) weeks.add(yardWeek(g.k, g.state, w).map((f) => f.id).join())
    expect(weeks.size).toBeGreaterThan(1)
    // 同一個存檔、走到同一週：同一份
    goTo(g, 7, 7)
    const w1 = routeOffers(g.k, g.state).yard.offers.map((x) => x.frame)
    expect(w1).toEqual(yardWeek(g.k, g.state, 1).map((f) => f.id))
    const h = yard()
    goTo(h, 7, 20)
    expect(routeOffers(h.k, h.state).yard.offers.map((x) => x.frame)).toEqual(w1)
  })

  it('要站在整備坑；街頭信譽「熟面孔」以上；價 ＝ 骨架價 × 0.5', () => {
    const away = rig({ cred: 100000, rep: 20, here: 'fac_bar' })
    expect(routeOffers(away.k, away.state).yard.block).toMatch(/整備坑/)
    expect(routeOffers(away.k, away.state).yard.offers).toEqual([])
    const lowRep = yard({ rep: undefined })
    expect(routeOffers(lowRep.k, lowRep.state).yard.block).toMatch(/熟面孔/)
    expect(buyBlock(lowRep.k, lowRep.state, { route: 'yard', key: '0' })).toMatch(/熟面孔/)
    const g = yard()
    const o = routeOffers(g.k, g.state).yard.offers[0]!
    expect(o.price).toBe(Math.round(({ mf_std_1: 2000, mf_std_2: 6000, mf_mustang_3: 9000, mf_m40_2: 5000, mf_m40_3: 8000 } as Rec)[o.frame] as number * 0.5))
  })

  it('買：寫一具 overhauled: false、echo: true、損毀的殘骸給指定的機師，落在整備坑；同一位置這一週賣掉就沒了', () => {
    const g = yard({ actors: [JOE], party: ['pc', 'joe'] })
    const o = routeOffers(g.k, g.state).yard.offers[1]!
    const r = run(g, buyDraft(g.k, g.state, { route: 'yard', key: '1', pilot: 'joe' }))
    expect(r.action).toBe('mech.buy')
    expect(cred(g)).toBe(100000 - o.price)
    const u = mechsOf(g.state)[0]!
    expect(u).toMatchObject({ frame: o.frame, pilot: 'joe', where: 'yard', overhauled: false, echo: true, state: 'wrecked', durability_now: 0, core: 'core_1' })
    expect(routeOffers(g.k, g.state).yard.offers[1]!.block).toMatch(/賣掉了/)
    expect(buyBlock(g.k, g.state, { route: 'yard', key: '1' })).toMatch(/賣掉了/)
    expect(readMech(g.state).offers?.yard).toMatchObject({ sold: [1] })
    // 換週：位置重新開
    goTo(g, 14, 10)
    expect(routeOffers(g.k, g.state).yard.offers.every((x) => x.block === null)).toBe(true)
  })

  it('重啟核心：同步檢定 DC 10 ＋ 級 × 2，成功拿掉殘響、失敗隔天再試', () => {
    const mk = (frameId: string, grade: number, sync: number) => rig({ mechs: [unit({ frame: frameId, grade, echo: true, overhauled: false, durability_now: 0, state: 'wrecked', where: 'yard' })], pc: { skills: { sync, mechanics: 3 } } })
    expect(rebootBlock(mk('mf_std_1', 1, 6).k, mk('mf_std_1', 1, 6).state, { id: 'm1' })).toBeNull()
    let r: Report | undefined
    let won = false
    for (let seed = 1; seed < 60 && !won; seed++) {
      const g = mk('mf_std_1', 1, 6)
      g.state.rng.seed = seed
      const t0 = nowMin(g)
      r = run(g, rebootDraft(g.k, g.state, { id: 'm1' }))
      expect(rolls(r!)).toHaveLength(1)
      expect(rolls(r!)[0]!.roll?.dc).toBe(12)
      expect(nowMin(g) - t0).toBe(60)
      if (r!.outcome.result === 'rebooted') { won = true; expect(m(g).echo).toBeUndefined(); expect(m(g).retry).toBeUndefined() }
    }
    expect(won).toBe(true)
    // 找失敗的存檔（同步 0）
    let f: G | undefined
    for (let seed = 1; seed < 80 && !f; seed++) {
      const t = mk('mf_mustang_3', 3, 0)
      t.state.rng.seed = seed
      r = run(t, rebootDraft(t.k, t.state, { id: 'm1' }))
      if (r!.outcome.result === 'failed') { f = t; expect(rolls(r!)[0]!.roll?.dc).toBe(16) }
    }
    expect(f).toBeDefined()
    expect(m(f!).echo).toBe(true)
    expect(m(f!).retry?.reboot).toBe(f!.state.time.day)
    expect(rebootBlock(f!.k, f!.state, { id: 'm1' })).toMatch(/今天已經試過/)
    goTo(f!, f!.state.time.day + 1)
    expect(rebootBlock(f!.k, f!.state, { id: 'm1' })).toBeNull()
    const ok = rig({ mechs: [unit()] })
    expect(rebootBlock(ok.k, ok.state, { id: 'm1' })).toMatch(/沒有殘響/)
  })
})

// ===================================================================================================================
describe('備援路線二：退役標售與黑市拍賣', () => {
  const retire = (o: Rig = {}) => rig({ cred: 1000000, rep: 40, ...o })
  // 第 1 天是週二：每季（91 天）第一個週五是第 4 天；下一季起點第 92 天（週二）→ 第 95 天
  const FRI1 = 4
  const FRI2 = 95

  it('每季第一個週五才列：照遊戲的日子算', () => {
    const g = retire({ time: { day: FRI1, hour: 12, minute: 0 } })
    expect(retireDay(g.k, FRI1)).toEqual({ today: true, next: FRI1 })
    expect(retireDay(g.k, 5)).toMatchObject({ today: false, next: FRI2 })
    expect(retireDay(g.k, 11)).toMatchObject({ today: false })
    expect(retireDay(g.k, FRI2)).toMatchObject({ today: true })
    expect(retireDay(g.k, FRI2 + 7).today).toBe(false)
    expect(routeOffers(g.k, g.state).retire.offers.map((o) => o.frame)).toEqual(['mf_mustang_3', 'mf_m40_2'])
    const off = retire({ time: { day: 11, hour: 12, minute: 0 } })
    expect(routeOffers(off.k, off.state).retire.block).toMatch(new RegExp(`第 ${FRI2} 天`))
    expect(routeOffers(off.k, off.state).retire.offers).toEqual([])
  })

  it('擔保：信譽「有號」以上、而且任一位中間人親密度 40 以上；不夠就灰掉', () => {
    const lowRep = retire({ time: { day: FRI1, hour: 12, minute: 0 }, rep: undefined })
    put(lowRep, [{ op: 'meter', kind: 'rep', key: METER_NONE_KEY, delta: 20 }, { op: 'meter', kind: 'affinity', key: 'npc_ann', delta: 50 }])
    expect(routeOffers(lowRep.k, lowRep.state).retire.offers[0]!.block).toMatch(/沒有人擔保.*有號/)
    const noAff = retire({ time: { day: FRI1, hour: 12, minute: 0 } })
    expect(routeOffers(noAff.k, noAff.state).retire.offers[0]!.block).toMatch(/中間人.*40/)
    put(noAff, [{ op: 'meter', kind: 'affinity', key: 'npc_ann', delta: 40 }])
    expect(routeOffers(noAff.k, noAff.state).retire.offers[0]!.block).toBeNull()
  })

  it('買：價 ＝ 骨架價 × 6；給的是 overhauled: true、去武裝、registered: true；這一次標售只買得了一台', () => {
    const g = retire({ time: { day: FRI1, hour: 12, minute: 0 } })
    put(g, [{ op: 'meter', kind: 'affinity', key: 'npc_ann', delta: 50 }])
    const o = routeOffers(g.k, g.state).retire.offers[0]!
    expect(o).toMatchObject({ frame: 'mf_mustang_3', price: 54000 })
    run(g, buyDraft(g.k, g.state, { route: 'retire', key: 'mf_mustang_3' }))
    expect(cred(g)).toBe(1000000 - 54000)
    expect(m(g)).toMatchObject({ frame: 'mf_mustang_3', overhauled: true, registered: true, state: 'intact', durability_now: 55, mounts: { weapons: [null, null] } })
    expect(m(g).echo).toBeUndefined()
    // 機師已經有一具了：沒有可以選的人
    expect(routeOffers(g.k, g.state).retire.block).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    expect(buyBlock(g.k, g.state, { route: 'retire', key: 'mf_m40_2' })).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    const two = retire({ time: { day: FRI1, hour: 12, minute: 0 }, actors: [JOE], party: ['pc', 'joe'] })
    put(two, [{ op: 'meter', kind: 'affinity', key: 'npc_ann', delta: 50 }])
    run(two, buyDraft(two.k, two.state, { route: 'retire', key: 'mf_m40_2', pilot: 'pc' }))
    expect(routeOffers(two.k, two.state).retire.offers.every((x) => /已經標下/.test(x.block ?? ''))).toBe(true)
    expect(buyBlock(two.k, two.state, { route: 'retire', key: 'mf_mustang_3', pilot: 'joe' })).toMatch(/已經標下/)
  })

  it('黑市拍賣：效果 mech_auction 開一筆一週有效的出價；ai 不能發；起標價 ＝ 骨架價 × 3；同時最多三筆', () => {
    const g = retire()
    const give = (e: Rec, source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve([{ kind: AUCTION_EFFECT, ...e }], effectCtx(g.k, g.state, { source }))
    expect(give({ frame: 'mf_mustang_3', grade: 3 }, 'ai').errors.length).toBeGreaterThan(0)
    expect(give({ frame: 'mf_nothing', grade: 3 }).errors.join()).toMatch(/mf_nothing/)
    expect(give({ frame: 'mf_mustang_3', grade: 9 }).errors.join()).toMatch(/grade/)
    for (const frameId of ['mf_mustang_3', 'mf_m40_2', 'mf_std_2', 'mf_std_1']) {
      const r = give({ frame: frameId, grade: 2 })
      expect(r.errors).toEqual([])
      if (r.changes.length) put(g, r.changes)
    }
    const offers = routeOffers(g.k, g.state).auction.offers
    expect(offers).toHaveLength(3)
    expect(offers[0]).toMatchObject({ key: 'bid1', frame: 'mf_mustang_3', price: 27000, until: nowMin(g) + 7 * DAY })
    goTo(g, 11, 11)
    expect(routeOffers(g.k, g.state).auction.offers).toEqual([])
  })

  it('黑市出價：交涉 DC 14，成功最多壓兩成；敵對值 +10（骨架牌子的勢力）；overhauled: false、echo: true', () => {
    const g = retire()
    put(g, g.k.effects.resolve([{ kind: AUCTION_EFFECT, frame: 'mf_mustang_3', grade: 3 }], effectCtx(g.k, g.state, { source: 'builtin' })).changes)
    const start = routeOffers(g.k, g.state).auction.offers[0]!.price
    expect(start).toBe(27000)
    const r = run(g, buyDraft(g.k, g.state, { route: 'auction', key: 'bid1' }))
    expect(rolls(r)).toHaveLength(1)
    const paid = 1000000 - cred(g)
    expect(paid).toBeLessThanOrEqual(start)
    expect(paid).toBeGreaterThanOrEqual(Math.round(start * 0.8))
    expect(m(g)).toMatchObject({ frame: 'mf_mustang_3', overhauled: false, echo: true, state: 'wrecked' })
    expect(meterOf(g.k, g.state, 'hostility', 'f_alpha')).toBe(10)
    expect(routeOffers(g.k, g.state).auction.offers).toEqual([])
  })

  it('壓價的上限：交涉大成功也只壓兩成；不交涉照起標價', () => {
    let min = 1
    for (let seed = 1; seed < 40; seed++) {
      const t = retire()
      t.state.rng.seed = seed
      put(t, t.k.effects.resolve([{ kind: AUCTION_EFFECT, frame: 'mf_mustang_3', grade: 3 }], effectCtx(t.k, t.state, { source: 'builtin' })).changes)
      run(t, buyDraft(t.k, t.state, { route: 'auction', key: 'bid1' }))
      min = Math.min(min, (1000000 - cred(t)) / 27000)
    }
    expect(min).toBeGreaterThanOrEqual(0.8 - 1e-9)
    expect(min).toBeLessThan(1)
    const n = retire()
    put(n, n.k.effects.resolve([{ kind: AUCTION_EFFECT, frame: 'mf_mustang_3', grade: 3 }], effectCtx(n.k, n.state, { source: 'builtin' })).changes)
    run(n, buyDraft(n.k, n.state, { route: 'auction', key: 'bid1', haggle: false }))
    expect(1000000 - cred(n)).toBe(27000)
  })

  it('錢不夠擋下；過期的出價買不了', () => {
    const g = retire({ cred: 1000 })
    put(g, g.k.effects.resolve([{ kind: AUCTION_EFFECT, frame: 'mf_mustang_3', grade: 3 }], effectCtx(g.k, g.state, { source: 'builtin' })).changes)
    expect(buyBlock(g.k, g.state, { route: 'auction', key: 'bid1' })).toMatch(/不夠/)
    goTo(g, 12, 10)
    expect(buyBlock(g.k, g.state, { route: 'auction', key: 'bid1' })).toMatch(/沒有這一筆出價/)
  })
})

describe('fix-v015b R3：買機甲的錢從哪裡付', () => {
  it('先帳戶；帳戶不夠整筆改用現金：清單寫會付哪一種，紀錄寫實際付的', () => {
    const buy = (cred0: number, cash: number) => {
      const g = rig({ here: 'fac_yard', cred: cred0, rep: 20 })
      put(g, [{ op: 'cash', delta: cash - g.state.money.cash }])
      const o = routeOffers(g.k, g.state).yard.offers[0]!
      const before = { ...g.state.money }
      const why = buyBlock(g.k, g.state, { route: 'yard', key: o.key })
      if (why) return { pay: o.pay, why }
      const r = run(g, buyDraft(g.k, g.state, { route: 'yard', key: o.key }))
      return { pay: o.pay, text: r.outcome.summary, price: o.price, cred: before.cred - g.state.money.cred, cash: before.cash - g.state.money.cash }
    }
    const a = buy(100000, 100000)
    expect(a).toMatchObject({ pay: 'cred', cred: a.price, cash: 0 })
    expect(a.text).toContain('（從帳戶付）')
    const b = buy(10, 100000)
    expect(b).toMatchObject({ pay: 'cash', cred: 0, cash: b.price })
    expect(b.text).toContain('（付現金）')
    expect(buy(10, 10)).toMatchObject({ pay: null, why: expect.stringContaining('都不夠') })
  })
})

describe('路線共同：機師是誰', () => {
  it('買的時候指定；已經有一具接著核心的、或在 routes.exclude 裡的不能選；全隊沒有可以選的人，路線不開', () => {
    const g = rig({ actors: [JOE, EXILE], party: ['pc', 'joe', 'exile'], here: 'fac_yard', cred: 100000, rep: 20, mechs: [unit({ id: 'm9', pilot: 'pc', core: 'core_9' })] })
    expect(routeOffers(g.k, g.state).pilots.map((p) => p.id)).toEqual(['joe'])
    expect(buyBlock(g.k, g.state, { route: 'yard', key: '0', pilot: 'pc' })).toMatch(/已經有一具/)
    expect(buyBlock(g.k, g.state, { route: 'yard', key: '0', pilot: 'exile' })).toMatch(/只開自己的機甲/)
    expect(buyBlock(g.k, g.state, { route: 'yard', key: '0', pilot: 'joe' })).toBeNull()
    put(g, [{ op: 'mech.put', unit: unit({ id: 'm8', pilot: 'joe', core: 'core_8' }), seq: 9 }])
    const o = routeOffers(g.k, g.state)
    expect(o.pilots).toEqual([])
    expect(o.no_pilot).toBe(o.yard.block)
    expect(o.yard.block).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    expect(o.auction.block).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    expect(reasonOf(() => buyDraft(g.k, g.state, { route: 'yard', key: '0' }))).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
  })
})

// ===================================================================================================================
describe('給畫面的：garageView、規則表驗證', () => {
  it('garageView：骨架、耐久條分段、三種槽、啟動的數值摘要、修理與升級的估價、放哪的入口', () => {
    const g = rig({ mechs: [unit({ durability_now: 30, state: 'damaged', mounts: { weapons: ['mw_gun', null], plates: ['pl_3', null, null], aux: ['se_1', 'nr_1', null, null] }, broken: [] })], here: 'fac_shop', garage: true, home: true, cred: 100000, inventory: [PLATES(2)] })
    const v = garageView(g.k, g.state, 'm1')!
    expect(v).toMatchObject({ id: 'm1', grade: 3, state: 'damaged', where: 'carried', pilot: { id: 'pc', sync: 3 }, frame: { id: 'mf_mustang_3', brand: 'f_alpha', repair_coef: 0.7 } })
    expect(v.hull).toMatchObject({ now: 30, max: 60, frame: 55, plates: 5, plate_cap: 66 })
    expect(v.hull.segments.map((s) => s.state)).toEqual(['wrecked', 'heavy', 'damaged', 'intact'])
    expect(v.slots.weapons.map((s) => s.item)).toEqual(['mw_gun', null])
    expect(v.slots.plates[0]).toMatchObject({ item: 'pl_3', effect: '+5 耐久' })
    expect(v.slots.aux.map((s) => s.effect)).toEqual(['命中 +1', '回灌 −5%', null, null])
    expect(v.summary).toMatchObject({ sync_need: 3, duration: 5, backlash_pct: [10, 15, 25, 45], aux: ['sensor', 'neuron'], weapons: ['mw_gun'] })
    expect(v.repair!.missing).toBe(30)
    expect(v.upgrade!.to.id).toBe('mf_mustang_4')
    expect(v.moves).toEqual([{ to: 'garage', name: '放進車庫', block: null }, { to: 'yard', name: '放回整備坑', block: expect.stringMatching(/整備坑/) }, { to: 'carried', name: '從車庫帶出來', block: expect.stringMatching(/不在車庫/) }])
    expect(v.places.sort()).toEqual(['rack', 'shop'])
    expect(garageView(g.k, g.state, 'nothing')).toBeNull()
  })

  it('規則表（mech_rule）的整備欄位：預設值、格式檢查、壞的欄位不影響其他', () => {
    const g = rig()
    const r = mechRules(g.k)
    expect(r.repair_base).toEqual([150, 500, 1600, 6000, 19000])
    expect(r.upkeep_base).toEqual([250, 700, 2400, 7800, 25000])
    expect(r.rack_mult).toBe(0.5)
    expect(r.routes.yard.pool).toContain('mf_std_1')
    expect(DEFAULT_GARAGE_RULES.repair_base[2]).toBe(1600)
    expect(garageRuleProblems({ repair_base: [1, 2], plate_hp: [1, 2, 3, 4], upkeep_rate: -1, routes: { yard: { count: 'x' }, bogus: 1 }, overhaul: { mult: 2, parts: 'x' } }).join('\n')).toMatch(/repair_base[\s\S]*upkeep_rate[\s\S]*routes/)
    expect(ruleProblems({ id: 'default', repair_base: [1, 2] }).join()).toMatch(/repair_base/)
    // 只寫幾個欄位：其他照內建預設；整份驗證不過的規則表載入時就被擋下
    const part = rig({ rule: { id: 'default', rack_mult: 0.25 } })
    expect(mechRules(part.k).repair_base).toEqual([150, 500, 1600, 6000, 19000])
    expect(mechRules(part.k).rack_mult).toBe(0.25)
    expect(() => rig({ rule: { id: 'default', repair_base: [1, 2] } })).toThrow(/repair_base/)
  })
})

// ===================================================================================================================
describe('無人機連結量：夥伴與名冊成員看機師路數的階（總指揮補充，同 pilotSync）', () => {
  const MASHIRO = makeActor({ id: 'mashiro', name: '真白', role: 'companion', skills: { sync: 0 }, ext: { paths: [{ path: 'pilot', slot: 'main', tier: 5 }, { path: 'gun', slot: 'sub', tier: 2 }] } })
  const NOPATH = makeActor({ id: 'nopath', name: '路人', role: 'companion', skills: { sync: 4 } })
  const duel = (g: G, ids: string[]) => {
    const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: ids.map((id) => ({ from: 'actor', id })), foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
    const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
    return { run: new Run(g.k, g.state, battle), a: (i: number) => battle.units[`a${i}`]! }
  }

  it('夥伴：機師路數的階（主副取高）而不是 skills.sync；主角照舊看 skills.sync；沒有這條路數是 0', () => {
    const g = rig({ actors: [JOE, MASHIRO, NOPATH], party: ['pc', 'joe', 'mashiro', 'nopath'], pc: { skills: { sync: 3 } } })
    const f = duel(g, ['pc', 'joe', 'mashiro', 'nopath'])
    expect(f.a(1).skills.sync).toBe(3)
    expect(capOf(f.run, f.a(1))).toBe(DRONE_CAP_BY_SYNC[3])
    // 喬：路數 3 階（副職），基本功 sync 沒有
    expect(capOf(f.run, f.a(2))).toBe(DRONE_CAP_BY_SYNC[3])
    // 真白：主職 5 階，副職槍械 2：只看機師路數；skills.sync 是 0
    expect(capOf(f.run, f.a(3))).toBe(DRONE_CAP_BY_SYNC[5])
    // 沒有機師路數的夥伴：skills.sync 4 不算，是 0 階
    expect(capOf(f.run, f.a(4))).toBe(DRONE_CAP_BY_SYNC[0])
  })
})
