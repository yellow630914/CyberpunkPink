<script setup lang="ts">
import { computed } from 'vue'
import { AUTO_COUNT_RANGE, AUTO_SCENES, capsFor, CONCURRENCY_RANGE, MAX_IMAGE_SOURCES, MAX_VERSIONS_RANGE, PER_SOURCE_RANGE, STORAGE_MB_RANGE } from '@engine/src'
import type { AutoScenes, ImageCaps, ImageProviderId, ImageSettings, ImageSource } from '@engine/src'
import Hint from './Hint.vue'
import ReasonButton from './ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import ComfyPanel from './image/ComfyPanel.vue'
import { COMFY_DEFAULT_URL, IMAGE_PROVIDERS, IMAGE_PROVIDER_CHOICES, NOVELAI_DEFAULT_MODEL, NOVELAI_DEFAULT_URL, OPENAI_IMAGE_DEFAULT_MODEL, OPENAI_IMAGE_DEFAULT_URL, addImageSource, extraParamsOf, parseExtraText, patchImageSource, removeImageSource, uniqueImageName } from '../ai/image'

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
  if (route.scene === name) route.scene = to
  if (route.adult === name) route.adult = to
  const writing = { ...set.value.writing }
  if (name in writing) { writing[to] = writing[name]!; delete writing[name] }
  setSettings({ route, writing })
}
function remove(name: string): void {
  commit(removeImageSource(sources.value, name))
  const route = { ...set.value.route }
  if (route.general === name) delete route.general
  if (route.scene === name) delete route.scene
  if (route.adult === name) delete route.adult
  const writing = { ...set.value.writing }
  delete writing[name]
  setSettings({ route, writing })
}
function setSettings(change: Partial<ImageSettings>): void {
  if (!eng.setImageSettings({ ...set.value, ...change })) ui.toast('這個瀏覽器不讓網頁存資料：這一次照樣用得到，關掉分頁就沒了。', 'warn')
}
const setAuto = (change: Partial<ImageSettings['auto']>): void => setSettings({ auto: { ...set.value.auto, ...change } })
function setRoute(kind: 'general' | 'scene' | 'adult', value: string): void {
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
  const fmt = (z: ImageCaps['sizes']): string => ('fixed' in z ? (z.fixed.length === 1 ? `固定 ${z.fixed[0]!.w}×${z.fixed[0]!.h}` : `固定 ${z.fixed.length} 種尺寸`) : `${z.min}～${z.max}`)
  // 立繪、插圖的尺寸可以不一樣（ComfyUI 設定組的兩組寬高；能力表的 kindSizes）
  const size = c.kindSizes ? `尺寸：立繪 ${fmt(capsFor(c, 'portrait').sizes)}、插圖 ${fmt(capsFor(c, 'scene').sizes)}` : `尺寸 ${fmt(c.sizes)}`
  return `${c.adult ? '可以當成人路由' : '只能當一般路由'}・同時 ${c.maxConcurrent} 張・${size}・${c.promptMode === 'tags' ? '用標籤' : '用英文句子'}。有：${yes.join('、') || '無'}。沒有：${no.join('、') || '無'}。`
}
const capsOf = (name: string): ImageCaps | null => eng.imageCaps(name)
const generalChoices = computed(() => names.value.filter((n) => capsOf(n) !== null))
const adultChoices = computed(() => names.value.filter((n) => capsOf(n)?.adult === true))
/** 下拉的選項：目前的值已經不在清單裡（被刪、不收成人）時照樣列出來，免得選單顯示成別的 */
const withCurrent = (list: string[], current: string | undefined): string[] => (current && !list.includes(current) ? [...list, current] : list)
const SCENES_NAME: Record<AutoScenes, string> = { off: '關', adult: '只畫成人場景', all: '每一則' }
const COUNT_NAME: Record<string, string> = { '1': '1 張', '2': '最多 2 張', '3': '最多 3 張', '4': '最多 4 張', length: '照正文長度（約每 400 字一張，最多 4 張）' }

