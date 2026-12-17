import type { RegionDir, RegionEdge, RegionNode, RegionOut, RegionView } from '@engine/src/features/world'
import type { NetLine, RouteLeg } from '@engine/src/features/transit'
import { FACILITY_ICON, LINE_KIND_ICON, facilityIcon } from './facilityIcon'

/**
 * 區域地圖與城市地圖的畫面整理（0dt）：只把引擎給的位置、連接、路網換成畫面的座標、字與顏色。
 * 位置、連接、路線、車資、分鐘都是引擎的（features/world 的 regionView、features/transit 的 networkView、routeBetween）；這裡沒有規則。
 */

/** 區域地圖：一格的大小（SVG 座標；整張圖照容器寬縮放，手機上一格約 60～70px） */
export const CELL = 92
/** 四周多留的邊（放通往別區的出口箭頭） */
export const PAD = 46
export const NODE_R = 21
export const BRIDGE_R = 12

export interface RegionLayout {
  width: number
  height: number
  nodes: Array<RegionNode & { cx: number; cy: number; r: number; label: string[]; icon: string | null; badge: string | null }>
  edges: Array<RegionEdge & { x1: number; y1: number; x2: number; y2: number; mx: number; my: number }>
  /** 通往別區的出口：ax,ay 是從圓上伸出去的起點，lx,ly 是線的終點，tx,ty 是字的位置（anchor 是字對齊的邊） */
  outs: Array<RegionOut & { x: number; y: number; ax: number; ay: number; lx: number; ly: number; tx: number; ty: number; anchor: 'start' | 'middle' | 'end'; label: string }>
}

/** 名字折成最多兩行（每行最多 n 個字，中文一個字算一格） */
export function wrapName(name: string, n = 5): string[] {
  const chars = [...name]
  if (chars.length <= n) return [name]
  const first = chars.slice(0, Math.ceil(chars.length / 2) > n ? n : Math.ceil(chars.length / 2)).join('')
  const rest = chars.slice([...first].length)
  return [first, rest.length > n ? rest.slice(0, n - 1).join('') + '…' : rest.join('')]
}

/** 這個街區圓點裡畫哪一張圖示：有車站畫車站（線種的圖示），不然畫去過才知道的設施裡最多的那一種（地標不算）；沒有是 null */
export function nodeIcon(n: Pick<RegionNode, 'stations' | 'facilities'>): string | null {
  if (n.stations.length > 0) {
    const kinds = n.stations[0]!.kinds
    const kind = kinds.includes('渡輪') ? 'ferry' : kinds.includes('巴士') ? 'bus' : kinds.includes('地鐵') || kinds.includes('輕軌') ? 'metro' : ''
    return LINE_KIND_ICON[kind] ?? FACILITY_ICON.transit_stop ?? null
  }
  const count = new Map<string, { icon: string; n: number }>()
  for (const f of n.facilities) {
    if (f.type === 'landmark') continue
    const icon = facilityIcon(f.type, f.icon)
    if (!icon) continue
    const c = count.get(icon) ?? { icon, n: 0 }
    c.n++
    count.set(icon, c)
  }
  return [...count.values()].sort((a, b) => b.n - a.n)[0]?.icon ?? null
}

interface Box { x1: number; y1: number; x2: number; y2: number }
const overlap = (a: Box, b: Box): number => Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
/** 出口箭頭上的字（13px 粗體）大約多寬：「→ 」加每個字 13 */
export const outTextWidth = (label: string): number => ([...label].length + 1) * 13 + 6
const OUT_ROW = 16

/**
 * 區域地圖的座標：格子位置換成 SVG 座標、名字折行、連線的端點（從圓邊開始，不蓋住圓）、通往別區的出口箭頭。
 * 出口箭頭的字（0ih）：從圓的四個斜角（右上、右下、左上、左下）找一個不壓到別的圓、別的街區名字、◆數字、別的出口字的位置，
 * 同一個角被佔了就往外一行一行疊；圖的邊界照字放出去的範圍撐大（以前固定放右上，字壓在隔壁的圓上、或被圖的右邊切掉）。
 * 同一個圓通往同一區的只畫一個。方向（北南東西）寫在右欄的出口列。
 */
