// L6 功能 transit 的對外查詢：整個路網與查路線（0dt；dev/work/0dt-0du-maps.md；UI 3.13 節）。唯讀。
//
// networkView：每一條線（種類、每站分鐘、車資、收款、掃描、深夜停駛、環線、現在開不開）與它的每一站（區、街區、去過沒有、累計分鐘、可以轉乘的線、步行就到的站）。
// routeBetween：從 A 站到 B 站怎麼走（搭哪幾條線、幾站、幾分鐘、車資、在哪裡換車、哪一段要走路）。
// 步行：同一塊街區裡不同的站、或隔壁一塊街區（出口直接相連）的站，算「走過去」，一個街區算 WALK_MINUTES_PER_BLOCK 分鐘（估計值，不是實際走的格數）。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { compareText } from '../../core'
import type { LineEntry, LineKind, PayKind } from './model'
import { KIND_NAME, blockInfo, districtInfo, fareFor, lineClosed, linesOf, stationsOf, stopKey, stopsBetween, transitOf } from './model'

/** 走過一個街區的估計分鐘數（只用在路線建議與路網上的步行線；實際走的時間由街區裡的格子算） */
export const WALK_MINUTES_PER_BLOCK = 8

export interface NetStop {
  /** 站的 key（街區:標記）；同一個站的不同線 key 相同 */
  key: string
  id: string
  name: string
  block: string
  blockName: string
  district: string | null
  districtName: string | null
  visited: boolean
  /** 從這條線的第一站坐到這一站要幾分鐘（不含等車） */
  minutes: number
  /** 在這一站可以轉乘的別條線 */
  transfers: Array<{ line: string; name: string; kind: LineKind }>
}

export interface NetLine {
  id: string
  name: string
  kind: LineKind
  kindName: string
  open: boolean
  reason: string | null
  minutes_per_stop: number
  wait: [number, number]
  fare: { base: number; per_stop: number }
  pay: PayKind[]
  scan: number
  /** 深夜停駛 */
  nightStop: boolean
  loop: boolean
  stops: NetStop[]
}

/** 步行就到的兩個站（不同 key）：同一塊街區，或隔壁一塊街區 */
export interface NetWalk { a: string; b: string; blocks: number; minutes: number }

export interface NetworkView {
  lines: NetLine[]
  walks: NetWalk[]
  /** 全部的站（key 與名字、所在區、去過沒有、停哪幾條線），給查路線的選單 */
  stations: Array<{ key: string; name: string; block: string; blockName: string; district: string | null; districtName: string | null; visited: boolean; lines: string[] }>
}

interface BlockRaw extends ContentEntry { district?: string; exits?: Record<string, { to?: string }> }

/** 步行就到的站的對：只看街區的出口（資料裡的隔壁），一個街區 WALK_MINUTES_PER_BLOCK 分鐘 */
function walksOf(k: Pick<Kernel, 'content'>, stations: ReturnType<typeof stationsOf>): NetWalk[] {
  const adj = new Map<string, Set<string>>()
  for (const b of k.content.list<BlockRaw>('block')) {
    for (const x of Object.values(b.exits ?? {})) {
      if (typeof x?.to !== 'string') continue
      if (!adj.has(b.id)) adj.set(b.id, new Set())
      if (!adj.has(x.to)) adj.set(x.to, new Set())
      adj.get(b.id)!.add(x.to)
      adj.get(x.to)!.add(b.id)
    }
  }
  const out: NetWalk[] = []
  for (let i = 0; i < stations.length; i++) {
    for (let j = i + 1; j < stations.length; j++) {
      const a = stations[i]!
      const b = stations[j]!
      const blocks = a.block === b.block ? 0 : adj.get(a.block)?.has(b.block) ? 1 : -1
      if (blocks < 0) continue
      // 同一塊街區的兩個站也要走一段（半個街區）
      out.push({ a: a.key, b: b.key, blocks, minutes: blocks === 0 ? Math.ceil(WALK_MINUTES_PER_BLOCK / 2) : blocks * WALK_MINUTES_PER_BLOCK })
    }
  }
  return out
}

