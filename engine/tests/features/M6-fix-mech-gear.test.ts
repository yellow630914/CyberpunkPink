// 驗收測試：dev/work/M6-fix-review.md 乙組（M6 收尾修正批・乙；機甲、穿著、物品）＋ dev/work/M6-fix-bugs.md 乙組（B078、B079）。
// 規格：ADR 0022 F1～F3、F8、F10～F12；W83（機體耐久）；COMBAT_SYSTEM 9.4；EQUIPMENT 4.1（快取格）；LEWD_SYSTEM 7.4；dev/bugs B078、B079、B091、B110～B113。
// 穿著的條件與效果（dress_locked、undress prefix／except、claims）、物品的擋（item.block）、dyeQuote、unequipBlock、JobView.uniform、style 的說明句，
// 因為要用 M6-dress.test.ts 現成的整套假資料，寫在那個檔案裡（「M6 收尾修正批・乙」那幾組）；這個檔案放機甲、快取格、拆解與賣、傾向的說明句。
// 內容都是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { Actor, BattleUnit, Change, Condition, ContentPack, Feature, ItemStack } from '../../src'
import { ActionBlocked, BattleBlocked, BattleRun as Run, clone, effectCtx, itemBlock, performAction, setupBattle } from '../../src'
import { characterFeature } from '../../src/features/character'
import { craftFeature, salvageBlock, salvageDraft, salvagePreview, swapBlock, swapDraft, swapPreview, assemblyPreview, assembleBlock } from '../../src/features/craft'
import { gearFeature, quickTaken } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import {
  DEFAULT_MECH_RULES, garageView, hullMax, mechFeature, mechOf, mechRules, mechStateOf, refitBlock, refitDraft, refitOptions, refitPreview, reframeBlock, reframeOptions, stateFor,
} from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { frameProblems, ruleProblems } from '../../src/features/mech/model'
import { readyOf } from '../../src/features/mech'
import { upkeepSettled, upkeepId } from '../../src/features/mech/upkeep'
import { summonsFeature } from '../../src/features/summons'
import { sellBlock, tradeFeature } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, enemyUnit, makeActor, makeGame, makeNetBattleGame } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'
import { raw } from '../helpers/battle'

type Rec = Record<string, any>

// ===================================================================================================================
// 機甲（己方）：機體耐久、拆、$pc、links、em_cap、換裝的候選與預覽
// ===================================================================================================================

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'], price: 1000 }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 500 }
const frame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 2], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], frame_price: 2000, ...o })
const STD = frame('mf_std_1', '標準機', 1)
const STD2 = frame('mf_std_2', '標準機改', 2, { durability: 40, frame_price: 6000 })
const LINK1 = frame('mf_link1', '輕連結機', 1, { links: 1 })
const part = (id: string, type: string, grade: number) => ({ id, name: `${type}${grade}`, type, material: 'mech', brand: 'f_alpha', grade, price: 100 * grade, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
const PARTS = [part('pl_1', 'plate', 1), part('pl_2', 'plate', 2), part('pl_3', 'plate', 3), part('pl_4', 'plate', 4), part('se_1', 'sensor', 1), part('ac_2', 'actuator', 2)]
const MECH_PACK: ContentPack = {
  id: 'fix_mech_test',
  content: {
    mech_weapon: [GUN, BLADE], mech_frame: [STD, STD2, LINK1], part: PARTS,
    facility_type: [{ id: 'fac_shop', name: '卡麥隆修車廠', mech_service: 'shop' }, { id: 'fac_bar', name: '酒吧' }],
  } as unknown as ContentPack['content'],
}

/** 替身：at_facility（站的設施種類 state.ext.test_here）；測試用的衍生數值加值（state.ext.test_hull_battle：機師「整備」那一種只在這一場有效的）。 */
const STUBS: Feature = {
  id: 'fix_mech_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'fix_mech_stubs', validate: () => [] })
    k.conditions.register({ kind: 'at_facility', owner: 'fix_mech_stubs', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
    k.passives.register('fix_mech_stubs', 'gear', (state, actor) => (actor === 'pc' && typeof state.ext.test_hull_battle === 'number' ? [{ stat: 'mech_hull_battle', amount: state.ext.test_hull_battle }] : []), '測試')
  },
}

const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_std_1', grade: 1, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
const storeOf = (...units: MechUnit[]) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), seq: units.length })
const JOE: Actor = makeActor({ id: 'joe', name: '喬', role: 'companion', skills: { piloting: 3 }, ext: { paths: [{ path: 'pilot', slot: 'sub', tier: 3 }] } })

interface Rig { mechs?: MechUnit[]; actors?: Actor[]; features?: Feature[]; ext?: Rec; inventory?: ItemStack[]; pc?: Rec }
function rig(o: Rig = {}) {
  return makeGame({
    features: [STUBS, TEST_COMBAT, mechFeature, ...(o.features ?? [])], content: [MECH_PACK],
    pc: { skills: { piloting: 3, sync: 3, firearms: 2 }, ...(o.pc ?? {}) } as never, actors: o.actors ?? [],
    patch: { ext: { ...(o.mechs ? { mech: storeOf(...o.mechs) } : {}), ...(o.ext ?? {}) }, ...(o.inventory ? { inventory: clone(o.inventory) } : {}), money: { cred: 100000, cash: 0 } },
  }).game
}
type G = ReturnType<typeof rig>

