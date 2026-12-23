<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { parseImageKey } from '@engine/src'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { SETTINGS_ERROR_KINDS, failedOf, figureCaption, isCustomTweak, isStaleNoService, isStaleNoSource, jobText, runningOf, stepVersion, tweakChoices, versionLabel, versionNumber, uploadFailText } from '../../lib/imageView'
import { imageFileName, saveFile } from '../../lib/fileDownload'
import ImageReview from './ImageReview.vue'
import ImageStudio from './ImageStudio.vue'

/**
 * 一張圖的版本（立繪、紀錄的插圖共用；PROMPTS 10.6、UI 15.4）。照 ElondiaRPG：
 * - 左右翻版本，翻到哪一版那一版就是目前的（F3）；點圖放大（D9）。
 * - 重畫（立繪重新取人物資料、預處理；插圖照記下的分鏡重組）、微調的預設、「進階」一直都有（D3）、立繪可以上傳（D7）、下載這一版（D8）。
 * - 刪除先確認（F4）：立繪刪目前的那一版、換成前一版；插圖刪整張（全部的版本）。單一版本只能在進階工作台刪，而且目前那一版不能刪。
 * - 圖下面寫「人物名・一般／暗示／成人」（H10，分鏡記在版本上的）。
 * 圖、版本、狀態、錯誤句、夾值的提醒全是引擎與存放給的；這裡只編排。沒有圖又沒有空狀態的格子（插圖）不畫框，免得一個空的黑框（H11）。
 */
const props = defineProps<{ imgKey: string; ratio?: string; compact?: boolean }>()
const eng = useEngine()
const ui = useUi()

const kind = computed(() => (parseImageKey(props.imgKey)?.type === 'p' ? 'portrait' : 'scene'))
const view = computed(() => eng.images.view(props.imgKey))
const jobs = computed(() => eng.images.jobsFor({ key: props.imgKey }))
const running = computed(() => runningOf(jobs.value))
// 沒設服務的舊失敗：路由現在接得上了就不再顯示（判斷在 lib/imageView 的 isStaleNoService）
const failed = computed(() => {
  const j = failedOf(jobs.value)
  if (!j) return null
  const purpose = kind.value === 'scene' ? 'scene' : 'portrait'
  if (isStaleNoService(j, (adult) => eng.images.route(adult ? 'adult' : 'general', purpose).ok)) return null
  // 文字模型來源設定改好了：舊的「還沒設定好」不再顯示（0kh）
  return isStaleNoSource(j, (task, adult) => eng.images.textSources(adult).find((x) => x.task === task)?.ok === true) ? null : j
})
const ack = (id: string): void => { if (!eng.images.clearJob(id)) ui.toast('現在做不到。', 'warn') }
const shown = ref<string | null>(null)
const meta = computed(() => view.value.versions.find((m) => m.version === shown.value) ?? view.value.current ?? view.value.versions[view.value.versions.length - 1] ?? null)
const url = computed(() => (meta.value ? eng.images.urlOf(props.imgKey, meta.value.version) : null))
const idx = computed(() => (meta.value ? view.value.versions.findIndex((m) => m.version === meta.value!.version) : -1))
const label = computed(() => (meta.value ? versionLabel(view.value.versions, meta.value.version) : ''))
const nameOf = (ref: string): string | undefined => {
  const s = eng.state
  return (s.actors as Record<string, { name?: string }>)[ref === 'player' && s.pc ? s.pc : ref]?.name
}
const caption = computed(() => (kind.value === 'scene' ? figureCaption(meta.value, nameOf) : ''))

// 目前那一版變了（新畫完、設成目前）就跟著看它；玩家自己切到別版時不亂跳
watch(() => view.value.current?.version, (v) => { shown.value = v ?? null })
watch(() => meta.value?.version, (v) => { if (v) void eng.images.ensureUrl(props.imgKey, v) }, { immediate: true })
onMounted(() => { void eng.images.load(props.imgKey) })
watch(() => props.imgKey, () => { shown.value = null; confirmDrop.value = false; void eng.images.load(props.imgKey) })

/** 翻到哪一版，那一版就是目前的（F3）；翻到頭就停 */
async function step(d: -1 | 1): Promise<void> {
  const to = stepVersion(view.value.versions, meta.value?.version, d)
  if (!to || to === meta.value?.version) return
  shown.value = to
  if (!view.value.versions.find((m) => m.version === to)?.current && !(await eng.images.setCurrent(props.imgKey, to))) ui.toast('找不到這一版。', 'warn')
}

