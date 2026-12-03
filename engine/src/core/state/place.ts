// L3 狀態核心：地點的比對（DATA 14.4 節的 at.where；dev/adr/0021 第四節「核心補的」、「實作補記：M6-core-seams」與文末 W93～W97）。
// 任務點的 at、任務線 start.kind: block 的開頭用它問「主角現在是不是站在那裡」。只讀狀態，純函式。
//
// 「人在哪」在核心只有兩個來源：state.location（街區、橋接區、網內的街區）與地圖實例的 place（要地、任務區域、固定子網、群落；M6-sites-core）。
//
// | where  | 寫法                                         | 狀態裡怎麼表示（placeMatch 比的） |
// |--------|----------------------------------------------|---|
// | block  | { where, block, facility? }                  | state.location.block 是那個街區；寫了 facility 時 state.location.facility 也要是它（街區 facilities 的鍵，就是版面上 F 標記的 id：world 停在設施上才設） |
// | bridge | { where, bridge }                            | 橋接區是 kind: 'bridge' 的街區（world 的 block）：state.location.block 是它 |
// | site   | { where, site, floor?, marker? }             | 站的地圖實例的 place 是 { where: 'site', id: site }，而且站的這一張在 place.sheets 裡（placeOf）；寫了 floor 再看樓層 |
// | area   | { where, area, floor?, marker? }             | 同 site（place.where 是 area） |
// | net    | { where, net, floor?, marker? }              | 網內的街區：state.location.block 是它（dive 的 net_site kind: 'block' 用 move 把化身放上去；沒寫 floor 時才看這一條）；
// |        |                                              | 否則同 site（place.where 是 net：固定子網 net_map、群落 net_site 的地圖實例）|
// | npc    | { where, npc }                               | 核心不認（跟著人走要看 NPC 的日子與隊伍）：一律 false。任務線用條件 npc_here 與 in_party 自己處理 |
//
// floor（W93）：整數是 place.sheets 的第幾張（從 1 起）、字串是那一層的 id（＝圖的 id）、陣列是任一個。
// marker（W94）：placeMatch 不看（核心沒有內容，認不出標記在哪一格）；由回答格子的人（k.grid.usesOf 拿得到站的那個標記）自己比。
//
// placeMatch 只比位置，不看「現在在哪一張地圖上」：在委託的地圖、網內的一趟行程、要地裡，state.location 還是進去之前的街區，block 照樣成立（W95）。
// 要分世界的（格子的「這裡」只在街上出現）由呼叫的人自己看（k.grid.usesOf 的 ctx.map.kind、isStreetMapKind／isNetMapKind／isSiteMapKind）。

import type { GameState, MapPlaceWhere } from '../types'
import type { ContentRegistry } from '../content/registry'
import { isRecord, isSafeInt } from '../util/sanitize'

/** at.where 的六種（DATA 14.4 節）。 */
export const PLACE_WHERES = ['block', 'bridge', 'site', 'area', 'net', 'npc'] as const
export type PlaceWhereKind = (typeof PLACE_WHERES)[number]

/** 樓層的寫法（W93）：第幾層（從 1 起）、那一層的 id（圖的 id），或它們的陣列（任一層都算）。 */
export type PlaceFloor = number | string | Array<number | string>

/** 一個地點（DATA 14.4 節的 at）。 */
export type PlaceWhere =
  | { where: 'block'; block: string; facility?: string }
  | { where: 'bridge'; bridge: string }
  | { where: 'site'; site: string; floor?: PlaceFloor; marker?: string }
  | { where: 'area'; area: string; floor?: PlaceFloor; marker?: string }
  | { where: 'net'; net: string; floor?: PlaceFloor; marker?: string }
  | { where: 'npc'; npc: string }

/** 每一種要寫的 id 欄位與可以多寫的欄位。 */
const FIELDS: Record<PlaceWhereKind, { id: string; more: string[] }> = {
  block: { id: 'block', more: ['facility'] },
  bridge: { id: 'bridge', more: [] },
  site: { id: 'site', more: ['floor', 'marker'] },
  area: { id: 'area', more: ['floor', 'marker'] },
  net: { id: 'net', more: ['floor', 'marker'] },
  npc: { id: 'npc', more: [] },
}

