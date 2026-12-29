<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEFAULT_SOURCE_NAME, MAX_SOURCES, MAX_TOKENS_RANGE } from '@engine/src'
import type { ProviderId } from '@engine/src'
import Hint from './Hint.vue'
import ReasonButton from './ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import {
  CACHE_MARKS, CLAUDE_MODEL_HINTS, COMPAT_PRESETS, GOOGLE_MODEL_HINTS, NEXT_TICKET, PROVIDERS, PROVIDER_CHOICES, REASONING_FORMATS, blankConfig, claudeModelInfo, configOf, useSourceEditor,
} from '../ai/providers'
import type { ProviderConfig, ReasoningChoice, SourceChange, StoredSource } from '../ai/providers'

/**
 * 設定的「AI 來源」頁（UI.md 15.1 的 ModelSourceEditor；PROMPTS 2.13）：最多 8 個來源、金鑰只存在這台機器、連線測試、列出模型、
 * 主要五個任務用哪一個與備用、成人路由的五個來源。只編排：存取在 ai/providers/sources.ts，連線測試是引擎的 connectionTest，
 * 路由寫進設定（AiSettings 的 src、fb、adult）。
 */
const props = withDefaults(defineProps<{ mainRoutes?: boolean }>(), { mainRoutes: true })
const emit = defineEmits<{ (e: 'workshop'): void }>()
const eng = useEngine()
const st = useSettings()
const ui = useUi()

const ed = useSourceEditor({
  list: () => eng.aiSources,
  commit: (list) => {
    const saved = eng.setAiSources(list)
    if (!saved) ui.toast('這個瀏覽器不讓網頁存資料：這一次照樣用得到，關掉分頁就沒了。', 'warn')
    return saved
  },
  factories: PROVIDERS,
})

const rows = computed(() => eng.aiSources.map((s) => ({ s, c: (configOf(s) ?? blankConfig(s.provider)) as ProviderConfig })))
const full = computed(() => eng.aiSources.length >= MAX_SOURCES)
const names = computed(() => eng.aiSources.map((s) => s.name))
const ready = (id: ProviderId): boolean => !!PROVIDERS[id]

