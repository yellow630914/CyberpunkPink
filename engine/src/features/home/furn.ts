// L6 功能 home：家具的資料與版面的讀法（M5-home-furnish；DOWNTIME 7.4、7.5 節；dev/adr/0020 第十節、V47）。
// 純函式，不碰登錄表：物品的 furniture 欄位（格式與讀法）、家具的佔地與轉向、版面（special_map，kind 為 home）裡房間的資料、
// 一處住處現在這一級的版面（Sheet 與 rooms）、被家具佔住的格子。擺放的檢查在 place.ts，房間用途與舒適度在 rooms.ts、comfort.ts。

import type { ContentEntry, Kernel, SheetDef, SpecialMapEntry } from '../../core'
import { Sheet, isRecord, isSafeInt, pointKey } from '../../core'
import type { Base, FurnitureRow, Rot } from './model'
import { FURN_FUNCS, MAP_KIND, isText, layoutOf } from './model'

type Cx = Pick<Kernel, 'content'>

/** 房間的限定旗標：整備架只能放在 garage、倉庫貨架只能放在 store（倉庫用途或店面的後場）。 */
export const ROOM_FLAGS = ['garage', 'store'] as const

// ---- 物品的 furniture 欄位 ----

/** 一件家具的定義（讀自物品的 furniture 欄位；DOWNTIME 7.5）。 */
export interface FurnDef {
  item: string
  name: string
  /** 功能（FURN_FUNCS 的字） */
  funcs: string[]
  comfort: number
  style?: string
  /** 床位數 */
  beds: number
  w: number
  h: number
  /** 只能放的房間種類（garage、store）；空是都能放 */
  rooms: string[]
  /** 儲物容量（種）；沒有是 0 */
  storage: number
  /** 保險箱（可以放現金晶片） */
  safe: boolean
  /** 訪客座 */
  seats: number
  /** 固定設備：不算家具位 */
  fixed: boolean
  /** 成人向 */
  adult: boolean
}

const funcsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === 'string') : [])

/** 物品的 furniture 欄位格式問題（空的是合格）。 */
export function furnProblems(f: unknown): string[] {
  if (!isRecord(f)) return ['furniture 要是一個物件 { function, comfort, size, ... }']
  const p: string[] = []
  const fn = f.function
  const list = typeof fn === 'string' ? [fn] : Array.isArray(fn) ? fn : null
  if (!list || list.length === 0) p.push('furniture.function 要是功能（或功能的陣列）')
  else for (const x of list) if (!(FURN_FUNCS as readonly unknown[]).includes(x)) p.push(`furniture.function 裡的「${String(x)}」不是功能（${FURN_FUNCS.join('、')}）`)
  if (!(isSafeInt(f.comfort) && f.comfort >= -20 && f.comfort <= 50)) p.push('furniture.comfort 要是整數（-20～50）')
  if (!(Array.isArray(f.size) && f.size.length === 2 && f.size.every((n) => isSafeInt(n) && n >= 1 && n <= 12))) p.push('furniture.size 要是 [寬, 高]（各 1～12 的整數）')
  if (f.beds !== undefined && !(isSafeInt(f.beds) && f.beds >= 0 && f.beds <= 10)) p.push('furniture.beds 要是 0～10 的整數')
  if (f.style !== undefined && !isText(f.style)) p.push('furniture.style 要是風格標籤的字串')
  if (f.rooms !== undefined && !(Array.isArray(f.rooms) && f.rooms.every((r) => (ROOM_FLAGS as readonly unknown[]).includes(r)))) p.push(`furniture.rooms 要是房間種類的陣列（${ROOM_FLAGS.join('、')}）`)
  if (f.storage !== undefined && !(isSafeInt(f.storage) && f.storage >= 0 && f.storage <= 200)) p.push('furniture.storage（容量，種）要是 0～200 的整數')
  if (f.safe !== undefined && typeof f.safe !== 'boolean') p.push('furniture.safe 要是布林值')
  if (f.seats !== undefined && !(isSafeInt(f.seats) && f.seats >= 0 && f.seats <= 20)) p.push('furniture.seats 要是 0～20 的整數')
  if (f.fixed !== undefined && typeof f.fixed !== 'boolean') p.push('furniture.fixed 要是布林值')
  if (f.adult !== undefined && typeof f.adult !== 'boolean') p.push('furniture.adult 要是布林值')
  const storing = list?.includes('storage') || list?.includes('safe') || f.safe === true
  if (storing && !(isSafeInt(f.storage) && f.storage >= 1)) p.push('儲物或保險箱的家具要寫 furniture.storage（容量，種）')
  return p
}