// ---- 每個用途一列：選服務加上狀態（J3）；紀錄插圖可以另外指定（R3） ----
const ROUTE_ROWS = [
  { k: 'general', name: '立繪、一般的圖', hint: '立繪與一般的紀錄插圖走這裡（紀錄插圖另外指定時，只有立繪走這裡）。沒設定時用第一個設定好的來源。' },
  { k: 'scene', name: '紀錄插圖', hint: '一般的紀錄插圖用的服務；沒指定就和立繪一樣。' },
  { k: 'adult', name: '成人場景', hint: '成人的紀錄整則走這裡（包括一般評級的那幾張），選了成人的立繪也是。要選一個收成人內容的服務（OpenAI 圖片不收）。' },
] as const
function routeState(k: 'general' | 'scene' | 'adult'): { ok: boolean; text: string } {
  const r = k === 'adult' ? eng.images.route('adult') : eng.images.route('general', k === 'scene' ? 'scene' : 'portrait')
  if (!r.ok) return { ok: false, text: r.reason }
  return { ok: true, text: `已填，未測連線：${r.name}（${r.caps.adult ? '收成人' : '不收成人'}・${r.caps.promptMode === 'tags' ? '用標籤' : '用英文句子'}）` }
}
/** 一般的路由選到不收成人的服務時提醒一句（ChatGPT 不畫成人場景） */
const noAdultNote = (k: 'general' | 'scene'): boolean => { const r = eng.images.route('general', k === 'scene' ? 'scene' : 'portrait'); return r.ok && !r.caps.adult }
// 預處理與分鏡的文字模型來源（J3）：寫出名字與接不接得上
const textRows = computed(() => (['image_prompt', 'storyboard'] as const).map((task) => {
  const a = eng.images.textSources(false).find((x) => x.task === task)!
  return { task, a, adult: eng.images.textSources(true).find((x) => x.task === task)! }
}))

// ---- 每個來源自己的設定（I4、I6、I7、B3） ----
const writings = computed(() => eng.images.writings())
const writingName = (id: string): string => (id === 'none' ? '不預處理（描述原樣送出）' : writings.value.find((w) => w.id === id)?.name ?? id)
function setWriting(name: string, id: string): void {
  const writing = { ...set.value.writing }
  if (id) writing[name] = id
  else delete writing[name]
  setSettings({ writing })
}
const sizeOf = (s: ImageSource, k: 'portrait' | 'scene', axis: 'w' | 'h'): string => { const v = s.sizes?.[k]?.[axis]; return v === undefined ? '' : String(v) }
/** 寬高兩格一起看：都空是拿掉這一種尺寸；兩個都是正整數才收；只填一個說一聲 */
function setSize(s: ImageSource, k: 'portrait' | 'scene', ev: Event): void {
  const row = (ev.target as HTMLElement).closest('[data-size-row]')
  const [w, h] = Array.from(row?.querySelectorAll('input') ?? []).map((i) => i.value.trim())
  const sizes = { ...(s.sizes ?? {}) }
  if (!w && !h) delete sizes[k]
  else {
    const nw = Number(w), nh = Number(h)
    if (!Number.isInteger(nw) || !Number.isInteger(nh) || nw <= 0 || nh <= 0) return say('寬與高要一起填，而且是正整數。')
    sizes[k] = { w: nw, h: nh }
  }
  patch(s.name, { sizes: Object.keys(sizes).length ? sizes : undefined })
}
const paramOf = (s: ImageSource, k: 'steps' | 'cfg' | 'sampler' | 'scheduler'): string => { const v = s.params?.[k]; return v === undefined ? '' : String(v) }
function setParam(s: ImageSource, k: 'steps' | 'cfg' | 'sampler' | 'scheduler', ev: Event): void {
  const t = val(ev).trim()
  const params: Record<string, unknown> = { ...(s.params ?? {}) }
  if (!t) delete params[k]
  else if (k === 'sampler' || k === 'scheduler') params[k] = t
  else {
    const n = Number(t)
    if (!Number.isFinite(n) || n <= 0) return say('步數與 CFG 要是大於 0 的數字。')
    params[k] = n
  }
  patch(s.name, { params: Object.keys(params).length ? (params as ImageSource['params']) : undefined })
}
const extraText = (s: ImageSource): string => { const e = extraParamsOf(s); return e ? JSON.stringify(e, null, 2) : '' }
function setExtra(s: ImageSource, ev: Event): void {
  const r = parseExtraText(val(ev))
  if (!r.ok) { say(r.reason); (ev.target as HTMLTextAreaElement).value = extraText(s); return }
  const options: Record<string, unknown> = { ...(s.options ?? {}) }
  if (r.value) options.extra = r.value
  else delete options.extra
  patch(s.name, { options: Object.keys(options).length ? options : undefined })
}
/** 這個來源自己的負面、尺寸、步數等、額外參數、寫法全部回到沒設（照提示詞組）；ComfyUI 的設定組不動（在它自己那一塊恢復） */
function resetSource(s: ImageSource): void {
  const options: Record<string, unknown> = { ...(s.options ?? {}) }
  delete options.extra
  if (!patch(s.name, { negative: undefined, sizes: undefined, params: undefined, options: Object.keys(options).length ? options : undefined })) return
  setWriting(s.name, '')
  ui.toast(`「${s.name}」的負面、尺寸、步數、額外參數、寫法恢復預設了。`)
}
const customized = (s: ImageSource): boolean => !!s.negative || !!s.sizes || !!s.params || !!extraParamsOf(s) || s.name in set.value.writing
</script>

