// L6 功能 npcs：街上的人站在格子上、相鄰與同一處（M6-people 子組；dev/adr/0023 P1～P3、P6、P7；dev/work/M6-people.md 子 1、3、4）。
//
// - 位置是推導的（P1）：peopleOn 回答「主角所在街區的那一張地圖上站著誰」，每個人照出沒表（whereIs 挑哪一筆、一天一次）加固定亂數得到一個格子：
//   街區（只寫區的出沒挑一塊，model.ts 的 resolveHaunt）→ 格子（寫了設施站那一間的 F 格，沒寫站街上的 standCells；pickCell 取最小）。存檔沒有任何位置。
// - 兩個判斷（P7）：npcSame（同一處：同一張格子圖，不論距離；不在格子圖上時照出沒表）、npcNear（相鄰：切比雪夫 ≤ 1；隊友永遠算）。
//   條件 npc_here／npc_near 與互動（interactBlock）、行動指定對象（action.target）都用這裡。
// - 互動的擋（nearBlock）：在格子圖上一律要相鄰；原因句寫出距離、「不在這裡」或「在這一塊裡，只是你現在看不到」。

import type { ContentEntry, GameState, GridCtx, GridKernel, GridSheetCtx, Kernel, Presence } from '../../core'
import { facilityRoomDef, gridHere, gridPeople, hash32, inFacilityRoom, isBlockMapHere, isFacilityMapKind, standCells, segmentDayOf, segmentOf } from '../../core'
import { cityIds, hauntHere, meetsHere, npcOf, placeOf, resolveHaunt, whereIs, whereNow } from './model'
import type { Npc } from './model'
import { OWNER } from './model'
import { closedHoursNow } from './hours'
import { roomPeople } from './room'
import { passerPeople, streetRules, walkCell } from './street'
import { soughtIds } from './topics'

type Cx = Pick<Kernel, 'content' | 'timeRules'> & GridKernel

/** 這一塊街區的圖上，出沒表的一筆要站的格子（寫了設施：標記 id 等於它、或 facilities[標記].type 等於它的 F 格；沒寫：街上的候選格）。 */
export function candidateCells(ctx: GridCtx, facility: string | undefined, street: () => Array<[number, number]>): Array<[number, number]> {
  if (facility === undefined) return street()
  const block = ctx.state.location.block
  const entry = block !== undefined ? ctx.k.content.get<ContentEntry & { facilities?: unknown }>('block', block) : undefined
  const fac = entry && typeof entry.facilities === 'object' && entry.facilities !== null ? (entry.facilities as Record<string, { type?: unknown } | undefined>) : {}
  return (ctx.sheet.def.cells ?? [])
    .filter((m) => m.mark === 'F' && (m.id === facility || fac[m.id]?.type === facility))
    .map((m): [number, number] => [m.at[0], m.at[1]])
}

/**
 * 街上與設施裡的人（k.grid.peopleOn 的回答；P1、P2）：城裡的人（cityIds）裡不在隊伍、沒有缺席的人，whereIs 挑好出沒的一筆之後解析街區與格子。
 * 挑到的街區不是主角所在的這一塊、或這一塊的圖上對不到格子（沒有那個 F、沒有候選格）的人不出現。
 */
function streetPeople(ctx: GridSheetCtx): Presence[] {
  const { k, state } = ctx
  const day = segmentDayOf(state.time, k.timeRules)
  const segment = segmentOf(state.time, k.timeRules)
  let street: Array<[number, number]> | null = null
  const streetCells = (): Array<[number, number]> => (street ??= standCells(ctx.sheet))
  const out: Presence[] = []
  const walk = streetRules(k).walk
  for (const id of cityIds(k, state)) {
    if (state.party.includes(id)) continue
    const h = whereIs(k, state, id)
    if (!h) continue
    const r = resolveHaunt(k, state, id, h)
    if (r.block === undefined || r.block !== state.location.block) continue
    // 站在街上（沒寫設施）的人在時段裡慢慢走動（M7-npc-gaps；walk.step_minutes 是 0 就不動）；站在設施格上的人不動
    const cells = candidateCells(ctx, r.facility, streetCells)
    const at = r.facility === undefined ? walkCell(k, state, ['npcs/cell', id, day, segment], cells, walk) : walkCell(k, state, ['npcs/cell', id, day, segment], cells, { ...walk, step_minutes: 0 })
    // 有小地圖的那一間，F 上不站人（他在店裡，不站在門上；0r-3）
    if (at && r.facility !== undefined) {
      const f = (ctx.sheet.def.cells ?? []).find((m) => m.mark === 'F' && m.at[0] === at[0] && m.at[1] === at[1])
      if (f && facilityRoomDef(k, state.location.block, f.id) !== null) continue
    }
    const n = npcOf(k, state, id)
    if (at && n) out.push({ id, name: n.name, at, role: 'npc' })
  }
  return out
}

