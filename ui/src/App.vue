<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DialogHost from './components/DialogHost.vue'
import JudgeNote from './components/JudgeNote.vue'
import AiWaitBar from './components/AiWaitBar.vue'
import SaveWarnBar from './components/SaveWarnBar.vue'
import PressTip from './components/PressTip.vue'
import { useGame } from './stores/game'
import { useEngine } from './stores/engine'
import { useSettings } from './stores/settings'
import { useUi } from './stores/ui'
import { useSaves } from './stores/saves'
import { useWorkshop } from './stores/workshop'
import { useEditor } from './stores/editor'
import { useAudio } from './stores/audio'
import { useFx } from './stores/fx'
import { COMBAT_ROUTES, escapeStep, keyAction, isTyping } from './lib/keys'
import { quickGate } from './lib/quickGate'
import { askingHere } from './lib/here'
import { freshEffects } from './lib/engineView'
import { pendingTarget } from './lib/pendingView'
import { popupsWait } from './lib/popupGate'
import { installUiSound, announceUi, type UiSound } from './lib/uiSound'
import { installJudgeLock } from './lib/judgeLock'
import { inRunMode, lastCommissionAction, routeOnRunEnd, routeOnRunStart } from './lib/runMode'
import { watchRun } from './lib/watchRun'
import { latestSettle } from './lib/commissionFlow'
import { OUT_OF_GAME, activityOf, activityPage, landingPage } from './lib/landingPage'
import { anyOpen, type BackGuard, type BackView } from './lib/backGuard'
import { GUIDE_PAGES, useGuides } from './lib/useGuides'

/** 外殼：全頁由路由切換，對話框層蓋在上面。子網與內海戰鬥的全頁換成內海皮。 */
const route = useRoute()
const g = useGame()
const eng = useEngine()
const saves = useSaves() // 建立一次：之後每走一步自動寫「最近一局」，離開頁面前也寫（0f7）
// 啟動時清掉不屬於任何存檔的圖（0ek-U，F6，照 ElondiaRPG）；清不掉也不影響遊戲
onMounted(() => { void saves.pruneImages().catch(() => 0) })
const audio = useAudio() // 聲音的播放層（建立一次；M7-audio-player）
useFx() // 特效層（建立一次；新提交的報告才播；fx-2）
const settings = useSettings()
const ui = useUi()
// 換全頁時關掉所有對話框：對話框只屬於打開它的那一頁
watch(() => route.path, () => ui.closeAll(true)) // 指南留著，只能按它的按鈕關
settings.apply()
// 讀檔（快速讀檔也是）：上一局留下的事件結果框不帶到這一局（0lc-D）
watch(() => eng.loadSeq, () => { ui.eventResult = null })

// ---- 每週帳單（M2-ui-life）：引擎出了 bill.settle（跨過週一）就把帳單打開，bill.notice（週日晚上的提醒）顯示成通知 ----
// 看的是「這一步提交新產生的報告」（store 的 feed），不是紀錄的最後幾份：報告 id 每一局從 r1 起算，讀檔也不該把舊的再觸發一次。
// 戰鬥中、等著選戰敗、成人場景裡先記著，那件事結束再開（lib/popupGate）；中間那一步被收回了（重來這場戰鬥）就不開。
const waiting = computed(() => popupsWait(eng, route.path))
const billsDue = ref<string | null>(null)
watch(() => eng.feed.seq, () => {
  const fx = freshEffects(eng.feed.reports)
  if (fx.openBills) billsDue.value = eng.feed.reports.find((r) => r.action === 'bill.settle')?.id ?? null
  for (const t of fx.toasts) ui.toast(t, 'warn')
})
watch(() => eng.loadSeq + eng.newGameSeq, () => { billsDue.value = null })
watch([billsDue, waiting], ([due, wait]) => {
  if (due === null || wait) return
  billsDue.value = null
  if (eng.state.reports.some((r) => r.id === due && !r.retracted)) ui.open('bills', { settled: true })
})

