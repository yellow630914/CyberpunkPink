// L6 功能 world 的對外查詢：區域地圖（0dt；dev/work/0dt-0du-maps.md；UI 3.13 節）。唯讀，沒有寫入。
//
// 一區裡的街區與橋接區放在格子上的相對位置、它們之間的連接、通往別區的出口。
// 位置是從出口算出來的：出口在街區版面的哪一邊（北、南、東、西）就接到那一邊的隔壁，對面的接口在相反的一邊。
// 排不出來不報錯、不拒收（最高準則：不審核玩家的世界包）：
//   - 出口在街區中間（樓梯、鐵蓋、排水口，上下層的連接）：放在旁邊最近的空格，連線標 vertical；
//   - 想放的格子已經有別的街區、或這一區有幾塊和其他塊沒有出口相連：放在最近的空格或圖的旁邊，那一塊標 uncertain（位置不確定）。
// 不看狀態的只有版面；去過沒有、橋封不封、這一塊現在在哪是狀態。

import type { GameState, GridKernel } from '../../core'
import { compareText } from '../../core'
import { exitClosed } from './bridges'
import { DISTRICT_KIND, blockEntry, districtEntry, exitsOf, facilitiesOf, isNetDistrict, markerOf, sheetOfBlock, worldOf } from './model'
import type { BlockEntry, DistrictEntry } from './model'

export type RegionDir = 'N' | 'S' | 'E' | 'W'

export interface RegionNode {
  id: string
  name: string
  kind: 'block' | 'bridge'
  /** 格子上的位置（左上角是 0,0；整區平移過，沒有負數） */
  x: number
  y: number
  /** 位置是退而求其次放的（衝突、或沒有出口和其他塊相連）：畫面標「位置不確定」 */
  uncertain: boolean
  visited: boolean
  /** 現在站在這一塊 */
  here: boolean
  /** 街區版面的大小（格）；沒有版面是 null */
  size: [number, number] | null
  /** 這一塊的車站（所有人都看得到：公共資訊）；kinds 是停這一站的線種 */
  stations: Array<{ marker: string; name: string; kinds: string[] }>
  /** 這一塊的設施（去過才列；不然是空的）。icon 是設施自己寫的圖示（蓋過種類的圖示） */
  facilities: Array<{ marker: string; name: string; type: string; typeName: string; icon?: string }>
  /** 要地的入口幾處、區域入口幾處（去過才數，不給名字；名字在進得去、看過時才出現） */
  sites: number
  areas: number
}

export interface RegionEdge {
  a: string
  b: string
  aMarker: string
  bMarker: string
  /** 從 a 看 b 在哪一邊；出口在街區中間（上下層）是 null */
  dir: RegionDir | null
  /** 出口在街區中間：樓梯、鐵蓋這種上下層的連接 */
  vertical: boolean
  /** 兩端有沒有一邊是封住的橋：原因；沒封是 null */
  closed: string | null
}

export interface RegionOut {
  /** 這一區的哪一塊、哪一個出口 */
  from: string
  fromName: string
  marker: string
  dir: RegionDir | null
  to: string
  toName: string
  toDistrict: string
  toDistrictName: string
  closed: string | null
}

export interface RegionView {
  district: { id: string; name: string }
  /** 可以切換的區（現實的區；不含內海）；here 是現在站的那一區 */
  districts: Array<{ id: string; name: string; here: boolean }>
  nodes: RegionNode[]
  edges: RegionEdge[]
  outs: RegionOut[]
  /** 圖有幾欄幾列 */
  cols: number
  rows: number
  /** 現在站的街區（在這一區才有） */
  here: string | null
}

const DELTA: Record<RegionDir, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }
export const OPPOSITE: Record<RegionDir, RegionDir> = { N: 'S', S: 'N', E: 'W', W: 'E' }

/** 出口標記在版面的哪一邊（離哪一邊最近且貼著邊）；在中間是 null。 */
export function markerSide(size: [number, number] | null, at: [number, number] | null): RegionDir | null {
  if (!size || !at) return null
  const [w, h] = size
  const d: Array<[RegionDir, number]> = [['W', at[0]], ['E', w - 1 - at[0]], ['N', at[1]], ['S', h - 1 - at[1]]]
  d.sort((p, q) => p[1] - q[1])
  return d[0]![1] === 0 ? d[0]![0] : null
}

interface Geo { block: BlockEntry; size: [number, number] | null; side: (marker: string) => RegionDir | null }

function geoOf(k: GridKernel, block: BlockEntry): Geo {
  const s = sheetOfBlock(k, block)
  const size: [number, number] | null = s && Array.isArray(s.sheet.size) && s.sheet.size.length === 2 ? [Number(s.sheet.size[0]), Number(s.sheet.size[1])] : null
  const side = (marker: string): RegionDir | null => {
    const m = s ? markerOf(s.sheet, marker) : undefined
    return markerSide(size, m ? [m.at[0], m.at[1]] : null)
  }
  return { block, size, side }
}

