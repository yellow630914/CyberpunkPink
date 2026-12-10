// L6 裝備：身上沒穿的部分（0fz；dev/work/0fz-naked-prose.md）。
// 「現在穿著」只列穿著的東西，全裸時整行是空的、寫正文的 AI 沒有東西可以照，就自己補衣服（0ei 重驗：全裸 4/4 寫回百褶裙、外套、襪子、樂福鞋）。
// 這裡回答的是事實：這個人現在有沒有穿東西、看得到的地方少了哪幾樣。給外殼（shell/ai/people.ts 的 wearFor）寫成「全裸」「沒穿上衣、下裝、鞋」這種句子，
// 不是規則句；名字都是遊戲狀態的事實，不篩選、不改寫。
//   naked  穿著格（頭、面、上身、下身、外套、護甲、手、鞋、內衣、內褲）一件都沒有。飾品（頸、腿、通用）不算衣物。
//   bare   有穿一些東西時，看得到的地方沒穿的：上衣（上身格空著、而且沒被外套蓋住；內衣也沒穿時寫「上衣與內衣」）、
//          下裝（同理，「下裝與內褲」）、鞋。被扣上的外套蓋住的上身與下身看不到，不列；頭、面、手、頸、腿等配件本來就可以沒有，不列。
// 只讀狀態。

import type { ActorId, GameState, Kernel } from '../../core'
import { coveredSlots } from './look'
import { gearOf, wornPieces } from './model'

export interface BareView {
  /** 一件衣物都沒穿（全裸） */
  naked: boolean
  /** 有穿東西時，看得到的地方沒穿的（「上衣」「上衣與內衣」「下裝」「下裝與內褲」「鞋」，照這個順序）；全裸時是空的 */
  bare: string[]
}

export function bareOf(k: Kernel, state: GameState, actor: ActorId): BareView {
  const g = gearOf(state, actor)
  const pieces = wornPieces(k, state, g)
  if (pieces.length === 0) return { naked: true, bare: [] }
  const on = new Set(pieces.flatMap((p) => p.slots))
  const covered = coveredSlots(k, state, actor)
  const bare: string[] = []
  if (!on.has('upper') && !covered.has('upper')) bare.push(on.has('underwear_top') ? '上衣' : '上衣與內衣')
  if (!on.has('lower') && !covered.has('lower')) bare.push(on.has('underwear_bottom') ? '下裝' : '下裝與內褲')
  if (!on.has('shoes')) bare.push('鞋')
  return { naked: false, bare }
}
