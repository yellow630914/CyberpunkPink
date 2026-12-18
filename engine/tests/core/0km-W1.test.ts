// 驗收測試：0km-W1（核心）。dev/work/0km-plan.md 第 0、2、3.1～3.29、4 節；dev/adr/0126。
// 範圍攻擊（G3）、掃射的壓制（G4）、核心小擴充（G6 a～k）、被動效果的第六種 battle_status 與第七種 affinity、檢定的 at／vs／style（G10）、
// 設計圖的 fx（G12）、新狀態 S1～S43（W7）。內容用 engine/data 的 battle_statuses.json 與 weapon_classes.json，其餘是測試自帶的最小資料。
//
// 不變式 3845～3854（dev/invariants.md 表內）：
//   ・範圍的一擊只擲一顆 d20 與一份傷害骰：被波及的每一個人用同一個骰面各自比自己的迴避，傷害各自扣自己的防護；彈匣只扣一次。
//   ・範圍的一擊每一個挨打的人各發一次 attack.before、attack.after；被波及的那幾擊帶 area 與 splash 標籤，目標那一擊不帶 splash。
//   ・「到下一次攻擊」的狀態在整個範圍的一擊打完才用掉一層。
//   ・until next_hit 的狀態在被命中一次後結束，傷害被防護擋到 0 也算；被 negate 擋下的不算。
//   ・帶著 no_tags 的狀態，行動的標籤對上其中一個就做不了（blocks 寫狀態名）；performAction 也擋。
//   ・mod_tags 限定的修正，問的標籤對上其中一個才算；傷害類型的標籤是 type:<id>，近戰的一擊另帶 melee。
//   ・cannot_target_source 的狀態：帶著的人單點指定不到給他狀態的人；別人不受影響。
//   ・negate 只在 on_attacked 裡有用：那一擊照樣擲命中，打中了沒有傷害、拍子寫擋下它的狀態名。
//   ・count 的 key 以 turn: 開頭的每回合清，其餘整場；剛好等於 at 那一次做 do。
//   ・被動效果 battle_status 在開打時掛到有角色、在場上的單位身上；查不到的狀態不掛。affinity 和零件的親和同一個讀法（同一組 best）。
//   ・battle_statuses.json 有 S1～S43（第 4 節的 43 個 id），全部通過核心的內容檢查。

import { describe, expect, it } from 'vitest'
import type { BattleUnit, BattleWeapon, ContentEntry, ContentPack, Kernel } from '../../src'
import {
  AREA_SPLASH_TAG, AREA_TAG, BattleBlocked, actionCost, areaPick, areaSlots, battleStatusContentProblems, beginTurn, blueprintProblems,
  noTagsBlock, passiveProblems, productOf, shownBattle, statusRevealed, targetBlocks, weaponFromClass,
} from '../../src'
import { createKernel } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { countKey } from '../../src/features/combat/ops'
import { testWeapon } from '../../src/testkit'
import realStatuses from '../../data/rules/battle_statuses.json'
import weaponClasses from '../../data/rules/weapon_classes.json'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, one } from '../helpers/battle'

/** 骰面：給的先出，之後都是 1。 */
const dice = (...v: number[]) => [...v, ...Array(80).fill(1)]