// 刪除：先確認。立繪刪目前那一版（前一版變成目前）；插圖刪整張
const confirmDrop = ref(false)
const dropText = computed(() => {
  const n = view.value.versions.length
  return kind.value === 'portrait'
    ? (n > 1 ? '刪除目前這一版？前一版會變成目前的。' : '刪除這張立繪？只有這一版，刪了就沒有立繪了。')
    : `刪除這張插圖？${n > 1 ? `全部 ${n} 版都會刪掉。` : ''}`
})
async function drop(): Promise<void> {
  confirmDrop.value = false
  shown.value = null
  if (kind.value === 'portrait') { if (!(await eng.images.removeCurrent(props.imgKey))) ui.toast('找不到可以刪的那一版。', 'warn') }
  else await eng.images.removeScene(props.imgKey)
}

async function redraw(): Promise<void> {
  const id = await eng.images.redraw(props.imgKey, undefined, { current: true })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else ui.toast(kind.value === 'portrait' ? '重畫排進佇列了（照現在的人物資料）。' : '重畫排進佇列了（照記下的分鏡）。')
}

// 微調：服務要支援圖生圖才顯示（不支援就不顯示，PROMPTS 10.6）
const route = computed(() => eng.images.route(meta.value?.adult ? 'adult' : 'general', kind.value === 'scene' ? 'scene' : 'portrait'))
const canTweak = computed(() => route.value.ok && route.value.caps.img2img)
/** 不能微調的原因（引擎的路由回答）：沒有服務、或這個服務不支援圖生圖；能微調是 null */
const tweakWhy = computed(() => (route.value.ok ? (route.value.caps.img2img ? null : `「${route.value.name}」不支援圖生圖，微調用不了；可以用「重畫」或「進階」。`) : route.value.reason))
const tweakOpen = ref(false)
const preset = ref('')
const text = ref('')
const presets = computed(() => tweakChoices(eng.images.tweaks(), props.imgKey))
const usePreset = computed(() => presets.value.find((p) => p.id === preset.value) ?? presets.value[0] ?? null)
watch(presets, (p) => { if (!p.some((x) => x.id === preset.value)) preset.value = p[0]?.id ?? '' }, { immediate: true })
function tweak(): void {
  if (!meta.value || !usePreset.value) return
  const custom = isCustomTweak(usePreset.value)
  const id = eng.images.tweak(props.imgKey, meta.value.version, { preset: usePreset.value.id, ...(custom ? { text: text.value } : {}) })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else { ui.toast('微調排進佇列了。'); tweakOpen.value = false }
}
const studioOpen = ref(false)
const retry = (id: string): void => { if (!eng.images.retry(id)) ui.toast('現在做不到。', 'warn') }
const pct = (p: number | null): string => (p === null ? '' : `${Math.round(p * 100)}%`)

// 上傳（立繪）：上傳的圖成為目前的那一版（D7）
const fileEl = ref<HTMLInputElement | null>(null)
async function upload(ev: Event): Promise<void> {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  let bmp: ImageBitmap | null = null
  try { bmp = await createImageBitmap(file) } catch { ui.toast('這個檔案讀不出來。', 'warn') }
  if (bmp) try {
    await eng.images.upload(props.imgKey, file, { w: bmp.width, h: bmp.height, mime: file.type || 'image/png', bytes: file.size, note: '上傳的圖', current: true })
    ui.toast('上傳了，它是目前的立繪。')
  } catch (e) { ui.toast(uploadFailText(e), 'warn') }
  if (fileEl.value) fileEl.value.value = ''
}

// 下載這一版（D8）
async function download(): Promise<void> {
  if (!meta.value) return
  const f = await eng.images.fileOf(meta.value.version)
  if (!f) { ui.toast('這一版沒有可以下載的圖。', 'warn'); return }
  const who = subjectName(meta.value.subject)
  saveFile(imageFileName({ kind: kind.value, seq: versionNumber(view.value.versions, meta.value.version), mime: f.mime, ...(who ? { name: who } : {}) }), f.blob)
}
/** 立繪的主人（subject 是「npc:id」或「player:pc」）；插圖用入鏡的人的名字（沒有就不寫） */
function subjectName(subject: string | undefined): string {
  if (kind.value === 'scene') return (meta.value?.plan?.characters ?? []).map((c) => nameOf(c.ref) ?? '').filter((n) => n !== '').slice(0, 2).join('、')
  const id = subject?.slice(subject.indexOf(':') + 1) ?? ''
  return nameOf(id === 'pc' ? 'player' : id) ?? ''
}