/** 開一場不經過提交的戰鬥：我方是這幾位角色，對一個精英。 */
function fight(g: G, ids: string[] = ['pc']) {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: ids.map((id) => ({ from: 'actor', id })), foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  return { battle, run: () => new Run(g.k, g.state, battle), ally: (i: number): BattleUnit => battle.units[`a${i}`]! }
}
type F = ReturnType<typeof fight>
const def = (g: G, id: string) => g.k.battle.getAction(id)!
const act = (g: G, f: F, u: BattleUnit, id: string): void => { u.ap.now = Math.max(u.ap.now, 6); performAction(f.run(), u, def(g, id), null, { action: id }) }
const put = (g: G, changes: Change[]) => g.commit({ kind: 'action', action: 'mech.test', location: clone(g.state.location), actor: 'pc', party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const m = (g: G, id = 'm1'): MechUnit => mechOf(g.state, id)!
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { expect(e).toBeInstanceOf(ActionBlocked); return (e as ActionBlocked).reason }
  throw new Error('應該被擋下，卻成立了')
}

/** 啟動、把機體打到剩 left 點、解除，把戰後寫回套進存檔；回傳啟動時的耐久。 */
function battleTo(g: G, left: (max: number) => number): { start: { now: number; max: number }; left: number } {
  const f = fight(g)
  act(g, f, f.ally(1), 'mech.activate')
  const hull = f.ally(1).hull!
  const start = { now: hull.hp.now, max: hull.hp.max }
  const to = left(start.max)
  hull.hp.now = to
  f.run().dropHull(f.ally(1), 'manual')
  const extras = g.k.battle.endExtras({ k: g.k, state: g.state, battle: f.battle, outcome: 'victory' })
  for (const e of extras) if (e.changes?.length) put(g, e.changes)
  return { start, left: to }
}

describe('乙 1：機體耐久——這一場的加值（mech_hull_battle）與「滿」（B110、B111、B091；ADR 0022 F2）', () => {
  it('衍生數值 mech_hull_battle 和 mech_hull_bonus 各自存在、基礎都是 0', () => {
    const g = rig()
    expect(g.k.stats.hasStat('mech_hull_battle')).toBe(true)
    expect(g.k.stats.hasStat('mech_hull_bonus')).toBe(true)
    expect(g.k.stats.stat(g.state, 'pc', 'mech_hull_battle')).toBe(0)
  })

  it('帶「整備」（這一場 +10）打一場不挨打：啟動時耐久與上限都 +10；戰後寫回 min(base, 剩的)，完好', () => {
    const g = rig({ mechs: [unit()], ext: { test_hull_battle: 10 } })
    const r = battleTo(g, (max) => max) // 不挨打：剩的就是啟動時的 43
    expect(r.start).toEqual({ now: 43, max: 43 })
    expect(m(g)).toMatchObject({ durability_now: 33, state: 'intact' })
    expect(mechStateOf(g.k, g.state, m(g))).toBe('intact')
    // 永久的加值沒被動到
    expect(hullMax(g.k, g.state, m(g))).toBe(33)
  })

  it('帶「整備」挨打：打掉 12 點（43 → 31）寫回 min(base, 剩的) ＝ 31，狀態照 base 算；只被打掉整備的 10 點以內寫回仍是滿的', () => {
    const g = rig({ mechs: [unit()], ext: { test_hull_battle: 10 } })
    battleTo(g, (max) => max - 12)
    expect(m(g).durability_now).toBe(31)
    expect(m(g).state).toBe(stateFor(31, 33))
    expect(m(g).state).not.toBe('intact')
    const h = rig({ mechs: [unit()], ext: { test_hull_battle: 10 } })
    battleTo(h, (max) => max - 10)
    expect(m(h)).toMatchObject({ durability_now: 33, state: 'intact' })
  })

  it('沒有整備的一場：啟動時不加、剩的照寫（現況不變）；上一場的整備用完不留下來（只在那一場有效）', () => {
    const g = rig({ mechs: [unit()] })
    const r = battleTo(g, () => 20)
    expect(r.start).toEqual({ now: 33, max: 33 })
    expect(m(g)).toMatchObject({ durability_now: 20, state: 'damaged' })
  })

  it('耐久不滿的機甲加了整備：現在 ＝ min(base, 存檔) ＋ 加值，不會因為加值而「補滿」', () => {
    const g = rig({ mechs: [unit({ durability_now: 20, state: 'damaged' })], ext: { test_hull_battle: 10 } })
    const f = fight(g)
    act(g, f, f.ally(1), 'mech.activate')
    expect(f.ally(1).hull!.hp).toEqual({ now: 30, max: 43 })
  })

  it('B091：欠三週整備費再補付，狀態照新上限現算（同一筆 mech.patch 寫夾過的耐久與狀態）', () => {
    const g = rig({ mechs: [unit()] })
    const line = (paid: boolean) => [{ id: upkeepId('m1'), owner: 'mech', kind: 'due', paid: paid ? 5 : 0, unpaid: paid ? 0 : 5 }]
    const owe = () => put(g, upkeepSettled(g.k, g.state, line(false)))
    const seen: Array<[number, number, string]> = []
    for (let i = 0; i < 3; i++) {
      owe()
      seen.push([m(g).upkeep_owed, hullMax(g.k, g.state, m(g)), m(g).state])
      expect(m(g).durability_now).toBeLessThanOrEqual(hullMax(g.k, g.state, m(g)))
      expect(m(g).state).toBe(mechStateOf(g.k, g.state, m(g)))
    }
    expect(seen.map((x) => x[0])).toEqual([1, 2, 3])
    expect(seen.every((x) => x[2] === 'intact')).toBe(true) // 耐久跟著夾到新上限，還是「滿」
    const crushed = m(g).durability_now
    expect(crushed).toBe(hullMax(g.k, g.state, m(g)))
    // 補付：上限回到 33，耐久不會自己長回來，狀態照 33 算
    put(g, upkeepSettled(g.k, g.state, line(true)))
    expect(m(g).upkeep_owed).toBe(0)
    expect(m(g).durability_now).toBe(crushed)
    expect(m(g).state).toBe(stateFor(crushed, 33))
    expect(m(g).state).toBe(mechStateOf(g.k, g.state, m(g)))
  })

  it('mechStateOf：損毀與沒大修照存檔，其餘照現在的耐久與上限現算（存檔裡的舊 state 不算數）', () => {
    const g = rig({ mechs: [unit({ durability_now: 10, state: 'intact' })] })
    expect(mechStateOf(g.k, g.state, m(g))).toBe(stateFor(10, 33))
    expect(mechStateOf(g.k, g.state, unit({ state: 'wrecked', durability_now: 0 }))).toBe('wrecked')
    expect(mechStateOf(g.k, g.state, unit({ overhauled: false, state: 'damaged', durability_now: 33 }))).toBe('damaged')
  })

  it('性質：任意順序的欠費、補付、修理、受損與整場戰鬥之後，durability_now 在 0～hullMax，存的 state 等於 mechStateOf', () => {
    type Op = { t: 'owe' } | { t: 'pay' } | { t: 'repair' } | { t: 'hit'; n: number } | { t: 'battle'; frac: number; boost: boolean }
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.constant<Op>({ t: 'owe' }), fc.constant<Op>({ t: 'pay' }), fc.constant<Op>({ t: 'repair' }),
      fc.record({ t: fc.constant('hit' as const), n: fc.integer({ min: 1, max: 40 }) }),
      fc.record({ t: fc.constant('battle' as const), frac: fc.double({ min: 0.05, max: 1, noNaN: true }), boost: fc.boolean() }),
    )
    fc.assert(fc.property(fc.array(op, { minLength: 1, maxLength: 6 }), (ops) => {
      const g = rig({ mechs: [unit()] })
      const line = (paid: boolean) => [{ id: upkeepId('m1'), owner: 'mech', kind: 'due', paid: paid ? 5 : 0, unpaid: paid ? 0 : 5 }]
      for (const o of ops) {
        const cur = m(g)
        const max = hullMax(g.k, g.state, cur)
        if (o.t === 'owe') put(g, upkeepSettled(g.k, g.state, line(false)))
        else if (o.t === 'pay') put(g, upkeepSettled(g.k, g.state, line(true)))
        else if (o.t === 'repair') put(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: max, state: 'intact' } }])
        else if (o.t === 'hit') {
          const d = Math.max(1, cur.durability_now - o.n)
          put(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: d, state: stateFor(d, max) } }])
        } else {
          g.state.ext.test_hull_battle = o.boost ? 10 : 0
          battleTo(g, (mx) => Math.max(1, Math.round(mx * o.frac)))
          g.state.ext.test_hull_battle = 0
        }
        const now = m(g)
        const top = hullMax(g.k, g.state, now)
        expect(now.durability_now).toBeGreaterThanOrEqual(0)
        expect(now.durability_now).toBeLessThanOrEqual(top)
        expect(now.state).toBe(mechStateOf(g.k, g.state, now))
      }
    }), { numRuns: 25 })
  })
})

