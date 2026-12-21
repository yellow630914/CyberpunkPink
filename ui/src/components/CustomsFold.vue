<script setup lang="ts">
import { computed } from 'vue'
import { customsLines } from '../lib/worldView'

/** 區的規矩（district 的 customs）：預設摺起來，只露一行標題；點開才看全文，照資料一行一條列出。 */
const props = defineProps<{ text: string; title?: string }>()
const lines = computed(() => customsLines(props.text))
</script>

<template>
<details v-if="lines.length" class="customs t-fine" data-customs>
  <summary class="customs-sum" data-customs-toggle>{{ title ?? '這一區的規矩' }}</summary>
  <ul class="customs-body" data-customs-body><li v-for="(l, i) in lines" :key="i">{{ l }}</li></ul>
</details>
</template>

<style scoped>
.customs { margin: 0 0 var(--space-3); color: var(--ink-2); overflow-wrap: anywhere; }
.customs-sum { cursor: pointer; font-weight: 800; color: var(--ink); }
.customs-body { margin: var(--space-2) 0 0; padding-left: var(--space-5); display: grid; gap: var(--space-2); }
</style>
