<script setup lang="ts">
import { computed } from 'vue'
import type { FormField, PathKey } from '@engine/src'
import { blankField, pathText, whenHolds } from '@engine/src'
import Hint from '../Hint.vue'
import JsonBox from './JsonBox.vue'
import FeedList from './FeedList.vue'
import LaterList from './LaterList.vue'
import OneOrMany from './OneOrMany.vue'
import PassiveList from './PassiveList.vue'
import GrantList from './GrantList.vue'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import { isOneOrMany } from '../../lib/oneOrMany'
import { kindOf, kindVariants, withKind } from '../../lib/kindPick'
import { isGrantField, isPassiveField } from '../../lib/passiveEdit'
import { SELECTOR_KEYS } from '../../lib/statusTags'
import { NOTE_NOT_SENT, OVER_NOTE, descCountOf } from '../../lib/descView'

/**
 * 表單的一格（照引擎 formModel 的 FormField 畫；13 種元件）。只編排：寫值走 store.setField，條件、必填、唯讀都用引擎算好的欄位模型與 whenHolds。
 * 自己遞迴：group 畫底下的欄位，list 畫每一筆。parent 是同一個物件（兄弟欄位）的值，條件欄位用它判斷。
 */
const props = defineProps<{ field: FormField; at: PathKey[]; value: unknown; parent: Record<string, unknown>; readonly?: boolean; bare?: boolean }>()
const ed = useEditor()
const eng = useEngine()
const f = computed(() => props.field)
const ro = computed(() => props.readonly || f.value.readonly || !ed.canEdit)
const pathStr = computed(() => pathText(props.at))
const id = computed(() => `f-${pathStr.value || f.value.key}`)
const hidden = computed(() => f.value.onlyWhen !== undefined && props.value === undefined && !whenHolds(f.value.onlyWhen, props.parent))
const required = computed(() => f.value.required || (f.value.requiredWhen !== undefined && whenHolds(f.value.requiredWhen, props.parent)))
const problems = computed(() => ed.problemsAt(pathStr.value))
const set = (v: unknown): void => ed.setField(props.at, v)
const child = (key: PathKey): PathKey[] => [...props.at, key]
const obj = computed<Record<string, unknown>>(() => (props.value !== null && typeof props.value === 'object' && !Array.isArray(props.value) ? (props.value as Record<string, unknown>) : {}))
const arr = computed<unknown[]>(() => (Array.isArray(props.value) ? props.value : []))
/** 描述欄位的字數提示（只有標了 desc 的欄位）：建議、上限、句數都讀引擎（FormField、描述登錄表、descFieldNotes）；不擋存 */
const descCount = computed(() => {
  if (!f.value.desc || props.at.length !== 1) return null
  const df = eng.prompts.describers().find((d) => d.kind === ed.kind)?.fields.find((x) => x.id === f.value.key)
  return descCountOf(f.value, props.value, df)
})
const isNull = computed(() => props.value === null)
const tagText = computed(() => arr.value.map(String).join('、'))
function setNumber(raw: string): void { set(raw === '' ? undefined : Number(raw)) }
function setTags(raw: string): void { set(raw.split(/[,，、\n]/).map(x => x.trim()).filter(Boolean)) }
function setEnum(raw: string): void { const o = f.value.options?.find(x => String(x.value) === raw); set(o ? o.value : raw) }
/** 空白值是引擎的 blankField（欄位表的 default、下限、必填的子欄位、條件必填；M7-engine-followups 第 4 項）；沒有欄位表（不該發生）就不動 */
function blank(field: FormField, notNull = false): unknown { return ed.table ? blankField(ed.table, field, notNull ? { notNull } : {}) : undefined }
function addItem(): void { if (f.value.item) set([...arr.value, blank(f.value.item)]) }
function removeItem(i: number): void { set(arr.value.filter((_, j) => j !== i)) }
const refListId = computed(() => `dl-${pathStr.value}`)
/** 狀態選擇子的欄位（status_kind、other_status_kind、kinds）：下拉列種類與「這個世界的狀態裡出現過的記號」（GDD1-2 (a)）；寫別的字照樣收，只是下拉不列 */
const isSelector = computed(() => SELECTOR_KEYS.includes(f.value.key) && (f.value.widget === 'tags' || f.value.widget === 'text'))
const selListId = computed(() => `sl-${pathStr.value}`)
const refIds = computed(() => (f.value.ref ? ed.idsOf(f.value.ref) : []))
/** 動態（feed）與之後的結果（later）用專用的列表元件，不用 JSON 格（M7-ui-editor-graph）；任何一層的 feed／later 都一樣 */
const isFeed = computed(() => f.value.key === 'feed' && (f.value.widget === 'list' || f.value.widget === 'json'))
const isLater = computed(() => f.value.key === 'later' && (f.value.widget === 'list' || f.value.widget === 'json'))
/** 字串或字串陣列（oneOf；例：深海地形的 mirror_foe）：用一個或一串的元件，不用 JSON 格 */
const isOneMany = computed(() => f.value.widget === 'json' && isOneOrMany(f.value.node))
/** 種類不同欄位就不同的欄位（任務的開頭 start：八種）：json 格上面加種類選單（0kx-C） */
const variants = computed(() => (f.value.widget === 'json' && !isOneMany.value ? kindVariants(f.value.node) : []))
const variantNow = computed(() => variants.value.find((v) => v.kind === kindOf(props.value)))
/** 被動效果（特質、義體、零件、怪癖、狀態的 effects）與特質的 grant 用專用的列表元件（M7-perk-stats） */
const isPassive = computed(() => isPassiveField(f.value, props.at.length))
const isGrant = computed(() => isGrantField(f.value, ed.kind, props.at.length))
const hexOk = computed(() => typeof props.value === 'string' && /^#[0-9a-fA-F]{6}$/.test(props.value))
</script>

<template>
  <div v-if="!hidden" class="ff" :class="[{ bad: problems.some(p => p.level === 'error'), bare, nest: f.widget === 'group' || f.widget === 'list' || isFeed || isLater || isPassive || isGrant }, `w-${f.widget}`]" :data-path="pathStr">
    <label v-if="!bare" :for="id" class="fl">
      <span>{{ f.label }}<b v-if="required" class="req" :title="f.editorRequired ? '必填（編輯器要求；沒填只是提醒，遊戲照樣收）' : '必填'">＊</b></span>
      <span class="mono t-fine">{{ f.key }}</span>
      <Hint v-if="f.help" :text="f.help" />
      <span v-if="readonly || f.readonly" class="tag">唯讀</span>
      <span v-if="f.lenient" class="tag warn" :title="f.lenient">只提醒</span>
      <small v-if="f.key === 'note' && at.length === 1" class="t-fine" data-note-not-sent>{{ NOTE_NOT_SENT }}</small>
    </label>
    <small v-if="f.whenText" class="t-fine when">{{ f.whenText }}</small>

    <template v-if="isNull && f.nullable">
      <div class="nullrow"><span class="val">（空）</span><button v-if="!ro" type="button" class="btn sm" @click="set(blank(f, true))">填值</button></div>
    </template>
    <template v-else>
      <select v-if="f.widget === 'enum'" :id="id" class="inp" :disabled="ro" :value="String(value ?? '')" @change="setEnum(($event.target as HTMLSelectElement).value)">
        <option v-if="value === undefined" value="">（沒寫）</option>
        <option v-for="o in f.options" :key="String(o.value)" :value="String(o.value)">{{ o.label }}</option>
      </select>
      <button v-else-if="f.widget === 'toggle'" :id="id" type="button" class="switch" :class="{ on: value === true }" :aria-pressed="value === true" :aria-label="f.label" :aria-disabled="ro ? 'true' : undefined" @click="!ro && set(value !== true)" />
      <input v-else-if="f.widget === 'number'" :id="id" class="inp" type="number" :min="f.node.minimum" :max="f.node.maximum" :step="f.node.type === 'integer' || (Array.isArray(f.node.type) && f.node.type.includes('integer')) ? 1 : 'any'" :readonly="ro" :value="value === undefined || value === null ? '' : String(value)" @change="setNumber(($event.target as HTMLInputElement).value)">
      <textarea v-else-if="f.widget === 'longtext'" :id="id" class="inp" rows="4" :readonly="ro" :value="typeof value === 'string' ? value : ''" @change="set(($event.target as HTMLTextAreaElement).value)" />
      <div v-else-if="f.widget === 'color'" class="colorrow">
        <input v-if="hexOk" type="color" class="swatch" :disabled="ro" :value="String(value)" :aria-label="`${f.label}的顏色`" @input="set(($event.target as HTMLInputElement).value)">
        <input :id="id" class="inp" type="text" :readonly="ro" :value="typeof value === 'string' ? value : ''" placeholder="#rrggbb" @change="set(($event.target as HTMLInputElement).value)">
      </div>
      <template v-else-if="f.widget === 'ref'">
        <input :id="id" class="inp mono" type="text" :list="refListId" :readonly="ro" :value="typeof value === 'string' ? value : ''" @change="set(($event.target as HTMLInputElement).value)">
        <datalist :id="refListId"><option v-for="r in refIds" :key="r" :value="r" /></datalist>
        <small v-if="f.ref" class="t-fine">引用：{{ f.ref.join('、') }}</small>
      </template>
      <template v-else-if="f.widget === 'tags'">
        <input :id="id" class="inp" type="text" :list="isSelector ? selListId : undefined" :readonly="ro" :value="tagText" placeholder="用逗號或頓號分開" @change="setTags(($event.target as HTMLInputElement).value)">
        <datalist v-if="isSelector" :id="selListId" data-selectors><option v-for="o in ed.selectorOptions" :key="o.value" :value="o.value">{{ o.label }}</option></datalist>
        <span v-if="arr.length" class="chips"><span v-for="(t, i) in arr" :key="i" class="tag">{{ t }}</span></span>
      </template>
      <FeedList v-else-if="isFeed" :at="at" :value="value" :readonly="ro" :self="ed.kind === 'npc_life'" @commit="set($event)" />
      <LaterList v-else-if="isLater" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <PassiveList v-else-if="isPassive" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <GrantList v-else-if="isGrant" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <OneOrMany v-else-if="isOneMany" :id="id" :value="value" :readonly="ro" :ids="[]" @commit="set($event)" />
      <template v-else-if="variants.length">
        <select :id="`${id}-kind`" class="inp" :disabled="ro" :value="kindOf(value)" data-kind-pick :aria-label="`${f.label}的種類`" @change="set(withKind(value, variants, ($event.target as HTMLSelectElement).value))">
          <option v-if="!variantNow" value="">（選一種{{ f.label }}）</option>
          <option v-for="v in variants" :key="v.kind" :value="v.kind">{{ v.label }}</option>
        </select>
        <small v-if="variantNow" class="t-fine" data-kind-fields>這一種的欄位：{{ variantNow.fields.join('、') }}</small>
        <JsonBox :id="id" :value="value" :readonly="ro" :rows="4" @commit="set($event)" />
      </template>
      <JsonBox v-else-if="f.widget === 'effects' || f.widget === 'requires' || f.widget === 'json'" :id="id" :value="value" :readonly="ro" :rows="f.widget === 'json' ? 4 : 6" @commit="set($event)" />
      <div v-else-if="f.widget === 'group'" class="group">
        <FieldRow v-for="c in f.fields ?? []" :key="c.key" :field="c" :at="child(c.key)" :value="obj[c.key]" :parent="obj" :readonly="ro" />
      </div>
      <div v-else-if="f.widget === 'list'" class="list">
        <div v-for="(v, i) in arr" :key="i" class="item">
          <FieldRow v-if="f.item" :field="f.item" :at="child(i)" :value="v" :parent="obj" :readonly="ro" bare />
          <button v-if="!ro" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 筆`" @click="removeItem(i)">拿掉</button>
        </div>
        <div v-if="!arr.length" class="empty-note">（空）</div>
        <div v-if="!ro && f.item" class="go left"><button type="button" class="btn sm" @click="addItem">加一筆</button></div>
      </div>
      <template v-else>
        <input :id="id" class="inp" type="text" :list="isSelector ? selListId : undefined" :readonly="ro" :value="typeof value === 'string' || typeof value === 'number' ? String(value) : ''" @change="set(($event.target as HTMLInputElement).value)">
        <datalist v-if="isSelector" :id="selListId" data-selectors><option v-for="o in ed.selectorOptions" :key="o.value" :value="o.value">{{ o.label }}</option></datalist>
      </template>
      <div v-if="f.nullable && !ro && value !== undefined && f.widget !== 'group'" class="go left"><button type="button" class="btn sm ghost" @click="set(null)">清成空</button></div>
    </template>
    <div v-if="descCount" class="dcount" :class="{ over: descCount.over }" data-desc-count>
      <span data-desc-text>{{ descCount.text }}</span>
      <small v-for="(it, i) in descCount.items" :key="i" :class="{ over: it.over }" data-desc-item>第 {{ i + 1 }} 項 {{ it.n }} 字</small>
      <small v-if="descCount.over" data-desc-over>{{ OVER_NOTE }}</small>
    </div>
    <small v-for="p in problems" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
  </div>
</template>

<style scoped>
.ff { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); align-content: start; min-width: 0; }
.ff.bad { box-shadow: inset 3px 0 0 var(--danger); }
.ff.bare { padding: 0; background: transparent; flex: 1; }
.ff.nest .group, .ff.nest .list { background: var(--bg-1); }
.fl { display: flex; align-items: center; gap: var(--space-3); font-weight: 800; font-size: var(--fs-sm); flex-wrap: wrap; }
.req { color: var(--a); margin-left: var(--space-1); }
.when { color: var(--warn); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp[readonly], .inp:disabled { opacity: .7; }
textarea.inp { resize: vertical; }
.swatch { width: 40px; height: 36px; padding: 0; border: 0; background: none; flex: none; }
.colorrow { display: flex; gap: var(--space-3); align-items: center; }
.dcount { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: baseline; font-size: var(--fs-fine); color: var(--ink-3); }
.dcount.over { color: var(--warn); font-weight: 800; }
.dcount small.over { color: var(--warn); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
.group { display: grid; gap: var(--space-3); padding: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); }
.group > .w-group, .group > .w-list, .group > .w-longtext, .group > .w-effects, .group > .w-requires, .group > .w-json { grid-column: 1 / -1; }
.list { display: grid; gap: var(--space-3); padding: var(--space-3); }
.item { display: flex; gap: var(--space-3); align-items: start; min-width: 0; }
.nullrow { display: flex; gap: var(--space-3); align-items: center; }
.val { color: var(--ink-3); font-size: var(--fs-sm); }
.chips { display: flex; gap: var(--space-2); flex-wrap: wrap; }
</style>