describe('乙 2、12：mech_strip 只拆背著的、mech_grant 的 pilot 收 $pc（B112）', () => {
  const strip = (g: G, e: Rec = {}) => g.k.effects.resolve([{ kind: 'mech_strip', ...e }], effectCtx(g.k, g.state, { source: 'builtin' }))
  const grant = (g: G, e: Rec) => g.k.effects.resolve([{ kind: 'mech_grant', ...e }], effectCtx(g.k, g.state, { source: 'builtin' }))

  it('只拆 where 是 carried 的；車上、車庫、整備坑、扣押的不拆，沒有可拆的就略過並說「沒有東西可拆」', () => {
    for (const where of ['vehicle', 'garage', 'yard', 'seized'] as const) {
      const g = rig({ mechs: [unit({ where, ...(where === 'seized' ? { core: undefined, seized: { day: 1 } } : {}) })] })
      const r = strip(g)
      expect(r.errors, where).toEqual([])
      expect(r.changes, where).toEqual([])
      expect(r.lines, where).toEqual(['機甲上沒有可以拆的武器。'])
      expect(m(g).mounts.weapons).toEqual(['mw_gun', 'mw_blade'])
    }
    const carried = rig({ mechs: [unit({ where: 'carried' })] })
    const r = strip(carried)
    expect(r.changes).toHaveLength(1)
    put(carried, r.changes)
    expect(m(carried).mounts.weapons.filter((w) => w !== null)).toHaveLength(1)
  })

  it('mech_grant 的 pilot 寫 $pc：換成主角、格式檢查放行、說明句寫主角的名字；沒有主角時 $pc 落空', () => {
    const g = rig()
    const r = grant(g, { frame: 'mf_std_1', pilot: '$pc' })
    expect(r.errors).toEqual([])
    expect((r.changes[0] as unknown as { unit: MechUnit }).unit.pilot).toBe('pc')
    expect(r.lines[0]).toBe('測試主角得到一具機甲：標準機')
    put(g, r.changes)
    expect(mechOf(g.state, 'm1')!.pilot).toBe('pc')
    // 已經有一具了：照規矩擋（和寫 pc 一樣的原因）
    expect(grant(g, { frame: 'mf_std_1', pilot: '$pc' }).lines.join('')).toContain('已經有一具機甲')
    // 別人的 id 照舊
    const h = rig({ actors: [JOE] })
    expect((grant(h, { frame: 'mf_std_1', pilot: 'joe' }).changes[0] as unknown as { unit: MechUnit }).unit.pilot).toBe('joe')
    // 沒有主角
    const none = rig()
    none.state.pc = null
    expect(grant(none, { frame: 'mf_std_1', pilot: '$pc' }).errors.join() + grant(none, { frame: 'mf_std_1', pilot: '$pc' }).lines.join()).toMatch(/\$pc/)
  })

  it('新取得的機甲耐久是 hullMax（骨架加機師的技能加值），狀態完好（B111）', () => {
    const g = rig()
    g.state.ext.test_hull_battle = 10 // 只這一場有效的加值不算進永久的上限
    const r = grant(g, { frame: 'mf_std_2', pilot: 'pc' })
    const u = (r.changes[0] as unknown as { unit: MechUnit }).unit
    expect(u).toMatchObject({ durability_now: 40, state: 'intact' })
    put(g, r.changes)
    expect(hullMax(g.k, g.state, m(g))).toBe(40)
  })
})

