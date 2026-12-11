// L6 功能 transit 的對外查詢：整個路網與查路線（0dt；dev/work/0dt-0du-maps.md；UI 3.13 節）。唯讀。
//
// networkView：每一條線（種類、每站分鐘、車資、收款、掃描、深夜停駛、環線、現在開不開）與它的每一站（區、街區、去過沒有、累計分鐘、可以轉乘的線、步行就到的站）。
// routeBetween：從 A 站到 B 站怎麼走（搭哪幾條線、幾站、幾分鐘、車資、在哪裡換車、哪一段要走路）。
// 步行：同一塊街區裡不同的站、或幾塊街區之外（出口一路相連、最多 transit_rule.walk_max_blocks 塊）的站，算「走過去」。
// 一塊街區走過去的分鐘 ＝ 那一區每格的分鐘（區的 step_minutes）× 一塊街區大約幾格（transit_rule.walk_steps_per_block）；起訖那兩塊各走一半（0ih：以前每塊固定 8 分，實際 16～26 分）。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { compareText, isSafeInt, segmentOf } from '../../core'
import type { LineEntry, LineKind, PayKind, TransitRules } from './model'
import { KIND_NAME, blockInfo, districtInfo, fareFor, lineClosed, linesOf, stationsOf, stopKey, stopsBetween, transitOf, transitRules } from './model'

/**
 * 走過一塊街區的估計分鐘數（沒有資料時的備用值；平常用 transit_rule 的 walk_steps_per_block 乘那一區每格的分鐘）。
 * 只用在路線建議與路網上的步行線；實際走的時間由街區裡的格子算。
 */
export const WALK_MINUTES_PER_BLOCK = 20