/**
 * 一區的區域地圖。districtId 沒寫是現在站的那一區（不在任何區時是第一個現實的區）。
 * 沒有這一區回 null。
 */
export function regionView(k: GridKernel, state: GameState, districtId?: string): RegionView | null {
  const reals = k.content.list<DistrictEntry>(DISTRICT_KIND).filter((d) => !isNetDistrict(d))
  if (reals.length === 0) return null
  const hereBlock = blockEntry(k, state.location.block)
  const hereDistrict = state.location.district ?? hereBlock?.district
  const district = reals.find((d) => d.id === (districtId ?? hereDistrict)) ?? (districtId ? undefined : reals[0])
  if (!district) return null

  const blocks: BlockEntry[] = (Array.isArray(district.blocks) ? district.blocks : []).flatMap((id) => { const b = blockEntry(k, id); return b ? [b] : [] })
  const inD = new Set(blocks.map((b) => b.id))
  const geo = new Map(blocks.map((b) => [b.id, geoOf(k, b)]))
  const w = worldOf(state)
  const visited = new Set(w.visited)

  // ---- 位置 ----
  const pos = new Map<string, [number, number]>()
  const uncertain = new Set<string>()
  const taken = new Map<string, string>()
  const key = (x: number, y: number): string => `${x},${y}`
  const put = (id: string, x: number, y: number, unsure: boolean): void => {
    pos.set(id, [x, y])
    taken.set(key(x, y), id)
    if (unsure) uncertain.add(id)
  }
  /** 離 (x,y) 最近的空格（同距離先上後下、先左後右，結果固定） */
  const nearestFree = (x: number, y: number): [number, number] => {
    for (let r = 0; r < 200; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (!taken.has(key(x + dx, y + dy))) return [x + dx, y + dy]
      }
    }
    return [x, y]
  }
  const place = (id: string, want: [number, number]): void => {
    if (!taken.has(key(want[0], want[1]))) return put(id, want[0], want[1], false)
    const f = nearestFree(want[0], want[1])
    put(id, f[0], f[1], true)
  }
  const links = (from: BlockEntry): Array<{ marker: string; to: string; arrive: string }> =>
    Object.entries(exitsOf(from)).map(([marker, x]) => ({ marker, to: x.to, arrive: x.arrive })).sort((p, q) => compareText(p.marker, q.marker))

  const root = hereBlock && inD.has(hereBlock.id) ? hereBlock.id : blocks[0]?.id
  const order = root ? [root, ...blocks.map((b) => b.id).filter((id) => id !== root)] : []
  let first = true
  for (const start of order) {
    if (pos.has(start)) continue
    if (first) { put(start, 0, 0, false); first = false } else {
      // 和已經排好的塊沒有出口相連的一組：放在圖的右邊（位置不確定）
      const maxX = Math.max(...[...pos.values()].map((p) => p[0]))
      const at = nearestFree(maxX + 2, 0)
      put(start, at[0], at[1], true)
    }
    const queue = [start]
    while (queue.length > 0) {
      const aId = queue.shift()!
      const a = geo.get(aId)!
      const ap = pos.get(aId)!
      for (const l of links(a.block)) {
        if (!inD.has(l.to) || pos.has(l.to)) continue
        const b = geo.get(l.to)!
        const sa = a.side(l.marker)
        const sb = b.side(l.arrive)
        let want: [number, number]
        if (sa) want = [ap[0] + DELTA[sa][0], ap[1] + DELTA[sa][1]]
        else if (sb) want = [ap[0] + DELTA[OPPOSITE[sb]][0], ap[1] + DELTA[OPPOSITE[sb]][1]]
        else want = [ap[0], ap[1] + 1]
        place(l.to, want)
        queue.push(l.to)
      }
      // 別人指向這一塊、這一塊沒有指回去的出口也算（資料不對稱時還是排得進來）
      for (const o of blocks) {
        if (pos.has(o.id)) continue
        for (const l of links(o)) {
          if (l.to !== aId) continue
          const og = geo.get(o.id)!
          const so = og.side(l.marker)
          const sa = a.side(l.arrive)
          // o 的出口 so 通到 a：o 在 a 的 so 相反那一邊；o 的出口在中間時看 a 的接口在 a 的哪一邊
          place(o.id, so ? [ap[0] - DELTA[so][0], ap[1] - DELTA[so][1]] : sa ? [ap[0] + DELTA[sa][0], ap[1] + DELTA[sa][1]] : [ap[0], ap[1] + 1])
          queue.push(o.id)
          break
        }
      }
    }
  }
  const xs = [...pos.values()].map((p) => p[0])
  const ys = [...pos.values()].map((p) => p[1])
  const minX = xs.length ? Math.min(...xs) : 0
  const minY = ys.length ? Math.min(...ys) : 0

  // ---- 站、要地、區域入口 ----
  const lines = k.content.list<{ id: string; kind?: string; stops?: Array<{ block?: string; at?: string; name?: string }> }>('transit_line')
  const kindName: Record<string, string> = { metro: '地鐵', light_rail: '輕軌', bus: '巴士', ferry: '渡輪' }
  const stationsAt = (blockId: string): RegionNode['stations'] => {
    const out = new Map<string, { marker: string; name: string; kinds: Set<string> }>()
    for (const ln of lines) for (const s of ln.stops ?? []) {
      if (s.block !== blockId || typeof s.at !== 'string') continue
      const e = out.get(s.at) ?? { marker: s.at, name: typeof s.name === 'string' ? s.name : s.at, kinds: new Set<string>() }
      e.kinds.add(kindName[ln.kind ?? ''] ?? String(ln.kind ?? ''))
      out.set(s.at, e)
    }
    return [...out.values()].map((e) => ({ marker: e.marker, name: e.name, kinds: [...e.kinds] }))
  }
  const siteCount = new Map<string, number>()
  for (const s of k.content.list<{ id: string; entries?: Array<{ from?: { block?: string } }> }>('site')) {
    const seen = new Set<string>()
    for (const e of s.entries ?? []) { const b = e.from?.block; if (typeof b === 'string' && !seen.has(b)) { seen.add(b); siteCount.set(b, (siteCount.get(b) ?? 0) + 1) } }
  }
  const areaCount = new Map<string, number>()
  for (const a of k.content.list<{ id: string; entrance?: { block?: string } }>('area')) { const b = a.entrance?.block; if (typeof b === 'string') areaCount.set(b, (areaCount.get(b) ?? 0) + 1) }
  const typeName = (t: string): string => k.content.get<{ id: string; name?: string }>('facility_type', t)?.name ?? t

  const nodes: RegionNode[] = blocks.map((b) => {
    const p = pos.get(b.id) ?? [0, 0]
    const seen = visited.has(b.id)
    return {
      id: b.id, name: b.name, kind: b.kind, x: p[0] - minX, y: p[1] - minY, uncertain: uncertain.has(b.id), visited: seen, here: b.id === hereBlock?.id, size: geo.get(b.id)!.size,
      stations: stationsAt(b.id),
      facilities: seen
        ? Object.entries(facilitiesOf(b)).map(([marker, f]) => {
          const icon = (f as { icon?: unknown }).icon
          return { marker, name: f.name, type: f.type, typeName: typeName(f.type), ...(typeof icon === 'string' && icon !== '' ? { icon } : {}) }
        })
        : [],
      sites: seen ? (siteCount.get(b.id) ?? 0) : 0,
      areas: seen ? (areaCount.get(b.id) ?? 0) : 0,
    }
  })

  // ---- 連接與通往別區的出口 ----
  const edges: RegionEdge[] = []
  const outs: RegionOut[] = []
  const seenEdge = new Set<string>()
  for (const b of blocks) {
    const g = geo.get(b.id)!
    for (const l of links(b)) {
      const toB = blockEntry(k, l.to)
      const closed = exitClosed(k, state, l.to)?.reason ?? null
      if (!inD.has(l.to)) {
        const toD = districtEntry(k, toB?.district)
        outs.push({ from: b.id, fromName: b.name, marker: l.marker, dir: g.side(l.marker), to: l.to, toName: toB?.name ?? l.to, toDistrict: toB?.district ?? '', toDistrictName: toD?.name ?? toB?.district ?? '', closed })
        continue
      }
      const ends = [`${b.id}:${l.marker}`, `${l.to}:${l.arrive}`].sort(compareText)
      const ek = ends.join('|')
      if (seenEdge.has(ek)) continue
      seenEdge.add(ek)
      const dir = g.side(l.marker)
      const other = geo.get(l.to)!
      edges.push({ a: b.id, b: l.to, aMarker: l.marker, bMarker: l.arrive, dir, vertical: dir === null && other.side(l.arrive) === null, closed })
    }
  }
  outs.sort((p, q) => compareText(p.toDistrict, q.toDistrict) || compareText(p.from, q.from) || compareText(p.marker, q.marker))

  const here = hereBlock && inD.has(hereBlock.id) ? hereBlock.id : null
  return {
    district: { id: district.id, name: district.name },
    districts: reals.map((d) => ({ id: d.id, name: d.name, here: d.id === hereDistrict })),
    nodes,
    edges,
    outs,
    cols: nodes.length ? Math.max(...nodes.map((n) => n.x)) + 1 : 0,
    rows: nodes.length ? Math.max(...nodes.map((n) => n.y)) + 1 : 0,
    here,
  }
}
