<script setup lang="ts">
import { computed } from 'vue'
import type { PathKey } from '@engine/src'
import { pathText, readConds } from '@engine/src'
import { useEditor } from '../../stores/editor'
import CondList from './CondList.vue'
import JsonBox from './JsonBox.vue'
import PlainInput from './PlainInput.vue'
import RefInput from './RefInput.vue'
import {
  AFFINITY_NAME, ATTR_FIELD, ATTR_OPTS, LAYERS, LAYER_NAME, MOD_OPTS, PASSIVE_KIND_NAME, SKILL_FIELD, STAT_OPTS, TAG_FIELD, TRACKS, TRACK_NAME, amountModeOf, blankPassive, kindOfPassive, patchRow, withAmountMode, withKind,
  type PassiveKind, type Row,
} from '../../lib/passiveEdit'
import { moveAt } from '../../lib/oneOrMany'

/**
 * 被動效果的列表元件（特質、義體、零件、怪癖、狀態的 effects；M7-perk-stats、dev/adr/0041）：一列一筆，先選哪一種（屬性、衍生數值、檢定修正、戰鬥修正、單位標籤），
 * 再填那一種的欄位與數字（固定，或依軌道值：每 N 點加幾）。條件（if）是共用的條件清單；認不得的鍵原樣留著。
 * 格式、種類、被擋的數值（ap_regen 等）都是引擎的檢查（問題貼在欄位下面）；這裡不判斷。
 */
const props = defineProps<{ at: PathKey[]; value: unknown; readonly?: boolean }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const rows = computed<Row[]>(() => (Array.isArray(props.value) ? props.value.map((r) => (r !== null && typeof r === 'object' && !Array.isArray(r) ? (r as Row) : {})) : []))
const kinds = Object.keys(PASSIVE_KIND_NAME) as PassiveKind[]
const KNOWN = new Set(['attr', 'stat', 'check', 'mod', 'unit_tag', 'amount', 'per', 'tags', 'layer', 'if', 'label'])
const extras = (r: Row): string[] => Object.keys(r).filter((k) => !KNOWN.has(k))
/** 這一筆的問題（引擎的句子；路徑是這一筆或它底下的欄位） */
const problems = (i: number) => {
  const p = pathText([...props.at, i])
  return ed.selfProblems.filter((x) => x.path === p || x.path.startsWith(`${p}.`))
}

const commit = (next: Row[]): void => emit('commit', next)
const patch = (i: number, fn: (r: Row) => Row): void => commit(rows.value.map((r, j) => (j === i ? fn(r) : r)))
const num = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw))
const add = (): void => commit([...rows.value, blankPassive()])
defineExpose({ add })
const checkOf = (r: Row): Row => (r.check !== null && typeof r.check === 'object' ? (r.check as Row) : {})
const perOf = (r: Row): Row => (r.per !== null && typeof r.per === 'object' ? (r.per as Row) : {})
</script>