/** 整個路網（唯讀）。 */
export function networkView(k: Kernel, state: GameState): NetworkView {
  const w = transitOf(state)
  const stations = stationsOf(k)
  const lines = linesOf(k)
  const lineName = new Map(lines.map((l) => [l.id, l]))
  const stopOut = (line: LineEntry, i: number): NetStop => {
    const s = line.stops[i]!
    const key = stopKey(s)
    const b = blockInfo(k, s.block)
    const d = districtInfo(k, b?.district)
    return {
      key, id: s.id, name: s.name, block: s.block, blockName: b?.name ?? s.block, district: b?.district ?? null, districtName: d?.name ?? null, visited: w.visited.includes(key),
      minutes: i * line.minutes_per_stop,
      // 轉乘：同一個站（key 相同），或同一塊街區裡同名的站（正式包的轉乘站是同一塊街區的兩個標記，例：冠冕中央 F10、F11）
      transfers: stations.filter((st) => st.key === key || (st.block === s.block && st.name === s.name)).flatMap((st) => st.lines).filter((l) => l.line !== line.id)
        .filter((l, n, all) => all.findIndex((x) => x.line === l.line) === n).flatMap((l) => { const o = lineName.get(l.line); return o ? [{ line: o.id, name: o.name, kind: o.kind }] : [] }),
    }
  }
  const outLines: NetLine[] = lines.map((line) => {
    const reason = lineClosed(k, state, line)
    return {
      id: line.id, name: line.name, kind: line.kind, kindName: KIND_NAME[line.kind] ?? String(line.kind), open: reason === null, reason, minutes_per_stop: line.minutes_per_stop,
      wait: [line.wait[0], line.wait[1]], fare: { ...line.fare }, pay: [...line.pay], scan: line.scan ?? 0, nightStop: line.night === false, loop: line.loop === true,
      stops: line.stops.map((_, i) => stopOut(line, i)),
    }
  })
  return {
    lines: outLines,
    walks: walksOf(k, stations),
    stations: stations.map((s) => {
      const b = blockInfo(k, s.block)
      const d = districtInfo(k, b?.district)
      return { key: s.key, name: s.name, block: s.block, blockName: b?.name ?? s.block, district: b?.district ?? null, districtName: d?.name ?? null, visited: w.visited.includes(s.key), lines: s.lines.map((l) => l.line) }
    }).sort((a, b) => compareText(a.districtName ?? '', b.districtName ?? '') || compareText(a.name, b.name)),
  }
}

export type RouteLeg =
  | { kind: 'ride'; line: string; lineName: string; lineKind: LineKind; from: string; fromName: string; to: string; toName: string; stops: number; minutes: number; fare: number; wait: number }
  | { kind: 'walk'; from: string; fromName: string; to: string; toName: string; blocks: number; minutes: number }

export interface RoutePlan {
  legs: RouteLeg[]
  /** 全程分鐘（含等車的平均、步行） */
  minutes: number
  /** 全程車資（每一段上車各算一次起跳） */
  fare: number
  /** 換車幾次（搭車與步行之間、兩條線之間都算） */
  transfers: number
}

export interface RouteAnswer {
  plan: RoutePlan | null
  /** 找不到時的原因（同一站、沒有這一站、現在沒有路）；找到是 null */
  reason: string | null
}

interface Edge { to: string; leg: RouteLeg; cost: number }

/**
 * 從 from 站到 to 站（站的 key）的最快路線。
 * 搭車：每一段上車花那條線等車的平均分鐘（wait 的中間值）加坐的分鐘；現在停駛的線不搭（深夜停駛的線）。
 * 步行：networkView 的 walks。找不到、同一站、沒有這一站回 plan: null 與原因。
 * 狀態是 (站, 現在坐哪條線)：同一條線上往前坐不再付等車，換線或下車走路才再付。
 */
