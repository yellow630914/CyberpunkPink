// L6 功能：特殊地圖的可達性（FIX-reach；不變式 2699；0ci，dev/adr/0090）。兩個用處，同一套走法：
//   - 載入時的警告（reachWarnings）：不擋載入、不改圖，只說哪個入口走不到崗或目標；
//   - 生成委託時（gen.ts）只挑走得通的組合（reachPlan、compatible）：入口、保全崗、決定性的目標彼此走得到。
//     版面把某個入口封在口袋裡（例：後巷的入口被半掩體堵住）時，那個入口不挑；一張圖頁的入口全部走不通，那張圖不進籤筒。
//     玩家匯入的圖照收（這不是審核，是不讓抽到的委託卡死）。
// 對每一張圖的每個入口算一次：走法照 explore/walk.ts 與核心 gridWalk——
//   - 上鎖的門（%）：有憑證、撬鎖、破門、接管都過得去，所以這裡算過得去（只要其中一種辦法走得到就不警告）；
//   - 連接格（links）：踩上去就換到另一張圖、站在 land（沒寫就是那一張接回來的連接格），再從那裡接著走；
//   - 其他不能走的格（牆、水、窗、掩體、半掩體）當牆。
// 連憑證、撬鎖、接管都到不了才算走不通：警告把圖、圖頁、入口、目標、格子都寫出來。只要憑證就到得了的算走得通。
// 這個檔不 import 別的功能；只讀核心的 Sheet（版面的模型）。

import type { SheetDef } from '../../core'
import { Sheet, guardSight, sees } from '../../core'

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
      if (parts.length) out.push(`special_map/${map.id}：圖頁 ${def.id} 的入口 ${show(e)} 連憑證、撬鎖、接管都走不到：${parts.join('；')}（版面把入口封在口袋裡；生成委託時不會挑這個入口）`)
    }
  }
  return out
}

// ---- 視線（0ew-3；SITES 12.5 節「被看到」）：入口那一格在守衛的視線裡，進圖就先碰上人 ----

type SightContentArg = Parameters<typeof guardSight>[0]

/**
 * 一張圖頁每個入口被哪些守衛看到（id → 看到它的 G 的 id；沒人看到的入口不列）。
 * 守衛站在 G 上，有 patrols 路線的 G 用巡邏的視線距離（走動的人看得近），其餘用站崗的；生成與載入警告都照白天、不黑暗。
 * 只看版面、不看這一段到底放了幾個人：寫得寬鬆（每個 G 都算）是為了讓入口不論誰站哪個崗都不被一眼看到。
 */
export function sightOfEntries(def: SheetDef, content: SightContentArg): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const cells = Array.isArray(def.cells) ? def.cells : []
  const entries = cells.filter((c) => c.mark === 'E')
  const posts = cells.filter((c) => c.mark === 'G')
  if (!entries.length || !posts.length) return out
  let sheet: Sheet
  try { sheet = new Sheet(def) } catch { return out }
  const patrols = new Set((def.patrols ?? []).map((p) => p.guard))
  for (const e of entries) {
    const seen = posts.filter((g) => sees(sheet, g.at, e.at, guardSight(content, { patrol: patrols.has(g.id), dark: false }))).map((g) => g.id)
    if (seen.length) out.set(e.id, seen)
  }
  return out
}

/** 載入警告：fits 非空的地圖，入口那一格在守衛的視線裡的，一個入口一句（生成委託時會先挑看不到的入口；挑不出來才照舊）。 */
export function sightWarnings(map: ReachMap, content: SightContentArg): string[] {
  const out: string[] = []
  if (!Array.isArray(map.sheets)) return out
  for (const def of map.sheets) {
    if (typeof def !== 'object' || def === null || typeof def.id !== 'string' || !Array.isArray(def.layout) || !Array.isArray(def.size)) continue
    for (const [entry, guards] of sightOfEntries(def, content)) out.push(`special_map/${map.id}：圖頁 ${def.id} 的入口 ${entry} 在 ${guards.join('、')} 的視線裡`)
  }
  return out
}

// ---- 生成用：只挑走得通的組合（0ci；dev/adr/0090） ----

