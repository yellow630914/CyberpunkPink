<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../../stores/engine'
import { useSettings } from '../../stores/settings'
import { useToWorkshop } from '../../lib/crossLinks'

/** 起草面板：AI 現在不能用時說一句，旁邊就是解決的按鈕（v0.1.9 E4，銜 1）；能用就什麼都不畫。能不能用是引擎的（hub.resolve）。 */
const props = defineProps<{ tasks: readonly string[]; adult: boolean }>()
const eng = useEngine()
const st = useSettings()
const toWorkshop = useToWorkshop()
const blocked = computed(() => !props.tasks.every(t => eng.ai.ready(t, props.adult)))
</script>

<template>
  <div v-if="blocked" class="gate" data-design-gate>
    <template v-if="!eng.ai.enabled()"><span>AI 沒有開。</span><button type="button" class="btn sm pri" data-design-ai-on @click="st.s.useAi = true">打開 AI</button></template>
    <template v-else><span>還沒有能用的 AI 來源。</span><button type="button" class="btn sm pri" data-design-to-route @click="toWorkshop('route')">去設定來源</button></template>
  </div>
</template>

<style scoped>
.gate { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3); background: var(--bg-3); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); }
</style>
