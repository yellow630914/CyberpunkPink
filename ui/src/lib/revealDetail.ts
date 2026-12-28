import { nextTick } from 'vue'
import { reducedMotion } from './motion'

/** 清單與詳情現在是不是上下排：詳情沒有排在清單的右邊 */
export const isStacked = (list: { right: number }, detail: { left: number }): boolean => detail.left < list.right - 1

/**
 * 清單與詳情上下排時（手機、直立的平板），點了清單的一項就把詳情捲進畫面；左右排時不動。
 * part：詳情裡要捲到哪一塊（CSS 選擇器），沒有那一塊就是詳情的頂端。
 */
export async function revealDetail(list: HTMLElement | null | undefined, detail: () => HTMLElement | null | undefined, part?: string): Promise<void> {
  await nextTick()
  const d = detail()
  if (!list || !d || !isStacked(list.getBoundingClientRect(), d.getBoundingClientRect())) return
  const to = (part ? d.querySelector<HTMLElement>(part) : null) ?? d
  to.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/**
 * 把一塊捲進畫面，只捲到剛好看得到（已經整塊看得到就不動）；比畫面還高的從頂端看起。戰鬥、輿論戰的手機版面用：下一步要點的東西不在畫面上時帶過去。
 */
export function showEl(el: HTMLElement | null | undefined, block?: ScrollLogicalPosition): void {
  if (!el || typeof el.scrollIntoView !== 'function') return
  const r = el.getBoundingClientRect()
  if (r.top >= 0 && r.bottom <= window.innerHeight) return
  el.scrollIntoView({ block: block ?? (r.height > window.innerHeight ? 'start' : 'nearest'), behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/** 換了一頁內容：頂端已經捲過去了才捲回來；還看得到就不動。 */
export function showTop(el: HTMLElement | null | undefined): void {
  if (!el || el.getBoundingClientRect().top >= 0) return
  el.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/** 就地冒出來的確認（v-reveal-ask）：長在開口的下面時，會落到畫面外或底部分頁列後面，出現時捲到按得到的地方。 */
export const vRevealAsk = { mounted: (el: HTMLElement): void => { el.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }) } }