<template>
  <div class="passives" data-passive-list>
    <div v-for="(r, i) in rows" :key="i" class="eff" data-passive-row>
      <div class="top">
        <b class="n">第 {{ i + 1 }} 筆</b>
        <select class="inp k" :disabled="readonly" :value="kindOfPassive(r) ?? ''" :aria-label="`第 ${i + 1} 筆的種類`" data-passive-kind @change="patch(i, (x) => withKind(x, ($event.target as HTMLSelectElement).value as PassiveKind))">
          <option v-if="!kindOfPassive(r)" value="">（認不得的種類）</option>
          <option v-for="k in kinds" :key="k" :value="k">{{ PASSIVE_KIND_NAME[k] }}</option>
        </select>
        <span class="grow" />
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-disabled="i === 0 ? 'true' : undefined" :aria-label="`第 ${i + 1} 筆上移`" @click="i > 0 && commit(moveAt(rows, i, -1))">上移</button>
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-disabled="i === rows.length - 1 ? 'true' : undefined" :aria-label="`第 ${i + 1} 筆下移`" @click="i < rows.length - 1 && commit(moveAt(rows, i, 1))">下移</button>
        <button v-if="!readonly" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 筆`" data-passive-remove @click="commit(rows.filter((_, j) => j !== i))">拿掉</button>
      </div>
      <div class="grid">
        <div v-if="kindOfPassive(r) === 'attr'" class="c"><span>屬性</span>
          <RefInput :value="r.attr" :options="ATTR_OPTS" label="屬性" :readonly="readonly" data-passive-attr @commit="patch(i, (x) => patchRow(x, 'attr', $event))" />
        </div>
        <div v-if="kindOfPassive(r) === 'stat'" class="c"><span>哪一個衍生數值</span>
          <RefInput :value="r.stat" :extra="STAT_OPTS" label="衍生數值" :readonly="readonly" data-passive-stat @commit="patch(i, (x) => patchRow(x, 'stat', $event))" />
        </div>
        <template v-if="kindOfPassive(r) === 'battle_status'">
          <div class="c"><span>哪一個戰鬥狀態</span>
            <RefInput :value="r.battle_status" :kinds="['battle_status']" label="戰鬥狀態" :readonly="readonly" data-passive-battle-status @commit="patch(i, (x) => patchRow(x, 'battle_status', $event))" />
          </div>
          <label class="c"><span>回合數（沒寫照狀態的）</span>
            <input class="inp" type="number" min="1" step="1" :readonly="readonly" :value="typeof r.turns === 'number' ? r.turns : ''" data-passive-battle-turns @change="patch(i, (x) => patchRow(x, 'turns', num(($event.target as HTMLInputElement).value)))">
          </label>
        </template>
        <label v-if="kindOfPassive(r) === 'affinity'" class="c"><span>哪一類</span>
          <select class="inp" :disabled="readonly" :value="typeof r.affinity === 'string' ? r.affinity : ''" data-passive-affinity @change="patch(i, (x) => patchRow(x, 'affinity', ($event.target as HTMLSelectElement).value))">
            <option v-for="(name, key) in AFFINITY_NAME" :key="key" :value="key">{{ name }}</option>
          </select>
        </label>
        <label v-if="kindOfPassive(r) === 'unit_tag'" class="c"><span>標籤</span>
          <input class="inp mono" type="text" :readonly="readonly" :value="typeof r.unit_tag === 'string' ? r.unit_tag : ''" data-passive-unit-tag @change="patch(i, (x) => patchRow(x, 'unit_tag', ($event.target as HTMLInputElement).value))">
        </label>
        <template v-if="kindOfPassive(r) === 'check'">
          <div class="c"><span>基本功</span>
            <PlainInput :field="SKILL_FIELD" :value="checkOf(r).skills" :readonly="readonly" data-passive-check-skills @commit="patch(i, (x) => ({ ...x, check: patchRow(checkOf(x), 'skills', $event) }))" />
          </div>
          <div class="c"><span>情境標籤</span>
            <PlainInput :field="TAG_FIELD" :value="checkOf(r).tags" :readonly="readonly" data-passive-check-tags @commit="patch(i, (x) => ({ ...x, check: patchRow(checkOf(x), 'tags', $event) }))" />
          </div>
          <div class="c"><span>屬性</span>
            <PlainInput :field="ATTR_FIELD" :value="checkOf(r).attrs" :readonly="readonly" data-passive-check-attrs @commit="patch(i, (x) => ({ ...x, check: patchRow(checkOf(x), 'attrs', $event) }))" />
          </div>
        </template>
        <template v-if="kindOfPassive(r) === 'mod'">
          <div class="c"><span>修正的種類</span>
            <RefInput :value="r.mod" :options="MOD_OPTS" label="修正的種類" :readonly="readonly" data-passive-mod @commit="patch(i, (x) => patchRow(x, 'mod', $event))" />
          </div>
          <div class="c"><span>情境標籤（要全部符合）</span>
            <PlainInput :field="TAG_FIELD" :value="r.tags" :readonly="readonly" data-passive-mod-tags @commit="patch(i, (x) => patchRow(x, 'tags', $event))" />
          </div>
          <label class="c"><span>哪一層</span>
            <select class="inp" :disabled="readonly" :value="typeof r.layer === 'string' ? r.layer : ''" data-passive-layer @change="patch(i, (x) => patchRow(x, 'layer', ($event.target as HTMLSelectElement).value))">
              <option value="">兩層都算</option>
              <option v-for="l in LAYERS" :key="l" :value="l">{{ LAYER_NAME[l] ?? l }}</option>
            </select>
          </label>
        </template>
        <template v-if="kindOfPassive(r) && kindOfPassive(r) !== 'unit_tag' && kindOfPassive(r) !== 'battle_status'">
          <label class="c"><span>數字的寫法</span>
            <select class="inp" :disabled="readonly" :value="amountModeOf(r)" data-passive-amount-mode @change="patch(i, (x) => withAmountMode(x, ($event.target as HTMLSelectElement).value as 'amount' | 'per'))">
              <option value="amount">固定的數字</option>
              <option value="per">依軌道值（每 N 點加幾）</option>
            </select>
          </label>
          <label v-if="amountModeOf(r) === 'amount'" class="c"><span>加減多少</span>
            <input class="inp" type="number" step="any" :readonly="readonly" :value="typeof r.amount === 'number' ? r.amount : ''" data-passive-amount @change="patch(i, (x) => patchRow(x, 'amount', num(($event.target as HTMLInputElement).value)))">
          </label>
          <template v-else>
            <label class="c"><span>看哪一條軌道</span>
              <select class="inp" :disabled="readonly" :value="typeof perOf(r).track === 'string' ? perOf(r).track : ''" data-passive-per-track @change="patch(i, (x) => ({ ...x, per: { ...perOf(x), track: ($event.target as HTMLSelectElement).value } }))">
                <option v-for="t in TRACKS" :key="t" :value="t">{{ TRACK_NAME[t] ?? t }}</option>
              </select>
            </label>
            <label class="c"><span>每幾點</span>
              <input class="inp" type="number" min="1" step="1" :readonly="readonly" :value="typeof perOf(r).every === 'number' ? perOf(r).every : ''" data-passive-per-every @change="patch(i, (x) => ({ ...x, per: patchRow(perOf(x), 'every', num(($event.target as HTMLInputElement).value)) }))">
            </label>
            <label class="c"><span>加減多少</span>
              <input class="inp" type="number" step="any" :readonly="readonly" :value="typeof perOf(r).amount === 'number' ? perOf(r).amount : ''" data-passive-per-amount @change="patch(i, (x) => ({ ...x, per: patchRow(perOf(x), 'amount', num(($event.target as HTMLInputElement).value)) }))">
            </label>
          </template>
        </template>
        <label class="c"><span>來源名字（給玩家看，可不寫）</span>
          <input class="inp" type="text" :readonly="readonly" :value="typeof r.label === 'string' ? r.label : ''" data-passive-label @change="patch(i, (x) => patchRow(x, 'label', ($event.target as HTMLInputElement).value))">
        </label>
      </div>
      <div class="c"><span>什麼時候才有</span>
        <CondList v-if="readConds('list', r.if)" form="list" :at="[...at, i, 'if']" :value="r.if" :readonly="readonly" @commit="patch(i, (x) => patchRow(x, 'if', $event))" />
        <JsonBox v-else :path="pathText([...at, i, 'if'])" :value="r.if" :readonly="readonly" :rows="4" @commit="patch(i, (x) => patchRow(x, 'if', $event))" />
      </div>
      <small v-if="extras(r).length && ed.showAll" class="k">另有 {{ extras(r).join('、') }}（原樣保留；要改請用 JSON 分頁）。</small>
      <small v-for="p in problems(i)" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </div>
    <div v-if="!readonly" class="go left"><button type="button" class="btn sm" data-passive-add @click="add">加一筆</button></div>
  </div>
</template>

<style scoped>
.passives { display: grid; gap: var(--space-3); min-width: 0; }
.eff { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-1); min-width: 0; box-shadow: inset 3px 0 0 var(--b); }
.top { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.n { font-size: var(--fs-sm); }
.grow { flex: 1; }
.grid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); align-items: end; }
.c { display: grid; gap: var(--space-2); min-width: 0; font-size: var(--fs-fine); font-weight: 800; }
.k { color: var(--ink-3); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp.mono { font-family: var(--mono); }
.inp.k { width: auto; flex: 0 1 12em; }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
</style>
