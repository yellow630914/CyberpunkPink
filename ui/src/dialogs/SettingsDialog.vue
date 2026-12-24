
<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import SaveClashNote from '../components/SaveClashNote.vue'
import { useSettings, type Settings } from '../stores/settings'
import { useGame } from '../stores/game'
import { useUi } from '../stores/ui'
import { useSaves } from '../stores/saves'
import { useEngine, type WorldKind } from '../stores/engine'
import type { SavedWorld } from '../lib/engineSave'
import { DEFAULT_INTIMATE_AT, LIFE_CATCHUP_RANGE, LIFE_EVERY_RANGE, LIFE_INTIMATE_RANGE, SCENE_AFFINITY, SCENE_AFFINITY_RANGE, SCENE_AFFINITY_STEP } from '@engine/src/features/npcs'
import type { LifeSettings } from '@engine/src/features/npcs'
import { failText } from '../lib/lifeView'
import { useRouter } from 'vue-router'
import RuleFields from '../components/RuleFields.vue'
import SoundTab from '../components/audio/SoundTab.vue'
import WorldPackSwap from '../components/WorldPackSwap.vue'
import ModelSourceEditor from '../components/ModelSourceEditor.vue'
import ImageSourceEditor from '../components/ImageSourceEditor.vue'
import { settingsOfRun } from '../lib/entry'
import { SHORTCUTS } from '../lib/keys'
import { FILTER_ROWS, type FilterKey } from '../lib/engineView'
import { LOG_ORDERS, LOG_PAGE, LOG_PAGE_RANGE, normalizePage } from '../lib/logWindow'
import { LOG_TIERS } from '../lib/logTier'
import { LOG_KEEP_DEFAULT, LOG_KEEP_MAX, LOG_KEEP_MIN, logKeepOf } from '@engine/src'
import { AI_SWITCH_ROWS, rowOn, setRow, type AiSwitchRow } from '../lib/aiSwitches'
import { isTouch } from '../lib/breakpoints'

/**
 * 設定（UI.md 第 15 節，樣稿 docs/mockups/settings.html 的七個分頁）。這是簡單版：每頁放幾列，說明都收進「?」。
 * 「存檔」頁真的把這份假存檔存進瀏覽器（localStorage），讀得回來。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; tab?: string }>()
/** 日誌的三個數字（M7-log-ui-2）：輸入框改了就夾回範圍（保留幾則的範圍是引擎的 logKeepOf、畫幾則的是畫面的 normalizePage），夾過的值寫回輸入框 */
function onKeep(ev: Event): void {
  const el = ev.target as HTMLInputElement
  s.logKeep = logKeepOf(el.value === '' ? undefined : Number(el.value))
  el.value = String(s.logKeep)
}
function onPage(k: 'logPage' | 'logMore', ev: Event): void {
  const el = ev.target as HTMLInputElement
  s[k] = normalizePage(el.value)
  el.value = String(s[k])
}
void ReasonButton
const router = useRouter()
function toWorkshop(cat: string) { ui.closeAll(); router.push({ path: '/workshop', query: { cat } }) }
const st = useSettings()
const s = st.s
const g = useGame()
const ui = useUi()
/** 這一頁改的是目前這一局的存檔（存檔規則、內容篩選）；在標題與建角是開新局的預設值 */
const inRun = computed(() => settingsOfRun(router.currentRoute.value.path, eng.hasCharacter))
const tab = ref(props.tab ?? 'game')
const TABS = [
  { id: 'src', label: 'AI 來源' }, { id: 'img', label: '生圖來源' }, { id: 'ai', label: 'AI 開關' }, { id: 'prompt', label: '提示詞' }, { id: 'filter', label: '內容篩選' },
  { id: 'game', label: '遊戲' }, { id: 'display', label: '顯示' }, { id: 'sound', label: '聲音' }, { id: 'save', label: '存檔' },
]
type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]
/** soon：開關還沒有效果（照 2026-12-09 使用者裁決標「尚未提供」並停用；設定欄保留，存檔不動） */
const AI_ROWS: Array<{ k: BoolKey; name: string; hint: string; soon?: boolean }> = [
  { k: 'useAi', name: '使用 AI', hint: '關掉時每一步都走程式的退路：判定照骰值與參考 DC，正文換成戰報，遊戲照樣能玩完。' },
  { k: 'judgeFree', name: '判定：自由行動', hint: '自由行動的結果交給 AI 判定；關掉時照骰值。' },
  { k: 'judgeShift', name: '判定：打工的一班', hint: '尚未提供：現在打工的一班照程式擲骰與小費結算，AI 只寫正文與算關係。', soon: true },
  { k: 'judgeEvent', name: '判定：事件的「我要做別的」', hint: '事件裡自己寫的選項交給 AI 判定。' },
  { k: 'narrate', name: '敘事', hint: '交易與戰鬥的正文。' },
  { k: 'polish', name: '潤色', hint: '正文寫完後再潤一次；比較慢。' },
  { k: 'partAi', name: '未登錄零件的名字交給 AI', hint: '拿到未登錄零件時，名字、說明與怪癖那一句交給 AI 寫（框架與數字永遠是程式的）；關掉時用預設清單的文字，同樣的零件照樣能拿到。' },
  { k: 'clampRequested', name: '玩家要求的結果也夾值', hint: '你在自由行動裡要求的結果，也照規則夾在允許的範圍裡。' },
]
const FILTER_LIST: ReadonlyArray<{ k: FilterKey; name: string; hint: string }> = FILTER_ROWS
/** 一局進行中：這一頁讀寫這一局存檔的內容篩選（引擎的 rules 變更），不動設定裡的預設；沒有局時（標題畫面）改的是下一局建角的預設 */
const filterOn = (k: FilterKey): boolean => (inRun.value ? eng.contentFilter.isOn(k) : null) ?? s[k]
function toggleFilter(k: FilterKey) {
  if (!inRun.value) { s[k] = !s[k]; return }
  const why = eng.contentFilter.set(k, !filterOn(k))
  if (why) ui.toast(why, 'warn')
}
const SLOT_ROWS = AI_SWITCH_ROWS
const slotOn = (r: AiSwitchRow): boolean => rowOn(s, r)
const SCENE_AI_NAME = { off: '關', closing: '只有進場與收尾', full: '每回合都問' } as const
const sv = useSaves()

