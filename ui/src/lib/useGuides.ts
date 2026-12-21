import { computed, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'

/** 指南的類（引擎的 category）在畫面上的名字，照 UI 3.6 的順序 */
export const GUIDE_CATEGORY_NAME: Record<string, string> = {
  basic: '基礎', character: '角色', commission: '委託', combat: '戰鬥', net: '內海', media: '媒體', daily: '日常', adult: '成人', system: '系統',
}

/** 這個畫面已經提議過（跳出或略過）的指南；開新局或讀檔（runKey）就清掉。只在介面這一側，不寫存檔。primed：這一局已經把開局／讀檔時就有的紅點記成提議過（只做一次，0kd） */
const offeredBy = new WeakMap<object, { run: string; ids: Set<string>; primed: boolean; burst: number }>()
/**
 * 看過的指南（0kx-C 起、0lc-D 改成不分有沒有一局）：記在這個瀏覽器（只是這台機器的偏好，不進存檔，存不了就算了）。
 * 原本只有標題畫面（沒有一局）才查，讀別的存檔、較早的存檔、重新整理後在標題按掉的指南又跳；
 * 現在在哪裡按「知道了」都記，之後不論讀哪個存檔、重新整理，看過的都不再跳（讀檔後引擎還亮著紅點的，順手標成看過）。
 */
const SEEN_KEY = 'cpp-guides-seen-v1'
const OLD_TITLE_SEEN_KEY = 'cpp-guides-title-seen-v1'
function seenSet(): Set<string> {
  const out = new Set<string>()
  for (const k of [SEEN_KEY, OLD_TITLE_SEEN_KEY]) {
    try { const v = JSON.parse(localStorage.getItem(k) ?? '[]') as unknown; if (Array.isArray(v)) for (const x of v) if (typeof x === 'string') out.add(x) } catch { /* 沒有或壞了就當沒有 */ }
  }
  return out
}
function rememberSeen(id: string): void {
  try { const s = seenSet(); s.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...s])) } catch { /* 存不了就算了 */ }
}
/**
 * 指南收到就跳的頁面（App 的 watchPopups 用）：遊戲中的頁面（主畫面、網內、地點、牆外、委託）；標題、編輯器等不跳，回遊戲時補跳。
 * 委託頁原本不在：接案（g_scout 照 fixer.accept 收）之後馬上換到委託頁，指南跳不跳看換頁與收到誰先，常常要回主畫面才跳（r47）。
 * 戰鬥、輿論戰、成人場景這幾頁照舊不列。
 */
export const GUIDE_PAGES: ReadonlySet<string> = new Set(['/', '/subnet', '/site', '/outside', '/commission'])

/** 一次最多連跳兩張，其餘只收進備忘錄、亮紅點（UI 3.6） */
const MAX_POP = 2

/**
 * 指南（UI 3.6 節）：什麼時候收是引擎的（照報告觸發；介面打開畫面時用 triggerUi(鍵) 通知），內容與紀錄也在引擎。
 * 介面只管：收到新的、而且「跳出指南」開著、現在不在戰鬥裡時，把它跳出來；其餘亮紅點。
 */
