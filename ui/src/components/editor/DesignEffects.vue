<script setup lang="ts">
import { DESIGNER_EFFECTS, DESIGNER_EFFECT_NAME } from '@engine/src'
import type { DesignerCatalog, DesignerEffect } from '@engine/src'
import { intOf, optionsOf, optionsWith } from '../../lib/designView'

/** 設計面板裡一串「得到什麼」（SD-2、SD-7）：任務的報酬與事件的選項共用。有哪些、每種要填什麼照引擎的速查（DESIGNER_EFFECTS）。只編排。 */
const props = defineProps<{ effects: readonly DesignerEffect[]; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: DesignerEffect[]): void }>()
const KINDS = optionsOf(Object.keys(DESIGNER_EFFECTS), DESIGNER_EFFECT_NAME)
const spec = (e: DesignerEffect) => DESIGNER_EFFECTS[e.kind]
const blank = (kind: string): DesignerEffect => ({ kind, who: '', amount: 0, item: '', qty: DESIGNER_EFFECTS[kind]?.value === 'qty' ? 1 : 0 })
const set = (i: number, e: DesignerEffect): void => emit('change', props.effects.map((x, j) => (j === i ? e : x)))
const val = (e: Event): string => (e.target as HTMLInputElement).value
</script>

<template>
  <div class="effs">
    <div v-for="(e, i) in effects" :key="i" class="eff" data-design-effect>
      <select class="inp" :value="e.kind" aria-label="得到什麼" data-f="kind" @change="set(i, blank(val($event)))"><option v-for="o in KINDS" :key="o.id" :value="o.id">{{ o.name }}</option></select>
      <select v-if="spec(e)?.who" class="inp" :value="e.who" aria-label="對象" data-f="who" @change="set(i, { ...e, who: val($event) })"><option value="">選一個</option><option v-for="o in optionsWith(spec(e)!.who === 'npc' ? catalog.npcs : catalog.factions, e.who)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
      <select v-if="spec(e)?.value === 'qty'" class="inp" :value="e.item" aria-label="物品" data-f="item" @change="set(i, { ...e, item: val($event) })"><option value="">選一個</option><option v-for="o in optionsWith(catalog.items, e.item)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
      <input v-if="spec(e)?.value === 'qty'" class="inp num" type="number" :value="e.qty" aria-label="件數" data-f="qty" @change="set(i, { ...e, qty: intOf(val($event), e.qty) })" />
      <input v-else class="inp num" type="number" :value="e.amount" :aria-label="spec(e)?.value === 'hours' ? '幾小時' : '加減多少'" data-f="amount" @change="set(i, { ...e, amount: intOf(val($event), e.amount) })" />
      <button type="button" class="btn sm" aria-label="拿掉這一項" data-f="drop" @click="emit('change', effects.filter((_, j) => j !== i))">刪</button>
    </div>
    <button type="button" class="btn sm add" data-f="add" @click="emit('change', [...effects, blank('cash')])">加一項</button>
  </div>
</template>

<style scoped>
.effs { display: grid; gap: var(--space-2); min-width: 0; }
.eff { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.eff select { flex: 1 1 8rem; }
.inp { min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.num { width: 6rem; flex: none; }
.add { justify-self: start; }
</style>
