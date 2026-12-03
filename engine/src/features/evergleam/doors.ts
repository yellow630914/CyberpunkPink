// L6 功能 evergleam 的園門：門開不開（W81 的三件事）、在園門那一格列「走進去」。
//
// colony 判斷門開不開、永晝園在門開著的那一格列「走進去」；這個功能不 import colony，所以**同一份條件重算**（測試守兩邊對同一組狀態答案一樣）：
//   1. 這個園區在 colony_rule.open_zones 裡（預設歡迎回來廳與湯屋；別的「門推不開。居民笑著說還不到時候。」）
//   2. open_zones 的每個園區（一軸一個）都至少有一位流竄 AI 沒被內容篩選關掉（rogue_ai 的 axis；filter 與 tag 都沒被關）；有一個園區全被篩掉，兩扇門都「這扇門今天不開。」
//   3. 這一軸任一個傾向標籤是「有」或「深」（條件 tendency_tag；沒有人註冊當作不成立），或主角的沉溺到 door_sink（預設 65）
// 門在群落的地圖上（地圖實例的 owner 是 colony:<站>，活動 colony 進行中）才列，走進去也要站在那扇門的格子上（沒有群落就沒有門）；門的標記帶 colony_door: <園區>（colony 的資料慣例）。

import type { ContentEntry, GameState, GridCtx, GridUse, Kernel, MarkerDef } from '../../core'
import { gridHere, tagsAllowed } from '../../core'
import type { Axis, Zone } from './model'
import {
  ACT_COLONY, ACT_NETRUN, BUSY, CLOSED_TODAY, COLONY_OWNER, COLONY_RULE_KIND, NOT_YET, NO_ROAD, ROGUE_KIND, TAG_KIND, USES, ZONE_AXIS, axisOf, evRules, isInt, isText, isZone, readEvergleam,
} from './model'

/** 標記上的 colony_door 欄位（資料慣例）；沒寫或不是園區是 null。 */
export function doorZoneOf(marker: MarkerDef | undefined): Zone | null {
  const v = marker ? (marker as MarkerDef & { colony_door?: unknown }).colony_door : undefined
  return isZone(v) ? v : null
}

const DEFAULT_OPEN: readonly Zone[] = ['welcome', 'bath']
const DEFAULT_DOOR_SINK = 65

/** colony_rule（id: default）的 open_zones 與 door_sink（沒有、格式壞的退回預設：歡迎回來廳與湯屋、65）。 */
export function colonyDoorRules(k: Pick<Kernel, 'content'>): { open_zones: Zone[]; door_sink: number } {
  const e = k.content.hasKind(COLONY_RULE_KIND) ? k.content.get<ContentEntry & { open_zones?: unknown; door_sink?: unknown }>(COLONY_RULE_KIND, 'default') : undefined
  const open = e && Array.isArray(e.open_zones) && e.open_zones.every(isZone) && new Set(e.open_zones).size === e.open_zones.length ? [...(e.open_zones as Zone[])] : [...DEFAULT_OPEN]
  const sink = e && isInt(e.door_sink) && e.door_sink >= 0 && e.door_sink <= 100 ? e.door_sink : DEFAULT_DOOR_SINK
  return { open_zones: open, door_sink: sink }
}

type RogueLite = ContentEntry & { axis?: unknown; filter?: unknown; tag?: unknown }

/** 這一軸現在沒被篩掉的流竄 AI（id）。沒有 rogue_ai 這個內容種類是空的。 */
export function rogueOfAxis(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, axis: Axis): string[] {
  if (!k.content.hasKind(ROGUE_KIND)) return []
  return k.content.list<RogueLite>(ROGUE_KIND)
    .filter((a) => axisOf(a.axis) === axis && tagsAllowed(state.rules, [a.filter, a.tag].filter(isText)))
    .map((a) => a.id)
    .sort()
}

/** 這一軸有沒有任一個傾向標籤是「有」或「深」（條件 tendency_tag；沒有人註冊或沒有標籤的內容就不成立）。 */
export function ownsTagOfAxis(k: Kernel, state: GameState, axis: Axis): boolean {
  if (!k.content.hasKind(TAG_KIND) || !k.conditions.kinds().includes('tendency_tag')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content.list<ContentEntry & { axis?: unknown }>(TAG_KIND).some((t) => axisOf(t.axis) === axis && k.conditions.test({ kind: 'tendency_tag', tag: t.id }, ctx))
}

export const pcSink = (state: GameState): number => (state.pc ? (state.actors[state.pc]?.sink ?? 0) : 0)

export interface DoorOpen {
  zone: Zone
  open: boolean
  /** 門關著的原因（給玩家看的完整句子）；開著是 null */
  block: string | null
}

/** 一扇園門現在開不開、原因（見檔頭的三件事；和 colony 的 doorStatus 同一份條件）。 */
export function doorOpen(k: Kernel, state: GameState, zone: Zone): DoorOpen {
  const rules = colonyDoorRules(k)
  const closed = (block: string): DoorOpen => ({ zone, open: false, block })
  if (!rules.open_zones.includes(zone)) return closed(NOT_YET)
  if (!(rules.open_zones.length > 0 && rules.open_zones.every((z) => rogueOfAxis(k, state, ZONE_AXIS[z]).length > 0))) return closed(CLOSED_TODAY)
  const axis = ZONE_AXIS[zone]
  if (!ownsTagOfAxis(k, state, axis) && pcSink(state) < rules.door_sink) return closed(NOT_YET)
  return { zone, open: true, block: null }
}

/** 現在站在群落的地圖上（活動 colony 進行中、這份地圖實例是群落開的）。 */
export function inColony(k: Kernel, state: GameState, map: string): boolean {
  const owner = state.maps.instances[map]?.owner
  return typeof owner === 'string' && owner.startsWith(COLONY_OWNER) && k.activity.active(state).some((a) => a.kind === ACT_COLONY)
}

/** 走進去現在有沒有擋下的原因；可以進是 null（門的開關另外算）。 */
export function enterBlock(k: Kernel, state: GameState, zone: Zone): string | null {
  if (readEvergleam(state).run) return '你已經在永晝園裡了。'
  if (state.battle) return BUSY
  const g = gridHere(k, state)
  if (!g || !inColony(k, state, g.at.map) || doorZoneOf(g.sheet.markerAt(g.at.x, g.at.y)) !== zone) return '要站在群落的園門上才走得進去。'
  const door = doorOpen(k, state, zone)
  if (!door.open) return door.block
  if (!evRules(k).doors[zone]) return NO_ROAD
  if (!k.activity.get(ACT_NETRUN)) return '網內的行程還沒有裝，走不進去。'
  return null
}

/** 站在園門那一格列的項目：門開著才列「走進去」（門關著的灰色「推門」是 colony 的）。沒有進園的路（rule.doors 沒有這個園區）列灰掉的。 */
export function doorUses(k: Kernel, state: GameState, ctx: Pick<GridCtx, 'at'>, marker: MarkerDef): GridUse[] {
  const zone = doorZoneOf(marker)
  if (!zone || !inColony(k, state, ctx.at.map)) return []
  const door = doorOpen(k, state, zone)
  if (!door.open) return []
  return [{ id: `${USES.enter}:${zone}`, name: '走進去', block: enterBlock(k, state, zone) }]
}

