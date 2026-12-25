import { placeShort } from './displayName'
import { facilityIcon } from './facilityIcon'
import { hoursShown } from './hoursShown'
import type { DistrictStateRow, DistrictStateViewData, GridView } from '@engine/src'
import type { CityGraph, WorldView } from '@engine/src/features/world'
import type { RideView, TransitView } from '@engine/src/features/transit'
import type { Counter } from '@engine/src/features/npcs'

/**
 * 引擎的世界、交通、事件視窗的檢視整理成畫面要的樣子（M2-ui-world）。
 * 只做整理與排序：引擎給什麼就顯示什麼，這裡沒有機率、車資、DC、能不能做的判斷；原因一律是引擎寫好的句子。
 */

// ---- 街區圖 ----

/** GridMap 的一格長什麼樣子（和 components/GridMap.vue 的 CellView 同一個形狀） */
export interface CellInfo { kind: string; icon?: string; mark?: string; title?: string; tint?: string; dim?: boolean; /** 設施名字的第一個有意義的字（0lj-G）：同類圖標分得開 */ glyph?: string }

/** 引擎的格子種類 → 畫面的格子樣式。沒看過的格子是 null（迷霧由 fogOf 決定）。 */
const KIND_STYLE: Record<string, string> = { wall: 'building', floor: 'street', ground: 'street', spot: 'street', door: 'door', crowd: 'street' }

/**
 * 走不過去的格子（引擎 CELL_TRAITS 裡 walk:false 的現實格子）一律要畫得出「擋住」的樣子，不能退回地板（FIX-ui-3 0h）。
 * 名單是引擎的性質（畫面不判斷能不能走，只是每一種擋住的格子都有對應的畫法；測試 ui/tests/fix/FIX-ui-3.test.ts 對著引擎的表逐種檢查）。
 * 每個地圖畫法（街區、車廂、家園、委託、要地）的最後一步都先問這張表，再退回自己的預設。
 */
export const BLOCKED_CELL: Readonly<Record<string, CellInfo>> = {
  wall: { kind: 'wall' },
  water: { kind: 'water', title: '水（過不去）' },
  window: { kind: 'window', title: '窗' },
  cover: { kind: 'cover', title: '掩體（過不去）' },
  half_cover: { kind: 'cover', title: '半掩體（過不去）' },
  door_locked: { kind: 'locked', mark: '鎖', title: '上鎖的門' },
  furniture: { kind: 'building', title: '家具' },
  post: { kind: 'counter', title: '櫃台' },
}

/**
 * 街上的擺設（引擎的 scenery：攤位、貨箱、花台……；玩家回饋②）：走得過去，所以底下是街道，只壓一層淡色加右上角的小方塊，看得出那裡有東西；
 * 不用掩體的橘框，也不進 BLOCKED_CELL。玩家自己的世界包沒寫圖例的 o、O 還是掩體，照 BLOCKED_CELL 畫成擋路的。
 */
export const SCENERY_CELL: Readonly<CellInfo> = { kind: 'street', tint: 'var(--ink-3)', mark: '▪', title: '擺設' }

/**
 * 車廂的格子（引擎的 ride 地圖：牆 wall、地板 floor、出入口 entry、座位 half_cover）換成畫面的樣式；沒看過的是空白。
 * 站在月台還是車廂由引擎的 gridView().sheet 決定，這裡只畫格子。
 */
export function rideCellOf(kind: string | null): CellInfo {
  switch (kind) {
    case null: return { kind: 'void' }
    case 'wall': return { kind: 'wall' }
    case 'entry': return { kind: 'door', title: '出入口（車門、月台入口）' }
    case 'half_cover': return { kind: 'building', title: '座位' }
    case 'scenery': return { ...SCENERY_CELL }
    default: return BLOCKED_CELL[kind] ? { ...BLOCKED_CELL[kind]! } : { kind: 'hall' }
  }
}

/** 設施名字的第一個有意義的字（0lj-G）：用短名，略過開頭的標點、括號、引號，取第一個中文字或英數字；沒有就回空字串。 */
export function facGlyph(name: string): string {
  const m = placeShort(name).match(/[\p{Script=Han}\p{L}\p{N}]/u)
  return m ? m[0].toUpperCase() : ''
}
const glyphOf = (name: string): { glyph?: string } => { const g = facGlyph(name); return g ? { glyph: g } : {} }

