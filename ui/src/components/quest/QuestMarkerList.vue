<script setup lang="ts">
import type { QuestMarker } from '@engine/src/features/quest'
import { markerText } from '../../lib/questView'
import { tidyTitle } from '../../lib/displayName'
import { hintShown } from '../../lib/hoursShown'

/**
 * 任務標記的清單（地圖上方沒有格子可標的一條、同一格多條線的展開、右欄「任務」共用）：順序照引擎給的（開啟點在前、回報點在後、再照 since 新的在上）。
 * 一列一個標記：圖示形狀與地圖上的一樣（開啟點三角、回報點圓；緊急紅），點了通知畫面（走過去或說明）。
 */
defineProps<{ items: QuestMarker[]; compact?: boolean }>()
const emit = defineEmits<{ (e: 'pick', m: QuestMarker): void }>()
</script>

<template>
  <ul class="qlist" :class="{ compact }" data-quest-list>
    <li v-for="(m, i) in items" :key="`${m.role}:${m.quest}:${m.node ?? ''}:${i}`">
      <button type="button" class="qrow" :class="{ urgent: m.status === 'urgent' }" data-quest-row :data-quest-role="m.role" @click="emit('pick', m)">
        <span class="qi" :class="['q-' + m.role, { urgent: m.status === 'urgent' }]" aria-hidden="true">{{ m.role === 'start' ? '!' : '?' }}</span>
        <span class="qt">{{ markerText(m, tidyTitle) }}<small v-if="m.where.kind === 'board'" data-quest-board>在牆報板接</small><small v-else-if="m.where.name">{{ m.where.name }}</small><small v-if="m.where.hint" data-quest-where-hint>{{ hintShown(m.where.hint) }}</small></span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.qlist { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.qlist.compact { display: flex; flex-wrap: wrap; }
.qrow { display: flex; align-items: center; gap: var(--space-3); width: 100%; padding: var(--space-3) var(--space-4); background: var(--bg-2); border: 0; border-radius: 10px; color: var(--ink); font: 700 var(--fs-ui) var(--font); text-align: left; cursor: pointer; }
.qrow:hover { background: var(--bg-3); }
.qrow.urgent { box-shadow: inset 0 0 0 2px var(--danger); }
.qi { flex: none; width: 20px; height: 20px; display: grid; place-items: center; background: var(--ap); color: var(--on-a); font: 900 var(--fs-fine) var(--font); }
.qi.q-start { clip-path: polygon(50% 0, 100% 100%, 0 100%); padding-top: var(--space-3); }
.qi.q-report { border-radius: 50%; background: var(--ram); }
.qi.urgent { background: var(--danger); color: var(--ink); }
.qt { display: grid; min-width: 0; }
.qt small { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
</style>
