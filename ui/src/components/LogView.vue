<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { TextInfo } from '@engine/src'
import { placeTail } from '../lib/displayName'
import { withoutAdultMark } from '../lib/adultMark'
import type { LogEntry } from '../stores/game'
import type { EngineLogEntry } from '../lib/engineView'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { anchorShift, revealShift, tidySummary, archiveLabel, archiveMoreLabel, isFollowing, layoutEntries, normalizeOrder, olderLabel, olderLeft, shownAfterLoad, windowCount } from '../lib/logWindow'
import type { Band, LogOrder } from '../lib/logWindow'
import { groupAfter } from '../lib/imageView'
import { liveParagraphs } from '../lib/engineView'
import { rollMargin } from '../lib/lifeView'
import IllustrateBar from './image/IllustrateBar.vue'
import SceneFigure from './image/SceneFigure.vue'
import MoreTextBar from './MoreTextBar.vue'
import LogLiveText from './LogLiveText.vue'
import UncheckedNote from './UncheckedNote.vue'
import LogArchiveRow from './LogArchiveRow.vue'
/**
 * 紀錄（UI.md 3.2 節）：系統行、正文、網內的段落、擲骰行、變化。
 * illustrate（主畫面才開；M7-ui-image-b）：每一則多一顆「插圖」，圖插在分鏡指定的段落之後（段落照引擎的分法）。
 */
const props = defineProps<{ entries: Array<LogEntry | EngineLogEntry>; /** 報告 id → 那一份報告留下的錄影紀錄（引擎的 media；主畫面才給） */ records?: Record<string, Array<{ id: string; got: boolean }>>; illustrate?: boolean; /** 最舊的那一頭接封存的紀錄（M7-log-ui-2；主畫面才給） */ archive?: boolean; /** 蓋掉設定的日誌方向（預覽與測試用；平常讀設定） */ order?: LogOrder }>()
const eng = useEngine()
const settings = useSettings()
/**
 * 日誌的方向與分頁（M7-log-ui；UI.md 3.2 節）：entries 是新的在前（store 的 log）。
 * 方向讀設定（切了馬上生效）；一次只畫最新 LOG_PAGE 則，「載入更早的紀錄」放在比較舊的那一頭；
 * 寫作中的那一則更舊時一路畫到它。判定卡（外面用 latest 插槽放進來）永遠在最新的那一頭。
 */
const order = computed<LogOrder>(() => props.order ?? normalizeOrder(settings.s.logOrder))
const shown = ref(settings.s.logPage)
/** 封存的紀錄（M7-log-ui-2）：完整的紀錄畫完（沒有更早的了）才接上來；一樣分頁載入，一開始一則都不畫（只有標題與按鈕） */
const archShown = ref(0)
const archAll = computed(() => (props.archive ? eng.archivedRows : []))
const archCount = computed(() => Math.min(archAll.value.length, archShown.value))
const archRows = computed(() => layoutEntries(archAll.value, archCount.value, order.value))
const archLeft = computed(() => olderLeft(archAll.value.length, archCount.value))
const loadArchive = (): void => { archShown.value = shownAfterLoad(archAll.value.length, archCount.value, settings.s.logMore) }
/**
 * 開場白（0cw／0dl；dev/adr/0095）：併進開場白的那幾則（引擎 textInfo.coveredBy 有值：錨有正文或正在寫）不另列，讀錨的正文；
 * 錨的摘要區把它們的摘要接在後面（照時間順序）。錨沒有正文（AI 關、失敗、停掉、讀檔後）引擎不給 coveredBy，一則一則照舊。判斷全是引擎的，這裡只藏與接。
 */
