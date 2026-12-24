<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { installPressTip, tipPlace, type PressTip } from '../lib/pressTip'

/** 觸控長按時的說明小窗（lib/pressTip）：全站一個，掛在 App。文字就是那個元素的 title。 */
const text = ref('')
const pos = ref({ left: 0, top: 0 })
const box = ref<HTMLElement | null>(null)
let tip: PressTip | null = null
onMounted(() => {
  tip = installPressTip(window, async (t) => {
    text.value = t.text
    await nextTick()
    const el = box.value
    if (el) pos.value = tipPlace(t.box, { w: el.offsetWidth, h: el.offsetHeight }, { w: window.innerWidth, h: window.innerHeight })
  }, () => { text.value = '' })
})
onBeforeUnmount(() => tip?.dispose())
</script>

<template>
  <Teleport to="body">
    <div v-if="text" ref="box" class="press-tip" role="tooltip" data-press-tip :style="{ left: `${pos.left}px`, top: `${pos.top}px` }">{{ text }}</div>
  </Teleport>
</template>

<style scoped>
.press-tip { position: fixed; z-index: var(--z-hint); width: max-content; max-width: min(280px, calc(100vw - 16px)); max-height: 60vh; overflow: hidden; background: var(--bg-term); color: var(--ink); box-shadow: inset 0 0 0 2px var(--a), var(--shadow); padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); line-height: 1.6; white-space: pre-line; pointer-events: none; }
</style>
