<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import LogView from '../components/LogView.vue'
import GridMap, { type CellView, type FogState, type MapToken } from '../components/GridMap.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import Dialog from '../components/Dialog.vue'
import TrackBar from '../components/TrackBar.vue'
import ReasonButton from '../components/ReasonButton.vue'
import HereOptions from '../components/HereOptions.vue'
import NearbyPeople from '../components/people/NearbyPeople.vue'
import Icon from '../components/Icon.vue'
import EndCard from '../components/EndCard.vue'
import RunHeader from '../components/commission/RunHeader.vue'
import MoneyTag from '../components/MoneyTag.vue'
import CurtainPanel from '../components/curtain/CurtainPanel.vue'
import FallPanel from '../components/curtain/FallPanel.vue'
import LiveBar from '../components/live/LiveBar.vue'
import LiveGo from '../components/live/LiveGo.vue'
import LiveCut from '../components/live/LiveCut.vue'
import LiveLayer from '../components/live/LiveLayer.vue'
import OutsideHead from '../components/outside/OutsideHead.vue'
import EvergleamHead from '../components/outside/EvergleamHead.vue'
import SinkStrip from '../components/outside/SinkStrip.vue'
import { useEngine } from '../stores/engine'
import { useGame } from '../stores/game'
import { useUi } from '../stores/ui'
import { latestLogLine } from '../lib/logStrip'
import { MOBILE_TABS, useMobileTabs, type LogHandle } from '../lib/useMobileTabs'
import { showRunHeadOnNet } from '../lib/subnetRun'
import { activityOf, activityPage } from '../lib/landingPage'
import { curtainOptions } from '../lib/curtainView'
import { pressE } from '../lib/here'
import { siteMarkerLayout, withQuest } from '../lib/siteView'
import { traceText } from '../lib/commissionView'
import { LEGEND_ORDER, fixedHeadOf, leaveSettlement, sinkRows, unplugLine, logoutFlow, NODE_INFO, STAGE_NAME, cellOf, fogOf, goalLine, hereOptions, mazeOptions, patrolTokens, ratioWidth, traceStages, watchRunEnd } from '../lib/netrunView'
import { outsideOptions, outsideUses, sinkBarsOf } from '../lib/outsideView'
import { gridTokens, passerLine, personCells } from '../lib/peopleView'
import { endLineOf, evergleamOptions, evergleamUses, withTollGate } from '../lib/evergleamView'
import ArtBackdrop from '../components/ArtBackdrop.vue'
import { bgUrl, netBg } from '../lib/defaultArt'
import { useMedia } from '../lib/useMedia'
import type { Point } from '../data/types'

/**
 * 子網地圖（UI.md 第 5 節、1.1 節規則 4；dev/work/M3-ui-subnet.md）：整頁讀引擎，畫面只編排。
 * 地圖是引擎的 gridView（看過的格子、站的位置），節點、巡邏、追蹤度、層、目標、能做的事與原因是 netrunView；
 * 走路、做節點上的事、往下一層、登出都是引擎的動作（走格子 gridMove、useNode、descend、logout）。這裡沒有任何規則。
 * 站在遭遇節點旁邊時，右欄列出它的開戰與潛行繞過（遭遇節點站不上去）；到了就看得到選單、按 E 才做。
 * 網內的人（人節點 p）是引擎給的人（gridView().people，by 是 netrun）：畫在地圖上、列在右欄「附近的人」，站到他旁邊（含斜角）才能交涉與快駭（引擎的 uses，走人的格子動作路由表）；格子動作清單不再列。
 */
const e = useEngine()
const ui = useUi()
const phone = useMedia('--bp-phone')
const g = useGame()
const router = useRouter()

const view = computed(() => e.net.view())
const grid = computed(() => (view.value ? e.net.grid() : null))
const sheet = computed(() => (view.value ? e.net.sheet() : null))
const party = computed(() => (view.value ? e.net.party() : []))
/** 地點背景（0kl）：子網的種類（region.id）查 lib/defaultArt；不在網內的一趟裡不鋪 */
const artSrc = computed(() => (view.value ? bgUrl(netBg(view.value.region.id)) : null))
/** 委託的內海面：上方放副本抬頭（0ew-7 第二部分）；自己潛進去的不放 */
const runHead = computed(() => showRunHeadOnNet(view.value?.kind, e.commission.view()))

