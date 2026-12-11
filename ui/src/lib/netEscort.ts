import { battleEscortOf } from '@engine/src'
import type { BattleState } from '@engine/src'

/**
 * 內海戰鬥開場的帶潛說明（0ho②；CYBERSPACE 2.3 節「被帶潛」）：引擎把這一場的帶潛寫在 origin.ext.escort（{ by, to }），
 * 畫面只把它念出來：誰帶誰潛、借來的構裝槽只在這一場算數。名字是戰場上單位的名字（沒有就寫「隊友」）。沒有帶潛是 null。
 * 不算規則：借幾槽、裝什麼都是引擎在 unit.ready 做的（features/deck/escort.ts）。
 */
export function escortNote(battle: Pick<BattleState, 'origin' | 'units'> | null | undefined): string | null {
  const e = battleEscortOf(battle?.origin)
  if (!battle || !e) return null
  const who = e.to.map((id) => Object.values(battle.units).find((u) => u.actor === id)?.name ?? '隊友')
  return `${e.by}帶${who.join('、')}潛：借來的構裝槽只在這一場算數，打完就還。`
}
