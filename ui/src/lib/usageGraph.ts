// 「用在哪」的圖（M7-ui-editor-graph；UI 15.2.3）。只做排版：引擎的 usageOf 給的資料（讀寫的旗標與計數器、引用、誰引用我）擺成
// 「左邊進來、中間這一筆、右邊出去」三欄的節點與連線。不算規則、不查世界；誰讀誰寫都是引擎算好的。純函式，有測試。
import type { EntryUsage, NameLinks } from '@engine/src'

export type GraphNodeType = 'flag' | 'counter' | 'entry' | 'missing' | 'more' | 'self'
export interface GraphNode {
  id: string
  side: 'left' | 'right' | 'center'
  type: GraphNodeType
  /** 第一行小字：旗標、計數器、種類的中文名 */
  tag: string
  /** 第二行：旗標與計數器的名字、那一筆的 id */
  label: string
  /** 完整的字（滑過去看） */
  title: string
  /** entry、missing：那一筆；flag、counter：名字 */
  kind?: string
  ref: string
  /** 這個旗標或計數器別處有沒有人寫（讀的才有意義）：false 標提醒 */
  unwritten?: boolean
  x: number
  y: number
  w: number
  h: number
}
export interface GraphEdge { id: string; from: string; to: string; warn: boolean }
export interface GraphLayout { width: number; height: number; nodes: GraphNode[]; edges: GraphEdge[] }

export interface GraphOptions {
  width: number
  /** 種類的中文名（沒有就用種類 id） */
  kindLabel: (kind: string) => string
  /** 每一側最多畫幾個節點，多的收成一個「還有 N 個」 */
  max?: number
}

const NODE_H = 42
const ROW_GAP = 8
const PAD = 8

/** 字的寬度估計（全形 11px、半形 6.4px），用來截字；不求準，截不到的整個字串放在 title。 */
export function fit(text: string, px: number, size = 11): string {
  const cjk = size, ascii = size * 0.58
  let used = 0
  let out = ''
  for (const ch of text) {
    const w = ch.charCodeAt(0) > 0x2e80 ? cjk : ascii
    if (used + w > px) return `${out}…`
    used += w
    out += ch
  }
  return text
}

interface Raw { type: GraphNodeType; tag: string; label: string; title: string; kind?: string; ref: string; unwritten?: boolean; warn: boolean }

const flagNode = (n: NameLinks, read: boolean): Raw => ({ type: 'flag', tag: '旗標', label: n.name, title: `旗標 ${n.name}`, ref: n.name, warn: read && n.writers.length === 0 })
const counterNode = (n: NameLinks, read: boolean): Raw => ({ type: 'counter', tag: '計數器', label: n.name, title: `計數器 ${n.name}`, ref: n.name, warn: read && n.writers.length === 0 })

/** 同一筆只畫一個節點（多個欄位引用它也是一個） */
function entries(list: Array<{ kind: string; id: string; exists?: boolean }>, kindLabel: GraphOptions['kindLabel']): Raw[] {
  const seen = new Set<string>()
  const out: Raw[] = []
  for (const r of list) {
    const key = `${r.kind}/${r.id}`
    if (seen.has(key)) continue
    seen.add(key)
    const missing = r.exists === false
    out.push({ type: missing ? 'missing' : 'entry', tag: `${kindLabel(r.kind)}${missing ? '（沒有）' : ''}`, label: r.id, title: `${kindLabel(r.kind)}・${r.id}${missing ? '（世界裡沒有這一筆）' : ''}`, kind: r.kind, ref: r.id, warn: missing })
  }
  return out
}

export function layoutUsage(u: EntryUsage, o: GraphOptions): GraphLayout {
  const max = o.max ?? 10
  const left: Raw[] = [
    ...u.reads.flags.map(n => flagNode(n, true)),
    ...u.reads.counters.map(n => counterNode(n, true)),
    ...entries(u.usedBy, o.kindLabel),
    ...entries(u.scheduledBy, o.kindLabel),
  ]
  // scheduledBy 與 usedBy 可能是同一筆：上面的 entries 各自去重，這裡合併
  const dedupe = (list: Raw[]): Raw[] => {
    const seen = new Set<string>()
    return list.filter(r => { const k = `${r.type}|${r.kind ?? ''}|${r.ref}`; if (seen.has(k)) return false; seen.add(k); return true })
  }
  const right: Raw[] = [
    ...u.writes.flags.map(n => flagNode(n, false)),
    ...u.writes.counters.map(n => counterNode(n, false)),
    ...entries(u.refs, o.kindLabel),
  ]
  const cut = (list: Raw[]): Raw[] => (list.length > max ? [...list.slice(0, max - 1), { type: 'more', tag: '還有', label: `${list.length - (max - 1)} 個`, title: `還有 ${list.length - (max - 1)} 個（看下面的清單）`, ref: '', warn: false }] : list)
  const L = cut(dedupe(left)), R = cut(dedupe(right))

  const width = Math.max(o.width, 260)
  const centerW = Math.min(150, Math.max(72, Math.round(width * 0.24)))
  const gap = Math.max(14, Math.round(width * 0.05))
  const sideW = Math.floor((width - centerW - 2 * gap - 2 * PAD) / 2)
  const rows = Math.max(L.length, R.length, 1)
  const height = PAD * 2 + rows * NODE_H + (rows - 1) * ROW_GAP
  const colY = (n: number, i: number): number => PAD + (height - 2 * PAD - (n * NODE_H + (n - 1) * ROW_GAP)) / 2 + i * (NODE_H + ROW_GAP)

  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []
  const chars = (w: number): number => w - 16
  const make = (r: Raw, side: 'left' | 'right', i: number, n: number): GraphNode => ({
    id: `${side}${i}`, side, type: r.type, tag: fit(r.tag, chars(sideW), 10), label: fit(r.label, chars(sideW)), title: r.title, ...(r.kind !== undefined ? { kind: r.kind } : {}), ref: r.ref,
    ...(r.type === 'flag' || r.type === 'counter' ? { unwritten: r.warn } : {}),
    x: side === 'left' ? PAD : width - PAD - sideW, y: colY(n, i), w: sideW, h: NODE_H,
  })
  const centerNode: GraphNode = {
    id: 'self', side: 'center', type: 'self', tag: fit(o.kindLabel(u.kind), chars(centerW), 10), label: fit(u.id, chars(centerW)), title: `${o.kindLabel(u.kind)}・${u.id}`, kind: u.kind, ref: u.id,
    x: Math.round((width - centerW) / 2), y: PAD + (height - 2 * PAD - 56) / 2, w: centerW, h: 56,
  }
  L.forEach((r, i) => { const nd = make(r, 'left', i, L.length); nodes.push(nd); if (r.type !== 'more') edges.push({ id: `e-${nd.id}`, from: nd.id, to: 'self', warn: r.warn }) })
  R.forEach((r, i) => { const nd = make(r, 'right', i, R.length); nodes.push(nd); if (r.type !== 'more') edges.push({ id: `e-${nd.id}`, from: 'self', to: nd.id, warn: r.warn }) })
  nodes.push(centerNode)
  return { width, height, nodes, edges }
}

/** 連線的路徑：從出發節點的右邊到目的節點的左邊的一條曲線（左邊的節點連到中間，中間連到右邊的節點，所以一律是右出左入）。 */
export function edgePath(a: GraphNode, b: GraphNode): string {
  const x0 = a.x + a.w, y0 = a.y + a.h / 2
  const x1 = b.x, y1 = b.y + b.h / 2
  const mx = (x0 + x1) / 2
  return `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`
}
