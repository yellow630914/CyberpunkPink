<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { liveParagraphs } from '../lib/engineView'
import ThinkSections from './ThinkSections.vue'
import { useReportText } from '../lib/useReportText'

/**
 * 一則紀錄的正文狀態與思考（M7-live-text；AI_TASKS 2.9 節）：寫作中、寫好了等判定結束、沒寫成、被停掉、本來要寫但沒有正文。
 * 狀態、字、原因全是引擎的（store 的 liveOf、textMissing、rewriteBlock）；停止與重寫呼叫引擎的 stopText、rewriteText。
 * 寫完之後（0kz）：即時正文被收掉、字存進報告，showText 的畫面改畫存好的那一份（liveOnly 的畫面外面自己畫，不重複）。
 * 寫作中的字：紀錄由 LogView 換掉摘要顯示（最後一段的游標也在 LogView）；戰鬥、成人場景、事件與任務視窗不用 LogView，
 * 給 showText 就由這個元件自己把寫到的字畫出來（同一份引擎的即時正文、最後一段帶游標），那一塊原本的摘要由外面的畫面讓出來。
 * 思考分「判定」「寫正文」兩段，預設收起來。正文與思考是模型的原文，不篩選。
 */
const props = defineProps<{ reportId: string; thinking?: { judge?: string; text?: string }; showText?: boolean; /** 寫完之後不再畫存好的正文（外面的畫面自己畫存好的那一份：成人戰報的折疊、戰敗開頭、戰鬥回合的小段） */ liveOnly?: boolean }>()
const e = useEngine()
const ui = useUi()
const live = computed(() => e.liveOf(props.reportId))
const missing = computed(() => !live.value && e.textMissing(props.reportId))
const why = computed(() => (live.value ? e.rewriteBlock(live.value.key) : missing.value ? e.rewriteBlock(props.reportId) : null))
const judgeThink = computed(() => props.thinking?.judge ?? live.value?.thinking.judge ?? '')
const textThink = computed(() => live.value?.thinking.text ?? props.thinking?.text ?? '')
// 0kz：寫完之後即時正文被收掉、字存進報告；showText 的畫面照樣畫存好的那一份（liveOnly 的除外），字不會在寫完那一刻消失
const shown = useReportText(() => props.reportId)
const paras = computed(() => {
  if (!props.showText) return []
  if (props.liveOnly) return live.value && live.value.text !== '' ? liveParagraphs(live.value.text) : []
  return shown.paras.value
})
const canStop = computed(() => live.value?.status === 'writing' && !live.value.slot)
const canRewrite = computed(() => (live.value ? live.value.status === 'failed' || live.value.status === 'cancelled' : missing.value))

/** 思考框（寫作中一直長）：使用者沒往上翻就跟著捲到底；展開時也先捲到最新的一行（與判定卡同一套做法） */
const judgeBox = ref<{ $el?: HTMLElement } | null>(null)
const textBox = ref<HTMLElement | null>(null)
const pins = new WeakMap<HTMLElement, boolean>()
const atBottom = (el: HTMLElement): boolean => el.scrollHeight - el.scrollTop - el.clientHeight < 24
function follow(el: HTMLElement | null): void {
  if (el && pins.get(el) !== false) el.scrollTop = el.scrollHeight
}
/** 判定的思考分段時，跟著長的是最後一段（前面幾段是跑完的，從頭看） */
function lastBody(root: HTMLElement | undefined): HTMLElement | null {
  const all = root?.querySelectorAll<HTMLElement>('[data-think-body]')
  return all && all.length ? all[all.length - 1]! : null
}
function onScroll(ev: Event): void {
  const el = ev.target as HTMLElement
  pins.set(el, atBottom(el))
}
watch([judgeThink, textThink], () => { void nextTick(() => { follow(lastBody(judgeBox.value?.$el)); follow(textBox.value) }) })
function onToggle(ev: Event): void {
  if ((ev.target as HTMLDetailsElement).open) void nextTick(() => { follow(lastBody(judgeBox.value?.$el)); follow(textBox.value) })
}

function stop(): void {
  if (live.value) e.stopText(live.value.key)
}
function rewrite(): void {
  const r = e.rewriteText(live.value?.key ?? props.reportId)
  if (r) ui.toast(r, 'warn')
}
</script>

<template>
  <div v-if="live || missing || paras.length || judgeThink || textThink" class="lt" data-judge-free :data-live-text="reportId" :data-live-status="live?.status ?? (missing ? 'missing' : 'done')">
    <div v-if="paras.length" data-no-convert class="live" :class="{ writing: live?.status === 'writing' }" :data-live-kept="live ? undefined : ''" data-live-prose>
      <p v-for="(p, i) in paras" :key="i">{{ p }}</p>
    </div>
    <div v-if="live || missing" class="row">
      <span v-if="live?.status === 'writing'" class="st writing" data-live-writing>寫作中{{ live.step ? `（${live.step}）` : '' }}……</span>
      <span v-else-if="live?.status === 'done'" class="st" data-live-held>寫好了，判定結束就放進來。</span>
      <span v-else-if="live?.status === 'failed'" class="st bad" data-live-failed>正文沒寫成{{ live.error ? `：${live.error}` : '。' }}</span>
      <span v-else-if="live?.status === 'cancelled'" class="st" data-live-cancelled>已經停掉了；寫到的字不會存進存檔。</span>
      <span v-else class="st" data-live-missing>這一段還沒有正文。</span>
      <button v-if="canStop" type="button" class="btn sm ghost" data-live-stop @click="stop">停止</button>
      <button v-if="canRewrite" type="button" class="btn sm" :aria-disabled="why !== null ? 'true' : undefined" :title="why ?? ''" data-live-rewrite @click="why === null && rewrite()">重寫</button>
      <span v-if="canRewrite && why" class="t-fine">{{ why }}</span>
    </div>
    <details v-if="judgeThink || textThink" class="think" data-live-thinking @toggle="onToggle">
      <summary>思考</summary>
      <template v-if="judgeThink">
        <p class="lbl">判定</p>
        <ThinkSections ref="judgeBox" data-live-thinking-judge :text="judgeThink" />
      </template>
      <template v-if="textThink">
        <p class="lbl">寫正文</p>
        <p ref="textBox" class="body" data-live-thinking-text @scroll="onScroll">{{ textThink }}</p>
      </template>
    </details>
  </div>
</template>

<style scoped>
.lt { display: grid; gap: var(--space-2); margin: 0 0 var(--space-3); max-width: 720px; }
.live { line-height: var(--lh-prose); overflow-wrap: anywhere; }
.live p { margin: 0 0 var(--space-3); }
.live.writing p:last-child::after { content: '▍'; margin-left: var(--space-1); color: var(--a); animation: fx-blink 1s steps(1) infinite; }
.row { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
.st { font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.st.writing { color: var(--a); }
.st.bad { color: var(--hp); }
.think summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.think .lbl { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.think .body { white-space: pre-wrap; margin: var(--space-1) 0 0; font-size: var(--fs-sm); color: var(--ink-3); max-height: 16em; overflow: auto; }
</style>
