<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * 地點背景（0kl）：鋪在畫面最底下的一張圖，用主題的底色蓋一層漸層壓暗，文字的對比不受影響。
 * 只畫圖，不挑圖（挑哪一張在 lib/defaultArt.ts 的對照表）。圖載不到就整個不畫。
 * 放在畫面根元素裡當第一個子元素；根元素要加 class `art-on`（base.css 讓面板略微透出背景）。
 */
const props = defineProps<{ src: string | null }>()
const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
</script>

<template>
<div v-if="src && !failed" class="art-bd" aria-hidden="true" data-art-backdrop>
  <img :key="src" :src="src" alt="" loading="lazy" draggable="false" @error="failed = true">
  <div class="art-shade" />
</div>
</template>

<style scoped>
.art-bd { position: fixed; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; background: var(--bg); }
.art-bd img { width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; opacity: 0.7; }
/* 上面和下面壓得重一點（狀態列與行動列的字在那裡），中間讓圖透出來 */
.art-shade { position: absolute; inset: 0; background: linear-gradient(to bottom, color-mix(in srgb, var(--bg) 80%, transparent) 0%, color-mix(in srgb, var(--bg) 32%, transparent) 38%, color-mix(in srgb, var(--bg) 50%, transparent) 70%, color-mix(in srgb, var(--bg) 86%, transparent) 100%); }
</style>
