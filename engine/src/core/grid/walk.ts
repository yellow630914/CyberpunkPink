// L5 地圖：開一份地圖、走一步、看現在這一格。純函式：讀遊戲狀態，回傳變更或報告草稿；交給提交報告才會改狀態。
//
// - 同一個定義可以開好幾份實例（每件委託各一份），結束時清掉（CODESCAN 2.2 節：固定的特殊地圖「加實例」）。
// - 走到敵人那一格就開打、戰鬥是另一個畫面（COMBAT_SYSTEM 第 10 節）：核心只負責問登錄表，開打由功能回傳接著要提交的報告。
// - 探索不花遊戲裡的時間（副本沒有另外的時鐘；SERIES 第 6 節）：要花時間的由功能在 enter 裡加 time 變更。

import type { BattleSetup } from '../battle/setup'
import type { Change, GameState, GridPos, Launch, MapInstance, MapPlaceWhere, ReportDraft, ReportTrigger, SheetDef, SheetState, SpecialMapEntry } from '../types'
import { clone } from '../util/clone'
import type { GridDir, PassFn } from './model'
import { GRID_DIRS, Sheet, genMapProblems, pointKey, sightOf } from './model'
import { passBlock } from './pass'
import type { GridCtx, GridEffect, GridFollowUp, GridKernel, GridSheetCtx } from './registry'
// 下面兩個模組也 import 這個檔（循環）：只在函式裡呼叫，載入時不用
import { facilityRoomDef } from './facility'
import { FIXED_NET_TRAPS } from './gen'
import { isBlockMapHere } from './people'

export class GridBlocked extends Error {
  constructor(public readonly reason: string) {
    super(reason)
    this.name = 'GridBlocked'
  }
}

export function mapDef(k: GridKernel, id: string): SpecialMapEntry {
  const def = k.content.get<SpecialMapEntry>('special_map', id)
  if (!def) throw new Error(`沒有 ${id} 這張地圖`)
  return def
}

/**
 * 這份實例用的地圖定義：有 gen（生成的地圖）用它自己帶的，不查內容；沒有就照 def 查內容（special_map）。
 * 核心裡一切「照實例找定義」的地方都走這裡（dev/adr/0018 第五節），不要自己拿 instance.def 去查內容。
 */
export function instanceDef(k: GridKernel, instance: MapInstance): SpecialMapEntry {
  return instance.gen ? instance.gen.map : mapDef(k, instance.def)
}

function sheetDef(map: SpecialMapEntry, id: string): SheetDef {
  const s = map.sheets.find((x) => x.id === id)
  if (!s) throw new Error(`地圖 ${map.id} 沒有 ${id} 這一張圖`)
  return s
}

const blankSeen = (def: SheetDef): string[] => def.layout.map((row) => '0'.repeat([...row].length))

/** 視野的上限與下限（SheetDef.sight 的範圍；照明的回答也夾在這裡）。 */
export const SIGHT_RANGE = { min: 1, max: 9 } as const

/**
 * 這一刻看得多遠（dev/adr/0021 W113；M6-sites-core）：max(圖的預設 sightOf, 每個 k.grid.lightOf 的回答)，夾在 1～9。
 * 回答只能把視野調遠：比圖的預設小的、不是有限數字的當沒有；小數往下取整。沒有人回答時就是 sightOf（和之前一樣）。
 * gridWalk 的看過的格子、openMap 第一格、gridView 的 sight 都用它。
 */
export function sightHere(k: GridKernel, ctx: GridSheetCtx): number {
  let r = sightOf(ctx.sheet.def)
  for (const fn of k.grid.lightRules()) {
    const v = fn(ctx)
    if (typeof v === 'number' && Number.isFinite(v)) r = Math.max(r, Math.floor(v))
  }
  return Math.min(SIGHT_RANGE.max, Math.max(SIGHT_RANGE.min, r))
}

