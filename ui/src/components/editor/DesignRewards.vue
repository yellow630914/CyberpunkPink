<script setup lang="ts">
import { computed } from 'vue'
import { DESIGNER_EFFECTS, DESIGNER_EFFECT_NAME } from '@engine/src'
import type { DesignerCatalog, DesignerEffect, DesignerSlotReward, QuestDesign } from '@engine/src'
import { intOf, optionsOf, optionsWith, slotName } from '../../lib/designView'

/** 設計面板的報酬內容（SD-2）：每個結果一列，經驗與得到什麼都能改、加、拿掉。有哪些效果、每種要填什麼照引擎的速查（DESIGNER_EFFECTS）。只編排。 */
const props = defineProps<{ design: QuestDesign; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: DesignerSlotReward[]): void }>()
const KINDS = optionsOf(Object.keys(DESIGNER_EFFECTS), DESIGNER_EFFECT_NAME)
const rows = computed(() => props.design.slots.map(s => ({
  slot: s.slot, name: slotName(s.slot, props.design.outline!, props.design.nodes ?? []),
  reward: props.design.rewards?.find(r => r.slot === s.slot) ?? { slot: s.slot, xp: 0, effects: [] },
})))
const put = (r: DesignerSlotReward): void => {
  const list = props.design.rewards ?? []
  emit('change', list.some(x => x.slot === r.slot) ? list.map(x => (x.slot === r.slot ? r : x)) : [...list, r])
}
const spec = (e: DesignerEffect) => DESIGNER_EFFECTS[e.kind]
const blank = (kind: string): DesignerEffect => ({ kind, who: '', amount: 0, item: '', qty: DESIGNER_EFFECTS[kind]?.value === 'qty' ? 1 : 0 })
const setEffect = (r: DesignerSlotReward, i: number, e: DesignerEffect): void => put({ ...r, effects: r.effects.map((x, j) => (j === i ? e : x)) })
const val = (e: Event): string => (e.target as HTMLInputElement).value
</script>

<template>
  <div class="list" data-design-rewards>
    <div v-for="{ slot, name, reward: r } in rows" :key="slot" class="card" :data-slot="slot" data-design-reward>
      <div class="hd"><b>{{ name }}</b><label class="xp"><span class="k">經驗</span><input class="inp" type="number" min="0" :value="r.xp" data-f="xp" @change="put({ ...r, xp: intOf(val($event), r.xp) })" /></label></div>
      <div v-for="(e, i) in r.effects" :key="i" class="eff" data-design-effect>
        <select class="inp" :value="e.kind" aria-label="得到什麼" data-f="kind" @change="setEffect(r, i, blank(val($event)))"><option v-for="o in KINDS" :key="o.id" :value="o.id">{{ o.name }}</option></select>
        <select v-if="spec(e)?.who" class="inp" :value="e.who" aria-label="對象" data-f="who" @change="setEffect(r, i, { ...e, who: val($event) })"><option value="">選一個</option><option v-for="o in optionsWith(spec(e)!.who === 'npc' ? catalog.npcs : catalog.factions, e.who)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
        <select v-if="spec(e)?.value === 'qty'" class="inp" :value="e.item" aria-label="物品" data-f="item" @change="setEffect(r, i, { ...e, item: val($event) })"><option value="">選一個</option><option v-for="o in optionsWith(catalog.items, e.item)" :key="o.id" :value="o.id">{{ o.name }}</option></select>
        <input v-if="spec(e)?.value === 'qty'" class="inp num" type="number" :value="e.qty" aria-label="件數" data-f="qty" @change="setEffect(r, i, { ...e, qty: intOf(val($event), e.qty) })" />
        <input v-else class="inp num" type="number" :value="e.amount" :aria-label="spec(e)?.value === 'hours' ? '幾小時' : '加減多少'" data-f="amount" @change="setEffect(r, i, { ...e, amount: intOf(val($event), e.amount) })" />
        <button type="button" class="btn sm" aria-label="拿掉這一項" data-f="drop" @click="put({ ...r, effects: r.effects.filter((_, j) => j !== i) })">刪</button>
      </div>
      <button type="button" class="btn sm add" data-f="add" @click="put({ ...r, effects: [...r.effects, blank('cash')] })">加一項</button>
    </div>
  </div>
</template>

<style scoped>
.list { display: grid; gap: var(--space-2); flex-basis: 100%; min-width: 0; }
.card { display: grid; gap: var(--space-2); background: var(--bg-3); padding: var(--space-3); min-width: 0; }
.hd { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; font-size: var(--fs-sm); min-width: 0; }
.hd b { min-width: 0; overflow-wrap: anywhere; }
.xp { display: flex; gap: var(--space-2); align-items: center; flex: none; }
.eff { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.eff select { flex: 1 1 8rem; }
.inp { min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.xp .inp, .num { width: 6rem; flex: none; }
.add { justify-self: start; }
</style>