/** 物品有沒有 furniture 欄位且格式對：對就回定義，不是家具回 null。 */
export function furnDef(k: Cx, item: string): FurnDef | null {
  if (!k.content.hasKind('item') || !k.content.has('item', item)) return null
  const e = k.content.get<ContentEntry & Record<string, unknown>>('item', item)
  const f = e?.furniture
  if (!e || f === undefined || furnProblems(f).length > 0) return null
  const r = f as Record<string, unknown>
  const size = r.size as [number, number]
  const funcs = funcsOf(r.function)
  return {
    item, name: typeof e.name === 'string' && e.name ? e.name : item, funcs, comfort: r.comfort as number,
    ...(isText(r.style) ? { style: r.style } : {}), beds: isSafeInt(r.beds) ? r.beds : 0, w: size[0], h: size[1],
    rooms: Array.isArray(r.rooms) ? (r.rooms as string[]) : [], storage: isSafeInt(r.storage) ? r.storage : 0,
    safe: r.safe === true || funcs.includes('safe'), seats: isSafeInt(r.seats) ? r.seats : 0, fixed: r.fixed === true, adult: r.adult === true,
  }
}

/** 一件擺好的家具的定義；物品不見了（內容換過）就當 1×1、沒有功能、舒適 0。 */
export function defOfRow(k: Cx, row: Pick<FurnitureRow, 'item'>): FurnDef {
  return furnDef(k, row.item) ?? { item: row.item, name: row.item, funcs: [], comfort: 0, beds: 0, w: 1, h: 1, rooms: [], storage: 0, safe: false, seats: 0, fixed: false, adult: false }
}

/** 是儲物的家具（置物箱、衣櫃……或保險箱）：有 storage 容量，功能是 storage 或 safe。 */
export const isBox = (d: FurnDef): boolean => d.storage > 0 && (d.funcs.includes('storage') || d.safe)

// ---- 佔地 ----

/** 轉向之後的寬高（90、270 度寬高對調）。 */
export function footprint(d: Pick<FurnDef, 'w' | 'h'>, rot: Rot): { w: number; h: number } {
  return rot === 90 || rot === 270 ? { w: d.h, h: d.w } : { w: d.w, h: d.h }
}

/** 一件家具佔住的格子（左上角加寬高）。 */
export function cellsOf(at: { x: number; y: number }, d: Pick<FurnDef, 'w' | 'h'>, rot: Rot): Array<{ x: number; y: number }> {
  const f = footprint(d, rot)
  const out: Array<{ x: number; y: number }> = []
  for (let dy = 0; dy < f.h; dy++) for (let dx = 0; dx < f.w; dx++) out.push({ x: at.x + dx, y: at.y + dy })
  return out
}

/** 一件擺好的家具佔住的格子。 */
export const rowCells = (k: Cx, row: FurnitureRow): Array<{ x: number; y: number }> => cellsOf(row, defOfRow(k, row), row.rot)

// ---- 版面 ----

/** 版面裡一間房（special_map.rooms 的一筆）。 */
export interface RoomDef {
  /** 區塊的字母（zones 裡的小寫字母） */
  zone: string
  name: string
  /** 家具位 */
  slots: number
  /** 用途寫死的房間（浴廁）：不推用途，名字就是用途 */
  fixed_use?: string
  /** 放得下機甲 */
  garage?: boolean
  /** 倉庫或店面的後場（倉庫貨架放得下） */
  store?: boolean
}

/** 一處住處現在這一級的版面：地圖定義、每張圖、房間。 */
export interface Layout {
  map: SpecialMapEntry
  sheets: Record<string, Sheet>
  /** 圖的順序（版面裡 sheets 的順序） */
  order: string[]
  rooms: Record<string, RoomDef>
}

/** special_map 的 rooms 欄位的格式問題（空的是合格）。 */
export function roomsProblems(rooms: unknown): string[] {
  if (rooms === undefined) return []
  if (!isRecord(rooms)) return ['rooms 要是 { 區塊的字母: { name, slots, fixed_use?, garage?, store? } }']
  const p: string[] = []
  for (const [z, r] of Object.entries(rooms)) {
    if (!/^[a-z]$/.test(z)) p.push(`rooms.${z}：區塊的字母要是一個小寫字母（zones 裡的字）`)
    if (!isRecord(r)) {
      p.push(`rooms.${z} 要是 { name, slots, fixed_use?, garage?, store? }`)
      continue
    }
    if (!isText(r.name)) p.push(`rooms.${z}.name 要有名字`)
    if (r.slots !== undefined && !(isSafeInt(r.slots) && r.slots >= 0 && r.slots <= 99)) p.push(`rooms.${z}.slots（家具位）要是 0～99 的整數`)
    if (r.fixed_use !== undefined && !isText(r.fixed_use)) p.push(`rooms.${z}.fixed_use 要是字串（用途寫死的房間的名字）`)
    if (r.garage !== undefined && typeof r.garage !== 'boolean') p.push(`rooms.${z}.garage 要是布林值`)
    if (r.store !== undefined && typeof r.store !== 'boolean') p.push(`rooms.${z}.store 要是布林值`)
  }
  return p
}