export function routeBetween(k: Kernel, state: GameState, from: string, to: string): RouteAnswer {
  const stations = stationsOf(k)
  const byKey = new Map(stations.map((s) => [s.key, s]))
  if (!byKey.has(from) || !byKey.has(to)) return { plan: null, reason: '沒有這一站。' }
  if (from === to) return { plan: null, reason: '起點和終點是同一站。' }
  const lines = linesOf(k).filter((l) => lineClosed(k, state, l) === null)
  const walks = walksOf(k, stations)
  const nameOf = (key: string): string => byKey.get(key)?.name ?? key

  // 節點：站 key（在月台、沒坐車）。邊：從這一站上某條線坐到另一站（含等車與車資）、或走到另一站
  const edges = new Map<string, Edge[]>()
  const add = (a: string, e: Edge): void => { const l = edges.get(a) ?? []; l.push(e); edges.set(a, l) }
  for (const line of lines) {
    const avgWait = (line.wait[0] + line.wait[1]) / 2
    for (let i = 0; i < line.stops.length; i++) {
      const si = line.stops[i]!
      for (let j = 0; j < line.stops.length; j++) {
        if (i === j) continue
        // 往哪個方向都可以：環線只往前
        const n = stopsBetween(line, i, 1, j) ?? (line.loop === true ? null : stopsBetween(line, i, -1, j))
        if (n === null || n <= 0) continue
        const sj = line.stops[j]!
        const minutes = n * line.minutes_per_stop
        add(stopKey(si), {
          to: stopKey(sj), cost: avgWait + minutes,
          leg: { kind: 'ride', line: line.id, lineName: line.name, lineKind: line.kind, from: stopKey(si), fromName: si.name, to: stopKey(sj), toName: sj.name, stops: n, minutes: minutes + avgWait, fare: fareFor(line, n), wait: avgWait },
        })
      }
    }
  }
  for (const wk of walks) {
    add(wk.a, { to: wk.b, cost: wk.minutes, leg: { kind: 'walk', from: wk.a, fromName: nameOf(wk.a), to: wk.b, toName: nameOf(wk.b), blocks: wk.blocks, minutes: wk.minutes } })
    add(wk.b, { to: wk.a, cost: wk.minutes, leg: { kind: 'walk', from: wk.b, fromName: nameOf(wk.b), to: wk.a, toName: nameOf(wk.a), blocks: wk.blocks, minutes: wk.minutes } })
  }
  // Dijkstra：用時間排；站不多（十幾二十個），用陣列線性找最小
  const dist = new Map<string, number>([[from, 0]])
  const prev = new Map<string, { at: string; leg: RouteLeg }>()
  const done = new Set<string>()
  for (;;) {
    let cur: string | null = null
    for (const [key, d] of dist) if (!done.has(key) && (cur === null || d < dist.get(cur)! || (d === dist.get(cur)! && compareText(key, cur) < 0))) cur = key
    if (cur === null || cur === to) break
    done.add(cur)
    for (const e of edges.get(cur) ?? []) {
      const nd = dist.get(cur)! + e.cost
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, { at: cur, leg: e.leg }) }
    }
  }
  if (!prev.has(to)) return { plan: null, reason: '現在沒有路可以從那一站到這一站（沿途的線可能停駛了）。' }
  const legs: RouteLeg[] = []
  for (let at = to; at !== from;) { const p = prev.get(at)!; legs.unshift(p.leg); at = p.at }
  // 連續的同一條線的兩段（中途站也在同一條線上）已經是最短，不會出現；相鄰兩段步行合成一段不處理（步行邊只連相鄰的站）
  const minutes = Math.round(legs.reduce((s, l) => s + l.minutes, 0))
  const fare = legs.reduce((s, l) => s + (l.kind === 'ride' ? l.fare : 0), 0)
  const transfers = Math.max(0, legs.length - 1)
  return { plan: { legs, minutes, fare, transfers }, reason: null }
}
