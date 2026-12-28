import type { GridView } from '@engine/src'
import type { AreaView, SiteView } from '@engine/src/features/sites'
import type { CellView, FogState } from '../components/GridMap.vue'
import { BLOCKED_CELL } from './worldView'
import { withoutAdultMark } from './adultMark'
import { logHidden } from './engineView'
import { tidySummary } from './logWindow'
import { markerLayout, type MarkerGroup, type MarkerLayout } from './questView'

/**
 * 地點畫面（要地與任務區域共用；M6-ui-sites）的畫面整理：把引擎的 siteView／areaView／gridView／questMarkers 排成畫面要的樣子。
 * 只做對位、圖示與字樣：看得到哪幾格、陷阱的 DC、藏貨的結果、重擺的位置、任務標記的位置都是引擎給的，這裡沒有任何規則。
 */

// ---- 格子的圖示 ----

export interface SiteKindInfo { name: string; icon?: string; tint?: string; mark?: string; hint: string }

/**
 * 地點地圖上有記號的格子（核心的格子種類）。四種任務區域的新格子（lurk、snare、cache、rest_spot）還沒有專屬的圖，
 * 借用現有的通用圖標（遭遇的傷害類型、陷阱的電磁、貨物、旅館）；ART_STYLE 第 5 節的專屬圖畫好之後只要換這裡的 icon。
 */
export const SITE_KINDS: Record<string, SiteKindInfo> = {
  entry: { name: '入口', icon: 'ic-fac_gate', tint: 'var(--b)', hint: '進來的地方，也是離開的地方。' },
  stair_up: { name: '往上', icon: 'ic-fac_gate', tint: 'var(--b)', mark: '↑', hint: '走上去換到上一層。' },
  stair_down: { name: '往下', icon: 'ic-fac_metro', tint: 'var(--b)', mark: '↓', hint: '走上去換到下一層。' },
  lift: { name: '電梯', icon: 'ic-fac_metro', tint: 'var(--b)', mark: '梯', hint: '搭乘後會換到另一層。' },
  guard: { name: '守衛', icon: 'ic-dmg_physical', tint: 'var(--hp)', hint: '守著這一層的人。走到他身邊會開打。' },
  lurk: { name: '遭遇', icon: 'ic-dmg_physical', tint: 'var(--a)', hint: '走上去就開打。打贏了才算處理過。' },
  snare: { name: '陷阱', icon: 'ic-dmg_emp', tint: 'var(--warn)', hint: '踩上去先擲察覺；暗而沒有光時更難。' },
  cache: { name: '藏貨', icon: 'ic-cargo', tint: 'var(--ap)', hint: '站上去後選「翻找」。翻過一次就空了。' },
  rest_spot: { name: '安全點', icon: 'ic-fac_hotel', tint: 'var(--ok)', hint: '可以短休；長休要回入口。' },
  door_locked: { name: '上鎖的門', mark: '鎖', hint: '需要滿足條件才過得去。' },
}

/** 圖例的順序（只列這一層看得到的種類，由畫面照 kindsOn 過濾） */
export const SITE_LEGEND: string[] = ['entry', 'stair_up', 'stair_down', 'lift', 'guard', 'lurk', 'snare', 'cache', 'rest_spot']

/** 這一層看過的標記（store 的 sites.sheet().markers） */
export interface SiteMarkerRow { id: string; name: string; mark: string; kind: string | null; at: [number, number]; used: boolean }

/** 這一層看過的格子裡有哪幾種有記號的（圖例用） */
export function kindsOn(grid: GridView | null): string[] {
  if (!grid) return []
  const seen = new Set<string>()
  for (const row of grid.cells) for (const k of row) if (k && SITE_KINDS[k]) seen.add(k)
  return SITE_LEGEND.filter((k) => seen.has(k))
}

/**
 * 一格長什麼樣子。沒看過的格子是空的（迷霧由 fogOf 決定）；牆、地板、門照原樣；有記號的格子畫圖示與名字，
 * 處理過了的（遭遇打贏、陷阱踩過、藏貨翻過）淡掉並打勾。
 */
