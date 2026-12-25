<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import LogView from '../components/LogView.vue'
import LiveBar from '../components/live/LiveBar.vue'
import LiveLayer from '../components/live/LiveLayer.vue'
import OpBoard from '../components/opinion/OpBoard.vue'
import OpSide from '../components/opinion/OpSide.vue'
import OpHand from '../components/opinion/OpHand.vue'
import OpLog from '../components/opinion/OpLog.vue'
import OpBribe from '../components/opinion/OpBribe.vue'
import OpVisit from '../components/opinion/OpVisit.vue'
import OpLost from '../components/opinion/OpLost.vue'
import OpEnd from '../components/opinion/OpEnd.vue'
import SelfStart from '../components/opinion/SelfStart.vue'
import { useEngine } from '../stores/engine'
import type { ActOutcome } from '../stores/engine'
import { useGame } from '../stores/game'
import { useUi } from '../stores/ui'
import { combatKey, isTyping } from '../lib/keys'
import { vRevealAsk, isStacked, showEl } from '../lib/revealDetail'
import { CELL_NAME, activeOf, returnTo } from '../lib/opinionView'
import type { Cell, MoveView } from '@engine/src/features/opinion'
import { isTouch } from '../lib/breakpoints'
/** 選格子時講按鍵的那半句：用手指點的畫面不寫 */
const KEYS = isTouch() ? '' : 'Tab 換格子，Enter 確定，Esc 取消。'

/**
 * 輿論戰（全頁，UI 6.1、OPINION 第 10 節）：接 features/opinion（stores/engine.ts 的 opinion）。畫面只決定「現在在選什麼」：
 * 防守、能不能佔、牌面的數字、對手做什麼、結果、機率都是引擎給的（opinionView、movesView）；這裡不擲骰、不算分數與防守。
 * 沒有進行中的戰役時：剛結束的是結算卡（打完回發起的那一頁），否則是自己發起的準備（也是頻道的「直接開戰」、素材的「帶進輿論戰」的落點）。
 * 鍵盤：1～5 出第幾張手牌，空白鍵結束回合，Tab 換格子、Enter 確定、Esc 取消。
 */
const e = useEngine()
const ui = useUi()
const g = useGame()
/** 紀錄區的分頁（0ew-7）：預設停在輿論戰自己的「紀錄」；「日誌」是主畫面同一份日誌（副本三個面的事都在裡面） */
const logTab = ref<'record' | 'journal'>('record')
const logTabs = [{ id: 'record', label: '紀錄' }, { id: 'journal', label: '日誌' }]
const route = useRoute()
const router = useRouter()
const q = (k: string): string => (typeof route.query[k] === 'string' ? (route.query[k] as string) : '')
const from = computed(() => q('from'))

const view = computed(() => e.opinion.view())
const v = computed(() => activeOf(view.value))
const end = computed(() => e.opinion.ended())
const pending = computed(() => e.opinion.pending())
const logLines = computed(() => e.opinion.log())
const cv = computed(() => e.commission.view())
const working = ref(false)
const hint = ref('')
/** 現在在選什麼：出一張要選格子的牌、用一招（要選連動與格子）、準備佔領 */
type Mode = { kind: 'card'; index: number; cells: Cell[] } | { kind: 'move'; move: MoveView; link: string | null } | { kind: 'capture' } | null
const mode = ref<Mode>(null)
const focus = ref(0)
const actor = ref<string | null>(null)
const reserve = ref<string[]>([])
const confirmConcede = ref(false)
const visitSeen = ref('')

/** 這一刻能不能動：輪到你、沒有等著回應的事、沒有在送出、不在判定中（判定中的原因是引擎的 judgeWhy） */
const live = computed(() => !!v.value && v.value.end_turn === null && !working.value && !e.judgeWhy)
watch(() => v.value?.round, () => { mode.value = null; reserve.value = []; focus.value = 0 })

