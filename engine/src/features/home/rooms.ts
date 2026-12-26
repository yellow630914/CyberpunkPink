// L6 功能 home：房間的用途（M5-home-furnish；DOWNTIME 7.4 節「用途由房間裡的家具推出來」與那張表；UI 第 12 節）。
// 用途照房間裡的家具推：規則表 home_rule.uses 的順序就是預設的優先（越專門的越前面）；同時滿足好幾種時預設第一個，玩家可以從滿足的裡面改選
// （Base.rooms[區塊].use）；條件不再滿足、或和預設一樣時改選就失效（擺放、搬走、收起之後會被拿掉）；浴廁這類 fixed_use 的房間用途寫死、不推。
// 每一種用途可以寫 tags，被玩家關掉的內容篩選（tagsAllowed）標籤在其中，這個用途不出現（遊戲間：契約支配）。純函式。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { tagsAllowed } from '../../core'
import type { FurnDef, Layout, RoomDef } from './furn'
import { defOfRow, furnDef, layoutAt, roomAtCell } from './furn'
import type { Base, FurnitureRow, UseRule } from './model'
import { basesHere, homeRules, readHome } from './model'
import { residentRoomsOf } from './people'


export { residentRoomsOf }

/** 一間房現在的樣子。 */
export interface RoomInfo {
  /** 區塊的字母 */
  zone: string
  name: string
  /** 這間房可以擺東西的地板有幾格 */
  cells: number
  /** 這些地板格在哪裡（版面的哪一張圖、x、y；畫面畫房間的外框用） */
  tiles: Array<{ sheet: string; x: number; y: number }>
  /** 房裡的家具（uid） */
  furniture: string[]
  /** 房裡的家具件數（固定設備不算）與家具位 */
  used: number
  slots: number
  /** 用途寫死的房間 */
  fixed_use?: string
  garage: boolean
  store: boolean
  /** 現在滿足的用途（規則表的順序）；固定用途的房間是空的 */
  qualified: UseRule[]
  /** 現在的用途：玩家改選的（要在 qualified 裡）或第一個；沒有是 null */
  use: UseRule | null
  /** 玩家有沒有改選（改選的就是 use） */
  chosen: boolean
}

const funcCount = (defs: FurnDef[], any: readonly string[]): number => defs.filter((d) => d.funcs.some((f) => any.includes(f))).length

/** 一間房滿足哪些用途（規則表的順序；被內容篩選關掉的不出現）。 */
function qualify(state: Pick<GameState, 'rules'>, rules: readonly UseRule[], room: RoomDef, defs: FurnDef[], guestHere: boolean): UseRule[] {
  if (room.fixed_use !== undefined) return []
  return rules.filter((u) => {
    if (!tagsAllowed(state.rules, u.tags)) return false
    if (u.any && funcCount(defs, u.any) < (u.min ?? 1)) return false
    if (u.room === 'garage' && !room.garage) return false
    if (u.guest && !guestHere) return false
    return true
  })
}

