<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FormField, PathKey } from '@engine/src'
import { blankField, pathText } from '@engine/src'
import FieldRow from './FieldRow.vue'
import RefInput from './RefInput.vue'
import { useEditor } from '../../stores/editor'
import { isUnder, keyLabel as keyName, recOf, summaryOf, valueField } from '../../lib/formShow'

/**
 * 「名字對到一個值」的物件（屬性、基本功、設施、行情……；v0.1.9 E2b，原本是 JSON 格）：名字沒幾個的（六項屬性）每一個都列出來直接填；
 * 多的只列寫過的，從最下面加一項。值是一組欄位的，一項收成一列，按了才打開。
 */
const props = defineProps<{ field: FormField; at: PathKey[]; value: unknown; readonly?: boolean; /** 名字寫在旁邊另一格的（事件範圍的觸發點） */ names?: Record<string, unknown> }>()
const emit = defineEmits<{ (e: 'commit', v: Record<string, unknown>): void }>()
const ed = useEditor()
const m = computed(() => props.field.map!)
const obj = computed(() => recOf(props.value))
const labels = computed(() => (m.value.options ?? []).map((o) => ({ id: String(o.value), name: o.label })))
const options = computed(() => [...labels.value, ...(m.value.ref ? ed.refsOf(m.value.ref) : [])])
const label = (k: string): string => { const n = props.names?.[k]; return typeof n === 'string' && n ? n : keyName(props.field, k, ed.nameOf, obj.value[k]) }
const every = computed(() => options.value.length > 0 && options.value.length <= 8 && !m.value.value.fields)
const keys = computed(() => [...(every.value ? options.value.map((o) => o.id) : []), ...Object.keys(obj.value).filter((k) => !every.value || !options.value.some((o) => o.id === k))])
const group = computed(() => m.value.value.fields !== undefined)
const open = ref<string | null>(null)
watch(() => ed.focusAt, (f) => { const k = f && keys.value.find((x) => isUnder([...props.at, x], f.path)); if (k) open.value = k }, { immediate: true })
/** 「加一項」加了就清空，換一格新的 */
const round = ref(0)
function add(key: string | undefined): void {
  round.value++
  if (!key || key in obj.value) { open.value = key ?? null; return }
  open.value = key
  emit('commit', { ...obj.value, [key]: ed.table ? blankField(ed.table, m.value.value, { notNull: true }) : null })
}
function drop(key: string): void { const next = { ...obj.value }; delete next[key]; emit('commit', next) }
</script>

<template>
  <div class="ml" :class="{ group }" data-map-list>
    <div v-for="k in keys" :key="k" class="it" :data-map-key="k" :data-path="pathText([...at, k])">
      <button v-if="group" type="button" class="hd" :aria-expanded="open === k" @click="open = open === k ? null : k"><span aria-hidden="true">{{ open === k ? '▾' : '▸' }}</span><b>{{ label(k) }}</b><small class="nt">{{ summaryOf(m.value, obj[k], ed.nameOf) }}</small></button>
      <span v-else class="k" :title="k">{{ label(k) }}</span>
      <FieldRow v-if="!group || open === k" class="v" :field="valueField(field, k)" :at="[...at, k]" :value="obj[k]" :parent="{}" :readonly="readonly" bare />
      <button v-if="!readonly && !every && (!group || open === k)" type="button" class="ic" :aria-label="`拿掉${label(k)}`" data-map-remove @click="drop(k)">✕</button>
    </div>
    <label v-if="!readonly && !every" class="new"><span class="k">加一項</span>
      <RefInput v-if="options.length" :key="round" :value="undefined" :kinds="m.ref" :options="m.options ? labels : undefined" label="加一項" data-map-add @commit="add" />
      <input v-else :key="`t${round}`" class="inp" type="text" placeholder="打名字" aria-label="加一項" data-map-add @change="add(($event.target as HTMLInputElement).value.trim() || undefined)">
    </label>
  </div>
</template>

<style scoped>
.ml { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fill, minmax(min(100%, 130px), 1fr)); align-items: end; min-width: 0; }
.ml.group { grid-template-columns: minmax(0, 1fr); }
.it { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-1); align-items: center; min-width: 0; }
.it > .k, .it > .hd { grid-column: 1 / -1; }
.group > .it { background: var(--bg-2); }
.group > .it > .v { padding: var(--space-3) var(--space-4) var(--space-4); }
.hd { display: flex; gap: var(--space-3); align-items: center; border: 0; background: none; color: var(--ink); padding: var(--space-3) var(--space-4); cursor: pointer; text-align: left; font: 700 var(--fs-sm) var(--font); min-width: 0; }
.nt { color: var(--ink-3); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.new { display: grid; gap: var(--space-1); width: 100%; max-width: 260px; min-width: 0; }
.ic { border: 0; background: none; color: var(--ink-3); cursor: pointer; padding: var(--space-3); font: 800 var(--fs-sm) var(--font); align-self: start; }
.ic:hover { color: var(--ink); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
@media (--bp-phone) { .group > .it > .v { padding-inline: var(--space-2); } }
</style>