<template>
  <div class="ise" data-image-sources>
    <p class="sgrp">生圖來源・{{ sources.length }}／{{ MAX_IMAGE_SOURCES }}<Hint>金鑰只存在這台機器的瀏覽器，不進存檔、不進匯出。提示詞照原樣送出，不另外加、不另外刪詞。ComfyUI 是你自己機器上的服務，不用金鑰（前面加了驗證的代理才填）。</Hint></p>

    <p v-if="sources.length === 0" class="empty-note" data-img-empty>還沒有生圖來源。<Hint>沒有來源時，不會自動畫圖，手動排進佇列的工作會失敗並說明原因；遊戲照樣玩得下去。</Hint></p>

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
        <label :for="`ik-${s.name}`">{{ s.provider === 'comfyui' ? '金鑰（沒加驗證就留空）' : '金鑰' }}<Hint>{{ s.provider === 'comfyui' ? 'ComfyUI 是你自己機器上的服務，一般不用金鑰；只有前面加了需要驗證的代理才填。金鑰只存在這台機器，不進存檔、不進匯出。' : '只存在這台機器，不進存檔、不進匯出。' }}</Hint></label>
        <input :id="`ik-${s.name}`" class="inp" type="password" :value="s.apiKey ?? ''" autocomplete="off" spellcheck="false" data-f="key" @change="patch(s.name, { apiKey: val($event).trim() })">
      </div>
      <div class="f wide">
        <label :for="`iu-${s.name}`">網址<Hint>留空用官方網址。要接代理或相容的服務才填；瀏覽器直接連的服務要允許跨來源請求（CORS）。</Hint></label>
        <input :id="`iu-${s.name}`" class="inp" type="text" :value="s.baseUrl ?? ''" :placeholder="defaultUrl(s.provider)" autocomplete="off" spellcheck="false" data-f="baseUrl" @change="patch(s.name, { baseUrl: val($event).trim() })">
      </div>
      <p class="caps wide" data-caps>{{ capsLine(capsOf(s.name)) }}</p>
      <div class="f wide" data-source-writing>
        <label :for="`iw-${s.name}`">預處理的寫法<Hint>預處理把人物資料組成的描述改寫成這個服務吃的樣子：Danbooru 標籤、英文句子、JSON、MOSS 版面，或你自己寫的（AI 工坊的「生圖」分頁管理）。選「不預處理」時描述原樣送出，不問 AI。沒選時：OpenAI 圖片不預處理、標籤模式用 Danbooru、句子模式用英文句子。</Hint></label>
        <select :id="`iw-${s.name}`" class="inp" :value="set.writing[s.name] ?? ''" data-f="writing" @change="setWriting(s.name, val($event))">
          <option value="">照服務的預設（現在是：{{ writingName(eng.images.writingOf(s.name)) }}）</option>
          <option value="none">不預處理（描述原樣送出）</option>
          <option v-for="w in writings" :key="w.id" :value="w.id">{{ w.name }}</option>
        </select>
      </div>
      <div class="f wide" data-source-negative>
        <label :for="`ing-${s.name}`">這個服務自己的負面提示詞<Hint>接在提示詞組的負面（一般或成人那一組）後面，再接這一張自己加的。沒填就只有提示詞組的。這個服務不收負面時引擎會拿掉。</Hint></label>
        <textarea :id="`ing-${s.name}`" class="inp" rows="2" :value="s.negative ?? ''" spellcheck="false" data-f="negative" @change="patch(s.name, { negative: val($event) })" />
      </div>
      <div class="f wide" data-source-sizes>
        <label>這個服務的尺寸（立繪、插圖各一組）<Hint>沒填照提示詞組的尺寸；服務不支援的尺寸，引擎取最接近的並提醒。寬與高要一起填。</Hint></label>
        <div v-for="k in (['portrait', 'scene'] as const)" :key="k" class="size-row" data-size-row :data-size="k">
          <span class="nm2">{{ k === 'portrait' ? '立繪' : '插圖' }}</span>
          <input class="inp num" type="number" min="1" step="1" :value="sizeOf(s, k, 'w')" :aria-label="`${s.name}的${k === 'portrait' ? '立繪' : '插圖'}寬`" placeholder="寬" :data-f="`${k}-w`" @change="setSize(s, k, $event)">
          <span>×</span>
          <input class="inp num" type="number" min="1" step="1" :value="sizeOf(s, k, 'h')" :aria-label="`${s.name}的${k === 'portrait' ? '立繪' : '插圖'}高`" placeholder="高" :data-f="`${k}-h`" @change="setSize(s, k, $event)">
        </div>
      </div>
      <div class="f" data-source-params>
        <label>步數、CFG<Hint>這個服務預設的步數與 CFG；沒填用服務自己的預設。照服務的範圍夾；不支援的欄位引擎會拿掉。</Hint></label>
        <div class="size-row"><input class="inp num" type="number" min="1" step="1" :value="paramOf(s, 'steps')" :aria-label="`${s.name}的步數`" placeholder="步數" data-f="steps" @change="setParam(s, 'steps', $event)"><input class="inp num" type="number" min="0" step="0.5" :value="paramOf(s, 'cfg')" :aria-label="`${s.name}的 CFG`" placeholder="CFG" data-f="cfg" @change="setParam(s, 'cfg', $event)"></div>
      </div>
      <div class="f">
        <label>取樣器、排程<Hint>沒填用服務自己的預設。名字要是這個服務認得的，不然引擎會拿掉並提醒。</Hint></label>
        <div class="size-row"><input class="inp" type="text" :value="paramOf(s, 'sampler')" :list="`sd-${s.name}`" :aria-label="`${s.name}的取樣器`" placeholder="取樣器" autocomplete="off" spellcheck="false" data-f="sampler" @change="setParam(s, 'sampler', $event)"><input class="inp" type="text" :value="paramOf(s, 'scheduler')" :list="`sc-${s.name}`" :aria-label="`${s.name}的排程`" placeholder="排程" autocomplete="off" spellcheck="false" data-f="scheduler" @change="setParam(s, 'scheduler', $event)"></div>
        <datalist :id="`sd-${s.name}`"><option v-for="x in capsOf(s.name)?.samplers ?? []" :key="x" :value="x" /></datalist>
        <datalist :id="`sc-${s.name}`"><option v-for="x in capsOf(s.name)?.schedulers ?? []" :key="x" :value="x" /></datalist>
      </div>
      <div v-if="s.provider !== 'comfyui'" class="f wide" data-source-extra>
        <label :for="`ie-${s.name}`">額外參數（JSON）<Hint>併進送給這個服務的請求本文（NovelAI 併進 parameters；OpenAI 圖片併進請求本文）。要是一個 JSON 物件；裡面寫什麼原樣送，不檢查。</Hint></label>
        <textarea :id="`ie-${s.name}`" class="inp mono" rows="3" :value="extraText(s)" spellcheck="false" placeholder="{ }" data-f="extra" @change="setExtra(s, $event)" />
      </div>
      <p v-if="s.provider === 'comfyui'" class="caps wide" data-two-layers>
        ComfyUI 的負面與尺寸有兩層：<b>服務這一層</b>（上面的負面、尺寸、步數）與<b>設定組</b>（下面每個設定組的前綴、負面、寬高）。
        負面：遊戲的（提示詞組的一般或成人那一組、接服務這一層的、再接這一張自己加的）和設定組的接在一起一起送，設定組的在前，兩段一樣只留一段。
        尺寸：設定組填了寬高（立繪、插圖各一組）就照設定組的，那一種的能力表只剩這一個尺寸；沒填的那一種照服務這一層的，再沒有照提示詞組的。
        要立繪與插圖不同的尺寸，用設定組的兩組，或不填設定組、只填服務這一層的兩組。
      </p>
      <ComfyPanel v-if="s.provider === 'comfyui'" :source="s" @options="patch(s.name, { options: $event as unknown as Record<string, unknown> })" />
      <div class="acts wide">
        <button type="button" class="btn sm" :class="{ 'is-unavailable': !customized(s) }" :aria-disabled="!customized(s) || undefined" data-reset-source @click="customized(s) && resetSource(s)">恢復預設</button>
        <button type="button" class="btn sm ghost" data-remove-image-source @click="remove(s.name)">刪除</button>
      </div>
    </article>

    <div class="go">
      <ReasonButton free sm :reason="full ? `最多 ${MAX_IMAGE_SOURCES} 個生圖來源。` : null" @go="add"><span data-add-image-source>新增生圖來源</span></ReasonButton>
    </div>

    <p class="sgrp">用途與服務<Hint>每個用途各選一個生圖來源，後面只寫設定有沒有填好（「已填，未測連線」）；金鑰對不對、服務有沒有開，要真的畫一張才知道。生圖沒有備用服務，服務失敗就是失敗。成人的紀錄整則走「成人場景」那一個（包括一般評級的幾張）；成人場景沒有設定好時，那一則整則不畫並說明原因。</Hint></p>
    <div class="routes" data-image-routes>
      <div v-for="r in ROUTE_ROWS" :key="r.k" class="route" :data-route="r.k">
        <span class="nm">{{ r.name }}<Hint>{{ r.hint }}</Hint></span>
        <div class="route-sel">
          <select v-if="r.k === 'adult'" class="inp" :value="set.route.adult ?? ''" aria-label="成人場景的生圖來源" data-route-adult @change="setRoute('adult', val($event))">
            <option value="">沒有設定</option>
            <option v-for="n in withCurrent(adultChoices, set.route.adult)" :key="n" :value="n">{{ n }}{{ capsOf(n)?.adult === false || capsOf(n) === null ? '（不收成人）' : '' }}</option>
          </select>
          <select v-else-if="r.k === 'scene'" class="inp" :value="set.route.scene ?? ''" aria-label="紀錄插圖的生圖來源" data-route-scene @change="setRoute('scene', val($event))">
            <option value="">和立繪一樣</option>
            <option v-for="n in withCurrent(generalChoices, set.route.scene)" :key="n" :value="n">{{ n }}</option>
          </select>
          <select v-else class="inp" :value="set.route.general ?? ''" aria-label="一般的生圖來源" data-route-general @change="setRoute('general', val($event))">
            <option value="">第一個設定好的</option>
            <option v-for="n in withCurrent(generalChoices, set.route.general)" :key="n" :value="n">{{ n }}</option>
          </select>
          <span class="route-st" :class="{ bad: !routeState(r.k).ok }" :data-route-state="r.k">{{ routeState(r.k).ok ? '○ ' : '✗ ' }}{{ routeState(r.k).text }}</span>
          <span v-if="r.k !== 'adult' && noAdultNote(r.k)" class="img-note" data-no-adult-note>這個服務不收成人內容；成人的紀錄不走這裡，要在「成人場景」另外選。</span>
        </div>
      </div>
    </div>

    <p class="sgrp">文字模型的來源<Hint>預處理與整理分鏡要問文字模型；它們的來源在 AI 工坊「模型與路由」裡改（成人的紀錄用設定「成人路由」的「成人的圖像」）。AI 全關時立繪照規則組、紀錄插圖不畫。</Hint></p>
    <div class="routes" data-text-sources>
      <div v-for="t in textRows" :key="t.task" class="route" :data-text-source="t.task">
        <span class="nm">{{ t.task === 'storyboard' ? '整理分鏡' : '預處理' }}</span>
        <div class="route-sel">
          <span class="route-st" :class="{ bad: !t.a.ok }" data-text-state>{{ t.a.ok ? '✓' : '✗' }} 一般：{{ t.a.name || '（沒有來源）' }}{{ t.a.ok ? '' : '（還沒設定好，或 AI 全關）' }}</span>
          <span class="route-st" :class="{ bad: !t.adult.ok }" data-text-state-adult>{{ t.adult.ok ? '✓' : '✗' }} 成人：{{ t.adult.name || '（沒有來源）' }}{{ t.adult.ok ? '' : '（還沒設定好，或 AI 全關）' }}</span>
        </div>
      </div>
    </div>

    <p class="sgrp">自動畫圖<Hint>自動畫圖會花你的錢或算力，所以預設全關。讀檔之後上次沒畫完的工作會暫停，不會自己續跑。</Hint></p>
    <div class="grid2">
      <div class="srow"><span class="nm2">第一次和 NPC 產生關係時，自動畫對方的立繪<Hint>認識、雇用、入隊、店主、俘虜：這個人第一次出現在人際關係裡的那一則紀錄。主角不畫、已經有立繪的不畫。自動畫立繪開著而 NPC 的性別變了時，會自己重畫一張新的（舊的退成舊版）。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="set.auto.portrait" aria-label="自動畫立繪" :class="{ on: set.auto.portrait }" data-auto-portrait @click="setAuto({ portrait: !set.auto.portrait })" /></div>
      <div class="srow"><span class="nm2">紀錄的插圖<Hint>關／只畫成人場景／每一則：正文第一次寫完才畫（重寫不畫）；已經有圖、正在畫、AI 全關、分鏡的文字來源沒設定好、成人場景沒有成人的生圖服務時，安靜地不畫。續寫之後只補續寫的段落。日誌的「插圖」按鈕照同樣的張數，不另外問。</Hint></span>
        <select class="inp" :value="set.auto.scenes" aria-label="自動插圖" data-auto-scenes @change="setAuto({ scenes: val($event) as AutoScenes })">
          <option v-for="a in AUTO_SCENES" :key="a" :value="a">{{ SCENES_NAME[a] }}</option>
        </select></div>
      <div class="srow"><span class="nm2">一則畫幾張<Hint>{{ AUTO_COUNT_RANGE[0] }} 張，或 AI 在 {{ AUTO_COUNT_RANGE[1] }} 張以內挑，或照正文長度（約每 400 字一張，最多 {{ AUTO_COUNT_RANGE[1] }} 張）。自動插圖與日誌的「插圖」按鈕都照這個。這是上限：AI 可以挑少一點。</Hint></span>
        <select class="inp" :value="String(set.auto.count)" aria-label="一則畫幾張" data-auto-count @change="setAuto({ count: val($event) === 'length' ? 'length' : Number(val($event)) })">
          <option v-for="n in AUTO_COUNT_RANGE[1]" :key="n" :value="String(n)">{{ COUNT_NAME[String(n)] }}</option>
          <option value="length">{{ COUNT_NAME.length }}</option>
        </select></div>
      <div class="srow"><span class="nm2">預處理完先等我確認<Hint>進階：每一張送出之前先停下來，讓你看過、改過再送。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="set.review" aria-label="預處理完先等我確認" :class="{ on: set.review }" data-review @click="setSettings({ review: !set.review })" /></div>
    </div>

    <p class="sgrp">版本與存放<Hint>圖存在這個瀏覽器裡，預設不進存檔；匯出存檔時可以勾「帶圖」，匯入時再選要不要還原。超過總量上限時從最舊的、不是目前那一版的開始刪。</Hint></p>
    <div class="grid2">
      <div class="srow"><span class="nm2">一張圖最多留幾版<Hint>{{ MAX_VERSIONS_RANGE[0] }}～{{ MAX_VERSIONS_RANGE[1] }}；目前那一版不會被刪。</Hint></span>
        <input type="number" class="inp num" :min="MAX_VERSIONS_RANGE[0]" :max="MAX_VERSIONS_RANGE[1]" step="1" :value="set.maxVersions" aria-label="最多留幾版" data-max-versions @change="setSettings({ maxVersions: numOf($event) ?? set.maxVersions })"></div>
      <div class="srow"><span class="nm2">每個服務同時畫幾張<Hint>{{ PER_SOURCE_RANGE[0] }}～{{ PER_SOURCE_RANGE[1] }}，預設 1（照 ElondiaRPG 每個服務一次一張）；再受服務自己的上限限制（NovelAI 一次一張）。</Hint></span>
        <input type="number" class="inp num" :min="PER_SOURCE_RANGE[0]" :max="PER_SOURCE_RANGE[1]" step="1" :value="set.perSource" aria-label="每個服務同時畫幾張" data-per-source @change="setSettings({ perSource: numOf($event) ?? set.perSource })"></div>
      <div class="srow"><span class="nm2">同時送出幾張<Hint>{{ CONCURRENCY_RANGE[0] }}～{{ CONCURRENCY_RANGE[1] }}；整個佇列同時送出的上限。每個服務還有自己的上限。</Hint></span>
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
.route .nm { font-weight: 800; font-size: var(--fs-ui); display: flex; align-items: center; gap: var(--space-2); }
.route-sel { display: grid; gap: var(--space-2); min-width: 0; }
.route-st { font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.route-st.bad { color: var(--warn); }
.size-row { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.size-row .inp { width: 7em; flex: 0 1 auto; }
.size-row .nm2 { font-size: var(--fs-sm); font-weight: 800; min-width: 3em; }
.mono { font-family: var(--mono); }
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
