<script setup lang="ts">
import { computed } from 'vue'
import { AUTO_COUNT_RANGE, AUTO_SCENES, CONCURRENCY_RANGE, MAX_IMAGE_SOURCES, MAX_VERSIONS_RANGE, STORAGE_MB_RANGE } from '@engine/src'
import type { AutoScenes, ImageCaps, ImageProviderId, ImageSettings, ImageSource } from '@engine/src'
import Hint from './Hint.vue'
import ReasonButton from './ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import ComfyPanel from './image/ComfyPanel.vue'
import { COMFY_DEFAULT_URL, IMAGE_PROVIDERS, IMAGE_PROVIDER_CHOICES, NOVELAI_DEFAULT_MODEL, NOVELAI_DEFAULT_URL, OPENAI_IMAGE_DEFAULT_MODEL, OPENAI_IMAGE_DEFAULT_URL, addImageSource, patchImageSource, removeImageSource, uniqueImageName } from '../ai/image'

/**
 * 設定的「生圖來源」頁（PROMPTS 10.4、10.5；M7-image-providers）：最多 8 個來源、金鑰只存在這台機器、一般與成人路由各選一個來源、
 * 自動生圖與版本、總量上限。只編排：存取在 ai/image/persist.ts，名字的檢查在 ai/image/sources.ts，能力表與參數的夾值是引擎的。
 */
const eng = useEngine()
const ui = useUi()

const sources = computed(() => eng.imageSources)
const set = computed(() => eng.imageSettings)
const full = computed(() => sources.value.length >= MAX_IMAGE_SOURCES)
const names = computed(() => sources.value.map((s) => s.name))
const ready = (id: ImageProviderId): boolean => !!IMAGE_PROVIDERS[id]

const val = (ev: Event): string => (ev.target as HTMLInputElement | HTMLSelectElement).value
const numOf = (ev: Event): number | undefined => { const v = val(ev).trim(); return v === '' || !Number.isFinite(Number(v)) ? undefined : Math.round(Number(v)) }
const say = (err: string | null): void => { if (err) ui.toast(err, 'warn') }

function commit(list: ImageSource[]): void {
  if (!eng.setImageSources(list)) ui.toast('這個瀏覽器不讓網頁存資料：這一次照樣用得到，關掉分頁就沒了。', 'warn')
}
function add(): void {
  const r = addImageSource(sources.value, { name: uniqueImageName(sources.value), provider: 'novelai' })
  if (r.error) return say(r.error)
  commit(r.list)
}
function patch(name: string, change: Parameters<typeof patchImageSource>[2]): boolean {
  const r = patchImageSource(sources.value, name, change)
  if (r.error) { say(r.error); return false }
  commit(r.list)
  return true
}
function rename(name: string, ev: Event): void {
  const to = val(ev).trim()
  if (to === name) return
  if (!patch(name, { name: to })) { (ev.target as HTMLInputElement).value = name; return }
  const route = { ...set.value.route }
  if (route.general === name) route.general = to
  if (route.adult === name) route.adult = to
  setSettings({ route })
}
function remove(name: string): void {
  commit(removeImageSource(sources.value, name))
  const route = { ...set.value.route }
  if (route.general === name) delete route.general
  if (route.adult === name) delete route.adult
  setSettings({ route })
}
function setSettings(change: Partial<ImageSettings>): void {
  if (!eng.setImageSettings({ ...set.value, ...change })) ui.toast('這個瀏覽器不讓網頁存資料：這一次照樣用得到，關掉分頁就沒了。', 'warn')
}
const setAuto = (change: Partial<ImageSettings['auto']>): void => setSettings({ auto: { ...set.value.auto, ...change } })
function setRoute(kind: 'general' | 'adult', value: string): void {
  const route = { ...set.value.route }
  if (value) route[kind] = value
  else delete route[kind]
  setSettings({ route })
}

const defaultModel = (p: ImageProviderId): string => (p === 'novelai' ? NOVELAI_DEFAULT_MODEL : p === 'openai_image' ? OPENAI_IMAGE_DEFAULT_MODEL : '')
const defaultUrl = (p: ImageProviderId): string => (p === 'novelai' ? NOVELAI_DEFAULT_URL : p === 'openai_image' ? OPENAI_IMAGE_DEFAULT_URL : p === 'comfyui' ? COMFY_DEFAULT_URL : '')

