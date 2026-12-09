<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { WAIT_SLOW_SECONDS, needsWaitBar } from '../lib/aiWait'

/**
 * 等 AI 的條（0bk）：判定卡（JudgingCard）只在主畫面的日誌裡；別的全頁與疊在上面的對話框看不到日誌，玩家不知道在等什麼、等多久、怎麼出去。
 * 這一條浮在上面：這一次在做什麼、現在是哪一步、已等幾秒（久了加一句提示）；出口一直都在：「回主畫面」（關掉所有視窗、回主畫面，AI 在背景跑完，日誌補上）、
 * 「取消」（引擎的 cancelJudging，這一次不算）；停在半路時多「重試」「照規則判」（引擎的 stepActions）。內容全是引擎的判定卡，不自己判斷。
 */
const e = useEngine()
const ui = useUi()
const route = useRoute()
const router = useRouter()
const view = computed(() => e.judging)
/** 成人場景有自己的等待條（SceneWaitBar）：這裡不重複 */
const show = computed(() => route.path !== '/scene' && needsWaitBar({
  hasJudging: !!view.value, status: view.value?.status ?? null, onMain: route.path === '/', dialogs: ui.stack.length,
  modal: e.event.view() !== null || e.quest.window() !== null || e.quest.intro() !== null,
}))
/** 成人場景與戰鬥進行中，引擎會把畫面拉回去：那裡只有「取消」，不放一顆按了也回不去的「回主畫面」 */
const canHome = computed(() => !(e.scene.active() || e.inBattle || e.pendingDefeat))
const failedActs = computed(() => (view.value?.failed ? e.stepActions(view.value.failed) : null))
const failedStep = computed(() => view.value?.steps.find((s) => s.id === view.value?.failed) ?? null)

const waited = ref(0)
let since = 0
let timer: ReturnType<typeof setInterval> | null = null
watch(() => (view.value?.status === 'running' ? `${view.value.run}:${view.value.current ?? ''}` : ''), (k) => {
  if (timer) { clearInterval(timer); timer = null }
  waited.value = 0
  if (!k) return
  since = Date.now()
  timer = setInterval(() => { waited.value = Math.floor((Date.now() - since) / 1000) }, 1000)
}, { immediate: true })
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

function home(): void {
  ui.closeAll()
  if (route.path !== '/') void router.push('/')
}
function cancel(): void { if (e.cancelJudging()) ui.toast('這一次不算了。') }
async function retry(): Promise<void> {
  const id = view.value?.failed
  if (id && (await e.retryStep(id)).status === 'paused') ui.toast('這一步又沒成，可以再試、照規則判或取消。', 'warn')
}
async function rules(): Promise<void> {
  const id = view.value?.failed
  if (id) await e.useRules(id)
}
</script>

<template>
  <aside v-if="show && view" class="waitbar" :class="view.status" role="status" aria-live="polite" data-ai-wait data-judge-free>
    <div class="line">
      <span class="badge">{{ view.status === 'running' ? '等 AI' : '停在半路' }}</span>
      <b class="ttl" data-wait-title>{{ view.title }}</b>
      <span v-if="view.target" class="t-fine">→ {{ view.target }}</span>
    </div>
    <p v-if="view.status === 'running' && view.current" class="now" data-wait-current><span class="spin" aria-hidden="true" />正在{{ view.current }}……<span v-if="waited >= 3" class="t-fine" data-wait-waited>已等 {{ waited }} 秒</span></p>
    <p v-if="view.status === 'running' && waited >= WAIT_SLOW_SECONDS" class="t-fine" data-wait-slow>等比較久了：可能是 AI 還在想，也可能連線卡住。可以取消這一次、再做一次。</p>
    <p v-if="view.status === 'paused' && failedStep" class="why" data-wait-failed>「{{ failedStep.name }}」沒有成{{ failedStep.error ? `：${failedStep.error}` : '。' }}</p>
    <div class="acts">
      <template v-if="view.status === 'paused'">
        <button type="button" class="btn sm pri" :aria-disabled="e.busy || failedActs?.retry !== null ? 'true' : undefined" :title="failedActs?.retry ?? ''" data-wait-retry data-judge-free @click="!(e.busy || failedActs?.retry !== null) && retry()">重試</button>
        <button type="button" class="btn sm" :aria-disabled="e.busy || failedActs?.useRules !== null ? 'true' : undefined" :title="failedActs?.useRules ?? ''" data-wait-rules data-judge-free @click="!(e.busy || failedActs?.useRules !== null) && rules()">照規則判</button>
      </template>
      <button v-if="canHome" type="button" class="btn sm" :class="{ pri: view.status === 'running' }" data-wait-home data-judge-free @click="home">回主畫面</button>
      <button type="button" class="btn sm ghost" data-wait-cancel data-judge-free @click="cancel">取消</button>
    </div>
  </aside>
</template>

<style scoped>
.waitbar { position: fixed; top: var(--space-5); left: 50%; transform: translateX(-50%); z-index: calc(var(--z-dialog) + 6); width: min(92vw, 560px); display: grid; gap: var(--space-2); padding: var(--space-4) var(--space-5); border-radius: 12px; background: var(--bg-2); color: var(--ink); box-shadow: inset 0 0 0 2px var(--a), 0 6px 18px color-mix(in srgb, var(--scrim) 60%, transparent); animation: wait-in .18s .25s backwards; }
.waitbar.paused { box-shadow: inset 0 0 0 2px var(--hp), 0 6px 18px color-mix(in srgb, var(--scrim) 60%, transparent); }
.line { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: baseline; }
.badge { padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--a); color: var(--on-a); font-weight: 900; font-size: var(--fs-fine); }
.paused .badge { background: var(--hp); }
.ttl { font-size: var(--fs-ui); }
.now { margin: 0; font-weight: 800; display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; font-size: var(--fs-sm); }
.spin { width: 10px; height: 10px; border-radius: 50%; background: var(--a); animation: pulse 1s ease-in-out infinite; }
.why { margin: 0; color: var(--hp); font-weight: 700; font-size: var(--fs-sm); }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
p { margin: 0; }
@keyframes pulse { 50% { opacity: .2; } }
@keyframes wait-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } .waitbar { animation-duration: .01ms; } }
</style>
