// L6 功能 transit：內建的車廂地圖（dev/adr/0023 P11；dev/work/M6-people.md 丑 1）。
// 線沒有寫自己的 map（transit_line.map）時，上車就用這一張：兩張圖，月台（platform）與車廂（car），kind 是 ride。
// 當成生成的地圖用 openMap 整筆存進實例的 gen，內容裡不必有它。座位是半身掩體（o）：走不上去、看得穿。
// 月台與車廂各一個入口 E1：上車站在月台的 E1，車來了換到車廂的 E1（車門）。

import type { SpecialMapEntry } from '../../core'

/** 月台：9 × 4。入口在左邊牆上。 */
const PLATFORM = ['#########', 'E.......#', '#.......#', '#########']
/** 車廂：9 × 5。兩排座位（o）夾著中間的走道；車門在左邊牆上。 */
const CAR = ['#########', '#o.o.o.o#', 'E.......#', '#o.o.o.o#', '#########']

export const DEFAULT_RIDE_MAP_ID = 'transit_ride_default'

export const DEFAULT_RIDE_MAP: SpecialMapEntry = {
  id: DEFAULT_RIDE_MAP_ID,
  kind: 'ride',
  size: [9, 5],
  sheets: [
    { id: 'platform', name: '月台', size: [9, 4], layout: PLATFORM, cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '月台入口' }] },
    { id: 'car', name: '車廂', size: [9, 5], layout: CAR, cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '車門' }] },
  ],
}
