/**
 * 狀態列放不下時照順序收東西（r52）：一級一級加到 data-tight（例「1 2 3」），每一級收什麼寫在樣式裡，收到放得下就停。
 * 寬度和字的長短（街區、大事、錢的位數）都會變，照固定的斷點收不是切到字就是收太多，所以量了再收。
 * 都在同一個畫面裡做完，不會閃。回傳收到第幾級。
 */
export function tighten(el: HTMLElement, overflows: () => boolean, levels: number): number {
  let n = 0
  el.dataset.tight = ''
  while (n < levels && overflows()) {
    n++
    el.dataset.tight = Array.from({ length: n }, (_, i) => i + 1).join(' ')
  }
  return n
}
