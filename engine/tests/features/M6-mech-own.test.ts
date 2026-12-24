// M6-mech-own：己方的機甲（dev/work/M6-mech-own.md；COMBAT_SYSTEM 9.4 節；ITEMS 14.1、14.6 節；DATA 7.6 節；CRAFTING 15.1 節；dev/adr/0021 第三節、W6、W15、W16、W83）。
// 內容用測試自帶的最小假資料（骨架、機甲武器、攜帶格的設計圖、設施種類）；機師是存檔裡的角色（主角、喬、真白：路數 ext.paths），機甲在 state.ext.mech。
// 條件 ability、at_facility、has_vehicle 用測試裡的替身（abilities、world、載具的功能不在這張）；gear、summons、security 用真的。

import { describe, expect, it } from 'vitest'
import type { Actor, BattleInput, BattleRun, BattleUnit, Change, ContentPack, Feature, GameState, ItemStack } from '../../src'
import { BattleBlocked, BattleRun as Run, ChangeError, clone, effectCtx, performAction, setupBattle, toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { gearFeature, equipBlock, equip, gearOf } from '../../src/features/gear'
import { slotsTaken } from '../../src/features/gear/numbers'
import {
  DEFAULT_MECH_RULES, STOW_ACTION, TAKE_ACTION, UNSTOW_ACTION, grantChanges, hasFormation, mechOf, mechRules, mechsOf, mechFeature, mountedWeapons, ownView, pilotMech, pilotSync, readMech, readyFor,
  stateFor, stowBlock, stowDraft, takeBlock, takeDraft, unitProblems, unstowBlock, unstowDraft, upkeepCut,
} from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { readyOf } from '../../src/features/mech'
import { ruleProblems } from '../../src/features/mech/model'
import { summonsFeature } from '../../src/features/summons'
import { securityFeature } from '../../src/features/security'
import { TEST_COMBAT, enemyUnit, makeActor, makeGame, playOut } from '../../src/testkit'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
const frame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], ...o })
const STD = frame('mf_std_1', '標準機', 1)
const MUSTANG = frame('mf_mustang_3', '野馬', 3, { durability: 50 })
const FOURTH = frame('mf_iv', '四級機', 4, { durability: 62 })
const ASSEMBLE = frame('mf_assemble_1', '拼裝機', 1, { traits: ['unstable'] })
const PACK: ContentPack = { id: 'mech_own_test', content: { mech_weapon: [GUN, BLADE], mech_frame: [STD, MUSTANG, FOURTH, ASSEMBLE] } as unknown as ContentPack['content'] }

// 攜帶格的設計圖（gear 用）：一把主武器的步槍、一把副武器的手槍
const GEAR_PACK: ContentPack = {
  id: 'mech_own_gear',
  content: {
    skill: ['firearms', 'sync', 'piloting'].map((id) => ({ id, name: id, attr: 'reflex', desc: `${id}。` })),
    weapon_class: [
      { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: ['concealable'], attr: 'reflex', skill: 'firearms' },
      { id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' },
    ],
    blueprint: [
      { id: 'bp_pistol', kind: 'weapon', name: '手槍', desc: '手槍。', brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, class: 'pistol', carry: 'side', require: [{ type: 'barrel' }], optional: [] },
      { id: 'bp_rifle', kind: 'weapon', name: '步槍', desc: '步槍。', brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 3, weight: 1, class: 'rifle', carry: 'main', require: [{ type: 'barrel' }], optional: [] },
    ],
    part: [{ id: 'pt_barrel_1', name: '槍管', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: { damage: 1 } }],
  } as unknown as ContentPack['content'],
}
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { barrel: 'pt_barrel_1' } } })

// 替身：條件 ability（學會的技能 id 記在 state.ext.test_learned）、at_facility（站的設施種類記在 state.ext.test_here）、has_vehicle（state.ext.test_vehicle）；設施種類的內容種類
const STUBS = (o: { ability?: boolean; facility?: boolean; vehicle?: boolean } = {}): Feature => ({
  id: 'mech_own_stubs',
  install(k) {
    if (o.ability) k.conditions.register({ kind: 'ability', owner: 'mech_own_stubs', validate: () => [], test: (c, { state }) => Array.isArray(state.ext.test_learned) && (state.ext.test_learned as string[]).includes(String(c.id)) })
    if (o.facility) {
      k.content.defineKind({ kind: 'facility_type', owner: 'mech_own_stubs', validate: () => [] })
      k.conditions.register({ kind: 'at_facility', owner: 'mech_own_stubs', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
    }
    if (o.vehicle) k.conditions.register({ kind: 'has_vehicle', owner: 'mech_own_stubs', validate: () => [], test: (_c, { state }) => state.ext.test_vehicle === true })
  },
})
const FACILITIES: ContentPack = { id: 'mech_own_fac', content: { facility_type: [{ id: 'fac_yard', name: '整備坑', mech_service: 'yard' }, { id: 'fac_bar', name: '酒吧' }] } as unknown as ContentPack['content'] }

const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_std_1', grade: 1, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null], aux: [null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
const storeOf = (...units: MechUnit[]) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), seq: units.length })
/** 夥伴：機師路數（ext.paths）的階。slot 是主職 main 或副職 sub。 */
const companion = (id: string, name: string, paths: Array<{ path: string; slot: string; tier: number }>): Actor =>
  makeActor({ id, name, role: 'companion', skills: { piloting: 3 }, ext: { paths } })
const JOE = companion('joe', '喬', [{ path: 'pilot', slot: 'sub', tier: 3 }])
const MASHIRO = companion('mashiro', '真白', [{ path: 'pilot', slot: 'main', tier: 5 }])
const THIRD = companion('third', '路人', [{ path: 'pilot', slot: 'main', tier: 3 }])

interface Rig { mechs?: MechUnit[]; actors?: Actor[]; features?: Feature[]; content?: ContentPack[]; ext?: Rec; inventory?: ItemStack[]; pc?: Rec; time?: GameState['time'] }
function rig(o: Rig = {}) {
  const t = makeGame({
    features: [TEST_COMBAT, mechFeature, ...(o.features ?? [])], content: [PACK, ...(o.content ?? [])],
    pc: { skills: { piloting: 3, sync: 3, firearms: 2 }, ...(o.pc ?? {}) } as never, actors: o.actors ?? [],
    patch: { ext: { ...(o.mechs ? { mech: storeOf(...o.mechs) } : {}), ...(o.ext ?? {}) }, ...(o.inventory ? { inventory: clone(o.inventory) } : {}), ...(o.time ? { time: o.time } : {}) },
  })
  return t.game
}
type G = ReturnType<typeof rig>

