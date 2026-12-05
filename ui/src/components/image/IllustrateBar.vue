<script setup lang="ts">
import { computed, ref } from 'vue'
import { MANUAL_SCENES_MAX } from '@engine/src'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useImageMode } from '../../lib/useImageMode'
import ReasonButton from '../ReasonButton.vue'

/**
 * 每一則紀錄的「插圖」按鈕（PROMPTS 10.3、10.6、UI 15.4）：張數、第一人稱鏡頭；進階多「預處理完先等我確認」。
 * 分鏡（挑哪幾段、評級、人物）、張數上限與不超過段數、走哪條路都是引擎的；這裡只呼叫 images.illustrate，失敗的原因照引擎的句子顯示。
 */
const props = defineProps<{ reportId: string; paragraphs: number }>()
const eng = useEngine()
const ui = useUi()
const { advanced } = useImageMode()

const open = ref(false)
const count = ref(1)
const first = ref(false)
const review = ref(false)
const jobs = computed(() => eng.images.jobsFor({ report: props.reportId }).filter((j) => j.kind === 'scenes'))
const live = computed(() => jobs.value.filter((j) => j.status !== 'done' && j.status !== 'failed' && j.status !== 'canceled'))
const failed = computed(() => (live.value.length === 0 ? jobs.value.filter((j) => j.status === 'failed').slice(-1)[0] ?? null : null))
const made = computed(() => eng.images.scenesOf(props.reportId).length)
const route = computed(() => eng.images.route('general'))
const why = computed(() => (route.value.ok ? null : route.value.reason))
const set = computed(() => eng.imageSettings)
const SCENES: Record<string, string> = { off: '關', adult: '只有成人場景', all: '全部' }
const autoText = computed(() => `自動插圖：${SCENES[set.value.auto.scenes] ?? '關'}${set.value.auto.scenes === 'off' ? '' : `，一次 ${set.value.auto.count === 'length' ? '照正文長度' : `${set.value.auto.count} 張`}`}`)

function go(): void {
  const id = eng.images.illustrate(props.reportId, { count: Number.isFinite(count.value) ? count.value : 1, ...(first.value ? { pov: 'first' as const } : {}), ...(advanced.value && review.value ? { review: true } : {}) })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else { ui.toast(review.value && advanced.value ? '分鏡完會先停下來等你確認。' : '排進佇列了。'); open.value = false }
}
const retry = (id: string): void => { if (!eng.images.retry(id)) ui.toast('現在做不到。', 'warn') }
</script>

<template>
<div class="ib" :data-illustrate="reportId">
  <div class="img-row">
    <button type="button" class="btn sm ghost" :aria-expanded="open" data-illustrate-toggle @click="open = !open">插圖<template v-if="made"> · {{ made }}</template></button>
    <template v-for="j in live" :key="j.id">
      <span class="pill hot" data-scenes-status>{{ j.text }}</span>
      <button type="button" class="btn sm ghost" data-scenes-cancel @click="eng.images.cancel(j.id)">取消</button>
    </template>
  </div>
  <div v-if="failed" class="img-row" data-scenes-failed>
    <p class="img-err" data-error>{{ failed.error ?? failed.text }}</p>
    <button type="button" class="btn sm" data-scenes-retry @click="retry(failed.id)">重試</button>
  </div>
  <div v-if="open" class="ib-panel" data-illustrate-panel>
    <div class="img-row">
      <label class="img-fld"><span>張數（最多 {{ MANUAL_SCENES_MAX }}）</span>
        <input v-model.number="count" class="img-inp ib-num" type="number" min="1" :max="Math.min(MANUAL_SCENES_MAX, Math.max(1, paragraphs))" step="1" data-count></label>
      <label class="ib-chk"><input v-model="first" type="checkbox" data-pov>第一人稱鏡頭（主角不入鏡）</label>
      <label v-if="advanced" class="ib-chk"><input v-model="review" type="checkbox" data-review>預處理完先等我確認</label>
    </div>
    <div class="img-row">
      <ReasonButton free sm pri :reason="why" data-illustrate-go @go="go">畫</ReasonButton>
      <span class="img-note" data-auto-note>{{ autoText }}</span>
      <button type="button" class="pf-link" data-open-settings @click="ui.open('settings', { tab: 'img' })">到設定改</button>
    </div>
    <p v-if="why" class="img-note" data-why>{{ why }}</p>
    <p class="img-note">按下去才會花錢或算力。圖會插在分鏡挑的段落之後。</p>
  </div>
</div>
</template>

<style scoped>
.ib { display: grid; gap: var(--space-2); margin-top: var(--space-3); min-width: 0; }
.ib-panel { display: grid; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); max-width: 560px; }
.ib-num { width: 5em; }
.ib-chk { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
.pf-link { background: none; border: 0; padding: 0; color: var(--a-hi); font: 800 var(--fs-fine) var(--font); cursor: pointer; text-decoration: underline; }
</style>
