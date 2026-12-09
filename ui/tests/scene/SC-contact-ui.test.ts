// 驗收測試：dev/work/SC-contact-ui.md（cpp-ui）。0p 成人場景的接觸；使用者 2026-12-09 定案（SPEC-0p 的 D12）；dev/adr/0080 第六節；不變式 2745。
// 規格：UI.md 第 10 節（中間、連接、行動列、多人、接觸）；LEWD_SYSTEM 3.5 節第四點。
// 引擎那一張（dev/work/SC-contact.md，cpp-feature）做完之前這裡會紅：SceneView.contact、PairView.contact、SceneOptions.basics 是它加的。
// 內容用 tests/scene/fixtures.ts 的最小假資料。畫面用 Vue 的伺服器端渲染轉成 HTML 來檢查；點按鈕做的事就是呼叫畫面呼叫的那幾個 store 函式。

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SceneInput } from '@engine/src/features/scene'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import { choiceOfInput } from '../../src/lib/scene/sceneInput'
import * as sceneViewLib from '../../src/lib/scene/sceneView'
import { BEA, TRIO, attrOf, html, setup, tagOf, text, type Setup } from './fixtures'

// 整頁的元件會 import 路由檔：伺服器端渲染用不到，只留頁面清單
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const page = (s: Setup, q = 'gate=0') => html(s.pinia, AdultSceneScreen, {}, `/scene?${q}`)
const act = async (s: Setup, input: SceneInput) => {
  const r = await s.e.scene.act(input)
  expect(r.reason).toBeUndefined()
  expect(r.status).toBe('applied')
}
/** 從某個屬性開始，到那個區塊結束的 HTML（粗略：取到下一個同層的 </div> 或 </section>） */
const block = (h: string, attr: string, end = '</div>'): string => {
  const i = h.indexOf(attr)
  return i < 0 ? '' : h.slice(h.lastIndexOf('<', i), h.indexOf(end, i) + end.length)
}
const count = (h: string, needle: string): number => h.split(needle).length - 1

describe('不變式 2745：中間的「還沒有碰到彼此」', () => {
  it('開場（引擎的 contact 是 false）中間有 data-contact「還沒有碰到彼此」；撫摸之後拿掉', async () => {
    const s = await setup()
    expect(s.e.scene.view()!.contact).toBe(false)
    let h = await page(s)
    expect(h).toContain('data-contact')
    expect(text(block(h, 'data-contact', '</p>'))).toContain('還沒有碰到彼此')
    // 在中間那一欄（體位與契合那一欄）裡
    const mid = h.slice(h.indexOf('class="mid"'), h.indexOf('class="others"'))
    expect(mid).toContain('data-contact')
    await act(s, { kind: 'skill', id: 'basic_touch' } as SceneInput)
    expect(s.e.scene.view()!.contact).toBe(true)
    h = await page(s)
    expect(h).not.toContain('data-contact')
  })

  it('沒有連接時的空白說明不提說話（說話不算接觸）：精簡版與完整版都是「先用撫摸、親吻……碰到對方」', async () => {
    const simple = await setup()
    let h = await page(simple)
    const links = h.slice(h.indexOf('data-links'), h.indexOf('</section>', h.indexOf('data-links')))
    expect(text(links)).toContain('撫摸')
    expect(text(links)).not.toContain('說話')
    const full = await setup({ mode: 'full' })
    h = await page(full)
    const fl = h.slice(h.indexOf('data-links'), h.indexOf('</section>', h.indexOf('data-links')))
    expect(text(fl)).toContain('撫摸')
    expect(text(fl)).not.toContain('說話')
  })
})

