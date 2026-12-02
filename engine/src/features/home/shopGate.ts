// L6 功能 home：三級一樓店面那張圖的「進得去、進不去」（M5-shop 第 1 項；DOWNTIME 7.1 節、7.11 節）。
// 三級的版面第二張圖是一樓的店面（前場、後場），用連接格接上樓上；店面還沒開起來（沒有 shop.open）之前，樓上通往它的連接格在實例上補成牆，走不進去；
// 開店的那一刻補丁拿掉（人在裡面時，shop.open 直接送變更）；結束營業再補回去。純函式，回傳 map.sheet 的變更。

import type { Change, Kernel } from '../../core'
import { pointKey } from '../../core'
import { layoutAt } from './furn'
import type { Base } from './model'
import { homeRules } from './model'

type Cx = Pick<Kernel, 'content'>

/** 這一處現在這一級的店面圖（版面的第二張圖）；不是三級、版面只有一張圖是 null。 */
export function shopSheetOf(k: Cx, base: Pick<Base, 'residence' | 'level'>): string | null {
  if (base.level < 3) return null
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)
  return layout && layout.order.length >= 2 ? layout.order[1]! : null
}

/** 通往店面圖的連接格（在店面圖以外的每一張圖上）：每張圖一份「格子 → 補丁」。 */
function linkCells(k: Cx, base: Pick<Base, 'residence' | 'level'>): Array<{ sheet: string; keys: string[] }> {
  const shop = shopSheetOf(k, base)
  if (!shop) return []
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)!
  const out: Array<{ sheet: string; keys: string[] }> = []
  for (const id of layout.order) {
    if (id === shop) continue
    const keys = (layout.sheets[id]!.def.links ?? []).filter((l) => l.to === shop).flatMap((l) => l.at.map(([x, y]) => pointKey(x, y)))
    if (keys.length > 0) out.push({ sheet: id, keys })
  }
  return out
}

/**
 * 地圖實例 map 上，店面圖的入口要補的變更：open 是 true 拿掉補丁（進得去），false 補成牆。
 * 開家的實例時用「店還沒開（沒有 store）」呼叫它；shop.open／shop.close 在人在家裡面時用它即時換。
 */
export function gateChanges(k: Cx, map: string, base: Pick<Base, 'residence' | 'level'>, open: boolean): Change[] {
  return linkCells(k, base).map(({ sheet, keys }) => ({
    op: 'map.sheet', map, sheet, cells: Object.fromEntries(keys.map((key) => [key, open ? null : { kind: 'wall' }])),
  }) as Change)
}

/** 進門（或升級完工換圖）時補在實例上的：三級而店還沒開，店面圖的入口是牆。 */
export function gatePatches(k: Cx, map: string, base: Pick<Base, 'residence' | 'level' | 'store'>): Change[] {
  return base.store ? [] : gateChanges(k, map, base, false)
}

/** 人現在站在店面圖上嗎（版面只有一張圖時，在家裡面就算在店裡）。 */
export function onShopSheet(k: Cx, base: Pick<Base, 'residence' | 'level'>, sheet: string): boolean {
  const shop = shopSheetOf(k, base)
  return shop === null ? true : sheet === shop
}