/** 掛點 transit.passengers 問的事（transit 宣告；npcs 不 import 它，格式照 dev/work/M6-people.md 丑 4）。 */
interface PassengerQuery { state: GameState; line: string; trip: string; stop: number; districts: string[]; count: number }

/**
 * 車上的乘客（P11；回答 transit.passengers）：城裡的人（cityIds）裡不在隊伍、沒有缺席、現在（whereNow）在 districts 這幾區的街上（沒寫設施）的人；
 * 每一位算 hash32(種子, 'npcs/ride', id, 這一趟, 這一站)，取最小的前 count 位（同值取 id 小的）。同一站同一批，下一站換一批。
 */
export function ridersOf(k: Pick<Kernel, 'content' | 'timeRules'>, q: PassengerQuery): Array<{ id: string; name: string }> {
  const { state } = q
  const pool: Array<{ id: string; name: string; h: number }> = []
  for (const id of cityIds(k, state)) {
    if (state.party.includes(id)) continue
    const where = placeOf(k, state, id)
    if (!where || where.facility !== undefined || !q.districts.includes(where.district)) continue
    const n = npcOf(k, state, id)
    if (n) pool.push({ id, name: n.name, h: hash32(state.rng.seed, 'npcs/ride', id, q.trip, q.stop) })
  }
  return pool.sort((a, b) => a.h - b.h || (a.id < b.id ? -1 : 1)).slice(0, Math.max(0, q.count)).map(({ id, name }) => ({ id, name }))
}

/** 註冊：街上的人站在格子上（回答 k.grid.peopleOn）、車上的乘客（回答 transit.passengers）。 */
export function installCells(k: Kernel): void {
  k.grid.peopleOn(OWNER, (ctx) => {
    // 店裡（0r；SITES 17.4）：顧店的人與客人；路人不進店
    if (isFacilityMapKind(ctx.map.kind)) return inFacilityRoom(ctx.k, ctx.state) ? roomPeople(ctx) : []
    if (!isBlockMapHere(ctx.k, ctx.state, ctx.instance)) return []
    // 具名的人之後接無名路人（M7-npc-gaps；規則沒開時是空的）
    return [...streetPeople(ctx), ...passerPeople(ctx)]
  })
  // 掛點 transit.passengers 由 transit 宣告；兩個功能不互相 import，這裡不靠型別認它
  ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: PassengerQuery) => unknown) => void)('transit.passengers', OWNER, (q) => ridersOf(k, q))
}

// ---- 同一處與相鄰（P7）----

/** 同一處：在隊伍裡；在格子圖上時 gridPeople 有他（不論距離）；不在格子圖上時照出沒表。 */
export function npcSame(k: Cx, state: GameState, id: string): boolean {
  if (state.party.includes(id)) return true
  if (gridHere(k, state) !== null) return gridPeople(k, state).some((p) => p.id === id)
  return hauntHere(k, state).some((n) => n.id === id)
}

/** 相鄰：在隊伍裡；在格子圖上時 gridPeople 的他 near（切比雪夫 ≤ 1）；不在格子圖上時照出沒表（對得上的都算在旁邊）。 */
export function npcNear(k: Cx, state: GameState, id: string): boolean {
  if (state.party.includes(id)) return true
  if (gridHere(k, state) !== null) return gridPeople(k, state).some((p) => p.id === id && p.near)
  return hauntHere(k, state).some((n) => n.id === id)
}