describe('乙 3：骨架的 links（輕連結）', () => {
  it('格式：沒寫是 2；1～4 的整數過、其他擋下（問題句 links 要是 1～4 的整數）', () => {
    expect(frameProblems(STD as never)).toEqual([])
    for (const links of [1, 2, 3, 4]) expect(frameProblems({ ...STD, links } as never), String(links)).toEqual([])
    for (const links of [0, 5, 1.5, -1, '2', null]) expect(frameProblems({ ...STD, links } as never).join(), String(links)).toContain('links 要是 1～4 的整數')
  })

  it('links: 1 的骨架上場只佔 1 台連結量：同步 4 的機師開著它能連 2 台無人機（標準骨架只連得住 1 台）', () => {
    const run = (frameId: string) => {
      const g = rig({ mechs: [unit({ frame: frameId })], features: [summonsFeature], pc: { skills: { piloting: 3, sync: 4, firearms: 2 } } })
      g.k.battle.on('unit.ready', 'test_drones', ({ unit: u }) => { if (u.actor === 'pc') u.ext.summons = { drones: [{ kind: 'attack', grade: 1 }, { kind: 'shield', grade: 1 }, { kind: 'scout', grade: 1 }] } }, -10)
      const f = fight(g)
      const pc = f.ally(1)
      act(g, f, pc, 'mech.activate')
      const deploy = (slot: number, drone: number) => { pc.ap.now = 6; performAction(f.run(), pc, def(g, 'drone.deploy'), { side: 'ally', slot } as never, { action: 'drone.deploy', target: { side: 'ally', slot }, pick: { drone } } as never) }
      const blocks = () => def(g, 'drone.deploy').blocks?.(f.run(), pc) ?? []
      return { pc, deploy, blocks }
    }
    const light = run('mf_link1')
    expect(light.pc.hull!.links).toBe(1)
    light.deploy(1, 0)
    expect(light.blocks()).toEqual([])
    light.deploy(2, 1)
    expect(light.blocks()).toEqual(['同步 4 級連得住 3 台，機體佔了 1 台，只連得住 2 台。'])
    const std = run('mf_std_1')
    expect(std.pc.hull!.links).toBe(2)
    std.deploy(1, 0)
    expect(std.blocks()).toEqual(['同步 4 級連得住 3 台，機體佔了 2 台，只連得住 1 台。'])
    expect(() => std.deploy(2, 1)).toThrow(BattleBlocked)
  })
})

describe('乙 4：電磁升檔的上限開規則 em_cap', () => {
  const DEF = { id: 'default' }
  const mechArena = (rule: Rec | null, gear: 'standard' | 'deep') => {
    const ready = { frame: 'mf_std_1', grade: 1, sync: 5, source: 'own' }
    const a = arena(duel([one({ skills: { firearms: 2, piloting: 3, sync: 5 }, ext: { mech_ready: ready } }, 1)], [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 } })]), [TEST_COMBAT, mechFeature], () => {})
    a.k.content.loadPack({ id: 'fix_mech_arena', content: { mech_weapon: [GUN, BLADE], mech_frame: [STD] } as unknown as ContentPack['content'] })
    if (rule) a.k.content.load('mech_rule', [{ ...DEF, ...rule }], { replace: true })
    const u = a.ally(1)
    u.ap.now = 6
    performAction(a.run(), u, a.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
    if (gear === 'deep') { u.ap.now = 6; performAction(a.run(), u, a.k.battle.getAction('mech.shift')!, null, { action: 'mech.shift', pick: { gear: 'deep' } }) }
    return { a, u }
  }

  it('規則表：預設 50；0～100 的整數；寫壞的擋下', () => {
    expect(DEFAULT_MECH_RULES.em_cap).toBe(50)
    expect(ruleProblems({ id: 'default', em_cap: 0 })).toEqual([])
    expect(ruleProblems({ id: 'default', em_cap: 100 })).toEqual([])
    for (const v of [-1, 101, 40.5, '40']) expect(ruleProblems({ id: 'default', em_cap: v }).join(), String(v)).toMatch(/em_cap/)
    const { a } = mechArena(null, 'standard')
    expect(mechRules(a.k).em_cap).toBe(50)
  })

  it('預設 50：深檔（30%）電磁升到 50%；em_cap 40：同一檔只升到 40%；標準檔（20%→30%）沒碰到上限不受影響', () => {
    const d = mechArena(null, 'deep')
    expect(d.u.hull!.backlash).toBe(0.3)
    d.a.run().damage(d.u, 1, 'em')
    expect(d.u.hull!.backlash).toBe(0.5)
    const c = mechArena({ em_cap: 40 }, 'deep')
    expect(c.u.hull!.backlash).toBe(0.3)
    c.a.run().damage(c.u, 1, 'em')
    expect(c.u.hull!.backlash).toBe(0.4)
    const s = mechArena({ em_cap: 40 }, 'standard')
    s.a.run().damage(s.u, 1, 'em')
    expect(s.u.hull!.backlash).toBe(0.3)
    // 本來就超過上限的不降（em_cap 只管電磁那一檔，不低於本來的）
    const low = mechArena({ em_cap: 10 }, 'deep')
    low.a.run().damage(low.u, 1, 'em')
    expect(low.u.hull!.backlash).toBe(0.3)
  })
})

