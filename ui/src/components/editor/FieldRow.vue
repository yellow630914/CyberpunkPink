<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { FieldLayout, FormField, PathKey } from '@engine/src'
import { blankField, blankItem, isFilled, keepEnding, layoutFor, pathText, readCheck, readConds, triggerName, whenHolds } from '@engine/src'
import Hint from '../Hint.vue'
import CheckRow from './CheckRow.vue'
import CondList from './CondList.vue'
import EffectList from './EffectList.vue'
import FeedList from './FeedList.vue'
import FieldGroup from './FieldGroup.vue'
import ItemList from './ItemList.vue'
import JsonBox from './JsonBox.vue'
import LaterList from './LaterList.vue'
import MapList from './MapList.vue'
import OneOrMany from './OneOrMany.vue'
import PassiveList from './PassiveList.vue'
import PlainInput from './PlainInput.vue'
import RefInput from './RefInput.vue'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import { isOneOrMany } from '../../lib/oneOrMany'
import { kindOf, kindVariants, withKind } from '../../lib/kindPick'
import { isGrantField, isPassiveField } from '../../lib/passiveEdit'
import { SELECTOR_KEYS } from '../../lib/statusTags'
import { NOTE_NOT_SENT, OVER_NOTE, descCountOf } from '../../lib/descView'
import { condsText } from '../../lib/condKinds'
import { localRefs } from '../../lib/localRefs'
import { isBig, isNarrowGroup, isPlain, isSmallGroup, isUnder, primsOf, recOf, spareOf, summaryOf, wordIn, wordOut } from '../../lib/formShow'

/**
 * 表單的一格（照引擎 formModel 的 FormField 畫）。只編排：寫值走 store.setField，條件、必填、唯讀、哪些先看到都用引擎算好的。
 * 要好幾行才放得下的（一組、一串、效果、JSON）沒填時只有一列，按了才打開（v0.1.9 E2b）。代號、唯讀以外的小標籤收在滑過去的提示，「全部顯示」才寫出來。
 * 自己遞迴：group 是 FieldGroup，list 是 ItemList。parent 是同一個物件（兄弟欄位）的值，條件欄位用它判斷。
 */