async function act(f: () => Promise<ActOutcome>): Promise<boolean> {
  if (working.value) return false
  if (e.judgeWhy) { ui.toast(e.judgeWhy, 'warn'); return false } // 判定中（M7-live-text-ui-2）：原因是引擎的那一句
  working.value = true
  let r: ActOutcome
  try { r = await f() } finally { working.value = false }
  if (r.status === 'refused') { ui.toast(r.reason ?? '現在做不了。', 'warn'); return false }
  for (const n of r.notices ?? []) ui.toast(n)
  return r.status === 'applied'
}

// ---- 棋盤和右欄上下排的時候（手機、直立的平板）：下一步要看棋盤就捲過去；左右排時不動 ----
const boardBox = ref<HTMLElement | null>(null)
/** 選連動的那一條（在棋盤上面）：開著時先看它 */
const linkBox = ref<HTMLElement | null>(null)
function showBoard(): void {
  void nextTick(() => {
    const b = boardBox.value, side = b?.parentElement?.querySelector('[data-side]')
    if (b && side && isStacked(b.getBoundingClientRect(), side.getBoundingClientRect())) showEl(linkBox.value ?? b)
  })
}

// ---- 出牌 ----
async function play(i: number): Promise<void> {
  const x = v.value
  if (!x || !live.value) return
  const h = x.hand[i]
  if (!h) return
  if (h.reason) { hint.value = `${h.name}：${h.reason}`; ui.toast(h.reason, 'warn'); return }
  if (h.pick && h.pick.length > 0) {
    mode.value = { kind: 'card', index: i, cells: h.pick }
    focus.value = 0
    hint.value = `「${h.name}」：選你的一格（綠框）。${KEYS}`
    showBoard()
    return
  }
  mode.value = null
  hint.value = ''
  await act(() => e.opinion.play(i, actor.value ? { actor: actor.value } : {}))
}

// ---- 用招 ----
async function useMove(m: MoveView): Promise<void> {
  if (!live.value) return
  if (m.reason) { ui.toast(m.reason, 'warn'); return }
  if (m.pick || m.links) {
    mode.value = { kind: 'move', move: m, link: null }
    focus.value = 0
    hint.value = m.links ? `「${m.name}」：先選一個前面階段拿到的連動。` : `「${m.name}」：選一格（綠框）。${KEYS}`
    showBoard()
    return
  }
  hint.value = ''
  await act(() => e.opinion.move({ id: m.id }))
}
async function pickLink(id: string): Promise<void> {
  const md = mode.value
  if (!md || md.kind !== 'move') return
  if (md.move.pick) { md.link = id; hint.value = `「${md.move.name}」：再選一格（綠框）。`; showBoard(); return }
  mode.value = null
  hint.value = ''
  await act(() => e.opinion.move({ id: md.move.id, link: id }))
}

// ---- 棋盤 ----
const pickCells = computed<Cell[] | null>(() => {
  const m = mode.value
  if (!m) return null
  if (m.kind === 'card') return m.cells
  if (m.kind === 'move') return m.move.links && m.link === null ? [] : m.move.pick ?? []
  return null
})
const targets = computed<Cell[]>(() => (pickCells.value ?? v.value?.cells.filter((c) => c.can).map((c) => c.id) ?? []))
const focused = computed<Cell | null>(() => (targets.value.length ? targets.value[((focus.value % targets.value.length) + targets.value.length) % targets.value.length]! : null))
async function onCell(id: Cell): Promise<void> {
  const x = v.value
  if (!x || !live.value) return
  const md = mode.value
  if (md?.kind === 'card') {
    if (!md.cells.includes(id)) { ui.toast(`「${CELL_NAME[id]}」現在不能選。`, 'warn'); return }
    mode.value = null
    hint.value = ''
    await act(() => e.opinion.play(md.index, { cell: id, ...(actor.value ? { actor: actor.value } : {}) }))
    return
  }
  if (md?.kind === 'move') {
    if (md.move.links && md.link === null) { ui.toast('先選一個連動。', 'warn'); return }
    if (!(md.move.pick ?? []).includes(id)) { ui.toast(`「${CELL_NAME[id]}」現在不能選。`, 'warn'); return }
    mode.value = null
    hint.value = ''
    await act(() => e.opinion.move({ id: md.move.id, cell: id, ...(md.link ? { link: md.link } : {}) }))
    return
  }
  const c = x.cells.find((y) => y.id === id)!
  if (!c.can) { ui.toast(c.reason ?? '現在佔不了這一格。', 'warn'); return }
  mode.value = null
  focus.value = 0
  hint.value = ''
  await act(() => e.opinion.capture(id))
}
function toggleCapture(): void {
  mode.value = mode.value?.kind === 'capture' ? null : { kind: 'capture' }
  focus.value = 0
  hint.value = mode.value ? `選一個相鄰、聲量夠的格子（綠框）。${KEYS}` : ''
  if (mode.value) showBoard()
}