describe('乙 11：機甲給介面的入口（refitOptions、refitPreview、reframeOptions）', () => {
  const garage = (inv: ItemStack[] = [{ id: 'pl_3', qty: 2 }, { id: 'pl_4', qty: 1 }, { id: 'se_1', qty: 1 }, { id: 'ac_2', qty: 1 }, { id: 'mw_gun', qty: 1 }, { id: 'mw_blade', qty: 1 }]) =>
    rig({ mechs: [unit()], inventory: inv, ext: { test_here: 'fac_shop' } })

  it('refitOptions：背包裡這種槽收的東西各一列，block 就是 refitBlock 的回答（同一句）；種類不對的不列', () => {
    const g = garage()
    const plates = refitOptions(g.k, g.state, 'm1', 'plates', 0)
    expect(plates.map((o) => o.part)).toEqual(['pl_3', 'pl_4'])
    for (const o of plates) expect(o.block, o.part).toBe(refitBlock(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: o.part }))
    expect(plates[0]).toMatchObject({ part: 'pl_3', name: 'plate3', qty: 2, grade: 3, block: expect.stringContaining('高過') })
    expect(plates[1]!.block).toContain('高過')
    const aux = refitOptions(g.k, g.state, 'm1', 'aux', 0)
    expect(aux.map((o) => o.part).sort()).toEqual(['ac_2', 'se_1'])
    expect(aux.find((o) => o.part === 'se_1')!.block).toBeNull()
    expect(aux.find((o) => o.part === 'ac_2')!.block).toContain('高過')
    const weapons = refitOptions(g.k, g.state, 'm1', 'weapons', 1)
    expect(weapons.map((o) => o.part)).toEqual(['mw_gun', 'mw_blade'])
    expect(weapons.find((o) => o.part === 'mw_blade')!.block).toBe('這一格已經裝著這一件了。')
    for (const o of weapons) expect(o.block, o.part).toBe(refitBlock(g.k, g.state, { id: 'm1', slot: 'weapons', index: 1, item: o.part }))
    // 不在整備的地方：每一列都帶同一個原因
    const away = rig({ mechs: [unit()], inventory: [{ id: 'se_1', qty: 1 }] })
    expect(refitOptions(away.k, away.state, 'm1', 'aux', 0)[0]!.block).toBe(refitBlock(away.k, away.state, { id: 'm1', slot: 'aux', index: 0, item: 'se_1' }))
    expect(refitOptions(away.k, away.state, 'm1', 'aux', 0)[0]!.block).toMatch(/整備架、修車廠或整備坑/)
  })

  it('refitPreview：預覽的視圖和實際換上之後的視圖相同；換不成是 null；預覽不改狀態', () => {
    const g = garage([{ id: 'pl_1', qty: 2 }, { id: 'se_1', qty: 1 }])
    const before = JSON.stringify(g.state)
    for (const o of [{ id: 'm1', slot: 'plates' as const, index: 0, item: 'pl_1' }, { id: 'm1', slot: 'aux' as const, index: 1, item: 'se_1' }]) {
      const pv = refitPreview(g.k, g.state, o)
      expect(pv).not.toBeNull()
      expect(JSON.stringify(g.state)).toBe(before)
      const real = rig({ mechs: [unit()], inventory: [{ id: 'pl_1', qty: 2 }, { id: 'se_1', qty: 1 }], ext: { test_here: 'fac_shop' } })
      real.commit(refitDraft(real.k, real.state, o))
      expect(pv).toEqual(garageView(real.k, real.state, 'm1'))
    }
    // 板材加耐久：預覽的上限就是換上之後的上限
    expect(refitPreview(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_1' })!.hull.max).toBeGreaterThan(garageView(g.k, g.state, 'm1')!.hull.max)
    expect(refitPreview(g.k, g.state, { id: 'm1', slot: 'plates', index: 0, item: 'pl_4' })).toBeNull() // 高過這具的級
    expect(refitPreview(g.k, g.state, { id: 'nobody', slot: 'plates', index: 0, item: 'pl_2' })).toBeNull()
  })

  it('reframeOptions：內容裡每一副骨架（這一具現在的除外）各一列，block 就是 reframeBlock 的回答', () => {
    const g = garage()
    const opts = reframeOptions(g.k, g.state, 'm1')
    expect(opts.map((o) => o.to.id).sort()).toEqual(['mf_link1', 'mf_std_2'])
    for (const o of opts) expect(o.block, o.to.id).toBe(reframeBlock(g.k, g.state, { id: 'm1', frame: o.to.id }))
    expect(reframeOptions(g.k, g.state, 'nobody')).toEqual([])
  })
})

// ===================================================================================================================
// 快取格：B078（開打時照隊伍順序分配、戰後累計扣）
// ===================================================================================================================

const NOISE = { id: 'it_noise', name: '雜訊包', desc: '一包。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', modes: ['net'], effects: [{ op: 'net.trace', amount: -10 }] } }
const MEDGEL = { id: 'it_gel', name: '急救凝膠', desc: '一管。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 8 }] } }
const QUICK_PACK: ContentPack = { id: 'fix_quick', content: { item: [NOISE, MEDGEL] } as unknown as ContentPack['content'] }

describe('B078：兩個人的快取格放同一件（ADR 0022 F8；EQUIPMENT 4.1）', () => {
  /** 現實與網內的小場面：主角與夥伴（隊伍裡）各把快取格放 it_noise／it_gel；背包有 n 個。 */
  const setup = (n: number, mode: 'net' | 'meat') => {
    const item = mode === 'net' ? 'it_noise' : 'it_gel'
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [QUICK_PACK] as never })
    g.commit({ kind: 'system', action: 'gear.test', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '測試' }, changes: [
      { op: 'item', id: item, qty: n },
      { op: 'actor.ext', id: 'pc', key: 'gear', value: { quick: [{ item, qty: 1 }] } },
      { op: 'actor.ext', id: 'a_tw_n1', key: 'gear', value: { quick: [{ item, qty: 1 }] } },
    ] as Change[] })
    g.state.party = ['a_tw_n1']
    return { g, item }
  }
  const gearEnd = (g: ReturnType<typeof setup>['g'], mode: string, quick: Record<string, Array<{ item: string; qty: number }>>) => {
    const ends = (g.k.battle as unknown as { ends: Array<{ owner: string; fn: (ctx: unknown) => { changes?: Change[]; lines?: string[] } | undefined }> }).ends
    const battle = { mode, units: { u1: { side: 'ally', actor: 'pc', quick: quick.pc ?? [] }, u2: { side: 'ally', actor: 'a_tw_n1', quick: quick.a_tw_n1 ?? [] } } }
    return ends.filter((e) => e.owner === 'gear').flatMap((e) => (e.fn({ k: g.k, state: g.state, battle, outcome: 'victory' }) ? [e.fn({ k: g.k, state: g.state, battle, outcome: 'victory' })!] : []))
  }

  for (const mode of ['net', 'meat'] as const) {
    it(`${mode === 'net' ? '網內' : '現實'}：背包 1 個、兩人都預留——開打時只有主角帶著；戰後扣 1、套得上去`, () => {
      const { g, item } = setup(1, mode)
      expect(quickTaken(g.k, g.state, 'pc', mode)).toEqual([{ item, qty: 1 }])
      expect(quickTaken(g.k, g.state, 'a_tw_n1', mode)).toEqual([])
      // 戰鬥裡主角用掉了（單位的快取格空了）；夥伴本來就沒帶
      const extras = gearEnd(g, mode, { pc: [], a_tw_n1: [] })
      const changes = extras.flatMap((x) => x.changes ?? [])
      expect(changes.filter((c) => c.op === 'item')).toEqual([{ op: 'item', id: item, qty: -1 }])
      expect(() => g.k.changes.applyAll(clone(g.state), changes)).not.toThrow()
      // 存檔裡夥伴的快取格不動（只是這一場帶不到）
      expect((g.state.actors.a_tw_n1!.ext.gear as Rec).quick).toEqual([{ item, qty: 1 }])
    })

    it(`${mode === 'net' ? '網內' : '現實'}：背包 2 個——兩人各帶一個、各用掉，戰後共扣 2，結束報告套得上`, () => {
      const { g, item } = setup(2, mode)
      expect(quickTaken(g.k, g.state, 'pc', mode)).toEqual([{ item, qty: 1 }])
      expect(quickTaken(g.k, g.state, 'a_tw_n1', mode)).toEqual([{ item, qty: 1 }])
      const changes = gearEnd(g, mode, { pc: [], a_tw_n1: [] }).flatMap((x) => x.changes ?? [])
      expect(changes.filter((c) => c.op === 'item').reduce((n, c) => n + (c.qty as number), 0)).toBe(-2)
      const after = clone(g.state)
      expect(() => g.k.changes.applyAll(after, changes)).not.toThrow()
      expect(after.inventory.find((s) => s.id === item)).toBeUndefined()
    })
  }

  it('開打時的分配照隊伍順序：主角在前；隊伍裡的人照 state.party 的順序；用不到的那幾格不佔背包', () => {
    const { g } = setup(1, 'net')
    g.state.party = ['a_tw_n1']
    // 主角不在任何位置時（沒有主角）也照 party 的順序
    expect(quickTaken(g.k, g.state, 'a_tw_n1', 'net')).toEqual([])
    g.state.pc = null
    expect(quickTaken(g.k, g.state, 'a_tw_n1', 'net')).toEqual([{ item: 'it_noise', qty: 1 }])
  })

  it('不變式：任意背包數與每人預留數，戰鬥裡全隊帶進去的同一件合計不超過背包；戰後各人用掉的合計也不超過背包', () => {
    const { g } = setup(1, 'net')
    g.state.party = ['a_tw_n1']
    fc.assert(fc.property(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }), (have, q1, q2, used1, used2) => {
      g.state.inventory = have > 0 ? [{ id: 'it_noise', qty: have }] : []
      ;(g.state.actors.pc!.ext.gear as Rec).quick = [{ item: 'it_noise', qty: q1 }]
      ;(g.state.actors.a_tw_n1!.ext.gear as Rec).quick = [{ item: 'it_noise', qty: q2 }]
      const a = quickTaken(g.k, g.state, 'pc', 'net').reduce((n, e) => n + e.qty, 0)
      const b = quickTaken(g.k, g.state, 'a_tw_n1', 'net').reduce((n, e) => n + e.qty, 0)
      expect(a + b).toBeLessThanOrEqual(have)
      expect(a).toBe(Math.min(q1, have))
      // 戰後：各人單位上剩下 帶進去的 − 用掉的
      const left = (taken: number, used: number) => (taken - Math.min(used, taken) > 0 ? [{ item: 'it_noise', qty: taken - Math.min(used, taken) }] : [])
      const changes = gearEnd(g, 'net', { pc: left(a, used1), a_tw_n1: left(b, used2) }).flatMap((x) => x.changes ?? [])
      const gone = changes.filter((c) => c.op === 'item').reduce((n, c) => n - (c.qty as number), 0)
      expect(gone).toBeLessThanOrEqual(have)
      expect(gone).toBe(Math.min(used1, a) + Math.min(used2, b))
      expect(() => g.k.changes.applyAll(clone(g.state), changes)).not.toThrow()
    }), { numRuns: 60 })
  })
})