// 點圖放大（D9）：放到最上層（Teleport 到 body，不被正文欄裁掉、不被自由行動列蓋住）；Esc 只關放大，不開遊戲選單
const zoomed = ref(false)
function onZoomKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  zoomed.value = false
}
watch(zoomed, (on) => {
  if (on) window.addEventListener('keydown', onZoomKey, true)
  else window.removeEventListener('keydown', onZoomKey, true)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onZoomKey, true))
</script>

<template>
<div class="iv" :data-image-key="imgKey" :data-versions="view.versions.length">
  <figure v-if="meta || $slots.empty" class="iv-frame" :style="ratio ? { aspectRatio: ratio } : undefined">
    <img v-if="url" :src="url" :alt="label || '生成的圖'" class="iv-img" data-image title="點一下放大" @click="zoomed = true">
    <div v-else-if="meta" class="iv-none" data-no-preview>圖（無法預覽）<small>{{ meta.w }}×{{ meta.h }}</small></div>
    <div v-else class="iv-empty"><slot name="empty" /></div>
    <template v-if="view.versions.length > 1">
      <button type="button" class="iv-nav l" aria-label="上一版" :class="{ off: idx <= 0 }" :aria-disabled="idx <= 0 ? 'true' : undefined" data-prev @click="step(-1)">‹</button>
      <button type="button" class="iv-nav r" aria-label="下一版" :class="{ off: idx >= view.versions.length - 1 }" :aria-disabled="idx >= view.versions.length - 1 ? 'true' : undefined" data-next @click="step(1)">›</button>
    </template>
  </figure>
  <p v-if="caption" class="iv-cap" data-caption>{{ caption }}</p>

  <template v-if="meta">
    <div class="img-row iv-bar">
      <span class="iv-label" data-version-label>{{ label }}</span>
      <span class="grow" />
      <button v-if="!meta.current" type="button" class="btn sm" data-make-current @click="eng.images.setCurrent(imgKey, meta!.version)">設成目前</button>
      <button type="button" class="btn sm" data-redraw @click="redraw">重畫</button>
      <button v-if="canTweak" type="button" class="btn sm" :aria-expanded="tweakOpen" data-tweak-toggle @click="tweakOpen = !tweakOpen">微調</button>
      <button v-else type="button" class="btn sm is-unavailable" aria-disabled="true" :title="tweakWhy ?? undefined" data-tweak-off @click="ui.toast(tweakWhy ?? '現在不能微調。', 'warn')">微調</button>
      <button type="button" class="btn sm" :aria-expanded="studioOpen" data-studio-toggle @click="studioOpen = !studioOpen">進階</button>
      <label v-if="kind === 'portrait'" class="btn sm iv-up" data-upload-label>上傳<input ref="fileEl" type="file" accept="image/*" data-upload @change="upload"></label>
      <button type="button" class="btn sm" data-download @click="download">下載</button>
      <button v-if="!confirmDrop" type="button" class="btn sm ghost" data-drop @click="confirmDrop = true">刪除</button>
    </div>
    <div v-if="confirmDrop" class="iv-confirm" role="alertdialog" data-drop-confirm>
      <span data-drop-text>{{ dropText }}</span>
      <button type="button" class="btn sm pri" data-drop-yes @click="drop">刪除</button>
      <button type="button" class="btn sm" data-drop-no @click="confirmDrop = false">先不要</button>
    </div>
    <div v-if="tweakOpen && canTweak" class="iv-tweak" data-tweak>
      <label class="img-fld"><span>微調</span>
        <select v-model="preset" class="img-inp" data-tweak-preset><option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
      <label v-if="isCustomTweak(usePreset)" class="img-fld grow"><span>自己寫一句</span><input v-model="text" class="img-inp" data-tweak-text></label>
      <button type="button" class="btn sm pri" data-tweak-go @click="tweak">套用</button>
    </div>
    <!-- 進階工作台放在最上層的視窗裡（不擠在窄欄、不被正文欄裁掉） -->
    <Teleport to="body"><div v-if="studioOpen" class="iv-st-ov" data-studio-overlay @click.self="studioOpen = false">
      <ImageStudio :img-key="imgKey" :meta="meta" @close="studioOpen = false" />
    </div></Teleport>
  </template>

  <div v-for="j in running" :key="j.id" class="iv-job" :data-job-status="j.status" data-job>
    <div class="img-row"><b data-job-text>{{ jobText(j) }}</b><span v-if="j.tries" class="img-note">已重試 {{ j.tries }} 次</span><span class="grow" />
      <button v-if="j.status !== 'review'" type="button" class="btn sm ghost" data-job-cancel @click="eng.images.cancel(j.id)">取消</button></div>
    <div v-if="j.progress !== null && j.status === 'render'" class="iv-bar-p" role="progressbar" :aria-valuenow="Math.round(j.progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: pct(j.progress) }" /></div>
    <p v-for="(n, i) in j.notes" :key="i" class="img-note" data-note>{{ n }}</p>
    <ImageReview v-if="j.status === 'review'" :job-id="j.id" />
  </div>
  <div v-if="failed" class="iv-job" data-job-failed>
    <p class="img-err" data-error>{{ failed.error ?? failed.text }}</p>
    <p v-for="(n, i) in failed.notes" :key="i" class="img-note">{{ n }}</p>
    <div class="img-row"><button type="button" class="btn sm" data-job-retry @click="retry(failed.id)">重試</button>
      <button type="button" class="btn sm ghost" data-job-ack @click="ack(failed.id)">知道了</button>
      <button v-if="failed.errorKind && SETTINGS_ERROR_KINDS.has(failed.errorKind)" type="button" class="btn sm ghost" data-open-settings @click="ui.open('settings', { tab: 'img' })">去設定</button></div>
  </div>

  <Teleport to="body">
    <div v-if="zoomed && url" class="iv-zoom" role="dialog" aria-label="放大看" data-zoom @click="zoomed = false">
      <img :src="url" :alt="label || '生成的圖'" data-zoom-image>
      <button type="button" class="btn sm pri iv-zoom-close" data-zoom-close @click.stop="zoomed = false">關閉（Esc）</button>
    </div>
  </Teleport>
