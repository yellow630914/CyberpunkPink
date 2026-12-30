// L6 功能 leads 的視圖（純函式，只讀）：牆報、備忘錄的線索頁、地圖的標記、走到某一格會碰到哪一條。
// 規格：dev/work/0cs-2-leads.md「介面（0cs 第 0 波定）」第 2 點。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { toMinutes, weekNumberOf } from '../../core'
import { expiryOf, followOf } from './know'
import type { LeadEntry } from './model'
import { districtOf, isText, leadOf, readLeads, retiredAt } from './model'
import type { PoolPlace } from './pool'
import { nowWeek, placeOf, poolLeads, poolOf, sourceOf } from './pool'

const MINUTES_PER_DAY = 1440

export interface BoardRow {
  id: string
  hint: string
}

/** 牆報：這一區這一批 source 是 board、還沒得知的線索（公開的；讀了才算得知）。 */
export function leadBoard(k: Kernel, state: GameState, where: { district: string }): BoardRow[] {
  const s = readLeads(state)
  const week = nowWeek(k, state)
  return poolLeads(k, state, where.district, week)
    .filter(({ lead }) => !s.known[lead.id] && sourceOf(k, state.rng.seed, lead, week) === 'board')
    .map(({ lead }) => ({ id: lead.id, hint: lead.hint }))
}

export interface LeadRow {
  id: string
  hint: string
  district: string | null
  /** 離過期還有幾天（進位）；不過期的、指的委託已經接下的、已經做完或過期的是 null */
  days_left: number | null
  series: string | null
  /** 從哪個管道得知的（board、fixer、ask……）；沒有記錄是 null */
  from: string | null
}

export interface LeadLog {
  known: LeadRow[]
  done: LeadRow[]
  gone: LeadRow[]
}

/** 備忘錄的線索頁：已知（還沒做）、做完、過期，各照得知（做完、過期）的時間，早的在前。 */
export function leadLog(k: Kernel, state: GameState): LeadLog {
  const s = readLeads(state)
  const now = toMinutes(state.time)
  const row = (lead: LeadEntry, daysLeft: number | null, from: string | null): LeadRow => ({
    id: lead.id, hint: lead.hint, district: districtOf(lead) ?? null, days_left: daysLeft, series: isText(lead.series) ? lead.series : null, from,
  })
  const rows = (entries: Array<[string, number]>, make: (lead: LeadEntry, id: string) => LeadRow): LeadRow[] => entries
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .flatMap(([id]) => {
      const lead = leadOf(k, id)
      return lead ? [make(lead, id)] : []
    })
  return {
    known: rows(Object.entries(s.known).filter(([id]) => s.done[id] === undefined).map(([id, v]): [string, number] => [id, v.at]), (lead, id) => {
      const exp = followOf(k, state, id) === undefined ? expiryOf(k, id, s.known[id]!.at) : null
      return row(lead, exp === null ? null : Math.max(0, Math.ceil((exp - now) / MINUTES_PER_DAY)), s.known[id]!.from)
    }),
    done: rows(Object.entries(s.done), (lead, id) => row(lead, null, s.known[id]?.from ?? null)),
    gone: rows(Object.entries(s.gone), (lead) => row(lead, null, null)),
  }
}

// ---- 地圖 ----

/** 沒進池的線索（系列的、指定的）固定放哪裡：種子與線索決定，不看週。 */
export function fixedPlace(k: Kernel, state: GameState, lead: LeadEntry): PoolPlace | null {
  return placeOf(k, state.rng.seed, lead, 0)
}

const walkable = (lead: LeadEntry): boolean => lead.kind === 'event' || lead.kind === 'stash'

/**
 * 這一塊街區上走到會碰到的線索：這一批池裡還沒得知的（得知與否都算）、加上已知而且沒做完的（隨機的照得知那一週的池，固定的照 fixedPlace）。
 * markers 用它的已知子集，走進格子（onEnter）用整份。
 */
export function leadsOnBlock(k: Kernel, state: GameState, blockId: string): Array<{ lead: LeadEntry; cell: [number, number]; known: boolean }> {
  const block = k.content.hasKind('block') ? k.content.get<ContentEntry & { district?: string }>('block', blockId) : undefined
  if (!block) return []
  const s = readLeads(state)
  const out: Array<{ lead: LeadEntry; cell: [number, number]; known: boolean }> = []
  if (isText(block.district)) {
    for (const { lead, place } of poolLeads(k, state, block.district)) {
      if (walkable(lead) && !s.known[lead.id] && place && place.block === blockId) out.push({ lead, cell: place.cell, known: false })
    }
  }
  for (const [id, row] of Object.entries(s.known)) {
    const lead = leadOf(k, id)
    if (!lead || !walkable(lead) || retiredAt(s, id) !== null) continue
    let place: PoolPlace | null
    if (lead.random === true) {
      const district = districtOf(lead)
      const week = weekNumberOf(row.at, k.timeRules)
      place = district ? (poolOf(k, state, district, week).find((c) => c.lead === id)?.place ?? null) : null
    } else place = fixedPlace(k, state, lead)
    if (place && place.block === blockId) out.push({ lead, cell: place.cell, known: true })
  }
  return out
}

export interface LeadMarker {
  lead: string
  cell: [number, number]
  hint: string
}

/** 地圖標記：這一塊街區上已知、還沒做、沒過期的線索那一格。 */
export function leadMarkers(k: Kernel, state: GameState, block: string): LeadMarker[] {
  return leadsOnBlock(k, state, block).filter((x) => x.known).map((x) => ({ lead: x.lead.id, cell: x.cell, hint: x.lead.hint }))
}
