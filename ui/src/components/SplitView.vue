<script setup lang="ts">
import { ref } from 'vue'

/**
 * 視窗裡的兩欄版型（視窗模板第 3 步；dev/work/window-templates.md 的 A 類）：左邊清單、右邊詳情。
 * - 詳情欄一種寬度；寬畫面黏在視窗裡，內容太長在欄內自己捲，foot（主要按鈕）固定在欄底，不用捲就按得到。
 * - 窄畫面（900px 以下）改上下排列；foot 黏在畫面底。
 * - 矮畫面（560px 以下）不分開捲：欄底會把內容擠光，整欄一起捲。
 * 兩欄的外框（panel）由這裡畫；detail 沒有內容（v-if 關掉）時傳 no-detail，清單佔滿。
 */
defineProps<{ noDetail?: boolean }>()
const scroller = ref<HTMLElement | null>(null)
/** 詳情欄捲回最上面（結帳後購物車變短） */
function toTop() { if (scroller.value) scroller.value.scrollTop = 0 }
defineExpose({ toTop })
</script>

<template>
  <div class="split" :class="{ single: noDetail }">
    <section class="panel cut pad main"><slot /></section>
    <aside v-if="!noDetail" class="panel cut side">
      <div ref="scroller" class="scroll"><slot name="detail" /></div>
      <div v-if="$slots.foot" class="foot" data-pane-foot><slot name="foot" /></div>
    </aside>
  </div>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--space-4); align-items: start; }
.split.single { grid-template-columns: minmax(0, 1fr); }
.side { display: flex; flex-direction: column; min-width: 0; }
.scroll { padding: var(--space-4) var(--space-5); min-width: 0; }
.foot { flex: none; padding: var(--space-3) var(--space-5) var(--space-4); border-top: 2px solid var(--line); background: var(--bg-1); }
.foot > :deep(:first-child) { margin-top: 0; }
@media (min-width: 901px) {
  .side { position: sticky; top: 0; max-height: calc(100dvh - 160px); }
  .scroll { flex: 1; min-height: 0; overflow: auto; }
}
@media (min-width: 901px) and (max-height: 560px) {
  .side { display: block; overflow: auto; }
  .scroll { overflow: visible; }
}
@media (max-width: 900px) {
  .split { grid-template-columns: minmax(0, 1fr); }
  /* 斜切角的 clip-path 不影響黏底；底距抵掉視窗正文的內距 */
  .foot { position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 1; }
}
</style>
