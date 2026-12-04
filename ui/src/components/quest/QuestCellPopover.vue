<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { QuestMarker } from '@engine/src/features/quest'
import QuestMarkerList from './QuestMarkerList.vue'

/**
 * 長按或點開一格的說明（UI.md 3.1 節）：任務圖示蓋住的設施、出口、人在這裡看得到，各條任務線照引擎的順序列出；仍然點得到（走過去）。
 * 這裡只排版：說明的字是 MainScreen 從引擎的設施、出口名字組好的。
 * 無障礙（UI 第 12 節）：aria-modal；Esc 關閉；打開時焦點移進小視窗、關掉時還給打開之前的那個元素（原本的格子）。
 */
defineProps<{ title: string; covered: string[]; items: QuestMarker[]; canWalk: boolean }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'walk'): void; (e: 'pick', m: QuestMarker): void }>()
/** 打開之前拿著焦點的元素（沒有 DOM 的環境是 null） */
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
const box = ref<HTMLElement | null>(null)
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return
  e.preventDefault?.()
  emit('close')
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  box.value?.focus?.()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  opener?.focus?.()
})
</script>

<template>
  <div class="pop-wrap" @mousedown.self="emit('close')">
    <section ref="box" class="pop cut" role="dialog" aria-modal="true" aria-label="這一格" tabindex="-1" data-cell-popover>
      <header><b>{{ title }}</b><button type="button" class="x" aria-label="關閉" @click="emit('close')">✕</button></header>
      <QuestMarkerList v-if="items.length" :items="items" @pick="m => emit('pick', m)" />
      <div v-if="covered.length" class="covered" data-covered>
        <p class="h">這一格還有</p>
        <ul><li v-for="c in covered" :key="c">{{ c }}</li></ul>
      </div>
      <div class="people" data-cell-people><slot name="people" /></div>
      <footer v-if="canWalk"><button type="button" class="btn pri sm" data-pop-walk @click="emit('walk')">走過去</button></footer>
    </section>
  </div>
</template>

<style scoped>
.pop-wrap { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; padding: var(--space-5); background: color-mix(in srgb, var(--scrim) 50%, transparent); }
.pop { width: min(360px, 100%); max-height: 80dvh; overflow: auto; display: grid; gap: var(--space-4); padding: var(--space-5); background: var(--bg); box-shadow: inset 0 0 0 2px var(--a); }
header { display: flex; align-items: center; gap: var(--space-3); }
header b { flex: 1; font-size: var(--fs-section); }
.x { border: 0; background: var(--bg-2); color: var(--ink-2); font: 900 var(--fs-md) var(--font); padding: var(--space-2) var(--space-3); cursor: pointer; }
.covered ul { margin: 0; padding-left: var(--space-5); color: var(--ink-2); font-size: var(--fs-ui); }
footer { display: flex; justify-content: flex-end; }
.people:empty { display: none; }
</style>
