// 驗收測試：dev/work/0km-W8a.md（現實戰鬥接上範圍的一擊）。
// 規格：dev/work/0km-plan.md 第 2 節 G3、3.1 節；COMBAT_SYSTEM 第 5 節「打相鄰幾格的武器」；dev/adr/0126 第一節。
// 核心已經有：BattleWeapon.area、areaPick、areaSlots、run.attack 的 opts.area、AREA_SPLASH_TAG（engine/src/core/battle/area.ts、run.ts、targeting.ts）。
// （已搬到 engine/tests/features/。）
//
// 新的不變式（待編號；dev/invariants.md 表外「0km-W8a」一節同文）：
//   ・（待編號）現實的射擊接上範圍：手上的武器有 area 時 picks 多列 also；run 用 areaSlots 算波及的格子交給 run.attack；打 overlay、監視射擊（auto）不波及；彈匣只扣一格。
//   ・（待編號）一槍只算一次的處理遇到被波及的那一擊（tags 帶 splash）略過：炸膛、卡彈、特殊彈作廢、abilities 的攻擊次數與每場／每回合的命中計次、攻擊的人這一邊的反應（foe_by_self）；
//     每個挨打的人各算一次的照舊：fx.on_hit、被打的人的反應、攻擊過誰的記號、掃射的壓制豁免。
//   ・（待編號）AI 拿打兩格的武器打中間的目標時自己給 also（相鄰兩格裡站著人的那一格，一樣多取號碼小的）；目標在邊上不給。