// ---- 待處理（M7-engine-followups-ui；UI 3.3 節）：擋路的那幾件（引擎的 blocking）一出現就直接開對應的畫面；按過「稍後」的不再跳出，從清單裡消失之後忘掉 ----
// 引擎自己會開的（事件視窗、戰敗回戰鬥頁）不重複開：pendingTarget 對它們給 null 或同一頁。
const pendingRouter = useRouter()
const pendingOpened = new Set<string>()
watch([() => (eng.hasCharacter ? eng.pending.list() : []), waiting] as const, ([list, wait]) => {
  const ids = new Set(list.map(p => p.id))
  ui.pendingLater = ui.pendingLater.filter(id => ids.has(id))
  for (const id of [...pendingOpened]) if (!ids.has(id)) pendingOpened.delete(id)
  for (const p of list) {
    if (!p.blocking || pendingOpened.has(p.id) || ui.pendingLater.includes(p.id)) continue
    const t = pendingTarget(p, job => eng.fixer.job(job)?.fixer ?? null)
    if (t?.dialog && wait) continue // 視窗等戰鬥、戰敗、場景結束再開（換到戰鬥頁的照舊馬上換）
    pendingOpened.add(p.id)
    if (!t) continue
    // 戰敗的待處理在 /combat：人已經在戰鬥頁（現實 /combat 或內海 /netcombat，換戰場時 replace 過去）就不再推，
    // 不然把整個網址（/netcombat?from=…）當 from 又套一層，內海重來打贏後離開時回到沒有戰鬥的空白頁（0hi）
    const onBattlePage = route.path === '/combat' || route.path === '/netcombat'
    if (t.route) { if (route.path !== t.route && !(t.route === '/combat' && onBattlePage)) void pendingRouter.push({ path: t.route, query: { from: route.fullPath } }) }
    else if (t.dialog) ui.open(t.dialog, t.props ?? {})
  }
}, { immediate: true })

// ---- 引擎開了戰鬥（事件選項的 fight、戰敗劫囚、副本走到敵人那一格……）或有等著選的戰敗：全域換到戰鬥畫面（M2-ui-world 的 S1） ----
const BATTLE_ELSEWHERE = new Set(['/combat', '/netcombat', '/opinion', '/scene', '/title', '/newgame', '/editor', '/workshop'])
const battleRouter = useRouter()
// 也看網址：從標題「繼續」讀到打到一半的局（0fv），讀檔時人還在標題、之後才換到主畫面，戰鬥的開關沒變，單看開關不會換頁
watch(() => [eng.inBattle || !!eng.pendingDefeat, route.path] as const, ([on, path]) => {
  if (on && !BATTLE_ELSEWHERE.has(path)) void battleRouter.push({ path: '/combat', query: { from: route.fullPath } })
}, { immediate: true })
// 現實戰鬥與內海戰鬥是兩個網址、同一組元件：看引擎開的戰場在哪一層（battle.mode 對到的戰場 layer），不看網址參數；打到一半（讀檔、事件接戰鬥）也照這個換
const BATTLE_PAGES = { net: '/netcombat', meat: '/combat' } as const
watch(() => [eng.battleLayer(), route.path] as const, ([layer, path]) => {
  const want = layer === 'net' ? BATTLE_PAGES.net : layer ? BATTLE_PAGES.meat : null
  if (want && (path === '/combat' || path === '/netcombat') && path !== want) void battleRouter.replace({ path: want, query: route.query })
}, { immediate: true })

// ---- 引擎開了一趟網內的行程（委託副本的內海面、自己潛進去的）：畫面換到子網（M3-ui-commission-net）。照進行中的活動換，不照按鈕 ----
// 戰鬥、場景、標題與編輯器那幾頁自己管（打完戰鬥會回來）；讀檔讀到一半在網內的也一樣落到子網頁。
const NET_ELSEWHERE = new Set([...BATTLE_ELSEWHERE, '/subnet'])
const netRouter = useRouter()
watch(() => eng.net.view()?.id ?? null, (id) => {
  if (id && !NET_ELSEWHERE.has(route.path)) void netRouter.push('/subnet')
}, { immediate: true })

// ---- 牆外（M6-ui-outside）：過礁中、深海海域走完等著三選一、在群落或渡口裡：畫面換到牆外的頁面。照進行中的活動換，不照按鈕；網內的一趟（沉船帶、深海的海域）是子網頁 ----
const OUTSIDE_ELSEWHERE = new Set([...BATTLE_ELSEWHERE, '/outside'])
const outsideRouter = useRouter()
watch(() => eng.outside.where(), (w) => {
  if (w && !OUTSIDE_ELSEWHERE.has(route.path)) void outsideRouter.push('/outside')
}, { immediate: true })