export function regionLayout(v: RegionView): RegionLayout {
  const pos = (n: { x: number; y: number }) => ({ cx: PAD + n.x * CELL + CELL / 2, cy: PAD + n.y * CELL + CELL / 2 })
  const nodes = v.nodes.map(n => ({ ...n, ...pos(n), r: n.kind === 'bridge' ? BRIDGE_R : NODE_R, label: wrapName(n.kind === 'bridge' ? n.name.split('（')[0]! : n.name), icon: nodeIcon(n), badge: n.sites + n.areas > 0 ? `◆${n.sites + n.areas}` : null }))
  const at = new Map(nodes.map(n => [n.id, n]))
  const edges = v.edges.flatMap(e => {
    const a = at.get(e.a)
    const b = at.get(e.b)
    if (!a || !b) return []
    const dx = b.cx - a.cx
    const dy = b.cy - a.cy
    const len = Math.hypot(dx, dy) || 1
    const [ux, uy] = [dx / len, dy / len]
    return [{ ...e, x1: a.cx + ux * a.r, y1: a.cy + uy * a.r, x2: b.cx - ux * b.r, y2: b.cy - uy * b.r, mx: (a.cx + b.cx) / 2, my: (a.cy + b.cy) / 2 }]
  })
  // 不能壓到的東西：每個圓（含外圈）、每個街區的名字、◆數字
  const fixed: Box[] = []
  for (const n of nodes) {
    fixed.push({ x1: n.cx - n.r - 4, y1: n.cy - n.r - 4, x2: n.cx + n.r + 4, y2: n.cy + n.r + 4 })
    const w = Math.max(...n.label.map(l => [...l].length)) * 14
    fixed.push({ x1: n.cx - w / 2 - 1, y1: n.cy + n.r + 3, x2: n.cx + w / 2 + 1, y2: n.cy + n.r + 18 + (n.label.length - 1) * 15 })
    if (n.badge) fixed.push({ x1: n.cx - n.r + 2 - [...n.badge].length * 9, y1: n.cy - n.r - 10, x2: n.cx - n.r + 4, y2: n.cy - n.r + 4 })
  }
  const placed: Box[] = []
  const seenOut = new Set<string>()
  type Out = RegionLayout['outs'][number]
  const outs: Out[] = v.outs.flatMap((o): Out[] => {
    const n = at.get(o.from)
    if (!n || seenOut.has(`${o.from}>${o.toDistrict}`)) return []
    seenOut.add(`${o.from}>${o.toDistrict}`)
    const label = `${o.toDistrictName}`
    const w = outTextWidth(label)
    const d = n.r * 0.72
    let best: { score: number; out: Out; box: Box } | null = null
    // 右上、右下、左上、左下；每一角往外一行一行疊（最多 6 行）
    for (let row = 0; row < 6 && (best === null || best.score > 0); row++) {
      for (const [sx, sy] of [[1, -1], [1, 1], [-1, -1], [-1, 1]] as const) {
        const ax = n.cx + sx * d
        const ay = n.cy + sy * d
        const lx = ax + sx * 10
        const ly = ay + sy * (10 + row * OUT_ROW)
        // 字的位置：線的終點外面（右邊的角字往右長，左邊的角字往左長）
        const tx = lx + sx * 3
        const ty = ly + 4
        const box: Box = sx > 0 ? { x1: tx - 1, y1: ty - 12, x2: tx + w, y2: ty + 4 } : { x1: tx - w, y1: ty - 12, x2: tx + 1, y2: ty + 4 }
        const score = [...fixed, ...placed].reduce((sum, f) => sum + overlap(box, f), 0) + row * 0.01
        if (best === null || score < best.score) best = { score, box, out: { ...o, x: lx, y: ly, ax, ay, lx, ly, tx, ty, anchor: sx > 0 ? 'start' : 'end', label } }
        if (best.score === 0) break
      }
    }
    placed.push(best!.box)
    return [best!.out]
  })
  // 圖的範圍：格子加四周，再照字放出去的地方撐大；多出來的部分整張圖往右下平移
  let minX = 0
  let minY = 0
  let maxX = PAD * 2 + Math.max(1, v.cols) * CELL
  let maxY = PAD * 2 + Math.max(1, v.rows) * CELL
  for (const b of placed) { minX = Math.min(minX, b.x1 - 6); minY = Math.min(minY, b.y1 - 6); maxX = Math.max(maxX, b.x2 + 6); maxY = Math.max(maxY, b.y2 + 6) }
  const ox = -minX
  const oy = -minY
  if (ox === 0 && oy === 0) return { width: maxX, height: maxY, nodes, edges, outs }
  const sh = (o: Out): Out => ({ ...o, x: o.x + ox, y: o.y + oy, ax: o.ax + ox, ay: o.ay + oy, lx: o.lx + ox, ly: o.ly + oy, tx: o.tx + ox, ty: o.ty + oy })
  return {
    width: maxX + ox, height: maxY + oy,
    nodes: nodes.map(n => ({ ...n, cx: n.cx + ox, cy: n.cy + oy })),
    edges: edges.map(e => ({ ...e, x1: e.x1 + ox, y1: e.y1 + oy, x2: e.x2 + ox, y2: e.y2 + oy, mx: e.mx + ox, my: e.my + oy })),
    outs: outs.map(sh),
  }
}

/** 方向的字 */
export const DIR_NAME: Record<RegionDir, string> = { N: '北', S: '南', E: '東', W: '西' }