// ===================================================================================================================
// 物品的擋：賣、拆、換零件、組裝（item.block）
// ===================================================================================================================

const SKILLS = [{ id: 'mechanics', name: '機械', attr: 'tech', desc: '機械。' }, { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }]
const cpart = (id: string, type: string, o: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const CMAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '槍店' }, { id: 'F2', at: [3, 1], mark: 'F', name: '雜貨' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const CRAFT_PACK: ContentPack = {
  id: 'fix_craft',
  content: {
    skill: SKILLS, special_map: [CMAP],
    facility_type: [{ id: 'fac_shop', name: '槍店', craft: { by: 'shop' } }, { id: 'fac_plain', name: '雜貨店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_shops'] }],
    block: [{ id: 'b_shops', district: 'd_hive', name: '店街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_shop', name: '槍店' }, F2: { type: 'fac_plain', name: '雜貨店' } } }],
    part: [cpart('pt_plate', 'plate', { stats: { armor: 2 } }), cpart('pt_plate2', 'plate', { price: 120, stats: { armor: 2 } }), cpart('pt_lining', 'lining')],
    blueprint: [{ id: 'bp_vest', kind: 'armor', name: '防彈背心', desc: '背心。', brand: 'hz', grade: 2, legal: 'free', price: 300, size: 1, weight: 1, covers: ['upper'], weight_class: 'light', armor: 1, require: [{ type: 'plate' }], optional: [] }],
    shop_type: [{ id: 't_gen', name: '雜貨店', catalog: ['armor'], buys: ['armor'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 }],
    shop: [{ id: 's_one', type: 't_gen', name: '雜貨攤', district: 'd_hive', block: 'b_shops', facility: 'F2' }],
  } as unknown as ContentPack['content'],
}

