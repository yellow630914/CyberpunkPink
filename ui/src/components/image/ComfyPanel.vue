<script setup lang="ts">
import { computed, ref } from 'vue'
import { IMAGE_SOURCE_OPTIONS_MAX_BYTES } from '@engine/src'
import type { ImageSource } from '@engine/src'
import Hint from '../Hint.vue'
import { useUi } from '../../stores/ui'
import {
  COMFY_MODES, COMFY_MODE_NAME, COMFY_MODE_NOTE, COMFY_PLACEHOLDERS, COMFY_SAMPLERS, COMFY_SCHEDULERS, COMFY_SIZE_MAX, COMFY_SIZE_MIN, COMFY_UPSCALE_METHODS, MAX_COMFY_LORAS, MAX_COMFY_PROFILES, MAX_COMFY_OUTPUT_NODE, MAX_COMFY_TEXT, MAX_COMFY_TRIGGER, MOSS_LAYOUT_INSTRUCTIONS, MOSS_PROFILES,
  activeComfyProfile, addComfyProfile, buildComfyGraph, checkGraph, comfyOptionsOf, describeCheck, duplicateComfyProfile, importComfyWorkflow, loadComfyInfo,
  mossProfileChange, patchComfyProfile, placeholdersIn, profileProblems, removeComfyProfile, renameComfyProfile, selectComfyProfile, switchComfyMode,
} from '../../ai/image'
import type { ComfyImportResult, ComfyInfo, ComfyMode, ComfyOptions, ComfyProfile, MossProfileId } from '../../ai/image'
import { AiError } from '@engine/src'

/**
 * 設定的「生圖來源」裡，ComfyUI 那個來源的設定組區塊（PROMPTS 10.4；M7-image-comfy）：多組設定組可以切換、四種模式、LoRA、高解析修復、
 * 從伺服器讀下拉清單、匯入工作流程、檢查節點。MOSS-Image 模式（0bn）多兩套參數、shift、Skip Layer Guidance 與「給 AI 的版面寫法」。只編排：清理、能力表、組圖、匯入、檢查都在 ai/image/comfy*.ts。
 */
const props = defineProps<{ source: ImageSource }>()
const emit = defineEmits<{ options: [options: ComfyOptions] }>()
const ui = useUi()

const opts = computed(() => comfyOptionsOf(props.source))
const prof = computed<ComfyProfile>(() => activeComfyProfile(opts.value))
const problems = computed(() => profileProblems(prof.value))
const has = computed(() => placeholdersIn(prof.value.workflow))

const info = ref<ComfyInfo | null>(null)
const busy = ref(false)
const status = ref<{ ok: boolean; text: string } | null>(null)

function commit(o: ComfyOptions): void {
  if (new TextEncoder().encode(JSON.stringify(o)).length > IMAGE_SOURCE_OPTIONS_MAX_BYTES) { ui.toast('設定組加起來太大了（上限 256 KB），這次的改動沒有存。可以刪掉不用的設定組或縮短工作流程。', 'warn'); return }
  emit('options', o)
}
const patch = (change: Partial<Omit<ComfyProfile, 'name'>>): void => commit(patchComfyProfile(opts.value, prof.value.name, change))
function op(r: { options: ComfyOptions; error: string | null }): void {
  if (r.error) ui.toast(r.error, 'warn')
  else commit(r.options)
}