const props = defineProps<{ field: FormField; at: PathKey[]; value: unknown; parent: Record<string, unknown>; readonly?: boolean; bare?: boolean; /** 這一格是「更多」裡的：填過的先收成一列重點 */ extra?: boolean; /** 整組選填、什麼都還沒寫：底下的必填先不標 */ idle?: boolean }>()
const ed = useEditor()
const eng = useEngine()
const f = computed(() => props.field)
const ro = computed(() => props.readonly || f.value.readonly || !ed.canEdit)
const pathStr = computed(() => pathText(props.at))
const id = computed(() => `f-${pathStr.value || f.value.key}`)
const hidden = computed(() => f.value.onlyWhen !== undefined && props.value === undefined && !whenHolds(f.value.onlyWhen, props.parent))
const required = computed(() => !props.idle && (f.value.required || f.value.requiredWhen !== undefined && whenHolds(f.value.requiredWhen, props.parent)))
const set = (v: unknown): void => ed.setField(props.at, v)
const obj = computed(() => recOf(props.value))
const arr = computed<unknown[]>(() => (Array.isArray(props.value) ? props.value : []))
/** 滑過去看得到的：代號、引用哪一種、只提醒 */
const about = computed(() => [f.value.key, ...(f.value.ref ? [`引用 ${f.value.ref.join('、')}`] : []), ...(f.value.lenient ? [`只提醒：${f.value.lenient}`] : [])].join('\n'))
const help = computed(() => [f.value.help, ed.showAll ? undefined : f.value.whenText].filter(Boolean).join('\n'))
/** 描述欄位的字數提示（只有標了 desc 的欄位，寫了才出現）：建議、上限、句數都讀引擎（FormField、描述登錄表、descFieldNotes）；不擋存 */
const descCount = computed(() => {
  if (!f.value.desc || props.at.length !== 1 || (!ed.showAll && !isFilled(f.value, props.value))) return null
  const df = eng.prompts.describers().find((d) => d.kind === ed.kind)?.fields.find((x) => x.id === f.value.key)
  return descCountOf(f.value, props.value, df)
})
const isNull = computed(() => props.value === null)
const tagText = computed(() => arr.value.map((x) => word(String(x))).join('、'))
function setNumber(raw: string): void { set(raw === '' ? undefined : Number(raw)) }
function setTags(raw: string): void { set(raw.split(/[,，、\n]/).map(x => wordOut(words.value, x.trim())).filter(Boolean)) }
function setEnum(raw: string): void { const o = f.value.options?.find(x => String(x.value) === raw); set(raw === '' ? undefined : o ? o.value : raw) }
/** 空白值是引擎的 blankField（欄位表的 default、下限、必填的子欄位、條件必填；M7-engine-followups 第 4 項）；沒有欄位表（不該發生）就不動 */
function blank(field: FormField, notNull = false): unknown { return ed.table ? blankField(ed.table, field, notNull ? { notNull } : {}) : undefined }
/** 加一筆：引擎的 blankItem（編號接著編） */
function addItem(): void { if (f.value.item && ed.table) setList([...arr.value, blankItem(ed.table, f.value.item, arr.value)]) }
/** 任務點的清單變了：「結束這條線」跟著最後一步（引擎的 keepEnding；別的寫法不動） */
function setList(next: unknown[]): void { set(ed.kind === 'quest' && props.at.length === 1 && f.value.key === 'nodes' ? keepEnding(arr.value, next) : next) }
/** 狀態選擇子的欄位（status_kind、other_status_kind、kinds）：下拉列種類與「這個世界的狀態裡出現過的記號」（GDD1-2 (a)）；寫別的字照樣收，只是下拉不列 */
const isSelector = computed(() => SELECTOR_KEYS.includes(f.value.key) && (f.value.widget === 'tags' || f.value.widget === 'text'))
const selListId = computed(() => `sl-${pathStr.value}`)
/** 選擇子的種類顯示中文名；記號（tag:<字>）是世界自己取的，照原字 */
const words = computed(() => (isSelector.value ? ed.selectorOptions.filter((o) => !o.value.startsWith('tag:')).map((o) => ({ id: o.value, name: o.label })) : []))
const word = (v: string): string => wordIn(words.value, v)
/** 事件的觸發點：選的那個範圍收哪幾個，按一下就放進去、再按拿掉；名字寫在那個範圍的 trigger_names */
const scope = computed(() => (f.value.key === 'triggers' && f.value.widget === 'tags' && typeof props.parent.scope === 'string' ? ed.entryOf(['event_scope'], props.parent.scope) ?? undefined : undefined))
const picks = computed<string[]>(() => Object.keys(recOf(scope.value?.triggers)))
function flip(t: string): void { set(arr.value.includes(t) ? arr.value.filter(x => x !== t) : [...arr.value, t]) }
/** 寫的是別處自己取的編號（那個街區的設施、那張地圖的圖、這件委託的連動）：列出有哪些、叫什麼 */
const local = computed(() => localRefs(f.value, props.parent, ed.kind, ed.draft, ed.entryOf))
/** 結束這條線：不結束、唯一的結局、或這條線自己的哪一個結局 */
const endings = computed(() => (ed.kind === 'quest' && f.value.key === 'complete' && f.value.widget === 'json'
  ? (Array.isArray(ed.draft?.endings) ? ed.draft.endings : []).map(recOf).filter((e) => typeof e.id === 'string').map((e) => ({ id: String(e.id), name: String(e.title || e.id) })) : null))
