<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useEditor } from '../../stores/editor'

/**
 * 一格 JSON（效果、條件、json 元件共用）：打完（離開輸入框）才換掉值；解析不了就在下面寫原因、不動值。
 * path 是這一格在整筆裡的位置：寫壞時告訴 store，改好之前不能存（v0.1.9 E1 的 noteBadJson）。
 */
const props = defineProps<{ value: unknown; readonly?: boolean; id?: string; rows?: number; path?: string }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const pretty = (v: unknown): string => (v === undefined ? '' : JSON.stringify(v, null, 2))
const text = ref(pretty(props.value))
const err = ref<string | null>(null)
function setErr(msg: string | null): void { err.value = msg; if (props.path) ed.noteBadJson(props.path, msg) }
watch(() => JSON.stringify(props.value), () => {
  try { if (text.value.trim() !== '' && JSON.stringify(JSON.parse(text.value)) === JSON.stringify(props.value)) return } catch { /* 重畫 */ }
  text.value = pretty(props.value); setErr(null)
})
function commit(): void {
  if (props.readonly) return
  if (text.value.trim() === '') { setErr(null); if (props.value !== undefined) emit('commit', undefined); return }
  try {
    const v: unknown = JSON.parse(text.value)
    setErr(null)
    if (JSON.stringify(v) !== JSON.stringify(props.value)) emit('commit', v)
  } catch (e) { setErr(`JSON 格式錯誤：${(e as Error).message}`) }
}
onBeforeUnmount(() => { if (err.value !== null) setErr(null) })
</script>

<template>
  <div class="jb">
    <textarea :id="id" v-model="text" class="inp mono" :rows="rows ?? 5" spellcheck="false" aria-label="JSON" :readonly="readonly" @change="commit" @blur="commit" />
    <small v-if="err" class="msg">{{ err }}</small>
  </div>
</template>

<style scoped>
.jb { display: grid; gap: var(--space-2); min-width: 0; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--mono); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); resize: vertical; }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
</style>
