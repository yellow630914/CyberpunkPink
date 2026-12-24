<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useUi } from '../stores/ui'
/**
 * 小浮層的薄底（點一格、放大一張圖、進階工作台、搜尋）：只管遮罩、Esc、點外面關、關掉後焦點還回去；抬頭與內容由用的元件自己畫。
 * Esc：掛成一層（ui.addLayer），只有自己在最上面時接；在捕獲階段吃掉，不讓底下的視窗、輸入框或遊戲選單跟著反應。
 * closeOn：down＝按下遮罩就關（長按叫出的小窗用這個，放開手的那一下不會把它關掉）、click＝點遮罩關、any＝點哪裡都關（放大的圖）。
 * 外觀（z-index、遮罩深淺、排版）由用的元件用自己的 class 覆寫。
 */
const props = defineProps<{ closeOn: 'down' | 'click' | 'any' }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const ui = useUi()
/** 打開之前拿著焦點的元素（沒有 DOM 的環境是 null） */
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
const layer = { locked: false, close: () => emit('close') }
let dropLayer: (() => void) | null = null
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented || ui.layers[ui.layers.length - 1] !== layer) return
  e.preventDefault()
  e.stopPropagation?.()
  emit('close')
}
onMounted(() => {
  dropLayer = ui.addLayer(layer)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  dropLayer?.()
  opener?.focus?.()
})
function down(ev: MouseEvent): void {
  if (props.closeOn === 'down' && ev.target === ev.currentTarget) emit('close')
}
function click(ev: MouseEvent): void {
  if (props.closeOn === 'any' || (props.closeOn === 'click' && ev.target === ev.currentTarget)) emit('close')
}
</script>

<template>
  <div class="ly" role="dialog" aria-modal="true" @mousedown="down" @click="click"><slot /></div>
</template>

<style scoped>
/* :where 不加權重：用的元件寫的 class 一定蓋得過這裡的預設 */
:where(.ly) { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; background: color-mix(in srgb, var(--scrim) 72%, transparent); }
</style>