/** 第 4 節的 43 個新狀態（編號 → id）。 */
const S: Record<string, string> = {
  S1: 'slow_move', S2: 'no_move_1', S3: 'pulled_open', S4: 'aim_first', S5: 'zero_once', S6: 'guard_up_2', S7: 'shield_share_2', S8: 'shield_share_3',
  S9: 'decoy_ready_2', S10: 'decoy_ready_3', S11: 'decoy_ready_4', S12: 'cloak_light', S13: 'evade_2', S14: 'evade_3', S15: 'probed_2', S16: 'probed_3',
  S17: 'trace_quiet_1', S18: 'trace_quiet_2', S19: 'exposed_1', S20: 'sweep_ram_2', S21: 'hymn_ward', S22: 'signal_bog', S23: 'no_stealth', S24: 'lost_track',
  S25: 'eye_dark', S26: 'gun_locked', S27: 'gun_locked_4', S28: 'limb_jam_arm', S29: 'shell_off', S30: 'hack_mark', S31: 'hack_mark_3', S32: 'regen_hp_2',
  S33: 'rush_ap_1', S34: 'free_move_first', S35: 'loyal_carrier', S36: 'free_item_once', S37: 'free_draw_once', S38: 'last_shot_aim', S39: 'craving_refund',
  S40: 'spark_edge', S41: 'chorus_focus', S42: 'chaste', S43: 'bridge_off',
}

const EXTRA: ContentPack = {
  id: 'w1_test',
  content: {
    battle_status: [
      // 防割項圈（G6-f）：被近戰打時要害門檻 +2；測試用更大的數字
      { id: 't_anti_cut', name: '防割', desc: '近戰的要害門檻 +10。', mods: { crit_margin_against: 10 }, mod_tags: { crit_margin_against: ['melee'] }, until: 'battle_end', kind: 'buff' },
      { id: 't_easy_crit', name: '弱點', desc: '要害門檻 −10。', mods: { crit_margin_against: -10 }, until: 'battle_end', kind: 'debuff' },
    ],
  },
}

/** 一把測試用的槍：命中 0、射程 1～8（距離不加減）、三顆骰、沒有固定傷害。 */
const gun = (o: Partial<BattleWeapon> = {}): BattleWeapon => ({ ...testWeapon('pistol', 0), range: [1, 8], ...o })
/** 一個好算的敵人：迴避、防護照給，生命傷害倍率 1。 */
const dummy = (evade: number, armor = 0, more: Record<string, unknown> = {}) => foe('minion', { evade, armor, dmgMult: { hp: 1, load: 1 }, ...more })

type Prep = (k: Kernel) => void
const field = (allies: unknown[], foes: unknown[], prep: Prep = () => {}): Arena =>
  arena(duel(allies, foes), [combatFeature], (k) => {
    k.content.loadPack({ id: 'real_statuses', content: { battle_status: realStatuses as unknown as ContentEntry[] } })
    k.content.loadPack(EXTRA)
    prep(k)
  })
const lost = (u: BattleUnit) => u.hp!.max - u.hp!.now

// ---- G3 範圍攻擊 ----

