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
  outs: Array<RegionOut & { x: number; y: number; ax: number; ay: number; anchor: 'start' | 'middle' | 'end'; label: string }>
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

/** 區域地圖的座標：格子位置換成 SVG 座標、名字折行、連線的端點（從圓邊開始，不蓋住圓）、通往別區的出口箭頭（同一邊的疊著排） */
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
  // 通往別區：從圓的右上角（斜 45 度）伸出去一小段，區名放在線的外面，同一個圓通往不同的區就一行一行往上疊（四邊的連線都是橫直的，斜角是空的）；
  // 同一個圓通往同一區的只畫一個。方向（北南東西）寫在右欄的出口列
  const used = new Map<string, number>()
  const seenOut = new Set<string>()
  const outs = v.outs.flatMap(o => {
    const n = at.get(o.from)
    if (!n || seenOut.has(`${o.from}>${o.toDistrict}`)) return []
    seenOut.add(`${o.from}>${o.toDistrict}`)
    const i = used.get(o.from) ?? 0
    used.set(o.from, i + 1)
    const d = n.r * 0.72
    const ax = n.cx + d
    const ay = n.cy - d
    const x = ax + 12
    const y = ay - 10 - i * 15
    return [{ ...o, x, y, ax, ay, anchor: 'start' as const, label: `${o.toDistrictName}` }]
  })
  return { width: PAD * 2 + Math.max(1, v.cols) * CELL, height: PAD * 2 + Math.max(1, v.rows) * CELL, nodes, edges, outs }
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
  const out = [`每站 ${l.minutes_per_stop} 分`, `等車 ${l.wait[0]}～${l.wait[1]} 分`, `車資 ${l.fare.base}＋每站 ${l.fare.per_stop}`, `收${l.pay.map(p => (p === 'cred' ? '帳戶' : '現金')).join('、')}`]
  if (l.scan > 0) out.push(`進站掃橋 ${l.scan} 級`)
  if (l.nightStop) out.push('深夜停駛')
  if (l.loop) out.push('環線')
  return out
}

/** 路線建議每一段的一句話 */
export function legText(l: RouteLeg): string {
  if (l.kind === 'ride') return `搭${l.lineName}：${l.fromName} → ${l.toName}（${l.stops} 站・約 ${Math.round(l.minutes)} 分，含等車・C$${l.fare}）`
  // 同一塊街區、同名的站：同一個站的另一個月台，是換車
  if (l.blocks === 0 && l.fromName === l.toName) return `在${l.fromName}換車（走到另一個月台・約 ${l.minutes} 分）`
  return `走路：${l.fromName} → ${l.toName}（${l.blocks === 0 ? '同一個街區裡' : `${l.blocks} 個街區`}・約 ${l.minutes} 分）`
}
