<script setup lang="ts">
import { useEngine } from '../stores/engine'
/**
 * 判定中的原因（M7-live-text-ui-2；AI_TASKS 2.9 節）：判定中別的行動都被引擎擋下（JUDGING_BLOCK），畫面上會送出行動的按鈕灰掉，
 * 這一條把原因寫出來。字是引擎的（store 的 judgeWhy），不自己寫。App.vue 在主畫面以外的全頁與對話框上方放一條；
 * 判定很短就結束的鏈不閃（CSS 延遲一下才浮出來，減少動態時也保留延遲）。
 */
const e = useEngine()
</script>

<template>
  <p v-if="e.judgeWhy" class="judge-note" role="status" aria-live="polite" data-judge-why data-judge-free>{{ e.judgeWhy }}</p>
</template>

<style scoped>
.judge-note { position: fixed; left: 50%; bottom: var(--space-6); transform: translateX(-50%); z-index: calc(var(--z-dialog) + 5); margin: 0; max-width: min(92vw, 520px); padding: var(--space-3) var(--space-5); border-radius: 999px; background: var(--bg-2); color: var(--ink); font-size: var(--fs-sm); font-weight: 800; box-shadow: inset 0 0 0 2px var(--a), 0 6px 18px color-mix(in srgb, var(--scrim) 60%, transparent); animation: judge-in .18s .25s backwards; pointer-events: none; }
@keyframes judge-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .judge-note { animation-duration: .01ms; } }
@media (max-width: 720px) { .judge-note { bottom: calc(var(--space-6) + 56px); } }
</style>
