<script setup lang="ts">
import { computed } from 'vue'
import type { FieldLayout, FieldNode, FormField } from '@engine/src'
import Hint from '../Hint.vue'
import FieldGroup from './FieldGroup.vue'
import RefInput from './RefInput.vue'
import { useEditor } from '../../stores/editor'

/**
 * 「NPC 的日子」（npc_life）的表單（M7-ui-editor-graph；NPC_SYSTEM 第 9 節、DATA 第 4 節）。一筆是池子裡的一列：
 * 上面一塊用列表元件編「誰會擲這一列」（who）、機率（p：固定的，或「底＋每幾點加」的算式）、發展關係的標記（intimate）與擲中之後解鎖的旗標（result.flag）；
 * 其餘的欄位（id、名稱、條件、標籤、冷卻、結果）照欄位表用一般的元件。格式與年齡的檢查、機率能不能寫都是引擎的（problems 照路徑列出）；
 * 哪些 NPC 會擲到這一列在右欄「誰會擲」。這裡只編排。
 */
const ed = useEditor()
const ro = computed(() => !ed.canEdit)
const draft = computed<Record<string, unknown>>(() => (ed.draft ?? {}) as Record<string, unknown>)

// ---- who ----
type Kind = 'npc' | 'runner' | 'citizen' | 'staff'
const CLASS_NAMES: Record<string, string> = { runner: '跑者（runner）', citizen: '市民（citizen）', staff: '工作人員（staff）' }
const classes = Object.keys(CLASS_NAMES)
const whoRows = computed<string[]>(() => (Array.isArray(draft.value.who) ? draft.value.who.map(String) : typeof draft.value.who === 'string' ? [draft.value.who] : []))
const kindOf = (w: string): Kind => (classes.includes(w) ? (w as Kind) : 'npc')
function setWho(next: string[]): void { ed.setField(['who'], next.length ? next : undefined) }
function setWhoKind(i: number, k: Kind): void { setWho(whoRows.value.map((w, j) => (j === i ? (k === 'npc' ? '' : k) : w))) }
function setWhoId(i: number, id: string): void { setWho(whoRows.value.map((w, j) => (j === i ? id.trim() : w))) }
const addWho = (): void => setWho([...whoRows.value, ''])
const removeWho = (i: number): void => setWho(whoRows.value.filter((_, j) => j !== i))

// ---- p ----
type Formula = { base?: number; per?: number; step?: number; of?: string }
const pIsFormula = computed(() => draft.value.p !== null && typeof draft.value.p === 'object')
const formula = computed<Formula>(() => (pIsFormula.value ? (draft.value.p as Formula) : {}))
const ofNode = computed<FieldNode | undefined>(() => ed.tables.npc_life?.properties.p?.oneOf?.[1]?.properties?.of)
const ofOptions = computed<Array<[string, string]>>(() => {
  const labels = (ofNode.value?.['x-cpp'] as { labels?: Record<string, string> } | undefined)?.labels ?? {}
  return (ofNode.value?.enum ?? []).map(v => [String(v), labels[String(v)] ?? String(v)])
})
const num = (raw: string): number | undefined => (raw.trim() === '' ? undefined : Number(raw))
function setPMode(m: 'fixed' | 'formula'): void {
  if (m === 'fixed') ed.setField(['p'], typeof draft.value.p === 'number' ? draft.value.p : 0.1)
  else ed.setField(['p'], { base: typeof draft.value.p === 'number' ? draft.value.p : 0.05, per: 0.01, step: 10, of: ofOptions.value[0]?.[0] ?? 'affinity' })
}
function setFormula(key: keyof Formula, v: unknown): void {
  const o: Record<string, unknown> = { ...formula.value }
  if (v === undefined || v === '') delete o[key]; else o[key] = v
  ed.setField(['p'], o)
}

// ---- intimate、flag ----
const flag = computed(() => {
  const r = draft.value.result
  return r !== null && typeof r === 'object' && typeof (r as Record<string, unknown>).flag === 'string' ? ((r as Record<string, unknown>).flag as string) : ''
})
const setFlag = (v: string): void => ed.setField(['result', 'flag'], v.trim() === '' ? undefined : v.trim())

// ---- 其餘的欄位 ----
const HANDLED = ['who', 'p', 'intimate']
const rest = computed<FormField[]>(() => (ed.model?.fields ?? []).filter(f => !HANDLED.includes(f.key)).map(f => (f.key === 'result' && f.fields ? { ...f, fields: f.fields.filter(c => c.key !== 'flag') } : f)))
/** 收合照欄位表的分層；自己畫的那三格不在裡面 */
const layout = computed<FieldLayout>(() => { const l = ed.model!.layout, ok = (k: string): boolean => !HANDLED.includes(k); return { common: l.common.filter(ok), more: l.more.map(g => ({ ...g, keys: g.keys.filter(ok) })) } })
const probs = (path: string) => ed.problemsAt(path)
</script>

