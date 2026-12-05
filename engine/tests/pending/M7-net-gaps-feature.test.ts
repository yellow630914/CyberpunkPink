// 驗收測試：dev/work/M7-net-gaps.md 的功能那一半（cpp-feature）。不變式 1712～1714。
//   第 6 項  輔助槽的器靈晶片（零件類型 spirit_chip）：每回合第一次換彈不花行動點、可以被鎖槍
//   第 8 項  構裝體的原廠修復（設施種類 construct_factory：表價 × 1.5、當場修好、記成登記過）
//   第 9 項  天使像的回灌另外 +10%（構裝體的特性 backlash_plus_10）
// 規格：CRAFTING 15.4（輔助槽）；ITEMS 11.6、14.2 節；dev/adr/0028 第七節。內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleRun, BattleUnit, ContentEntry, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleRun as Run, beginTurn, clone, createKernel, performAction, readyFeatures, setupBattle, toMinutes } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { combatFeature } from '../../src/features/combat'
import { bodyRepairBlock, bodyRepairDraft, bodyRepairRows, deckFeature } from '../../src/features/deck'
import { BODY_TRAITS, constructProblems, extValue } from '../../src/features/deck/model'
import { MECH_REASON } from '../../src/features/hack'
import { mechTargetBlocks } from '../../src/features/hack/mech'
import { AUX_TYPES, mechFeature } from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { BODY_ACTION, netcombatFeature } from '../../src/features/netcombat'
import { METER_CONTENT, enemyUnit, makeDiveGame, makeGame, makeState, meterFeature, netAvatar, laceUnit, testMeter } from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 第 6 項：輔助槽的器靈晶片
// ===================================================================================================================

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep', 'lockable'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
/** 沒有器靈招牌、也不是崑崙的骨架：器靈只能從輔助槽來。 */
const PLAIN = { id: 'mf_plain_3', name: '素機', grade: 3, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'f_alpha', frame_price: 9000, traits: [] }
const part = (id: string, type: string) => ({ id, name: id, type, material: 'mech', brand: 'f_alpha', grade: 1, price: 500, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
const CHIP_PACK: ContentPack = {
  id: 'm7_chip', content: { mech_weapon: [GUN, BLADE], mech_frame: [PLAIN], mech_rule: [{ id: 'default' }], part: [part('pt_spirit_chip', 'spirit_chip'), part('pt_sensor', 'sensor')] },
} as unknown as ContentPack
const BILLS: ContentPack = { id: 'bills_test', content: { bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }] } } as unknown as ContentPack
const ROSTER: Feature = { id: 'chip_stubs', install(k) { k.conditions.register({ kind: 'in_roster', owner: 'chip_stubs', validate: () => [], test: () => false }) } }

