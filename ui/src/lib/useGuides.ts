import { computed, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'

/** 指南的類（引擎的 category）在畫面上的名字，照 UI 3.6 的順序 */
export const GUIDE_CATEGORY_NAME: Record<string, string> = {
  basic: '基礎', character: '角色', commission: '委託', combat: '戰鬥', net: '內海', media: '媒體', daily: '日常', adult: '成人', system: '系統',
}

/** 這個畫面已經提議過（跳出或略過）的指南；換一局（newGameSeq）就清掉。只在介面這一側，不寫存檔。 */
const offeredBy = new WeakMap<object, { run: number; ids: Set<string> }>()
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
    if (!o || o.run !== eng.newGameSeq) { o = { run: eng.newGameSeq, ids: new Set() }; offeredBy.set(eng, o) }
    return o.ids
  }
  /** 把現在已經收進來、還沒看的都記成「提議過」：進畫面時呼叫，之後新收的才跳出來（讀檔回來的紅點不再跳） */
  function prime() { const offered = offeredNow(); for (const id of eng.guides.log().unseen) offered.add(id) }
  /** 引擎新收的（還沒提議過的）：「跳出指南」開著、不在戰鬥裡、對話框還有位置時跳出一張一張；其餘只留紅點 */
  function popNew(): void {
    const offered = offeredNow()
    const fresh = eng.guides.log().unseen.filter(id => !offered.has(id))
    if (!fresh.length) return
    if (eng.inBattle) return
    let n = 0
    for (const id of fresh) {
      offered.add(id)
      const g = eng.guides.of(id)
      if (!st.s.guidePopups || !g || !g.pages.length || n >= MAX_POP || ui.stack.length >= 2) continue
      ui.open('guide', { guideId: id })
      n++
    }
  }
  /** 打開了某個畫面（鍵照指南資料的 trigger.ui）：引擎記上，有新的就跳出來 */
  function triggerUi(key: string) {
    eng.guides.markUi(key)
    popNew()
  }
  /** 主畫面用：新收的指南跳出來；戰鬥結束時再補跳 */
  function watchPopups() {
    prime()
    watch([() => eng.guides.log().unseen, () => eng.inBattle], popNew)
  }
  function markSeen(id: string) { eng.guides.mark(id, 'seen') }
  return { unseen, triggerUi, popNew, prime, watchPopups, markSeen }
}