/** 一張版面的房間（rooms 沒寫 slots 的用 slotsDefault）。格式不對的略過。 */
export function roomsOf(map: { rooms?: unknown } | SpecialMapEntry, slotsDefault: number): Record<string, RoomDef> {
  const out: Record<string, RoomDef> = {}
  const raw = (map as { rooms?: unknown }).rooms
  if (!isRecord(raw)) return out
  for (const [z, r] of Object.entries(raw)) {
    if (!/^[a-z]$/.test(z) || !isRecord(r) || !isText(r.name)) continue
    out[z] = {
      zone: z, name: r.name, slots: isSafeInt(r.slots) && r.slots >= 0 ? r.slots : slotsDefault,
      ...(isText(r.fixed_use) ? { fixed_use: r.fixed_use } : {}), ...(r.garage === true ? { garage: true } : {}), ...(r.store === true ? { store: true } : {}),
    }
  }
  return out
}

/** 這一處某一級的版面（沒畫、不是家的版面是 null）。 */
export function layoutAt(k: Cx, base: Pick<Base, 'residence'>, level: number, slotsDefault: number): Layout | null {
  const id = layoutOf(k, base, level)
  if (!id) return null
  const map = k.content.get<SpecialMapEntry>(MAP_KIND, id)
  if (!map || map.kind !== 'home') return null
  const sheets: Record<string, Sheet> = {}
  const order: string[] = []
  for (const def of map.sheets as SheetDef[]) {
    sheets[def.id] = new Sheet(def)
    order.push(def.id)
  }
  return { map, sheets, order, rooms: roomsOf(map, slotsDefault) }
}

/** 一格在版面裡屬於哪一間房：zones 的字母有列在 rooms 就是那間，沒有列（走廊）或沒有字母是 null。 */
export function roomAtCell(layout: Layout, sheet: string, x: number, y: number): RoomDef | null {
  const s = layout.sheets[sheet]
  const z = s?.zoneAt(x, y)
  return z ? (layout.rooms[z] ?? null) : null
}

/** 一格是不是可以擺家具的地板：沒有補丁時是 floor 或 ground、不是標記、不是連接格也不是連接格的著陸格。 */
export function plainFloor(layout: Layout, sheet: string, x: number, y: number): boolean {
  const s = layout.sheets[sheet]
  if (!s || !s.inBounds(x, y)) return false
  const kind = s.kindAt(x, y)
  if (kind !== 'floor' && kind !== 'ground') return false
  return !specialCell(layout, sheet, x, y)
}

/** 標記格、連接格、別張圖接過來的著陸格（家具壓在上面會讓尋路出錯，M5-core-seams 的提醒）。 */
export function specialCell(layout: Layout, sheet: string, x: number, y: number): boolean {
  const s = layout.sheets[sheet]
  if (!s) return false
  if (s.markerAt(x, y) || s.linkAt(x, y)) return true
  for (const id of layout.order) {
    for (const l of layout.sheets[id]!.def.links ?? []) {
      if (l.to !== sheet || !l.land) continue
      if (l.land[0] === x && l.land[1] === y) return true
    }
  }
  return false
}

/** 被家具佔住的格子：'sheet:x,y' → 那件家具的 uid。ignore 是要略過的那一件（搬它的時候）。 */
export function occupancy(k: Cx, rows: readonly FurnitureRow[], ignore?: string): Map<string, string> {
  const m = new Map<string, string>()
  for (const r of rows) {
    if (r.uid === ignore) continue
    for (const c of rowCells(k, r)) m.set(`${r.sheet}:${pointKey(c.x, c.y)}`, r.uid)
  }
  return m
}

/** 一份家具要補在地圖實例上的格子（map.sheet 的 cells）：每一張圖一份 { 'x,y': { kind: 'furniture' } }。 */
export function furnitureCells(k: Cx, rows: readonly FurnitureRow[]): Record<string, Record<string, { kind: string }>> {
  const out: Record<string, Record<string, { kind: string }>> = {}
  for (const r of rows) {
    const cells = (out[r.sheet] ??= {})
    for (const c of rowCells(k, r)) cells[pointKey(c.x, c.y)] = { kind: 'furniture' }
  }
  return out
}