const coverOf = (e: LogEntry | EngineLogEntry): string | null => ('kind' in e ? eng.textInfo(String(e.id))?.coveredBy ?? null : null)
const listed = computed(() => props.entries.filter((e) => coverOf(e) === null))
const coveredSums = computed(() => {
  const m = new Map<string, string[]>()
  for (let i = props.entries.length - 1; i >= 0; i--) {
    const e = props.entries[i]!
    const by = coverOf(e)
    const sum = 'summary' in e ? withoutAdultMark(tidySummary(e.summary ?? '')) : ''
    if (by === null || sum === '') continue
    m.set(by, [...(m.get(by) ?? []), sum])
  }
  return m
})
const coveredOf = (e: LogEntry | EngineLogEntry): string[] => (coveredSums.value.get(String(e.id)) ?? [])
const oldestWriting = computed(() => {
  let m = -1
  for (const t of eng.liveTexts) {
    if (t.status !== 'writing') continue
    const i = listed.value.findIndex((e) => String(e.id) === t.key || String(e.id) === t.report)
    if (i > m) m = i
  }
  return m
})
const count = computed(() => windowCount(listed.value.length, shown.value, oldestWriting.value))
const rows = computed(() => layoutEntries(listed.value, count.value, order.value))
const left = computed(() => olderLeft(listed.value.length, count.value))
const loadOlder = (): void => { shown.value = shownAfterLoad(listed.value.length, count.value, settings.s.logMore) }
// 換局、讀檔：回到最新一頁；設定改了「一次畫幾則」也回到最新一頁
watch(() => eng.state.run, () => { shown.value = settings.s.logPage; archShown.value = 0 })
watch(() => settings.s.logPage, (n) => { shown.value = n })
/** 這則紀錄的圖：段落序號（1 起算）→ 圖的鍵 */
const figuresOf = (e: LogEntry | EngineLogEntry): Map<number, Array<{ key: string; after: number; stale: boolean }>> => (props.illustrate ? groupAfter(eng.images.figuresOf(String(e.id)), e.prose.length) : new Map())
// 打開時、新的紀錄進來時、換局讀檔之後：對畫面上畫出來的每一則問引擎有沒有插圖（問過的不再問）
const loadScenes = (force = false): void => { if (props.illustrate) void eng.images.loadScenesFor([...rows.value.map((e) => String(e.id)), ...archRows.value.map((e) => e.id)], force) }
watch(() => [...rows.value.map((e) => String(e.id)), ...archRows.value.map((e) => e.id)].join('|'), () => loadScenes())
watch(() => eng.state.run, () => loadScenes(true))

/**
 * 捲動（照 Elondia「停在接近最新那頭才跟著捲」）：用一個錨點記住畫面，內容變高變矮（新紀錄、串流的字、載入更早的紀錄、展開思考）時把錨點補回原來的位置。
 * 停在最新那頭附近：錨點是最新那一頭的邊（newTop 在最上、newBottom 在最下）→ 新的內容照常看到；
 * 往回翻了：錨點是畫面上第一則看得到的紀錄 → 畫面不動、不被拉回。載入更早的紀錄、換方向也走同一條路，位置不跳。
 * 捲動的容器不固定（桌機是日誌那一塊、手機是整頁），每次現找；瀏覽器自己的捲動錨定關掉，免得兩邊各補一次。
 */
