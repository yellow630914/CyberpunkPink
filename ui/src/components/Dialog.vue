<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useUi } from '../stores/ui'
import { announceUi } from '../lib/uiSound'
import { withKey } from '../lib/breakpoints'

/**
 * 對話框的外框（UI.md 第 16 節的 AppDialog）：斜切角；手機上是全螢幕頁、左上「← 返回」。
 * 關掉回到打開它的地方；Esc 由 DialogHost 處理（只關最上面那一個）。
 */
const props = withDefaults(defineProps<{ entryId: number; title: string; sub?: string; size?: 'sm' | 'md' | 'lg' | 'xl'; stacked?: boolean; locked?: boolean; free?: boolean; noBackdropClose?: boolean; label?: string; alert?: boolean; silent?: boolean }>(), { size: 'lg' })
const emit = defineEmits<{ (e: 'close'): void }>()
/** 嵌在外殼視窗（人脈、媒體）的分頁裡：不畫自己的外框與遮罩，只畫抬頭的附件、正文與底列；開關、Esc、返回都由外殼管 */
const embedded = inject<boolean>('dialogEmbedded', false)
const ui = useUi()
const box = ref<HTMLElement | null>(null)
let dropLayer: (() => void) | null = null
onMounted(() => {
  if (embedded) return
  box.value?.focus(); announceUi('ui_open')
  // 開著蓋全畫面視窗就不留開著的選單（選單在遮罩底下看不見）；不在 stack 裡的視窗（entryId 0：事件、任務結果）掛成一層，Esc 才知道它在最上面（0jz）
  if (!props.free) ui.menuOpen = false
  if (props.entryId === 0 && !props.free) dropLayer = ui.addLayer({ get locked() { return !!props.locked }, close: () => close() })
})
onBeforeUnmount(() => dropLayer?.())
/** free（0jn）：不蓋全畫面的遮罩、不吃遮罩的點擊，視窗縮在右下角；底下的畫面（例：中間人的店）照樣點得到。只有視窗本身吃點擊 */
/** locked：擋住別的操作的視窗（事件）：沒有關閉鈕、點外面不關；要回應才會消失 */
/** size sm：只有兩三行的小視窗（確認、開播、化妝室、接觸卡）；手機上照樣是置中的小框，不佔整頁 */
/** label：朗讀用的名字（不給就用 title）；alert：危險確認（alertdialog）；silent：鎖住的視窗點遮罩什麼都不做（不說話、不替狀態列按鈕） */
/**
 * 鎖住的視窗（事件、任務點、副本選面）的遮罩蓋在狀態列上（0jr）：玩家按到上面的鈕只會點到遮罩。
 * 0kg：快速存檔、快速讀檔不開視窗、不離開眼前的事（F5、F9 本來就能用），所以點到這兩顆就替它們按下去（以前一律只吐一句說明，
 * 而且只在最上面 56px 內才說；手機上存讀檔那一排掉到第二列，點了完全沒反應）；點到狀態列的其他地方，不論高度都說明原因。
 */
function lockedClick(ev: MouseEvent) {
  const under = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(ev.clientX, ev.clientY) : []
  const bar = under.some(el => el.closest('[data-status-bar]'))
  if (!bar && !(under.length === 0 && ev.clientY < 56)) return
  const quick = under.map(el => el.closest<HTMLElement>('[data-quicksave-btn], [data-quickload-btn]')).find(Boolean)
  if (quick) { quick.click(); return }
  ui.toast('眼前有事要先回應，現在不能開存檔與讀檔的視窗；快速存檔（F5）與快速讀檔（F9）可以用。', 'warn')
}
function close(ev?: MouseEvent) {
  if (props.locked) { if (ev && !props.silent) lockedClick(ev); return }
  emit('close'); ui.close(props.entryId) }
</script>

<template>
  <div v-if="embedded" class="embed" :aria-label="title">
    <p v-if="sub" class="embed-sub">{{ sub }}</p>
    <div v-if="$slots.header" class="embed-hd"><slot name="header" /></div>
    <div class="embed-body"><slot /></div>
    <div v-if="$slots.footer" class="embed-ft"><slot name="footer" /></div>
  </div>
  <div v-else class="overlay" :class="{ stacked, free, locked: locked && !free, short: size === 'sm' }" :data-dialog-free="free ? '' : undefined" @mousedown.self="!noBackdropClose && close($event)">
    <section ref="box" class="dlg cut" :class="size" :role="alert ? 'alertdialog' : 'dialog'" aria-modal="true" :aria-label="label ?? title" tabindex="-1">
      <header class="hd" data-judge-free>
        <button v-if="!locked" type="button" class="back" data-sfx="cancel" aria-label="返回" @click="close()">←<span> 返回</span></button>
        <div class="tt"><b>{{ title }}</b><small v-if="sub">{{ sub }}</small></div>
        <div class="extra"><slot name="header" /></div>
        <button v-if="!locked" type="button" class="x" data-sfx="cancel" aria-label="關閉" :title="withKey('關閉', 'Esc')" @click="close()">✕</button>
      </header>
      <div class="body"><slot /></div>
      <footer v-if="$slots.footer" class="ft"><slot name="footer" /></footer>
    </section>
  </div>
</template>

