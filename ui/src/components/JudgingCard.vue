<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { StepStatus } from '@engine/src'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { judgingScrollKey } from '../lib/engineView'

/**
 * 判定卡（M7-live-text；AI_TASKS 2.9 節）：最新一條鏈還在決定結果（判定中）或停在半路時，放在日誌最新的那一頭（下一則紀錄會出現的地方）。
 * 內容全是引擎的 Game.judging：這一次在做什麼、對誰、玩家的原話；骰子、DC、加減值、每一種成功程度大概會怎樣；每一步的白話名字與狀態；正在跑的那一步與它的思考。
 * 停在半路時三顆按鈕：重試、照規則判（能不能按照引擎的 stepActions）、取消（引擎的 cancelJudging）。思考是模型的原文，不篩選。
 * 自動捲動：判定開始、換到下一步、停在半路時把這張卡捲進畫面；思考一直長，思考框跟著捲到底（玩家往上捲了就不搶）。
 */
const e = useEngine()
const ui = useUi()
const view = computed(() => e.judging)
const STATUS: Record<StepStatus, string> = { waiting: '等待', running: '進行中', done: '完成', failed: '出錯', fallback: '改用規則', skipped: '略過' }
const failedActs = computed(() => (view.value?.failed ? e.stepActions(view.value.failed) : null))
const failedStep = computed(() => view.value?.steps.find((s) => s.id === view.value?.failed) ?? null)
const sign = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`)

const card = ref<HTMLElement | null>(null)
const think = ref<HTMLElement | null>(null)
const reduced = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
let pinned = true
watch(() => judgingScrollKey(view.value), async (k, old) => {
  if (!k || k === old) return
  if (!old) pinned = true // 新的一次判定：思考框重新跟著捲到底
  await nextTick()
  card.value?.scrollIntoView?.({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' })
})
const onThinkScroll = (): void => {
  const el = think.value
  if (el) pinned = el.scrollHeight - el.scrollTop - el.clientHeight < 24
}
watch(() => view.value?.thinking ?? '', async () => {
  if (!pinned) return
  await nextTick()
  const el = think.value
  if (el) el.scrollTop = el.scrollHeight
})

async function retry(): Promise<void> {
  const id = view.value?.failed
  if (!id) return
  const r = await e.retryStep(id)
  if (r.status === 'paused') ui.toast('這一步又沒成，可以再試、照規則判或取消。', 'warn')
}
async function rules(): Promise<void> {
  const id = view.value?.failed
  if (id) await e.useRules(id)
}
function cancel(): void {
  if (e.cancelJudging()) ui.toast('這一次不算了。')
}
</script>

<template>
  <article v-if="view" ref="card" class="judging" :class="view.status" data-judging data-judge-free aria-live="polite">
    <header class="hd">
      <span class="badge">{{ view.status === 'running' ? '判定中' : '停在半路' }}</span>
      <b class="title" data-judging-title>{{ view.title }}</b>
      <span v-if="view.target" class="target" data-judging-target>→ {{ view.target }}</span>
    </header>
    <p v-if="view.text" class="said" data-judging-text>「{{ view.text }}」</p>

    <div v-if="view.check" class="check" data-judging-check>
      <div class="d">{{ view.check.total }}</div>
      <div class="info">
        1d20(<b>{{ view.check.natural }}</b>)<template v-for="p in view.check.parts" :key="p.label"> {{ sign(p.value) }} {{ p.label }}</template>
        = {{ view.check.total }} 對 DC {{ view.check.dc }}<template v-if="view.check.dc !== view.check.refDc">（參考 {{ view.check.refDc }}）</template>
        <span class="grade">{{ view.check.degree }}</span>
        <span v-if="view.check.rerolls" class="rr">重擲 ×{{ view.check.rerolls }}</span>
      </div>
    </div>
    <ul v-if="view.check && view.check.outcomes.some((o) => o.lines.length)" class="outs" data-judging-outcomes>
      <li v-for="o in view.check.outcomes" :key="o.degree" :class="{ now: o.name === view.check.degree }">
        <b>{{ o.name }}</b><span v-if="o.lines.length">{{ o.lines.join('；') }}</span><span v-else class="none">（沒有參考）</span>
      </li>
    </ul>

    <ol class="steps" data-judging-steps>
      <li v-for="s in view.steps" :key="s.id" :class="[s.status, { after: s.after }]" :data-judging-step="s.id">
        <span class="nm">{{ s.name }}</span>
        <span class="stt">{{ s.after ? '套用之後寫' : STATUS[s.status] }}</span>
      </li>
    </ol>

    <p v-if="view.current" class="now" data-judging-current><span class="spin" aria-hidden="true" />正在{{ view.current }}……</p>
    <details v-if="view.thinking" class="think" open data-judging-thinking>
      <summary>思考</summary>
      <p ref="think" @scroll="onThinkScroll">{{ view.thinking }}</p>
    </details>

    <div v-if="view.status === 'paused'" class="fail" data-judging-failed>
      <p v-if="failedStep" class="why">「{{ failedStep.name }}」沒有成{{ failedStep.error ? `：${failedStep.error}` : '。' }}</p>
      <div class="acts">
        <button type="button" class="btn sm pri" :aria-disabled="e.busy || failedActs?.retry !== null ? 'true' : undefined" :title="failedActs?.retry ?? ''" data-judging-retry @click="!(e.busy || failedActs?.retry !== null) && retry()">重試</button>
        <button type="button" class="btn sm" :aria-disabled="e.busy || failedActs?.useRules !== null ? 'true' : undefined" :title="failedActs?.useRules ?? ''" data-judging-rules @click="!(e.busy || failedActs?.useRules !== null) && rules()">照規則判</button>
        <button type="button" class="btn sm ghost" data-judging-cancel @click="cancel">取消</button>
      </div>
    </div>
    <div v-else class="acts">
      <button type="button" class="btn sm ghost" data-judging-cancel @click="cancel">取消</button>
    </div>
  </article>
</template>

<style scoped>
.judging { margin: var(--space-3) 0; padding: var(--space-4); border-radius: 12px; background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--a); display: grid; gap: var(--space-3); max-width: 720px; }
.judging.paused { box-shadow: inset 0 0 0 2px var(--hp); }
.hd { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: baseline; }
.badge { padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--a); color: #fff; font-weight: 900; font-size: var(--fs-fine); }
.paused .badge { background: var(--hp); }
.title { font-size: var(--fs-ui); }
.target { color: var(--ink-2); font-weight: 700; }
.said { margin: 0; color: var(--ink-2); white-space: pre-wrap; }
.check { display: flex; align-items: stretch; border-radius: 10px; overflow: hidden; background: var(--bg); max-width: 520px; }
.check .d { background: var(--a); color: #fff; font-weight: 900; font-size: var(--fs-xl); padding: var(--space-3) var(--space-5); display: grid; place-items: center; }
.check .info { padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); }
.grade { display: inline-block; padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--c); color: var(--bg); font-weight: 800; margin-left: var(--space-2); }
.rr { color: var(--a); font-weight: 800; margin-left: var(--space-2); }
.outs { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1); font-size: var(--fs-fine); color: var(--ink-2); }
.outs li { display: flex; gap: var(--space-3); }
.outs li.now b { color: var(--a); }
.outs b { min-width: 4em; }
.outs .none { color: var(--ink-3); }
.steps { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-2); }
.steps li { display: inline-flex; gap: var(--space-2); padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--bg); box-shadow: inset 0 0 0 2px var(--kc, var(--line-2)); font-size: var(--fs-fine); font-weight: 800; }
.steps .stt { color: var(--kc, var(--ink-3)); }
.steps .done { --kc: var(--ok); } .steps .running { --kc: var(--a); } .steps .failed { --kc: var(--hp); } .steps .fallback { --kc: var(--ap); } .steps .skipped { opacity: .55; }
.steps .after { opacity: .55; --kc: var(--line-2); }
.now { margin: 0; font-weight: 800; display: flex; align-items: center; gap: var(--space-2); }
.spin { width: 10px; height: 10px; border-radius: 50%; background: var(--a); animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .2; } }
.think summary { cursor: pointer; font-weight: 800; font-size: var(--fs-sm); color: var(--ink-2); }
.think p { white-space: pre-wrap; font-size: var(--fs-sm); color: var(--ink-3); margin: var(--space-2) 0 0; max-height: 14em; overflow: auto; }
.fail .why { margin: 0 0 var(--space-2); color: var(--hp); font-weight: 700; }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
