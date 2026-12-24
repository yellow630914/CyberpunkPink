import type { RouteView } from '@engine/src'
import type { WorldView } from '@engine/src/features/world'

/**
 * 指路（玩家回饋③，使用者 2026-12-24）：玩家在區域地圖選了目的地，主畫面說現在這張圖該走哪個出口。只指路，不走、不傳送（0jw 拿掉「帶我去」照舊）。
 * 路線是引擎的 routeToBlock，出口的位置與走不了的原因是引擎的 worldView；這裡只挑出那一個出口、排成一行字。
 */

/** 目的地：一塊街區，或那一塊上的一間設施（marker） */
export interface Destination { block: string; marker?: string; name: string }
/** at：要標的那一格（沒有是 null）；why：現在走不了的原因（引擎的句子） */
export interface WayView { text: string; at: [number, number] | null; why: string | null }

/** 到了：街區站上去就算；設施要站在它的格子上或在它裡面 */
export function wayArrived(d: Destination, route: RouteView | null, w: Pick<WorldView, 'facility' | 'room'>): boolean {
  if (!route?.here) return false
  return d.marker === undefined || w.room?.marker === d.marker || w.facility?.marker === d.marker
}

/** exits 是右欄那一份出口（潛入中的原因已經蓋上去）；door 是人在店裡時門口那一格：這張圖上該走的就是它 */
export function wayView(d: Destination, route: RouteView | null, w: Pick<WorldView, 'facility' | 'facilities' | 'room'>, exits: WorldView['exits'], door: [number, number] | null): WayView | null {
  if (!route || wayArrived(d, route, w)) return null
  const at = (p: [number, number] | null) => (w.room ? door : p)
  if (route.here) {
    const f = w.facilities.find(x => x.marker === d.marker)
    return f ? { text: `往 ${d.name}：就在這一塊`, at: at(f.at), why: null } : null
  }
  if (!route.next) return { text: `往 ${d.name}`, at: null, why: '沒有路走得到那裡。' }
  const all = exits.filter(x => x.to === route.next!.block)
  const x = all.find(v => !v.blocked) ?? all[0]
  return { text: `往 ${d.name}：走 ${route.next.name} 出口`, at: at(x?.at ?? null), why: x?.blocked ?? x?.closed?.reason ?? null }
}
