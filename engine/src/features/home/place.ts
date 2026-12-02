// L6 功能 home：擺放（M5-home-furnish；DOWNTIME 7.4 節「擺得下才放得下」；UI 第 12 節；dev/adr/0020 第十節）。
// 擺、搬、轉、收，和擺放的檢查 placeCheck（一條一個原因）。人在那一處的地圖裡時，同一份報告用 map.sheet 的補丁把那幾格換成 furniture 或還原
// （進門時 enter 把全部家具一次補上）。擺設不出報告（DOWNTIME 第 8 節）：引擎沒有「不進紀錄的提交」，做成 kind system 的報告 home.place，摘要一句。
// 純函式：讀狀態，回傳報告草稿；不成立丟 ActionBlocked。

import type { Change, GameState, ItemStack, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, CELL_TRAITS, clone, findByUid, pointKey } from '../../core'
import { insideOf } from './enter'
import type { FurnDef, Layout } from './furn'
import { cellsOf, defOfRow, furnDef, layoutAt, occupancy, plainFloor, roomAtCell, rowCells, specialCell } from './furn'
import type { Base, FurnitureRow, HomeState, Rot } from './model'
import { ROTS, homeRules, layoutOf, readHome, residenceEntry, writeHome } from './model'
import { activityBlock, draftOf } from './ops'
import { pickBase, pruneChoices, roomsInfo, standingCell } from './rooms'
import { shopSheetOf } from './shopGate'

const nameOf = (k: Pick<Kernel, 'content'>, b: Pick<Base, 'residence'>): string => residenceEntry(k, b.residence)?.name ?? b.residence

export const PLACE_ACTION = 'home.place'

export interface PlaceReq {
  /** 哪一處；沒寫是人在的那一處（在裡面的、站著的），再沒有是家 */
  base?: string
  /** 從背包擺一件新的：物品的 id；背包裡同一種有好幾疊（實例資料不同）時用 stack 指名（那一疊的 data.uid） */
  item?: string
  stack?: string
  /** 從「待擺放」清單擺一件（搬家帶過來的）：它的 uid；擺下去之後保留原本的 uid（箱子裡的東西照舊） */
  pending?: string
  /** 搬、轉已經擺好的那一件：它的 uid */
  uid?: string
  /** 版面裡哪一張圖；沒寫是原本那張（搬）或第一張（新擺） */
  sheet?: string
  x: number
  y: number
  /** 轉了幾度；沒寫是原本的（搬）或 0（新擺） */
  rot?: Rot
}

export type PlaceResult =
  | { ok: true; base: string; sheet: string; room: string; cells: Array<{ x: number; y: number }> }
  | { ok: false; reason: string }

const no = (reason: string): PlaceResult => ({ ok: false, reason })

/** 背包裡要擺的那一疊：指名了就那一疊；沒指名先拿沒有實例資料的，再拿第一疊有的。 */
export function pickStack(inv: readonly ItemStack[], item: string, stack?: string): ItemStack | undefined {
  if (stack !== undefined) return findByUid(inv, item, stack)
  return inv.find((s) => s.id === item && !s.data) ?? inv.find((s) => s.id === item)
}

/** 這一份家具擺下去之後，從出入口走得到的地板會不會少。回傳 true 是堵死了。 */
function blocksPath(layout: Layout, sheet: string, before: Map<string, string>, after: Map<string, string>): boolean {
  const s = layout.sheets[sheet]!
  // 起點：這張圖的大門（E）、連接格、別張圖接過來的著陸格
  const starts: Array<{ x: number; y: number }> = []
  for (const m of s.def.cells ?? []) if (m.mark === 'E') starts.push({ x: m.at[0], y: m.at[1] })
  for (const l of s.def.links ?? []) for (const [x, y] of l.at) starts.push({ x, y })
  for (const id of layout.order) for (const l of layout.sheets[id]!.def.links ?? []) if (l.to === sheet && l.land) starts.push({ x: l.land[0], y: l.land[1] })
  if (starts.length === 0) return false
  const reach = (occ: Map<string, string>): Set<string> => {
    const out = new Set<string>()
    const pass = (x: number, y: number): boolean => s.walkable(x, y) && !occ.has(`${sheet}:${pointKey(x, y)}`)
    for (const st of starts) for (const key of s.reachable(st, pass)) out.add(key)
    return out
  }
  const was = reach(before)
  const now = reach(after)
  for (const key of was) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (after.has(`${sheet}:${key}`)) continue
    if (!s.walkable(x, y)) continue
    if (!now.has(key)) return true
  }
  return false
}