/** 一張圖頁的可達性：生成委託時挑入口、崗、目標用。 */
export interface SheetPlan {
  /** 走得通的入口（照圖頁 cells 的順序）：走得到至少一個崗（G），要目標時也走得到至少一個目標標記 */
  entries: string[]
  /** 這一頁的崗（照 cells 的順序） */
  posts: string[]
  /** 這一頁的目標標記（照 cells 的順序；沒有要目標是空的） */
  goals: string[]
  /** 每個入口走得到的這一頁的標記格（id） */
  reach: ReadonlyMap<string, ReadonlySet<string>>
}

/** 生成時挑的一組：彼此相容的入口（照傳進來的順序），與它們都走得到的崗、目標（照 cells 的順序）。 */
export interface ReachPick {
  entries: string[]
  posts: string[]
  goals: string[]
}

/** 每一張地圖（認 sheets 這個陣列；內容的資料不就地改）的每一頁、每一種目標標記算一次。 */
const planCache = new WeakMap<object, Map<string, SheetPlan | null>>()

/**
 * 一張圖頁的入口各走得到哪些崗與目標（goalMark 是決定性的一步要站上的標記，沒有就只看崗）。
 * 讀不了（格式壞掉、走的時候出錯；核心載入另外擋）回傳 null：生成當成不知道，照以前的挑法，不因此把圖剔掉。
 */
export function reachPlan(map: ReachMap, sheetId: string, goalMark?: string): SheetPlan | null {
  if (!Array.isArray(map.sheets)) return null
  const key = `${sheetId}|${goalMark ?? ''}`
  let byKey = planCache.get(map.sheets)
  if (!byKey) {
    byKey = new Map()
    planCache.set(map.sheets, byKey)
  }
  if (byKey.has(key)) return byKey.get(key)!
  const plan = computePlan(map, sheetId, goalMark)
  byKey.set(key, plan)
  return plan
}

function computePlan(map: ReachMap, sheetId: string, goalMark: string | undefined): SheetPlan | null {
  let sheets: Map<string, Sheet> | null
  try { sheets = readSheets(map) } catch { return null }
  const def = map.sheets.find((x) => x.id === sheetId)
  if (!sheets || !def) return null
  const cells = Array.isArray(def.cells) ? def.cells : []
  const posts = cells.filter((c) => c.mark === 'G')
  const goals = goalMark === undefined ? [] : cells.filter((c) => c.mark === goalMark)
  const reach = new Map<string, Set<string>>()
  const entries: string[] = []
  for (const e of cells.filter((c) => c.mark === 'E')) {
    let reached: Set<string>
    try { reached = reachFrom(sheets, { sheet: def.id, x: e.at[0], y: e.at[1] }) } catch { return null }
    const got = new Set([...posts, ...goals].filter((c) => reached.has(keyOf(def.id, c.at[0], c.at[1]))).map((c) => c.id))
    reach.set(e.id, got)
    if (posts.some((c) => got.has(c.id)) && (goalMark === undefined || goals.some((c) => got.has(c.id)))) entries.push(e.id)
  }
  return { entries, posts: posts.map((c) => c.id), goals: goals.map((c) => c.id), reach }
}

/**
 * 從排好的入口（生成洗過牌的順序）挑出彼此相容的一組：第一個走得通的當錨，之後的入口要和目前留下的入口有共同走得到的崗
 * （要目標時也要有共同走得到的目標）才留下。回傳留下的入口（照傳進來的順序）與它們都走得到的崗、目標（照 cells 的順序）。
 * 每個入口都走得到每個崗與目標時，回傳的就是傳進來的入口與整頁的崗、目標（生成的亂數用法不變）。
 */
export function compatible(plan: SheetPlan, ordered: readonly string[]): ReachPick {
  const usable = new Set(plan.entries)
  const entries: string[] = []
  let posts = new Set<string>()
  let goals = new Set<string>()
  const needGoal = plan.goals.length > 0
  for (const id of ordered) {
    if (!usable.has(id)) continue
    const got = plan.reach.get(id) ?? new Set<string>()
    if (entries.length === 0) {
      posts = new Set(plan.posts.filter((p) => got.has(p)))
      goals = new Set(plan.goals.filter((g) => got.has(g)))
      entries.push(id)
      continue
    }
    const p = new Set([...posts].filter((x) => got.has(x)))
    const g = new Set([...goals].filter((x) => got.has(x)))
    if (p.size === 0 || (needGoal && g.size === 0)) continue
    posts = p
    goals = g
    entries.push(id)
  }
  return { entries, posts: plan.posts.filter((p) => posts.has(p)), goals: plan.goals.filter((g) => goals.has(g)) }
}
