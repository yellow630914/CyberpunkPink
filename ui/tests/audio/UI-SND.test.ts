// 驗收測試：工單 UI-SND（介面音接到按鈕）。lib/uiSound.ts 的集中監聽：點哪種元素放哪一槽。假元素、假的播放函式。
// 跑法：在 ui/ 跑 npx vitest run tests/audio/UI-SND.test.ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { announceUi, installUiSound, slotFor, type UiSlot, type UiSound } from '../../src/lib/uiSound'

// 這個專案的測試沒有 DOM（沒裝 jsdom）：用最小的假元素（closest、屬性、文字）與 EventTarget 當根。
class El {
  constructor(readonly tag: string, readonly attrs: Record<string, string> = {}, readonly textContent = '', readonly parent: El | null = null) {}
  hasAttribute(n: string): boolean { return n in this.attrs }
  getAttribute(n: string): string | null { return this.attrs[n] ?? null }
  matches(sel: string): boolean {
    return sel.split(',').map((x) => x.trim()).some((x) => {
      if (x === 'button' || x === 'summary') return this.tag === x
      if (x === '[role="button"]') return this.attrs.role === 'button'
      if (x === 'a[href]') return this.tag === 'a' && 'href' in this.attrs
      if (x === '[data-sfx]') return 'data-sfx' in this.attrs
      if (x.startsWith('input[type=')) return this.tag === 'input' && x.includes(`"${this.attrs.type}"`)
      return false
    })
  }
  closest(sel: string): El | null { for (let e: El | null = this; e; e = e.parent) if (e.matches(sel)) return e; return null }
}
const root = new EventTarget()
const els: Record<string, El> = {}
const add = (id: string, tag: string, attrs: Record<string, string> = {}, text = '', parent: El | null = null): void => { els[id] = new El(tag, attrs, text, parent) }
let played: UiSlot[]
let pending: Array<() => void>
let sound: UiSound
const flush = (): void => { const p = pending; pending = []; p.forEach((f) => f()) }
const fire = (type: string, id: string): void => { const e = new Event(type); Object.defineProperty(e, 'target', { value: els[id] }); root.dispatchEvent(e) }
beforeEach(() => {
  played = []; pending = []
  add('b', 'button', {}, '存檔'); add('rb', 'div', { role: 'button' }, '格'); add('inner', 'span', {}, '格', els.rb)
  add('a', 'a', { href: '#/x' }, '去'); add('sub', 'button', { type: 'submit' }, '好'); add('ok', 'button', {}, '確定')
  add('no', 'button', {}, '取消'); add('back', 'button', { 'aria-label': '返回' }, '←'); add('off', 'button', { disabled: '' }, '灰')
  add('aoff', 'button', { 'aria-disabled': 'true' }, '灰'); add('none', 'button', { 'data-sfx': 'none' }, '靜')
  add('forced', 'button', { 'data-sfx': 'notify' }, '指定'); add('text', 'p', {}, '不是按鈕')
  sound = installUiSound(root as unknown as Document, (s) => played.push(s), (f) => pending.push(f))
})
afterEach(() => sound.dispose())
const click = (id: string): void => { fire('click', id); flush() }
const down = (id: string): void => { fire('pointerdown', id); flush() }

describe('UI-SND 點哪種元素放哪一槽', () => {
  it('一般按鈕、role=button（含裡面的子元素）、連結 → ui_click', () => {
    click('b'); click('rb'); click('inner'); click('a')
    expect(played).toEqual(['ui_click', 'ui_click', 'ui_click', 'ui_click'])
  })
  it('submit 與「確定」「送出」類 → ui_confirm', () => { click('sub'); click('ok'); expect(played).toEqual(['ui_confirm', 'ui_confirm']) })
  it('取消、返回、關閉類 → ui_cancel', () => { click('no'); click('back'); expect(played).toEqual(['ui_cancel', 'ui_cancel']) })
  it('灰掉的（disabled、aria-disabled）按下去 → ui_error，且 click 不再放第二個', () => {
    down('off'); down('aoff'); click('off'); click('aoff')
    expect(played).toEqual(['ui_error', 'ui_error'])
  })
  it('data-sfx=none 不放；data-sfx=<槽> 指定', () => { click('none'); expect(played).toEqual([]); click('forced'); expect(played).toEqual(['ui_notify']) })
  it('不是按鈕的地方不放', () => { click('text'); down('text'); expect(played).toEqual([]) })
  it('一次點擊只放一個：同一個 tick 內開了對話框，點擊音讓位給 ui_open', () => {
    fire('click', 'b')
    announceUi('ui_open')
    flush()
    expect(played).toEqual(['ui_open'])
  })
  it('通知單獨彈出放 ui_notify；dispose 之後不再放', () => {
    announceUi('ui_notify'); expect(played).toEqual(['ui_notify'])
    sound.dispose(); click('b'); announceUi('ui_open'); expect(played).toEqual(['ui_notify'])
  })
  it('slotFor：沒有目標不放', () => { expect(slotFor(null)).toBeNull(); expect(slotFor({} as unknown as EventTarget, 'click')).toBeNull() })
})