/** 這個來源能做什麼（能力表的白話；表本身是各家服務給的，引擎照它夾參數）。 */
function capsLine(c: ImageCaps | null): string {
  if (!c) return '這一家還沒接上。'
  const yes: string[] = []
  const no: string[] = []
  const flag = (ok: boolean, name: string): void => void (ok ? yes : no).push(name)
  flag(c.negative, '負面提示詞'); flag(c.seed, '種子'); flag(!!c.steps, '步數'); flag(c.img2img, '圖生圖'); flag(c.inpaint, '局部重繪'); flag(c.references > 0, `參考圖${c.references > 0 ? `（最多 ${c.references} 張）` : ''}`); flag(c.multiChar, '一張多人分開描述')
  const size = 'fixed' in c.sizes ? `固定 ${c.sizes.fixed.length} 種尺寸` : `尺寸 ${c.sizes.min}～${c.sizes.max}`
  return `${c.adult ? '可以當成人路由' : '只能當一般路由'}・同時 ${c.maxConcurrent} 張・${size}・${c.promptMode === 'tags' ? '用標籤' : '用英文句子'}。有：${yes.join('、') || '無'}。沒有：${no.join('、') || '無'}。`
}
const capsOf = (name: string): ImageCaps | null => eng.imageCaps(name)
const generalChoices = computed(() => names.value.filter((n) => capsOf(n) !== null))
const adultChoices = computed(() => names.value.filter((n) => capsOf(n)?.adult === true))
/** 下拉的選項：目前的值已經不在清單裡（被刪、不收成人）時照樣列出來，免得選單顯示成別的 */
const withCurrent = (list: string[], current: string | undefined): string[] => (current && !list.includes(current) ? [...list, current] : list)
const SCENES_NAME: Record<AutoScenes, string> = { off: '不自動畫', adult: '只有成人場景', all: '每一段正文' }
</script>

