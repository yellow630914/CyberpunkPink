<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import Overlay from '../components/Overlay.vue'
import RoutePage from '../components/workshop/RoutePage.vue'
import UsagePane from '../components/workshop/UsagePane.vue'
import TaskTree from '../components/workshop/TaskTree.vue'
import TaskPage from '../components/workshop/TaskPage.vue'
import ChainsPage from '../components/workshop/ChainsPage.vue'
import SharedPage from '../components/workshop/SharedPage.vue'
import ComparePage from '../components/workshop/ComparePage.vue'
import SetsPage from '../components/workshop/SetsPage.vue'
import PreviewPane from '../components/workshop/PreviewPane.vue'
import VarsPane from '../components/workshop/VarsPane.vue'
import CheckPane from '../components/workshop/CheckPane.vue'
import LorePane from '../components/workshop/LorePane.vue'
import ImagePane from '../components/workshop/ImagePane.vue'
import LogPane from '../components/workshop/LogPane.vue'
import { useWorkshop, type Side } from '../stores/workshop'
import { useUi } from '../stores/ui'
import { useEngine } from '../stores/engine'
import { useKeepPlace } from '../lib/keepPlace'
import { useGuides } from '../lib/useGuides'
import { CAT_NAMES } from '../lib/workshopView'
import '../styles/workshop.css'

/**
 * AI 工坊（PROMPTS 第 2 節、樣稿 docs/mockups/ai-workshop.html）。和世界編輯器同一套殼：左樹、中編輯、右預覽與變數與檢查；桌機三欄各自捲，頂列一直看得到。
 * 第一眼只放常用的（減量方案）：沒改時沒有「存下來」與「還原」，沒有錯就不寫錯誤的數字；不能改的東西收在「?」。Ctrl+S 存。
 * 只編排：提示詞組存在瀏覽器、切換時交給引擎（stores/workshop.ts）；預覽、比較、變數字典、檢查都是引擎 studio/prompts 的純函式。
 * 和設定共用同一個 settings store（PROMPTS 2.14 節）：設定裡也有的項目標「設定裡也有」。
 * M7-ui-workshop-b：模型與路由（每個任務的來源、備用、參數）、試跑（任務頁）、用量、請 AI 看一下（檢查欄）、世界書接引擎、生圖。
 */
const route = useRoute()
const router = useRouter()
const ws = useWorkshop()
const ui = useUi()
const eng = useEngine()
useGuides().triggerUi('ai')

const pane = ref<'tree' | 'edit' | 'side'>('edit')
const PANES = [{ id: 'tree', label: '清單' }, { id: 'edit', label: '編輯' }, { id: 'side', label: '預覽與檢查' }]
const SIDES: Array<{ id: Side; label: string }> = [{ id: 'preview', label: '預覽' }, { id: 'vars', label: '變數' }, { id: 'check', label: '檢查' }]
const sideTabs = computed(() => SIDES.map((s) => ({ ...s, ...(s.id === 'check' && ws.counts.error ? { dot: true } : {}) })))
/** 右欄有意義的分頁：和任務與共用的提示詞有關的 */
const hasSide = computed(() => ws.top === 'shop' && ['task', 'shared', 'chains'].includes(ws.cat))

useKeepPlace('workshop', pane, ['.c-tree', '.c-edit', '.c-side', '.one > .panel'], { ready: ws.load(), keep: () => route.query.cat === undefined })

onMounted(async () => {
  const q = route.query.cat
  if (q === 'sets') ws.top = 'sets'
  else if (q === 'compare') ws.top = 'compare'
  else if (typeof q === 'string' && CAT_NAMES.some(([c]) => c === q)) { ws.top = 'shop'; ws.cat = q as never }
  await ws.load()
})

// 檢查或比較點下去：捲到那一段
watch(() => ws.focus, async (id) => {
  if (!id) return
  pane.value = 'edit'
  await nextTick()
  await nextTick()
  document.getElementById(id)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  ws.focus = null
})

function save(): void {
  if (!ws.dirty) return
  ws.save()
  const n = ws.counts.error
  ui.toast(n ? `存下來了。檢查有 ${n} 個錯誤（只提醒，不擋）。` : '存下來了。')
}
function onKey(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); save() }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
/** 錯誤的數字點下去：開右欄的檢查（那一頁沒有右欄就回任務頁） */
function toCheck(): void {
  ws.top = 'shop'
  if (!hasSide.value) ws.cat = 'task'
  ws.side = 'check'
  pane.value = 'side'
}
/** 回到設定：沒有局時設定開在標題畫面上。先等換完頁（換頁會關掉對話框）再開 */
async function toSettings(): Promise<void> {
  await router.push(eng.hasCharacter ? '/' : '/title')
  await nextTick()
  ui.openRoot('settings', { tab: 'ai' })
}
/** 去世界編輯器：這一組有沒存的先問（存下來／丟掉／留著），去了再回來還停在這裡 */
const leaving = ref(false)
function toEditor(how?: 'save' | 'drop'): void {
  if (how === 'save') save()
  if (how === 'drop') ws.revert()
  leaving.value = ws.dirty
  if (!leaving.value) void router.push('/editor')
}
function revert(): void {
  ws.revert()
  ui.toast('還原成上次存的樣子了。')
}
</script>

