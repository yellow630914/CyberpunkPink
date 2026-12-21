<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import { useGuides, GUIDE_CATEGORY_NAME } from '../lib/useGuides'
import { guideImageSrc } from '../lib/guideImage'

/**
 * 指南的跳出視窗（UI 3.6 節）：置中、不蓋滿畫面；一張一到四頁，每頁一張示意圖加兩三句話。
 * 底下一個勾選「之後不要再跳出指南」，和設定「顯示」頁的「跳出指南」是同一個值。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; guideId?: string }>()
const st = useSettings()
const ui = useUi()
const { markSeen } = useGuides()
const eng = useEngine()
const meta = computed(() => (props.guideId ? eng.guides.of(props.guideId) : null))
const pages = computed(() => meta.value?.pages ?? [])
const i = ref(0)
const imageSrc = computed(() => guideImageSrc(pages.value[i.value]?.image))
/** 只能按指南上的按鈕（或 Esc、返回、✕）關：關掉就算看過；遮罩點了不關。伺服端渲染不會卸載，不記看過 */
let seen = false
function see() { if (seen) return; seen = true; if (props.guideId && meta.value && eng.guides.log().unseen.includes(props.guideId)) markSeen(props.guideId) }
onBeforeUnmount(see)
function next() { see(); i.value++ }
function done() { see(); ui.close(props.entryId) }
const noPopup = computed({ get: () => !st.s.guidePopups, set: v => { st.s.guidePopups = !v } })
</script>

<template>
  <Dialog class="guide-top" style="z-index: calc(var(--z-dialog) + 1)" :entry-id="entryId" :stacked="stacked" no-backdrop-close :title="`指南・${meta?.title ?? ''}`" :sub="meta ? (GUIDE_CATEGORY_NAME[meta.category] ?? meta.category) : ''" size="md">
    <template #header><span class="sys">{{ meta ? (GUIDE_CATEGORY_NAME[meta.category] ?? meta.category) : '指南' }}</span><span v-if="pages.length" class="pg mono">{{ i + 1 }}／{{ pages.length }}</span></template>
    <div v-if="pages.length" class="gd">
      <!-- 0ll-C：頁上的 image 現在都是「圖：主畫面全景……」這種給畫師的描述、沒有圖檔；只有真的是圖檔位址時才畫圖，不畫空的佔位框 -->
      <figure v-if="imageSrc" class="fig cut-sm" data-guide-figure><img :src="imageSrc" alt="" class="pic"></figure>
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
.fig .pic { max-width: 100%; height: auto; display: block; }
.txt { margin: 0; font-size: var(--fs-md); line-height: var(--lh-prose); }
.chk { display: inline-flex; align-items: center; gap: var(--space-3); font-size: var(--fs-xs); color: var(--ink-2); cursor: pointer; }
.grow { flex: 1; }
</style>
