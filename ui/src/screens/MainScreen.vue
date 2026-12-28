
<script setup lang="ts">
import { stripTab } from '../lib/commissionFlow'
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import RetreatPanel from '../components/body/RetreatPanel.vue'
import GridMap from '../components/GridMap.vue'
import WayLine from '../components/WayLine.vue'
import RidePanel from '../components/RidePanel.vue'
import LogView from '../components/LogView.vue'
import ChainBar from '../components/ChainBar.vue'
import JudgingCard from '../components/JudgingCard.vue'
import PartyRow from '../components/PartyRow.vue'
import Hint from '../components/Hint.vue'
import DistrictStateTags from '../components/DistrictStateTags.vue'
import CityEventTags from '../components/CityEventTags.vue'
import Icon from '../components/Icon.vue'
import ToolRow from '../components/ToolRow.vue'
import { useGame } from '../stores/game'
import { ownReport, useEngine } from '../stores/engine'
import { useUi, PENDING_DIALOGS, type DialogName } from '../stores/ui'
import { useSettings } from '../stores/settings'
import { useGuides } from '../lib/useGuides'
import { bodyRepairUse, lifeDialogOf, quickRestOf, restReportOf, runQuickRest, sleepChoices } from '../lib/lifeView'
import { fmt } from '../lib/price'
import { latestLogLine } from '../lib/logStrip'
import type { Point } from '../data/types'
import HereOptions from '../components/HereOptions.vue'
import QuestMarkerList from '../components/quest/QuestMarkerList.vue'
import QuestCellPopover from '../components/quest/QuestCellPopover.vue'
import type { QuestMarker } from '@engine/src/features/quest'
import { NEXT_STEPS_MAX, nextStepMarkers } from '../lib/questNext'
import { markerToast } from '../lib/questView'
import { useBlockGrid } from '../lib/useBlockGrid'
import LiveBar from '../components/live/LiveBar.vue'
import LiveLayer from '../components/live/LiveLayer.vue'
import UndoButton from '../components/live/UndoButton.vue'
import RerollButton from '../components/live/RerollButton.vue'
import { pressE, type HereOption } from '../lib/here'
import { deskOption } from '../lib/partsView'
import { auctionOption, stageOf } from '../lib/auctionView'
import CustomsFold from '../components/CustomsFold.vue'
import { atCounter, customsOf, entryOf, exitList, hereItems, placeTitle } from '../lib/worldView'
import { hintShown, hoursShown } from '../lib/hoursShown'
import NetBanner from '../components/NetBanner.vue'
import { diveExitLock } from '../lib/diveView'
import { wayArrived, wayShut, wayView, type WayInside } from '../lib/wayView'
import { netPlaceNote } from '../lib/netPlace'
import { isSiteUse } from '../lib/siteView'
import { HERE_USE, favorTotals, heOf, passerLine, useLabel } from '../lib/peopleView'
import { MOBILE_TABS, useMobileTabs, type LogHandle } from '../lib/useMobileTabs'
import { MAP_MAX_CELL, mapViewport } from '../lib/mapViewport'
import NearbyPeople from '../components/people/NearbyPeople.vue'
import PersonRow from '../components/people/PersonRow.vue'
import HomeMapPane from '../components/home/HomeMapPane.vue'
import HomeSidePane from '../components/home/HomeSidePane.vue'
import RunHeader from '../components/commission/RunHeader.vue'
import RunStatusBar from '../components/commission/RunStatusBar.vue'
import RunHere from '../components/commission/RunHere.vue'
import StageDialog from '../components/commission/StageDialog.vue'
import ContactCard from '../components/commission/ContactCard.vue'
import { inRunMode } from '../lib/runMode'
import { buildRunLayers, guardPostAt } from '../lib/runLayers'
import { mapCell, markLegend, runCellKind, runEnter } from '../lib/commissionView'
import { useHomeBoard } from '../lib/useHomeBoard'
import ArtBackdrop from '../components/ArtBackdrop.vue'
import { BRIDGE_BG, bgUrl, placeBg } from '../lib/defaultArt'
import { withKey } from '../lib/breakpoints'

/**
 * 主畫面（UI.md 第 3 節）：左欄現在這一塊的街區圖（城市地圖是對話框，工具列「城市」或 M）、小隊、委託條；中欄工具列、紀錄、行動列；右欄附近的人、地點、進行中。
 * 手機：上面狀態列，下面四個分頁（地圖、紀錄、這裡、工具）；「這裡」分頁就是右欄（附近的人、地點、進行中）。
 * 附近的人：地圖上畫引擎給的人（gridView().people，同一格多人畫一個加角標、相鄰的加細框），右欄只列現在能互動的，其他收在下面（components/people/NearbyPeople）；人站哪、誰在旁邊、為什麼不能互動都是引擎的。
 * 街區圖、走路、「這裡」能做的事、出口、搭車都是引擎的（features/world、transit）：這裡只畫，不判斷。
 */
const g = useGame()
const e = useEngine()
const ui = useUi()
const st = useSettings()
void PENDING_DIALOGS
const router = useRouter()
/** 成人時段直播接單人場景：表演結束回到主畫面，直播的對話框接著開（收播要在那裡按；引擎擋住別的事，所以回來就是它） */
const slotScene = computed(() => e.live.view().session?.slot?.scene ?? null)
watch(slotScene, (st, old) => { if (st === 'done' && old !== 'done' && ui.top?.name !== 'live') ui.openRoot('live') }, { immediate: true })
/**
 * 家園（0az；UI.md 12 節）：人在家的地圖裡（進門、讀檔、回退）時，左欄的地圖區換成家的格子地圖、右欄「地點、出口」換成家的抬頭、數字與分頁；
 * 日誌、行動列、工具列、附近的人照常在。人在家裡才能擺設（地圖區上面的「走路／擺設」；H 也能來回切）。擺設時收起小隊、委託與進行中，地圖放大（`data-home-build`）。
 */
const hb = useHomeBoard()
const homeOn = computed(() => hb.shown)
const homeBuild = computed(() => hb.shown && hb.mode === 'build')
watch(homeOn, on => { if (on) mobileTab.value = 'map' })
/**
 * 委託副本的副本模式（0ew-5；UI 3.1 節）：現實面的副本在主畫面玩。左欄換成委託地圖（加圖層）與狀態列，右欄換成「這裡」，上面多一條副本抬頭；
 * 中欄（日誌、工具列、自由行動）不變。階段開頭與遭遇卡蓋一張對話框。判斷在 lib/runMode.ts，規則全是引擎的。
 */
