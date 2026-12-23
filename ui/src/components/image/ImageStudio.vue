<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { REMOVE_CURRENT_BLOCK, SCENE_NOTE_MAX, parseImageKey } from '@engine/src'
import type { ImagePreview, ImageVersionMeta, StoryboardImage } from '@engine/src'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FROM_TEXT, NOT_SUPPORTED, fieldWhy, formOf, requestOfForm, sizeChoices, uploadFailText, versionLabel, versionNumber } from '../../lib/imageView'
import { imageFileName, saveFile } from '../../lib/fileDownload'
import MaskPainter from './MaskPainter.vue'

/**
 * 進階工作台（PROMPTS 10.6；照 ElondiaRPG 的 PortraitStudio）：
 * - 立繪的第一步是「描述」（D4）：改描述、只預處理看結果、預處理並生圖、記住描述、依角色資料重組（清掉記住的）。
 * - 插圖有「重新分鏡」（D11）：寫一句想改的，AI 照原本的分鏡改寫，看過再送出。
 * - 每一版：設成目前、下載、刪除（只能刪不是目前的）。
 * - 生成之後把一版的提示詞與參數帶進來改。種子沿用或指定；模式：重畫、圖生圖（強度）、局部重繪（塗遮罩）；指定立繪當參考（服務支援時）；上傳一張當起點。
 * 送出 → images.studio（新的一版設成目前）。不檢查任何文字、不鎖負面提示詞；服務不支援的欄位灰掉，夾值是引擎的。
 */
const props = defineProps<{ imgKey: string; meta: ImageVersionMeta }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'pick', version: string): void }>()
const eng = useEngine()
const ui = useUi()

const caps = computed(() => { const r = eng.images.route(props.meta.adult ? 'adult' : 'general'); return r.ok ? r.caps : null })
const f = reactive(formOf(props.meta))
watch(() => props.meta.version, () => { const keep = f.mode; Object.assign(f, formOf(props.meta), { mode: keep }); baseVersion.value = props.meta.version })
const why = (k: Parameters<typeof fieldWhy>[1]): string | null => fieldWhy(caps.value, k)
const fixed = computed(() => sizeChoices(caps.value, props.imgKey))
function setFixed(ev: Event): void {
  const [w, h] = (ev.target as HTMLSelectElement).value.split('x')
  f.w = w ?? f.w
  f.h = h ?? f.h
}

// 底圖：預設是帶進來的這一版；上傳的圖也是這張圖的一版，可以選它當起點
const baseVersion = ref(props.meta.version)
const versions = computed(() => eng.images.view(props.imgKey).versions)
const base = computed(() => versions.value.find((m) => m.version === baseVersion.value) ?? props.meta)
const baseUrl = computed(() => eng.images.urlOf(props.imgKey, baseVersion.value))
watch(baseVersion, (v) => { void eng.images.ensureUrl(props.imgKey, v) })

// 參考圖：主角與隊友的立繪（目前那一版）；服務支援幾張就最多勾幾張
const refCands = computed(() => {
  void eng.images.tick()
  const s = eng.state
  const out: Array<{ key: string; name: string; version: string | null }> = []
  const ids = [...(s.pc ? [s.pc] : []), ...s.party.filter((id) => id !== s.pc)]
  for (const id of ids) {
    const a = s.actors[id]
    const key = eng.images.portraitKey({ kind: id === s.pc ? 'player' : 'npc', id })
    out.push({ key, name: a?.name ?? id, version: eng.images.view(key).current?.version ?? null })
  }
  return out.filter((c) => c.version && c.key !== props.imgKey)
})
const refs = ref<string[]>([])
const refMax = computed(() => caps.value?.references ?? 0)
function toggleRef(version: string): void {
  if (refs.value.includes(version)) refs.value = refs.value.filter((v) => v !== version)
  else if (refs.value.length < refMax.value) refs.value = [...refs.value, version]
  else ui.toast(`這個服務的參考圖最多 ${refMax.value} 張。`, 'warn')
}
onMounted(async () => {
  void eng.images.ensureUrl(props.imgKey, baseVersion.value)
  const s = eng.state
  for (const id of [...(s.pc ? [s.pc] : []), ...s.party]) await eng.images.load(eng.images.portraitKey({ kind: id === s.pc ? 'player' : 'npc', id }))
})

