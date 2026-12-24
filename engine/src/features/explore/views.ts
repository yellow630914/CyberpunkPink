// L6 功能：探索給畫面的視圖（守衛、門；都是純讀，不提交；dev/adr/0111 第五節）。
// 畫面不必知道視線怎麼算、門怎麼開：這裡把「看得到的格子、巡邏的路線、每一種開法的成功率」都算好。

import type { GameState, GridKernel, MarkerDef, SheetDef, SpecialMapEntry } from '../../core'
import { Sheet, checkPassChance, gridHere, guardDark, guardSight, isHomeMapKind, isNetMapKind, isRideMapKind, sees, sightCells } from '../../core'
import type { Ext } from './ext'
import { CONTACT_PENDING, contactOf, extOf, groupsOf, hasKey, isControlled, isRec, strList } from './ext'
import { factionShown, groupName, moverOf, sheetOfPost } from './guards'
import { patrolOf, patrolPlan } from './sight'
import type { Pt } from './sight'
import { OPEN_ALERT, doorRoll, seizeRoll, unlockBlock } from './uses'
import { doorName, zoneName } from './words'

export interface MemberView {
  post: string
  sheet: string
  at: Pt
  patrol: boolean
  count: number
  /** 這一刻看多遠 */
  range: number
  /** 看得到的格子（成員不在玩家那一張圖頁時是 []；打倒了也是 []） */
  sight: Pt[]
  /** 巡邏接下來要走的格子（走完一圈）；站崗是 []。route[0] 就是 next */
  route: Pt[]
  next: Pt | null
  /** 接下來往哪個區塊走（名字；沒有名字寫區塊的字母） */
  nextZone: string | null
  seesYou: boolean
  waved: boolean
  gone: boolean
  /** 「先動手」現在做不了的原因（一句完整的話）；做得了是 null。畫面的按鈕照它灰掉並寫原因（0i8：按了沒反應也沒提示） */
  ask: string | null
}
export interface GroupView {
  id: string
  name: string
  why: string | null
  faction: string | null
  beaten: boolean
  slipped: boolean
  members: MemberView[]
}

const explorable = (k: GridKernel, state: GameState) => {
  const here = gridHere(k, state)
  return here && !(isNetMapKind(here.map.kind) || isHomeMapKind(here.map.kind) || isRideMapKind(here.map.kind)) ? here : null
}

/** 玩家所在那一份地圖實例上的每一組守衛（打倒的也列，beaten: true）。沒放人的 G 不列。不在格子地圖上是 []。 */
export function guardView(k: GridKernel, state: GameState): GroupView[] {
  const here = explorable(k, state)
  if (!here) return []
  const mapId = here.at.map
  const ext = extOf(state, mapId)
  const instance = here.instance
  const waved = strList(ext.waved)
  const slipped = strList(ext.slipped)
  const me: Pt = [here.at.x, here.at.y]
  const out: GroupView[] = []
  for (const group of groupsOf(ext)) {
    const members: MemberView[] = []
    let first: MarkerDef | undefined
    for (const m of group.members) {
      const found = sheetOfPost(here.map, state, mapId, m.post, here.at.sheet)
      if (!found) continue
      first ??= found.marker
      const here_ = found.def.id === here.at.sheet
      const sheetState = instance.sheets[found.def.id]
      const sheet = here_ ? here.sheet : new Sheet(found.def, sheetState?.cells ?? {})
      const mover = moverOf(sheetState?.movers?.[m.post])
      const marker = found.marker
      const gone = mover?.gone === true || sheetState?.cells?.[`${marker.at[0]},${marker.at[1]}`]?.used === true
      const at: Pt = mover?.at ?? [marker.at[0], marker.at[1]]
      const patrol = patrolOf(sheet, m.post, marker.at, ext.patrol_half === true)
      const dark = guardDark(k, { ...here, sheet, at: { ...here.at, sheet: found.def.id } })
      const range = guardSight(k.content, { patrol: !!patrol, dark })
      const plan = patrol && !gone ? patrolPlan(sheet, patrol, mover ?? { at, leg: patrolStartLeg(sheet, patrol, at) }) : null
      members.push({
        post: m.post, sheet: found.def.id, at, patrol: !!patrol, count: m.count, range,
        sight: here_ && !gone ? sightCells(sheet, at, range) : [],
        route: plan?.route ?? [], next: plan?.next ?? null,
        nextZone: plan?.zone != null ? zoneName(sheet, plan.zone) : null,
        seesYou: here_ && !gone && sees(sheet, at, me, range),
        waved: waved.includes(m.post), gone,
        ask: gone ? '他已經倒下了。' : !here_ ? '他不在你站的這一張圖頁上。' : contactOf(ext) ? CONTACT_PENDING
          : Math.abs(at[0] - me[0]) + Math.abs(at[1] - me[1]) !== 1 ? `要站在${groupName(group, found.marker)}旁邊（上下左右）才能找他。` : null,
      })
    }
    if (!members.length) continue
    out.push({
      id: group.id, name: groupName(group, first), why: group.why ?? null, faction: factionShown(group),
      beaten: members.every((m) => m.gone), slipped: slipped.includes(group.id), members,
    })
  }
  return out
}

