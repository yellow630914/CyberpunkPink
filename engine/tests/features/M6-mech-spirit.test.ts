// M6-mech-spirit：崑崙骨架的器靈訂閱（CRAFTING 15.2「崑崙的器靈訂閱」；CYBERWARE 5 節的訂閱；ITEMS 14.2 御劍；FIXER 第 4 節；使用者 2026-12-04 裁決「器靈訂閱顯示在車庫」；
// dev/adr/0022「實作補記：器靈訂閱」）。不變式 1313～1316（dev/invariants.md 檔尾）。
// 內容用測試自帶的最小假資料；帳單用真的 bills；in_roster 用測試裡的替身。

import { describe, expect, it } from 'vitest'
import type { Actor, BattleRun, BattleUnit, Change, ContentPack, Feature, GameState } from '../../src'
import { BattleRun as Run, clone, performAction, setupBattle, toMinutes } from '../../src'
import { billsFeature, setBill } from '../../src/features/bills'
import {
  DEFAULT_GARAGE_RULES, SPIRIT_PREFIX, garageView, hullTraits, mechFeature, mechOf, mechRules, ownView, readyFor, readyOf, spiritAmount, spiritBranded, spiritLapsed, spiritLines, spiritSub,
} from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { garageRuleProblems } from '../../src/features/mech/garage_rules'
import { ruleProblems } from '../../src/features/mech/model'
import { TEST_COMBAT, enemyUnit, makeActor, makeGame, meterFeature, METER_CONTENT, testMeter } from '../../src/testkit'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
const frame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'kunlun', frame_price: 120000, ...o })
/** 崑崙的御劍：帶器靈招牌，骨架價 120,000 → 3,600 */
const SWORD = frame('mf_sword_3', '御劍', 3, { traits: ['spirit'] })
/** 崑崙但沒有器靈招牌：不收（只收帶器靈的型號，使用者裁決 2026-12-04） */
const PLAIN = frame('mf_kl_plain_3', '崑崙樸機', 3, { frame_price: 50000 })
/** 取整：1,050 × 3% ＝ 31.5 → 32 */
const ODD = frame('mf_kl_odd_3', '崑崙零頭機', 3, { frame_price: 1050, traits: ['spirit'] })
/** 只有目錄價：price × 0.002 ＝ 40,000 → 3% ＝ 1,200 */
const { frame_price: _unused, ...LIST_BASE } = frame('mf_kl_list_3', '崑崙目錄價機', 3, { traits: ['spirit'] })
void _unused
const LIST = { ...LIST_BASE, price: 20000000 }
const MUSTANG = frame('mf_mustang_3', '野馬', 3, { brand: 'f_alpha', frame_price: 9000, repair_coef: 0.7 })
/** 別的牌子、帶器靈招牌：只有規則表把牌子列進 spirit_brands 才收 */
const MUSTANG_S = frame('mf_mustang_s_3', '野馬靈', 3, { brand: 'f_alpha', frame_price: 9000, traits: ['spirit'] })
const FRAMES = [SWORD, PLAIN, ODD, LIST, MUSTANG, MUSTANG_S]
const RULE = { id: 'default' }
const PACK = (rule: Rec = RULE): ContentPack => ({ id: 'mech_spirit_test', content: { mech_weapon: [GUN, BLADE], mech_frame: FRAMES, mech_rule: [rule] } as unknown as ContentPack['content'] })
const METERS = meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }))
const BILL_PACK: ContentPack = { id: 'bills_test', content: { bill_rule: [{ id: 'default', debt_faction: 'kunlun', debt_rate: 0.1 }] } as unknown as ContentPack['content'] }

// 替身：in_roster（名冊記在 state.ext.test_roster）
const ROSTER: Feature = {
  id: 'spirit_stubs',
  install(k) {
    k.conditions.register({ kind: 'in_roster', owner: 'spirit_stubs', validate: () => [], test: (c, { state }) => Array.isArray(state.ext.test_roster) && (state.ext.test_roster as string[]).includes(String(c.who)) })
  },
}