/** 從 from 看得到的格子（半徑 radius）併進 seen。 */
function reveal(sheet: Sheet, seen: string[], at: { x: number; y: number }, radius: number): string[] {
  const rows = (seen.length === sheet.h ? seen : blankSeen(sheet.def)).map((r) => [...r])
  for (const key of sheet.visibleFrom(at, radius)) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (rows[y]?.[x] !== undefined) rows[y]![x] = '1'
  }
  return rows.map((r) => r.join(''))
}

export interface OpenMapOpts {
  /** 開它的東西（委託的 id）：結束時用 closeMap 一起清掉 */
  owner?: string
  /** 站到哪一張圖；沒寫是第一張 */
  sheet?: string
  /** 站到哪：標記的 id（E2），或座標。沒寫是那一張的第一個入口 */
  at?: string | [number, number]
  ext?: Record<string, unknown>
  /** 生成用的種子（def 是整筆定義時記進實例的 gen；沒寫是 0）。def 是 id 時不看 */
  seed?: number
  /** 誰生成的（功能或區的 id；def 是整筆定義時記進實例的 gen；沒寫是 'gen'）。def 是 id 時不看 */
  by?: string
  /**
   * 這份實例是哪一個地點（要地、任務區域、固定子網、群落；M6-sites-core、dev/adr/0021 W96）。sheets 是這個地點的樓層（照順序），
   * 沒寫是定義的全部圖、照定義的順序；固定子網前面接生成的路線時只列固定的那幾張。記進實例的 place（map.open 驗：sheets 要是定義的圖）
   */
  place?: { where: MapPlaceWhere; id: string; sheets?: string[] }
}

/**
 * 開一份地圖的實例並站進去。回傳變更（map.open、map.sheet、map.at）與新實例的 id。
 * def 可以是內容裡的地圖 id，也可以是整筆定義（生成的地圖）：整筆的話定義整份存進實例（gen；dev/adr/0018 第五節），
 * 先過 specialMapProblems，不合格丟錯、訊息寫出問題；內容裡不必有它。
 */
export function openMap(k: GridKernel, state: GameState, def: string | SpecialMapEntry, o: OpenMapOpts = {}): { id: string; changes: Change[] } {
  const gen = typeof def === 'string' ? undefined : { map: clone(def), seed: o.seed ?? 0, by: o.by ?? 'gen' }
  if (gen) {
    const problems = genMapProblems(gen, gen.map.id)
    if (problems.length) throw new Error(`生成的地圖不合格：${problems.slice(0, 5).join('；')}`)
  }
  const map = gen ? gen.map : mapDef(k, def as string)
  const sheetDefn = sheetDef(map, o.sheet ?? map.sheets[0]!.id)
  const sheet = new Sheet(sheetDefn)
  const marker = typeof o.at === 'string' ? sheet.marker(o.at) : undefined
  if (typeof o.at === 'string' && !marker) throw new Error(`${sheetDefn.id} 沒有 ${o.at} 這個標記`)
  const entry = marker ?? (Array.isArray(o.at) ? undefined : (sheetDefn.cells ?? []).find((m) => m.mark === 'E'))
  const [x, y] = Array.isArray(o.at) ? o.at : (entry?.at ?? sheetDefn.links?.[0]?.at[0] ?? [-1, -1])
  if (!sheet.walkable(x, y)) throw new Error(`${sheetDefn.id} 的 ${x},${y} 站不上去`)
  const id = `m${state.maps.seq + 1}`
  const place = o.place ? { where: o.place.where, id: o.place.id, sheets: o.place.sheets ? [...o.place.sheets] : map.sheets.map((x) => x.id) } : undefined
  const instance: MapInstance = { id, def: map.id, ...(o.owner ? { owner: o.owner } : {}), ...(gen ? { gen } : {}), sheets: {}, ...(place ? { place } : {}), ...(o.ext ? { ext: clone(o.ext) } : {}) }
  const pos: GridPos = { map: id, sheet: sheetDefn.id, x, y }
  // 第一格看得多遠也問照明（instance 是還沒提交的這一份）
  const sight = sightHere(k, { k, state, map, sheet, at: pos, step: 0, last: true, instance })
  return {
    id,
    changes: [
      { op: 'map.open', instance },
      { op: 'map.sheet', map: id, sheet: sheetDefn.id, seen: reveal(sheet, [], { x, y }, sight) },
      { op: 'map.at', to: { map: id, sheet: sheetDefn.id, x, y } },
    ],
  }
}

