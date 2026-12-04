<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useImageMode } from '../../lib/useImageMode'
import { failedOf, runningOf, stepVersion, versionLabel } from '../../lib/imageView'
import ImageReview from './ImageReview.vue'
import ImageStudio from './ImageStudio.vue'

/**
 * 一張圖的版本（立繪、紀錄的插圖共用；PROMPTS 10.6、UI 15.4）：目前那一版、左右切換版本、設成目前、刪這一版、重畫（新種子）、微調的預設；
 * 進階模式多：生成前先等確認（工作停在「等你確認」就在這裡改）、生成後帶著提示詞與參數改再送（ImageStudio）。
 * 圖、版本、狀態、錯誤句、夾值的提醒全是引擎與存放給的；這裡只編排。「設成目前」記在每一版的 meta（瀏覽器），不在存檔裡。
 */
const props = defineProps<{ imgKey: string; ratio?: string; compact?: boolean }>()
const eng = useEngine()
const ui = useUi()
const { advanced } = useImageMode()

const view = computed(() => eng.images.view(props.imgKey))
const jobs = computed(() => eng.images.jobsFor({ key: props.imgKey }))
const running = computed(() => runningOf(jobs.value))
const failed = computed(() => failedOf(jobs.value))
const shown = ref<string | null>(null)
const meta = computed(() => view.value.versions.find((m) => m.version === shown.value) ?? view.value.current ?? view.value.versions[view.value.versions.length - 1] ?? null)
const url = computed(() => (meta.value ? eng.images.urlOf(props.imgKey, meta.value.version) : null))
const idx = computed(() => (meta.value ? view.value.versions.findIndex((m) => m.version === meta.value!.version) : -1))
const label = computed(() => (meta.value ? versionLabel(view.value.versions, meta.value.version) : ''))

// 目前那一版變了（新畫完、設成目前）就跟著看它；玩家自己切到別版時不亂跳
watch(() => view.value.current?.version, (v) => { shown.value = v ?? null })
watch(() => meta.value?.version, (v) => { if (v) void eng.images.ensureUrl(props.imgKey, v) }, { immediate: true })
onMounted(() => { void eng.images.load(props.imgKey) })
watch(() => props.imgKey, () => { shown.value = null; void eng.images.load(props.imgKey) })

function step(d: -1 | 1): void { shown.value = stepVersion(view.value.versions, meta.value?.version, d) }
async function makeCurrent(): Promise<void> { if (meta.value && !(await eng.images.setCurrent(props.imgKey, meta.value.version))) ui.toast('找不到這一版。', 'warn') }
async function drop(): Promise<void> {
  if (!meta.value) return
  const v = meta.value.version
  if (!(await eng.images.removeVersion(props.imgKey, v))) ui.toast('找不到這一版。', 'warn')
  if (shown.value === v) shown.value = null
}
async function redraw(): Promise<void> {
  if (!meta.value) return
  const id = await eng.images.redraw(props.imgKey, meta.value.version, { current: true })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else ui.toast('重畫排進佇列了（新種子）。')
}

// 微調：服務要支援圖生圖才顯示（不支援就不顯示，PROMPTS 10.6）
const route = computed(() => eng.images.route(meta.value?.adult ? 'adult' : 'general'))
const canTweak = computed(() => route.value.ok && route.value.caps.img2img)
const tweakOpen = ref(false)
const preset = ref('')
const text = ref('')
const strength = ref('')
const presets = computed(() => eng.images.tweaks())
const usePreset = computed(() => presets.value.find((p) => p.id === preset.value) ?? presets.value[0] ?? null)
watch(presets, (p) => { if (!preset.value && p[0]) preset.value = p[0].id }, { immediate: true })
function tweak(): void {
  if (!meta.value || !usePreset.value) return
  const custom = usePreset.value.id === 'custom' || usePreset.value.text === ''
  const id = eng.images.tweak(props.imgKey, meta.value.version, {
    preset: usePreset.value.id, ...(custom ? { text: text.value } : {}), ...(strength.value.trim() !== '' && Number.isFinite(Number(strength.value)) ? { strength: Number(strength.value) } : {}),
    current: false, ...(advanced.value ? { review: true } : {}),
  })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else { ui.toast('微調排進佇列了。'); tweakOpen.value = false }
}
const studioOpen = ref(false)
const retry = (id: string): void => { if (!eng.images.retry(id)) ui.toast('現在做不到。', 'warn') }
const pct = (p: number | null): string => (p === null ? '' : `${Math.round(p * 100)}%`)
</script>