const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_sword_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 55, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, broken: [], upkeep_owed: 0, since: toMinutes({ day: 3, hour: 10, minute: 0 }), ...o,
})
const storeOf = (...units: MechUnit[]) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), seq: units.length })
const JOE: Actor = makeActor({ id: 'joe', name: '喬', role: 'companion', skills: { piloting: 3 }, ext: { paths: [{ path: 'pilot', slot: 'sub', tier: 3 }] } })

interface Rig { mechs?: MechUnit[]; actors?: Actor[]; cred?: number; rule?: Rec; roster?: string[]; time?: GameState['time'] }
function rig(o: Rig = {}) {
  const ext: Rec = { ...(o.mechs ? { mech: storeOf(...o.mechs) } : {}), ...(o.roster ? { test_roster: o.roster } : {}) }
  const { game } = makeGame({
    features: [ROSTER, METERS, TEST_COMBAT, mechFeature, billsFeature], content: [METER_CONTENT, BILL_PACK, PACK(o.rule ?? RULE)], seed: 11,
    pc: { skills: { piloting: 3, sync: 3, firearms: 2 } } as never, actors: o.actors ?? [],
    patch: { time: o.time ?? { day: 3, hour: 10, minute: 0 }, money: { cred: o.cred ?? 0, cash: 0 }, ext },
  })
  return game
}
type G = ReturnType<typeof rig>