/** 開一場不經過提交的戰鬥：我方是這幾位角色（from: actor），對一個精英。回傳那一份工作副本與 run。 */
function fight(g: G, ids: string[] = ['pc'], more: Rec = {}) {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: ids.map((id) => ({ from: 'actor', id })), foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true }, ...more }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  return {
    battle,
    run: (): BattleRun => new Run(g.k, g.state, battle),
    ally: (i: number): BattleUnit => battle.units[`a${i}`]!,
  }
}
type F = ReturnType<typeof fight>

const def = (g: G, id: string) => g.k.battle.getAction(id)!
const blocksOf = (g: G, f: F, u: BattleUnit, id = 'mech.activate'): string[] => def(g, id).blocks?.(f.run(), u) ?? []
const act = (g: G, f: F, u: BattleUnit, id: string, input: Partial<BattleInput> = {}): void => { u.ap.now = Math.max(u.ap.now, 6); performAction(f.run(), u, def(g, id), input.target ?? null, { action: id, ...input }) }
const activate = (g: G, f: F, u: BattleUnit): void => act(g, f, u, 'mech.activate')
/** 把一串變更當成一份報告提交。 */
const put = (g: G, changes: Change[]) => g.commit({ kind: 'action', action: 'mech.test', location: clone(g.state.location), actor: 'pc', party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const grantOf = (g: G, e: Rec, source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve([{ kind: 'mech_grant', ...e }], effectCtx(g.k, g.state, { source }))

// ===================================================================================================================
describe('mech_grant：寫一具機甲進存檔', () => {
  it('欄位逐項對：核心、大修過、耐久滿、狀態完好、武器照骨架的 stock、落腳整備坑、since 是現在', () => {
    const g = rig()
    const r = grantOf(g, { frame: 'mf_mustang_3', pilot: 'pc' })
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([{
      op: 'mech.put', seq: 1,
      unit: {
        id: 'm1', frame: 'mf_mustang_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'yard', overhauled: true, durability_now: 50, state: 'intact',
        mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null], aux: [null] }, broken: [], upkeep_owed: 0, since: toMinutes(g.state.time),
      },
    }])
    expect(r.lines).toEqual(['你得到一具機甲：野馬'])
    put(g, r.changes)
    expect(mechOf(g.state, 'm1')).toMatchObject({ pilot: 'pc', where: 'yard' })
    expect(pilotMech(g.state, 'pc')?.id).toBe('m1')
    expect(readMech(g.state).seq).toBe(1)
    expect(g.state.ext.mech).toBeDefined()
  })

  it('可以指定級、落腳處、武器、獨特、沒大修；武器放不下、骨架不存在、欄位寫錯整批驗證不過', () => {
    const g = rig({ actors: [JOE] })
    const r = grantOf(g, { frame: 'mf_std_1', grade: 2, pilot: 'joe', where: 'carried', unique: true, overhauled: false, weapons: ['mw_blade'] })
    expect(r.errors).toEqual([])
    const u = (r.changes[0] as unknown as { unit: MechUnit }).unit
    expect(u).toMatchObject({ grade: 2, where: 'carried', unique: true, overhauled: false, pilot: 'joe', mounts: { weapons: ['mw_blade', null] } })
    expect(grantOf(g, { frame: 'mf_std_1', pilot: 'pc', weapons: ['mw_gun', 'mw_blade', 'mw_gun'] }).errors.join()).toMatch(/只有 2 個武器掛點/)
    expect(grantOf(g, { frame: 'mf_std_1', pilot: 'pc', weapons: ['mw_nothing'] }).errors.join()).toMatch(/mw_nothing/)
    expect(grantOf(g, { frame: 'mf_nothing', pilot: 'pc' }).errors.join()).toMatch(/mf_nothing/)
    expect(grantOf(g, { frame: 'mf_std_1', pilot: 'pc', where: 'moon' }).errors.join()).toMatch(/where/)
    expect(grantOf(g, { frame: 'mf_std_1', pilot: 'pc', color: 'red' }).errors.join()).toMatch(/color：沒有這個欄位/)
    expect(grantOf(g, { pilot: 'pc' }).errors.join()).toMatch(/frame/)
  })

  it('同一位機師第二次：不放第二具，骨架折成錢、掛著的武器進背包（fix-v015 Q1）；機師不在角色裡是落空', () => {
    const g = rig({ mechs: [unit()] })
    const r = grantOf(g, { frame: 'mf_std_1', pilot: 'pc' })
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([{ op: 'item', id: 'mw_gun', qty: 1 }, { op: 'item', id: 'mw_blade', qty: 1 }])
    expect(r.lines).toEqual(['你已經有一具機甲了：標準機掛著的雙聯機槍、刃臂收進背包。'])
    const ghost = grantOf(g, { frame: 'mf_std_1', pilot: 'ghost' })
    expect(ghost.changes).toEqual([])
    expect(ghost.lines[0]).toMatch(/查不到這個人/)
    // 沒有核心的骨架不算「接著核心的」：機師可以另外取得
    const bare = rig({ mechs: [unit({ core: undefined as never })] })
    delete ((bare.state.ext.mech as { units: Record<string, Rec> }).units.m1 as Rec).core
    expect(grantOf(bare, { frame: 'mf_std_1', pilot: 'pc' }).changes).toHaveLength(1)
  })

  it('B022：AI 與玩家要的來源整批驗證不過（只有內建的來源收）', () => {
    const g = rig()
    expect(grantOf(g, { frame: 'mf_std_1', pilot: 'pc' }, 'ai').errors.join()).toMatch(/不是 AI 與玩家要的結果可以用的效果/)
    expect(g.k.effects.aiKinds()).not.toContain('mech_grant')
    expect(g.k.effects.aiKinds()).not.toContain('mech_strip')
    expect(g.k.effects.has('mech_grant')).toBe(true)
  })

  it('連續取得兩次（同一批裡第二位機師）：第二筆看得到第一筆放進去的存檔', () => {
    const g = rig({ actors: [JOE] })
    const r = g.k.effects.resolve([{ kind: 'mech_grant', frame: 'mf_std_1', pilot: 'pc' }, { kind: 'mech_grant', frame: 'mf_std_1', pilot: 'joe' }, { kind: 'mech_grant', frame: 'mf_std_1', pilot: 'pc' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.changes.filter((c) => c.op === 'mech.put')).toHaveLength(2)
    expect(r.lines[2]).toMatch(/^你已經有一具機甲了：/)
    put(g, r.changes)
    expect(mechsOf(g.state).map((m) => [m.id, m.pilot])).toEqual([['m1', 'pc'], ['m2', 'joe']])
  })
})

// ===================================================================================================================
describe('存檔與變更：格式、壞掉的資料、mech.patch', () => {
  it('unitProblems 與 mech.put／mech.patch 的驗證；null 拿掉可有可無的欄位', () => {
    const g = rig({ mechs: [unit()] })
    expect(unitProblems(unit())).toEqual([])
    expect(unitProblems({ ...unit(), where: 'moon' }).join()).toMatch(/where/)
    expect(unitProblems({ ...unit(), durability_now: -1 }).join()).toMatch(/durability_now/)
    expect(unitProblems({ ...unit(), state: 'broken' }).join()).toMatch(/state/)
    expect(() => put(g, [{ op: 'mech.patch', id: 'm9', patch: { where: 'yard' } }])).toThrow(ChangeError)
    expect(() => put(g, [{ op: 'mech.patch', id: 'm1', patch: { since: 5 } }])).toThrow(/不能改/)
    expect(() => put(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'moon' } }])).toThrow(/where/)
    expect(() => put(g, [{ op: 'mech.put', unit: unit({ id: 'm2', pilot: 'ghost' }) }])).toThrow(/ghost/)
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { unique: true, echo: true } }])
    expect(mechOf(g.state, 'm1')).toMatchObject({ unique: true, echo: true })
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { unique: null as never, core: null as never } }])
    expect(mechOf(g.state, 'm1')).not.toHaveProperty('unique')
    expect(mechOf(g.state, 'm1')).not.toHaveProperty('core')
    expect(pilotMech(g.state, 'pc')).toBeUndefined()
  })

  it('存檔壞掉不丟錯：不是物件當空的、壞的一具略過、offers 原樣保留', () => {
    expect(readMech({ ext: { mech: 'oops' } })).toEqual({ units: {}, seq: 0 })
    expect(readMech({ ext: { mech: { units: { m1: { id: 'm1' }, m2: unit({ id: 'm2' }), m3: unit({ id: 'other' }) }, seq: 'x', offers: { a: 1 } } } })).toEqual({ units: { m2: unit({ id: 'm2' }) }, seq: 0, offers: { a: 1 } })
    expect(mechsOf({ ext: {} })).toEqual([])
  })

  it('耐久到狀態（W83）與欠整備費的削減', () => {
    expect([stateFor(33, 33), stateFor(32, 33), stateFor(17, 33), stateFor(16, 33), stateFor(1, 33), stateFor(0, 33)]).toEqual(['intact', 'damaged', 'damaged', 'heavy', 'heavy', 'wrecked'])
    expect([0, 1, 2, 3, 4, 9].map(upkeepCut)).toEqual([0, -5, -10, -15, -15, -15])
    expect(Object.is(upkeepCut(0), 0)).toBe(true)
  })
})