const mech = (aux: Array<string | null>): MechUnit => ({
  id: 'm1', frame: 'mf_plain_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 55, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux }, broken: [], upkeep_owed: 0, since: toMinutes({ day: 3, hour: 10, minute: 0 }),
} as MechUnit)
function chipGame(m: MechUnit): Game {
  const { game } = makeGame({
    features: [ROSTER, meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), combatFeature, mechFeature, billsFeature],
    content: [METER_CONTENT, BILLS, CHIP_PACK], seed: 11, pc: { skills: { piloting: 3, sync: 3, firearms: 2 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 0, cash: 0 }, ext: { mech: { units: { m1: m }, seq: 1 } } },
  })
  return game
}
/** 開一場不經過提交的戰鬥，替 pc 啟動機甲。 */
function activated(g: Game): { run: BattleRun; u: BattleUnit } {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  const run = new Run(g.k, g.state, battle)
  const u = battle.units.a1!
  u.ap.now = 6
  battle.turn = battle.order.indexOf(u.id)
  performAction(run, u, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
  return { run, u }
}
/** 把手上那一把打空、換一次彈：回傳花了幾點行動點。 */
function reloadCost(run: BattleRun, u: BattleUnit): number {
  const w = u.weapons[u.wield ?? 0]!
  w.mag!.now = 0
  u.ap.now = Math.max(u.ap.now, 4)
  const before = u.ap.now
  run.battle.turn = run.battle.order.indexOf(u.id)
  performAction(run, u, run.k.battle.getAction('reload')!, null, { action: 'reload' })
  return before - u.ap.now
}

describe('M7-net-gaps 第 6 項：輔助槽的器靈晶片 spirit_chip（不變式 1712）', () => {
  it('輔助槽認得 spirit_chip（排在原本四種後面）；啟動時機體的 ext.aux 帶它；不是器靈招牌（命中 +1 不給）', () => {
    expect(AUX_TYPES).toEqual(['sensor', 'power', 'actuator', 'neuron', 'spirit_chip'])
    const { u } = activated(chipGame(mech(['pt_spirit_chip', null, null, null])))
    expect(u.hull?.owner).toBe('mech')
    expect(u.hull?.ext?.aux).toEqual(['spirit_chip'])
    expect((u.hull?.ext?.traits as string[] | undefined) ?? []).not.toContain('spirit')
  })

  it('每回合第一次換彈 0 點，同一回合第二次照價；下一個回合又是 0 點；不用訂閱', () => {
    const { run, u } = activated(chipGame(mech(['pt_spirit_chip', null, null, null])))
    expect(reloadCost(run, u)).toBe(0)
    expect(reloadCost(run, u)).toBe(1)
    beginTurn(run, u)
    expect(reloadCost(run, u)).toBe(0)
  })

  it('沒有晶片（只有感測器）、停機、開艙：照價', () => {
    const none = activated(chipGame(mech(['pt_sensor', null, null, null])))
    expect(reloadCost(none.run, none.u)).toBe(1)
    const stalled = activated(chipGame(mech(['pt_spirit_chip', null, null, null])))
    stalled.run.patchHull(stalled.u, { stalled: true })
    expect(reloadCost(stalled.run, stalled.u)).toBe(1)
    const open = activated(chipGame(mech(['pt_spirit_chip', null, null, null])))
    open.run.patchHull(open.u, { open: true })
    expect(reloadCost(open.run, open.u)).toBe(1)
  })

  it('可以被駭：鎖槍不再回「這一具沒有器靈。」；沒有晶片的照舊回', () => {
    const chip = activated(chipGame(mech(['pt_spirit_chip', null, null, null])))
    expect(mechTargetBlocks('hack.mech_lock', chip.u)).not.toContain(MECH_REASON.noSpirit)
    const none = activated(chipGame(mech([null, null, null, null])))
    expect(mechTargetBlocks('hack.mech_lock', none.u)).toContain(MECH_REASON.noSpirit)
  })
})

// ===================================================================================================================
// 第 8 項：構裝體的原廠修復
// ===================================================================================================================

const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const FIST = { name: '愛的鐵拳', dice: '5d6', type: 'neural', range: [1, 1], ram: 1, traits: ['melee'] }
const HORN = { name: '號角', dice: '6d6', type: 'neural', range: [1, 4], ram: 2, traits: ['blast'] }
const GATE = cs('cs_gatekeeper', 'body', { name: '守門人', grade: 2, durability: 60, guard_bonus: 4, weapon: FIST, traits: ['gate_trace_5'], repair_fee: 1300, brand: 'nightingale' })
const GIANT = cs('cs_giant', 'body', { name: '巨大少女', grade: 1, durability: 40, guard_bonus: 3, weapon: FIST, traits: ['lasting_plus_1'], repair_fee: 170, brand: 'doujin' })
const ANGEL = cs('cs_angel', 'body', { name: '天使像', grade: 3, durability: 60, guard_bonus: 4, weapon: HORN, traits: ['deep_only', 'backlash_plus_10'], brand: 'sanctum' })
const PLAIN_BODY = cs('cs_plain_body', 'body', { name: '素體', grade: 3, durability: 60, guard_bonus: 4, weapon: HORN, traits: [] })
const COCKPIT = cs('cs_cockpit', 'unique', { name: '駕駛艙', series: 'cockpit' })
const BODY_STATUSES = [
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '停用。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  { id: 'body_heavy', name: '構裝體的重量', desc: '不能換位。', no_move: true, until: 'battle_end', turns: 1, kind: 'debuff' },
]
const REPAIR_PACK = { id: 'm7_factory', content: { battle_status: BODY_STATUSES, construct: [GATE, GIANT, PLAIN_BODY, COCKPIT] } } as unknown as ContentPack
type DiveGame = ReturnType<typeof makeDiveGame>['game']

const sys = (g: DiveGame, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.set', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: 't' } })
/** 主角站的潛艙店（fac_tw_pod）當成某些牌子的原廠。 */
const setFactory = (g: DiveGame, brands: string[] | undefined): void => {
  const t = g.k.content.get<ContentEntry & { construct_factory?: string[] }>('facility_type', 'fac_tw_pod')!
  if (brands) t.construct_factory = brands
  else delete t.construct_factory
}
const wreck = (g: DiveGame, ids: string[]): void => {
  sys(g, [...ids.map((id) => ({ op: 'item', id, qty: 1 })), { op: 'actor.ext', id: 'pc', key: 'deck', value: extValue(g.state, 'pc', { wrecked: ids }) }])
}
const deckExt = (g: DiveGame): Rec => (g.state.actors.pc!.ext.deck ?? {}) as Rec
function factoryGame(): DiveGame {
  const { game: g } = makeDiveGame({ content: [REPAIR_PACK] })
  sys(g, [{ op: 'cash', delta: 5000 }])
  return g
}

describe('M7-net-gaps 第 8 項：原廠修復（不變式 1713）', () => {
  it('列表：站在那個牌子的原廠時那一件多一個原廠價（表價 × 1.5，四捨五入）；不是它的原廠是 null', () => {
    const g = factoryGame()
    wreck(g, ['cs_gatekeeper', 'cs_giant'])
    setFactory(g, ['nightingale'])
    const rows = bodyRepairRows(g.k, g.state, 'pc')
    expect(rows.map((r) => [r.id, (r as unknown as Rec).factory])).toEqual([['cs_gatekeeper', 1950], ['cs_giant', null]])
    setFactory(g, undefined)
    expect(bodyRepairRows(g.k, g.state, 'pc').map((r) => (r as unknown as Rec).factory)).toEqual([null, null])
  })

  it('原廠不必是構裝店；擋下的原因：不是它的原廠、現金不夠', () => {
    const g = factoryGame()
    wreck(g, ['cs_gatekeeper', 'cs_giant'])
    setFactory(g, ['nightingale'])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'factory' as never, 'cs_gatekeeper')).toBeNull()
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'factory' as never, 'cs_giant')).toBe('這裡不是「巨大少女」的原廠。')
    // 這裡不是構裝店：送修與自己修照舊擋
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop', 'cs_gatekeeper')).toBe('這裡不能修構裝體：要到大街的構裝店這類設施。')
    sys(g, [{ op: 'cash', delta: -g.state.money.cash + 1900 }])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'factory' as never, 'cs_gatekeeper')).toBe('現金不夠：原廠修要 1,950，手上只有 1,900。')
  })

  it('原廠修：付 × 1.5、當場修好（不花時間、不擲骰）、拿掉 wrecked、記成登記過（ext.deck.registered）', () => {
    const g = factoryGame()
    wreck(g, ['cs_gatekeeper'])
    setFactory(g, ['nightingale'])
    const cash = g.state.money.cash
    const t0 = toMinutes(g.state.time)
    const draft = bodyRepairDraft(g.k, g.state, 'pc', 'factory' as never, 'cs_gatekeeper')
    expect(draft).toMatchObject({ kind: 'action', action: 'deck.body_repair', outcome: { result: 'repaired' } })
    expect(draft.changes.some((c) => c.op === 'rng')).toBe(false)
    g.commit(draft)
    expect(g.state.money.cash).toBe(cash - 1950)
    expect(toMinutes(g.state.time)).toBe(t0)
    expect(deckExt(g).wrecked).toBeUndefined()
    expect(deckExt(g).registered).toEqual(['cs_gatekeeper'])
    // 再修一次別的、同一件不重複記
    wreck(g, ['cs_gatekeeper'])
    g.commit(bodyRepairDraft(g.k, g.state, 'pc', 'factory' as never, 'cs_gatekeeper'))
    expect(deckExt(g).registered).toEqual(['cs_gatekeeper'])
  })

  it('規則表 deck_rule 的 body_repair.factory_mult 可以改（預設 1.5）；facility_type 的 construct_factory 要是牌子 id 的陣列', () => {
    const g = factoryGame()
    wreck(g, ['cs_gatekeeper'])
    setFactory(g, ['nightingale'])
    g.k.content.load('deck_rule', [{ id: 'default', body_repair: { factory_mult: 2 } }])
    expect((bodyRepairRows(g.k, g.state, 'pc')[0] as unknown as Rec).factory).toBe(2600)
    const k = createKernel([deckFeature, netcombatFeature])
    k.content.defineKind({ kind: 'facility_type', owner: 'm7_test', validate: () => [] })
    k.content.load('facility_type', [{ id: 'fac_bad', name: '壞的', construct_factory: 'nightingale' }])
    expect(() => readyFeatures(k)).toThrow(/construct_factory/)
  })
})

