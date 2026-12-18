// 驗收測試（給下游，做完之前照預期失敗）：dev/work/0km-W3.md（內海的攻擊接上範圍的一擊與掃射）。
// 規格：dev/work/0km-plan.md 第 2 節 G3、G4，3.1、3.2 節；COMBAT_SYSTEM 第 5 節「打相鄰幾格的武器」；dev/adr/0126 第一、二節。
// 核心已經有：BattleWeapon.area、areaPick、areaSlots、run.attack 的 opts.area、run.sweepSave（engine/src/core/battle/area.ts、run.ts）。
// 做完之後把這個檔搬到 engine/tests/features/。

import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleUnit, BattleWeapon } from '../../src'
import { BattleRun as Run, clone, performAction, wielded } from '../../src'
import { fixDice, makeNetBattleGame } from '../../src/testkit'

const dice = (...v: number[]) => [...v, ...Array(160).fill(3)]

function setup(patch: Partial<BattleWeapon>, d: number[]) {
  const { game: g } = makeNetBattleGame()
  const run: BattleRun = fixDice(new Run(g.k, g.state, clone(g.state.battle!)), d)
  const pc = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
  pc.wield = 0
  pc.weapons[0] = { ...wielded(pc)!, ...patch }
  if (pc.pools.ram) pc.pools.ram.now = pc.pools.ram.max
  pc.ap.now = pc.ap.max
  const foes = Object.values(run.battle.units).filter((u) => u.side === 'foe' && !u.out).sort((a, b) => a.slot - b.slot)
  return { g, run, pc, foes }
}
const strikes = (run: BattleRun, target: BattleUnit) => run.beats.filter((b) => (b.tag === 'hit' || b.tag === 'miss') && b.data?.target === target.id)

describe('0km-W3：內海的攻擊（net_attack）接上範圍的一擊', () => {
  it('手上的武器構裝打兩格時，net_attack 的 picks 列出 also', () => {
    const { g, run, pc } = setup({ area: { cells: 2 } }, dice(19))
    const picks = g.k.battle.getAction('net_attack')!.picks!(run, pc)
    expect(picks.find((p) => p.key === 'also')).toMatchObject({ kind: 'foe_slot', required: false })
  })

  it('打第 2 格、also 選第 3 格：兩個人都挨到這一擊（同一顆 d20），被波及的那一擊算範圍', () => {
    const { g, run, pc, foes } = setup({ area: { cells: 2 } }, dice(19))
    const [, f2, f3] = foes
    performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: f2!.id }, { action: 'net_attack', target: { unit: f2!.id }, pick: { also: f3!.slot } })
    expect(strikes(run, f2!)).toHaveLength(1)
    expect(strikes(run, f3!)).toHaveLength(1)
    expect(strikes(run, f3!)[0]!.data?.area).toBe(true)
    expect(strikes(run, f3!)[0]!.roll?.natural).toBe(19)
  })

  it('打三格的構裝（終極碼）：目標與左右兩格都挨到，不用選', () => {
    const { g, run, pc, foes } = setup({ area: { cells: 3 } }, dice(19))
    const [f1, f2, f3] = foes
    performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: f2!.id }, { action: 'net_attack', target: { unit: f2!.id } })
    for (const f of [f1!, f2!, f3!]) expect(strikes(run, f), f.id).toHaveLength(1)
  })
})

describe('0km-W3：內海的掃射（洗版機；G4 的 run.sweepSave）', () => {
  it('武器構裝帶 sweep 特性：net_attack 列出 sweep；掃射之後目標過定力，沒過被壓制（給的人是攻擊的人）', () => {
    const { g, run, pc, foes } = setup({ traits: ['sweep'] }, dice(19))
    const def = g.k.battle.getAction('net_attack')!
    expect(def.picks!(run, pc).some((p) => p.key === 'sweep')).toBe(true)
    const t = foes[0]!
    performAction(run, pc, def, { unit: t.id }, { action: 'net_attack', target: { unit: t.id }, pick: { sweep: true } })
    expect(run.beats.some((b) => b.tag === 'hit' && b.data?.target === t.id)).toBe(true)
    expect(t.statuses.find((s) => s.id === 'suppressed')?.by).toBe(pc.id)
  })
})
