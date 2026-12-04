<script setup lang="ts">
import { ref, watch } from 'vue'

/** 一格 JSON（效果、條件、json 元件共用）：打完（離開輸入框）才換掉值；解析不了就在下面寫原因、不動值。 */
const props = defineProps<{ value: unknown; readonly?: boolean; id?: string; rows?: number }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const pretty = (v: unknown): string => (v === undefined ? '' : JSON.stringify(v, null, 2))
const text = ref(pretty(props.value))
const err = ref<string | null>(null)
watch(() => JSON.stringify(props.value), () => {
  try { if (text.value.trim() !== '' && JSON.stringify(JSON.parse(text.value)) === JSON.stringify(props.value)) return } catch { /* 重畫 */ }
  text.value = pretty(props.value); err.value = null
})
function commit(): void {
  if (props.readonly) return
  if (text.value.trim() === '') { err.value = null; emit('commit', undefined); return }
  try { const v = JSON.parse(text.value); err.value = null; emit('commit', v) } catch (e) { err.value = `JSON 格式錯誤：${(e as Error).message}` }
}
</script>

<template>
  <div class="jb">
    <textarea :id="id" v-model="text" class="inp mono" :rows="rows ?? 5" spellcheck="false" :readonly="readonly" @change="commit" @blur="commit" />
    <small v-if="err" class="msg">{{ err }}</small>
  </div>
</template>

<style scoped>
.jb { display: grid; gap: var(--space-2); min-width: 0; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--mono); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); resize: vertical; }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
</style>