// ===================================================================================================================
// 第 9 項：天使像的回灌另外 +10%
// ===================================================================================================================

const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const DECK = (ids: string[]) => ({ grade: 4, firewall: 12, slots: [] as string[], constructs: ids.map((id) => ({ id, class: id === 'cs_cockpit' ? 'unique' : 'body', grade: 3 })) })
const driver = (ids: string[], net: Rec = {}) => netAvatar(0, 1, { armor: 0, load: { now: 0, max: 100 }, skills: { firearms: 2, brawl: 2, sync: 3 }, ext: { net: NET(net), deck: DECK(ids) } } as never)
const lace = () => laceUnit('elite', 1, { ext: { net: NET() }, dmgMult: { hp: 1, load: 1 } } as never)
const SKILLS = [{ id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' }, { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }]
const BODY_PACK = { id: 'm7_angel', content: { battle_status: BODY_STATUSES, skill: SKILLS, construct: [ANGEL, PLAIN_BODY, COCKPIT] } } as unknown as ContentPack

function bodyArena(ids: string[], net: Rec): { k: Kernel; state: GameState; run: BattleRun; u: BattleUnit } {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(BODY_PACK)
  readyFeatures(k)
  const state = makeState()
  const s = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(driver(ids, net))], foes: [raw(lace())] }
  const battle = clone(setupBattle(k, state, s as never).battle)
  state.battle = battle
  const run = new Run(k, state, battle)
  const u = battle.units.a1!
  battle.turn = battle.order.indexOf(u.id)
  u.ap.now = u.ap.max
  u.control = 'player'
  performAction(run, u, k.battle.getAction(BODY_ACTION)!, null, { action: BODY_ACTION } as BattleInput)
  return { k, state, run, u }
}

