// 玩家回饋①：觸控長按看說明（lib/pressTip）。沒有 DOM：元素用最小的替身，事件送給 EventTarget。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRESS_EVENT, PRESS_MS, eatClick, installPressTip, pressTarget, tipPlace, type PressTip } from './pressTip'

class El {
  tagName: string; children: El[] = []; parentElement: El | null = null; textContent = ''; got: Event[] = []
  constructor(tag: string, public attrs: Record<string, string> = {}, ...kids: El[]) { this.tagName = tag; for (const k of kids) { k.parentElement = this; this.children.push(k) } }
  getAttribute(n: string): string | null { return this.attrs[n] ?? null }
  closest(sel: string): El | null {
    for (let e: El | null = this; e; e = e.parentElement) if (sel.split(',').some((s) => { const t = s.trim(); return t.startsWith('[') ? e!.getAttribute(t.slice(1, -1)) !== null : e!.tagName === t })) return e
    return null
  }
  getBoundingClientRect() { return { left: 10, top: 100, right: 50, bottom: 120 } }
  dispatchEvent(e: Event) { this.got.push(e); return true }
}
const as = (e: El) => e as unknown as EventTarget
function ev(type: string, target: El, o: Record<string, unknown> = {}): Event {
  const e = new Event(type, { cancelable: true })
  Object.defineProperty(e, 'target', { value: target })
  for (const [k, v] of Object.entries({ pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 20, clientY: 110, ...o })) Object.defineProperty(e, k, { value: v })
  return e
}

describe('pressTarget：按到的東西要說明哪一段', () => {
  it('最靠近手指的 title 優先；空的 title 往外找；SVG 的 <title> 也算', () => {
    const inner = new El('span', { title: '感載' }), blank = new El('b', { title: '' }), node = new El('circle')
    const card = new El('div', { title: '單位' }, inner, blank)
    const svgTitle = new El('title'); svgTitle.textContent = '刀巷'
    new El('g', {}, svgTitle, node)
    expect(pressTarget(as(inner))!.text).toBe('感載')
    expect(pressTarget(as(blank))).toMatchObject({ el: card, text: '單位' })
    expect(pressTarget(as(node))!.text).toBe('刀巷')
  })
  it('沒有說明、輸入框、自己管長按的：不插手；data-press-hold 由元件自己顯示', () => {
    const t = new El('span', { title: 'x' }), input = new El('input', { title: 'x' }), arc = new El('path')
    new El('div', { 'data-press-own': '' }, t)
    const g = new El('g', { 'data-press-hold': '' }, arc)
    expect([pressTarget(as(new El('p'))), pressTarget(as(t)), pressTarget(as(input)), pressTarget(null)]).toEqual([null, null, null, null])
    expect(pressTarget(as(arc))).toEqual({ el: g, text: null })
  })
})

describe('tipPlace：小窗不超出畫面', () => {
  it('上面放得下放上面，放不下放下面；左右夾住', () => {
    expect(tipPlace({ left: 0, top: 200, right: 20, bottom: 220 }, { w: 100, h: 40 }, { w: 390, h: 800 })).toEqual({ left: 8, top: 152 })
    expect(tipPlace({ left: 370, top: 10, right: 390, bottom: 30 }, { w: 100, h: 40 }, { w: 390, h: 800 })).toEqual({ left: 282, top: 38 })
  })
})

