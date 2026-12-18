// L6 功能：公共交通（DISTRICTS 1.2.1 節；EVENTS 3.1 節；UI 3.13、3.14 節；LIFE 2.1 節；dev/adr/0016 第一、六節；dev/work/M2-transit.md）。
//
// 在車站上車、等車、一站一站坐、選一站下車；浮空計程車點到點。車資、時間、進站的掃橋、每一站與計程車的事件觸發點。
// 車廂裡的人與車上能做的每一件事不在這裡（別的功能照活動的放行接上來：k.activity.allow('ride', 前綴)）；自己的車不在這裡。
//
// 接上核心的地方：
//   內容  transit_line（格式見 model.ts；載入之後 ready 查每一站的街區與勢力找得到）、transit_rule（id: default，蓋掉計程車的預設與尖峰、深夜的時段）
//   變更  transit.trip（記這一趟，或結束）、transit.visit（記一站去過）
//   活動  ride（order 80；放行 commit:transit.、commit:event.、event.start、chain:free_action、commit:npc.、grid.、commit:grid.）；做別的事都被擋下，在車廂的格子圖上可以走
//   格子  usesOf：站在車站的標記上列「搭車」（現在每條線都不開時灰掉並寫原因）；車廂（kind ride）上不列
//   車廂  上車開這一趟的 ride 地圖實例（owner transit:<這一趟>；線寫了 map 用它，沒寫用內建的 DEFAULT_RIDE_MAP），站在月台；車來了換到車廂；下車與中斷時關掉（rideMap.ts、trip.ts）
//   乘客  宣告掛點 transit.passengers（riders.ts；誰回答由別的功能決定）、k.grid.peopleOn 回答 ride 地圖（人數照 transit_rule.passengers 的時段）
//   掛點  save.loaded（這一趟的線已經查不到就結束這一趟；B124）
//   掛點  activity.end（掃橋做完：過了才上車、車資這時才扣；沒過就沒有上車；車上的事件結果要開戰鬥或場景：這一趟先結束，人在下一站，interruptRide）
//         report.after（人已經不在這一趟的車廂上：事件的 move 把人帶走之類；這一趟結束、關掉車廂，報告 transit.left，leftRide）
// 報告：transit.board、transit.wait、transit.stop、transit.alight、transit.left（被帶離車廂）、transit.taxi（出發與抵達各一份）、transit.dest（途中換目的地）。
// 觸發點：transit_wait、transit_stop（where: line、kind、stop、block、district、period 是 peak／night／day）、transit_taxi（where.phase 是 depart 或 arrive）。
// 狀態 state.ext.transit：{ visited, trips, trip }。位置本身用核心的 location（block 與 facility 是站的街區與標記）。
// 途中改目的地與車上能做的事（aboard.ts；M7-engine-followups 第二輪第 3 項）：setDest／destBlock（報告 transit.dest，只改這一趟的 dest）、rideUses（一列一件，含主動行動與
//   別的功能回答掛點 transit.ride_uses 的；這個功能宣告，誰回答由別的功能決定）。
// 對外：DEFAULT_RIDE_MAP、passengersOf、board、wait、advance、alight、taxi、setDest（回傳報告草稿）、taxiArrival（只做抵達那一份）、boardBlock／waitBlock／advanceBlock／alightBlock／taxiBlock／destBlock（只問不做）、
//   rideUses、transitView。

import type { Change, Feature, GameState, GridUse, Kernel } from '../../core'
import { ContentError, isRecord, isRideMapKind, isSafeInt } from '../../core'
import type { SpecialMapEntry } from '../../core'
import { installRiders } from './riders'
import { BOARD_REF, SCAN_KIND, boardChanges, interruptRide, leftRide, planBoard, strandedTripRepair } from './trip'
import type { BoardInput } from './trip'
import { rideWhere } from './view'
import type { LineEntry, Trip } from './model'
import {
  EXT, LINE_KIND, OWNER, PAY_KINDS, RIDE_ACTIVITY, RULE_KIND, lineClosed, lineEntry, linesOf, lineProblems, ruleProblems, stationAt, transitOf, tripProblems,
} from './model'

