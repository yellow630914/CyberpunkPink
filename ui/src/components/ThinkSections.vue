<script setup lang="ts">
import { computed } from 'vue'

/**
 * 模型的思考原文（不篩選）。判定那幾步好幾步都有思考時，引擎把它們接成「【步驟名】\n原文」一段一段（Chain.thinkingOf）：
 * 這裡照那個記號切成一段一段、各自標名，各自一個框（框高有限，每一段各有捲軸，不會有一段被另一段擠到看不到）。
 * 只有一段（沒有標名）就是一整段原文。切段只認最前面的記號，原文中間出現的【】不動。
 */
const props = defineProps<{ text: string }>()
const parts = computed<Array<{ name: string; body: string }>>(() => {
  const t = props.text
  if (!t.startsWith('【')) return [{ name: '', body: t }]
  const out: Array<{ name: string; body: string }> = []
  for (const seg of t.split(/\n\n(?=【[^】\n]*】\n)/)) {
    const m = /^【([^】\n]*)】\n([\s\S]*)$/.exec(seg)
    out.push(m ? { name: m[1]!, body: m[2]! } : { name: '', body: seg })
  }
  return out
})
</script>

<template>
  <div class="ts" data-think-sections>
    <template v-for="(p, i) in parts" :key="i">
      <p v-if="p.name" class="lbl" data-think-label>{{ p.name }}</p>
      <p class="body" data-think-body>{{ p.body }}</p>
    </template>
  </div>
</template>

<style scoped>
.lbl { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.body { white-space: pre-wrap; margin: var(--space-1) 0 0; font-size: var(--fs-sm); color: var(--ink-3); max-height: 16em; overflow: auto; overflow-wrap: anywhere; }
</style>