describe('不變式 2745：基本接觸排在行動列最前面', () => {
  it('三個基本接觸各一顆（data-basic，照引擎的順序），在一般的行動前面，標「基本」，花費是引擎的', async () => {
    const s = await setup()
    const o = s.e.scene.options()!
    expect(o.basics.map((b) => b.id)).toEqual(['basic_touch', 'basic_kiss', 'basic_press'])
    const h = await page(s)
    const at = (id: string) => h.indexOf(`data-basic="${id}"`)
    expect(at('basic_touch')).toBeGreaterThan(0)
    expect(at('basic_touch')).toBeLessThan(at('basic_kiss'))
    expect(at('basic_kiss')).toBeLessThan(at('basic_press'))
    expect(at('basic_press')).toBeLessThan(h.indexOf('data-act="dominate"'))
    const row = h.slice(h.indexOf('data-basics'), h.indexOf('data-act="dominate"'))
    expect(text(row)).toContain('基本')
    for (const b of o.basics) {
      const t = block(h, `data-basic="${b.id}"`, '</button>')
      expect(text(t)).toContain(b.name)
      expect(text(t)).toContain(`${b.ap} 點`)
    }
    // 一般的行動照舊（數字鍵對應的那一排不含基本接觸）
    for (const a of o.actions.filter((x) => x.id !== 'gear')) expect(h).toContain(`data-act="${a.id}"`)
  })

  it('未接觸時預設選中撫摸：撫摸那一顆是選中的樣子，預覽是撫摸的；主導灰掉、原因是引擎那一句', async () => {
    const s = await setup()
    const h = await page(s)
    expect(attrOf(tagOf(h, 'data-basic="basic_touch"'), 'class') ?? '').toMatch(/(^|\s)on(\s|$)/)
    expect(attrOf(tagOf(h, 'data-act="dominate"'), 'class') ?? '').not.toMatch(/(^|\s)on(\s|$)/)
    const pv = block(h, 'data-preview')
    expect(text(pv)).toContain('撫摸')
    const dom = tagOf(h, 'data-act="dominate"')
    expect(dom).toContain('is-unavailable')
    expect(attrOf(dom, 'title')).toContain('還沒有碰到彼此')
  })

  it('預設選哪一個是 lib 的純函式 defaultAction(view, opts)：未接觸是第一個做得到的基本接觸；已接觸是主導', async () => {
    const s = await setup()
    const defaultAction = (sceneViewLib as unknown as { defaultAction: (v: unknown, o: unknown) => string }).defaultAction
    expect(typeof defaultAction).toBe('function')
    expect(defaultAction(s.e.scene.view(), s.e.scene.options())).toBe('basic_touch')
    await act(s, { kind: 'skill', id: 'basic_touch' } as SceneInput)
    expect(defaultAction(s.e.scene.view(), s.e.scene.options())).toBe('dominate')
  })

  it('做不到的基本接觸灰掉，title 是引擎的原因（行動點不夠的貼上去）', async () => {
    const s = await setup()
    await act(s, { kind: 'skill', id: 'basic_touch' } as SceneInput)
    await act(s, { kind: 'skill', id: 'basic_kiss' } as SceneInput)
    // 夾具的行動點是 7（不是 4）：用克制把行動點花到不夠貼上去（2 點）為止
    for (let i = 0; i < 6 && s.e.scene.options()!.basics.find((b) => b.id === 'basic_press')!.blocks.length === 0; i++) await act(s, { kind: 'restrain' })
    const press = s.e.scene.options()!.basics.find((b) => b.id === 'basic_press')!
    expect(press.blocks.length).toBeGreaterThan(0)
    const h = await page(s)
    const t = tagOf(h, 'data-basic="basic_press"')
    expect(t).toContain('is-unavailable')
    expect(attrOf(t, 'title')).toBe(press.blocks.join(''))
  })

  it('完整版：choiceOfInput 認得基本接觸的選項（畫面照它的 picks、pairs 讓玩家點部位）', async () => {
    const s = await setup({ mode: 'full' })
    const o = s.e.scene.options()!
    const c = choiceOfInput(o, { kind: 'skill', id: 'basic_touch' } as SceneInput)
    expect(c?.id).toBe('basic_touch')
    expect(c?.picks.length).toBeGreaterThan(0)
    expect(choiceOfInput(o, o.basics[1]!.input)?.id).toBe('basic_kiss')
  })

  it('單人：基本接觸只有撫摸', async () => {
    const s = await setup({ setup: { solo: true, place: '房間' } })
    const h = await page(s)
    expect(h).toContain('data-basic="basic_touch"')
    expect(h).not.toContain('data-basic="basic_kiss"')
    expect(h).not.toContain('data-basic="basic_press"')
  })
})

describe('不變式 2745：多人每個人的卡寫「還沒碰到」', () => {
  it('三個人一圈：兩張對象卡都寫還沒碰到（data-no-contact="<id>"）；碰了安之後剩貝一張', async () => {
    const s = await setup({ mode: 'full', setup: TRIO, people: [BEA] })
    let h = await page(s)
    expect(count(h, 'data-no-contact')).toBe(2)
    expect(h).toContain('data-no-contact="npc_ann"')
    expect(h).toContain('data-no-contact="npc_bea"')
    const o = s.e.scene.options('npc_ann')!
    const touch = o.basics.find((b) => b.id === 'basic_touch')!
    const p = touch.pairs.find((x) => x.blocks.length === 0)!
    await act(s, { kind: 'skill', id: 'basic_touch', target: 'npc_ann', pick: { my_part: p.my_part, their_part: p.their_part } } as SceneInput)
    expect(s.e.scene.view()!.pairs.npc_ann!.contact).toBe(true)
    h = await page(s)
    expect(count(h, 'data-no-contact')).toBe(1)
    expect(h).toContain('data-no-contact="npc_bea"')
    expect(text(block(h, 'data-no-contact="npc_bea"', '</span>'))).toContain('還沒碰到')
  })
})