const say = (err: string | null): void => { if (err) ui.toast(err, 'warn') }
const val = (ev: Event): string => (ev.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value
const numOf = (ev: Event): number | undefined => { const v = val(ev).trim(); return v === '' || !Number.isFinite(Number(v)) ? undefined : Math.round(Number(v)) }
const edit = (name: string, change: SourceChange): void => say(ed.patch(name, change))
const editCfg = (name: string, config: Partial<ProviderConfig>): void => edit(name, { config })

// ---- 路由（寫進設定；引擎的 AiSettings.src、fb、adult） ----
type RouteKind = 'taskSource' | 'taskFallback' | 'adultSource'
function setRoute(kind: RouteKind, key: string, value: string): void {
  const next = { ...st.s[kind] }
  if (value) next[key] = value
  else delete next[key]
  st.s[kind] = next // 換整個物件：設定的監看才會把變動交給引擎
}
function renameRoutes(from: string, to: string): void {
  for (const kind of ['taskSource', 'taskFallback', 'adultSource'] as const) {
    if (!Object.values(st.s[kind]).includes(from)) continue
    st.s[kind] = Object.fromEntries(Object.entries(st.s[kind]).map(([k, v]) => [k, v === from ? to : v]))
  }
}
function dropRoutes(name: string): void {
  for (const kind of ['taskSource', 'taskFallback', 'adultSource'] as const) {
    if (!Object.values(st.s[kind]).includes(name)) continue
    st.s[kind] = Object.fromEntries(Object.entries(st.s[kind]).filter(([, v]) => v !== name))
  }
}
function rename(name: string, ev: Event): void {
  const to = val(ev).trim()
  if (to === name) return
  const err = ed.patch(name, { name: to })
  if (err) { say(err); (ev.target as HTMLInputElement).value = name; return }
  renameRoutes(name, to)
}
function removeSource(name: string): void { ed.remove(name); dropRoutes(name) }

const MAIN_TASKS = [
  { id: 'judge', name: '判定' }, { id: 'narrate', name: '寫正文' }, { id: 'reward', name: '算回報' }, { id: 'relate', name: '算關係' }, { id: 'flavor_shop', name: '今天的貨' },
] as const
const ADULT_ROUTES = [
  { id: 'narrate_adult', name: '成人的正文' }, { id: 'scene', name: '成人場景' }, { id: 'aftercare', name: '場景的收尾' }, { id: 'npc_news_adult', name: 'NPC 動態（成人）' }, { id: 'image_adult', name: '成人的圖像' },
] as const
const defaultOf = (task: string): string => eng.ai.defaultSource(task)
/** 下拉的選項：現有的來源；目前的值已經不在清單裡（被刪、被改名）時照樣列出來，免得選單顯示成別的 */
const choices = (current: string | undefined): string[] => (current && !names.value.includes(current) ? [...names.value, current] : names.value)

// ---- 欄位的選項 ----
const REASONING_NAME: Record<ReasoningChoice, string> = { off: '關閉思考', low: '低', medium: '中', high: '高', xhigh: '超高', max: '最高' }
const reasoningChoices = (p: ProviderId): ReasoningChoice[] => (p === 'anthropic' ? ['low', 'medium', 'high', 'xhigh', 'max'] : ['off', 'low', 'medium', 'high', 'xhigh', 'max'])
const FORMAT_NAME: Record<(typeof REASONING_FORMATS)[number], string> = {
  auto: '自動（照網址猜）', reasoning_effort: 'reasoning_effort（OpenAI 的寫法）', thinking: 'thinking.type（智譜、Kimi）', openrouter: 'reasoning.effort（OpenRouter）', enable_thinking: 'enable_thinking（通義千問）', none: '不送思考參數',
}
const CACHE_NAME: Record<(typeof CACHE_MARKS)[number], string> = { auto: '自動（照模型名稱）', on: '標記（約 5 分鐘）', on_1h: '標記，保留 1 小時（只有 Claude）', off: '不標記' }
function modelHints(s: StoredSource): Array<{ id: string; note?: string }> {
  const base = s.provider === 'anthropic' ? CLAUDE_MODEL_HINTS : (GOOGLE_MODEL_HINTS[s.provider] ?? [])
  const listed = (ed.models[s.name] ?? []).filter((id) => !base.some((b) => b.id === id)).map((id) => ({ id }))
  return [...base, ...listed]
}
const presetOf = (c: ProviderConfig): string => COMPAT_PRESETS.find((p) => p.baseUrl === c.baseUrl)?.id ?? ''

// ---- 一次建好兩個來源 ----
const pairOpen = ref(false)
const pairKey = ref('')
function makePair(): void {
  const err = ed.addPair(pairKey.value.trim())
  if (err) { say(err); return }
  pairKey.value = ''
  pairOpen.value = false
}
</script>

<template>
  <div class="mse" data-model-sources>
    <p class="sgrp">模型來源・{{ eng.aiSources.length }}／{{ MAX_SOURCES }}<Hint>金鑰只存在這台機器的瀏覽器，不進存檔、不進匯出。連線測試除了送一句話，還測結構化輸出與工具調用；工具調用沒有通過的來源，不能用在要開 Agent 的任務上。<template v-if="props.mainRoutes">每個任務各用哪個模型，在 AI 工坊調。</template></Hint></p>

    <p v-if="rows.length === 0" class="empty-note" data-src-empty>還沒有來源。<Hint>沒有來源（或沒有金鑰）時，遊戲照骰子與寫好的文字進行，照樣玩得下去。</Hint></p>

    <article v-for="{ s, c } in rows" :key="s.name" class="card" :data-source="s.name">
      <div class="f">
        <label :for="`n-${s.name}`">名字</label>
        <input :id="`n-${s.name}`" class="inp" type="text" :value="s.name" autocomplete="off" data-f="name" @change="rename(s.name, $event)">
      </div>
      <div class="f">
        <label :for="`p-${s.name}`">服務商</label>
        <select :id="`p-${s.name}`" class="inp" :value="s.provider" data-f="provider" @change="edit(s.name, { provider: val($event) as ProviderId })">
          <option v-for="p in PROVIDER_CHOICES" :key="p.id" :value="p.id" :disabled="!ready(p.id)">{{ p.name }}{{ ready(p.id) ? '' : `（${NEXT_TICKET}）` }}</option>
        </select>
      </div>
      <div class="f">
        <label :for="`m-${s.name}`">模型</label>
        <div class="line">
          <input :id="`m-${s.name}`" class="inp" type="text" :value="c.model" :list="`ml-${s.name}`" autocomplete="off" spellcheck="false" data-f="model" @change="editCfg(s.name, { model: val($event).trim() })">
          <button type="button" class="btn sm" :aria-busy="ed.listing.value === s.name" data-list-models @click="ed.listModels(s.name)">{{ ed.listing.value === s.name ? '列出中…' : '列出模型' }}</button>
        </div>
        <datalist :id="`ml-${s.name}`"><option v-for="h in modelHints(s)" :key="h.id" :value="h.id">{{ h.note ?? '' }}</option></datalist>
        <small v-if="ed.modelError[s.name]" class="bad" data-model-error>{{ ed.modelError[s.name] }}</small>
        <small v-else-if="ed.models[s.name]" class="dim" data-model-count>列出了 {{ ed.models[s.name]!.length }} 個模型，可以在上面的欄位挑。</small>
      </div>
      <div class="f">
        <label :for="`k-${s.name}`">金鑰<Hint>只存在這台機器。{{ s.provider === 'openai_compatible' ? '本機的服務（Ollama、LM Studio）可以不填。' : '' }}{{ s.provider === 'vertex' ? '填 API 金鑰（快速模式），或貼上整份服務帳戶的 JSON（在這個瀏覽器裡簽名換 token，不會送到別處）。' : '' }}</Hint></label>
        <input :id="`k-${s.name}`" class="inp" type="password" :value="c.apiKey" autocomplete="off" spellcheck="false" data-f="key" @change="editCfg(s.name, { apiKey: val($event).trim() })">
      </div>
      <div v-if="s.provider === 'vertex'" class="f">
        <label :for="`rg-${s.name}`">區域<Hint>只對服務帳戶 JSON 有用。留空用 us-central1；global 用全球端點。</Hint></label>
        <input :id="`rg-${s.name}`" class="inp" type="text" :value="c.region ?? ''" placeholder="us-central1" autocomplete="off" spellcheck="false" data-f="region" @change="editCfg(s.name, { region: val($event).trim() || undefined })">
      </div>
      <div v-if="s.provider === 'openai_compatible'" class="f wide">
        <label :for="`u-${s.name}`">網址<Hint>通常以 /v1 結尾。瀏覽器直接連的服務要允許跨來源請求（CORS）；本機的服務還要允許從公開網頁連到私人網路。</Hint></label>
        <div class="line">
          <input :id="`u-${s.name}`" class="inp" type="text" :value="c.baseUrl ?? ''" placeholder="https://…/v1" autocomplete="off" spellcheck="false" data-f="baseUrl" @change="editCfg(s.name, { baseUrl: val($event).trim() || undefined })">
          <select class="inp pre" :value="presetOf(c)" aria-label="預設網址" data-f="preset" @change="val($event) && editCfg(s.name, { baseUrl: COMPAT_PRESETS.find((p) => p.id === val($event))?.baseUrl })">
            <option value="">預設網址…</option>
            <option v-for="p in COMPAT_PRESETS" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </div>
      </div>
      <div class="f">
        <label :for="`t-${s.name}`">最長輸出<Hint>留空用預設。任務自己有設時以任務的為準。</Hint></label>
        <input :id="`t-${s.name}`" class="inp" type="number" :min="MAX_TOKENS_RANGE[0]" :max="MAX_TOKENS_RANGE[1]" step="1" :value="c.maxTokens ?? ''" placeholder="預設" data-f="maxTokens" @change="editCfg(s.name, { maxTokens: numOf($event) })">
      </div>
      <div class="f">
        <label :for="`r-${s.name}`">思考的深度<Hint>這個來源的預設；任務自己有設深度時以任務的為準。{{ s.provider === 'anthropic' ? '現在的 Claude 模型關不掉思考，所以最低是「低」。' : '' }}</Hint></label>
        <select :id="`r-${s.name}`" class="inp" :value="c.reasoning ?? ''" data-f="reasoning" @change="editCfg(s.name, { reasoning: (val($event) || undefined) as ReasoningChoice | undefined })">
          <option value="">預設（不指定）</option>
          <option v-for="r in reasoningChoices(s.provider)" :key="r" :value="r">{{ REASONING_NAME[r] }}</option>
        </select>
      </div>
      <div class="f sw">
        <span class="lbl">顯示思考<Hint>要服務回傳思考的摘要，顯示在紀錄的思考欄。關掉時請求不要摘要。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="c.showThinking !== false" aria-label="顯示思考" :class="{ on: c.showThinking !== false }" data-f="showThinking" @click="editCfg(s.name, { showThinking: c.showThinking === false })" />
      </div>
      <div class="f sw">
        <span class="lbl">串流<Hint>開著時正文與思考一段一段進來（紀錄上看得到 AI 正在寫）。有些相容的服務或代理不支援串流，關掉改成一次拿整段：要等寫完才看得到字，逾時照樣是 3 分鐘沒有回應。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="c.stream !== false" aria-label="串流" :class="{ on: c.stream !== false }" data-f="stream" @click="editCfg(s.name, { stream: c.stream === false })" />
      </div>
      <div v-if="s.provider === 'anthropic'" class="f sw">
        <span class="lbl">伺服器端備援<Hint>模型因為安全分類器拒絕時，由 Anthropic 的伺服器改用備援模型完成；不離開 Anthropic。只有 {{ claudeModelInfo(c.model).serverFallback ? '這款模型有' : '部分模型（例：Sonnet 5.5）有這個功能，這款沒有' }}。</Hint></span>
        <button type="button" class="switch" role="switch" :aria-checked="s.serverFallback !== false" aria-label="伺服器端備援" :class="{ on: s.serverFallback !== false }" data-f="serverFallback" @click="edit(s.name, { serverFallback: s.serverFallback === false })" />
      </div>

      <details v-if="s.provider === 'openai_compatible'" class="adv wide" data-advanced>
        <summary>進階</summary>
        <div class="advbody">
          <div class="f">
            <label :for="`rf-${s.name}`">思考參數的寫法</label>
            <select :id="`rf-${s.name}`" class="inp" :value="c.reasoningFormat ?? 'auto'" data-f="reasoningFormat" @change="editCfg(s.name, { reasoningFormat: (val($event) === 'auto' ? undefined : val($event)) as ProviderConfig['reasoningFormat'] })">
              <option v-for="f in REASONING_FORMATS" :key="f" :value="f">{{ FORMAT_NAME[f] }}</option>
            </select>
          </div>
          <div class="f">
            <label :for="`cm-${s.name}`">快取標記<Hint>有些服務不會自動快取，要在 system 上標 cache_control 才會寫入快取（例：OpenRouter 上的 Gemini 與 Claude）。DeepSeek、OpenAI 會自動快取，不必標。</Hint></label>
            <select :id="`cm-${s.name}`" class="inp" :value="c.cacheMark ?? 'auto'" data-f="cacheMark" @change="editCfg(s.name, { cacheMark: (val($event) === 'auto' ? undefined : val($event)) as ProviderConfig['cacheMark'] })">
              <option v-for="m in CACHE_MARKS" :key="m" :value="m">{{ CACHE_NAME[m] }}</option>
            </select>
          </div>
          <div class="f wide">
            <label :for="`eb-${s.name}`">自訂請求參數<Hint>JSON 物件，最後併進每一次請求，例：{"top_k": 20}。不是物件時請求不會送出。</Hint></label>
            <textarea :id="`eb-${s.name}`" class="inp mono" rows="3" spellcheck="false" :value="c.extraBody ?? ''" data-f="extraBody" @change="editCfg(s.name, { extraBody: val($event).trim() || undefined })" />
          </div>
        </div>
      </details>

      <div class="acts wide">
        <button type="button" class="btn sm" :aria-busy="ed.results[s.name]?.running" data-test-source @click="ed.test(s.name)">{{ ed.results[s.name]?.running ? '測試中…' : '測試連線' }}</button>
        <button type="button" class="btn sm ghost" data-remove-source @click="removeSource(s.name)">刪除</button>
      </div>
      <div v-if="ed.results[s.name] && !ed.results[s.name]!.running" class="res wide" data-test-result>
        <p v-if="ed.results[s.name]!.error" class="bad">{{ ed.results[s.name]!.error }}</p>
        <ul v-else class="checks">
          <li v-for="r in ed.results[s.name]!.rows" :key="r.id" :class="r.state" :data-check="r.id" :data-state="r.state"><b>{{ r.label }}</b><span>{{ r.text }}</span></li>
        </ul>
        <p v-if="ed.results[s.name]!.report?.model" class="dim" data-served>實際回答的模型：{{ ed.results[s.name]!.report!.model }}</p>
        <p v-for="n in ed.results[s.name]!.notes" :key="n" class="dim">{{ n }}</p>
      </div>
    </article>

    <div class="go">
      <ReasonButton free sm :reason="full ? `最多 ${MAX_SOURCES} 個來源。` : null" @go="say(ed.add())"><span data-add-source>新增來源</span></ReasonButton>
      <ReasonButton free sm :reason="eng.aiSources.length > MAX_SOURCES - 2 ? `要有 2 個空位才能一次建兩個（最多 ${MAX_SOURCES} 個）。` : null" @go="pairOpen = !pairOpen"><span data-add-pair>一次建好 Sonnet 5.5 與 Haiku 5.5</span></ReasonButton>
      <button type="button" class="btn sm" :class="{ 'is-unavailable': rows.length === 0 }" :aria-disabled="rows.length === 0 || undefined" data-test-all @click="rows.length === 0 ? ui.toast('還沒有來源。', 'warn') : ed.testAll()">全部測一次</button>
      <button v-if="props.mainRoutes" type="button" class="btn sm" @click="emit('workshop')">更細的在 AI 工坊</button>
    </div>
    <div v-if="pairOpen" class="pair" data-pair-form>
      <label for="pair-key">Anthropic 金鑰（兩個來源共用）</label>
      <div class="line">
        <input id="pair-key" v-model="pairKey" class="inp" type="password" autocomplete="off" spellcheck="false">
        <button type="button" class="btn sm pri" data-pair-make @click="makePair">建立「主力」與「便宜的小模型」</button>
      </div>
    </div>

    <p v-if="props.mainRoutes" class="sgrp">主要五個任務<Hint>每個任務用哪個來源；備用的是主要的來源連續失敗之後換用的（被服務商拒絕不換）。沒指定的用預設：判定與寫正文用「{{ DEFAULT_SOURCE_NAME }}」，算回報、算關係、今天的貨用「便宜的小模型」；預設的名字沒有這個來源時，退回判定用的來源（下拉的「預設（…）」寫的就是實際用的）。</Hint></p>
    <div v-if="props.mainRoutes" class="routes" data-routes>
      <div v-for="t in MAIN_TASKS" :key="t.id" class="route" :data-route="t.id">
        <span class="nm">{{ t.name }}</span>
        <select class="inp" :value="st.s.taskSource[t.id] ?? ''" :aria-label="`${t.name}的來源`" data-route-src @change="setRoute('taskSource', t.id, val($event))">
          <option value="">預設（{{ defaultOf(t.id) }}）</option>
          <option v-for="n in choices(st.s.taskSource[t.id])" :key="n" :value="n">{{ n }}</option>
        </select>
        <select class="inp" :value="st.s.taskFallback[t.id] ?? ''" :aria-label="`${t.name}的備用`" data-route-fb @change="setRoute('taskFallback', t.id, val($event))">
          <option value="">沒有備用</option>
          <option v-for="n in choices(st.s.taskFallback[t.id])" :key="n" :value="n">備用：{{ n }}</option>
        </select>
      </div>
    </div>

    <p class="sgrp">成人路由<Hint>成人場景與成人的正文走哪個來源（預設和一般的相同）。成人路由沒有備用：被拒絕就是被拒絕。</Hint></p>
    <div class="routes" data-adult-routes>
      <div v-for="t in ADULT_ROUTES" :key="t.id" class="route" :data-route="t.id">
        <span class="nm">{{ t.name }}</span>
        <select class="inp" :value="st.s.adultSource[t.id] ?? ''" :aria-label="`${t.name}的來源`" data-route-adult @change="setRoute('adultSource', t.id, val($event))">
          <option value="">和一般的相同</option>
          <option v-for="n in choices(st.s.adultSource[t.id])" :key="n" :value="n">{{ n }}</option>
        </select>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sgrp { font-size: var(--fs-sm); font-weight: 900; letter-spacing: 2px; color: var(--ink-2); margin: var(--space-5) 0 var(--space-3); display: flex; align-items: center; gap: var(--space-3); }
.sgrp::after { content: ""; flex: 1; height: 2px; background: var(--line); }
.sgrp:first-child { margin-top: 0; }
.card { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: var(--space-4); align-items: start; padding: var(--space-4); background: var(--bg-2); margin-bottom: var(--space-3); min-width: 0; }
.f { display: grid; gap: var(--space-2); min-width: 0; align-content: start; }
.f > label, .f > .lbl { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); display: flex; align-items: center; gap: var(--space-2); }
.f.sw { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); }
.f.sw > .lbl { font-size: var(--fs-sm); color: var(--ink); }
.wide { grid-column: 1 / -1; }
.line { display: flex; gap: var(--space-3); align-items: center; min-width: 0; flex-wrap: wrap; }
.line > .inp { flex: 1 1 160px; }
.inp { width: 100%; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); min-width: 0; }
.inp:focus-visible { outline: 2px solid var(--a); outline-offset: 1px; }
.inp.pre { flex: 0 1 190px; }
textarea.inp { resize: vertical; }
.mono { font-family: var(--mono); }
.adv summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 800; color: var(--ink-2); padding: var(--space-2) 0; }
.advbody { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: var(--space-4); padding-top: var(--space-3); }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.res { display: grid; gap: var(--space-2); }
.checks { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.checks li { display: flex; gap: var(--space-4); align-items: baseline; flex-wrap: wrap; font-size: var(--fs-sm); }
.checks li b { min-width: 7em; }
.checks li span { font: 800 var(--fs-fine) var(--mono); overflow-wrap: anywhere; }
.checks li.ok span { color: var(--ram); }
.checks li.fail span, .bad { color: var(--warn); }
.checks li.skip span, .dim { color: var(--ink-3); }
small, .res p { font-size: var(--fs-fine); margin: 0; }
.switch { width: 42px; height: 22px; border-radius: 11px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); position: relative; cursor: pointer; border: 0; padding: 0; flex: none; }
.switch::after { content: ""; position: absolute; top: 4px; left: 4px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink-3); transition: left var(--dur-fast); }
.switch.on { background: var(--a); box-shadow: none; }
.switch.on::after { left: 24px; background: var(--on-a); }
.pair { display: grid; gap: var(--space-2); padding: var(--space-4); background: var(--bg-2); margin-top: var(--space-3); }
.pair label { font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.routes { display: grid; gap: var(--space-2); }
.route { display: grid; grid-template-columns: minmax(6em, 10em) minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); }
.route .nm { font-weight: 800; font-size: var(--fs-ui); }
@media (max-width: 720px) {
  .route { grid-template-columns: 1fr; }
}
</style>
