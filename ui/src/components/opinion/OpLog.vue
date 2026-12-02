<script setup lang="ts">
import { logTone } from '../../lib/opinionView'

/** 紀錄（UI 6.1）：每一步雙方做了什麼——引擎報告的 timeline（出牌、用招、佔領、對手這一回合做的每一步、城市事件）。新的在上面 */
defineProps<{ lines: Array<{ id: string; action: string; text: string; tag: string | null }> }>()
</script>

<template>
  <div class="log" data-log>
    <p v-for="l in lines.slice().reverse()" :key="l.id" :class="logTone(l.action, l.tag)" :data-log-action="l.action">{{ l.text }}</p>
    <p v-if="!lines.length" class="empty-note">還沒有紀錄。</p>
  </div>
</template>

<style scoped>
.log { max-height: 300px; overflow: auto; display: grid; gap: var(--space-2); align-content: start; }
p { margin: 0; font: var(--fs-xs)/1.6 var(--mono); color: var(--ink-2); }
p.me { color: var(--a); }
p.foe { color: var(--warn); }
</style>