// 上傳一張當起點（存成這張圖的一版；之後在「底圖」選它）
const fileEl = ref<HTMLInputElement | null>(null)
async function upload(ev: Event): Promise<void> {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  let bmp: ImageBitmap | null = null
  try { bmp = await createImageBitmap(file) } catch { ui.toast('這個檔案讀不出來。', 'warn') }
  if (bmp) try {
    const version = await eng.images.upload(props.imgKey, file, { w: bmp.width, h: bmp.height, mime: file.type || 'image/png', bytes: file.size, note: '上傳的起點', adult: props.meta.adult })
    baseVersion.value = version
    ui.toast('上傳了。它是這張圖的新一版，已經選為底圖。')
  } catch (e) {
    ui.toast(uploadFailText(e), 'warn')
  }
  if (fileEl.value) fileEl.value.value = ''
}

// ---- 立繪：描述這一步（D4） ----
const parsedKey = computed(() => parseImageKey(props.imgKey))
const subject = computed(() => (parsedKey.value?.type === 'p' ? { kind: parsedKey.value.kind, id: parsedKey.value.id } : null))
const desc = reactive({ text: '', base: '', remembered: false, reason: '' as string, busy: false, result: null as ImagePreview | null })
async function loadDesc(): Promise<void> {
  if (!subject.value) return
  const d = await eng.images.describe(subject.value, { adult: props.meta.adult })
  if (d.ok) { desc.text = d.text; desc.base = d.base; desc.remembered = d.remembered; desc.reason = '' } else desc.reason = d.reason
}
async function preprocessOnly(): Promise<void> {
  if (!subject.value || desc.busy) return
  desc.busy = true
  desc.result = null
  try { desc.result = await eng.images.preview({ kind: 'portrait', subject: subject.value, adult: props.meta.adult, description: desc.text }) }
  catch (e) { desc.result = { ok: false, reason: (e as Error).message } }
  finally { desc.busy = false }
}
function preprocessAndDraw(): void {
  if (!subject.value) return
  const id = eng.images.portrait(subject.value, { description: desc.text, ...(props.meta.adult ? { adult: true } : {}), current: true })
  const j = eng.images.job(id)
  if (j?.status === 'failed') ui.toast(j.error ?? '現在畫不了。', 'warn')
  else { ui.toast(eng.imageSettings.review ? '預處理完會先停下來等你確認。' : '排進佇列了。'); emit('close') }
}
type PreparedItem = Extract<ImagePreview, { ok: true }>['items'][number]
/** 只預處理的結果直接送出（不再問一次預處理）：新的一版設成目前 */
function sendPrepared(it: PreparedItem): void {
  const id = eng.images.studio(props.imgKey, it.request, { from: 'studio', rating: it.rating, current: true })
  const j = eng.images.job(id)
  if (j?.status === 'failed') { ui.toast(j.error ?? '現在畫不了。', 'warn'); return }
  ui.toast('排進佇列了（用預處理好的提示詞）。')
  emit('close')
}
/** 把預處理的正向與負向帶進下面的欄位，可以再改；改好用最下面的「送出」 */
function bringPrepared(it: PreparedItem): void {
  f.positive = it.request.positive
  f.negative = it.request.negative ?? ''
  ui.toast('帶進正向欄了。往下看，可以再改，改好按「送出」。')
}
async function rememberDesc(): Promise<void> {
  if (!subject.value) return
  await eng.images.remember(subject.value, desc.text)
  desc.remembered = desc.text.trim() !== ''
  ui.toast('記住了：之後這個人的生成與重畫都照這份描述。')
}
async function rebuildDesc(): Promise<void> {
  if (!subject.value) return
  await eng.images.remember(subject.value, null)
  await loadDesc()
  desc.result = null
  ui.toast('清掉記住的描述，照角色資料重組了。')
}
onMounted(() => { void loadDesc() })
// Esc 收起工作台（放大的圖開著時，放大先吃掉 Esc）
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopPropagation() // 不讓 App 的 Esc 也開遊戲選單、關底下的視窗
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))