// ===================================================================================================================
describe('帶進戰鬥：背著與放在車上的帶進去，整備坑、車庫、損毀、沒大修的不帶', () => {
  it('背著的那一具：mech_ready 逐項對、有啟動鈕、啟動成功（武器換成機甲的）', () => {
    const g = rig({ mechs: [unit()] })
    const f = fight(g)
    const a1 = f.ally(1)
    expect(readyOf(a1)).toEqual({ frame: 'mf_std_1', grade: 1, sync: 3, weapons: ['mw_gun', 'mw_blade'], durability_now: 33, max_cut: 0, source: 'own', ref: 'm1' })
    expect(def(g, 'mech.activate').has!(f.run(), a1)).toBe(true)
    expect(blocksOf(g, f, a1)).toEqual([])
    activate(g, f, a1)
    expect(a1.hull).toMatchObject({ name: '標準機', hp: { now: 33, max: 33 }, links: 2 })
    expect(a1.weapons.map((w) => w.name)).toEqual(['雙聯機槍', '刃臂'])
  })

  it('壞掉的武器不掛上去；啟動從存檔剩的耐久開始', () => {
    const g = rig({ mechs: [unit({ broken: ['mw_gun'], durability_now: 20, state: 'damaged' })] })
    const f = fight(g)
    expect(readyOf(f.ally(1))!.weapons).toEqual(['mw_blade'])
    activate(g, f, f.ally(1))
    expect(f.ally(1).hull!.hp.now).toBe(20)
    expect(f.ally(1).weapons.map((w) => w.id)).toEqual(['mw_blade'])
    expect(mountedWeapons(unit({ broken: ['mw_gun'], mounts: { weapons: ['mw_gun', 'mw_gun'], plates: [], aux: [] } }))).toEqual(['mw_gun'])
    // 兩個掛點都空著：啟動時只有拳頭
    const bare = rig({ mechs: [unit({ mounts: { weapons: [null, null], plates: [null, null], aux: [null] } })] })
    const fb = fight(bare)
    expect(readyOf(fb.ally(1))!.weapons).toEqual([])
    activate(bare, fb, fb.ally(1))
    expect(fb.ally(1).weapons.map((w) => w.id)).toEqual(['fist'])
  })

  it('整備坑、車庫、損毀、沒大修、沒有核心的：不帶進戰鬥（沒有啟動鈕）；放在別人身上的也不帶', () => {
    for (const o of [{ where: 'yard' }, { where: 'garage' }, { state: 'wrecked', durability_now: 0 }, { overhauled: false }, { pilot: 'joe' }] as Array<Partial<MechUnit>>) {
      const g = rig({ mechs: [unit(o)], actors: [JOE] })
      const f = fight(g)
      expect(f.ally(1).ext.mech_ready, JSON.stringify(o)).toBeUndefined()
      expect(def(g, 'mech.activate').has!(f.run(), f.ally(1))).toBe(false)
    }
    const bare = rig({ mechs: [unit()] })
    delete ((bare.state.ext.mech as { units: Record<string, Rec> }).units.m1 as Rec).core
    expect(fight(bare).ally(1).ext.mech_ready).toBeUndefined()
  })

  it('放在車上的：沒叫車時灰掉、原因對；叫了車（這一場 uses vehicle.call）之後可以', () => {
    const g = rig({ mechs: [unit({ where: 'vehicle' })] })
    const f = fight(g)
    const a1 = f.ally(1)
    expect(a1.ext.mech_ready).toBeDefined()
    expect(blocksOf(g, f, a1)).toEqual(['機甲在車上，要先叫車。'])
    expect(() => act(g, f, a1, 'mech.activate')).toThrow(BattleBlocked)
    a1.uses['vehicle.call'] = 1 // summons 叫車的記號（features/summons：vehicle.call 的 u.uses）
    expect(blocksOf(g, f, a1)).toEqual([])
    activate(g, f, a1)
    expect(a1.hull).toBeDefined()
  })

  it('欠整備費：兩週上限 −10（max_cut）、機體上限 23；欠到第五週最多 −15；存檔裡的耐久超過上限的夾下來', () => {
    const g = rig({ mechs: [unit({ upkeep_owed: 2 })] })
    const f = fight(g)
    expect(readyOf(f.ally(1))!.max_cut).toBe(-10)
    activate(g, f, f.ally(1))
    expect(f.ally(1).hull!.hp).toEqual({ now: 23, max: 23 })
    const g5 = rig({ mechs: [unit({ upkeep_owed: 5 })] })
    const f5 = fight(g5)
    expect(readyOf(f5.ally(1))!.max_cut).toBe(-15)
    activate(g5, f5, f5.ally(1))
    expect(f5.ally(1).hull!.hp.max).toBe(18)
  })

  it('已經有 mech_ready 的單位（敵方寫的）不被覆蓋；敵方與沒有角色的單位不問存檔', () => {
    const g = rig({ mechs: [unit()] })
    const f = fight(g, ['pc'], { foes: [raw(enemyUnit('elite', 1, { ext: { mech_ready: { frame: 'mf_std_1', grade: 1, sync: 2, source: 'enemy' } } }))] })
    expect(readyOf(f.battle.units.f1!)).toMatchObject({ source: 'enemy', sync: 2 })
    expect(readyOf(f.ally(1))).toMatchObject({ source: 'own' })
  })
})

