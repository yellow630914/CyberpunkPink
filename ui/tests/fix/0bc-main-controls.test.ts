// 0bc：主畫面的三件事（使用者 2026-12-09）。不變式 2844～2846。
//  1. 存檔、讀檔、快速存檔、快速讀檔直接放在狀態列右上角，不藏在選單裡。
//  2. 成人場景最上面有「目前連接」：誰和誰、哪個部位接著哪個部位（讀引擎的 view，畫面不算）。
//  3. E 不會一鍵花錢：租房、付錢過橋的選項要先問「確定」。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia } from 'pinia'
import type { SceneInput } from '@engine/src/features/scene'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import StatusBar from '../../src/components/StatusBar.vue'
import { askingHere, defaultOption, pressE, runHere, type HereOption } from '../../src/lib/here'
import { useSaves } from '../../src/stores/saves'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import hereSrc from '../../src/components/HereOptions.vue?raw'
import statusSrc from '../../src/components/StatusBar.vue?raw'
import { html, setup, text } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; askingHere.value = null })

describe('0bc-1 存讀檔按鈕在右上角', () => {
  it('狀態列有四顆：存檔、讀檔、快速存檔、快速讀檔，各有 aria-label，不在選單裡', async () => {
    const s = await setup()
    const h = await html(s.pinia, StatusBar, {}, '/')
    for (const k of ['save-btn', 'load-btn', 'quicksave-btn', 'quickload-btn']) expect(h).toContain(`data-${k}`)
    for (const l of ['存檔', '讀檔', '快速存檔', '快速讀檔']) expect(h).toContain(`aria-label="${l}"`)
    expect(h).toContain('data-save-bar')
    // 四顆在選單（menu-wrap）之前，也就是右上角那一排，不是選單裡的項目
    expect(h.indexOf('data-save-bar')).toBeLessThan(h.indexOf('menu-wrap'))
  })
  it('手機版面：存讀檔那一排換行成自己一列，不撐出橫向捲動', () => {
    expect(statusSrc).toMatch(/max-width: 720px\).*flex-wrap: wrap/)
    expect(statusSrc).toMatch(/\.qs \{ order: 9; flex: 1 1 100%/)
  })
  it('快速存檔進快速格（0cf：不再是自動格）、快速讀檔讀回來；沒有快速格時說原因', async () => {
    const s = await setup()
    setActivePinia(s.pinia)
    const m = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } }
    const sv = useSaves()
    await sv.whenReady
    sv.autos.splice(0, 2, null, null)
    await sv.removeQuick()
    expect(sv.quickLoad()).toBe('還沒有快速存檔。')
    expect(await sv.quickSave()).toContain('快速存檔')
    expect(sv.quick).not.toBeNull()
    expect(sv.autos[0]).toBeNull()
    expect(sv.quickLoad()).toBeNull()
    expect(statusSrc).toContain('quickLoadWhy')
  })
  it('設定存讀檔的引擎判定中原因（judgeWhy）才擋；沒有別的存檔限制規則（建角第 10 步的存檔規則是遊戲難度，不限制存檔）', () => {
    expect(statusSrc).toContain('eng.judgeWhy')
  })
})

