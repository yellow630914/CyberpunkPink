<script setup lang="ts">
import { computed } from 'vue'
import type { DesignerCatalog, DesignerSlotReward, QuestDesign } from '@engine/src'
import { intOf, slotName } from '../../lib/designView'
import DesignEffects from './DesignEffects.vue'

/** 設計面板的報酬內容（SD-2）：每個結果一列，經驗與得到什麼都能改、加、拿掉。得到什麼是 DesignEffects。只編排。 */
const props = defineProps<{ design: QuestDesign; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: DesignerSlotReward[]): void }>()
const rows = computed(() => props.design.slots.map(s => ({
  slot: s.slot, name: slotName(s.slot, props.design.outline!, props.design.nodes ?? []),
  reward: props.design.rewards?.find(r => r.slot === s.slot) ?? { slot: s.slot, xp: 0, effects: [] },
})))
const put = (r: DesignerSlotReward): void => {
  const list = props.design.rewards ?? []
  emit('change', list.some(x => x.slot === r.slot) ? list.map(x => (x.slot === r.slot ? r : x)) : [...list, r])
}
const val = (e: Event): string => (e.target as HTMLInputElement).value
</script>

<template>
  <div class="list" data-design-rewards>
    <div v-for="{ slot, name, reward: r } in rows" :key="slot" class="card" :data-slot="slot" data-design-reward>
      <div class="hd"><b>{{ name }}</b><label class="xp"><span class="k">經驗</span><input class="inp" type="number" min="0" :value="r.xp" data-f="xp" @change="put({ ...r, xp: intOf(val($event), r.xp) })" /></label></div>
      <DesignEffects :effects="r.effects" :catalog="catalog" @change="put({ ...r, effects: $event })" />
    </div>
  </div>
</template>

<style scoped>
.list { display: grid; gap: var(--space-2); flex-basis: 100%; min-width: 0; }
.card { display: grid; gap: var(--space-2); background: var(--bg-3); padding: var(--space-3); min-width: 0; }
.hd { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; font-size: var(--fs-sm); min-width: 0; }
.hd b { min-width: 0; overflow-wrap: anywhere; }
.xp { display: flex; gap: var(--space-2); align-items: center; flex: none; }
.inp { min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.xp .inp { width: 6rem; flex: none; }
</style>
