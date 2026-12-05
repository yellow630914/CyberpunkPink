// 驗收測試：工單 UI-SND（介面音接到按鈕）。lib/uiSound.ts 的集中監聽：點哪種元素放哪一槽。jsdom、假的播放函式。
// 跑法：在 ui/ 跑 npx vitest run tests/audio/UI-SND.test.ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { announceUi, installUiSound, slotFor, type UiSlot, type UiSound } from '../../src/lib/uiSound'

let played: UiSlot[]
let pending: Array<() => void>
let sound: UiSound
const flush = (): void => { const p = pending; pending = []; p.forEach((f) => f()) }
beforeEach(() => {
  played = []; pending = []
  document.body.innerHTML = `
    <button id="b">存檔</button>
    <div id="rb" role="button"><span id="inner">格</span></div>
    <a id="a" href="#/x">去</a>
    <button id="sub" type="submit">好</button>
    <button id="ok">確定</button>
    <button id="no">取消</button>
    <button id="back" aria-label="返回">←</button>
    <button id="off" disabled>灰</button>
    <button id="aoff" aria-disabled="true">灰</button>
    <button id="none" data-sfx="none">靜</button>
    <button id="forced" data-sfx="notify">指定</button>
    <p id="text">不是按鈕</p>`
  sound = installUiSound(document, (s) => played.push(s), (f) => pending.push(f))
})
afterEach(() => sound.dispose())
const click = (id: string): void => { document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); flush() }
const down = (id: string): void => { document.getElementById(id)!.dispatchEvent(new Event('pointerdown', { bubbles: true })); flush() }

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
    document.getElementById('b')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    announceUi('ui_open')
    flush()
    expect(played).toEqual(['ui_open'])
  })
  it('通知單獨彈出放 ui_notify；dispose 之後不再放', () => {
    announceUi('ui_notify'); expect(played).toEqual(['ui_notify'])
    sound.dispose(); click('b'); announceUi('ui_open'); expect(played).toEqual(['ui_notify'])
  })
  it('slotFor：沒有目標不放', () => { expect(slotFor(null)).toBeNull(); expect(slotFor(document, 'click')).toBeNull() })
})
