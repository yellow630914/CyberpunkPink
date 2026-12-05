<script setup lang="ts">
import { computed } from 'vue'
import { LORE_MODE_NAMES, TASK_LORE_MODES, taskIdOf, taskLoreOf } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useEngine } from '../../stores/engine'
import { taskChanged, withPrePost, withTaskLore, withoutTask } from '../../lib/promptEdit'
import { usedIn } from '../../lib/chainView'
import { prePostId } from '../../lib/workshopView'
import Hint from '../Hint.vue'
import SectionEdit from './SectionEdit.vue'
import HardSwitches from './HardSwitches.vue'
import TrialPanel from './TrialPanel.vue'
import RecipePanel from './RecipePanel.vue'

/** 一個任務的頁（PROMPTS 2.3）：任務規則的各段、硬規則的開關、前段與後段自訂；來自引擎的段落清單與預設，改的內容存進提示詞組草稿。 */
const props = defineProps<{ tkey: string }>()
const ws = useWorkshop()
const eng = useEngine()
const label = computed(() => ws.label(props.tkey))
const info = computed(() => ws.ctx.tasks.get(taskIdOf(props.tkey)))
const defOf = (section: string): string | undefined => ws.ctx.defaults.tasks[props.tkey]?.sections[section] ?? ws.ctx.defaults.tasks[taskIdOf(props.tkey)]?.sections[section]
const defFix = (f: 'pre' | 'post'): string => ws.ctx.defaults.tasks[props.tkey]?.[f] ?? ws.ctx.defaults.tasks[taskIdOf(props.tkey)]?.[f] ?? ''
const changed = computed(() => taskChanged(ws.draft, props.tkey))
const used = computed(() => usedIn(eng.prompts.chains(), taskIdOf(props.tkey)))
const fixVal = (f: 'pre' | 'post'): string => ws.draft.tasks[props.tkey]?.[f] ?? defFix(f)
const fixChanged = (f: 'pre' | 'post'): boolean => ws.draft.tasks[props.tkey]?.[f] !== undefined
function fixInput(f: 'pre' | 'post', e: Event): void {
  const v = (e.target as HTMLTextAreaElement).value
  ws.edit((s) => withPrePost(s, props.tkey, f, v === defFix(f) ? null : v))
}
/** 世界書的「全文／短版」沒寫時照這個任務寫不寫正文（引擎的 PromptTaskInfo.prose；和組裝同一個讀法） */
const lore = computed(() => taskLoreOf(ws.draft, props.tkey, { defaults: ws.ctx.defaults, prose: info.value?.prose === true }))
/** 勾選收哪幾種方式：四個都勾回去就是沒有限制（不寫 modes） */
function loreMode(mode: (typeof TASK_LORE_MODES)[number], on: boolean): void {
  const now = new Set<string>(lore.value.modes)
  if (on) now.add(mode)
  else now.delete(mode)
  const modes = TASK_LORE_MODES.filter((m) => now.has(m))
  ws.edit((s) => withTaskLore(s, props.tkey, { ...(modes.length === TASK_LORE_MODES.length ? {} : { modes }), ...(lore.value.maxChars !== null ? { maxChars: lore.value.maxChars } : {}) }))
}
function loreMax(text: string): void {
  const n = text.trim() === '' ? NaN : Math.floor(Number(text))
  ws.edit((s) => withTaskLore(s, props.tkey, { ...(lore.value.modesSet ? { modes: lore.value.modes } : {}), ...(Number.isFinite(n) && n >= 0 ? { maxChars: n } : {}) }))
}
const loreOnWritten = computed(() => lore.value.onFrom === 'promptset')
const loreFormWritten = computed(() => (ws.draft.tasks[props.tkey]?.lore as { form?: unknown } | undefined)?.form !== undefined)
/** 預設是關的任務被玩家打開時多送的字：只提示，不判斷要不要 */
const loreExtra = computed(() => lore.value.on && lore.value.onFrom === 'promptset' && ws.ctx.defaults.tasks[props.tkey]?.lore?.on !== true)
function loreOn(on: boolean): void { ws.edit((s) => withTaskLore(s, props.tkey, { on })) }
function loreForm(form: 'full' | 'brief'): void { ws.edit((s) => withTaskLore(s, props.tkey, { form })) }
function loreRestore(): void { ws.edit((s) => withTaskLore(s, props.tkey, { on: null, form: null })) }
function toChain(id: string): void { ws.cat = 'chains'; ws.chainId = id }
</script>

