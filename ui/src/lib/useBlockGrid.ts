import { computed } from 'vue'
import type { CellView, MapToken } from '../components/GridMap.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { foggedGoal, markerLayout, markersOf } from './questView'
import { cellInfo, facilityIcons, fogOf } from './worldView'
import { gridTokens, personCells } from './peopleView'

/**
 * 現在這一塊街區的格子地圖資料（引擎的 gridView 與 worldView 整理成 GridMap 吃的樣子）：
 * 主畫面左上的固定視窗用（沒有放大地圖的模式，使用者 2026-12-06）。
 * 這裡只整理與畫，不判斷：每一格是什麼、看不看得到、人站哪、任務標記放哪都是引擎給的；走路交給引擎的 world.walk。
 */
export function useBlockGrid() {
  const e = useEngine()
  const ui = useUi()
  const w = computed(() => e.world.view())
  const grid = computed(() => e.world.grid())
  const icons = computed(() => facilityIcons(e.world.entry('block', w.value.block?.id ?? '')))
  /** 任務標記：問引擎（store 的 markerSet），位置是引擎給的 at，對位在 lib/questView 的 markerLayout；地圖元件只畫 */
  const qLayout = computed(() => markerLayout(markersOf(e.quest.markerSet()), e.world.mapKey(), grid.value?.people ?? []))
  /** 地圖上的人（引擎的 gridView().people，只有看得到的）：同一格整理成一個，位置不由畫面挑 */
  const pCells = computed(() => personCells(grid.value?.people ?? []))
  const pAt = computed(() => Object.fromEntries(pCells.value.map(c => [`${c.x},${c.y}`, c])))
  const fog = (x: number, y: number) => (grid.value ? fogOf(x, y, grid.value) : 'hidden')
  const baseCell = (x: number, y: number): CellView => {
    if (!grid.value) return { kind: 'void' }
    const v = cellInfo(x, y, grid.value, w.value, icons.value)
    const ppl = pAt.value[`${x},${y}`]
    return ppl && fog(x, y) !== 'hidden' ? { ...v, title: [v.title, `人：${ppl.members.map(m => m.name).join('、')}`].filter(Boolean).join('\n') } : v
  }
  /** 線索標記（0cs-2D）：問引擎（store 的 leads.markers）已知、還沒做的線索，位置是引擎給的 cell；地圖元件只畫 */
  const leadAt = computed(() => Object.fromEntries(e.leads.markers().map(m => [`${m.cell[0]},${m.cell[1]}`, m.hint])))
  /** 同一格有任務標記時，任務圖示蓋過設施、出口、人的圖示；被蓋住的名字退到格子說明（長按）的後面 */
  function cellView(x: number, y: number): CellView {
    const b0 = baseCell(x, y)
    const hint = leadAt.value[`${x},${y}`]
    const base: CellView = hint !== undefined && fog(x, y) !== 'hidden' ? { ...b0, lead: { hint }, title: [`線索：${hint}`, ...(b0.title ? [b0.title] : [])].join('\n') } : b0
    const q = qLayout.value.cells[`${x},${y}`]
    if (!q) return base
    if (fog(x, y) === 'hidden') return foggedGoal(q) ?? base
    return { ...base, quest: { icon: q.icon, count: q.count, urgent: q.urgent }, title: [...q.items.map(m => `${m.role === 'start' ? '開頭' : '接著'}：${m.title}`), ...(base.title ? [base.title] : [])].join('\n') }
  }
  /** 棋子：人（同一格一個、多於一人加角標、相鄰的加細框）先畫，主角最後畫在上面（lib/peopleView 的 gridTokens） */
  const tokens = computed<MapToken[]>(() => (grid.value ? gridTokens(grid.value.people, grid.value.at) : []))
  /** 主角在整張地圖上的格子（視窗跟著它捲動；引擎的 gridView.at） */
  const me = computed(() => (grid.value ? { x: grid.value.at[0], y: grid.value.at[1] } : null))
  /** 走：一個方向或一個目的地交給引擎（碰到事情它會停）；被擋下把引擎的原因放提示列。回傳有沒有走成 */
  function walk(to: [number, number] | 'north' | 'south' | 'east' | 'west'): boolean {
    const r = e.world.walk(to)
    if (!r.ok) { ui.toast(r.reason ?? '現在走不了。', 'warn'); return false }
    return true
  }
  return { w, grid, icons, qLayout, pCells, pAt, fog, baseCell, cellView, tokens, me, walk }
}