const put = (g: G, changes: Change[], action = 'test.step') => g.commit({ kind: 'action', action, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const advance = (g: G, minutes: number) => put(g, [{ op: 'time', minutes }], 'test.wait')
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const cred = (g: G): number => g.state.money.cred
const m = (g: G, id = 'm1'): MechUnit => mechOf(g.state, id)!
const spirit = (g: G, week: number) => spiritLines(g.k, g.state, week)
const billLines = (g: G, week: number) => g.k.hooks.run('bill.collect', { state: g.state, week }).flatMap((r) => r.result as unknown as Rec[]).filter((l) => l.owner === 'mech')

/** 開一場不經過提交的戰鬥，替 pc 啟動機甲（回傳 run 與啟動後的單位）。 */
function activated(g: G): { run: BattleRun; u: BattleUnit } {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  const run = new Run(g.k, g.state, battle)
  const u = battle.units.a1!
  u.ap.now = 6
  performAction(run, u, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
  return { run, u }
}
const spiritHit = (r: { run: BattleRun; u: BattleUnit }): number => r.run.mods('hit', r.u).filter((p) => p.label === '器靈').reduce((s, p) => s + p.value, 0)

// ===================================================================================================================
describe('器靈訂閱的帳單行（CRAFTING 15.2；不變式 1313）', () => {
  it('崑崙骨架每架每週一行：骨架價 × 3% ＝ 3,600；id、名字、order、pay、detail', () => {
    const g = rig({ mechs: [unit()] })
    expect(spirit(g, 2)).toEqual([{ id: 'mech_spirit:m1', owner: 'mech', name: '御劍器靈訂閱', kind: 'due', amount: 3600, order: 10, pay: 'cred', detail: '骨架價 120000 × 3%' }])
    expect(spiritAmount(g.k, m(g))).toBe(3600)
    expect(SPIRIT_PREFIX).toBe('mech_spirit:')
  })

  it('不是崑崙的骨架沒有這一行；崑崙但沒有器靈招牌的也不收（只收帶器靈的型號）', () => {
    const g = rig({ mechs: [unit({ id: 'a', frame: 'mf_mustang_3' }), unit({ id: 'b', frame: 'mf_kl_plain_3', core: 'core_2', pilot: 'joe' })], actors: [JOE], roster: ['joe'] })
    expect(spiritBranded(g.k, m(g, 'a'))).toBe(false)
    expect(spiritBranded(g.k, m(g, 'b'))).toBe(false)
    expect(spirit(g, 2)).toEqual([])
  })

  it('每具各一行（照機甲 id 排）；夥伴的寫人名；同一組掛點先整備費、後器靈訂閱', () => {
    const g = rig({ actors: [JOE], roster: ['joe'], mechs: [unit({ id: 'm1' }), unit({ id: 'm2', pilot: 'joe', core: 'core_2' })] })
    expect(spirit(g, 3).map((l) => [l.id, l.name, l.amount])).toEqual([['mech_spirit:m1', '御劍器靈訂閱', 3600], ['mech_spirit:m2', '喬的御劍器靈訂閱', 3600]])
    expect(billLines(g, 3).map((l) => l.id)).toEqual(['mech_upkeep:m1', 'mech_upkeep:m2', 'mech_spirit:m1', 'mech_spirit:m2'])
  })

  it('取整照義體訂閱：31.5 → 32；只有目錄價時骨架價 ＝ 目錄價 × 0.002（40,000 → 1,200）', () => {
    const g = rig({ mechs: [unit({ id: 'a', frame: 'mf_kl_odd_3' }), unit({ id: 'b', frame: 'mf_kl_list_3', core: 'core_2', pilot: 'joe' })], actors: [JOE], roster: ['joe'] })
    expect(spirit(g, 2).map((l) => [l.id, l.amount])).toEqual([['mech_spirit:a', 32], ['mech_spirit:b', 1200]])
  })

  it('收帳的條件和整備費一樣：取得之後的第一個週一不收、被扣押不收、夥伴離隊不收、回來又收', () => {
    const g = rig({ actors: [JOE], roster: ['joe'], mechs: [unit({ id: 'm1' }), unit({ id: 'm2', pilot: 'joe', core: 'core_2' })] })
    expect(spirit(g, 1)).toEqual([])
    expect(spirit(g, 2)).toHaveLength(2)
    g.state.ext.test_roster = []
    expect(spirit(g, 2).map((l) => l.id)).toEqual(['mech_spirit:m1'])
    g.state.ext.test_roster = ['joe']
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'seized', core: null, seized: { day: 3 } } as never }])
    expect(spirit(g, 2).map((l) => l.id)).toEqual(['mech_spirit:m2'])
  })

  it('規則表可以改：牌子、比例、順序；金額 0（比例 0）不出行', () => {
    const g = rig({ mechs: [unit({ id: 'a', frame: 'mf_mustang_s_3' }), unit({ id: 'b', core: 'core_2', pilot: 'joe' })], actors: [JOE], roster: ['joe'], rule: { id: 'default', spirit_brands: ['f_alpha'], spirit_rate: 0.05, spirit_order: 8 } })
    expect(spirit(g, 2).map((l) => [l.id, l.amount, l.order])).toEqual([['mech_spirit:a', 450, 8]])
    const z = rig({ mechs: [unit()], rule: { id: 'default', spirit_rate: 0 } })
    expect(spirit(z, 2)).toEqual([])
  })
})

