// L5 地圖：走得過去嗎（gridWalk 的放行、gridView 的四個方向、approachOf 的尋路共用同一條規則）。
// 這個檔不從 core/grid/index.ts（也就不從 core/index.ts）匯出：功能要問「過不過得去」看 gridView().moves 或直接走（gridWalk 丟 GridBlocked）。
// 原本是 walk.ts 的內部函式；M6-people-core（dev/adr/0023 P4）的 approachOf 也要用，搬到這裡讓 walk.ts、people.ts、view.ts 共用，又不成為公開介面。

import type { GridCtx } from './registry'

/**
 * 從 ctx.at（現在站的那一格）走進 (x, y) 過不過得去；過得去是 null，否則是原因。
 * 順序：版面外 → 地形走不上去（牆、擺設……）→ 每一條走格規則（k.grid.stepRule：遭遇卡待選、守衛擋在那一格；dev/adr/0111 第一節）→
 * 要條件的格子（locked）問登錄表的放行規則（規則拿到的 ctx.at 就是現在站的那一格，單向的鏈路靠它判斷從哪一邊來），
 * 有一條放行就過；沒有人註冊、或註冊的都不放行又沒說原因時，用那種格子預設的原因（CellTraits.lockedReason，沒寫是「門鎖著。」）。
 * **人不擋路**（dev/adr/0023 P5；不變式 1320）：這裡只看格子與規則，不看 k.grid.peopleOn 的人（presence）；
 * 主角可以走過、停在有人站的格子（同一格可以好幾個人），所以 gridWalk 與 approachOf 都不必知道誰站在哪。
 * 要擋人的（委託地圖上的守衛）是功能自己的走格規則，不是 presence。
 */
export function passBlock(ctx: GridCtx, x: number, y: number): string | null {
  const { sheet } = ctx
  if (!sheet.inBounds(x, y)) return '那邊沒有路。'
  const traits = sheet.traitsAt(x, y)
  if (!traits.walk && !traits.locked) return '那邊走不過去。'
  for (const fn of ctx.k.grid.stepRules()) {
    const r = fn(ctx, x, y)
    if (typeof r === 'string' && r) return r
  }
  if (traits.walk) return null
  const fallback = traits.lockedReason ?? '門鎖著。'
  const rules = ctx.k.grid.passRules(sheet.kindAt(x, y))
  if (!rules.length) return fallback
  const reasons = rules.map((fn) => fn(ctx, x, y))
  return reasons.some((r) => r === null) ? null : (reasons.find((r) => r) ?? fallback)
}
