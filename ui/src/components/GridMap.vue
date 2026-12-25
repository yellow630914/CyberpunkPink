
<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'
import type { Point } from '../data/types'
import Icon from './Icon.vue'
import { useUi } from '../stores/ui'
import { EDGE_SLACK, fitRows, fitSpan, viewStart } from '../lib/mapViewport'
import { labelSpot } from '../lib/areaLabel'
import { isTouch, withKey } from '../lib/breakpoints'
import { eatClick } from '../lib/pressTip'

/**
 * 共用的格子地圖（UI 規則 3、4）：街區、家園、子網、要地與任務區域都用它。
 * 地圖本身不懂規則：每一格長什麼樣子由 cell() 決定，迷霧由 fog() 決定，
 * 佔好幾格的東西（家具、設施）是 objects，會走動的人是 tokens。點格子發出 cell 事件，由畫面決定要做什麼。
 */
/** 任務標記（優先度高於設施、出口、人的圖示）：這一格畫哪個圖示、幾條線、緊不緊；位置與狀態由畫面照引擎的標記視圖整理好交進來，地圖只畫 */
export interface CellQuest { icon: 'start' | 'report'; count: number; urgent: boolean }
export interface CellView { kind: string; icon?: string; label?: string; tint?: string; title?: string; mark?: string; /** 設施名字的第一個字（0lj-G） */ glyph?: string; quest?: CellQuest; /** 線索標記（0cs-2D）：這一格有已知、還沒做的線索；字是引擎的 hint */ lead?: { hint: string }; used?: boolean; dim?: boolean }
/**
 * 委託副本地圖的圖層（0ew-5；UI 7.4.5 節）：守衛、視線、巡邏路線與下一步、★、門的鎖、監視器。
 * 每一項都是畫面從引擎的 guardView／doorView／goalAt／cameras 整理好的，地圖不算（lib/runLayers.ts）。
 */
export interface CellLayer {
  sight?: 'hard' | 'soft'
  guard?: { label: string; count: number; patrol: boolean; title: string }
  route?: boolean
  arrow?: string
  star?: boolean
  flash?: boolean
  lock?: 'locked' | 'open'
  lockTitle?: string
  camera?: 'on' | 'off'
  cameraTitle?: string
  /** 監視器拍得到的區塊（黃色斜紋；迴圈或接管了的整區不給；0h8） */
  zone?: boolean
  /** 選路預覽的入口（E）；hot 是滑過那條路時亮起來 */
  entry?: { label: string; hot: boolean; title: string }
}
export type FogState = 'hidden' | 'seen' | 'visible'
export interface MapObject { id: string; x: number; y: number; w: number; h: number; label: string; icon?: string; rot?: number; selected?: boolean; ghost?: 'ok' | 'bad'; tone?: string; title?: string }
/**
 * 地圖上的棋子。人（引擎的 gridView().people，lib/peopleView 的 personCells 整理）：`person` 是 true，點它等於點那一格；
 * `count` 是這一格的人數角標（同一格好幾個人畫一個加角標；主角和人同一格時主角畫在上面、count 是那一格的人數）；
 * `near` 是引擎說相鄰（現在能說話）的，加一圈細框。位置換了（時段換了）有位移動畫，prefers-reduced-motion 時不做。
 */
export interface MapToken { id: string; x: number; y: number; label: string; kind: 'me' | 'npc' | 'ally' | 'enemy' | 'visitor' | 'resident' | 'staff'; title?: string; person?: boolean; count?: number; near?: boolean }
/** 房間或區域的標籤；帶 w、h 時畫出外框（家園：引擎 roomsView 的 rects） */
export interface MapArea { id: string; x: number; y: number; w?: number; h?: number; label: string; sub?: string; color?: string }

const props = withDefaults(defineProps<{
  w: number
  h: number
  cell: (x: number, y: number) => CellView
  fog?: (x: number, y: number) => FogState
  /** 圖層（只有委託地圖給；沒給就沒有任何圖層，街區、家園、子網不受影響） */
  layer?: (x: number, y: number) => CellLayer | undefined
  objects?: MapObject[]
  tokens?: MapToken[]
  areas?: MapArea[]
  path?: Point[]
  maxCell?: number
  label: string
  /** 螢幕上的方向鈕（↑↓←→ 與 E）；預設顯示 */
  pad?: boolean
  /** 方向鈕中間那顆的字（預設「E」；用手指點的畫面是「互動」） */
  padLabel?: string
  /**
   * 固定視窗（M7-ui-gridmap-viewport）：地圖比視窗大時只畫視窗裡的格子（多畫外面一圈，捲動時滑進來），視窗跟著 center 捲動，
   * center 盡量在中間、靠邊貼邊不留空白；地圖比視窗小的那一邊照原樣整張置中顯示、不放大。沒給 viewport 就畫整張（家園、子網、地點不受影響）。
   * 事件的座標（cell、hover、press、path）一律是整張地圖的座標。
   */
  viewport?: { w: number; h: number }
  center?: Point | null
  /** 地圖比視窗大幾格以內就整邊都畫（lib/mapViewport）；格子不能再縮小的地圖（手機的家園）給 0 */
  slack?: number
  /** 指路要標的那一格（lib/wayView）：在視窗裡畫粗框，在視窗外就在邊上畫一個箭頭指過去；還沒探索到就在離它最近的、看過的格子上畫箭頭，黑格上不畫 */
  way?: Point | null
  /** 登記成這一頁可以走的地圖（鍵盤）；對話框裡的第二張圖不登記（預設登記） */
  keys?: boolean
  /** 整張圖的高度上限（CSS 長度，例：「70dvh」）：寬度跟著縮，圖不會高過對話框 */
  fitHeight?: string
  /** 有方向鍵的畫面（手機與觸控）：地圖加整組方向鍵要在捲動區的一頁裡看得到，放不下就縮小、再不夠就少畫幾列、跟著 center 捲動（lib/mapViewport 的 fitRows） */
  fitView?: boolean
}>(), { objects: () => [], tokens: () => [], areas: () => [], path: () => [], maxCell: 56, pad: true, padLabel: () => (isTouch() ? '互動' : 'E'), keys: true, slack: EDGE_SLACK })

