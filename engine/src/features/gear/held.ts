// L6 裝備：一個人身上帶著哪幾把武器（待修 0hm；給 AI 的請求用：主角空手，正文卻寫「槍還在掌心」；隊友沒盾，正文寫「把盾往前壓」）。
// 讀的是攜帶格（主武器、副武器、近戰）裡真的在背包裡的武器，和帶進現實戰鬥的是同一份（battle.ts 的 loadout：被別的功能佔掉的格不算）；
// 一把都沒有，戰鬥裡就是空手。純讀。

import type { GameState, Kernel } from '../../core'
import { CARRY_NAMES, gearOf } from './model'
import type { CarrySlot } from './model'
import { carriedWeapons, slotsTaken } from './numbers'

/** 一把帶著的武器：名字（設計圖的名字）與攜帶格。 */
export interface HeldWeapon {
  name: string
  slot: CarrySlot
  /** 攜帶格的名字（主武器、副武器、近戰） */
  slotName: string
}

/** 這個人帶著的武器，照攜帶格的順序（主武器、副武器、近戰）；沒有角色、沒有帶是空陣列。 */
export function heldOf(k: Kernel, state: GameState, actor: string): HeldWeapon[] {
  if (!Object.hasOwn(state.actors, actor)) return []
  const taken = new Set(slotsTaken(k, state, actor).map((t) => t.slot))
  return carriedWeapons(k, state, gearOf(state, actor))
    .filter((w) => !taken.has(w.slot))
    .map((w) => ({ name: w.bp.name, slot: w.slot as CarrySlot, slotName: CARRY_NAMES[w.slot as CarrySlot] }))
}