/** 擺下去（或搬到、轉到那裡）行不行；行回傳房間與佔的格子，不行回傳原因（給玩家看的完整句子，一條一個條件）。 */
export function placeCheck(k: Kernel, state: GameState, req: PlaceReq): PlaceResult {
  const b = pickBase(state, req.base)
  if (!b) return no('你沒有可以擺設的住處。')
  const act = activityBlock(k, state, PLACE_ACTION)
  if (act) return no(act)
  const rules = homeRules(k)
  const name = nameOf(k, b)
  const layout = layoutAt(k, b, b.level, rules.slots_default)
  if (!layout) return no(`${name}這一級沒有畫好的版面，不能擺設。`)

  // 哪一件
  let row: FurnitureRow | undefined
  let def: FurnDef | null
  if (req.uid !== undefined) {
    row = b.furniture.find((f) => f.uid === req.uid)
    if (!row) return no('這一處沒有這件家具。')
    def = defOfRow(k, row)
  } else if (req.pending !== undefined) {
    const p = b.pending.find((x) => x.uid === req.pending)
    if (!p) return no('待擺放清單裡沒有這件家具。')
    def = furnDef(k, p.item)
    if (!def) return no('這不是家具。')
  } else {
    if (req.item === undefined) return no('要說是哪一件家具。')
    def = furnDef(k, req.item)
    if (!def) return no('這不是家具。')
    if (!pickStack(state.inventory, req.item, req.stack)) return no('背包裡沒有這件家具。')
  }
  const sheet = req.sheet ?? row?.sheet ?? layout.order[0]!
  const rot = req.rot ?? row?.rot ?? 0
  if (!(ROTS as readonly unknown[]).includes(rot)) return no('轉向只能是 0、90、180、270 度。')
  const s = layout.sheets[sheet]
  if (!s) return no(`版面裡沒有 ${sheet} 這張圖。`)
  if (sheet === shopSheetOf(k, b) && !b.store) return no('一樓的店面還沒有裝潢，先開店才擺得了。')
  const cells = cellsOf({ x: req.x, y: req.y }, def, rot)

  // 超出地圖（施工中的新區域也算：升級完工之前新的房間不能用）
  if (cells.some((c) => c.x < 0 || c.y < 0 || !s.inBounds(c.x, c.y))) {
    if (typeof b.construction?.to === 'number' && layoutOf(k, b, b.construction.to)) {
      const next = layoutAt(k, b, b.construction.to, rules.slots_default)?.sheets[sheet]
      if (next && cells.every((c) => c.x >= 0 && c.y >= 0 && next.inBounds(c.x, c.y))) return no('施工中，新的區域還不能擺。')
    }
    return no('超出地圖。')
  }
  const kinds = cells.map((c) => s.kindAt(c.x, c.y))
  if (kinds.some((kd) => !CELL_TRAITS[kd]?.walk && kd !== 'door_locked')) return no('壓到牆了。')
  if (kinds.some((kd) => kd === 'door' || kd === 'door_locked' || kd === 'entry')) return no('不能擋住門。')
  if (cells.some((c) => specialCell(layout, sheet, c.x, c.y))) return no('不能擋住出入口。')
  if (!cells.every((c) => plainFloor(layout, sheet, c.x, c.y))) return no('不能擺在這裡。')
  const rooms = cells.map((c) => roomAtCell(layout, sheet, c.x, c.y))
  if (rooms.some((r) => r === null)) return no('走廊不能擺家具。')
  const zones = new Set(rooms.map((r) => r!.zone))
  if (zones.size !== 1) return no('整件要放在同一間房裡。')
  const room = rooms[0]!

  // 不疊在別的家具上、不壓在站著的人身上
  const before = occupancy(k, b.furniture, row?.uid)
  const hit = cells.map((c) => before.get(`${sheet}:${pointKey(c.x, c.y)}`)).find(Boolean)
  if (hit) {
    const other = b.furniture.find((f) => f.uid === hit)!
    return no(`和「${defOfRow(k, other).name}」重疊。`)
  }
  const me = standingCell(state, b)
  if (me && me.sheet === sheet && cells.some((c) => c.x === me.x && c.y === me.y)) return no('有人站在那裡。')

  // 限定房間的家具
  if (def.rooms.includes('garage') && !room.garage) return no('只能放在放得下機甲的房間（車庫）。')
  if (def.rooms.includes('store')) {
    const others = b.furniture.filter((f) => f.uid !== row?.uid)
    const info = roomsInfo(k, state, b, { rows: others, layout }).find((r) => r.zone === room.zone)
    if (!room.store && info?.use?.id !== 'storeroom') return no('只能放在倉庫或店面的後場。')
  }

  // 家具位（固定設備不算）
  if (!def.fixed) {
    const used = b.furniture.filter((f) => f.uid !== row?.uid && !defOfRow(k, f).fixed && roomAtCell(layout, f.sheet, f.x, f.y)?.zone === room.zone).length
    if (used + 1 > room.slots) return no(`${room.name}的家具位滿了（${used}／${room.slots}）。`)
  }

  // 放下之後，每一格沒被佔住的地板都還要從大門走得到
  const placed = new Map(before)
  for (const c of cells) placed.set(`${sheet}:${pointKey(c.x, c.y)}`, row?.uid ?? '?')
  if (blocksPath(layout, sheet, before, placed)) return no('會把路堵死。')

  return { ok: true, base: b.id, sheet, room: room.zone, cells }
}