export function siteCellOf(x: number, y: number, grid: GridView, markers: SiteMarkerRow[]): CellView {
  const kind = grid.cells[y]?.[x]
  if (!kind) return { kind: 'void' }
  if (kind === 'wall') return { kind: 'wall' }
  const info = SITE_KINDS[kind]
  if (!info) return BLOCKED_CELL[kind] ? { ...BLOCKED_CELL[kind]! } : { kind: kind === 'door' ? 'door' : 'floor' }
  const m = markers.find((r) => r.at[0] === x && r.at[1] === y)
  const done = !!m && m.used
  return {
    kind: 'site',
    ...(info.icon ? { icon: info.icon } : {}),
    ...(info.tint ? { tint: info.tint } : {}),
    title: `${info.name}${m ? `・${m.name}` : ''}${done ? '（處理過了）' : ''}`,
    ...(done ? { mark: '✓', used: true } : info.mark ? { mark: info.mark } : {}),
  }
}

/** 迷霧：沒看過的蓋住；看過但現在不在視野裡的變暗；視野的算法以引擎為準 */
export function siteFogOf(x: number, y: number, grid: GridView, visible: Set<string>): FogState {
  if (!grid.cells[y]?.[x]) return 'hidden'
  return visible.has(`${x},${y}`) ? 'visible' : 'seen'
}

// ---- 標頭 ----

/** 標頭要寫的：地點名、層名、第幾層／共幾層（要地讀 siteView、任務區域讀 areaView）；都不在是 null */
export interface SiteHead {
  kind: 'site' | 'area'
  id: string
  name: string
  grade: number
  floor: { index: number; count: number; name: string }
  /** 站著的標記 id（引擎給的；沒有是 null） */
  standing: string | null
}

export function siteHeadOf(site: SiteView | null, area: AreaView | null): SiteHead | null {
  if (site) return { kind: 'site', id: site.site.id, name: site.site.name, grade: site.site.grade, floor: { index: site.floor.index, count: site.floor.count, name: site.floor.name }, standing: site.standing }
  if (area) return { kind: 'area', id: area.area.id, name: area.area.name, grade: area.area.grade, floor: { index: area.floor.index, count: area.floor.count, name: area.floor.name }, standing: area.standing }
  return null
}

/** 「第 2 層・積水層（2／3）」之類的一句：層名已經帶第幾層就不重複 */
export const floorLabel = (f: SiteHead['floor']): string => `${f.name}（${f.index}／${f.count}）`

/** 層的分頁（只有現在這一層能選：換層只經由樓梯與電梯） */
export function floorTabs(head: SiteHead | null): Array<{ id: string; label: string; disabled: boolean }> {
  if (!head) return []
  return Array.from({ length: head.floor.count }, (_, i) => ({ id: String(i + 1), label: i + 1 === head.floor.index ? floorLabel(head.floor) : `第 ${i + 1} 層`, disabled: i + 1 !== head.floor.index }))
}

const LIGHT_NAME: Record<string, string> = { dark: '黑暗', lit: '有光', night: '夜裡才暗' }
const REFRESH_TEXT = (r: AreaView['refresh'], stateName: (id: string) => string = (id) => id): string => {
  if (r.mode === 'never') return '不會重擺'
  if (r.mode === 'leave') return '離開之後重擺'
  if (r.mode === 'week') return '每週輪替另一張圖'
  if (r.mode === 'regen') return r.nextDay !== null ? `整張重新生成（每 ${r.days ?? 1} 天，第 ${r.nextDay} 天）` : '整張重新生成'
  if (r.mode === 'state') return r.state ? `「${stateName(r.state)}」這個狀態一出現就重擺` : '區域狀態出現時重擺'
  return r.nextDay !== null ? `每 ${r.days ?? 1} 天重擺（第 ${r.nextDay} 天）` : `每 ${r.days ?? 1} 天重擺`
}