describe('0km-W1 G3：範圍的一擊（一顆 d20、一份傷害骰）', () => {
  it('審判型 area 2：兩個人都擲到；同一個骰面各自比迴避', () => {
    const w = gun({ area: { cells: 2 } })
    const a = field([one({ weapons: [w] })], [dummy(10), dummy(13)])
    const run = a.run(dice(12, 4, 5, 6))
    const r = run.attack(a.ally(1), a.foe(1), { area: { slots: areaSlots(w, 1) } })
    expect(r.hit).toBe(true)
    expect(r.splash).toHaveLength(1)
    const s = r.splash![0]!
    expect(s.unit).toBe('f2')
    // 同一顆 d20；f2 的迴避 13 比 12 高：沒打中
    expect(s.result.natural).toBe(r.natural)
    expect(s.result.hit).toBe(false)
    expect(lost(a.foe(1))).toBe(15)
    expect(lost(a.foe(2))).toBe(0)
  })

  it('傷害擲一次、各自扣自己的防護；彈匣只扣一次', () => {
    const w = gun({ area: { cells: 2 }, mag: { now: 2, max: 2 } })
    const a = field([one({ weapons: [w] })], [dummy(10, 0), dummy(10, 3)])
    const run = a.run(dice(12, 4, 5, 6))
    const r = run.attack(a.ally(1), a.foe(1), { area: { slots: areaSlots(w, 1) } })
    expect(r.splash![0]!.result.hit).toBe(true)
    expect(r.splash![0]!.result.raw).toBe(r.raw)
    expect(lost(a.foe(1))).toBe(15)
    expect(lost(a.foe(2))).toBe(12)
    expect(a.ally(1).weapons[0]!.mag!.now).toBe(1)
  })

  it('area 3：目標與左右兩格都打（第 2 格打第 1、3 格）', () => {
    const w = gun({ area: { cells: 3 } })
    const a = field([one({ weapons: [w] })], [dummy(10), dummy(10), dummy(10)])
    expect(areaSlots(w, 2)).toEqual([1, 3])
    expect(areaSlots(w, 1)).toEqual([2])
    const r = a.run(dice(12, 2, 2, 2)).attack(a.ally(1), a.foe(2), { area: { slots: areaSlots(w, 2) } })
    expect(r.splash!.map((x) => x.unit)).toEqual(['f1', 'f3'])
    expect([lost(a.foe(1)), lost(a.foe(2)), lost(a.foe(3))]).toEqual([6, 6, 6])
  })

  it('area 2 的相鄰一格：邊上自動、中間要選、選的要緊鄰；areaPick 列每一格與適用的目標', () => {
    const w = gun({ area: { cells: 2 } })
    expect(areaSlots(w, 1)).toEqual([2])
    expect(areaSlots(w, 2, 1)).toEqual([1])
    expect(() => areaSlots(w, 2)).toThrow(BattleBlocked)
    expect(() => areaSlots(w, 2, 4)).toThrow(BattleBlocked)
    expect(areaSlots(gun(), 2)).toEqual([])
    const a = field([one({ weapons: [w] })], [dummy(0), dummy(0)])
    const pick = areaPick(a.run(), a.ally(1), w)!
    expect(pick).toMatchObject({ key: 'also', kind: 'foe_slot', required: false })
    expect(pick.options.find((o) => o.value === 2)!.for).toEqual(expect.arrayContaining([{ side: 'foe', slot: 1 }, { unit: 'f1' }]))
    expect(areaPick(a.run(), a.ally(1), gun({ area: { cells: 3 } }))).toBeNull()
  })

  it('每一個挨打的人各一次 attack.after；被波及的帶 area 與 splash，目標那一擊不帶 splash；「到下一次攻擊」整個打完才用掉', () => {
    const seen: Array<[string, string[]]> = []
    const w = gun({ area: { cells: 2 } })
    const a = field([one({ weapons: [w] })], [dummy(10), dummy(10)], (k) => {
      k.battle.on('attack.after', 'w1_test', ({ target, opts }) => { seen.push([target.id, [...(opts.tags ?? [])]]) })
    })
    const run = a.run(dice(12, 1, 1, 1))
    expect(run.applyStatus(a.ally(1), 'aim_first')).toBe(true)
    const r = run.attack(a.ally(1), a.foe(1), { area: { slots: [2] } })
    expect(seen.map((x) => x[0])).toEqual(['f1', 'f2'])
    expect(seen[0]![1]).not.toContain(AREA_SPLASH_TAG)
    expect(seen[1]![1]).toEqual(expect.arrayContaining([AREA_TAG, AREA_SPLASH_TAG]))
    // 兩擊都吃到命中 +2（先瞄好）
    expect(r.total).toBe(14)
    expect(r.splash![0]!.result.total).toBe(14)
    expect(a.ally(1).statuses.some((s) => s.id === 'aim_first')).toBe(false)
  })

  it('重武器原型（weapon_classes 的 heavy）帶 area 2；weaponFromClass 照抄', () => {
    const heavy = (weaponClasses as Array<Record<string, unknown>>).find((c) => c.id === 'heavy')!
    expect(heavy.area).toEqual({ cells: 2 })
    const k = createKernel()
    k.content.load('weapon_class', weaponClasses as unknown as Record<string, unknown>[])
    expect(weaponFromClass(k.content, 'heavy', { hit: 0 }).area).toEqual({ cells: 2 })
    expect(() => k.content.validate('weapon_class', [{ ...heavy, area: { cells: 4 } }])).not.toThrow()
    expect(k.content.validate('weapon_class', [{ ...heavy, area: { cells: 4 } }]).join('\n')).toMatch(/area/)
  })
})

