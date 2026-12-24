import type { RouteView } from '@engine/src'
import { closedReason, type WorldView } from '@engine/src/features/world'

/**
 * 指路（玩家回饋③，使用者 2026-12-24）：玩家在區域地圖選了目的地，主畫面說現在這張圖該走哪個出口。只指路，不走、不傳送（0jw 拿掉「帶我去」照舊）。
 * 路線是引擎的 routeToBlock，出口的位置與走不了的原因是引擎的 worldView；這裡只挑出那一個出口、排成一行字。
 */

/** 目的地：一塊街區，或那一塊上的一間設施（marker） */
export interface Destination { block: string; marker?: string; name: string }
/** text：整句；to、via：句子裡的兩個地名（via 沒有是 null；畫面放不下時縮它們）；tail：地名後面的字；at：要標的那一格（沒有是 null）；why：現在走不了的原因（引擎的句子） */
export interface WayView { text: string; to: string; via: string | null; tail: string; at: [number, number] | null; why: string | null }

/** 目的地是一間現在沒開的店：引擎的那一句（closedReason，前面照引擎的寫法加店名）；開著、不是設施是 null。places 是目的地那一塊的設施（引擎算的開不開與營業時間） */
export function wayShut(d: Destination, places: ReadonlyArray<{ marker: string; name: string; hours: string; open: boolean }>): string | null {
  const p = places.find(x => x.marker === d.marker)
  return p && !p.open ? `${p.name}${closedReason(p.hours)}` : null
}

/** 到了：街區站上去就算；設施要站在它的格子上或在它裡面 */
export function wayArrived(d: Destination, route: RouteView | null, w: Pick<WorldView, 'facility' | 'room'>): boolean {
  if (!route?.here) return false
  return d.marker === undefined || w.room?.marker === d.marker || w.facility?.marker === d.marker
}

/** 人在店裡或自己的住處：這張圖上該走的是門口那一格（這一層沒有門口是 null）；why 是出不去的原因（店裡的原因引擎已經寫在出口上，不用給） */
export interface WayInside { door: [number, number] | null; why?: string | null }

/** exits 是右欄那一份出口；inside 是人在室內時的門口，在街上是 null */
export function wayView(d: Destination, route: RouteView | null, w: Pick<WorldView, 'facility' | 'facilities' | 'room'>, exits: WorldView['exits'], inside: WayInside | null): WayView | null {
  if (!route || wayArrived(d, route, w)) return null
  const at = (p: [number, number] | null) => (inside ? inside.door : p)
  const line = (via: string | null, tail: string, p: [number, number] | null, why: string | null): WayView =>
    ({ text: `往 ${d.name}${via === null ? '' : `：走 ${via}`}${tail}`, to: d.name, via, tail, at: at(p), why })
  if (route.here) {
    const f = w.facilities.find(x => x.marker === d.marker)
    return f ? line(null, '：就在這一塊', f.at, inside?.why ?? null) : null
  }
  if (!route.next) return { ...line(null, '', null, '沒有路走得到那裡。'), at: null }
  const all = exits.filter(x => x.to === route.next!.block)
  const x = all.find(v => !v.blocked) ?? all[0]
  return line(route.next.name, ' 出口', x?.at ?? null, x?.blocked ?? inside?.why ?? x?.closed?.reason ?? null)
}