// ===================================================================================================================
describe('啟動的另外兩項：編隊、同步（W6、W15）', () => {
  it('主角沒學編隊灰掉、學了可以；沒有人註冊技能的條件就當作有', () => {
    const noReg = rig({ mechs: [unit()] })
    expect(blocksOf(noReg, fight(noReg), fight(noReg).ally(1))).toEqual([])
    const g = rig({ mechs: [unit()], features: [STUBS({ ability: true })], ext: { test_learned: [] } })
    const f = fight(g)
    expect(blocksOf(g, f, f.ally(1))).toEqual(['還沒學會「編隊」，不能啟動機甲。'])
    expect(() => act(g, f, f.ally(1), 'mech.activate')).toThrow(/編隊/)
    ;(g.state.ext.test_learned as string[]).push('sk_pilot_formation')
    expect(blocksOf(g, f, f.ally(1))).toEqual([])
    expect(hasFormation(g.k, g.state, 'pc')).toBe(true)
  })

  it('夥伴（副職機師 3 階）同步 3：III 級開得動、IV 級灰掉；不看他的技能，有機師路數就有編隊', () => {
    const g = rig({ mechs: [unit({ id: 'm1', pilot: 'pc' }), unit({ id: 'm2', core: 'core_2', pilot: 'joe', frame: 'mf_mustang_3', grade: 3, durability_now: 50 })], actors: [JOE], features: [STUBS({ ability: true })], ext: { test_learned: [] } })
    const f = fight(g, ['pc', 'joe'])
    const joe = f.ally(2)
    expect(readyOf(joe)).toMatchObject({ frame: 'mf_mustang_3', grade: 3, sync: 3, source: 'own', ref: 'm2' })
    expect(blocksOf(g, f, joe)).toEqual([])
    activate(g, f, joe)
    expect(joe.hull?.name).toBe('野馬')
    // IV 級
    const g4 = rig({ mechs: [unit({ pilot: 'joe', frame: 'mf_iv', grade: 4, durability_now: 62 })], actors: [JOE] })
    const f4 = fight(g4, ['pc', 'joe'])
    expect(blocksOf(g4, f4, f4.ally(2))).toEqual(['同步不夠：要 4，你是 3。'])
    expect(() => act(g4, f4, f4.ally(2), 'mech.activate')).toThrow(/同步不夠/)
  })

  it('夥伴的同步照機師路數的階，主或副取高；沒有機師路數的人同步 0、編隊也沒有', () => {
    const both = companion('both', '雙修', [{ path: 'pilot', slot: 'sub', tier: 2 }, { path: 'pilot', slot: 'main', tier: 4 }, { path: 'gunner', slot: 'sub', tier: 5 }])
    const none = companion('none', '外人', [{ path: 'gunner', slot: 'main', tier: 5 }])
    const g = rig({ actors: [JOE, MASHIRO, both, none] })
    expect([JOE, MASHIRO, both, none].map((a) => pilotSync(g.k, g.state, a.id))).toEqual([3, 5, 4, 0])
    expect(pilotSync(g.k, g.state, 'pc')).toBe(3) // 主角看基本功
    expect([JOE, MASHIRO, both, none].map((a) => hasFormation(g.k, g.state, a.id))).toEqual([true, true, true, false])
    const gn = rig({ mechs: [unit({ pilot: 'none' })], actors: [none] })
    const fn = fight(gn, ['pc', 'none'])
    expect(blocksOf(gn, fn, fn.ally(2))).toEqual(['同步不夠：要 1，你是 0。', '還沒學會「編隊」，不能啟動機甲。'])
  })

  it('機師路數與編隊的 id 可以被規則表蓋掉（mech_rule 的 pilot_path、formation、formation_name）', () => {
    const g = rig({ mechs: [unit({ pilot: 'joe' })], actors: [JOE] })
    expect(mechRules(g.k)).toMatchObject({ pilot_path: 'pilot', formation: 'sk_pilot_formation', formation_name: '編隊' })
    g.k.content.load('mech_rule', [{ id: 'default', pilot_path: 'wheelman', formation_name: '車隊' }])
    expect(pilotSync(g.k, g.state, 'joe')).toBe(0)
    expect(hasFormation(g.k, g.state, 'joe')).toBe(false)
    expect(ruleProblems({ id: 'default', pilot_path: '' }).join()).toMatch(/pilot_path/)
    expect(ruleProblems({ id: 'default', formation: 1 }).join()).toMatch(/formation/)
    expect(ruleProblems({ id: 'default', pilot_path: 'pilot', formation: 'sk_x', formation_name: '編隊' })).toEqual([])
    expect(DEFAULT_MECH_RULES.pilot_path).toBe('pilot')
  })
})

