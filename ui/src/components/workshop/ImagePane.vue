<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import type { ImagePreview, ImageTagRule, ImageTweak, ImageStyle, ImageWriting } from '@engine/src'
import { BUILTIN_WRITINGS, IMAGE_H5_RULE, TEMPLATE_CODES, WRITING_OUTPUTS } from '@engine/src'
import Hint from '../Hint.vue'
import ImageQueuePanel from '../image/ImageQueuePanel.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useWorkshop } from '../../stores/workshop'
import { CELLS, changedCells, hasCell, patchCell, resetCells, type ImageCell } from '../../lib/imagePromptEdit'

/**
 * 生圖分頁（PROMPTS 第 10 節、UI 15.4）：預處理與分鏡的規則（連到任務頁的那兩個任務）、畫風、標籤對照、負面提示詞、微調的預設、尺寸、路由（唯讀）、
 * 「用主角試預處理」、佇列。改的格子寫進這一組提示詞的 image 那一塊（草稿，按上面的「存下來」才生效；只寫和預設不一樣的格子）；
 * 預設是引擎清過的資料預設（engine/data/image）。組提示詞、預處理、路由、佇列都是引擎的：這裡只顯示與轉呼叫，不檢查任何詞、不鎖任何欄位。
 */
const eng = useEngine()
const ui = useUi()
const ws = useWorkshop()

const raw = computed(() => ws.draft.image)
const cur = computed(() => eng.images.cleaned(raw.value))
const dflt = computed(() => eng.images.defaults())
const changed = computed(() => new Set(changedCells(raw.value)))
const mark = (c: ImageCell): boolean => changed.value.has(c)

/** 寫回草稿。全部回到預設時：存過 image 的組寫成空物件（引擎只在有 image 這一塊時才換提示詞，空的會讓它回到預設），沒存過的拿掉這一塊 */
function write(next: Record<string, unknown> | undefined): void {
  ws.edit((s) => { const n = { ...s }; if (next) n.image = next; else if (ws.saved.image !== undefined) n.image = {}; else delete n.image; return n })
}
function set(cell: ImageCell, value: unknown): void { write(patchCell(raw.value, dflt.value, cell, value)) }
function reset(cell: ImageCell): void { set(cell, cellValue(dflt.value, cell)) }
function resetAll(): void {
  write(resetCells(raw.value))
  ui.toast('生圖恢復預設了（記得按「存下來」）。')
}
function cellValue(p: unknown, cell: ImageCell): unknown {
  let v: unknown = p
  for (const k of cell.split('.')) v = (v as Record<string, unknown> | undefined)?.[k]
  return v
}
const anyChanged = computed(() => CELLS.some((c) => hasCell(raw.value, c)))

// ---- 畫風 ----
function setStyle(i: number, patch: Partial<ImageStyle>): void { set('styles', cur.value.styles.map((s, k) => (k === i ? { ...s, ...patch } : s))) }
function addStyle(): void {
  const ids = new Set(cur.value.styles.map((s) => s.id))
  let n = cur.value.styles.length + 1
  while (ids.has(`style_${n}`)) n++
  set('styles', [...cur.value.styles, { id: `style_${n}`, name: '新的畫風', text: '' }])
}
function removeStyle(i: number): void {
  if (cur.value.styles.length <= 1) { ui.toast('至少要留一種畫風。', 'warn'); return }
  const gone = cur.value.styles[i]!
  const rest = cur.value.styles.filter((_, k) => k !== i)
  set('styles', rest)
  if (cur.value.style === gone.id) set('style', rest[0]!.id)
}