// ---- 結束回合、認輸、結算 ----
async function endTurn(): Promise<void> {
  if (!live.value) return
  hint.value = ''
  mode.value = null
  const keys = [...reserve.value]
  // AI 開著時先問對手這一回合想怎麼做（判讀 pr_move；沒成、關著都是沒有計畫，對手照性格表）；每一步仍由引擎驗
  const ok = await act(async () => {
    if (e.ai.intentOn('pr_move')) hint.value = '對手正在盤算……'
    const plan = await e.opinion.foePlan()
    hint.value = ''
    return e.opinion.endTurn(keys, plan)
  })
  if (ok) { reserve.value = []; showBoard() }
}
function toggleReserve(key: string): void {
  const i = reserve.value.indexOf(key)
  if (i >= 0) reserve.value.splice(i, 1)
  else reserve.value.push(key)
}
async function concede(): Promise<void> {
  if (!confirmConcede.value) { confirmConcede.value = true; return }
  confirmConcede.value = false
  await act(() => e.opinion.concede())
}
const settle = (): Promise<boolean> => act(() => e.opinion.settle())
const answerBribe = (accept: boolean): Promise<boolean> => act(() => e.opinion.answerBribe(accept))
const resolveVisit = (): Promise<boolean> => act(() => e.opinion.resolveVisit())

/** 找上門的結果卡：結算之後出現一次，按「知道了」收起來 */
const visitKey = computed(() => (v.value?.visit ? `${v.value.round}:${v.value.visit.roll}:${v.value.visit.total}` : ''))
const showVisitResult = computed(() => !!v.value?.visit && v.value.pending !== 'visit' && visitSeen.value !== visitKey.value)

// ---- 離開 ----
function leave(): void {
  e.opinion.dismissEnded()
  void router.push(returnTo(from.value, !!cv.value))
}
/** 回到這個階段開始：戰役收掉了，要選面，回副本那一頁，不停在這裡的「自己發起」（長局第二輪 L12 ⑫） */
async function backToStage(): Promise<void> { if (await act(() => e.opinion.back())) leave() }
const backName = computed(() => (returnTo(from.value, !!cv.value) === '/commission' ? '委託' : returnTo(from.value, !!cv.value) === '/' ? '主畫面' : '上一頁'))
/** 剛開打（自己發起）：留在這一頁；沒有 from 的話記下這一頁是從哪裡來的 */
function started(): void { hint.value = '' }

// ---- 鍵盤 ----
function onKey(ev: KeyboardEvent): void {
  if (ev.defaultPrevented || !v.value) return
  const el = ev.target as HTMLElement | null
  if (ev.key === ' ' && el?.closest?.('select')) return
  if (ev.key === 'Enter' && !mode.value && el?.closest?.('button, [role="button"], a, select')) return
  const a = combatKey(ev, { typing: isTyping(ev.target), dialogOpen: ui.stack.length > 0, targeting: !!mode.value })
  if (!a || (a.type === 'cycle' && !mode.value)) return
  ev.preventDefault()
  if (!live.value) return
  if (a.type === 'ring') { if (a.i < 5) void play(a.i) }
  else if (a.type === 'end') void endTurn()
  else if (a.type === 'cycle') focus.value += a.dir
  else if (a.type === 'confirm') { if (focused.value) void onCell(focused.value) }
  else if (a.type === 'cancel') { mode.value = null; hint.value = '' }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))

