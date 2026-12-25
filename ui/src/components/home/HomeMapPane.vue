<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import GridMap from '../GridMap.vue'
import Hint from '../Hint.vue'
import Tabs from '../Tabs.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { isTouch, withKey } from '../../lib/breakpoints'
import { useMedia } from '../../lib/useMedia'
import { fitSpan, homeViewport, viewStart } from '../../lib/mapViewport'
import type { useHomeBoard } from '../../lib/useHomeBoard'
import type { Point } from '../../data/types'

/**
 * 家園的地圖區（0az；UI.md 12 節）：主畫面左欄，取代街區圖。走路與擺設兩個模式、格子地圖、擺設的工具列。
 * 全部狀態與動作來自 `useHomeBoard`（lib）；放不放得下、能不能做與原因都是引擎的，這裡只編排。
 */
const props = defineProps<{ b: ReturnType<typeof useHomeBoard>; /** 指路要標的那一格（大門；lib/wayView） */ way?: Point | null }>()
const e = useEngine()
const ui = useUi()
/** 還沒出過門（0hy）：開場白停在「門外有人」之類的地方，玩家不知道下一步是出門；人在家裡、從來沒有出門的報告，就在地圖上寫一句。出過門之後不再出現 */
const neverWent = computed(() => !e.state.reports.some((r) => r.action === 'home.exit'))

// ---- 手機與用手指點的畫面：格子至少 32px，放不下就只畫一部分，跟著人、家具的預覽與選取捲（桌機照舊畫整張） ----
const root = ref<HTMLElement | null>(null)
const width = ref(0)
const phone = useMedia('--bp-phone')
const low = useMedia('--bp-phone-low')
let seen: ResizeObserver | null = null
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  seen = new ResizeObserver(() => { width.value = root.value?.clientWidth || width.value })
  seen.observe(root.value)
})
onBeforeUnmount(() => seen?.disconnect())
/** 橫放的手機：方向鈕與模式列在地圖右邊（.mapfit），圖高由 GridMap 照剩下的地方量，這裡先抓畫面的 62% */
const PAD_W = 212
/** 平板：左欄很高，圖可以佔到畫面高的四成五，一般的住處上下整間畫得完，床不會被切一半（v0.1.7） */
const TABLET_H = 0.45
const viewport = computed(() => (width.value > 0 && (phone.value || isTouch()) ? (low.value ? homeViewport(width.value - PAD_W, window.innerHeight * 0.62) : homeViewport(width.value, phone.value ? width.value * 0.75 : window.innerHeight * TABLET_H)) : undefined))
const cam = ref<Point | null>(null)
/** 要看得到的那一格：走路是自己，擺設是拿著的家具的預覽或選取的家具 */
const focus = computed<Point | null>(() => (props.b.mode === 'walk' ? props.b.mePos : props.b.placing ? props.b.hover : props.b.selFurn ? { x: props.b.selFurn.x, y: props.b.selFurn.y } : null))
/** 走路一直跟著；擺設時點得到的格子本來就在畫面上，不動（再點同一格要點得到），在畫面外的才捲過去 */
watch([focus, viewport, () => props.b.sheet], ([p, v]) => {
  if (!p) return
  const sh = props.b.sheet, c = cam.value
  if (props.b.mode === 'build' && v && sh && c) {
    const vw = fitSpan(sh.w, v.w, 0), vh = fitSpan(sh.h, v.h, 0), x = viewStart(c.x, sh.w, vw), y = viewStart(c.y, sh.h, vh)
    if (p.x >= x && p.x < x + vw && p.y >= y && p.y < y + vh) return
  }
  cam.value = { x: p.x, y: p.y }
}, { immediate: true })
/** 方向鈕移預覽：一步一步跟著捲 */
function step(d: Point) { props.b.onStep(d); if (props.b.mode === 'build') cam.value = props.b.hover }
</script>

