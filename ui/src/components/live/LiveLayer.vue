<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Danmaku from '../combat/Danmaku.vue'
import LiveGoals from './LiveGoals.vue'
import { useEngine } from '../../stores/engine'
import { chatterFly, flatTagOfAction, reactTo, reactionsOf } from '../../lib/liveView'
import { liveEventsOf } from '../../lib/liveEvents'

/**
 * 直播疊在畫面上的兩樣東西（五個畫面共用）：彈幕從右往左飄過整個畫面（不擋點擊）、直播目標的浮動小窗。
 * 彈幕只是氣氛：照每一份新報告裡的事件標籤放預寫的句子（lib/liveView.ts 的句子池，不進引擎），偶爾飄過一句閒聊；
 * 句子不影響任何數字、不寫回引擎，也不給亮點或目標任何東西（那些是引擎的）。放在畫面的最外層（不在斜切的面板裡）。
 */
const e = useEngine()
const dm = ref<InstanceType<typeof Danmaku> | null>(null)
const view = computed(() => e.live.view())
const on = computed(() => view.value.on)
let wasOn = on.value
let lastMet = view.value.session?.goals.filter((g) => g.met).length ?? 0

watch(() => e.feed.seq, () => {
  const reports = e.feed.reports
  const nowOn = on.value
  if (nowOn || wasOn) {
    const flies = reactionsOf(liveEventsOf(reports, e.battle))
    for (const r of reports) {
      const flat = flatTagOfAction(r.action)
      const f = flat ? reactTo(flat, true) : null
      if (f) flies.push(f)
    }
    const met = view.value.session?.goals.filter((g) => g.met).length ?? 0
    if (met > lastMet) { const f = reactTo('goal', true); if (f) flies.push(f) }
    for (const f of flies.slice(0, 6)) dm.value?.push(f.text, f.kind)
  }
  wasOn = nowOn
  lastMet = view.value.session?.goals.filter((g) => g.met).length ?? 0
}, { flush: 'post' })

// 偶爾飄過一句閒聊或打賞的氣氛句
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  timer = setInterval(() => {
    if (!on.value) return
    const f = chatterFly()
    dm.value?.push(f.text, f.kind)
  }, 4200)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
defineExpose({ push: (text: string, kind?: 'hot' | 'gift') => dm.value?.push(text, kind) })
</script>

<template>
  <div class="live-layer" :data-on="on ? '1' : undefined" data-live-layer>
    <Danmaku ref="dm" />
    <LiveGoals />
  </div>
</template>

<style scoped>
.live-layer { position: fixed; inset: 0; z-index: var(--z-sheet); pointer-events: none; }
.live-layer :deep([data-live-window]) { pointer-events: auto; }
</style>
