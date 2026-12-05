/**
 * 介面音的集中接法（UI-SND；docs/art/AUDIO.md 2.2）：App 層一組全域的捕獲監聽，依點到的元素放 6 個介面音槽之一。
 * 只編排：不判斷任何遊戲規則；「灰掉」是元素自己的 disabled / aria-disabled。
 * 慣例：元素可標 data-sfx="none"（不放）或 data-sfx="click|confirm|cancel|error|open|notify"（指定槽；灰掉的照樣先放 ui_error）。
 * 灰按鈕一律用 aria-disabled（不用 disabled）：Firefox 不對 disabled 的按鈕發 pointerdown，聽不到錯誤音（UISND-1）；aria-disabled 不擋 click，所以處理函式自己要擋。
 * 一次點擊只放一個聲音：點擊的聲音晚一個 tick 放，同一個 tick 內有對話框開啟或通知就讓位給那一個。
 */
export type UiSlot = 'ui_click' | 'ui_confirm' | 'ui_cancel' | 'ui_error' | 'ui_open' | 'ui_notify'
const NAMES = ['click', 'confirm', 'cancel', 'error', 'open', 'notify'] as const
const CONFIRM_TEXT = /^\s*(確定|確認|送出)/
const CANCEL_TEXT = /^\s*(取消|返回|關閉|←|✕)/
const CLICKABLE = 'button, [role="button"], a[href], summary, input[type="button"], input[type="submit"], [data-sfx]'

const isOff = (el: Element): boolean => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true'

/** 點到的元素該放哪一槽；null 是不放 */
export function slotFor(target: EventTarget | null, phase: 'down' | 'click' = 'click'): UiSlot | null {
  const t = target as Element | null
  if (!t || typeof t.closest !== 'function') return null
  const el = t.closest(CLICKABLE)
  if (!el) return null
  const tag = el.getAttribute('data-sfx')
  if (tag === 'none') return null
  // 灰掉的先判（UISND-1）：按到灰的永遠是錯誤音，指定了 data-sfx="confirm" 的主按鈕灰掉時也一樣；灰的 click 不再放第二個
  if (isOff(el)) return phase === 'down' ? 'ui_error' : null
  if (phase === 'down') return null
  // 指定的槽只在 click 放一次（UISND-2；pointerdown 不放，免得一次按兩個聲音）
  if (tag && (NAMES as readonly string[]).includes(tag)) return `ui_${tag}` as UiSlot
  if (el.getAttribute('type') === 'submit') return 'ui_confirm'
  const text = (el.textContent ?? '').trim() || (el.getAttribute('aria-label') ?? '')
  if (CONFIRM_TEXT.test(text)) return 'ui_confirm'
  if (CANCEL_TEXT.test(text)) return 'ui_cancel'
  return 'ui_click'
}

export interface UiSound { dispose(): void; /** 對話框開啟、通知彈出時叫（元件或 App 呼叫） */ announce(slot: 'ui_open' | 'ui_notify'): void }

let current: UiSound | null = null
/** 對話框開啟、通知彈出時叫（沒裝監聽就不放） */
export const announceUi = (slot: 'ui_open' | 'ui_notify'): void => current?.announce(slot)

/** 在 root 上掛捕獲監聽：pointerdown 處理灰掉的（disabled 的 button 不發 click）；click 處理其他 */
export function installUiSound(root: Document | HTMLElement, play: (slot: UiSlot) => void, defer: (fn: () => void) => void = (fn) => { setTimeout(fn, 0) }): UiSound {
  let announced = 0
  const down = (e: Event): void => { const s = slotFor(e.target, 'down'); if (s) play(s) }
  const click = (e: Event): void => {
    const s = slotFor(e.target, 'click')
    if (!s) return
    if (s === 'ui_open' || s === 'ui_notify') { play(s); return }
    const mark = announced
    defer(() => { if (announced === mark) play(s) })
  }
  const off = new AbortController()
  root.addEventListener('pointerdown', down, { capture: true, signal: off.signal })
  root.addEventListener('click', click, { capture: true, signal: off.signal })
  const me: UiSound = {
    dispose() { if (current === me) current = null; off.abort() },
    announce(slot) { announced++; play(slot) },
  }
  current = me
  return me
}