const root = ref<HTMLElement | null>(null)
const edge = ref<HTMLElement | null>(null)
let snap: { id: string | null; off: number; top: number } | null = null
/** 使用者最後一次捲動時是不是停在最新那一頭（0ll-a：內容或捲動容器的大小變了，只有這個為真才把最新那一頭帶回畫面） */
let following = true
let ro: ResizeObserver | null = null
let roScroller: ResizeObserver | null = null
let observedScroller: HTMLElement | null = null
let raf = 0
const touched = new Set<HTMLElement>()
const isDoc = (el: HTMLElement | null): boolean => !el || el === document.documentElement || el === document.body
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if (o === 'auto' || o === 'scroll' || o === 'overlay') return p
  }
  return null
}
const viewOf = (sc: HTMLElement | null): Band => {
  if (isDoc(sc)) return { top: 0, bottom: window.innerHeight }
  const r = sc!.getBoundingClientRect()
  return { top: r.top, bottom: r.bottom }
}
const bandOf = (el: HTMLElement): Band => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom } }
const tops = (sc: HTMLElement | null): number => (isDoc(sc) ? window.scrollY : sc!.scrollTop)
const entryEls = (): HTMLElement[] => Array.from(root.value?.querySelectorAll<HTMLElement>('[data-log-id]') ?? [])
/** 日誌沒有畫在畫面上（手機停在別的分頁）：量到的都是 0，不能拿來改記下的位置 */
const hidden = (): boolean => (root.value?.getClientRects().length ?? 0) === 0
function takeSnap(refollow = true): void {
  const r = root.value
  if (!r || !edge.value || hidden()) return
  const sc = scrollerOf(r)
  if (sc && !touched.has(sc)) { sc.style.overflowAnchor = 'none'; touched.add(sc) }
  watchScroller(sc)
  const view = viewOf(sc)
  // 0lm-a：停在最新那頭、捲動位置沒有往回（只是內容先長高、補償還沒做）時不重算，免得一次長出一大段被誤判成「往回翻」；只有往回捲（或被瀏覽器夾短）才重新量
  if (refollow && !(following && snap && tops(sc) >= snap.top)) following = isFollowing(order.value, view, bandOf(r))
  if (following) { snap = { id: null, off: bandOf(edge.value).top - view.top, top: tops(sc) }; return }
  const first = entryEls().find((el) => el.getBoundingClientRect().bottom > view.top)
  snap = first ? { id: first.dataset.logId ?? null, off: first.getBoundingClientRect().top - view.top, top: tops(sc) } : null
}
function restore(): void {
  if (hidden()) return
  const r = root.value
  if (!r || !edge.value || !snap) { takeSnap(); return }
  const sc = scrollerOf(r)
  // 記下錨點之後使用者（或別的東西）又捲過了：那份記錄已經不準，重記一份，這一次不補
  if (tops(sc) !== snap.top) { takeSnap(); return }
  const view = viewOf(sc)
  const el = snap.id === null ? edge.value : entryEls().find((x) => x.dataset.logId === snap!.id)
  if (el) {
    const d = anchorShift(snap.off, el.getBoundingClientRect().top - view.top)
    if (d !== 0) { if (isDoc(sc)) window.scrollBy(0, d); else sc!.scrollTop += d }
  }
  // 0lm-a：停在最新那頭的，補完之後最新那一頭還在畫面外（捲到一半內容又長了）就再帶回來
  if (following) { const d2 = revealShift(order.value, viewOf(sc), edge.value.getBoundingClientRect().top); if (d2 !== 0) { if (isDoc(sc)) window.scrollBy(0, d2); else sc!.scrollTop += d2 } }
  takeSnap(false)
}
/**
 * 捲動容器自己的大小變了（0ll-a：地圖那一塊變高變矮、桌機視窗縮放，日誌那一塊跟著變矮）：內容沒變，ResizeObserver 看不到；
 * 原本停在最新那頭的，最新那一頭會掉到可視範圍外，要帶回來；往回翻的不動。
 */
