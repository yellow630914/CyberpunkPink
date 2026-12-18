// L6 功能 drugs 的追蹤度起跳（0km-W13；ITEMS 4.2 節「白澤」「靜音」：在崑崙／夜鶯的子網裡，追蹤度從 +10 開始）。
// 回答 features/netrun 宣告的掛點 netrun.trace_mod（義體的回報後門也是回答它）：只答 when 是 start 的，回傳 { add }；之後每一次上升（rise）藥不動。
// 藥的資料寫 drug.trace_mod: [{ faction?, start }]；生效中的藥才算（liveDrugs；沒有橋的人吃 needs_bridge 的藥不算），隊上每個人各算各的，加起來。不 import netrun。

import type { ActorId, GameState, Kernel } from '../../core'
import { drugDef, isUnbridged, liveDrugs } from './model'

export function traceStartAnswer(k: Kernel, state: GameState, party: ActorId[], faction: string | undefined, when: 'start' | 'rise'): { add: number } | undefined {
  if (when !== 'start') return undefined
  let add = 0
  for (const actor of party) {
    if (!state.actors[actor]) continue
    const unbridged = isUnbridged(state, actor)
    for (const id of liveDrugs(state, actor)) {
      const def = drugDef(k, id)
      if (!def?.trace_mod || (def.needs_bridge && unbridged)) continue
      for (const r of def.trace_mod) if (r.faction === undefined || r.faction === faction) add += r.start
    }
  }
  return add !== 0 ? { add } : undefined
}
