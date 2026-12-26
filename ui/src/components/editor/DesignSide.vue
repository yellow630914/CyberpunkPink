<script setup lang="ts">
import { computed } from 'vue'
import { DESIGNER_SCENE_NATURES, DESIGNER_SCENE_ROLES, DESIGNER_SCENE_WHEN } from '@engine/src'
import type { DesignerCatalog, DesignerEnding, DesignerNode, DesignerOption } from '@engine/src'
import { NATURE_NAME, ROLE_NAME } from '@engine/src/features/scene'
import { GENDER_OPTIONS } from '../../lib/engineView'
import { SCENE_WHEN_NAME, intOf, optionsOf, optionsWith } from '../../lib/designView'

/**
 * 設計面板裡一個任務點（或它的一個選項）寫好的內容（SD-2；UI 15.2.4）：文字、檢定、戰鬥、結果、結局、場景。
 * 只編排：改一格就交回一份新的；寫得對不對由引擎的檢查說。choice 的任務點本身只有文字（結果寫在選項裡）。
 */
type Side = DesignerNode | DesignerOption
const props = defineProps<{ side: Side; endings: readonly DesignerEnding[]; catalog: DesignerCatalog; /** 選擇的任務點：結果在選項裡 */ textOnly?: boolean }>()
const emit = defineEmits<{ (e: 'change', v: Side): void }>()

const set = (patch: Partial<DesignerNode>): void => emit('change', { ...props.side, ...patch } as Side)
const val = (e: Event): string => (e.target as HTMLInputElement).value
const ends = computed(() => props.endings.map(e => ({ id: e.key, name: e.title })))
const hasCheck = computed(() => props.side.check.attr !== '')
const hasFight = computed(() => props.side.fight.foes.length > 0)
const setFoe = (i: number, patch: { en?: string; n?: number }): void => set({ fight: { ...props.side.fight, foes: props.side.fight.foes.map((f, j) => (j === i ? { ...f, ...patch } : f)) } })
const setScene = (patch: Record<string, string>): void => set({ scene: { ...props.side.scene!, ...patch } as DesignerNode['scene'] })
</script>

<template>
  <div class="side" data-design-side>
    <label class="f wide"><span class="k">文字</span><textarea class="inp" rows="3" :value="side.text" data-f="text" @change="set({ text: val($event) })" /></label>
    <template v-if="!textOnly">
      <template v-if="hasCheck">
        <label class="f"><span class="k">屬性</span><select class="inp" :value="side.check.attr" data-f="attr" @change="set({ check: { ...side.check, attr: val($event) } })"><option v-for="o in optionsWith(catalog.attrs, side.check.attr)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">基本功</span><select class="inp" :value="side.check.skill" data-f="skill" @change="set({ check: { ...side.check, skill: val($event) } })"><option v-for="o in optionsWith(catalog.skills, side.check.skill)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">難度</span><input class="inp" type="number" :value="side.check.dc" data-f="dc" @change="set({ check: { ...side.check, dc: intOf(val($event), side.check.dc) } })" /></label>
      </template>
      <template v-for="(foe, i) in side.fight.foes" :key="i">
        <label class="f two"><span class="k">敵人</span><select class="inp" :value="foe.en" data-f="foe" @change="setFoe(i, { en: val($event) })"><option v-for="o in optionsWith(catalog.enemies, foe.en)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">幾個</span><input class="inp" type="number" min="1" :value="foe.n" data-f="foe-n" @change="setFoe(i, { n: intOf(val($event), foe.n) })" /></label>
      </template>
      <label v-if="hasFight && (catalog.defeats.length || side.fight.defeat)" class="f wide"><span class="k">打輸之後</span><select class="inp" :value="side.fight.defeat" data-f="defeat" @change="set({ fight: { ...side.fight, defeat: val($event) } })"><option value="">不指定</option><option v-for="o in optionsWith(catalog.defeats, side.fight.defeat)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
      <label class="f two"><span class="k">{{ hasCheck || hasFight ? '成功' : '結果' }}</span><textarea class="inp" rows="2" :value="side.success" data-f="success" @change="set({ success: val($event) })" /></label>
      <label class="f"><span class="k">之後</span><select class="inp" :value="side.ends" data-f="ends" @change="set({ ends: val($event) })"><option value="">接著做下去</option><option v-for="o in optionsWith(ends, side.ends)" :key="o.id" :value="o.id">結局：{{ o.name }}</option></select></label>
      <template v-if="hasCheck || hasFight">
        <label class="f two"><span class="k">失敗</span><textarea class="inp" rows="2" :value="side.fail" data-f="fail" @change="set({ fail: val($event) })" /></label>
        <label class="f"><span class="k">之後</span><select class="inp" :value="side.fail_ends" data-f="fail-ends" @change="set({ fail_ends: val($event) })"><option value="">{{ side.fail === '' ? '可以再試' : '接著做下去' }}</option><option v-for="o in optionsWith(ends, side.fail_ends)" :key="o.id" :value="o.id">結局：{{ o.name }}</option></select></label>
      </template>
    </template>
    <template v-if="side.scene">
      <label class="f"><span class="k">成人場景</span><select class="inp" :value="side.scene.when" data-f="scene" @change="setScene({ when: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_WHEN, SCENE_WHEN_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
      <template v-if="side.scene.when !== ''">
        <label class="f"><span class="k">性質</span><select class="inp" :value="side.scene.nature" @change="setScene({ nature: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_NATURES, NATURE_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">主角的身分</span><select class="inp" :value="side.scene.role" @change="setScene({ role: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_ROLES, ROLE_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label class="f"><span class="k">對象</span><select class="inp" :value="side.scene.partner" @change="setScene({ partner: val($event) })"><option value="">臨時遇到的人</option><option v-for="o in optionsWith(catalog.npcs, side.scene.partner)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
        <label v-if="side.scene.partner === ''" class="f"><span class="k">對象的性別</span><select class="inp" :value="side.scene.partner_gender" @change="setScene({ partner_gender: val($event) })"><option value="">不指定</option><option v-for="o in GENDER_OPTIONS" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
      </template>
    </template>
  </div>
</template>

<style scoped>
.side { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2) var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-1); min-width: 0; align-content: start; }
.wide { grid-column: 1 / -1; }
.two { grid-column: span 2; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
textarea.inp { resize: vertical; }
@media (--bp-phone) { .side { grid-template-columns: repeat(2, minmax(0, 1fr)); } .two { grid-column: 1 / -1; } }
</style>
