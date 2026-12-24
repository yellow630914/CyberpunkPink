/**
 * 長按看說明（玩家回饋①）：手機沒有滑鼠停留，寫在 title 的說明（技能、狀態、單位、灰掉的原因……）看不到，長按還會跳出系統的選字。
 * App 層一組全域的捕獲監聽，所有帶 title 的元素共用，元件不用各寫一份：
 * - 只管觸控與觸控筆；滑鼠停留照舊是瀏覽器自己的 title。
 * - 按住 PRESS_MS 沒有移動就把最靠近手指的那一段說明交給 show；放開之後那一次 click 吃掉（不算點擊）。沒有說明的東西一樣吃掉：長按放開什麼都不做。
 * - 說明留到下一次碰畫面、捲動或按鍵才收。
 * - 自己有長按行為的元件標 data-press-own（GridMap 的格子、要長按才生效的按鈕），這裡不插手；它的長按生效時自己呼叫 eatClick。
 * - 說明不在 title 的元件（行動圓環）標 data-press-hold：長按時收到 PRESS_EVENT，自己顯示。
 * - 輸入框照舊是系統的長按（選字、貼上）。
 * 哪些東西長按不選字寫在 styles/base.css（同一節註解）。
 */
export const PRESS_MS = 450
/** 手指移動超過幾 px 就當成捲動 */
export const PRESS_SLOP = 10
export const PRESS_EVENT = 'presshold'

export interface PressBox { left: number; top: number; right: number; bottom: number }
export interface PressTarget { el: Element; /** 要顯示的字；null 是元件自己顯示（data-press-hold） */ text: string | null }

const TYPING = 'input, textarea, select, [contenteditable]'
/** 勾選框是點的，不是打字的 */
const CHECK = 'input[type="checkbox"], input[type="radio"]'
/** 自己管長按的、打字的地方：這裡不插手 */
const leaveAlone = (t: Element): boolean => (t.closest(TYPING) !== null && t.closest(CHECK) === null) || t.closest('[data-press-own]') !== null

/** 長按出來了：放開的那一次點擊不算。放開時手指底下可能已經換成剛彈出來的視窗，所以在 window 上吃，不看點到誰 */
let eat = false
/** 自己管長按的元件在長按生效時呼叫：放開的那一次 click 不算，不會點到剛出現在手指底下的東西 */
export function eatClick(): void { eat = true }

/** 一個元素自己的說明：title 屬性，或 SVG 的 <title> 子元素 */
function tipOf(el: Element): string {
  const own = el.getAttribute('title')
  if (own && own.trim()) return own
  for (const c of Array.from(el.children ?? [])) if (c.tagName === 'title') return (c.textContent ?? '').trim()
  return ''
}

/** 手指底下要說明的那一個：從碰到的元素往外找，最靠近的優先；沒有是 null */
export function pressTarget(target: EventTarget | null): PressTarget | null {
  const t = target as Element | null
  if (!t || typeof t.closest !== 'function') return null
  if (leaveAlone(t)) return null
  for (let el: Element | null = t; el; el = el.parentElement) {
    if (el.getAttribute('data-press-hold') !== null) return { el, text: null }
    const text = tipOf(el)
    if (text) return { el, text }
  }
  return null
}

/** 小窗放在哪裡：優先在手指按的東西上面，放不下放下面；左右不超出畫面 */
export function tipPlace(box: PressBox, tip: { w: number; h: number }, view: { w: number; h: number }, gap = 8): { left: number; top: number } {
  const left = Math.max(gap, Math.min((box.left + box.right) / 2 - tip.w / 2, view.w - tip.w - gap))
  const above = box.top - tip.h - gap
  const top = above >= gap ? above : Math.max(gap, Math.min(box.bottom + gap, view.h - tip.h - gap))
  return { left, top }
}

export interface PressTip { dispose(): void }

/** 在 root（window）上掛捕獲監聽 */
export function installPressTip(root: EventTarget, show: (t: { text: string; box: PressBox }) => void, hide: () => void): PressTip {
  let timer: ReturnType<typeof setTimeout> | null = null
  let start: { id: number; x: number; y: number } | null = null
  /** 最近一次碰畫面的是不是手指 */
  let touch = false
  const stop = (): void => { if (timer) { clearTimeout(timer); timer = null } start = null }
  const down = (ev: Event): void => {
    const e = ev as PointerEvent
    stop()
    hide()
    eat = false
    touch = e.pointerType === 'touch' || e.pointerType === 'pen'
    if (!touch || e.isPrimary === false) return
    const t = e.target as Element | null
    if (!t || typeof t.closest !== 'function' || leaveAlone(t)) return
    const hit = pressTarget(t)
    start = { id: e.pointerId, x: e.clientX, y: e.clientY }
    timer = setTimeout(() => {
      timer = null
      eatClick()
      if (!hit) return
      if (hit.text === null) { hit.el.dispatchEvent(new CustomEvent(PRESS_EVENT, { detail: { clientX: e.clientX, clientY: e.clientY } })); return }
      const r = hit.el.getBoundingClientRect()
      show({ text: hit.text, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } })
    }, PRESS_MS)
  }
  const move = (ev: Event): void => {
    const e = ev as PointerEvent
    if (!start || e.pointerId !== start.id) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > PRESS_SLOP) stop()
  }
  const click = (e: Event): void => {
    if (!eat) return
    eat = false
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  /** 手指放開後瀏覽器會先補一個 mousedown 再給 click：按下就關的遮罩（Overlay 的 down）會被它關掉，一起吃 */
  const mouse = (e: Event): void => { if (eat) { e.preventDefault(); e.stopImmediatePropagation() } }
  /** 觸控長按的系統選單：按到有說明的、或自己管長按的才擋；正文、日誌、輸入框照舊 */
  const menu = (e: Event): void => {
    const t = e.target as Element | null
    if (touch && (pressTarget(t) || t?.closest?.('[data-press-own]'))) e.preventDefault()
  }
  const scroll = (): void => { stop(); hide() }
  const off = new AbortController()
  const on = (type: string, fn: (e: Event) => void): void => root.addEventListener(type, fn, { capture: true, signal: off.signal })
  on('pointerdown', down)
  on('pointermove', move)
  on('pointerup', stop)
  on('pointercancel', stop)
  on('mousedown', mouse)
  on('click', click)
  on('contextmenu', menu)
  on('scroll', scroll)
  on('keydown', () => { eat = false; hide() })
  return { dispose() { stop(); off.abort() } }
}