/** 還沒走過的巡邏：站在崗位上，站的那一區是路線的第一個區塊時下一個要去的是第二個（和 walk 的 startMover 一樣）。 */
function patrolStartLeg(sheet: Sheet, patrol: NonNullable<ReturnType<typeof patrolOf>>, at: Pt): number {
  return sheet.zoneAt(at[0], at[1]) === patrol.route[0] ? 1 % patrol.route.length : 0
}

// ---- 門 ----

export interface DoorWay {
  how: 'pick' | 'break' | 'hack' | 'key' | 'control'
  label: string
  /** 擲骰的：DC、擲骰面以外的加值合計、成功率（checkPassChance，和真的擲骰同一個算法）；不擲骰的是 null */
  dc: number | null
  bonus: number | null
  chance: number | null
  /** 失敗會加的警戒（破門不論成敗） */
  alert: number
  /** 不能用的原因 */
  block: string | null
  /** 用憑證：憑證在哪個 K、哪一區；接管：哪個 C 管這一區 */
  where: string | null
}
export interface DoorView {
  at: Pt
  name: string
  locked: boolean
  /** 為什麼是開的 */
  opened: string | null
  ways: DoorWay[]
}

/** 門的開法裡擲骰的那三個數字；擲不出來（沒有主角、沒有人會主控）是 null。 */
function chanceOf(k: GridKernel, state: GameState, at: Pt, how: 'pick' | 'break' | 'hack'): { dc: number; bonus: number; chance: number } | null {
  try {
    const { r, dc } = doorRoll(k, state, at, how)
    const bonus = r.roll.total - r.roll.natural
    return { dc, bonus, chance: checkPassChance(bonus, dc) }
  } catch {
    return null
  }
}

/** 一個標記在哪一區：「<名字>（<區塊>）」。 */
const placeText = (sheet: Sheet, m: MarkerDef): string => {
  const z = zoneName(sheet, sheet.zoneAt(m.at[0], m.at[1]))
  return z ? `${m.name}（${z}）` : m.name
}

/** 這份地圖每一張圖頁上還沒拿走的憑證點（K）。 */
function keysLeft(here: NonNullable<ReturnType<typeof gridHere>>, map: SpecialMapEntry): string[] {
  const out: string[] = []
  const sheets: SheetDef[] = map.sheets
  for (const def of sheets) {
    const used = here.instance.sheets[def.id]?.cells ?? {}
    const sheet = def.id === here.at.sheet ? here.sheet : new Sheet(def, used)
    for (const m of def.cells ?? []) if (m.mark === 'K' && !used[`${m.at[0]},${m.at[1]}`]?.used) out.push(placeText(sheet, m))
  }
  return out
}

/** 管這一區的控制面板（C）：照 controls 資料列的 zones 找，找不到就用同一區的 C。 */
function controlsFor(here: NonNullable<ReturnType<typeof gridHere>>, zone: string | undefined): Array<{ id: string; text: string }> {
  if (zone === undefined) return []
  const out: Array<{ id: string; text: string }> = []
  const markers = (here.sheet.def.cells ?? []).filter((m) => m.mark === 'C')
  for (const m of markers) {
    const control = (here.sheet.def.controls ?? []).find((c) => c.id === m.id)
    const zones = control && Array.isArray(control.zones) ? control.zones : [here.sheet.zoneAt(m.at[0], m.at[1])]
    if (zones.includes(zone)) out.push({ id: m.id, text: placeText(here.sheet, m) })
  }
  return out
}

/**
 * 一扇門的每一種開法（SITES 12.5 節「門鎖」）：撬鎖、破門（只有強攻）、駭開、用憑證、接管控制面板；每一種的成功率、失敗會加的警戒、不能用的原因。
 * 不是門（版面上不是上鎖的門）是 null；開著的門（開過、或被連動打開）也回，locked 是 false、opened 寫為什麼。
 */