export { SCAN_KIND, BOARD_REF, advance, advanceBlock, alight, alightBlock, board, boardBlock, interruptRide, leftRide, planBoard, strandedTripRepair, taxi, taxiArrival, taxiBlock, taxiQuote, wait, waitBlock } from './trip'
export type { BoardInput, BoardPlan, TaxiQuote } from './trip'
export { DEFAULT_RIDE_MAP, DEFAULT_RIDE_MAP_ID } from './rideMap'
export { passengersOf } from './riders'
export type { Passenger } from './riders'
export { rideView, rideWhere, transitView } from './view'
export { WALK_MINUTES_PER_BLOCK, networkView, routeBetween } from './network'
export type { NetLine, NetStop, NetWalk, NetworkView, RouteAnswer, RouteLeg, RoutePlan } from './network'
export { DEST_ACTION, RIDE_ACTION_KINDS, destBlock, rideUses, setDest } from './aboard'
export type { RideUse, RideUseAnswer } from './aboard'
export type { DirectionView, RideStopView, RideView, StationLineView, TaxiDestinationView, TransitView } from './view'
export {
  DEFAULT_TRANSIT_RULES, KIND_NAME, LINE_KINDS, PAY_KINDS, PAY_NAME, RIDE_ACTIVITY, fareFor, lineClosed, nextIndex, periodAt, stationHere, stationKey, stationsOf, stopsBetween, taxiFare, terminalOf, transitOf, transitRules,
} from './model'
export type { LineEntry, LineKind, PayKind, Period, Station, StopDef, TransitRules, TransitState, Trip } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 線寫了 map 時的載入檢查：special_map 有這一筆、kind 是 ride、有 platform 與 car 兩張圖。 */
function rideMapProblems(k: Kernel, line: LineEntry): string[] {
  const at = `transit_line/${line.id}`
  if (!k.content.hasKind('special_map')) return [`${at}：map 是 ${String(line.map)}，可是沒有 special_map 這個內容種類`]
  const map = k.content.get<SpecialMapEntry>('special_map', String(line.map))
  if (!map) return [`${at}：map ${String(line.map)} 找不到這張地圖（special_map）`]
  if (!isRideMapKind(map.kind)) return [`${at}：map ${String(line.map)} 的 kind 是 ${String(map.kind)}，車廂的地圖要是 ride`]
  const ids = map.sheets.map((x) => x.id)
  return ['platform', 'car'].filter((id) => !ids.includes(id)).map((id) => `${at}：map ${String(line.map)} 沒有 ${id} 這一張圖（車廂的地圖要有 platform 與 car）`)
}

function rideLabel(k: Kernel, state: GameState): { id: string; label: string } | null {
  const trip = transitOf(state).trip
  if (!trip) return null
  const line = lineEntry(k, trip.line)
  const name = line?.name ?? trip.line
  return { id: trip.id, label: trip.phase === 'platform' ? `在${line?.stops[trip.at]?.name ?? ''}站的月台等${name}` : `搭乘${name}中` }
}

