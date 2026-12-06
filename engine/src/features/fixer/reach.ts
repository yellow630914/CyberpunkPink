// L6 功能：特殊地圖的可達性檢查（FIX-reach；不變式 2699）。載入時的警告用，不擋載入；生成時不看（資料修好之前照舊亂數抽）。
// 委託的現實面開一個階段時，入口（E）、保全崗（G）、目標（決定性的一步要站上的 T、X 等）都是各自亂數挑的（gen.ts），
// 不看入口走不走得到崗與目標。版面把某個入口封在口袋裡（例：後巷的入口被半掩體堵住），抽到它的委託就走不到崗，卡死。
// 這裡對每一張圖的每個入口算一次：走法照 explore/walk.ts 與核心 gridWalk——
//   - 上鎖的門（%）：有憑證、撬鎖、破門、接管都過得去，所以這裡算過得去（只要其中一種辦法走得到就不警告）；
//   - 連接格（links）：踩上去就換到另一張圖、站在 land（沒寫就是那一張接回來的連接格），再從那裡接著走；
//   - 其他不能走的格（牆、水、窗、掩體、半掩體）當牆。
// 連憑證、撬鎖、接管都到不了才警告：圖、圖頁、入口、目標、格子都寫出來。只要憑證就到得了的不警告。
// 這個檔不 import 別的功能；只讀核心的 Sheet（版面的模型）。

import type { SheetDef } from '../../core'
import { Sheet } from '../../core'

type Pt = readonly [number, number]
const DIRS: readonly Pt[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const keyOf = (sheet: string, x: number, y: number): string => `${sheet}|${x},${y}`
const show = (c: { id: string; at: Pt }): string => `${c.id}(${c.at[0]},${c.at[1]})`

/** 地圖裡讀這個檢查要用的欄位。 */
export interface ReachMap {
  id: string
  sheets: SheetDef[]
}

/** 地圖的每一張圖讀成 Sheet；格式壞掉的圖（不是這個檢查的事，核心載入時另外擋）回傳 null。 */
function readSheets(map: ReachMap): Map<string, Sheet> | null {
  if (!Array.isArray(map.sheets)) return null
  const out = new Map<string, Sheet>()
  for (const def of map.sheets) {
    if (typeof def !== 'object' || def === null || typeof def.id !== 'string' || !Array.isArray(def.layout) || !Array.isArray(def.size)) return null
    out.set(def.id, new Sheet(def))
  }
  return out
}

/**
 * 從入口出發，連憑證、撬鎖、接管都算上（上鎖的門過得去）走得到的格子（「圖頁|x,y」）。
 * 連接格踩上去就換圖：落點（land，沒寫是對面接回來的連接格）才是站的地方，連接格自己不當站位但算走到過。
 */
function reachFrom(sheets: ReadonlyMap<string, Sheet>, start: { sheet: string; x: number; y: number }): Set<string> {
  const stood = new Set<string>([keyOf(start.sheet, start.x, start.y)])
  const entered = new Set<string>(stood)
  const queue = [start]
  while (queue.length) {
    const cur = queue.shift()!
    const sheet = sheets.get(cur.sheet)!
    for (const [dx, dy] of DIRS) {
      const x = cur.x + dx
      const y = cur.y + dy
      if (!sheet.inBounds(x, y)) continue
      const traits = sheet.traitsAt(x, y)
      if (!traits.walk && !traits.locked) continue
      entered.add(keyOf(cur.sheet, x, y))
      let next = { sheet: cur.sheet, x, y }
      const link = sheet.linkAt(x, y)
      if (link) {
        const to = sheets.get(link.to)
        const land = link.land ?? (to?.def.links ?? []).find((l) => l.to === cur.sheet)?.at[0]
        if (!to || !land || !to.walkable(land[0], land[1])) continue
        next = { sheet: to.def.id, x: land[0], y: land[1] }
      }
      const k = keyOf(next.sheet, next.x, next.y)
      if (stood.has(k)) continue
      stood.add(k)
      entered.add(k)
      queue.push(next)
    }
  }
  return entered
}

/**
 * 一張地圖的可達性警告（一個入口一句；空的就是每個入口都走得到每個崗與目標，或只要憑證等辦法就走得到）。
 * goalMarks 是這張圖會被委託當目標用的標記（決定性的一步要站上去的 T、X 等；崗 G 一定檢查）。
 * 只檢查有入口、有崗的圖頁（生成只會用到這些，gen.ts 的 sheetsFor）；目標標記不在那一頁就不查那一種。
 */
export function reachWarnings(map: ReachMap, goalMarks: readonly string[]): string[] {
  let sheets: Map<string, Sheet> | null
  try { sheets = readSheets(map) } catch { return [] }
  if (!sheets) return []
  const out: string[] = []
  for (const def of map.sheets) {
    const cells = Array.isArray(def.cells) ? def.cells : []
    const entries = cells.filter((c) => c.mark === 'E')
    const posts = cells.filter((c) => c.mark === 'G')
    if (!entries.length || !posts.length) continue
    for (const e of entries) {
      let reached: Set<string>
      try { reached = reachFrom(sheets, { sheet: def.id, x: e.at[0], y: e.at[1] }) } catch { continue }
      const lost = (list: typeof cells): string[] => list.filter((c) => !reached.has(keyOf(def.id, c.at[0], c.at[1]))).map(show)
      const parts: string[] = []
      const post = lost(posts)
      if (post.length) parts.push(`崗（G）${post.join('、')}`)
      for (const mark of goalMarks) {
        if (mark === 'G' || mark === 'E') continue
        const goal = lost(cells.filter((c) => c.mark === mark))
        if (goal.length) parts.push(`目標（${mark}）${goal.join('、')}`)
      }
      if (parts.length) out.push(`special_map/${map.id}：圖頁 ${def.id} 的入口 ${show(e)} 連憑證、撬鎖、接管都走不到：${parts.join('；')}（版面把入口封在口袋裡，抽到這個入口的委託會走不到崗或目標）`)
    }
  }
  return out
}
