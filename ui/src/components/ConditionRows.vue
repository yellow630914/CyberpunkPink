<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { conditionRows, woundRow } from '../lib/conditionRows'

/** 身上的暫時狀態（引擎的 conditionView）：名字、剩多久、說明；只對某個人有效的標「只對某某」。只編排，不判斷。 */
const eng = useEngine()
const rows = computed(() => {
  const wound = woundRow(eng.contract.wound())
  return [...(wound ? [wound] : []), ...conditionRows(eng.contract.conditions(), eng.contract.nameOf)]
})
</script>

<template>
  <div v-if="rows.length" class="conds" data-conditions>
    <div v-for="r in rows" :key="r.id" class="cr" :data-condition="r.id" :data-vs="r.vs ?? undefined" :class="{ used: r.used }">
      <b>{{ r.name }}</b>
      <span v-if="r.vsText" class="tag vs" data-condition-vs>{{ r.vsText }}</span>
      <span class="when mono" data-condition-when>{{ r.when }}<template v-if="r.used">・用掉了</template></span>
      <small class="tx">{{ r.text }}</small>
    </div>
  </div>
  <p v-else class="empty-note" data-conditions-none>身上沒有暫時狀態。</p>
</template>

<style scoped>
.conds { display: grid; gap: var(--space-2); margin-top: var(--space-3); }
.cr { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2) var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); }
.cr.used { opacity: .6; }
.cr .vs { color: var(--ram); }
.cr .when { color: var(--ink-3); font-size: var(--fs-fine); margin-left: auto; }
.cr .tx { flex-basis: 100%; color: var(--ink-3); font-size: var(--fs-fine); }
</style>