</div>
</template>

<style scoped>
.iv { display: grid; gap: var(--space-3); min-width: 0; }
.iv-frame { position: relative; margin: 0; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); overflow: hidden; display: grid; place-items: center; min-width: 0; }
.iv-frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.iv-img { cursor: zoom-in; }
.iv-none { color: var(--ink-3); font-size: var(--fs-sm); display: grid; gap: var(--space-2); text-align: center; padding: var(--space-4); }
.iv-empty { width: 100%; height: 100%; display: grid; place-items: center; min-width: 0; }
.iv-cap { margin: 0; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.iv-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 56px; border: 0; cursor: pointer; background: var(--bg-1); color: var(--ink); font: 900 var(--fs-xl) var(--font); opacity: .85; }
.iv-nav:hover { opacity: 1; background: var(--bg-2); }
.iv-nav.l { left: 0; } .iv-nav.r { right: 0; }
.iv-nav.off, .iv-nav[aria-disabled="true"] { opacity: .25; cursor: default; color: var(--ink-3); background: var(--bg-2); }
.iv-bar { justify-content: flex-start; flex-wrap: wrap; }
.iv-label { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.iv-up { position: relative; overflow: hidden; cursor: pointer; }
.iv-up input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.iv-confirm { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); font-size: var(--fs-sm); }
.iv-tweak { display: flex; gap: var(--space-3); align-items: end; flex-wrap: wrap; padding: var(--space-3); background: var(--bg-2); }
.iv-tweak .img-fld { min-width: 8em; }
.iv-tweak .grow { flex: 1; }
.iv-job { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.iv-bar-p { height: 6px; background: var(--bg-term); position: relative; }
.iv-bar-p i { position: absolute; inset: 0 auto 0 0; background: var(--a); }
.iv-st-ov { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 2); display: grid; place-items: center; padding: var(--space-4); background: color-mix(in srgb, var(--scrim) 72%, transparent); }
@media (max-width: 720px) { .iv-st-ov { padding: 0; } }
.iv-zoom { position: fixed; inset: 0; z-index: calc(var(--z-toast) + 10); display: grid; place-items: center; align-content: center; gap: var(--space-4); padding: var(--space-5); background: color-mix(in srgb, var(--scrim) 85%, transparent); cursor: zoom-out; }
.iv-zoom img { position: static; max-width: 100%; max-height: calc(100dvh - 120px); object-fit: contain; }
.iv-zoom-close { cursor: pointer; }
</style>
