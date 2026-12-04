import type { Point } from '../data/types'
import { CELL_TRAITS } from '@engine/src'

/**
 * 家園地圖的幾個格子小函式（M5-ui-home）。人站哪一格是引擎給的（gridView().people、PersonView.at；M6-people-ui 拿掉了畫面自己挑格子的 spotIn 與走過去的動畫）。房間佔哪些格、外框在哪裡是引擎 roomsView 的 tiles 與 rects（M6-fix-carry-ui）。
 * 家園的規則（放得下、用途、舒適度、儲物、價格、等級）全在引擎的 features/home，這裡一條都沒有。
 */

export const pointKey = (p: Point): string => `${p.x},${p.y}`

/** 擺著家具的格子（家具的左上角加寬高） */
export function furnitureSet(rows: ReadonlyArray<{ x: number; y: number; w: number; h: number }>): Set<string> {
  const out = new Set<string>()
  for (const f of rows) for (let dy = 0; dy < f.h; dy++) for (let dx = 0; dx < f.w; dx++) out.add(`${f.x + dx},${f.y + dy}`)
  return out
}

/** 這種格子走得上去（引擎的 CELL_TRAITS；人的標記只在這種格子上走動，是動畫不是規則） */
export const walkableKind = (kind: string | null): boolean => kind !== null && CELL_TRAITS[kind as keyof typeof CELL_TRAITS]?.walk === true
