<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Overlay from '../components/Overlay.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import { useGuides, GUIDE_CATEGORY_NAME } from '../lib/useGuides'
import { guidePicture } from '../lib/guideImage'
import { withKey } from '../lib/breakpoints'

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
const pic = computed(() => (props.guideId ? guidePicture(props.guideId, i.value, pages.value[i.value]?.image) : null))
/** 點圖放大看：Esc、返回鍵、點哪裡都只關放大的圖，不關指南（Overlay 掛成一層） */
const zoomed = ref(false)
const zoomClose = ref<HTMLButtonElement | null>(null)
watch(zoomed, on => { if (on) void nextTick(() => zoomClose.value?.focus()) })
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
      <!-- 沒有圖的頁不畫圖、不畫空框，也不印「圖：」描述（0ll-C）；有沒有圖看 lib/guideImage -->
      <figure v-if="pic" class="fig cut-sm" data-guide-figure>
        <button type="button" class="zoom" title="點一下放大" data-judge-free data-guide-zoom-open @click="zoomed = true"><img :key="pic.src" :src="pic.src" :alt="pic.alt" :width="pic.w" :height="pic.h" class="pic"></button>
      </figure>
      <Teleport to="body">
        <Overlay v-if="zoomed && pic" class="gd-zoom" close-on="any" aria-label="放大看" data-guide-zoom @close="zoomed = false">
          <div class="gd-pan"><img :src="pic.src" :alt="pic.alt" :width="pic.w" :height="pic.h"></div>
          <button ref="zoomClose" type="button" class="btn sm pri" data-judge-free @click.stop="zoomed = false">{{ withKey('關閉', 'Esc') }}</button>
        </Overlay>
      </Teleport>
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
.fig { margin: 0; min-height: 140px; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; text-align: center; padding: var(--space-5); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); color: var(--ink-3); font-size: var(--fs-sm); gap: var(--space-3); }
/* 圖不撐破視窗，也不把底下兩三句話擠出去 */
.fig .pic { max-width: 100%; max-height: 48dvh; width: auto; height: auto; display: block; }
.zoom { max-width: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; }
.gd-zoom { z-index: calc(var(--z-toast) + 10); grid-template-columns: minmax(0, 1fr); align-content: center; gap: var(--space-4); padding: var(--space-5); background: color-mix(in srgb, var(--scrim) 85%, transparent); cursor: zoom-out; }
.gd-pan { max-width: 100%; max-height: calc(100dvh - 120px); overflow: auto; }
.gd-pan img { display: block; max-width: 100%; max-height: calc(100dvh - 120px); width: auto; height: auto; }
.txt { margin: 0; font-size: var(--fs-md); line-height: var(--lh-prose); }
.chk { display: inline-flex; align-items: center; gap: var(--space-3); font-size: var(--fs-xs); color: var(--ink-2); cursor: pointer; }
.grow { flex: 1; }
@media (--bp-phone) {
  /* 視窗照內容的高度貼著底邊：不留空白，換頁時按鈕不跳位置 */
  .guide-top { align-items: end; }
  .guide-top :deep(.dlg.md) { height: auto; max-height: 100dvh; }
  /* 圖滿版：吃掉視窗正文的內距，不畫框。先放得下字，直的圖用剩下的高度（一層一層都縮得下去，不用算高度） */
  .guide-top :deep(.body), .gd, .fig, .zoom { display: flex; flex-direction: column; min-height: 0; }
  .txt { flex: none; }
  .fig { margin: calc(var(--space-4) * -1) calc(var(--space-4) * -1) 0; padding: 0; clip-path: none; box-shadow: none; }
  .fig .pic { width: 100%; max-height: none; min-height: 0; object-fit: contain; }
  /* 放大看：整張縮進畫面和視窗裡一樣小，改成原尺寸、用手指推著看 */
  .gd-pan img { min-width: 100%; max-width: none; max-height: none; }
}
</style>
