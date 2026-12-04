<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import type { ImageVersionMeta } from '@engine/src'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FROM_TEXT, NOT_SUPPORTED, fieldWhy, formOf, requestOfForm, sizeChoices, versionLabel } from '../../lib/imageView'
import MaskPainter from './MaskPainter.vue'

/**
 * 進階：生成之後把一版的提示詞與參數帶進來改（PROMPTS 10.6）。種子沿用或指定；模式：重畫、圖生圖（強度）、局部重繪（塗遮罩）；
 * 指定立繪當參考（服務支援時）；上傳一張當起點。送出 → images.studio。不檢查任何文字、不鎖負面提示詞；服務不支援的欄位灰掉，夾值是引擎的。
 */
const props = defineProps<{ imgKey: string; meta: ImageVersionMeta }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'pick', version: string): void }>()
const eng = useEngine()
const ui = useUi()

const caps = computed(() => { const r = eng.images.route(props.meta.adult ? 'adult' : 'general'); return r.ok ? r.caps : null })
const f = reactive(formOf(props.meta))
watch(() => props.meta.version, () => { const keep = f.mode; Object.assign(f, formOf(props.meta), { mode: keep }); baseVersion.value = props.meta.version })
const why = (k: Parameters<typeof fieldWhy>[1]): string | null => fieldWhy(caps.value, k)
const fixed = computed(() => sizeChoices(caps.value))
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
  try {
    const bmp = await createImageBitmap(file)
    const version = await eng.images.upload(props.imgKey, file, { w: bmp.width, h: bmp.height, mime: file.type || 'image/png', bytes: file.size, note: '上傳的起點', adult: props.meta.adult })
    baseVersion.value = version
    ui.toast('上傳了。它是這張圖的新一版，已經選為底圖。')
  } catch {
    ui.toast('這個檔案讀不出來。', 'warn')
  }
  if (fileEl.value) fileEl.value.value = ''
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
    eng.images.studio(props.imgKey, req, { from, ...(f.mode !== 'redraw' ? { base: baseVersion.value } : {}), rating: props.meta.rating, current: false })
    ui.toast('排進佇列了。')
    emit('close')
  } finally {
    busy.value = false
  }
}
const label = (m: ImageVersionMeta): string => versionLabel(versions.value, m.version)
</script>

<template>
<div class="st" data-studio>
  <div class="img-row"><b>進階：改提示詞與參數</b><span class="grow" /><button type="button" class="btn sm ghost" data-st-close @click="emit('close')">收起來</button></div>
  <p class="img-note">已帶入{{ label(meta) }}的提示詞與參數；來源「{{ meta.source || '（上傳）' }}」，{{ FROM_TEXT[meta.from] }}。</p>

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
.st { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-1); min-width: 0; }
.st-modes { display: flex; gap: var(--space-5); flex-wrap: wrap; border: 0; margin: 0; padding: 0; font-size: var(--fs-sm); font-weight: 800; }
.st-modes label { display: inline-flex; gap: var(--space-2); align-items: center; }
.st-modes label.off { opacity: .55; }
.st-modes small { color: var(--ink-3); font-weight: 700; }
.st-keep { display: flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.st-refs { display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); color: var(--ink); }
.st-refs label { display: inline-flex; gap: var(--space-2); align-items: center; }
.st-file { font-size: var(--fs-sm); color: var(--ink-2); max-width: 100%; }
</style>