/**
 * 地點用到的內容種類：街區（含橋接區、網內的街區；world 定義）、要地與任務區域（sites）、NPC、固定子網（netrun）、網內去得了的地方（dive；有 colony 的是群落）、
 * 地圖（樓層＝那張地圖的 sheets）。
 */
export const PLACE_KINDS = { block: 'block', site: 'site', area: 'area', npc: 'npc', net_map: 'net_map', net_site: 'net_site', special_map: 'special_map' } as const

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** 現在站在哪一個地點的哪一層（地圖實例的 place；M6-sites-core）。 */
export interface PlaceHere {
  where: MapPlaceWhere
  id: string
  /** 第幾層（從 1 起）：站的這一張在 place.sheets 的位置 */
  floor: number
  /** 站的這一張圖的 id（＝那一層的 id） */
  sheet: string
}

/**
 * 主角現在在哪一個地點、哪一層：state.maps.at 指的實例有 place，而且站的這一張在 place.sheets 裡時給，否則 null
 * （不在格子地圖上、站的實例不是地點、站在固定子網前面那段生成的路線上）。只讀狀態。
 */
export function placeOf(state: GameState): PlaceHere | null {
  const at = state.maps?.at
  if (!at) return null
  const place = state.maps.instances[at.map]?.place
  if (!isRecord(place) || !Array.isArray(place.sheets)) return null
  const i = place.sheets.indexOf(at.sheet)
  if (i < 0) return null
  return { where: place.where, id: place.id, floor: i + 1, sheet: at.sheet }
}

/** 一個樓層的寫法對不對得上現在這一層：整數比第幾層、字串比圖的 id。 */
const floorHit = (f: unknown, here: PlaceHere): boolean => (isSafeInt(f) && f === here.floor) || (isText(f) && f === here.sheet)

/** floor 沒寫是任何一層；陣列是任一個（空的陣列不成立）。 */
const floorOk = (floor: unknown, here: PlaceHere): boolean =>
  floor === undefined || (Array.isArray(floor) ? floor.length > 0 && floor.some((f) => floorHit(f, here)) : floorHit(floor, here))

/** 站在 where 那一種的 id 那一處（看地圖實例的 place），寫了 floor 再看樓層。 */
function atPlace(state: GameState, kind: MapPlaceWhere, id: unknown, floor: unknown): boolean {
  if (!isText(id)) return false
  const here = placeOf(state)
  return !!here && here.where === kind && here.id === id && floorOk(floor, here)
}

/**
 * 主角現在是不是站在 where 那裡（DATA 14.4 節「到了」的意思）。只讀狀態，不改任何東西。見檔頭的表。
 * marker 不看（回答格子的人自己比）；npc 核心不認，一律 false。格式不對的也是 false（不丟錯；格式由 placeProblems 在載入時查）。
 */
export function placeMatch(state: GameState, where: PlaceWhere): boolean {
  if (!isRecord(where)) return false
  const loc = state.location
  switch (where.where) {
    case 'block':
      return isText(where.block) && loc.block === where.block && (where.facility === undefined || (isText(where.facility) && loc.facility === where.facility))
    case 'bridge':
      return isText(where.bridge) && loc.block === where.bridge
    case 'site':
      return atPlace(state, 'site', where.site, where.floor)
    case 'area':
      return atPlace(state, 'area', where.area, where.floor)
    case 'net':
      // 網內的街區照舊比 location.block（街區只有一層，寫了 floor 就不是它）；否則是固定子網或群落的地圖實例
      if (isText(where.net) && where.floor === undefined && loc.block === where.net) return true
      return atPlace(state, 'net', where.net, where.floor)
    default:
      return false
  }
}

/** floor 的格式：1 以上的整數、非空字串，或它們的非空陣列。 */
const floorFormatOk = (v: unknown): boolean => {
  const one = (f: unknown) => (isSafeInt(f) && f >= 1) || isText(f)
  return Array.isArray(v) ? v.length > 0 && v.every(one) : one(v)
}