// ---- 標籤對照 ----
const filter = ref('')
const open = reactive<Record<string, boolean>>({})
const factKeys = computed(() => Object.keys(cur.value.tags.facts).filter((k) => !filter.value.trim() || k.includes(filter.value.trim()) || JSON.stringify(cur.value.tags.facts[k]).includes(filter.value.trim())))
function setFacts(next: Record<string, ImageTagRule>): void { set('tags.facts', next) }
function patchRule(key: string, rule: ImageTagRule): void { setFacts({ ...cur.value.tags.facts, [key]: rule }) }
function setAny(key: string, v: string): void { patchRule(key, { ...cur.value.tags.facts[key]!, any: v }) }
function setValue(key: string, val: string, tag: string): void {
  const r = cur.value.tags.facts[key]!
  patchRule(key, { ...r, values: { ...(r.values ?? {}), [val]: tag } })
}
function renameValue(key: string, from: string, to: string): void {
  const r = cur.value.tags.facts[key]!
  if (!to || to === from) return
  const values = Object.fromEntries(Object.entries(r.values ?? {}).map(([k, v]) => [k === from ? to : k, v]))
  patchRule(key, { ...r, values })
}
function removeValue(key: string, val: string): void {
  const r = cur.value.tags.facts[key]!
  const values = { ...(r.values ?? {}) }
  delete values[val]
  patchRule(key, { ...r, values })
}
function removeKey(key: string): void { const f = { ...cur.value.tags.facts }; delete f[key]; setFacts(f) }
const newKey = ref('')
function addKey(): void {
  const k = newKey.value.trim()
  if (!k) return
  if (cur.value.tags.facts[k]) { ui.toast('這個鍵已經有了。', 'warn'); return }
  setFacts({ ...cur.value.tags.facts, [k]: { any: '' } })
  open[k] = true
  newKey.value = ''
}
const newVal = reactive<Record<string, string>>({})
function addValue(key: string): void {
  const v = (newVal[key] ?? '').trim()
  if (!v) return
  setValue(key, v, '')
  newVal[key] = ''
}
function setAge(i: number, patch: { min?: number; tags?: string }): void { set('tags.age', cur.value.tags.age.map((b, k) => (k === i ? { ...b, ...patch } : b))) }
// 年齡段要 18 以上（H5，引擎的既有限制）：低於 18 的段引擎照舊丟掉、那一列會消失；這裡只在輸入當下與草稿裡還留著低於 18 的段時說一句，不擋、不改、不刪
const AGE_NOTE = '年齡段要 18 以上，低於 18 的不會存下來。'
const MIN_AGE_BAND = 18 // 只用來決定要不要說那一句；收不收是引擎的（tags.age 的清理）
const belowBand = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v < MIN_AGE_BAND
const ageTyping = ref(false)
const ageNote = computed(() => {
  if (ageTyping.value) return true
  const age = (raw.value as { tags?: { age?: unknown } } | undefined)?.tags?.age
  return Array.isArray(age) && age.some((b) => belowBand((b as { min?: unknown } | null)?.min))
})
const onAgeInput = (e: Event): void => { const t = (e.target as HTMLInputElement).value; ageTyping.value = t !== '' && belowBand(Number(t)) }
const onAgeChange = (i: number, e: Event): void => { ageTyping.value = false; setAge(i, { min: num(e) }) }
const addAge = (): void => set('tags.age', [...cur.value.tags.age, { min: 18, tags: '' }])
const removeAge = (i: number): void => set('tags.age', cur.value.tags.age.filter((_, k) => k !== i))
function setPlace(key: string, tag: string): void { set('tags.places', { ...cur.value.tags.places, [key]: tag }) }
function removePlace(key: string): void { const p = { ...cur.value.tags.places }; delete p[key]; set('tags.places', p) }
const newPlace = ref('')
function addPlace(): void { const k = newPlace.value.trim(); if (!k) return; setPlace(k, ''); newPlace.value = '' }

// ---- 微調的預設 ----
function setTweak(i: number, patch: Partial<ImageTweak>): void { set('tweaks', cur.value.tweaks.map((t, k) => (k === i ? { ...t, ...patch } : t))) }
function addTweak(): void {
  const ids = new Set(cur.value.tweaks.map((t) => t.id))
  let n = cur.value.tweaks.length + 1
  while (ids.has(`tweak_${n}`)) n++
  set('tweaks', [...cur.value.tweaks, { id: `tweak_${n}`, name: '新的預設', text: '', strength: 0.5 }])
}
const removeTweak = (i: number): void => set('tweaks', cur.value.tweaks.filter((_, k) => k !== i))
/** 「負面」沒寫就是沒有；「插圖也給」沒勾就只給立繪 */
function setTweakNegative(i: number, v: string): void { const t = { ...cur.value.tweaks[i]! }; if (v.trim()) t.negative = v; else delete t.negative; set('tweaks', cur.value.tweaks.map((x, k) => (k === i ? t : x))) }
function setTweakScene(i: number, on: boolean): void { const t = { ...cur.value.tweaks[i]! }; if (on) t.scene = true; else delete t.scene; set('tweaks', cur.value.tweaks.map((x, k) => (k === i ? t : x))) }

