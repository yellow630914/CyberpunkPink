// L5 戰鬥：範圍攻擊的格子（0km-W1 G3，dev/adr/0126）。現實、內海、機甲共用。
//
//   BattleWeapon.area  { cells: 2 }：目標那一格與左右其中一格（玩家選 pick.also；目標在邊上就只有一個選項，沒選自動用它）
//                      { cells: 3 }：目標那一格與左右兩格（不用選）
//   areaPick           行動的 picks 列這個（cells 2 才有）：選項是每一格，for 寫「目標在哪一格時這個選項適用」（相鄰的那幾格）
//   areaSlots          行動的 run 用它算出要波及的格（不含目標那一格），交給 run.attack 的 opts.area
//
// 核心只算格子與打；哪個行動用（射擊、內海的攻擊、構裝體、快駭）由功能自己接（W8a、W3）。

import type { BattleSide, BattleTarget, BattleUnit, BattleWeapon } from '../types'
import { BATTLE_SLOTS } from '../types'
import { BattleBlocked } from './act'
import { unitAt } from './field'
import type { BattlePick, BattleView } from './registry'

/** 選相鄰一格的 pick 的鍵（投擲物、範圍武器、who: area 的效果共用）。 */
export const ALSO_PICK = 'also'

/**
 * 目標那一格旁邊選的一格（pick.also）：沒選時目標在邊上（第 1 格或最後一格）就用唯一的那一格，在中間就擋（要選）；
 * 選了的要是緊鄰目標的一格。原本是 features/combat/schema.ts 的 adjacentPick，搬到核心（0km-W1 G3）。
 */
export function adjacentSlot(also: unknown, slot: number): number {
  if (also === undefined) {
    if (slot === 1) return 2
    if (slot === BATTLE_SLOTS) return BATTLE_SLOTS - 1
    throw new BattleBlocked(['要選相鄰的一格。'])
  }
  if (typeof also !== 'number' || !Number.isInteger(also) || also < 1 || also > BATTLE_SLOTS || Math.abs(also - slot) !== 1) throw new BattleBlocked(['要選緊鄰目標的一格。'])
  return also
}

/**
 * 這一把打 slot 那一格時，另外要波及的格（不含 slot 本身，由小到大）：沒有 area 是空的；cells 2 是 adjacentSlot(also, slot)；
 * cells 3 是左右兩格（超出戰場的不算）。also 不合格時丟 BattleBlocked（cells 2 才看）。
 */
export function areaSlots(w: Pick<BattleWeapon, 'area'> | undefined, slot: number, also?: unknown): number[] {
  if (!w?.area || slot < 1) return []
  if (w.area.cells === 3) return [slot - 1, slot + 1].filter((s) => s >= 1 && s <= BATTLE_SLOTS)
  return [adjacentSlot(also, slot)]
}

/**
 * 行動的 picks 列的「波及哪一格」（cells 2 的武器才有；沒有回傳 null）：kind 是那一方的格（foe_slot 或 ally_slot），不一定要選（在邊上只有一格可選）。
 * 每個選項的 for 是「這一步的目標是誰時這一格適用」：緊鄰它的格（照格子指定的行動），與站在那幾格的人（指定人的行動：射擊、內海的攻擊）。
 * side 是挨打的那一方（預設是攻擊的人的對面）。
 */
export function areaPick(view: Pick<BattleView, 'battle'>, attacker: Pick<BattleUnit, 'side'>, w: Pick<BattleWeapon, 'area'> | undefined, side: BattleSide = attacker.side === 'ally' ? 'foe' : 'ally'): BattlePick | null {
  if (w?.area?.cells !== 2) return null
  const options = Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1).map((slot) => {
    const near = [slot - 1, slot + 1].filter((s) => s >= 1 && s <= BATTLE_SLOTS)
    const people = near.flatMap((s) => {
      const u = unitAt(view.battle, side, s)
      return u ? [{ unit: u.id } as BattleTarget] : []
    })
    return { value: slot, label: `第 ${slot} 格`, blocks: [] as string[], at: { side, slot } as BattleTarget, for: [...near.map((s) => ({ side, slot: s }) as BattleTarget), ...people] }
  })
  return { key: ALSO_PICK, label: '一起波及的相鄰一格', kind: side === attacker.side ? 'ally_slot' : 'foe_slot', required: false, options }
}
