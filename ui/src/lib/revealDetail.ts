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