const emit = defineEmits<{ (e: 'cell', p: Point): void; (e: 'object', id: string): void; (e: 'hover', p: Point | null): void; (e: 'press', p: Point): void; (e: 'step', d: Point): void; (e: 'enter'): void }>()
/**
 * 鍵盤：這張地圖掛上時登記成這一頁的「可以走的地圖」（stores/ui 的 mover），
 * 全域的方向鍵、WASD 走一格（step），E 和腳下的東西互動（enter），不必先點地圖（App.vue 分派，lib/keys.ts）。
 */
const ui = useUi()
const mover = { step: (d: Point) => emit('step', d), interact: () => emit('enter') }
onMounted(() => { if (props.keys) ui.setMover(mover) })
onBeforeUnmount(() => { if (ui.mover === mover) ui.setMover(null) })
const PAD: Array<{ d: Point; t: string; a: string; c: string }> = [
  { d: { x: 0, y: -1 }, t: '↑', a: withKey('往上走一格', '↑ 或 W'), c: 'u' },
  { d: { x: -1, y: 0 }, t: '←', a: withKey('往左走一格', '← 或 A'), c: 'l' },
  { d: { x: 1, y: 0 }, t: '→', a: withKey('往右走一格', '→ 或 D'), c: 'r' },
  { d: { x: 0, y: 1 }, t: '↓', a: withKey('往下走一格', '↓ 或 S'), c: 'dn' },
]

/** 視窗：vw × vh 格（小地圖是整張），原點 (ox, oy) 是左上那一格；沒給 viewport 就是整張、原點 0,0 */
const clampTo = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** fitView 量到的地方（px）：放地圖的寬與高；還沒量、或沒有方向鍵是 0（不限制） */
const room = ref({ w: 0, h: 0 })
const base = computed(() => {
  const v = props.viewport
  return v ? { vw: fitSpan(props.w, Math.max(1, Math.floor(v.w)), props.slack), vh: fitSpan(props.h, Math.max(1, Math.floor(v.h)), props.slack) } : { vw: props.w, vh: props.h }
})
const fit = computed(() => fitRows(base.value.vw, base.value.vh, props.maxCell, room.value.w, room.value.h))
const vp = computed(() => {
  const { vw } = base.value, vh = fit.value.rows
  if (!props.viewport && vh === props.h) return { on: false, vw, vh, ox: 0, oy: 0 }
  const c = props.center ?? { x: Math.floor(props.w / 2), y: Math.floor(props.h / 2) }
  return { on: true, vw, vh, ox: viewStart(c.x, props.w, vw), oy: viewStart(c.y, props.h, vh) }
})
/** 要畫的範圍：視窗外多一圈（捲動時滑進來） */
const span = computed(() => {
  const { on, ox, oy, vw, vh } = vp.value
  if (!on) return { x0: 0, y0: 0, x1: props.w, y1: props.h }
  return { x0: Math.max(0, ox - 1), y0: Math.max(0, oy - 1), x1: Math.min(props.w, ox + vw + 1), y1: Math.min(props.h, oy + vh + 1) }
})
const inSpan = (x: number, y: number) => x >= span.value.x0 && x < span.value.x1 && y >= span.value.y0 && y < span.value.y1
const cells = computed(() => {
  const out: Array<{ x: number; y: number; v: CellView; f: FogState; l: CellLayer | undefined }> = []
  const s = span.value
  for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) out.push({ x, y, v: props.cell(x, y), f: props.fog ? props.fog(x, y) : 'visible', l: props.layer ? props.layer(x, y) : undefined })
  return out
})
const glyphCells = computed(() => cells.value.filter(c => c.v.glyph && c.f !== 'hidden'))
const fogAt = (x: number, y: number) => (props.fog ? props.fog(x, y) : 'visible')
const pathSet = computed(() => new Set(props.path.map(p => `${p.x},${p.y}`)))
/** 家具佔的格子放不放得下圖示加名字（fix-v016 L9 ⑭）：佔一格的只畫圖示（名字在長按／滑過的說明與唸稿），窄到一格寬或一格高的縮圖示、拿掉內距 */
const objFit = (o: MapObject): '' | 'one' | 'slim' => (Math.min(o.w, o.h) > 1 ? '' : Math.max(o.w, o.h) > 1 ? 'slim' : 'one')
const visObjects = computed(() => props.objects.filter(o => {
  if (vp.value.on && (o.x + o.w <= span.value.x0 || o.x >= span.value.x1 || o.y + o.h <= span.value.y0 || o.y >= span.value.y1)) return false
  for (let dy = 0; dy < o.h; dy++) for (let dx = 0; dx < o.w; dx++) if (fogAt(o.x + dx, o.y + dy) !== 'hidden') return true
  return false
}))
/** 量到的一格邊長（px）、每個房間標籤的寬高（px）；還沒量是 0／沒有（標籤照原樣放左上角） */
const cellPx = ref(0)
const tagSize = ref<Record<string, { w: number; h: number }>>({})
/** 圖示的大小（px）：下面 .obj 的 Icon 用的上限 */
const ICON_PX = 26
/** 房間名寫在左上角，讓開家具的圖示（lib/areaLabel）；那一角捲出視窗、房間還看得到的，貼著視窗的邊寫 */
const areaTags = computed(() => {
  const { on, ox, oy, vw, vh } = vp.value
  return props.areas.flatMap((a) => {
    const r = { x: a.x, y: a.y, w: a.w ?? 1, h: a.h ?? 1 }
    if (on) {
      if (r.x + r.w <= ox || r.x >= ox + vw || r.y + r.h <= oy || r.y >= oy + vh) return []
      const x = Math.max(ox, r.x), y = Math.max(oy, r.y)
      Object.assign(r, { x, y, w: Math.min(ox + vw, r.x + r.w) - x, h: Math.min(oy + vh, r.y + r.h) - y })
    }
    const size = tagSize.value[a.id], px = cellPx.value
    if (!size || !px || !a.w || !props.objects.length) return [{ a, x: r.x, y: r.y }]
    const { x, y } = labelSpot(r, { w: size.w / px, h: size.h / px }, props.objects.filter((o) => !o.ghost), ICON_PX / px)
    return [{ a, x, y }]
  })
})
/** 名字放不下的家具（有圖示的才收；fix-v016 S7 續）：只畫圖示，名字在說明與唸稿裡，不切成「和室…」 */
const tight = ref<ReadonlySet<string>>(new Set())
const visTokens = computed(() => props.tokens.filter(t => inSpan(t.x, t.y) && (t.kind === 'me' || fogAt(t.x, t.y) === 'visible')))
const box = (x: number, y: number, w = 1, h = 1) => ({ left: `${((x - vp.value.ox) / vp.value.vw) * 100}%`, top: `${((y - vp.value.oy) / vp.value.vh) * 100}%`, width: `${(w / vp.value.vw) * 100}%`, height: `${(h / vp.value.vh) * 100}%` })
/**
 * 棋子的位置（0dj，接 0df 的格子）：left／top 固定在左上角（CSS），寬高是一格，位置用 transform 平移自己寬高的幾倍（往右 x − ox 格、往下 y − oy 格）。
 * 走一步、視窗捲動時只改 transform，120 ms 的位移動畫由合成器做；以前 transition left／top，動畫的每一幀都要重算樣式、重新排版。
 * 停下來的位置和 box 的 left = (x − ox) / vw 一樣（一格的寬是 1 / vw，平移 (x − ox) 格就是 (x − ox) / vw）。
 */