function watchScroller(sc: HTMLElement | null): void {
  if (sc === observedScroller) return
  roScroller?.disconnect()
  observedScroller = sc
  if (sc && typeof ResizeObserver !== 'undefined') { roScroller ??= new ResizeObserver(() => { if (following) revealLatest(); else takeSnap() }); roScroller.observe(sc) }
}
/** 把最新那一頭帶進畫面（打開、換方向）；已經看得到就不動 */
function revealLatest(): void {
  const r = root.value
  if (!r || !edge.value || hidden()) return
  const sc = scrollerOf(r)
  const view = viewOf(sc)
  const d = revealShift(order.value, view, edge.value.getBoundingClientRect().top)
  if (d !== 0) { if (isDoc(sc)) window.scrollBy(0, d); else sc!.scrollTop += d }
  takeSnap()
}
/** 手機切回「紀錄」分頁：往回翻到一半離開的，把離開時的那一則放回原來的位置；停在最新那一頭的（或那一則已經不在了）帶到最新，回 true */
function resume(): boolean {
  const el = !following && snap?.id ? entryEls().find((x) => x.dataset.logId === snap!.id) : undefined
  if (!el || !snap || !root.value) { following = true; revealLatest(); return true }
  const sc = scrollerOf(root.value)
  const d = anchorShift(snap.off, el.getBoundingClientRect().top - viewOf(sc).top)
  if (d !== 0) { if (isDoc(sc)) window.scrollBy(0, d); else sc!.scrollTop += d }
  takeSnap()
  return following
}
const onScroll = (ev: Event): void => {
  // 0lm-a：只看日誌自己的捲動容器；思考框、判定卡、清單等別的元素捲動（capture 會收到）不是使用者在翻日誌
  const sc = root.value ? scrollerOf(root.value) : null
  const t = ev.target
  if (!(isDoc(sc) ? t === document || t === document.documentElement || t === document.body : t === sc)) return
  if (raf) return
  raf = requestAnimationFrame(() => { raf = 0; takeSnap() })
}
onMounted(() => {
  loadScenes()
  revealLatest()
  // 剛掛上時版面還沒排好（切回分頁、從家園擺設回來）：下一格畫面再帶一次
  requestAnimationFrame(() => { if (following) revealLatest() })
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  if (typeof ResizeObserver !== 'undefined' && root.value) { ro = new ResizeObserver(() => restore()); ro.observe(root.value) }
})
onBeforeUnmount(() => {
  document.removeEventListener('scroll', onScroll, { capture: true })
  ro?.disconnect()
  roScroller?.disconnect()
  if (raf) cancelAnimationFrame(raf)
  for (const el of touched) el.style.overflowAnchor = ''
})
// 新的一則進來（睡醒、回家、結帳、事件選完）：原本停在最新那頭的，等畫完再確認最新那一頭看得到
watch(() => listed.value[0]?.id, async () => { await nextTick(); if (following) revealLatest() })
// 換方向：馬上換擺法，再把最新那一頭帶進畫面
watch(order, async () => { await nextTick(); revealLatest() })
// 手機從別的分頁切回「紀錄」（lib/useMobileTabs）
defineExpose({ revealLatest, resume })
/**
 * 插圖與續寫／重寫的工具列：只有引擎說「有正文」的那一則才畫（M7-ui-wire-3／8a；取代「沒有正文就收起來」的暫定判斷）。
 * 這一份是怎麼回事全讀引擎的 textInfo（status、merged、why、chainName）：written 畫工具列；quiet（這一種照設計不寫：日常、輿論戰的一步、同地方的走動、接委託）
 * 與 off（AI 或寫正文關著）在系統行標「不寫正文」「沒有正文」，原因（why）放進說明；merged 標「併進上一條」；none（系統紀錄）什麼都不標。
 * 寫作中、沒寫成的重寫在 LogLiveText；沒過格式檢查（narration.unchecked）在 UncheckedNote。
 */
const infoOf = (e: LogEntry | EngineLogEntry): TextInfo | null => ('kind' in e && !('retracted' in e && e.retracted) ? eng.textInfo(String(e.id)) : null)
const canIllustrate = (e: LogEntry | EngineLogEntry): boolean => !!props.illustrate && infoOf(e)?.status === 'written'
/** 系統行上的標記：[字, 說明, 種類]；說明是引擎的 why 與鏈名 */
const marksOf = (e: LogEntry | EngineLogEntry): Array<{ text: string; title: string; key: string }> => {
  const i = infoOf(e)
  if (!i || i.status === 'none') return []
  const chain = i.chainName ? `（${i.chainName}）` : ''
  const out: Array<{ text: string; title: string; key: string }> = []
  if (i.status === 'quiet') out.push({ text: '不寫正文', title: `${i.why ?? '這一種不寫正文。'}${chain}`, key: 'quiet' })
  else if (i.status === 'off') out.push({ text: '沒有正文', title: `${i.why ?? ''}${chain}`, key: 'off' })
  if (i.merged) out.push({ text: '併進上一條', title: `這一份沒有算新的一條，併進上一條${chain}。`, key: 'merged' })
  return out
}
/** 「不寫正文」「沒有正文」「併進上一條」玩家看不懂（0i7）：不畫成標籤，原因放在那一行的滑鼠提示裡 */
const marksTitle = (e: LogEntry | EngineLogEntry): string | undefined => {
  const ms = marksOf(e)
  return ms.length ? ms.map((m) => `${m.text}：${m.title}`).join('\n') : undefined
}
/**
 * 寫正文在背景（M7-live-text）：那一則有即時正文而且已經有字時，用它換掉摘要（或上一版）顯示，寫作中最後一段帶游標。
 * 字是引擎的（store 的 liveOf；結尾的 <covered> 引擎已經拿掉），段落照換行分；只是顯示，不改寫。
 */
