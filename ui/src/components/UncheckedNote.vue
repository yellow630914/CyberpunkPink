<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 正文沒過格式檢查（M7-ui-wire-3／EP；dev/adr/0033 第六節）：寫正文的硬規則試到最後都沒過，引擎照存最後一次的原文，並在報告的 narration.unchecked 記下一句一條的原因。
 * 正文照常顯示（不改、不藏）；這裡只標「沒過格式檢查」、可以展開看原因、有「重寫」（引擎的 rewriteText；現在不能重寫的原因是引擎的 rewriteBlock）。
 * 沒有 unchecked（過了，或沒寫正文）什麼都不畫。原因是引擎寫的白話，原樣顯示。
 */
const props = defineProps<{ reportId: string }>()
const e = useEngine()
const ui = useUi()
const reasons = computed(() => e.uncheckedOf(props.reportId))
const why = computed(() => (reasons.value.length ? e.rewriteBlock(props.reportId) : null))
function rewrite(): void {
  const r = e.rewriteText(props.reportId)
  if (r) ui.toast(r, 'warn')
}
</script>

<template>
  <div v-if="reasons.length" class="un" data-judge-free data-unchecked :data-report="reportId">
    <details class="d" data-unchecked-detail>
      <summary class="tag" :title="reasons.join('；')" data-unchecked-tag>沒過格式檢查</summary>
      <ul class="why" data-unchecked-why>
        <li v-for="(r, i) in reasons" :key="i">{{ r }}</li>
      </ul>
    </details>
    <button type="button" class="btn sm" data-judge-free :aria-disabled="why !== null ? 'true' : undefined" :title="why ?? ''" data-unchecked-rewrite @click="why === null && rewrite()">重寫</button>
    <span v-if="why" class="t-fine" data-unchecked-block>{{ why }}</span>
  </div>
</template>

<style scoped>
.un { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: flex-start; margin: 0 0 var(--space-3); }
.tag { font-size: var(--fs-fine); font-weight: 800; color: var(--ap); cursor: pointer; padding: var(--space-1) var(--space-2); box-shadow: inset 0 0 0 1px var(--ap); }
.why { margin: var(--space-2) 0 0; padding-left: var(--space-5); font-size: var(--fs-sm); color: var(--ink-2); overflow-wrap: anywhere; }
</style>