// ---- 引擎開了一趟要地或任務區域（站在街上入口「進入…」之後）：畫面換到地點畫面（M6-ui-sites）。照進行中的活動換，不照按鈕；離開、被丟出來時地點畫面自己回主畫面 ----
const SITE_ELSEWHERE = new Set([...BATTLE_ELSEWHERE, '/site'])
const siteRouter = useRouter()
watch(() => eng.sites.site()?.site.id ?? eng.sites.area()?.area.id ?? null, (id) => {
  if (id && !SITE_ELSEWHERE.has(route.path)) void siteRouter.push('/site')
}, { immediate: true })

// ---- 引擎開了一場輿論戰（自己發起、委託副本的輿論面、事件）：畫面換到輿論戰（M5-ui-opinion）。照進行中的活動換，不照按鈕；讀檔讀到一半在打的也一樣 ----
const opinionRouter = useRouter()
watch(() => eng.opinion.view().active, (on) => {
  if (on && !BATTLE_ELSEWHERE.has(route.path)) void opinionRouter.push({ path: '/opinion', query: { from: route.fullPath } })
}, { immediate: true })

// ---- 委託副本的開始與結束（0ew-5）：現實面的副本在主畫面玩（副本模式）；從召集頁出發就換到 /；做完或失敗換到結算分頁，撤退留在主畫面 ----
// 換頁的判斷在 lib/runMode（routeOnRunStart、routeOnRunEnd）；這裡只監看委託 id 的變化；讀檔、回退「出發」讓副本不見了，不是結算（lib/watchRun）。
const runRouter = useRouter()
watchRun(() => ({ id: eng.commission.view()?.id ?? null, load: eng.loadSeq, settle: latestSettle(eng.state.reports)?.id ?? null }), {
  // 在委託頁讀進「副本進行中」的存檔也走這裡：人可能在網內、牆外或輿論戰，照進行中的活動換頁（r53 A9）
  start: (id) => { if (routeOnRunStart(null, id, route.fullPath)) void runRouter.push(activityPage(activityOf(eng))) },
  settled: (was) => { const to = routeOnRunEnd(was, null, lastCommissionAction(eng.state.reports), eng.fixer.settledJob(was)?.id ?? null); if (to) void runRouter.push(to) },
})

// ---- 簾後館落幕之後（M4-ui-curtain）：引擎有等著處理的一筆（補演的確認、三條路）就把簾後館的對話框打開；戰鬥、場景、標題那幾頁自己管（回到主畫面時再開） ----
watch(() => [eng.curtain.fall()?.step ?? null, route.path] as const, ([step, path]) => {
  if (step && !BATTLE_ELSEWHERE.has(path) && !eng.inBattle && !eng.scene.active() && ui.top?.name !== 'curtain') ui.openRoot('curtain')
}, { immediate: true, flush: 'post' })

// ---- 回到標題（M7-live-text）：背景還在寫的正文都停掉（引擎的 stopAllText；寫好的不動，開新局與讀檔時引擎自己會停） ----
watch(() => route.path, (path) => { if (path === '/title') { eng.stopAllText(); ui.homeOpen = false } })

// ---- 成人場景進行中：畫面換到場景，別的全頁的入口被擋（引擎也不收別的報告；這裡只是不讓人停在別的畫面上） ----
const sceneRouter = useRouter()
watch(() => eng.scene.active(), (on) => {
  if (on && route.path !== '/scene') void sceneRouter.push({ path: '/scene', query: { from: route.fullPath } })
}, { immediate: true })
sceneRouter.beforeEach((to, from) => {
  if (!eng.scene.active() || to.path === '/scene' || to.path === '/title' || to.path === '/newgame') return true
  // 從標題「繼續」讀到場景進行中的局：場景結束後不能「回」標題（r44 E2：按繼續被帶回標題），回主畫面（0ll-a）
  const back = from.path === '/scene' ? (from.query.from as string | undefined) ?? '/' : from.path === '/title' || from.path === '/newgame' ? '/' : from.fullPath
  return { path: '/scene', query: { from: back } }
})

