// 走進新的地方：草稿把人帶到哪、是不是新的地方、到了之後的狀態（寫正文讀這一份；不變式 4393、4399）。
// 委託副本往前走了一步、在自己的住處睡覺：寫正文讀的位置也不是開始時的那一份（proseState）。
import type { Kernel } from '../core/kernel'
import type { GameState, ReportDraft, ReportLocation } from '../core/types'
import { clone } from '../core/util/clone'
import { EXT as RUN_EXT, readRun } from '../features/commission'
import { insideOf } from '../features/home'
import { afterStateOf } from './ai/net'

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
export function entersNewPlace(state: { location: ReportLocation }, draft: Pick<ReportDraft, 'changes'>): boolean {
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

/**
 * 委託副本往前走了一步（選了面、進了這一段的圖、動手成功、做完一段）：寫正文讀的副本進度與人站的圖是這一步之後的（r55 0020、0021、0048：
 * 剛選好現實面還寫在店裡、動手成功了還寫「還沒做成」）。只換這兩樣，時間、記憶與其他都是開始時的。副本沒有變、或這一步整件結束（之後沒有副本）是 null。
 */
function runState(k: Kernel, state: GameState, draft: ReportDraft, base: GameState): GameState | null {
  const at = afterStateOf(k, state, draft)
  if (at === state || !readRun(at) || JSON.stringify(state.ext[RUN_EXT]) === JSON.stringify(at.ext[RUN_EXT])) return null
  return { ...base, maps: at.maps, ext: { ...base.ext, [RUN_EXT]: at.ext[RUN_EXT]! } }
}

/** 在自己的住處睡一覺，但沒有按進門：格子上的人還站在門外的街上。睡覺的人在屋裡，外面的人不在身邊（L9 ③）：寫正文讀的格子位置拿掉。別的報告、已經進門的是 null。 */
function sleepState(state: GameState, draft: ReportDraft, base: GameState): GameState | null {
  if (draft.action !== 'rest.sleep' || draft.outcome.result !== 'home' || !state.maps.at || insideOf(state)) return null
  return { ...base, maps: { ...base.maps, at: null } }
}

/** 寫正文讀的狀態：走進新地方是到了之後的；委託副本往前走了、在自己的住處睡覺，只換位置那幾樣（base 上面換）。都不是就是 null（照 base）。 */
export function proseState(k: Kernel, state: GameState, draft: ReportDraft, base: GameState = state): GameState | null {
  return arrivalState(k, state, draft) ?? runState(k, state, draft, base) ?? sleepState(state, draft, base)
}
