// L5 地圖：守衛的視線與遭遇點（SITES 12.5 節「守衛」「被看到」「用哪個遭遇點」「黑暗」；COMMISSIONS 第 9 節；dev/adr/0111 第二節）。
//
// 原本是 explore（L6）自己的 sees、pickSpot；commission（★ 的位置、地圖預覽、載入警告）、fixer（生成時挑入口避開視線）、資料測試都要用，
// L6 之間不能互相 import，所以搬到核心：同一個算法，探索開戰、委託算 ★、生成挑入口用的是同一份。純函式，只讀 Sheet 與內容。
//
// 視線的數字放規則表 explore_rule（id default；DATA 9.5 節）：種類由 explore 登記（0ew-2），核心只讀；沒有這筆、或欄位寫壞了，照 GUARD_SIGHT。

import type { MapInstance, SheetDef, SpotDef } from '../types'
import { isRecord } from '../util/sanitize'
import type { Sheet } from './model'
import { SIGHT, sightOf } from './model'
import { chebyshev } from './people'
import type { GridCtx, GridKernel } from './registry'
import { sightHere } from './walk'

/** 一格的座標 [x, y]（讀的時候收唯讀的陣列）。 */
export type SightPt = readonly [number, number]

/**
 * 兩格之間的直線（Bresenham）經過的格子，不含兩端。a 等於 b、或兩格相鄰時是空的。
 * 從 a 畫到 b 和從 b 畫到 a 經過的格子可能不同（格子的角）：sees 兩頭都畫。
 */
export function lineBetween(a: SightPt, b: SightPt): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let [x, y] = a
  const dx = Math.abs(b[0] - x)
  const dy = Math.abs(b[1] - y)
  const sx = x < b[0] ? 1 : -1
  const sy = y < b[1] ? 1 : -1
  let err = dx - dy
  for (;;) {
    if (x === b[0] && y === b[1]) break
    const e2 = 2 * err
    if (e2 > -dy) { err -= dy; x += sx }
    if (e2 < dx) { err += dx; y += sy }
    if (x === b[0] && y === b[1]) break
    out.push([x, y])
  }
  return out
}

const clear = (sheet: Sheet, a: SightPt, b: SightPt): boolean => lineBetween(a, b).every(([x, y]) => sheet.traitsAt(x, y).see)

/**
 * a 看得到 b（SITES 12.5 節「被看到」）：同一個區塊（zones；不在任何區塊的格子誰都看不到）、中間沒有擋視線的格子
 * （traitsAt().see 是 false 的：牆、門（開著的也擋）、上鎖的門、通風口、掩體的擺設 O、人群 *；半掩體 o、窗、水不擋），
 * 而且 range 有給（有限的數字）時距離（chebyshev：x、y 差取大的，斜的也算一格）不超過 range。沒給 range 是不限距離。
 * 直線從哪一頭畫過去結果可能不同，兩頭任何一條畫得通就算看得到：看得到不看誰先（a 看得到 b，b 也看得到 a）。
 * a 等於 b 時，只要那一格在某個區塊裡就是 true。
 */
export function sees(sheet: Sheet, a: SightPt, b: SightPt, range?: number): boolean {
  if (typeof range === 'number' && Number.isFinite(range) && chebyshev(a, b) > range) return false
  const za = sheet.zoneAt(a[0], a[1])
  if (za === undefined || za !== sheet.zoneAt(b[0], b[1])) return false
  return clear(sheet, a, b) || clear(sheet, b, a)
}

/**
 * 站在 from 的守衛看得到的每一格：站得上去（walkable；上鎖的門不算，開了之後才算）、不是 from 自己、sees(sheet, from, 那一格, range) 成立。
 * 照列、再照欄排（由上到下、由左到右）。「站上這幾格就是被看到」：畫面畫淡紅、生成挑入口、載入警告都用它，不另外算。
 */
export function sightCells(sheet: Sheet, from: SightPt, range: number): Array<[number, number]> {
  const r = Number.isFinite(range) ? Math.max(0, Math.floor(range)) : Math.max(sheet.w, sheet.h)
  const out: Array<[number, number]> = []
  for (let y = Math.max(0, from[1] - r); y <= Math.min(sheet.h - 1, from[1] + r); y++) {
    for (let x = Math.max(0, from[0] - r); x <= Math.min(sheet.w - 1, from[0] + r); x++) {
      if (x === from[0] && y === from[1]) continue
      if (sheet.walkable(x, y) && sees(sheet, from, [x, y], r)) out.push([x, y])
    }
  }
  return out
}

/** 規則表的種類與那一筆的 id（DATA 9.5 節）：登記者是 explore（0ew-2），核心只讀。 */
export const EXPLORE_RULE_KIND = 'explore_rule'
export const EXPLORE_RULE_ID = 'default'

/** 守衛看多遠的預設（格）：站崗 3、巡邏 2、黑暗裡再減 1（DATA 9.5 節；使用者 2026-12-10（0ew））。 */
export const GUARD_SIGHT = { post: 3, patrol: 2, dark: 1 } as const

