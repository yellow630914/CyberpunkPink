<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 一則紀錄的正文狀態與思考（M7-live-text；AI_TASKS 2.9 節）：寫作中、寫好了等判定結束、沒寫成、被停掉、本來要寫但沒有正文。
 * 狀態、字、原因全是引擎的（store 的 liveOf、textMissing、rewriteBlock）；停止與重寫呼叫引擎的 stopText、rewriteText。
 * 寫作中的字由 LogView 換掉摘要顯示（最後一段的游標也在 LogView）；思考分「判定」「寫正文」兩段，預設收起來。正文與思考是模型的原文，不篩選。
 */
const props = defineProps<{ reportId: string; thinking?: { judge?: string; text?: string } }>()
const e = useEngine()
const ui = useUi()
const live = computed(() => e.liveOf(props.reportId))
const missing = computed(() => !live.value && e.textMissing(props.reportId))
const why = computed(() => (live.value ? e.rewriteBlock(live.value.key) : missing.value ? e.rewriteBlock(props.reportId) : null))
const judgeThink = computed(() => props.thinking?.judge ?? live.value?.thinking.judge ?? '')
const textThink = computed(() => live.value?.thinking.text ?? props.thinking?.text ?? '')
const canStop = computed(() => live.value?.status === 'writing' && !live.value.slot)
const canRewrite = computed(() => (live.value ? live.value.status === 'failed' || live.value.status === 'cancelled' : missing.value))

function stop(): void {
  if (live.value) e.stopText(live.value.key)
}
function rewrite(): void {
  const r = e.rewriteText(live.value?.key ?? props.reportId)
  if (r) ui.toast(r, 'warn')
}
</script>

<template>
  <div v-if="live || missing || judgeThink || textThink" class="lt" :data-live-text="reportId" :data-live-status="live?.status ?? (missing ? 'missing' : 'done')">
    <div v-if="live || missing" class="row">
      <span v-if="live?.status === 'writing'" class="st writing" data-live-writing>寫作中{{ live.step ? `（${live.step}）` : '' }}……</span>
      <span v-else-if="live?.status === 'done'" class="st" data-live-held>寫好了，判定結束就放進來。</span>
      <span v-else-if="live?.status === 'failed'" class="st bad" data-live-failed>正文沒寫成{{ live.error ? `：${live.error}` : '。' }}</span>
      <span v-else-if="live?.status === 'cancelled'" class="st" data-live-cancelled>已經停掉了；寫到的字不會存進存檔。</span>
      <span v-else class="st" data-live-missing>這一段還沒有正文。</span>
      <button v-if="canStop" type="button" class="btn sm ghost" data-live-stop @click="stop">停止</button>
      <button v-if="canRewrite" type="button" class="btn sm" :disabled="why !== null" :title="why ?? ''" data-live-rewrite @click="rewrite">重寫</button>
      <span v-if="canRewrite && why" class="t-fine">{{ why }}</span>
    </div>
    <details v-if="judgeThink || textThink" class="think" data-live-thinking>
      <summary>思考</summary>
      <template v-if="judgeThink">
        <p class="lbl">判定</p>
        <p class="body" data-live-thinking-judge>{{ judgeThink }}</p>
      </template>
      <template v-if="textThink">
        <p class="lbl">寫正文</p>
        <p class="body" data-live-thinking-text>{{ textThink }}</p>
      </template>
    </details>
  </div>
</template>

<style scoped>
.lt { display: grid; gap: var(--space-2); margin: 0 0 var(--space-3); max-width: 720px; }
.row { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
.st { font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.st.writing { color: var(--a); }
.st.bad { color: var(--hp); }
.think summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.think .lbl { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.think .body { white-space: pre-wrap; margin: var(--space-1) 0 0; font-size: var(--fs-sm); color: var(--ink-3); max-height: 16em; overflow: auto; }
</style>
