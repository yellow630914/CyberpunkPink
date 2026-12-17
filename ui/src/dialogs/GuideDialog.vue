<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import Dialog from '../components/Dialog.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import { useGuides, GUIDE_CATEGORY_NAME } from '../lib/useGuides'

/**
 * 指南的跳出視窗（UI 3.6 節）：置中、不蓋滿畫面；一張一到四頁，每頁一張示意圖加兩三句話。
 * 底下一個勾選「之後不要再跳出指南」，和設定「顯示」頁的「跳出指南」是同一個值。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; guideId?: string }>()
const st = useSettings()
const ui = useUi()
const { markSeen, unoffer } = useGuides()
const route = useRoute()
const path0 = route.path
const eng = useEngine()
const meta = computed(() => (props.guideId ? eng.guides.of(props.guideId) : null))
const pages = computed(() => meta.value?.pages ?? [])
const i = ref(0)
/** 0kd：玩家真的看到才算看過（框開著超過一小段、或按了知道了／下一頁）；一開就被換頁關掉的不算，回主畫面再跳 */
const SEEN_MS = 600
let seen = false
let timer: ReturnType<typeof setTimeout> | null = null
function see() { if (seen) return; seen = true; if (timer) clearTimeout(timer); if (props.guideId && meta.value) markSeen(props.guideId) }
onMounted(() => { timer = setTimeout(see, SEEN_MS) })
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  if (!seen && props.guideId && route.path !== path0) unoffer(props.guideId)
})
function next() { see(); i.value++ }
function done() { see(); ui.close(props.entryId) }
const noPopup = computed({ get: () => !st.s.guidePopups, set: v => { st.s.guidePopups = !v } })
</script>

<template>
  <Dialog class="guide-top" style="z-index: calc(var(--z-dialog) + 1)" :entry-id="entryId" :stacked="stacked" :title="`指南・${meta?.title ?? ''}`" :sub="meta ? (GUIDE_CATEGORY_NAME[meta.category] ?? meta.category) : ''" size="md">
    <template #header><span class="sys">{{ meta ? (GUIDE_CATEGORY_NAME[meta.category] ?? meta.category) : '指南' }}</span><span v-if="pages.length" class="pg mono">{{ i + 1 }}／{{ pages.length }}</span></template>
    <div v-if="pages.length" class="gd">
      <figure class="fig cut-sm"><span class="mono">圖</span>{{ pages[i].image }}</figure>
      <p class="txt">{{ pages[i].text }}</p>
    </div>
    <div v-else class="gd">
      <p class="txt">找不到這張指南。</p>
    </div>
    <template #footer>
      <label class="chk"><input v-model="noPopup" type="checkbox">之後不要再跳出指南（直接收進備忘錄）</label>
      <span class="grow" />
      <ReasonButton free sm :reason="i === 0 ? '這是第一頁。' : null" @go="i--">上一頁</ReasonButton>
      <button v-if="i < pages.length - 1" type="button" class="btn sm" @click="next">下一頁</button>
      <button type="button" class="btn sm pri" @click="done">知道了</button>
    </template>
  </Dialog>
</template>

<style scoped>
.sys { font: 900 var(--fs-tiny) var(--mono); padding: var(--space-1) var(--space-3); border-radius: 4px; background: var(--bg-2); color: var(--ram); }
.pg { font-size: var(--fs-sm); color: var(--ink-3); }
.gd { display: grid; gap: var(--space-4); }
.fig { margin: 0; min-height: 140px; display: grid; place-items: center; text-align: center; padding: var(--space-5); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); color: var(--ink-3); font-size: var(--fs-sm); gap: var(--space-3); }
.fig .mono { font-size: var(--fs-tiny); color: var(--ram); letter-spacing: 2px; }
.txt { margin: 0; font-size: var(--fs-md); line-height: var(--lh-prose); }
.chk { display: inline-flex; align-items: center; gap: var(--space-3); font-size: var(--fs-xs); color: var(--ink-2); cursor: pointer; }
.grow { flex: 1; }
</style>