/** 動態（feed）與之後的結果（later）用專用的列表元件，不用 JSON 格（M7-ui-editor-graph）；任何一層的 feed／later 都一樣 */
const isFeed = computed(() => f.value.key === 'feed' && (f.value.widget === 'list' || f.value.widget === 'json'))
const isLater = computed(() => f.value.key === 'later' && (f.value.widget === 'list' || f.value.widget === 'json'))
/** 字串或字串陣列（oneOf；例：深海地形的 mirror_foe）：用一個或一串的元件，不用 JSON 格 */
const isOneMany = computed(() => f.value.widget === 'json' && isOneOrMany(f.value.node))
/** 種類不同欄位就不同的欄位（任務的開頭八種、期限）：先選種類，再畫那一種的格子（引擎的 variants）；認不得的留 JSON 格 */
const variants = computed(() => (f.value.variants && !isOneMany.value ? kindVariants(f.value.node) : []))
const variantNow = computed(() => f.value.variants?.find((v) => v.kind === kindOf(props.value)))
const variantLayout = computed<FieldLayout>(() => {
  const fields = variantNow.value?.fields ?? []
  const first = fields.filter((x) => !isBig(x) || x.required).map((x) => x.key)
  const rest = fields.map((x) => x.key).filter((k) => !first.includes(k))
  return { common: first, more: rest.length ? [{ label: '其他', keys: rest }] : [] }
})
/** 檢定讀得懂才畫三格 */
const isCheck = computed(() => f.value.check !== undefined && readCheck(f.value.check.form, props.value) !== null)
/** 條件讀得懂才畫成一條一列（引擎的 conds） */
const isCond = computed(() => f.value.cond !== undefined && readConds(f.value.cond, props.value) !== null)
/** 被動效果（特質、義體、零件、怪癖、狀態的 effects）與特質的 grant 用專用的列表元件（M7-perk-stats） */
const isPassive = computed(() => isPassiveField(f.value, props.at.length))
/** 一串效果：欄位表說是效果的，與特質的 grant；整格不是清單的留 JSON 格 */
const effectUse = computed(() => {
  if (props.value !== undefined && !Array.isArray(props.value)) return null
  if (isGrantField(f.value, ed.kind, props.at.length)) return 'event'
  if (f.value.widget !== 'effects') return null
  return f.value.dialect === 'battle' ? 'battle' : props.at.includes('outcomes') ? 'outcome' : 'event'
})
const layout = computed(() => layoutFor(f.value, props.parent) ?? { common: (f.value.fields ?? []).map((x) => x.key), more: [] })

/** 寫一個字或一整組都行的：現在是字（或還沒寫）就給一格字，寫成一整組的留 JSON 格 */
const wordy = computed(() => f.value.widget === 'json' && !f.value.map && primsOf(f.value).includes('string') && (props.value === undefined || typeof props.value !== 'object'))

