<script setup lang="ts">
/** 兩個數字的一格（幾點到幾點；v0.1.9 E2c） */
const props = defineProps<{ value: readonly unknown[]; label: string; min?: number; max?: number; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown[]): void }>()
function set(i: 0 | 1, raw: string): void { const next = [props.value[0], props.value[1]]; next[i] = Number(raw); emit('commit', next) }
</script>

<template>
  <div class="pr" data-pair>
    <template v-for="i in ([0, 1] as const)" :key="i"><span v-if="i" class="k">到</span><input class="inp" type="number" :min="min" :max="max" step="1" :readonly="readonly" :aria-label="`${label}：${i ? '到' : '從'}`" :value="value[i]" @change="set(i, ($event.target as HTMLInputElement).value)"></template>
  </div>
</template>

<style scoped>
.pr { display: flex; gap: var(--space-3); align-items: center; }
.inp { width: 90px; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
</style>
