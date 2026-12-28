// 視窗模板（dev/work/window-templates.md 第 1、2 步）：小浮層的薄底 Overlay，與自畫視窗換成 Dialog 之後的 Esc。
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import Overlay from '../../src/components/Overlay.vue'
import { escapeStep } from '../../src/lib/keys'
import { useUi } from '../../src/stores/ui'
import { mountHeadless } from '../helpers/headlessMount'

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

afterEach(() => { delete (globalThis as { document?: unknown }).document })

describe('Overlay', () => {
  it('掛成一層；疊兩個時 Esc 只關上面那個（後掛的）；卸載後收掉那一層、焦點還回去', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const ui = useUi()
    const focused: string[] = []
    ;(globalThis as { document?: unknown }).document = { activeElement: { focus: () => focused.push('opener') } }
    const closed: string[] = []
    const two = defineComponent(() => () => [h(Overlay, { closeOn: 'click', onClose: () => closed.push('a') }), h(Overlay, { closeOn: 'click', onClose: () => closed.push('b') })])
    const m = mountHeadless(two, {}, [pinia])
    expect(m.errors).toEqual([])
    expect(ui.layers.length).toBe(2)
    expect(escapeStep({ asking: false, layers: ui.layers, menuOpen: false, stackLen: 0, onTitle: false })).toBe('layer')
    expect(m.key('Escape').defaultPrevented).toBe(true)
    expect(closed).toEqual(['b'])
    m.unmount()
    expect(ui.layers.length).toBe(0)
    expect(focused).toEqual(['opener', 'opener'])
  })
})

describe('自畫的視窗換成共用外框', () => {
  it('眼前的事與確認走 Dialog（entryId 0：掛成一層），不寫死遮罩顏色', () => {
    for (const p of ['components/scene/SceneConfirm.vue', 'components/scene/SceneDebrief.vue', 'components/curtain/CurtainRoom.vue', 'components/commission/ContactCard.vue', 'components/live/LiveGo.vue', 'screens/SubnetScreen.vue']) {
      expect(src(p), p).toMatch(/<Dialog [^>]*:entry-id="0"/)
      expect(src(p), p).not.toContain('#000a')
    }
    // 要回應才會消失的三個：鎖住（Esc 被吃掉、不開系統選單），點遮罩照舊什麼都不做
    for (const p of ['components/scene/SceneDebrief.vue', 'components/commission/ContactCard.vue']) expect(src(p), p).toMatch(/<Dialog [^>]* locked silent /)
    // 確認框：任務點開的可以「先不做」，那時 Esc 就是它；點遮罩照舊什麼都不做（v0.1.7）
    expect(src('components/scene/SceneConfirm.vue')).toMatch(/<Dialog [^>]* :locked="!canCancel \|\| busy" no-backdrop-close silent /)
  })
  it('全域快捷鍵把掛著的視窗當成開著的對話框', () => {
    expect(src('App.vue')).toMatch(/dialogOpen: [^\n]*ui\.layers\.length > 0/)
  })
})

describe('小視窗（size sm）', () => {
  it('兩三行的視窗用 sm；手機上是置中的小框、有 ✕，不佔整頁', () => {
    for (const f of ['components/curtain/CurtainRoom.vue', 'components/commission/ContactCard.vue', 'components/live/LiveGo.vue', 'screens/SubnetScreen.vue']) expect(src(f), f).toMatch(/<Dialog [^\n]*size="sm"/)
    const phone = src('components/Dialog.vue').split('@media (--bp-phone) {')[1]
    expect(phone).toMatch(/\.short \.dlg\.sm \{ height: auto;/)
    expect(phone).toMatch(/\.short \.x \{ display: inline-flex;/)
  })
})
