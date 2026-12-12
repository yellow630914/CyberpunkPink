<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { fieldWhy, NOT_SUPPORTED, reviewLead } from '../../lib/imageView'

/**
 * 進階：預處理完先停下來等你確認（PROMPTS 10.5、10.6）。把引擎預處理好的請求（正向、負向、尺寸、種子、步數、cfg、取樣器、排程）
 * 攤開給玩家看、改，按「送出」呼叫 images.confirm。這裡不檢查任何文字；服務不支援的欄位灰掉，夾值是引擎的（夾了什麼寫在工作的提醒裡）。
 */
const props = defineProps<{ jobId: string }>()
const eng = useEngine()
const ui = useUi()

const job = computed(() => eng.images.job(props.jobId))
const caps = computed(() => { const r = eng.images.route(job.value?.route ?? 'general'); return r.ok ? r.caps : null })
const f = reactive({ positive: '', negative: '', w: '', h: '', seed: '', steps: '', cfg: '', sampler: '', scheduler: '' })
function fill(): void {
  const req = job.value?.request
  if (!req) return
  const p = req.params
  Object.assign(f, {
    positive: req.positive, negative: req.negative ?? '', w: String(p.w), h: String(p.h), seed: p.seed !== undefined ? String(p.seed) : '',
    steps: p.steps !== undefined ? String(p.steps) : '', cfg: p.cfg !== undefined ? String(p.cfg) : '', sampler: p.sampler ?? '', scheduler: p.scheduler ?? '',
  })
}
fill()
watch(() => job.value?.request, fill)

const num = (s: string): number | undefined => (s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s))
function send(): void {
  const params: Record<string, number | string | undefined> = {}
  for (const k of ['w', 'h', 'seed', 'steps', 'cfg'] as const) { const n = num(f[k]); if (n !== undefined) params[k] = n }
  if (f.sampler.trim()) params.sampler = f.sampler.trim()
  if (f.scheduler.trim()) params.scheduler = f.scheduler.trim()
  const ok = eng.images.confirm(props.jobId, { positive: f.positive, negative: f.negative, params: params as never })
  if (!ok) ui.toast('現在送不出去。', 'warn')
}
const cancel = (): void => { eng.images.cancel(props.jobId) }
const why = (k: Parameters<typeof fieldWhy>[1]): string | null => fieldWhy(caps.value, k)
</script>

<template>
<div v-if="job && job.request" class="rv" data-review>
  <p class="img-note" data-review-lead><b>{{ reviewLead(job.prep) }}</b>下面的字你可以改；送出之前不會花任何算力。</p>
  <label class="img-fld wide"><span>正向（{{ caps?.promptMode === 'sentence' ? '英文句子' : '標籤' }}）</span>
    <textarea v-model="f.positive" class="img-inp" rows="5" data-rv-positive /></label>
  <label class="img-fld wide" :class="{ off: why('negative') }"><span>負向</span>
    <textarea v-model="f.negative" class="img-inp" rows="2" :disabled="!!why('negative')" data-rv-negative /><small v-if="why('negative')" class="why">{{ NOT_SUPPORTED }}</small></label>
  <div class="img-grid">
    <label class="img-fld"><span>寬</span><input v-model="f.w" class="img-inp" inputmode="numeric" data-rv-w></label>
    <label class="img-fld"><span>高</span><input v-model="f.h" class="img-inp" inputmode="numeric" data-rv-h></label>
    <label class="img-fld" :class="{ off: why('seed') }"><span>種子</span><input v-model="f.seed" class="img-inp" inputmode="numeric" :disabled="!!why('seed')" placeholder="沒填就隨機" data-rv-seed><small v-if="why('seed')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('steps') }"><span>步數</span><input v-model="f.steps" class="img-inp" inputmode="numeric" :disabled="!!why('steps')" data-rv-steps><small v-if="why('steps')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('cfg') }"><span>cfg</span><input v-model="f.cfg" class="img-inp" inputmode="decimal" :disabled="!!why('cfg')" data-rv-cfg><small v-if="why('cfg')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('sampler') }"><span>取樣器</span><input v-model="f.sampler" class="img-inp" :disabled="!!why('sampler')" :list="`rv-samplers-${jobId}`" data-rv-sampler><small v-if="why('sampler')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('scheduler') }"><span>排程</span><input v-model="f.scheduler" class="img-inp" :disabled="!!why('scheduler')" :list="`rv-schedulers-${jobId}`" data-rv-scheduler><small v-if="why('scheduler')" class="why">{{ NOT_SUPPORTED }}</small></label>
  </div>
  <datalist :id="`rv-samplers-${jobId}`"><option v-for="s in caps?.samplers ?? []" :key="s" :value="s" /></datalist>
  <datalist :id="`rv-schedulers-${jobId}`"><option v-for="s in caps?.schedulers ?? []" :key="s" :value="s" /></datalist>
  <p v-for="(n, i) in job.notes" :key="i" class="img-note" data-note>{{ n }}</p>
  <div class="img-row"><button type="button" class="btn sm pri" data-rv-send @click="send">送出</button><button type="button" class="btn sm" data-rv-cancel @click="cancel">不畫了</button></div>
</div>
</template>

<style scoped>
.rv { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-1); min-width: 0; }
</style>