/** 一個街區的出口列（右欄用）：跟隔壁怎麼接（方向、上下層）、通往別區 */
export function exitsOfNode(v: RegionView, id: string): Array<{ to: string; toName: string; how: string; district: string | null; closed: string | null }> {
  const name = new Map(v.nodes.map(n => [n.id, n.name]))
  const list: Array<{ to: string; toName: string; how: string; district: string | null; closed: string | null }> = []
  for (const e of v.edges) {
    if (e.a !== id && e.b !== id) continue
    const other = e.a === id ? e.b : e.a
    const dir = e.dir === null ? null : e.a === id ? e.dir : (e.dir === 'N' ? 'S' : e.dir === 'S' ? 'N' : e.dir === 'E' ? 'W' : 'E')
    list.push({ to: other, toName: name.get(other) ?? other, how: dir ? `${DIR_NAME[dir]}邊` : e.vertical ? '上下層' : '出口', district: null, closed: e.closed })
  }
  for (const o of v.outs) if (o.from === id) list.push({ to: o.to, toName: o.toName, how: o.dir ? `${DIR_NAME[o.dir]}邊・通往${o.toDistrictName}` : `通往${o.toDistrictName}`, district: o.toDistrict, closed: o.closed })
  return list
}

// ---- 城市頁：路網 ----

/** 線的顏色（tokens.css 的 --ln-*）：同一種線的第 n 條換下一個顏色（地鐵有兩條：紅線、櫻線） */
const LINE_COLORS: Record<string, string[]> = {
  metro: ['var(--ln-red)', 'var(--ln-sakura)'], light_rail: ['var(--ln-rail)'], bus: ['var(--ln-bus)'], ferry: ['var(--ln-ferry)'],
}
export function lineColors(lines: Array<Pick<NetLine, 'id' | 'kind'>>): Record<string, string> {
  const seen: Record<string, number> = {}
  const out: Record<string, string> = {}
  for (const l of lines) {
    const pal = LINE_COLORS[l.kind] ?? ['var(--ink-2)']
    const n = seen[l.kind] ?? 0
    seen[l.kind] = n + 1
    out[l.id] = pal[n % pal.length]!
  }
  return out
}

/** 一條線的規則摘要（線別卡的小標籤）：只排字，數字與有沒有全是引擎的 */
export function lineFacts(l: NetLine): string[] {
  // 最少與最多一樣（巴士固定 20、渡輪固定 30）就寫一個數字，不寫「20～20 分」（0ih）
  const out = [`每站 ${l.minutes_per_stop} 分`, l.wait[0] === l.wait[1] ? `等車 ${l.wait[0]} 分` : `等車 ${l.wait[0]}～${l.wait[1]} 分`, `車資 ${l.fare.base}＋每站 ${l.fare.per_stop}`, `收${l.pay.map(p => (p === 'cred' ? '帳戶' : '現金')).join('、')}`]
  if (l.scan > 0) out.push(`進站掃橋 ${l.scan} 級`)
  if (l.nightStop) out.push('深夜停駛')
  if (l.loop) out.push('環線')
  return out
}

/**
 * 站名在選單與線卡上怎麼寫（0ih）：站名和區名一樣的（蜂巢、櫻町、玻璃岸）在選單裡看不出是哪一塊，補上街區名（「蜂巢・西棟（蜂巢站）」）；
 * 其他寫「區・站名」。同一塊街區同名的站引擎已經合成一筆。
 */
export function stationLabel(s: { name: string; districtName: string | null; blockName: string }): string {
  const d = s.districtName ?? ''
  if (d && s.name === d) return `${d}・${s.blockName}（${s.name}站）`
  return d ? `${d}・${s.name}` : s.name
}
/** 線卡上一站的名字：站名和區名一樣的補上街區名（輕軌的「蜂巢」站在西棟） */
export function stopLabel(s: { name: string; districtName: string | null; blockName: string }): string {
  return s.districtName && s.name === s.districtName ? `${s.name}（${s.blockName}）` : s.name
}

/** 路線建議每一段的一句話 */
export function legText(l: RouteLeg): string {
  if (l.kind === 'ride') return `搭${l.lineName}：${l.fromName} → ${l.toName}（${l.stops} 站・約 ${Math.round(l.minutes)} 分，含等車・C$${l.fare}）`
  // 同一塊街區、同名的站：同一個站的另一個月台，是換車
  if (l.blocks === 0 && l.fromName === l.toName) return `在${l.fromName}換車（走到另一個月台・約 ${l.minutes} 分）`
  return `走路：${l.fromName} → ${l.toName}（${l.blocks === 0 ? '同一個街區裡' : `${l.blocks} 個街區`}・約 ${l.minutes} 分）`
}

/** 線索◆的位置：落在街區圓的上緣偏右約 60 度，避開正上方的連線（90 度）和右上的出區箭頭（45 度）。回傳文字（置中）的座標。 */
export function leadMarkPos(n: { cx: number; cy: number; r: number }): { x: number; y: number } {
  return { x: n.cx + n.r * 0.5, y: n.cy - n.r * 0.87 - 3 }
}