// ===================================================================================================================
describe('結算與沒付的後果（不變式 1314）', () => {
  it('付了不欠；沒付成欠一週、再沒付兩週；補付歸零（整備費各算各的、先扣）', () => {
    const g = rig({ mechs: [unit()], cred: 3600 + 600 })
    goTo(g, 7, 7)
    expect(cred(g)).toBe(4200) // 取得之後的第一個週一不收
    goTo(g, 14, 7) // 整備費 III 級 2400 × 0.25 ＝ 600、器靈訂閱 3,600，剛好付清
    expect(cred(g)).toBe(0)
    expect(m(g).spirit_owed ?? 0).toBe(0)
    goTo(g, 21, 7)
    expect(m(g).spirit_owed).toBe(1)
    expect(m(g).upkeep_owed).toBe(1)
    expect(spiritLapsed(g.k, m(g))).toBe(true)
    goTo(g, 28, 7)
    expect(m(g).spirit_owed).toBe(2)
    put(g, [{ op: 'cred', delta: 100000 }])
    goTo(g, 35, 7)
    expect(m(g).spirit_owed ?? 0).toBe(0)
    expect(m(g).upkeep_owed).toBe(0)
    expect(spiritLapsed(g.k, m(g))).toBe(false)
  })

  it('沒付的那一週器靈不說話：帶進戰鬥的 ready 標 mute、啟動後機體的招牌沒有 spirit；付清之後下一次啟動回來', () => {
    const paid = rig({ mechs: [unit()] })
    expect(readyFor(paid.k, paid.state, 'pc')!.ready.mute).toBeUndefined()
    expect(hullTraits(activated(paid).u)).toContain('spirit')

    const lapsed = rig({ mechs: [unit({ spirit_owed: 1 })] })
    const got = readyFor(lapsed.k, lapsed.state, 'pc')!.ready
    expect(got.mute).toEqual(['spirit'])
    expect(readyOf({ ext: { mech_ready: got as unknown as Rec } })!.mute).toEqual(['spirit'])
    const r = activated(lapsed)
    expect(hullTraits(r.u)).not.toContain('spirit')
    expect(r.u.hull).toBeDefined() // 機甲本身照常啟動

    put(lapsed, [{ op: 'mech.patch', id: 'm1', patch: { spirit_owed: null } as never }])
    expect(hullTraits(activated(lapsed).u)).toContain('spirit')
  })

  it('命中 +1 隨器靈一起沒了', () => {
    expect(spiritHit(activated(rig({ mechs: [unit()] })))).toBe(1)
    expect(spiritHit(activated(rig({ mechs: [unit({ spirit_owed: 1 })] })))).toBe(0)
  })

  it('玩家把訂閱停掉：器靈不說話但不算欠；恢復照付之後回來', () => {
    const g = rig({ mechs: [unit()], cred: 100000 })
    goTo(g, 14, 5)
    g.commit(setBill(g.k, g.state, 'mech_spirit:m1', { stopped: true }))
    goTo(g, 21, 7)
    expect(m(g).spirit_stopped).toBe(true)
    expect(m(g).spirit_owed ?? 0).toBe(0)
    expect(spiritLapsed(g.k, m(g))).toBe(true)
    expect(readyFor(g.k, g.state, 'pc')!.ready.mute).toEqual(['spirit'])
    g.commit(setBill(g.k, g.state, 'mech_spirit:m1', { stopped: false }))
    goTo(g, 28, 7)
    expect(m(g).spirit_stopped).toBeUndefined()
    expect(spiritLapsed(g.k, m(g))).toBe(false)
  })

  it('寬限中的不動它（不欠、不停）', () => {
    const g = rig({ mechs: [unit()], cred: 0 })
    goTo(g, 14, 5)
    const bills = clone(g.state.ext.bills ?? {}) as Rec
    g.state.ext.bills = { ...bills, grace: { 'mech_spirit:m1': toMinutes({ day: 25, hour: 0, minute: 0 }) } }
    goTo(g, 21, 7)
    expect(m(g).spirit_owed ?? 0).toBe(0)
    expect(m(g).spirit_stopped).toBeUndefined()
  })

  it('不是這個牌子的機甲：存檔裡有欠也不算不說話（換骨架之後不被舊帳拖著）', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_mustang_3', spirit_owed: 2 })] })
    expect(spiritLapsed(g.k, m(g))).toBe(false)
    expect(readyFor(g.k, g.state, 'pc')!.ready.mute).toBeUndefined()
  })
})