/** 這一處每一間房的樣子（版面裡 rooms 的順序）。沒有版面是空的。可以傳家具表（要試擺的時候用）。 */
export function roomsInfo(k: Kernel, state: GameState, base: Base, o: { rows?: readonly FurnitureRow[]; layout?: Layout | null; choices?: Base['rooms'] } = {}): RoomInfo[] {
  const rules = homeRules(k)
  const layout = o.layout !== undefined ? o.layout : layoutAt(k, base, base.level, rules.slots_default)
  if (!layout) return []
  const rows = o.rows ?? base.furniture
  const choices = o.choices ?? base.rooms
  const guest = new Set(residentRoomsOf(k, state, base))
  const inRoom = new Map<string, FurnitureRow[]>()
  for (const r of rows) {
    const room = roomAtCell(layout, r.sheet, r.x, r.y)
    if (room) inRoom.set(room.zone, [...(inRoom.get(room.zone) ?? []), r])
  }
  const cells = new Map<string, number>()
  const tiles = new Map<string, Array<{ sheet: string; x: number; y: number }>>()
  for (const id of layout.order) {
    const s = layout.sheets[id]!
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const z = s.zoneAt(x, y)
        const kind = s.kindAt(x, y)
        if (z && layout.rooms[z] && (kind === 'floor' || kind === 'ground') && !s.markerAt(x, y)) {
          cells.set(z, (cells.get(z) ?? 0) + 1)
          tiles.set(z, [...(tiles.get(z) ?? []), { sheet: id, x, y }])
        }
      }
    }
  }
  return Object.values(layout.rooms).map((room) => {
    const list = inRoom.get(room.zone) ?? []
    const defs = list.map((r) => defOfRow(k, r))
    const qualified = qualify(state, rules.uses, room, defs, guest.has(room.zone))
    const pick = choices[room.zone]?.use
    const picked = pick ? qualified.find((u) => u.id === pick) : undefined
    return {
      zone: room.zone, name: room.name, cells: cells.get(room.zone) ?? 0, tiles: tiles.get(room.zone) ?? [], furniture: list.map((r) => r.uid), used: defs.filter((d) => !d.fixed).length, slots: room.slots,
      ...(room.fixed_use !== undefined ? { fixed_use: room.fixed_use } : {}), garage: room.garage === true, store: room.store === true, qualified,
      use: picked ?? qualified[0] ?? null, chosen: !!picked && picked.id !== qualified[0]?.id,
    }
  })
}

/** 拿掉失效的改選：不在滿足的用途裡、或和預設一樣的。擺放、搬走、收起之後呼叫，回傳新的 rooms。 */
export function pruneChoices(k: Kernel, state: GameState, base: Base, rows: readonly FurnitureRow[]): Base['rooms'] {
  const out: Base['rooms'] = {}
  const info = roomsInfo(k, state, base, { rows, choices: base.rooms })
  for (const r of info) {
    const want = base.rooms[r.zone]?.use
    if (want && r.qualified.some((u) => u.id === want) && r.qualified[0]!.id !== want) out[r.zone] = { use: want }
  }
  return out
}

/** 這一處有沒有一間房現在的用途是 use。 */
export const hasUse = (k: Kernel, state: GameState, base: Base, use: string): boolean => roomsInfo(k, state, base).some((r) => r.use?.id === use)

// ---- 給畫面的 ----

export interface RoomView {
  zone: string
  name: string
  /** 地板有幾格（可以擺東西的） */
  cells: number
  /** 這些地板格在哪裡（版面的哪一張圖、x、y）；畫面畫房間的外框用。cells 已經是格數，所以這一欄叫 tiles */
  tiles: Array<{ sheet: string; x: number; y: number }>
  /** 每一張圖上這間房的外框（左上角與寬高） */
  rects: Array<{ sheet: string; x: number; y: number; w: number; h: number }>
  furniture: Array<{ uid: string; item: string; name: string }>
  /** 家具幾件／家具位（固定設備不算件數） */
  used: number
  slots: number
  fixed_use?: string
  /** 現在滿足的用途（給選單） */
  qualified: Array<{ id: string; name: string; need: string; effect: string }>
  /** 現在的用途；固定用途的房間是它的名字 */
  use: { id: string; name: string } | null
  chosen: boolean
  /** 沒有用途、但放得下機甲的房間：擺哪一件家具就有車庫的用途、那一件在哪幾間店買（內容的 shop.fixed）。其他房間沒有這一欄（fix-v017 F14） */
  garage_tip?: { use: string; item: string; shops: string[] }
}

/** 每一張圖上這些格子的外框。 */
function rectsOf(tiles: ReadonlyArray<{ sheet: string; x: number; y: number }>): Array<{ sheet: string; x: number; y: number; w: number; h: number }> {
  const out = new Map<string, { sheet: string; x0: number; y0: number; x1: number; y1: number }>()
  for (const t of tiles) {
    const r = out.get(t.sheet)
    if (!r) out.set(t.sheet, { sheet: t.sheet, x0: t.x, y0: t.y, x1: t.x, y1: t.y })
    else {
      r.x0 = Math.min(r.x0, t.x)
      r.y0 = Math.min(r.y0, t.y)
      r.x1 = Math.max(r.x1, t.x)
      r.y1 = Math.max(r.y1, t.y)
    }
  }
  return [...out.values()].map((r) => ({ sheet: r.sheet, x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 }))
}