/** 測試的替身：條件 at_home（旗標 home_level 是住處的等級）。 */
const HOME: Feature = {
  id: 'home_stub',
  install(k) {
    k.conditions.register<Condition & { level_min?: number }>({
      kind: 'at_home', owner: 'home_stub', validate: () => [],
      test: (c, { state }) => typeof state.flags.home_level === 'number' && state.flags.home_level >= (c.level_min ?? 0),
    })
  },
}

describe('乙 7：物品的擋——鎖住、收起來的原本衣物不能賣、拆、換零件；解開後可以；沒有 gear 時照常', () => {
  const make = (gear: boolean) => {
    const features: Feature[] = [characterFeature, worldFeature, HOME, ...(gear ? [gearFeature] : []), tradeFeature, craftFeature]
    const { game } = makeGame({
      features, content: [CRAFT_PACK], seed: 7,
      pc: { hp: 40, attrs: { tech: 14 }, skills: { mechanics: 2, firearms: 2 } },
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 5000, cash: 500 }, flags: { home_level: 2 } } as never,
    })
    game.state.inventory.push({ id: 'bp_vest', qty: 1, data: { uid: 'pr1', parts: { plate: 'pt_plate' }, quality: 'standard', state: 'new' } })
    game.state.inventory.push({ id: 'pt_plate2', qty: 1 })
    return game
  }
  type CG = ReturnType<typeof make>
  /** 把 pr1 收進主角的收納（被一道鎖收起來）：直接寫 gear 的存檔形狀，不經過 dress 效果。 */
  const stash = (g: CG, on: boolean): void => {
    g.state.actors.pc!.ext.gear = on
      ? { worn: {}, acc: {}, carry: {}, quick: [], coat: 'open', locks: [{ id: 'd1', slots: ['upper'], put: { upper: null }, by: 'npc_boss', until: [], after: 'keep', lent: [], since: 0, seq: 1 }], stash: [{ slot: 'upper', item: 'pr1', lock: 'd1' }] }
      : { worn: {}, acc: {}, carry: {}, quick: [], coat: 'open' }
  }
  const stand = (g: CG, at: string) => { g.commit(arrive(g.k, g.state, 'b_shops', at)) }
  const BUY = { id: 's_one' }

  it('賣：收起來的擋（句子是 gear 的）、解開之後可以；別的一件（沒指名 uid 的）不受影響', () => {
    const g = make(true)
    stand(g, 'F2')
    expect(sellBlock(g.k, g.state, BUY.id, 'bp_vest', 1, 'pr1')).toBeNull()
    stash(g, true)
    const why = sellBlock(g.k, g.state, BUY.id, 'bp_vest', 1, 'pr1')
    expect(why).toContain('被收起來了')
    expect(why).toBe(itemBlock(g.k, g.state, { actor: g.state.pc, item: 'bp_vest', uid: 'pr1', use: 'sell' }))
    stash(g, false)
    expect(sellBlock(g.k, g.state, BUY.id, 'bp_vest', 1, 'pr1')).toBeNull()
  })

  it('拆：*Block、*Preview、*Draft 都擋；解開之後拆得動', () => {
    const g = make(true)
    stash(g, true)
    const why = salvageBlock(g.k, g.state, { uid: 'pr1' })!
    expect(why).toContain('被收起來了')
    expect(salvagePreview(g.k, g.state, { uid: 'pr1' }).problems).toContain(why)
    expect(reasonOf(() => salvageDraft(g.k, g.state, { uid: 'pr1' }))).toBe(why)
    stash(g, false)
    expect(salvageBlock(g.k, g.state, { uid: 'pr1' })).toBeNull()
    g.commit(salvageDraft(g.k, g.state, { uid: 'pr1' }))
    expect(g.state.inventory.some((s) => s.data?.uid === 'pr1')).toBe(false)
  })

  it('換零件：收起來的擋（預覽、Block、Draft 同一句）；解開之後可以', () => {
    const g = make(true)
    stand(g, 'F1')
    const o = { uid: 'pr1', type: 'plate', part: 'pt_plate2', maker: 'self' as const }
    expect(swapBlock(g.k, g.state, o)).toBeNull()
    stash(g, true)
    const why = swapBlock(g.k, g.state, o)!
    expect(why).toContain('被收起來了')
    expect(swapPreview(g.k, g.state, o).problems).toContain(why)
    expect(reasonOf(() => swapDraft(g.k, g.state, o))).toBe(why)
    stash(g, false)
    expect(swapBlock(g.k, g.state, o)).toBeNull()
  })

  it('組裝：指名要用的零件（有 uid 的）被擋時，那個零件放不進去，原因帶零件名；沒擋的不受影響', () => {
    const g = make(true)
    stand(g, 'F1')
    g.state.ext.craft = { known: ['bp_vest'] }
    g.state.inventory.push({ id: 'pt_plate', qty: 1, data: { uid: 'u_plate', state: 'used' } })
    const o = { blueprint: 'bp_vest', maker: 'self' as const, parts: { plate: 'u_plate' } }
    expect(assembleBlock(g.k, g.state, o)).toBeNull()
    // 這一疊零件被別的功能擋住（測試用的掛點：不用 gear，直接模擬「某個功能說動不得」）
    g.k.hooks.on('item.block', 'test_block', ({ uid }) => (uid === 'u_plate' ? '這一件被借走了，動不得。' : undefined))
    const why = assembleBlock(g.k, g.state, o)!
    expect(why).toContain('這一件被借走了，動不得。')
    expect(assemblyPreview(g.k, g.state, o).problems.join()).toContain('這一件被借走了，動不得。')
  })

  it('拿掉 gear 功能時照常：沒人回答 item.block，賣、拆、換零件都不被擋', () => {
    const g = make(false)
    stand(g, 'F2')
    expect(sellBlock(g.k, g.state, BUY.id, 'bp_vest', 1, 'pr1')).toBeNull()
    expect(salvageBlock(g.k, g.state, { uid: 'pr1' })).toBeNull()
    stand(g, 'F1')
    expect(swapBlock(g.k, g.state, { uid: 'pr1', type: 'plate', part: 'pt_plate2', maker: 'self' })).toBeNull()
  })
})