const tokBox = (x: number, y: number) => ({ width: `${(1 / vp.value.vw) * 100}%`, height: `${(1 / vp.value.vh) * 100}%`, transform: `translate(${(x - vp.value.ox) * 100}%, ${(y - vp.value.oy) * 100}%)` })
/** 視窗模式下的格子：絕對定位（位置跟著原點變，transition 滑動）；縫隙照原本的 gap */
const cellBox = (x: number, y: number) => vp.value.on
  ? { left: `calc(${(x / props.w) * 100}% + var(--space-1) / 2)`, top: `calc(${(y / props.h) * 100}% + var(--space-1) / 2)`, width: `calc(${100 / props.w}% - var(--space-1))`, height: `calc(${100 / props.h}% - var(--space-1))` }
  : undefined
/**
 * 視窗模式的捲動（0df）：格子的位置固定在「整張地圖」的座標上，捲動只改這一層的 transform（由合成器做動畫）；
 * 以前每個格子各自 transition left／top，主角走一步、捲動那 120 ms 每一幀都要重算上百個元素的樣式（約 225 個，每步 15～35 ms）。
 * 這一層的寬高是整張地圖占視窗的幾倍，平移的百分比是自己的寬高，所以 -ox / w 就是往左捲 ox 格。沒給 viewport 時不是一層（display: contents），格子還是 .gm 的格線子項。
 */
const panStyle = computed(() => {
  const v = vp.value
  if (!v.on) return undefined
  return { width: `${(props.w / v.vw) * 100}%`, height: `${(props.h / v.vh) * 100}%`, transform: `translate(${(-v.ox / props.w) * 100}%, ${(-v.oy / props.h) * 100}%)` }
})
/** 指路的記號：目標看得到又在視窗裡就是它自己；在視窗外夾到邊上，還沒探索到（霧裡）是視窗裡離它最近的、看過的格子。arrow 是指過去的方向（八方） */
const ARROW = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗']
const wayMark = computed(() => {
  const p = props.way
  if (!p) return null
  const { ox, oy, vw, vh } = vp.value
  let to = { x: clampTo(p.x, ox, ox + vw - 1), y: clampTo(p.y, oy, oy + vh - 1) }
  if (fogAt(p.x, p.y) === 'hidden') {
    let best = Infinity
    for (let y = oy; y < oy + vh; y++) for (let x = ox; x < ox + vw; x++) {
      const d = (x - p.x) ** 2 + (y - p.y) ** 2
      if (d < best && fogAt(x, y) !== 'hidden') { best = d; to = { x, y } }
    }
    if (best === Infinity) return null
  }
  const dx = p.x - to.x, dy = p.y - to.y
  return { ...to, arrow: dx || dy ? ARROW[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]! : '' }
})
const wrapMax = computed(() => {
  const px = vp.value.vw * props.maxCell + 'px'
  const cap = props.fitHeight ?? (fit.value.maxHeight === null ? undefined : `${Math.floor(fit.value.maxHeight)}px`)
  return cap ? `min(${px}, calc((${cap}) * ${vp.value.vw} / ${vp.value.vh}))` : px
})

/**
 * 視窗模式下 .gm 是 overflow: hidden，但瀏覽器照樣會為了讓聚焦（Tab 到視窗外一圈的棋子）、點擊、搜尋的東西「看得到」而把它捲動；
 * 捲了之後視窗的第一列、第一欄被推出去（頂端的化身被裁、左邊的格子點不到；0ip-B）。視窗位置只由 center 決定（原點 ox, oy），這裡一發現被捲就捲回 0，
 * 樣式另外用 overflow: clip（不能被程式或聚焦捲動；不支援的瀏覽器退回 hidden 加這個處理）。
 */