export function doorView(k: GridKernel, state: GameState, at: [number, number]): DoorView | null {
  const here = explorable(k, state)
  if (!here || !Array.isArray(at) || at.length !== 2 || !Number.isInteger(at[0]) || !Number.isInteger(at[1])) return null
  const [x, y] = at
  // 版面上本來就是上鎖的門（開過的格子被改寫成一般的門，也看原本的版面）
  if (!here.sheet.inBounds(x, y) || new Sheet(here.sheet.def).kindAt(x, y) !== 'door_locked') return null
  const ext: Ext = extOf(state, here.at.map)
  const zone = here.sheet.zoneAt(x, y)
  const controlled = isControlled(ext, here.at.sheet, zone)
  const keyed = hasKey(ext)
  const physical = here.sheet.kindAt(x, y) === 'door_locked'
  const by = isRec(ext.controlled_by) && zone !== undefined && typeof ext.controlled_by[`${here.at.sheet}:${zone}`] === 'string' ? (ext.controlled_by[`${here.at.sheet}:${zone}`] as string) : null
  const opened = controlled
    ? (by ? `「${by}」已經接管，門是開的` : '已經接管，門是開的')
    : !physical ? '門是開的' : keyed ? '有憑證，門會直接放行' : null
  const locked = physical && !controlled && !keyed
  const name = doorName(here.sheet, x, y)

  const roll = (how: 'pick' | 'break' | 'hack') => chanceOf(k, state, [x, y], how)
  const way = (how: 'pick' | 'break' | 'hack', label: string, alert: number): DoorWay => {
    const c = roll(how)
    return { how, label, dc: c?.dc ?? null, bonus: c?.bonus ?? null, chance: c?.chance ?? null, alert, block: unlockBlock(k, state, [x, y], how), where: null }
  }
  const keys = keysLeft(here, here.map)
  const controls = controlsFor(here, zone)
  // 接管：站在那個控制面板上擲（機械或介面對 DC 基準，和標記 C 的 seize 同一個擲法）
  const seize = ((): { dc: number | null; bonus: number | null; chance: number | null } => {
    const c = controls[0]
    if (!c) return { dc: null, bonus: null, chance: null }
    try {
      const { r, dc } = seizeRoll(k, state, c.id)
      const bonus = r.roll.total - r.roll.natural
      return { dc, bonus, chance: checkPassChance(bonus, dc) }
    } catch {
      return { dc: null, bonus: null, chance: null }
    }
  })()
  const ways: DoorWay[] = [
    way('pick', '撬鎖', OPEN_ALERT.pick_fail),
    way('break', '破門', OPEN_ALERT.break),
    way('hack', '駭開', OPEN_ALERT.hack_fail),
    {
      how: 'key', label: '用憑證', dc: null, bonus: null, chance: null, alert: 0,
      block: keyed ? null : '還沒有憑證。', where: keyed ? null : keys.length ? keys.join('、') : null,
    },
    {
      how: 'control', label: '接管控制面板', ...seize, alert: 0,
      block: controlled ? '這一區已經接管了。' : controls.length ? null : '這一區沒有控制面板。', where: controlled ? null : controls.length ? controls.map((c) => c.text).join('、') : null,
    },
  ]
  return { at: [x, y], name, locked, opened, ways }
}

/**
 * 這一張圖頁上每一扇上鎖的門（版面上是 door_locked 的格子；開過的、被連動打開的也列，locked 是 false）；照列再照行的順序。
 * 畫面的鎖頭圖層一次要整張，不必對每一格問 doorView（0h8）。不在格子地圖上是 []。
 */
export function doorsView(k: GridKernel, state: GameState): DoorView[] {
  const here = explorable(k, state)
  if (!here) return []
  const base = new Sheet(here.sheet.def)
  const out: DoorView[] = []
  for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) {
    if (base.kindAt(x, y) !== 'door_locked') continue
    const d = doorView(k, state, [x, y])
    if (d) out.push(d)
  }
  return out
}

// ---- 帶著的東西 ----

export interface CarryItem { id: string; name: string }
export interface CarryView {
  /** 拿到的憑證（K 標記；有一張以上，門就直接放行） */
  keys: CarryItem[]
  /** 帶著走的人（& 標記：人質） */
  people: CarryItem[]
}

/**
 * 這一趟帶在身上的東西（狀態列「帶著的東西」；0h8）：憑證與帶走的人，名字是標記的名字。
 * 這張地圖的每一張圖頁都找（憑證可能拿自別的樓層）；找不到標記就寫 id。不在格子地圖上是兩個空陣列。
 */
export function carryView(k: GridKernel, state: GameState): CarryView {
  const here = explorable(k, state)
  if (!here) return { keys: [], people: [] }
  const ext = extOf(state, here.at.map)
  const names = new Map<string, string>()
  for (const def of (here.map.sheets as SheetDef[])) for (const m of def.cells ?? []) names.set(m.id, m.name)
  const item = (id: string): CarryItem => ({ id, name: names.get(id) ?? id })
  return { keys: strList(ext.keys).map(item), people: strList(ext.carry).map(item) }
}
