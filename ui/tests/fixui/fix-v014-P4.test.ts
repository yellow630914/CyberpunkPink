// fix-v014 P4（dev/work/fix-v014.md）：觸控共用。40px 的點擊範圍、觸控不講鍵盤、擺家具與機甲換裝先預覽再執行、家園格子的下限、地圖字的下限。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Component } from 'vue'
import { BREAKPOINTS, isTouch, withKey } from '../../src/lib/breakpoints'
import { HOME_MIN_CELL, fitSpan, homeViewport, viewStart } from '../../src/lib/mapViewport'
import { useHomeBoard } from '../../src/lib/useHomeBoard'
import SlotsPanel from '../../src/components/garage/SlotsPanel.vue'
import { html, setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(`src/${p}`, 'utf8')
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const undo: Array<() => void> = []
afterEach(() => { while (undo.length) undo.pop()!(); vi.unstubAllGlobals() })
/** 假裝在用手指點（只有觸控那一條成立） */
const touch = () => vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === BREAKPOINTS['--bp-touch'], addEventListener() {}, removeEventListener() {} }) })
async function draw(pinia: Parameters<typeof html>[0], c: unknown, props: Any): Promise<Any> {
  const comp = c as { setup: (a: object, b: object) => Any }
  const real = comp.setup
  let p: Any | null = null
  comp.setup = (a, b) => (p = real(a, b))
  undo.push(() => { comp.setup = real })
  await html(pinia, c as Component, props)
  return p!
}

describe('觸控的判斷與按鍵的說法', () => {
  it('滑鼠：寫鍵；觸控：不寫鍵；沒有 matchMedia 照滑鼠', () => {
    expect(isTouch()).toBe(false)
    expect(withKey('擺設', 'H')).toBe('擺設（H）')
    touch()
    expect(isTouch()).toBe(true)
    expect(withKey('擺設', 'H')).toBe('擺設')
  })
  it('base.css：觸控的控制項至少 40px，鍵帽與按鍵句不顯示；別處不另寫一條觸控的條件', () => {
    const css = src('styles/base.css')
    expect(css).toMatch(/@media \(--bp-touch\)[\s\S]*min-height: 40px/)
    expect(css).toMatch(/kbd, \.kbd, \.by-key \{ display: none/)
    expect(css).not.toMatch(/\(hover: none\)/)
  })
  it('介面文字不說「滑過」「右欄」而沒有觸控的說法（世界編輯器與 AI 工坊不做手機版）', () => {
    const bad: string[] = []
    const walk = (d: string): void => {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, f.name)
        if (f.isDirectory()) { if (!/editor|workshop/i.test(f.name)) walk(p); continue }
        if (!f.name.endsWith('.vue') || /Editor|Workshop/.test(f.name)) continue
        const t = readFileSync(p, 'utf8'); const tpl = t.slice(t.indexOf('<template>'), t.lastIndexOf('</template>'))
          .replace(/<!--[\s\S]*?-->/g, '').replace(/<span class="by-key">[\s\S]*?<\/span>/g, '')
        for (const m of tpl.matchAll(/.{0,12}(?:滑過|滑鼠移|左欄|右欄).{0,12}/g)) bad.push(`${p}：${m[0]}`)
      }
    }
    walk('src')
    expect(bad).toEqual([])
  })
})

describe('家園地圖', () => {
  it('手機寬度下格子至少 32px；整張放得下就畫整張', () => {
    for (const w of [312, 342, 398, 700]) {
      const v = homeViewport(w, w * 0.75)
      expect(w / v.w - 2).toBeGreaterThanOrEqual(HOME_MIN_CELL)
    }
    expect(fitSpan(15, 10, 0)).toBe(10)
    expect(fitSpan(8, 10, 0)).toBe(8)
  })
  it('視窗跟著看的那一格，靠邊貼邊', () => {
    expect([0, 7, 14].map((x) => viewStart(x, 15, 9))).toEqual([0, 3, 6])
  })
  const board = () => {
    const { e } = setup()
    const b = useHomeBoard() as Any
    const placed: Any[] = []
    Object.assign(e.home, { place: async (r: Any) => { placed.push(r); return { status: 'applied', reports: [] } }, placeCheck: () => ({ ok: true, reasons: [] }) })
    b.startPlace({ kind: 'new', item: 'x', name: '椅子', w: 1, h: 1 })
    return { b, placed }
  }
  it('觸控：瀏覽器補的滑過不算預覽；第一下預覽，換一格再預覽，再點同一格才放', () => {
    touch()
    const { b, placed } = board()
    b.onHover({ x: 4, y: 4 }); b.onCell({ x: 4, y: 4 })
    expect(placed).toHaveLength(0)
    b.onCell({ x: 5, y: 4 })
    expect(placed).toHaveLength(0)
    b.onCell({ x: 5, y: 4 })
    expect(placed).toHaveLength(1)
  })
  it('滑鼠：照舊點一下就放', () => {
    const { b, placed } = board()
    b.onHover({ x: 4, y: 4 }); b.onCell({ x: 4, y: 4 })
    expect(placed).toHaveLength(1)
  })
})

describe('機甲換裝', () => {
  const panel = async () => {
    const { e, pinia } = setup() as Any
    const did: Array<string | null> = []
    Object.assign(e.garage, { refitChoices: () => [], refitPreview: () => null, refitBlock: () => null, refit: (_i: string, _s: string, _n: number, item: string | null) => { did.push(item); return { why: null, lines: [] } } })
    const p = await draw(pinia, SlotsPanel, { view: { id: 'm1', slots: { weapons: [], plates: [{ index: 0, item: 'old', name: '舊板' }], aux: [] } } })
    p.pick('plates', 0)
    return { p, did }
  }
  it('觸控：第一下預覽，再點同一件才換；拆下也一樣', async () => {
    touch()
    const { p, did } = await panel()
    p.look('a'); p.tap('a', null); expect(did).toEqual([])
    p.look(null); p.tap(null, null); expect(did).toEqual([])
    p.tap(null, null); expect(did).toEqual([null])
  })
  it('滑鼠：照舊點一下就換', async () => {
    const { p, did } = await panel()
    p.look('a'); p.tap('a', null); expect(did).toEqual(['a'])
  })
})
