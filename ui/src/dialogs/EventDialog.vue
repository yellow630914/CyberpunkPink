<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import EventBody from '../components/EventBody.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { waitingOnAi } from '../lib/aiWait'
import type { EngineLogEntry } from '../lib/engineView'

/**
 * 事件視窗（UI.md 3.1 節；EVENTS 3.6 節）：引擎有開著的事件時自動打開、擋住別的操作（沒有關閉鈕；走路、休息這類在引擎那邊就被擋下）。
 * 內容（正文、選項、檢定、「我要做別的」、擲骰與結果）是 EventBody；掃橋發起的時候換成 ScanDialog。標題寫還有幾件延後的。
 * 戰敗與戰鬥之後的面板把事件嵌在自己裡面（e.eventInline 大於 0）：這時候對話框讓出來，不重複開。
 */
const e = useEngine()
const ui = useUi()
const view = computed(() => e.event.view())
const scan = computed(() => e.event.scan())
const deferred = computed(() => e.event.director().deferred)
const result = ref<EngineLogEntry | null>(null)

/** 等 AI 的時候（0bk）：選了選項或寫了「做別的」之後，玩家沒有下一步，視窗先收起來（不卸載：選完的結果還要寫回 result），主畫面日誌顯示判定卡；停在半路或跑完再回來 */
const waiting = computed(() => waitingOnAi(e.judging))
const visible = computed(() => e.eventInline === 0 && (view.value !== null || result.value !== null))
// 剛做完的一步（打工）的結果：事件開著時寫在最上面；事件收掉就清（0ht W13）
watch(visible, (on) => { if (!on) ui.recap = null })
const sub = computed(() => {
  const parts: string[] = []
  if (view.value && view.value.stage.count > 1) parts.push(`第 ${view.value.stage.index + 1} 段，共 ${view.value.stage.count} 段`)
  if (deferred.value > 0) parts.push(`還有 ${deferred.value} 件事稍後會回來`)
  return parts.join('・')
})
</script>

<template>
  <Dialog v-if="visible" v-show="!waiting" :entry-id="0" :locked="view !== null" :title="scan ? '掃橋' : (e.event.name() ?? '事件')" :sub="sub" size="md" @close="result = null">
    <template #header><Hint title="事件視窗">眼前有一件事要先回應：選一個選項，或在最下面寫下你要做的別的事（這個視窗不能直接關掉，事情回應了才會過去）。回應之前走路、休息、搭車都被擋下。有檢定的選項會寫基本功、難度與成功率；選完會看到擲骰與結果。延後的事件會在之後的某個時候再回來。</Hint></template>
    <section v-if="ui.recap && view" class="recap" data-event-recap>
      <p class="k">{{ ui.recap.title }}</p>
      <p v-for="(l, i) in ui.recap.lines" :key="i" class="rl">{{ l }}</p>
    </section>
    <EventBody v-model:result="result" />
  </Dialog>
</template>

<style scoped>
.recap { margin-bottom: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-sm); display: grid; gap: var(--space-1); }
.recap .k { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); }
.recap .rl { margin: 0; overflow-wrap: anywhere; }
</style>
