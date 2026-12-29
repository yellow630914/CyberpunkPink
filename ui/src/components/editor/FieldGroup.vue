<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import type { FieldLayout, FormField, PathKey } from '@engine/src'
import { AUTO_KEYS, DESC_GROUP_LABEL, isFilled, pathText, splitFields } from '@engine/src'
import Hint from '../Hint.vue'
import FieldRow from './FieldRow.vue'
import { useEditor } from '../../stores/editor'
import { DESC_GROUP_NOTE } from '../../lib/descView'
import { findMore, formShow, stepUnder } from '../../lib/formShow'

/**
 * 一格物件的欄位（v0.1.9 E2b；最外層的表單、任務點、選項、結局、一筆效果……都是它）：先看到引擎 splitFields 說要攤開的，
 * 其餘收成一顆「更多欄位」，打開是照組排的欄位名，按一個就出現那一格；有錯的、檢查欄點過來的自己出現。
 * 按出來的、填過的這一次編輯裡不再縮回去（清空之後還能重打）。「全部顯示」時每一組直接攤開。
 */
const props = defineProps<{ fields: readonly FormField[]; layout: FieldLayout; at: PathKey[]; value: Record<string, unknown>; readonly?: boolean; idle?: boolean; also?: readonly string[] }>()
const ed = useEditor()
const top = computed(() => props.at.length === 0)
const split = computed(() => splitFields(props.fields, props.layout, props.value))
const kept = reactive(new Set<string>())
const show = computed(() => formShow(split.value, props.layout, kept))
const count = computed(() => show.value.more.reduce((n, g) => (g.off ? n : n + g.fields.length), 0))
const inMore = (key: unknown): boolean => typeof key === 'string' && props.layout.more.some((g) => g.keys.includes(key))
// 收在更多裡、現在填著的記下來
watch(() => props.fields.filter((f) => inMore(f.key) && !AUTO_KEYS.includes(f.key) && isFilled(f, props.value[f.key])).map((f) => f.key), (keys) => { for (const k of keys) kept.add(k) }, { immediate: true })
// 有錯的、要跳過去的那一格不能收著
watch(() => [ed.focusAt?.path ?? '', ...ed.selfProblems.filter((p) => p.level === 'error').map((p) => p.path || p.at || '')], (paths) => {
  for (const p of paths) { const k = p && stepUnder(props.at, p); if (k && inMore(k)) kept.add(k as string) }
}, { immediate: true })
/** 表單沒畫出來的鍵：原樣留著；代號只在「全部顯示」時寫出來 */
const others = computed(() => Object.keys(props.value).filter((k) => !props.fields.some((f) => f.key === k) && !props.also?.includes(k)))

const open = ref(false)
const q = ref('')
const found = computed(() => findMore(show.value.more, q.value))
const root = ref<HTMLElement | null>(null)
async function add(keys: readonly string[]): Promise<void> {
  for (const k of keys) kept.add(k)
  if (count.value === 0) open.value = false
  await nextTick()
  const row = [...(root.value?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find((el) => el.dataset.path === pathText([...props.at, keys[0]!]))
  row?.querySelector<HTMLElement>('input, select, textarea, button:not(.hint)')?.focus()
}
/** 只剩幾格就不必再選一次 */
function toggle(): void { if (!open.value && count.value <= 3) void add(show.value.more.filter((g) => !g.off).flatMap((g) => g.fields.map((f) => f.key))); else { open.value = !open.value; q.value = ''; if (open.value) void nextTick(() => root.value?.querySelector('[data-more-panel]')?.scrollIntoView?.({ block: 'nearest' })) } }
const roOf = (f: FormField): boolean => !!props.readonly || (top.value && f.key === 'id' && !ed.isNew)
</script>

<template>
  <div ref="root" class="fg" :class="{ top }" data-group>
    <FieldRow v-for="f in show.shown" :key="f.key" :field="f" :at="[...at, f.key]" :value="value[f.key]" :parent="value" :idle="idle" :extra="inMore(f.key)" :readonly="roOf(f)" />
    <template v-if="ed.showAll">
      <section v-for="g in show.more" :key="g.label" class="sec" :data-group-open="g.label">
        <p class="setgrp">{{ g.label }}<Hint v-if="g.label === DESC_GROUP_LABEL" :text="DESC_GROUP_NOTE" /></p>
        <FieldRow v-for="f in g.fields" :key="f.key" :field="f" :at="[...at, f.key]" :value="value[f.key]" :parent="value" :readonly="roOf(f)" />
      </section>
    </template>
    <small v-if="others.length && ed.showAll" class="k wide" data-others>{{ others.join('、') }}（原樣留著，在 JSON 分頁改）</small>
    <div v-if="top || (count && !ed.showAll)" class="wide mo">
      <div class="mb">
        <button v-if="count && !ed.showAll" type="button" class="btn sm ghost" :aria-expanded="open" :data-more-fields="count" @click="toggle">{{ top ? '更多欄位' : '更多' }} {{ count }}<span aria-hidden="true"> {{ open ? '▾' : '▸' }}</span></button>
        <button v-if="top && !ed.showAll && (count || show.more.length)" type="button" class="lk" data-show-all @click="ed.setShowAll(true)">全部顯示</button>
      </div>
      <div v-if="open && !ed.showAll" class="mp" data-more-panel>
        <input v-if="count > 8" v-model="q" class="inp" type="search" placeholder="找欄位" aria-label="找欄位" autocomplete="off" data-more-query>
        <div v-for="g in found" :key="g.label" class="mg">
          <button type="button" class="gl" title="整組打開" :data-more-group="g.label" @click="add(g.fields.map(f => f.key))">{{ g.label }}</button>
          <Hint v-if="g.label === DESC_GROUP_LABEL" :text="DESC_GROUP_NOTE" />
          <button v-for="f in g.fields" :key="f.key" type="button" class="tag ch" :title="f.key" :data-more-field="f.key" @click="add([f.key])">{{ f.label }}</button>
        </div>
        <p v-if="!found.length" class="empty-note">沒有符合的欄位。</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fg, .sec { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); align-items: start; grid-auto-flow: row dense; min-width: 0; }
.sec, .wide, .fg :deep(> .wide), .sec > :deep(.wide) { grid-column: 1 / -1; }
.sec > .setgrp { grid-column: 1 / -1; margin: var(--space-3) 0 0; }
.mo { display: grid; gap: var(--space-3); min-width: 0; }
.mb { display: flex; gap: var(--space-4); align-items: center; }
.lk { border: 0; background: none; padding: var(--space-2); color: var(--ink-3); font: 700 var(--fs-fine) var(--font); text-decoration: underline; cursor: pointer; }
.mp { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-2); min-width: 0; }
.mg { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.gl { border: 0; background: none; padding: var(--space-1) var(--space-3) var(--space-1) 0; color: var(--ink-3); font: 800 var(--fs-fine) var(--font); cursor: pointer; }
.gl:hover { color: var(--ink); }
.ch { border: 0; cursor: pointer; font-family: inherit; background: var(--bg-3); color: var(--ink); }
.ch:hover { background: var(--a); color: var(--on-a); }
.inp { width: 100%; max-width: 260px; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
</style>
