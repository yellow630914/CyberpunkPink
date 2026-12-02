import type { Point } from '../data/types'
import { CELL_TRAITS } from '@engine/src'

/**
 * 家園地圖的幾何小函式（M5-ui-home）：只有「哪一格屬於哪間房」「人的標記站哪一格、怎麼走過去」。
 * 家園的規則（放得下、用途、舒適度、儲物、價格、等級）全在引擎的 features/home，這裡一條都沒有。
 */

/** 一間房（同一個字母）佔的格子 */
export function roomCells(sheet: { w: number; h: number; zones: ReadonlyArray<ReadonlyArray<string | null>> }, zone: string): Point[] {
  const out: Point[] = []
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.zones[y]?.[x] === zone) out.push({ x, y })
  return out
}
/** 一間房的左上角（房名寫在那裡） */
export function roomCorner(cells: readonly Point[]): Point | null {
  if (!cells.length) return null
  return cells.reduce((a, c) => (c.y < a.y || (c.y === a.y && c.x < a.x) ? c : a))
}

export const pointKey = (p: Point): string => `${p.x},${p.y}`

/** 擺著家具的格子（家具的左上角加寬高） */
export function furnitureSet(rows: ReadonlyArray<{ x: number; y: number; w: number; h: number }>): Set<string> {
  const out = new Set<string>()
  for (const f of rows) for (let dy = 0; dy < f.h; dy++) for (let dx = 0; dx < f.w; dx++) out.add(`${f.x + dx},${f.y + dy}`)
  return out
}

/** 這種格子走得上去（引擎的 CELL_TRAITS；人的標記只在這種格子上走動，是動畫不是規則） */
export const walkableKind = (kind: string | null): boolean => kind !== null && CELL_TRAITS[kind as keyof typeof CELL_TRAITS]?.walk === true

const hash = (s: string): number => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

/**
 * 人的標記在這一間房裡站哪一格：只挑空的地板（沒有家具、沒有別人站著、不是大門），用名字挑，同一個人每次挑同一格。
 * 沒有空格時回 null。（位置是畫面的動畫，不寫回引擎；引擎只說這個時段他在哪一間，V47）
 */
export function spotIn(cells: readonly Point[], blocked: ReadonlySet<string>, who: string, taken: ReadonlySet<string> = new Set()): Point | null {
  const free = cells.filter((c) => !blocked.has(pointKey(c)) && !taken.has(pointKey(c)))
  if (!free.length) return null
  return free[hash(who) % free.length]!
}

/** 站在 at 的人走向 to 的下一格（只走空的、走得上去的格子；走不到回 null）：人的標記換房間時一格一格走過去 */
export function stepToward(from: Point, to: Point, open: (p: Point) => boolean, w: number, h: number): Point | null {
  if (from.x === to.x && from.y === to.y) return null
  const prev = new Map<string, Point>()
  const seen = new Set<string>([pointKey(from)])
  const queue: Point[] = [from]
  while (queue.length) {
    const cur = queue.shift()!
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const n = { x: cur.x + d.x, y: cur.y + d.y }
      if (n.x < 0 || n.y < 0 || n.x >= w || n.y >= h || seen.has(pointKey(n)) || !open(n)) continue
      seen.add(pointKey(n))
      prev.set(pointKey(n), cur)
      if (n.x === to.x && n.y === to.y) {
        let step = n
        for (let p = prev.get(pointKey(step)); p && !(p.x === from.x && p.y === from.y); p = prev.get(pointKey(step))) step = p
        return step
      }
      queue.push(n)
    }
  }
  return null
}