// ---- 地圖上的補丁 ----

/** 人在這一處的地圖裡時，要把家具格換成（或還原）的補丁：每一張圖一筆 map.sheet。 */
function patchChanges(state: GameState, baseId: string, perSheet: Record<string, Record<string, { kind: string } | null>>): Change[] {
  const inside = insideOf(state)
  if (!inside || inside.base !== baseId) return []
  return Object.entries(perSheet)
    .filter(([, cells]) => Object.keys(cells).length > 0)
    .map(([sheet, cells]) => ({ op: 'map.sheet', map: inside.map, sheet, cells }) as Change)
}

const FURN_PATCH = { kind: 'furniture' }

function cellMap(cells: Array<{ x: number; y: number }>, value: { kind: string } | null): Record<string, { kind: string } | null> {
  return Object.fromEntries(cells.map((c) => [pointKey(c.x, c.y), value]))
}

const nextUid = (h: HomeState): string => {
  h.seq += 1
  return `f${h.seq}`
}

// ---- 擺（從背包） ----

export function placeBlock(k: Kernel, state: GameState, req: PlaceReq): string | null {
  if (req.uid !== undefined) return '這件已經擺好了，要換位置用搬。'
  const r = placeCheck(k, state, req)
  return r.ok ? null : r.reason
}

/** 把背包裡的一件家具擺在 (x, y)。 */
export function placeDraft(k: Kernel, state: GameState, req: PlaceReq): ReportDraft {
  const block = placeBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const r = placeCheck(k, state, req) as Extract<PlaceResult, { ok: true }>
  const h = readHome(state)
  const b = h.bases[r.base]!
  // 從待擺放清單擺：保留原本的 uid 與實例資料，不動背包
  const pend = req.pending !== undefined ? b.pending.find((x) => x.uid === req.pending) : undefined
  const def = furnDef(k, pend ? pend.item : req.item!)!
  const stack = pend ? undefined : pickStack(state.inventory, req.item!, req.stack)!
  const data = pend ? pend.data : stack!.data
  const row: FurnitureRow = { uid: pend ? pend.uid : nextUid(h), item: def.item, sheet: r.sheet, x: req.x, y: req.y, rot: req.rot ?? 0, ...(data ? { data: clone(data) } : {}) }
  if (pend) b.pending = b.pending.filter((x) => x.uid !== pend.uid)
  b.furniture.push(row)
  b.rooms = pruneChoices(k, state, b, b.furniture)
  const take: Change[] = pend ? [] : [typeof stack!.data?.uid === 'string' ? { op: 'item', id: def.item, qty: -1, data: { uid: stack!.data.uid } } : { op: 'item', id: def.item, qty: -1 }]
  const changes: Change[] = [...take, writeHome(h), ...patchChanges(state, b.id, { [r.sheet]: cellMap(r.cells, FURN_PATCH) })]
  const text = `你把${def.name}擺在${nameOf(k, b)}的${layoutRoomName(k, b, r.room)}。`
  return draftOf(state, PLACE_ACTION, changes, 'placed', text, { kind: 'system', data: { base: b.id, uid: row.uid, item: def.item, sheet: r.sheet, x: row.x, y: row.y, rot: row.rot, room: r.room } })
}

function layoutRoomName(k: Kernel, b: Base, zone: string): string {
  return layoutAt(k, b, b.level, homeRules(k).slots_default)?.rooms[zone]?.name ?? zone
}

// ---- 搬 ----

export interface MoveReq {
  base?: string
  uid: string
  sheet?: string
  x: number
  y: number
  rot?: Rot
}

export function moveBlock(k: Kernel, state: GameState, req: MoveReq): string | null {
  const r = placeCheck(k, state, req)
  return r.ok ? null : r.reason
}

