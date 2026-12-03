<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../../stores/engine'
import { CHECK_NAME, WHERE_NAME } from '../../lib/garageView'

/**
 * 出發前的機甲摘要：每位機師帶著哪一具、能不能啟動的五項各自的結果與灰掉的原因（引擎的 ownView.checks）。
 * 沒有任何機甲時不佔位置。可以放在召集或戰鬥前的準備旁邊。
 */
const e = useEngine()
const rows = computed(() => e.garage.list())
</script>

<template>
  <div v-if="rows.length" class="panel cut pad stack" data-start-summary>
    <p class="h">出發前的機甲</p>
    <div v-for="r in rows" :key="r.id" class="ss" :data-start-row="r.id">
      <p class="top"><b>{{ r.pilot.name }}</b>：{{ r.frame.name }}（{{ WHERE_NAME[r.where] }}）<span class="tag" :class="r.ready ? 'ok' : 'warn'">{{ r.ready ? '可以啟動' : '不能啟動' }}</span></p>
      <div class="chips">
        <span v-for="c in r.checks" :key="c.key" class="tag" :class="{ warn: !c.ok }" :data-check="`${r.id}:${c.key}`" :title="c.reason ?? undefined">{{ c.ok ? '✓' : '✗' }} {{ CHECK_NAME[c.key] }}</span>
      </div>
      <p v-for="c in r.checks.filter((x) => !x.ok)" :key="c.key" class="t-fine warn-t">{{ c.reason }}</p>
    </div>
  </div>
</template>

<style scoped>
.ss { display: grid; gap: var(--space-2); padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.top { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
</style>