// ---- 這一趟結束了就離開這一頁：委託的那一段回副本頁，其餘回主畫面 ----
// 自己潛進去的一趟（自己去挖、迷宮館）離開時先停在結算：列帶走的東西、敵對值、迷宮館的評價與獎金，按鈕才離開（M3-ui-dive）
const ended = computed(() => e.dive.lastEnd())
const diving = computed(() => e.dive.view().diving)
// 讀檔換了一局：這一趟不是「結束」，不拿新存檔的最後一則報告當結果提示
let atLoad = e.loadSeq
watch(() => e.loadSeq, (n) => { atLoad = n }, { flush: 'post' })
watchRunEnd(view, path => { if (!ended.value) { const to = activityPage(activityOf(e)); void router.replace(to === '/' ? path : to) } }, () => { if (!ended.value && e.loadSeq === atLoad) ui.toast(endLineOf(e.state.reports.slice(-3)) ?? e.state.reports.at(-1)?.outcome.summary ?? '這一趟結束了。') })
/** 離開結算：還在潛入中就回到去處的清單，否則回主畫面 */
function leaveEnd() {
  return leaveSettlement({ clear: () => e.dive.clearEnd(), go: p => router.replace(p), diving: diving.value, openDive: () => ui.openRoot('dive') })
}

// ---- 自己去挖與迷宮館的抬頭 ----
const dig = computed(() => view.value?.dig ?? null)
const maze = computed(() => (view.value ? e.maze.view() : null))
/** 牆外：沉船帶與深海的抬頭（引擎的 wreckView、deepView；不是那一趟就沒有） */
const wreck = computed(() => (view.value ? e.wreck.view() : null))
const deep = computed(() => (view.value ? e.deep.view() : null))
const deepOn = computed(() => (deep.value?.active ? deep.value : null))
/** 永晝園的抬頭（引擎的 evergleamView；不是永晝園的一趟就沒有） */
const evg = computed(() => (view.value ? e.evergleam.view() : null))
const evgOn = computed(() => (evg.value?.active ? evg.value : null))
const mazeLayerSub = computed(() => (maze.value?.layers ?? []).map(l => `${l.name} ${l.used}／${l.standard}`).join('　'))

// ---- 地圖 ----
const patrolAts = computed<Array<[number, number]>>(() => (view.value ? view.value.patrols.filter(p => p.visible).map(p => p.at) : []))
const goalId = computed(() => {
  const g = view.value?.goal
  return g?.at && grid.value && g.at.sheet === grid.value.sheet ? g.at.id : null
})
/** 這一層的任務標記（固定子網：引擎的 questMarkers；位置只照 marker 找，沒寫標在這一層掃描順序第一個 E） */
const quest = computed(() => (view.value && sheet.value ? siteMarkerLayout(e.net.markers(), e.world.mapKey(), grid.value?.people ?? []) : { cells: {}, unplaced: [] }))
/** 網內的人（引擎的 gridView().people）：站的格子畫成人，原本的節點圖示（人節點）不重複畫 */
const pAt = computed(() => Object.fromEntries(personCells(grid.value?.people ?? []).map(c => [`${c.x},${c.y}`, c])))
function cellView(x: number, y: number): CellView {
  let base: CellView = grid.value && sheet.value ? cellOf(x, y, grid.value, sheet.value.markers, goalId.value) : { kind: 'void' }
  if (pAt.value[`${x},${y}`] && base.icon) { const { icon: _icon, ...rest } = base; base = rest }
  return withQuest(base, quest.value.cells[`${x},${y}`], fog(x, y))
}
function fog(x: number, y: number): FogState {
  return grid.value && sheet.value ? fogOf(x, y, grid.value, sheet.value.visible, patrolAts.value) : 'hidden'
}
const tokens = computed<MapToken[]>(() => (view.value && grid.value ? gridTokens(grid.value.people, grid.value.at, patrolTokens(view.value)).map(t => (t.id === 'me' ? { ...t, title: '你的化身' } : t)) : []))

