/**
 * 委託地圖的圖層整理（0ew-5；UI 7.4.5 節）：把引擎給的守衛、門、監視器、★ 整理成 GridMap 每一格的圖層。
 * 只整理，不算：視線的格子（sight）、巡邏的路線與下一步（route、next）、門開不開（locked、opened）都是引擎的視圖給的，
 * 這裡不重算視線、不推下一步、不判斷門鎖。
 */
import type { CellLayer } from '../components/GridMap.vue'

type Pt = readonly [number, number]
type PtLike = Pt | { x: number; y: number }

/** 守衛視圖用到的欄位（explore 的 GroupView 子集） */
export interface GuardLike {
  name: string
  members: ReadonlyArray<{
    post: string; sheet: string; at: PtLike; patrol: boolean; count: number
    sight: ReadonlyArray<PtLike>; route: ReadonlyArray<PtLike>; next: PtLike | null; nextZone: string | null
    seesYou: boolean; gone: boolean
  }>
}
export interface DoorLike { at: Pt; name: string; locked: boolean; opened: string | null }
export interface CameraLike { id: string; name: string; at: Pt; looped: boolean; controlled: boolean; zoneName?: string; seen?: boolean; cells?: ReadonlyArray<Pt> }

const xy = (p: PtLike): [number, number] => (Array.isArray(p) ? [p[0]!, p[1]!] : [(p as { x: number }).x, (p as { y: number }).y])
const key = (x: number, y: number): string => `${x},${y}`
const ARROW: Record<string, string> = { '1,0': '→', '-1,0': '←', '0,1': '↓', '0,-1': '↑' }

export interface LayerInput {
  /** 玩家站的那一張圖頁 */
  sheet: string
  guards: ReadonlyArray<GuardLike>
  /** 引擎的 cover：強攻時視線畫深一點（被看到就開打），潛行與交涉淡一點 */
  cover: string | null
  star: { sheet: string; at: Pt } | null
  flashStar?: boolean
  doors?: ReadonlyArray<DoorLike>
  cameras?: ReadonlyArray<CameraLike>
}

/** 一格一格的圖層：回傳 (x, y) → 圖層（沒有圖層的格子是 undefined） */
export function buildRunLayers(o: LayerInput): (x: number, y: number) => CellLayer | undefined {
  const map = new Map<string, CellLayer>()
  const at = (x: number, y: number): CellLayer => { const k = key(x, y); let l = map.get(k); if (!l) { l = {}; map.set(k, l) } return l }
  const depth: 'hard' | 'soft' = o.cover === 'assault' ? 'hard' : 'soft'
  for (const g of o.guards) {
    for (const m of g.members) {
      if (m.gone || m.sheet !== o.sheet) continue
      for (const p of m.sight) { const [x, y] = xy(p); const l = at(x, y); if (l.sight !== 'hard') l.sight = depth }
      for (const p of m.route) { const [x, y] = xy(p); at(x, y).route = true }
      if (m.next) {
        const [nx, ny] = xy(m.next); const [mx, my] = xy(m.at)
        const a = ARROW[`${Math.sign(nx - mx)},${Math.sign(ny - my)}`]
        if (a) at(mx, my).arrow = a
      }
    }
  }
  // 守衛本人（同一格好幾個人合成一個，寫「×N」）
  const posted = new Map<string, { count: number; patrol: boolean; title: string }>()
  for (const g of o.guards) {
    for (const m of g.members) {
      if (m.gone || m.sheet !== o.sheet) continue
      const [x, y] = xy(m.at)
      const k = key(x, y)
      const cur = posted.get(k)
      const line = `${g.name}（${m.patrol ? '巡邏' : '站崗'}${m.seesYou ? '・看到你了' : ''}）`
      posted.set(k, { count: (cur?.count ?? 0) + Math.max(1, m.count), patrol: (cur?.patrol ?? false) || m.patrol, title: cur ? `${cur.title}\n${line}` : line })
    }
  }
  for (const [k, v] of posted) { const [x, y] = k.split(',').map(Number) as [number, number]; at(x, y).guard = { label: '守', count: v.count, patrol: v.patrol, title: v.title } }
  if (o.star && o.star.sheet === o.sheet) { const l = at(o.star.at[0], o.star.at[1]); l.star = true; if (o.flashStar) l.flash = true }
  for (const d of o.doors ?? []) {
    const l = at(d.at[0], d.at[1])
    if (d.locked) { l.lock = 'locked'; l.lockTitle = `${d.name}：鎖著` } else { l.lock = 'open'; l.lockTitle = `${d.name}：${d.opened ?? '開著'}` }
  }
  for (const c of o.cameras ?? []) {
    if (c.seen === false) continue
    // 拍得到的整區（引擎給的 cells）畫黃色斜紋；迴圈或接管了的整區拿掉
    if (!c.looped && !c.controlled) for (const p of c.cells ?? []) at(p[0], p[1]).zone = true
    const l = at(c.at[0], c.at[1])
    l.camera = c.looped || c.controlled ? 'off' : 'on'
    l.cameraTitle = `${c.name}${c.zoneName ? `・${c.zoneName}` : ''}${c.looped ? '（已迴圈）' : c.controlled ? '（已接管）' : ''}`
  }
  return (x, y) => map.get(key(x, y))
}

/** 點的這一格是不是守衛站的（點了叫 askGuard）：回守衛成員的 post（G 的 id）；不是 null */
export function guardPostAt(guards: ReadonlyArray<GuardLike>, sheet: string, x: number, y: number): string | null {
  for (const g of guards) for (const m of g.members) {
    if (m.gone || m.sheet !== sheet) continue
    const [mx, my] = xy(m.at)
    if (mx === x && my === y) return m.post
  }
  return null
}
