<script setup lang="ts">
import { SEGMENT_IDS, SLOT_NAME } from '@engine/src'
import type { SegmentId } from '@engine/src'

/** 一天裡的哪幾個時段：按一下加上或拿掉，照一天的先後排。 */
const props = defineProps<{ time: readonly SegmentId[] }>()
const emit = defineEmits<{ (e: 'change', v: SegmentId[]): void }>()
const toggle = (t: SegmentId): void => emit('change', SEGMENT_IDS.filter(x => (x === t ? !props.time.includes(t) : props.time.includes(x))))
</script>

<template>
  <span class="times"><button v-for="t in SEGMENT_IDS" :key="t" type="button" class="chip" :class="{ on: time.includes(t) }" :aria-pressed="time.includes(t)" :data-time="SLOT_NAME[t]" @click="toggle(t)">{{ SLOT_NAME[t] }}</button></span>
</template>

<style scoped>
.times { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; min-width: 0; }
.chip { background: var(--bg-3); color: var(--ink-3); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on { color: var(--ink); box-shadow: inset 0 0 0 2px var(--a); }
</style>
