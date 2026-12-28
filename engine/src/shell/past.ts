// L7 外殼：寫一份過去的報告（重寫、續寫）時讀的狀態（v0.1.8 F3；dev/adr/0149）。
//
// 重寫時手上只有現在的狀態，人可能已經離開內海、換了街區、過了好幾天。這裡照那一份報告把看得出來的改回去：
//   日誌  只到那一份之前；共同記憶只到它開始的時候
//   時間  那一份開始的時候；走進新地方的那一份是到了的時候（和第一次寫一樣讀到了之後的狀態；arrival.ts）
//   地點  那一份的位置；網內的地點照報告記的（narration.net），釘在這一份狀態上（ai/net.ts 的 pinNet）
//   隊伍  之後才入隊的人拿掉
//   換過地方了：格子與進行中的委託不是那時的，拿掉
// 其餘（身體、穿著、關係、名字）照現在的狀態。真正的狀態不動。

import type { ActorId, GameState, Report, ReportLocation } from '../core/types'
import type { Kernel } from '../core/kernel'
import { clone } from '../core/util/clone'
import { toMinutes } from '../core/util/time'
import { EXT as RUN_EXT } from '../features/commission'
import { memoriesUntil } from '../features/npcs'
import { destination, entersNewPlace } from './arrival'
import type { NetEdge, NetFrame, NetPlace } from './ai/net'
import { netFrameOf, pinNet } from './ai/net'

/** 舊存檔的報告只看得出在網內、不知道是哪裡時的地點。 */
export const PAST_NET_PLACE: Readonly<NetPlace> = { rank: 10, name: '內海', what: '網路空間：意識在網內，身體留在現實' }
/** 那一份結束之後過了多久，身邊的人就不當成同一批（分；暫定）。 */
const CROWD_MINUTES = 60

interface PastInfo {
  /** 住處那幾行（在家裡、還沒進門）照得準：地方沒有換過，或那一份就是在自己的住處睡覺 */
  home: boolean
  /** 格子上的人還是那時的：地方沒有換過，而且沒過多久 */
  crowd: boolean
}
const infos = new WeakMap<GameState, PastInfo>()
/** 這一份狀態是不是重寫用的；不是就是 undefined。 */
export const pastInfoOf = (state: GameState): PastInfo | undefined => infos.get(state)

type PastNet = Pick<NetFrame, 'places' | 'edge' | 'bare'>

const samePlace = (a: Partial<ReportLocation>, b: Partial<ReportLocation>): boolean =>
  a.district === b.district && a.block === b.block && a.facility === b.facility && a.subnet?.id === b.subnet?.id

/**
 * 一份報告寫的網內地點與跨界：照報告記的（narration.net）。沒記的（舊存檔）看報告本身——拍子標了 net、位置有子網、或那一區整區在網內——
 * 看得出是網內時，人還在同一處的網內就照現在的，否則是通用的「內海」。都看不出來就是在現實。
 */
export function pastNetOf(k: Kernel, state: GameState, report: Report): PastNet {
  const rec = report.narration?.net
  if (rec) return { places: rec.where.map((p, rank) => ({ rank, ...clone(p) })), ...(rec.edge ? { edge: rec.edge } : {}) }
  const inNet = (l: Partial<ReportLocation>): boolean => l.subnet !== undefined
    || (typeof l.district === 'string' && k.content.hasKind('district') && k.content.get<{ id: string; net?: unknown }>('district', l.district)?.net === true)
  const beats = report.timeline.map((b) => b.layer === 'net')
  const to = destination(report) ?? report.location
  const start = beats[0] === true || inNet(report.location)
  const end = beats.at(-1) === true || inNet(to)
  if (!start && !end && !beats.includes(true)) return { places: [] }
  const edge: NetEdge | undefined = !start ? 'enter' : end || report.launch?.length ? undefined : 'leave'
  const now = samePlace(state.location, to) ? netFrameOf(k, state).places : []
  return { places: now.length > 0 ? now : [{ ...PAST_NET_PLACE }], ...(edge ? { edge } : {}), ...(now.length > 0 ? {} : { bare: true as const }) }
}

/** 之後才入隊的人（這一份與排在它後面的報告有入隊的變更，而這一份的隊伍裡沒有他）。 */
function joinedLater(state: GameState, report: Report, at: number): Set<ActorId> {
  const out = new Set<ActorId>()
  for (const r of state.reports.slice(at)) for (const c of r.changes) if (c.op === 'roster.join' && typeof c.who === 'string') out.add(c.who)
  for (const p of report.party) out.delete(p.id)
  return out
}

/** 寫這一份報告時讀的狀態（見檔頭）。report 要在日誌裡。 */
export function pastState(k: Kernel, state: GameState, report: Report): GameState {
  const at = state.reports.findIndex((r) => r.id === report.id)
  const arrived = entersNewPlace({ location: report.location }, report)
  const { label: _label, ...location } = clone(arrived ? destination(report)! : report.location)
  const net = pastNetOf(k, state, report)
  // 組請求時人在不在網內：跨界的那一份讀的是開始時的狀態，走進新地方才是到了之後的
  const inside = net.places.length > 0 && (net.edge === undefined || (net.edge === 'enter') === arrived)
  const now = netFrameOf(k, state).places
  const same = samePlace(state.location, location) && (inside ? net.places.map((p) => p.name).join('\n') === now.map((p) => p.name).join('\n') : now.length === 0)
  const later = joinedLater(state, report, at < 0 ? state.reports.length : at)
  const ext = { ...memoriesUntil(state.ext, report.time.start, at < 0 ? [] : state.reports.slice(at)) }
  if (!same) delete ext[RUN_EXT]
  const past: GameState = {
    ...state,
    reports: at < 0 ? state.reports : state.reports.slice(0, at),
    time: { ...(arrived ? report.time.end : report.time.start) },
    location: location as GameState['location'],
    party: later.size > 0 ? state.party.filter((id) => !later.has(id)) : state.party,
    maps: same ? state.maps : { ...state.maps, at: null },
    ext,
  }
  infos.set(past, {
    home: same || (report.action === 'rest.sleep' && report.outcome.result === 'home'),
    crowd: same && toMinutes(state.time) - toMinutes(report.time.end) <= CROWD_MINUTES,
  })
  return pinNet(past, inside ? { places: net.places, ...(net.bare ? { bare: true } : {}) } : { places: [] })
}
