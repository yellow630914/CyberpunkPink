// 替別人換衣、脫衣、染色要「人在場」（工單 0li-A；玩家反饋：不在身邊的人也能被脫衣、換衣）。
// 在場＝在隊上（state.party，同行），或和主角在同一處（格子圖上站在同一張圖：同一街區、同一間店內）。
// 主角自己永遠在場。主角不在格子圖上（過場）查不出誰在哪，不擋（沒有位置資料就不亂擋人）。
// 純函式：不改狀態。換衣、脫衣（equip.ts）與染色（dye.ts）共用這一條，畫面只顯示它回的原因。

import type { GameState, Kernel } from '../../core'
import { gridHere, gridPeople } from '../../core'

const PRONOUN: Record<string, string> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }

/** 不能替 actor 動手的原因（「她不在你身邊。」）；在場、是主角本人、或查不出位置是 null。 */
export function reachBlock(k: Kernel, state: GameState, actor: string): string | null {
  if (actor === state.pc || state.party.includes(actor)) return null
  if (!state.actors[actor]) return null
  if (gridHere(k, state) === null) return null
  if (gridPeople(k, state).some((p) => p.id === actor)) return null
  const who = PRONOUN[String(state.actors[actor]!.gender ?? '')] ?? '對方'
  return `${who}不在你身邊。`
}
