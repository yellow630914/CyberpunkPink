<script setup lang="ts">
import { computed } from 'vue'
import type { CondKind, CondRow, CondShape, PathKey } from '@engine/src'
import { addCond, canFlip, condChoices, dropCond, flipCond, joinConds, pathText, putCond, readConds } from '@engine/src'
import Hint from '../Hint.vue'
import CondList from './CondList.vue'
import FieldGroup from './FieldGroup.vue'
import FieldRow from './FieldRow.vue'
import JsonBox from './JsonBox.vue'
import PairInput from './PairInput.vue'
import { useEditor } from '../../stores/editor'
import { kindsFor } from '../../lib/condKinds'
import { recOf, stepUnder } from '../../lib/formShow'

/**
 * 條件（v0.1.9 E2c；全部種類共用）：一條一列，先選種類，再填那一種的格子；兩條以上才問「全部都要」還是「任一條」。
 * 寫法（一個、一串、鍵值物件、旗標的簡寫）與改了之後怎麼組回去都是引擎的 conds；這裡只畫。認不得的種類整條留 JSON 格。
 */
const props = defineProps<{ form: CondShape; at: PathKey[]; value: unknown; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const list = computed(() => readConds(props.form, props.value) ?? { join: 'all' as const, rows: [] })
const kinds = computed(() => kindsFor(props.form))
const kindOf = (r: CondRow): CondKind | undefined => kinds.value.find((k) => k.kind === r.kind)
const nested = (r: CondRow): boolean => !r.keyed && (r.kind === 'all' || r.kind === 'any')
const choices = (i?: number): Array<{ label: string; list: CondKind[] }> => {
  const all = condChoices(props.form, props.value, kinds.value, i)
  return [{ label: '常用', list: all.filter((k) => k.common !== undefined) }, { label: '其他', list: all.filter((k) => k.common === undefined) }].filter((g) => g.list.length > 0)
}
const at = (r: CondRow): PathKey[] => [...props.at, ...r.path]
/** 任務線的一格寫 true 的，種類其實有格子可以填（寫了就變成一組） */
const params = (r: CondRow): boolean => !!kindOf(r)?.fields?.length && r.value !== false
function setKind(i: number, kind: string): void { const k = kinds.value.find((x) => x.kind === kind); if (k) emit('commit', putCond(props.form, props.value, i, k)) }
function add(): void { const k = choices()[0]?.list[0]; if (k) emit('commit', addCond(props.form, props.value, k)) }
/** 裡面那一組改了：寫回它自己的位置；整組沒了就拿掉這一條 */
function setInner(i: number, r: CondRow, v: unknown): void { if (v === undefined) emit('commit', dropCond(props.form, props.value, i)); else ed.setField(at(r), v) }
const problems = (r: CondRow) => {
  if (nested(r) || kindOf(r)?.field || kindOf(r)?.list) return []
  const here = at(r), fields = kindOf(r)?.fields ?? []
  return ed.selfProblems.filter((p) => { const s = p.at ?? p.path; const k = stepUnder(here, s); return s === pathText(here) ? here.length > props.at.length : k !== undefined && !fields.some((f) => f.key === k) })
}
/** 一組條件自己的那一句（不成立時寫的原因）：寫過的才有 */
const ownText = computed(() => (props.form === 'group' && typeof recOf(props.value).text === 'string' ? String(recOf(props.value).text) : null))
function setOwn(text: string): void { ed.setField([...props.at, 'text'], text || undefined) }
defineExpose({ add })
</script>

<template>
  <div class="cl" data-cond-list :data-cond="form">
    <label v-if="list.rows.length > 1 || form === 'group'" class="jn"><span v-if="form !== 'story'">
      <select class="inp" :disabled="readonly" :value="list.join" aria-label="幾條條件怎麼算" data-cond-join @change="emit('commit', joinConds(form, value, ($event.target as HTMLSelectElement).value as 'all' | 'any'))">
        <option value="all">全部都要</option><option value="any">任一條就算</option>
      </select></span><small v-else class="k">全部都要</small></label>
    <div v-for="(r, i) in list.rows" :key="i" class="row" :data-path="pathText(at(r))" data-cond-row>
      <div class="hd">
        <select class="inp" :disabled="readonly" :value="nested(r) ? 'any' : r.kind" :title="r.kind" :aria-label="`第 ${i + 1} 條的種類`" data-cond-kind @change="setKind(i, ($event.target as HTMLSelectElement).value)">
          <option v-if="!kindOf(r) && !nested(r)" :value="r.kind">{{ r.kind || '認不得的條件' }}</option>
          <option v-else-if="nested(r) && form === 'group'" value="any">一組條件</option>
          <optgroup v-for="g in choices(i)" :key="g.label" :label="g.label"><option v-for="k in g.list" :key="k.kind" :value="k.kind">{{ k.label }}{{ ed.showAll ? `（${k.kind}）` : '' }}</option></optgroup>
        </select>
        <Hint v-if="kindOf(r)?.help" :text="kindOf(r)!.help" />
        <button v-if="canFlip(r)" type="button" class="nt" :class="{ on: r.not }" :aria-pressed="r.not" :aria-disabled="readonly ? 'true' : undefined" title="反過來：不成立才算" data-cond-not @click="!readonly && emit('commit', flipCond(form, value, i))">不成立</button>
        <button v-if="!readonly" type="button" class="ic" :aria-label="`拿掉第 ${i + 1} 條`" data-cond-remove @click="emit('commit', dropCond(form, value, i))">✕</button>
      </div>
      <CondList v-if="nested(r)" class="fs" form="group" :at="at(r)" :value="r.value" :readonly="readonly" @commit="setInner(i, r, $event)" />
      <CondList v-else-if="kindOf(r)?.list" class="fs" form="list" :at="at(r)" :value="r.value" :readonly="readonly" @commit="setInner(i, r, $event)" />
      <PairInput v-else-if="kindOf(r)?.field?.node.maxItems === 2 && Array.isArray(r.value)" class="fs" :value="r.value" :label="kindOf(r)!.label" :min="0" :max="24" :readonly="readonly" @commit="ed.setField(at(r), $event)" />
      <FieldRow v-else-if="kindOf(r)?.field" :key="r.kind" class="fs" :field="kindOf(r)!.field!" :at="at(r)" :value="r.value" :parent="{}" :readonly="readonly" bare />
      <FieldGroup v-else-if="params(r)" :key="`g${r.kind}`" class="fs" :fields="kindOf(r)!.fields!" :layout="kindOf(r)!.layout!" :at="at(r)" :value="recOf(r.value)" :also="['kind']" :readonly="readonly" />
      <JsonBox v-else-if="!kindOf(r)" class="fs" :path="pathText(at(r))" :value="r.value" :readonly="readonly" :rows="3" @commit="ed.setField(at(r), $event)" />
      <small v-for="p in problems(r)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <label v-if="ownText !== null" class="tx"><span class="k">不成立時的一句</span><input class="inp" type="text" :readonly="readonly" :value="ownText" @change="setOwn(($event.target as HTMLInputElement).value)"></label>
    <button v-if="!readonly && choices().length" type="button" class="btn sm ghost add" data-cond-add @click="add">＋ 加一條</button>
  </div>
</template>

<style scoped>
.cl { display: grid; gap: var(--space-3); min-width: 0; }
.row { display: grid; grid-template-columns: minmax(200px, 260px) minmax(0, 1fr); gap: var(--space-2) var(--space-4); align-items: start; padding-left: var(--space-3); box-shadow: inset 2px 0 0 var(--b); min-width: 0; }
.row > .msg { grid-column: 1 / -1; }
.hd { display: flex; gap: var(--space-2); align-items: center; min-width: 0; }
.fs { min-width: 0; }
.jn { justify-self: start; }
.jn .inp { width: auto; }
.nt { flex: none; border: 0; background: none; padding: var(--space-2); color: var(--ink-3); font: 700 var(--fs-fine) var(--font); cursor: pointer; }
.nt:hover { color: var(--ink); }
.nt.on { background: var(--a); color: var(--on-a); }
.ic { flex: none; border: 0; background: none; color: var(--ink-3); cursor: pointer; padding: var(--space-2) var(--space-3); font: 800 var(--fs-sm) var(--font); }
.ic:hover { color: var(--ink); }
.tx { display: grid; gap: var(--space-1); }
.add { justify-self: start; }
.inp { flex: 1; width: 100%; min-width: 0; font: 700 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
@media (--bp-phone) { .row { grid-template-columns: minmax(0, 1fr); padding-left: var(--space-2); } }
</style>
