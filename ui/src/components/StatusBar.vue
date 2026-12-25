<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useGame } from '../stores/game'
import { useSaves } from '../stores/saves'
import { useEngine } from '../stores/engine'
import { useAudio } from '../stores/audio'
import { favorTotals } from '../lib/peopleView'
import { unfinished } from '../lib/imageQueueView'
import { tighten } from '../lib/tighten'
import { computed, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'
import { useUi, type DialogName } from '../stores/ui'
import MoneyTag from './MoneyTag.vue'
import Logo from './Logo.vue'
import Hint from './Hint.vue'
import { quickGate } from '../lib/quickGate'
import { useRoute } from 'vue-router'
import { withKey } from '../lib/breakpoints'

/**
 * 狀態列（UI.md 3.1 節）：時間、所在、錢、帳單倒數、敵對值最高的兩個、鈴鐺、選單。全頁共用。
 * bare：不需要一局的頁面（開新局、世界編輯器、AI 工坊）用；這時如果還沒有進行中的局（主角不存在），局裡的資訊（時間、所在、錢、帳單、敵對值、鈴鐺）不顯示，返回鍵回標題，選單只列不需要局的頁面與設定、讀檔。
 */
const props = defineProps<{ title?: string; back?: boolean; bare?: boolean }>()
const g = useGame()
const eng = useEngine()
/** 鈴鐺的件數：引擎的待處理清單（pendingList） */
const pendingCount = computed(() => eng.pending.list().length)
/** 沒有進行中的局（重新整理後直接停在戰鬥那種頁面）就不顯示局裡的數字：那是別局留下的（0i7） */
const inGame = computed(() => eng.hasCharacter)
const dialogs = computed(() => (inGame.value ? MENU_DIALOGS : MENU_DIALOGS.filter(d => d.id === 'settings' || d.id === 'saves')))
const audio = useAudio()
const toggleMute = () => audio.setSettings({ volumes: { ...audio.settings.volumes }, muted: !audio.settings.muted })
const imageActive = computed(() => unfinished(eng.images.jobs()))
/** 城市大事（預告中、進行中；引擎的 cityEventsView）：狀態列也放一個標籤，不開地圖也看得到（0js-B） */
const cityEvents = computed(() => eng.world.cityEvents())
const favor = computed(() => favorTotals(eng.people.favors()))
const ui = useUi()
const router = useRouter()
const route = useRoute()
/** 戰鬥中、戰敗還沒選時，快速存檔鈕與 F5／Ctrl+S 同一句提示、不存檔（0in） */
const noQuick = computed(() => quickGate(eng, route.path).why)
const eventTitle = (c: (typeof cityEvents.value)[number]): string => `${c.text}${c.districts.length ? `（地點：${c.districts.join('、')}）` : ''}`
/** 放不下就照順序收（每一級收什麼在下面的樣式）：不切字、不掉到第二行。會折行的版面（直放的手機）不收 */
const TIGHT_LEVELS = 12
const bar = ref<HTMLElement | null>(null)
function fit(): void {
  const el = bar.value
  if (!el) return
  const parts = [...el.querySelectorAll<HTMLElement>('.ttl, .info')]
  tighten(el, () => parts.some((x) => x.scrollWidth > x.clientWidth + 1), getComputedStyle(el).flexWrap === 'wrap' ? 0 : TIGHT_LEVELS)
}
let seen: ResizeObserver | null = null
onMounted(() => {
  fit()
  void document.fonts?.ready.then(fit)
  if (typeof ResizeObserver === 'undefined' || !bar.value) return
  let w = 0
  seen = new ResizeObserver(() => { const now = bar.value?.clientWidth ?? 0; if (now !== w) { w = now; fit() } })
  seen.observe(bar.value)
})
onUpdated(fit)
onBeforeUnmount(() => seen?.disconnect())
/** 點選單外面就關（0i7；原本只有再按 ≡ 或 Esc 才關） */
const menuWrap = ref<HTMLElement | null>(null)
function onOutside(ev: Event) {
  if (!ui.menuOpen) return
  const t = ev.target as Node | null
  if (t && menuWrap.value && !menuWrap.value.contains(t)) ui.menuOpen = false
}
onMounted(() => document.addEventListener('pointerdown', onOutside, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))
/** 回標題：關選單再走（0hq；選單只留玩家用的，沒有全頁清單） */
function toTitle() { ui.menuOpen = false; router.push('/title') }
const MENU_DIALOGS: Array<{ id: DialogName; name: string }> = [
  { id: 'settings', name: '設定' }, { id: 'saves', name: '讀檔與存檔' }, { id: 'bills', name: '每週帳單' }, { id: 'memo', name: '備忘錄' },
]
/** 回退一步：不能回退時（沒有可退的步驟、直播中）說出引擎的原因 */
const saves = useSaves()
/** 存檔、讀檔、快速存讀（0bc：放在右上角，不藏在選單裡）。沒有存檔規則會擋存讀；判定中引擎不收，原因是引擎的 judgeWhy；快速讀檔沒有自動格時說原因 */
const quickLoadWhy = computed(() => eng.judgeWhy ?? (saves.quick ? null : '還沒有快速存檔：先按一次快速存檔。'))
async function quickSaveBtn() { if (noQuick.value) { ui.toast(noQuick.value, 'warn'); return } if (eng.judgeWhy) { ui.toast(eng.judgeWhy, 'warn'); return } const r = await saves.quickSaveResult(); ui.toast(r.text, r.ok ? 'info' : 'warn') }
function quickLoadBtn() {
  if (quickLoadWhy.value) { ui.toast(quickLoadWhy.value, 'warn'); return }
  const err = saves.quickLoad()
  ui.toast(err ?? '快速讀檔：讀回了快速存檔。', err ? 'warn' : 'info')
}
function openSaves(tab: 'slots') { if (eng.judgeWhy) { ui.toast(eng.judgeWhy, 'warn'); return } ui.openRoot('saves', { tab }) }
function undoStep() {
  if (eng.undoWhy) { ui.toast(eng.undoWhy, 'warn'); return }
  ui.menuOpen = false
  if (!eng.undo()) ui.toast('現在回退不了。', 'warn')
}
</script>

<template>
  <header class="status" :class="{ back }" data-judge-free data-status-bar ref="bar">
    <button v-if="back" type="button" class="btn sm" @click="router.push(inGame ? '/' : '/title')">{{ inGame ? '← 主畫面' : '← 標題' }}</button>
    <div v-else class="logo"><Logo /><span class="hide-m brand">CYBERPUNK PINK</span></div>
    <b v-if="title" class="ttl" :title="title">{{ title }}</b>
    <div v-if="inGame" class="info" data-status-info>
      <div class="sep hide-m" />
      <div class="st"><b>第 {{ g.day }} 天</b><span class="hide-m wk">{{ g.weekday }}</span><b>{{ g.timeLabel }}</b></div>
      <div class="sep hide-m" />
      <div class="st hide-t"><span class="pill hot" data-status-district>{{ g.districtName }}</span><span class="blk">{{ g.blockName }}</span></div>
      <div class="sep hide-t" />
      <div class="st money-st" data-fx="money"><MoneyTag kind="acc" :amount="g.money.acc" /><MoneyTag kind="cash" :amount="g.money.cash" data-cash-top /><MoneyTag kind="fav" :amount="favor.owedToYou" class="hide-m" data-favor-owed /><MoneyTag v-if="favor.youOwe" kind="fav" owe :amount="favor.youOwe" data-favor-owe /></div>
      <div class="st hide-m bill-st">帳單 <b>{{ g.billIn === 0 ? '今天' : `${g.billIn} 天` }}</b><Hint title="每週帳單">每週一收租日，會結算房租、義體訂閱、債務利息與薪水。付不起的項目，會依順序走下坡路。</Hint></div>
      <div v-if="cityEvents.length" class="st ce-top" data-status-city-events>
        <span v-for="c in cityEvents" :key="c.id" class="tag ce" :class="c.phase === 'on' ? 'warn' : ''" :title="eventTitle(c)" data-status-city-event>{{ c.phase === 'on' ? '進行中' : '預告' }}・{{ c.name }}<span class="ce-left">（{{ c.leftText }}）</span></span>
        <button type="button" class="tag ce-n" :title="cityEvents.map((c) => `${c.name}（${c.leftText}）`).join('、')" :aria-label="`大事 ${cityEvents.length} 件，打開區域地圖看`" data-status-city-open @click="ui.openRoot('city')">大事 {{ cityEvents.length }}</button>
      </div>
      <div class="st hide-t hos-st">敵對值<span v-for="[f, v] in g.topHostility" :key="f" class="hos">▲{{ f }} {{ v }}</span><span v-if="!g.topHostility.length" class="hos none" title="沒有勢力對你敵對" data-hostility-none>0</span></div>
    </div>
    <div class="grow" />
    <button v-if="eng.images.jobs().length > 0" type="button" class="ibtn cut-bg" :aria-label="`生圖佇列 ${imageActive} 張進行中`" title="生圖佇列" data-image-queue-btn @click="ui.openRoot('imagequeue')">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="1.5" fill="none" stroke-width="2" style="stroke: var(--ink)" /><circle cx="9" cy="10" r="1.8" style="fill: var(--a)" /><path d="M4.5 17l5-4.5 3.5 3 3-2.5 3.5 4" fill="none" stroke-width="2" stroke-linejoin="round" style="stroke: var(--ink)" /></svg>
      <span v-if="imageActive" class="badge-n" data-image-badge>{{ imageActive }}</span>
    </button>
    <div v-if="inGame" class="qs" role="group" aria-label="存檔與讀檔" data-save-bar>
      <button type="button" class="ibtn cut-bg" :class="{ 'is-unavailable': !!eng.judgeWhy }" aria-label="存檔" :title="eng.judgeWhy || '存檔（選一格）'" :aria-disabled="eng.judgeWhy ? 'true' : undefined" data-save-btn @click="openSaves('slots')">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h13l3 3v13H4z" fill="#F3E9FF"/><rect x="7" y="4" width="8" height="5" fill="#17111F"/><rect x="7" y="13" width="10" height="7" fill="#F06AA0"/></svg>
      </button>
      <button type="button" class="ibtn cut-bg" :class="{ 'is-unavailable': !!eng.judgeWhy }" aria-label="讀檔" :title="eng.judgeWhy || '讀檔（選一格）'" :aria-disabled="eng.judgeWhy ? 'true' : undefined" data-load-btn @click="openSaves('slots')">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3z" fill="#F3E9FF"/><path d="M12 18v-6m-3 3l3-3 3 3" fill="none" stroke="#F06AA0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button type="button" class="ibtn cut-bg" :class="{ 'is-unavailable': !!(noQuick || eng.judgeWhy) }" aria-label="快速存檔" :title="noQuick || eng.judgeWhy || `${withKey('快速存檔', 'F5')}：存進固定的快速存檔格`" :aria-disabled="noQuick || eng.judgeWhy ? 'true' : undefined" data-quicksave-btn @click="quickSaveBtn()">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h13l3 3v13H4z" fill="#F3E9FF"/><path d="M13 7l-4 6h3l-1 5 4-6h-3z" fill="#F06AA0"/></svg>
      </button>
      <button type="button" class="ibtn cut-bg" :class="{ 'is-unavailable': !!quickLoadWhy }" aria-label="快速讀檔" :title="quickLoadWhy || `${withKey('快速讀檔', 'F9')}：讀回快速存檔格`" :aria-disabled="quickLoadWhy ? 'true' : undefined" data-quickload-btn @click="quickLoadBtn()">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h7l2 2h9v11H3z" fill="#F3E9FF"/><path d="M13 10l-4 5h3l-1 4 4-5h-3z" fill="#F06AA0"/></svg>
      </button>
    </div>
    <div class="right" data-status-right>
    <button type="button" class="ibtn cut-bg mute-btn" :aria-label="audio.settings.muted ? '取消靜音' : '全部靜音'" :aria-pressed="audio.settings.muted" :title="audio.settings.muted ? '已靜音（點一下取消）' : '靜音'" data-mute-btn @click="toggleMute">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#F3E9FF" /><template v-if="audio.settings.muted"><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke-width="2" stroke-linecap="round" stroke="#F06AA0" /></template><template v-else><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke-width="2" stroke-linecap="round" stroke="#F06AA0" /></template></svg>
    </button>
    <button v-if="inGame" type="button" class="ibtn cut-bg" :aria-label="`待處理 ${pendingCount} 件`" :title="withKey('待處理', 'N')" @click="ui.openRoot('pending')">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6z" fill="#F3E9FF" /><circle cx="12" cy="19.5" r="2.2" fill="#F06AA0" /></svg>
      <span v-if="pendingCount" class="badge-n" data-badge>{{ pendingCount }}</span>
    </button>
    <div ref="menuWrap" class="menu-wrap">
      <button type="button" class="ibtn cut-bg" aria-label="選單" :title="withKey('選單', 'Esc')" :aria-expanded="ui.menuOpen" @click="ui.menuOpen = !ui.menuOpen">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="3" rx="1.5" fill="#F3E9FF" /><rect x="4" y="10.5" width="16" height="3" rx="1.5" fill="#F3E9FF" /><rect x="4" y="16" width="10" height="3" rx="1.5" fill="#F06AA0" /></svg>
      </button>
      <div v-if="ui.menuOpen" class="menu panel" @click.self="ui.menuOpen = false">
        <template v-if="inGame"><p class="h">回退</p>
        <button type="button" class="mi" :aria-disabled="eng.undoWhy ? 'true' : undefined" :title="eng.undoWhy || undefined" data-undo @click="undoStep"><span>回退一步</span></button></template>
        <p class="h">對話框</p>
        <button v-for="d in dialogs" :key="d.id" type="button" class="mi" @click="ui.openRoot(d.id)"><span>{{ d.name }}</span></button>
        <button type="button" class="mi" data-menu-title @click="toTitle"><span>回標題</span></button>
      </div>
    </div>
    </div>
  </header>
</template>

<style scoped>
.status { flex: none; height: 52px; display: flex; align-items: center; gap: var(--space-4); padding: 0 var(--space-5); background: var(--bg-term); border-bottom: 2px solid var(--line); position: relative; z-index: var(--z-sheet); min-width: 0; max-width: 100%; overflow-x: clip; }
/* 中間的資訊群可以收縮，不撐寬整條；放不下時照 data-tight 一級一級收（lib/tighten）。右邊的鈴鐺與選單群固定在右邊（0ke-C） */
.info { display: flex; align-items: center; gap: var(--space-4); min-width: 0; flex: 0 1 auto; overflow: hidden; }
.right { display: flex; align-items: center; gap: var(--space-4); flex: none; margin-left: auto; }
.logo { display: flex; align-items: center; gap: var(--space-3); font-weight: 900; letter-spacing: 1px; white-space: nowrap; }
.ttl { font-size: var(--fs-md); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 0 1 auto; }
.st { display: flex; align-items: center; gap: var(--space-3); font-size: var(--fs-ui); color: var(--ink-2); white-space: nowrap; flex: none; min-width: 0; }
.st b { color: var(--ink); font-weight: 800; }
.ce-top { gap: var(--space-2); }
.ce-top .tag.ce-n { display: none; border: 0; font-family: inherit; cursor: pointer; }
/* .tag 是 inline-flex，text-overflow 對它不生效（0ju-B：標籤被切掉沒有「…」）：這裡換成 block；title 有全文 */
.ce-top .tag { display: block; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 22em; }
.hos { font: 800 var(--fs-sm) var(--mono); color: var(--warn); }
.hos.none { color: var(--ink-3); }
.sep { width: 2px; height: 22px; background: var(--line); flex: none; }
.grow { flex: 1 1 0; min-width: 0; }
.ibtn { width: 34px; height: 34px; display: grid; place-items: center; position: relative; border: 0; cursor: pointer; flex: none; }
.menu-wrap { position: relative; }
.qs { display: flex; align-items: center; gap: var(--space-2); flex: none; }
.ibtn.is-unavailable { opacity: .45; }
.menu { position: absolute; right: 0; top: 42px; width: 240px; max-height: calc(100dvh - 64px); overflow: auto; padding: var(--space-4); display: grid; gap: var(--space-2); background: var(--bg-1); z-index: var(--z-sheet); box-shadow: inset 0 0 0 2px var(--a), var(--shadow); }
.menu .h { margin: var(--space-3) 0 var(--space-1); }
.mi { display: flex; justify-content: space-between; align-items: center; background: var(--bg-2); border: 0; padding: var(--space-3) var(--space-4); font-weight: 800; font-size: var(--fs-ui); cursor: pointer; color: var(--ink); text-align: left; }
.mi:hover { background: var(--a); color: #fff; }
.mi small { font: 800 var(--fs-tiny) var(--mono); color: var(--ink-3); }
[data-skin="net"] .status { background: var(--bg-1); border-bottom: 3px solid var(--o); }
[data-skin="net"] .ibtn { --cut-bg: var(--o); --cut-bg-hover: var(--o); }
@media (max-width: 1100px) { .hide-t { display: none; } }
/* 放不下時收東西的順序：遊戲名 → 大事剩幾天 → 星期與直線 → 第二個敵對的勢力 → 大事併成一個數字 → 街區名（留區） → 敵對值 → 帳單 → 大事 → 欠你的人情 → 靜音鈕（設定裡還有） → 頁名切成「…」（全文在提示裡），時間與錢不縮 */
.status[data-tight~="1"] .brand, .status[data-tight~="2"] .ce-left, .status[data-tight~="3"] :is(.wk, .sep), .status[data-tight~="4"] .hos + .hos,
.status[data-tight~="5"] .ce, .status[data-tight~="6"] .blk, .status[data-tight~="7"] .hos-st, .status[data-tight~="8"] .bill-st, .status[data-tight~="9"] .ce-top,
.status[data-tight~="10"] [data-favor-owed], .status[data-tight~="11"] .mute-btn { display: none; }
.status[data-tight~="12"] .info { flex: none; }
.status[data-tight~="3"] .info { gap: var(--space-3); }
.status[data-tight~="5"] .ce-n { display: block; }
/* 手機：大事只寫件數（名字會被切成「預…」），點了開區域地圖看全部 */
@media (--bp-phone) { .hide-m { display: none; } .ce-top .tag.ce { display: none; } .ce-top .tag.ce-n { display: block; } .status { gap: var(--space-3); padding: 0 var(--space-4); height: 48px; flex-wrap: wrap; height: auto; min-height: 48px; padding-block: var(--space-2); } .qs { order: 9; flex: 1 1 100%; justify-content: flex-end; } .status:is(.back, :has(.ce-top)) .qs { flex: none; } .status.back .money-st { display: none; } }
/* 橫放的手機很矮：只佔一排，快速存讀檔不另起一列 */
@media (--bp-phone-low) { .status { flex-wrap: nowrap; } .qs { order: 0; flex: none; } }
@media (--bp-touch) { .ibtn { width: 40px; } .qs { gap: var(--space-1); } .right { gap: var(--space-3); } }
/* 手機：帳戶與現金都要看得到（0ap U24）；窄到放不下時先收靜音鈕（設定裡還有），再收 Logo */
@media (max-width: 400px) { .status { gap: var(--space-2); padding: 0 var(--space-3); } .st { gap: var(--space-2); } .mute-btn { display: none; } }
@media (max-width: 340px) { .logo { display: none; } }
</style>