// ===================================================================================================================
describe('給畫面的視圖（不變式 1315）', () => {
  it('ownView 與 garageView 帶 spirit_sub：每週、欠幾週、下個週一付多少、器靈說不說話', () => {
    const g = rig({ mechs: [unit()] })
    // 取得那一週：下個週一（第 1 個）免收
    const first = ownView(g.k, g.state)[0]!.spirit_sub!
    expect(first).toMatchObject({ name: '御劍器靈訂閱', weekly: 3600, owed: 0, next_due: 0, stopped: false, lapsed: false })
    expect(first.next_at).toBe(toMinutes({ day: 7, hour: 6, minute: 0 }))
    goTo(g, 8, 10)
    expect(ownView(g.k, g.state)[0]!.spirit_sub).toMatchObject({ weekly: 3600, next_due: 3600, next_at: toMinutes({ day: 14, hour: 6, minute: 0 }) })
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { spirit_owed: 2 } }])
    expect(garageView(g.k, g.state, 'm1')!.spirit_sub).toMatchObject({ weekly: 3600, owed: 2, lapsed: true })
    expect(spiritSub(g.k, g.state, m(g))).toEqual(garageView(g.k, g.state, 'm1')!.spirit_sub)
  })

  it('沒有器靈訂閱的牌子沒有這個欄位（連鍵都沒有）；被扣押的下個週一是 0', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_mustang_3' })] })
    expect('spirit_sub' in ownView(g.k, g.state)[0]!).toBe(false)
    expect('spirit_sub' in garageView(g.k, g.state, 'm1')!).toBe(false)
    const h = rig({ mechs: [unit()] })
    goTo(h, 8, 10)
    put(h, [{ op: 'mech.patch', id: 'm1', patch: { where: 'seized', core: null, seized: { day: 8 } } as never }])
    expect(ownView(h.k, h.state)[0]!.spirit_sub).toMatchObject({ weekly: 3600, next_due: 0 })
  })
})

// ===================================================================================================================
describe('規則表：預設與格式檢查（不變式 1316）', () => {
  it('預設：牌子 kunlun、3%、order 10；資料檔有寫的蓋掉；格式壞的欄位退回預設', () => {
    expect(DEFAULT_GARAGE_RULES).toMatchObject({ spirit_brands: ['kunlun'], spirit_rate: 0.03, spirit_order: 10 })
    // 格式壞的整份資料進不了內容（ContentError）；mechRules 自己也不採用壞欄位（直接餵一份壞的）
    expect(() => rig({ rule: { id: 'default', spirit_rate: 2 } })).toThrow(/spirit_rate/)
    const bad = { hasKind: () => true, get: () => ({ id: 'default', spirit_rate: 2, spirit_order: 0, spirit_brands: 'x' }) }
    expect(mechRules({ content: bad } as never)).toMatchObject({ spirit_brands: ['kunlun'], spirit_rate: 0.03, spirit_order: 10 })
    const h = rig({ rule: { id: 'default', spirit_rate: 0.1, spirit_order: 7, spirit_brands: ['a', 'b'] } })
    expect(mechRules(h.k)).toMatchObject({ spirit_brands: ['a', 'b'], spirit_rate: 0.1, spirit_order: 7 })
  })

  it('格式檢查逐項報：比例 0～1、order 1～10 的整數、牌子是文字陣列', () => {
    expect(garageRuleProblems({ spirit_rate: 0.03, spirit_order: 10, spirit_brands: ['kunlun'] })).toEqual([])
    const p = ruleProblems({ spirit_rate: 1.5, spirit_order: 11, spirit_brands: [1] }).join('\n')
    expect(p).toMatch(/spirit_rate 要是 0～1/)
    expect(p).toMatch(/spirit_order 要是 1～10/)
    expect(p).toMatch(/spirit_brands 要是牌子 id 的陣列/)
    expect(ruleProblems({ spirit_order: 1.5 }).join('')).toMatch(/spirit_order/)
    expect(ruleProblems({ spirit_brands: [''] }).join('')).toMatch(/spirit_brands/)
  })

  it('MechUnit 的欄位格式：spirit_owed 0 以上的整數、spirit_stopped 布林；mech.patch 可以改、null 是拿掉', () => {
    const g = rig({ mechs: [unit()] })
    expect(() => put(g, [{ op: 'mech.patch', id: 'm1', patch: { spirit_owed: -1 } }])).toThrow()
    expect(() => put(g, [{ op: 'mech.patch', id: 'm1', patch: { spirit_stopped: 'yes' } as never }])).toThrow()
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { spirit_owed: 2, spirit_stopped: true } }])
    expect(m(g)).toMatchObject({ spirit_owed: 2, spirit_stopped: true })
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { spirit_owed: null, spirit_stopped: null } as never }])
    expect(m(g).spirit_owed).toBeUndefined()
    expect(m(g).spirit_stopped).toBeUndefined()
  })
})