// ---- G4 掃射的壓制 ----

describe('0km-W1 G4：run.sweepSave', () => {
  it('沒過定力就壓制（給的人是 by）；過了不掛；退出的人回 null；免疫的不掛', () => {
    const a = field([one()], [dummy(0), dummy(0, 0, { tags: ['immune:suppressed'] })])
    expect(a.run(dice(2)).sweepSave(a.foe(1), 30, a.ally(1))).toEqual({ ok: false, suppressed: true })
    expect(a.foe(1).statuses.find((s) => s.id === 'suppressed')?.by).toBe('a1')
    a.foe(1).statuses = []
    expect(a.run(dice(20)).sweepSave(a.foe(1), 13, a.ally(1))).toEqual({ ok: true, suppressed: false })
    expect(a.foe(1).statuses).toEqual([])
    // G6-d：單位標籤 immune:<狀態 id>
    expect(a.run(dice(2)).sweepSave(a.foe(2), 30, a.ally(1))).toEqual({ ok: false, suppressed: false })
    a.foe(1).out = 'down'
    expect(a.run(dice(2)).sweepSave(a.foe(1), 30)).toBeNull()
  })
})

// ---- G6 ----

describe('0km-W1 G6：核心小擴充', () => {
  it('a. if: fumble：前一擊自然 1 才做', () => {
    const a = field([one({ weapons: [gun()] })], [dummy(0)])
    const list = [{ op: 'attack' }, { op: 'status', status: 'no_move_1', who: 'self', if: 'fumble' }]
    a.run(dice(5)).effects(list, { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'ability', id: 'x', name: '網線' } })
    expect(a.ally(1).statuses.some((s) => s.id === 'no_move_1')).toBe(false)
    a.run(dice(1)).effects(list, { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'ability', id: 'x', name: '網線' } })
    expect(a.ally(1).statuses.some((s) => s.id === 'no_move_1')).toBe(true)
  })

  it('b. next_hit：被命中一次就結束，傷害擋到 0 也算（客服窗 III：第一次感載 0、第二次照算）', () => {
    const stun = { ...testWeapon('stun', 30), range: [1, 8] as [number, number] }
    const a = field([one({ evade: 0 })], [foe('minion', { weapons: [stun] })])
    const run = a.run(dice(10, 3, 3, 3, 10, 3, 3, 3))
    run.applyStatus(a.ally(1), 'zero_once')
    expect(a.ally(1).statuses.find((s) => s.id === 'zero_once')?.until).toEqual({ at: 'hit' })
    run.attack(a.foe(1), a.ally(1), { critMargin: 99 })
    expect(a.ally(1).load!.now).toBe(0)
    expect(a.ally(1).statuses.some((s) => s.id === 'zero_once')).toBe(false)
    run.attack(a.foe(1), a.ally(1), { critMargin: 99 })
    expect(a.ally(1).load!.now).toBeGreaterThan(0)

    // 防護擋到 0 也結束
    const b = field([one({ evade: 0, armor: 99 })], [foe('minion', { weapons: [{ ...testWeapon('pistol', 30), range: [1, 8] }] })])
    const r2 = b.run(dice(10))
    r2.applyStatus(b.ally(1), 'zero_once')
    const hit = r2.attack(b.foe(1), b.ally(1))
    expect(hit.hit).toBe(true)
    expect(hit.dealt).toBe(0)
    expect(b.ally(1).statuses.some((s) => s.id === 'zero_once')).toBe(false)
  })

  it('c. no_tags：鎖槍中不能射擊（選單與 performAction 都擋），近戰照做', () => {
    const a = field([one({ weapons: [gun()] })], [dummy(0)])
    const run = a.run()
    run.applyStatus(a.ally(1), 'gun_locked')
    const shoot = a.k.battle.getAction('shoot')!
    expect(noTagsBlock(run, a.ally(1), shoot)).toBe(`${a.ally(1).name}槍被鎖住中，不能射擊。`)
    expect(noTagsBlock(run, a.ally(1), a.k.battle.getAction('melee')!)).toBeNull()
  })

  it('d. 狀態免疫：單位標籤 immune:<id> 時 status 效果不掛', () => {
    const a = field([one()], [dummy(0, 0, { tags: ['immune:eye_dark'] })])
    expect(a.run().applyStatus(a.foe(1), 'eye_dark')).toBe(false)
    expect(a.run().applyStatus(a.foe(1), 'slow_move')).toBe(true)
  })

  it('e. 公式的 layers（落點那個人的餘韻）與 my_layers（做的人的）', () => {
    const a = field([one()], [dummy(0)])
    a.foe(1).layers = 2
    a.ally(1).layers = 1
    const src = { kind: 'ability', id: 'x', name: '共振' } as const
    a.run(dice(3)).effects([{ op: 'load', amount: '1d6+layers*2', exact: true }], { user: a.ally(1), target: { unit: 'f1' }, source: src })
    expect(a.foe(1).load!.now).toBe(7)
    a.run(dice()).effects([{ op: 'load', amount: 'my_layers', exact: true }], { user: a.ally(1), target: { unit: 'f1' }, source: src })
    expect(a.foe(1).load!.now).toBe(8)
    expect(a.k.battle.effectProblems([{ op: 'load', amount: '2d6+layers*3' }])).toEqual([])
    expect(a.k.battle.effectProblems([{ op: 'load', amount: 'layersd6' }])).toEqual([])
  })

  it('f. damage_taken：被打的人受到的傷害固定 +N（合唱的焦點）；crit_margin_against 帶 melee 只對近戰', () => {
    const a = field([one({ weapons: [gun()] })], [dummy(0), dummy(0)])
    const run = a.run(dice(4, 2, 2, 2, 4, 2, 2, 2))
    run.applyStatus(a.foe(2), 'chorus_focus', { by: a.ally(1) })
    expect(run.attack(a.ally(1), a.foe(1)).raw).toBe(6)
    expect(run.attack(a.ally(1), a.foe(2)).raw).toBe(7)

    const knife = { ...testWeapon('knife', 0) }
    const b = field([one({ weapons: [gun(), knife] })], [dummy(0, 0, { statuses: [] })])
    const r = b.run(dice(10, 1, 1, 1, 1, 10, 1, 1, 1, 1))
    r.applyStatus(b.foe(1), 't_anti_cut')
    // 槍：差 10 照常要害；刀（近戰）：門檻 +10，不是要害
    expect(r.attack(b.ally(1), b.foe(1), { weapon: b.ally(1).weapons[0]! }).crit).toBe(true)
    expect(r.attack(b.ally(1), b.foe(1), { weapon: knife }).crit).toBe(false)
  })

  it('g. 傷害類型標籤：聖歌庇護只減快感的感載；火花只加神經與快感的傷害', () => {
    const a = field([one()], [dummy(0)])
    const run = a.run()
    run.applyStatus(a.ally(1), 'hymn_ward')
    expect(run.addLoad(a.ally(1), 10, a.foe(1), { of: 'pleasure' })).toBe(5)
    expect(run.addLoad(a.ally(1), 10, a.foe(1), { of: 'neural' })).toBe(10)

    const stun = { ...testWeapon('stun', 0), range: [1, 8] as [number, number] }
    const b = field([one({ weapons: [gun(), stun] })], [dummy(0), dummy(0)])
    const r = b.run(dice(4, 2, 2, 2, 4, 2, 2, 2))
    r.applyStatus(b.ally(1), 'spark_edge')
    expect(r.attack(b.ally(1), b.foe(1), { weapon: b.ally(1).weapons[0]! }).raw).toBe(6)
    expect(r.attack(b.ally(1), b.foe(2), { weapon: stun }).raw).toBe(8)
  })

  it('h. count：整場一次、每回合第二次（turn: 開頭每回合清）', () => {
    const a = field([one()], [dummy(0)])
    const src = { kind: 'item', id: 'x', name: '入門手槍' } as const
    const once = [{ op: 'count', key: 'starter_free', at: 1, do: [{ op: 'ap', amount: 1, over_cap: true, who: 'self' }] }]
    const ap0 = a.ally(1).ap.now
    a.run().effects(once, { user: a.ally(1), source: src })
    a.run().effects(once, { user: a.ally(1), source: src })
    expect(a.ally(1).ap.now).toBe(ap0 + 1)
    expect(a.ally(1).uses[countKey('starter_free')]).toBe(2)

    const second = [{ op: 'count', key: 'turn:barrage', at: 2, do: [{ op: 'ap', amount: 1, over_cap: true, who: 'self' }] }]
    const run = a.run()
    run.effects(second, { user: a.ally(1), source: src })
    expect(a.ally(1).ap.now).toBe(ap0 + 1)
    run.effects(second, { user: a.ally(1), source: src })
    expect(a.ally(1).ap.now).toBe(ap0 + 2)
    run.effects(second, { user: a.ally(1), source: src })
    expect(a.ally(1).ap.now).toBe(ap0 + 2)
    expect(countKey('turn:barrage')).toBe('turn:count:barrage')
    beginTurn(run, a.ally(1))
    expect(a.ally(1).uses['turn:count:barrage']).toBeUndefined()
    expect(a.ally(1).uses['count:starter_free']).toBe(2)
    expect(a.k.battle.effectProblems([{ op: 'count', key: 'k', do: [] }]).join('\n')).toMatch(/do/)
    expect(a.k.battle.effectProblems([{ op: 'count', key: 'k', who: 'self', do: [{ op: 'ap', amount: 1 }] }]).join('\n')).toMatch(/who/)
  })

  it('i. 單一目標看穿：帶 revealed 標籤的狀態，那一個人照實給畫面', () => {
    const a = field([one()], [dummy(0), dummy(0)])
    a.run().applyStatus(a.foe(1), 'probed_2', { by: a.ally(1) })
    expect(statusRevealed(a.k.content, a.foe(1))).toBe(true)
    expect(statusRevealed(a.k.content, a.foe(2))).toBe(false)
    const shown = shownBattle(a.battle, 'ally', undefined, (u) => statusRevealed(a.k.content, u))
    expect(shown.units.f1!.hidden).toBeUndefined()
    expect(shown.units.f1!.statuses.map((s) => s.id)).toContain('probed_2')
    expect(shown.units.f2!.hidden).toBe(true)
  })

  it('j. cannot_target_source：跟丟的人單點指定不到給狀態的人，別人照打', () => {
    const a = field([one()], [dummy(0), dummy(0)])
    const run = a.run()
    run.applyStatus(a.ally(1), 'lost_track', { by: a.foe(1) })
    expect(targetBlocks(run, a.ally(1), a.foe(1)).join('')).toMatch(/跟丟/)
    expect(targetBlocks(run, a.ally(1), a.foe(2))).toEqual([])
  })

  it('k. negate：誘餌在 on_attacked 裡讓這一擊不算（命中骰之前）；IV 成了再打攻擊的人 2d6 感載', () => {
    const w = { ...testWeapon('pistol', 30), range: [1, 8] as [number, number] }
    const a = field([one({ evade: 0 })], [foe('minion', { weapons: [w] })])
    const run = a.run(dice(1, 15, 3, 3, 3))
    run.applyStatus(a.ally(1), 'decoy_ready_2')
    const r = run.attack(a.foe(1), a.ally(1))
    expect(r).toMatchObject({ hit: true, negated: true, negatedBy: '誘餌待命' })
    expect(lost(a.ally(1))).toBe(0)
    expect(run.beats.some((b) => b.data?.negated_by === '誘餌待命')).toBe(true)
    expect(a.ally(1).statuses.some((s) => s.id === 'decoy_ready_2')).toBe(false)
    // 沒抽中照打
    const b = field([one({ evade: 0 })], [foe('minion', { weapons: [w] })])
    const rb = b.run(dice(3, 15, 3, 3, 3))
    rb.applyStatus(b.ally(1), 'decoy_ready_2')
    expect(rb.attack(b.foe(1), b.ally(1)).negated).toBeUndefined()
    expect(lost(b.ally(1))).toBeGreaterThan(0)
    // IV：成了，攻擊的人受 2d6 感載
    const c = field([one({ evade: 0 })], [foe('minion', { weapons: [w] })])
    const rc = c.run(dice(1, 3, 3, 15, 3, 3, 3))
    rc.applyStatus(c.ally(1), 'decoy_ready_4')
    expect(rc.attack(c.foe(1), c.ally(1)).negated).toBe(true)
    expect(c.foe(1).load!.now).toBe(6)
    // 不在 on_attacked 裡：last.ok 是 false、什麼都不做
    expect(a.run(dice(1)).effects([{ op: 'negate' }], { user: a.ally(1), source: { kind: 'ability', id: 'x', name: 'x' } }).ok).toBe(false)
  })
})