import { describe, expect, it } from 'vitest'
import type { BattleWeapon } from '../../src'
import { BattleBlocked, aiStep, performAction } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { ATTACKS_MADE } from '../../src/features/abilities/conditions'
import { combatFeature } from '../../src/features/combat'
import { testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

const dice = (...v: number[]) => [...v, ...Array(120).fill(3)]
/** 榴彈槍：重武器原型的「打相鄰兩格」，命中高、射程 1～8（距離不加減）、彈匣 1。 */
const launcher = (o: Partial<BattleWeapon> = {}): BattleWeapon => ({
  ...testWeapon('pistol', 30), id: 'gl', name: '榴彈槍', class: 'heavy', range: [1, 8], mag: { now: 1, max: 1 }, area: { cells: 2 }, ...o,
})
const dummy = () => foe('minion', { evade: 0, armor: 0, dmgMult: { hp: 1, load: 1 } })
const field = (allies: unknown[], foes: unknown[]): Arena =>
  arena(duel(allies, foes), [combatFeature], (k) => k.content.loadPack({ id: 'w8a', content: { battle_status: TEST_STATUSES } }))
const lost = (a: Arena, id: string) => {
  const u = a.battle.units[id]!
  return u.hp!.max - u.hp!.now
}
const shoot = (a: Arena) => a.k.battle.getAction('shoot')!

describe('0km-W8a：射擊接上範圍的一擊（不變式 3860～3862）', () => {
  it('手上的武器打兩格時，射擊的 picks 列出 also（核心的 areaPick）；打一格的不列', () => {
    const a = field([one({ weapons: [launcher()] })], [dummy(), dummy(), dummy()])
    const picks = shoot(a).picks!(a.run(), a.ally(1))
    expect(picks.find((p) => p.key === 'also')).toMatchObject({ kind: 'foe_slot', required: false })
    const b = field([one({ weapons: [testWeapon('pistol', 5)] })], [dummy()])
    expect(shoot(b).picks!(b.run(), b.ally(1)).some((p) => p.key === 'also')).toBe(false)
  })

  it('打第 2 格、also 選第 3 格：第 2、3 格的人都被打到，第 1 格的沒事；彈匣只扣一格', () => {
    const a = field([one({ weapons: [launcher()] })], [dummy(), dummy(), dummy()])
    const run = a.run(dice(15))
    performAction(run, a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { also: 3 } })
    expect(lost(a, 'f2')).toBeGreaterThan(0)
    expect(lost(a, 'f3')).toBe(lost(a, 'f2'))
    expect(lost(a, 'f1')).toBe(0)
    expect(a.ally(1).weapons[0]!.mag!.now).toBe(0)
  })

  it('目標在邊上（第 1 格）沒選 also：自動波及第 2 格；目標在中間沒選：擋下「要選相鄰的一格」', () => {
    const a = field([one({ weapons: [launcher()] })], [dummy(), dummy(), dummy()])
    performAction(a.run(dice(15)), a.ally(1), shoot(a), { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' } })
    expect(lost(a, 'f2')).toBeGreaterThan(0)
    const b = field([one({ weapons: [launcher()] })], [dummy(), dummy(), dummy()])
    expect(() => performAction(b.run(dice(15)), b.ally(1), shoot(b), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' } })).toThrow(BattleBlocked)
  })

  it('自然 1 的炸膛（fx.on_use）一槍只算一次：被波及的那一擊（AREA_SPLASH_TAG）不再炸一次', () => {
    const w = launcher({ ext: { fx: { on_use: { backfire: { dice: 1 } } } } })
    const a = field([one({ weapons: [w] })], [dummy(), dummy(), dummy()])
    const run = a.run(dice(1))
    performAction(run, a.ally(1), shoot(a), { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' } })
    // 第 2 格也挨了這一擊（同一顆自然 1，沒打中）
    expect(run.beats.some((b) => b.tag === 'miss' && b.data?.target === 'f2' && b.data?.area === true)).toBe(true)
    expect(run.beats.filter((b) => b.data?.backfire === true)).toHaveLength(1)
  })

  it('AI 拿打兩格的武器：射擊時自己選 also（中間的目標不會被擋），打出範圍的一擊', () => {
    const a = field([one({ evade: 0 }), one({ evade: 0 }, 2), one({ evade: 0 }, 3)], [foe('minion', { weapons: [launcher({ mag: { now: 3, max: 3 } })] })])
    const run = a.run()
    a.battle.acting = 'f1'
    for (let i = 0; i < 6 && !run.over; i++) if (!aiStep(run, a.foe(1))) break
    expect(run.beats.some((b) => (b.tag === 'hit' || b.tag === 'crit' || b.tag === 'miss') && b.data?.attacker === 'f1' && b.data?.area === true)).toBe(true)
  })

  it('AI 的 also：目標在邊上不給；在中間選站著人的那一格，一樣多選號碼小的；打一格的武器不給', () => {
    const a = field([one(), one({}, 2), one({}, 3)], [foe('minion', { weapons: [launcher()] })])
    const pick = (slot: number, u = a.foe(1)) => shoot(a).aiPick!(a.run(), u, a.battle.units[`a${slot}`]!)
    expect(pick(1)).toBeNull()
    expect(pick(2)).toEqual({ also: 1 })
    expect(pick(3)).toEqual({ also: 2 })
    a.ally(1).out = 'down' as never
    expect(pick(2)).toEqual({ also: 3 })
    const c = field([one(), one({}, 2)], [foe('minion', { weapons: [testWeapon('pistol', 5)] })])
    expect(shoot(c).aiPick!(c.run(), c.foe(1), c.ally(2))).toBeNull()
  })

  it('掃射打兩格：被波及的人也各擲一次壓制的豁免（共三個目標：主目標、被波及的）', () => {
    const w = launcher({ traits: [...testWeapon('pistol', 30).traits, 'sweep'], mag: { now: 4, max: 4 } })
    const a = field([one({ weapons: [w] })], [dummy(), dummy(), dummy()])
    const run = a.run(dice(15))
    const saved: string[] = []
    const real = run.sweepSave.bind(run)
    run.sweepSave = (t, dc, by) => (saved.push(t.id), real(t, dc, by))
    performAction(run, a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { sweep: true, also: 3 } })
    expect(saved).toEqual(['f2', 'f3'])
    expect(a.ally(1).weapons[0]!.mag!.now).toBe(2)
  })

  it('卡彈（自然 1）一槍只算一次：被波及的那一擊不再清彈匣、不再說一次卡彈', () => {
    const w = launcher({ mag: { now: 3, max: 3 }, ext: { fx: { on_use: { jam: 'natural1' } } } })
    const a = field([one({ weapons: [w] })], [dummy(), dummy(), dummy()])
    const run = a.run(dice(1))
    performAction(run, a.ally(1), shoot(a), { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' } })
    expect(run.beats.filter((b) => b.data?.jam === true)).toHaveLength(1)
    expect(a.ally(1).weapons[0]!.ext?.jammed).toBe(true)
  })

  it('on_hit 每一個打中的人各做一次（範圍的一擊也是）', () => {
    const w = launcher({ ext: { fx: { on_hit: [{ op: 'status', status: 'dazed', who: 'target' }] } } })
    const a = field([one({ weapons: [w] })], [dummy(), dummy(), dummy()])
    performAction(a.run(dice(15)), a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { also: 3 } })
    const dazed = (id: string) => a.battle.units[id]!.statuses.some((s) => s.id === 'dazed')
    expect([dazed('f1'), dazed('f2'), dazed('f3')]).toEqual([false, true, true])
  })

  it('abilities 的攻擊次數一槍只算一次（被波及的那一擊不再加）', () => {
    const a = arena(duel([one({ weapons: [launcher()] })], [dummy(), dummy(), dummy()]), [combatFeature, abilitiesFeature], (k) => k.content.loadPack({ id: 'w8a', content: { battle_status: TEST_STATUSES } }))
    performAction(a.run(dice(15)), a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { also: 3 } })
    expect(lost(a, 'f3')).toBeGreaterThan(0)
    expect(a.ally(1).uses[ATTACKS_MADE]).toBe(1)
  })
})
