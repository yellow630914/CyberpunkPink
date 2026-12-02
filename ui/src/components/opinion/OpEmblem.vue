<script setup lang="ts">
/** 勢力徽記（ART_STYLE 第 5 節 v1；ui/public/emblems-sprite.svg，id 是 em-勢力 id）：棋盤的格子用它；沒有這個徽記就不畫 */
defineProps<{ id: string | null; size?: number }>()
const base = import.meta.env.BASE_URL
</script>

<template>
  <svg v-if="id" class="em" viewBox="0 0 120 120" :style="{ width: `${size ?? 28}px`, height: `${size ?? 28}px` }" aria-hidden="true" :data-emblem="id"><use :href="`${base}emblems-sprite.svg#${id}`" /></svg>
</template>

<style scoped>
.em { display: block; flex: none; }
</style>
