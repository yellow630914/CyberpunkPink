<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { jobText } from '../../lib/imageView'
import { ACTION_TEXT, actionsOf, draggable, isFinished, jobTitle, reportLabel, toDiscard, unfinished, type QueueAction } from '../../lib/imageQueueView'

/**
 * 生圖佇列面板（PROMPTS 10.5、UI 15.4）：每一件工作的狀態、進度、取消、重試、拖曳調順序、暫停與繼續（單張或全部）、確認、清掉已完成的。
 * 狀態、進度、錯誤句、夾值的提醒全是引擎給的；按鈕只呼叫 store 的 images.*，引擎回 false 就說「現在做不到」。
 * 讀檔或開頁時「上次有 N 張沒畫完」→「繼續」「全部丟掉」（全部丟掉：引擎沒有專用的操作，是逐張取消再清掉已完成的）。
 */
const eng = useEngine()
const ui = useUi()
const jobs = computed(() => eng.images.jobs())
const active = computed(() => unfinished(jobs.value))
const restored = computed(() => eng.images.restored())
/** 立繪預處理用掉的 token（沒有紀錄可記，記到「其他」；這一次開啟之後的合計） */
const other = computed(() => { void eng.images.tick(); return eng.images.otherUsage() })
const nameOf = (kind: string, id: string): string | undefined => (kind === 'player' || kind === 'npc' ? (eng.state.actors as Record<string, { name?: string }>)[id]?.name : undefined)
/** 紀錄的樣子（時間、地點、摘要的開頭）：查報告；已經沒有了（讀檔之後被收回）是 undefined，標題寫「一則紀錄」，不露內部的 id */
const reportOf = (id: string): string | undefined => {
  const r = eng.state.reports.find((x) => x.id === id)
  return r ? reportLabel(eng.logEntry(r)) : undefined
}
const title = (j: (typeof jobs.value)[number]): string => jobTitle(j, nameOf, reportOf)

function say(ok: boolean, text: string): void { ui.toast(ok ? text : '現在做不到。', ok ? 'info' : 'warn') }
function act(id: string, a: QueueAction): void {
  if (a === 'cancel') say(eng.images.cancel(id), '取消了。')
  else if (a === 'pause') say(eng.images.pause(id), '暫停了。')
  else if (a === 'resume') say(eng.images.resume(id), '繼續了。')
  else if (a === 'retry') say(eng.images.retry(id), jobs.value.find((j) => j.id === id)?.kind === 'scenes' ? '重新排進佇列了（會重新整理分鏡）。' : '重新排進佇列了（預處理的結果留著）。')
  else if (a === 'retryFresh') say(eng.images.retry(id, { fresh: true }), '重新排進佇列了（重新預處理）。')
  else openReview(id)
}
function resumeAll(): void { const n = eng.images.resumeAll(); eng.images.dismissRestored(); ui.toast(n ? `繼續了 ${n} 張。` : '沒有暫停的。') }
function pauseAll(): void { const n = eng.images.pauseAll(); ui.toast(n ? `暫停了 ${n} 張。` : '沒有可以暫停的。') }
function clearDone(): void { const n = eng.images.clearFinished(); ui.toast(n ? `清掉了 ${n} 筆已結束的。` : '沒有已結束的。') }
function discardAll(): void {
  const ids = toDiscard(jobs.value)
  for (const id of ids) eng.images.cancel(id)
  eng.images.clearFinished()
  eng.images.dismissRestored()
  ui.toast(`丟掉了 ${ids.length} 張。`)
}

// ---- 拖曳調順序（滑鼠）與上下鈕（觸控與鍵盤）：位置是整個佇列裡的位置，引擎決定動不動得了 ----
const dragId = ref<string | null>(null)
const overId = ref<string | null>(null)
function drop(targetId: string): void {
  const from = dragId.value
  dragId.value = overId.value = null
  if (!from || from === targetId) return
  const idx = jobs.value.findIndex((j) => j.id === targetId)
  if (idx >= 0 && !eng.images.move(from, idx)) ui.toast('這一張現在不能調順序。', 'warn')
}
function nudge(id: string, d: -1 | 1): void {
  const i = jobs.value.findIndex((j) => j.id === id)
  const to = i + d
  if (to < 0 || to >= jobs.value.length) return
  if (!eng.images.move(id, to)) ui.toast('這一張現在不能調順序。', 'warn')
}

// ---- 確認（進階：預處理完先停下來）：看過、改過正向與負向再送出 ----
const review = reactive<{ id: string | null; positive: string; negative: string }>({ id: null, positive: '', negative: '' })
function openReview(id: string): void {
  const req = eng.images.job(id)?.request
  if (!req) { ui.toast('這一張還沒有預處理的結果。', 'warn'); return }
  review.id = id
  review.positive = req.positive
  review.negative = req.negative ?? ''
}
function confirm(): void {
  if (!review.id) return
  say(eng.images.confirm(review.id, { positive: review.positive, negative: review.negative }), '送出了。')
  review.id = null
}
const pct = (p: number | null): string => (p === null ? '' : `${Math.round(p * 100)}%`)
</script>

