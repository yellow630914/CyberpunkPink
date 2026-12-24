<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { PICK_SORTS, isFiltered, type PickFilter, type PickSort } from '../../lib/gearPickView'

/**
 * 建角清單的排序與篩選列（第 6 步橋與義體、第 9 步錢與裝備共用；0bb）：搜尋、分類、部位、曝露度、只看買得到的、排序。
 * 只管選項與狀態，清單怎麼排怎麼濾是 lib/gearPickView（引擎的目錄給的欄位，不判斷）。沒有選項的欄（沒有曝露度、沒有分類）不畫。
 */
const props = defineProps<{
  sort: PickSort
  filter: PickFilter
  slotOpts: ReadonlyArray<{ id: string; name: string }>
  expOpts?: readonly number[]
  categoryOpts?: ReadonlyArray<{ id: string; name: string }>
  slotLabel?: string
  /** 排序用的選項（沒給是全部；沒有曝露度的清單把「曝露度」拿掉） */
  sorts?: readonly PickSort[]
}>()
const emit = defineEmits<{ (e: 'update:sort', v: PickSort): void; (e: 'update:filter', v: PickFilter): void; (e: 'reset'): void }>()
const set = (patch: Partial<PickFilter>) => emit('update:filter', { ...props.filter, ...patch })
const sortOpts = () => PICK_SORTS.filter((o) => !props.sorts || props.sorts.includes(o.id))
const val = (e: Event) => (e.target as HTMLSelectElement).value
const root = ref<HTMLElement | null>(null)
/** 黏在頂端時改了條件：從清單的第一樣看起（不然停在原本捲到的中段） */
watch(() => [props.sort, props.filter], async () => {
  await nextTick()
  const el = root.value
  if (!el || el.getBoundingClientRect().top > 1 || getComputedStyle(el).position !== 'sticky') return
  el.style.position = 'static'
  el.scrollIntoView({ block: 'start' })
  el.style.position = ''
})
</script>

<template>
  <div ref="root" class="pickbar" data-pickbar role="group" aria-label="排序與篩選">
    <label class="q">搜尋<input type="search" class="inp" :value="filter.query ?? ''" placeholder="名字、說明、牌子" data-pick-query @input="set({ query: ($event.target as HTMLInputElement).value })"></label>
    <label v-if="categoryOpts && categoryOpts.length > 1">分類<select class="inp" :value="filter.category ?? ''" data-pick-category @change="set({ category: val($event) })"><option value="">全部</option><option v-for="o in categoryOpts" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <label>{{ slotLabel ?? '部位' }}<select class="inp" :value="filter.slot" data-pick-slot @change="set({ slot: val($event) })"><option value="">全部</option><option v-for="o in slotOpts" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <label v-if="expOpts && expOpts.length">曝露度<select class="inp" :value="filter.exposure ?? ''" data-pick-exposure @change="set({ exposure: val($event) === '' ? null : Number(val($event)) })"><option value="">全部</option><option v-for="n in expOpts" :key="n" :value="n">{{ n }}</option></select></label>
    <label class="chk"><input type="checkbox" :checked="filter.onlyAvailable" data-pick-available @change="set({ onlyAvailable: ($event.target as HTMLInputElement).checked })">只看買得到的</label>
    <label>排序<select class="inp" :value="sort" data-pick-sort @change="emit('update:sort', val($event) as PickSort)"><option v-for="o in sortOpts()" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <button v-if="sort !== 'default' || isFiltered(filter)" type="button" class="btn sm ghost" data-pick-reset @click="emit('reset')">清除</button>
  </div>
</template>

<style scoped>
.pickbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin: 0 0 var(--space-3); }
.pickbar label { display: inline-flex; align-items: center; gap: var(--space-2); font-size: var(--fs-sm); color: var(--ink-3); }
.inp { min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-sm) var(--font); }
.pickbar .chk { color: var(--ink-2); }
.pickbar .q .inp { min-width: 0; width: 180px; }
/* 排成一欄的畫面清單很長：黏在頂端，捲到哪裡都能搜尋、篩選 */
@media (max-width: 960px) { .pickbar { position: sticky; top: 0; z-index: 4; padding: var(--space-3) 0; background: var(--bg-1); box-shadow: 0 2px 0 var(--line); } }
@media (max-width: 640px) { .pickbar { gap: var(--space-2); } .pickbar .q { flex: 1 1 100%; } .pickbar .q .inp { flex: 1; width: auto; } }
@media (--bp-phone-low) { .pickbar { flex-wrap: nowrap; overflow-x: auto; } .pickbar > * { flex: none; } }
</style>
