<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { isPhone } from '../../lib/breakpoints'
import { signed } from '../../lib/liveView'
import { clampWindow, sameRect } from '../../lib/liveWindow'

/**
 * 直播目標的浮動小窗（MEDIA 1.2、UI 1.1 節）：每條目標（開播時就定好）、達成的打勾、加了多少熱度；偷播時標題列上一個小標。
 * 可以縮成一條、拖標題列移動、拉右下角改大小；手機上固定在底部、開播後自動縮成一條。不擋點擊以外的操作（只佔小窗那一塊）。
 * 目標有沒有達成、加多少熱度、現在收播會得到什麼，全部是引擎的 liveView；這裡只畫。
 */
const e = useEngine()
const s = computed(() => {
  const x = e.live.view().session
  return x && x.mode === 'activity' ? x : null
})
const doneN = computed(() => s.value?.goals.filter((g) => g.met).length ?? 0)

const mobile = isPhone()
const min = ref(mobile)
// 手機上：每一場開播之後自動縮成一條
watch(() => s.value?.id, (id) => { if (id && mobile) min.value = true })

const pos = ref<{ x: number; y: number } | null>(null)
let drag: { dx: number; dy: number } | null = null
const box = ref<HTMLElement | null>(null)
function down(ev: PointerEvent): void {
  if (mobile || !box.value || (ev.target as HTMLElement).closest('button')) return
  const r = box.value.getBoundingClientRect()
  drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
}
function move(ev: PointerEvent): void {
  if (!drag || !box.value) return
  const w = box.value.offsetWidth, h = box.value.offsetHeight
  pos.value = { x: Math.max(0, Math.min(window.innerWidth - w, ev.clientX - drag.dx)), y: Math.max(0, Math.min(window.innerHeight - h, ev.clientY - drag.dy)) }
}
/** 放手（拖完或拉完大小）與視窗縮小：夾回畫面內與最小尺寸（lib/liveWindow） */
const size = ref<{ w: number; h: number } | null>(null)
function clampIntoView(): void {
  if (mobile || min.value || !box.value) return
  const r = box.value.getBoundingClientRect()
  const now = { x: r.left, y: r.top, w: r.width, h: r.height }
  const next = clampWindow(now, { w: window.innerWidth, h: window.innerHeight })
  if (sameRect(now, next)) return
  pos.value = { x: next.x, y: next.y }
  size.value = { w: next.w, h: next.h }
}
function up(): void { drag = null; clampIntoView() }
onMounted(() => { window.addEventListener('resize', clampIntoView); window.addEventListener('pointerup', clampIntoView); window.addEventListener('mouseup', clampIntoView) })
onBeforeUnmount(() => { window.removeEventListener('resize', clampIntoView); window.removeEventListener('pointerup', clampIntoView); window.removeEventListener('mouseup', clampIntoView) })
const style = computed(() => ({
  ...(pos.value ? { left: `${pos.value.x}px`, top: `${pos.value.y}px`, right: 'auto', bottom: 'auto' } : {}),
  ...(size.value && !min.value ? { width: `${size.value.w}px`, height: `${size.value.h}px` } : {}),
}))
</script>

<template>
  <section v-if="s" ref="box" class="lw" :class="{ min }" :style="style" aria-label="直播目標" data-live-window>
    <header class="lw-bar" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <b class="ttl"><span class="ttl-l">直播</span>目標</b>
      <span class="mono n" data-goal-count>{{ doneN }}／{{ s.goals.length }}</span>
      <span v-if="s.secret" class="tag warn sm" data-secret>偷播</span>
      <span class="grow" />
      <button type="button" class="ic" :aria-label="min ? '展開直播目標' : '縮小直播目標'" :aria-expanded="!min" data-min @click="min = !min">{{ min ? '▢' : '—' }}</button>
    </header>
    <div v-if="!min" class="body">
      <p class="h">直播目標<Hint title="直播目標">每達成一條，熱度加上它寫的點數，並另外拿一筆打賞；沒達成不扣。「最多幾次」的目標要打完才算。小窗可以縮成一條<span class="by-key">、拖標題列移動、拉右下角改大小</span>。</Hint></p>
      <p v-if="s.goals.length === 0" class="empty-note" data-no-goals>這一場沒有直播目標。</p>
      <div v-for="(g, i) in s.goals" :key="i" class="goal" :class="{ done: g.met }" data-goal>
        <span class="mk" aria-hidden="true">{{ g.met ? '✓' : '○' }}</span>
        <span class="tx">{{ g.text }}</span>
        <small v-if="g.met && !g.settled" class="mono" data-goal-pending>要打完才算</small>
        <small class="mono" data-goal-heat>{{ g.settled ? `已加 +${g.heat}` : `+${g.heat}` }}</small>
      </div>
      <div class="proj mono" data-projection>現在收播：熱度 {{ s.projection.heat }}・訂閱 {{ signed(s.projection.subs) }}・打賞 {{ s.projection.tips.toLocaleString('en-US') }}</div>
    </div>
  </section>