<template>
  <div class="aw">
    <StatusBar back bare title="AI 工坊" />
    <header class="topbar">
      <b data-set-name>提示詞組「{{ ws.draft.name }}」</b><Hint title="不能改的">全員成年、由內容篩選產生的內容界線、輸出格式與工具定義都鎖住；其他硬規則可以各自關掉。任務的清單與任務鏈的主幹由遊戲決定。遊戲的內容在世界編輯器裡改，這裡只管它們怎麼送給 AI。</Hint>
      <button v-if="ws.counts.error" type="button" class="tag warn chainbtn" data-head-counts @click="toCheck">{{ ws.counts.error }} 個錯誤</button>
      <button v-if="ws.compare.counts.open" type="button" class="tag warn chainbtn" data-head-open @click="ws.top = 'compare'">{{ ws.compare.counts.open }} 處衝突沒處理</button>
      <span class="grow" />
      <template v-if="ws.dirty">
        <span class="tag warn" data-dirty>還沒存</span>
        <button type="button" class="btn sm" data-revert @click="revert()">還原</button>
        <button type="button" class="btn sm pri" title="Ctrl+S" data-save @click="save()">存下來</button>
      </template>
      <button type="button" class="btn sm" data-to-editor @click="toEditor()">世界編輯器</button>
      <button type="button" class="btn sm" data-to-settings @click="toSettings">設定</button>
      <Tabs v-model="ws.top" :tabs="[{ id: 'shop', label: '工坊' }, { id: 'compare', label: '和預設比較', dot: ws.compare.counts.open > 0 }, { id: 'sets', label: '提示詞組與匯入' }]" />
    </header>
    <Overlay v-if="leaving" close-on="click" aria-label="還沒存" data-leave-editor @close="leaving = false">
      <div class="panel cut pad leave">
        <p>這一組有還沒存的改動。</p>
        <div class="go left">
          <button type="button" class="btn sm pri" data-leave="save" @click="toEditor('save')">存下來再去</button>
          <button type="button" class="btn sm" data-leave="drop" @click="toEditor('drop')">丟掉</button>
          <button type="button" class="btn sm" data-leave="keep" @click="leaving = false">留著</button>
        </div>
      </div>
    </Overlay>

    <template v-if="ws.top === 'shop'">
      <div class="panes"><Tabs v-model="pane" :tabs="hasSide ? PANES : PANES.slice(0, 2)" /></div>
      <div class="cols" :class="{ noside: !hasSide }" :data-pane="pane">
        <div class="panel cut pad c-tree" :class="{ show: pane === 'tree' }"><TaskTree @pick="pane = 'edit'" /></div>
        <section class="panel cut pad ed c-edit" :class="{ show: pane === 'edit' }" aria-label="編輯區">
          <TaskPage v-if="ws.cat === 'task'" :tkey="ws.selected" />
          <ChainsPage v-else-if="ws.cat === 'chains'" />
          <SharedPage v-else-if="ws.cat === 'shared'" />
          <LorePane v-else-if="ws.cat === 'lore'" />
          <ImagePane v-else-if="ws.cat === 'image'" />
          <RoutePage v-else-if="ws.cat === 'route'" />
          <UsagePane v-else-if="ws.cat === 'usage'" />
          <LogPane v-else />
        </section>
        <aside v-if="hasSide" class="panel cut pad c-side" :class="{ show: pane === 'side' }" aria-label="預覽與檢查">
          <Tabs v-model="ws.side" :tabs="sideTabs" />
          <div class="mt">
            <PreviewPane v-if="ws.side === 'preview'" />
            <VarsPane v-else-if="ws.side === 'vars'" />
            <CheckPane v-else />
          </div>
        </aside>
      </div>
    </template>
    <div v-else-if="ws.top === 'compare'" class="one"><section class="panel cut pad"><ComparePage /></section></div>
    <div v-else class="one"><section class="panel cut pad"><SetsPage /></section></div>
  </div>
</template>

<style scoped>
.leave { width: min(360px, calc(100vw - var(--space-6))); background: var(--bg-1); }
.leave p { margin: 0 0 var(--space-4); font-weight: 800; }
</style>
