/**
 * 行動圓環每一格底下的短名（0ho③）：圓環只有圖示與數字，手機上又沒有滑鼠提示，看不出哪一格是「換構裝」。
 * 名字去掉資料裡的框（「構裝「光刃」」只留「光刃」，內海的工具構裝每件一格），最多留 RING_LABEL_MAX 個字；超過的在泡泡與 aria-label 裡看全名。
 */
export const RING_LABEL_MAX = 4

export function ringLabel(name: string): string {
  const inner = /^[^「」]{1,6}「(.*)」$/.exec(name)?.[1] ?? name
  return Array.from(inner.trim()).slice(0, RING_LABEL_MAX).join('')
}
