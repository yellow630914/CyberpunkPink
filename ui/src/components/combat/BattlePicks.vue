<script setup lang="ts">
import type { PickOptionView, PickView } from '../../lib/battlePicks'

/** 選了行動之後要選的東西（瞄哪裡、哪一格、哪一件）：一組一排。能不能選與原因是引擎的（pickFlow）；桌機放在圓環旁邊，手機放在戰場底下，和目標一起看得到 */
defineProps<{ picks: PickView[] }>()
const emit = defineEmits<{ (e: 'pick', p: PickView, o: PickOptionView): void }>()
</script>

<template>
  <div class="bt-picks" data-picks>
    <div v-for="p in picks" :key="p.key" class="bt-pick" :data-pick="p.key" :data-kind="p.kind">
      <b>{{ p.label }}<small v-if="!p.required" class="t-fine">（可不選）</small></b>
      <button v-for="o in p.options" :key="String(o.value)" type="button" class="btn sm" :class="{ pri: o.selected, 'is-unavailable': !!o.reason }" :aria-disabled="o.reason ? 'true' : undefined" :aria-pressed="o.selected"
        :title="o.reason ?? (typeof o.hint?.desc === 'string' ? o.hint.desc : undefined)" :data-pick-option="String(o.value)" @click="emit('pick', p, o)">{{ o.label }}</button>
      <small v-for="o in p.options.filter((x) => x.selected && typeof x.hint?.desc === 'string')" :key="`d${String(o.value)}`" class="t-fine" data-pick-desc>{{ o.hint!.desc }}</small>
    </div>
  </div>
</template>

<style scoped>
.bt-picks { display: grid; gap: var(--space-3); }
.bt-pick { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); }
.bt-pick > b { margin-right: var(--space-2); }
.bt-pick > b small { margin-left: var(--space-1); font-weight: 400; }
.bt-pick .btn[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--ok); }
@media (--bp-battle-phone) { .bt-pick .btn { min-height: 40px; } }
</style>