/** 任務區域的光線與刷新（SITES 第 11 節）：全是 areaView 的欄位，這裡只排字 */
export function areaFacts(a: AreaView, stateName: (id: string) => string = (id) => id): Array<{ id: string; label: string; text: string; tone?: 'ok' | 'warn' }> {
  const rows: Array<{ id: string; label: string; text: string; tone?: 'ok' | 'warn' }> = [
    { id: 'light', label: '光線', text: a.dark ? (a.hasLight ? '暗，你有光' : '暗，你沒有光') : (LIGHT_NAME[a.light] ?? a.light), ...(a.dark && !a.hasLight ? { tone: 'warn' as const } : a.dark && a.hasLight ? { tone: 'ok' as const } : {}) },
    { id: 'sight', label: '看得到', text: `${a.sight} 格` },
    { id: 'refresh', label: '刷新', text: REFRESH_TEXT(a.refresh, stateName) },
  ]
  // 漲潮與淹水（M7-world-gaps）：現在淹不淹、被擋的是哪幾層（圖的 id；換成層的名字由呼叫的人給）
  if (a.flood) rows.push({ id: 'flood', label: a.flood.mode === 'sink' ? '淹水' : '漲潮', text: a.flood.active ? (a.flood.blocked.length ? `現在淹著，${a.flood.blocked.length} 層過不去` : '現在淹著') : '現在退潮', tone: a.flood.active ? 'warn' : 'ok' })
  if (a.pending.encounters > 0 || a.pending.caches > 0) rows.push({ id: 'pending', label: '看過沒處理', text: `遭遇 ${a.pending.encounters}、藏貨 ${a.pending.caches}` })
  return rows
}

// ---- 任務標記 ----

export type SiteMarkerLayout = MarkerLayout

/** 要地、區域、固定子網的任務標記：和街區同一個對位（引擎給的 at；lib/questView 的 markerLayout） */
export const siteMarkerLayout = markerLayout

/** 任務圖示蓋過格子原本的圖示（UI 3.1 節的優先度）：被蓋住的名字退到格子說明的後面 */
export function withQuest(base: CellView, group: MarkerGroup | undefined, fog: FogState): CellView {
  if (!group || fog === 'hidden') return base
  const lines = group.items.map((m) => `${m.role === 'start' ? '開頭' : '接著'}：${m.title}`)
  return { ...base, quest: { icon: group.icon, count: group.count, urgent: group.urgent }, title: [...lines, ...(base.title ? [base.title] : [])].join('\n') }
}

// ---- 紀錄 ----

/** 走進地點的那幾份（走向入口、過閘門、進去）：紀錄從最後一次進來的那幾份開始 */
const SITE_ENTERS = new Set(['sites.go', 'sites.gate', 'sites.enter'])

export interface SiteLogLine { id: string; summary: string; roll: string | null }

/**
 * 地點畫面的紀錄（v0.1.7 重驗 F25）：這一趟進來之後的每一份報告，新的在前；要不要畫和主畫面的紀錄同一個判斷（logHidden：只是走路、記帳的不畫）。
 * 以前只認幾種地點自己的報告，換樓層、這一層的壓力、事件、檢定、任務都不見，紀錄停在「進了…」那一行。
 * 一行摘要；踩到東西時的檢定那一拍（`grid.roll`，文字就是「察覺…：成功（骰 …，合計 …，對 DC …）」）接在後面。
 */
export function siteLog(reports: Array<{ id: string; action?: string; outcome: { summary: string }; timeline?: Array<{ tag?: string; text?: string; roll?: unknown }> }>, limit = 12): SiteLogLine[] {
  let from = reports.length - 1
  while (from > 0 && reports[from]!.action !== 'sites.enter') from -= 1
  while (from > 0 && SITE_ENTERS.has(reports[from - 1]!.action ?? '')) from -= 1
  return reports.slice(Math.max(0, from)).filter((r) => r.outcome.summary.trim() !== '' && !logHidden(r)).slice(-limit).reverse().map((r) => ({
    id: r.id, summary: withoutAdultMark(tidySummary(r.outcome.summary)), roll: r.timeline?.find((b) => b.tag === 'grid.roll' && b.roll)?.text ?? null,
  }))
}

/** 這個項目 id 是不是 sites 的（街上的「進入…」與地點裡的離開、前往、翻找、短休） */
export const isSiteUse = (id: string): boolean => id.startsWith('sites.')

/** 警報增援倒數（引擎的 alarmLeft；沒有警報是 null）：一行字 */
export function alarmText(left: number | null): string | null {
  if (left === null) return null
  return left <= 0 ? '警報響了，增援到了。' : `警報響了：增援還有 ${left} 分鐘到。`
}