const meAt = computed<Point | null>(() => (grid.value ? { x: grid.value.at[0], y: grid.value.at[1] } : null))

/** 走：一個方向或一個目的地交給引擎（碰到事情它會停）；被擋下把引擎的原因放提示列 */
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  if (confirm.value) return false
  const r = e.net.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
  return r.ok
}
function onCell(p: Point) {
  // 網內的無名路人：點了說一句他在做什麼（引擎的 passersHere），不是沒反應（0io）
  const line = passerLine(pAt.value[`${p.x},${p.y}`]?.members ?? [], e.people.passers())
  if (line) { ui.toast(line); return }
  if (go([p.x, p.y]) && opts.value.length) mobileTab.value = 'here'
}
const onStep = (d: Point) => go(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north')

// ---- 節點上的事 ----
/** 做一件事（引擎列的 id；at 是旁邊的遭遇節點）。被擋下顯示引擎的原因 */
async function doUse(id: string, at?: string) {
  const r = await e.net.use(id, at)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
/** 登出類的（安全點的「從這裡登出」）：先問，引擎給的那一句寫在確認框裡 */
function use(id: string, at?: string) {
  if (id === 'safe_logout' && view.value?.logout.note) { confirm.value = true; return }
  void doUse(id, at)
}
/** 迷宮館的寶箱與機關由 maze 處理（netrun 不列）：引擎的 mazeView.near；做不到顯示引擎的原因 */
async function doMaze(id: string, at: string) {
  const r = await e.maze.use(id, at)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
/** 簾後館的點單、賞箱、條文、近道、獎品室與包場由 curtain 處理（netrun 不列）：引擎的 curtainView；遭遇的開戰與潛行繞過仍是 netrunView 的 */
async function doCurtain(id: string, at?: string) {
  const r = await e.curtain.use(id, at)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
const curtain = computed(() => (view.value ? e.curtain.view() : null))
const fall = computed(() => e.curtain.fall())
// 一打開就已經沒有這一趟、也沒有結算要看（內海戰鬥打輸後回到這一頁）：換到現在該在的那一頁，不停在空的一頁
onMounted(() => { if (!view.value && !ended.value && !fall.value) void router.replace(activityPage(activityOf(e))) })
/** 牆外的格子動作（穿過接縫、走回程、從浮點上浮）：引擎的 gridView.here.uses 裡 wreck.、deep. 開頭的，netrun 沒有列 */
async function doOutside(id: string) {
  const r = id.startsWith('wreck.') ? await e.wreck.use(id) : await e.deep.use(id)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
/** 永晝園格子上的事（留一會兒、結帳、敲出口鈴）：引擎的 gridView.here.uses 裡 evergleam. 開頭的，netrun 沒有列；做不到顯示引擎的原因 */
async function doEvergleam(id: string) {
  const r = await e.evergleam.use(id)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
const outsideOpts = computed(() => (view.value && (wreck.value || deepOn.value) ? outsideOptions(outsideUses(grid.value), doOutside) : []))
const opts = computed(() => {
  if (!view.value) return []
  const m = maze.value
  const c = curtain.value
  if (evgOn.value) return [...withTollGate(hereOptions(view.value, use), evgOn.value), ...evergleamOptions(evergleamUses(grid.value), evgOn.value.stayLine, doEvergleam)]
  if (wreck.value || deepOn.value) return [...hereOptions(view.value, use), ...outsideOpts.value]
  if (c) return [...hereOptions(view.value, use), ...curtainOptions(c, doCurtain)]
  return m ? [...hereOptions(view.value, use).filter(o => o.id !== 'open' && !o.id.startsWith('solve')), ...mazeOptions(m, doMaze)] : hereOptions(view.value, use)
})
function onEnter() {
  if (confirm.value) return
  const msg = pressE(opts.value)
  if (msg) ui.toast(msg, 'warn')
}
const admin = computed(() => view.value?.admin ?? [])
/** 直播的開播入口只在這一趟網內的行程是宿主時放（委託副本的內海階段，直播掛在副本上，入口在副本頁）；按鈕灰不灰、原因是引擎的 livePreview（館的直播只能在進場後、走第一步之前開） */
const netHost = computed(() => (view.value && e.live.preview().host?.kind === 'netrun'))

// ---- 登出 ----
const flow = logoutFlow({ block: () => view.value?.logout.block ?? null, logout: () => e.net.logout(), toast: m => ui.toast(m, 'warn') })
const confirm = flow.confirm
const askLogout = flow.ask
const doLogout = flow.ok

// ---- 抬頭 ----
const layerTabs = computed(() => (view.value ? view.value.layer.names.map((n, i) => ({ id: String(i + 1), label: `${n}（${i + 1}／${view.value!.layer.total}）`, disabled: i + 1 !== view.value!.layer.index })) : []))
const stages = computed(() => (view.value ? traceStages(view.value.trace.marks) : []))
const traceColor = computed(() => (view.value?.trace.stage === 'located' || view.value?.trace.stage === 'alert' ? 'var(--hp)' : view.value?.trace.stage === 'suspect' ? 'var(--warn)' : 'var(--ram)'))
/** 日誌（0ew-7）：和主畫面同一份 g.log，中欄用 LogView；手機的地圖分頁底下固定最新的一行 */
const stripLine = computed(() => latestLogLine(g.log))
const subEl = ref<HTMLElement | null>(null)
const logView = ref<LogHandle | null>(null)
/** 手機的四個分頁（lib/useMobileTabs）：進子網先看地圖；走到遭遇旁邊、點過去停在有事可做的節點上，換到「這裡」 */
const { tab: mobileTab, pick: pickTab, latest: showLatest } = useMobileTabs('map', subEl, logView)
/** 收播後回到頂端，「你」與方向鍵看得到（橫放的窄手機按收播要捲一點） */
watch(() => !!e.live.view().session, (on) => { if (!on && phone.value && subEl.value) subEl.value.scrollTop = 0 })
watch(() => view.value?.near.map(n => n.id).join() ?? '', near => { if (near) mobileTab.value = 'here' })
watch(() => !!view.value, on => { if (on) mobileTab.value = 'map' })
const hereName = computed(() => view.value?.here.marker?.name ?? null)
/** 固定子網的標頭（M6-net-maps）：名字、第幾張／共幾張，在路線上寫路上還剩幾層 */
const fixed = computed(() => fixedHeadOf(view.value?.fixed ?? null))
/** 沉溺區（M6-netrun-sink）：壓力條是每個人自己的沉溺，沒有追蹤度 */
const sink = computed(() => (view.value ? sinkBarsOf(sinkRows(view.value), deepOn.value) : []))
const isSink = computed(() => view.value?.pressure === 'sink')
/** 追蹤度條只在有追蹤度的一趟畫（委託的內海段與沉船帶）：引擎給的 trace.value 是 null 就整條不畫 */
const hasTrace = computed(() => view.value?.pressure === 'trace' && view.value.trace.value !== null)
const unplug = computed(() => (view.value ? unplugLine(view.value.unplug) : null))
/** 拔線擋住的原因：和上面登出的說明同一句時只顯示一次 */
const unplugBlock = computed(() => { const b = view.value?.unplug.block ?? null; return b && b !== view.value?.logout.note && b !== unplug.value ? b : null })
const questList = computed(() => [...Object.values(quest.value.cells).flatMap(g => g.items), ...quest.value.unplaced])
</script>

<template>
  <div class="screen" :class="{ 'art-on': artSrc }">
    <ArtBackdrop :src="artSrc" />
    <LiveLayer />
    <StatusBar back :title="view ? `${curtain ? `簾後館・${curtain.night.name}` : maze ? `迷宮館・${maze.name}` : `子網：${view.region.name}`}` : ended ? '離開結算' : fall ? '落幕' : '子網'" />
    <div v-if="!view && ended" class="empty panel cut pad" data-settle>
      <EndCard :end="ended">
        <div class="go left"><button type="button" class="btn pri" data-leave @click="leaveEnd">{{ diving ? '回到去處' : '回主畫面' }}</button></div>
      </EndCard>
    </div>
    <div v-else-if="!view && fall" class="empty panel cut pad" data-fall-page><FallPanel :fall="fall" /></div>
    <div v-else-if="!view" class="empty panel cut pad" data-empty>
      <p>現在沒有潛進任何子網。</p>
      <button type="button" class="btn pri" @click="router.push('/')">回主畫面</button>
    </div>
    <RunHeader v-if="view && runHead" class="runhd" data-subnet-runhead />
    <div v-if="view" ref="subEl" class="sub" data-subnet :data-mtab="mobileTab">
      <div class="col left">
      <section class="panel cut pad mapp mapfit">
        <LiveBar class="lbar mapmore" :cut="!phone" />
        <div class="mapinfo">
        <div class="mh">
          <Tabs :model-value="String(view.layer.index)" :tabs="layerTabs" @blocked="ui.toast('換層只能從閘門往下一層。', 'warn')" />
          <Hint title="子網地圖">點看得到或看過的格子，化身會照最短的路走過去；沒探索過的格子在迷霧裡。站上節點算一個探索回合。站上節點後，「這裡」會列出能做的事，不會自動執行<span class="by-key">；黃框那一個按 E 就會做</span>。遭遇站不上去，走到它旁邊再選要開戰還是潛行繞過。</Hint>
          <LiveGo v-if="netHost" />
          <LiveCut v-if="phone" />
          <span class="rnd mono" data-round>探索回合 <b>{{ view.round }}</b></span>
        </div>
        <div v-if="fixed" class="digh" data-fixed>
          <b class="tag hot" data-fixed-name>{{ fixed.name }}</b>
          <span class="tag" :class="{ warn: fixed.route }" data-fixed-where>{{ fixed.where }}</span>
          <span v-if="fixed.text" class="note" data-fixed-text>{{ fixed.text }}</span>
        </div>
        <div v-if="dig" class="digh" data-dig>
          <span class="tag" data-dig-facility>{{ e.contentName('net_facility', dig.facility) ?? dig.facility }}</span>
          <span class="tag" data-dig-visits>第 {{ dig.visits }} 次進來</span>
          <span v-for="a in dig.affixes" :key="a.id" class="tag warn" data-dig-affix>{{ a.name }}</span>
          <span v-if="dig.backdoors.length" class="tag ok" data-dig-backdoors>後門：{{ dig.backdoors.join('、') }}</span>
        </div>
        <OutsideHead :wreck="wreck" :deep="deepOn" />
        <EvergleamHead v-if="evgOn" :view="evgOn" />
        <SinkStrip v-if="isSink" :bars="sink" data-sink-panel />
        </div>
        <GridMap v-if="grid" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :max-cell="64" :label="`${grid.name}的子網圖`" fit-view :center="meAt" @cell="onCell" @step="onStep" @enter="onEnter" />
        <div class="legend">
          <span v-for="k in LEGEND_ORDER" :key="k"><Icon :id="NODE_INFO[k]!.icon" :size="14" fit />{{ NODE_INFO[k]!.name }}<Hint :text="NODE_INFO[k]!.hint" /></span>
          <span><b class="lk">單</b>單向鏈路</span><span><b class="lk">斷</b>走過就斷</span><span><b class="lk">★</b>目標</span><span><b class="lk">✓</b>處理過了</span><span><b class="lk tk">巡</b>巡邏</span>
        </div>
      </section>
      </div>
      <div class="col center" data-subnet-log>
        <section class="panel cut logp"><LogView :entries="g.log" ref="logView" /></section>
      </div>
      <aside class="col right side">
        <CurtainPanel v-if="curtain" :view="curtain" />
        <section v-else-if="maze" class="panel cut pad" data-maze-panel>
          <div class="trh"><b>迷宮館・{{ maze.name }}（{{ ['', 'I', 'II', 'III', 'IV', 'V'][maze.grade] }}）</b><span class="tag hot" data-maze-rating>預估 {{ maze.rating }}</span></div>
          <div class="kv"><span>回合</span><b data-maze-rounds>{{ maze.rounds }}／標準 {{ maze.standard }}</b></div>
          <div class="ratio" aria-hidden="true"><i :style="{ width: ratioWidth(maze.ratio) + '%' }" /></div>
          <p class="note" data-maze-layers>{{ mazeLayerSub }}</p>
          <div class="kv"><span>倒下</span><b data-maze-downs>{{ maze.downs }} 人次</b></div>
          <div class="kv"><span>籌碼</span><b data-maze-chips>{{ maze.chips }} 枚（每枚 <MoneyTag kind="cash" :amount="maze.chipValue" />）</b></div>
          <div class="kv"><span>押金</span><b><MoneyTag kind="cash" :amount="maze.deposit" /></b></div>
          <div class="kv"><span>獎金</span><b data-maze-prize><MoneyTag kind="cash" :amount="maze.prize" />（照預估的評價）</b></div>
        </section>
        <section v-else-if="hasTrace" class="panel cut pad" data-trace-panel>
          <div class="trh"><b>追蹤度</b><span class="tv mono" data-trace-value>{{ view.trace.value === null ? '—' : traceText(view.trace.value) }}</span><span v-if="view.trace.stage" class="tag warn" data-trace-stage>{{ STAGE_NAME[view.trace.stage] }}</span>
            <Hint title="追蹤度">一座子網一條追蹤度，往下一層時不會歸零。管理行動與下載會讓它上升，擦痕跡會讓它下降。<template v-for="s in stages" :key="s.at"><br>{{ s.at }} {{ s.text }}</template></Hint></div>
          <template v-if="view.trace.value !== null">
            <TrackBar :value="Math.max(0, view.trace.value)" :max="100" :color="traceColor" :marks="view.trace.marks" :height="12" />
            <div class="marks"><span>0</span><span v-for="s in stages" :key="s.at" :title="s.text">{{ s.at }}<small>{{ s.name }}</small></span></div>
          </template>
          <div v-if="view.trace.located !== null" class="blocking" data-located>已被定位：還剩 {{ view.trace.located }} 個探索回合，歸零就全隊被強制斷線。</div>
        </section>
        <section class="panel cut pad">
          <p class="h">目標<Hint title="這一趟的目標">{{ view.goal.text }}</Hint></p>
          <p class="goal" data-goal>{{ view.goal.text }}</p>
          <div class="goalr"><span class="tag" :class="{ ok: view.goal.done }" data-goal-line>{{ goalLine(view) }}</span><span v-if="view.keys" class="tag">憑證 ×{{ view.keys }}</span></div>
          <div v-if="view.loot.length" class="loot" data-loot><span v-for="(l, i) in view.loot" :key="i" class="tag">{{ l.name }}<template v-if="l.qty > 1"> ×{{ l.qty }}</template></span></div>
          <p v-for="(m, i) in questList" :key="i" class="note" data-quest-row :data-quest="m.quest"><span class="tag" :class="{ warn: m.status === 'urgent' }">{{ m.role === 'start' ? '開頭' : '接著' }}</span> {{ m.title }}</p>
          <p v-if="view.controls.length" class="note">接管了：{{ view.controls.map(c => c.name ?? c.id).join('、') }}</p>
        </section>
        <section class="panel cut pad" data-party>
          <p class="h">你們的化身<Hint>每個隊員各自的感載與餘韻。同步檔位的上限，由同步技能與敏感度決定；沉溺高（迷醉）時再多一檔（在內海戰鬥裡換檔）。</Hint></p>
          <div v-for="m in party" :key="m.id" class="mem" :data-member="m.id">
            <div class="mn"><b>{{ m.name }}</b><span v-if="m.me" class="tag">你</span><span class="tag" title="同步檔位的上限">同步上限：{{ m.syncCap }}</span><span v-if="m.afterglow" class="tag warn">餘韻 {{ m.afterglow }}</span></div>
            <TrackBar label="感載" :value="m.load[0]" :max="m.load[1]" color="var(--load)" striped />
          </div>
        </section>
        <section class="panel cut pad" data-here>
          <p class="h">這裡<template v-if="hereName">：{{ hereName }}</template></p>
          <div v-if="view.near.length" class="near" data-near>旁邊有遭遇：<b v-for="n in view.near" :key="n.id">{{ n.name }}</b></div>
          <HereOptions v-if="opts.length" class="node-acts" :options="opts" />
          <div v-else class="empty-note">站在鏈路上。走到節點上，或走到遭遇節點旁邊，才有事可做。</div>
          <p v-if="view.rested" class="note">這一層的休息點已經用過了。</p>
        </section>
        <NearbyPeople />
        <section v-if="admin.length" class="panel cut pad tool-sec" data-admin>
          <p class="h">管理行動<Hint>只有潛網者（主控）才有，哪一格都能做。每做一次，追蹤度就往上加，檢定失敗時加得更多。</Hint></p>
          <div class="adm"><ReasonButton v-for="a in admin" :key="a.id" sm :reason="a.block" :data-admin="a.id" @go="doUse(a.id)">{{ a.name }}</ReasonButton></div>
        </section>
        <section class="panel cut pad tool-sec">
          <p class="h">登出</p>
          <p v-if="view.logout.note" class="note" data-logout-note>{{ view.logout.note }}</p>
          <p v-if="unplug" class="note" data-unplug-dc>{{ unplug }}</p>
          <p v-if="unplugBlock" class="blocking" data-unplug-block>{{ unplugBlock }}</p>
          <div class="go left"><ReasonButton sm :reason="view.logout.block" data-logout @go="askLogout">登出</ReasonButton></div>
        </section>
      </aside>
    </div>
    <button v-if="view && mobileTab === 'map' && stripLine" type="button" class="logstrip" data-log-strip :aria-label="`最新日誌：${stripLine.text}。點了看日誌`" @click="showLatest"><span class="ls-meta">{{ stripLine.meta }}</span><span class="ls-text">{{ stripLine.text }}</span></button>
    <nav v-if="view" class="mtabs" aria-label="子網的分頁" data-subnet-tabs>
      <button v-for="t in MOBILE_TABS" :key="t.id" type="button" class="mtab" :class="{ on: mobileTab === t.id }" :data-mtab-btn="t.id" @click="pickTab(t.id)">{{ t.n }}</button>
    </nav>
    <Dialog v-if="confirm && view" :entry-id="0" title="要登出嗎？" label="登出確認" alert size="sm" no-backdrop-close data-confirm @close="flow.cancel">
      <p class="confirm-note" data-confirm-note>{{ view.logout.note ?? (diving ? '離開這座子網，回到內海。' : '離開這座子網，回到現實。') }}</p>
      <template #footer>
        <button type="button" class="btn sm" data-cancel @click="flow.cancel">取消</button>
        <button type="button" class="btn sm pri" data-ok @click="doLogout">登出</button>
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.screen { height: calc(100vh - var(--qbadge-h, 0px)); height: calc(100dvh - var(--qbadge-h, 0px)); display: flex; flex-direction: column; }
.empty { margin: var(--space-5); display: grid; gap: var(--space-4); justify-items: start; }
.sub { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(360px, 1fr) minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); }
.col { display: flex; flex-direction: column; gap: var(--space-4); min-height: 0; min-width: 0; overflow: auto; }
.runhd { flex: none; margin-top: var(--space-3); }
.logp { flex: 1; min-height: 0; overflow: auto; padding: var(--space-2) var(--space-5) var(--space-4); }
.mapp { flex: none; }
.mtabs, .logstrip { display: none; }
.mapp { min-width: 0; }
.lbar { margin-bottom: var(--space-3); }
.digh { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-bottom: var(--space-3); }
.ratio { height: 6px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line-2); margin: var(--space-2) 0; }
.ratio i { display: block; height: 100%; background: var(--ap); }
.mh { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); min-width: 0; }
/* 0ku-2：分頁列自己一整排，不跟「?」、探索回合擠在同一排（擠的時候最後一格被「?」蓋住） */
.mh > .tabs { flex: 1 1 100%; }
.rnd { margin-left: auto; flex: none; font-size: var(--fs-sm); color: var(--ink-2); }
.legend { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); font-size: var(--fs-fine); color: var(--ink-2); font-weight: 700; }
.legend span { display: inline-flex; align-items: center; gap: var(--space-2); }
.lk { display: inline-grid; place-items: center; min-width: 16px; height: 16px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line-2); font: 900 var(--fs-micro) var(--mono); color: var(--ink-2); }
.lk.tk { background: var(--hp); color: #fff; border-radius: 50%; }
.side { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; }
.side > * { flex: none; }
.trh { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-2); flex-wrap: wrap; }
.sk { display: grid; gap: var(--space-2); margin-bottom: var(--space-3); }
.tv { font: 900 var(--fs-page) var(--mono); }
.marks { display: flex; justify-content: space-between; font: 700 var(--fs-tiny) var(--mono); color: var(--ink-3); margin-top: var(--space-2); }
.marks small { margin-left: var(--space-2); font-family: var(--font); }
.note { margin: var(--space-2) 0 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.goal { margin: 0 0 var(--space-3); color: var(--ink-2); line-height: 1.6; font-size: var(--fs-sm); }
.goalr, .loot { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
.mem { display: grid; gap: var(--space-2); margin-bottom: var(--space-3); }
.mn { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
.near { margin-bottom: var(--space-3); font-size: var(--fs-sm); color: var(--ink-2); display: flex; gap: var(--space-3); flex-wrap: wrap; }
.near b { color: var(--a); }
.adm { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.go.left { justify-content: flex-start; }
.confirm-note { margin: 0; color: var(--ink-2); line-height: 1.7; }
@media (max-width: 1380px) { .sub { grid-template-columns: minmax(320px, 1fr) minmax(0, 1fr) 300px; } }
@media (--bp-map-narrow) {
  .sub { grid-template-columns: minmax(300px, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
  .left { grid-row: 1 / span 2; }
  .right { grid-column: 2; grid-row: 2; max-height: 40vh; }
}
@media (--bp-phone) {
  .sub { display: block; padding: var(--space-3); overflow: auto; }
  .col { display: none; overflow: visible; max-height: none; }
  .sub[data-mtab="map"] .left, .sub[data-mtab="log"] .center, .sub[data-mtab="here"] .right, .sub[data-mtab="tools"] .right { display: flex; }
  .sub[data-mtab="here"] .tool-sec { display: none; }
  .sub[data-mtab="tools"] .right > :not(.tool-sec) { display: none; }
  .logp { overflow: visible; }
  /* 地圖與方向鍵要在一頁裡看得到：直播列排到地圖下面，分頁列放得下就和探索回合同一排（放不下才自己一排） */
  .mapp { display: flex; flex-direction: column; }
  .lbar { order: 1; margin: var(--space-3) 0 0; }
  .mh { margin-bottom: var(--space-2); }
  .mh > .tabs { flex: 0 1 auto; }
  .empty { margin: var(--space-3); }
  .screen { --mtabs-h: 64px; --foot-h: 40px; --live-foot: calc(var(--mtabs-h) + var(--foot-h) + var(--qbadge-h, 0px) + 60px); }
  .logstrip { position: relative; z-index: 1; display: flex; align-items: baseline; gap: var(--space-3); flex: none; width: 100%; padding: var(--space-3) var(--space-4); border: 0; border-top: 2px solid var(--line); background: var(--bg-term); color: var(--ink-2); text-align: left; cursor: pointer; font: inherit; font-size: var(--fs-fine); min-width: 0; }
  .ls-meta { flex: none; color: var(--ink-3); font-weight: 800; white-space: nowrap; }
  .ls-text { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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
  .screen { --foot-h: 0px; }
  .sub { padding-block: var(--space-2); }
  .mapp { display: grid; padding-block: var(--space-3); }
  .mh > :deep([data-cut]) { order: -1; }
  .runhd { margin-top: var(--space-2); }
}
</style>