// ---- 沒填的大格子收成一列 ----
const big = computed(() => (isBig(f.value) || (f.value.check !== undefined && !isCheck.value)) && !isOneMany.value && !variants.value.length && !endings.value && !wordy.value && !isNull.value && !isSmallGroup(f.value, layout.value))
const pressed = ref(false)
const filled = computed(() => isFilled(f.value, props.value))
// 這次自己填的一直開著；打開時就填好的「更多」欄位收成一列重點
if (filled.value && (!props.extra || effectUse.value)) pressed.value = true
watch(filled, (on) => { if (on) pressed.value = true })
watch(() => ed.focusAt, (at) => { if (at && isUnder(props.at, at.path)) pressed.value = true }, { immediate: true })
const folded = computed(() => big.value && !props.bare && !pressed.value && !(ed.showAll && (f.value.widget === 'group' || filled.value)))
const gist = computed(() => (folded.value && filled.value ? (isCond.value ? condsText(f.value.cond!, props.value, ed.nameOf) || '已經寫了內容' : summaryOf(f.value, props.value, ed.nameOf)) : ''))
const isRows = computed(() => f.value.widget === 'list' || isCond.value || effectUse.value !== null || isFeed.value || isLater.value || isPassive.value)
const inner = ref<{ add?: () => void } | null>(null)
const box = ref<HTMLElement | null>(null)
const fresh = ref(false)
async function unfold(): Promise<void> {
  pressed.value = true
  if (filled.value) return
  if (isRows.value) {
    if (f.value.widget === 'list' && !isCond.value && !isFeed.value && !isLater.value) { fresh.value = true; addItem() } else { await nextTick(); inner.value?.add?.() }
  }
  await nextTick()
  box.value?.querySelector<HTMLElement>('input, select, textarea')?.focus()
}
const wide = computed(() => (isCheck.value && filled.value) || f.value.widget === 'longtext' || (big.value && (!folded.value || filled.value)) || isPassive.value || variants.value.length > 0 || isOneMany.value || (f.value.widget === 'group' && !isNarrowGroup(f.value, layout.value)))
/** 底下沒有自己的格子（JSON、標籤……）的，裡面的問題也寫在這裡 */
const leaf = computed(() => !(isCond.value || f.value.widget === 'group' || f.value.widget === 'list' || effectUse.value || isFeed.value || isLater.value || isPassive.value || f.value.map || variantNow.value || isCheck.value) || folded.value)
const problems = computed(() => (leaf.value ? ed.selfProblems.filter((p) => isUnder(props.at, p.at ?? p.path)) : ed.problemsAt(pathStr.value)))
const hexOk = computed(() => typeof props.value === 'string' && /^#[0-9a-fA-F]{6}$/.test(props.value))
/** 不在內容裡也可以寫的（沒有勢力、沒有自己那筆勢力的牌子） */
const spare = computed(() => { const own = spareOf(f.value); return own || local.value ? [...(local.value ?? []), ...(own ?? [])] : undefined })
/** 一串字裡有引用、或有已知的字：一格一個，顯示名字 */
const namedTags = computed(() => f.value.ref !== undefined || f.value.item?.ref !== undefined || spareOf(f.value) !== undefined || local.value !== null)
const near = computed(() => (typeof props.parent.district === 'string' && f.value.key !== 'district' ? props.parent.district : undefined))
</script>

<template>
  <div v-if="!hidden" ref="box" class="ff" :class="[{ pair: f.widget === 'group' && !wide && !folded, bad: problems.some(p => p.level === 'error'), bare, wide, folded }, `w-${f.widget}`]" :data-path="pathStr">
    <div v-if="!bare" class="fl">
      <label :for="id" :title="about">{{ f.label }}<b v-if="required" class="req" :title="f.editorRequired ? '必填（編輯器要求；沒填只是提醒，遊戲照樣收）' : '必填'">＊</b></label>
      <span v-if="ed.showAll" class="mono t-fine" data-field-key>{{ f.key }}</span>
      <Hint v-if="help" :text="help" />
      <span v-if="readonly || f.readonly" class="tag">唯讀</span>
      <template v-if="ed.showAll">
        <span v-if="f.lenient" class="tag warn" :title="f.lenient" data-lenient>只提醒</span>
        <small v-if="f.ref" class="t-fine">引用：{{ f.ref.join('、') }}</small>
      </template>
      <small v-if="f.key === 'note' && at.length === 1" class="t-fine" data-note-not-sent>{{ NOTE_NOT_SENT }}</small>
      <button v-if="gist" type="button" class="gist" :aria-label="`打開${f.label}`" data-gist @click="unfold"><span class="gt">{{ gist }}</span><span aria-hidden="true"> ▸</span></button>
      <button v-else-if="big && filled && extra && !effectUse && !ed.showAll" type="button" class="gist" :aria-label="`收起${f.label}`" data-refold @click="pressed = false">收起 ▴</button>
      <button v-else-if="folded && !ro" type="button" class="btn sm ghost" :aria-label="`${f.label}：${isRows ? '加一筆' : '填寫'}`" data-unfold @click="unfold">{{ isRows ? '＋ 加一筆' : '填寫' }}</button>
      <span v-else-if="folded" class="val">（沒寫）</span>
    </div>
    <small v-if="f.whenText && ed.showAll" class="t-fine when">{{ f.whenText }}</small>

    <template v-if="isNull && f.nullable">
      <div class="nullrow"><span class="val">（空）</span><button v-if="!ro" type="button" class="btn sm" @click="set(blank(f, true))">填值</button></div>
    </template>
    <template v-else-if="!folded">
      <CondList v-if="isCond" ref="inner" :form="f.cond!" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <CheckRow v-else-if="isCheck" :id="id" :field="f" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <JsonBox v-else-if="f.check" :id="id" :path="pathStr" :value="value" :readonly="ro" :rows="3" @commit="set($event)" />
      <select v-else-if="f.widget === 'enum'" :id="id" class="inp" :disabled="ro" :value="String(value ?? '')" @change="setEnum(($event.target as HTMLSelectElement).value)">
        <option v-if="value === undefined || !required" value="">—</option>
        <option v-for="o in f.options" :key="String(o.value)" :value="String(o.value)">{{ o.label }}</option>
      </select>
      <button v-else-if="f.widget === 'toggle'" :id="id" type="button" class="switch" :class="{ on: value === true }" :aria-pressed="value === true" :aria-label="f.label" :aria-disabled="ro ? 'true' : undefined" @click="!ro && set(value !== true)" />
      <input v-else-if="f.widget === 'number'" :id="id" class="inp" type="number" :min="f.node.minimum" :max="f.node.maximum" :step="f.node.type === 'integer' || (Array.isArray(f.node.type) && f.node.type.includes('integer')) ? 1 : 'any'" :readonly="ro" :value="value === undefined || value === null ? '' : String(value)" @change="setNumber(($event.target as HTMLInputElement).value)">
      <textarea v-else-if="f.widget === 'longtext'" :id="id" class="inp" rows="3" :readonly="ro" :value="typeof value === 'string' ? value : ''" @change="set(($event.target as HTMLTextAreaElement).value)" />
      <div v-else-if="f.widget === 'color'" class="colorrow">
        <input v-if="hexOk" type="color" class="swatch" :disabled="ro" :value="String(value)" :aria-label="`${f.label}的顏色`" @input="set(($event.target as HTMLInputElement).value)">
        <input :id="id" class="inp" type="text" :readonly="ro" :value="typeof value === 'string' ? value : ''" placeholder="#rrggbb" @change="set(($event.target as HTMLInputElement).value)">
      </div>
      <RefInput v-else-if="f.widget === 'ref' && (value === undefined || typeof value === 'string')" :id="id" :value="value" :kinds="f.ref" :extra="spare" :near="near" :label="f.label" :readonly="ro" @commit="set($event)" />
      <RefInput v-else-if="f.widget === 'text' && spare && (value === undefined || typeof value === 'string')" :id="id" :value="value" :options="local ?? undefined" :extra="local ? spareOf(f) : spare" :label="f.label" :readonly="ro" @commit="set($event)" />
      <template v-else-if="f.widget === 'tags'">
        <div v-if="picks.length" class="chips" data-picks>
          <button v-for="t in [...picks, ...arr.map(String).filter(x => !picks.includes(x))]" :key="t" type="button" class="tag chip" :class="{ hot: arr.includes(t) }" :aria-pressed="arr.includes(t)" :title="t" @click="!ro && flip(t)">{{ triggerName(scope, t) }}</button>
        </div>
        <PlainInput v-else-if="namedTags" :id="id" :field="f" :value="value" :local="local ?? undefined" :readonly="ro" @commit="set($event)" />
        <input v-else :id="id" class="inp" type="text" :list="isSelector ? selListId : undefined" :readonly="ro" :value="tagText" placeholder="用逗號或頓號分開" @change="setTags(($event.target as HTMLInputElement).value)">
        <datalist v-if="isSelector" :id="selListId" data-selectors><option v-for="o in ed.selectorOptions" :key="o.value" :value="o.value">{{ o.label }}</option></datalist>
      </template>
      <PlainInput v-else-if="isPlain(f) && !isOneMany && !endings" :id="id" :field="f" :value="value" :readonly="ro" @commit="set($event)" />
      <MapList v-else-if="f.map && (value === undefined || !Array.isArray(value) && typeof value === 'object')" :field="f" :at="at" :value="value" :names="f.key === 'triggers' ? recOf(parent.trigger_names) : undefined" :readonly="ro" @commit="set($event)" />
      <FeedList v-else-if="isFeed" ref="inner" :at="at" :value="value" :readonly="ro" :self="ed.kind === 'npc_life'" @commit="set($event)" />
      <LaterList v-else-if="isLater" ref="inner" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <PassiveList v-else-if="isPassive" ref="inner" :at="at" :value="value" :readonly="ro" @commit="set($event)" />
      <EffectList v-else-if="effectUse" ref="inner" :at="at" :value="value" :use="effectUse" :readonly="ro" @commit="set($event)" />
      <OneOrMany v-else-if="isOneMany" :id="id" :value="value" :readonly="ro" :ids="[]" @commit="set($event)" />
      <select v-else-if="endings" :id="id" class="inp" :disabled="ro" :value="value === undefined ? '' : String(value)" data-ending-pick @change="set(($event.target as HTMLSelectElement).value === '' ? undefined : ($event.target as HTMLSelectElement).value === 'true' ? true : ($event.target as HTMLSelectElement).value)">
        <option value="">不結束</option>
        <option v-if="endings.length < 2 || value === true" value="true">結束</option>
        <option v-if="typeof value === 'string' && !endings.some(e => e.id === value)" :value="value">{{ value }}（沒有這個結局）</option>
        <option v-for="e in endings" :key="e.id" :value="e.id">結束：{{ e.name }}</option>
      </select>
      <template v-else-if="variants.length">
        <select :id="`${id}-kind`" class="inp kindsel" :disabled="ro" :value="kindOf(value)" data-kind-pick :aria-label="`${f.label}的種類`" @change="set(withKind(value, variants, ($event.target as HTMLSelectElement).value))">
          <option v-if="!variantNow" value="">（選一種{{ f.label }}）</option>
          <option v-for="v in variants" :key="v.kind" :value="v.kind">{{ v.label }}</option>
        </select>
        <FieldGroup v-if="variantNow" :key="variantNow.kind" :fields="variantNow.fields" :layout="variantLayout" :at="at" :value="obj" :also="['kind']" :readonly="ro" />
        <JsonBox v-else-if="isFilled(f, value)" :id="id" :path="pathStr" :value="value" :readonly="ro" :rows="4" @commit="set($event)" />
      </template>
      <FieldGroup v-else-if="f.widget === 'group' && !Array.isArray(value)" :class="{ nest: !bare }" :fields="f.fields ?? []" :layout="layout" :at="at" :value="obj" :idle="!f.required && !filled" :also="ed.kind === 'npc_life' && f.key === 'result' ? ['flag'] : undefined" :readonly="ro" />
      <ItemList v-else-if="f.widget === 'list' && f.item && (value === undefined || Array.isArray(value))" :field="f" :at="at" :value="arr" :readonly="ro" :open-last="fresh" @commit="setList($event as unknown[])" @add="addItem" />
      <input v-else-if="f.widget === 'text' && (value === undefined || typeof value !== 'object')" :id="id" class="inp" type="text" :list="isSelector ? selListId : undefined" :readonly="ro" :value="value === undefined ? '' : word(String(value))" @change="set(wordOut(words, ($event.target as HTMLInputElement).value))">
      <PlainInput v-else-if="wordy" :id="id" :field="f" :value="value" :readonly="ro" @commit="set($event)" />
      <JsonBox v-else :id="id" :path="pathStr" :value="value" :readonly="ro" :rows="4" @commit="set($event)" />
      <datalist v-if="isSelector && f.widget === 'text'" :id="selListId" data-selectors><option v-for="o in ed.selectorOptions" :key="o.value" :value="o.value">{{ o.label }}</option></datalist>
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
.ff { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.ff.bad { box-shadow: inset 3px 0 0 var(--danger); padding-left: var(--space-3); }
.ff.bare { flex: 1; }
.fl { display: flex; align-items: center; gap: var(--space-2) var(--space-3); font-weight: 800; font-size: var(--fs-sm); flex-wrap: wrap; min-height: 22px; }
.folded > .fl { padding: var(--space-1) 0; }
.req { color: var(--a); margin-left: var(--space-1); }
/* 收著的一列重點 */
.gist { flex: 1; min-width: 0; display: flex; gap: var(--space-2); align-items: center; border: 0; background: none; padding: var(--space-2) 0; color: var(--ink-2); font: 500 var(--fs-sm) var(--font); text-align: left; cursor: pointer; }
.gist:hover { color: var(--ink); }
.gt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.when { color: var(--warn); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp[readonly], .inp:disabled { opacity: .7; }
.kindsel { max-width: 320px; }
textarea.inp { resize: vertical; }
.swatch { width: 40px; height: 36px; padding: 0; border: 0; background: none; flex: none; }
.colorrow { display: flex; gap: var(--space-3); align-items: center; }
.dcount { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: baseline; font-size: var(--fs-fine); color: var(--ink-3); }
.dcount.over { color: var(--warn); font-weight: 800; }
.dcount small.over { color: var(--warn); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
/* 一兩格的小組並排，佔兩格寬 */
.ff.pair { grid-column: span 2; }
/* 往裡一層只用左邊一條線，不加框 */
.nest { padding-left: var(--space-4); box-shadow: inset 2px 0 0 var(--line); }
.nullrow { display: flex; gap: var(--space-3); align-items: center; }
.val { color: var(--ink-3); font-size: var(--fs-sm); font-weight: 500; }
.chips { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.chip { border: 0; cursor: pointer; font-family: inherit; }
.chip:not(.hot) { box-shadow: inset 0 0 0 1px var(--line); }
@media (--bp-phone) { .ff.pair { grid-column: 1 / -1; } .nest { padding-left: var(--space-3); } }
</style>