const liveParas = (e: LogEntry | EngineLogEntry): { paras: string[]; writing: boolean } | null => {
  if (!('kind' in e)) return null
  const l = eng.liveOf(String(e.id))
  if (!l || l.text === '') return null
  return { paras: liveParagraphs(l.text), writing: l.status === 'writing' }
}
/**
 * 摘要與正文兩段式（UI-LOG-1；UI.md 3.2 節）：摘要是引擎報告的 outcome.summary（交給 AI 寫正文的「這一步發生了什麼」；AI 關閉時就是戰報），每一則都有；
 * 正文是 narration.text 或正在寫的即時正文，用不同底色的區塊畫在摘要下面。沒有正文的報告只畫摘要（hasText 引擎說了算，這裡不猜）。
 * 設定「日誌顯示摘要」關掉時有正文的那一則只畫正文；沒有正文的照樣畫摘要，它是這一則唯一的內容。舊格式的紀錄（沒有 summary）照舊整段當正文。
 */
const hasBody = (e: LogEntry | EngineLogEntry): boolean => !('summary' in e) || !!('hasText' in e && e.hasText) || liveParas(e) !== null
/** 摘要和正文是同一段字（開場那種報告：摘要就是正文）：只畫一次，留正文 */
const summaryIsBody = (e: LogEntry | EngineLogEntry): boolean => {
  if (!('summary' in e) || !e.summary || !hasBody(e)) return false
  const squash = (t: string): string => t.replace(/\s+/g, '')
  const sum = squash(e.summary)
  return sum !== '' && squash((liveParas(e)?.paras ?? e.prose).join('')).includes(sum)
}
const showSummary = (e: LogEntry | EngineLogEntry): boolean => 'summary' in e && (settings.s.logSummary || !hasBody(e)) && !summaryIsBody(e)
const summaryOf = (e: LogEntry | EngineLogEntry): string => ('summary' in e ? withoutAdultMark(tidySummary(e.summary ?? '')) : '')
/** 戰報（FIX-scene-log）：有 digest、沒有正文區（沒有正文、沒有即時正文）時才畫 */
const digestOf = (e: LogEntry | EngineLogEntry): string[] | null => ('digest' in e && e.digest?.length && !hasBody(e) ? e.digest : null)
defineEmits<{ (e: 'record', id: string): void }>()
</script>