<template>
  <div class="ise" data-image-sources>
    <p class="sgrp">生圖來源・{{ sources.length }}／{{ MAX_IMAGE_SOURCES }}<Hint>金鑰只存在這台機器的瀏覽器，不進存檔、不進匯出。提示詞照原樣送出，不另外加、不另外刪詞。ComfyUI 是你自己機器上的服務，不用金鑰（前面加了驗證的代理才填）。</Hint></p>

    <p v-if="sources.length === 0" class="empty-note" data-img-empty>還沒有生圖來源。沒有來源時，不會自動畫圖，手動排進佇列的工作會失敗並說明原因；遊戲照樣玩得下去。</p>

    <article v-for="s in sources" :key="s.name" class="card" :data-image-source="s.name">
      <div class="f">
        <label :for="`in-${s.name}`">名字</label>
        <input :id="`in-${s.name}`" class="inp" type="text" :value="s.name" autocomplete="off" data-f="name" @change="rename(s.name, $event)">
      </div>
      <div class="f">
        <label :for="`ip-${s.name}`">服務</label>
        <select :id="`ip-${s.name}`" class="inp" :value="s.provider" data-f="provider" @change="patch(s.name, { provider: val($event) as ImageProviderId })">
          <option v-for="p in IMAGE_PROVIDER_CHOICES" :key="p.id" :value="p.id" :disabled="!ready(p.id)">{{ p.name }}{{ ready(p.id) ? '' : '（還沒接上）' }}</option>
        </select>
      </div>
      <div v-if="s.provider !== 'comfyui'" class="f">
        <label :for="`im-${s.name}`">模型</label>
        <input :id="`im-${s.name}`" class="inp" type="text" :value="s.model ?? ''" :placeholder="defaultModel(s.provider)" autocomplete="off" spellcheck="false" data-f="model" @change="patch(s.name, { model: val($event).trim() })">
      </div>
      <div class="f">
        <label :for="`ik-${s.name}`">{{ s.provider === 'comfyui' ? '金鑰（沒加驗證就留空）' : '金鑰' }}<Hint>只存在這台機器。</Hint></label>
        <input :id="`ik-${s.name}`" class="inp" type="password" :value="s.apiKey ?? ''" autocomplete="off" spellcheck="false" data-f="key" @change="patch(s.name, { apiKey: val($event).trim() })">
      </div>
      <div class="f wide">
        <label :for="`iu-${s.name}`">網址<Hint>留空用官方網址。要接代理或相容的服務才填；瀏覽器直接連的服務要允許跨來源請求（CORS）。</Hint></label>
        <input :id="`iu-${s.name}`" class="inp" type="text" :value="s.baseUrl ?? ''" :placeholder="defaultUrl(s.provider)" autocomplete="off" spellcheck="false" data-f="baseUrl" @change="patch(s.name, { baseUrl: val($event).trim() })">
      </div>
      <p class="caps wide" data-caps>{{ capsLine(capsOf(s.name)) }}</p>
      <ComfyPanel v-if="s.provider === 'comfyui'" :source="s" @options="patch(s.name, { options: $event as unknown as Record<string, unknown> })" />
      <div class="acts wide">
        <button type="button" class="btn sm ghost" data-remove-image-source @click="remove(s.name)">刪除</button>
      </div>
    </article>

    <div class="go">
      <ReasonButton free sm :reason="full ? `最多 ${MAX_IMAGE_SOURCES} 個生圖來源。` : null" @go="add"><span data-add-image-source>新增生圖來源</span></ReasonButton>
    </div>

    <p class="sgrp">路由<Hint>一般的圖（立繪、非成人的插圖）走「一般」；成人場景的圖走「成人場景」，要選一個收成人內容的服務（OpenAI 圖片不收）。成人場景沒有設定時，那幾張會失敗並說明原因。生圖沒有備用服務。一般沒有設定時用第一個接得上的來源。</Hint></p>
    <div class="routes" data-image-routes>
      <div class="route" data-route="general">
        <span class="nm">一般</span>
        <select class="inp" :value="set.route.general ?? ''" aria-label="一般的生圖來源" data-route-general @change="setRoute('general', val($event))">
          <option value="">第一個接得上的</option>
          <option v-for="n in withCurrent(generalChoices, set.route.general)" :key="n" :value="n">{{ n }}</option>
        </select>
      </div>
      <div class="route" data-route="adult">
        <span class="nm">成人場景</span>
        <select class="inp" :value="set.route.adult ?? ''" aria-label="成人場景的生圖來源" data-route-adult @change="setRoute('adult', val($event))">
          <option value="">沒有設定</option>
          <option v-for="n in withCurrent(adultChoices, set.route.adult)" :key="n" :value="n">{{ n }}{{ capsOf(n)?.adult === false || capsOf(n) === null ? '（不收成人）' : '' }}</option>
        </select>
      </div>
    </div>

    <p class="sgrp">自動畫圖<Hint>自動畫圖會花你的錢或算力，所以預設全關。讀檔之後上次沒畫完的工作會暫停，不會自己續跑。</Hint></p>
    <div class="grid2">
      <div class="srow"><span class="nm2">替新出現的人畫立繪<Hint>第一次在紀錄裡出現、還沒有立繪的人。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="set.auto.portrait" aria-label="自動畫立繪" :class="{ on: set.auto.portrait }" data-auto-portrait @click="setAuto({ portrait: !set.auto.portrait })" /></div>
      <div class="srow"><span class="nm2">紀錄的插圖</span>
        <select class="inp" :value="set.auto.scenes" aria-label="自動插圖" data-auto-scenes @change="setAuto({ scenes: val($event) as AutoScenes })">
          <option v-for="a in AUTO_SCENES" :key="a" :value="a">{{ SCENES_NAME[a] }}</option>
        </select></div>
      <div class="srow"><span class="nm2">一次幾張<Hint>{{ AUTO_COUNT_RANGE[0] }}～{{ AUTO_COUNT_RANGE[1] }} 張，或照正文長度（每 600 字一張，最多 4 張）。</Hint></span>
        <select class="inp" :value="String(set.auto.count)" aria-label="自動插圖的張數" data-auto-count @change="setAuto({ count: val($event) === 'length' ? 'length' : Number(val($event)) })">
          <option v-for="n in AUTO_COUNT_RANGE[1]" :key="n" :value="String(n)">{{ n }} 張</option>
          <option value="length">照正文長度</option>
        </select></div>
      <div class="srow"><span class="nm2">預處理完先等我確認<Hint>進階：每一張送出之前先停下來，讓你看過、改過再送。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="set.review" aria-label="預處理完先等我確認" :class="{ on: set.review }" data-review @click="setSettings({ review: !set.review })" /></div>
    </div>

    <p class="sgrp">版本與存放<Hint>圖存在這個瀏覽器（IndexedDB），不進存檔。超過總量上限時從最舊的、不是目前那一版的開始刪。</Hint></p>
    <div class="grid2">
      <div class="srow"><span class="nm2">一張圖最多留幾版<Hint>{{ MAX_VERSIONS_RANGE[0] }}～{{ MAX_VERSIONS_RANGE[1] }}；目前那一版不會被刪。</Hint></span>
        <input type="number" class="inp num" :min="MAX_VERSIONS_RANGE[0]" :max="MAX_VERSIONS_RANGE[1]" step="1" :value="set.maxVersions" aria-label="最多留幾版" data-max-versions @change="setSettings({ maxVersions: numOf($event) ?? set.maxVersions })"></div>
      <div class="srow"><span class="nm2">同時送出幾張<Hint>{{ CONCURRENCY_RANGE[0] }}～{{ CONCURRENCY_RANGE[1] }}；每個服務還有自己的上限（NovelAI 一次一張）。</Hint></span>
        <input type="number" class="inp num" :min="CONCURRENCY_RANGE[0]" :max="CONCURRENCY_RANGE[1]" step="1" :value="set.concurrency" aria-label="同時送出幾張" data-concurrency @change="setSettings({ concurrency: numOf($event) ?? set.concurrency })"></div>
      <div class="srow"><span class="nm2">存圖的總量上限（MB）<Hint>{{ STORAGE_MB_RANGE[0] }}～{{ STORAGE_MB_RANGE[1] }}。</Hint></span>
        <input type="number" class="inp num" :min="STORAGE_MB_RANGE[0]" :max="STORAGE_MB_RANGE[1]" step="50" :value="set.storageMB" aria-label="存圖的總量上限" data-storage-mb @change="setSettings({ storageMB: numOf($event) ?? set.storageMB })"></div>
    </div>
  </div>