// ===================================================================================================================
describe('同時兩具、解除、不穩的沉溺、自動戰鬥不替我方啟動', () => {
  const three = () => rig({
    mechs: [unit({ id: 'm1', pilot: 'pc' }), unit({ id: 'm2', core: 'core_2', pilot: 'joe' }), unit({ id: 'm3', core: 'core_3', pilot: 'third' })],
    actors: [JOE, THIRD],
  })

  it('主角與喬各啟動一具；第三位灰掉、原因對；一具解除之後第三位可以、解除的那一具這一場不能再啟動', () => {
    const g = three()
    const f = fight(g, ['pc', 'joe', 'third'])
    const [pc, joe, third] = [f.ally(1), f.ally(2), f.ally(3)]
    activate(g, f, pc)
    activate(g, f, joe)
    expect(blocksOf(g, f, third)).toEqual(['場上已有兩具己方機甲。'])
    expect(() => act(g, f, third, 'mech.activate')).toThrow(/場上已有兩具己方機甲/)
    act(g, f, joe, 'mech.release')
    expect(joe.hull).toBeUndefined()
    expect(blocksOf(g, f, third)).toEqual([])
    expect(blocksOf(g, f, joe)).toEqual(['這一場已經啟動過了。'])
    activate(g, f, third)
    expect(third.hull).toBeDefined()
  })

  it('不穩的機甲（拼裝機）：己方每次啟動機師沉溺 +2（敵方不加）', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_assemble_1' })] })
    const f = fight(g)
    expect(f.ally(1).sink).toBe(0)
    activate(g, f, f.ally(1))
    expect(f.ally(1).sink).toBe(2)
    expect(f.ally(1).hull!.backlash).toBe(0.35) // 不穩：回灌固定 35%
  })

  it('殘響（echo）：存檔記著，帶進戰鬥時多 echo_takeover（接手的行為在 M6-mech-gaps 測）', () => {
    const g = rig({ mechs: [unit({ echo: true })] })
    const f = fight(g)
    expect(readyOf(f.ally(1))!.traits).toEqual(['echo_takeover'])
    expect(mechOf(g.state, 'm1')!.echo).toBe(true)
  })

  it('自動戰鬥（程式代打、anyone）不替我方啟動：我方沒有人穿上機甲；敵方的 AI 只管 source: enemy', () => {
    const g = rig({ mechs: [unit({ id: 'm1', pilot: 'pc' }), unit({ id: 'm2', core: 'core_2', pilot: 'joe' })], actors: [JOE] })
    g.startBattle({ mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'joe' }], foes: [raw(enemyUnit('minion', 1)), raw(enemyUnit('minion', 1))], origin: { escapable: true } } as never)
    for (const id of ['a1', 'a2']) expect(g.battle!.units[id]!.ext.mech_ready).toBeDefined()
    let seen = 0
    while (g.battle && !g.battle.result && seen++ < 300) {
      g.battleNext({ anyone: true })
      for (const id of ['a1', 'a2']) expect(g.battle!.units[id]!.hull, `第 ${seen} 步`).toBeUndefined()
    }
    expect(g.battle!.result).toBeDefined()
    for (const id of ['a1', 'a2']) expect(g.battle!.units[id]!.ext.mech).toBeUndefined()
    expect(playOut).toBeDefined()
  })
})

// ===================================================================================================================
describe('戰後寫回：耐久、狀態（四段）、壞掉的武器、損毀要大修', () => {
  /** 啟動、把機體打到剩 left 點、解除，回傳戰後要加進結束報告的東西。 */
  function after(g: G, left: number | 'break', ids = ['pc'], extra: (f: F) => void = () => {}) {
    const f = fight(g, ids)
    activate(g, f, f.ally(1))
    extra(f)
    const run = f.run()
    if (left === 'break') run.dropHull(f.ally(1), 'break')
    else {
      f.ally(1).hull!.hp.now = left
      run.dropHull(f.ally(1), 'manual')
    }
    return { f, extras: g.k.battle.endExtras({ k: g.k, state: g.state, battle: f.battle, outcome: 'victory' }) }
  }

  it('剩的耐久與狀態：滿是完好、一半以上是受損、不到一半是重損；一行結果', () => {
    const results: Array<[number, string, string]> = [[33, 'intact', '標準機剩 33 點，完好。'], [20, 'damaged', '標準機剩 20 點，受損。'], [10, 'heavy', '標準機剩 10 點，重損。']]
    for (const [left, st, line] of results) {
      const g = rig({ mechs: [unit()] })
      const { extras } = after(g, left)
      expect(extras).toHaveLength(1)
      expect(extras[0]!.changes).toEqual([{ op: 'mech.patch', id: 'm1', patch: { durability_now: left, state: st, broken: [] } }])
      expect(extras[0]!.lines).toEqual([line])
      put(g, extras[0]!.changes!)
      expect(mechOf(g.state, 'm1')).toMatchObject({ durability_now: left, state: st, overhauled: true })
    }
  })

  it('有欠整備費時「滿」是減過的上限（欠兩週：上限 23，剩 23 是完好）', () => {
    const g = rig({ mechs: [unit({ upkeep_owed: 2 })] })
    const { extras } = after(g, 23)
    expect(extras[0]!.changes).toEqual([{ op: 'mech.patch', id: 'm1', patch: { durability_now: 23, state: 'intact', broken: [] } }])
  })

  it('損毀：耐久 0、狀態損毀、overhauled: false、壞一件掛點武器；下一場帶不進去（啟動不了）', () => {
    const g = rig({ mechs: [unit()] })
    const { extras, f } = after(g, 'break')
    const patch = (extras[0]!.changes![0] as unknown as { patch: Rec }).patch
    expect(patch).toMatchObject({ durability_now: 0, state: 'wrecked', overhauled: false })
    expect(['mw_gun', 'mw_blade']).toContain((patch.broken as string[])[0])
    expect(extras[0]!.lines).toEqual(['標準機剩 0 點，損毀。'])
    expect(f.ally(1).hull).toBeUndefined()
    put(g, extras[0]!.changes!)
    expect(mechOf(g.state, 'm1')).toMatchObject({ state: 'wrecked', overhauled: false, durability_now: 0 })
    const next = fight(g)
    expect(next.ally(1).ext.mech_ready).toBeUndefined()
    expect(def(g, 'mech.activate').has!(next.run(), next.ally(1))).toBe(false)
  })

  it('同一把武器掛兩個（id@2）壞掉的記回原本的 id；沒啟動過的機甲存檔不動、結束報告也沒有這一項', () => {
    const g = rig({ mechs: [unit({ mounts: { weapons: ['mw_gun', 'mw_gun'], plates: [null, null], aux: [null] } })] })
    const { extras } = after(g, 'break')
    expect((extras[0]!.changes![0] as unknown as { patch: { broken: string[] } }).patch.broken).toEqual(['mw_gun'])
    const idle = rig({ mechs: [unit()] })
    const f = fight(idle)
    expect(idle.k.battle.endExtras({ k: idle.k, state: idle.state, battle: f.battle, outcome: 'victory' })).toEqual([])
  })

  it('兩具同時啟動：各寫各的，沒啟動的夥伴不動；戰鬥結束時還掛著的也寫回（battle_end）', () => {
    const g = rig({ mechs: [unit({ id: 'm1', pilot: 'pc' }), unit({ id: 'm2', core: 'core_2', pilot: 'joe' }), unit({ id: 'm3', core: 'core_3', pilot: 'third' })], actors: [JOE, THIRD] })
    const f = fight(g, ['pc', 'joe', 'third'])
    activate(g, f, f.ally(1))
    activate(g, f, f.ally(2))
    f.ally(1).hull!.hp.now = 7
    f.run().dropHull(f.ally(1), 'battle_end')
    f.ally(2).hull!.hp.now = 33
    f.run().dropHull(f.ally(2), 'battle_end')
    const extras = g.k.battle.endExtras({ k: g.k, state: g.state, battle: f.battle, outcome: 'victory' })
    const changes = extras[0]!.changes as unknown as Array<{ id: string; patch: Rec }>
    expect(changes.map((c) => [c.id, c.patch.state, c.patch.durability_now])).toEqual([['m1', 'heavy', 7], ['m2', 'intact', 33]])
  })
})