<template>
  <div ref="root" class="log" :data-log-order="order">
    <section v-if="order === 'newBottom' && archAll.length > 0 && left === 0" class="arch" data-log-archived :data-log-archived-count="archAll.length">
      <h3 class="arch-h" data-log-archived-head>{{ archiveLabel(archAll.length) }}</h3>
      <button v-if="archLeft > 0" type="button" class="btn sm older" data-judge-free data-log-archived-more :data-log-archived-left="archLeft" @click="loadArchive">{{ archiveMoreLabel(archLeft) }}</button>
      <LogArchiveRow v-for="r in archRows" :key="r.id" :row="r" :illustrate="illustrate" />
    </section>
    <button v-if="left > 0 && order === 'newBottom'" type="button" class="btn sm older" data-judge-free data-log-older :data-log-left="left" @click="loadOlder">{{ olderLabel(left) }}</button>
    <div v-if="order === 'newTop'" ref="edge" class="edge" data-log-edge aria-hidden="true" />
    <div v-if="order === 'newTop'" class="latest" data-log-latest><slot name="latest" /></div>
    <article v-for="e in rows" :key="e.id" class="entry" :data-log-id="String(e.id)" :class="{ retracted: 'retracted' in e && e.retracted }">
      <div class="sumbox" data-log-summary-box>
        <div class="sys" :title="marksTitle(e)" :data-text-marks="marksOf(e).map((m) => m.key).join(' ') || undefined">{{ e.time }} · <b class="pl-full">{{ e.place }}</b><b class="pl-short">{{ placeTail(e.place) }}</b><span v-if="'retracted' in e && e.retracted" class="tag-retracted">已收回</span></div>
        <p v-if="showSummary(e) && summaryOf(e)" class="sum" data-log-summary>{{ summaryOf(e) }}</p>
        <template v-if="settings.s.logSummary || !hasBody(e)"><p v-for="(c, i) in coveredOf(e)" :key="'c' + i" class="sum" data-log-covered-summary>{{ c }}</p></template>
        <div v-if="e.roll" class="check">
          <div class="d">{{ e.roll.die + e.roll.mod }}</div>
          <div class="info">
            <b>{{ e.roll.skill }}</b> 1d20(<b>{{ e.roll.die }}</b>) {{ e.roll.mod < 0 ? '−' : '+' }} {{ Math.abs(e.roll.mod) }} = {{ e.roll.die + e.roll.mod }} 對 DC {{ e.roll.dc }}
            <span class="grade" :class="{ fail: e.roll.result.includes('失敗') }">{{ e.roll.result }}</span>
            <small class="margin" data-roll-margin>（{{ rollMargin(e.roll) }}）</small>
            <small v-if="e.roll.hurt" class="margin" data-roll-hurt>{{ e.roll.hurt.join('、') }}</small>
            <span v-if="e.roll.rerolls" class="twist">重擲 ×{{ e.roll.rerolls }}</span>
            <span v-if="e.roll.twist" class="twist">✦ {{ e.roll.twist }}</span>
          </div>
        </div>
        <div v-if="e.changes?.length" class="chg" data-log-changes>
          <span v-for="c in e.changes" :key="c.text" :class="c.kind">{{ c.text }}</span>
        </div>
        <div v-if="digestOf(e)" class="digest" data-log-digest>
          <p v-for="(d, i) in digestOf(e)!" :key="'d' + i" data-log-digest-line>{{ withoutAdultMark(d) }}</p>
        </div>
      </div>
      <div :class="{ bodybox: hasBody(e) }" :data-log-body="hasBody(e) ? '' : undefined">
        <div v-if="hasBody(e)" class="prose" data-no-convert>
          <div v-if="liveParas(e)" class="live" :class="{ writing: liveParas(e)!.writing }" data-live-prose>
            <p v-for="(p, i) in liveParas(e)!.paras" :key="'l' + i">{{ p }}</p>
          </div>
          <template v-else>
            <template v-for="(p, i) in e.prose" :key="'p' + i">
              <p>{{ p }}</p>
              <SceneFigure v-for="f in figuresOf(e).get(i + 1) ?? []" :key="f.key" :img-key="f.key" :after="f.after" :stale="f.stale" />
            </template>
          </template>
          <p v-for="(q, i) in e.quotes ?? []" :key="'q' + i" class="say">{{ q }}</p>
          <p v-for="(n, i) in e.net ?? []" :key="'n' + i" class="netp">{{ n }}</p>
        </div>
        <UncheckedNote v-if="'kind' in e && !('retracted' in e && e.retracted)" :report-id="String(e.id)" />
        <LogLiveText v-if="'kind' in e && !('retracted' in e && e.retracted)" :report-id="String(e.id)" :thinking="'thinking' in e ? e.thinking : undefined" />
        <div v-if="canIllustrate(e)" class="tools" data-log-tools>
          <IllustrateBar :report-id="String(e.id)" :paragraphs="e.prose.length" />
          <MoreTextBar :report-id="String(e.id)" />
        </div>
      </div>
      <div v-if="'stays' in e && e.stays?.length" class="stays" data-log-stays>
        <p v-for="(n, i) in e.stays" :key="i">{{ n }}</p>
      </div>
      <div v-if="'notices' in e && e.notices.length" class="notices">
        <p v-for="(n, i) in e.notices" :key="i">{{ n }}</p>
      </div>
      <div v-if="records?.[String(e.id)]?.length" class="recs" data-log-records>
        <button v-for="r in records[String(e.id)]" :key="r.id" type="button" class="rec" :class="{ missed: !r.got }" :data-log-record="r.id" @click="$emit('record', r.id)"><i>●</i>{{ r.got ? '錄到' : '沒錄到' }}</button>
      </div>
    </article>
    <div v-if="order === 'newBottom'" class="latest" data-log-latest><slot name="latest" /></div>
    <div v-if="order === 'newBottom'" ref="edge" class="edge" data-log-edge aria-hidden="true" />
    <button v-if="left > 0 && order === 'newTop'" type="button" class="btn sm older" data-judge-free data-log-older :data-log-left="left" @click="loadOlder">{{ olderLabel(left) }}</button>
    <section v-if="order === 'newTop' && archAll.length > 0 && left === 0" class="arch" data-log-archived :data-log-archived-count="archAll.length">
      <h3 class="arch-h" data-log-archived-head>{{ archiveLabel(archAll.length) }}</h3>
      <LogArchiveRow v-for="r in archRows" :key="r.id" :row="r" :illustrate="illustrate" />
      <button v-if="archLeft > 0" type="button" class="btn sm older" data-judge-free data-log-archived-more :data-log-archived-left="archLeft" @click="loadArchive">{{ archiveMoreLabel(archLeft) }}</button>
    </section>
  </div>