// ---- 立繪的描述模板（I2）與預處理的寫法（B3） ----
const CODE_TEXT: Record<string, string> = {
  name: '名字', gender: '性別', race: '種族', role: '職業', level: '等級', appearance: '外貌', text: '人物資料的描述', cyberware: '義體', gear: '裝備與穿著', tattoos: '刺青與印記',
  personality: '個性', allure: '氣質', background: '背景', other: '其他', tags: '標籤對照的摘錄', composition: '構圖', style: '畫風',
}
const OUTPUT_TEXT: Record<string, string> = { tags: '標籤', text: '一段文字', layout: 'MOSS 版面（JSON）' }
function setWriting(i: number, patch: Partial<ImageWriting>): void { set('writings', cur.value.writings.map((w, k) => (k === i ? { ...w, ...patch } : w))) }
function newWritingId(base: string): string {
  const taken = new Set([...BUILTIN_WRITINGS, ...cur.value.writings].map((w) => w.id))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}_${n}`)) n++
  return `${base}_${n}`
}
function addWriting(from?: ImageWriting): void {
  const w: ImageWriting = from
    ? { id: newWritingId(`${from.id}_copy`), name: `${from.name}（複製）`, instructions: from.instructions, output: from.output }
    : { id: newWritingId('writing'), name: '新的寫法', instructions: '', output: 'tags' }
  set('writings', [...cur.value.writings, w])
}
const removeWriting = (i: number): void => set('writings', cur.value.writings.filter((_, k) => k !== i))
const num = (e: Event): number => Number((e.target as HTMLInputElement).value)

// ---- 路由（唯讀）：引擎照設定回答 ----
const routes = computed(() => [
  { k: 'general', label: '一般（立繪）', r: eng.images.route('general') },
  { k: 'scene', label: '一般的紀錄插圖', r: eng.images.route('general', 'scene') },
  { k: 'adult', label: '成人（成人的紀錄整則、選了成人的立繪）', r: eng.images.route('adult') },
])
const ROUTE_RULES = [
  { what: '一般的紀錄', route: '「紀錄插圖」指定的服務，沒指定和立繪一樣' },
  { what: '立繪', route: '一般；選了成人的立繪走成人' },
  { what: '成人的紀錄（成人場景、成人的描寫）', route: '整則走成人路由，標籤照場景紀錄的體位與連接；成人路由沒設定好時整則不畫並說明原因' },
]

// ---- 用主角試預處理（只組提示詞，不送生圖）----
const trial = reactive<{ busy: boolean; adult: boolean; result: ImagePreview | null }>({ busy: false, adult: false, result: null })
let abort: AbortController | null = null
async function runTrial(): Promise<void> {
  const pc = eng.state.pc
  if (!pc) { ui.toast('還沒有主角，先開一局。', 'warn'); return }
  abort = new AbortController()
  trial.busy = true
  trial.result = null
  try { trial.result = await eng.images.preview({ kind: 'portrait', subject: { kind: 'player', id: pc }, ...(trial.adult ? { adult: true } : {}) }, abort.signal) }
  catch (e) { trial.result = { ok: false, reason: (e as Error).message } }
  finally { trial.busy = false; abort = null }
}
function cancelTrial(): void { abort?.abort() }
onBeforeUnmount(cancelTrial)
const paramsText = (p: Record<string, unknown>): string => Object.entries(p).map(([k, v]) => `${k} ${String(v)}`).join('・')
const toTask = (key: string): void => ws.selectTask(key)
</script>

<template>
<div data-image-pane>
  <h3>生圖<Hint title="生圖">立繪與紀錄插圖的提示詞怎麼組、怎麼送。改的格子寫進這一組提示詞，按上面的「存下來」才生效；沒改的格子用預設。介面本身的美術不畫露骨的圖；這一頁只管玩家自己用生圖產生的紀錄插圖與立繪。</Hint>
    <button type="button" class="btn sm" :class="{ 'is-unavailable': !anyChanged }" :aria-disabled="!anyChanged || undefined" data-reset-all @click="anyChanged && resetAll()">全部恢復預設</button>
  </h3>

  <p class="setgrp">預處理與分鏡<Hint>規則是兩個 AI 任務（image_prompt、storyboard），在任務頁和其他任務一起改。最後一句由引擎固定接上，不在任何段落底下，沒有開關。</Hint></p>
  <div class="kv"><span>預處理（image_prompt）</span><button type="button" class="btn sm" data-goto-task="image_prompt" @click="toTask('image_prompt')">到任務頁改規則</button></div>
  <div class="kv"><span>分鏡（storyboard）</span><button type="button" class="btn sm" data-goto-task="storyboard" @click="toTask('storyboard')">到任務頁改規則</button></div>
  <div class="locked" data-h5><b>{{ IMAGE_H5_RULE }}</b><span class="k">引擎固定接在兩個任務的規則最後，沒有開關</span></div>

  <p class="setgrp" data-sec="styles">畫風預設<span v-if="mark('style') || mark('styles')" class="tag" data-changed>改過</span></p>
  <div v-for="(s, i) in cur.styles" :key="s.id" class="img-style" :class="{ on: cur.style === s.id }" :data-style="s.id">
    <div class="img-style-head">
      <button type="button" class="btn sm" :class="{ pri: cur.style === s.id }" :aria-pressed="cur.style === s.id" :data-pick-style="s.id" @click="set('style', s.id)">{{ cur.style === s.id ? '目前用這個' : '改用這個' }}</button>
      <input :value="s.name" class="inp" :aria-label="`${s.id}的名字`" @change="setStyle(i, { name: ($event.target as HTMLInputElement).value })">
      <button type="button" class="btn sm" :data-remove-style="s.id" @click="removeStyle(i)">刪除</button>
    </div>
    <textarea :value="s.text" class="inp" rows="2" :aria-label="`${s.name}的標籤`" @change="setStyle(i, { text: ($event.target as HTMLTextAreaElement).value })" />
  </div>
  <div class="go"><button type="button" class="btn sm" data-add-style @click="addStyle">新增畫風</button><button v-if="mark('style') || mark('styles')" type="button" class="btn sm" @click="reset('styles'); reset('style')">恢復預設</button></div>

  <p class="setgrp" data-sec="tags">標籤對照<span v-if="mark('tags.facts')" class="tag" data-changed>改過</span><Hint>人物資料的事實（look.body、義體、獸化、服裝的風格……）對應到生圖的標籤。「同一串」每個值都用這一串（{v} 換成值）；「照值換」每個值各一串。內容篩選關掉的題材的標籤不出現。</Hint></p>
  <div class="go"><input v-model="filter" class="inp" placeholder="找一個鍵或標籤" aria-label="找標籤對照" data-tag-filter><button v-if="mark('tags.facts')" type="button" class="btn sm" @click="reset('tags.facts')">恢復預設</button></div>
  <div v-for="k in factKeys" :key="k" class="img-fact" :data-fact="k">
    <button type="button" class="img-fact-head" :aria-expanded="!!open[k]" @click="open[k] = !open[k]"><b class="mono">{{ k }}</b><small v-if="cur.tags.facts[k]!.topic" class="k">題材 {{ cur.tags.facts[k]!.topic }}</small><small class="k">{{ cur.tags.facts[k]!.values ? `${Object.keys(cur.tags.facts[k]!.values!).length} 個值` : '同一串' }}</small><span aria-hidden="true">{{ open[k] ? '▾' : '▸' }}</span></button>
    <div v-if="open[k]" class="img-fact-body">
      <label v-if="cur.tags.facts[k]!.any !== undefined" class="fld"><span>同一串（{v} 換成值）</span><input :value="cur.tags.facts[k]!.any" class="inp" :aria-label="`${k}的標籤`" @change="setAny(k, ($event.target as HTMLInputElement).value)"></label>
      <div v-for="(tag, val) in cur.tags.facts[k]!.values ?? {}" :key="val" class="setrow">
        <input :value="val" class="inp nm" :aria-label="`${k}的值`" @change="renameValue(k, val as string, ($event.target as HTMLInputElement).value.trim())">
        <input :value="tag" class="inp" :aria-label="`${k}：${val}的標籤`" @change="setValue(k, val as string, ($event.target as HTMLInputElement).value)">
        <button type="button" class="btn sm" @click="removeValue(k, val as string)">刪</button>
      </div>
      <div class="go"><input v-model="newVal[k]" class="inp" placeholder="新增一個值" :aria-label="`${k}新增一個值`" @keydown.enter="addValue(k)"><button type="button" class="btn sm" @click="addValue(k)">加</button><button type="button" class="btn sm" @click="removeKey(k)">刪掉這個鍵</button></div>
    </div>
  </div>
  <p v-if="factKeys.length === 0" class="empty-note">沒有符合的鍵。</p>
  <div class="go"><input v-model="newKey" class="inp" placeholder="新增一個事實的鍵（例：look.body.hair）" aria-label="新增事實的鍵" @keydown.enter="addKey"><button type="button" class="btn sm" data-add-key @click="addKey">新增鍵</button></div>

  <p class="setgrp">固定接上的標籤<Hint>照人物資料固定接在人物的提示詞後面，不靠預處理。年齡段是「年齡在 min 以上時接」；引擎只收它認得的段。</Hint></p>
  <label class="fld"><span>成年的體型<span v-if="mark('tags.body')" class="tag">改過</span></span><input :value="cur.tags.body" class="inp" data-body @change="set('tags.body', ($event.target as HTMLInputElement).value)"></label>
  <div v-for="(b, i) in cur.tags.age" :key="i" class="setrow" data-age-band>
    <input :value="b.min" type="number" class="inp nm" :aria-label="`年齡段 ${i + 1} 的起點`" @input="onAgeInput" @change="onAgeChange(i, $event)">
    <input :value="b.tags" class="inp" :aria-label="`年齡段 ${i + 1} 的標籤`" @change="setAge(i, { tags: ($event.target as HTMLInputElement).value })">
    <button type="button" class="btn sm" @click="removeAge(i)">刪</button>
  </div>
  <p v-if="ageNote" class="k warn-t" role="status" data-age-note>{{ AGE_NOTE }}</p>
  <div class="go"><button type="button" class="btn sm" data-add-age @click="addAge">新增年齡段</button></div>
  <label class="fld"><span>第一人稱鏡頭<span v-if="mark('tags.pov')" class="tag">改過</span></span><input :value="cur.tags.pov" class="inp" @change="set('tags.pov', ($event.target as HTMLInputElement).value)"></label>
  <label class="fld"><span>地點沒有對到時的場景<span v-if="mark('tags.place')" class="tag">改過</span></span><input :value="cur.tags.place" class="inp" @change="set('tags.place', ($event.target as HTMLInputElement).value)"></label>
  <p class="setgrp">地點的標籤<span v-if="mark('tags.places')" class="tag">改過</span><Hint>鍵是設施、街區、行政區的 id。</Hint></p>
  <div v-for="(tag, k) in cur.tags.places" :key="k" class="setrow"><span class="nm mono">{{ k }}</span><input :value="tag" class="inp" :aria-label="`${k}的標籤`" @change="setPlace(k as string, ($event.target as HTMLInputElement).value)"><button type="button" class="btn sm" @click="removePlace(k as string)">刪</button></div>
  <div class="go"><input v-model="newPlace" class="inp" placeholder="新增一個地點 id" aria-label="新增地點" @keydown.enter="addPlace"><button type="button" class="btn sm" @click="addPlace">加</button></div>

  <p class="setgrp" data-sec="negative">負面提示詞<Hint>一般與成人各一組，預設只有畫質類的詞。這一張自己加的負面可以在圖的「進階」加減。這裡不檢查、不鎖任何詞。</Hint></p>
  <label class="fld"><span>一般<span v-if="mark('negative.general')" class="tag">改過</span></span><textarea :value="cur.negative.general" class="inp" rows="2" data-negative-general @change="set('negative.general', ($event.target as HTMLTextAreaElement).value)" /></label>
  <label class="fld"><span>成人<span v-if="mark('negative.adult')" class="tag">改過</span></span><textarea :value="cur.negative.adult" class="inp" rows="2" data-negative-adult @change="set('negative.adult', ($event.target as HTMLTextAreaElement).value)" /></label>

  <p class="setgrp" data-sec="tweaks">微調的預設<span v-if="mark('tweaks')" class="tag" data-changed>改過</span><Hint>生成之後套在圖上的預設：用圖生圖，強度 0～1；服務不支援圖生圖就不顯示。「自己寫一句」的句子留空，由玩家填。</Hint></p>
  <div v-for="(t, i) in cur.tweaks" :key="t.id" class="img-tweak" :data-tweak="t.id">
    <input :value="t.name" class="inp" :aria-label="`${t.id}的名字`" @change="setTweak(i, { name: ($event.target as HTMLInputElement).value })">
    <input :value="t.text" class="inp" :aria-label="`${t.name}的句子`" placeholder="接在正向後面的一句" @change="setTweak(i, { text: ($event.target as HTMLInputElement).value })">
    <label class="img-str"><span>強度</span><input :value="t.strength" type="number" min="0" max="1" step="0.05" class="inp" :aria-label="`${t.name}的強度`" @change="setTweak(i, { strength: num($event) })"></label>
    <button type="button" class="btn sm" @click="removeTweak(i)">刪</button>
    <input :value="t.negative ?? ''" class="inp img-tweak-neg" :aria-label="`${t.name}另外加的負面`" placeholder="這個預設另外加的負面（選填）" :data-tweak-negative="t.id" @change="setTweakNegative(i, ($event.target as HTMLInputElement).value)">
    <label class="img-chk"><input type="checkbox" :checked="t.scene === true" :data-tweak-scene="t.id" @change="setTweakScene(i, ($event.target as HTMLInputElement).checked)">插圖也給</label>
  </div>
  <div class="go"><button type="button" class="btn sm" @click="addTweak">新增預設</button><button v-if="mark('tweaks')" type="button" class="btn sm" @click="reset('tweaks')">恢復預設</button></div>

  <p class="setgrp" data-sec="template">立繪的描述模板<span v-if="mark('template')" class="tag" data-changed>改過</span><Hint>立繪先照這份模板把人物資料組成「角色形象描述」，再照每個生圖服務選的寫法交給 AI 改寫。<code>{代號}</code>會換成人物資料的值；一行裡的代號全是空的，那一行整行拿掉。模板沒有 <code>{composition}</code> 而需要拉遠時，寫死的 upper body 會換成需要的構圖。</Hint></p>
  <textarea :value="cur.template" class="inp" rows="12" aria-label="立繪的描述模板" data-template @change="set('template', ($event.target as HTMLTextAreaElement).value)" />
  <p class="note" data-template-codes>可以用的代號：<span v-for="c in TEMPLATE_CODES" :key="c" class="mono" :data-code="c">{{ '{' + c + '}' }}（{{ CODE_TEXT[c] ?? c }}）　</span></p>
  <div class="go"><button v-if="mark('template')" type="button" class="btn sm" data-template-reset @click="reset('template')">恢復預設</button></div>

  <p class="setgrp" data-sec="writings">預處理的寫法<span v-if="mark('writings')" class="tag" data-changed>改過</span><Hint>每個生圖來源各選一種寫法（設定的「生圖來源」頁）：不預處理、Danbooru 標籤、英文句子、JSON、MOSS 版面，或自己寫的。內建的不能改，可以複製成自己的再改。「回覆整理成」決定 AI 回的字怎麼整理：標籤會去重、一段文字會拿掉說明與程式碼框、版面要是正確的 JSON。</Hint></p>
  <div v-for="w in BUILTIN_WRITINGS" :key="w.id" class="img-writing builtin" :data-writing="w.id">
    <b>{{ w.name }}</b><small class="k">內建・回覆整理成{{ OUTPUT_TEXT[w.output] }}</small><span class="grow" />
    <button type="button" class="btn sm" :data-copy-writing="w.id" @click="addWriting(w)">複製成自己的</button>
  </div>
  <div v-for="(w, i) in cur.writings" :key="w.id" class="img-writing" :data-writing="w.id">
    <div class="img-writing-head">
      <input :value="w.name" class="inp" :aria-label="`${w.id}的名字`" @change="setWriting(i, { name: ($event.target as HTMLInputElement).value })">
      <select :value="w.output" class="inp" :aria-label="`${w.name}的回覆整理方式`" @change="setWriting(i, { output: ($event.target as HTMLSelectElement).value as ImageWriting['output'] })"><option v-for="o in WRITING_OUTPUTS" :key="o" :value="o">回覆整理成{{ OUTPUT_TEXT[o] }}</option></select>
      <button type="button" class="btn sm" :data-remove-writing="w.id" @click="removeWriting(i)">刪</button>
    </div>
    <textarea :value="w.instructions" class="inp" rows="8" :aria-label="`${w.name}的指示`" placeholder="交給文字模型的指示（<writing>）" @change="setWriting(i, { instructions: ($event.target as HTMLTextAreaElement).value })" />
  </div>
  <div class="go"><button type="button" class="btn sm" data-add-writing @click="addWriting()">新增寫法</button><button v-if="mark('writings')" type="button" class="btn sm" @click="reset('writings')">恢復預設</button></div>

  <p class="setgrp" data-sec="sizes">尺寸<Hint>立繪與插圖各一組，是「提示詞組」這一層的預設。服務自己有尺寸（設定的「生圖來源」頁）時，那個服務照自己的；ComfyUI 設定組有寬高時，照設定組的（立繪、插圖各一組）。服務不支援的尺寸，引擎取最接近的並提醒。</Hint></p>
  <div v-for="s in (['portrait', 'scene'] as const)" :key="s" class="setrow" :data-size="s">
    <span class="nm">{{ s === 'portrait' ? '立繪' : '插圖' }}<span v-if="mark(`sizes.${s}`)" class="tag">改過</span></span>
    <span class="img-size"><input :value="cur.sizes[s].w" type="number" min="1" class="inp" :aria-label="`${s}寬`" @change="set(`sizes.${s}`, { ...cur.sizes[s], w: num($event) })"><span>×</span><input :value="cur.sizes[s].h" type="number" min="1" class="inp" :aria-label="`${s}高`" @change="set(`sizes.${s}`, { ...cur.sizes[s], h: num($event) })"></span>
  </div>

  <p class="setgrp" data-sec="route">路由<Hint>只讀。一般與成人各指到哪個生圖來源，在設定的「生圖來源」改；生圖沒有備用，服務失敗就是失敗。</Hint></p>
  <div v-for="r in routes" :key="r.k" class="kv" :data-route="r.k">
    <span>{{ r.label }}</span>
    <b v-if="r.r.ok">{{ r.r.name }}<small class="k">{{ r.r.caps.adult ? '收成人' : '不收成人' }}・{{ r.r.caps.promptMode === 'tags' ? '標籤' : '英文句子' }}</small></b>
    <b v-else class="warn-t">{{ r.r.reason }}</b>
  </div>
  <div v-for="r in ROUTE_RULES" :key="r.what" class="kv"><span>{{ r.what }}</span><b>{{ r.route }}</b></div>
  <div class="go"><button type="button" class="btn sm" data-goto-sources @click="ui.openRoot('settings', { tab: 'img' })">到設定的生圖來源</button></div>

  <p class="setgrp" data-sec="trial">用主角試預處理<Hint>把主角的資料換成生圖的提示詞，組好請求給你看，<b>不送生圖</b>。用的是已存下來的提示詞組。</Hint></p>
  <p v-if="ws.dirty" class="note" data-trial-dirty>有還沒存的改動：試跑用的是上次存下來的提示詞組。</p>
  <div class="go">
    <label class="img-chk"><input v-model="trial.adult" type="checkbox"> 走成人路由</label>
    <button type="button" class="btn sm pri" :class="{ 'is-unavailable': trial.busy }" :aria-disabled="trial.busy || undefined" data-trial-run @click="!trial.busy && runTrial()">{{ trial.busy ? '預處理中…' : '試一次' }}</button>
    <button v-if="trial.busy" type="button" class="btn sm" @click="cancelTrial">取消</button>
  </div>
  <div v-if="trial.result" class="img-trial" data-trial-result>
    <p v-if="!trial.result.ok" class="warn-t" data-trial-reason>{{ trial.result.reason }}</p>
    <template v-else>
      <p v-for="(n, i) in trial.result.notes" :key="`n${i}`" class="note">{{ n }}</p>
      <div v-for="it in trial.result.items" :key="it.key" class="img-trial-item">
        <p class="note">走「{{ it.route === 'adult' ? '成人' : '一般' }}」路由・來源 {{ it.source }}・{{ it.request.params.w }}×{{ it.request.params.h }}・評級 {{ it.rating }}</p>
        <small class="lab">正向</small><pre class="ptext" data-trial-positive>{{ it.request.positive }}</pre>
        <small class="lab">負向</small><pre class="ptext" data-trial-negative>{{ it.request.negative ?? '（沒有）' }}</pre>
        <p class="note">{{ paramsText(it.request.params as unknown as Record<string, unknown>) }}</p>
        <p v-for="(n, i) in it.notes" :key="i" class="note">{{ n }}</p>
      </div>
    </template>
  </div>

  <p class="setgrp" data-sec="queue">佇列</p>
  <ImageQueuePanel />
</div>
</template>

<style scoped>
.img-style { display: grid; gap: var(--space-2); padding: var(--space-3); margin-bottom: var(--space-2); background: var(--bg-2); }
.img-style.on { box-shadow: inset 3px 0 0 var(--a); }
.img-style-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; }
.img-fact { background: var(--bg-2); margin-bottom: var(--space-1); }
.img-fact-head { display: flex; gap: var(--space-3); align-items: center; width: 100%; padding: var(--space-2) var(--space-3); background: none; border: 0; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.img-fact-head b { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.img-fact-body { display: grid; gap: var(--space-2); padding: 0 var(--space-3) var(--space-3); }
.img-tweak { display: grid; grid-template-columns: minmax(80px, 160px) minmax(0, 1fr) auto auto; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); margin-bottom: var(--space-1); background: var(--bg-2); }
.img-tweak-neg { grid-column: 1 / span 2; }
.img-writing { display: grid; gap: var(--space-2); padding: var(--space-3); margin-bottom: var(--space-2); background: var(--bg-2); min-width: 0; }
.img-writing.builtin { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.img-writing-head { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-3); align-items: center; }
.img-str { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-fine); color: var(--ink-3); }
.img-str .inp { width: 80px; }
.img-size { display: flex; gap: var(--space-2); align-items: center; }
.img-size .inp { width: 110px; }
.img-chk { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
.img-trial { display: grid; gap: var(--space-2); margin-top: var(--space-3); }
.img-trial-item { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); }
.lab { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.warn-t { color: var(--warn); }
.go { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin: var(--space-3) 0; }
.go .inp { flex: 1 1 220px; min-width: 0; }
.k { font-size: var(--fs-fine); color: var(--ink-3); margin-left: var(--space-2); }
.tag { margin-left: var(--space-2); }
@media (max-width: 720px) {
  .img-style-head { grid-template-columns: minmax(0, 1fr); }
  .img-writing-head { grid-template-columns: minmax(0, 1fr); }
  .img-tweak { grid-template-columns: minmax(0, 1fr) auto; }
  .img-tweak .inp:nth-child(2) { grid-column: 1 / -1; }
}
</style>
