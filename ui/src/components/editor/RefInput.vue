<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { textHas } from '../../i18n/script'
import { useEditor } from '../../stores/editor'

/**
 * 引用別筆的一格（v0.1.9 E2b）：顯示名字，打名字或代號都找得到（繁簡不分），存的是代號。查不到就在下面標，字照樣收。
 * 選項是世界裡那幾種的每一筆（kinds），或外面給的一份（options；例：那個街區的設施）；extra 是另外可以寫的代號（例：$a）。near 是同一個區，排在前面。
 */
interface Opt { id: string; name: string }
const props = defineProps<{ value: unknown; kinds?: readonly string[]; options?: readonly Opt[]; extra?: readonly Opt[]; near?: string; readonly?: boolean; id?: string; label?: string }>()
const emit = defineEmits<{ (e: 'commit', v: string | undefined): void }>()
const ed = useEditor()
const MAX = 40
const val = computed(() => (typeof props.value === 'string' ? props.value : ''))
/** NPC 的日子裡，條件與動態寫的那個人自己 */
const SELF: Opt = { id: '$self', name: '那個人自己' }
const fixed = computed<Opt[]>(() => {
  const rows = [...(props.extra ?? []), ...(props.options ?? [])]
  return ed.kind === 'npc_life' && props.kinds?.includes('npc') && !rows.some((o) => o.id === SELF.id) ? [SELF, ...rows] : rows
})
const known = computed(() => fixed.value.find((o) => o.id === val.value)?.name ?? (props.kinds ? ed.nameOf(props.kinds, val.value) : null))
/** 同名的不只一筆時帶代號，才分得出來 */
const labelOf = (o: Opt): string => (fixed.value.some((x) => x.id === o.id) || ed.refTo(props.kinds ?? [], o.name)?.id === o.id ? o.name : `${o.name}（${o.id}）`)
const shown = computed(() => (known.value === null ? val.value : labelOf({ id: val.value, name: known.value })))
const lost = computed(() => val.value !== '' && known.value === null && !val.value.startsWith('$') && !!(props.kinds?.length || props.options))

const box = ref<HTMLInputElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const open = ref(false)
/** 正在打的字；null 是沒有在改 */
const typed = ref<string | null>(null)
const at = ref(-1)
let picked: string | null = null
const all = computed<Opt[]>(() => {
  if (!open.value) return []
  const rows: Opt[] = [...fixed.value, ...ed.refsOf(props.kinds ?? [])]
  if (!props.near) return rows
  const here = (o: Opt): number => (ed.entryOf(props.kinds ?? [], o.id)?.district === props.near ? 0 : 1)
  return rows.map((o) => [here(o), o] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
})
const hits = computed(() => { const q = (typed.value ?? '').trim(); return all.value.filter((o) => textHas(o.name, q) || o.id.includes(q)) })
/** 這份選項裡同名的 */
const twins = computed(() => { const n = new Map<string, number>(); for (const o of all.value) n.set(o.name, (n.get(o.name) ?? 0) + 1); return n })
const list = computed(() => hits.value.slice(0, MAX))

function show(): void {
  if (props.readonly || open.value) return
  open.value = true; at.value = -1
  void nextTick(() => menu.value?.scrollIntoView?.({ block: 'nearest' }))
}
function onInput(e: Event): void { typed.value = (e.target as HTMLInputElement).value; at.value = -1; show() }
function idOf(t: string): string | undefined {
  if (picked !== null) return picked
  if (t === '') return undefined
  if (t === shown.value) return val.value
  const inner = /（([^（）]+)）$/.exec(t)?.[1]
  const f = fixed.value.find((o) => o.id === t || o.name === t)
  return f?.id ?? ed.refTo(props.kinds ?? [], t)?.id ?? (inner && ed.nameOf(props.kinds ?? [], inner) !== null ? inner : t)
}
/** 格子離開、或選了一個：收進草稿 */
function onChange(e: Event): void {
  const id = idOf((e.target as HTMLInputElement).value.trim())
  picked = null; typed.value = null; open.value = false
  if (id !== (val.value || undefined)) emit('commit', id)
}
function pick(o: Opt): void {
  picked = o.id
  // 和打完離開走同一條路：外面靠 change 知道這一格收好了
  box.value?.dispatchEvent(new Event('change', { bubbles: true }))
}
function onKey(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); show()
    const n = list.value.length
    if (n) at.value = (at.value + (e.key === 'ArrowDown' ? 1 : -1) + n + (at.value < 0 && e.key === 'ArrowUp' ? 1 : 0)) % n
  } else if (e.key === 'Enter' && open.value && list.value[at.value]) { e.preventDefault(); pick(list.value[at.value]!) } else if (e.key === 'Escape' && open.value) { e.stopPropagation(); open.value = false }
}
</script>

<template>
  <div class="rf" data-ref-input>
    <input :id="id" ref="box" class="inp" type="text" autocomplete="off" role="combobox" :aria-expanded="open" :aria-label="label" :title="val || undefined" :readonly="readonly" :value="typed ?? shown" placeholder="選一個，或打名字找" @focus="show" @click="show" @input="onInput" @change="onChange" @blur="open = false" @keydown="onKey">
    <ul v-if="open" ref="menu" class="mn" role="listbox" data-ref-menu>
      <li v-for="(o, i) in list" :key="o.id" role="option" :aria-selected="o.id === val" :class="{ on: i === at }" :title="o.id" @mousedown.prevent="pick(o)">{{ o.name }}<small v-if="ed.showAll || twins.get(o.name)! > 1" class="mono"> {{ o.id }}</small></li>
      <li v-if="!list.length" class="none">沒有符合的</li>
      <li v-else-if="hits.length > MAX" class="none">還有 {{ hits.length - MAX }} 個，打字縮小</li>
    </ul>
    <small v-if="lost" class="msg" data-ref-lost>找不到「{{ val }}」</small>
  </div>
</template>

<style scoped>
.rf { position: relative; display: grid; gap: var(--space-1); min-width: 0; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp[readonly] { opacity: .7; }
.mn { position: absolute; top: 100%; left: 0; right: 0; z-index: var(--z-sheet); margin: 0; padding: var(--space-1); list-style: none; max-height: 260px; overflow-y: auto; background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line), var(--shadow); }
.mn li { padding: var(--space-2) var(--space-3); cursor: pointer; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.mn li:hover, .mn li.on { background: var(--bg-3); }
.mn small, .mn .none { color: var(--ink-3); }
.mn .none { cursor: default; font-size: var(--fs-fine); }
.msg { color: var(--warn); font-size: var(--fs-fine); font-weight: 800; }
@media (--bp-touch) { .mn li { padding-block: var(--space-4); } }
</style>
