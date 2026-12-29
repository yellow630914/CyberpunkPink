<script setup lang="ts">
import { computed } from 'vue'
import type { KindInfo, PathKey } from '@engine/src'
import { pathText } from '@engine/src'
import Hint from '../Hint.vue'
import FieldGroup from './FieldGroup.vue'
import JsonBox from './JsonBox.vue'
import { useEditor } from '../../stores/editor'
import { useEffectKinds, type EffectUse } from '../../lib/effectKinds'
import { recOf, stepUnder } from '../../lib/formShow'
import { moveAt } from '../../lib/oneOrMany'

/**
 * 一串效果（結果、報酬、特質取得時的效果、戰鬥的效果；v0.1.9 E2b）：一列一筆，選了哪一種才出現那一種的格子（引擎的參數表）。
 * 認不得的種類、沒有參數表的種類、不是物件的寫法整筆留 JSON 格，不動內容。種類有沒有人註冊、格子對不對都是引擎的檢查。
 */
const props = defineProps<{ at: PathKey[]; value: unknown; use: EffectUse; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const rows = computed<unknown[]>(() => (Array.isArray(props.value) ? props.value : []))
const kinds = useEffectKinds(() => props.use)
const often = computed(() => kinds.value.filter((k) => k.common !== undefined))
const rest = computed(() => kinds.value.filter((k) => k.common === undefined))
/** 分辨種類的鍵：戰鬥的效果是 op，其餘是 kind */
const key = computed(() => (props.use === 'battle' ? 'op' : 'kind'))
const kindOf = (r: unknown): string => { const k = recOf(r)[key.value]; return typeof k === 'string' ? k : '' }
const infoOf = (r: unknown): KindInfo | undefined => kinds.value.find((k) => k.kind === kindOf(r))
const commit = (next: unknown[]): void => emit('commit', next)
const replace = (i: number, v: unknown): void => commit(rows.value.map((r, j) => (j === i ? v : r)))
function setKind(i: number, kind: string): void { replace(i, structuredClone(kinds.value.find((k) => k.kind === kind)?.blank ?? { [key.value]: kind })) }
function add(): void { const k = often.value[0] ?? kinds.value[0]; commit([...rows.value, structuredClone(k?.blank ?? { [key.value]: '' })]) }
/** 格子自己會寫自己的問題；這裡只列整筆的，與沒有格子可以掛的 */
const problems = (i: number, r: unknown) => {
  const at = [...props.at, i]
  const fields = infoOf(r)?.fields ?? []
  return ed.selfProblems.filter((p) => { const s = p.at ?? p.path; const k = stepUnder(at, s); return s === pathText(at) || (k !== undefined && !fields.some((f) => f.key === k)) })
}
defineExpose({ add })
</script>

<template>
  <div class="els" data-effect-list :data-use="use">
    <div v-for="(r, i) in rows" :key="i" class="eff" :data-path="pathText([...at, i])" data-effect-row>
      <div class="hd">
        <select v-if="kindOf(r)" class="inp" :disabled="readonly" :value="kindOf(r)" :aria-label="`第 ${i + 1} 筆的種類`" :title="kindOf(r)" data-effect-kind @change="setKind(i, ($event.target as HTMLSelectElement).value)">
          <option v-if="!infoOf(r)" :value="kindOf(r)">{{ kindOf(r) }}（沒有這一種）</option>
          <optgroup v-if="often.length" label="常用"><option v-for="k in often" :key="k.kind" :value="k.kind">{{ k.label }}{{ ed.showAll ? `（${k.kind}）` : '' }}</option></optgroup>
          <optgroup :label="often.length ? '其他' : '全部'"><option v-for="k in rest" :key="k.kind" :value="k.kind">{{ k.label }}{{ ed.showAll ? `（${k.kind}）` : '' }}</option></optgroup>
        </select>
        <b v-else class="n">第 {{ i + 1 }} 筆</b>
        <Hint v-if="infoOf(r)?.help" :text="infoOf(r)!.help" />
        <template v-if="!readonly">
          <button v-if="i > 0" type="button" class="ic" :aria-label="`第 ${i + 1} 筆上移`" @click="commit(moveAt(rows, i, -1))">↑</button>
          <button v-if="i < rows.length - 1" type="button" class="ic" :aria-label="`第 ${i + 1} 筆下移`" @click="commit(moveAt(rows, i, 1))">↓</button>
          <button type="button" class="ic" :aria-label="`拿掉第 ${i + 1} 筆`" data-effect-remove @click="commit(rows.filter((_, j) => j !== i))">✕</button>
        </template>
      </div>
      <FieldGroup v-if="infoOf(r)?.fields" :key="kindOf(r)" class="fs" :fields="infoOf(r)!.fields!" :layout="infoOf(r)!.layout!" :at="[...at, i]" :value="recOf(r)" :also="[key]" :readonly="readonly" />
      <JsonBox v-else class="fs" :path="pathText([...at, i])" :value="r" :readonly="readonly" :rows="3" data-effect-json @commit="replace(i, $event)" />
      <small v-for="p in problems(i, r)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <button v-if="!readonly" type="button" class="btn sm ghost add" data-effect-add @click="add">＋ 加一筆</button>
  </div>
</template>

<style scoped>
.els { display: grid; gap: var(--space-3); min-width: 0; }
.eff { display: grid; grid-template-columns: minmax(170px, 230px) minmax(0, 1fr); gap: var(--space-2) var(--space-4); align-items: end; padding-left: var(--space-3); box-shadow: inset 2px 0 0 var(--b); min-width: 0; }
.eff > .msg { grid-column: 1 / -1; }
.hd { display: flex; gap: var(--space-1); align-items: center; min-width: 0; align-self: end; }
.fs { min-width: 0; }
.n { flex: 1; font-size: var(--fs-sm); }
.ic { flex: none; border: 0; background: none; color: var(--ink-3); cursor: pointer; padding: var(--space-2) var(--space-3); font: 800 var(--fs-sm) var(--font); }
.ic:hover { color: var(--ink); }
.add { justify-self: start; }
.inp { flex: 1; width: 100%; min-width: 0; font: 700 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
@media (--bp-phone) { .eff { grid-template-columns: minmax(0, 1fr); padding-left: var(--space-2); } }
</style>
