<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { brandName } from '../../lib/displayName'
import GradeBadge from '../GradeBadge.vue'
import type { OwnMechView } from '@engine/src/features/mech'
import { WHERE_NAME } from '../../lib/garageView'

/** 機庫（左欄）：每一具一列。名字、級的顏色、機師、在哪、狀態與耐久；點一列切換。數字都是引擎的 ownView。 */
defineProps<{ rows: OwnMechView[]; selected: string | null; brand: (frameId: string) => string | null }>()
defineEmits<{ (e: 'select', id: string): void }>()
</script>

<template>
  <div class="mlist" role="listbox" aria-label="機庫" data-mech-list>
    <p v-if="!rows.length" class="empty-note" data-mech-empty>還沒有機甲。備援路線可以買到殘骸或標售的骨架。</p>
    <button v-for="r in rows" :key="r.id" type="button" class="lrow mrow" role="option" :aria-selected="selected === r.id" :class="{ on: selected === r.id }" :data-mech-row="r.id" @click="$emit('select', r.id)">
      <GradeBadge :grade="r.grade" />
      <span class="grow">
        <b>{{ withoutGradeMark(r.frame.name, r.grade) }}</b>
        <small>{{ [brand(r.frame.id) ? brandName(brand(r.frame.id)) : null, r.pilot.name, WHERE_NAME[r.where]].filter(Boolean).join('・') }}</small>
      </span>
      <span class="st">
        <span class="tag" :class="{ warn: r.state !== 'intact' }">{{ r.state_name }}</span>
        <small class="mono">{{ r.durability.now }}／{{ r.durability.max }}</small>
      </span>
    </button>
    <p v-if="rows.length" class="t-fine">機甲的核心不會壞：損毀的是骨架，大修之後核心接回去。</p>
  </div>
</template>

<style scoped>
.mlist { display: grid; gap: var(--space-2); align-content: start; }
.mrow { align-items: center; }
.mrow small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
.st { display: grid; justify-items: end; gap: var(--space-1); }
</style>