/** 清掉一份實例（人還站在裡面的話先離開格子地圖）。 */
export function closeMap(state: GameState, id: string): Change[] {
  return [...(state.maps.at?.map === id ? [{ op: 'map.at', to: null }] : []), { op: 'map.close', id }]
}

/** 現在這一張圖（套上這份實例改過的格子）與位置。不在格子地圖上回傳 null。 */
export function gridHere(k: GridKernel, state: GameState): (GridCtx & { instance: MapInstance; sheetState: SheetState }) | null {
  const at = state.maps.at
  if (!at) return null
  const instance = state.maps.instances[at.map]
  if (!instance) return null
  const map = instanceDef(k, instance)
  const sheetState = instance.sheets[at.sheet] ?? { seen: [], cells: {}, movers: {} }
  return { k, state, map, sheet: new Sheet(sheetDef(map, at.sheet), sheetState.cells), at, step: 0, last: true, instance, sheetState }
}

/**
 * 一張圖是不是室內（M7-gaps-core；DECISIONS M7 第三批第 4 條）：圖自己寫了 indoor（布林）用圖的，否則看地圖定義的 indoor；
 * 都沒寫（或寫壞的值）是室外。生成的地圖（內海、群落）沒有這個欄位，一律室外。
 */
export function isIndoor(map: Pick<SpecialMapEntry, 'indoor'> | undefined, sheet: Pick<SheetDef, 'indoor'> | undefined): boolean {
  if (typeof sheet?.indoor === 'boolean') return sheet.indoor
  return map?.indoor === true
}

/**
 * 人現在站的地方是不是室內：站在一張圖上（state.maps.at）就照 isIndoor 問那一張圖與它的地圖定義；不在任何圖上（沒有格子圖的地方、測試）是室外。
 * 戰鬥在哪裡打就在人站的地方：開打的那一刻問它（例：載具回答 summons.vehicle 時，浮空車在室內不回答）。唯讀。
 */
export function indoorHere(k: GridKernel, state: GameState): boolean {
  const h = gridHere(k, state)
  return h ? isIndoor(h.map, h.sheet.def) : false
}

/**
 * 尋路要先繞開的店門（SITES 17.3「路過不會被拉進去」；0r；dev/adr/0081 第一節）：站的這一份實例是主角所在街區的那一張（isBlockMapHere）時，
 * 這一張圖上每個有小地圖（facilityRoomDef 不是 null）、不是終點 to 的 F 格（'x,y'）。不是街區圖是空的。
 */
function roomDoors(k: GridKernel, state: GameState, start: { sheet: Sheet; instance: MapInstance }, to: readonly [number, number]): Set<string> {
  const out = new Set<string>()
  if (!isBlockMapHere(k, state, start.instance)) return out
  for (const m of start.sheet.def.cells ?? []) {
    if (m.mark !== 'F' || (m.at[0] === to[0] && m.at[1] === to[1])) continue
    if (facilityRoomDef(k, state.location.block, m.id) !== null) out.add(pointKey(m.at[0], m.at[1]))
  }
  return out
}

/**
 * 尋路要先繞開的陷阱（v0.1.7 F13；CYBERSPACE 8.1 節）：這一張圖上看得到（走過、看過的格子）的警報節點與迴圈碎片，不是終點 to 的（'x,y'）。
 * 沒看過的不算（繞路會洩漏它在哪）；踩過的那一格已經改回地板，不在裡面。
 */