const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
/** 出沒的一筆寫的設施（標記或種類）是這一塊街區的哪一間：那一筆與名字。 */
function facilityAt(k: Pick<Kernel, 'content'>, block: string, facility: string): { f?: Record<string, unknown>; name: string } {
  const fac = k.content.get<ContentEntry & { facilities?: unknown }>('block', block)?.facilities
  const all = rec(fac) ? fac : {}
  const key = rec(all[facility]) ? facility : Object.keys(all).find((m) => rec(all[m]) && all[m].type === facility)
  const f = key !== undefined ? all[key] : undefined
  return { ...(rec(f) ? { f } : {}), name: rec(f) && typeof f.name === 'string' && f.name.trim() !== '' ? f.name : (key ?? facility) }
}

/** 他現在在哪的一句（v0.1.8 F3；注入資料 relations 的人不在場時）：「現在在<設施>（<區>・<街區>）」或「現在在<區>・<街區>的街上」；不在任何地方是 undefined。 */
export function nowAtText(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, id: string): string | undefined {
  const at = whereNow(k, state, id)
  if (!at) return undefined
  const nameIn = (kind: string, x: string): string => (k.content.hasKind(kind) ? k.content.get<ContentEntry & { name?: string }>(kind, x)?.name : undefined) ?? x
  const place = `${nameIn('district', at.district)}・${nameIn('block', at.block)}`
  return at.facility !== undefined ? `現在在${facilityAt(k, at.block, at.facility).name}（${place}）` : `現在在${place}的街上`
}

/** 主角在室內（店裡、宿舍棟……）、他在同一塊街區的街上（室內的圖看不到外面）：人脈寫他在這一塊，這裡說他在外面（v0.1.8 F3）；不是這個情形是 null。 */
function outsideHere(k: Cx, state: GameState, n: Pick<Npc, 'id' | 'name'>): string | null {
  if (!inFacilityRoom(k, state)) return null
  const at = whereNow(k, state, n.id)
  return at && at.facility === undefined && at.block === state.location.block ? `${n.name}在外面的街上：走出去找找。` : null
}

/**
 * 他在這一塊街區的某一間設施裡（街上的格子圖看不到室內的人）：回「<名>在<設施名>裡：走進去找找。」；店現在沒開寫「<名>在<設施名>裡，店現在沒開（營業時間：…）。」（0jj；營業時間和門口同一份）；不是這個情形是 null（0je：名冊寫「現在在這一塊（半夢…）」，說話面板不能寫不在這裡）。
 * 設施名照街區內容的設施（標記或種類）：和名冊的 whereNowView 同一個寫法。
 */
function inFacilityHere(k: Cx, state: GameState, id: string): string | null {
  const at = placeOf(k, state, id)
  if (!at || at.facility === undefined || at.block !== state.location.block) return null
  const { f, name } = facilityAt(k, at.block, at.facility)
  const who = npcOf(k, state, id)?.name ?? id
  const closed = f ? closedHoursNow(k, state, f) : null
  return closed !== null ? `${who}在${name}裡，店現在沒開（營業時間：${closed}）。` : `${who}在${name}裡：走進去找找。`
}

/**
 * 現在不能當面對這個人做事的原因（給玩家看的完整句子）；可以是 null（互動、行動指定對象都問這一個）。
 * 隊友永遠可以；不在格子圖上時照出沒表（沒有他是「不在這裡」）；在格子圖上：不在圖上「不在這裡」（主角在室內、他在同一塊的街上寫「在外面的街上」）、看不到「在這一塊裡，只是你現在看不到」（名冊寫他在這一塊，不能說不在；0iu-C）、不相鄰「在 N 格外：要站到對方旁邊才行」。
 */
export function nearBlock(k: Cx, state: GameState, n: Pick<Npc, 'id' | 'name'>): string | null {
  if (state.party.includes(n.id)) return null
  if (gridHere(k, state) === null) return hauntHere(k, state).some((x) => x.id === n.id) ? null : `${n.name}不在這裡。`
  const p = gridPeople(k, state).find((x) => x.id === n.id)
  if (!p) return inFacilityHere(k, state, n.id) ?? outsideHere(k, state, n) ?? `${n.name}不在這裡。`
  // 約好在這一塊見面的人、任務要找的人：看不到也算在這裡，只是還沒走到旁邊（和附近的人同一份）
  if (!p.seen && !meetsHere(k, state, n.id) && !soughtIds(k, state).has(n.id)) return `${n.name}在這一塊裡，只是你現在看不到：走近一點找找。`
  if (!p.near) return `${n.name}在 ${p.dist} 格外：要站到對方旁邊才行。`
  return null
}