describe('installPressTip', () => {
  let root: EventTarget, shown: string[], hides: number, tip: PressTip
  const btn = new El('button', { title: 'RAM 不夠' })
  beforeEach(() => { vi.useFakeTimers(); root = new EventTarget(); shown = []; hides = 0; tip = installPressTip(root, (t) => shown.push(t.text), () => { hides++ }) })
  afterEach(() => { tip.dispose(); vi.useRealTimers() })

  it('按住到時間才出來；放開的那一次 click 吃掉，下一次點擊照舊；下一次碰畫面收起來', () => {
    root.dispatchEvent(ev('pointerdown', btn))
    vi.advanceTimersByTime(PRESS_MS - 1); expect(shown).toEqual([])
    vi.advanceTimersByTime(1); expect(shown).toEqual(['RAM 不夠'])
    root.dispatchEvent(ev('pointerup', btn))
    const c1 = ev('click', btn); root.dispatchEvent(c1); expect(c1.defaultPrevented).toBe(true)
    const before = hides
    root.dispatchEvent(ev('pointerdown', btn)); expect(hides).toBe(before + 1)
    root.dispatchEvent(ev('pointerup', btn)); vi.advanceTimersByTime(PRESS_MS)
    const c2 = ev('click', btn); root.dispatchEvent(c2); expect(c2.defaultPrevented).toBe(false)
    expect(shown).toHaveLength(1)
  })
  it('滑鼠不算；移動超過一點點、捲動都不算長按', () => {
    root.dispatchEvent(ev('pointerdown', btn, { pointerType: 'mouse' })); vi.advanceTimersByTime(PRESS_MS)
    root.dispatchEvent(ev('pointerdown', btn)); root.dispatchEvent(ev('pointermove', btn, { clientX: 40 })); vi.advanceTimersByTime(PRESS_MS)
    root.dispatchEvent(ev('pointerdown', btn)); root.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(PRESS_MS)
    expect(shown).toEqual([])
    root.dispatchEvent(ev('pointerdown', btn)); root.dispatchEvent(ev('pointermove', btn, { clientX: 24 })); vi.advanceTimersByTime(PRESS_MS)
    expect(shown).toHaveLength(1)
  })
  it('系統選單：手指按有說明的才擋；滑鼠右鍵與正文照舊', () => {
    const menu = (t: El, type: string): boolean => { root.dispatchEvent(ev('pointerdown', t, { pointerType: type })); const e = ev('contextmenu', t); root.dispatchEvent(e); return e.defaultPrevented }
    expect([menu(btn, 'touch'), menu(btn, 'mouse'), menu(new El('p'), 'touch')]).toEqual([true, false, false])
  })
  const hold = (t: El, type = 'touch'): boolean => {
    root.dispatchEvent(ev('pointerdown', t, { pointerType: type })); vi.advanceTimersByTime(PRESS_MS); root.dispatchEvent(ev('pointerup', t))
    const c = ev('click', t); root.dispatchEvent(c); return c.defaultPrevented
  }
  it('沒有說明的東西：長按放開什麼都不做，也不跳小窗；短按、滑鼠、打字的地方、自己管長按的照舊', () => {
    const plain = new El('button'), own = new El('b')
    new El('div', { 'data-press-own': '' }, own)
    expect([hold(plain), hold(plain, 'mouse'), hold(new El('input')), hold(own)]).toEqual([true, false, false, false])
    expect(shown).toEqual([])
    root.dispatchEvent(ev('pointerdown', plain)); root.dispatchEvent(ev('pointerup', plain))
    const c = ev('click', plain); root.dispatchEvent(c); expect(c.defaultPrevented).toBe(false)
  })
  it('自己管長按的呼叫 eatClick：放開的 click 不管落在誰身上都吃掉一次；下一次碰畫面或按鍵就不吃', () => {
    const click = (): boolean => { const c = ev('click', btn); root.dispatchEvent(c); return c.defaultPrevented }
    // 手指放開後瀏覽器補的 mousedown 也吃：按下就關的遮罩不會把剛彈出來的小窗關掉
    const down = (): boolean => { const m = ev('mousedown', btn); root.dispatchEvent(m); return m.defaultPrevented }
    eatClick(); expect([down(), click(), down(), click()]).toEqual([true, true, false, false])
    eatClick(); root.dispatchEvent(ev('pointerdown', btn)); expect(click()).toBe(false)
    eatClick(); root.dispatchEvent(new Event('keydown')); expect(click()).toBe(false)
  })
  it('data-press-hold 收到自己的事件，帶手指的位置', () => {
    const g = new El('g', { 'data-press-hold': '' })
    root.dispatchEvent(ev('pointerdown', g)); vi.advanceTimersByTime(PRESS_MS)
    expect(shown).toEqual([])
    expect((g.got[0] as CustomEvent).type).toBe(PRESS_EVENT)
    expect((g.got[0] as CustomEvent).detail).toEqual({ clientX: 20, clientY: 110 })
  })
})
