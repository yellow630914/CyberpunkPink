<script setup lang="ts">
import { computed } from 'vue'
import { splitReason } from '../lib/packView'

/**
 * 一句載入報告的原因（0hx）：先給白話，資料路徑這類技術細節收進可展開的「技術細節」。
 * 只整理引擎給的句子的樣子（packView.ts 的 splitReason），不改寫原因、不新增任何檢查。
 */
const props = defineProps<{ msg: string; keepHead?: boolean }>()
const parts = computed(() => splitReason(props.msg, props.keepHead))
</script>

<template>
  <span class="rs">
    <span data-reason-text>{{ parts.text }}</span>
    <details v-if="parts.detail" class="rd" data-reason-detail>
      <summary>技術細節</summary>
      <code class="mono">{{ parts.detail }}</code>
    </details>
  </span>
</template>

<style scoped>
.rs { min-width: 0; }
.rd { margin-top: var(--space-1); }
.rd summary { cursor: pointer; font-size: var(--fs-fine); color: var(--ink-3); }
.rd code { display: block; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; padding-top: var(--space-1); }
</style>
