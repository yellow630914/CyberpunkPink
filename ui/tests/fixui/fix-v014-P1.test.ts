// fix-v014 P1：手機版面的判斷只有一處（M1）；瀏覽器的返回鍵只關最上面那個視窗、在遊戲裡就留在遊戲（M2）；換分頁的位置與清單、詳情上下排時把詳情捲進畫面（M3）。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { nextTick, ref } from 'vue'
import { BREAKPOINTS, bpMedia, expandMedia } from '../../src/lib/breakpoints'
import { anyOpen, backStep, createBackGuard, type BackView } from '../../src/lib/backGuard'
import { latestTop, useMobileTabs, type LogHandle } from '../../src/lib/useMobileTabs'
import { isStacked, revealDetail } from '../../src/lib/revealDetail'

const src = (p: string): string => readFileSync(`src/${p}`, 'utf8')
const styles = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.css'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
afterEach(() => vi.unstubAllGlobals())

describe('M1 手機版面的判斷只有一處', () => {
  it('樣式用到的名字都有定義、都換得成條件', () => {
    const bad: string[] = []
    let n = 0
    for (const [f, s] of Object.entries(styles)) for (const m of s.matchAll(/@media ([^{]*--bp-[^{]*)\{/g)) { n++; if (expandMedia(m[1]!).includes('--bp-')) bad.push(`${f}: ${m[1]}`) }
    expect(n).toBeGreaterThan(20)
    expect(bad).toEqual([])
  })
  it('手機版面含矮的觸控畫面（橫放）；戰鬥用自己的斷點，樣式與 useBattle 同一個名字', () => {
    expect(BREAKPOINTS['--bp-phone']).toBe('(max-width: 720px), (max-height: 500px) and (pointer: coarse)')
    const rule = { params: '(--bp-phone)' }
    bpMedia.AtRule.media(rule)
    expect(rule.params).toBe(BREAKPOINTS['--bp-phone'])
    expect(src('styles/battle.css')).toContain('@media (--bp-battle-phone)')
    expect(src('lib/useBattle.ts')).toContain("mediaOf('--bp-battle-phone')")
    for (const f of ['screens/MainScreen.vue', 'screens/SubnetScreen.vue', 'screens/SiteScreen.vue', 'components/StatusBar.vue', 'components/GridMap.vue', 'components/Dialog.vue']) { expect(src(f), f).toContain('--bp-phone'); expect(src(f), f).not.toMatch(/@media[^{]*max-width: 7\d\dpx/) }
  })
})

const view = (o: Partial<BackView> = {}): BackView => ({ asking: false, layers: [], menuOpen: false, top: null, path: '/', inGame: true, ...o })

/** 假的瀏覽器歷史：go 是非同步的，和真的一樣走 popstate（捕獲、可停止傳遞） */
function browser() {
  const list: Array<{ state: unknown; url: string }> = [{ state: null, url: 'about:blank' }, { state: { position: 0 }, url: '#/title' }]
  let at = 1
  const on: Record<string, Array<(e: unknown) => void>> = {}
  const passed: string[] = []
  const move = (n: number): void => {
    const to = at + n
    if (to < 0 || to >= list.length) return
    at = to
    let stop = false
    for (const f of on.popstate ?? []) f({ state: list[at]!.state, stopImmediatePropagation: () => { stop = true } })
    if (!stop) passed.push(list[at]!.url)
  }
  const history = {
    get state() { return list[at]!.state },
    pushState: (state: unknown, _t: string, url: string) => { list.splice(at + 1); list.push({ state, url }); at++ },
    replaceState: (state: unknown, _t: string, url: string) => { list[at] = { state, url } },
    go: (n: number) => { setTimeout(() => move(n), 0) },
  }
  const win = { history, get location() { return { href: list[at]!.url } }, addEventListener: (t: string, f: (e: unknown) => void) => (on[t] ??= []).push(f), removeEventListener: () => {}, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }
  return {
    win: win as unknown as Window, passed, back: () => move(-1), forward: () => move(1), touch: () => { for (const f of on.pointerup ?? []) f({ isTrusted: true }) },
    /** router 的換頁：push 或 replace 之後 position 變 */
    nav: (url: string, how: 'push' | 'replace' = 'push') => { const p = (list[at]!.state as { position: number }).position; if (how === 'push') history.pushState({ position: p + 1 }, '', url); else history.replaceState({ ...(list[at]!.state as object), position: p }, '', url) },
    get url() { return list[at]!.url }, get level() { return (list[at]!.state as { cppBack?: number } | null)?.cppBack ?? 0 },
  }
}
const later = (): Promise<void> => new Promise((r) => setTimeout(r, 5))

describe('M2 瀏覽器的返回鍵', () => {
  it('一步要做什麼：只關最上面那個；鎖住的視窗、指南留在原地；沒有視窗時在遊戲裡就留著', () => {
    expect(backStep(view({ asking: true, layers: [{ locked: true }], top: 'bag' }))).toBe('close')
    expect(backStep(view({ layers: [{ locked: false }, { locked: true }], top: 'bag' }))).toBe('stay')
    expect(backStep(view({ layers: [{ locked: false }] }))).toBe('close')
    expect(backStep(view({ menuOpen: true }))).toBe('close')
    expect(backStep(view({ top: 'bag' }))).toBe('close')
    expect(backStep(view({ top: 'guide' }))).toBe('stay')
    expect(backStep(view())).toBe('stay')
    expect(backStep(view({ path: '/combat' }))).toBe('stay')
    expect(backStep(view({ path: '/commission' }))).toBe('home')
    expect(backStep(view({ path: '/title', inGame: false }))).toBe('leave')
    expect(anyOpen(view())).toBe(false)
  })

  it('遊戲裡：兩層視窗一次關一層，關完再按多少次都留在遊戲，router 完全不知道', async () => {
    const b = browser(), stack = ['bag', 'craft'], g = createBackGuard(b.win)
    b.nav('#/')
    g.connect({ view: () => view({ top: stack[stack.length - 1] ?? null }), run: () => { stack.pop() } })
    b.back(); expect(stack).toEqual(['bag'])
    b.back(); expect(stack).toEqual([])
    for (let i = 0; i < 12; i++) { b.back(); await later(); expect(b.url).toBe('#/') }
    b.forward()
    expect(b.url).toBe('#/')
    expect(b.passed).toEqual([])
  })

  it('標題的視窗用畫面上的按鈕關掉：歷史跟著收，下一次返回離開標題，不是空的一層', async () => {
    const b = browser(), g = createBackGuard(b.win)
    let top: string | null = null
    g.connect({ view: () => view({ path: '/title', inGame: false, top }), run: () => { top = null } })
    expect(b.level).toBe(0)
    top = 'settings'; g.changed(); await later()
    expect(b.level).toBeGreaterThan(0)
    top = null; g.changed(); await later()
    expect([b.url, b.level]).toEqual(['#/title', 0])
    top = 'settings'; g.changed(); await later()
    b.back(); g.changed(); await later()
    expect([top, b.url, b.level]).toEqual([null, '#/title', 0])
    expect(b.passed).toEqual([])
    b.back()
    expect(b.url).toBe('about:blank')
  })

  it('換頁之後退到舊的那一筆：畫面留在現在這一頁，那一筆改成現在的網址', async () => {
    const b = browser(), g = createBackGuard(b.win)
    let path = '/'
    b.nav('#/')
    g.connect({ view: () => view({ path }), run: () => {} })
    await g.before(); path = '/subnet'; b.nav('#/subnet'); g.after()
    for (let i = 0; i < 8; i++) { b.back(); expect(b.url).toBe('#/subnet') }
    expect(b.passed).toEqual([])
  })

  it('沒有東西要攔時照 router 的；玩家碰過畫面才把用掉的幾層補滿', async () => {
    const b = browser(), g = createBackGuard(b.win)
    let v = view({ path: '/newgame', inGame: false })
    b.nav('#/newgame')
    g.connect({ view: () => v, run: () => {} })
    b.back()
    expect(b.passed).toEqual(['#/title'])
    v = view(); await g.before(); b.nav('#/', 'replace'); g.after()
    const full = b.level
    b.back(); expect(b.level).toBe(full - 1)
    b.touch(); expect(b.level).toBe(full)
  })

  it('接線：守衛比 router 先接 popstate；開局、讀檔的換頁用 replace；工具列的「更多」也算一層', () => {
    const r = src('router.ts')
    expect(r.indexOf('createBackGuard(window)')).toBeLessThan(r.indexOf('createRouter({'))
    for (const f of ['screens/TitleScreen.vue', 'screens/NewGameScreen.vue']) { expect(src(f), f).toContain("router.replace('/')"); expect(src(f), f).not.toContain("router.push('/')") }
    expect(src('dialogs/SaveDialog.vue')).toContain('router.replace(to)')
    expect(src('components/ToolRow.vue')).toContain('ui.addLayer(')
  })
})

describe('M3 分頁與捲動', () => {
  it('換分頁回到頂端；「紀錄」落在最新，翻到一半離開的留在原處，再點一次回最新', async () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => { f(); return 1 })
    const el = { scrollTop: 300, scrollHeight: 2000, querySelector: () => null }
    let atLatest = true
    const log: LogHandle = { revealLatest: () => {}, resume: () => { if (!atLatest) el.scrollTop = 700; return atLatest } }
    const t = useMobileTabs('map', ref(el as unknown as HTMLElement), ref(log))
    const settle = async (): Promise<void> => { await nextTick(); await nextTick() }
    t.pick('here'); await settle(); expect(el.scrollTop).toBe(0)
    t.pick('log'); await settle(); expect(el.scrollTop).toBe(2000)
    atLatest = false; t.pick('map'); await settle(); expect(el.scrollTop).toBe(0)
    t.pick('log'); await settle(); expect(el.scrollTop).toBe(700)
    t.pick('log'); await settle(); expect(el.scrollTop).toBe(2000)
    expect(latestTop('newTop', 2000)).toBe(0)
  })
  it('清單與詳情上下排時點一項才捲；左右排時不動', async () => {
    const box = (left: number, right: number) => { const scrollIntoView = vi.fn(); return { el: { getBoundingClientRect: () => ({ left, right }), scrollIntoView, querySelector: () => null } as unknown as HTMLElement, scrollIntoView } }
    expect(isStacked({ right: 380 }, { left: 10 })).toBe(true)
    const list = box(10, 380), below = box(10, 380), beside = box(392, 700)
    await revealDetail(list.el, () => below.el); expect(below.scrollIntoView).toHaveBeenCalledTimes(1)
    await revealDetail(list.el, () => beside.el); expect(beside.scrollIntoView).not.toHaveBeenCalled()
  })
  it('接線：方向鈕走一步不跳分頁；擺家具、潛入、走到遭遇旁跳到做得到下一步的分頁', () => {
    const main = src('screens/MainScreen.vue'), sub = src('screens/SubnetScreen.vue')
    for (const s of [main, sub]) { const step = s.match(/(?:function|const) onStep\b[^\n]*/)![0]; expect(step).not.toContain('mobileTab') }
    expect(main).toContain('hb.placing')
    expect(main).toContain('hb.arrived')
    expect(sub).toContain('view.value?.near')
    for (const f of ['ShopDialog', 'BagDialog', 'DyeDialog', 'ClinicDialog']) expect(src(`dialogs/${f}.vue`), f).toContain('data-reveal')
    for (const f of ['components/AbilityTreeView.vue', 'dialogs/RelationsDialog.vue']) expect(src(f), f).toContain('revealDetail(')
    expect(src('screens/CommissionScreen.vue')).toContain('window.scrollTo(0, 0)')
  })
})
