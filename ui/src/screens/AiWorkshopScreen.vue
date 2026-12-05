<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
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
import { useGuides } from '../lib/useGuides'
import { CAT_NAMES } from '../lib/workshopView'
import '../styles/workshop.css'

/**
 * AI 工坊（PROMPTS 第 2 節、樣稿 docs/mockups/ai-workshop.html）。和世界編輯器同一套殼：左樹、中編輯、右預覽與變數與檢查。
 * 只編排：提示詞組存在瀏覽器、切換時交給引擎（stores/workshop.ts）；預覽、比較、變數字典、檢查都是引擎 studio/prompts 的純函式。
 * 和設定共用同一個 settings store（PROMPTS 2.14 節）：設定裡也有的項目標「設定裡也有」。
 * M7-ui-workshop-b：模型與路由（每個任務的來源、備用、參數）、試跑（任務頁）、用量、請 AI 看一下（檢查欄）、世界書接引擎；生圖還是舊的示意版（第 37 張）。
 */
const route = useRoute()
const router = useRouter()
const ws = useWorkshop()
const ui = useUi()
useGuides().trigger('g_ai')

const pane = ref<'tree' | 'edit' | 'side'>('edit')
const PANES = [{ id: 'tree', label: '清單' }, { id: 'edit', label: '編輯' }, { id: 'side', label: '預覽與檢查' }]
const SIDES: Array<{ id: Side; label: string }> = [{ id: 'preview', label: '預覽' }, { id: 'vars', label: '變數' }, { id: 'check', label: '檢查' }]
const sideTabs = computed(() => SIDES.map((s) => ({ ...s, ...(s.id === 'check' && ws.counts.error ? { dot: true } : {}) })))
/** 右欄有意義的分頁：和任務與共用的提示詞有關的 */
const hasSide = computed(() => ws.top === 'shop' && ['task', 'shared', 'chains'].includes(ws.cat))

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
  ws.save()
  const c = ws.counts
  ui.toast(`存下來了；提示詞組存在這個瀏覽器，所有存檔共用。檢查：錯誤 ${c.error}、警告 ${c.warning}、提醒 ${c.info}（只提醒，不擋）。`)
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
      <b data-set-name>提示詞組「{{ ws.draft.name }}」</b>
      <span v-if="ws.dirty" class="tag warn" data-dirty>有還沒存的改動</span>
      <span class="tag" :class="{ warn: ws.counts.error }" data-head-counts>檢查：錯誤 {{ ws.counts.error }}、警告 {{ ws.counts.warning }}、提醒 {{ ws.counts.info }}</span>
      <span v-if="ws.compare.counts.open" class="tag warn" data-head-open>{{ ws.compare.counts.open }} 處衝突沒處理</span>
      <span class="grow" />
      <button type="button" class="btn sm" @click="router.push('/'); ui.openRoot('settings', { tab: 'ai' })">回到設定</button>
      <button type="button" class="btn sm" :class="{ 'is-unavailable': !ws.dirty }" :aria-disabled="!ws.dirty || undefined" data-revert @click="ws.dirty && revert()">還原</button>
      <button type="button" class="btn sm pri" :class="{ 'is-unavailable': !ws.dirty }" :aria-disabled="!ws.dirty || undefined" data-save @click="ws.dirty && save()">存下來</button>
      <Tabs v-model="ws.top" :tabs="[{ id: 'shop', label: '工坊' }, { id: 'compare', label: '和預設比較', dot: ws.compare.counts.open > 0 }, { id: 'sets', label: '提示詞組與匯入' }]" />
    </header>
    <div class="lockline frame"><span class="lk">LOCK</span><b>有些東西在這裡看得到，但是不能改。</b><Hint>全員成年（H5）、由內容篩選產生的內容界線、輸出格式、工具定義與退路都鎖住；其他硬規則（H1～H4、H6～H17）可以各自關掉。任務的清單與任務鏈的主幹由遊戲決定，不能新增任務。遊戲的內容在世界編輯器裡改，這裡只管它們怎麼送給 AI。</Hint></div>

    <template v-if="ws.top === 'shop'">
      <div class="panes"><Tabs v-model="pane" :tabs="hasSide ? PANES : PANES.slice(0, 2)" /></div>
      <div class="cols" :data-pane="pane">
        <div class="panel cut pad c-tree" :class="{ show: pane === 'tree' }"><TaskTree /></div>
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
