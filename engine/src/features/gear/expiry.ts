// L6 裝備：有期限的飾品（item.expires_days；0km-W14，ITEMS 7.2 節：全息腿貼、光紋貼片「一週後褪掉」）。
// 戴上之後第一次起算（gear.slot 的 apply 記在 Gear.since[物品 id]，不論經由哪一條路戴上）；脫下再戴不重算。
// 時間走到（time.passed）起算的總分鐘加上 expires_days 天，那一件就褪掉：從穿戴的飾品格拿掉、背包少一件、清掉起算時間，報告 gear.expire。
// 沒戴著的不褪（不在身上就不算「貼在身上」）；只在戴著的那一刻才處理。同一件戴了好幾格的，一次只褪一格一件。
// 近似：脫下來之後重新戴的不重算（起算時間還在），所以脫下來也擋不住褪掉；貼片、貼紙這類東西本來就是貼上去就開始。

import type { Change, GameState, GameTime, ItemEntry, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { clone, isSafeInt, toMinutes } from '../../core'
import { ACCESSORY_SLOTS, gearOf } from './model'

export const EXPIRE_ACTION = 'gear.expire'
const DAY = 1440
export const EXPIRES_MAX_DAYS = 365

/** 這件物品戴多少天褪掉（物品的 expires_days，1～365 的整數）；沒寫、格式不對是 0（不褪）。 */
export function expiresDays(item: Pick<ItemEntry, 'id'> | undefined): number {
  const n = (item as (ItemEntry & { expires_days?: unknown }) | undefined)?.expires_days
  return isSafeInt(n) && n >= 1 && n <= EXPIRES_MAX_DAYS ? n : 0
}

/** expires_days 的格式問題（物品的 ready 檢查用）。 */
export function expiresProblems(e: ItemEntry & { expires_days?: unknown }): string[] {
  if (e.expires_days === undefined) return []
  const p: string[] = []
  if (!isSafeInt(e.expires_days) || e.expires_days < 1 || e.expires_days > EXPIRES_MAX_DAYS) p.push(`expires_days 要是 1～${EXPIRES_MAX_DAYS} 的整數（戴上之後幾天褪掉）`)
  if (e.category !== 'accessory') p.push('expires_days 只有飾品（category: accessory）能寫')
  return p
}

/** 時間走到 to 的時候，每個人戴著的、到期的有期限飾品：褪掉的報告（沒有就不回）。 */
export function expiredDrafts(k: Kernel, state: GameState, to: GameTime): ReportDraft[] {
  const now = toMinutes(to)
  const changes: Change[] = []
  const timeline: TimelineBeat[] = []
  for (const actor of Object.keys(state.actors)) {
    const g = gearOf(state, actor)
    if (!g.since) continue
    for (const [id, at] of Object.entries(g.since)) {
      const item = k.content.get<ItemEntry>('item', id)
      const days = expiresDays(item)
      if (!item || days === 0 || now < at + days * DAY) continue
      // 戴著的那一格（同一件戴好幾格時拿最後一格）；沒戴著的不處理
      const slot = [...ACCESSORY_SLOTS].reverse().find((s) => g.acc[s] === id)
      if (!slot) continue
      changes.push({ op: 'gear.slot', id: actor, group: 'acc', slot, item: null }, { op: 'item', id, qty: -1 }, { op: 'gear.since', id: actor, item: id, at: null })
      timeline.push({ layer: 'meat', actor, text: `${actor === state.pc ? '你' : (state.actors[actor]?.name ?? actor)}身上的${item.name}過了期限，褪掉了。` })
    }
  }
  if (changes.length === 0) return []
  return [{
    kind: 'action', action: EXPIRE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline, changes,
    outcome: { result: 'ok', summary: timeline.map((t) => t.text).join('') },
  }]
}
