<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MaskStroke } from '../../lib/imageView'

/**
 * 局部重繪的遮罩畫布（PROMPTS 10.6）。在圖上塗：塗過的地方是要重畫的。
 * **遮罩的約定（暫定）：白色是要重畫的地方，黑色是保留的**；輸出的 PNG 是底圖同尺寸、黑底白筆。
 * OpenAI 要的是透明處重畫，由它的服務層轉換（ai/image/mask.ts）。這裡不看圖的內容、不限制塗哪裡。
 */
const props = defineProps<{ src: string | null; w: number; h: number }>()
const emit = defineEmits<{ (e: 'change', empty: boolean): void }>()

const wrap = ref<HTMLElement | null>(null)
const view = ref<HTMLCanvasElement | null>(null)
const size = ref(36)
const erase = ref(false)
const strokes = ref<MaskStroke[]>([])
let drawing: MaskStroke | null = null

function paint(ctx: CanvasRenderingContext2D, scale: number, color: string, erased: string | null): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const s of strokes.value) {
    ctx.globalCompositeOperation = s.erase && erased === null ? 'destination-out' : 'source-over'
    ctx.strokeStyle = s.erase ? (erased ?? color) : color
    ctx.fillStyle = ctx.strokeStyle
    ctx.lineWidth = s.size * scale
    ctx.beginPath()
    s.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale)))
    if (s.points.length === 1) { ctx.arc(s.points[0]![0] * scale, s.points[0]![1] * scale, (s.size * scale) / 2, 0, Math.PI * 2); ctx.fill() } else ctx.stroke()
  }
  ctx.globalCompositeOperation = 'source-over'
}
function redraw(): void {
  const c = view.value
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return
  ctx.clearRect(0, 0, c.width, c.height)
  // 塗過的地方用半透明的主色顯示在圖上（只是看的；匯出的才是黑白）
  paint(ctx, c.width / props.w, 'rgba(240, 106, 160, 0.55)', null)
}
function at(ev: PointerEvent): [number, number] {
  const r = view.value!.getBoundingClientRect()
  return [Math.round(((ev.clientX - r.left) / r.width) * props.w), Math.round(((ev.clientY - r.top) / r.height) * props.h)]
}
function down(ev: PointerEvent): void {
  if (!view.value) return
  view.value.setPointerCapture?.(ev.pointerId)
  drawing = { size: size.value, erase: erase.value, points: [at(ev)] }
  strokes.value = [...strokes.value, drawing]
  redraw()
}
function move(ev: PointerEvent): void {
  if (!drawing) return
  drawing.points.push(at(ev))
  redraw()
}
function up(): void {
  if (!drawing) return
  drawing = null
  emit('change', strokes.value.every((s) => s.erase))
}
function clear(): void { strokes.value = []; redraw(); emit('change', true) }
function undo(): void { strokes.value = strokes.value.slice(0, -1); redraw(); emit('change', strokes.value.every((s) => s.erase)) }

/** 匯出：底圖同尺寸的黑底白筆 PNG。沒塗任何地方是 null。 */
async function exportMask(): Promise<Blob | null> {
  if (strokes.value.length === 0 || typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = props.w
  c.height = props.h
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = 'rgb(0, 0, 0)'
  ctx.fillRect(0, 0, c.width, c.height)
  paint(ctx, 1, 'rgb(255, 255, 255)', 'rgb(0, 0, 0)')
  return new Promise((resolve) => c.toBlob((b) => resolve(b), 'image/png'))
}
defineExpose({ exportMask })

function fit(): void {
  const c = view.value
  const box = wrap.value
  if (!c || !box) return
  const width = Math.max(1, Math.round(box.clientWidth || props.w))
  c.width = width
  c.height = Math.round((width * props.h) / props.w)
  redraw()
}
let ro: ResizeObserver | null = null
onMounted(() => {
  fit()
  if (typeof ResizeObserver !== 'undefined' && wrap.value) { ro = new ResizeObserver(fit); ro.observe(wrap.value) }
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => [props.w, props.h], fit)
</script>

<template>
<div class="mp" data-mask-painter>
  <div ref="wrap" class="mp-box" :style="{ aspectRatio: `${w} / ${h}` }">
    <img v-if="src" :src="src" alt="要局部重繪的圖" draggable="false">
    <canvas ref="view" class="mp-cv" aria-label="在圖上塗要重畫的地方" data-mask-canvas @pointerdown.prevent="down" @pointermove="move" @pointerup="up" @pointercancel="up" />
  </div>
  <div class="mp-tools">
    <label class="mp-size"><span class="k">筆刷</span><input v-model.number="size" type="range" min="6" max="160" step="2" aria-label="筆刷粗細" data-mask-size></label>
    <button type="button" class="btn sm" :class="{ pri: erase }" :aria-pressed="erase" data-mask-erase @click="erase = !erase">橡皮擦</button>
    <button type="button" class="btn sm" data-mask-undo @click="undo">上一筆</button>
    <button type="button" class="btn sm" data-mask-clear @click="clear">全部清掉</button>
  </div>
  <p class="img-note">塗過的地方（粉色）會被重畫，其餘保留。</p>
</div>
</template>

<style scoped>
.mp { display: grid; gap: var(--space-3); min-width: 0; }
.mp-box { position: relative; width: 100%; max-width: 640px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); touch-action: none; user-select: none; }
.mp-box img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.mp-cv { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; }
.mp-tools { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.mp-size { display: flex; gap: var(--space-3); align-items: center; }
.mp-size input { width: 140px; }
</style>