// ---- NPC 日子的三個數字（M6-ui-people；NPC_SYSTEM 9.1 節）：存在這局的存檔裡，讀寫引擎的 lifeSettings／setLifeSettings；夾值與範圍是引擎的，這裡只送玩家打的數字 ----
const eng = useEngine()
const life = computed<LifeSettings | null>(() => (eng.hasCharacter ? eng.people.lifeSettings() : null))
/** 關掉之前的值：再打開時回到它（沒有就是範圍的下界／引擎的預設門檻） */
const lastEvery = ref<number>(LIFE_EVERY_RANGE[0])
const lastIntimate = ref<number>(DEFAULT_INTIMATE_AT)
async function setLife(patch: Partial<LifeSettings>) {
  const r = await eng.people.setLifeSettings(patch)
  const why = failText(r, '現在改不了。')
  if (why) ui.toast(why, 'warn')
}
const dressLock = computed(() => (eng.hasCharacter ? eng.gear.dressLock() : true))
function toggleDressLock() { const why = eng.gear.setDressLock(!dressLock.value); if (why) ui.toast(why, 'warn') }
function numIn(ev: Event): number | null { const v = (ev.target as HTMLInputElement).value; return v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v) }
function onEvery(ev: Event) { const n = numIn(ev); if (n !== null) { if (n > 0) lastEvery.value = n; void setLife({ npcLifeEvery: n }) } }
function onCatchup(ev: Event) { const n = numIn(ev); if (n !== null) void setLife({ npcLifeCatchup: n }) }
function onIntimate(ev: Event) { const n = numIn(ev); if (n !== null) { lastIntimate.value = n; void setLife({ npcLifeIntimate: n }) } }
/** 誘惑開成人場景前要的親密度（0gl）：存在這局的 ext.npcs，經 setLifeSettings 送；沒調過（舊存檔）時是預設。夾值是引擎的，輸入框照引擎回來的值重畫 */
const seduceAt = computed(() => life.value?.seduceAffinity ?? SCENE_AFFINITY)
async function onSeduce(ev: Event) {
  const el = ev.target as HTMLInputElement
  const n = numIn(ev)
  if (n !== null) await setLife({ seduceAffinity: n })
  el.value = String(seduceAt.value)
}
function toggleEvery() { if (!life.value) return; if (life.value.npcLifeEvery === 0) void setLife({ npcLifeEvery: lastEvery.value }); else { lastEvery.value = life.value.npcLifeEvery; void setLife({ npcLifeEvery: 0 }) } }
function toggleIntimate() { if (!life.value) return; if (life.value.npcLifeIntimate === null) void setLife({ npcLifeIntimate: lastIntimate.value }); else { lastIntimate.value = life.value.npcLifeIntimate; void setLife({ npcLifeIntimate: null }) } }
/** 存到已有存檔、而且存的是另一個世界的格子：先問（SaveClashNote），確認了才覆蓋 */
const clash = ref<{ slot: number; saved: SavedWorld; now: WorldKind } | null>(null)
async function save(i: number, confirmed = false) {
  const c = confirmed ? null : sv.worldClash(i)
  if (c) { clash.value = { slot: i, ...c }; return }
  clash.value = null
  const err = await sv.saveTo(i); ui.toast(err ?? `存到了第 ${i + 1} 格。`, err ? 'warn' : 'info')
}
function load(i: number) { const err = sv.loadFrom('slots', i); ui.toast(err ?? `讀了第 ${i + 1} 格。`, err ? 'warn' : 'info') }
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="設定" :sub="eng.hasCharacter ? `${eng.pc?.name ?? g.character.name}・第 ${g.day} 天` : '還沒有讀進來的局'" size="lg">
    <template #header><Tabs v-model="tab" :tabs="TABS" /></template>
    <section class="panel cut pad">
      <template v-if="tab === 'src'">
        <ModelSourceEditor @workshop="toWorkshop('route')" />
      </template>

      <template v-else-if="tab === 'img'">
        <ImageSourceEditor />
      </template>

      <template v-else-if="tab === 'ai'">
        <p class="sgrp">AI 開關<Hint>更細的設定在 AI 工坊：每一條任務鏈的每一步，以及每種掛點各自的上限。這一頁改的和那裡是同一份設定。</Hint></p>
        <div class="grid2">
        <div v-for="r in AI_ROWS" :key="r.k" class="srow" :class="{ chg: !st.isDefault(r.k), off: r.k !== 'useAi' && !s.useAi }">
          <span class="nm2">{{ r.name }}<Hint :text="r.hint" /></span>
          <span v-if="r.soon" class="df" data-soon>尚未提供</span>
          <button v-else type="button" class="sw" role="switch" :aria-checked="s[r.k]" :aria-label="r.name" :class="{ on: s[r.k] }" @click="s[r.k] = !s[r.k]" />
          <span class="df">{{ r.soon ? '' : '預設 ' }}<b v-if="!r.soon">{{ st.defaults[r.k] ? '開' : '關' }}</b></span>
        </div>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('sceneAi'), off: !s.useAi }" data-scene-ai>
          <span class="nm2">成人場景的 AI<Hint>關：只有結束之後整場的正文。只有進場與收尾（預設）：進場前問一次要不要進、結束時算沉溺、傾向、性經歷與關係、寫整場的正文。每回合都問：對方的每一步與說話也交給 AI，花費高，自己打開。AI 關著時全部照規則算。</Hint></span>
          <span class="val">{{ SCENE_AI_NAME[s.sceneAi] }}</span>
          <span class="seg"><button v-for="m in (['off', 'closing', 'full'] as const)" :key="m" type="button" :class="{ on: s.sceneAi === m }" :data-scene-ai-opt="m" @click="s.sceneAi = m">{{ SCENE_AI_NAME[m] }}</button></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('language') }" data-output-language-row>
          <span class="nm2">AI 的輸出語言<Hint>選簡體時，送出的提示詞整份逐字轉成簡體，AI 寫的正文與理由也是簡體；AI 寫的字照原樣存。和介面語言分開，下一次請求生效。</Hint></span>
          <span class="seg"><button v-for="[v, n] in [['zh-Hant', '繁體'], ['zh-Hans', '简体']] as const" :key="v" type="button" :class="{ on: s.language === v }" :data-output-language="v" @click="s.language = v">{{ n }}</button></span>
          <span class="df">預設 <b>繁體</b></span>
        </div>
        <div class="srow"><span class="nm2">自動重試<Hint>每個任務出錯時會自動重試幾次；這一格一次設定全部任務，在 AI 工坊裡可以每個任務各自設定。</Hint></span><span class="val">{{ s.retries }} 次</span><span class="seg"><button v-for="n in [0, 1, 2, 3]" :key="n" type="button" :class="{ on: s.retries === n }" @click="s.retries = n">{{ n }}</button></span></div>
        <div class="srow" data-log-usage-row>
          <span class="nm2">本局存檔記得到的用量<Hint>寫進紀錄的每一則（連同已經封存的）用掉的 token 合計。失敗的請求、沒有寫回去的背景結果不在存檔裡；完整的帳在 AI 工坊的「用量」。</Hint></span>
          <span class="val" data-log-usage>輸入 {{ eng.usage.total.input }} · 輸出 {{ eng.usage.total.output }} · 快取讀 {{ eng.usage.total.cacheRead }} · 快取寫 {{ eng.usage.total.cacheWrite }}</span>
          <span class="df">完整的在 AI 工坊</span>
        </div>
        <p class="sgrp">逐項開關<Hint>判讀（把你寫的字判成選項）與文字槽（標題、說明、彈幕、貼文、鑑定書、口白）各自一列。一列要「AI 開關」的總開關、這一列的開關都開才會問 AI；關掉的那一項照原本的字或規則，遊戲照樣玩得下去。有些項目在 AI 工坊也有一格背景開關，兩邊都開才算開。</Hint></p>
        <div class="grid2" data-slot-switches>
        <div v-for="r in SLOT_ROWS" :key="r.id" class="srow" :class="{ chg: !slotOn(r), off: !s.useAi }" :data-slot-row="r.id">
          <span class="nm2">{{ r.name }}<Hint :text="r.hint" /></span>
          <button type="button" class="sw" role="switch" :aria-checked="slotOn(r)" :aria-label="r.name" :class="{ on: slotOn(r) }" :data-slot-switch="r.id" @click="setRow(s, r, !slotOn(r))" />
          <span class="df">預設 <b>開</b></span>
        </div>
        </div>
        <div class="go"><button type="button" class="btn sm" @click="toWorkshop('chains')">更細的在 AI 工坊</button></div>
        <div class="srow"><span class="nm2">逾時<Hint>收到文字、思考或工具呼叫時，就重新計時。這一項不能調整。</Hint></span><span class="val">閒置 3 分鐘</span><span class="df">固定</span></div>
      </template>

      <template v-else-if="tab === 'prompt'">
        <p class="sgrp">提示詞都在 AI 工坊</p>
        <div class="srow"><span class="nm2">目前的提示詞組</span><span class="val">{{ s.promptSet }}</span><button type="button" class="btn sm" @click="toWorkshop('sets')">切換</button></div>
        <div class="srow"><span class="nm2">文風</span><span class="val">霓虹黑色</span><button type="button" class="btn sm" @click="toWorkshop('shared')">編輯</button></div>
        <div class="srow"><span class="nm2">正文正則</span><span class="val">4 條，全部開著</span><button type="button" class="btn sm" @click="toWorkshop('shared')">編輯</button></div>
      </template>

      <template v-else-if="tab === 'filter'">
        <div class="lock"><span class="lk">LOCK</span><b>所有角色皆為成年人。</b><Hint>這一條不能關。生成的人年齡下限是 18；建角、匯入與世界編輯器都會擋下低於 18 的年齡。</Hint></div>
        <div class="lock"><span class="lk">RULE</span><b>這是世界的固定規則，寫在 AI 工坊的任務提示詞裡，預設帶著，可以在 AI 工坊改。</b><Hint>只有年齡是底線：所有角色都是成年人。</Hint></div>
        <p class="sgrp">題材<Hint>{{ inRun ? '這一頁改的是目前這一局的內容篩選，存在這一局的存檔裡，改了馬上生效（戰鬥中改不了）；不會動到下一局建角時的預設。' : '現在沒有進行中的局，這一頁改的是下一局建角時內容篩選的預設；進了一局之後，這一頁改的是那一局自己的篩選。' }}關掉一項時，相關的事件不觸發，戰敗事件改走不含那個題材的分支。感載與橋參數同時是戰鬥與竄網的規則，不受篩選影響。</Hint></p>
        <p class="t-fine" data-filter-scope>{{ inRun ? '目前這一局的篩選（只影響這一局）' : '下一局建角的預設（還沒有進行中的局）' }}</p>
        <div class="grid2">
        <div v-for="r in FILTER_LIST" :key="r.k" class="srow" :class="{ chg: !filterOn(r.k) }">
          <span class="nm2">{{ r.name }}<Hint :text="r.hint" /></span>
          <button type="button" class="sw" role="switch" :aria-checked="filterOn(r.k)" :aria-label="r.name" :class="{ on: filterOn(r.k) }" @click="toggleFilter(r.k)" />
          <span class="df">預設 <b>開</b></span>
        </div>
        </div>
      </template>

      <template v-else-if="tab === 'game'">
        <RuleFields :run="inRun" />
        <WorldPackSwap v-if="life" />
        <p class="sgrp">NPC 的日子與穿著鎖<Hint>NPC 在你不看的時候也會過日子（搬家、換工作、談戀愛）。這幾個數字存在這一局裡：幾天擲一次（關掉就整個停住、不補擲）、你離開很久時一次最多補擲幾次、專情的門檻（對你的親密度到了這個數字，他的日子就不會再有別的戀情）。</Hint></p>
        <div v-if="!life" class="empty-note" data-life-none>開始一局之後才能調。</div>
        <div v-else class="grid2" data-life>
          <div class="srow" data-life-every>
            <span class="nm2">幾天擲一次<Hint>{{ LIFE_EVERY_RANGE[0] }}～{{ LIFE_EVERY_RANGE[1] }} 天；關掉時 NPC 的日子停住。</Hint></span>
            <span v-if="life.npcLifeEvery === 0" class="val" data-life-every-val>關</span>
            <input v-else type="number" class="inp num" :value="life.npcLifeEvery" aria-label="幾天擲一次" data-life-every-input @change="onEvery">
            <button type="button" class="sw" role="switch" :aria-checked="life.npcLifeEvery !== 0" aria-label="NPC 的日子" :class="{ on: life.npcLifeEvery !== 0 }" data-life-every-switch @click="toggleEvery" />
          </div>
          <div class="srow" data-life-catchup>
            <span class="nm2">補擲上限<Hint>{{ LIFE_CATCHUP_RANGE[0] }}～{{ LIFE_CATCHUP_RANGE[1] }} 次。</Hint></span>
            <input type="number" class="inp num" :value="life.npcLifeCatchup" aria-label="補擲上限" data-life-catchup-input @change="onCatchup">
            <span />
          </div>
          <div class="srow" data-life-intimate>
            <span class="nm2">專情的門檻<Hint>{{ LIFE_INTIMATE_RANGE[0] }}～{{ LIFE_INTIMATE_RANGE[1] }}；關掉時對你再親密的人也照樣有自己的戀情。</Hint></span>
            <span v-if="life.npcLifeIntimate === null" class="val" data-life-intimate-val>關</span>
            <input v-else type="number" class="inp num" :value="life.npcLifeIntimate" aria-label="專情的門檻" data-life-intimate-input @change="onIntimate">
            <button type="button" class="sw" role="switch" :aria-checked="life.npcLifeIntimate !== null" aria-label="專情的門檻" :class="{ on: life.npcLifeIntimate !== null }" data-life-intimate-switch @click="toggleIntimate" />
          </div>
          <div class="srow" data-dress-lock>
            <span class="nm2">穿著鎖<Hint>事件、任務、打工要求的穿著，換上之後會鎖住、不能自己脫，到期才解。關掉時那些要求只換衣服，不鎖。存在這一局裡。</Hint></span>
            <span class="val" data-dress-lock-val>{{ dressLock ? '開' : '關' }}</span>
            <button type="button" class="sw" role="switch" :aria-checked="dressLock" aria-label="穿著鎖" :class="{ on: dressLock }" data-dress-lock-switch @click="toggleDressLock" />
          </div>
        </div>
        <p class="sgrp" data-seduce-group>成人相關：誘惑進場景的門檻<Hint>存在這一局裡；舊存檔沒設過就是預設值。AI 關著時本來就不進場景，不受這個數字影響。</Hint></p>
        <div v-if="!life" class="empty-note" data-seduce-none>開始一局之後才能調。</div>
        <div v-else class="grid2" data-seduce>
          <div class="srow" :class="{ chg: seduceAt !== SCENE_AFFINITY }" data-seduce-affinity>
            <span class="nm2">誘惑開成人場景要的親密度<Hint>誘惑成功之後，遊戲先看「有沒有可能」才去問 AI 要不要進成人場景：對方對你的親密度到這個數字以上，或你們的傾向對得上，才問；都沒有就不問、不進場景，日誌寫沒進的原因。看的是這一次行動開始之前的親密度。數字越小越容易進，0 是不看親密度。這只決定要不要去問：進不進、怎麼進還是 AI 判斷，你也可以在場景開始前略過。範圍 {{ SCENE_AFFINITY_RANGE[0] }}～{{ SCENE_AFFINITY_RANGE[1] }}，每次 {{ SCENE_AFFINITY_STEP }}，預設 {{ SCENE_AFFINITY }}。</Hint></span>
            <input type="number" class="inp num" :min="SCENE_AFFINITY_RANGE[0]" :max="SCENE_AFFINITY_RANGE[1]" :step="SCENE_AFFINITY_STEP" :value="seduceAt" aria-label="誘惑開成人場景要的親密度" data-seduce-affinity-input @change="onSeduce">
            <span class="df">預設 <b>{{ SCENE_AFFINITY }}</b></span>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'display'">
        <p class="sgrp">顯示<Hint>這一頁是這台機器的偏好，所有存檔共用。</Hint></p>
        <div class="grid2">
        <div class="srow" :class="{ chg: !st.isDefault('uiLanguage') }" data-ui-language-row>
          <span class="nm2">介面語言<Hint>畫面上的字在顯示時轉成簡體，資料、存檔與匯出的檔案維持繁體。你輸入的字、提示詞預覽與 AI 寫的正文不轉。AI 寫哪一種字另外在「AI 開關」頁選。</Hint></span>
          <span class="seg"><button v-for="[v, n] in [['zh-Hant', '繁體'], ['zh-Hans', '简体']] as const" :key="v" type="button" :class="{ on: s.uiLanguage === v }" :data-ui-language="v" @click="s.uiLanguage = v">{{ n }}</button></span>
          <span class="df">預設 <b>繁體</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('fontSize') }">
          <span class="nm2">字級</span>
          <span class="seg"><button v-for="[v, n] in [['small', '小'], ['normal', '中'], ['large', '大']] as const" :key="v" type="button" :class="{ on: s.fontSize === v }" @click="s.fontSize = v">{{ n }}</button></span>
          <span class="df">預設 <b>中</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('proseFont') }">
          <span class="nm2">正文字型</span>
          <span class="seg"><button v-for="v in ['黑體', '宋體'] as const" :key="v" type="button" :class="{ on: s.proseFont === v }" @click="s.proseFont = v">{{ v }}</button></span>
          <span class="df">預設 <b>黑體</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('logOrder') }" data-log-order-row>
          <span class="nm2">日誌方向<Hint>新的紀錄放在最上面或最下面，切了馬上生效。判定卡永遠在最新的那一頭；「載入更早的紀錄」在舊的那一頭。</Hint></span>
          <span class="seg"><button v-for="o in LOG_ORDERS" :key="o.id" type="button" :class="{ on: s.logOrder === o.id }" :data-log-order="o.id" @click="s.logOrder = o.id">{{ o.name }}</button></span>
          <span class="df">預設 <b>新的在最上面</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('logTier') }" data-log-tier-row>
          <span class="nm2">日誌顯示範圍<Hint>日誌分四層：大量流水（戰鬥每一拍、走進走出、搭車每一站）、不重要的、會寫正文的、已經有正文的。選的層以下的藏起來；走路、記帳、背景補字這類系統記帳不管選哪個都不顯示。帳單到期、契約警告與逾期、外派出事、倒帶、離隊、簽約解約、子網結束、擂台結果永遠算第 4 層。只影響畫面，紀錄和存檔都照舊。</Hint></span>
          <span class="seg"><button v-for="o in LOG_TIERS" :key="o.id" type="button" :class="{ on: s.logTier === o.id }" :title="o.hint" :data-log-tier="o.id" @click="s.logTier = o.id">{{ o.name }}</button></span>
          <span class="df">預設 <b>全部</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('logKeep') }" data-log-keep-row>
          <span class="nm2">完整保留最近幾則日誌<Hint>存檔時，比這更舊的紀錄整理成只有文字的精簡紀錄（時間、地點、簡述、你寫的那一句、正文、思考）；插圖、續寫、重寫、變更列表不能再用，已經畫過的插圖還看得到。精簡的紀錄在日誌最舊的那一頭「封存的紀錄」。存檔時才整理存檔檔案，讀檔後才看得到封存（存檔後目前這一局的畫面不會變）。範圍 {{ LOG_KEEP_MIN }}～{{ LOG_KEEP_MAX }}，這台機器的偏好，不進存檔。</Hint></span>
          <input type="number" class="inp num" :min="LOG_KEEP_MIN" :max="LOG_KEEP_MAX" step="50" :value="s.logKeep" aria-label="完整保留最近幾則日誌" data-log-keep-input @change="onKeep">
          <span class="df">預設 <b>{{ LOG_KEEP_DEFAULT }}</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('logPage') }" data-log-page-row>
          <span class="nm2">一次畫幾則<Hint>日誌一次畫最新這麼多則；畫太多會慢，太少要一直按。範圍 {{ LOG_PAGE_RANGE.min }}～{{ LOG_PAGE_RANGE.max }}。</Hint></span>
          <input type="number" class="inp num" :min="LOG_PAGE_RANGE.min" :max="LOG_PAGE_RANGE.max" :step="LOG_PAGE_RANGE.step" :value="s.logPage" aria-label="一次畫幾則" data-log-page-input @change="onPage('logPage', $event)">
          <span class="df">預設 <b>{{ LOG_PAGE }}</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('logMore') }" data-log-more-row>
          <span class="nm2">每次多載幾則<Hint>按「載入更早的紀錄」（和封存的紀錄）一次多畫幾則。範圍 {{ LOG_PAGE_RANGE.min }}～{{ LOG_PAGE_RANGE.max }}。</Hint></span>
          <input type="number" class="inp num" :min="LOG_PAGE_RANGE.min" :max="LOG_PAGE_RANGE.max" :step="LOG_PAGE_RANGE.step" :value="s.logMore" aria-label="每次多載幾則" data-log-more-input @change="onPage('logMore', $event)">
          <span class="df">預設 <b>{{ LOG_PAGE }}</b></span>
        </div>
        <div class="srow" :class="{ chg: !st.isDefault('neon') }">
          <span class="nm2">霓虹強度<Hint>面板的呼吸燈與發光。關掉時只留粉色的焦點。</Hint></span>
          <span class="seg"><button v-for="v in ['關', '弱', '標準'] as const" :key="v" type="button" :class="{ on: s.neon === v }" @click="s.neon = v">{{ v }}</button></span>
          <span class="df">預設 <b>標準</b></span>
        </div>
        <div v-for="[k, n, h] in ([['reduceMotion', '減少動態', '關掉 DNA 鏈的流動、量條的波浪與走路的動畫。'], ['districtAccent', '區的強調色', '進入一個區時，介面的強調色換成那一區的顏色。關掉時全程用紫。'], ['logSummary', '日誌顯示摘要', '日誌每一則上面先畫一塊摘要（這一步發生了什麼：時間地點、簡述、擲骰與結果），下面才是正文。關掉時有正文的那一則只畫正文；沒有正文的照樣畫摘要。'], ['foldAdult', '成人報告卡摺疊', '紀錄裡的成人場景摺成一行，點開才顯示。'], ['guidePopups', '跳出指南', '第一次遇到一個系統時跳出指南。']] as Array<[BoolKey, string, string]>)" :key="k" class="srow" :class="{ chg: !st.isDefault(k) }">
          <span class="nm2">{{ n }}<Hint :text="h" /></span>
          <button type="button" class="sw" role="switch" :aria-checked="s[k]" :aria-label="n" :class="{ on: s[k] }" @click="s[k] = !s[k]" />
          <span class="df">預設 <b>{{ st.defaults[k] ? '開' : '關' }}</b></span>
        </div>
        </div>
        <div class="go"><button type="button" class="btn sm" @click="st.reset()">全部恢復預設</button></div>
        <template v-if="!isTouch()">
        <p class="sgrp">快捷鍵<Hint>在主畫面、家園、子網、地點有用；打字時與對話框開著時，移動與字母鍵不作用（Esc 照樣關對話框）。這一版不能改鍵。</Hint></p>
        <div class="grid2 keys">
          <div v-for="k in SHORTCUTS" :key="k.name" class="krow"><span class="kk"><kbd v-for="x in k.keys" :key="x">{{ x }}</kbd></span><span>{{ k.name }}</span></div>
        </div>
        </template>
      </template>

      <SoundTab v-else-if="tab === 'sound'" />

      <template v-else>
        <p class="sgrp">讀檔與存檔<Hint>存檔只存在這台機器的瀏覽器裡（localStorage）；要換機器就用「讀檔與存檔」裡的匯出。委託副本的快照與回退也在那裡。</Hint></p>
        <div class="grid2">
        <div v-for="(slot, i) in sv.slots" :key="i" class="srow">
          <span class="nm2">第 {{ i + 1 }} 格</span>
          <span class="val">{{ slot ? slot.label : '空' }}</span>
          <span class="seg"><button type="button" :class="{ 'is-unavailable': !eng.hasCharacter }" :aria-disabled="!eng.hasCharacter || undefined" :title="eng.hasCharacter ? undefined : '還沒有讀進來的局，沒有東西可以存。'" data-save-slot @click="eng.hasCharacter ? save(i) : ui.toast('還沒有讀進來的局，沒有東西可以存。', 'warn')">存到這裡</button><button type="button" :class="{ 'is-unavailable': !slot }" :aria-disabled="!slot || undefined" :title="slot ? undefined : '這一格是空的。'" @click="slot ? load(i) : ui.toast('這一格是空的。', 'warn')">讀取</button></span>
        </div>
        </div>
        <SaveClashNote v-if="clash" :slot="clash.slot" :saved="clash.saved" :now="clash.now" @yes="save(clash.slot, true)" @no="clash = null" />
        <div class="go"><button type="button" class="btn sm pri" @click="ui.open('saves')">打開讀檔與存檔</button></div>
      </template>
    </section>
  </Dialog>
