// L6 功能 colony：給畫面的（dev/work/M6-colony.md 第 5 項）。群落的名字與軸、入口、每一扇園門開不開與原因、居民的門在哪、往固定子網的路、回海流。

import type { GameState, Kernel } from '../../core'
import { markFlag } from './common'
import type { Axis, Zone } from './model'
import { AXIS_NAME, MARK_REST, MARK_STALL, NO_ROAD, ZONE_NAME, colonyById, readVisit } from './model'
import { doorStatus, doorZoneOf, hasEvergleam, mapOfColony, markersOf, rogueDoorOf } from './doors'
import { diveBlock, restBlock, spotsOf, stallBlock, unplugBlock } from './ferry'
import { leaveBlock, routesOf } from './visit'
import type { RouteRow } from './visit'

export interface DoorView {
  /** 標記的 id */
  cell: string
  zone: Zone
  zoneName: string
  sheet: string
  at: [number, number]
  /** 條件成立、這扇門開得了 */
  open: boolean
  /** 門前的那一句：門關著的原因；開著而沒有永晝園時是「這扇門後面還沒有路。」；開著而且有永晝園是 null（那一格由永晝園列「走進去」） */
  note: string | null
}

export interface ResidentView {
  cell: string
  /** 流竄 AI 的 id */
  rogue: string
  /** 牠的名字（rogue_ai 的 name；查不到用 id） */
  name: string
  sheet: string
  at: [number, number]
}

/** 渡口的畫面資料（四軸的群落是 null）。 */
export interface FerryView {
  /** 這一次抽到的流竄 AI，照 rogue_spot 的順序；沒有人的格子（名單比格子少）不列 */
  ais: Array<{ rogue: string; name: string; sheet: string; at: [number, number] }>
  /** 長休格（標記 colony_rest）：位置、睡過了沒有、現在睡不睡得了與原因 */
  rest: { sheet: string; at: [number, number]; slept: boolean; block: string | null } | null
  /** 攤子（標記 colony_stall）：沒有畫是 null；block 是灰掉的原因（沒有事件回應） */
  stall: { sheet: string; at: [number, number]; block: string | null } | null
  /** 入口的潛入深海與拔線現在行不行與原因 */
  dive: { block: string | null }
  unplug: { block: string | null }
}

export interface ColonyView {
  /** net_site 的 id */
  site: string
  name: string
  /** 四軸的群落寫軸；渡口是 null */
  axis: Axis | null
  /** 軸的中文名；渡口是空字串 */
  axisName: string
  /** 無燈海（colony.deep；0ct）才有 */
  deep?: true
  /** 渡口（牆邊的群落）才有這兩個欄位 */
  wall?: true
  ferry?: FerryView
  /** 入口（群落地圖第一張圖的 E）；沒有是 null */
  entrance: { cell: string; sheet: string; at: [number, number] } | null
  doors: DoorView[]
  residents: ResidentView[]
  /** 往固定子網的路（入口那一格列） */
  routes: RouteRow[]
  /** 人現在在網內的一趟裡（走完會放回入口）；是的話 leave 的原因是「現在不在群落裡」 */
  out: boolean
  /** 回海流現在行不行：不行的原因；行是 null */
  leave: { block: string | null }
}

/** 現在在群落裡的畫面資料；不在群落裡是 null。 */
export function colonyView(k: Kernel, state: GameState): ColonyView | null {
  const visit = readVisit(state)
  if (!visit) return null
  const site = colonyById(k, visit.site)
  if (!site) return null
  const map = mapOfColony(k, site)
  const markers = map ? markersOf(map) : []
  const first = map?.sheets[0]?.id
  const entry = markers.find((m) => m.marker.mark === 'E' && m.sheet === first)
  const road = hasEvergleam(k)
  const rogueName = (id: string): string => (k.content.hasKind('rogue_ai') ? ((k.content.get('rogue_ai', id)?.name as string | undefined) ?? id) : id)
  return {
    site: site.id, name: site.colony.name, axis: site.colony.axis ?? null, axisName: site.colony.axis ? AXIS_NAME[site.colony.axis] : '',
    ...(visit.wall ? { wall: true as const, ferry: ferryViewOf(k, state, site, markers, visit) } : {}),
    ...(site.colony.deep ? { deep: true as const } : {}),
    entrance: entry ? { cell: entry.marker.id, sheet: entry.sheet, at: [entry.marker.at[0], entry.marker.at[1]] } : null,
    doors: markers.flatMap((m): DoorView[] => {
      const zone = doorZoneOf(m.marker)
      if (!zone) return []
      const s = doorStatus(k, state, zone)
      return [{ cell: m.marker.id, zone, zoneName: ZONE_NAME[zone], sheet: m.sheet, at: [m.marker.at[0], m.marker.at[1]], open: s.open, note: s.block ?? (road ? null : NO_ROAD) }]
    }),
    residents: markers.flatMap((m): ResidentView[] => {
      const rogue = rogueDoorOf(m.marker)
      return rogue ? [{ cell: m.marker.id, rogue, name: rogueName(rogue), sheet: m.sheet, at: [m.marker.at[0], m.marker.at[1]] }] : []
    }),
    routes: routesOf(k, state, site),
    out: visit.out !== undefined,
    leave: { block: leaveBlock(k, state) },
  }
}

function ferryViewOf(k: Kernel, state: GameState, site: NonNullable<ReturnType<typeof colonyById>>, markers: ReturnType<typeof markersOf>, visit: NonNullable<ReturnType<typeof readVisit>>): FerryView {
  const rogueName = (id: string): string => (k.content.hasKind('rogue_ai') ? ((k.content.get('rogue_ai', id)?.name as string | undefined) ?? id) : id)
  const spots = spotsOf(k, site)
  const ais = spots.flatMap((s, i) => {
    const rogue = visit.ais?.[i]
    return rogue ? [{ rogue, name: rogueName(rogue), sheet: s.sheet, at: [s.marker.at[0], s.marker.at[1]] as [number, number] }] : []
  })
  const at = (key: string) => markers.find((m) => markFlag(m.marker, key))
  const rest = at(MARK_REST)
  const stall = at(MARK_STALL)
  return {
    ais,
    rest: rest ? { sheet: rest.sheet, at: [rest.marker.at[0], rest.marker.at[1]], slept: visit.slept === true, block: restBlock(state) } : null,
    stall: stall ? { sheet: stall.sheet, at: [stall.marker.at[0], stall.marker.at[1]], block: stallBlock(k, state, site.id) } : null,
    dive: { block: diveBlock(k, state) },
    unplug: { block: unplugBlock(state) },
  }
}