<template>
  <div class="nl" data-npc-life-form>
    <section class="blk" data-nl-who>
      <h4>誰會擲這一列<Hint>沒填就是所有會過自己日子的人。可以指定 NPC 的 id，也可以寫身分類（跑者、市民、工作人員）；填多個時，符合任一個就擲。實際擲得到的人，請看右欄「誰會擲」。</Hint></h4>
      <div v-if="!whoRows.length" class="empty-note" data-who-all>沒寫：所有人。</div>
      <div v-for="(w, i) in whoRows" :key="i" class="who" data-who-row>
        <select class="inp" :disabled="ro" :value="kindOf(w)" :aria-label="`第 ${i + 1} 項的類別`" data-who-kind @change="setWhoKind(i, ($event.target as HTMLSelectElement).value as Kind)">
          <option value="npc">指定 NPC</option>
          <option v-for="c in classes" :key="c" :value="c">{{ CLASS_NAMES[c] }}</option>
        </select>
        <RefInput v-if="kindOf(w) === 'npc'" class="grow" :value="w" :kinds="['npc']" label="哪一位" :readonly="ro" data-who-id @commit="setWhoId(i, $event ?? '')" />
        <span v-else class="grow k">身分類：整類都算</span>
        <button v-if="!ro" type="button" class="btn sm ghost" :aria-label="`拿掉第 ${i + 1} 項`" data-who-remove @click="removeWho(i)">拿掉</button>
      </div>
      <div v-if="!ro" class="go left"><button type="button" class="btn sm" data-who-add @click="addWho">加一項</button></div>
      <small v-for="p in probs('who')" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </section>

    <section class="blk" data-nl-p>
      <h4>機率<Hint>每次擲這一列的機率。固定值是 0～1 的數字；算式是「底數，加上某個值每幾點加多少」。數字欄目前唯讀；能不能改，以檢查結果為準。</Hint></h4>
      <div class="prow">
        <select class="inp" :disabled="ro" :value="pIsFormula ? 'formula' : 'fixed'" aria-label="機率的寫法" data-p-mode @change="setPMode(($event.target as HTMLSelectElement).value as 'fixed' | 'formula')">
          <option value="fixed">固定機率</option>
          <option value="formula">算式</option>
        </select>
        <label v-if="!pIsFormula" class="c"><span>0～1</span>
          <input class="inp" type="number" min="0" max="1" step="any" :readonly="ro" :value="typeof draft.p === 'number' ? draft.p : ''" data-p-fixed @change="ed.setField(['p'], num(($event.target as HTMLInputElement).value))">
        </label>
        <template v-else>
          <label class="c"><span>底</span><input class="inp" type="number" min="0" step="any" :readonly="ro" :value="formula.base ?? ''" data-p-base @change="setFormula('base', num(($event.target as HTMLInputElement).value))"></label>
          <label class="c"><span>每級加</span><input class="inp" type="number" min="0" step="any" :readonly="ro" :value="formula.per ?? ''" data-p-per @change="setFormula('per', num(($event.target as HTMLInputElement).value))"></label>
          <label class="c"><span>每幾點</span><input class="inp" type="number" min="1" step="1" :readonly="ro" :value="formula.step ?? ''" data-p-step @change="setFormula('step', num(($event.target as HTMLInputElement).value))"></label>
          <label class="c"><span>看什麼</span>
            <select class="inp" :disabled="ro" :value="formula.of ?? ''" data-p-of @change="setFormula('of', ($event.target as HTMLSelectElement).value)">
              <option v-if="!formula.of" value="">（沒寫）</option>
              <option v-for="[v, n] in ofOptions" :key="v" :value="v">{{ n }}</option>
            </select>
          </label>
        </template>
      </div>
      <small v-for="p in probs('p')" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </section>

    <section class="blk" data-nl-flags>
      <h4>發展關係與解鎖的旗標</h4>
      <label class="chk"><input type="checkbox" :disabled="ro" :checked="draft.intimate === true" data-intimate @change="ed.setField(['intimate'], ($event.target as HTMLInputElement).checked ? true : undefined)"><span>發展關係的事（受專情的門檻管：親密度到了門檻，這一列不擲）</span></label>
      <label class="c"><span>擲中之後設的旗標<small class="k">只能 nl: 開頭，給別的日子與事件的條件讀</small></span>
        <input class="inp mono" type="text" :readonly="ro" :value="flag" placeholder="nl:example" data-nl-flag @change="setFlag(($event.target as HTMLInputElement).value)">
      </label>
      <small v-for="p in [...probs('intimate'), ...probs('result.flag')]" :key="p.msg" class="msg" :class="{ warn: p.level === 'warning' }">{{ p.msg }}</small>
    </section>

    <FieldGroup v-if="ed.model" :fields="rest" :layout="layout" :at="[]" :value="draft" :also="HANDLED" :readonly="ro" />
  </div>
</template>

<style scoped>
.nl { display: grid; gap: var(--space-3); grid-column: 1 / -1; min-width: 0; }
.blk { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); min-width: 0; box-shadow: inset 3px 0 0 var(--b); }
h4 { margin: 0; font-size: var(--fs-sm); font-weight: 800; display: flex; gap: var(--space-3); align-items: center; }
.who { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.who .inp:first-child { width: auto; flex: none; max-width: 100%; }
.grow { flex: 1; min-width: 140px; }
.prow { display: flex; gap: var(--space-3); align-items: end; flex-wrap: wrap; }
.prow .inp:first-child { width: auto; }
.c { display: grid; gap: var(--space-2); font-size: var(--fs-fine); font-weight: 800; min-width: 0; }
.c > span { display: flex; gap: var(--space-3); justify-content: space-between; flex-wrap: wrap; }
.c small { font-weight: 500; }
.chk { display: flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
.inp.mono { font-family: var(--mono); }
.msg { color: var(--danger); font-size: var(--fs-fine); font-weight: 800; }
.msg.warn { color: var(--warn); }
</style>