// ===================================================================================================================
describe('背著的機甲佔主武器格（gear）、臨檢（security）、放在哪', () => {
  const GEAR = [characterFeature, gearFeature, securityFeature]
  const rifleRig = (mechs: MechUnit[]) => rig({ mechs, features: GEAR, content: [GEAR_PACK], inventory: [made('g_rifle', 'bp_rifle'), made('g_pistol', 'bp_pistol')] })

  it('背著的那一具回答 gear.slots_taken；穿不上主武器、原因對；副武器照常', () => {
    const g = rifleRig([unit()])
    expect(slotsTaken(g.k, g.state, 'pc')).toEqual([{ slot: 'main', by: 'm1', name: '摺起來的標準機', size: 4 }])
    expect(equipBlock(g.k, g.state, 'pc', 'g_rifle')).toBe('主武器格背著摺起來的標準機。')
    expect(() => equip(g.k, g.state, 'pc', 'g_rifle')).toThrow('主武器格背著摺起來的標準機。')
    expect(equipBlock(g.k, g.state, 'pc', 'g_pistol')).toBeNull()
    // 放在車上、整備坑、車庫的不佔格；別人的機甲不佔我的格
    for (const where of ['vehicle', 'garage', 'yard'] as const) {
      const other = rifleRig([unit({ where })])
      expect(slotsTaken(other.k, other.state, 'pc'), where).toEqual([])
      expect(equipBlock(other.k, other.state, 'pc', 'g_rifle'), where).toBeNull()
    }
    const others = rig({ mechs: [unit({ pilot: 'joe' })], actors: [JOE], features: GEAR, content: [GEAR_PACK], inventory: [made('g_rifle', 'bp_rifle')] })
    expect(equipBlock(others.k, others.state, 'pc', 'g_rifle')).toBeNull()
    expect(slotsTaken(others.k, others.state, 'joe')).toHaveLength(1)
  })

  it('已經帶著主武器、機甲才背上來：戰鬥裡主武器那一格不帶（副武器照帶）；戰鬥裡沒有主武器', () => {
    const g = rifleRig([unit({ where: 'yard' })])
    g.commit(equip(g.k, g.state, 'pc', 'g_rifle'))
    g.commit(equip(g.k, g.state, 'pc', 'g_pistol'))
    expect(gearOf(g.state, 'pc').carry).toEqual({ main: 'g_rifle', side: 'g_pistol' })
    expect(fight(g).ally(1).weapons.map((w) => w.name)).toEqual(['步槍', '手槍'])
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'carried' } }])
    expect(fight(g).ally(1).weapons.map((w) => w.name)).toEqual(['手槍'])
    // 啟動之後是機甲的武器，解除之後回到手槍
    const f = fight(g)
    activate(g, f, f.ally(1))
    expect(f.ally(1).weapons.map((w) => w.id)).toEqual(['mw_gun', 'mw_blade'])
    f.run().dropHull(f.ally(1), 'manual')
    expect(f.ally(1).weapons.map((w) => w.name)).toEqual(['手槍'])
  })

  it('拿掉 mech：gear 的主武器照常穿、照常帶進戰鬥', () => {
    const t = makeGame({ features: [TEST_COMBAT, ...GEAR], content: [GEAR_PACK], pc: { skills: { firearms: 2 } } as never, patch: { inventory: [made('g_rifle', 'bp_rifle')] } })
    const g = t.game
    expect(equipBlock(g.k, g.state, 'pc', 'g_rifle')).toBeNull()
    g.commit(equip(g.k, g.state, 'pc', 'g_rifle'))
    const battle = setupBattle(g.k, g.state, { mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))] } as never).battle
    expect(battle.units.a1!.weapons.map((w) => w.name)).toEqual(['步槍'])
  })

  it('臨檢：背著的機甲掃得到、違禁（item 是 mech_<id>）；拆光武器的骨架是許可；車上、整備坑的掃不到；別人的不算我身上的', () => {
    const scan = (g: G, actor = 'pc') => g.k.hooks.run('scan.carried', { state: g.state, actor, strength: 2 }).flatMap((r) => r.result)
    // 回答另外帶 seize（沒收時改寫成扣押；M6-mech-gaps 測內容）
    expect(scan(rifleRig([unit()]))).toMatchObject([{ item: 'mech_m1', name: '標準機', legal: 'banned' }])
    expect(scan(rifleRig([unit({ mounts: { weapons: [null, null], plates: [null, null], aux: [null] } })]))).toMatchObject([{ item: 'mech_m1', name: '標準機', legal: 'permit' }])
    for (const where of ['vehicle', 'garage', 'yard'] as const) expect(scan(rifleRig([unit({ where })])), where).toEqual([])
    expect(scan(rig({ mechs: [unit({ pilot: 'joe' })], actors: [JOE], features: GEAR, content: [GEAR_PACK] }))).toEqual([])
  })

  it('被沒收時：security 照既有流程開 { op: item, id: mech_<id>, qty: −1 }，機甲不在背包裡所以這一筆套不上去（已由 scan.carried 的 seize 補上，見 M6-mech-gaps；這一條只記預設那一筆套不上機甲）', () => {
    const g = rifleRig([unit()])
    const carried = g.k.hooks.run('scan.carried', { state: g.state, actor: 'pc', strength: 2 }).flatMap((r) => r.result)
    expect(carried[0]).toMatchObject({ item: 'mech_m1', legal: 'banned' })
    expect(() => put(g, [{ op: 'item', id: 'mech_m1', qty: -1 }])).toThrow(/mech_m1/)
    expect(mechOf(g.state, 'm1')!.where).toBe('carried')
  })
})

