import { computed, getCurrentScope, onScopeDispose, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'

/** 指南的類（引擎的 category）在畫面上的名字，照 UI 3.6 的順序 */
export const GUIDE_CATEGORY_NAME: Record<string, string> = {
  basic: '基礎', character: '角色', commission: '委託', combat: '戰鬥', net: '內海', media: '媒體', daily: '日常', adult: '成人', system: '系統',
}

/** 這個畫面已經提議過（跳出或略過）的指南；開新局或讀檔（runKey）就清掉。只在介面這一側，不寫存檔。primed：這一局已經把開局／讀檔時就有的紅點記成提議過（只做一次，0kd） */
const offeredBy = new WeakMap<object, { run: string; ids: Set<string>; primed: boolean }>()
/** 收到新的之後先等一小段再判斷忙不忙：同一個動作帶出來的事件框、選面窗、耳語框常常晚一拍才開（0kd） */
export const POP_DELAY_MS = 400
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
    if (!o || o.run !== run) { o = { run, ids: new Set(), primed: false }; offeredBy.set(eng, o) }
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
  /** 玩家沒看到就被關掉（換頁）：不算提議過，回主畫面再跳 */
  function unoffer(id: string) { offeredNow().delete(id) }
  /** 把現在已經收進來、還沒看的都記成「提議過」：進畫面時呼叫，之後新收的才跳出來（讀檔回來的紅點不再跳） */
  function prime() { const offered = offeredNow(); for (const id of eng.guides.log().unseen) offered.add(id) }
  /** 現在別的視窗開著（對話框裡不是指南的、事件或任務結果那種蓋全畫面的層）：指南先留著，關掉之後再跳（0kc） */
  function busyNow(): boolean {
    return ui.stack.some(d => d.name !== 'guide') || ui.layers.length > 0
  }
  /** 引擎新收的（還沒提議過的）：「跳出指南」開著、不在戰鬥裡、別的視窗都關著時跳出，一次最多兩張，其餘只留紅點；
   *  戰鬥中或別的視窗開著時先不算提議過，等它們關掉再跳（0kc：以前在副本、結算的視窗裡收到的就再也不跳） */
  function popNew(only?: (id: string) => boolean): void {
    const offered = offeredNow()
    const fresh = eng.guides.log().unseen.filter(id => !offered.has(id) && (!only || only(id)))
    if (!fresh.length) return
    if (st.s.guidePopups && (eng.inBattle || busyNow())) return
    let n = 0
    for (const id of fresh) {
      offered.add(id)
      const g = eng.guides.of(id)
      if (!st.s.guidePopups || !g || !g.pages.length || n >= MAX_POP) continue
      ui.open('guide', { guideId: id })
      n++
    }
  }
  /** 打開了某個畫面（鍵照指南資料的 trigger.ui）：引擎記上，有新的就跳出來 */
  function triggerUi(key: string) {
    // 只跳這一次新收的：畫面外（標題進編輯器）留著的舊紅點不搶位（0kd）
    const before = new Set(eng.guides.log().unseen)
    eng.guides.markUi(key)
    popNew(id => !before.has(id))
  }
  /** 主畫面用：新收的指南跳出來；戰鬥結束、別的視窗關掉時再補跳 */
  function watchPopups() {
    primeOnce()
    let timer: ReturnType<typeof setTimeout> | null = null
    const soon = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { timer = null; popNew() }, POP_DELAY_MS)
    }
    if (getCurrentScope()) onScopeDispose(() => { if (timer) clearTimeout(timer) })
    watch(() => `${eng.newGameSeq}:${eng.loadSeq}`, () => { primeOnce(); soon() }, { flush: 'sync' })
    watch([() => eng.guides.log().unseen, () => eng.inBattle, () => ui.stack.length, () => ui.layers.length], soon)
    soon()
  }
  function markSeen(id: string) { eng.guides.mark(id, 'seen') }
  return { unseen, triggerUi, popNew, prime, primeOnce, unoffer, watchPopups, markSeen }
}