// ---- 插圖：重新分鏡（D11） ----
const redo = reactive({ note: '', busy: false, reason: '', plan: null as StoryboardImage | null, positive: '', request: null as Parameters<typeof eng.images.studio>[1] | null, notes: [] as string[] })
async function replan(): Promise<void> {
  if (redo.busy) return
  redo.busy = true
  redo.reason = ''
  redo.plan = null
  try {
    const r = await eng.images.replan(props.imgKey, redo.note, { version: props.meta.version })
    if (r.ok) { redo.plan = r.plan; redo.request = r.request; redo.positive = r.request.positive; redo.notes = r.notes } else redo.reason = r.reason
  } catch (e) { redo.reason = (e as Error).message }
  finally { redo.busy = false }
}
function sendPlan(): void {
  if (!redo.plan || !redo.request) return
  const id = eng.images.studio(props.imgKey, { ...redo.request, positive: redo.positive }, { plan: redo.plan, from: 'studio', rating: redo.plan.rating, current: true })
  const j = eng.images.job(id)
  if (j?.status === 'failed') { ui.toast(j.error ?? '現在畫不了。', 'warn'); return }
  ui.toast('排進佇列了（新的分鏡）。')
  emit('close')
}

// ---- 每一版：設成目前、下載、刪除（不是目前的才能刪） ----
async function makeCurrent(v: string): Promise<void> { if (!(await eng.images.setCurrent(props.imgKey, v))) ui.toast('找不到這一版。', 'warn') }
async function dropVersion(v: string): Promise<void> { if (!(await eng.images.removeVersion(props.imgKey, v))) ui.toast('找不到這一版。', 'warn') }
async function downloadVersion(v: string): Promise<void> {
  const f = await eng.images.fileOf(v)
  if (!f) { ui.toast('這一版沒有可以下載的圖。', 'warn'); return }
  const who = subject.value ? (eng.state.actors as Record<string, { name?: string }>)[subject.value.id === 'pc' && eng.state.pc ? eng.state.pc : subject.value.id]?.name : undefined
  saveFile(imageFileName({ kind: subject.value ? 'portrait' : 'scene', seq: versionNumber(versions.value, v), mime: f.mime, ...(who ? { name: who } : {}) }), f.blob)
}

const painter = ref<InstanceType<typeof MaskPainter> | null>(null)
const busy = ref(false)
async function send(): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    let mask: string | undefined
    if (f.mode === 'inpaint') {
      const blob = await painter.value?.exportMask()
      if (!blob) { ui.toast('先在圖上塗要重畫的地方。', 'warn'); return }
      mask = (await eng.images.attach(blob, { w: base.value.w, h: base.value.h, mime: 'image/png', bytes: blob.size })).key
    }
    const req = requestOfForm(f, { adult: props.meta.adult, size: { w: props.meta.w, h: props.meta.h }, base: baseVersion.value, ...(mask ? { mask } : {}), refs: refs.value })
    const from = f.mode === 'inpaint' ? 'inpaint' : f.mode === 'img2img' ? 'img2img' : 'studio'
    eng.images.studio(props.imgKey, req, { from, ...(f.mode !== 'redraw' ? { base: baseVersion.value } : {}), rating: props.meta.rating, current: true })
    ui.toast('排進佇列了。')
    emit('close')
  } finally {
    busy.value = false
  }
}
const label = (m: ImageVersionMeta): string => versionLabel(versions.value, m.version)
</script>