/**
 * 一個地點的格式與 id 查不查得到（任務線的載入檢查用；DATA 14.12 節「地點 id 載入時都要查得到」）。回傳問題，一條一句；空的就是合格。
 * - 格式：where 是六種之一；那一種的 id 欄位是非空字串；facility 是非空字串；floor 是 1 以上的整數、樓層的 id 或它們的陣列；marker 是非空字串，
 *   而且要和單一的 floor（不是陣列）一起寫；不收別的鍵（floor、marker 只有 site、area、net 收）。
 * - id：block 要是內容種類 block 的一筆，寫了 facility 時那一筆的 facilities 要有這個鍵；bridge 要是 kind: 'bridge' 的街區；
 *   site、area 查內容種類 site、area；net 的 id 要恰好是網內的街區（block）、固定子網（net_map）、群落（有 colony 的 net_site）其中一種（W97）；
 *   npc 要是內容種類 npc 的一筆。內容種類沒有人定義（功能沒裝）時也是一條問題。
 * - floor、marker（W96）：site、area、net_map 那一筆的 map 是那一處的地圖（special_map），樓層就是它的 sheets；群落讀 net_site 的 colony.map（沒有就讀 map）。
 *   整數要在 1～張數、字串要是其中一張的 id；marker 要是那一層 cells 列得到的標記 id。網內的街區不能寫 floor、marker。
 */
export function placeProblems(content: ContentRegistry, where: unknown): string[] {
  if (!isRecord(where)) return ['地點要是 { where, ... }（DATA 14.4 節）']
  const kind = where.where
  if (!(PLACE_WHERES as readonly unknown[]).includes(kind)) return [`where 要是 ${PLACE_WHERES.join('、')} 其中一種（拿到 ${String(kind)}）`]
  const f = FIELDS[kind as PlaceWhereKind]
  const p: string[] = []
  for (const key of Object.keys(where)) if (key !== 'where' && key !== f.id && !f.more.includes(key)) p.push(`where 是 ${String(kind)} 的地點不收 ${key}（只收 ${[f.id, ...f.more].join('、')}）`)
  const id = where[f.id]
  if (!isText(id)) p.push(`要有 ${f.id}（id）`)
  if (where.facility !== undefined && !isText(where.facility)) p.push('facility 要是設施的 id（街區 facilities 的鍵）')
  if (where.floor !== undefined && !floorFormatOk(where.floor)) p.push('floor 要是 1 以上的整數（第幾層）、樓層的 id（圖的 id），或它們的陣列')
  if (where.marker !== undefined) {
    if (!isText(where.marker)) p.push('marker 要是標記的 id（非空字串）')
    else if (where.floor === undefined || Array.isArray(where.floor)) p.push('marker 要和單一的 floor（一個整數或一個樓層的 id，不是陣列）一起寫')
  }
  if (p.length) return p
  return idProblems(content, kind as PlaceWhereKind, id as string, where)
}

const missingKind = (k: string, what: string, id: string) => `還沒有${what}的內容種類（${k}），查不到 ${id}`