// ---- 「免費」與帶標籤的行動點 ----

describe('0km-W1：action_ap 帶標籤（mod_tags 對上其中一個）', () => {
  it('義臂卡住：射擊、近戰、換彈多 1，換位不變；換位不花行動點只管換位', () => {
    const a = field([one({ weapons: [gun()] })], [dummy(0)])
    const run = a.run()
    const u = a.ally(1)
    const cost = (id: string) => actionCost(run, u, a.k.battle.getAction(id)!).ap
    const base = { shoot: cost('shoot'), reload: cost('reload'), move: cost('move'), swap: cost('swap') }
    run.applyStatus(u, 'limb_jam_arm')
    expect(cost('shoot')).toBe(base.shoot + 1)
    expect(cost('reload')).toBe(base.reload + 1)
    expect(cost('move')).toBe(base.move)
    run.applyStatus(u, 'free_move_first')
    expect(cost('move')).toBe(0)
    expect(cost('swap')).toBe(base.swap)
  })
})

// ---- G10 ----

describe('0km-W1 G10：被動效果 battle_status、affinity；檢定的 at、vs、style', () => {
  it('battle_status：開打時掛到有角色的單位身上；查不到的狀態不掛', () => {
    const a = field([one({ actor: 'pc' }), one({}, 2)], [dummy(0)], (k) => {
      k.passives.register('w1_test', 'gear', (_s, actor) => (actor === 'pc' ? [{ battle_status: 'aim_first' }, { battle_status: 'no_such_status' }, { battle_status: 'trace_quiet_1', turns: 2 }] : []))
    })
    expect(a.ally(1).statuses.map((s) => s.id)).toEqual(['aim_first', 'trace_quiet_1'])
    expect(a.ally(1).statuses[1]!.until).toMatchObject({ turns: 2 })
    expect(a.ally(2).statuses).toEqual([])
  })

  it('格式：battle_status 不收 amount；turns 要是 1 以上；affinity 要是四類之一；check 的 at、vs 陣列、style', () => {
    const k = createKernel([combatFeature])
    expect(passiveProblems(k, { battle_status: 'aim_first', turns: 2 })).toEqual([])
    expect(passiveProblems(k, { battle_status: 'aim_first', amount: 1 }).join('')).toMatch(/amount/)
    expect(passiveProblems(k, { battle_status: 'aim_first', turns: 0 }).join('')).toMatch(/turns/)
    expect(passiveProblems(k, { affinity: 'social', amount: 1 })).toEqual([])
    expect(passiveProblems(k, { affinity: 'magic', amount: 1 }).join('')).toMatch(/affinity/)
    expect(passiveProblems(k, { check: { at: ['kabuki'] }, amount: 1 })).toEqual([])
    expect(passiveProblems(k, { check: { vs: ['authority'], skills: ['negotiate'] }, amount: 1 })).toEqual([])
    expect(passiveProblems(k, { check: { at: [] }, amount: 1 }).join('')).toMatch(/at/)
  })

  it('檢定：at 看 place:<地區>、vs 陣列看 target:<標籤>；affinity 和零件的親和同一組（不疊）', () => {
    const k = createKernel([combatFeature])
    const state = { actors: { pc: {} } } as never
    k.passives.register('w1_test', 'gear', () => [
      { check: { at: ['kabuki'] }, amount: 2, label: '主場' },
      { check: { vs: ['authority'], skills: ['negotiate'] }, amount: 3, label: '對條子' },
      { affinity: 'social', amount: 1, label: '親和' },
      { affinity: 'social', amount: 2, label: '親和大' },
    ])
    const parts = (skill: string, tags: string[]) => k.passives.checkParts(state, 'pc', { skill: skill as never, tags }).map((p) => p.label)
    expect(parts('perform', ['place:kabuki'])).toEqual(['主場'])
    expect(parts('perform', ['place:docks'])).toEqual([])
    expect(parts('negotiate', ['target:authority'])).toEqual(['對條子', '親和大'])
    expect(parts('negotiate', [])).toEqual(['親和大'])
    expect(parts('interface', [])).toEqual([])
  })
})

