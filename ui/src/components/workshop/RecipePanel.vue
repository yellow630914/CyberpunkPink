<script setup lang="ts">
import { computed } from 'vue'
import type { RecipeTune } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useEngine } from '../../stores/engine'
import { withRecipe } from '../../lib/promptEdit'
import { recipeRows, toggledFields, tunesOf } from '../../lib/recipeView'
import type { RecipeRow } from '../../lib/recipeView'
import Hint from '../Hint.vue'

/**
 * 注入配方（PROMPTS 3.2、3.5）：這個任務附哪幾類資料、各幾筆、字數上限；場景層的三種另有「一筆的上限」與要送哪些描述欄位。
 * 預設在預設資料的 recipe；改的存進提示詞組草稿的 tasks[鍵].recipe（只寫和預設不同的）。範圍與夾值是引擎的，這裡只編排。
 */
const props = defineProps<{ tkey: string }>()
const ws = useWorkshop()
const eng = useEngine()
const rows = computed(() => recipeRows(ws.ctx.defaults, ws.draft, props.tkey, eng.prompts.describers(), eng.prompts.dataName))
const tunes = computed(() => tunesOf(ws.draft, props.tkey))

function put(row: RecipeRow, patch: RecipeTune): void {
  const now = tunes.value[row.kind] ?? {}
  ws.edit((s) => withRecipe(s, props.tkey, row.kind, { ...now, ...patch }, row.item))
}
const reset = (row: RecipeRow): void => ws.edit((s) => withRecipe(s, props.tkey, row.kind, null, row.item))
function num(e: Event): number | null {
  const v = (e.target as HTMLInputElement).value.trim()
  const n = Math.floor(Number(v))
  return v === '' || !Number.isFinite(n) ? null : n
}
function setCount(row: RecipeRow, e: Event): void { const n = num(e); if (n !== null) put(row, { count: n }) }
function setChars(row: RecipeRow, e: Event): void { const n = num(e); if (n !== null) put(row, { chars: n }) }
function setEach(row: RecipeRow, e: Event): void { const n = num(e); if (n !== null) put(row, { each: n }) }
function setOff(row: RecipeRow, off: boolean): void { put(row, off ? { off: true } : { off: undefined }) }
function toggle(row: RecipeRow, descKind: string, id: string, on: boolean): void {
  const fields = toggledFields(row.item, tunes.value[row.kind], eng.prompts.describers(), descKind, id, on)
  const now = { ...(tunes.value[row.kind] ?? {}) }
  delete now.fields
  ws.edit((s) => withRecipe(s, props.tkey, row.kind, { ...now, ...(fields ? { fields } : {}) }, row.item))
}
</script>

<template>
  <div data-recipe-panel>
    <p v-if="rows.length === 0" class="empty-note" data-recipe-empty>這個任務沒有附資料的配方。</p>
    <div v-for="r in rows" :key="r.kind" class="rrow" :class="{ chg: r.changed }" :data-recipe="r.kind">
      <div class="rhead">
        <b>{{ r.name }}</b>
        <span v-if="r.scene" class="tag" data-recipe-scene>場景層</span>
        <small class="mono">{{ r.kind }}</small>
        <span v-if="r.changed" class="tag hot">已改</span>
        <span class="grow" />
        <button type="button" class="btn sm" :class="{ 'is-unavailable': !r.changed }" :aria-disabled="!r.changed || undefined" data-recipe-reset @click="r.changed && reset(r)">恢復預設</button>
      </div>
      <div class="rnums">
        <label><small>筆數（{{ r.count.min }}～{{ r.count.max }}，預設 {{ r.count.def }}）</small>
          <input class="inp" type="number" :min="r.count.min" :max="r.count.max" step="1" :value="r.count.value" :disabled="r.count.off" :aria-label="`${r.name}的筆數`" data-recipe-count @change="setCount(r, $event)">
        </label>
        <label v-if="r.count.canOff" class="chk"><input type="checkbox" :checked="r.count.off" data-recipe-off @change="setOff(r, ($event.target as HTMLInputElement).checked)"> 關掉這一類</label>
        <label><small>這一類的字數上限（預設 {{ r.chars.def }}）</small>
          <input class="inp" type="number" min="1" step="50" :value="r.chars.value" :aria-label="`${r.name}的字數上限`" data-recipe-chars @change="setChars(r, $event)">
        </label>
        <label v-if="r.each"><small>一筆的上限（預設 {{ r.each.def }}）</small>
          <input class="inp" type="number" min="1" step="50" :value="r.each.value" :aria-label="`${r.name}一筆的上限`" data-recipe-each @change="setEach(r, $event)">
        </label>
      </div>
      <div v-for="d in r.descs" :key="d.kind" class="rdesc" :data-recipe-desc="d.kind">
        <small class="dname" data-recipe-desc-name>{{ d.name }}</small><small class="mono">{{ d.kind }}</small>
        <label v-for="f in d.fields" :key="f.id" class="tag chk" :class="{ off: !f.on }">
          <input type="checkbox" :checked="f.on" :data-recipe-field="`${d.kind}.${f.id}`" @change="toggle(r, d.kind, f.id, ($event.target as HTMLInputElement).checked)"> {{ f.name }}<small v-if="f.adult" data-field-adult>只在成人路由</small>
        </label>
      </div>
    </div>
    <Hint v-if="rows.length" title="欄位">勾的欄位照登記的順序送；一筆超過上限時從最後一欄整欄拿掉。</Hint>
  </div>
</template>

<style scoped>
.rrow { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); margin-bottom: var(--space-2); }
.rrow.chg { box-shadow: inset 3px 0 0 var(--ap); }
.rhead { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.rnums { display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: end; }
.rnums label { display: grid; gap: var(--space-1); }
.rnums .inp { width: 8em; }
.rdesc { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
.chk { display: inline-flex; gap: var(--space-2); align-items: center; cursor: pointer; }
.chk.off { opacity: 0.6; }
.chk small { color: var(--ink-3); }
.mono { font-family: var(--mono); }
.dname { font-weight: var(--fw-label); }
.rdesc .mono { color: var(--ink-3); }
</style>