<template>
<section class="iq" data-image-queue>
  <div v-if="restored > 0" class="iq-restored" role="status" data-restored>
    <b>上次有 {{ restored }} 張沒畫完</b>
    <span class="k">它們都先暫停了，不會自己接著畫。</span>
    <span class="grow" />
    <button type="button" class="btn sm pri" data-restore-resume @click="resumeAll">繼續</button>
    <button type="button" class="btn sm" data-restore-discard @click="discardAll">全部丟掉</button>
  </div>

  <div class="iq-head">
    <b data-iq-count>{{ active }} 張進行中</b>
    <span class="grow" />
    <button type="button" class="btn sm" data-pause-all @click="pauseAll">全部暫停</button>
    <button type="button" class="btn sm" data-resume-all @click="resumeAll">全部繼續</button>
    <button type="button" class="btn sm" data-clear @click="clearDone">清掉已結束的</button>
  </div>

  <p v-if="other.count > 0" class="k" data-iq-other>其他的用量（立繪的預處理，不在任何一則紀錄裡）：{{ other.count }} 次，輸入 {{ other.input }}、輸出 {{ other.output }}。紀錄插圖的分鏡用量記在那一則紀錄上。</p>
  <p v-if="jobs.length === 0" class="empty-note" data-iq-empty>佇列是空的。在立繪或紀錄上按「生成」會排進這裡。</p>
  <ol class="iq-list">
    <li v-for="(j, i) in jobs" :key="j.id" class="iq-row" :class="[`st-${j.status}`, { fin: isFinished(j.status), over: overId === j.id && dragId !== j.id }]" :data-job="j.id" :data-status="j.status"
      :draggable="draggable(j.status)" @dragstart="dragId = j.id" @dragend="dragId = overId = null" @dragover.prevent="overId = j.id" @drop.prevent="drop(j.id)">
      <span class="iq-grip" :class="{ off: !draggable(j.status) }" aria-hidden="true" title="拖曳調順序">⋮⋮</span>
      <div class="iq-main">
        <div class="iq-title"><b>{{ title(j) }}</b><span class="pill" :class="{ hot: j.status === 'render' || j.status === 'review', warn: j.status === 'failed' }" data-status-text>{{ jobText(j) }}</span><span v-if="j.adult" class="tag" data-adult>成人路由</span><small v-if="j.tries" class="k">已重試 {{ j.tries }} 次</small></div>
        <div v-if="j.progress !== null && j.status === 'render'" class="iq-bar" role="progressbar" :aria-valuenow="Math.round(j.progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: pct(j.progress) }" /></div>
        <p v-if="j.error" class="iq-err" data-error>{{ j.error }}</p>
        <p v-for="(n, k) in j.notes" :key="k" class="iq-note" data-note>{{ n }}</p>
        <div v-if="review.id === j.id" class="iq-review" data-review>
          <label class="fld"><span>正向</span><textarea v-model="review.positive" class="inp" rows="4" data-review-positive /></label>
          <label class="fld"><span>負向</span><textarea v-model="review.negative" class="inp" rows="2" data-review-negative /></label>
          <div class="iq-acts"><button type="button" class="btn sm pri" data-confirm @click="confirm">送出</button><button type="button" class="btn sm" @click="review.id = null">先不改</button></div>
        </div>
      </div>
      <div class="iq-acts">
        <button v-if="draggable(j.status)" type="button" class="btn sm ico" :aria-label="`${title(j)}往前`" :class="{ 'is-unavailable': i === 0 }" data-up @click="nudge(j.id, -1)">▲</button>
        <button v-if="draggable(j.status)" type="button" class="btn sm ico" :aria-label="`${title(j)}往後`" :class="{ 'is-unavailable': i === jobs.length - 1 }" data-down @click="nudge(j.id, 1)">▼</button>
        <button v-for="a in actionsOf(j.status, j.kind)" :key="a" type="button" class="btn sm" :class="{ pri: a === 'confirm' || a === 'resume' }" :data-act="a" @click="act(j.id, a)">{{ ACTION_TEXT[a] }}</button>
        <button v-if="isFinished(j.status) && (j.error || j.notes.length)" type="button" class="btn sm ghost" data-ack @click="say(eng.images.clearJob(j.id), '收掉了。')">知道了</button>
      </div>
    </li>
  </ol>
</section>
</template>

<style scoped>
.iq { display: grid; gap: var(--space-3); min-width: 0; }
.iq .grow { flex: 1; min-width: 0; }
.iq .k { font-size: var(--fs-fine); color: var(--ink-3); }
.iq-restored { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); }
.iq-head { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.iq-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.iq-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-3); align-items: start; padding: var(--space-3); background: var(--bg-2); }
.iq-row.fin { opacity: .7; }
.iq-row.over { box-shadow: inset 0 3px 0 var(--a); }
.iq-row[draggable="true"] { cursor: grab; }
.iq-grip { color: var(--ink-3); font: 800 var(--fs-body) var(--mono); letter-spacing: -2px; user-select: none; padding-top: var(--space-1); }
.iq-grip.off { visibility: hidden; }
.iq-main { min-width: 0; display: grid; gap: var(--space-2); }
.iq-title { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; min-width: 0; }
.iq-title b { overflow-wrap: anywhere; }
.iq-bar { height: 6px; background: var(--bg-term); position: relative; }
.iq-bar i { position: absolute; inset: 0 auto 0 0; background: var(--a); }
.iq-err { margin: 0; font-size: var(--fs-sm); color: var(--danger); overflow-wrap: anywhere; }
.iq-note { margin: 0; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.iq-acts { display: flex; gap: var(--space-2); flex-wrap: wrap; justify-content: flex-end; align-items: center; }
.iq-review { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-1); }
.iq-review .inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 500 var(--fs-sm)/1.5 var(--mono); resize: vertical; }
.iq-review .fld { display: grid; gap: var(--space-1); font-size: var(--fs-sm); font-weight: 800; color: var(--ink-2); }
.ico { min-width: 32px; }
@media (max-width: 720px) {
  .iq-row { grid-template-columns: minmax(0, 1fr); }
  .iq-grip { display: none; }
  .iq-acts { justify-content: flex-start; }
}
</style>
