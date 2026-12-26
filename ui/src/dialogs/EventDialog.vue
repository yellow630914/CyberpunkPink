<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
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
/**
 * 事件名（0jn）：選完選項、事件收掉之後，視窗只剩結果（view 是 null、引擎已經沒有開著的事件），標題不能退回「事件」；
 * 開著的時候記下它的名字，結果還在的時候照樣用，視窗關了就清。
 */
const lastName = ref<string | null>(null)
watch(() => e.event.name(), (n) => { if (n) lastName.value = n }, { immediate: true })
const title = computed(() => (scan.value ? '掃橋' : (e.event.name() ?? lastName.value ?? '事件')))

/** 等 AI 的時候（0bk）：選了選項或寫了「做別的」之後，玩家沒有下一步，視窗先收起來（不卸載：選完的結果還要寫回 result），主畫面日誌顯示判定卡；停在半路或跑完再回來 */
// 0ko：結果的字已經寫在視窗裡（選完的結果卡）之後，後面再跑的判定（下一條鏈）不收起視窗：字留在畫面上，選項照舊灰掉、判定條照畫
const waiting = computed(() => waitingOnAi(e.judging) && result.value === null)
watch(() => ui.eventResult, (r) => { if (r && !result.value) result.value = r as EngineLogEntry })
const open = computed(() => e.eventInline === 0 && (view.value !== null || result.value !== null))
// 選項開出成人場景時，場景與它的結算頁（等玩家按「繼續」）在最上面：結果小窗等它們關掉再出現（0jn；0jd 只管了開場）
// 設定、存讀檔開著時也先讓出來（和場景一樣，事件還在引擎裡）：關掉再出現，不疊在上面（fix-v016 S7）
// 戰鬥中只剩結果的時候先收起來（「另一隊人也在」選完就開戰），打完再出現；戰鬥中途問玩家的事件（view 還在）照舊開著（v0.1.7 C9b）
const visible = computed(() => open.value && !ui.systemOpen && !(e.inBattle && view.value === null) && !e.scene.active() && e.scene.debrief() === null)
// 事件（或它的結果）擋在最前面：任務視窗、遭遇卡、選面視窗讀它先讓（C9a）
watch(visible, (on) => ui.setFront('event', on), { immediate: true, flush: 'sync' })
onBeforeUnmount(() => ui.setFront('event', false))
// 剛做完的一步（打工）的結果：事件開著時寫在最上面；事件收掉就清（0ht W13）
watch(open, (on) => { if (!on) ui.recap = null })
// 事件名留到結果關掉才清（0js-B：結果可能晚一拍才接回來，標題不能先退回「事件」）
watch(result, (r) => { if (!r && !view.value) lastName.value = null })
const sub = computed(() => {
  const parts: string[] = []
  if (view.value && view.value.stage.count > 1) parts.push(`第 ${view.value.stage.index + 1} 段，共 ${view.value.stage.count} 段`)
  if (deferred.value > 0) parts.push(`還有 ${deferred.value} 件事稍後會回來`)
  return parts.join('・')
})
</script>

<template>
  <Dialog v-if="visible" v-show="!waiting" :entry-id="0" :locked="view !== null" :title="title" :sub="sub" size="md" @close="result = null; ui.eventResult = null">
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
