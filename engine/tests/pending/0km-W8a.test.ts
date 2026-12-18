// 驗收測試（給下游，做完之前照預期失敗）：dev/work/0km-W8a.md（現實戰鬥接上範圍的一擊）。
// 規格：dev/work/0km-plan.md 第 2 節 G3、3.1 節；COMBAT_SYSTEM 第 5 節「打相鄰幾格的武器」；dev/adr/0126 第一節。
// 核心已經有：BattleWeapon.area、areaPick、areaSlots、run.attack 的 opts.area、AREA_SPLASH_TAG（engine/src/core/battle/area.ts、run.ts、targeting.ts）。
// 做完之後把這個檔搬到 engine/tests/features/。

import { describe, expect, it } from 'vitest'
import type { BattleWeapon } from '../../src'
import { BattleBlocked, aiStep, performAction } from '../../src'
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
  return u.hp.max - u.hp.now
}
const shoot = (a: Arena) => a.k.battle.getAction('shoot')!

describe('0km-W8a：射擊接上範圍的一擊', () => {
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
    expect(run.beats.some((b) => (b.tag === 'hit' || b.tag === 'miss') && b.data?.attacker === 'f1' && b.data?.area === true)).toBe(true)
  })
})