<style scoped>
.embed { display: grid; gap: var(--space-4); min-width: 0; }
.embed-sub { margin: 0; color: var(--ink-3); font-size: var(--fs-xs); }
.embed-hd { display: flex; gap: var(--space-3); flex-wrap: wrap; min-width: 0; }
.embed-ft { border-top: 2px solid var(--line); padding-top: var(--space-4); display: flex; gap: var(--space-3); justify-content: flex-end; flex-wrap: wrap; }
.overlay { --status-clear: 60px; position: fixed; inset: 0; z-index: var(--z-dialog); background: color-mix(in srgb, var(--scrim) 72%, transparent); display: grid; place-items: center; padding: var(--space-6); }
.overlay.free { background: none; pointer-events: none; place-items: end end; padding: var(--space-5); }
.free .dlg { pointer-events: auto; max-height: 48vh; }
.overlay.stacked { background: color-mix(in srgb, var(--scrim) 55%, transparent); padding: var(--space-8); }
/* 鎖住的視窗（事件、任務點）：上面留出狀態列那一列（0ki）。視窗一高（任務點的正文長、選項多）就從最上面蓋下來，視窗不夠寬的畫面（約 1180px 以下）
   快速存檔、快速讀檔鈕正好被視窗本身蓋住：看不到、點下去點到視窗，lockedClick 根本接不到。留出來，鈕一直看得到、點得到（手機是整頁視窗，不套）。 */
@media (min-width: 721px) {
  .overlay.locked { padding-top: var(--status-clear); }
  .overlay.locked .dlg { max-height: calc(100vh - var(--status-clear) - var(--space-6)); }
}
.dlg { width: min(1180px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; background: var(--bg); background-image: var(--grid); box-shadow: inset 0 0 0 2px var(--a); outline: none; min-width: 0; }
.dlg.md { width: min(760px, 100%); }
.dlg.sm { width: min(520px, 100%); }
.dlg.xl { width: min(1320px, 100%); }
.stacked .dlg { box-shadow: inset 0 0 0 2px var(--a), 0 0 0 9999px transparent; }
.hd { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4) var(--space-5); border-bottom: 2px solid var(--line); background: var(--bg-term); min-width: 0; }
.tt { display: grid; min-width: 0; }
.tt b { font-size: var(--fs-section); font-weight: var(--fw-title); letter-spacing: 1px; }
.tt small { color: var(--ink-3); font-size: var(--fs-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.extra { flex: 1; display: flex; justify-content: flex-end; gap: var(--space-3); min-width: 0; flex-wrap: wrap; }
.back { display: none; }
.x, .back { background: var(--bg-2); border: 0; color: var(--ink-2); font: 900 var(--fs-md) var(--font); padding: var(--space-3) var(--space-4); cursor: pointer; flex: none; }
.x:hover, .back:hover { background: var(--a); color: var(--on-a); }
.body { flex: 1; min-height: 0; overflow: auto; padding: var(--space-4); }
.ft { border-top: 2px solid var(--line); padding: var(--space-4) var(--space-5); display: flex; gap: var(--space-3); justify-content: flex-end; flex-wrap: wrap; }
@media (--bp-phone) {
  .overlay, .overlay.stacked { padding: 0; place-items: stretch; }
  .overlay.locked { padding: 0; }
  .overlay.locked .dlg { max-height: none; }
  /* 開場小窗停在底部分頁列的上面，不蓋住它（DialogHost 不在主畫面底下，--mtabs-h 取不到時用同一個高度） */
  .overlay.free { --mtabs: var(--mtabs-h, 64px); place-items: end stretch; padding-bottom: calc(var(--mtabs) + var(--qbadge-h, 0px) + env(safe-area-inset-bottom, 0px)); }
  .free .dlg, .free .dlg.md { height: auto; max-height: 48dvh; }
  .dlg, .dlg.md, .dlg.xl { width: 100%; max-height: none; height: 100dvh; clip-path: none; }
  .back { display: inline-flex; }
  .x { display: none; }
  .overlay.short { padding: var(--space-4); place-items: center; }
  .short .dlg.sm { height: auto; max-height: calc(100dvh - 32px); }
  .short .back { display: none; }
  .short .x { display: inline-flex; margin-left: auto; }
  /* 抬頭盡量矮：附件（一顆「?」、一兩個鈕）放得下就和標題同一排，放不下（分頁）才自己一排 */
  .hd { padding: var(--space-3) var(--space-4); gap: var(--space-3) var(--space-4); flex-wrap: wrap; }
  .tt { flex: 999 1 150px; }
  .extra { flex: 1 1 auto; justify-content: flex-start; order: 3; }
  .extra:empty { display: none; }
  /* 分頁折行時，後面那一顆「?」跟在同一排的右邊，不自己掉一排 */
  .extra :deep(> .tabs) { flex: 1 1 200px; }
  .body { padding: var(--space-4); }
}
/* 橫放的手機很矮：抬頭只佔一排 */
@media (--bp-phone-low) {
  .overlay.free { --mtabs: var(--mtabs-h, 46px); }
  .hd { padding: var(--space-2) var(--space-4); flex-wrap: nowrap; }
  .tt { flex: 0 1 auto; }
  .extra { flex: 1; order: 0; justify-content: flex-end; }
  .extra :deep(> .tabs) { justify-content: flex-end; }
  .ft { padding: var(--space-2) var(--space-4); }
}
</style>