/** 把擺好的家具搬到別的格子（可以順便轉向、換到別張圖）。 */
export function moveDraft(k: Kernel, state: GameState, req: MoveReq): ReportDraft {
  const r = placeCheck(k, state, req)
  if (!r.ok) throw new ActionBlocked(r.reason)
  const h = readHome(state)
  const b = h.bases[r.base]!
  const row = b.furniture.find((f) => f.uid === req.uid)!
  const def = defOfRow(k, row)
  const old = rowCells(k, row)
  const oldSheet = row.sheet
  row.sheet = r.sheet
  row.x = req.x
  row.y = req.y
  row.rot = req.rot ?? row.rot
  b.rooms = pruneChoices(k, state, b, b.furniture)
  // 先還原舊的格子、再補新的：新舊重疊的格子留著補丁
  const per: Record<string, Record<string, { kind: string } | null>> = {}
  per[oldSheet] = cellMap(old, null)
  per[r.sheet] = { ...per[r.sheet], ...cellMap(r.cells, FURN_PATCH) }
  const changes: Change[] = [writeHome(h), ...patchChanges(state, b.id, per)]
  const text = `你把${def.name}搬到了${nameOf(k, b)}的${layoutRoomName(k, b, r.room)}。`
  return draftOf(state, PLACE_ACTION, changes, 'moved', text, { kind: 'system', data: { base: b.id, uid: row.uid, item: def.item, sheet: r.sheet, x: row.x, y: row.y, rot: row.rot, room: r.room } })
}

// ---- 轉 ----

/** 轉向之後的下一個角度（順時針 90 度）。 */
export const nextRot = (rot: Rot): Rot => ((rot + 90) % 360) as Rot

export function rotateBlock(k: Kernel, state: GameState, uid: string, o: { base?: string; rot?: Rot } = {}): string | null {
  const b = pickBase(state, o.base)
  const row = b?.furniture.find((f) => f.uid === uid)
  if (!b || !row) return '這一處沒有這件家具。'
  const r = placeCheck(k, state, { base: b.id, uid, x: row.x, y: row.y, rot: o.rot ?? nextRot(row.rot) })
  return r.ok ? null : r.reason
}

/** 把擺好的家具轉向（不寫 rot 是順時針轉 90 度；左上角不動）。 */
export function rotateDraft(k: Kernel, state: GameState, uid: string, o: { base?: string; rot?: Rot } = {}): ReportDraft {
  const b = pickBase(state, o.base)
  const row = b?.furniture.find((f) => f.uid === uid)
  if (!b || !row) throw new ActionBlocked('這一處沒有這件家具。')
  const rot = o.rot ?? nextRot(row.rot)
  const r = placeCheck(k, state, { base: b.id, uid, x: row.x, y: row.y, rot })
  if (!r.ok) throw new ActionBlocked(r.reason)
  const h = readHome(state)
  const base = h.bases[b.id]!
  const mine = base.furniture.find((f) => f.uid === uid)!
  const old = rowCells(k, mine)
  mine.rot = rot
  const per: Record<string, Record<string, { kind: string } | null>> = { [mine.sheet]: { ...cellMap(old, null), ...cellMap(r.cells, FURN_PATCH) } }
  const changes: Change[] = [writeHome(h), ...patchChanges(state, base.id, per)]
  const text = `你把${defOfRow(k, mine).name}轉到 ${rot} 度。`
  return draftOf(state, PLACE_ACTION, changes, 'rotated', text, { kind: 'system', data: { base: base.id, uid, item: mine.item, rot } })
}

// ---- 收 ----

/** 這件家具現在能不能收起來。 */
export function pickUpBlock(k: Kernel, state: GameState, uid: string, o: { base?: string } = {}): string | null {
  const b = pickBase(state, o.base)
  const row = b?.furniture.find((f) => f.uid === uid)
  if (!b || !row) return '這一處沒有這件家具。'
  const act = activityBlock(k, state, PLACE_ACTION)
  if (act) return act
  if ((b.stash[uid]?.length ?? 0) > 0) return '先把裡面的東西拿出來。'
  const def = defOfRow(k, row)
  if (def.safe && b.safe_cash > 0 && !b.furniture.some((f) => f.uid !== uid && defOfRow(k, f).safe) && !b.pending.some((p) => defOfRow(k, p).safe)) return '保險箱裡還有現金，先拿出來。'
  return null
}

/** 把擺好的家具收回背包（箱子裡有東西的不能收）。 */
export function pickUpDraft(k: Kernel, state: GameState, uid: string, o: { base?: string } = {}): ReportDraft {
  const block = pickUpBlock(k, state, uid, o)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[pickBase(state, o.base)!.id]!
  const row = b.furniture.find((f) => f.uid === uid)!
  const def = defOfRow(k, row)
  const cells = rowCells(k, row)
  b.furniture = b.furniture.filter((f) => f.uid !== uid)
  delete b.stash[uid]
  b.rooms = pruneChoices(k, state, b, b.furniture)
  const back: Change = { op: 'item', id: row.item, qty: 1, ...(row.data ? { data: clone(row.data) } : {}) }
  const changes: Change[] = [back, writeHome(h), ...patchChanges(state, b.id, { [row.sheet]: cellMap(cells, null) })]
  const text = `你把${def.name}從${nameOf(k, b)}收了起來。`
  return draftOf(state, PLACE_ACTION, changes, 'picked', text, { kind: 'system', data: { base: b.id, uid, item: row.item } })
}