describe('M7-net-gaps 第 9 項：天使像的回灌另外 +10%（特性 backlash_plus_10；不變式 1714）', () => {
  it('特性是封閉的五款；construct 的格式收 backlash_plus_10', () => {
    expect([...BODY_TRAITS]).toEqual(['gate_trace_5', 'lasting_plus_1', 'deep_only', 'no_move', 'backlash_plus_10'])
    expect(constructProblems(createKernel([deckFeature, netcombatFeature]), { id: 'x', class: 'body', name: 'x', grade: 3, legal: 'free', traits: ['backlash_plus_10'] })).toEqual([])
  })

  it('深檔啟動：回灌 30% + 10% = 40%；換到全檔重算是 60%；沒有這個特性的照 30%', () => {
    const a = bodyArena(['cs_angel', 'cs_cockpit'], { sync: 'deep' })
    expect(a.u.hull?.ext?.body).toBe('cs_angel')
    expect(a.u.hull!.backlash).toBeCloseTo(0.4, 10)
    a.u.uses['turn:shift'] = 0
    performAction(a.run, a.u, a.k.battle.getAction('net_shift')!, null, { action: 'net_shift', pick: { gear: 'full' } } as BattleInput)
    expect(a.u.hull!.backlash).toBeCloseTo(0.6, 10)
    const plain = bodyArena(['cs_plain_body', 'cs_cockpit'], { sync: 'deep' })
    expect(plain.u.hull!.backlash).toBeCloseTo(0.3, 10)
  })

  it('回灌照加過的比例算：構裝體吃下的量 × 40%（四捨五入）', () => {
    const a = bodyArena(['cs_angel', 'cs_cockpit'], { sync: 'deep' })
    const load0 = a.u.load!.now
    const hp0 = a.u.hull!.hp.now
    a.run.damage(a.u, 24, 'neural', a.run.battle.units.f1)
    const soaked = hp0 - a.u.hull!.hp.now
    expect(soaked).toBeGreaterThan(0)
    expect(a.u.load!.now - load0).toBe(Math.round(soaked * 0.4))
  })
})
