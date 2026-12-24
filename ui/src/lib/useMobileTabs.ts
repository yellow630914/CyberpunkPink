import { nextTick, ref, watch, type Ref } from 'vue'
import { isPhone } from './breakpoints'

/**
 * 手機版面的四個分頁（主畫面、子網；UI.md 3.4 節）：四個分頁共用一個捲動容器。
 * 換分頁回到頂端；「紀錄」落在最新一則加輸入列，往回翻到一半離開的，回來還在原處（位置由 LogView 自己記）；再點一次「紀錄」回到最新。
 */
export type MobileTab = 'map' | 'log' | 'here' | 'tools'
export const MOBILE_TABS: ReadonlyArray<{ id: MobileTab; n: string }> = [{ id: 'map', n: '地圖' }, { id: 'log', n: '紀錄' }, { id: 'here', n: '這裡' }, { id: 'tools', n: '工具' }]
export interface LogHandle { revealLatest: () => void; /** 回到離開時的位置；停在最新那一頭的回 true */ resume: () => boolean }

/** 最新那一頭在最下面時連行動列一起看得到（捲到底）；最新在上面就是頂端 */
export const latestTop = (order: string | undefined, scrollHeight: number): number => (order === 'newTop' ? 0 : scrollHeight)

export function useMobileTabs(first: MobileTab, scroller: Ref<HTMLElement | null>, log: Ref<LogHandle | null>) {
  const tab = ref<MobileTab>(first)
  let fresh = false
  function toLatest(): void {
    const el = scroller.value
    if (el) el.scrollTop = latestTop(el.querySelector<HTMLElement>('[data-log-order]')?.dataset.logOrder, el.scrollHeight)
  }
  function settle(): void {
    if (tab.value !== 'log' || !isPhone()) return
    const latest = log.value?.resume() ?? true
    if (latest || fresh) toLatest()
  }
  async function arrive(): Promise<void> {
    await nextTick()
    if (!isPhone()) return
    if (tab.value !== 'log') { if (scroller.value) scroller.value.scrollTop = 0; return }
    settle()
    requestAnimationFrame(() => { settle(); fresh = false })
  }
  watch(tab, arrive)
  /** 看最新的一則（底下的最新一行、再點一次「紀錄」） */
  function latest(): void { fresh = true; if (tab.value === 'log') void arrive(); else tab.value = 'log' }
  function pick(id: MobileTab): void { if (id === 'log' && tab.value === 'log') latest(); else tab.value = id }
  return { tab, pick, latest, arrive }
}