</template>

<style scoped>
.sgrp { font-size: var(--fs-sm); font-weight: 900; letter-spacing: 2px; color: var(--ink-2); margin: var(--space-5) 0 var(--space-3); display: flex; align-items: center; gap: var(--space-3); }
.sgrp::after { content: ""; flex: 1; height: 2px; background: var(--line); }
.sgrp:first-child { margin-top: 0; }
.card { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: var(--space-4); align-items: start; padding: var(--space-4); background: var(--bg-2); margin-bottom: var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-2); min-width: 0; align-content: start; }
.f > label { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); display: flex; align-items: center; gap: var(--space-2); }
.wide { grid-column: 1 / -1; }
.inp { width: 100%; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); min-width: 0; }
.inp:focus-visible { outline: 2px solid var(--a); outline-offset: 1px; }
.caps { font-size: var(--fs-fine); color: var(--ink-3); margin: 0; }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.routes { display: grid; gap: var(--space-2); }
.route { display: grid; grid-template-columns: minmax(4em, 8em) minmax(0, 1fr); gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); }
.route .nm { font-weight: 800; font-size: var(--fs-ui); }
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: var(--space-2); }
.srow { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); min-width: 0; }
.srow .nm2 { font-size: var(--fs-sm); font-weight: 800; display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.srow .inp { width: auto; flex: 0 1 11em; }
.srow .inp.num { flex-basis: 6em; }
.switch { width: 42px; height: 22px; border-radius: 11px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); position: relative; cursor: pointer; border: 0; padding: 0; flex: none; }
.switch::after { content: ""; position: absolute; top: 4px; left: 4px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink-3); transition: left var(--dur-fast); }
.switch.on { background: var(--a); box-shadow: none; }
.switch.on::after { left: 24px; background: var(--on-a); }
@media (max-width: 720px) {
  .route { grid-template-columns: 1fr; }
}
</style>
