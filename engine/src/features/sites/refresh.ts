// L6 功能 sites：任務區域的重擺（M6-areas 第 4 項；SITES 第 11 節「重新擺放遭遇與藏貨（版面不變）」；dev/adr/0021 W108）。
// 把舊介面的地下城洗牌（ui/src/lib/dungeon.ts 的 refreshFloor）改成引擎的格子：純函式，不碰遊戲狀態，亂數由呼叫的人給（同一個 rand 擺出來一樣）。
//
// 只搬 M（遭遇）與 L（藏貨）；陷阱 P、入口 E、樓梯 < >、電梯 H、安全點 R 與其餘的格子逐格不動（舊介面連陷阱也搬，SITES 沒有寫，W108 照 SITES）。
// 放得下的格子：原本的 M、L 與地板，而且離 E、<、>、H、R（以及連接格）的曼哈頓距離大於 keepAway。不夠放時丟錯（載入檢查先擋）。
// 洗牌是 Fisher–Yates；搬完 cells 照掃描順序重新編號（markersInLayout），每一個標記的 name、kind 與其餘欄位跟著它走。

import type { MarkerDef, SheetDef, SpecialMapEntry } from '../../core'
import { DEFAULT_LEGEND, Sheet, clone, markersInLayout } from '../../core'

/** 會被搬的標記字母。 */
export const MOVABLE_MARKS: readonly string[] = ['M', 'L']
/** 不搬、而且要離它遠一點的格子種類（入口、樓梯、電梯、安全點）。 */
const ANCHOR_KINDS: readonly string[] = ['entry', 'stair_up', 'stair_down', 'lift', 'rest_spot']
/** 放得下遭遇與藏貨的格子種類（原本的 M、L 與地板）。 */
const SPOT_KINDS: readonly string[] = ['lurk', 'cache', 'floor']

const scan = <T extends { at: [number, number] }>(list: T[]): T[] => [...list].sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])

interface Plan {
  movers: MarkerDef[]
  /** 放得下的格子（掃描順序） */
  pool: Array<[number, number]>
}

function planOf(def: SheetDef, keepAway: number): Plan {
  const sheet = new Sheet(def)
  const anchors: Array<[number, number]> = []
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (ANCHOR_KINDS.includes(sheet.kindAt(x, y))) anchors.push([x, y])
  for (const l of def.links ?? []) anchors.push(...l.at)
  const pool: Array<[number, number]> = []
  for (let y = 0; y < sheet.h; y++) {
    for (let x = 0; x < sheet.w; x++) {
      if (!SPOT_KINDS.includes(sheet.kindAt(x, y))) continue
      if (anchors.some(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) <= keepAway)) continue
      pool.push([x, y])
    }
  }
  return { movers: scan((def.cells ?? []).filter((m) => MOVABLE_MARKS.includes(m.mark))), pool }
}

/** 這一張圖要搬幾個、放得下幾格（載入檢查用：放得下的格子數要 ≥ 要搬的數量）。 */
export function refreshRoom(def: SheetDef, keepAway: number): { movers: number; room: number } {
  const plan = planOf(def, keepAway)
  return { movers: plan.movers.length, room: plan.pool.length }
}

/** 版面上「地板」的字元：圖例把 '.' 對到 floor 就用它，否則第一個對到 floor 的字元。 */
function floorChar(def: SheetDef): string {
  const legend: Record<string, string> = { ...DEFAULT_LEGEND, ...(def.legend ?? {}) }
  if (legend['.'] === 'floor') return '.'
  const ch = Object.keys(legend).find((c) => legend[c] === 'floor')
  if (!ch) throw new Error(`圖 ${def.id} 的圖例沒有地板，重擺時不知道要用什麼字元把原本的位置補回去。`)
  return ch
}

/**
 * 重擺一張圖：M 與 L 換位置，其餘逐格不變。rand 是 [0, 1) 的亂數（同一個 rand 擺出來一樣）；keepAway 是離 E、<、>、H、R 至少要大於的曼哈頓距離。
 * 不改傳進來的定義；沒有要搬的標記時回傳一份一樣的複本。放不下時丟錯。
 */
export function refreshSheet(def: SheetDef, rand: () => number, keepAway: number): SheetDef {
  const out = clone(def)
  const { movers, pool } = planOf(def, keepAway)
  if (!movers.length) return out
  if (pool.length < movers.length) throw new Error(`圖 ${def.id}：放得下遭遇與藏貨的格子只有 ${pool.length} 個，要搬 ${movers.length} 個（離入口、樓梯、安全點要大於 ${keepAway} 格）。`)
  const floor = floorChar(def)
  const grid = def.layout.map((row) => [...row])
  const chars = movers.map((m) => grid[m.at[1]]![m.at[0]]!)
  for (const m of movers) grid[m.at[1]]![m.at[0]] = floor
  // Fisher–Yates（同舊介面）
  const order = [...pool]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const placed = new Map<string, MarkerDef>()
  movers.forEach((m, i) => {
    const [x, y] = order[i]!
    grid[y]![x] = chars[i]!
    placed.set(`${x},${y}`, m)
  })
  out.layout = grid.map((row) => row.join(''))
  // 重新編號：照掃描順序（markersInLayout）；搬過的帶著自己的 name、kind 與其餘欄位，沒搬的原樣
  out.cells = markersInLayout(out).filter((d) => d.mark !== '!').map((d) => {
    const moved = placed.get(`${d.at[0]},${d.at[1]}`)
    if (moved) return { ...clone(moved), id: d.id, at: [d.at[0], d.at[1]] as [number, number] }
    const old = (def.cells ?? []).find((c) => c.id === d.id)
    if (!old) throw new Error(`圖 ${def.id}：重擺之後 ${d.id} 對不上原本的標記（版面和 cells 不一致）。`)
    return clone(old)
  })
  return out
}

/** 重擺整份地圖：每一張圖照順序用同一個 rand。 */
export function refreshMap(map: SpecialMapEntry, rand: () => number, keepAway: number): SpecialMapEntry {
  return { ...clone(map), sheets: map.sheets.map((s) => refreshSheet(s, rand, keepAway)) }
}