const val = (ev: Event): string => (ev.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value
const numOf = (ev: Event, d: number): number => { const v = val(ev).trim(); return v === '' || !Number.isFinite(Number(v)) ? d : Number(v) }
function rename(ev: Event): void {
  const r = renameComfyProfile(opts.value, prof.value.name, val(ev))
  if (r.error) { ui.toast(r.error, 'warn'); (ev.target as HTMLInputElement).value = prof.value.name; return }
  commit(r.options)
}

const errText = (e: unknown): string => (e instanceof AiError ? e.message : String(e))
async function load(): Promise<void> {
  busy.value = true
  status.value = null
  try {
    info.value = await loadComfyInfo(props.source)
    const i = info.value
    status.value = { ok: true, text: `連上了：${i.checkpoints.length} 個 checkpoint、${i.unets.length} 個 UNet、${i.clips.length} 個文字編碼器、${i.vaes.length} 個 VAE、${i.loras.length} 個 LoRA。` }
  } catch (e) {
    status.value = { ok: false, text: errText(e) }
  } finally {
    busy.value = false
  }
}

/** 檢查：用這組設定組組一張文生圖，看節點與檔名在不在伺服器上。 */
async function check(): Promise<void> {
  busy.value = true
  status.value = null
  try {
    info.value = await loadComfyInfo(props.source)
    const p = prof.value
    const d = p.defaults
    const g = buildComfyGraph(p, { positive: 'x', negative: '', w: 512, h: 512, seed: 1, steps: d.steps, cfg: d.cfg, sampler: d.sampler, scheduler: d.scheduler, denoise: 0.7, ...(has.value.has('image') ? { image: 'x.png' } : {}), ...(has.value.has('mask') ? { mask: 'x.png' } : {}) })
    const text = describeCheck(checkGraph(g, info.value))
    status.value = text ? { ok: false, text } : { ok: true, text: '節點都在，檔名也都對得上。' }
  } catch (e) {
    status.value = { ok: false, text: errText(e) }
  } finally {
    busy.value = false
  }
}

// ---- 下拉：伺服器讀得到就給選項，讀不到也能自己打 ----
const list = (k: keyof Pick<ComfyInfo, 'checkpoints' | 'unets' | 'weightDtypes' | 'clips' | 'clipTypes' | 'vaes' | 'loras' | 'samplers' | 'schedulers' | 'upscaleMethods'>, fallback: string[] = []): string[] => {
  const l = info.value?.[k] ?? []
  return l.length ? l : fallback
}
const uid = (s: string): string => `cf-${props.source.name}-${s}`

// ---- 固定前綴、負面、尺寸（J4）----
// 立繪、插圖各一組（使用者 2026-12-12）：設了的那一種，這個來源那一種圖就固定這個尺寸；沒設的照服務那一層、再照提示詞組的
type SizeKind = 'portrait' | 'scene'
const SIZE_KINDS: Array<{ k: SizeKind; name: string; w: 'width' | 'sceneWidth'; h: 'height' | 'sceneHeight'; presets: Array<[number, number, string]> }> = [
  { k: 'portrait', name: '立繪', w: 'width', h: 'height', presets: [[832, 1216, '直 2:3'], [1024, 1536, '直 2:3（大）'], [1024, 1024, '方']] },
  { k: 'scene', name: '插圖', w: 'sceneWidth', h: 'sceneHeight', presets: [[1216, 832, '橫 3:2'], [1536, 1024, '橫 3:2（大）'], [1024, 1024, '方']] },
]
const hasSize = (z: (typeof SIZE_KINDS)[number]): boolean => prof.value[z.w] > 0 && prof.value[z.h] > 0
const setSize = (z: (typeof SIZE_KINDS)[number], w: number, h: number): void => patch({ [z.w]: w, [z.h]: h })
const clearSize = (z: (typeof SIZE_KINDS)[number]): void => patch({ [z.w]: 0, [z.h]: 0 })
/** 只填了一邊不算；兩邊都填才存，清成 0 是沒設 */
function sizeInput(z: (typeof SIZE_KINDS)[number], which: 'w' | 'h', ev: Event): void {
  const v = numOf(ev, 0)
  const p = prof.value
  const other = which === 'w' ? p[z.h] : p[z.w]
  if (v <= 0) { clearSize(z); return }
  patch(which === 'w' ? { [z.w]: v, [z.h]: other || v } : { [z.h]: v, [z.w]: other || v })
}
const sizeAttr = (z: (typeof SIZE_KINDS)[number], which: 'w' | 'h'): string => (z.k === 'portrait' ? `data-comfy-${which === 'w' ? 'width' : 'height'}` : `data-comfy-scene-${which === 'w' ? 'width' : 'height'}`)

// ---- LoRA ----
function setLora(i: number, change: Partial<ComfyProfile['loras'][number]>): void {
  patch({ loras: prof.value.loras.map((l, j) => (j === i ? { ...l, ...change } : l)) })
}
const addLora = (): void => patch({ loras: [...prof.value.loras, { name: info.value?.loras[0] ?? 'lora', strength: 1, on: true }] })
const removeLora = (i: number): void => patch({ loras: prof.value.loras.filter((_, j) => j !== i) })

// ---- 匯入 ----
const importText = ref('')
const imported = ref<ComfyImportResult | null>(null)
function analyze(): void {
  imported.value = importText.value.trim() ? importComfyWorkflow(importText.value) : null
}
async function pickFile(ev: Event): Promise<void> {
  const f = (ev.target as HTMLInputElement).files?.[0]
  if (!f) return
  importText.value = await f.text()
  analyze()
}
function takeImported(kind: 'profile' | 'custom'): void {
  const p = imported.value?.[kind]
  if (!p) return
  const r = addComfyProfile(opts.value, p)
  if (r.error) { ui.toast(r.error, 'warn'); return }
  commit(r.options)
  ui.toast(`加了設定組「${r.options.active}」。`, 'info')
  imported.value = null
  importText.value = ''
}
const modeName = (m: ComfyMode): string => COMFY_MODE_NAME[m]

// ---- MOSS ----
const mossIds = Object.keys(MOSS_PROFILES) as MossProfileId[]
const patchSlg = (change: Partial<ComfyProfile['slg']>): void => patch({ slg: { ...prof.value.slg, ...change } })
/** 目前的取樣參數是哪一套（都對得上才亮） */
const mossActive = computed<MossProfileId | null>(() => {
  const p = prof.value
  return mossIds.find((id) => { const m = MOSS_PROFILES[id]; return p.defaults.steps === m.steps && p.defaults.cfg === m.cfg && p.defaults.sampler === m.sampler && p.defaults.scheduler === m.scheduler && p.shift === m.shift }) ?? null
})
async function copyRules(): Promise<void> {
  try { await navigator.clipboard.writeText(MOSS_LAYOUT_INSTRUCTIONS); ui.toast('已複製。貼到任務頁「生成立繪、紀錄插圖」的規則裡。', 'info') } catch { ui.toast('這個瀏覽器不讓網頁寫剪貼簿：請自己選取上面的文字複製。', 'warn') }
}
</script>

<template>
  <section class="cp" :data-comfy-panel="source.name">
    <p class="sgrp">ComfyUI 設定組<Hint>一個來源可以存好幾組設定組（不同的模型、LoRA、工作流程），隨時切換；用的是「目前」那一組。能力表（上面那行）照目前的設定組算。這些只存在這台機器。本機的 ComfyUI 要用 <code>--enable-cors-header</code> 開跨來源請求；網頁是 https 時，瀏覽器還要允許連到私人網路。提示詞、工作流程、模型名原樣送，不加不刪。</Hint></p>

    <div class="row">
      <select class="inp grow" :value="prof.name" aria-label="目前的設定組" data-comfy-profile @change="commit(selectComfyProfile(opts, val($event)))">
        <option v-for="p in opts.profiles" :key="p.name" :value="p.name">{{ p.name }}（{{ modeName(p.mode) }}）</option>
      </select>
      <button type="button" class="btn sm" :aria-disabled="opts.profiles.length >= MAX_COMFY_PROFILES ? 'true' : undefined" data-comfy-add @click="!(opts.profiles.length >= MAX_COMFY_PROFILES) && op(addComfyProfile(opts))">新增</button>
      <button type="button" class="btn sm ghost" :aria-disabled="opts.profiles.length >= MAX_COMFY_PROFILES ? 'true' : undefined" data-comfy-dup @click="!(opts.profiles.length >= MAX_COMFY_PROFILES) && op(duplicateComfyProfile(opts, prof.name))">複製</button>
      <button type="button" class="btn sm ghost" :aria-disabled="opts.profiles.length <= 1 ? 'true' : undefined" data-comfy-remove @click="opts.profiles.length > 1 && op(removeComfyProfile(opts, prof.name))">刪除</button>
    </div>
    <div class="f">
      <label :for="uid('name')">這組的名字</label>
      <input :id="uid('name')" class="inp" type="text" :value="prof.name" autocomplete="off" data-comfy-name @change="rename">
    </div>

    <div class="row">
      <button type="button" class="btn sm" :class="{ 'is-unavailable': busy }" :aria-disabled="busy || undefined" data-comfy-load @click="!busy && load()">{{ info ? '重新讀取清單' : '從 ComfyUI 讀取清單' }}</button>
      <button type="button" class="btn sm ghost" :class="{ 'is-unavailable': busy }" :aria-disabled="busy || undefined" data-comfy-check @click="!busy && check()">檢查這組設定組</button>
      <span class="hintline">讀了清單，模型欄就有選項；沒讀也可以自己打名字。</span>
    </div>
    <p v-if="status" class="status" :class="status.ok ? 'ok' : 'err'" data-comfy-status role="status">{{ status.text }}</p>

    <div class="seg" role="group" aria-label="模式" data-comfy-mode>
      <button v-for="m in COMFY_MODES" :key="m" type="button" :class="{ on: prof.mode === m }" :aria-pressed="prof.mode === m" :data-mode-opt="m" @click="patch(switchComfyMode(prof, m))">{{ COMFY_MODE_NAME[m] }}</button>
    </div>
    <p class="note" data-comfy-mode-note>{{ COMFY_MODE_NOTE[prof.mode] }}</p>
    <ul v-if="problems.length" class="problems" data-comfy-problems><li v-for="t in problems" :key="t">{{ t }}</li></ul>

    <!-- Checkpoint -->
    <div v-if="prof.mode === 'checkpoint'" class="grid" data-mode-fields="checkpoint">
      <div class="f wide">
        <label :for="uid('ckpt')">Checkpoint</label>
        <input :id="uid('ckpt')" class="inp" type="text" :list="uid('ckpts')" :value="prof.checkpoint" autocomplete="off" spellcheck="false" data-comfy-checkpoint @change="patch({ checkpoint: val($event) })">
        <datalist :id="uid('ckpts')"><option v-for="n in list('checkpoints')" :key="n" :value="n" /></datalist>
      </div>
    </div>

    <!-- UNet 分開載入、MOSS-Image（模型、文字編碼器、VAE 分開載入；MOSS 只用一個文字編碼器，類型是 moss_image） -->
    <div v-else-if="prof.mode === 'unet' || prof.mode === 'moss'" class="grid" :data-mode-fields="prof.mode">
      <div class="f">
        <label :for="uid('unet')">UNet 模型</label>
        <input :id="uid('unet')" class="inp" type="text" :list="uid('unets')" :value="prof.unet" autocomplete="off" spellcheck="false" data-comfy-unet @change="patch({ unet: val($event) })">
        <datalist :id="uid('unets')"><option v-for="n in list('unets')" :key="n" :value="n" /></datalist>
      </div>
      <div class="f">
        <label :for="uid('dtype')">精度</label>
        <input :id="uid('dtype')" class="inp" type="text" :list="uid('dtypes')" :value="prof.weightDtype" autocomplete="off" spellcheck="false" @change="patch({ weightDtype: val($event) })">
        <datalist :id="uid('dtypes')"><option v-for="n in list('weightDtypes', ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'])" :key="n" :value="n" /></datalist>
      </div>
      <div class="f">
        <label :for="uid('clip')">文字編碼器</label>
        <input :id="uid('clip')" class="inp" type="text" :list="uid('clips')" :value="prof.clip" autocomplete="off" spellcheck="false" data-comfy-clip @change="patch({ clip: val($event) })">
        <datalist :id="uid('clips')"><option v-for="n in list('clips')" :key="n" :value="n" /></datalist>
      </div>
      <div v-if="prof.mode === 'unet'" class="f">
        <label :for="uid('clip2')">第二個文字編碼器<Hint>需要兩個的模型（例如 Flux 的 clip_l 加 t5）才填；留空只用一個。</Hint></label>
        <input :id="uid('clip2')" class="inp" type="text" :list="uid('clips')" :value="prof.clip2" autocomplete="off" spellcheck="false" @change="patch({ clip2: val($event) })">
      </div>
      <div class="f">
        <label :for="uid('ctype')">文字編碼器的種類</label>
        <input :id="uid('ctype')" class="inp" type="text" :list="uid('ctypes')" :value="prof.clipType" autocomplete="off" spellcheck="false" @change="patch({ clipType: val($event) })">
        <datalist :id="uid('ctypes')"><option v-for="n in list('clipTypes', prof.mode === 'moss' ? ['moss_image'] : ['stable_diffusion', 'sd3', 'flux', 'hunyuan_video', 'lumina2', 'wan'])" :key="n" :value="n" /></datalist>
      </div>
      <div class="f">
        <label :for="uid('vae')">VAE</label>
        <input :id="uid('vae')" class="inp" type="text" :list="uid('vaes')" :value="prof.vae" autocomplete="off" spellcheck="false" data-comfy-vae @change="patch({ vae: val($event) })">
        <datalist :id="uid('vaes')"><option v-for="n in list('vaes')" :key="n" :value="n" /></datalist>
      </div>
      <p v-if="prof.mode === 'unet'" class="sgrp sub wide">需要額外節點？<Hint>需要額外節點的模型（例如 Flux 的引導強度）請用「自訂工作流程」。</Hint></p>
    </div>

    <!-- 自訂工作流程 -->
    <div v-else class="grid" data-mode-fields="custom">
      <div class="f wide">
        <label :for="uid('wf')">工作流程（API 格式的 JSON）<Hint>在 ComfyUI 開「開發者模式」，用「儲存（API 格式）」匯出，整份貼進來。把要讓遊戲決定的值換成 %佔位%：<code>%prompt%</code> 提示詞、<code>%negative%</code> 負面、<code>%width%</code> <code>%height%</code> 尺寸、<code>%seed%</code> 種子、<code>%steps%</code> 步數、<code>%scale%</code> cfg、<code>%sampler%</code> 取樣器、<code>%scheduler%</code> 排程、<code>%model%</code> 模型、<code>%image%</code> 底圖、<code>%mask%</code> 遮罩（白色是要重畫的地方）、<code>%denoise%</code> 圖生圖的強度。有 %image% 才算支援圖生圖，有 %mask% 才算支援局部重繪。</Hint></label>
        <textarea :id="uid('wf')" class="inp code" rows="10" spellcheck="false" :value="prof.workflow" placeholder="{ &quot;3&quot;: { &quot;class_type&quot;: &quot;KSampler&quot;, … } }" data-comfy-workflow @change="patch({ workflow: val($event) })" />
      </div>
      <div class="f wide" data-comfy-ph>
        <span class="lbl">用到的佔位</span>
        <span class="chips"><span v-for="k in COMFY_PLACEHOLDERS" :key="k" class="chip" :class="{ on: has.has(k) }" :data-ph="k">%{{ k }}%</span></span>
      </div>
      <div class="f">
        <label :for="uid('model')">%model% 的值<Hint>工作流程用了 %model% 時換成這個；留空就用上面的 checkpoint 欄。</Hint></label>
        <input :id="uid('model')" class="inp" type="text" :value="prof.model" autocomplete="off" spellcheck="false" @change="patch({ model: val($event) })">
      </div>
    </div>

    <!-- 自訂流程：成品圖的節點 -->
    <div v-if="prof.mode === 'custom'" class="grid" data-comfy-output>
      <div class="f">
        <label :for="uid('outn')">成品圖的節點編號（選填）<Hint>工作流程裡有好幾個輸出（修復前、修復後各存一張）時，指定拿哪一個節點的圖。空白時自動挑：有存檔的輸出裡最後一個；沒有就用最後一個預覽。</Hint></label>
        <input :id="uid('outn')" class="inp" type="text" :value="prof.outputNode" :maxlength="MAX_COMFY_OUTPUT_NODE" placeholder="空白時自動挑" autocomplete="off" spellcheck="false" data-comfy-output-node @change="patch({ outputNode: val($event) })">
      </div>
    </div>

    <!-- 固定前綴、負面、尺寸 -->
    <p class="sgrp sub">固定前綴、負面、尺寸<Hint>前綴接在遊戲組出來的提示詞前面，後面是開著的 LoRA 的觸發詞（自訂流程沒有 LoRA 這一塊，只接前綴）；負面接在遊戲的負面前面。兩個都原樣送出，不檢查內容。尺寸立繪、插圖各一組：填了的那一種就固定這個尺寸；空白的那一種先照服務那一層（來源上的尺寸），再照提示詞組的尺寸。</Hint></p>
    <div class="grid" data-comfy-text>
      <div class="f wide">
        <label :for="uid('prefix')">固定前綴<Hint>品質、畫風標籤這類每張都要加的字。自訂流程要有 %prompt% 才會用到。</Hint></label>
        <textarea :id="uid('prefix')" class="inp" rows="2" :maxlength="MAX_COMFY_TEXT" :value="prof.prefix" placeholder="例如 masterpiece, best quality" spellcheck="false" data-comfy-prefix @change="patch({ prefix: val($event) })" />
      </div>
      <div class="f wide">
        <label :for="uid('neg')">負面提示詞<Hint>這一組自己的負面。自訂流程要有 %negative% 才會用到。</Hint></label>
        <textarea :id="uid('neg')" class="inp" rows="2" :maxlength="MAX_COMFY_TEXT" :value="prof.negative" placeholder="例如 worst quality, blurry" spellcheck="false" data-comfy-negative @change="patch({ negative: val($event) })" />
      </div>
      <div v-for="z in SIZE_KINDS" :key="z.k" class="f wide size-kind" :data-comfy-size-kind="z.k">
        <label>{{ z.name }}的尺寸<Hint v-if="z.k === 'portrait'">立繪與插圖各一組寬高。填了的那一種，這個設定組畫那一種圖就固定這個尺寸；沒填的照服務那一層的尺寸、再照提示詞組的。自訂流程要有 %width%、%height% 才會用到。</Hint></label>
        <div class="row">
          <input :id="uid(`${z.k}w`)" class="inp num" type="number" :min="COMFY_SIZE_MIN" :max="COMFY_SIZE_MAX" :step="prof.mode === 'moss' ? 16 : 8" :value="prof[z.w] || ''" placeholder="寬・照遊戲" :aria-label="`${z.name}的寬`" v-bind="{ [sizeAttr(z, 'w')]: '' }" @change="sizeInput(z, 'w', $event)">
          <span>×</span>
          <input :id="uid(`${z.k}h`)" class="inp num" type="number" :min="COMFY_SIZE_MIN" :max="COMFY_SIZE_MAX" :step="prof.mode === 'moss' ? 16 : 8" :value="prof[z.h] || ''" placeholder="高・照遊戲" :aria-label="`${z.name}的高`" v-bind="{ [sizeAttr(z, 'h')]: '' }" @change="sizeInput(z, 'h', $event)">
        </div>
        <div class="row" :data-comfy-sizes="z.k">
          <button v-for="[w, h, n] in z.presets" :key="`${w}x${h}`" type="button" class="btn sm ghost" :class="{ on: prof[z.w] === w && prof[z.h] === h }" :aria-pressed="prof[z.w] === w && prof[z.h] === h" @click="setSize(z, w, h)">{{ n }} {{ w }}×{{ h }}</button>
          <button type="button" class="btn sm ghost" :aria-disabled="!hasSize(z) ? 'true' : undefined" :data-comfy-size-clear="z.k" @click="hasSize(z) && clearSize(z)">照遊戲</button>
        </div>
      </div>
    </div>

    <!-- MOSS 專用：兩套參數、shift、Skip Layer Guidance、給 AI 的版面寫法 -->
    <template v-if="prof.mode === 'moss'">
      <p class="sgrp sub">MOSS 參數<Hint>一鍵套用步數、cfg、取樣器、排程與 shift（下面「預設的取樣」會跟著變）。一般是 30 步、cfg 4、euler / simple、shift 5；8 步蒸餾 LoRA（DMD2 之類，LoRA 權重 1）是 12 步、cfg 1.5、euler / beta、不加 shift。shift 設 0 就不加 ModelSamplingAuraFlow 節點。</Hint></p>
      <div class="seg" role="group" aria-label="MOSS 的參數" data-moss-profiles>
        <button v-for="id in mossIds" :key="id" type="button" :class="{ on: mossActive === id }" :aria-pressed="mossActive === id" :data-moss-profile="id" @click="patch(mossProfileChange(prof, id))">{{ MOSS_PROFILES[id].name }}</button>
      </div>
      <div class="grid" data-moss-fields>
        <div class="f"><label :for="uid('shift')">shift（ModelSamplingAuraFlow）</label><input :id="uid('shift')" class="inp" type="number" min="0" max="20" step="0.5" :value="prof.shift" data-moss-shift @change="patch({ shift: numOf($event, prof.shift) })"></div>
        <div class="f">
          <span class="lbl">Skip Layer Guidance</span>
          <button type="button" class="switch" role="switch" :aria-checked="prof.slg.on" aria-label="Skip Layer Guidance" :class="{ on: prof.slg.on }" data-moss-slg @click="patchSlg({ on: !prof.slg.on })" />
        </div>
        <template v-if="prof.slg.on">
          <div class="f"><label :for="uid('slgl')">層（逗號分隔）</label><input :id="uid('slgl')" class="inp" type="text" :value="prof.slg.layers" autocomplete="off" @change="patchSlg({ layers: val($event) })"></div>
          <div class="f"><label :for="uid('slgs')">開始</label><input :id="uid('slgs')" class="inp" type="number" min="0" max="1" step="0.05" :value="prof.slg.start" @change="patchSlg({ start: numOf($event, prof.slg.start) })"></div>
          <div class="f"><label :for="uid('slge')">結束</label><input :id="uid('slge')" class="inp" type="number" min="0" max="1" step="0.05" :value="prof.slg.end" @change="patchSlg({ end: numOf($event, prof.slg.end) })"></div>
        </template>
      </div>
      <p class="sgrp sub" data-moss-note>MOSS 的提示詞與 LoRA<Hint>MOSS 的 LoRA 只接模型。提示詞是版面：AI 寫的 JSON（整張圖的描述加幾個框，每個框是佔畫面的百分比）會由遊戲依畫布換算成座標，高解析修復的第二遍用放大後的畫布再算一次；AI 沒寫框時，一張多人的圖每人一個預設框，單人立繪是居中的一個框。尺寸會取 16 的倍數。</Hint></p>
      <details class="imp" data-moss-rules>
        <summary>給 AI 的版面寫法（可複製）<Hint>預設的預處理只寫一般的描述。想讓 AI 自己排框，把下面這段貼進任務頁「生成立繪、紀錄插圖」（image_prompt）的規則；沒貼也能用，框由遊戲補預設的。</Hint></summary>
        <textarea class="inp code" rows="8" readonly :value="MOSS_LAYOUT_INSTRUCTIONS" aria-label="MOSS 版面的寫法" />
        <div class="row"><button type="button" class="btn sm" data-moss-copy @click="copyRules()">複製</button></div>
      </details>
    </template>

    <p v-if="prof.mode === 'custom'" class="sgrp sub" data-comfy-custom-lora>LoRA 與高解析修復<Hint>自訂流程沒有 LoRA 與高解析修復這幾塊：要用的 LoRA 直接串在你的工作流程裡，觸發詞寫進上面的「固定前綴」。設定組裡之前填過的 LoRA 與觸發詞會留著，換回內建的模式才會用。</Hint></p>
    <!-- LoRA 與高解析修復：只有內建的三種模式 -->
    <template v-if="prof.mode !== 'custom'">
      <p class="sgrp sub">LoRA<Hint>最多 {{ MAX_COMFY_LORAS }} 條；關掉的不會串進去。觸發詞（選填）會接在固定前綴後面，關掉的 LoRA 不加。</Hint></p>
      <div v-for="(l, i) in prof.loras" :key="i" class="lora" data-comfy-lora>
        <input class="inp grow" type="text" :list="uid('loras')" :value="l.name" :aria-label="`LoRA ${i + 1} 的檔名`" autocomplete="off" spellcheck="false" @change="setLora(i, { name: val($event) })">
        <input class="inp num" type="number" min="-4" max="4" step="0.05" :value="l.strength" :aria-label="`LoRA ${i + 1} 的強度`" @change="setLora(i, { strength: numOf($event, l.strength) })">
        <input class="inp grow trigger" type="text" :value="l.trigger ?? ''" :maxlength="MAX_COMFY_TRIGGER" :aria-label="`LoRA ${i + 1} 的觸發詞`" placeholder="觸發詞（選填）" autocomplete="off" spellcheck="false" data-comfy-trigger @change="setLora(i, { trigger: val($event) })">
        <button type="button" class="switch" role="switch" :aria-checked="l.on" :aria-label="`LoRA ${i + 1} 開關`" :class="{ on: l.on }" @click="setLora(i, { on: !l.on })" />
        <button type="button" class="btn sm ghost" :aria-label="`拿掉 LoRA ${i + 1}`" @click="removeLora(i)">拿掉</button>
      </div>
      <datalist :id="uid('loras')"><option v-for="n in list('loras')" :key="n" :value="n" /></datalist>
      <div class="row"><button type="button" class="btn sm ghost" :aria-disabled="prof.loras.length >= MAX_COMFY_LORAS ? 'true' : undefined" data-comfy-add-lora @click="prof.loras.length < MAX_COMFY_LORAS && addLora()">新增 LoRA</button></div>

      <p class="sgrp sub">高解析修復<Hint>只用在文生圖：先畫一張小的，放大潛空間，再用第二個取樣器修一次。圖生圖與局部重繪不做。</Hint></p>
      <div class="srow">
        <span class="nm2">開啟</span>
        <button type="button" class="switch" role="switch" :aria-checked="prof.hires.on" aria-label="高解析修復" :class="{ on: prof.hires.on }" data-comfy-hires @click="patch({ hires: { ...prof.hires, on: !prof.hires.on } })" />
      </div>
      <div v-if="prof.hires.on" class="grid" data-comfy-hires-fields>
        <div class="f"><label :for="uid('hs')">放大倍率</label><input :id="uid('hs')" class="inp" type="number" min="1" max="4" step="0.1" :value="prof.hires.scale" @change="patch({ hires: { ...prof.hires, scale: numOf($event, prof.hires.scale) } })"></div>
        <div class="f"><label :for="uid('hst')">第二次的步數</label><input :id="uid('hst')" class="inp" type="number" min="1" max="150" step="1" :value="prof.hires.steps" @change="patch({ hires: { ...prof.hires, steps: numOf($event, prof.hires.steps) } })"></div>
        <div class="f"><label :for="uid('hd')">第二次的重畫強度</label><input :id="uid('hd')" class="inp" type="number" min="0" max="1" step="0.05" :value="prof.hires.denoise" @change="patch({ hires: { ...prof.hires, denoise: numOf($event, prof.hires.denoise) } })"></div>
        <div class="f">
          <label :for="uid('hm')">放大方式</label>
          <input :id="uid('hm')" class="inp" type="text" :list="uid('hms')" :value="prof.hires.method" autocomplete="off" @change="patch({ hires: { ...prof.hires, method: val($event) } })">
          <datalist :id="uid('hms')"><option v-for="n in list('upscaleMethods', COMFY_UPSCALE_METHODS)" :key="n" :value="n" /></datalist>
        </div>
      </div>
    </template>

    <p class="sgrp sub">預設的取樣<Hint>遊戲沒有指定時用這些。遊戲有指定（圖的「進階」改過、畫風預設）時以遊戲的為準，並夾進能力表的範圍。</Hint></p>
    <div class="grid" data-comfy-defaults>
      <div class="f"><label :for="uid('ds')">步數</label><input :id="uid('ds')" class="inp" type="number" min="1" max="150" step="1" :value="prof.defaults.steps" @change="patch({ defaults: { ...prof.defaults, steps: numOf($event, prof.defaults.steps) } })"></div>
      <div class="f"><label :for="uid('dc')">cfg</label><input :id="uid('dc')" class="inp" type="number" min="0" max="30" step="0.5" :value="prof.defaults.cfg" @change="patch({ defaults: { ...prof.defaults, cfg: numOf($event, prof.defaults.cfg) } })"></div>
      <div class="f">
        <label :for="uid('dsa')">取樣器</label>
        <input :id="uid('dsa')" class="inp" type="text" :list="uid('dsas')" :value="prof.defaults.sampler" autocomplete="off" spellcheck="false" @change="patch({ defaults: { ...prof.defaults, sampler: val($event) } })">
        <datalist :id="uid('dsas')"><option v-for="n in list('samplers', COMFY_SAMPLERS)" :key="n" :value="n" /></datalist>
      </div>
      <div class="f">
        <label :for="uid('dsc')">排程</label>
        <input :id="uid('dsc')" class="inp" type="text" :list="uid('dscs')" :value="prof.defaults.scheduler" autocomplete="off" spellcheck="false" @change="patch({ defaults: { ...prof.defaults, scheduler: val($event) } })">
        <datalist :id="uid('dscs')"><option v-for="n in list('schedulers', COMFY_SCHEDULERS)" :key="n" :value="n" /></datalist>
      </div>
    </div>

    <details class="imp" data-comfy-import>
      <summary>從工作流程匯入<Hint>貼上或選一個 API 格式的工作流程（JSON）。可以轉成設定組（讀出模型、LoRA、取樣設定、高解析修復），或原樣存成自訂流程（寫死的值自動換成佔位）。轉不進設定組的節點會列在下面。</Hint></summary>
      <textarea v-model="importText" class="inp code" rows="6" spellcheck="false" aria-label="要匯入的工作流程" data-comfy-import-text />
      <div class="row">
        <input type="file" accept=".json,application/json" aria-label="選工作流程檔" @change="pickFile">
        <button type="button" class="btn sm" data-comfy-analyze @click="analyze">分析</button>
      </div>
      <template v-if="imported">
        <p v-if="imported.error" class="status err" data-comfy-import-error role="alert">{{ imported.error }}</p>
        <template v-else>
          <p v-for="n in imported.notes" :key="n" class="note">{{ n }}</p>
          <div v-if="imported.skipped.length" class="skipped" data-comfy-skipped>
            <b>沒帶進設定組的節點（{{ imported.skipped.length }}）</b>
            <ul><li v-for="s in imported.skipped" :key="s.id"><code>{{ s.id }}</code> {{ s.type }}<small v-if="s.title">（{{ s.title }}）</small></li></ul>
          </div>
          <div class="row">
            <button type="button" class="btn sm" :aria-disabled="!imported.profile ? 'true' : undefined" data-comfy-take-profile @click="imported.profile && takeImported('profile')">轉成設定組</button>
            <button type="button" class="btn sm ghost" :aria-disabled="!imported.custom ? 'true' : undefined" data-comfy-take-custom @click="imported.custom && takeImported('custom')">存成自訂工作流程</button>
          </div>
        </template>
      </template>
    </details>
  </section>
</template>

<style scoped>
.cp { grid-column: 1 / -1; display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-1); min-width: 0; box-shadow: inset 2px 0 0 var(--b); }
.sgrp { font-size: var(--fs-sm); font-weight: 900; letter-spacing: 2px; color: var(--ink-2); margin: 0; display: flex; align-items: center; gap: var(--space-3); }
.sgrp::after { content: ""; flex: 1; height: 2px; background: var(--line); }
.sgrp.sub { font-size: var(--fs-fine); letter-spacing: 1px; margin-top: var(--space-3); }
.row { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; min-width: 0; }
.grow { flex: 1 1 12em; min-width: 0; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-2); min-width: 0; align-content: start; }
.f > label, .lbl { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); display: flex; align-items: center; gap: var(--space-2); }
.wide { grid-column: 1 / -1; }
.inp { width: 100%; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); min-width: 0; }
.inp:focus-visible { outline: 2px solid var(--a); outline-offset: 1px; }
.inp.num { width: 6em; flex: none; }
.code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--fs-fine); white-space: pre; resize: vertical; }
.seg { display: inline-flex; gap: var(--space-2); flex-wrap: wrap; }
.seg button { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-3) var(--space-4); background: var(--bg-term); color: var(--ink-3); border: 0; cursor: pointer; white-space: nowrap; }
.seg button.on { background: var(--a); color: var(--on-a); }
.status { margin: 0; padding: var(--space-3) var(--space-4); font-size: var(--fs-fine); white-space: pre-line; background: var(--bg-term); }
.status.ok { box-shadow: inset 3px 0 0 var(--ok); }
.status.err { box-shadow: inset 3px 0 0 var(--warn); color: var(--ink); }
.problems { margin: 0; padding-left: var(--space-6); font-size: var(--fs-fine); color: var(--warn); }
.hintline, .note { font-size: var(--fs-fine); color: var(--ink-3); margin: 0; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip { font: 700 var(--fs-fine) ui-monospace, Menlo, Consolas, monospace; padding: var(--space-1) var(--space-3); background: var(--bg-term); color: var(--ink-3); }
.chip.on { background: var(--a); color: var(--on-a); }
.lora { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.srow { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); }
.nm2 { font-size: var(--fs-sm); font-weight: 800; }
.btn.on { background: var(--a); color: var(--on-a); }
.switch { width: 42px; height: 22px; border-radius: 11px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); position: relative; cursor: pointer; border: 0; padding: 0; flex: none; }
.switch::after { content: ""; position: absolute; top: 4px; left: 4px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink-3); transition: left var(--dur-fast); }
.switch.on { background: var(--a); box-shadow: none; }
.switch.on::after { left: 24px; background: var(--on-a); }
.imp { background: var(--bg-2); padding: var(--space-3) var(--space-4); }
.imp summary { cursor: pointer; font-weight: 800; font-size: var(--fs-sm); }
.imp > * + * { margin-top: var(--space-3); }
.skipped ul { margin: var(--space-2) 0 0; padding-left: var(--space-6); font-size: var(--fs-fine); }
.skipped li small { color: var(--ink-3); margin-left: var(--space-2); }
code { font-size: .92em; }
@media (max-width: 720px) {
  .lora .grow { flex-basis: 100%; }
  .lora .inp.num { width: 5em; }
}
</style>