// ---- 從標題讀檔（或「繼續」）回到遊戲：人在網內、牆外或地點裡就直接落在那一頁，不是主畫面（0il ①；規則在 lib/landingPage） ----
sceneRouter.beforeEach((to, from) => {
  const p = landingPage(to.path, from.path, activityOf(eng))
  return p ? { path: p } : true
})

// ---- 全域快捷鍵（UI.md 1.1 節、lib/keys.ts）：不必先點地圖；打字時與對話框開著時不走 ----
const router = useRouter()
const IN_GAME = new Set(['/', '/subnet', '/site'])
// 指南收到就跳的頁面見 lib/useGuides 的 GUIDE_PAGES（委託頁也跳：接案的「踩點」指南；r47）
useGuides().watchPopups(() => eng.hasCharacter && GUIDE_PAGES.has(route.path))
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented) return // 畫面自己處理掉的（例：家園擺設時的 R 與 Esc）
  const quick = quickGate(eng, route.path)
  const a = keyAction(e, {
    typing: isTyping(e.target), dialogOpen: ui.stack.length > 0 || ui.layers.length > 0 || eng.event.view() !== null, canMove: !!ui.mover && !ui.menuOpen,
    inGame: IN_GAME.has(route.path), canQuick: COMBAT_ROUTES.has(route.path) && !quick.fighting, onMain: route.path === '/', runMode: inRunMode(eng.commission.view()), inCombat: quick.why !== null,
  })
  if (!a) return
  e.preventDefault()
  switch (a.type) {
    case 'escape':
      switch (escapeStep({ asking: !!askingHere.value, layers: ui.layers, menuOpen: ui.menuOpen, stackLen: ui.stack.length, onTitle: route.path === '/title', home: route.path !== '/' ? null : eng.home.inside() !== null ? 'inside' : ui.homeOpen ? 'browse' : null })) {
        case 'asking': askingHere.value = null; break
        case 'layer': ui.layers[ui.layers.length - 1]!.close(); break
        case 'menu': ui.menuOpen = false; break
        case 'dialog': ui.close(); break
        case 'home_close': ui.homeOpen = false; break
        case 'open_menu': ui.menuOpen = true; break
        default: break // swallow（鎖住的事件視窗）、home_stay（人在家裡面）、none
      }
      break
    case 'move': ui.mover?.step({ x: a.dx, y: a.dy }); break
    case 'interact': ui.mover?.interact(); break
    case 'city': ui.openRoot('city'); break
    case 'wait': void eng.commission.wait().then((r) => { if (r.status !== 'applied') ui.toast(r.reason ?? '現在不能等。', 'warn') }); break
    case 'home':
      // 只有人在家裡才能擺設（0lj-I）：不在家時說原因；在家裡 H 走路與擺設來回切（useHomeBoard 看 homeKick）
      if (eng.home.inside() === null) { ui.toast('回到家裡才能擺設。', 'warn'); break }
      ui.homeOpen = true; ui.homeKick++; if (route.path !== '/') router.push('/'); break
    case 'dialog': ui.openRoot(a.name); break
    case 'quicksave': void useSaves().quickSaveResult().then((r) => ui.toast(r.text, r.ok ? 'info' : 'warn')); break
    case 'quicksave_blocked': ui.toast(quick.why ?? '', 'warn'); break // 戰鬥中：攔下 F5（不然變成瀏覽器重新整理）、不存檔（0ig）
    case 'quickload': { const err = useSaves().quickLoad(); ui.toast(err ?? '快速讀檔：讀回了快速存檔。', err ? 'warn' : 'info'); break }
  }
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  // 玩家的提示詞組存在瀏覽器：一開始就讀回來交給引擎（不必先打開 AI 工坊）；讀不了就照預設
  void useWorkshop().load().catch(() => undefined)
  // 玩家的世界包存在瀏覽器：讀檔要同步查，一開始就讀進記憶體副本（0jc）
  void useEditor().warm()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// ---- 瀏覽器的返回鍵（lib/backGuard）：有視窗或選單開著時只關最上面那個（和 Esc 同一條路），沒有就留在遊戲 ----