describe('領走、放上車、卸下', () => {
  const FAC = [STUBS({ facility: true, vehicle: true })]
  const yardRig = (where: MechUnit['where'] = 'yard', ext: Rec = { test_here: 'fac_yard' }) => rig({ mechs: [unit({ where })], features: FAC, content: [FACILITIES], ext })

  it('領走：站在整備坑（mech_service: yard 的設施種類）上，yard → carried；報告 mech.take', () => {
    const g = yardRig()
    expect(takeBlock(g.k, g.state, 'm1')).toBeNull()
    const [report] = g.commit(takeDraft(g.k, g.state, 'm1'))
    expect(report).toMatchObject({ action: 'mech.take', actor: 'pc' })
    expect(report!.outcome.summary).toBe('測試主角把標準機從整備坑領走，摺起來背在背上。')
    expect(mechOf(g.state, 'm1')!.where).toBe('carried')
    expect(takeBlock(g.k, g.state, 'm1')).toBe('這具機甲不在整備坑裡。')
  })

  it('領走的限制：不在整備坑的設施上、不在 yard、沒有這具', () => {
    expect(takeBlock(yardRig('yard', { test_here: 'fac_bar' }).k, yardRig('yard', { test_here: 'fac_bar' }).state, 'm1')).toBe('要站在機甲墳場的整備坑才能領走。')
    const away = yardRig('yard', {})
    expect(takeBlock(away.k, away.state, 'm1')).toBe('要站在機甲墳場的整備坑才能領走。')
    const garage = yardRig('garage')
    expect(takeBlock(garage.k, garage.state, 'm1')).toBe('這具機甲不在整備坑裡。')
    expect(takeBlock(garage.k, garage.state, 'm9')).toBe('沒有 m9 這具機甲。')
    expect(() => takeDraft(garage.k, garage.state, 'm1')).toThrow('這具機甲不在整備坑裡。')
    // 沒有人註冊 at_facility（沒有 world）：到哪裡都領不走
    const none = rig({ mechs: [unit({ where: 'yard' })] })
    expect(takeBlock(none.k, none.state, 'm1')).toBe('要站在機甲墳場的整備坑才能領走。')
  })

  it('格子上的選項：站在整備坑的設施上列「領走」，不在就沒有', () => {
    const g = yardRig()
    g.state.location.facility = 'F1'
    const ctx = { k: g.k, state: g.state, sheet: {}, map: { kind: 'block' }, at: { col: 0, row: 0 }, step: 0, last: true }
    const uses = g.k.grid.listUses(ctx as never, { id: 'F1' } as never)
    expect(uses).toEqual([{ id: `${TAKE_ACTION}:m1`, name: '領走：標準機（測試主角）', block: null }])
    g.state.ext.test_here = 'fac_bar'
    expect(g.k.grid.listUses(ctx as never, { id: 'F1' } as never)).toEqual([])
  })

  it('放上車：有載具時 carried → vehicle（報告 mech.stow）；沒有載具就沒有；卸下 vehicle → carried（mech.unstow）', () => {
    const g = rig({ mechs: [unit()], features: FAC, content: [FACILITIES], ext: {} })
    expect(stowBlock(g.k, g.state, 'm1')).toBe('沒有載具可以放。')
    g.state.ext.test_vehicle = true
    expect(stowBlock(g.k, g.state, 'm1')).toBeNull()
    const [s] = g.commit(stowDraft(g.k, g.state, 'm1'))
    expect(s).toMatchObject({ action: STOW_ACTION })
    expect(mechOf(g.state, 'm1')!.where).toBe('vehicle')
    expect(stowBlock(g.k, g.state, 'm1')).toBe('這具機甲不是背在身上的。')
    // 載具沒了，機甲也能卸下來（不會卡在「在車上」）
    g.state.ext.test_vehicle = false
    expect(unstowBlock(g.k, g.state, 'm1')).toBeNull()
    const [u] = g.commit(unstowDraft(g.k, g.state, 'm1'))
    expect(u).toMatchObject({ action: UNSTOW_ACTION })
    expect(mechOf(g.state, 'm1')!.where).toBe('carried')
    expect(unstowBlock(g.k, g.state, 'm1')).toBe('這具機甲不在車上。')
  })

  it('沒有人註冊 has_vehicle（載具的功能還沒做）：放不上車', () => {
    const g = rig({ mechs: [unit()] })
    expect(stowBlock(g.k, g.state, 'm1')).toBe('沒有載具可以放。')
  })
})