const gm = ref<HTMLElement | null>(null)
const wrap = ref<HTMLElement | null>(null)
/** 往上找會捲動的那一層（地圖那一欄的捲動區） */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
  return document.documentElement
}
let scroller: HTMLElement | null = null
/** 方向鍵底下留的空（px） */
const FIT_FOOT = 8
function measureRoom() {
  const el = wrap.value, grid = gm.value, pad = el?.querySelector<HTMLElement>(':scope > .pad')
  if (!props.fitView || !el || !grid || !el.parentElement || grid.offsetWidth === 0) return
  scroller ??= scrollerOf(el)
  const g = grid.getBoundingClientRect(), p = pad?.getBoundingClientRect(), hasPad = !!p && p.height > 0
  // 手機橫放：這一層是 display: contents，地圖、方向鍵、說明並排（base.css 的 .mapfit）；高度只看地圖自己，寬度扣掉方向鍵與說明那一欄（--map-side）
  const style = getComputedStyle(el), beside = style.display === 'contents'
  const box = getComputedStyle(el.parentElement)
  const w = el.parentElement.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight) - (beside ? (hasPad ? p.width : 0) + (parseFloat(style.getPropertyValue('--map-side')) || 0) : 0)
  const top = g.top - scroller.getBoundingClientRect().top + scroller.scrollTop
  const h = Math.max(1, Math.floor(scroller.clientHeight - top - (hasPad && !beside ? p.bottom - g.bottom : 0) - FIT_FOOT))
  if (Math.abs(h - room.value.h) > 1 || Math.abs(w - room.value.w) > 1) room.value = { w, h }
}
/** 量字：家具的名字放不放得下、房間標籤多大（只有家園的地圖有這兩種） */
function measureLabels() {
  const grid = gm.value
  if (!grid || grid.clientWidth === 0 || (!props.areas.length && !props.objects.length)) return
  const px = grid.clientWidth / vp.value.vw
  if (Math.abs(px - cellPx.value) > 0.5) cellPx.value = px
  const sizes: Record<string, { w: number; h: number }> = {}
  for (const el of grid.querySelectorAll<HTMLElement>('.area[data-area]')) sizes[el.dataset.area!] = { w: el.offsetWidth + AREA_GAP, h: el.offsetHeight + AREA_GAP }
  if (JSON.stringify(sizes) !== JSON.stringify(tagSize.value)) tagSize.value = sizes
  const off = new Set<string>()
  for (const el of grid.querySelectorAll<HTMLElement>('.obj .ol[data-fit]')) {
    const o = el.parentElement!
    if (el.scrollWidth > o.clientWidth || el.offsetHeight + ICON_LEAST > o.clientHeight) off.add(el.dataset.fit!)
  }
  if ([...off].join() !== [...tight.value].join()) tight.value = off
}
/** 標籤四周的空（.area 的 margin，兩邊合計，px）；家具裡圖示至少要的高（px） */
const AREA_GAP = 4
const ICON_LEAST = 14
const measure = () => { measureRoom(); measureLabels() }
let sizes: ResizeObserver | null = null
onMounted(() => {
  if (!wrap.value || typeof ResizeObserver === 'undefined') return
  scroller = props.fitView ? scrollerOf(wrap.value) : null
  sizes = new ResizeObserver(measure)
  for (const el of [wrap.value, wrap.value.parentElement, scroller]) if (el) sizes.observe(el)
  measure()
})
onUpdated(measureLabels)
onBeforeUnmount(() => sizes?.disconnect())
function resetScroll() {
  const el = gm.value
  if (el && vp.value.on && (el.scrollTop !== 0 || el.scrollLeft !== 0)) { el.scrollTop = 0; el.scrollLeft = 0 }
}

function pick(e: MouseEvent) {
  const t = (e.target as HTMLElement).closest('[data-x]') as HTMLElement | null
  if (!t) return
  emit('cell', { x: Number(t.dataset.x), y: Number(t.dataset.y) })
}
/** 長按（手機沒有滑鼠停留）：停在同一格 450ms 發出 press，由畫面決定顯示什麼（任務圖示蓋住的東西在這裡看得到）；放開不算點擊，也不會點到剛彈出來的說明 */
/** 畫面自己接了 press（主畫面的地圖）：格子上的長按歸它，共用的說明小窗（lib/pressTip）不插手 */
const ownPress = getCurrentInstance()?.vnode.props?.onPress ? '' : undefined
let pressTimer: ReturnType<typeof setTimeout> | null = null
function down(e: PointerEvent) {
  const t = (e.target as HTMLElement).closest('[data-x]') as HTMLElement | null
  if (!t) return
  const p = { x: Number(t.dataset.x), y: Number(t.dataset.y) }
  pressTimer = setTimeout(() => { pressTimer = null; eatClick(); emit('press', p) }, 450)
}
function up() { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null } }
function over(e: MouseEvent) {
  const t = (e.target as HTMLElement).closest('[data-x]') as HTMLElement | null
  emit('hover', t ? { x: Number(t.dataset.x), y: Number(t.dataset.y) } : null)
}
</script>