const runOn = computed(() => inRunMode(e.commission.view()))
const railOpen = ref(false)
const stageOpen = ref(true)
const flashStar = ref(false)
function flash() { flashStar.value = false; void nextTick(() => { flashStar.value = true; setTimeout(() => { flashStar.value = false }, 1800) }) }
const runView = computed(() => (runOn.value ? e.commission.view() : null))
/** 階段框縮小成底下那一條（StageDialog 的 .bar，固定在畫面底）：主畫面在下面讓出它的高度，不蓋住下半截的按鈕列（0ir） */
/** 手機點底部分頁：階段框還開著就先縮小，不然換了分頁還是被它蓋著 */
function tapTab(id: Parameters<typeof pickTab>[0]): void { stageOpen.value = false; pickTab(id) }
const stageBar = computed(() => !!runView.value && (runView.value.step === 'face' || runView.value.step === 'branch') && !stageOpen.value)
/** 委託地圖：選面與選路時人還在街上、副本的地圖還沒開（開了才有），所以只有「玩」的時候才畫 */
const runGrid = computed(() => (runView.value?.step === 'play' ? e.world.grid() : null))
const runStar = computed(() => { const a = runOn.value ? e.commission.goal()?.at : null; return a && runGrid.value && a.sheet === runGrid.value.sheet ? a.at : null })
const runLegend = computed(() => markLegend(runGrid.value?.cells.map((row, y) => row.map((kind, x) => runCellKind(kind, runStar.value?.[0] === x && runStar.value?.[1] === y, !!runStar.value)))))
/** 右欄「看得到的守衛」列的人，所在的那一格一定要露出來（0ik ⑩：守衛站在沒走過的格子上，右欄說看得到、地圖卻被霧蓋住沒標） */
const guardCells = computed(() => {
  const g = runGrid.value
  const out = new Set<string>()
  if (!g) return out
  for (const grp of e.commission.guards()) for (const m of grp.members) {
    if (m.gone || m.sheet !== g.sheet) continue
    const [x, y] = Array.isArray(m.at) ? m.at : [(m.at as { x: number }).x, (m.at as { y: number }).y]
    out.add(`${x},${y}`)
  }
  return out
})
const runCell = (x: number, y: number) => mapCell(runCellKind(runGrid.value?.cells[y]?.[x] ?? (guardCells.value.has(`${x},${y}`) ? 'floor' : null), runStar.value?.[0] === x && runStar.value?.[1] === y, !!runStar.value))
const runFog = (x: number, y: number) => (runGrid.value?.cells[y]?.[x] || guardCells.value.has(`${x},${y}`) ? 'visible' as const : 'hidden' as const)
const runTokens = computed(() => (runGrid.value ? [{ id: 'me', x: runGrid.value.at[0], y: runGrid.value.at[1], label: '你', kind: 'me' as const }] : []))
const runMe = computed<Point | null>(() => (runGrid.value ? { x: runGrid.value.at[0], y: runGrid.value.at[1] } : null))
/** 每一格的圖層：守衛、視線、巡邏、★、門、監視器，都從引擎的視圖整理（lib/runLayers）；不在畫面算 */
const runLayers = computed(() => {
  const g = runGrid.value
  if (!g) return () => undefined
  const goal = e.commission.goal()
  // 門與監視器拍得到的格子：引擎一次給整張（doors、cameras 的 cells；0h8），畫面不逐格去問
  return buildRunLayers({ sheet: g.sheet, guards: e.commission.guards(), cover: runView.value?.cover ?? null, star: goal?.at ? { sheet: goal.at.sheet, at: goal.at.at } : null, flashStar: flashStar.value, doors: e.commission.doors(), cameras: e.commission.cameras() })
})
/** 走：交給引擎（碰到事情它會停，日誌寫原因）；點守衛那一格是「要先動手嗎」（引擎的 askGuard） */
function runGo(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  const r = e.world.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
async function onRunCell(p: Point) {
  const g = runGrid.value
  const post = g ? guardPostAt(e.commission.guards(), g.sheet, p.x, p.y) : null
  if (post) { const r = await e.commission.askGuard(post); if (r.status === 'refused') { ui.toast(r.reason ?? '現在不能找對方。', 'warn'); runGo([p.x, p.y]) } return }
  runGo([p.x, p.y])
}
const onRunStep = (d: Point) => runGo(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north')
/** 中間的「互動」（E）：站在 ★（圖上的 T）而目標是動手或場景，就做「這裡」那顆 ★ 鈕的同一件事（那一格沒有 uses）；其餘做腳下第一件能做的事 */
async function onRunEnter() {
  const goal = e.commission.goal()
  const act = runEnter(runGrid.value, goal, goal?.kind === 'check' ? e.commission.checkBlock() : goal?.kind === 'scene' ? e.commission.sceneBlock() : null)
  if ('say' in act) { ui.toast(act.say, 'warn'); return }
  const r = await (act.do === 'use' ? e.commission.use(act.id) : act.do === 'check' ? e.commission.check() : e.commission.scene())
  if (r.status === 'refused' || r.status === 'busy') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
/** 「委託」那一格（主畫面）：副本進行中留在主畫面、打開抬頭的階段軌；沒有副本照舊去委託頁 */
function openCommission(step?: number) {
  if (runOn.value) { railOpen.value = true; mobileTab.value = 'map'; return }
  const tab = typeof step === 'number' ? stripTab(step, !!job.value) : null
  void router.push(tab ? { path: '/commission', query: { tab } } : '/commission')
}
/** 潛入與子網：在網內的一趟行程裡就回到子網那一頁；其餘打開「潛入與登出」（站在接入點上列費用，潛入中列去處與登出；做不到的原因是引擎的） */
const netOn = computed(() => e.net.view() !== null)
const diving = computed(() => e.dive.view().diving)
/** 暗礁的入口（M6-ui-outside）：潛入中、站在賣水道圖的攤位或水道口、或手上有水道圖時才放（引擎的 reefView 說了算） */
const reefOn = computed(() => { const r = e.reef.view(); return diving.value && !netOn.value && (!!r.buy || r.start.here || !!r.chart || !!r.passage) })
/**
 * 人在牆外（沉船帶、深海、暗礁的通路、群落與渡口；0il）：引擎記的所在還是走進網內之前的接入點，主畫面不拿它的街區圖與設施當腳下的東西。
 * 地圖與「這裡」的項目都是子網頁或牆外那一頁的事（那兩頁接了這些動作），主畫面只說人在哪、給一顆回去的鈕。
 */
const netPlace = computed(() => g.netPlace)
const netNote = computed(() => (netPlace.value ? netPlaceNote(netPlace.value) : null))
function toNet() { if (netPlace.value) void router.push(netPlace.value.page); else if (netOn.value) void router.push('/subnet'); else ui.openRoot('dive') }
const netBackLabel = computed(() => (netPlace.value?.page === '/outside' ? '回到牆外' : '回到子網'))
const mainEl = ref<HTMLElement | null>(null)
/** 手機：地圖上面「這一塊的任務」先收成一行，方向鍵才留在畫面裡 */
const stripOpen = ref(false)
const logView = ref<LogHandle | null>(null)
/** 手機的四個分頁（lib/useMobileTabs）：換分頁的捲動在那裡；下一步要在別的分頁做時，下面這幾條帶過去 */
const { tab: mobileTab, pick: pickTab, latest: showLatest, arrive } = useMobileTabs('log', mainEl, logView)
onMounted(arrive)
/** 進副本時自動切到「地圖」分頁（手機） */
watch(runOn, on => { if (on) mobileTab.value = 'map' }, { immediate: true })
/** 擺設：拿起或選了一件家具，下一步在地圖上；走到家具旁邊，下一步在「這裡」 */
watch(() => hb.placing ?? hb.selected, on => { if (on) mobileTab.value = 'map' })
watch(() => hb.arrived, () => { mobileTab.value = 'here' })
/** 潛入之後：去處與登出在地圖上方的那一條 */
watch(diving, on => { if (on) mobileTab.value = 'map' })
/** 手機地圖分頁底下固定的最新一行日誌（0ac） */
const stripLine = computed(() => latestLogLine(g.log))
const freeText = ref('')

// ---- 街區格子（引擎的 gridView 與 worldView） ----
const { w, grid, qLayout, pAt, fog, baseCell, cellView, tokens, me, walk } = useBlockGrid()
/** 平板的右欄自己捲：換了地方（進出設施、換街區）就回到頂端，不停在上一個地方捲到的位置（fix-v016 S7） */
const rightEl = ref<HTMLElement | null>(null)
watch(() => [w.value.facility?.marker, w.value.room?.marker, w.value.block?.id, homeOn.value].join('|'), () => { if (rightEl.value) rightEl.value.scrollTop = 0 }, { flush: 'post' })
const ride = computed(() => e.transit.ride())
/** 地點背景（0kl）：搭車時是全景；人在牆外沒有街區圖、在家的地圖裡不鋪；其餘照區、街區與店查 lib/defaultArt 的對照表 */
const artSrc = computed(() => {
  if (ride.value) return bgUrl(BRIDGE_BG)
  if (netPlace.value || homeOn.value) return null
  const v = w.value
  return bgUrl(placeBg({ district: v.district?.id, block: v.block?.id, blockKind: v.block?.kind, shopNpc: v.room ? v.facility?.npc : null, sheet: grid.value?.sheet }))
})
/**
 * 街區圖是固定大小的視窗（M7-ui-gridmap-viewport）：寬螢幕固定 11 × 8（和一般手機同一級），手機照畫面寬度算（至少 9 × 7；見 lib/mapViewport）；地圖比視窗大時視窗跟著主角捲動，
 * 沒有放大地圖的模式（使用者 2026-12-06：地圖和日誌永遠同時看得到）。視窗怎麼夾在地圖邊上是 GridMap 的事。
 */
const scr = ref(typeof window === 'undefined' ? 1280 : window.innerWidth)
function onResize() { scr.value = window.innerWidth }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
const viewport = computed(() => mapViewport(scr.value))
/** 點一個目的地走過去：交給引擎（碰到事情它會停），被擋下把引擎的原因放提示列；停在設施上，手機換到「這裡」。 */
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  if (walk(to) && w.value.facility) mobileTab.value = 'here'
}
/** 一格的說明（長按，或同一格好幾條線時點一下）：任務標記的清單與被圖示蓋住的設施、出口 */
const popCell = ref<Point | null>(null)
const popGroup = computed(() => (popCell.value ? qLayout.value.cells[`${popCell.value.x},${popCell.value.y}`] ?? null : null))
const popCovered = computed(() => (popCell.value ? (baseCell(popCell.value.x, popCell.value.y).title ?? '').split('\n').filter(l => l && !(l.startsWith('人：') && popPeople.value.length)) : []))
/** 這一格的人（點名字等於在「附近的人」點他：近的有談與格子動作，遠的有原因與走過去；人的資料取自引擎的 nearbyPeople） */
const popPeople = computed(() => {
  const c = popCell.value ? pAt.value[`${popCell.value.x},${popCell.value.y}`] : null
  if (!c) return []
  const all = e.people.nearby()
  return c.members.flatMap(m => { const n = all.near.find(x => x.id === m.id); const f = all.folded.find(x => x.id === m.id); return n ? [{ p: n, folded: false }] : f ? [{ p: f, folded: true }] : [] })
})
function onCell(p: Point) {
  const key = `${p.x},${p.y}`
  if ((qLayout.value.cells[key]?.count ?? 0) > 1 || (pAt.value[key]?.count ?? 0) > 1) { popCell.value = p; return }
  // 無名路人（引擎的 passerby:…）只是街景，不列在「附近的人」、不能搭話：點了說一句，不是沒反應（0in）
  const crowd = pAt.value[key]?.members ?? []
  const line = (qLayout.value.cells[key]?.count ?? 0) === 0 ? passerLine(crowd, e.people.passers()) : null
  if (line) { ui.toast(line); return }
  go([p.x, p.y])
}
function onPress(p: Point) { if (fog(p.x, p.y) !== 'hidden' && (qLayout.value.cells[`${p.x},${p.y}`] || pAt.value[`${p.x},${p.y}`] || baseCell(p.x, p.y).title)) popCell.value = p }
function popWalk() { const p = popCell.value; popCell.value = null; if (p) go([p.x, p.y]) }
/** 右欄「任務」或清單裡點一個標記：不自動走路（0jw），只說在哪；蓋在人身上的標記，人就在旁邊、或在自己隊上時直接開和他的對話（掛在人身上的任務點、「談那件事」都在對話選單裡；0g9。隊員不在「附近的人」名單裡；v0.1.7 C1c） */
function pickMarker(m: QuestMarker) {
  popCell.value = null
  // 在家裡：這一步引擎就列在站的這一格（只在住處做得了的），點一列等於點「這裡」的那一項
  const doHere = homeOn.value ? hb.hereOpts.find(o => { const q = e.quest.useOf(o.id); return q?.kind === 'open' && q.quest === m.quest && q.node === m.node }) : undefined
  if (doHere && !doHere.reason) { doHere.run(); return }
  if (m.where.kind === 'npc' && (e.state.party.includes(m.where.id) || e.people.nearby().near.some(p => p.id === m.where.id))) { ui.openRoot('talk', { npcId: m.where.id }); return }
  ui.toast(markerToast(m, hintShown))
}
const questRows = computed<QuestMarker[]>(() => [...Object.values(qLayout.value.cells).flatMap(g => g.items), ...qLayout.value.unplaced])
/** 右欄「任務」只列畫在地圖格子上的：沒有固定格子的已經列在左欄地圖上方的「這一塊的任務」，不再各列一次（0ih） */
const placedRows = computed<QuestMarker[]>(() => Object.values(qLayout.value.cells).flatMap(g => g.items))
/** 這塊街區沒有任務標記時仍列進行中任務的下一步（日誌裡開著、有寫在哪的任務點）；回到街上不用開備忘錄也看得到下一步（0h9） */
const nextRows = computed<QuestMarker[]>(() => nextStepMarkers(e.quest.log(), NEXT_STEPS_MAX, new Set(questRows.value.map(r => `${r.quest}/${r.node}`))))
/** 鍵盤與方向鈕：走一格，手機不換分頁（App.vue 的全域快捷鍵，不必先點地圖） */
function onStep(d: Point) { walk(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north') }
/**
 * 到了就看得到選單、按 E 才做（UI.md 1.1 節，第四版）：站在設施上，右欄「這裡」立刻列出引擎給的每一項能做的事（灰掉的帶引擎的原因），但不自動執行。
 * E 做這一格的預設選項。出口：引擎在走上出口那一格時就換到隔壁那一塊（走路是引擎的），所以出口只列在右欄「出口」裡，點了是走過去。
 */
const here = computed(() => (w.value.facility ? w.value.facilities.find(f => f.marker === w.value.facility!.marker) ?? null : null))
/** 引擎列的項目要打開的畫面；還沒有畫面的給一句話 */
// 顧店的人身上的項目走同一個 runUse（runUse 自己會跳提示，人那一列不重複跳）
provide(HERE_USE, async (id: string) => { await runUse(id); return { status: 'applied' } })
async function runUse(id: string) {
  const life = lifeDialogOf(id)
  const qu = e.quest.useOf(id)
  const quick = quickRestOf(id)
  // 睡一覺、喘口氣：直接做（睡在哪、能不能睡、回復多少都是引擎的）；要選睡處或租房才開「休息」視窗（0ap U18）
  if (quick) await runQuickRest(quick, e.rest, (t, k) => ui.toast(t, k), r => (restReportOf(r.reports) ?? ownReport(r))?.outcome.summary)
  else if (qu) {
    // 任務線的項目（任務：…、看牆報、敲門）：開視窗或牆報、敲門都是引擎的入口；擋下顯示引擎的原因
    if (qu.kind === 'board') { ui.openRoot('board'); return }
    const r = qu.kind === 'open' ? await e.quest.open(qu.quest, qu.node) : await e.quest.knock(qu.quest)
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
  }
  else if (life) ui.openRoot(life.name, life.props)
  else if (bodyRepairUse(id)) {
    // 構裝體的修復（引擎的 deck.body_repair）：開修復畫面，三種修法一起列；錢、時間、成不成功與灰掉的原因都是引擎的
    ui.openRoot('bodyrepair', { pick: bodyRepairUse(id)!.id })
  }
  else if (isSiteUse(id)) {
    // 進入要地或任務區域（引擎的 sites.enter、sites.area：站在入口設施上列的「進入…」）：開成了 App 就換到地點畫面；被擋下顯示引擎的原因
    const r = await e.sites.use(id)
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在進不去。', 'warn')
  }
  else if (id === 'transit.board') ui.openRoot('transit')
  else if (id === 'arena.enter') ui.openRoot('arena')
  else if (id === 'home.enter') {
    // 回家（引擎的 home.enter：開家的地圖實例、站到大門）：進了門才換到家園頁；被擋下顯示引擎的原因
    const r = await e.home.enter()
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在進不去。', 'warn')
    else mobileTab.value = 'map'
  } else if (id === 'world.enter' || id === 'world.leave') {
    // 進店、出店（引擎的 world.enter／world.leave）：開不開、能不能進都是引擎的；被擋下顯示引擎的原因
    const r = id === 'world.enter' ? await e.world.enter() : await e.world.leave()
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在進不去。', 'warn')
  } else if (id === 'lead.buy') {
    // 向中間人或酒吧買一條消息（引擎的 lead.buy；價錢、買不買得到與原因都是引擎的）
    const r = await e.leads.buy()
    if (r.status === 'refused') ui.toast(r.reason ?? '現在買不了。', 'warn')
    else ui.toast(ownReport(r)?.outcome.summary ?? '買到了。')
  } else if (id === 'world.go') {
    // 站在出口上「前往」：引擎的 arrive(出口的 to, 出口的 arrive)；被擋下顯示引擎的原因
    const r = await e.world.go()
    if (r.status === 'refused') ui.toast(r.reason ?? '現在過不去。', 'warn')
  } else if (id.startsWith('world.pay:') || id.startsWith('world.force:')) {
    // 封住的橋（DOWNTIME 6.2 節）：付錢過、硬闖；價錢、DC、過不過都是引擎的。硬闖沒過也是 applied，摘要寫關卡不讓過
    const [kind, how] = id.split(':') as ['world.pay' | 'world.force', string]
    const r = kind === 'world.pay' ? await e.world.pay(how as 'cash' | 'cred') : await e.world.force(how as 'intimidate' | 'negotiate')
    if (r.status === 'refused') ui.toast(r.reason ?? '現在過不去。', 'warn')
    else ui.toast(ownReport(r)?.outcome.summary ?? '做完了。')
  } else if (id.startsWith('mech.take:')) {
    // 站在整備坑上「領走」（引擎的 mech.take；拿不拿得走與原因都是引擎的；fix-v014 M7）
    const r = e.garage.take(id.slice('mech.take:'.length))
    ui.toast(r.why ?? r.lines[0] ?? '領走了。', r.why ? 'warn' : undefined)
  } else ui.toast('這一項的畫面還沒有接上系統。')
}
// 人在牆外時，引擎記的所在區（走進網內之前的接入點）的區域狀態與規矩不套在這裡（0il ②）
/** 城市的大事（預告中、進行中；引擎的 cityEventsView） */
const cityEventRows = computed(() => e.world.cityEvents())
/** 平板與手機：區域狀態與城市大事的標籤加起來兩個以上就收成一個鈕（tagsOpen 是展開） */
const tagsOpen = ref(false)
const tagCount = computed(() => districtRows.value.length + cityEventRows.value.length)
const districtRows = computed(() => (netPlace.value ? [] : e.world.districtStates().rows))
/** 這一區的規矩（district 的 customs；M7-engine-E GE4） */
const customs = computed(() => (w.value.district && !netPlace.value ? customsOf(e.world.entry<Record<string, unknown>>('district', w.value.district.id)) : ''))
async function rentHere(id: string) {
  const r = await e.home.rent(id)
  ui.toast(r.status === 'applied' ? (ownReport(r)?.outcome.summary ?? '租下了。') : (r.reason ?? '現在租不了。'), r.status === 'applied' ? undefined : 'warn')
}
/** 設施上的服務：診所、修車廠、機甲整備、染色是引擎問設施種類的欄位（e.placeServices）；中間人的店是引擎的 fixersHere、機甲整備是引擎的 servicesHere。搭車、商店、睡覺與休息已經是引擎的（右欄由格子上的項目列出），不重複。 */
const SERVICE_UI = {
  clinic: { name: '裝義體與調校', open: 'clinic' },
  bodywork: { name: '身體療程與手術', open: 'clinic', props: { tab: 'course' } },
  garage: { name: '買車、改裝與修理', open: 'garage' },
  dye: { name: '烤漆與染色', open: 'dye', props: { where: 'shop' } },
} as const
function serviceOptions(): HereOption[] {
  const fromEngine: HereOption[] = e.placeServices.list().map((s) => {
    const u = SERVICE_UI[s.id]
    const props = { ...('props' in u ? u.props : {}), ...(s.id === 'garage' || s.id === 'dye' ? { place: here.value?.name } : {}) }
    return { id: `svc:${s.id}`, name: u.name, ...(s.block ? { reason: s.block } : {}), run: () => { if (s.block) ui.toast(s.block, 'warn'); else ui.openRoot(u.open as DialogName, props) } }
  })
  // 中間人的店：店主是哪幾位、肯不肯見你都是引擎的（fixersHere）；機甲整備的地方是引擎的（servicesHere）
  const fixers: HereOption[] = e.fixer.here().map((x) => ({ id: `fixer:${x.id}`, name: `中間人的店・${x.name}`, ...(x.reason ? { reason: x.reason } : {}), run: () => { if (x.reason) ui.toast(x.reason, 'warn'); else ui.openRoot('fixer', { fixerId: x.id }) } }))
  const mechs = e.garage.here()
  const mech: HereOption[] = mechs.length ? [{ id: 'svc:mech', name: '機甲整備', sub: mechs.map(m => m.name).join('、'), run: () => ui.openRoot('mech') }] : []
  return [...fromEngine, ...fixers, ...mech]
}
/** 在店裡、站在顧店的人旁邊：買賣排在店裡其他服務（染色、組裝……）前面，按 E 就是買賣（4405；項目與原因是引擎給那個人的 uses） */
function counterShop(): HereOption[] {
  const c = w.value.room ? e.people.counter() : null
  if (!c?.near) return []
  const n = e.people.nearby()
  const host = [...n.near, ...n.folded].find(p => p.id === c.host.id)
  return (host?.uses ?? []).filter(u => u.id.startsWith('trade.shop:')).map(u => ({ id: u.id, name: useLabel(u.name, true), reason: u.block, run: () => { void runUse(u.id) } }))
}
const hereOpts = computed<HereOption[]>(() => {
  // 感官擂台的入口是引擎的格子項目 arena.enter（名字與原因是引擎的）；戰績照 e.arena.options()
  // 戰績只有站在擂台上才用得到：別處不問（問一次要把主角與對手的數值算一遍）
  // 人在牆外時引擎的格子是網內的地圖（閘門、節點、入口），那些動作在子網頁與牆外的頁面上做；主畫面不列，免得按了沒接上（0il ①）
  if (netPlace.value) return []
  const items = hereItems(grid.value)
  const arena = items.some(i => i.id === 'arena.enter') ? e.arena.options() : null
  const mine0: HereOption[] = items.map(i => ({ id: i.id, name: useLabel(i.name, !!w.value.room), reason: i.reason, run: () => runUse(i.id), ...(i.id.startsWith('trade.shop:') ? { auto: true } : {}), ...(i.id.startsWith('world.pay:') || i.id.startsWith('world.force:') ? { confirm: `「${i.name}」要花錢或冒風險，確定要做嗎？` } : {}), ...(i.id === 'arena.enter' && arena?.name ? { sub: `戰績 ${arena.wins} 勝 ${arena.losses} 敗・押自己，先過載的輸` } : {}) }))
  // 睡一覺依時數展開（0ht；引擎的 sleepLengths：預設的排第一）：直接睡，睡在哪與能不能睡是引擎的
  const mine: HereOption[] = mine0.flatMap(o => o.id === 'rest.sleep'
    ? sleepChoices(o, e.rest.lengths(), (h) => { void runQuickRest('sleep', { sleep: () => e.rest.sleep(undefined, undefined, h), breath: () => e.rest.breath() }, (t, k) => ui.toast(t, k), r => (restReportOf(r.reports) ?? ownReport(r))?.outcome.summary) })
    : [o])
  // 介面自己組的設施服務（以下全部進 extra）：在店裡算顧店的人的，不站到旁邊就灰掉（引擎的 counterOf）
  const extra: HereOption[] = []
  if (here.value?.open) extra.push(...serviceOptions())
  // 租新的住處（引擎的 listings：這塊街區上能租的、現在租不租得到與原因）；站在別的設施裡（例：月台市的修理匠）不列這一處，預設才不會落在它身上（0jy）
  for (const l of e.home.listings().filter(x => x.here && !x.taken && (!x.facility || !w.value.facility || x.facility === w.value.facility.marker))) extra.push({ id: `rent:${l.id}`, name: `租${l.name}`, sub: `週租 ${fmt(l.rent)}・押金 ${fmt(l.deposit)}`, reason: l.reason, confirm: `要租「${l.name}」嗎？週租 ${fmt(l.rent)}・押金 ${fmt(l.deposit)}，租下就會付錢。`, run: () => { void rentHere(l.id) } })
  // 洗錢：站在洗錢據點的店裡（引擎的 launderRows.here）就直接列「洗錢」，不必再找攤主按進店；抽成、每週還能洗多少、現在洗不洗得了與原因是引擎的
  for (const r of e.trade.launderRows().filter(x => x.here)) {
    extra.push({ id: `launder:${r.id}`, name: `${r.exchange ? '兌換' : '洗錢'}（${r.name}）`, sub: `抽成 ${Math.round(r.fee * 100)}%・這週還能${r.exchange ? '換' : '洗'} ${fmt(r.left)}`, reason: r.block, run: () => ui.open('shop', { shopId: r.here! }) })
  }
  // 組裝：站的設施帶 craft（店家、同人社團、原廠）時多一項；誰能做、工錢是引擎的 makers
  const craftHere = e.craft.here()
  // 進行中的活動（拍賣……）擋住的別的入口：灰掉、原因是引擎的那一句（blockOf）
  if (craftHere) extra.push({ id: 'craft', name: `組裝（${craftHere.name}）`, sub: '設計圖、零件、換零件、拆解', reason: e.blockOf('commit:craft.assemble'), run: () => ui.openRoot('craft') })
  // 機構的課（引擎的 teachOptions：腳下的設施教的基本功）：主角或隊友有課可上才多一項「上課」
  if (e.training.students().some(s => e.training.options({ actor: s.id }).length)) extra.push({ id: 'lesson', name: '上課', sub: `基本功 ${e.training.limits().facilityMax} 級以內`, reason: e.blockOf('commit:ability.lesson'), run: () => ui.openRoot('lesson') })
  // 同人社團的委託台（設施種類帶 unreg_desk）：訂做與取貨
  const desk = e.unreg.desk()
  if (desk) extra.push(deskOption(desk, () => ui.openRoot('partorder'), e.blockOf('commit:unreg.order')))
  // 拍賣行（設施種類帶 auction）：進行中的那一場照樣列、一直開得起來（回到拍賣廳）
  for (const h of e.auction.here()) {
    const s = e.auction.session(h.id)
    extra.push(auctionOption(h, () => ui.openRoot('auction', { house: h.id }), e.auction.view() ? '正在拍賣中' : s ? stageOf(s).name : '近期沒有開槌'))
  }
  // 契約：指令指定的地方就是這裡（引擎的 arriveBlock 成立）時多一項去做那一條；不在那裡的不列
  for (const o of e.contract.bound()?.queue ?? []) {
    if ((o.state === 'doing' || o.state === 'forced') && o.place && !o.arrived && e.contract.arriveBlock(o.id) === null) {
      extra.push({ id: `contract.arrive:${o.id}`, name: `去做：${o.name}`, sub: `契約・${o.place_name ?? ''}`, run: () => { const why = e.contract.arrive(o.id); if (why) ui.toast(why, 'warn') } })
    }
  }
  return [...mine, ...counterShop(), ...(w.value.room ? atCounter(extra, e.people.counter()) : extra)]
})
/**
 * 人在店裡、這一格沒有項目時右欄要說什麼（0go-2、0gr）：買賣都在顧店的人身上（右欄「附近的人」），不是這一格；
 * 站得夠近就叫玩家去點他，太遠就用引擎的 counter.reason（要站到某某旁邊才行）。不在店裡是 null，照原本的說法。
 */
/** 人在店裡時門口那一格（引擎的格子種類 entry）：站到店員旁邊之後「回到街上」只在門口那一格，這裡給一顆走過去的鈕（0i7） */
const roomDoor = computed<[number, number] | null>(() => (w.value.room ? entryOf(e.world.grid()) : null))
const roomNote = computed<string | null>(() => {
  if (!w.value.room) return null
  const c = e.people.counter()
  if (!c) return null
  // 點他有事可做（他在「附近的人」展開的那一欄）才叫玩家去點；靜室的醫師、劇場的售票口身上沒有功能（調校等在角色頁的「橋」），不叫人去點（0lc-D）
  const hostActs = e.people.nearby().near.some(p => p.id === c.host.id)
  // 夜店酒吧、潛艙店這種沒有貨架的店不提買賣（卡片上只有任務、買消息、打工……）
  if (c.near && hostActs && counterShop().length === 0) return `${c.host.name}就在旁邊：能做的事都在上面「附近的人」點${heOf(e.people.npc(c.host.id))}。`
  if (c.near) return hostActs ? `${c.host.name}就在旁邊：買賣都在上面「附近的人」點${heOf(e.people.npc(c.host.id))}。` : `${c.host.name}就在旁邊。`
  return `${c.reason ?? ''}櫃台在地圖上有「${c.host.name}」的那一格；走過去之後，「附近的人」會出現買賣。`
})
/**
 * 站在設施上卻沒有項目時寫什麼：引擎給的設施說明（w.facility.desc）優先；只是地標（沒有功能）寫「這裡只是地標：名字」，不寫成壞了；其餘照舊（0io）。
 * 只是顯示的字，有沒有服務是引擎列的項目決定。
 */
const noService = computed<string | null>(() => {
  const f = w.value.facility
  if (!f) return null
  if (f.desc) return f.desc
  return f.type === 'landmark' ? `這裡只是地標：${f.name}。` : null
})
/** 戰後可以解剖的對象（引擎的 dissectOptions：打贏之後一小時內、一場一次）：不必站在設施上，所以另外列 */
const dissectOpts = computed<HereOption[]>(() => {
  const list = e.craft.dissectOptions()
  if (!list.length) return []
  return [{ id: 'dissect', name: '解剖', sub: list.map(o => o.name).join('、'), reason: list.every(o => o.block) ? list[0]!.block : null, run: () => ui.openRoot('craft', { tab: 'dissect' }) }]
})
function onEnter() {
  const msg = pressE(hereOpts.value)
  if (msg) ui.toast(msg, 'warn')
}
/** 這一塊街區的出口（右欄「出口」）：點了走過去，走上出口那一格引擎就換街區 */
/** 開場小窗還開著時，出口走不出去（引擎擋）：灰掉並寫原因，文字照 HereOptions 的寫法（0ju-B） */
const introWhy = computed(() => { const i = e.quest.intro(); return i ? `${i.title}正在進行，先把這一步做完。（開場小窗還開著：先按它的「接下來」或「現在不管」。）` : null })
const exits = computed(() => exitList(w.value, diveExitLock(e.dive.view(), w.value.block?.id, e.blockOf('grid.move'))))
/** 指路（玩家回饋③）：區域地圖選的目的地，現在這張圖該走哪個出口；到了就清掉。意識在網內時整個不畫（身體動不了；登出後再出現） */
const dest = computed(() => e.world.destination())
const destRoute = computed(() => (dest.value ? e.world.routeTo(dest.value.block) : null))
const inNet = computed(() => !!netPlace.value || netOn.value || diving.value)
/** 人在室內時先走到門口：店裡的門口，或自己住處的大門（出不去的原因是引擎的 home.exitBlock） */
const wayInside = computed<WayInside | null>(() => (w.value.room ? { door: roomDoor.value } : hb.inside ? { door: entryOf(e.home.grid()), why: e.home.exitBlock() } : null))
const way = computed(() => (dest.value && w.value.block && !inNet.value ? wayView(dest.value, destRoute.value, w.value, exits.value, wayInside.value) : null))
const destShut = computed(() => (dest.value?.marker !== undefined ? wayShut(dest.value, e.world.blockPlaces(dest.value.block)) : null))
/** 住處裡的指路：在家裡走路時才畫；擺設時、在街上打開擺設時不畫 */
const homeWay = computed(() => (hb.inside && !homeBuild.value ? way.value : null))
const wayAt = computed(() => (way.value?.at ? { x: way.value.at[0], y: way.value.at[1] } : null))
watch(() => !!dest.value && wayArrived(dest.value, destRoute.value, w.value), on => { if (on) e.world.setDestination(null) }, { immediate: true })
/** 手機：選好目的地就切到地圖分頁，看得到標的出口 */
watch(dest, d => { if (d) mobileTab.value = 'map' })
/** 人在店裡：走到門口、出店（引擎的 world.leave）；回傳出得了店（出不去就把原因放提示列；0ih） */
async function leaveShop(): Promise<boolean> {
  const door = roomDoor.value
  if (!w.value.room || !door) return false
  if (!walk(door)) return false
  const out = await e.world.leave()
  if (out.status !== 'applied') { ui.toast(out.reason ?? '現在出不去。', 'warn'); return false }
  await nextTick()
  return true
}
async function goExit(x: { at: [number, number] | null; blocked?: string | null; to?: string }) {
  if (e.judgeWhy) { ui.toast(e.judgeWhy, 'warn'); return }
  // 人在店裡：街上的出口要先從門口出去。玩家點的出口不能只丟一句原因就停，自己走到門口、出店，再接著往出口走（0ih）
  if (x.blocked && x.to && w.value.room && roomDoor.value) {
    if (!(await leaveShop())) return
    const again = w.value.exits.find(v => v.to === x.to)
    if (again && !again.blocked) await goExit(again)
    else if (again?.blocked) ui.toast(again.blocked, 'warn')
    return
  }
  // 引擎說從這裡走不到這個出口（上鎖的門…）：原因直接給，不去走
  if (x.blocked) { ui.toast(x.blocked, 'warn'); return }
  if (!x.at) return
  // 人就站在這個出口上（剛從對面過來）：走過去是零格，什麼都不會發生；這時按它等於「前往」（引擎的 world.go）
  const under = e.world.exitUnderfoot()
  if (under?.at && under.at[0] === x.at[0] && under.at[1] === x.at[1]) {
    const r = await e.world.go()
    if (r.status === 'refused') ui.toast(r.reason ?? '現在過不去。', 'warn')
    return
  }
  go([x.at[0], x.at[1]])
}
// 上車之後地圖區換成車上的畫面，手機上切到「地圖」分頁
watch(() => ride.value !== null, on => { if (on) mobileTab.value = 'map' })

// ---- 這裡 ----
const favorTotal = computed(() => favorTotals(e.people.favors()))
// ---- 工具列 ----
const guides = useGuides()
onMounted(() => guides.triggerUi('main'))
/** 契約鈕：主角身上有管理級的契約（boundView）或持有別人的契約（heldPeople）才出現 */
const hasContract = computed(() => e.contract.bound() !== null || e.contract.held().length > 0)
/** 素材鈕的數字：現在轉得了素材的紀錄幾則（引擎的 can） */
const mediaBadge = computed(() => e.media.view().records.filter(r => r.can).length)
/** 備忘錄的紅點：任務日誌有沒看過的進度（引擎的 new；看過記在畫面端） */
const questNew = computed(() => e.quest.log().some(gr => gr.quests.some(q => q.new)))
const tools = computed(() => [
  { id: 'city', name: '地圖', icon: 'ic-fac_metro' },
  { id: 'character', name: '角色', icon: 'ic-bs_resolve' },
  { id: 'bag', name: '背包', icon: 'ic-cargo' },
  { id: 'skills', name: '技能樹', icon: 'ic-sk_gun_passive' },
  { id: 'people', name: '人脈', icon: 'ic-bs_negotiate', badge: favorTotal.value.youOwe || undefined },
  { id: 'memo', name: '備忘錄', icon: 'ic-bs_investigate', dot: guides.unseen.value.length > 0 || questNew.value },
  { id: 'craft', name: '組裝', icon: 'ic-tool' },
  { id: 'media', name: '媒體', icon: 'ic-footage', badge: mediaBadge.value || undefined },
  ...(hasContract.value ? [{ id: 'contract', name: '契約', icon: 'ic-bs_perform' }] : []),
] as Array<{ id: string; name: string; icon: string; badge?: number; dot?: boolean }>)
function tool(id: string) {
  if (id === 'city') ui.openRoot('city')
  else if (id === 'people') ui.openRoot('roster')
  else if (id === 'media') ui.openRoot('cut')
  else ui.openRoot(id as DialogName)
}
const billDue = computed(() => e.bills.preview())

// ---- 行動列 ----
/** 自由行動：交給引擎（擲骰、DC、結算都在引擎；判定開著時由 AI 選屬性與基本功）。被擋下時顯示引擎給的原因。 */
async function freeAction() {
  if (e.busy) return
  const text = freeText.value.trim()
  if (!text) { ui.toast('先寫下想做什麼。', 'warn'); return }
  freeText.value = ''
  mobileTab.value = 'log'
  const r = await e.act({ kind: 'free', text })
  // 沒做成（被擋下，或上一條任務鏈還在跑的 busy）一律把打的字放回去並說原因；只認 refused 時 busy 會吞掉字、也沒有任何提示（0ll-a，r45）
  if ((r.status as string) === 'refused' || (r.status as string) === 'busy') { ui.toast(r.reason ?? '現在做不了這件事。', 'warn'); if (freeText.value === '') freeText.value = text; return }
}
/** 任務鏈列：st.s.chainRow 是顯示偏好（隱藏、一直展開、出錯時展開）。 */
const showChain = computed(() => e.chainSteps.length > 0 && (st.s.chainRow === '一直展開' || (st.s.chainRow !== '隱藏' && e.chainSteps.some(x => x.status === 'failed'))))

// ---- 進行中的委託（引擎的 fixer.jobs 與 commission.view） ----
const job = computed(() => e.fixer.jobs()[0] ?? null)
const run = computed(() => e.commission.view())
/** 委託欄的名字：中間人給的委託用它的標題；任務線內嵌的委託（押金這類）沒有中間人的委託，副本開著就用副本自己的名字（0hw：0ga P9） */
const jobTitle = computed(() => job.value?.title ?? run.value?.name ?? null)
/** 委託條的每一格：副本開著照引擎的階段軌（沒揭開的寫「？」），還沒出發只有接案、踩點、召集、出發四拍 */
const stages = computed(() => {
  if (run.value) return run.value.track.map(n => ({ name: n.known ? n.name : '？', face: (n.faces ?? []).map(f => ({ meat: 'm', net: 'n', opinion: 'o' }[f])), state: n.state === 'done' ? 'done' : n.state === 'current' ? 'now' : '' }))
  // 手上沒有委託時四格都不亮（沒有「做完」也沒有「現在」）
  const has = !!job.value
  return [{ name: '接案', face: [], state: has ? 'done' : '' }, { name: '踩點', face: [], state: has ? (job.value!.scouts > 0 ? 'done' : 'now') : '' }, { name: '召集', face: [], state: '' }, { name: '副本', face: [], state: '' }]
})
const jobLine = computed(() => (run.value ? `第 ${Math.min(run.value.stage, run.value.stages)} 階段` : job.value ? '還沒出發' : '去中間人那裡接案'))
</script>

<template>
  <div class="screen" :class="{ 'art-on': artSrc }" :data-stage-bar="stageBar ? 'on' : undefined">
    <ArtBackdrop :src="artSrc" />
    <StatusBar />
    <RunHeader v-if="runOn" v-model:rail="railOpen" class="runhd" />
    <div ref="mainEl" class="main" :data-mtab="mobileTab" :data-home="homeOn ? 'on' : undefined" :data-home-build="homeBuild ? 'on' : undefined">
      <!-- 左欄 -->
      <div class="col left">
        <RidePanel v-if="ride" :ride="ride" />
        <section v-else-if="runOn" class="panel cut map pad mapfit" data-run-board>
          <span class="tick" />
          <div class="maphd mapinfo">
            <p class="h">{{ runView?.name }}<template v-if="runGrid">・{{ runGrid.name }}</template></p>
            <span class="grow" />
            <button v-if="runView && (runView.step === 'face' || runView.step === 'branch') && !stageOpen" type="button" class="btn sm pri" data-stage-reopen @click="stageOpen = true">打開階段選擇</button>
            <Hint title="副本地圖">點格子走過去。路上遇到事（被看到、走到守衛旁邊、碰到鎖著的門）時，你會停下來，日誌會寫出原因。淡紅色是守衛看得到的格子（強攻時顏色較深），虛線是巡邏路線與守衛的下一步，★ 是這一段的目標，「鎖」「開」是門，「監」是監視器。點守衛所在的那一格，會問你要不要先動手。<span class="by-key">鍵盤：方向鍵或 WASD 走一格，E 做腳下的事，空白鍵原地等一格。</span></Hint>
          </div>
          <GridMap v-if="runGrid" :w="runGrid.size[0]" :h="runGrid.size[1]" :cell="runCell" :fog="runFog" :tokens="runTokens" :layer="runLayers" :max-cell="MAP_MAX_CELL" :label="`${runGrid.name}的地圖`" fit-view :center="runMe" data-run-map @cell="onRunCell" @step="onRunStep" @enter="onRunEnter" />
          <div v-else class="empty-note" data-run-nomap><template v-if="runView?.step === 'play'">這一段的地圖已經離開了。<button type="button" class="btn sm" data-replay @click="e.commission.replay()">回到入口再來一次</button></template><template v-else>先在階段對話框選好面與路，出發之後這裡會打開這一段的地圖。</template></div>
          <p v-if="runGrid && runLegend.length" class="legend t-fine" data-run-legend><span v-for="l in runLegend" :key="l.mark"><b>{{ l.mark }}</b>＝{{ l.name }}</span></p>
          <RunStatusBar class="mapmore" @star="flash" />
        </section>
        <section v-else-if="homeOn" class="panel cut map pad" data-home-board>
          <span class="tick" />
          <div class="maphd"><p class="h">家園<template v-if="hb.cur">：{{ hb.cur.name }}</template></p></div>
          <WayLine v-if="homeWay" :way="homeWay" :shut="destShut" @cancel="e.world.setDestination(null)" />
          <HomeMapPane :b="hb" :way="homeWay ? wayAt : null" />
        </section>
        <section v-else class="panel cut map pad mapfit" data-fx="map">
          <span class="tick" />
          <div class="mapinfo">
          <div class="maphd" :class="{ folded: tagCount > 1 && !tagsOpen, many: tagCount > 1 }">
            <p v-if="netPlace" class="h" data-net-place>{{ netPlace.district }}・{{ netPlace.block }}</p>
            <p v-else-if="w.room" class="h">{{ placeTitle(w).title }}</p>
            <p v-else class="h">{{ w.district?.name }}・{{ w.block?.name }}</p>
            <span v-if="placeTitle(w).hours" class="hours" data-place-hours>{{ hoursShown(placeTitle(w).hours!) }}</span>
            <!-- 這裡：現在這一區的區域狀態（DOWNTIME 6.3 節；引擎的 districtStateView） -->
            <!-- 平板與手機：兩個以上收成一個固定高度的鈕，點了才展開（fix-v016 S7 續：標籤多的時候會把方向鍵推出畫面） -->
            <button v-if="tagCount > 1" type="button" class="tagfold" :aria-expanded="tagsOpen" data-tags-toggle @click="tagsOpen = !tagsOpen">這一區的狀況（{{ tagCount }}）<span aria-hidden="true">{{ tagsOpen ? '▴' : '▾' }}</span></button>
            <DistrictStateTags :rows="districtRows" :district="w.district?.id" fold />
            <CityEventTags :rows="cityEventRows" fold />
            <span class="grow" />
            <button type="button" class="btn sm" :title="withKey('區域地圖', 'M')" @click="ui.openRoot('city')"><Icon id="ic-fac_metro" :size="16" fit />地圖<kbd>M</kbd></button>
            <Hint title="地圖">地圖是固定大小的視窗；街區比視窗大時，視窗會跟著你捲動。地圖上會畫出附近的人，站到人旁邊（含斜角）才能和他說話。「附近的人」只列出現在能互動的人，其他人收在下面。有細框的是現在能說話的人；同一格有好幾個人時，畫成一個加數字的標記，點那一格會列出他們。點設施會走過去，到了之後「這裡」會列出能做的事，不會自動執行；黃框的是預設選項<span class="by-key">，按 E 就會做</span>。走上地圖邊緣的出口，就會換到隔壁的街區（出口也列在「這裡」，點了會走過去）。看不到的地方蓋著霧，走近才看得見。車站也是設施：走上去做預設選項會開啟選站畫面。區域地圖<span class="by-key">（M）</span>可以看這一區的街區怎麼連接、你在哪裡；切到「城市」可以看交通路網。離開這一區只能叫計程車或自己開車。<span class="by-key">鍵盤：方向鍵或 WASD 走一格，E 執行腳下的預設選項；不必先點地圖。</span></Hint>
          </div>
          <WayLine v-if="way" :way="way" :shut="destShut" @cancel="e.world.setDestination(null)" />
          <CustomsFold v-if="customs" :text="customs" />
          <div v-if="qLayout.unplaced.length" class="qstrip" :class="{ shown: stripOpen }" data-quest-strip><button type="button" class="qs-sum" :aria-expanded="stripOpen" data-quest-strip-toggle @click="stripOpen = !stripOpen">這一塊的任務（{{ qLayout.unplaced.length }}）<span aria-hidden="true">{{ stripOpen ? '▴' : '▾' }}</span></button><p class="h">這一塊的任務<Hint title="任務標記">沒有固定格子的任務（找人談、整個街區）列在這裡。有格子的任務畫在地圖上：三角表示可以開始，圓表示要去回報，紅色表示期限快到了。</Hint></p><QuestMarkerList :items="qLayout.unplaced" @pick="pickMarker" /></div>
          <NetBanner v-if="diving && !netOn && !netPlace" />
          </div>
          <GridMap v-if="grid && !netPlace" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :viewport="viewport" :center="me" :way="wayAt" :max-cell="MAP_MAX_CELL" :label="w.room ? `${w.room.name}裡面` : `${w.block?.name ?? ''}的街區圖`" fit-view data-block-map @cell="onCell" @press="onPress" @step="onStep" @enter="onEnter" />
          <!-- 人在牆外：街區圖是現實的（引擎記的所在是走進網內之前的接入點），不畫；說人在哪、怎麼回去（0il） -->
          <div v-else-if="netPlace" class="empty-note" data-in-net :data-net-page="netPlace.page">{{ netNote }}<button type="button" class="btn sm pri" data-to-net-place @click="toNet">{{ netBackLabel }}</button></div>
          <!-- 沒有街區圖：委託進行中時人在委託的副本地圖上（引擎的 commission.view），不是「不在街區上」；寫清楚在哪、怎麼回去（0gq-5） -->
          <div v-else-if="run" class="empty-note" data-no-grid="commission">委託「{{ run.name }}」進行中（第 {{ Math.min(run.stage, run.stages) }} 階段）：街區圖先收起來，要做事到委託頁。<button type="button" class="btn sm" data-to-commission @click="router.push('/commission')">回到委託</button></div>
          <div v-else class="empty-note" data-no-grid="none">現在沒有街區圖可以看（人不在任何街區上）。</div>
          <div class="legend"><span><i class="lg fac" />設施</span><span><i class="lg door" />可進入的店</span><span><i class="lg exit" />出口</span><span><i class="lg me" />你</span><span><i class="lg npc" />人</span><span data-legend-near><i class="lg npc near" />附近的人（粉紅外圈）</span><span><i class="lg qs" />任務開頭</span><span><i class="lg qr" />任務回報</span><span v-if="e.leads.markers().length" data-lead-legend><b class="lgd">◆</b>線索（走到那一格就會碰到；停在格子上看內容）</span></div>
        </section>
        <section v-if="!homeBuild && !runOn" class="panel cut pad party">
          <p class="h">小隊</p>
          <PartyRow v-for="m in e.partyRows()" :key="m.id" :m="m" />
        </section>
        <section v-if="!homeBuild && !runOn" class="panel cut pad job">
          <p class="h">委託<Hint title="委託條">顯示進行中的委託與它目前的階段。每一格寫著階段名與可選的面（灰色是現實、薄荷色是內海、紫色是輿論），目前所在的那一格是粉色。點任一格會打開委託頁（接案、踩點、召集、副本）。</Hint></p>
          <template v-if="job"><b>{{ job.title }}</b> <span class="tag">{{ e.fixer.entry(job.fixer)?.name ?? job.fixer }}</span></template><template v-else-if="run"><b data-run-job-title>{{ run.name }}</b> <span v-if="run.place" class="tag">{{ run.place }}</span></template><span v-else class="empty-note">手上沒有進行中的委託。</span>
          <div class="stages">
            <button v-for="(s, i) in stages" :key="i" type="button" class="stage" :class="s.state" @click="openCommission(i)">
              {{ s.name }}<span class="faces"><i v-for="f in s.face" :key="f" :class="f" /></span>
            </button>
          </div>
        </section>
      </div>

      <!-- 中欄 -->
      <div class="col center">
        <LiveBar />
        <ToolRow :tools="tools" @pick="tool"><UndoButton /><RerollButton /></ToolRow>
        <RetreatPanel />
        <section class="panel cut logp"><ChainBar v-if="showChain" :steps="e.chainSteps" :busy="e.busy" :actions="e.stepActions" :name="e.stepName" @retry="e.retryStep" @rules="e.useRules" @reroll="id => e.reroll(id)" /><LogView :entries="g.log" illustrate archive ref="logView" :records="e.media.byReport()" @record="id => ui.openRoot('cut', { tab: 'records', record: id })"><template #latest><JudgingCard /></template></LogView></section>
        <section class="panel cut act">
          <form class="input" @submit.prevent="freeAction">
            <span class="die" aria-hidden="true" />
            <label class="sr-only" for="free">自由行動</label>
            <input id="free" v-model="freeText" placeholder="自由行動：想做什麼……" autocomplete="off" :disabled="e.busy" :title="e.judgeWhy ?? ''">
            <button class="btn pri sm" type="submit" :aria-disabled="e.busy ? 'true' : undefined" :title="e.judgeWhy ?? ''">擲骰</button>
          </form>
          <p v-if="e.judgeWhy" class="judge-why" role="status" data-judge-why>{{ e.judgeWhy }}</p>
          <div class="ctx">
            <button type="button" class="btn" data-rest :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? ''" @click="!e.judgeWhy && ui.openRoot('rest')">休息</button>
            <button type="button" class="btn" :class="{ pri: diving }" data-dive :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? ''" @click="!e.judgeWhy && toNet()">{{ netPlace || netOn ? netBackLabel : diving ? '去處與登出' : '潛入' }}</button>
            <button v-if="reefOn" type="button" class="btn" data-reef-entry :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? '暗礁：水道圖與過礁'" @click="!e.judgeWhy && ui.openRoot('reef')">暗礁</button>
            <button type="button" class="btn" :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? ''" @click="!e.judgeWhy && ui.openRoot('live')">直播</button>
            <button type="button" class="btn" :class="{ pri: e.opinion.view().active }" data-opinion-entry :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? (e.opinion.view().active ? '輿論戰進行中：回到編輯台' : '自己發起一場輿論戰：選議題的類型與目標勢力')" @click="!e.judgeWhy && router.push({ path: '/opinion', query: { from: '/' } })">輿論戰{{ e.opinion.view().active ? '（進行中）' : '' }}</button>
            <button type="button" class="btn rec-btn" :class="{ off: !e.media.view().rec, idle: !e.media.view().recording }" data-rec-entry :title="e.media.view().recording ? '正在錄影：打開素材與剪片' : e.media.view().rec ? '錄影開著，但現在沒有鏡頭在錄' : '錄影關著：關著的時候發生的事不會留下素材'" @click="ui.openRoot('cut', { tab: 'records' })"><i class="rdot" aria-hidden="true">●</i>錄影{{ e.media.view().rec ? '' : '（關）' }}</button>
          </div>
        </section>
      </div>

      <!-- 右欄 -->
      <div ref="rightEl" class="col right">
        <RunHere v-if="runOn" />
        <template v-else>
        <NearbyPeople v-if="!homeBuild" />
        <section v-if="placedRows.length && !homeBuild" class="panel cut pad" data-quest-here>
          <p class="h">任務<Hint title="這塊街區的任務">這塊街區上的任務開頭與回報點，依序排列：開頭在前、回報在後，新的在上面。被圖示蓋住的設施與人，在這裡也點得到；點一列會說它在哪。</Hint></p>
          <QuestMarkerList :items="placedRows" @pick="pickMarker" />
        </section>
        <section v-if="nextRows.length && !homeBuild" class="panel cut pad" data-quest-next>
          <p class="h">下一步<Hint title="下一步">進行中任務的下一步（這塊街區的標記已經列在上面的，不重複列出）。點一列會說目標在哪。</Hint></p>
          <QuestMarkerList :items="nextRows" @pick="pickMarker" />
        </section>
        <HomeSidePane v-if="homeOn && !ride" :b="hb" />
        <section v-else class="panel cut pad">
          <template v-if="ride">
            <p class="h">車上<Hint>上車之後，主畫面的地圖區換成這一趟的畫面：路線條與車廂格子圖。車廂裡的乘客列在「附近的人」。車上能做的事（等車、坐一站、下車、換目的地、打聽、整理背包、看帶子、開直播、看窗外）列在路線條底下；做不到的變灰，點了會說明原因。</Hint></p>
            <div class="empty-note">你在{{ ride.line.name }}上；到站、下車、換目的地與別的事都在路線條底下做。</div>
          </template>
          <template v-else-if="netPlace">
            <p class="h">地點：{{ netPlace.district }}・{{ netPlace.block }}</p>
            <div class="empty-note" data-here-net>{{ netNote }}</div>
            <button type="button" class="btn sm pri" data-here-to-net @click="toNet">{{ netBackLabel }}</button>
          </template>
          <template v-else>
            <p class="h">地點<template v-if="w.facility">：{{ w.facility.name }}</template><Hint>走到這裡後，會列出能做的事，不會自動執行。黃框的是預設選項<span class="by-key">，按 E 就會做</span>；點任何一個選項也可以。變灰的選項點了會說明原因。</Hint></p>
            <!-- 站在出口上（封住的橋：付錢過、硬闖）沒有設施也有項目：有項目就列，沒有才寫這一句 -->
            <div v-if="!w.facility && !hereOpts.length" class="empty-note" data-here-empty>{{ roomNote ?? '在街區圖上點一個設施走過去。' }}</div>
            <template v-else>
              <HereOptions :options="hereOpts" data-here />
              <div v-if="!hereOpts.length && w.facility" class="empty-note" data-here-empty>{{ roomNote ?? noService ?? '這個設施沒有可以用的服務。' }}</div>
            </template>
            <button v-if="roomDoor && !hereOpts.some(o => o.id === 'world.leave')" type="button" class="btn sm" data-room-door @click="go(roomDoor)">走到門口，回到街上</button>
            <template v-if="dissectOpts.length"><p class="h" style="margin-top: var(--space-4)">戰後<Hint>打贏之後的一小時內，可以拆下倒下對象身上的義體。拆人要付出沉溺與敵對值的代價。</Hint></p><HereOptions :options="dissectOpts" data-here-dissect /></template>
            <p class="h" style="margin-top: var(--space-4)">出口<Hint>走到出口那一格就會換到隔壁的街區；也可以點這裡，你就會走過去。</Hint></p>
            <p v-if="introWhy" class="exit-why exit-intro" data-exits-intro>{{ introWhy }}</p>
            <div class="exits"><template v-for="x in exits" :key="x.marker"><button type="button" class="svc" :class="{ 'is-unavailable': !!e.judgeWhy || !!x.blocked || !!introWhy }" :aria-disabled="e.judgeWhy || x.blocked || introWhy ? 'true' : undefined" :title="x.blocked ?? introWhy ?? e.judgeWhy ?? undefined" :data-exit="x.to" @click="goExit(x)"><span>往{{ x.toName }}</span><span aria-hidden="true">→</span></button><!-- 灰掉的原因直接寫出來，不只在滑鼠提示（0hd）；開場小窗還開著時所有出口都走不了，原因合成上面一行、不在每個出口各寫一遍（0ju-B；0ll-D） --><small v-if="x.blocked" class="exit-why" data-exit-why>{{ x.blocked }}</small></template></div>
          </template>
        </section>
        <section v-if="!homeBuild" class="panel cut pad" data-judge-free>
          <p class="h">進行中</p>
          <button type="button" class="ong ongb" @click="openCommission()"><span class="k2" style="background: var(--ap)">委託</span>{{ jobTitle ?? '沒有進行中的委託' }}<small>{{ jobLine }}</small></button>
          <button type="button" class="ong ongb" data-favor-row @click="ui.openRoot('relations')"><span class="k2" style="background: var(--ep)">人情</span>欠你 {{ favorTotal.owedToYou }}<template v-if="favorTotal.youOwe">・<span class="warn-t">你欠 {{ favorTotal.youOwe }}</span></template><small>點開看是誰、多大</small></button>
          <button type="button" class="ong ongb" @click="ui.openRoot('bills')"><span class="k2" style="background: var(--warn)">帳單</span>{{ g.billIn === 0 ? '今天' : `${g.billIn} 天後` }}收租<small>{{ billDue.money.cash.due > 0 ? `帳戶要付 ${fmt(billDue.money.cred.due)}・現金要付 ${fmt(billDue.money.cash.due)}` : `帳戶要付 ${fmt(billDue.money.cred.due)}` }}{{ billDue.stopsAt ? '・付不清，點開看怎麼辦' : '' }}</small></button>
        </section>
        </template>
      </div>

      <!-- 手機：工具 -->
      <div class="col mtools">
        <section class="panel cut pad">
          <p class="h">工具</p>
          <div class="tgrid" data-judge-free>
            <button v-for="t in tools" :key="t.id" type="button" class="tool cut-bg" @click="tool(t.id)"><Icon :id="t.icon" :size="22" fit />{{ t.name }}<span v-if="t.badge" class="badge-n" data-badge>{{ t.badge }}</span><i v-if="t.dot" class="badge-dot" data-badge aria-label="有沒看過的指南或任務進度" /></button>
            <button type="button" class="tool cut-bg" @click="ui.openRoot('bills')"><Icon id="ic-fac_barter" :size="22" fit />帳單</button>
            <button type="button" class="tool cut-bg" @click="ui.openRoot('saves')"><Icon id="ic-footage" :size="22" fit />存檔</button>
            <button type="button" class="tool cut-bg" data-subnet-tool @click="toNet"><Icon id="ic-net_hack" :size="22" fit />子網</button>
            <button type="button" class="tool cut-bg" @click="ui.openRoot('settings')"><Icon id="ic-tool" :size="22" fit />設定</button>
          </div>
        </section>
      </div>
    </div>
    <!-- 手機的地圖分頁看不到日誌：底下固定一條最新的一行，點了切到日誌分頁（0ac；桌機不顯示） -->
    <button v-if="mobileTab === 'map' && stripLine" type="button" class="logstrip" data-log-strip data-judge-free :aria-label="`最新日誌：${stripLine.text}。點了看日誌`" @click="showLatest"><span class="ls-meta">{{ stripLine.meta }}</span><span class="ls-text">{{ stripLine.text }}</span></button>
    <nav class="mtabs" data-judge-free aria-label="主畫面的分頁">
      <button v-for="t in MOBILE_TABS" :key="t.id" type="button" class="mtab" :class="{ on: mobileTab === t.id }" @click="tapTab(t.id)">{{ t.n }}</button>
    </nav>
  <LiveLayer />
  <StageDialog v-if="runOn" v-model:open="stageOpen" />
  <ContactCard v-if="runOn" />
  <QuestCellPopover v-if="popCell" :title="`${w.room?.name ?? w.block?.name ?? ''}的這一格`" :covered="popCovered" :items="popGroup?.items ?? []" :can-walk="true" @close="popCell = null" @walk="popWalk" @pick="pickMarker">
    <template v-if="popPeople.length" #people><p class="h">這一格的人</p><PersonRow v-for="x in popPeople" :key="x.p.id" :p="x.p" :folded="x.folded" /></template>
  </QuestCellPopover>
  </div>
</template>

<style scoped>
/* --qbadge-h：窄畫面的「任務進行中」那一列排在最底下（QuestDialog），頁面讓出它的高度 */
.screen { height: calc(100vh - var(--qbadge-h, 0px)); height: calc(100dvh - var(--qbadge-h, 0px)); display: flex; flex-direction: column; }
.screen[data-stage-bar] .main { padding-bottom: calc(var(--space-4) + var(--stage-bar-h, 44px) + var(--space-3)); }
/* 窄畫面：階段底欄與手機的紀錄條都固定在底下，直播的目標與彈幕讓出它們的高度（--foot-h） */
@media (--bp-map-narrow) { .screen { --strip-h: 0px; --bar-now: 0px; --foot-h: calc(var(--strip-h) + var(--bar-now)); --live-foot: calc(var(--foot-h) + var(--qbadge-h, 0px)); } .screen[data-stage-bar] { --bar-now: calc(var(--stage-bar-h, 44px) + var(--space-3)); } }
.main { flex: 1; min-height: 0; display: grid; grid-template-columns: 360px minmax(0, 1fr) 330px; gap: var(--space-4); padding: var(--space-4); }
.col { display: flex; flex-direction: column; gap: var(--space-4); min-height: 0; min-width: 0; overflow: auto; }
.mtools { display: none; }
.runhd { margin-top: var(--space-3); flex: none; }
.maphd { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); }
.maphd .h { margin: 0; }
.maphd .grow { flex: 1; }
.maphd .hours { font-size: var(--fs-fine); color: var(--ink-3); }
.legend .lgd { color: var(--warn); margin-right: var(--space-1); }
.legend { display: flex; gap: var(--space-4); flex-wrap: wrap; margin-top: var(--space-3); font-size: var(--fs-fine); color: var(--ink-3); }
.lg { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: var(--space-2); vertical-align: -1px; }
.lg.qs { background: var(--ap); clip-path: polygon(50% 0, 100% 100%, 0 100%); } .lg.qr { background: var(--ram); border-radius: 50%; }
.qstrip { margin-bottom: var(--space-3); }
.qstrip .h { margin: 0 0 var(--space-3); }
.qs-sum { display: none; }
.tagfold { display: none; }
.lg.fac { background: var(--tile-fac); } .lg.door { background: var(--tile-fac); box-shadow: inset 0 0 0 2px var(--b); } .lg.exit { box-shadow: inset 0 0 0 2px var(--b); } .lg.me { background: var(--a); border-radius: 50%; } .lg.npc { background: var(--b); border-radius: 50%; } .lg.npc.near { box-shadow: 0 0 0 2px var(--a-hi); margin-right: var(--space-3); }
.stages { display: flex; gap: var(--space-3); margin-top: var(--space-3); }
.stage { flex: 1; padding: var(--space-3) var(--space-3) var(--space-3); background: var(--bg-2); font-size: var(--fs-fine); color: var(--ink-3); font-weight: 700; border: 0; text-align: left; cursor: pointer; min-width: 0; }
.stage.done { background: var(--bg-3); color: var(--ink-2); }
.stage.now { background: var(--a); color: var(--on-a); }
.faces { display: flex; gap: var(--space-2); margin-top: var(--space-2); }
.faces i { width: 16px; height: 5px; border-radius: 2px; background: #ffffff22; }
.faces i.m { background: var(--ink-2); } .faces i.n { background: var(--net); } .faces i.o { background: var(--ep); }
.tool { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); font-weight: 800; font-size: var(--fs-ui); color: var(--ink-2); position: relative; border: 0; cursor: pointer; }
.tool:hover { color: var(--ink); }
.ongb { display: block; width: 100%; text-align: left; border: 0; color: var(--ink); font: inherit; font-size: var(--fs-ui); cursor: pointer; }
.ongb:hover { background: var(--bg-3); }
.logp { flex: 1; min-height: 0; overflow: auto; padding: var(--space-2) var(--space-5) var(--space-4); }
.judge-why { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--a); }
/* 輸入框至少 280px、按鈕列太長就換行（潛入後多了「去處與登出」「暗礁」，輸入框被擠到只剩幾個字；0fd S2） */
.act { padding: var(--space-4); display: flex; flex-wrap: wrap; gap: var(--space-4); align-items: center; flex: none; }
.act > .input { flex: 1 1 340px; }
.input { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); min-width: 0; }
.input input { flex: 1; min-width: 0; background: transparent; border: 0; color: var(--ink); font: 500 var(--fs-md) var(--font); outline: none; }
.input input::placeholder { color: var(--ink-3); }
.die { width: 24px; height: 24px; flex: none; background: var(--a); clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
.ctx { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.rec-btn .rdot { font-style: normal; color: var(--hp); margin-right: var(--space-2); }
.rec-btn.off { opacity: .6; } .rec-btn.idle .rdot { color: var(--ink-3); }
.svc { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: var(--space-3) var(--space-4); background: var(--bg-2); border-radius: 10px; margin-bottom: var(--space-3); font-weight: 700; border: 0; cursor: pointer; color: var(--ink); font-size: var(--fs-ui); }
.svc:hover { background: var(--bg-3); }
.exit-intro { margin: 0 0 var(--space-3); padding: 0; }
.exit-why { display: block; margin: calc(var(--space-2) * -1) 0 var(--space-3); padding: 0 var(--space-4); color: var(--warn); font-size: var(--fs-fine); font-weight: 700; line-height: 1.5; }
.ong { padding: var(--space-3) var(--space-4); background: var(--bg-2); border-radius: 10px; margin-bottom: var(--space-3); font-size: var(--fs-ui); }
.ong small { display: block; color: var(--ink-3); font-size: var(--fs-fine); margin-top: var(--space-1); }
.k2 { font-size: var(--fs-tiny); font-weight: 900; padding: var(--space-1) var(--space-3); border-radius: 5px; margin-right: var(--space-3); color: #17111F; }
.warn-t { color: var(--warn); }
.mtabs, .logstrip { display: none; }
.tgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4) var(--space-4); padding-top: var(--space-3); }
.tgrid .tool { flex-direction: column; padding: var(--space-4) var(--space-3); justify-content: center; }

/* 擺設時地圖放大：收起小隊、委託與進行中，左欄加寬（日誌與行動列還是在中欄） */
/* 擺設時中欄變窄：行動列換到輸入框下面，輸入框保有整列寬（0bc；現在 .act 本來就會換行，不必再特別指定） */
.main[data-home-build] { grid-template-columns: minmax(380px, 1.25fr) minmax(0, 1fr) 330px; }
@media (max-width: 1380px) { .main { grid-template-columns: 320px minmax(0, 1fr) 300px; } }
@media (--bp-map-narrow) {
  .main { grid-template-columns: 300px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
  .main[data-home-build] { grid-template-columns: minmax(300px, 1.25fr) minmax(0, 1fr); } /* 擺設時照樣兩欄：三欄排不下，右欄會被切掉 */
  .left { grid-row: 1 / span 2; }
  /* 0lm-a：四個區塊排成兩欄、一欄至少 240px，不再擠成四條窄直欄（文字一個字一行）；高度不夠就在右欄裡捲 */
  .right { grid-column: 2; grid-row: 2; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); align-items: start; max-height: 34vh; overflow: auto; }
  .right > section { min-width: 0; }
}
/* 平板與手機：狀態標籤收成一個鈕 */
@media (--bp-map-narrow) {
  .tagfold { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 36px; padding: var(--space-1) var(--space-3); border: 0; border-radius: 10px; background: var(--bg-2); color: var(--ink); font: 800 var(--fs-fine) var(--font); cursor: pointer; }
  .maphd.folded :deep(:is(.ds-tags, .ce-tags)) { display: none; }
}
@media (--bp-phone) {
  .main { display: block; padding: var(--space-3); overflow: auto; }
  .col { display: none; overflow: visible; max-height: none; align-items: stretch; }
  .main[data-mtab="map"] .left, .main[data-mtab="log"] .center, .main[data-mtab="here"] .right, .main[data-mtab="tools"] .mtools { display: flex; }
  /* 手機：工具都在「工具」分頁，但回退與重擲（在工具列尾巴）要留在日誌頁看得到、按得到（0i9） */
  .center .tools { padding: var(--space-3) var(--space-4); position: sticky; top: calc(var(--space-3) * -1); z-index: 2; }
  .center .tools :deep(> .tool), .center .tools :deep(.more-wrap) { display: none; }
  .center .tools :deep(.tail) { margin-left: 0; flex-wrap: wrap; gap: var(--space-3); }
  .logp { overflow: visible; }
  /* 最新在上面時，行動列跟著排到日誌上面 */
  .center:has([data-log-order="newTop"]) .act { order: 1; }
  .center:has([data-log-order="newTop"]) .logp { order: 2; }
  .act > .input { flex-basis: 100%; }
  .ctx { flex: 1 1 100%; }
  .ctx .btn { flex: 1; justify-content: center; }
  .logstrip { position: relative; z-index: 1; display: flex; align-items: baseline; gap: var(--space-3); flex: none; width: 100%; padding: var(--space-3) var(--space-4); border: 0; border-top: 2px solid var(--line); background: var(--bg-term); color: var(--ink-2); text-align: left; cursor: pointer; font: inherit; font-size: var(--fs-fine); min-width: 0; }
  .ls-meta { flex: none; color: var(--ink-3); font-weight: 800; white-space: nowrap; }
  .ls-text { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .screen { --mtabs-h: 64px; --live-foot: calc(var(--mtabs-h) + var(--foot-h, 0px) + var(--qbadge-h, 0px) + 60px); }
  .screen:has(.logstrip) { --strip-h: 40px; }
  .screen[data-stage-bar] .main { padding-bottom: var(--space-4); margin-bottom: calc(var(--stage-bar-h, 44px) + var(--space-4)); }
  .screen[data-stage-bar]:has(.logstrip) .main { margin-bottom: 0; }
  .screen[data-stage-bar] .logstrip { margin-bottom: calc(var(--stage-bar-h, 44px) + var(--space-4)); }
  /* 展開的標籤最多佔三排、其餘在裡面捲，不把方向鍵推到紀錄條底下（v0.1.7） */
  .maphd.many :deep(.ce-tags) { max-height: 72px; overflow-y: auto; }
  .qstrip .h, .qstrip:not(.shown) :deep(.qlist) { display: none; }
  .qs-sum { display: flex; justify-content: space-between; gap: var(--space-3); width: 100%; min-height: 36px; align-items: center; padding: var(--space-2) var(--space-4); border: 0; border-radius: 10px; background: var(--bg-2); color: var(--ink); font: 800 var(--fs-sm) var(--font); cursor: pointer; }
  .qstrip.shown .qs-sum { margin-bottom: var(--space-3); }
  /* 分頁列一定要點得到（0ap U24）：疊在日誌條與別的浮層之上，每一格至少 44px 高 */
  .mtabs { position: relative; z-index: var(--z-sheet); display: grid; grid-template-columns: repeat(4, 1fr); background: var(--bg-term); border-top: 2px solid var(--line); flex: none; }
  .mtab { min-height: 44px; display: grid; place-items: center; padding: var(--space-4) 0 var(--space-5); font-size: var(--fs-ui); font-weight: 800; color: var(--ink-3); position: relative; border: 0; background: none; cursor: pointer; }
  .mtab.on { color: var(--a); }
  .mtab.on::before { content: ""; position: absolute; top: 0; left: 30%; right: 30%; height: 3px; background: var(--a); border-radius: 0 0 3px 3px; }
}
/* 橫放的手機很矮：分頁列矮一點，高度留給內容 */
@media (--bp-phone-low) {
  .screen { --mtabs-h: 46px; position: relative; }
  .mtab { padding: var(--space-2) 0; }
  /* 紀錄條和分頁列同一排：左邊是最新一則，右邊是四個分頁（每一頁都留著左邊，分頁的位置不跳） */
  .mtabs { padding-left: 36%; }
  .logstrip { position: absolute; left: 0; bottom: 0; width: 36%; height: var(--mtabs-h); align-items: center; z-index: calc(var(--z-sheet) + 1); }
  .ls-meta { display: none; }
  .screen:has(.logstrip) { --strip-h: 0px; }
  .screen[data-stage-bar]:has(.logstrip) .main { margin-bottom: calc(var(--stage-bar-h, 44px) + var(--space-4)); }
  .screen[data-stage-bar] .logstrip { margin-bottom: 0; }
  .main { padding-block: var(--space-2); }
  .panel.map { padding-block: var(--space-3); }
  .maphd.many :deep(.ce-tags) { max-height: none; }
  .runhd { margin-top: var(--space-2); }
}
</style>