export interface NetStop {
  /** 站的 key（街區:標記）；同一個站的不同線 key 相同 */
  key: string
  id: string
  name: string
  block: string
  blockName: string
  district: string | null
  districtName: string | null
  /** 去過：在這一站搭過車或下過車，或走進過這一塊街區（0ih：以前只算搭過車，走到天井的人還寫「沒去過」） */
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

/** 步行就到的兩個站（不同 key）：同一塊街區、或幾塊街區之外（blocks 是中間隔了幾次出口；0 是同一塊） */
export interface NetWalk { a: string; b: string; blocks: number; minutes: number }

export interface NetworkView {
  lines: NetLine[]
  /** 站到站的步行（同一塊街區、或隔壁一塊；查路線另外會走更遠的，最多 walk_max_blocks 塊，不列在這裡） */
  walks: NetWalk[]
  /**
   * 全部的站（key 與名字、所在區、去過沒有、停哪幾條線），給查路線的選單。同一塊街區、同名的站（同一站的兩個月台）合成一筆：key 是其中第一個，keys 是全部。
   */
  stations: Array<{ key: string; keys: string[]; name: string; block: string; blockName: string; district: string | null; districtName: string | null; visited: boolean; lines: string[] }>
}

interface BlockRaw extends ContentEntry { district?: string; exits?: Record<string, { to?: string }> }
type Station = ReturnType<typeof stationsOf>[number]

/** 街區之間的走道（出口一路相連；不分方向）。 */
function adjacencyOf(k: Pick<Kernel, 'content'>): Map<string, Set<string>> {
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
  return adj
}

/** 走過一整塊街區大約幾分鐘：那一區每格的分鐘（區的 step_minutes；沒寫用規則表）乘一塊街區大約幾格。 */
function blockMinutes(k: Pick<Kernel, 'content'>, rules: TransitRules, blockId: string): number {
  const b = k.content.get<BlockRaw>('block', blockId)
  const d = b?.district ? k.content.get<ContentEntry & { step_minutes?: unknown }>('district', b.district) : undefined
  const step = isSafeInt(d?.step_minutes) && d.step_minutes >= 1 ? d.step_minutes : rules.walk_step_minutes
  return step * rules.walk_steps_per_block
}

/**
 * 站到站的步行：同一塊街區（同名＝同一站的另一個月台，走 platform_minutes；其餘走半塊）、或沿著走道最多 walk_max_blocks 塊。
 * 走過 n 塊的分鐘 ＝ 起點那塊的一半 ＋ 中間每一塊整塊 ＋ 終點那塊的一半（所以隔壁一塊 ＝ 兩塊各一半）。maxBlocks 是列出的距離上限。
 */
function walksOf(k: Pick<Kernel, 'content'>, stations: readonly Station[], maxBlocks: number): NetWalk[] {
  const rules = transitRules(k)
  const adj = adjacencyOf(k)
  const w = new Map<string, number>()
  const wOf = (id: string): number => { let v = w.get(id); if (v === undefined) { v = blockMinutes(k, rules, id); w.set(id, v) } return v }
  // 每一個有站的街區各算一次：沿走道往外找，最省時間的路（限 walk_max_blocks 塊）
  const reach = new Map<string, Map<string, { cost: number; hops: number }>>()
  const from = (start: string): Map<string, { cost: number; hops: number }> => {
    const got = reach.get(start)
    if (got) return got
    const best = new Map<string, { cost: number; hops: number }>([[start, { cost: 0, hops: 0 }]])
    const done = new Set<string>()
    for (;;) {
      let cur: string | null = null
      for (const [id, v] of best) if (!done.has(id) && (cur === null || v.cost < best.get(cur)!.cost || (v.cost === best.get(cur)!.cost && compareText(id, cur) < 0))) cur = id
      if (cur === null) break
      done.add(cur)
      const here = best.get(cur)!
      if (here.hops >= maxBlocks) continue
      for (const n of adj.get(cur) ?? []) {
        const cost = here.cost + (wOf(cur) + wOf(n)) / 2
        const old = best.get(n)
        if (!old || cost < old.cost) best.set(n, { cost, hops: here.hops + 1 })
      }
    }
    reach.set(start, best)
    return best
  }
  const out: NetWalk[] = []
  for (let i = 0; i < stations.length; i++) {
    for (let j = i + 1; j < stations.length; j++) {
      const a = stations[i]!
      const b = stations[j]!
      if (a.block === b.block) {
        out.push({ a: a.key, b: b.key, blocks: 0, minutes: a.name === b.name ? rules.platform_minutes : Math.max(1, Math.ceil(wOf(a.block) / 2)) })
        continue
      }
      const hit = from(a.block).get(b.block)
      if (hit && hit.hops <= maxBlocks) out.push({ a: a.key, b: b.key, blocks: hit.hops, minutes: Math.max(1, Math.round(hit.cost)) })
    }
  }
  return out
}

/**
 * 整個路網（唯讀）。seen 是走進過的街區 id（畫面從世界的狀態給；transit 不讀別的功能的狀態）：搭過車或走進過這塊街區的站都算去過。
 */
export function networkView(k: Kernel, state: GameState, seen: readonly string[] = []): NetworkView {
  const w = transitOf(state)
  const seenBlocks = new Set(seen)
  const stations = stationsOf(k)
  const rules = transitRules(k)
  const lines = linesOf(k)
  const lineName = new Map(lines.map((l) => [l.id, l]))
  const stopOut = (line: LineEntry, i: number): NetStop => {
    const s = line.stops[i]!
    const key = stopKey(s)
    const b = blockInfo(k, s.block)
    const d = districtInfo(k, b?.district)
    return {
      key, id: s.id, name: s.name, block: s.block, blockName: b?.name ?? s.block, district: b?.district ?? null, districtName: d?.name ?? null, visited: w.visited.includes(key) || seenBlocks.has(s.block),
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
  // 同一塊街區、同名的站（同一站的兩個月台）合成一筆給選單
  const groups = new Map<string, Station[]>()
  for (const st of stations) { const g = groups.get(`${st.block}|${st.name}`) ?? []; g.push(st); groups.set(`${st.block}|${st.name}`, g) }
  return {
    lines: outLines,
    // 路網上畫的步行只有同一塊與隔壁一塊（更遠的只在查路線時走）
    walks: walksOf(k, stations, Math.min(1, rules.walk_max_blocks)).filter((x) => x.blocks <= 1),
    stations: [...groups.values()].map((g) => {
      const s = g[0]!
      const b = blockInfo(k, s.block)
      const d = districtInfo(k, b?.district)
      const lineIds = [...new Set(g.flatMap((x) => x.lines.map((l) => l.line)))]
      return { key: s.key, keys: g.map((x) => x.key), name: s.name, block: s.block, blockName: b?.name ?? s.block, district: b?.district ?? null, districtName: d?.name ?? null, visited: g.some((x) => w.visited.includes(x.key)) || seenBlocks.has(s.block), lines: lineIds }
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
  /** 換車幾次：搭了幾段車減一（走路、走到同一站的另一個月台不算；0ih：以前把走路也算進去，骨場到遊艇碼頭寫換車 5 次） */
  transfers: number
}

export interface RouteAnswer {
  plan: RoutePlan | null
  /** 找不到時的原因（同一站、沒有這一站、現在沒有路）；找到是 null。深夜沒路時寫哪幾條線停駛、幾點恢復 */
  reason: string | null
}

interface Edge { to: string; leg: RouteLeg; cost: number }

/** 現在是深夜的話，幾點之後停駛的線會恢復（往後找第一個不是深夜的整點）；不是深夜或找不到是空字串。 */
function reopenAt(k: Kernel, state: GameState): string {
  const rules = transitRules(k)
  if (!rules.night.includes(segmentOf(state.time, k.timeRules))) return ''
  for (let h = 1; h <= 24; h++) {
    const hour = (state.time.hour + h) % 24
    if (!rules.night.includes(segmentOf({ ...state.time, hour }, k.timeRules))) return `${String(hour).padStart(2, '0')}:00`
  }
  return ''
}

/** 最快的一條路（Dijkstra）；ignoreClosed 是連停駛的線也算（只為了查「是不是因為停駛才沒路」）。 */
function fastest(k: Kernel, state: GameState, fromKeys: readonly string[], toKeys: ReadonlySet<string>, ignoreClosed: boolean): RouteLeg[] | null {
  const stations = stationsOf(k)
  const byKey = new Map(stations.map((s) => [s.key, s]))
  const rules = transitRules(k)
  const lines = linesOf(k).filter((l) => ignoreClosed || lineClosed(k, state, l) === null)
  const walks = walksOf(k, stations, rules.walk_max_blocks)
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
  // Dijkstra：用時間排；站不多（十幾二十個），用陣列線性找最小。起點是同一站的每個月台（同名同街區的標記）一起從 0 開始，終點也是任何一個月台
  const dist = new Map<string, number>(fromKeys.map((x) => [x, 0]))
  const prev = new Map<string, { at: string; leg: RouteLeg }>()
  const done = new Set<string>()
  let reached: string | null = null
  for (;;) {
    let cur: string | null = null
    for (const [key, d] of dist) if (!done.has(key) && (cur === null || d < dist.get(cur)! || (d === dist.get(cur)! && compareText(key, cur) < 0))) cur = key
    if (cur === null) break
    if (toKeys.has(cur)) { reached = cur; break }
    done.add(cur)
    for (const e of edges.get(cur) ?? []) {
      const nd = dist.get(cur)! + e.cost
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, { at: cur, leg: e.leg }) }
    }
  }
  if (reached === null) return null
  const legs: RouteLeg[] = []
  for (let at = reached; prev.has(at) && !fromKeys.includes(at);) { const p = prev.get(at)!; legs.unshift(p.leg); at = p.at }
  return legs
}

const planOf = (legs: RouteLeg[]): RoutePlan => ({
  legs,
  minutes: Math.round(legs.reduce((s, l) => s + l.minutes, 0)),
  fare: legs.reduce((s, l) => s + (l.kind === 'ride' ? l.fare : 0), 0),
  transfers: Math.max(0, legs.filter((l) => l.kind === 'ride').length - 1),
})

/**
 * 從 from 站到 to 站（站的 key）的最快路線。
 * 搭車：每一段上車花那條線等車的平均分鐘（wait 的中間值）加坐的分鐘；現在停駛的線不搭（深夜停駛的線）。
 * 步行：站到站的步行（同一塊、或沿走道最多 transit_rule.walk_max_blocks 塊；分鐘照那一區每格的分鐘估）。
 * 同一塊街區、同名的兩個標記是同一個站：從哪一個月台出發、在哪一個月台到都行（中間換線才付走過去的分鐘）。
 * 找不到、同一站、沒有這一站回 plan: null 與原因；是因為停駛才沒路的，原因寫哪幾條線停駛、幾點恢復。
 */
export function routeBetween(k: Kernel, state: GameState, from: string, to: string): RouteAnswer {
  const stations = stationsOf(k)
  const a = stations.find((s) => s.key === from)
  const b = stations.find((s) => s.key === to)
  if (!a || !b) return { plan: null, reason: '沒有這一站。' }
  const same = (x: Station, y: Station): boolean => x.block === y.block && x.name === y.name
  if (same(a, b)) return { plan: null, reason: '起點和終點是同一站。' }
  const fromKeys = stations.filter((s) => same(s, a)).map((s) => s.key)
  const toKeys = new Set(stations.filter((s) => same(s, b)).map((s) => s.key))
  const legs = fastest(k, state, fromKeys, toKeys, false)
  if (legs) return { plan: planOf(legs), reason: null }
  // 沒路：是不是停駛的線擋著（連停駛的線也算就找得到路）
  const alt = fastest(k, state, fromKeys, toKeys, true)
  if (alt) {
    const shut = [...new Set(alt.filter((l): l is Extract<RouteLeg, { kind: 'ride' }> => l.kind === 'ride').filter((l) => { const e = linesOf(k).find((x) => x.id === l.line); return !!e && lineClosed(k, state, e) !== null }).map((l) => l.lineName))]
    const back = reopenAt(k, state)
    if (shut.length > 0) return { plan: null, reason: `現在沒有路可以從那一站到這一站：${shut.join('、')}深夜停駛${back ? `，要到 ${back} 才恢復` : ''}。可以改搭浮空計程車，或自己走過去。` }
  }
  return { plan: null, reason: '現在沒有路可以從那一站到這一站（沿途的線可能停駛了）。' }
}
