// M6-mech-gaps：己方的殘響接手、臨檢沒收機甲（dev/work/M6-mech-gaps.md；ENEMIES 第 537 行；ITEMS 14.6 節；COMBAT_SYSTEM 9.4 節；dev/adr/0021 W106、W107）。
// 內容用測試自帶的最小假資料（骨架、機甲武器、勢力、執照）；機師是主角與喬，機甲在 state.ext.mech。
// 核心的 turn.control 的 auto 由 M6-core-gaps 補好（tests/core/core-gaps-m6）；這裡測 mech 的回答與 ai.ts 放寬。security 用真的，掃橋的呼叫者用替身。

import { describe, expect, it } from 'vitest'
import type { Actor, BattleRun, BattleUnit, Change, ContentPack, Feature, ItemStack, Origin } from '../../src'
import { BattleRun as Run, advance, aiStep, beginTurn, clone, effectCtx, hostiles, performAction, setupBattle } from '../../src'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import {
  garageBlock, garageView, mechFeature, mechOf, mechsOf, ownView, peekAi, pilotMech, readyFor, readyOf, repairBlock, routeOffers, seizedText, stowBlock, takeBlock, unitProblems, unstowBlock, upkeepLines,
} from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { securityFeature } from '../../src/features/security'
import type { ScanSetup } from '../../src/features/security'
import { TEST_COMBAT, enemyUnit, fixDice, makeActor, makeGame } from '../../src/testkit'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
const CANNON = { id: 'mw_cannon', name: '主砲', class: 'heavy', grade: 4, dice: 8, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }
const frame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], ...o })
const STD = frame('mf_std_1', '標準機', 1)
const GUNNER = frame('mf_gunner_1', '砲手機', 1, { stock: ['mw_cannon', 'mw_blade'] })
const ECHO_FRAME = frame('mf_echo_1', '回收者', 1, { traits: ['echo_takeover'] })
const FACTIONS = [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp', bribe: true }, { id: 'f_beta', name: '貝塔幫', short: '貝塔', class: 'street', bribe: false }]
const item = (id: string, more: Rec = {}) => ({ id, name: id, desc: `${id}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const PACK: ContentPack = {
  id: 'mech_gaps_test',
  content: {
    mech_weapon: [GUN, BLADE, CANNON], mech_frame: [STD, GUNNER, ECHO_FRAME], faction: FACTIONS, district: [{ id: 'test', name: '測試區' }],
    skill: [{ id: 'perform', name: '表演', attr: 'charm', desc: '演一個你不是的人。' }],
    item: [item('it_licence', { name: '執照', tags: ['license'], size: 0 }), item('it_gun', { name: '改裝手槍', legal: 'banned' }), item('it_bread', { name: '麵包' })],
  } as unknown as ContentPack['content'],
}
const DISTRICT_KIND: Feature = { id: 'test_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }

const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_std_1', grade: 1, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null], aux: [null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
const seizedUnit = (o: Partial<MechUnit> = {}): MechUnit => {
  const u = unit({ where: 'seized', seized: { faction: 'f_alpha', day: 2 }, ...o })
  delete u.core
  return u
}
const storeOf = (...units: MechUnit[]) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), seq: units.length })
const JOE: Actor = makeActor({ id: 'joe', name: '喬', role: 'companion', skills: { piloting: 3 }, ext: { paths: [{ path: 'pilot', slot: 'sub', tier: 3 }] } })

interface Rig { mechs?: MechUnit[]; actors?: Actor[]; features?: Feature[]; inventory?: ItemStack[]; day?: number }
function rig(o: Rig = {}) {
  const log: Array<{ outcome: string; result: Rec }> = []
  const caller: Feature = {
    id: 'caller',
    install: (k) => k.hooks.on('activity.end', 'caller', (p) => {
      if (p.kind !== 'scan' || (p.origin as Origin).by !== 'caller') return
      log.push({ outcome: p.outcome, result: p.result as Rec })
    }),
  }
  const t = makeGame({
    features: [DISTRICT_KIND, directorFeature, eventRunFeature, securityFeature, caller, TEST_COMBAT, mechFeature, ...(o.features ?? [])], content: [PACK],
    pc: { skills: { piloting: 3, sync: 3, perform: 1 } } as never, actors: o.actors ?? [], seed: 7,
    patch: { ext: o.mechs ? { mech: storeOf(...o.mechs) } : {}, inventory: clone(o.inventory ?? []), money: { cred: 0, cash: 5000 }, time: { day: o.day ?? 3, hour: 10, minute: 0 } },
  })
  return { g: t.game, log }
}
type R = ReturnType<typeof rig>
type G = R['g']

/** 開一場不經過提交的戰鬥：我方是這幾位角色，對一個精英。 */
function fight(g: G, ids: string[] = ['pc']) {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: ids.map((id) => ({ from: 'actor', id })), foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  const run = (): BattleRun => new Run(g.k, g.state, battle)
  return { battle, run, ally: (i: number): BattleUnit => battle.units[`a${i}`]! }
}
type F = ReturnType<typeof fight>

const def = (g: G, id: string) => g.k.battle.getAction(id)!
/** 啟動：骰面照給的（啟動的 d6 是機甲殘響那一擲；沒給就不能再擲）。 */
function activate(g: G, f: F, u: BattleUnit, dice: number[] = []): BattleRun {
  u.ap.now = Math.max(u.ap.now, 6)
  const run = fixDice(f.run(), dice)
  performAction(run, u, def(g, 'mech.activate'), null, { action: 'mech.activate' })
  return run
}
/** 結束 u 的這一回合（還原操縱），之後輪到下一個人；再開 u 的下一個回合。 */
function nextTurnOf(f: F, u: BattleUnit): BattleRun {
  const run = f.run()
  f.battle.turn = f.battle.order.indexOf(u.id)
  advance(run)
  beginTurn(run, u)
  return run
}
const aiBeats = (run: BattleRun) => run.beats.filter((b) => b.data?.auto === true)
/** 讓 AI 替 u 做完這一回合，回傳它打的目標。 */
function drive(run: BattleRun, u: BattleUnit): string[] {
  for (let i = 0; i < 8 && u.ap.now > 0 && !run.over; i++) if (!aiStep(run, u)) break
  return run.beats.filter((b) => b.data?.attacker === u.id && typeof b.data?.target === 'string').map((b) => b.data!.target as string)
}
const put = (g: G, changes: Change[]) => g.commit({ kind: 'action', action: 'mech.test', location: clone(g.state.location), actor: 'pc', party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

// ===================================================================================================================
describe('己方的殘響接手（W106）：啟動擲到 1，機師的下一個回合由 AI 替他打', () => {
  it('echo: true 的那一具帶進戰鬥時多 echo_takeover；沒有 echo 的沒有', () => {
    const g = rig({ mechs: [unit({ echo: true })] }).g
    expect(readyOf(fight(g).ally(1))!.traits).toEqual(['echo_takeover'])
    expect(readyFor(g.k, g.state, 'pc')!.ready.traits).toEqual(['echo_takeover'])
    const clean = rig({ mechs: [unit()] }).g
    expect(readyOf(fight(clean).ally(1))!.traits).toBeUndefined()
  })

  it('擲到 1：啟動那一回合照舊由玩家操作（核心在回合開始時才問）；下一個回合 control 是 ai、打的是敵方；回合結束換回玩家；再下一回合照常', () => {
    const g = rig({ mechs: [unit({ echo: true })] }).g
    const f = fight(g)
    const a1 = f.ally(1)
    const run = activate(g, f, a1, [1])
    expect(peekAi(a1).takeover).toBe(f.battle.round)
    expect(run.beats.some((b) => b.text.includes('殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。'))).toBe(true)
    // 啟動的這一回合還是玩家的
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    // 下一個屬於他的回合
    const next = nextTurnOf(f, a1)
    expect(a1.control).toBe('ai')
    expect(a1.autopilot).toEqual({ control: 'player', why: '的機甲由殘響接手了這一回合' })
    expect(a1.puppet).toBeUndefined()
    expect(aiBeats(next)).toHaveLength(1)
    expect(aiBeats(next)[0]!.text).toMatch(/的機甲由殘響接手了這一回合。$/)
    expect(peekAi(a1).takeover_used).toBe(true)
    // AI 打的是對面（敵方），不是自己人
    const hit = drive(next, a1)
    expect(hit.length).toBeGreaterThan(0)
    expect(new Set(hit)).toEqual(new Set(['f1']))
    expect(hostiles(f.battle, a1).map((x) => x.id)).toEqual(['f1'])
    // 回合結束：換回玩家；再下一回合沒有接手
    f.battle.turn = f.battle.order.indexOf('a1')
    advance(next)
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    const again = nextTurnOf(f, a1)
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    expect(aiBeats(again)).toHaveLength(0)
  })

  it('擲到 2～5 沒事（沒有 takeover、下一個回合還是玩家）；擲到 6 持續 +1 回合、也沒有接手', () => {
    const turnsOf = (d: number) => {
      const g = rig({ mechs: [unit({ echo: true })] }).g
      const f = fight(g)
      const a1 = f.ally(1)
      activate(g, f, a1, [d])
      expect(peekAi(a1).takeover).toBeUndefined()
      const run = nextTurnOf(f, a1)
      expect(a1.control).toBe('player')
      expect(aiBeats(run)).toHaveLength(0)
      return a1.hull!.turns
    }
    const base = turnsOf(3)
    expect(turnsOf(2)).toBe(base)
    expect(turnsOf(5)).toBe(base)
    expect(turnsOf(6)).toBe(base! + 1)
  })

  it('重啟拿掉 echo 之後不帶、不擲（沒有骰面可擲也不丟錯）', () => {
    const g = rig({ mechs: [unit({ echo: true })] }).g
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { echo: null as never } }])
    const f = fight(g)
    expect(readyOf(f.ally(1))!.traits).toBeUndefined()
    expect(() => activate(g, f, f.ally(1), [])).not.toThrow()
    expect(f.ally(1).hull).toBeDefined()
    expect(peekAi(f.ally(1)).takeover).toBeUndefined()
  })

  it('骨架自己的招牌也算（echo_takeover 寫在骨架 traits）：己方照樣接手；只一回合', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_echo_1' })] }).g
    const f = fight(g)
    const a1 = f.ally(1)
    activate(g, f, a1, [1])
    const run = nextTurnOf(f, a1)
    expect(a1.control).toBe('ai')
    expect(aiBeats(run)).toHaveLength(1)
    f.battle.turn = f.battle.order.indexOf('a1')
    advance(run)
    expect(nextTurnOf(f, a1).beats.filter((b) => b.data?.auto === true)).toHaveLength(0)
  })

  it('機甲已經解除了（沒有機體）就不接手；接手用不掉也不會留到之後', () => {
    const g = rig({ mechs: [unit({ echo: true })] }).g
    const f = fight(g)
    const a1 = f.ally(1)
    activate(g, f, a1, [1])
    f.run().dropHull(a1, 'manual')
    const run = nextTurnOf(f, a1)
    expect(a1.control).toBe('player')
    expect(aiBeats(run)).toHaveLength(0)
    expect(peekAi(a1).takeover_used).toBeUndefined()
  })

  it('敵方的回收者照舊：本來就是 AI，不答 auto、沒有接手那一句話、takeover_used 不記；啟動那一句改成兩邊都對的說法', () => {
    const g = rig({ mechs: [unit()] }).g
    const f = fight(g)
    const foe = f.battle.units.f1!
    foe.ext.mech_ready = { frame: 'mf_echo_1', grade: 1, sync: 3, source: 'enemy', weapons: ['mw_gun', 'mw_blade'] }
    const run = activate(g, f, foe, [1])
    expect(peekAi(foe).takeover).toBe(f.battle.round)
    expect(run.beats.some((b) => b.text.includes('殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。'))).toBe(true)
    const next = nextTurnOf(f, foe)
    expect(foe.control).toBe('ai')
    expect(foe.autopilot).toBeUndefined()
    expect(aiBeats(next)).toHaveLength(0)
    expect(peekAi(foe).takeover_used).toBeUndefined()
  })

  it('核心的 AI 在接手的那一回合會換檔、充能主砲（ai.ts 放寬看 u.autopilot）；玩家開自動戰鬥時（v0.1.9 H2）同一套，沒啟動的不替他啟動', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_gunner_1', echo: true, mounts: { weapons: ['mw_cannon', 'mw_blade'], plates: [null, null], aux: [null] } })] }).g
    const f = fight(g)
    const a1 = f.ally(1)
    activate(g, f, a1, [1])
    const run = nextTurnOf(f, a1)
    expect(a1.autopilot).toBeDefined()
    // 一般 AI 自己會先動：直接問 ai.step 的處理（mech 的 AI）
    let charged = false
    for (let i = 0; i < 6 && !run.over; i++) {
      if (!aiStep(run, a1)) break
      if ((a1.ext.mech as Rec | undefined)?.charge) charged = true
    }
    expect(charged).toBe(true)
    expect(a1.hull).toBeDefined()
    // 沒有接手的回合：玩家的人只有自動戰鬥（battleAuto 的 anyone）會走到 ai.step，這時照樣由機甲的 AI 換檔、用主砲（不變式 5128）
    f.battle.turn = f.battle.order.indexOf('a1')
    advance(run)
    expect(a1.control).toBe('player')
    expect(f.run().k.battle.emit('ai.step', { run: f.run(), unit: a1 })).toBe(true)
    // 啟動永遠是玩家按的：機甲還沒啟動時不替他啟動
    const g2 = rig({ mechs: [unit({ frame: 'mf_gunner_1', mounts: { weapons: ['mw_cannon', 'mw_blade'], plates: [null, null], aux: [null] } })] }).g
    const f2 = fight(g2)
    f2.battle.round = 3
    expect(f2.run().k.battle.emit('ai.step', { run: f2.run(), unit: f2.ally(1) })).toBe(false)
    expect(f2.ally(1).hull).toBeUndefined()
  })
})

// ===================================================================================================================
describe('臨檢沒收機甲（W107，暫定：扣押）', () => {
  const setup = (o: Partial<ScanSetup> = {}): ScanSetup => ({ point: 'gate_a', name: '企業大門', strength: 2, faction: 'f_alpha', ...o })
  const scan = (g: G, s: ScanSetup = setup()) => g.launch('scan', s, { by: 'caller', ref: 'gate1', ext: { n: 1 } })
  const proceed = (g: G) => g.commit(chooseOption(g.k, g.state, 'proceed'))

  it('背著掛武器的那一具被掃到、照常過：where seized、記勢力與日子、核心拆掉、背包沒有少東西', () => {
    const inv: ItemStack[] = [{ id: 'it_bread', qty: 2 }]
    const { g, log } = rig({ mechs: [unit()], inventory: inv, day: 5 })
    scan(g)
    proceed(g)
    const m = mechOf(g.state, 'm1')!
    expect(m.where).toBe('seized')
    expect(m.seized).toEqual({ faction: 'f_alpha', day: 5 })
    expect(m.core).toBeUndefined()
    expect(unitProblems(m)).toEqual([])
    expect(g.state.inventory).toEqual(inv)
    expect(log[0]!.result).toMatchObject({ passed: false, how: 'confiscated' })
    expect(pilotMech(g.state, 'pc')).toBeUndefined()
  })

  it('沒有勢力的掃描點：seized 沒有 faction 這一格；畫面寫「被扣押」', () => {
    const { g } = rig({ mechs: [unit()] })
    scan(g, setup({ faction: undefined }))
    proceed(g)
    const m = mechOf(g.state, 'm1')!
    expect(m.where).toBe('seized')
    expect(m.seized).toEqual({ day: 3 })
    expect(garageView(g.k, g.state, 'm1')!.seized!.text).toBe('被扣押')
  })

  it('拆光武器的許可類：沒有執照也被沒收；有執照放行（機甲還背著）', () => {
    const empty = { weapons: [null, null], plates: [null, null], aux: [null] }
    const none = rig({ mechs: [unit({ mounts: empty })] })
    scan(none.g)
    proceed(none.g)
    expect(mechOf(none.g.state, 'm1')!.where).toBe('seized')
    const licensed = rig({ mechs: [unit({ mounts: empty })], inventory: [{ id: 'it_licence', qty: 1 }] })
    scan(licensed.g)
    proceed(licensed.g)
    expect(mechOf(licensed.g.state, 'm1')!.where).toBe('carried')
    expect(mechOf(licensed.g.state, 'm1')!.core).toBe('core_1')
    expect(licensed.log[0]!.result).toMatchObject({ passed: true })
  })

  it('放在車庫、載具上、整備坑的掃不到（直接放行）；別人的機甲不算我身上的', () => {
    for (const where of ['garage', 'vehicle', 'yard'] as const) {
      const { g, log } = rig({ mechs: [unit({ where })] })
      scan(g)
      expect(mechOf(g.state, 'm1')!.where, where).toBe(where)
      expect(log[0]!.result, where).toMatchObject({ passed: true, how: 'clear' })
    }
    const other = rig({ mechs: [unit({ pilot: 'joe' })], actors: [JOE] })
    scan(other.g)
    expect(mechOf(other.g.state, 'm1')!.where).toBe('carried')
  })

  it('兩具之中背著的那一具被扣押，其他的不動', () => {
    const { g } = rig({ mechs: [unit({ id: 'm1', where: 'garage' }), unit({ id: 'm2', core: 'core_2', pilot: 'joe' })], actors: [JOE] })
    scan(g)
    // 主角沒有背著的：直接放行（喬的不算）
    expect(mechsOf(g.state).map((m) => [m.id, m.where])).toEqual([['m1', 'garage'], ['m2', 'carried']])
  })

  it('扣押之後：整備費不收、帶不進戰鬥、不佔名額、不能修、不能領走放上車放車庫；畫面寫「被<勢力名>扣押」', () => {
    const g = rig({ mechs: [seizedUnit({ upkeep_owed: 1 })] }).g
    expect(upkeepLines(g.k, g.state, 3)).toEqual([])
    expect(readyFor(g.k, g.state, 'pc')).toBeNull()
    const f = fight(g)
    expect(readyOf(f.ally(1))).toBeNull()
    expect(f.ally(1).hull).toBeUndefined()
    const why = '這具機甲被阿爾法扣押，拿不到。'
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toBe(why)
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'garage' })).toBe(why)
    expect(garageBlock(g.k, g.state, { id: 'm1', to: 'carried' })).toBe(why)
    expect(takeBlock(g.k, g.state, 'm1')).toBe(why)
    expect(stowBlock(g.k, g.state, 'm1')).toBe(why)
    expect(unstowBlock(g.k, g.state, 'm1')).toBe(why)
    const v = garageView(g.k, g.state, 'm1')!
    expect(v.where).toBe('seized')
    expect(v.seized).toEqual({ faction: 'f_alpha', day: 2, text: '被阿爾法扣押' })
    expect(ownView(g.k, g.state)[0]!.checks.find((c) => c.key === 'carried')!.reason).toBe('機甲被扣押了，拿不到。')
    expect(seizedText(g.k, { seized: { faction: 'f_beta', day: 1 } })).toBe('被貝塔扣押')
    expect(seizedText(g.k, { seized: { faction: 'f_unknown', day: 1 } })).toBe('被f_unknown扣押')
    // 沒被扣押的同樣情形照收費
    const normal = rig({ mechs: [unit({ upkeep_owed: 1 })] }).g
    expect(upkeepLines(normal.k, normal.state, 3)).toHaveLength(1)
  })

  it('扣押之後機師算沒有接著核心的機甲：routeOffers 把他列為可以選的人，mech_grant 可以給他新的一具', () => {
    const owner = rig({ mechs: [unit()] }).g
    expect(routeOffers(owner.k, owner.state).pilots).toEqual([])
    const grant = (g: G) => g.k.effects.resolve([{ kind: 'mech_grant', frame: 'mf_std_1', pilot: 'pc' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(grant(owner).changes.filter((c) => c.op === 'mech.put')).toEqual([])
    expect(grant(owner).lines.join()).toMatch(/已經有一具機甲/)
    const g = rig({ mechs: [seizedUnit()] }).g
    expect(routeOffers(g.k, g.state).pilots.map((p) => p.id)).toEqual(['pc'])
    const r = grant(g)
    expect(r.errors).toEqual([])
    put(g, r.changes)
    expect(mechsOf(g.state).map((m) => [m.id, m.where])).toEqual([['m1', 'seized'], ['m2', 'yard']])
    expect(pilotMech(g.state, 'pc')!.id).toBe('m2')
    // 被扣押的那一具還在，不被新的取代
    expect(mechOf(g.state, 'm1')!.seized).toEqual({ faction: 'f_alpha', day: 2 })
  })

  it('格式：seized 要是 { faction?, day }；where 是 seized 要記 seized 而且不接核心；mech_grant 不能直接寫 where: seized', () => {
    expect(unitProblems(seizedUnit())).toEqual([])
    expect(unitProblems(seizedUnit({ seized: { day: 4 } }))).toEqual([])
    expect(unitProblems(unit({ where: 'seized', core: undefined }))).toEqual(['where 是 seized 的機甲要記 seized（哪個勢力、哪一天）'])
    expect(unitProblems(unit({ where: 'seized', seized: { day: 1 } }))).toEqual(['被扣押的機甲不接著核心（核心已經拆回機師身上，core 要拿掉）'])
    for (const bad of [{ day: -1 }, { day: 1.5 }, { faction: '', day: 1 }, { day: 1, extra: 1 }, 'x', null]) {
      expect(unitProblems(unit({ seized: bad as never })).join(), JSON.stringify(bad)).toMatch(/seized 要是/)
    }
    const g = rig({ mechs: [unit()] }).g
    expect(() => put(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'seized' } }])).toThrow()
    expect(g.k.effects.resolve([{ kind: 'mech_grant', frame: 'mf_std_1', pilot: 'joe', where: 'seized' }], effectCtx(g.k, g.state, { source: 'builtin' })).errors.join()).toMatch(/where 只能是/)
  })
})

// ===================================================================================================================
describe('scan.carried 的 seize 接縫（security）：沒寫時照舊扣物品', () => {
  const gate = (): ScanSetup => ({ point: 'gate_a', name: '企業大門', strength: 2, faction: 'f_alpha' })
  const answering = (answer: Rec[], seen?: Rec[]): Feature => ({
    id: 'carry_stub',
    install: (k) => k.hooks.on('scan.carried', 'carry_stub', (p) => { seen?.push({ faction: p.faction, actor: p.actor, strength: p.strength }); return answer as never }),
  })
  const run = (answer: Rec[], seen?: Rec[]) => {
    const w = rig({ features: [answering(answer, seen)], inventory: [{ id: 'it_gun', qty: 1 }, { id: 'it_bread', qty: 3 }] })
    w.g.launch('scan', gate(), { by: 'caller', ref: 'gate1', ext: { n: 1 } })
    w.g.commit(chooseOption(w.g.k, w.g.state, 'proceed'))
    return w
  }
  const gun = (more: Rec = {}) => ({ item: 'it_gun', name: '改裝手槍', legal: 'banned', ...more })

  it('沒有 seize（gear 的武器）：扣一件物品；掃描的勢力跟著問題帶給回答的人', () => {
    const seen: Rec[] = []
    const { g } = run([gun()], seen)
    expect(g.state.inventory.find((s) => s.id === 'it_gun')?.qty ?? 0).toBe(0)
    expect(g.state.inventory.find((s) => s.id === 'it_bread')!.qty).toBe(3)
    expect(seen[0]).toMatchObject({ faction: 'f_alpha', actor: 'pc', strength: 2 })
  })

  it('有 seize：用它代替預設那一筆（物品不扣）；可以有好幾筆', () => {
    const { g } = run([gun({ seize: [{ op: 'item', id: 'it_bread', qty: -1 }, { op: 'item', id: 'it_bread', qty: -1 }] })])
    expect(g.state.inventory.find((s) => s.id === 'it_gun')!.qty).toBe(1)
    expect(g.state.inventory.find((s) => s.id === 'it_bread')!.qty).toBe(1)
  })

  it('seize 不是陣列、空的、或有一筆不是物件或沒有 op：當沒寫（照舊扣物品）', () => {
    for (const bad of ['x', 3, {}, [], [1], [null], [{}], [{ op: '' }], [{ op: 'item', id: 'it_bread', qty: -1 }, 'x'], [{ id: 'it_bread' }]]) {
      const { g } = run([gun({ seize: bad })])
      expect(g.state.inventory.find((s) => s.id === 'it_gun')?.qty ?? 0, JSON.stringify(bad)).toBe(0)
      expect(g.state.inventory.find((s) => s.id === 'it_bread')!.qty, JSON.stringify(bad)).toBe(3)
    }
  })

  it('同一次掃描一件有 seize、一件沒有：各走各的', () => {
    const { g } = run([gun(), { item: 'mech_x', name: '怪機甲', legal: 'banned', seize: [{ op: 'item', id: 'it_bread', qty: -1 }] }])
    expect(g.state.inventory.find((s) => s.id === 'it_gun')?.qty ?? 0).toBe(0)
    expect(g.state.inventory.find((s) => s.id === 'it_bread')!.qty).toBe(2)
  })
})
