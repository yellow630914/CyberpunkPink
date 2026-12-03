// L6 功能 colony：園門與居民的門（W81、W82；dev/work/M6-colony.md 第 4 項）。
//
// 園門 colony_door: <園區>：開不開看三件事（照這個順序問，第一件擋住的給原因）：
//   1. 這個園區在 open_zones 裡（M6 只開歡迎回來廳與湯屋；標本室、遊行大道一律「門推不開。居民笑著說還不到時候。」）
//   2. open_zones 的每個園區（一軸一個）都至少有一位流竄 AI 沒被內容篩選關掉（rogue_ai 的 axis；filter 與 tag 都沒被關）；有一個園區全被篩掉，兩扇門都「這扇門今天不開。」
//   3. 這一軸任一個傾向標籤是「有」或「深」（條件 tendency_tag；沒有人註冊當作不成立），或主角的沉溺到 door_sink
// 門開之後做什麼是 evergleam 的事：它自己重算同一份條件、在這一格列「走進去」；這裡只在門關著、或沒有裝永晝園時列灰掉的「推門」。
// 居民的門 rogue_door: <流竄 AI 的 id>：這個功能只放標記（讀得到、列在 colonyView）；「敲門」由 quest 回答 usesOf。

import type { ContentEntry, GameState, GridUse, Kernel, MarkerDef, SheetDef } from '../../core'
import { tagsAllowed } from '../../core'
import type { Axis, ColonySite, Zone } from './model'
import { CLOSED_TODAY, EVERGLEAM_KINDS, NOT_YET, NO_ROAD, ROGUE_KIND, TAG_KIND, USES, ZONE_AXIS, axisOf, colonyRules, isText, isZone } from './model'

/** 標記上的 colony_door 欄位（資料慣例）；沒寫或不是園區是 null。 */
export function doorZoneOf(marker: MarkerDef | undefined): Zone | null {
  const v = marker ? (marker as MarkerDef & { colony_door?: unknown }).colony_door : undefined
  return isZone(v) ? v : null
}

/** 標記上的 rogue_door 欄位（資料慣例）；沒寫是 null。 */
export function rogueDoorOf(marker: MarkerDef | undefined): string | null {
  const v = marker ? (marker as MarkerDef & { rogue_door?: unknown }).rogue_door : undefined
  return isText(v) ? v : null
}

/** 有沒有裝永晝園（有人定義它的內容種類；只問名字）。 */
export const hasEvergleam = (k: Pick<Kernel, 'content'>): boolean => EVERGLEAM_KINDS.some((kind) => k.content.hasKind(kind))

type RogueLite = ContentEntry & { axis?: unknown; filter?: unknown; tag?: unknown }

/** 這一軸現在沒被篩掉的流竄 AI（id）。沒有 rogue_ai 這個內容種類是空的。 */
export function rogueOfAxis(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, axis: Axis): string[] {
  if (!k.content.hasKind(ROGUE_KIND)) return []
  return k.content.list<RogueLite>(ROGUE_KIND)
    .filter((a) => axisOf(a.axis) === axis && tagsAllowed(state.rules, [a.filter, a.tag].filter(isText)))
    .map((a) => a.id)
    .sort()
}

/** 每一個開著的園區都至少有一位流竄 AI 沒被篩掉（W81）；沒有開著的園區時不成立（沒有可以去的地方）。 */
export function zonesAvailable(k: Kernel, state: GameState): boolean {
  const open = colonyRules(k).open_zones
  return open.length > 0 && open.every((z) => rogueOfAxis(k, state, ZONE_AXIS[z]).length > 0)
}

/** 這一軸有沒有任一個傾向標籤是「有」或「深」（條件 tendency_tag；沒有人註冊或沒有標籤的內容就不成立）。 */
export function ownsTagOfAxis(k: Kernel, state: GameState, axis: Axis): boolean {
  if (!k.content.hasKind(TAG_KIND) || !k.conditions.kinds().includes('tendency_tag')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content.list(TAG_KIND).some((t) => axisOf(t.axis) === axis && k.conditions.test({ kind: 'tendency_tag', tag: t.id }, ctx))
}

/** 主角真正的沉溺。 */
export const pcSink = (state: GameState): number => (state.pc ? (state.actors[state.pc]?.sink ?? 0) : 0)

export interface DoorStatus {
  zone: Zone
  open: boolean
  /** 門關著的原因（給玩家看的完整句子）；開著是 null */
  block: string | null
}

/** 一扇園門現在開不開、原因（見檔頭的三件事）。 */
export function doorStatus(k: Kernel, state: GameState, zone: Zone): DoorStatus {
  const rules = colonyRules(k)
  const closed = (block: string): DoorStatus => ({ zone, open: false, block })
  if (!rules.open_zones.includes(zone)) return closed(NOT_YET)
  if (!zonesAvailable(k, state)) return closed(CLOSED_TODAY)
  const axis = ZONE_AXIS[zone]
  if (!ownsTagOfAxis(k, state, axis) && pcSink(state) < rules.door_sink) return closed(NOT_YET)
  return { zone, open: true, block: null }
}

/** 一扇門在格子上列的項目：開著而且有永晝園就不列（永晝園列「走進去」）；其餘是灰掉的「推門」。 */
export function doorUses(k: Kernel, state: GameState, marker: MarkerDef): GridUse[] {
  const zone = doorZoneOf(marker)
  if (!zone) return []
  const s = doorStatus(k, state, zone)
  if (s.open && hasEvergleam(k)) return []
  return [{ id: `${USES.door}:${zone}`, name: '推門', block: s.block ?? NO_ROAD }]
}

/** 這個群落的地圖定義（special_map）；查不到是 null。 */
export function mapOfColony(k: Pick<Kernel, 'content'>, site: ColonySite): { id: string; kind: string; sheets: SheetDef[] } | null {
  if (!k.content.hasKind('special_map')) return null
  const m = k.content.get('special_map', site.colony.map) as unknown as { id: string; kind: string; sheets: SheetDef[] } | undefined
  return m ?? null
}

export interface MarkerAt {
  marker: MarkerDef
  sheet: string
}

/** 地圖上每一個標記（照圖的順序）。 */
export const markersOf = (map: { sheets: SheetDef[] }): MarkerAt[] => map.sheets.flatMap((s) => (s.cells ?? []).map((marker) => ({ marker, sheet: s.id })))