/** 放得下機甲、還沒有用途的房間差哪一件家具，與哪幾間店固定賣它（只讀內容；內容沒有就沒有這一欄）。 */
function garageTip(k: Kernel, uses: readonly UseRule[]): RoomView['garage_tip'] {
  const use = uses.find((u) => u.room === 'garage')
  const c = k.content
  const rack = use?.any && c.hasKind('item') ? c.list<ContentEntry & { name?: string }>('item').find((i) => furnDef(k, i.id)?.funcs.some((f) => use.any!.includes(f))) : undefined
  if (!use || !rack) return undefined
  type Shop = ContentEntry & { name?: string; district?: string; block?: string; fixed?: string[] }
  const name = (kind: string, id: string | undefined): string => (id && c.hasKind(kind) ? (c.get<ContentEntry & { name?: string }>(kind, id)?.name ?? '') : '')
  const shops = c.hasKind('shop') ? c.list<Shop>('shop').filter((s) => (s.fixed ?? []).includes(rack.id)).map((s) => `${name('district', s.district)}${name('block', s.block)}的${s.name ?? s.id}`) : []
  return { use: use.name, item: rack.name ?? rack.id, shops }
}

/** 每一處房間的畫面資料：名字、格數、家具幾件／家具位、滿足的用途、現在的用途（UI 第 12 節的「房間」）。base 不寫是人在的那一處（在裡面的、站著的），再沒有是家。 */
export function roomsView(k: Kernel, state: GameState, baseId?: string): RoomView[] {
  const b = pickBase(state, baseId)
  if (!b) return []
  const tip = garageTip(k, homeRules(k).uses)
  return roomsInfo(k, state, b).map((r) => ({
    ...(tip && r.garage && !r.use && r.fixed_use === undefined ? { garage_tip: tip } : {}),
    zone: r.zone, name: r.name, cells: r.cells, tiles: r.tiles.map((t) => ({ ...t })), rects: rectsOf(r.tiles),
    furniture: r.furniture.map((uid) => {
      const row = b.furniture.find((f) => f.uid === uid)!
      return { uid, item: row.item, name: furnDef(k, row.item)?.name ?? row.item }
    }),
    used: r.used, slots: r.slots, ...(r.fixed_use !== undefined ? { fixed_use: r.fixed_use } : {}),
    qualified: r.qualified.map((u) => ({ id: u.id, name: u.name, need: u.need ?? '', effect: u.effect ?? '' })),
    use: r.fixed_use !== undefined ? { id: 'fixed', name: r.fixed_use } : r.use ? { id: r.use.id, name: r.use.name } : null, chosen: r.chosen,
  }))
}

/** 挑一處：給了 id 就是它；沒給是人在的那一處（在裡面的，或站著的）；再沒有是家。 */
export function pickBase(state: Pick<GameState, 'ext' | 'location' | 'maps'>, id?: string): Base | null {
  const h = readHome(state)
  if (id) return h.bases[id] ?? null
  if (h.inside && h.bases[h.inside.base] && state.maps.at?.map === h.inside.map) return h.bases[h.inside.base]!
  return basesHere(state)[0] ?? (h.main ? (h.bases[h.main] ?? null) : null)
}

/** 站著的格子（給擺放檢查）：這一處的地圖裡主角站的位置；不在裡面是 null。 */
export function standingCell(state: Pick<GameState, 'maps' | 'ext'>, base: Pick<Base, 'id'>): { sheet: string; x: number; y: number } | null {
  const h = readHome(state)
  const at = state.maps.at
  if (!at || !h.inside || h.inside.base !== base.id || at.map !== h.inside.map) return null
  return { sheet: at.sheet, x: at.x, y: at.y }
}