describe('0bc-2 成人場景的目前連接', () => {
  it('開場：寫「還沒有碰到彼此」與回合；撫摸之後寫碰到了與連著幾條、誰的哪個部位接誰的哪個部位', async () => {
    const s = await setup({ mode: 'full' })
    let h = await html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    expect(h).toContain('data-conn-bar')
    expect(h).toContain('data-conn-state="none"')
    expect(text(h.slice(h.indexOf('data-conn-bar'), h.indexOf('data-conn-bar') + 600))).toContain('還沒有碰到彼此')
    const touch = s.e.scene.options()!.basics.find((b) => b.id === 'basic_touch')!
    const p = touch.pairs.find((x) => x.blocks.length === 0)!
    const r = await s.e.scene.act({ kind: 'skill', id: 'basic_touch', pick: { my_part: p.my_part, their_part: p.their_part } } as SceneInput)
    expect(r.status).toBe('applied')
    const v = s.e.scene.view()!
    expect(v.contact).toBe(true)
    h = await html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    expect(h).toContain('data-conn-state="touch"')
    expect(h).not.toContain('data-conn-state="none"')
    const bar = text(h.slice(h.indexOf('data-conn-bar'), h.indexOf('class="stage')))
    expect(bar).toContain(`第 ${v.round} 回合`)
    expect(bar).toContain(`連著 ${v.links.length} 條`)
    expect((h.match(/data-conn-link(?!s)/g) ?? []).length).toBe(v.links.length)
    expect(v.links.length).toBeGreaterThan(0)
    // 在體位與人物卡（stage）之前，手機排版也在最上面
    expect(h.indexOf('data-conn-bar')).toBeLessThan(h.indexOf('class="stage'))
  })
  it('精簡版：寫持續效果的條數，不列部位', async () => {
    const s = await setup()
    await s.e.scene.act({ kind: 'skill', id: 'basic_touch' } as SceneInput)
    const h = await html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    expect(h).toContain('data-conn-simple')
    expect(h).not.toMatch(/data-conn-link(?!s)/)
  })
})

describe('0bc-3 E 不會一鍵花錢', () => {
  const mk = (confirm?: string): { opt: HereOption; ran: () => number } => {
    let n = 0
    return { opt: { id: 'rent:x', name: '租房', run: () => { n++ }, ...(confirm ? { confirm } : {}) }, ran: () => n }
  }
  it('預設選項帶 confirm：按 E 只問不做，確定才做', () => {
    const { opt, ran } = mk('要租嗎？')
    expect(pressE([opt])).toBeNull()
    expect(ran()).toBe(0)
    expect(askingHere.value?.id).toBe(opt.id)
    opt.run()
    expect(ran()).toBe(1)
  })
  it('不帶 confirm 的照舊直接做；做不到的還是說原因', () => {
    const { opt, ran } = mk()
    expect(pressE([opt])).toBeNull()
    expect(ran()).toBe(1)
    expect(pressE([{ ...opt, reason: '錢不夠。' }])).toBe('錢不夠。')
    expect(ran()).toBe(1)
    expect(defaultOption([opt])).toBe(opt)
  })
  it('不變式 4405：在店裡、店員旁邊時買賣排在其他服務前面（E 做第一項）；這一格自己的項目（門口的回到街上）仍最前', () => {
    expect(mainSrc).toContain('return [...mine, ...counterShop(), ...(w.value.room ? atCounter(extra, e.people.counter()) : extra)]')
    expect(mainSrc).toMatch(/function counterShop\(\)[\s\S]{0,200}if \(!c\?\.near\) return \[\]/)
  })
  it('點選項也一樣要確認', () => {
    const { opt, ran } = mk('？')
    runHere(opt)
    expect(ran()).toBe(0)
    expect(askingHere.value?.id).toBe(opt.id)
  })
  it('主畫面：租房與付錢過橋、硬闖都帶 confirm；選單畫確認列（確定與取消）', () => {
    expect(mainSrc).toMatch(/rent:\$\{l\.id\}[^\n]*confirm:/)
    expect(mainSrc).toMatch(/world\.pay:[^\n]*confirm:/)
    expect(hereSrc).toContain('data-here-yes')
    expect(hereSrc).toContain('data-here-no')
  })
})

describe('0bc-4 擺設模式下自由行動輸入框不被擠沒', () => {
  it('輸入框至少 340px、按鈕列太長就換到下面（0hd：潛入後多了按鈕，輸入框只剩 107px）', () => {
    expect(mainSrc).toMatch(/\.act \{[^}]*display: flex; flex-wrap: wrap/)
    expect(mainSrc).toMatch(/\.act > \.input \{ flex: 1 1 340px/)
    expect(mainSrc).not.toMatch(/\.act \{[^}]*grid-template-columns/)
  })
})