/** 這一格長什麼樣子：出口畫箭頭與「往某某」、設施畫圖標與名字、站著的那間設施標色。 */
export function cellInfo(x: number, y: number, grid: GridView, world: WorldView, icons: Record<string, string> = {}): CellInfo {
  const kind = grid.cells[y]?.[x]
  if (!kind) return { kind: 'void' }
  const at = (p: { at: [number, number] | null }) => p.at !== null && p.at[0] === x && p.at[1] === y
  if (kind === 'facility') {
    const f = world.facilities.find(at)
    // 有小地圖的設施畫成門（0r；UI.md 3.16）：關著的灰掉並寫引擎的原因
    // 0lj-A：門格也帶自己的圖標（和 fac 同一個取法），名字用 placeShort；門框樣式（.k-door）只管「可以走進去」的辨識
    if (f?.room) return { kind: 'door', ...(icons[f.marker] ? { icon: icons[f.marker] } : {}), ...glyphOf(f.name), title: f.open && !f.reason ? placeShort(f.name) : `${placeShort(f.name)}（${hoursShown(f.reason ?? '現在沒有開')}）`, ...(f.open && !f.reason ? {} : { dim: true }), ...(f.marker === world.facility?.marker ? { tint: 'var(--a)' } : {}) }
    if (f) return { kind: 'fac', ...(icons[f.marker] ? { icon: icons[f.marker] } : {}), ...glyphOf(f.name), title: f.open && !f.reason ? placeShort(f.name) : `${placeShort(f.name)}（${hoursShown(f.reason ?? '現在沒有開')}）`, ...(f.marker === world.facility?.marker ? { tint: 'var(--a)' } : {}) }
  }
  if (kind === 'entry') {
    // 人在店裡：門口是回街上（不拿街區出口的座標比：店裡的門和街區出口可能同一個座標）
    if (world.room) return { kind: 'exit', mark: '↩', title: '回到街上' }
    const e = world.exits.find(at)
    // 封住的橋（DOWNTIME 6.2 節）：畫成「×」，原因是引擎的 closed.reason
    if (e?.closed) return { kind: 'exit', mark: '×', title: e.closed.reason }
    if (e) return { kind: 'exit', mark: '→', title: `往${e.toName}` }
  }
  if (kind === 'scenery') return { ...SCENERY_CELL }
  const blocked = BLOCKED_CELL[kind]
  if (blocked && kind !== 'wall') return { ...blocked }
  return { kind: KIND_STYLE[kind] ?? 'street' }
}

/** 地圖區的標題（UI.md 3.16）：店裡是「<街區>・<設施>」加營業時間的字（引擎的 room.hours）；街上只有街區名、hours 是 null */
export function placeTitle(view: WorldView): { title: string; hours: string | null } {
  if (view.room) return { title: `${view.block?.name ?? ''}・${view.room.name}`, hours: view.room.hours }
  return { title: view.block?.name ?? '', hours: null }
}

/** 介面自己組的設施服務（不是 usesOf 給的）在店裡算顧店的人的：counter 不相鄰時，沒有原因的項目都用 counter.reason 灰掉；已經有原因的照舊。counter 是 null 或相鄰原樣回傳 */
export function atCounter<T extends { reason?: string | null }>(items: T[], counter: Counter | null): T[] {
  if (!counter || counter.near) return items
  return items.map((x) => (x.reason ? x : { ...x, reason: counter.reason }))
}

/** 迷霧：看過的格子顯示，沒看過的蓋住。 */
export const fogOf = (x: number, y: number, grid: GridView): 'hidden' | 'visible' => (grid.cells[y]?.[x] ? 'visible' : 'hidden')

/** 這一塊的出口，照位置由上到下、由左到右排（右欄「出口」列表）。 */
export function exitList(world: WorldView, lock: string | null = null): WorldView['exits'] {
  // lock：整塊街區的出口都走不了的原因（例：潛入中人還在身體躺的街區，引擎的活動擋下走動；0hv C6）。
  // 它比出口自己的原因（店裡「先從門口出去」、上鎖的門）更根本：照後者做了還是走不了，要先登出（0i7）
  return [...world.exits].map((x) => (lock ? { ...x, blocked: lock } : x)).sort((a, b) => (a.at?.[1] ?? 99) - (b.at?.[1] ?? 99) || (a.at?.[0] ?? 99) - (b.at?.[0] ?? 99))
}

/** 一張室內的圖（店、住處）的門口那一格（引擎的格子種類 entry）；這一層沒有是 null */
export function entryOf(grid: Pick<GridView, 'cells'> | null): [number, number] | null {
  for (const [y, row] of (grid?.cells ?? []).entries()) { const x = row.indexOf('entry'); if (x >= 0) return [x, y] }
  return null
}

/** 設施的圖標（0du）：設施自己寫的 `icon`（block 資料的 facilities[標記].icon）蓋過種類的圖示（lib/facilityIcon）；種類也沒有圖示就不畫。 */
export function facilityIcons(block: { facilities?: Record<string, { icon?: string; type?: string }> } | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [marker, f] of Object.entries(block?.facilities ?? {})) {
    const id = facilityIcon(f.type, f.icon)
    if (id) out[marker] = id
  }
  return out
}

// ---- 「這裡」 ----

/** auto：引擎說「站上這一格就自動做」（GridUse.auto；介面在走上來時代按一次，block 不是 null 不代按） */
export interface HereItem { id: string; name: string; reason: string | null; auto?: true }