function knownTraps(start: { sheet: Sheet; sheetState: SheetState }, to: readonly [number, number]): string[] {
  const out: string[] = []
  start.sheetState.seen.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '1' && !(x === to[0] && y === to[1]) && FIXED_NET_TRAPS.includes(start.sheet.kindAt(x, y))) out.push(pointKey(x, y))
    }
  })
  return out
}

/** 走到擋路的格子前停下時，擋路的那一格與原因（gridWalk 的回傳；dev/adr/0111 第一節）。 */
export interface GridWalkBlocked {
  /** 擋路的那一格（例：鎖著的門）：人停在它前一格 */
  at: [number, number]
  /** 那一格的放行規則給的原因（給玩家看的完整句子） */
  reason: string
}

/** 「門都打得開」的尋路：地形走得過去、或是要條件才過得去的格子（上鎖的門、網內的遭遇節點與機關、單向的鏈路）。和保全自己走的路同一個判斷。 */
const lockPass = (sheet: Sheet) => (x: number, y: number): boolean => sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked

/**
 * 連「門都打得開」都找不到路時，為什麼走不到（不可以是空的；dev/adr/0111 第一節、SITES 12.5 節「門鎖」最後一句）：
 * 目的地本身站不上去（版面外、牆、擺設、水、窗……）→ 只要把水當成走得過去就有路（被水隔開）→ 只要把牆以外的格子都當成走得過去就有路
 * （擺設、家具、窗擋住）→ 其他（被牆隔開）。
 */
function unreachableReason(sheet: Sheet, from: { x: number; y: number }, dest: { x: number; y: number }): string {
  const lock = lockPass(sheet)
  if (!sheet.inBounds(dest.x, dest.y) || !lock(dest.x, dest.y)) return '那一格站不上去。'
  if (sheet.findPath(from, dest, (x, y) => lock(x, y) || sheet.kindAt(x, y) === 'water')) return '那裡被水隔開了。'
  if (sheet.findPath(from, dest, (x, y) => sheet.kindAt(x, y) !== 'wall')) return '路被東西擋住了，走不到那裡。'
  return '那裡被牆隔開了，走不到。'
}

/**
 * 走一段路：一個方向（走一格），或一個目的地（照最短路一格一格走）。走不過去丟 GridBlocked，附原因。
 * 走一個目的地、站的是主角所在街區的圖時，先把「有小地圖、不是終點」的店門 F 當成走不過去找一次路，沒有路才照原本的（SITES 17.3；0r）；看得到的陷阱（警報節點、迴圈碎片）也一樣先繞；
 * 一個方向的一步不繞。進店是 world 在走上 F 時做的（0r-2），核心只負責繞路。
 * 目的地照放行規則找不到路時（dev/adr/0111 第一節；SITES 12.5 節「門鎖」「一次走好幾格」）：改照「門都打得開」（lockPass）再找一次，
 * 沿那條路一格一格走、停在第一個放行規則不放行的格子前一格，回傳 blocked（那一格與原因），摘要是「走了 N 格。<原因>」；
 * 第一格就被擋照舊丟 GridBlocked(原因)（和走一個方向被擋一樣）；兩次都找不到丟 GridBlocked，原因寫為什麼（unreachableReason，不是空的）。
 * 路上的掛點先停下的（stop、開打、接著的報告、換圖）照掛點：停在那一格，沒有 blocked。
 * 每走進一格：記下看過的格子 → 進格的掛點（監視器、巡邏）→ 連接格換圖 → 這一格的標記。有東西要停（開打、事件）就停在那一格。
 * 回傳一份報告草稿與接著要提交的報告（由呼叫的人照順序提交；函式形式的在提交時用當下的狀態算，GridFollowUp）。
 * relocates：有一格的接續把人帶到別的地方（GridEffect.relocates；0ll-F）：呼叫的人先把草稿與接續都提交，再照順序結算各自的回合。
 */