</template>

<style scoped>
.edge { height: 0; }
.older { display: block; margin: var(--space-4) auto; }
.arch { margin: var(--space-4) 0; }
.arch-h { margin: 0 0 var(--space-3); font-size: var(--fs-sm); font-weight: 900; letter-spacing: 2px; color: var(--ink-2); display: flex; align-items: center; gap: var(--space-3); }
.arch-h::after { content: ""; flex: 1; height: 2px; background: var(--line); }
.entry { padding: var(--space-5) 0 var(--space-5); border-bottom: 2px solid var(--line); }
.entry.retracted { opacity: .55; }
.tools { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: flex-start; }
.tools > * { min-width: 0; }
.tools > [data-wide] { flex: 1 1 100%; }
.tag-retracted { margin-left: var(--space-3); padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--bg-2); color: var(--ink-3); font-weight: 800; box-shadow: inset 0 0 0 1px var(--line-2); }
.sumbox { margin: 0 0 var(--space-3); max-width: 720px; }
.sum { margin: 0 0 var(--space-3); font-size: var(--fs-sm); font-weight: 700; color: var(--ink-2); line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere; }
.bodybox { background: var(--bg-2); border-left: 4px solid var(--a); border-radius: 0 12px 12px 0; padding: var(--space-4) var(--space-5); max-width: 760px; }
.bodybox > :last-child { margin-bottom: 0; }
.sys { font-family: var(--mono); font-size: var(--fs-sm); color: var(--ink-3); margin-bottom: var(--space-3); }
.sys b { color: var(--accent); }
.pl-short { display: none; }
@media (max-width: 720px) { .pl-full { display: none; } .pl-short { display: inline; } }
.prose { line-height: var(--lh-prose); font-size: calc(17px * var(--fs-scale)); max-width: 720px; }
.prose p { margin: 0 0 var(--space-4); }
.say { color: #F58DBA; }
.live.writing p:last-child::after { content: '▍'; margin-left: var(--space-1); color: var(--a); animation: fx-blink 1s steps(1) infinite; }
.netp { border-left: 3px solid var(--net); padding-left: var(--space-4); font-family: var(--mono); font-size: var(--fs-ui); color: var(--ink-2); }
.check { display: flex; align-items: stretch; border-radius: 12px; overflow: hidden; background: var(--bg-2); max-width: 520px; margin: var(--space-4) 0; }
.check .d { background: var(--a); color: #fff; font-weight: 900; font-size: var(--fs-xl); padding: var(--space-3) var(--space-5); display: grid; place-items: center; }
.check .info { padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); }
.grade { display: inline-block; padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--c); color: var(--on-chip); font-weight: 800; margin-left: var(--space-2); }
.grade.fail { background: var(--hp); color: #fff; }
.twist { color: var(--a); font-weight: 800; margin-left: var(--space-2); }
.margin { color: var(--ink-3); margin-left: var(--space-2); font-size: var(--fs-xs); }
.digest { margin-top: var(--space-2); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.digest p { margin: 0; }
.chg { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
.sumbox .chg { margin-top: 0; }
.chg span { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-3); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); }
.chg .plus { color: var(--ram); } .chg .minus { color: var(--hp); }
.recs { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
.rec { display: inline-flex; align-items: center; gap: var(--space-3); border: 0; cursor: pointer; font: 800 var(--fs-sm) var(--font); padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); }
.rec i { font-style: normal; color: var(--hp); }
.rec.missed { opacity: .55; } .rec.missed i { color: var(--ink-3); }
.stays { margin-top: var(--space-3); }
.stays p { margin: var(--space-1) 0 0; font-size: var(--fs-body); line-height: 1.6; color: var(--ink-2); overflow-wrap: anywhere; }
.notices { margin-top: var(--space-3); }
.notices p { margin: var(--space-1) 0 0; font-size: var(--fs-fine); font-weight: 700; color: var(--ink-3); }
</style>