function idProblems(content: ContentRegistry, kind: PlaceWhereKind, id: string, where: Record<string, unknown>): string[] {
  switch (kind) {
    case 'block':
    case 'bridge': {
      const what = kind === 'block' ? '街區' : '橋接區'
      if (!content.hasKind(PLACE_KINDS.block)) return [missingKind(PLACE_KINDS.block, '街區', id)]
      const e = content.get(PLACE_KINDS.block, id) as Record<string, unknown> | undefined
      if (!e) return [`查不到${what} ${id}`]
      if (kind === 'bridge' && e.kind !== 'bridge') return [`${id} 不是橋接區（街區的 kind 是 ${String(e.kind)}）`]
      if (kind === 'block' && where.facility !== undefined) {
        const facilities = isRecord(e.facilities) ? e.facilities : {}
        if (!Object.prototype.hasOwnProperty.call(facilities, where.facility as string)) return [`街區 ${id} 沒有設施 ${String(where.facility)}`]
      }
      return []
    }
    case 'site':
    case 'area': {
      const k = PLACE_KINDS[kind]
      const what = kind === 'site' ? '要地' : '任務區域'
      // 內容種類沒有人定義：那個功能（sites）沒裝或還沒做
      if (!content.hasKind(k)) return [`${missingKind(k, what, id)}（${what}還沒有實作或沒有裝）`]
      const e = content.get(k, id) as Record<string, unknown> | undefined
      if (!e) return [`查不到${what} ${id}`]
      return floorProblems(content, `${what} ${id}`, e.map, where)
    }
    case 'net': {
      const kinds = [PLACE_KINDS.block, PLACE_KINDS.net_map, PLACE_KINDS.net_site].filter((k) => content.hasKind(k))
      if (!kinds.length) return [`還沒有網內地點的內容種類（block、net_map、net_site），查不到 ${id}`]
      const hits: Array<{ what: string; e: Record<string, unknown> }> = []
      const block = content.hasKind(PLACE_KINDS.block) ? (content.get(PLACE_KINDS.block, id) as Record<string, unknown> | undefined) : undefined
      if (block) hits.push({ what: '網內的街區', e: block })
      const fixed = content.hasKind(PLACE_KINDS.net_map) ? (content.get(PLACE_KINDS.net_map, id) as Record<string, unknown> | undefined) : undefined
      if (fixed) hits.push({ what: '固定子網', e: fixed })
      const site = content.hasKind(PLACE_KINDS.net_site) ? (content.get(PLACE_KINDS.net_site, id) as Record<string, unknown> | undefined) : undefined
      if (site && isRecord(site.colony)) hits.push({ what: '群落', e: site })
      if (!hits.length) return [`查不到內海的固定區 ${id}（要是網內的街區、固定子網或群落）`]
      if (hits.length > 1) return [`網內的地名 ${id} 同時是${hits.map((h) => h.what).join('、')}，任務點分不出是哪一個`]
      const hit = hits[0]!
      if (hit.what === '網內的街區') return where.floor !== undefined || where.marker !== undefined ? [`${id} 是網內的街區，不能寫 floor、marker（街區只有一層）`] : []
      const colony = hit.what === '群落' && isRecord(hit.e.colony) ? hit.e.colony : undefined
      const map = colony && isText(colony.map) ? colony.map : hit.e.map
      return floorProblems(content, `${hit.what} ${id}`, map, where)
    }
    case 'npc':
      if (!content.hasKind(PLACE_KINDS.npc)) return [missingKind(PLACE_KINDS.npc, ' NPC ', id)]
      return content.has(PLACE_KINDS.npc, id) ? [] : [`查不到 NPC ${id}`]
  }
}

/** floor、marker 解不解得出來：那一處的地圖（special_map）的 sheets 是樓層，marker 要在那一層的 cells 裡。沒寫 floor、marker 不查地圖。 */
function floorProblems(content: ContentRegistry, label: string, mapId: unknown, where: Record<string, unknown>): string[] {
  if (where.floor === undefined && where.marker === undefined) return []
  if (!content.hasKind(PLACE_KINDS.special_map)) return [`還沒有地圖的內容種類（special_map），查不到${label} 的樓層`]
  const map = isText(mapId) ? (content.get(PLACE_KINDS.special_map, mapId) as Record<string, unknown> | undefined) : undefined
  if (!map || !Array.isArray(map.sheets)) return [`${label} 的地圖（map）查不到，不能寫 floor、marker`]
  const sheets = (map.sheets as unknown[]).filter(isRecord)
  const ids = sheets.map((s) => String(s.id))
  const p: string[] = []
  const floors = Array.isArray(where.floor) ? where.floor : where.floor === undefined ? [] : [where.floor]
  for (const f of floors) {
    if (typeof f === 'number' && (f < 1 || f > ids.length)) p.push(`floor ${f} 超出${label} 的樓層（1～${ids.length}）`)
    else if (typeof f === 'string' && !ids.includes(f)) p.push(`${label} 沒有 ${f} 這一層（有 ${ids.join('、')}）`)
  }
  if (p.length || where.marker === undefined) return p
  const f = where.floor as number | string
  const sheet = typeof f === 'number' ? sheets[f - 1] : sheets.find((s) => s.id === f)
  const cells = Array.isArray(sheet?.cells) ? (sheet!.cells as unknown[]) : []
  if (!cells.some((m) => isRecord(m) && m.id === where.marker)) p.push(`${label} 的 ${String(sheet?.id)} 沒有標記 ${String(where.marker)}`)
  return p
}