export function gridWalk(k: GridKernel, state: GameState, to: GridDir | [number, number]): { draft: ReportDraft; followUps: GridFollowUp[]; relocates?: true; battle?: BattleSetup; blocked?: GridWalkBlocked } {
  const start = gridHere(k, state)
  if (!start) throw new GridBlocked('現在不在格子地圖上。')
  if (state.battle) throw new GridBlocked('正在戰鬥，先把這一場打完。')
  let { sheet } = start
  const { map, instance } = start
  let pos: GridPos = { ...start.at }
  let path: Array<{ x: number; y: number }>
  let blocked: GridWalkBlocked | undefined
  if (Array.isArray(to)) {
    // 放行規則拿到的 at 是「從哪一格往那一格走」：尋路時每一格都用它的前一格問（單向的鏈路才認得出從哪一邊來）
    const why = (x: number, y: number, from?: { x: number; y: number }) => passBlock({ ...start, sheet, at: from ? { ...pos, x: from.x, y: from.y } : pos }, x, y)
    const pass = (x: number, y: number, from?: { x: number; y: number }) => why(x, y, from) === null
    const from = { x: pos.x, y: pos.y }
    const dest = { x: to[0], y: to[1] }
    // 路過不被拉進店（0r；SITES 17.3）：有小地圖、不是終點的 F 先當成走不過去找一次；沒有路才照原本的；看得到的陷阱一樣（點的就是那一格照走）
    const avoid = new Set([...roomDoors(k, state, start, to), ...knownTraps(start, to)])
    const route = (ok: PassFn) => (avoid.size ? sheet.findPath(from, dest, (x, y, f) => !avoid.has(pointKey(x, y)) && ok(x, y, f)) : null) ?? sheet.findPath(from, dest, ok)
    const found = route(pass)
    if (found) path = found.slice(1)
    else {
      // 門都打得開的路：走到第一個不放行的格子前一格停下（店門照樣先繞；連接格照走）
      const viaLocks = route(lockPass(sheet))
      if (!viaLocks) throw new GridBlocked(unreachableReason(sheet, from, dest))
      const cells = viaLocks.slice(1)
      let stopAt = cells.length
      for (let i = 0; i < cells.length; i++) {
        const reason = why(cells[i]!.x, cells[i]!.y, i === 0 ? from : cells[i - 1])
        if (reason !== null) {
          blocked = { at: [cells[i]!.x, cells[i]!.y], reason }
          stopAt = i
          break
        }
      }
      if (blocked && stopAt === 0) throw new GridBlocked(blocked.reason)
      path = cells.slice(0, stopAt)
    }
  } else {
    const [dx, dy] = GRID_DIRS[to]
    const why = passBlock(start, pos.x + dx, pos.y + dy)
    if (why) throw new GridBlocked(why)
    path = [{ x: pos.x + dx, y: pos.y + dy }]
  }
  const changes: Change[] = []
  const followUps: GridFollowUp[] = []
  const lines: string[] = []
  const launch: Launch[] = []
  const triggers: ReportTrigger[] = []
  let battle: BattleSetup | undefined
  // 有一格的接續把人帶到別的地方（GridEffect.relocates；0ll-F）：外殼先提交走路與接續、再結算回合
  let relocates = false
  const seen = new Map<string, string[]>([[pos.sheet, [...(start.sheetState.seen)]]])
  const apply = (e: GridEffect | void): boolean => {
    if (!e) return false
    changes.push(...(e.changes ?? []))
    followUps.push(...(e.followUps ?? []))
    if (e.relocates === true && (e.followUps?.length ?? 0) > 0) relocates = true
    launch.push(...(e.launch ?? []))
    triggers.push(...(e.triggers ?? []))
    if (e.relocates === true && e.leavesBehind) triggers.splice(0, triggers.length, ...triggers.filter((t) => !e.leavesBehind!.includes(t.point)))
    if (e.line) lines.push(e.line)
    if (e.battle && !battle) battle = e.battle
    return !!e.stop || !!e.followUps?.length || !!e.launch?.length || !!e.battle
  }
  let steps = 0
  // 路上被掛點（或換圖）停下：停的原因照掛點，不報擋路的格子
  let halted = false
  for (const cell of path) {
    pos = { ...pos, x: cell.x, y: cell.y }
    steps += 1
    let stop = false
    // step 是這一段路的第幾格；last 是計畫裡的最後一格（路過的格子是 false，走到終點才是 true）
    const ctx = (): GridCtx => ({ k, state, map, sheet, at: pos, step: steps, last: steps === path.length })
    const sight = (): number => sightHere(k, { ...ctx(), instance })
    seen.set(pos.sheet, reveal(sheet, seen.get(pos.sheet) ?? instance.sheets[pos.sheet]?.seen ?? [], pos, sight()))
    for (const fn of k.grid.enterHooks()) stop = apply(fn(ctx())) || stop
    // 連接格：換到另一張圖（樓梯、電梯、相通的門），站在那一張接回這一張的格子
    const link = sheet.linkAt(pos.x, pos.y)
    if (link && !stop) {
      const next = sheetDef(map, link.to)
      const back = (next.links ?? []).find((l) => l.to === pos.sheet)
      const [lx, ly] = link.land ?? back?.at[0] ?? [-1, -1]
      const nextSheet = new Sheet(next, instance.sheets[next.id]?.cells ?? {})
      // 落點站不上去（單向的連接格沒寫 land、或那一格這一趟被擋住）：照走不過去拒絕，這一步不算（B121；以前丟一般的錯，整步當機）
      if (!nextSheet.walkable(lx, ly)) throw new GridBlocked(`到不了${next.name}：那一邊沒有站得上去的地方。`)
      lines.push(`到了${next.name}。`)
      const from = pos.sheet
      sheet = nextSheet
      pos = { map: pos.map, sheet: next.id, x: lx, y: ly }
      seen.set(pos.sheet, reveal(sheet, instance.sheets[pos.sheet]?.seen ?? [], pos, sight()))
      stop = true
      // 換圖的那一刻（k.grid.onSheet；M6-sites-core）：用新的那一張與落腳的那一格問一次，結果照 apply 併進這一步
      for (const fn of k.grid.sheetHooks()) apply(fn({ ...ctx(), instance, from }))
    }
    const marker = sheet.markerAt(pos.x, pos.y) ?? (sheet.spotAt(pos.x, pos.y) ? { id: sheet.spotAt(pos.x, pos.y)!.id, at: [pos.x, pos.y] as [number, number], mark: '!', name: '遭遇點' } : undefined)
    if (marker && !instance.sheets[pos.sheet]?.cells[pointKey(pos.x, pos.y)]?.used) for (const fn of k.grid.markTriggers(marker.mark)) stop = apply(fn(ctx(), marker)) || stop
    if (stop) {
      halted = true
      break
    }
  }
  for (const [id, rows] of seen) changes.unshift({ op: 'map.sheet', map: pos.map, sheet: id, seen: rows })
  changes.push({ op: 'map.at', to: pos })
  // 走到擋路的格子前一格、路上沒被停下：摘要接上擋路的原因
  const stuck = blocked && !halted ? blocked : undefined
  const summary = `走了 ${steps} 格。${lines.join('')}${stuck ? stuck.reason : ''}`
  return {
    draft: {
      kind: 'action', action: 'grid.move', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes, outcome: { result: 'moved', summary },
      ...(launch.length ? { launch: clone(launch) } : {}), ...(triggers.length ? { triggers: clone(triggers) } : {}),
    },
    followUps,
    ...(relocates ? { relocates: true as const } : {}),
    ...(battle ? { battle } : {}),
    ...(stuck ? { blocked: { at: [stuck.at[0], stuck.at[1]], reason: stuck.reason } } : {}),
  }
}
