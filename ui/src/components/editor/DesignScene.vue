<script setup lang="ts">
import { DESIGNER_SCENE_NATURES, DESIGNER_SCENE_ROLES, DESIGNER_SCENE_WHEN } from '@engine/src'
import type { DesignerCatalog, DesignerScene } from '@engine/src'
import { NATURE_NAME, ROLE_NAME } from '@engine/src/features/scene'
import { GENDER_OPTIONS } from '../../lib/engineView'
import { SCENE_WHEN_NAME, optionsOf, optionsWith } from '../../lib/designView'

/** 設計面板裡的成人場景那幾格（SD-2、SD-7）：任務點與事件的選項共用；排在外層的格線裡（沒有自己的外框）。只編排。 */
const props = defineProps<{ scene: DesignerScene; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: DesignerScene): void }>()
const set = (patch: Record<string, string>): void => emit('change', { ...props.scene, ...patch } as DesignerScene)
const val = (e: Event): string => (e.target as HTMLInputElement).value
</script>

<template>
  <label class="f"><span class="k">成人場景</span><select class="inp" :value="scene.when" data-f="scene" @change="set({ when: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_WHEN, SCENE_WHEN_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
  <template v-if="scene.when !== ''">
    <label class="f"><span class="k">性質</span><select class="inp" :value="scene.nature" @change="set({ nature: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_NATURES, NATURE_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <label class="f"><span class="k">主角的身分</span><select class="inp" :value="scene.role" @change="set({ role: val($event) })"><option v-for="o in optionsOf(DESIGNER_SCENE_ROLES, ROLE_NAME)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <label class="f"><span class="k">對象</span><select class="inp" :value="scene.partner" @change="set({ partner: val($event) })"><option value="">臨時遇到的人</option><option v-for="o in optionsWith(catalog.npcs, scene.partner)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
    <label v-if="scene.partner === ''" class="f"><span class="k">對象的性別</span><select class="inp" :value="scene.partner_gender" @change="set({ partner_gender: val($event) })"><option value="">不指定</option><option v-for="o in GENDER_OPTIONS" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
  </template>
</template>

<style scoped>
.f { display: grid; gap: var(--space-1); min-width: 0; align-content: start; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
</style>
