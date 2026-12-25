<script setup lang="ts">
import { ref } from 'vue'
/**
 * 城市大事的標籤（0cs-1D；LIFE 8.2）：預告中、進行中的大事，一件一列「名字・還有幾天」，下面一句話。
 * 資料是 store 的 world.cityEvents（引擎的 cityEventsView）；這裡只畫，不算天數。
 */
defineProps<{ rows: Array<{ id: string; name: string; text: string; phase: 'soon' | 'on'; leftText: string; districts: string[] }>; /** 手機上先只畫標籤，點標籤才看那一句（主畫面的地圖；fix-v016 S7） */ fold?: boolean }>()
const shown = ref<string | null>(null)
</script>

<template>
  <span v-if="rows.length" class="ce-tags" data-city-events>
    <span v-for="r in rows" :key="r.id" class="ce-one" data-city-event :data-id="r.id" :data-phase="r.phase" :title="r.text" :class="{ fold, shown: shown === r.id }" @click="shown = shown === r.id ? null : r.id">
      <span class="tag" :class="r.phase === 'on' ? 'warn' : ''">{{ r.phase === 'on' ? '進行中' : '預告' }}・{{ r.name }}（{{ r.leftText }}）</span>
      <small class="ce-why">{{ r.text }}<template v-if="r.districts.length">　地點：{{ r.districts.join('、') }}</template></small>
    </span>
  </span>
</template>

<style scoped>
.ce-tags { display: inline-flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); }
.ce-one { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
@media (--bp-phone) { .ce-one.fold { cursor: pointer; } .ce-one.fold:not(.shown) .ce-why { display: none; } .ce-one.fold .tag::after { content: ' ▾'; } }
.ce-why { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; overflow-wrap: anywhere; }
</style>