<template>
<div class="st" role="dialog" aria-label="進階：改提示詞與參數" data-studio>
  <div class="img-row"><b>進階：改提示詞與參數</b><span class="grow" /><button type="button" class="btn sm ghost" data-st-close @click="emit('close')">收起來</button></div>
  <p class="img-note">已帶入{{ label(meta) }}的提示詞與參數；來源「{{ meta.source || '（上傳）' }}」，{{ FROM_TEXT[meta.from] }}。</p>

  <section v-if="subject" class="st-sec" data-st-describe>
    <b>描述<small v-if="desc.remembered" class="img-note" data-desc-remembered>（記住的）</small></b>
    <p v-if="desc.reason" class="img-err" data-desc-reason>{{ desc.reason }}</p>
    <label v-else class="img-fld wide"><span>送給預處理的角色形象描述（改了再「預處理並生圖」；記住之後重畫、自動畫也照這份）</span><textarea v-model="desc.text" class="img-inp" rows="8" data-st-desc /></label>
    <div class="img-row">
      <button type="button" class="btn sm" :aria-busy="desc.busy" :aria-disabled="desc.busy || undefined" :class="{ 'is-unavailable': desc.busy }" data-desc-preview @click="preprocessOnly">{{ desc.busy ? '預處理中…' : '只預處理' }}</button>
      <button type="button" class="btn sm pri" data-desc-draw @click="preprocessAndDraw">預處理並生圖</button>
      <button type="button" class="btn sm" data-desc-remember @click="rememberDesc">記住描述</button>
      <button type="button" class="btn sm ghost" data-desc-rebuild @click="rebuildDesc">依角色資料重組</button>
    </div>
    <div v-if="desc.result" class="st-result" data-desc-result>
      <p v-if="!desc.result.ok" class="img-err" data-desc-result-reason>{{ desc.result.reason }}</p>
      <template v-else>
        <p v-for="(n, i) in desc.result.notes" :key="`n${i}`" class="img-note">{{ n }}</p>
        <div v-for="it in desc.result.items" :key="it.key">
          <p class="img-note">預處理：{{ it.prep === 'ai' ? 'AI' : it.prep === 'rules' ? '規則組（AI 全關）' : '不預處理' }}<template v-if="it.writing">・寫法 {{ it.writing }}</template></p>
          <pre class="st-pre" data-desc-positive>{{ it.request.positive }}</pre>
          <div class="img-row">
            <button type="button" class="btn sm pri" data-desc-send @click="sendPrepared(it)">用這個送出</button>
            <button type="button" class="btn sm" data-desc-bring @click="bringPrepared(it)">帶進下面的正向欄再改</button>
          </div>
        </div>
      </template>
    </div>
  </section>

  <section v-else class="st-sec" data-st-replan>
    <b>重新分鏡</b>
    <label class="img-fld wide"><span>想怎麼改（一句，選填）</span><input v-model="redo.note" class="img-inp" type="text" :maxlength="SCENE_NOTE_MAX" data-replan-note></label>
    <div class="img-row"><button type="button" class="btn sm" :aria-busy="redo.busy" :aria-disabled="redo.busy || undefined" :class="{ 'is-unavailable': redo.busy }" data-replan-go @click="replan">{{ redo.busy ? '整理中…' : '重新分鏡' }}</button>
      <span v-if="redo.busy" class="img-note" role="status" data-replan-busy>AI 在照原本的分鏡改寫，通常要幾秒；好了會列在下面。</span></div>
    <p v-if="redo.reason" class="img-err" data-replan-reason>{{ redo.reason }}</p>
    <div v-if="redo.plan" class="st-result" data-replan-result>
      <p class="img-note" data-replan-scene>第 {{ redo.plan.after }} 段之後：{{ redo.plan.scene }}</p>
      <p v-for="(n, i) in redo.notes" :key="i" class="img-note">{{ n }}</p>
      <label class="img-fld wide"><span>組好的正向（可以再改）</span><textarea v-model="redo.positive" class="img-inp" rows="5" data-replan-positive /></label>
      <div class="img-row"><button type="button" class="btn sm pri" data-replan-send @click="sendPlan">用這個分鏡送出</button></div>
    </div>
  </section>

  <section class="st-sec" data-st-versions>
    <b>每一版</b>
    <div v-for="m in versions" :key="m.version" class="img-row st-ver" :data-st-version="m.version">
      <span class="st-vl">{{ label(m) }}</span><span class="grow" />
      <button v-if="!m.current" type="button" class="btn sm" data-st-ver-current @click="makeCurrent(m.version)">設成目前</button>
      <button type="button" class="btn sm" data-st-ver-download @click="downloadVersion(m.version)">下載</button>
      <button type="button" class="btn sm ghost" :class="{ 'is-unavailable': m.current }" :aria-disabled="m.current || undefined" :title="m.current ? REMOVE_CURRENT_BLOCK : undefined" data-st-ver-drop @click="!m.current && dropVersion(m.version)">刪除</button>
    </div>
    <p class="img-note">目前那一版不能單獨刪（{{ REMOVE_CURRENT_BLOCK }}）；立繪要刪目前的在立繪框按「刪除」，插圖的「刪除」是整張。</p>
  </section>

  <fieldset class="st-modes" aria-label="怎麼畫">
    <label><input v-model="f.mode" type="radio" value="redraw" data-mode="redraw">重畫</label>
    <label :class="{ off: why('img2img') }"><input v-model="f.mode" type="radio" value="img2img" :disabled="!!why('img2img')" data-mode="img2img">圖生圖<small v-if="why('img2img')">{{ NOT_SUPPORTED }}</small></label>
    <label :class="{ off: why('inpaint') }"><input v-model="f.mode" type="radio" value="inpaint" :disabled="!!why('inpaint')" data-mode="inpaint">局部重繪<small v-if="why('inpaint')">{{ NOT_SUPPORTED }}</small></label>
  </fieldset>

  <label class="img-fld wide"><span>正向</span><textarea v-model="f.positive" class="img-inp" rows="5" data-st-positive /></label>
  <label class="img-fld wide" :class="{ off: why('negative') }"><span>負向</span><textarea v-model="f.negative" class="img-inp" rows="2" :disabled="!!why('negative')" data-st-negative /><small v-if="why('negative')" class="why">{{ NOT_SUPPORTED }}</small></label>

  <div class="img-grid">
    <label class="img-fld"><span>{{ fixed ? '尺寸' : '寬' }}</span>
      <select v-if="fixed" :value="`${f.w}x${f.h}`" class="img-inp" data-st-w @change="setFixed"><option v-for="s in fixed" :key="`${s.w}x${s.h}`" :value="`${s.w}x${s.h}`">{{ s.w }}×{{ s.h }}</option></select>
      <input v-else v-model="f.w" class="img-inp" inputmode="numeric" data-st-w></label>
    <label v-if="!fixed" class="img-fld"><span>高</span><input v-model="f.h" class="img-inp" inputmode="numeric" data-st-h></label>
    <label class="img-fld" :class="{ off: why('seed') }"><span>種子</span><input v-model="f.seed" class="img-inp" inputmode="numeric" :disabled="!!why('seed')" placeholder="沒填就隨機" data-st-seed><small v-if="why('seed')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('steps') }"><span>步數</span><input v-model="f.steps" class="img-inp" inputmode="numeric" :disabled="!!why('steps')" data-st-steps><small v-if="why('steps')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('cfg') }"><span>cfg</span><input v-model="f.cfg" class="img-inp" inputmode="decimal" :disabled="!!why('cfg')" data-st-cfg><small v-if="why('cfg')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('sampler') }"><span>取樣器</span><input v-model="f.sampler" class="img-inp" :list="`st-samplers-${imgKey}`" :disabled="!!why('sampler')" data-st-sampler><small v-if="why('sampler')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label class="img-fld" :class="{ off: why('scheduler') }"><span>排程</span><input v-model="f.scheduler" class="img-inp" :list="`st-schedulers-${imgKey}`" :disabled="!!why('scheduler')" data-st-scheduler><small v-if="why('scheduler')" class="why">{{ NOT_SUPPORTED }}</small></label>
    <label v-if="f.mode !== 'redraw'" class="img-fld"><span>強度（0～1）</span><input v-model="f.strength" class="img-inp" inputmode="decimal" data-st-strength></label>
  </div>
  <datalist :id="`st-samplers-${imgKey}`"><option v-for="s in caps?.samplers ?? []" :key="s" :value="s" /></datalist>
  <datalist :id="`st-schedulers-${imgKey}`"><option v-for="s in caps?.schedulers ?? []" :key="s" :value="s" /></datalist>

  <label v-if="f.mode === 'redraw' && !why('seed')" class="st-keep"><input v-model="f.keepSeed" type="checkbox" data-st-keep>沿用這一版的種子（沒勾就換新的；上面填了種子就用填的）</label>

  <label v-if="f.mode !== 'redraw'" class="img-fld wide"><span>底圖</span>
    <select v-model="baseVersion" class="img-inp" data-st-base><option v-for="m in versions" :key="m.version" :value="m.version">{{ label(m) }}</option></select></label>

  <MaskPainter v-if="f.mode === 'inpaint'" ref="painter" :src="baseUrl" :w="base.w" :h="base.h" />

  <div class="img-fld wide" :class="{ off: why('refs') }" data-st-refs>
    <span>指定立繪當參考</span>
    <small v-if="why('refs')" class="why">{{ NOT_SUPPORTED }}</small>
    <small v-else-if="!refCands.length" class="why">還沒有可以當參考的立繪。</small>
    <div v-else class="st-refs"><label v-for="c in refCands" :key="c.key"><input type="checkbox" :checked="refs.includes(c.version!)" :data-ref="c.key" @change="toggleRef(c.version!)">{{ c.name }}</label><small class="why">最多 {{ refMax }} 張</small></div>
  </div>

  <div class="img-fld wide">
    <span>上傳一張當起點</span>
    <input ref="fileEl" type="file" accept="image/*" class="st-file" data-st-upload @change="upload">
    <small class="why">上傳的圖成為這張圖的新一版，再到「底圖」選它。我們不檢查你上傳的檔案。</small>
  </div>

  <div class="img-row"><button type="button" class="btn sm pri" :aria-busy="busy" data-st-send @click="send">送出</button><button type="button" class="btn sm" @click="emit('close')">先不畫</button></div>
