<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormField, PathKey } from '@engine/src'
import { blankItem, pathText } from '@engine/src'
import FieldRow from './FieldRow.vue'
import { useEditor } from '../../stores/editor'
import { withLocalNames } from '../../lib/localRefs'
import { cardHead, isCard, isUnder, recOf, stepUnder } from '../../lib/formShow'

/**
 * 一串內容（任務點、選項、結局、登場角色、敵人……；v0.1.9 E2b）：欄位多的一筆收成一張卡，收著時只寫標題與重點，按了才打開；
 * 欄位少的直接一列一筆。可以上下移、複製、拿掉（卡片拿掉要按兩次）。加一筆由外面做（空白值與編號是引擎的）。
 */
const props = defineProps<{ field: FormField; at: PathKey[]; value: readonly unknown[]; readonly?: boolean; openLast?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown[]): void; (e: 'add'): void }>()
const ed = useEditor()
const item = computed(() => props.field.item)
const cards = computed(() => isCard(item.value))
/** 一筆只有一個值（街區、數字）：排成好幾欄 */
const small = computed(() => !cards.value && item.value !== undefined && !item.value.fields && !['longtext', 'json', 'effects', 'requires'].includes(item.value.widget))
/** 每一筆一個不變的號碼：移動、拿掉別筆時，打開的還是同一張 */
let next = 0
const ids = ref<number[]>([])
const open = reactive(new Set<number>())
/** 打開過的收起來只是藏著：打到一半的 JSON、展開的欄位都留著 */
const seen = reactive(new Set<number>())
let adding = props.openLast === true
function openOnly(id: number): void { open.clear(); open.add(id); seen.add(id) }
watch(() => props.value.length, (n) => {
  while (ids.value.length < n) ids.value.push(next++)
  ids.value.length = n
  if (adding && n > 0) openOnly(ids.value[n - 1]!)
  adding = false
}, { immediate: true, flush: 'sync' })
watch(() => ed.focusAt, (f) => {
  const i = f && stepUnder(props.at, f.path)
  if (typeof i === 'number' && ids.value[i] !== undefined) { open.add(ids.value[i]!); seen.add(ids.value[i]!) }
}, { immediate: true })
function toggle(id: number): void { if (open.has(id)) open.delete(id); else { open.add(id); seen.add(id) } }
const add = (): void => { adding = true; emit('add') }
function reorder(order: number[]): void { ids.value = order.map((i) => ids.value[i]!); emit('commit', order.map((i) => props.value[i])) }
function move(i: number, d: -1 | 1): void { const o = props.value.map((_, j) => j); [o[i], o[i + d]] = [o[i + d]!, o[i]!]; reorder(o) }
/** 卡片要按兩次才拿掉 */
const arm = ref<number | null>(null)
function remove(i: number): void {
  const id = ids.value[i]!
  if (cards.value && arm.value !== id) { arm.value = id; return }
  arm.value = null
  reorder(props.value.map((_, j) => j).filter((j) => j !== i))
}
/** 複製一筆接在後面；有編號的接著編 */
function copy(i: number): void {
  const v = JSON.parse(JSON.stringify(props.value[i])) as unknown
  const blank = ed.table && item.value ? recOf(blankItem(ed.table, item.value, props.value)) : {}
  if (recOf(v).id !== undefined && blank.id !== undefined) (v as Record<string, unknown>).id = blank.id
  ids.value.splice(i + 1, 0, next++)
  openOnly(ids.value[i + 1]!)
  emit('commit', [...props.value.slice(0, i + 1), v, ...props.value.slice(i + 1)])
}
const heads = computed(() => (cards.value && item.value ? props.value.map((v) => cardHead(item.value!, withLocalNames(item.value!.fields ?? [], v, ed.kind, ed.draft, ed.entryOf), ed.nameOf)) : []))
const bad = (i: number): boolean => ed.selfProblems.some((p) => p.level === 'error' && isUnder([...props.at, i], p.path || p.at || ''))
</script>

