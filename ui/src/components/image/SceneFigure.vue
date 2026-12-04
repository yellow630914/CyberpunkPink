<script setup lang="ts">
import ImageVersions from './ImageVersions.vue'

/** 正文裡的一張插圖：版本的切換、重畫、微調、進階都在 ImageVersions。 */
defineProps<{ imgKey: string; after: number }>()
</script>

<template>
<figure class="sf" :data-figure="imgKey" :data-after="after">
  <ImageVersions :img-key="imgKey" ratio="1216 / 832" />
</figure>
</template>

<style scoped>
.sf { margin: var(--space-4) 0; max-width: 720px; min-width: 0; }
</style>