<template>
  <div ref="wrap" class="gm-wrap" data-judge-free :class="{ fitv: fitView }" :style="{ '--gm-max': wrapMax, '--gm-ratio': vp.vw / vp.vh, '--gm-room': room.w ? `${room.w}px` : undefined }" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight W A S D E" :aria-label="`${label}：方向鍵或 WASD 走一格，E 互動`">
    <div ref="gm" class="gm" :class="{ vp: vp.on }" role="grid" :aria-label="label" :data-viewport="vp.on ? `${vp.ox},${vp.oy},${vp.vw},${vp.vh}` : undefined" :style="{ aspectRatio: `${vp.vw} / ${vp.vh}`, gridTemplateColumns: `repeat(${vp.vw}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${vp.vh}, minmax(0, 1fr))` }" @click="pick" @scroll="resetScroll" @pointerdown="down" @pointerup="up" @pointercancel="up" @pointerleave="up" @contextmenu.prevent="up" @mousemove="over" @mouseleave="emit('hover', null)">
      <div class="pan" :class="{ flat: !vp.on }" :style="panStyle" :data-press-own="ownPress">
      <div v-for="c in cells" :key="c.x + ',' + c.y" class="c" role="gridcell" :class="['k-' + c.v.kind, 'f-' + c.f, { path: pathSet.has(c.x + ',' + c.y), 'has-q': !!c.v.quest, used: !!c.v.used, dim: !!c.v.dim }]" :style="{ ...(c.v.tint && c.f !== 'hidden' ? { '--tint': c.v.tint } : {}), ...cellBox(c.x, c.y) }" :data-x="c.x" :data-y="c.y" :title="c.f !== 'hidden' || c.v.quest ? c.v.title : undefined">
        <template v-if="c.f !== 'hidden'">
          <Icon v-if="c.v.icon && !c.v.quest" :id="c.v.icon" size="78%" fit class="ci" />
          <span v-if="c.v.mark && !c.v.quest && !c.l?.lock" class="mk">{{ c.v.mark }}</span>
          <template v-if="c.l">
            <i v-if="c.l.sight" class="ly-sight" :class="c.l.sight" data-layer="sight" aria-hidden="true" />
            <i v-if="c.l.zone" class="ly-zone" data-layer="zone" aria-hidden="true" />
            <i v-if="c.l.route" class="ly-route" data-layer="route" aria-hidden="true" />
            <span v-if="c.l.entry" class="ly-entry" :class="{ hot: c.l.entry.hot }" data-layer="entry" :title="c.l.entry.title">{{ c.l.entry.label }}</span>
            <span v-if="c.l.camera" class="ly-cam" :class="c.l.camera" data-layer="camera" :title="c.l.cameraTitle">監</span>
            <span v-if="c.l.lock" class="ly-lock" :class="c.l.lock" data-layer="lock" :title="c.l.lockTitle">{{ c.l.lock === 'locked' ? '鎖' : '開' }}</span>
            <span v-if="c.l.arrow" class="ly-arrow" data-layer="arrow" aria-hidden="true">{{ c.l.arrow }}</span>
            <span v-if="c.l.star" class="ly-star" :class="{ flash: c.l.flash }" data-layer="star" title="目標">★</span>
            <span v-if="c.l.guard && c.f === 'visible'" class="ly-guard" :class="{ patrol: c.l.guard.patrol }" data-layer="guard" :title="c.l.guard.title">{{ c.l.guard.label }}<b v-if="c.l.guard.count > 1">×{{ c.l.guard.count }}</b></span>
          </template>
          <span v-if="c.v.lead" class="lm" data-lead-mark :title="c.v.lead.hint" aria-label="線索"><i aria-hidden="true">◆</i></span>
          <span v-if="c.v.quest" class="qm" :class="['q-' + c.v.quest.icon, { urgent: c.v.quest.urgent }]" data-quest-mark :data-quest-icon="c.v.quest.icon" :data-quest-count="c.v.quest.count"><i aria-hidden="true">{{ c.v.quest.icon === 'start' ? '!' : '?' }}</i><b v-if="c.v.quest.count > 1" class="qn">{{ c.v.quest.count }}</b></span>
        </template>
        <!-- 目標在霧裡也要看得到（0i8：★ 在還沒看過的格子上，玩家不知道往哪走）；霧底下只畫 ★，其餘的層還是不畫 -->
        <span v-else-if="c.l?.star" class="ly-star in-fog" :class="{ flash: c.l.flash }" data-layer="star" title="目標（還沒看過的地方）">★</span>
        <span v-else-if="c.v.quest" class="qm" :class="['q-' + c.v.quest.icon, { urgent: c.v.quest.urgent }]" data-quest-mark data-in-fog :data-quest-icon="c.v.quest.icon" :data-quest-count="c.v.quest.count"><i aria-hidden="true">{{ c.v.quest.icon === 'start' ? '!' : '?' }}</i><b v-if="c.v.quest.count > 1" class="qn">{{ c.v.quest.count }}</b></span>
      </div>
      </div>
      <div class="ov">
        <!-- 設施名字的第一個字：畫在棋子那一層的上面，有任務記號、有人站著都看得到（r48） -->
        <div v-for="c in glyphCells" :key="'gl-' + c.x + ',' + c.y" class="glb" :class="'f-' + c.f" :style="tokBox(c.x, c.y)" aria-hidden="true"><span class="gl" data-fac-glyph :data-gx="c.x" :data-gy="c.y">{{ c.v.glyph }}</span></div>
        <div v-for="a in areas.filter((x) => x.w && x.h)" :key="'box-' + a.id" class="area-box" data-area-box :style="{ ...box(a.x, a.y, a.w, a.h), '--ac': a.color }" />
        <div v-for="{ a, x, y } in areaTags" :key="a.id" class="area" :data-area="a.id" :style="{ left: box(x, y).left, top: box(x, y).top, '--ac': a.color }">{{ a.label }}<small v-if="a.sub">{{ a.sub }}</small></div>
        <button v-for="o in visObjects" :key="o.id" type="button" class="obj" :class="[{ sel: o.selected }, o.ghost ? 'ghost-' + o.ghost : '', 'rot' + (o.rot ?? 0), objFit(o)]" :style="{ ...box(o.x, o.y, o.w, o.h), '--tone': o.tone }" :title="o.title ?? o.label" :aria-label="o.label" @click.stop="emit('object', o.id)">
          <Icon v-if="o.icon" :id="o.icon" :size="objFit(o) === 'slim' && !tight.has(o.id) ? 'min(50%, 16px)' : 'min(70%, 26px)'" fit />
          <span v-if="!(o.icon && objFit(o) === 'one')" class="ol" :class="{ off: o.icon && tight.has(o.id) }" :data-fit="o.icon ? o.id : undefined">{{ o.label }}</span>
        </button>
        <!-- 點棋子就是點它站的那一格（子網的巡邏站在通道上時，棋子不能把點擊吃掉）；自己那一顆照舊不做事；說明與鍵盤焦點留在棋子上 -->
        <button v-for="t in visTokens" :key="t.id" type="button" class="tok" :class="['t-' + t.kind, { 'is-person': t.person, near: t.near }]" :style="tokBox(t.x, t.y)" :title="t.title ?? t.label" :aria-label="t.title ?? t.label" :data-person="t.person ? '1' : undefined" :data-near="t.near ? '1' : undefined" @click.stop="t.kind !== 'me' && emit('cell', { x: t.x, y: t.y })"><span>{{ t.label }}</span><b v-if="t.count" class="tn" data-token-count :data-count="t.count">{{ t.count }}</b></button>
        <div v-if="wayMark" class="way" :class="{ off: wayMark.arrow }" :style="tokBox(wayMark.x, wayMark.y)" data-way-mark :data-wx="way!.x" :data-wy="way!.y" aria-hidden="true"><i>{{ wayMark.arrow }}</i></div>
      </div>
    </div>
    <div v-if="pad" class="pad" role="group" aria-label="移動">
      <button v-for="b in PAD" :key="b.c" type="button" class="pb" :class="b.c" :aria-label="b.a" :title="b.a" @click="emit('step', b.d)">{{ b.t }}</button>
      <button type="button" class="pb mid" :aria-label="withKey('互動', 'E')" :title="withKey('和腳下的東西互動', 'E')" @click="emit('enter')">{{ padLabel }}</button>
      <slot name="pad-side" />
    </div>
  </div>
