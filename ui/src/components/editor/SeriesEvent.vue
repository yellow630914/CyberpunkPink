<script setup lang="ts">
import { DESIGNER_OPTIONS_MAX, DESIGNER_OPTIONS_MIN, SERIES_HINT_MAX } from '@engine/src'
import type { DesignerCatalog, SeriesEventDraft, SeriesOption } from '@engine/src'
import { intOf, optionsWith } from '../../lib/designView'
import DesignEffects from './DesignEffects.vue'
import DesignScene from './DesignScene.vue'

/** 一件事件寫好的內容（SD-7；UI 15.2.4）：正文、線索的一句話、選項（檢定、成功與失敗得到什麼、成人場景）。只編排：改一格就交回一份新的。 */
const props = defineProps<{ draft: SeriesEventDraft; lead: boolean; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: SeriesEventDraft): void }>()
const val = (e: Event): string => (e.target as HTMLInputElement).value
const set = (p: Partial<SeriesEventDraft>): void => emit('change', { ...props.draft, ...p })
const setOption = (i: number, p: Partial<SeriesOption>): void => set({ options: props.draft.options.map((o, j) => (j === i ? { ...o, ...p } : o)) })
/** 沒有檢定時失敗那一邊是空的 */
const setSkill = (i: number, o: SeriesOption, skill: string): void => setOption(i, skill === '' ? { check: { skill: '', dc: 0 }, fail: [] } : { check: { skill, dc: o.check.dc || 10 } })
/** 「先不要」（v0.1.8 S5）：一件最多一個，另外要有別的選項；照線索遇到的只有一次機會，沒有它。已經勾上的一定拿得掉 */
const canLater = (o: SeriesOption): boolean => o.later === true || (!props.lead && props.draft.options.length > 1 && !props.draft.options.some(x => x.later))
/** 新的一格照前一格的樣子（有沒有成人場景那一格跟著） */
function add(): void {
  const scene = props.draft.options[0]?.scene
  set({ options: [...props.draft.options, { text: '', check: { skill: '', dc: 0 }, success: [], fail: [], ...(scene ? { scene: { ...scene, when: '' as const } } : {}) }] })
}
</script>

<template>
  <div class="ev" data-series-event>
    <label class="f"><span class="k">正文</span><textarea class="inp" rows="4" :value="draft.text" data-f="text" @change="set({ text: val($event) })" /></label>
    <label v-if="lead" class="f"><span class="k">線索（{{ SERIES_HINT_MAX }} 字以內）</span><input class="inp" :value="draft.hint" data-f="hint" @change="set({ hint: val($event) })" /></label>
    <div v-for="(o, i) in draft.options" :key="i" class="opt" data-series-option>
      <label class="f wide"><span class="k">選項 {{ i + 1 }}</span><input class="inp" :value="o.text" data-f="option" @change="setOption(i, { text: val($event) })" /></label>
      <label v-if="canLater(o)" class="chk wide"><input type="checkbox" :checked="o.later === true" data-f="later" @change="setOption(i, { later: ($event.target as HTMLInputElement).checked })" /> 先不要（什麼都不發生，之後還會再遇到）</label>
      <template v-if="!o.later">
      <label class="f"><span class="k">檢定</span><select class="inp" :value="o.check.skill" data-f="skill" @change="setSkill(i, o, val($event))"><option value="">沒有</option><option v-for="k in optionsWith(catalog.skills, o.check.skill)" :key="k.id" :value="k.id">{{ k.name }}</option></select></label>
      <label v-if="o.check.skill" class="f"><span class="k">難度</span><input class="inp" type="number" :value="o.check.dc" data-f="dc" @change="setOption(i, { check: { ...o.check, dc: intOf(val($event), o.check.dc) } })" /></label>
      <div class="f wide"><span class="k">{{ o.check.skill ? '成功' : '結果' }}</span><DesignEffects :effects="o.success" :catalog="catalog" @change="setOption(i, { success: $event })" /></div>
      <div v-if="o.check.skill" class="f wide"><span class="k">失敗</span><DesignEffects :effects="o.fail" :catalog="catalog" @change="setOption(i, { fail: $event })" /></div>
      <DesignScene v-if="o.scene" :scene="o.scene" :catalog="catalog" @change="setOption(i, { scene: $event })" />
      </template>
      <button v-if="draft.options.length > DESIGNER_OPTIONS_MIN" type="button" class="btn sm wide drop" data-f="option-drop" @click="set({ options: draft.options.filter((_, j) => j !== i) })">刪掉這個選項</button>
    </div>
    <button v-if="draft.options.length < DESIGNER_OPTIONS_MAX" type="button" class="btn sm add" data-f="option-add" @click="add">加一個選項</button>
  </div>
</template>

<style scoped>
.ev { display: grid; gap: var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-1); min-width: 0; align-content: start; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
textarea.inp { resize: vertical; }
.opt { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2) var(--space-3); padding: var(--space-3); background: var(--bg-3); min-width: 0; }
.wide { grid-column: 1 / -1; }
.chk { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
.add, .drop { justify-self: start; }
@media (--bp-phone) { .opt { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
