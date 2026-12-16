<script setup lang="ts">
import { useEngine } from '../stores/engine'
/**
 * 區域狀態的標籤（DOWNTIME 6.3 節，給玩家看）：「這裡」、商店、城市地圖共用。
 * 資料是引擎 districtStateView 的列；剩多久（leftText）與那一句話（text）是引擎寫好的，這裡只畫，不算時間、不擲骰。
 */
const props = defineProps<{ rows: Array<{ key: string; name: string; leftText: string; text: string; why?: string; id?: string; source?: string }>; district?: string }>()
const eng = useEngine()
/** 這一種狀態是哪件大事帶來的（0js-B：「祭典」是因為「新年參拜」）；district 沒給（商店、舊地圖）就不寫 */
const causeOf = (r: { id?: string; source?: string }): string | null => (props.district && r.id ? eng.world.stateWhy(r.id, r.source ?? '', props.district) : null)
</script>

<template>
  <span v-if="rows.length" class="ds-tags" data-district-states>
    <span v-for="r in rows" :key="r.key" class="ds-one" data-district-state :data-key="r.key" :title="r.text">
      <span class="tag warn">{{ r.name }}（{{ r.leftText }}）</span>
      <!-- 為什麼、是什麼意思直接寫出來（手機沒有滑鼠停上去的提示；0gr-7）：這一次的原因（why）優先，沒有就是這種狀態的一句話（text），都是引擎寫好的 -->
      <small class="ds-why" data-district-why>{{ r.why ?? r.text }}<template v-if="causeOf(r)">　{{ causeOf(r) }}</template></small>
    </span>
  </span>
</template>

<style scoped>
.ds-tags { display: inline-flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); }
.ds-one { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.ds-why { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; overflow-wrap: anywhere; }
</style>
