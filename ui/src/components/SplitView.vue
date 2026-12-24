<script setup lang="ts">
import { ref } from 'vue'
import { revealDetail } from '../lib/revealDetail'

/**
 * 視窗裡的兩欄版型（視窗模板第 3 步；dev/work/window-templates.md 的 A 類）：左邊清單、右邊詳情。
 * - 詳情欄一種寬度（--pane-side）；寬畫面黏在視窗裡，內容太長在欄內自己捲，foot（主要按鈕）固定在欄底，不用捲就按得到。
 * - 窄畫面（900px 以下；nested 是 1100px）改上下排列：foot 黏在視窗底（捲清單時也看得到）；點了寫 data-reveal 的一項，詳情捲進畫面（值是詳情裡的選擇器，空的就是頂端）。
 * - 矮畫面（560px 以下）不分開捲：欄底會把內容擠光，整欄一起捲。
 * - 兩欄的外框（panel）由這裡畫；bareMain、bareSide：那一欄是好幾塊各有外框的內容，這裡不畫。
 * - noDetail：沒有詳情，清單佔滿。nested：放在已經有左欄的視窗裡（角色），早一點改上下。
 */
defineProps<{ noDetail?: boolean; bareMain?: boolean; bareSide?: boolean; nested?: boolean }>()
const scroller = ref<HTMLElement | null>(null)
/** 詳情欄捲回最上面（結帳後購物車變短） */
function toTop() { if (scroller.value) scroller.value.scrollTop = 0 }
const main = ref<HTMLElement | null>(null)
function onPick(ev: MouseEvent) {
  const el = (ev.target as Element).closest('[data-reveal]')
  if (el) void revealDetail(main.value, () => scroller.value, el.getAttribute('data-reveal') || undefined)
}
defineExpose({ toTop })
</script>

<template>
  <div class="split" :class="{ single: noDetail, nested }">
    <section ref="main" class="main" @click="onPick" :class="bareMain ? 'bare' : 'panel cut pad'"><slot /></section>
    <aside v-if="!noDetail" class="side" :class="bareSide ? 'bare' : 'panel cut'">
      <div ref="scroller" class="scroll"><slot name="detail" /></div>
      <div v-if="$slots.foot" class="foot" data-pane-foot><slot name="foot" /></div>
    </aside>
  </div>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 1fr) var(--pane-side); gap: var(--space-4); align-items: start; }
.split.single { grid-template-columns: minmax(0, 1fr); }
.main { min-width: 0; }
.side { display: flex; flex-direction: column; min-width: 0; }
.scroll { padding: var(--space-4) var(--space-5); min-width: 0; }
.bare > .scroll { display: grid; gap: var(--space-4); align-content: start; padding: 0; }
/* 視窗上方還有分頁、說明列時，詳情欄會比看得到的高一點：欄底一律黏在視窗底。底距抵掉視窗正文的內距 */
.foot { flex: none; position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 1; padding: var(--space-3) var(--space-5) var(--space-4); border-top: 2px solid var(--line); background: var(--bg-1); }
.foot > :deep(:first-child) { margin-top: 0; }
@media (min-width: 901px) {
  .side { position: sticky; top: 0; max-height: calc(100dvh - 160px); }
  .scroll { flex: 1; min-height: 0; overflow: auto; }
}
@media (min-width: 901px) and (max-height: 560px) {
  .side { display: block; overflow: auto; }
  .scroll { overflow: visible; }
}
@media (max-width: 1100px) {
  .split.nested { display: flex; flex-direction: column; align-items: stretch; }
  .nested > .side { display: contents; }
  .nested > .side > .scroll { overflow: visible; }
}
@media (max-width: 900px) {
  .split { display: flex; flex-direction: column; align-items: stretch; }
  .side { display: contents; }
}
/* 上下排時詳情欄的框拆開（欄底才能黏在整個視窗底，不只黏在詳情裡）：底色與框線改畫在內容與欄底上；欄底太高就自己捲 */
@media (max-width: 1100px) {
  .nested > .side.panel > .scroll { background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); }
  .nested > .side > .foot { max-height: 45dvh; overflow: auto; }
}
@media (max-width: 900px) {
  .side.panel > .scroll { background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); }
  .foot { max-height: 45dvh; overflow: auto; }
}
</style>
