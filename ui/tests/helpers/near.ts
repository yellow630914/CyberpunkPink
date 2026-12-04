// 測試用：站到某個人旁邊（NPC 站在格子上之後，當面的互動要相鄰；舊測試在互動之前先站過去；引擎的 testkit 的 meet 是同一個做法）。
// 人在不在視野裡、站哪一格要問引擎：用「另一個讀同一份存檔的引擎」（測試各自有的 oracle）算 approachOf，再用 store 的 ledger 提交 map.at。
// 那個人不在這張圖上或走不到旁邊就什麼也不做（互動照舊被引擎擋下，測試自己會看到原因）。
import type { Game } from '@engine/src'
import { approachOf } from '@engine/src'
import { personOf } from '@engine/src/testkit/people'
import type { useEngine } from '../../src/stores/engine'

type Eng = ReturnType<typeof useEngine>

export function standBeside(e: Eng, id: string, oracle: (e: Eng) => Game): void {
  const g = oracle(e)
  const who = personOf(g, id)
  if (!who || who.near) return
  const way = approachOf(g.k, g.state, who.at)
  const grid = e.world.grid()
  if (way && way.steps > 0 && grid) e.ledger([{ op: 'map.at', to: { map: grid.map, sheet: grid.sheet, x: way.to[0], y: way.to[1] } }] as never)
}
