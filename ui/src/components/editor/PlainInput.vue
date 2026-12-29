<script setup lang="ts">
import { computed } from 'vue'
import type { FormField } from '@engine/src'
import RefInput from './RefInput.vue'
import { primFrom, primsOf, primText, spareOf } from '../../lib/formShow'

/**
 * 「一個值，或一串同樣的值」與「數字或公式」的一格（v0.1.9 E2b；原本是 JSON 格）：固定選項的排成一顆一顆按，引用的一格一個，其餘打字、用頓號分開。
 * 只有一個就寫成一個、好幾個寫成一串；原本寫成一串的照舊是一串。
 */
const props = defineProps<{ field: FormField; value: unknown; readonly?: boolean; id?: string; /** 這一筆自己取的名字（連動、結局……） */ local?: ReadonlyArray<{ id: string; name: string }>; near?: string }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const prims = computed(() => primsOf(props.field))
const list = computed<unknown[]>(() => (Array.isArray(props.value) ? props.value : props.value === undefined || props.value === '' ? [] : [props.value]))
const options = computed(() => props.field.options ?? props.field.item?.options)
const refs = computed(() => props.field.ref ?? props.field.item?.ref)
/** 引用的、或有已知的字的：一格一個，顯示名字 */
const spare = computed(() => { const own = spareOf(props.field); return own || props.local ? [...(props.local ?? []), ...(own ?? [])] : undefined })
const named = computed(() => refs.value !== undefined || spare.value !== undefined)
const many = computed(() => props.field.item !== undefined || (props.field.node.oneOf ?? []).some((b) => b.type === 'array'))
function put(next: unknown[]): void { emit('commit', next.length === 0 ? undefined : next.length === 1 && !Array.isArray(props.value) ? next[0] : next) }
function flip(v: unknown): void { put(list.value.includes(v) ? list.value.filter((x) => x !== v) : (options.value ?? []).map((o) => o.value).filter((x) => x === v || list.value.includes(x))) }
function setAt(i: number, v: string | undefined): void { const a = [...list.value]; if (v === undefined) a.splice(i, 1); else a[i] = primFrom(v, prims.value); put(a) }
function onText(raw: string): void { put((many.value ? raw.split(/[,，、\n]/) : [raw]).map((x) => x.trim()).filter(Boolean).map((x) => primFrom(x, prims.value))) }
</script>

<template>
  <div v-if="options && many" class="chips" data-plain="options">
    <button v-for="o in options" :key="String(o.value)" type="button" class="tag chip" :class="{ hot: list.includes(o.value) }" :aria-pressed="list.includes(o.value)" :aria-disabled="readonly ? 'true' : undefined" @click="!readonly && flip(o.value)">{{ o.label }}</button>
  </div>
  <div v-else-if="named" class="refs" data-plain="refs">
    <RefInput v-for="i in list.length + (readonly || (!many && list.length) ? 0 : 1)" :id="i === 1 ? id : undefined" :key="i" :value="i > list.length ? undefined : String(list[i - 1])" :kinds="refs" :extra="spare" :near="near" :label="field.label" :readonly="readonly" @commit="setAt(i - 1, $event)" />
  </div>
  <input v-else :id="id" class="inp" type="text" data-plain="text" :aria-label="field.label" :readonly="readonly" :value="list.map(primText).join('、')" :placeholder="many ? '可以寫好幾個，用頓號分開' : undefined" @change="onText(($event.target as HTMLInputElement).value)">
</template>

<style scoped>
.chips { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.chip { border: 0; cursor: pointer; font-family: inherit; }
.chip:not(.hot) { box-shadow: inset 0 0 0 1px var(--line); }
.refs { display: grid; gap: var(--space-2); min-width: 0; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
</style>
