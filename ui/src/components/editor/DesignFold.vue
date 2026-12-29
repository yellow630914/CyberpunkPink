<script setup lang="ts">
/** 起草面板收著的一塊（v0.1.9 E4）：標題那一行寫裡面現在是什麼，點了才展開。open 換了才跟著開關，玩家自己開關的照玩家的。 */
defineProps<{ title: string; note?: string; open?: boolean }>()
</script>

<template>
  <details class="fd" :open="open">
    <summary><b>{{ title }}</b><small v-if="note">{{ note }}</small></summary>
    <div class="in"><slot /></div>
  </details>
</template>

<style scoped>
.fd { min-width: 0; background: var(--bg-2); }
.fd > summary { cursor: pointer; padding: var(--space-3); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.fd > summary small { margin-left: var(--space-3); color: var(--ink-3); }
.in { display: grid; gap: var(--space-4); padding: var(--space-2) var(--space-3) var(--space-3); min-width: 0; }
</style>
