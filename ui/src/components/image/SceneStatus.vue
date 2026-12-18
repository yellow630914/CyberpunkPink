<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { SETTINGS_ERROR_KINDS, failLead, isStaleNoService, isStaleNoSource, jobText } from '../../lib/imageView'
import ImageReview from './ImageReview.vue'

/**
 * 一則紀錄的插圖工作狀態，寫在那則日誌的最後（H11，照 ElondiaRPG 的 SceneStatus）：整理分鏡中、排隊中（前面還有 N 張）、生成插圖中（k／N）、
 * 等你確認、失敗的原因與「重試」「去設定」、手動分段時 AI 漏掉的位置。畫好一張就在正文裡出現一張；已經有圖的單張重畫、微調的狀態寫在那張圖底下。
 * 數字、原因、分類全是引擎給的（工作的檢視）；這裡只編排。
 */
const props = defineProps<{ reportId: string }>()
const eng = useEngine()
const ui = useUi()

/** 預處理與分鏡的文字模型來源現在接得上嗎（引擎的答案；設定改好之後舊的失敗列就不再顯示） */
const textOk = (task: 'image_prompt' | 'storyboard', adult: boolean): boolean => eng.images.textSources(adult).find((x) => x.task === task)?.ok === true
const all = computed(() => eng.images.jobsOf(props.reportId))
const live = computed(() => all.value.filter((j) => !['done', 'failed', 'canceled'].includes(j.status)))
// 失敗的：整則的分鏡失敗，或展開之後沒畫出來的那一張；已經重試成功（同一張後面有新的工作）的不再顯示
// 沒設服務的舊失敗：路由現在接得上了就不再顯示（isStaleNoService）
const failed = computed(() => (live.value.length === 0 ? all.value.filter((j) => j.status === 'failed') : all.value.filter((j) => j.status === 'failed' && j.kind === 'scene'))
  .filter((j) => !isStaleNoService(j, (adult) => eng.images.route(adult ? 'adult' : 'general', 'scene').ok) && !isStaleNoSource(j, textOk)))
// 做完的整則工作留下來的提示（例如手動分段 AI 漏掉的位置）
const doneNotes = computed(() => all.value.filter((j) => j.kind === 'scenes' && j.status === 'done' && j.notes.length > 0))
/** 「知道了」：把這一張已結束的工作的提示收掉（引擎清掉那一筆；沒清成就說一聲） */
const ack = (id: string): void => { if (!eng.images.clearJob(id)) ui.toast('現在做不到。', 'warn') }
const retry = (id: string): void => { if (!eng.images.retry(id)) ui.toast('現在做不到。', 'warn') }
const pct = (p: number | null): string => (p === null ? '' : `${Math.round(p * 100)}%`)
</script>

<template>
<div v-if="all.length" class="ss" :data-scene-status="reportId">
  <div v-for="j in live" :key="j.id" class="ss-row" :data-job-status="j.status" data-scenes-live>
    <div class="img-row">
      <span class="pill hot" data-scenes-status>{{ jobText(j) }}</span>
      <small v-if="j.tries" class="img-note">已重試 {{ j.tries }} 次</small>
      <span class="grow" />
      <button v-if="j.status !== 'review'" type="button" class="btn sm ghost" data-scenes-cancel @click="eng.images.cancel(j.id)">取消</button>
    </div>
    <div v-if="j.progress !== null && j.status === 'render'" class="ss-bar" role="progressbar" :aria-valuenow="Math.round(j.progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: pct(j.progress) }" /></div>
    <p v-for="(n, i) in j.notes" :key="i" class="img-note" data-note>{{ n }}</p>
    <ImageReview v-if="j.status === 'review'" :job-id="j.id" />
  </div>
  <div v-for="j in failed" :key="j.id" class="ss-row" data-scenes-failed>
    <p class="img-err" data-error>{{ failLead(j) }}{{ j.error ?? j.text }}</p>
    <p v-for="(n, i) in j.notes" :key="i" class="img-note">{{ n }}</p>
    <div class="img-row">
      <button type="button" class="btn sm" data-scenes-retry @click="retry(j.id)">重試</button>
      <button type="button" class="btn sm ghost" data-scenes-ack @click="ack(j.id)">知道了</button>
      <button v-if="j.errorKind && SETTINGS_ERROR_KINDS.has(j.errorKind)" type="button" class="btn sm ghost" data-open-settings @click="ui.open('settings', { tab: 'img' })">去設定</button>
    </div>
  </div>
  <div v-for="j in doneNotes" :key="`d${j.id}`" class="ss-row" data-scenes-done>
    <p v-for="(n, i) in j.notes" :key="i" class="img-note" data-scenes-note>{{ n }}</p>
    <div class="img-row"><button type="button" class="btn sm ghost" data-scenes-ack @click="ack(j.id)">知道了</button></div>
  </div>
</div>
</template>

<style scoped>
.ss { display: grid; gap: var(--space-2); min-width: 0; }
.ss-row { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.ss-bar { height: 6px; background: var(--bg-term); position: relative; }
.ss-bar i { position: absolute; inset: 0 auto 0 0; background: var(--a); }
</style>
