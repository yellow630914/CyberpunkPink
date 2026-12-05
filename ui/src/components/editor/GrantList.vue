<script setup lang="ts">
import { computed } from 'vue'
import type { PathKey } from '@engine/src'
import { pathText } from '@engine/src'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import FieldRow from './FieldRow.vue'
import JsonBox from './JsonBox.vue'
import { moveAt } from '../../lib/oneOrMany'

/**
 * 特質「取得時的效果」（grant）的列表元件（M7-perk-stats、dev/adr/0041）：一列一筆效果，先選哪一種（引擎登錄表裡的事件效果，例：欠著人情 owed），
 * 再照那一種的參數表畫欄位（引擎的 effectKinds：fields 與 blank）。沒有參數表的種類整筆用 JSON 欄。
 * 取得的那一刻結算一次、拿掉不退回；種類有沒有人註冊、欄位對不對都是引擎的檢查（問題貼在欄位下面），這裡不判斷。
 */
const props = defineProps<{ at: PathKey[]; value: unknown; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const eng = useEngine()
type Row = Record<string, unknown>
const rows = computed<Row[]>(() => (Array.isArray(props.value) ? props.value.map((r) => (r !== null && typeof r === 'object' && !Array.isArray(r) ? (r as Row) : {})) : []))
const kinds = computed(() => eng.studio.effectKinds())
const infoOf = (r: Row) => kinds.value.find((k) => k.kind === r.kind)
const commit = (next: Row[]): void => emit('commit', next)
const problems = (i: number) => {
  const p = pathText([...props.at, i])
  return ed.selfProblems.filter((x) => x.path === p || x.path.startsWith(`${p}.`))
}
function setKind(i: number, kind: string): void {
  const info = kinds.value.find((k) => k.kind === kind)
  commit(rows.value.map((r, j) => (j === i ? { ...(info?.blank ?? { kind }) } : r)))
}
function add(): void { const first = kinds.value[0]; commit([...rows.value, { ...(first?.blank ?? { kind: '' }) }]) }
const rowOnly = (r: Row): Row => { const { kind, ...rest } = r; void kind; return rest }
</script>

<template>
  <div class="grants" data-grant-list>
    <div v-for="(r, i) in rows" :key="i" class="eff" data-grant-row>
      <div class="top">
        <b class="n">第 {{ i + 1 }} 筆</b>
        <select class="inp k" :disabled="readonly" :value="typeof r.kind === 'string' ? r.kind : ''" :aria-label="`第 ${i + 1} 筆的種類`" data-grant-kind @change="setKind(i, ($event.target as HTMLSelectElement).value)">
          <option v-if="!infoOf(r)" :value="typeof r.kind === 'string' ? r.kind : ''">{{ typeof r.kind === 'string' && r.kind ? `${r.kind}（登錄表裡沒有）` : '（沒選）' }}</option>
          <option v-for="k in kinds" :key="k.kind" :value="k.kind">{{ k.label }}（{{ k.kind }}）</option>
        </select>
        <span class="grow" />
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-disabled="i === 0 ? 'true' : undefined" :aria-label="`第 ${i + 1} 筆上移`" @click="i > 0 && commit(moveAt(rows, i, -1))">上移</button>
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-disabled="i === rows.length - 1 ? 'true' : undefined" :aria-label="`第 ${i + 1} 筆下移`" @click="i < rows.length - 1 && commit(moveAt(rows, i, 1))">下移</button>
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 筆`" data-grant-remove @click="commit(rows.filter((_, j) => j !== i))">拿掉</button>
      </div>
      <small v-if="infoOf(r)?.help" class="k">{{ infoOf(r)!.help }}</small>
      <div v-if="infoOf(r)?.fields" class="grid">
        <FieldRow v-for="f in infoOf(r)!.fields!" :key="f.key" :field="f" :at="[...at, i, f.key]" :value="r[f.key]" :parent="r" :readonly="readonly" />
      </div>
      <JsonBox v-else :value="rowOnly(r)" :readonly="readonly" :rows="4" data-grant-json @commit="commit(rows.map((x, j) => (j === i ? { kind: r.kind, ...(($event ?? {}) as Row) } : x)))" />
      <small v-for="p in problems(i)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <div v-if="!rows.length" class="empty-note">（取得時沒有額外的效果）</div>
    <div v-if="!readonly" class="go left"><button type="button" class="btn sm" data-grant-add @click="add">加一筆</button></div>
  </div>
</template>

<style scoped>
.grants { display: grid; gap: var(--space-3); min-width: 0; }
.eff { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-1); min-width: 0; box-shadow: inset 3px 0 0 var(--b); }
.top { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.n { font-size: var(--fs-sm); }
.grow { flex: 1; }
.grid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
.k { color: var(--ink-3); }
.inp { width: auto; flex: 0 1 18em; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
</style>