const rounds = computed(() => Array.from({ length: v.value?.rounds ?? 0 }, (_, i) => i + 1))
const locked = computed(() => v.value?.pending === 'bribe' || v.value?.pending === 'visit' || v.value?.pending === 'lost')
const stageText = computed(() => (cv.value && v.value?.face ? `階段 ${v.value.face.stage}／${cv.value.stages}・${cv.value.track[v.value.face.stage - 1]?.name ?? ''}` : ''))
const linkNames = computed(() => (cv.value?.links ?? []).map((l) => ({ id: l.id, name: l.name })))
/** 招要選的連動（MoveView.links 是連動的 id）：副本拿到的連動有名字就顯示名字 */
const linkLabel = (id: string): string => linkNames.value.find((l) => l.id === id)?.name ?? id
const noBoard = computed(() => !!v.value?.result?.outsourced)
</script>

<template>
  <div class="op-screen" data-op-screen>
    <StatusBar back title="輿論戰：編輯台" />
    <LiveBar />
    <LiveLayer />
    <div class="op-wrap">
      <!-- 進行中 -->
      <template v-if="v">
        <section class="panel cut top" data-top>
          <span class="ttl" data-topic>{{ v.topic.name }}</span>
          <span class="tag">{{ v.topic.kind_name }}</span>
          <div class="slots" aria-label="時段" data-rounds><i v-for="n in rounds" :key="n" :class="{ on: n === v.round && v.turn === 'you', done: n < v.round || v.turn === 'ended' }" :title="v.slots[n - 1] ?? `第 ${n} 回合`" :data-round="n">{{ n }}</i></div>
          <span class="t-fine" data-slot>{{ v.slot }}</span>
          <span class="grow" />
          <span v-if="v.mode === 'face'" class="tag hot" data-face-tag>副本{{ v.face?.decisive ? '・決定性的一步' : '' }}</span>
          <Hint title="輿論戰">一場有幾個時段（回合）。每回合抽牌，用編輯點出牌或用技能來累積聲量與風向，然後佔領一格：只能佔和自己的格子相鄰的格子，聲量要夠那一格的防守。結算時，把你佔的格子的分數加起來，與對手的比較。<span class="by-key">鍵盤：1～5 出手牌，Tab 換格子、Enter 確定，空白鍵結束回合。</span></Hint>
        </section>
        <section v-if="v.face && cv" class="panel cut pad stage" data-stage>
          <b data-stage-name>{{ stageText }}</b>
          <span v-for="l in linkNames" :key="l.id" class="tag mint" data-stage-link>{{ l.name }}</span>
          <span v-if="!linkNames.length" class="t-fine">還沒有拿到連動。</span>
        </section>
        <section v-if="v.city" class="panel cut pad evt" data-event><span class="k">城市事件・{{ v.slot }}</span><b data-event-name>{{ v.city.name }}</b><span class="t-fine" data-event-text>{{ v.city.text }}</span><Hint>每回合開始時翻一張，只影響這一回合。</Hint></section>

        <OpBribe v-if="v.pending === 'bribe'" :v="v" :busy="working" @answer="answerBribe" />
        <OpVisit v-if="v.pending === 'visit' || showVisitResult" :v="v" :busy="working" @resolve="resolveVisit" @dismiss="visitSeen = visitKey" />
        <OpLost v-if="v.pending === 'lost'" :v="v" :busy="working" @retry="act(() => e.opinion.retry())" @back="backToStage" @accept="act(() => e.opinion.accept())" />

        <div v-if="mode?.kind === 'move' && mode.move.links && mode.link === null" ref="linkBox" class="panel cut pad linkbar" data-link-pick>
          <b>{{ mode.move.name }}：選一個連動</b>
          <button v-for="(l, i) in mode.move.links" :key="l" type="button" class="btn sm" :data-link="l" @click="pickLink(l)">{{ mode.move.link_names?.[i] ?? linkLabel(l) }}</button>
          <button type="button" class="btn sm ghost" @click="mode = null; hint = ''">取消</button>
        </div>

        <div v-if="!noBoard" class="main" :class="{ locked }" data-main>
          <section ref="boardBox" class="panel cut pad"><OpBoard :v="v" :live="live" :focus="focus" :pick="pickCells" @cell="onCell" /></section>
          <OpSide
            :v="v" :live="live" :reserve="reserve" :capturing="mode?.kind === 'capture'" :mode="mode?.kind === 'move' ? `move:${mode.move.id}` : mode?.kind ?? null" :pending="pending" :actor="actor"
            @move="useMove" @capture="toggleCapture" @end="endTurn" @concede="concede" @settle="settle" @toggle-reserve="toggleReserve" @actor="(id) => (actor = actor === id ? null : id)"
          />
        </div>
        <p v-if="confirmConcede" class="warn-box concede" v-reveal-ask data-confirm-concede>認輸會直接結算這一場（算敗，後果照敗）。再按一次「認輸」確定。<button type="button" class="btn sm ghost" @click="confirmConcede = false">不要</button></p>
        <p class="hint" aria-live="polite" data-hint>{{ hint || (live ? '出牌或用技能累積聲量與風向，然後佔領一格。' : '') }}</p>

        <section v-if="!noBoard" class="panel cut pad handp" :class="{ locked }">
          <p class="h">手牌（{{ v.hand.length }}）・牌庫 {{ v.deck }}・棄牌 {{ v.discard }}<span v-if="v.seats.length > 1" class="t-fine">　出牌的人：{{ actor ? e.fixer.actorName(actor) : '照順序找付得起的' }}</span></p>
          <OpHand :v="v" :live="live" :selected="mode?.kind === 'card' ? mode.index : null" @play="play" />
        </section>
      </template>

      <!-- 剛結束 -->
      <OpEnd v-else-if="end" :end="end" :back="backName" @leave="leave" />

      <!-- 沒有戰役：自己發起 -->
      <SelfStart v-else :bring="q('bring') || q('scoop') || undefined" :scoop="!!q('scoop')" @started="started" />

      <section v-if="v || end" class="panel cut pad logp" :data-log-tab="logTab">
        <Tabs v-model="logTab" :tabs="logTabs" class="logtabs" data-log-tabs />
        <OpLog v-if="logTab === 'record'" :lines="logLines" />
        <div v-else class="jlog" data-journal><LogView :entries="g.log" /></div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.op-screen { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; }
