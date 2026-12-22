// 走進新的地方：草稿把人帶到哪、是不是新的地方、到了之後的狀態（寫正文讀這一份；不變式 4393、4399）。
import type { Kernel } from '../core/kernel'
import type { GameState, ReportDraft, ReportLocation } from '../core/types'
import { clone } from '../core/util/clone'

/** 草稿最後把人帶到哪（最後一個 location 變更）；沒有動位置是 null。 */
export function destination(draft: Pick<ReportDraft, 'changes'>): ReportLocation | null {
  for (let i = draft.changes.length - 1; i >= 0; i--) {
    const c = draft.changes[i] as { op: string; to?: unknown }
    if (c.op === 'location' && c.to && typeof c.to === 'object') return c.to as ReportLocation
  }
  return null
}

/**
 * 走進新的地方（AI_TASKS 3.2 節第 3 步「只在走進新的街區或設施時寫」）：草稿把人帶到另一區、另一個街區或另一個設施。
 * 從設施走回同一個街區、在同一個街區裡走動、搭車還沒到站，都不算。
 */
export function entersNewPlace(state: GameState, draft: ReportDraft): boolean {
  const to = destination(draft)
  if (!to) return false
  const from = state.location
  return (!!to.facility && to.facility !== from.facility) || (!!to.block && to.block !== from.block) || (!!to.district && to.district !== from.district)
}

const arrived = new WeakMap<ReportDraft, { state: GameState; at: GameState }>()
/**
 * 到了之後的狀態：走進新的地方時，把草稿的變更套在一份複本上（位置、格子、身邊的人都是到了的地方；r48：只換位置時，身邊的人還是出發那一塊的，
 * AI 照著寫回剛離開的地方）。不是走進新地方是 null。套不起來時退回「只換位置」。同一份草稿與狀態只算一次；真正的狀態不動。
 */
export function arrivalState(k: Kernel, state: GameState, draft: ReportDraft): GameState | null {
  const to = destination(draft)
  if (!to || !entersNewPlace(state, draft)) return null
  const hit = arrived.get(draft)
  if (hit && hit.state === state) return hit.at
  let at: GameState
  try {
    at = clone(state)
    k.changes.applyAll(at, clone(draft.changes))
  } catch {
    at = { ...state, location: { ...to } as GameState['location'] }
  }
  arrived.set(draft, { state, at })
  return at
}