</template>

<style scoped>
.sgrp { font-size: var(--fs-sm); font-weight: 900; letter-spacing: 2px; color: var(--ink-2); margin: var(--space-5) 0 var(--space-3); display: flex; align-items: center; gap: var(--space-3); }
.sgrp::after { content: ""; flex: 1; height: 2px; background: var(--line); }
.sgrp:first-child { margin-top: 0; }
.grid2 > .srow { margin-bottom: 0; }
.keys { --col-min: 260px; }
.num { width: 84px; background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--line); color: var(--ink); padding: var(--space-3); font: inherit; }
.krow { display: flex; gap: var(--space-4); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); }
.kk { display: inline-flex; gap: var(--space-2); min-width: 112px; flex-wrap: wrap; }
.srow { display: grid; grid-template-columns: minmax(120px, 1fr) auto auto; gap: var(--space-3) var(--space-5); align-items: center; padding: var(--space-4) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); }
.srow.chg { box-shadow: inset 3px 0 0 var(--a); }
.srow.off { opacity: .42; filter: grayscale(.85); }
.nm2 { font-weight: 800; font-size: var(--fs-ui); display: flex; align-items: center; gap: var(--space-3); }
.df { font-size: var(--fs-fine); color: var(--ink-3); text-align: right; }
.df b { color: var(--ink-2); }
.val { font: 800 var(--fs-sm) var(--mono); color: var(--ink); min-width: 0; overflow-wrap: anywhere; }
.seg { display: inline-flex; gap: var(--space-2); flex-wrap: wrap; }
.seg button { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-3) var(--space-4); background: var(--bg-term); color: var(--ink-3); border: 0; cursor: pointer; white-space: nowrap; }
.seg button.on { background: var(--a); color: #fff; }
.sw { width: 42px; height: 22px; border-radius: 11px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); position: relative; cursor: pointer; border: 0; padding: 0; }
.sw::after { content: ""; position: absolute; top: 4px; left: 4px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink-3); transition: left var(--dur-fast); }
.sw.on { background: var(--a); box-shadow: none; }
.sw.on::after { left: 24px; background: #fff; }
.lock { display: flex; gap: var(--space-4); align-items: center; padding: var(--space-4) var(--space-4); background: #2A1A2A; box-shadow: inset 3px 0 0 var(--hp); font-size: var(--fs-ui); margin-bottom: var(--space-3); }
.lk { font: 900 var(--fs-tiny) var(--mono); color: var(--hp); border: 1px solid var(--hp); padding: var(--space-1) var(--space-2); border-radius: 4px; }
.diffs { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-3); }
.dcard { padding: var(--space-4) var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); font-weight: 800; cursor: pointer; }
.dcard.on { background: var(--bg-3); box-shadow: inset 0 0 0 2px var(--a); }
@media (max-width: 720px) {
  .srow { grid-template-columns: 1fr auto; }
  .srow .df { display: none; }
  .srow .seg { grid-column: 1 / -1; }
  .diffs { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
