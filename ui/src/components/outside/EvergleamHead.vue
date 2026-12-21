<script setup lang="ts">
import { computed } from 'vue'
import type { EvergleamView } from '@engine/src/features/evergleam'
import Hint from '../Hint.vue'
import { evergleamHead } from '../../lib/evergleamView'

/**
 * 永晝園的抬頭（M6-ui-evergleam；CYBERSPACE 8.9 節）：第幾層與層名、園區、這一層的「給」與「取」各一句、出口鈴在不在、層主的傾向、還沒結清的帳。
 * 全讀引擎的 evergleamView；沒有任何規則。沉溺條在別處（子網頁正中的 SinkStrip）。
 */
const props = defineProps<{ view: EvergleamView }>()
const h = computed(() => evergleamHead(props.view))
</script>

<template>
  <div v-if="h" class="eh" data-evergleam-head>
    <b class="tag hot" data-ev-layer>{{ h.layer }}・{{ h.name }}</b>
    <span v-if="h.bell" class="tag ok" data-ev-bell>這一層有出口鈴</span>
    <span v-else class="tag" data-ev-bell-none>這一層沒有出口鈴</span>
    <span v-if="h.boss" class="tag warn" data-ev-boss>層主的傾向：{{ h.boss }}</span>
    <span v-for="(t, i) in h.toll" :key="i" class="tag warn" data-ev-toll>欠一筆帳：{{ t }}</span>
    <Hint title="永晝園">這裡一切都不收錢，好處都是給的，代價是你自己。每個園區有一組給與取；休息室可以留一會兒，出口鈴可以免檢定登出，在原點打贏接待員就散場。拔線要過檢定。</Hint>
    <p v-if="h.line" class="line" data-ev-line>{{ h.line }}</p>
    <p v-if="h.origin" class="note" data-ev-origin>原點：打贏接待員，這一趟就散場，出口自動打開。</p>
  </div>
</template>

<style scoped>
.eh { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; margin-bottom: var(--space-3); }
.line, .note { flex-basis: 100%; margin: 0; color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.note { color: var(--ink-3); font-size: var(--fs-fine); }
</style>
