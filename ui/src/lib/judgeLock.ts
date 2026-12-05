/**
 * 判定中的鎖（M7-live-text-ui-2；AI_TASKS 2.9 節）：判定中引擎擋下一切別的行動（JUDGING_BLOCK），這裡讓畫面上「會送出行動」的按鈕在判定中灰掉、
 * 點了說出引擎的那一句原因。這一層只管畫面：能不能做、原因是什麼都是引擎的（store 的 judgeWhy 傳進來），這裡不寫任何規則。
 *
 * 做法：已經知道自己是行動的按鈕（ReasonButton、HereOptions、事件與任務視窗的選項、戰鬥的行動、成人場景的行動列……）自己照 judgeWhy 灰掉；
 * 其餘的按鈕（各對話框裡零散的）由這一層掃一遍：判定持續超過一下子才標灰（極短的瞬間結束的鏈不閃），並在捕獲階段擋住點擊、改成顯示原因。
 * 不是行動的不擋：標了 data-judge-free 的（對話框的返回與關閉、判定卡與正文的停止重寫）、頁籤、切換鈕（aria-pressed、aria-expanded、aria-selected）、summary、
 * 連結。想讓一顆按鈕永遠不被擋，給它 data-judge-free。標灰用 aria-disabled（和 UI.md 原則 4 一樣：不設 disabled、點了說原因）。
 * 為了能在沒有 DOM 的測試裡跑，這裡只用元素的幾個方法（LockEl）。
 */
export interface LockEl {
  matches(selector: string): boolean
  closest(selector: string): LockEl | null
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}
export interface LockRoot { querySelectorAll(selector: string): ArrayLike<LockEl> }

/** 會送出行動的候選：按鈕、role=button、送出與按鈕型的 input */
export const ACTION_SELECTOR = 'button, [role="button"], input[type="submit"], input[type="button"]'
/** 不是行動的：明說免鎖的（自己或祖先）、頁籤、切換鈕、summary、連結 */
export const FREE_SELECTOR = '[data-judge-free], [role="tab"], [aria-pressed], [aria-selected], [aria-expanded], [aria-haspopup], summary, a[href]'
/** 標灰之前原本就沒有 aria-disabled 的（我們標的）：解鎖時只拿掉我們標的 */
export const LOCK_MARK = 'data-judge-locked'
const SAVED_TITLE = 'data-judge-title'

/** 這個元素在判定中要不要鎖 */
export function isLockable(el: LockEl): boolean {
  return el.matches(ACTION_SELECTOR) && el.closest(FREE_SELECTOR) === null
}

/** 把 root 底下該鎖的按鈕標灰（已經自己灰著的不動）；回傳新標的個數 */
export function lockTree(root: LockRoot, why: string): number {
  let n = 0
  const list = root.querySelectorAll(ACTION_SELECTOR)
  for (let i = 0; i < list.length; i++) {
    const el = list[i]!
    if (el.getAttribute(LOCK_MARK) !== null) continue
    if (el.getAttribute('aria-disabled') === 'true' || !isLockable(el)) continue
    el.setAttribute(LOCK_MARK, '1')
    el.setAttribute('aria-disabled', 'true')
    const t = el.getAttribute('title')
    el.setAttribute(SAVED_TITLE, t ?? '')
    el.setAttribute('title', why)
    n++
  }
  return n
}

/** 解鎖：只拿掉我們標的 */
export function unlockTree(root: LockRoot): number {
  let n = 0
  const list = root.querySelectorAll(`[${LOCK_MARK}]`)
  for (let i = 0; i < list.length; i++) {
    const el = list[i]!
    el.removeAttribute(LOCK_MARK)
    el.removeAttribute('aria-disabled')
    const t = el.getAttribute(SAVED_TITLE)
    if (t) el.setAttribute('title', t)
    else el.removeAttribute('title')
    el.removeAttribute(SAVED_TITLE)
    n++
  }
  return n
}

/** 判定中點到該鎖的按鈕：回傳要顯示的原因（要擋下這一下）；不擋是 null。target 是點到的元素（可能是按鈕裡的字或圖） */
export function clickBlock(target: LockEl | null, why: string | null): string | null {
  if (!why || !target) return null
  const hit = target.closest(ACTION_SELECTOR)
  if (!hit || !isLockable(hit)) return null
  return why
}

interface LockDoc {
  addEventListener(type: string, fn: (ev: any) => void, capture?: boolean): void
  removeEventListener(type: string, fn: (ev: any) => void, capture?: boolean): void
  body: LockRoot | null
}

/**
 * 掛上判定鎖：why() 讀 store 的 judgeWhy；toast 顯示原因。回傳 refresh（判定的狀態變了、DOM 變了時呼叫）與 dispose。
 * 標灰延後 delayMs（判定很短就結束的不閃）；擋點擊不延後（點的當下判定中就擋）。
 */
export function installJudgeLock(doc: LockDoc, why: () => string | null, toast: (text: string) => void, delayMs = 250, timers: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void } = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as never) }): { refresh: () => void; dispose: () => void } {
  let pending: unknown = null
  let on = false
  const onClick = (ev: { target: unknown; preventDefault(): void; stopPropagation(): void; stopImmediatePropagation?(): void }): void => {
    const w = clickBlock((ev.target as LockEl | null) ?? null, why())
    if (w === null) return
    ev.preventDefault()
    ev.stopPropagation()
    ev.stopImmediatePropagation?.()
    toast(w)
  }
  doc.addEventListener('click', onClick, true)
  const apply = (): void => {
    const w = why()
    if (w === null) { if (pending !== null) { timers.clear(pending); pending = null } if (on) { on = false; if (doc.body) unlockTree(doc.body) } return }
    if (on) { if (doc.body) lockTree(doc.body, w); return }
    if (pending !== null) return
    pending = timers.set(() => { pending = null; const w2 = why(); if (w2 !== null && doc.body) { on = true; lockTree(doc.body, w2) } }, delayMs)
  }
  return {
    refresh: apply,
    dispose: () => {
      doc.removeEventListener('click', onClick, true)
      if (pending !== null) timers.clear(pending)
      if (on && doc.body) unlockTree(doc.body)
      on = false
    },
  }
}
