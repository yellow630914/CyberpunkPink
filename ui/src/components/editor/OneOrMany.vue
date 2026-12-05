<script setup lang="ts">
import { computed } from 'vue'
import { modeOf, moveAt, setAt, switchMode } from '../../lib/oneOrMany'

/**
 * 「一個或一串字串」的編輯元件（oneOf：字串或字串陣列；mirror_foe：一個敵人 id 或依深度的陣列，M7-engine-A、dev/adr/0040）。
 * 兩種寫法用切換選；陣列一列一項，可以上移、下移、拿掉、加一項。只編排：格式與 id 查不查得到是引擎的檢查（問題貼在欄位下面）。
 */
const props = defineProps<{ value: unknown; readonly?: boolean; id?: string; ids?: string[]; listId?: string; itemLabel?: string }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const mode = computed(() => modeOf(props.value))
const items = computed<string[]>(() => (Array.isArray(props.value) ? props.value.map(String) : []))
const text = computed(() => (typeof props.value === 'string' ? props.value : ''))
const label = computed(() => props.itemLabel ?? '第')
const commit = (v: unknown): void => emit('commit', v)
</script>

<template>
  <div class="oom" data-one-or-many :data-mode="mode">
    <div class="seg" role="group" aria-label="寫法">
      <button type="button" class="btn sm" :class="{ pri: mode === 'one' }" :aria-pressed="mode === 'one'" :aria-disabled="readonly ? 'true' : undefined" data-oom-one @click="!readonly && mode !== 'one' && commit(switchMode(value, 'one'))">一個</button>
      <button type="button" class="btn sm" :class="{ pri: mode === 'many' }" :aria-pressed="mode === 'many'" :aria-disabled="readonly ? 'true' : undefined" data-oom-many @click="!readonly && mode !== 'many' && commit(switchMode(value, 'many'))">一串（依順序）</button>
    </div>
    <datalist v-if="listId" :id="listId"><option v-for="o in ids ?? []" :key="o" :value="o" /></datalist>
    <input v-if="mode === 'one'" :id="id" class="inp mono" type="text" :list="listId" :readonly="readonly" :value="text" data-oom-text @change="commit(($event.target as HTMLInputElement).value)">
    <div v-else class="rows">
      <div v-for="(t, i) in items" :key="i" class="row" data-oom-row>
        <span class="n mono">{{ label }} {{ i + 1 }} 項</span>
        <input class="inp mono" type="text" :list="listId" :readonly="readonly" :value="t" :aria-label="`${label} ${i + 1} 項`" data-oom-item @change="commit(setAt(items, i, ($event.target as HTMLInputElement).value))">
        <template v-if="!readonly">
          <button type="button" class="btn sm ghost" :aria-disabled="i === 0 ? 'true' : undefined" :aria-label="`第 ${i + 1} 項上移`" @click="i > 0 && commit(moveAt(items, i, -1))">↑</button>
          <button type="button" class="btn sm ghost" :aria-disabled="i === items.length - 1 ? 'true' : undefined" :aria-label="`第 ${i + 1} 項下移`" @click="i < items.length - 1 && commit(moveAt(items, i, 1))">↓</button>
          <button type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 項`" data-oom-remove @click="commit(items.filter((_, j) => j !== i))">拿掉</button>
        </template>
      </div>
      <div v-if="!items.length" class="empty-note">（空）</div>
      <div v-if="!readonly" class="go left"><button type="button" class="btn sm" data-oom-add @click="commit([...items, ''])">加一項</button></div>
    </div>
  </div>
</template>

<style scoped>
.oom { display: grid; gap: var(--space-3); min-width: 0; }
.seg { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.rows { display: grid; gap: var(--space-2); }
.row { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; min-width: 0; }
.n { font-size: var(--fs-fine); color: var(--ink-3); min-width: 5em; }
.inp { flex: 1; width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp.mono { font-family: var(--mono); }
.row .inp { flex: 1 1 10em; }
</style>