.op-wrap { flex: 1; display: grid; gap: var(--space-4); padding: var(--space-4); align-content: start; min-width: 0; max-width: 1320px; width: 100%; margin: 0 auto; box-sizing: border-box; }
.top { display: flex; align-items: center; gap: var(--space-3) var(--space-4); flex-wrap: wrap; padding: var(--space-3) var(--space-4); }
.ttl { font-size: var(--fs-section); font-weight: var(--fw-title); }
.grow { flex: 1; }
.slots { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.slots i { font-style: normal; font-size: var(--fs-fine); font-weight: 800; padding: var(--space-1) var(--space-3); background: var(--bg-2); color: var(--ink-3); }
.slots i.on { background: var(--a); color: var(--on-a); }
.slots i.done { color: var(--ink-2); text-decoration: line-through; }
.stage, .evt { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.evt { box-shadow: inset 3px 0 0 var(--ap), inset 0 0 0 2px var(--line); }
.linkbar { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.main { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.locked { pointer-events: none; opacity: .55; }
.warn-box { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.hint { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); min-height: 1.5em; }
.logp { max-height: 360px; overflow: auto; }
.logtabs { margin-bottom: var(--space-3); }
.jlog { min-width: 0; }
@media (max-width: 1000px) { .main { grid-template-columns: minmax(0, 1fr); } }
/* 手機：手牌緊接在棋盤下面，右欄（分數、技能、結束回合）排在手牌之後 */
@media (--bp-phone) {
  .main { display: contents; }
  .main.locked > * { pointer-events: none; opacity: .55; }
  .main > :first-child, .hint, .handp { order: 1; }
  .hint { order: 2; }
  .main > :deep([data-side]), .concede { order: 3; }
  .logp { order: 4; }
  .op-wrap { padding: var(--space-3) var(--space-5); gap: var(--space-3); }
}
</style>