// ---- G12 ----

describe('0km-W1 G12：設計圖的 fx', () => {
  it('設計圖的 fx 合進成品（放在零件之前）；格式不對擋下', () => {
    const k = createKernel()
    const bp = { id: 'bp_short', kind: 'weapon', name: '短管', desc: '一張設計圖。', brand: 'hz', grade: 2, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], class: 'pistol', carry: 'side', fx: { on_use: { backfire: { dice: 1 } }, hit: 1 } }
    expect(blueprintProblems(bp)).toEqual([])
    expect(blueprintProblems({ ...bp, fx: { hit: 'x' } }).join('')).toMatch(/fx/)
    k.content.load('blueprint', [bp])
    expect(productOf(k.content, 'bp_short')?.fx).toEqual({ on_use: { backfire: { dice: 1 } }, hit: 1 })
  })
})

// ---- W7 ----

describe('0km-W1 W7：新狀態 S1～S43', () => {
  it('第 4 節的 43 個 id 都在，全部通過核心的內容檢查', () => {
    const ids = new Set((realStatuses as Array<{ id: string }>).map((e) => e.id))
    expect(Object.values(S).filter((id) => !ids.has(id))).toEqual([])
    const a = field([one()], [dummy(0)])
    expect(battleStatusContentProblems(a.k)).toEqual([])
  })

  it('光學迷彩換成實際的行動標籤（item、net_script）；輕的換位也解除；現形抵掉迷彩', () => {
    const rows = Object.fromEntries((realStatuses as Array<{ id: string; breaks_on?: string[] }>).map((e) => [e.id, e]))
    expect(rows.cloaked!.breaks_on).toEqual(['attack', 'item', 'net_script'])
    expect(rows.cloak_light!.breaks_on).toEqual(['attack', 'item', 'net_script', 'move'])
    const a = field([one()], [dummy(0)])
    const run = a.run()
    run.applyStatus(a.foe(1), 'cloaked')
    run.applyStatus(a.foe(1), 'no_stealth')
    expect(a.foe(1).statuses.map((s) => s.id)).not.toContain('cloaked')
  })
})