const back = inject<BackGuard | null>('backGuard', null)
const backView = computed<BackView>(() => ({ asking: !!askingHere.value, layers: ui.layers, menuOpen: ui.menuOpen, top: ui.top?.name ?? null, path: route.path, inGame: !OUT_OF_GAME.has(route.path) }))
// 第一次換頁做完才接：還沒做完時不知道人在標題還是遊戲裡
onMounted(() => void router.isReady().then(() => back?.connect({
  view: () => backView.value,
  run: (step) => { if (step === 'home') void router.replace('/'); else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) },
})))
watch(() => anyOpen(backView.value), () => back?.changed())

// ---- 判定中（M7-live-text-ui-2）：會送出行動的按鈕在判定中灰掉、點了說原因（原因是引擎的 judgeWhy；lib/judgeLock 只管畫面） ----
// 自己知道是行動的元件（ReasonButton、HereOptions、各視窗的選項、戰鬥與成人場景的行動）照 judgeWhy 自己灰；其餘零散的按鈕由這一層掃。
let lock: ReturnType<typeof installJudgeLock> | null = null
let mo: MutationObserver | null = null
let moTick = 0
// 介面音：全域捕獲監聽（lib/uiSound.ts）；對話框開啟（Dialog.vue）與通知（下面的 watch）走 announce
let uiSound: UiSound | null = null
watch(() => ui.toasts.length, (n, o) => { if (n > o) announceUi('ui_notify') })
onMounted(() => {
  uiSound = installUiSound(document, (s) => { void audio.ui(s) })
  lock = installJudgeLock(document, () => eng.judgeWhy, (t) => ui.toast(t, 'warn'))
})
watch(() => eng.judgeWhy, (why) => {
  lock?.refresh()
  if (why !== null && !mo && typeof MutationObserver !== 'undefined') {
    // 判定中新長出來的按鈕（開了對話框、換了頁）也要標灰：DOM 變了就在下一個畫面重掃
    mo = new MutationObserver(() => { if (!moTick) moTick = requestAnimationFrame(() => { moTick = 0; lock?.refresh() }) })
    mo.observe(document.body, { childList: true, subtree: true })
  } else if (why === null && mo) { mo.disconnect(); mo = null }
})
onBeforeUnmount(() => { uiSound?.dispose(); lock?.dispose(); mo?.disconnect(); mo = null })
/** 主畫面的行動列自己寫了原因；其餘的全頁與疊在上面的對話框由這一條補 */
const judgeNoteOn = computed(() => route.path !== '/' || ui.stack.length > 0)
// 內海皮：子網、內海戰鬥的頁面、內海的成人場景（引擎的場景資料 layer 是 net）；戰鬥頁看引擎開的是哪一層的戰場（現實戰鬥頁上打的若是內海的戰鬥，也是內海皮）
const NET_PAGES = new Set(['/subnet', '/netcombat', '/outside'])
// 潛入中（意識在內海，身體躺在接入艙）：主畫面等現實的頁面也套內海皮（M3-ui-dive）；登出就換回來
const diving = computed(() => eng.dive.view().diving)
const netSkin = computed(() => (route.path === '/combat' || route.path === '/netcombat' ? (eng.inBattle ? eng.battleLayer() === 'net' : route.path === '/netcombat') : route.path === '/scene' ? eng.scene.view()?.layer === 'net' : NET_PAGES.has(route.path) || (diving.value && route.path !== '/title' && route.path !== '/newgame')))
const skin = computed(() => (netSkin.value ? 'net' : 'real'))
watchEffect(() => {
  document.documentElement.dataset.skin = skin.value
  document.documentElement.dataset.district = netSkin.value ? 'net' : g.loc.district
})
</script>

<template>
  <RouterView />
  <DialogHost />
  <JudgeNote v-if="judgeNoteOn" />
  <!-- 等 AI 的條（0bk）：看不到日誌判定卡的地方（別的全頁、疊在上面的對話框）顯示在等什麼、等多久，有「回主畫面」與「取消」 -->
  <AiWaitBar />
  <!-- 進度寫不進瀏覽器的警告（S5a-25）：寫得進去時自己消失，不擋操作 -->
  <SaveWarnBar />
  <!-- 觸控長按時的說明小窗（玩家回饋①）：全站的 title 共用 -->
  <PressTip />
</template>
