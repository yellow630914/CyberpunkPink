<script setup lang="ts">
import ImageVersions from './ImageVersions.vue'

/**
 * 正文裡的一張插圖：版本的切換、重畫、微調、進階、刪除都在 ImageVersions。只有這個鍵有圖才會被畫出來（引擎的 scenesOf，H11）。
 * stale：正文重寫之後對不上的舊圖（H2）放在最後，標「這張是舊的經過畫的」。
 */
defineProps<{ imgKey: string; after: number; stale?: boolean }>()
</script>

<template>
<figure class="sf" :class="{ stale }" :data-figure="imgKey" :data-after="after" :data-stale="stale ? '1' : undefined">
  <p v-if="stale" class="sf-stale" data-stale-note>這張是舊的經過畫的：正文重寫之後，這一段對不上了。</p>
  <ImageVersions :img-key="imgKey" ratio="1216 / 832" />
</figure>
</template>

<style scoped>
.sf { margin: var(--space-4) 0; max-width: 720px; min-width: 0; }
.sf.stale { opacity: .8; }
.sf-stale { margin: 0 0 var(--space-2); font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
</style>