/** 站著的這一格能做的事：引擎一項一項給的（設施的、各功能的），灰掉的帶引擎的原因。 */
export function hereItems(grid: GridView | null): HereItem[] {
  return (grid?.here.uses ?? []).flatMap((u): HereItem[] => {
    const auto = u.auto === true ? { auto: true as const } : {}
    // 封住的橋（DOWNTIME 6.2 節）：引擎一項的付錢過、硬闖，畫面拆成要選的兩項；名字、原因照引擎那一項。
    // 戒嚴（bridges.fee 是 null，使用者 2026-12-04）：引擎不列 world.pay，這裡就沒有付錢過的兩項，只剩硬闖的兩項（不自己判斷，引擎沒給就不畫）
    const split = BRIDGE_SPLIT[u.id]
    return split ? split.map(([suffix, label]) => ({ id: `${u.id}:${suffix}`, name: `${u.name}・${label}`, reason: u.block, ...auto })) : [{ id: u.id, name: u.name, reason: u.block, ...auto }]
  })
}

/** 封橋的兩個入口各拆成兩項（world.pay → 現金／帳戶；world.force → 威嚇／交涉）；後綴是 e.world.pay／force 的參數 */
const BRIDGE_SPLIT: Record<string, Array<[string, string]>> = {
  'world.pay': [['cash', '現金'], ['cred', '帳戶']],
  'world.force': [['intimidate', '威嚇'], ['negotiate', '交涉']],
}

// ---- 城市地圖 ----

export interface CityDistrictView { id: string; name: string; grade: number; x: number | null; y: number | null; price: number | null; security: string; style: string; customs: string; blocks: Array<{ id: string; name: string; kind: 'block' | 'bridge' }>; states: DistrictStateRow[] }

/** 區的規矩（district 的 customs 描述欄；M7-engine-E GE4）：常駐的規則不列在區域狀態裡，玩家從這一句讀到。沒寫是空字串。 */
export function customsOf(entry: Record<string, unknown> | undefined): string {
  return typeof entry?.customs === 'string' ? playerPart(entry.customs.trim()) : ''
}
/** 規矩全文照資料一行一條（資料用換行分條）；空行不留 */
export const customsLines = (text: string): string[] => text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '')
/** 開發註記的記號：暫定、工單編號（M7-xxx）、規格章節（EVENTS 2.2、2.4 節）、英文 key（neighborhood、foo_bar） */
const DEV_NOTE = /暫定|\bM\d+-[A-Za-z]|[A-Z]{3,}\s*\d|\d+(?:\.\d+)?\s*節|\b[a-z]+_[a-z_]+\b|\bneighborhood\b/
/** 說明裡夾了開發註記時只留玩家看的那一段：每一行從第一個帶開發記號的句子起整段丟掉（資料該把兩者分開，見 0ao 報告）。 */
export function playerPart(text: string): string {
  return text.split('\n').map((line) => {
    const sentences = line.split(/(?<=。)/)
    const at = sentences.findIndex((x) => DEV_NOTE.test(x))
    return (at < 0 ? sentences : sentences.slice(0, at)).join('').trim()
  }).filter(Boolean).join('\n')
}

/** 區與街區怎麼連（cityGraph）加上區的資料（地圖位置 map_x／map_y、物價、治安 security 與風格 style：district 內容的欄位，沒寫就空著）。 */
export function cityMapView(graph: CityGraph, entry: (kind: string, id: string) => Record<string, unknown> | undefined, states: DistrictStateViewData[] = []): CityDistrictView[] {
  return graph.districts.map(d => {
    const e = entry('district', d.id) ?? {}
    // 沒寫位置的區不放熱點（x、y 是 null）：不編一個位置，免得八個區疊在同一點（0fe）；畫面另有一排區的按鈕，每一區都點得到
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    return {
      id: d.id, name: d.name, grade: d.grade, x: num(e.map_x), y: num(e.map_y), price: typeof e.price_mult === 'number' ? e.price_mult : null,
      security: typeof e.security === 'string' ? e.security : '', style: typeof e.style === 'string' ? e.style : '', customs: customsOf(e),
      blocks: d.blocks.flatMap(id => graph.blocks.filter(b => b.id === id).map(b => ({ id: b.id, name: b.name, kind: b.kind }))),
      // 這一區現在的區域狀態（DOWNTIME 6.3 節）：引擎的 cityStateView 同一區那一份的列
      states: states.find(s => s.district === d.id)?.rows ?? [],
    }
  })
}

/** 計程車能去的地方（車站）在某一塊街區裡的，車站名稱順序照引擎。 */
export function taxiTargetsIn(view: TransitView, block: string): TransitView['taxi']['destinations'] {
  return view.taxi.destinations.filter(d => d.block === block)
}

// ---- 搭車 ----

export const PERIOD_NAME: Record<string, string> = { peak: '尖峰', night: '深夜', day: '平時' }

/** 路線條：每一站的樣式（過了的變淡、現在停靠的亮起、目的地金框）。 */
export function stripClass(s: RideView['stops'][number]): string {
  return [s.state, s.dest ? 'dest' : ''].filter(Boolean).join(' ')
}
