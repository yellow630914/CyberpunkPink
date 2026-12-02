// L6 功能 home：房間的用途（M5-home-furnish；DOWNTIME 7.4 節「用途由房間裡的家具推出來」與那張表；UI 第 12 節）。
// 用途照房間裡的家具推：規則表 home_rule.uses 的順序就是預設的優先（越專門的越前面）；同時滿足好幾種時預設第一個，玩家可以從滿足的裡面改選
// （Base.rooms[區塊].use）；條件不再滿足、或和預設一樣時改選就失效（擺放、搬走、收起之後會被拿掉）；浴廁這類 fixed_use 的房間用途寫死、不推。
// 每一種用途可以寫 tags，被玩家關掉的內容篩選（tagsAllowed）標籤在其中，這個用途不出現（遊戲間：契約支配）。純函式。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, tagsAllowed } from '../../core'
import type { FurnDef, Layout, RoomDef } from './furn'
import { defOfRow, furnDef, layoutAt, roomAtCell } from './furn'
import type { Base, FurnitureRow, UseRule } from './model'
import { basesHere, homeRules, readHome, residenceEntry, writeHome } from './model'
import { activityBlock, draftOf } from './ops'

type Cx = Pick<Kernel, 'content'>

/** 有住戶或留宿的人睡在哪幾間（區塊的字母）：客房用途的條件（DOWNTIME 7.4）。住戶是 M5-home-people 的事，這一張先給空的；那一張改這裡。 */
export const residentRoomsOf = (_k: Cx, _state: Pick<GameState, 'ext'>, _base: Base): string[] => []

/** 一間房現在的樣子。 */
export interface RoomInfo {
  /** 區塊的字母 */
  zone: string
  name: string
  /** 這間房可以擺東西的地板有幾格 */
  cells: number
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
export function roomsInfo(k: Kernel, state: Pick<GameState, 'ext' | 'rules'>, base: Base, o: { rows?: readonly FurnitureRow[]; layout?: Layout | null; choices?: Base['rooms'] } = {}): RoomInfo[] {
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
  for (const id of layout.order) {
    const s = layout.sheets[id]!
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const z = s.zoneAt(x, y)
        const kind = s.kindAt(x, y)
        if (z && layout.rooms[z] && (kind === 'floor' || kind === 'ground') && !s.markerAt(x, y)) cells.set(z, (cells.get(z) ?? 0) + 1)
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
      zone: room.zone, name: room.name, cells: cells.get(room.zone) ?? 0, furniture: list.map((r) => r.uid), used: defs.filter((d) => !d.fixed).length, slots: room.slots,
      ...(room.fixed_use !== undefined ? { fixed_use: room.fixed_use } : {}), garage: room.garage === true, store: room.store === true, qualified,
      use: picked ?? qualified[0] ?? null, chosen: !!picked && picked.id !== qualified[0]?.id,
    }
  })
}

/** 拿掉失效的改選：不在滿足的用途裡、或和預設一樣的。擺放、搬走、收起之後呼叫，回傳新的 rooms。 */
export function pruneChoices(k: Kernel, state: Pick<GameState, 'ext' | 'rules'>, base: Base, rows: readonly FurnitureRow[]): Base['rooms'] {
  const out: Base['rooms'] = {}
  const info = roomsInfo(k, state, base, { rows, choices: base.rooms })
  for (const r of info) {
    const want = base.rooms[r.zone]?.use
    if (want && r.qualified.some((u) => u.id === want) && r.qualified[0]!.id !== want) out[r.zone] = { use: want }
  }
  return out
}

/** 這一處有沒有一間房現在的用途是 use。 */
export const hasUse = (k: Kernel, state: Pick<GameState, 'ext' | 'rules'>, base: Base, use: string): boolean => roomsInfo(k, state, base).some((r) => r.use?.id === use)

// ---- 給畫面的 ----

export interface RoomView {
  zone: string
  name: string
  cells: number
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
}

/** 每一處房間的畫面資料：名字、格數、家具幾件／家具位、滿足的用途、現在的用途（UI 第 12 節的「房間」）。base 不寫是人在的那一處（在裡面的、站著的），再沒有是家。 */
export function roomsView(k: Kernel, state: GameState, baseId?: string): RoomView[] {
  const b = pickBase(state, baseId)
  if (!b) return []
  return roomsInfo(k, state, b).map((r) => ({
    zone: r.zone, name: r.name, cells: r.cells,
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

// ---- 改選用途 ----

export interface UseOpts {
  base?: string
}

/** 改選一間房的用途現在行不行；行是 null。use 是 null 是回到預設。 */
export function setRoomUseBlock(k: Kernel, state: GameState, room: string, use: string | null, o: UseOpts = {}): string | null {
  const b = pickBase(state, o.base)
  if (!b) return '你沒有可以改用途的住處。'
  const act = activityBlock(k, state, 'home.place')
  if (act) return act
  const info = roomsInfo(k, state, b).find((r) => r.zone === room)
  if (!info) return `${residenceEntry(k, b.residence)?.name ?? b.id}沒有 ${room} 這一間房。`
  if (info.fixed_use !== undefined) return `${info.name}的用途是固定的（${info.fixed_use}），不能改。`
  if (use === null) return null
  if (!info.qualified.some((u) => u.id === use)) {
    return info.qualified.length > 0
      ? `${info.name}現在滿足的用途只有：${info.qualified.map((u) => u.name).join('、')}。`
      : `${info.name}裡的家具還撐不起任何用途。`
  }
  return null
}

/** 改選一間房的用途（use 是 null 是回到預設）；不進紀錄的設定，做成 kind system 的報告 home.place。 */
export function setRoomUseDraft(k: Kernel, state: GameState, room: string, use: string | null, o: UseOpts = {}): ReportDraft {
  const block = setRoomUseBlock(k, state, room, use, o)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[pickBase(state, o.base)!.id]!
  const info = roomsInfo(k, state, b).find((r) => r.zone === room)!
  if (use === null) delete b.rooms[room]
  else b.rooms[room] = { use }
  b.rooms = pruneChoices(k, state, b, b.furniture)
  const shown = use === null ? info.qualified[0] : info.qualified.find((u) => u.id === use)
  const text = `${info.name}的用途${use === null ? '回到預設' : '改成'}${shown ? `「${shown.name}」` : '：沒有'}。`
  return draftOf(state, 'home.place', [writeHome(h)], 'use', text, { kind: 'system', data: { base: b.id, room, use: shown?.id ?? null } })
}

/** 站著的格子（給擺放檢查）：這一處的地圖裡主角站的位置；不在裡面是 null。 */
export function standingCell(state: Pick<GameState, 'maps' | 'ext'>, base: Pick<Base, 'id'>): { sheet: string; x: number; y: number } | null {
  const h = readHome(state)
  const at = state.maps.at
  if (!at || !h.inside || h.inside.base !== base.id || at.map !== h.inside.map) return null
  return { sheet: at.sheet, x: at.x, y: at.y }
}

