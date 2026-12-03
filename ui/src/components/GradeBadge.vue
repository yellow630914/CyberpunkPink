<script setup lang="ts">
import { computed } from 'vue'
import type { Grade } from '../data/types'
import { GRADE_LABEL, gradeColorVar } from '../lib/grade'
/** 等級標：羅馬數字，底色是等級色（ART_STYLE 4.1 節）。傳進來的數字在這裡夾進 1～5（引擎給的等級可能超出標的範圍）。 */
const props = defineProps<{ grade: number; small?: boolean }>()
const g = computed(() => Math.min(5, Math.max(1, props.grade)) as Grade)
</script>

<template>
  <span class="gb" :class="{ small }" :style="{ '--gc': gradeColorVar(g) }">{{ GRADE_LABEL[g] }}</span>
</template>

<style scoped>
.gb { display: inline-grid; place-items: center; min-width: 22px; height: 16px; padding: 0 var(--space-2); border-radius: 4px; background: var(--gc); color: #17111F; font: 900 var(--fs-tiny)/1 var(--mono); letter-spacing: 0; flex: none; }
.gb.small { min-width: 18px; height: 14px; font-size: var(--fs-micro); }
</style>