/** explore_rule 三個欄位的範圍（整數，含兩端；DATA 9.5 節）。explore 的 validate 與欄位表照這張。 */
export const GUARD_SIGHT_LIMITS = { sight_post: [1, 9], sight_patrol: [1, 9], sight_dark: [0, 9] } as const satisfies Record<string, readonly [number, number]>

/** 讀得到內容的東西（k.content）。 */
export interface SightContent {
  get(kind: string, id: string): unknown
}

/** 規則表的一欄：有寫、是整數、在範圍內才用，否則是 fallback。 */
function ruleNumber(rule: unknown, key: keyof typeof GUARD_SIGHT_LIMITS, fallback: number): number {
  const v = isRecord(rule) ? rule[key] : undefined
  const [lo, hi] = GUARD_SIGHT_LIMITS[key]
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : fallback
}

/**
 * 一個守衛看多遠（格）：站崗的讀 explore_rule/default 的 sight_post、巡邏的讀 sight_patrol；黑暗時再減 sight_dark，最少 1。
 * 每一欄有寫、是整數、在 GUARD_SIGHT_LIMITS 的範圍內才用，否則照 GUARD_SIGHT（規則表整筆沒有也照它）。
 * 「巡邏的」是這個人照路線走（站在有 patrols 的 G 上）；dark 由呼叫的人判斷（探索用 guardDark；生成與載入警告照白天、不黑暗）。
 */
export function guardSight(content: SightContent | undefined, o: { patrol: boolean; dark: boolean }): number {
  const rule = content?.get(EXPLORE_RULE_KIND, EXPLORE_RULE_ID)
  const base = o.patrol ? ruleNumber(rule, 'sight_patrol', GUARD_SIGHT.patrol) : ruleNumber(rule, 'sight_post', GUARD_SIGHT.post)
  return o.dark ? Math.max(1, base - ruleNumber(rule, 'sight_dark', GUARD_SIGHT.dark)) : base
}

/**
 * 這一刻對守衛來說是不是黑暗（SITES 12.5 節「黑暗」：守衛的視線在黑暗裡再減 1，隊上有光時不減）：
 * 這一張圖的預設視野比平常短（sightOf < SIGHT.lit：沒有燈的圖，或圖自己寫了比較短的 sight），而且照明沒有把隊伍的視野拉長
 * （sightHere ≤ sightOf：隊上有光的話照明的規則會把它調遠，你的光讓他們看得到你）。ctx 沒帶實例時從 state 找；都找不到就不問照明。
 */
export function guardDark(k: GridKernel, ctx: GridCtx & { instance?: MapInstance }): boolean {
  const base = sightOf(ctx.sheet.def)
  if (base >= SIGHT.lit) return false
  const instance = ctx.instance ?? ctx.state.maps.instances[ctx.at.map]
  if (!instance) return true
  return sightHere(k, { ...ctx, instance }) <= base
}

/** 走路的距離（四方向、只走站得上去的格子；上鎖的門不算）；走不到是無限大。 */
function walkDistance(sheet: Sheet, from: SightPt, to: SightPt): number {
  const path = sheet.findPath({ x: from[0], y: from[1] }, { x: to[0], y: to[1] })
  return path ? path.length : Infinity
}

/**
 * 用哪個遭遇點（SITES 12.5 節「用哪個遭遇點」）：wanted（ext.spot）指定、而且整張地圖（sheets 是這份地圖的每一張圖）找得到的先；
 * 沒有就是這一張圖上和 post 同一區的遭遇點裡走路最近的（一樣近取前面的、走不到的排最後）；同一區沒有時是整張圖走路最近的；都沒有是 undefined。
 * post 是觸發的那個守衛現在站的格子（一組守衛裡任何一人觸發，都用那個人所在區塊的）。
 * 探索開戰（0ew-2）與委託算 ★（0ew-3，打倒守衛的段 ★ 放在遭遇點）都呼叫這一份，兩邊一定是同一個點。
 */
export function pickSpot(sheets: ReadonlyArray<Pick<SheetDef, 'spots'>>, sheet: Sheet, post: SightPt, wanted?: string): SpotDef | undefined {
  if (wanted !== undefined) {
    const spec = sheets.flatMap((s) => s.spots ?? []).find((s) => s.id === wanted)
    if (spec) return spec
  }
  const spots = sheet.def.spots ?? []
  const zone = sheet.zoneAt(post[0], post[1])
  const nearest = (list: SpotDef[]): SpotDef | undefined => {
    let best: SpotDef | undefined
    let bestD = Infinity
    for (const s of list) {
      const d = walkDistance(sheet, post, s.at)
      if (!best || d < bestD) { best = s; bestD = d }
    }
    return best
  }
  const same = zone === undefined ? [] : spots.filter((s) => sheet.zoneAt(s.at[0], s.at[1]) === zone)
  return nearest(same.length ? same : spots)
}