<template>
<div class="iv" :data-image-key="imgKey" :data-versions="view.versions.length">
  <figure class="iv-frame" :style="ratio ? { aspectRatio: ratio } : undefined">
    <img v-if="url" :src="url" :alt="label || '生成的圖'" data-image>
    <div v-else-if="meta" class="iv-none" data-no-preview>圖（無法預覽）<small>{{ meta.w }}×{{ meta.h }}</small></div>
    <div v-else class="iv-empty"><slot name="empty" /></div>
    <template v-if="view.versions.length > 1">
      <button type="button" class="iv-nav l" aria-label="上一版" :class="{ off: idx <= 0 }" data-prev @click="step(-1)">‹</button>
      <button type="button" class="iv-nav r" aria-label="下一版" :class="{ off: idx >= view.versions.length - 1 }" data-next @click="step(1)">›</button>
    </template>
  </figure>

  <template v-if="meta">
    <div class="img-row iv-bar">
      <span class="iv-label" data-version-label>{{ label }}</span>
      <span class="grow" />
      <button v-if="!meta.current" type="button" class="btn sm" data-make-current @click="makeCurrent">設成目前</button>
      <button type="button" class="btn sm" data-redraw @click="redraw">重畫</button>
      <button v-if="canTweak" type="button" class="btn sm" :aria-expanded="tweakOpen" data-tweak-toggle @click="tweakOpen = !tweakOpen">微調</button>
      <button v-if="advanced" type="button" class="btn sm" :aria-expanded="studioOpen" data-studio-toggle @click="studioOpen = !studioOpen">進階</button>
      <button type="button" class="btn sm ghost" data-drop @click="drop">刪這一版</button>
    </div>
    <div v-if="tweakOpen && canTweak" class="iv-tweak" data-tweak>
      <label class="img-fld"><span>微調</span>
        <select v-model="preset" class="img-inp" data-tweak-preset><option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
      <label v-if="usePreset && (usePreset.id === 'custom' || usePreset.text === '')" class="img-fld grow"><span>自己寫一句</span><input v-model="text" class="img-inp" data-tweak-text></label>
      <label v-if="advanced" class="img-fld"><span>強度（0～1）</span><input v-model="strength" class="img-inp" inputmode="decimal" :placeholder="usePreset ? String(usePreset.strength) : ''" data-tweak-strength></label>
      <button type="button" class="btn sm pri" data-tweak-go @click="tweak">套用</button>
    </div>
    <ImageStudio v-if="advanced && studioOpen" :img-key="imgKey" :meta="meta" @close="studioOpen = false" />
  </template>

  <div v-for="j in running" :key="j.id" class="iv-job" :data-job-status="j.status" data-job>
    <div class="img-row"><b data-job-text>{{ j.text }}</b><span v-if="j.tries" class="img-note">已重試 {{ j.tries }} 次</span><span class="grow" />
      <button v-if="j.status !== 'review'" type="button" class="btn sm ghost" data-job-cancel @click="eng.images.cancel(j.id)">取消</button></div>
    <div v-if="j.progress !== null && j.status === 'render'" class="iv-bar-p" role="progressbar" :aria-valuenow="Math.round(j.progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: pct(j.progress) }" /></div>
    <p v-for="(n, i) in j.notes" :key="i" class="img-note" data-note>{{ n }}</p>
    <ImageReview v-if="j.status === 'review'" :job-id="j.id" />
  </div>
  <div v-if="failed" class="iv-job" data-job-failed>
    <p class="img-err" data-error>{{ failed.error ?? failed.text }}</p>
    <p v-for="(n, i) in failed.notes" :key="i" class="img-note">{{ n }}</p>
    <div class="img-row"><button type="button" class="btn sm" data-job-retry @click="retry(failed.id)">重試</button></div>
  </div>
</div>
</template>

<style scoped>
.iv { display: grid; gap: var(--space-3); min-width: 0; }
.iv-frame { position: relative; margin: 0; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); overflow: hidden; display: grid; place-items: center; min-width: 0; }
.iv-frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.iv-none { color: var(--ink-3); font-size: var(--fs-sm); display: grid; gap: var(--space-2); text-align: center; padding: var(--space-4); }
.iv-empty { width: 100%; height: 100%; display: grid; place-items: center; min-width: 0; }
.iv-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 56px; border: 0; cursor: pointer; background: var(--bg-1); color: var(--ink); font: 900 var(--fs-xl) var(--font); opacity: .85; }
.iv-nav:hover { opacity: 1; background: var(--bg-2); }
.iv-nav.l { left: 0; } .iv-nav.r { right: 0; }
.iv-nav.off { opacity: .3; cursor: default; }
.iv-bar { justify-content: flex-start; }
.iv-label { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.iv-tweak { display: flex; gap: var(--space-3); align-items: end; flex-wrap: wrap; padding: var(--space-3); background: var(--bg-2); }
.iv-tweak .img-fld { min-width: 8em; }
.iv-tweak .grow { flex: 1; }
.iv-job { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.iv-bar-p { height: 6px; background: var(--bg-term); position: relative; }
.iv-bar-p i { position: absolute; inset: 0 auto 0 0; background: var(--a); }
</style>