</div>
</template>

<style scoped>
.st { display: grid; gap: var(--space-3); align-content: start; padding: var(--space-5); background: var(--bg-1); min-width: 0; width: min(880px, 100%); max-height: calc(100dvh - 2 * var(--space-4)); overflow-y: auto; box-shadow: inset 0 0 0 2px var(--line), var(--shadow); }
@media (max-width: 720px) { .st { max-height: 100dvh; height: 100%; } }
.st-sec { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.st-result { display: grid; gap: var(--space-2); }
.st-pre { margin: 0; padding: var(--space-3); background: var(--bg-term); font: 500 var(--fs-sm)/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
.st-ver { justify-content: flex-start; flex-wrap: wrap; }
.st-vl { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.st-modes { display: flex; gap: var(--space-5); flex-wrap: wrap; border: 0; margin: 0; padding: 0; font-size: var(--fs-sm); font-weight: 800; }
.st-modes label { display: inline-flex; gap: var(--space-2); align-items: center; }
.st-modes label.off { opacity: .55; }
.st-modes small { color: var(--ink-3); font-weight: 700; }
.st-keep { display: flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.st-refs { display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); color: var(--ink); }
.st-refs label { display: inline-flex; gap: var(--space-2); align-items: center; }
.st-file { font-size: var(--fs-sm); color: var(--ink-2); max-width: 100%; }
</style>
