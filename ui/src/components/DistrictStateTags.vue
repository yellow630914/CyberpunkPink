<script setup lang="ts">
/**
 * 區域狀態的標籤（DOWNTIME 6.3 節，給玩家看）：「這裡」、商店、城市地圖共用。
 * 資料是引擎 districtStateView 的列；剩多久（leftText）與那一句話（text）是引擎寫好的，這裡只畫，不算時間、不擲骰。
 */
defineProps<{ rows: Array<{ key: string; name: string; leftText: string; text: string }> }>()
</script>

<template>
  <span v-if="rows.length" class="ds-tags" data-district-states>
    <span v-for="r in rows" :key="r.key" class="tag warn" data-district-state :data-key="r.key" :title="r.text">{{ r.name }}（{{ r.leftText }}）</span>
  </span>
</template>

<style scoped>
.ds-tags { display: inline-flex; flex-wrap: wrap; gap: var(--space-2); }
</style>