<template>
  <div data-task-page :data-key="tkey">
    <div class="pagehead">
      <h3>{{ label.name }} <small class="mono">{{ tkey }}</small></h3>
      <span v-if="changed" class="tag hot" data-task-changed>已改</span>
      <span class="grow" />
      <button type="button" class="btn sm" data-compare-task @click="ws.cmpTask = tkey; ws.top = 'compare'">和預設比較</button>
      <button type="button" class="btn sm" data-check @click="ws.side = 'check'">檢查</button>
      <button type="button" class="btn sm" :class="{ 'is-unavailable': !changed }" :aria-disabled="!changed || undefined" data-reset-task @click="changed && ws.edit((s) => withoutTask(s, tkey))">這個任務全部恢復預設</button>
    </div>
    <div v-if="used.length" class="kv"><span>用在哪</span><b class="chips" data-used>
      <button v-for="u in used" :key="u.chain" type="button" class="tag chainbtn" @click="toChain(u.chain)">{{ u.name }}・{{ u.steps.join('、') }}</button></b></div>

    <p class="setgrp">任務規則<Hint title="任務規則">段落照送出的順序排；左邊是預設，右邊是你的版本，改到和預設一樣就算沒改。硬規則與文風在規則裡有固定的位置，不在這些段落中。</Hint></p>
    <p v-if="!info || info.sections.length === 0" class="empty-note">這個任務沒有可以改的規則段落。</p>
    <SectionEdit v-for="s in info?.sections ?? []" :key="s" :tkey="tkey" :section="s" :def="defOf(s)" />

    <p class="setgrp">硬規則<Hint title="硬規則">每一條可以關（關掉只是不送那一句）。全員成年（H5）是引擎固定的規則，沒有開關。</Hint></p>
    <HardSwitches />

    <p class="setgrp">注入配方<Hint title="注入配方">這個任務送出去的資料有哪幾類、各幾筆、字數上限。場景層的三種（地點、人、勢力）放在每次請求的最前面，另有一筆的上限與要送哪些描述欄位。</Hint></p>
    <RecipePanel :tkey="tkey" />

    <p id="task-lore-switch" class="setgrp">世界書的開關<Hint title="世界書的開關">預設是關的（寫正文的任務在預設資料裡開著）。開了之後，觸發到的條目放在場景層。全文是條目的完整內容，短版是條目的簡述。</Hint></p>
    <div class="lore" data-task-lore-switch>
      <label class="tag chk"><input type="checkbox" :checked="lore.on" data-lore-on @change="loreOn(($event.target as HTMLInputElement).checked)"> 這個任務帶世界書</label>
      <div class="chips" data-lore-form>
        <label class="tag chk"><input type="radio" :name="`lf-${tkey}`" :checked="lore.form === 'full'" :disabled="!lore.on" data-lore-form-full @change="loreForm('full')"> 全文</label>
        <label class="tag chk"><input type="radio" :name="`lf-${tkey}`" :checked="lore.form === 'brief'" :disabled="!lore.on" data-lore-form-brief @change="loreForm('brief')"> 短版</label>
        <button v-if="loreOnWritten || loreFormWritten" type="button" class="btn sm" data-lore-restore @click="loreRestore">恢復預設</button>
      </div>
      <small v-if="loreExtra" class="note" data-lore-extra>會多送世界書的字（{{ lore.form === 'full' ? '全文' : '短版' }}）。</small>
    </div>

    <p class="setgrp">世界書的範圍<Hint title="世界書的範圍">這個任務送出去的世界書收哪幾種注入方式，合計字數最多多少（預設上限 {{ lore.defaultBudget }} 字，寫的和預設取較小的）。四個都勾是沒有限制。</Hint></p>
    <div class="lore" data-task-lore>
      <div class="chips">
        <label v-for="m in TASK_LORE_MODES" :key="m" class="tag chk"><input type="checkbox" :checked="lore.modes.includes(m)" :data-lore-mode="m" @change="loreMode(m, ($event.target as HTMLInputElement).checked)"> {{ LORE_MODE_NAMES[m] }}</label>
        <small v-if="!lore.modesSet" class="note" data-lore-free>沒有限制</small>
      </div>
      <label class="loremax"><small>字數上限</small>
        <input class="inp" type="number" min="0" step="100" :value="lore.maxChars ?? ''" placeholder="不限" aria-label="世界書的字數上限" data-lore-max @change="loreMax(($event.target as HTMLInputElement).value)">
        <small class="note">預算 {{ lore.budget }} 字</small>
      </label>
      <small v-if="lore.from && lore.from !== tkey" class="note" data-lore-from>照「{{ lore.from }}」的設定</small>
    </div>

    <p class="setgrp">前段與後段自訂</p>
    <div v-for="f in (['pre', 'post'] as const)" :id="prePostId(tkey, f)" :key="f" class="sec" :class="{ chg: fixChanged(f) }">
      <div class="sech">
        <b>{{ f === 'pre' ? '前段自訂' : '後段自訂' }}</b><small class="mono">{{ f === 'pre' ? '<instructions>' : '<notes>' }}</small>
        <Hint v-if="f === 'pre'">前段在快取段裡（斷點之前），每次都會變的變數放這裡會讓快取失效；適合放不常改的偏好。</Hint>
        <Hint v-else>後段排在這一次的資料之後；適合放常改、想讓 AI 比較注意的提醒。</Hint>
        <span v-if="fixChanged(f)" class="tag hot">已改</span>
        <span class="grow" />
        <button type="button" class="btn sm" :class="{ 'is-unavailable': !fixChanged(f) }" :aria-disabled="!fixChanged(f) || undefined" :data-restore-fix="f" @click="fixChanged(f) && ws.edit((s) => withPrePost(s, tkey, f, null))">恢復預設</button>
      </div>
      <pre v-if="defFix(f)" class="defp">{{ defFix(f) }}</pre>
      <textarea class="inp" rows="4" :value="fixVal(f)" :aria-label="f === 'pre' ? '前段自訂' : '後段自訂'" :data-fix="f" @input="fixInput(f, $event)" />
    </div>

    <TrialPanel :tkey="tkey" />
  </div>
</template>

<style scoped>
.lore { display: grid; gap: var(--space-3); margin-bottom: var(--space-4); }
.chk { display: inline-flex; gap: var(--space-2); align-items: center; cursor: pointer; }
.loremax { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.loremax .inp { width: 9em; }
</style>