export const transitFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    // 搭車的報告走任務鏈 move（M7-chains-a）。只有走 commitNarrated 的草稿會查這張表；搭車改目的地、車上能做的事（aboard.ts）用 commit，不受影響
    k.chainRoutes.route({ action: 'transit.*', chain: 'move', owner: OWNER })

    k.content.defineKind<LineEntry>({
      kind: LINE_KIND, owner: OWNER, validate: lineProblems,
      refs: (e) => [...e.stops.map((s): [string, string] => ['block', s.block]), ...(e.faction !== undefined ? [['faction', e.faction] as [string, string]] : [])],
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    // ---- 變更 ----
    k.changes.register<Change & { trip: Trip | null }>({
      op: 'transit.trip', owner: OWNER,
      validate: (_state, c) => (c.trip === null ? [] : tripProblems(c.trip)),
      apply(state, c) {
        const w = transitOf(state)
        w.trip = c.trip === null ? null : structuredClone(c.trip)
        if (c.trip && c.trip.n > w.trips) w.trips = c.trip.n
        state.ext[EXT] = w
      },
      describe: (c) => (c.trip === null ? '這一趟結束' : null),
    })
    k.changes.register<Change & { station: string }>({
      op: 'transit.visit', owner: OWNER,
      validate: (_state, c) => (isText(c.station) ? [] : ['station 要是站的 key']),
      apply(state, c) {
        const w = transitOf(state)
        if (!w.visited.includes(c.station)) w.visited.push(c.station)
        state.ext[EXT] = w
      },
    })

    // ---- 活動：車上 ----
    k.activity.define({
      kind: RIDE_ACTIVITY, owner: OWNER, order: 80,
      active: (state) => rideLabel(k, state),
      allow: ['commit:transit.', 'commit:event.', 'event.start', 'chain:free_action', 'commit:npc.', 'grid.', 'commit:grid.'],
      reason: (state) => `你${transitOf(state).trip?.phase === 'platform' ? '在月台上' : '在車上'}，要先下車才能做這件事。`,
    })

    // ---- 讀檔修復：這一趟的線已經查不到（換了包、拿掉了線）就結束這一趟，不然活動 ride 擋著、又下不了車（B124） ----
    k.hooks.on('save.loaded', OWNER, ({ state }) => strandedTripRepair(k, state))

    // ---- 站在車站的標記上：列「搭車」 ----
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      if (isRideMapKind(ctx.map.kind)) return []
      const st = stationAt(k, ctx.state.location.block, marker.id)
      if (!st || transitOf(ctx.state).trip) return []
      const lines = st.lines.flatMap((l) => lineEntry(k, l.line) ?? [])
      if (lines.length === 0) return []
      const reasons = lines.map((l) => lineClosed(k, ctx.state, l))
      return [{ id: 'transit.board', name: '搭車', block: reasons.every((r) => r !== null) ? reasons[0]! : null }]
    })

    // ---- 報告的地名（掛點 report.where；0je）：在車上時 location 還是上車的街區，日誌與狀態列寫現在停的站（坐一站的那份報告寫到站之後的那一站） ----
    k.hooks.on('report.where', OWNER, ({ state, draft }) => {
      const idx = draft?.action === 'transit.stop' ? draft.timeline[0]?.data?.index : undefined
      const label = rideWhere(k, state, typeof idx === 'number' ? idx : undefined)
      return label ? { rank: 5, label } : undefined
    })

    // ---- 車廂的乘客：回答 k.grid.peopleOn ----
    installRiders(k)

    // ---- 掃橋做完：過了才上車 ----
    k.hooks.on('activity.end', OWNER, (p) => {
      // 車上的事件結果要開戰鬥、成人場景這類車不放行的活動：這一趟先結束，人在下一站（dev/adr/0017 補記；EVENTS 4.10 追兵上車、癡漢）
      if (p.kind === 'event') {
        const launch = Array.isArray(p.result.launch) ? (p.result.launch as unknown[]) : []
        if (!launch.some((x) => typeof x === 'string' && !k.activity.permits(p.state, RIDE_ACTIVITY, `${x}.start`))) return
        const out = interruptRide(k, p.state)
        return out ? { changes: out.changes, lines: out.lines } : undefined
      }
      if (p.kind !== SCAN_KIND || p.origin.by !== OWNER || p.origin.ref !== BOARD_REF) return
      if (p.result.passed !== true) return { lines: ['你沒有上車，車資沒有扣'] }
      const ext = isRecord(p.origin.ext) ? p.origin.ext : {}
      const input: BoardInput = {
        line: String(ext.line ?? ''), pay: (PAY_KINDS as readonly unknown[]).includes(ext.pay) ? (ext.pay as BoardInput['pay']) : 'cred',
        ...(ext.dir === 1 || ext.dir === -1 ? { dir: ext.dir } : {}), ...(typeof ext.dest === 'string' ? { dest: ext.dest } : {}),
      }
      const plan = planBoard(k, p.state, input)
      if (typeof plan === 'string') return { lines: [`你沒有上車：${plan.replace(/。$/, '')}`] }
      const how = plan.pay === 'cred' ? '刷了帳戶' : '用現金買了單程票'
      return { changes: boardChanges(k, p.state, plan).changes, lines: [`你在${plan.stop.name}站${how}，進了月台`] }
    })

    // ---- 人被帶離車廂（事件結果的 move 這類不經過 interruptRide 的）：這一趟車到此為止，關掉車廂的實例（leftRide；dev/adr/0023 補記・格甲二） ----
    k.hooks.on('report.after', OWNER, ({ state }) => {
      const d = leftRide(k, state)
      return d ? [d] : undefined
    })
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    for (const line of linesOf(k)) {
      if (!isSafeInt(line.minutes_per_stop)) continue
      // 同一條線上同一塊街區同一個標記不能出現兩次（那是同一個站）
      const seen = new Set<string>()
      for (const s of line.stops) {
        const key = `${s.block}:${s.at}`
        if (seen.has(key)) problems.push(`transit_line/${line.id}：站 ${s.id} 和前面的站在同一個地方（${key}）`)
        seen.add(key)
        // 車站是街區圖上的車站設施：街區（world 的內容）有列設施的話，這個標記要在裡面
        const facilities = k.content.get<{ id: string; facilities?: unknown }>('block', s.block)?.facilities
        if (isRecord(facilities) && !(s.at in facilities)) problems.push(`transit_line/${line.id}：站 ${s.id} 在 ${s.block} 的 ${s.at}，但那一塊街區沒有這個設施（車站要是街區的設施）`)
      }
      // 線自己的車廂：那張地圖存在、kind 是 ride、有 platform 與 car 兩張圖（沒寫 map 用內建的）
      if (line.map !== undefined) problems.push(...rideMapProblems(k, line))
    }
    if (problems.length > 0) throw new ContentError(problems)
  },
}
