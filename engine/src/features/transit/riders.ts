// L6 功能 transit：車上的乘客（dev/adr/0023 P11；dev/work/M6-people.md 丑 4；DISTRICTS 1.2.1）。
// 乘客不是 transit 的資料：transit 宣告掛點 transit.passengers（問「這一站、這個時段、這幾區，車上有誰」），誰回答由別的功能決定（npcs 回答出沒在這幾區街上的人）；
// 沒有人回答就沒有乘客；回答的比上限多時，transit 用雜湊挑 count 位（同一站同一批、換站換一批）。人數的上限照時段（transit_rule.passengers 的 peak／day／night）。
// 站哪一格由 transit 用 pickCell 在車廂的 standCells 裡挑（['transit/cell', 這一趟, 這一站, 乘客 id]）：同一站同一批、同一格；每坐一站換一批；月台與車廂用同一批。
// 位置是推導的，不存檔（P1）。

import type { GameState, Kernel, Presence } from '../../core'
import { hash32, isRecord, isRideMapKind, pickCell, standCells } from '../../core'
import { OWNER, blockInfo, lineEntry, periodAt, transitOf, transitRules } from './model'
import { rideOwner } from './trip'

// ---- 掛點：乘客名單（兩邊不互相 import：型別用 declare module 補在核心的掛點表上） ----

declare module '../../core' {
  interface HookMap {
    /**
     * 問：這一站車上有哪些乘客。line 是線的 id、trip 是這一趟的 id、stop 是現在在這條線的第幾格（trip.at）、districts 是這一站、起站與目的站所在的區（去重）、
     * count 是這個時段的人數上限。回傳 [{ id, name }]（id 是角色的 id）；沒有人回答就沒有乘客。回答要自己守規矩：同一站同一批、不超過 count。
     */
    'transit.passengers': [{ state: GameState; line: string; trip: string; stop: number; districts: string[]; count: number }, Array<{ id: string; name: string }> | void]
  }
}

export interface Passenger {
  id: string
  name: string
}

/** 這一趟現在的乘客（合併每個回答者、同一個 id 只留第一個、最多 count 位）。沒有在車上、人數是 0、沒有人回答是空的。 */
export function passengersOf(k: Pick<Kernel, 'content' | 'hooks' | 'timeRules'>, state: GameState): Passenger[] {
  const trip = transitOf(state).trip
  if (!trip) return []
  const line = lineEntry(k, trip.line)
  if (!line) return []
  const count = transitRules(k).passengers[periodAt(k, state.time)]
  if (count <= 0) return []
  const districts: string[] = []
  const add = (block: string | undefined): void => {
    const d = blockInfo(k, block)?.district
    if (d && !districts.includes(d)) districts.push(d)
  }
  add(line.stops[trip.at]?.block)
  add(line.stops.find((s) => s.id === trip.from)?.block)
  add(trip.dest !== null ? line.stops.find((s) => s.id === trip.dest)?.block : undefined)
  const all: Passenger[] = []
  const seen = new Set<string>()
  for (const { result } of k.hooks.run('transit.passengers', { state, line: line.id, trip: trip.id, stop: trip.at, districts, count })) {
    const list = result as unknown
    if (!Array.isArray(list)) continue
    for (const p of list) {
      if (!isRecord(p) || typeof p.id !== 'string' || !p.id.trim() || seen.has(p.id)) continue
      seen.add(p.id)
      all.push({ id: p.id, name: typeof p.name === 'string' && p.name.trim() ? p.name : p.id })
    }
  }
  if (all.length <= count) return all
  // 回答者給的比人數上限多：用「存檔種子＋這一趟＋這一站＋那個人」取雜湊最小的前 count 位（同一站同一批，下一站換一批；暫定）
  const rank = (id: string): number => hash32(state.rng.seed, 'transit/pick', trip.id, trip.at, id)
  return all.map((p) => ({ p, h: rank(p.id) })).sort((a, b) => a.h - b.h || (a.p.id < b.p.id ? -1 : 1)).slice(0, count).map((x) => x.p)
}

/** 註冊 k.grid.peopleOn：只回答這一趟自己開的車廂與月台（月台與車廂同一批）。 */
export function installRiders(k: Kernel): void {
  k.grid.peopleOn(OWNER, (ctx): Presence[] => {
    if (!isRideMapKind(ctx.map.kind)) return []
    const trip = transitOf(ctx.state).trip
    if (!trip || ctx.instance.owner !== rideOwner(trip)) return []
    const cells = standCells(ctx.sheet)
    return passengersOf(ctx.k as Kernel, ctx.state).flatMap((p): Presence[] => {
      const at = pickCell(ctx.state.rng.seed, ['transit/cell', trip.id, trip.at, p.id], cells)
      return at ? [{ id: p.id, name: p.name, at, role: 'passenger' }] : []
    })
  })
}
