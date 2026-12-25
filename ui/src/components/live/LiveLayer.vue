<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Danmaku from '../combat/Danmaku.vue'
import LiveGoals from './LiveGoals.vue'
import { useEngine } from '../../stores/engine'
import type { Fly } from '../../lib/liveView'
import { chatFly, chatterFly, flatTagOfAction, freshChat, reactTo, reactionsOf } from '../../lib/liveView'
import { liveEventsOf } from '../../lib/liveEvents'

/**
 * 直播疊在畫面上的兩樣東西（五個畫面共用）：彈幕從右往左飄過整個畫面（不擋點擊）、直播目標的浮動小窗。
 * 彈幕只是氣氛：照每一份新報告裡的事件標籤放預寫的句子（lib/liveView.ts 的句子池，不進引擎），偶爾飄過一句閒聊；
 * AI 開著、引擎替亮點寫好了彈幕（session.chat）時，飄的字改用那幾句（沒有時用預寫的句子池，不轉圈、不擋操作）；
 * 每份報告之後（直播中、不含背景填字自己的那份）請引擎替還沒補的亮點補一批。
 * 句子不影響任何數字、不寫回引擎，也不給亮點或目標任何東西（那些是引擎的）。放在畫面的最外層（不在斜切的面板裡）。
 */
const e = useEngine()
const dm = ref<InstanceType<typeof Danmaku> | null>(null)
const view = computed(() => e.live.view())
const on = computed(() => view.value.on)
const chat = computed(() => view.value.session?.chat ?? [])
/** 已經飄過的 AI 彈幕（新寫好的才立刻飄一次，之後只是輪流取用） */
const seenChat = new Set<string>()
// 收播就把還在飛的收掉，不留在結算卡與下一個畫面上（fix-v016 S7）
watch(on, (now) => { if (!now) dm.value?.clear() }, { flush: 'post' })
let lastMet = view.value.session?.goals.filter((g) => g.met).length ?? 0

/** AI 的字換掉預寫的句子（有 AI 寫的就用它，字之外的樣子——打賞、熱——照原本的） */
const withChat = (f: Fly): Fly => (f.kind === 'gift' ? f : chatFly(chat.value, f.kind) ?? f)

watch(chat, (lines) => {
  for (const l of freshChat(lines, seenChat)) dm.value?.push(l)
})

watch(() => e.feed.seq, () => {
  const reports = e.feed.reports
  const nowOn = on.value
  // 背景填字自己的那份報告不再觸發補字（補不成的格子不會繞圈）
  if (nowOn && reports.some((r) => r.action !== 'text.fill')) void e.ai.fill('stream_chat', e.live.chatRefs())
  if (nowOn) {
    const flies = reactionsOf(liveEventsOf(reports, e.battle))
    for (const r of reports) {
      const flat = flatTagOfAction(r.action)
      const f = flat ? reactTo(flat, true) : null
      if (f) flies.push(f)
    }
    const met = view.value.session?.goals.filter((g) => g.met).length ?? 0
    if (met > lastMet) { const f = reactTo('goal', true); if (f) flies.push(f) }
    for (const f0 of flies.slice(0, 6)) { const f = withChat(f0); dm.value?.push(f.text, f.kind) }
  }
  lastMet = view.value.session?.goals.filter((g) => g.met).length ?? 0
}, { flush: 'post' })

// 偶爾飄過一句閒聊或打賞的氣氛句
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  timer = setInterval(() => {
    if (!on.value) return
    const f = chatFly(chat.value) ?? chatterFly()
    dm.value?.push(f.text, f.kind)
  }, 4200)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
defineExpose({ push: (text: string, kind?: 'hot' | 'gift') => dm.value?.push(text, kind) })
</script>

<template>
  <div class="live-layer" :data-on="on ? '1' : undefined" data-live-layer>
    <Danmaku ref="dm" band />
    <LiveGoals />
  </div>
</template>

<style scoped>
.live-layer { position: fixed; inset: 0; z-index: var(--z-sheet); pointer-events: none; }
/* 有底部分頁列的手機畫面（主畫面、子網）：彈幕飛在分頁列、紀錄條與縮成一條的目標上面，不蓋住它們（--live-foot 由畫面設） */
.live-layer :deep([data-danmaku]) { bottom: var(--live-foot, 0px); }
.live-layer :deep([data-live-window]) { pointer-events: auto; }
</style>