// ===================================================================================================================
// 條件的說明：tendency_tag
// ===================================================================================================================

describe('乙 10：tendency_tag 的說明句', () => {
  const lewdGame = (names: boolean) => makeGame({
    features: [characterFeature, lewdFeature], content: names ? [{ id: 'tag_names', content: { tendency_tag: [{ id: 'tag_shy', name: '害羞', axis: 'relation' }] } as unknown as ContentPack['content'] }] : [],
  }).game
  const explain = (g: ReturnType<typeof lewdGame>, c: Rec): string | null => g.k.conditions.explain({ kind: 'tendency_tag', ...c } as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('查得到傾向名用名字（有、潛伏、深、沒有各一句）；查不到用通用句，不露標籤 id', () => {
    const g = lewdGame(true)
    expect(explain(g, { tag: 'tag_shy' })).toBe('要有「害羞」的傾向')
    expect(explain(g, { tag: 'tag_shy', state: 'latent' })).toBe('要有「害羞」的傾向在心底隱隱作動')
    expect(explain(g, { tag: 'tag_shy', state: 'deep' })).toBe('要有「害羞」的傾向，而且很深')
    const unknown = explain(g, { tag: 'tag_unknown' })!
    expect(unknown).toBe('要有指定的傾向')
    expect(unknown).not.toContain('tag_unknown')
    // state: none 成立（沒有這個傾向）時不說話；不成立時說「不能有」
    expect(explain(g, { tag: 'tag_shy', state: 'none' })).toBeNull()
    g.state.actors.pc!.ext.tendency = { axes: {}, points: {}, tags: { tag_shy: 'has' } }
    expect(explain(g, { tag: 'tag_shy', state: 'none' })).toBe('不能有「害羞」的傾向')
    expect(explain(g, { tag: 'tag_shy' })).toBeNull()
  })

  it('沒有傾向標籤這個內容種類的名字表時也有通用句', () => {
    const g = lewdGame(false)
    expect(explain(g, { tag: 'tag_shy' })).toBe('要有指定的傾向')
  })
})

// 型別檢查用：確保有用到的匯入都在
void (null as unknown as Rec)
void readyOf