<template>
  <div ref="root" class="homepane mapfit" data-home-map>
    <div class="mh mapinfo">
      <Tabs :model-value="b.mode" :tabs="[{ id: 'walk', label: '走路', disabled: !b.inside }, { id: 'build', label: '擺設' }]" @update:model-value="b.switchMode" @blocked="ui.toast('你不在家裡面，先回家才能走動。', 'warn')" />
      <span v-if="b.sizeText" class="k" data-map-size>{{ b.sizeText }}</span>
      <button v-if="!b.inside" type="button" class="btn sm" data-home-close @click="b.closeBrowse">回街上</button>
      <Hint title="家園地圖">走路：點地板，你會照最短的路走過去；走到大門或家具旁邊時，「這裡」會列出能做的事（黃框的是預設選項<span class="by-key">，按 E 就會做</span>，大門是出門）。住戶與訪客會自己走動。擺設：點家具選取，可以轉向<span class="by-key">（R）</span>、移動、收起；從「家具」分頁擺新的，預覽綠色是放得下、紅色是放不下並寫出原因。<span class="by-key">鍵盤：方向鍵或 WASD 走一格（擺設時是移動游標），E 互動或放下；不必先點地圖。</span>擺設只能在家裡。日誌與行動列照常顯示，在家裡也能開直播、休息、自由行動；擺設時工具列只留「地圖」與「更多」，沒有背包，家具都在「家具」分頁。</Hint>
    </div>
    <template v-if="!b.layout || !b.sheet">
      <div class="empty-note" data-no-layout>{{ b.cur ? `${b.cur.name}的這一級還沒有畫好地圖。` : '你現在沒有住處。' }}</div>
      <div v-if="b.cur" class="nomap" data-nomap-actions>
        <ReasonButton sm :reason="e.rest.sleepBlock()" data-nomap-sleep @go="b.sleepInBed">睡覺</ReasonButton>
        <button type="button" class="btn sm" data-nomap-tidy @click="b.tidy">整理家具</button>
      </div>
    </template>
    <GridMap v-else :w="b.sheet.w" :h="b.sheet.h" :cell="b.cellView" :objects="b.objects" :tokens="b.tokens" :areas="b.areas" :way="way" :max-cell="62" :viewport="viewport" :center="cam" :slack="0" :fit-view="low" label="家園的格子地圖"
      @cell="b.onCell" @object="b.onObject" @hover="b.onHover" @step="step" @enter="b.onEnter" />
    <p v-if="b.inside && neverWent" class="t-fine out-hint" data-out-hint>想出門的時候：走到大門那一格，點「這裡」的「出門」。</p>
    <div v-if="!b.inside && b.layout" class="outside" data-outside>
      <span>你不在家裡面，只能擺設。走到住處的設施上，「這裡」會列出「回家」。</span>
      <ReasonButton sm :reason="e.home.enterBlock()" data-enter @go="b.enterHome">回家</ReasonButton>
    </div>
    <div v-if="b.mode === 'build'" class="buildbar mapmore" data-buildbar>
      <template v-if="b.placing">
        <span class="tag hot">擺放：{{ b.placing.name }}</span>
        <button type="button" class="btn sm" data-rotate @click="b.rotate">{{ withKey('轉向', 'R') }}</button>
        <button type="button" class="btn sm" @click="b.placing = null; b.lastReason = null">取消</button>
        <span v-if="b.ghostReason || b.lastReason" class="blocking" data-ghost-reason>{{ b.ghostReason || b.lastReason }}</span>
      </template>
      <template v-else-if="b.selFurn">
        <span class="tag hot">{{ b.selFurn.name }}</span>
        <button type="button" class="btn sm" data-rotate @click="b.rotate">{{ withKey('轉向', 'R') }}</button>
        <button type="button" class="btn sm" data-move @click="b.startMove">移動</button>
        <ReasonButton sm :reason="e.home.pickUpBlock(b.selFurn.uid)" data-pick-up @go="b.putAway">收起</ReasonButton>
        <span v-if="b.lastReason" class="blocking">{{ b.lastReason }}</span>
      </template>
      <span v-else class="k">點一件家具選取，或從「家具」分頁擺一件新的。</span>
    </div>
  </div>
</template>

<style scoped>
.mh { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); flex-wrap: wrap; }
.mh .k { margin-left: auto; }
.buildbar { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); min-height: 34px; }
.out-hint { margin: var(--space-3) 0 0; color: var(--ink-2); }
.outside { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); font-size: var(--fs-fine); color: var(--ink-3); }
.nomap { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
/* 橫放：模式列與擺設的工具列都排在方向鍵下面，地圖留在旁邊 */
@media (--bp-phone-low) {
  .homepane { --map-side: 12; grid-template: "map keys" auto "map info" auto "map more" 1fr / auto minmax(0, 1fr); }
}
</style>