describe('戰敗被拆：mech_strip 與掛點 defeat.gear', () => {
  const strip = (g: G, e: Rec = {}, source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve([{ kind: 'mech_strip', ...e }], effectCtx(g.k, g.state, { source }))

  it('拆走一件掛點的武器（固定亂數挑）；沒有武器可拆、機師沒有機甲：不動並說一句', () => {
    const g = rig({ mechs: [unit()] })
    const r = strip(g)
    expect(r.errors).toEqual([])
    const patch = (r.changes[0] as unknown as { id: string; patch: { mounts: { weapons: Array<string | null> } } })
    expect(patch.id).toBe('m1')
    expect(patch.patch.mounts.weapons.filter((w) => w === null)).toHaveLength(1)
    expect(r.lines[0]).toMatch(/^你的機甲被拆走了一件武器：/)
    put(g, r.changes)
    expect(mechOf(g.state, 'm1')!.mounts.weapons.filter((w) => w !== null)).toHaveLength(1)
    // 同樣的狀態同樣的結果
    expect(JSON.stringify(strip(rig({ mechs: [unit()] })).changes)).toBe(JSON.stringify(r.changes))
    put(g, strip(g).changes)
    expect(mechOf(g.state, 'm1')!.mounts.weapons).toEqual([null, null])
    expect(strip(g).changes).toEqual([])
    expect(strip(g).lines).toEqual(['機甲上沒有可以拆的武器。'])
    expect(strip(rig()).changes).toEqual([])
    expect(strip(rig(), { who: 'joe' }).changes).toEqual([])
  })

  it('B022：AI 不能用；掛點 defeat.gear 對 mech_strip 回答 true，別的效果不回答', () => {
    const g = rig({ mechs: [unit()] })
    expect(strip(g, {}, 'ai').errors.join()).toMatch(/不是 AI/)
    expect(g.k.hooks.run('defeat.gear' as never, { effect: { kind: 'mech_strip' } } as never).map((r) => r.result)).toEqual([true])
    expect(g.k.hooks.run('defeat.gear' as never, { effect: { kind: 'cash', amount: 5 } } as never)).toEqual([])
    expect(strip(g, { color: 1 }).errors.join()).toMatch(/color/)
  })
})

describe('連結量（summons）：開著機甲的機師少連 2 台', () => {
  it('同步 4 的機師開著機甲還能帶 1 台無人機；沒開機甲連 3 台；放不下的原因說清楚', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_mustang_3', grade: 3, durability_now: 50 })], features: [summonsFeature], pc: { skills: { piloting: 3, sync: 4, firearms: 2 } } })
    g.k.battle.on('unit.ready', 'test_drones', ({ unit: u }) => { if (u.actor === 'pc') u.ext.summons = { drones: [{ kind: 'attack', grade: 1 }, { kind: 'shield', grade: 1 }, { kind: 'scout', grade: 1 }] } }, -10)
    const f = fight(g)
    const pc = f.ally(1)
    const deploy = (slot: number, drone: number) => act(g, f, pc, 'drone.deploy', { target: { side: 'ally', slot }, pick: { drone } })
    // 沒開機甲：連得住 3 台
    expect(blocksOf(g, f, pc, 'drone.deploy')).toEqual([])
    activate(g, f, pc)
    expect(pc.hull!.links).toBe(2)
    expect(blocksOf(g, f, pc, 'drone.deploy')).toEqual([])
    deploy(1, 0)
    expect(blocksOf(g, f, pc, 'drone.deploy')).toEqual(['同步 4 級連得住 3 台，機體佔了 2 台，只連得住 1 台。'])
    expect(() => deploy(2, 1)).toThrow(BattleBlocked)
    // 解除之後連結量還回來
    f.run().dropHull(pc, 'manual')
    expect(blocksOf(g, f, pc, 'drone.deploy')).toEqual([])
    deploy(2, 1)
    deploy(3, 2)
    expect(f.battle.overlays).toHaveLength(3)
  })

  it('同步 6 開機甲連 2 台；機體資料沒寫 links 當 0（不影響現有的機體）', () => {
    const g = rig({ mechs: [unit({ frame: 'mf_mustang_3', grade: 3, durability_now: 50 })], features: [summonsFeature], pc: { skills: { piloting: 3, sync: 6 } } })
    g.k.battle.on('unit.ready', 'test_drones', ({ unit: u }) => { if (u.actor === 'pc') u.ext.summons = { drones: [{ kind: 'attack', grade: 1 }] } }, -10)
    const f = fight(g)
    activate(g, f, f.ally(1))
    f.ally(1).hull!.links = undefined
    expect(blocksOf(g, f, f.ally(1), 'drone.deploy')).toEqual([])
  })
})

describe('ownView：每一具的樣子與能不能啟動的五項', () => {
  it('整備坑的機甲：五項裡「帶在身上」不成立；夥伴同步不夠、沒編隊各自寫出原因', () => {
    const g = rig({
      mechs: [unit({ where: 'yard', upkeep_owed: 1 }), unit({ id: 'm2', core: 'core_2', pilot: 'joe', frame: 'mf_iv', grade: 4, durability_now: 62, overhauled: false, where: 'garage' })],
      actors: [JOE], features: [STUBS({ ability: true })], ext: { test_learned: [] },
    })
    const [pc, joe] = ownView(g.k, g.state)
    expect(pc).toMatchObject({ id: 'm1', frame: { id: 'mf_std_1', name: '標準機', grade: 1 }, pilot: { id: 'pc', name: '測試主角' }, where: 'yard', durability: { now: 28, max: 28 }, state_name: '完好', sync: 3, ready: false })
    expect(pc!.checks).toEqual([
      { key: 'own', ok: true, reason: null },
      { key: 'formation', ok: false, reason: '還沒學會「編隊」，不能啟動機甲。' },
      { key: 'sync', ok: true, reason: null },
      { key: 'carried', ok: false, reason: '機甲在整備坑，要先領走。' },
      { key: 'battle', ok: true, reason: null },
    ])
    expect(joe!.checks.map((c) => [c.key, c.reason])).toEqual([
      ['own', '骨架還沒大修，要大修才能啟動。'], ['formation', null], ['sync', '同步不夠：要 4，你是 3。'], ['carried', '機甲放在車庫，要先帶出來。'], ['battle', null],
    ])
  })

  it('五項都成立才是 ready；損毀的寫「要大修」；沒有核心的骨架寫沒有接上核心', () => {
    const ok = rig({ mechs: [unit()] })
    expect(ownView(ok.k, ok.state)[0]).toMatchObject({ ready: true, weapons: ['mw_gun', 'mw_blade'], unique: false, echo: false })
    const wreck = rig({ mechs: [unit({ state: 'wrecked', durability_now: 0, overhauled: false })] })
    expect(ownView(wreck.k, wreck.state)[0]!.checks[0]).toEqual({ key: 'own', ok: false, reason: '機甲損毀了，要大修。' })
    expect(readyFor(wreck.k, wreck.state, 'pc')).toBeNull()
    const bare = rig({ mechs: [unit()] })
    delete ((bare.state.ext.mech as { units: Record<string, Rec> }).units.m1 as Rec).core
    expect(ownView(bare.k, bare.state)[0]!.checks[0]!.reason).toBe('這具骨架沒有接上同步核心。')
    expect(ownView(rig().k, rig().state)).toEqual([])
  })
})

describe('不依賴別的功能', () => {
  it('取得用的 grantChanges 不需要戰鬥的功能；沒有 mech 這個功能時 mech_grant 這個效果不存在', () => {
    const g = rig({ actors: [JOE] })
    expect(grantChanges(g.k, g.state, { kind: 'mech_grant', frame: 'mf_std_1', pilot: 'joe' })).toHaveLength(1)
    const bare = makeGame({ features: [TEST_COMBAT] }).game
    expect(bare.k.effects.has('mech_grant')).toBe(false)
    expect(bare.k.changes.get('mech.put')).toBeUndefined()
  })
})