<template>
  <div class="il" :class="{ cards, small }" data-item-list>
    <template v-if="item && cards">
      <article v-for="(v, i) in value" :key="ids[i]" class="card" :class="{ open: open.has(ids[i]!) }" :data-card="i" :data-path="pathText([...at, i])">
        <button type="button" class="hd" :aria-expanded="open.has(ids[i]!)" data-card-head @click="toggle(ids[i]!)">
          <span aria-hidden="true">{{ open.has(ids[i]!) ? '▾' : '▸' }}</span><span class="no">{{ i + 1 }}</span>
          <b class="t" :class="{ no: !heads[i]!.title }">{{ heads[i]!.title || '（還沒寫）' }}</b>
          <small v-for="n in heads[i]!.notes" :key="n" class="nt">{{ n }}</small>
          <i v-if="bad(i)" class="rdot" role="img" aria-label="有錯" />
        </button>
        <div v-if="seen.has(ids[i]!)" v-show="open.has(ids[i]!)" class="bd">
          <FieldRow :field="item" :at="[...at, i]" :value="v" :parent="{}" :readonly="readonly" bare />
          <div v-if="!readonly" class="act">
            <button v-if="i > 0" type="button" class="btn sm ghost" @click="move(i, -1)">上移</button>
            <button v-if="i < value.length - 1" type="button" class="btn sm ghost" @click="move(i, 1)">下移</button>
            <button type="button" class="btn sm ghost" data-card-copy @click="copy(i)">複製</button>
            <button type="button" class="btn sm ghost" data-card-remove @click="remove(i)" @blur="arm = null">{{ arm === ids[i] ? '再按一次拿掉' : '拿掉' }}</button>
          </div>
        </div>
      </article>
    </template>
    <template v-else-if="item">
      <div v-for="(v, i) in value" :key="ids[i]" class="row" data-item-row>
        <FieldRow :field="item" :at="[...at, i]" :value="v" :parent="{}" :readonly="readonly" bare />
        <button v-if="!readonly" type="button" class="ic" :aria-label="`拿掉第 ${i + 1} 筆`" data-item-remove @click="remove(i)">✕</button>
      </div>
    </template>
    <button v-if="!readonly && item" type="button" class="btn sm ghost add" data-item-add @click="add">＋ 加一筆</button>
  </div>
</template>

<style scoped>
.il { display: grid; gap: var(--space-2); min-width: 0; }
.il.small { grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr)); align-items: center; }
.card { background: var(--bg-2); min-width: 0; }
.hd { display: flex; gap: var(--space-3); align-items: center; width: 100%; min-width: 0; border: 0; background: none; color: var(--ink); padding: var(--space-3) var(--space-4); text-align: left; cursor: pointer; font: 700 var(--fs-sm) var(--font); }
.hd:hover { background: var(--bg-3); }
.card.open > .hd { box-shadow: inset 3px 0 0 var(--a); }
.no { color: var(--ink-3); }
.t { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nt { flex: 0 1 auto; min-width: 0; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-3); font-size: var(--fs-fine); }
.rdot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
.bd { display: grid; gap: var(--space-4); padding: var(--space-3) var(--space-4) var(--space-4); }
.act { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.row { display: flex; gap: var(--space-2); align-items: start; min-width: 0; }
.ic { flex: none; border: 0; background: none; color: var(--ink-3); cursor: pointer; padding: var(--space-3); font: 800 var(--fs-sm) var(--font); }
.ic:hover { color: var(--ink); }
.add { justify-self: start; }
/* 手機：一層一層進去不再加左右的留白，用左邊一條線分層 */
@media (--bp-phone) {
  .hd { padding-inline: var(--space-3); }
  .bd { padding: var(--space-2) 0 var(--space-3) var(--space-3); box-shadow: inset 2px 0 0 var(--line); }
}
</style>