export function useGuides() {
  const eng = useEngine()
  const st = useSettings()
  const ui = useUi()
  const unseen = computed(() => eng.guides.log().unseen)
  function offeredNow(): Set<string> {
    let o = offeredBy.get(eng)
    const run = `${eng.newGameSeq}:${eng.loadSeq}`
    if (!o || o.run !== run) { o = { run, ids: new Set(), primed: false, burst: 0 }; offeredBy.set(eng, o) }
    return o.ids
  }
  /** 每一局（開新局、讀檔）只做一次 prime：回主畫面、換頁再掛載都不再把戰鬥、委託裡收到的紅點吃掉（0kd） */
  function primeOnce() {
    offeredNow()
    const o = offeredBy.get(eng)!
    if (o.primed) return
    prime()
    o.primed = true
  }
  /** 把現在已經收進來、還沒看的都記成「提議過」：進畫面時呼叫，之後新收的才跳出來（讀檔回來的紅點不再跳） */
  function prime() { const offered = offeredNow(); for (const id of eng.guides.log().unseen) offered.add(id) }
  /** 先不跳的時候：戰鬥中、成人場景與場景後的回顧中（結束後再補跳）；別的視窗開著不算，指南收到就跳、蓋在上面 */
  function blockedNow(): boolean {
    return eng.inBattle || eng.scene.active() || eng.scene.debrief() !== null
  }
  /** 觸發點本身就是「戰鬥開始」的指南（資料的 trigger.beat 有 battle.start，如「現實戰鬥」「網內戰鬥與快駭」）：開戰就跳，戰鬥中也不擋（0kv-B） */
  function startsBattle(id: string): boolean {
    const b = eng.guides.of(id)?.trigger.beat
    return (Array.isArray(b) ? b : b === undefined ? [] : [b]).some(x => (typeof x === 'string' ? x : x.tag) === 'battle.start')
  }
  /** 引擎新收的（還沒提議過的）：「跳出指南」開著、不在戰鬥與成人場景裡時跳出；同時收到好幾張時一張一張來（0ku-2：上一張的指南關掉才跳下一張，不疊在一起），
   *  一輪最多連跳兩張，其餘只留紅點；戰鬥與場景中先不算提議過，結束後再跳 */
  function popNew(only?: (id: string) => boolean): void {
    const offered = offeredNow()
    const o = offeredBy.get(eng)!
    let fresh = eng.guides.log().unseen.filter(id => !offered.has(id) && (!only || only(id)))
    const done = seenSet()
    if (done.size) {
      const old = fresh.filter(id => done.has(id))
      fresh = fresh.filter(id => !done.has(id))
      if (eng.hasCharacter) for (const id of old) { offered.add(id); eng.guides.mark(id, 'seen') }
    }
    // 戰鬥中只放行「開戰觸發」的指南；成人場景與回顧中照舊全擋
    if (st.s.guidePopups && eng.inBattle && !eng.scene.active() && eng.scene.debrief() === null) fresh = fresh.filter(startsBattle)
    else if (st.s.guidePopups && blockedNow()) return
    if (!fresh.length) { if (!guideOpen()) o.burst = 0; return }
    if (st.s.guidePopups && guideOpen()) return
    for (const id of fresh) {
      offered.add(id)
      const g = eng.guides.of(id)
      if (!st.s.guidePopups || !g || !g.pages.length || o.burst >= MAX_POP) continue
      ui.open('guide', { guideId: id })
      o.burst++
      return
    }
    o.burst = 0
  }
  /** 現在有指南對話框開著（一張一張跳，等它關掉） */
  function guideOpen(): boolean { return ui.stack.some(d => d.name === 'guide') }
  /** 打開了某個畫面（鍵照指南資料的 trigger.ui）：引擎記上，有新的就跳出來 */
  function triggerUi(key: string) {
    // 只跳這一次新收的：畫面外（標題進編輯器）留著的舊紅點不搶位（0kd）
    const before = new Set(eng.guides.log().unseen)
    eng.guides.markUi(key)
    popNew(id => !before.has(id))
  }
  /** App 一直掛著用（遊戲中的頁面都跳）：新收的指南收到就跳；戰鬥、成人場景結束或換到能跳的頁面時補跳。canPop：現在這一頁能不能跳（路由的事，App 給） */
  function watchPopups(canPop: () => boolean = () => true) {
    primeOnce()
    const go = () => { if (canPop()) popNew() }
    watch(() => `${eng.newGameSeq}:${eng.loadSeq}`, () => { primeOnce(); go() }, { flush: 'sync' })
    watch([() => eng.guides.log().unseen, () => eng.inBattle, () => eng.scene.active(), () => eng.scene.debrief(), () => guideOpen(), canPop], go)
    go()
  }
  function markSeen(id: string) { rememberSeen(id); eng.guides.mark(id, 'seen') }
  return { unseen, triggerUi, popNew, prime, primeOnce, watchPopups, markSeen }
}