</template>

<style scoped>
.gm-wrap { width: 100%; max-width: var(--gm-max); margin: 0 auto; border-radius: 4px; }
/* 方向鈕只在手機與觸控（窄螢幕或粗指標）顯示；桌面用鍵盤 */
.pad { display: none; }
@media (--bp-phone), (pointer: coarse) { .pad { display: grid; } }
.pad { grid-template-columns: repeat(3, 40px); grid-template-rows: repeat(3, 34px); gap: var(--space-2); justify-content: center; margin-top: var(--space-3); }
.pb { border: 0; background: var(--bg-2); color: var(--ink); font: 900 var(--fs-md) var(--font); cursor: pointer; padding: 0; border-radius: 6px; box-shadow: inset 0 0 0 1px var(--line-2); touch-action: manipulation; }
.pb:hover { background: var(--bg-3); }
.pb:active { background: var(--a); color: var(--on-a); }
.pb.u { grid-area: 1 / 2; } .pb.l { grid-area: 2 / 1; } .pb.mid { grid-area: 2 / 2; background: var(--a); color: var(--on-a); font-size: var(--fs-sm); } .pb.r { grid-area: 2 / 3; } .pb.dn { grid-area: 3 / 2; }
[data-skin="net"] .pb { box-shadow: inset 0 0 0 2px var(--o); }
@media (--bp-phone) { .pad { grid-template-columns: repeat(3, 52px); grid-template-rows: repeat(3, 44px); } }
/* 橫放的手機很矮：整張圖不高過畫面的一大半，方向鈕排在圖的右邊 */
@media (--bp-phone-low) {
  .gm-wrap { --gm-fit: min(var(--gm-max), calc(62dvh * var(--gm-ratio))); max-width: var(--gm-fit); }
  .gm-wrap:not(.fitv):has(> .pad) { display: flex; align-items: center; gap: var(--space-5); max-width: calc(var(--gm-fit) + 3 * 52px + 2 * var(--space-2) + 3 * var(--space-5)); } /* 方向鈕（連 .pad 的左右內距）＋間距 */
  .gm-wrap > .gm { flex: 1; min-width: 0; }
  .gm-wrap > .pad { flex: none; margin-top: 0; }
  /* 照地方量大小的（街區、副本、子網、家園）：圖、方向鍵、說明三塊並排，排法在 base.css 的 .mapfit */
  .gm-wrap.fitv { display: contents; }
  .fitv > .gm { grid-area: map; width: min(var(--gm-max), var(--gm-room, 100vw)); }
  .fitv > .pad { grid-area: keys; justify-self: start; padding: 0; }
}
.gm.vp { overflow: hidden; overflow: clip; display: block; }
.gm.vp .pan { position: absolute; left: 0; top: 0; transition: transform var(--dur-fast) linear; will-change: transform; }
.pan.flat { display: contents; }
.gm.vp .c { position: absolute; }
.gm { position: relative; display: grid; gap: var(--space-1); width: 100%; user-select: none; cursor: pointer; }
.c { position: relative; border-radius: 3px; background: var(--tile-floor); min-width: 0; min-height: 0; overflow: hidden; display: grid; place-items: center; }
.c::before { content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--tint, transparent); opacity: .22; pointer-events: none; }
.k-void { background: transparent; cursor: default; }
.k-wall { background: var(--tile-wall); box-shadow: inset 0 0 0 1px #ffffff08; }
[data-skin="net"] .k-wall { background: transparent; box-shadow: none; }
.k-door { background: var(--tile-fac); box-shadow: inset 0 0 0 2px var(--b), inset 0 -3px 0 var(--b); } /* 0lj-A：可進入的店＝設施色加門框 */
.k-entrance { background: var(--tile-door); box-shadow: inset 0 0 0 2px var(--a); }
.k-street { background: var(--tile-street); }
.k-building { background: var(--tile-building); cursor: default; }
.k-counter { background: var(--tile-building); box-shadow: inset 0 -3px 0 var(--b), inset 0 0 0 1px #ffffff14; cursor: default; }
/* 走不過去的格子（FIX-ui-3 0h；lib/worldView 的 BLOCKED_CELL）：水、掩體、窗、鎖著的門，各有自己的樣子，不能像地板 */
.k-water { background: color-mix(in srgb, var(--net) 35%, var(--tile-building)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--net) 60%, transparent); cursor: default; }
.k-cover { background: color-mix(in srgb, var(--tile-wall) 70%, var(--tile-street)); box-shadow: inset 0 0 0 2px var(--warn); cursor: default; }
.k-window { background: var(--tile-building); box-shadow: inset 0 0 0 2px var(--b); cursor: default; }
.k-locked { background: var(--tile-door); box-shadow: inset 0 0 0 2px var(--warn); border: 2px dashed var(--warn); }
.k-locked .mk { color: var(--warn); }
.k-hall { background: color-mix(in srgb, var(--tile-floor) 70%, var(--tile-street)); }
.k-fac { background: var(--tile-fac); box-shadow: inset 0 -3px 0 var(--b); }
.k-exit { background: var(--tile-street); box-shadow: inset 0 0 0 2px var(--b); }
.k-link { background: var(--tile-floor); }
[data-skin="net"] .k-link, [data-skin="net"] .k-node { box-shadow: inset 0 0 0 2px var(--o); }
.k-node { background: var(--tile-fac); }
.k-node.f-visible { box-shadow: inset 0 0 0 2px var(--o), 0 0 0 1px var(--tint, transparent); }
.k-valve { background: var(--tile-floor); box-shadow: inset 0 0 0 2px var(--o), inset 0 0 0 4px var(--warn); }
.k-bridge { background: var(--tile-floor); box-shadow: inset 0 0 0 2px var(--o); border: 2px dashed var(--warn); }
.k-valve .mk, .k-bridge .mk { position: static; color: var(--warn); font-size: var(--fs-tiny); }
.k-site { background: var(--tile-fac); box-shadow: inset 0 -3px 0 var(--tint, var(--b)); }
.c.dim { filter: grayscale(1) brightness(0.6); }
.c.used { opacity: .5; }
.c.used .ci { opacity: .55; }
.k-trap { background: color-mix(in srgb, var(--tile-floor) 80%, var(--warn)); }
.c.path::after { content: ""; position: absolute; inset: 34%; border-radius: 50%; background: var(--a); opacity: .7; }
.ci { position: relative; z-index: 1; --o: var(--bg-term); }
[data-skin="net"] .ci { --o: #1E2346; }
.glb { position: absolute; left: 0; top: 0; z-index: 7; pointer-events: none; transition: transform var(--dur-fast) linear; }
.glb.f-seen { opacity: .6; filter: none; }
.gl { position: absolute; right: 0; bottom: 0; padding: 0 var(--space-1); border-top-left-radius: 3px; background: var(--bg-term); color: var(--ink); font: 900 var(--fs-micro) var(--font); line-height: 1.2; pointer-events: none; } /* 0lj-G：設施名字的第一個字，同類圖標分得開 */
.way { position: absolute; left: 0; top: 0; z-index: 7; pointer-events: none; transition: transform var(--dur-fast) linear; }
.way i { position: absolute; inset: 0; border-radius: 3px; display: grid; place-items: center; font: 900 var(--fs-md) var(--font); font-style: normal; color: var(--on-a); box-shadow: inset 0 0 0 3px var(--a), 0 0 10px var(--a); }
.way.off i { inset: 14%; border-radius: 50%; background: var(--a); box-shadow: 0 0 0 2px var(--bg-term), 0 0 10px var(--a); }
.mk { position: absolute; right: 2px; top: 0; font: 900 var(--fs-micro) var(--mono); color: var(--ink-2); z-index: 1; }
/* 任務圖示（ART_STYLE 第 5 節；兩個簡單的幾何形狀）：開啟點是朝上的三角、回報點是圓；緊急的換成紅色 */
.qm { position: absolute; inset: 14%; z-index: 4; display: grid; place-items: center; color: var(--on-a); background: var(--ap); font: 900 clamp(9px, 1.3vw, 14px) var(--font); pointer-events: none; box-shadow: 0 0 0 2px var(--bg-term); }
.qm.q-start { clip-path: polygon(50% 0, 100% 100%, 0 100%); padding-top: 24%; }
.qm.q-report { border-radius: 50%; background: var(--ram); color: var(--bg-term); } /* 0ll-a：回報點不再和人同色（人是 --b） */
.qm.urgent { background: var(--danger); color: var(--ink); }
.qm i { font-style: normal; line-height: 1; }
.lm { position: absolute; left: -1px; bottom: -1px; z-index: 5; width: 48%; height: 48%; min-width: 14px; min-height: 14px; display: grid; place-items: center; border-radius: 3px; background: var(--bg-term); color: var(--warn); font: 900 clamp(10px, 1.2vw, 13px) var(--font); box-shadow: 0 0 0 2px var(--warn); pointer-events: none; }
.lm i { font-style: normal; line-height: 1; }
.qn { position: absolute; right: -2px; top: -2px; min-width: 13px; height: 13px; padding: 0 var(--space-1); border-radius: 7px; background: var(--bg-term); color: var(--ink); font: 900 var(--fs-micro) var(--mono); display: grid; place-items: center; box-shadow: 0 0 0 1px var(--line-2); }
.qm.q-start .qn { right: 6%; top: 40%; }
.ly-sight { position: absolute; inset: 0; pointer-events: none; background: color-mix(in srgb, var(--danger) 22%, transparent); z-index: 1; }
.ly-sight.hard { background: color-mix(in srgb, var(--danger) 42%, transparent); }
.ly-zone { position: absolute; inset: 0; pointer-events: none; z-index: 1; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ap) 34%, transparent) 0 4px, transparent 4px 8px); }
.ly-entry { position: absolute; inset: 14%; z-index: 4; display: grid; place-items: center; border-radius: 4px; background: var(--bg-term); color: var(--ink); font: 900 clamp(9px, 1.2vw, 13px) var(--font); box-shadow: 0 0 0 2px var(--ink-3); pointer-events: none; opacity: .85; }
.ly-entry.hot { background: var(--a); color: var(--on-a); box-shadow: 0 0 0 3px var(--a-hi, var(--a)), 0 0 12px var(--a); opacity: 1; z-index: 5; }
.ly-route { position: absolute; inset: 30%; pointer-events: none; z-index: 2; border: 2px dashed var(--warn); border-radius: 50%; }
.ly-arrow { position: absolute; left: 2px; bottom: 0; z-index: 3; font: 900 var(--fs-micro) var(--mono); color: var(--warn); pointer-events: none; }
.ly-star { position: absolute; inset: 0; display: grid; place-items: center; z-index: 3; font: 900 clamp(12px, 1.8vw, 20px) var(--font); color: var(--ap); text-shadow: 0 0 4px var(--bg-term); pointer-events: none; }
.ly-star.flash { animation: fx-flash .4s ease-in-out 4; }
.ly-lock { position: absolute; left: 1px; top: 0; z-index: 3; font: 900 var(--fs-micro) var(--mono); padding: 0 var(--space-1); border-radius: 2px; pointer-events: none; }
.ly-lock.locked { background: var(--warn); color: var(--bg-term); }
.ly-lock.open { background: var(--ram); color: var(--bg-term); }
.ly-cam { position: absolute; right: 1px; bottom: 0; z-index: 3; font: 900 var(--fs-micro) var(--mono); padding: 0 var(--space-1); border-radius: 2px; background: repeating-linear-gradient(135deg, var(--ap) 0 3px, color-mix(in srgb, var(--ap) 55%, var(--bg-term)) 3px 6px); color: var(--bg-term); pointer-events: none; }
.ly-cam.off { filter: grayscale(1); opacity: .6; }
.ly-guard { position: absolute; inset: 12%; z-index: 4; display: grid; place-items: center; border-radius: 4px; background: var(--hp); color: #fff; font: 900 clamp(9px, 1.2vw, 13px) var(--font); box-shadow: 0 0 0 2px var(--bg-term); pointer-events: none; }
.ly-guard.patrol { border-radius: 50%; }
.ly-guard b { position: absolute; right: -3px; top: -4px; font: 900 var(--fs-micro) var(--mono); background: var(--bg-term); padding: 0 var(--space-1); border-radius: 6px; }
.f-hidden { background: var(--fog) !important; box-shadow: none !important; cursor: default; }
.f-hidden::before { display: none; }
.f-seen { filter: saturate(.35) brightness(.62); }
[data-skin="net"] .f-seen { filter: saturate(.4) opacity(.6); }
.ov { position: absolute; inset: 0; pointer-events: none; }
.area { position: absolute; margin: var(--space-1); padding: var(--space-1) var(--space-2); font-size: clamp(9px, 1.1vw, 11px); font-weight: 900; color: var(--ac, var(--ink-2)); white-space: nowrap; z-index: 6; display: flex; gap: var(--space-2); align-items: baseline; line-height: 1.3; background: color-mix(in srgb, var(--bg-term) 82%, transparent); border-radius: 3px; pointer-events: none; }
.area-box { position: absolute; box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ac, var(--ink-2)) 70%, transparent); pointer-events: none; z-index: 5; }
.area small { font-weight: 800; color: var(--ink-2); }
.obj { position: absolute; pointer-events: auto; border: 0; padding: var(--space-1); margin: 0; background: color-mix(in srgb, var(--tone, var(--b)) 55%, var(--bg-1)); box-shadow: inset 0 0 0 2px var(--tone, var(--b)); border-radius: 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-1); overflow: hidden; cursor: pointer; z-index: 2; color: var(--ink); --o: var(--bg-term); }
/* 一格寬或一格高的家具：內距與間隔都讓給圖示和名字 */
.obj.one, .obj.slim { padding: 0; gap: 0; }
.obj .ol { font-size: clamp(8px, .9vw, 10px); font-weight: 800; line-height: 1.1; text-align: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 放不下的名字：留著量（版面換大時要知道放不放得下），不畫 */
.obj .ol.off { position: absolute; visibility: hidden; max-width: none; }
.obj.sel { box-shadow: inset 0 0 0 2px var(--a), 0 0 10px var(--a); z-index: 3; }
.obj.ghost-ok { background: color-mix(in srgb, var(--ok) 35%, transparent); box-shadow: inset 0 0 0 2px var(--ok); z-index: 4; pointer-events: none; }
.obj.ghost-bad { background: color-mix(in srgb, var(--danger) 35%, transparent); box-shadow: inset 0 0 0 2px var(--danger); z-index: 4; pointer-events: none; }
.obj.rot0 { border-bottom: 3px solid var(--a-hi); } .obj.rot90 { border-left: 3px solid var(--a-hi); } .obj.rot180 { border-top: 3px solid var(--a-hi); } .obj.rot270 { border-right: 3px solid var(--a-hi); }
.tok { position: absolute; left: 0; top: 0; pointer-events: auto; border: 0; padding: 0; background: transparent; display: grid; place-items: center; z-index: 5; cursor: pointer; transition: transform var(--dur-fast) linear; }
.tok span { width: 78%; height: 78%; border-radius: 50%; display: grid; place-items: center; font: 900 clamp(9px, 1.2vw, 13px) var(--font); color: #17111F; background: var(--c); box-shadow: 0 0 0 2px var(--bg-term); }
.tok.is-person { pointer-events: none; }
.t-npc span { background: var(--b); color: var(--on-a); }
.tok.near span { box-shadow: 0 0 0 2px var(--bg-term), 0 0 0 4px var(--a-hi); }
.tn { position: absolute; left: 0; top: 0; min-width: 14px; height: 14px; padding: 0 var(--space-1); border-radius: 7px; background: var(--bg-term); color: var(--ink); font: 900 var(--fs-micro) var(--mono); display: grid; place-items: center; box-shadow: 0 0 0 1px var(--line-2); z-index: 1; }
.t-me { z-index: 6; }
.t-me span { background: var(--a); color: #fff; box-shadow: 0 0 0 2px var(--bg-term), 0 0 10px var(--a); }
.t-ally span { background: var(--ram); }
.t-visitor span { background: var(--ap); }
.t-resident span { background: var(--ram); }
.t-staff span { background: var(--b); color: var(--on-a); }
.t-enemy span { background: var(--hp); color: #fff; }
[data-skin="net"] .tok span { box-shadow: 0 0 0 2px var(--o); }
[data-skin="net"] .tok.near span { box-shadow: 0 0 0 2px var(--o), 0 0 0 4px var(--a-hi); }
/* 手機與用手指點的畫面：圖上的字至少 11px（隨設定的字級），格子裡的按鈕照格子的大小（不套觸控的最小高度） */
@media (--bp-phone), (--bp-touch) {
  .gl, .mk, .qn, .tn, .area, .area small, .obj .ol, .ly-arrow, .ly-lock, .ly-cam, .ly-guard b { font-size: var(--fs-tiny); }
  .qm, .lm, .ly-entry, .ly-guard, .tok span { font-size: max(var(--fs-tiny), 1.2vw); }
  .obj, .tok { min-height: 0; }
}
</style>
