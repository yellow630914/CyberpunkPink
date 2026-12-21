<script setup lang="ts">
import { TIP_MAX, moreText, type BlockQuests } from '../lib/regionQuests'

/**
 * 區域地圖上街區的任務標籤說明卡（0lj-E）：滑鼠移上去、對焦或點標籤時出現；列這一塊有哪些任務（名字與這一步，文字是引擎的），最多 TIP_MAX 條，多的寫「還有 N 件」。
 * 只排版；位置（left、top）由 RegionMap 量出來。
 */
defineProps<{ name: string; data: BlockQuests; left: number; top: number; pinned: boolean }>()
</script>

<template>
  <div class="qtip cut" :class="{ pinned }" :style="{ left: `${left}px`, top: `${top}px` }" role="tooltip" data-quest-tip>
    <p class="qh">{{ name }}的任務</p>
    <ul>
      <li v-for="it in data.items.slice(0, TIP_MAX)" :key="it.key" :class="{ urgent: it.urgent }" data-quest-tip-row>
        <span class="qi" :class="['q-' + it.role, { urgent: it.urgent }]" aria-hidden="true">{{ it.role === 'start' ? '!' : '?' }}</span>
        <span class="qt">{{ it.text }}<small v-if="it.waiting">還缺：{{ it.waiting }}</small></span>
      </li>
    </ul>
    <p v-if="moreText(data)" class="qmore" data-quest-more>{{ moreText(data) }}</p>
  </div>
</template>

<style scoped>
.qtip { position: absolute; z-index: 5; transform: translateX(-50%); width: min(260px, 92%); background: var(--bg); box-shadow: inset 0 0 0 2px var(--a); padding: var(--space-3) var(--space-4); pointer-events: none; }
.qtip.pinned { pointer-events: auto; }
.qh { margin: 0 0 var(--space-2); font-weight: 900; font-size: var(--fs-ui); }
.qtip ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.qtip li { display: flex; gap: var(--space-3); align-items: flex-start; font: 700 var(--fs-fine) var(--font); color: var(--ink); }
.qi { flex: none; width: 18px; height: 18px; display: grid; place-items: center; background: var(--ap); color: var(--on-a); font: 900 var(--fs-fine) var(--font); }
.qi.q-start { clip-path: polygon(50% 0, 100% 100%, 0 100%); padding-top: var(--space-2); }
.qi.q-report { border-radius: 50%; background: var(--ram); }
.qi.urgent { background: var(--danger); color: var(--ink); }
.qt { display: grid; min-width: 0; overflow-wrap: anywhere; }
.qt small { color: var(--ink-3); font-weight: 700; }
.qmore { margin: var(--space-2) 0 0; color: var(--ink-2); font: 800 var(--fs-fine) var(--font); }
</style>