</template>

<style scoped>
.lw { position: fixed; right: 16px; bottom: 16px; z-index: var(--z-sheet); width: 300px; min-width: 220px; min-height: 88px; max-width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 32px); resize: both; overflow: hidden;
  background: color-mix(in srgb, var(--bg-1) 92%, transparent); box-shadow: 0 0 0 2px var(--hp), 0 8px 24px rgb(0 0 0 / .45); backdrop-filter: blur(4px); display: flex; flex-direction: column; }
.lw.min { resize: none; height: auto !important; width: auto !important; min-width: 0; min-height: 0; }
.lw-bar { flex: none; display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); background: var(--bg-2); cursor: move; user-select: none; touch-action: none; flex-wrap: wrap; }
.ttl { font-size: var(--fs-xs); }
.n { font-size: var(--fs-fine); color: var(--ink-2); font-weight: 800; }
.tag.sm { font-size: var(--fs-tiny); padding: var(--space-1) var(--space-3); }
.grow { flex: 1; }
.ic { width: 28px; height: 28px; display: grid; place-items: center; background: var(--bg-3); color: var(--ink); border: 0; cursor: pointer; font: 900 var(--fs-xs) var(--mono); }
.ic:hover, .ic:focus-visible { background: var(--a); color: var(--on-a); }
.body { flex: 1; min-height: 0; overflow: auto; display: grid; gap: var(--space-2); padding: var(--space-3); align-content: start; }
.h { margin: 0; display: flex; align-items: center; gap: var(--space-2); font-size: var(--fs-xs); color: var(--ink-2); }
.goal { display: flex; gap: var(--space-2); align-items: center; padding: var(--space-1) var(--space-2); background: var(--bg-2); font-size: var(--fs-xs); }
.goal .tx { flex: 1; min-width: 0; }
.goal small { color: var(--ink-3); font: 800 var(--fs-fine) var(--mono); white-space: nowrap; }
.goal.done { box-shadow: inset 3px 0 0 var(--ok); color: var(--ok); }
.proj { font-size: var(--fs-fine); color: var(--ink-3); }
/* 平板：讓出階段底欄（--foot-h 由主畫面設） */
@media (--bp-map-narrow) { .lw { bottom: calc(16px + var(--foot-h, 0px)); } }
@media (--bp-phone) {
  /* 主畫面手機版底下有一排分頁：浮窗（縮成一條時也是）要在它上面，不能蓋住分頁（0ap U24；--mtabs-h 由主畫面設） */
  .lw { left: 12px; right: 12px; bottom: calc(12px + var(--mtabs-h, 0px) + var(--qbadge-h, 0px) + var(--foot-h, 0px)); width: auto; max-width: none; resize: none; max-height: 50vh; }
  /* 縮成一條時：窄到放得進方向鍵右邊的空位（360 寬時剩 98px），不蓋住任何一顆；偷播的小標在頂列也有 */
  .lw.min { left: auto; }
  .lw.min .ttl-l, .lw.min .tag { display: none; }
  .lw.min .lw-bar { display: grid; grid-template-columns: auto auto; column-gap: var(--space-2); padding: var(--space-1) var(--space-2); }
  .lw.min .grow { display: none; }
  .lw.min .ic { grid-area: 1 / 2 / 3 / 3; }
  .lw-bar { cursor: default; }
}
</style>
