import type { InjectionKey } from 'vue'

/** 欄位很多的表單（v0.1.9 E2c）：這個範圍裡的「?」不佔 Tab、不自己彈，在那一格按 F1 看說明 */
export const FORM_HINTS: InjectionKey<boolean> = Symbol('form-hints')

/** 焦點所在那一格的「?」：從那一格往外找最近的一個，不拿裡面別格的；到 root 都沒有是 null */
export function hintFor(from: Element, root: Element): HTMLElement | null {
  for (let el: Element | null = from; el; el = el === root ? null : el.parentElement) {
    const home = el.closest('[data-path]')
    for (const h of el.querySelectorAll<HTMLElement>('.hint')) if (h.closest('[data-path]') === home) return h
  }
  return null
}
/** 表單上按 F1：打開（再按一次收起）那一格的說明 */
export function onHintKey(e: KeyboardEvent): void {
  if (e.key !== 'F1' || !(e.target instanceof Element) || !(e.currentTarget instanceof Element)) return
  e.preventDefault()
  hintFor(e.target, e.currentTarget)?.click()
}
