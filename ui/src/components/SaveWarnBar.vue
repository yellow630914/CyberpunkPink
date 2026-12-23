<script setup lang="ts">
import { useSaves } from '../stores/saves'
/**
 * 「最近一局」寫不進去的警告（S5a-25）：字是 saves.currentWarning，寫得進去時 store 清掉、這一條就不見。
 * 只顯示、點不到（pointer-events: none），不擋遊戲。
 */
const sv = useSaves()
</script>

<template>
  <p v-if="sv.currentWarning" class="blocking save-warn" role="status" aria-live="polite" data-save-warning>{{ sv.currentWarning }}</p>
</template>

<style scoped>
.save-warn { position: fixed; left: var(--space-4); bottom: var(--space-4); z-index: calc(var(--z-dialog) + 4); margin: 0; max-width: min(92vw, 420px); pointer-events: none; }
@media (max-width: 720px) { .save-warn { bottom: calc(var(--space-6) + 104px); } }
</style>
