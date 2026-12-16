<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 療程與手術的「對象」：主角自己，或名冊上身體有人管的夥伴（引擎的 bodyPatients）。
 * 同意不夠的灰掉、寫引擎的原因句（companionProblem）；進行中的療程標在名字旁。元件只編排，不判斷。
 */
const props = defineProps<{ modelValue?: string; need: 'course' | 'surgery' }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string | undefined): void }>()
const eng = useEngine()
const ui = useUi()
const rows = computed(() => eng.bodywork.patients().map((p) => ({ ...p, block: eng.bodywork.patientBlock(p.id, props.need) })))
const pc = computed(() => eng.pc?.name ?? '你')
function pick(id: string | undefined, block: string | null = null) {
  if (block) ui.toast(block, 'warn')
  else emit('update:modelValue', id)
}
</script>

<template>
  <div v-if="rows.length" class="who" data-who-pick>
    <span class="k">對象</span>
    <div class="segs">
      <button type="button" :class="{ on: modelValue === undefined }" data-who="self" @click="pick(undefined)">{{ pc }}（自己）</button>
      <button v-for="p in rows" :key="p.id" type="button" :class="{ on: modelValue === p.id, 'is-unavailable': !!p.block }" :data-who="p.id" :title="p.block ?? undefined" @click="pick(p.id, p.block)">{{ p.name }}<small v-if="p.hasCourse">・療程中</small></button>
    </div>
    <template v-for="p in rows" :key="`r-${p.id}`"><p v-if="p.block" class="blocking" :data-who-reason="p.id">{{ p.block }}</p></template>
  </div>
</template>

<style scoped>
.who { display: grid; gap: var(--space-2); margin-bottom: var(--space-4); }
</style>
