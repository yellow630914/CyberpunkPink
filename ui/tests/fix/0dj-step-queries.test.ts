// 驗收測試：dev/work/0dj-step-queries.md（畫面那一側）。走一步之後每步都重問的查詢與棋子的動畫，「結果與外觀都不能變」：
//   (1) 小隊列（partyRows）的衍生數值包在引擎的 k.passives.keepAll 裡（v0.1.8 P2 起；以前是 reuseAll，差別只在和素材、潛入共用同一份）：每一列和不包一樣（走幾步、受傷之後也一樣），被動效果真的少算。
//   (2) GridMap 的棋子：left／top 固定在左上角，位置用 transform 平移自己寬高的幾倍；視窗捲動時同一個棋子只有 transform 變；
//       transition 只動 transform（合成器做，不必每一幀重算樣式、重新排版）；停下來的位置和以前的 left／top 一樣；prefers-reduced-motion 照舊不動畫。
// 不變式 2910～2911：畫面包 reuseAll 的查詢，結果和不包完全一樣。內容用正式世界的新局。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { PassiveRegistry } from '@engine/src/core/rules/passive'
import { useEngine } from '../../src/stores/engine'
import GridMap from '../../src/components/GridMap.vue'
import gridSrc from '../../src/components/GridMap.vue?raw'
import { readFileSync } from 'node:fs'
const tokensCss = readFileSync('src/styles/tokens.css', 'utf8')
import storeSrc from '../../src/stores/engine.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const ORDER = ['east', 'south', 'west', 'north'] as const

beforeEach(() => setActivePinia(createPinia()))

// ===================================================================================================================
// (1) partyRows
// ===================================================================================================================

describe('0dj 小隊列：衍生數值包在 keepAll 裡，結果和不包一樣', () => {
  function start(seed = 5) {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed, draft: DRAFT })).toEqual([])
    e.setAi({ useAi: false })
    return e
  }
  /** 這一段裡 reuseAll 與 keepAll 都換成「直接跑 fn」 */
  function plain<T>(f: () => T): T {
    const spy = vi.spyOn(PassiveRegistry.prototype, 'reuseAll').mockImplementation(((_s: unknown, fn: () => unknown) => fn()) as never)
    const keep = vi.spyOn(PassiveRegistry.prototype, 'keepAll').mockImplementation((() => (fn: () => unknown) => fn()) as never)
    try {
      return f()
    } finally {
      spy.mockRestore()
      keep.mockRestore()
    }
  }
  const computes = () => vi.spyOn(PassiveRegistry.prototype as unknown as { compute: (...a: unknown[]) => unknown }, 'compute')

  it('同一個種子的兩局：一局包、一局不包，開局、走幾步、受傷之後每一列都一樣', () => {
    const fast = start()
    const slow = start()
    const same = () => {
      const a = fast.partyRows()
      const b = plain(() => slow.partyRows())
      expect(a.length).toBeGreaterThan(0)
      expect(a).toEqual(b)
    }
    same()
    let walked = 0
    for (let i = 0; i < 4; i++) {
      const g = fast.world.grid()!
      const d = ORDER.find((x) => g.moves[x] === null)
      if (!d) break
      expect(fast.world.walk(d).ok).toBe(true)
      expect(plain(() => slow.world.walk(d).ok)).toBe(true)
      walked++
      same()
    }
    expect(walked).toBeGreaterThan(0)
    for (const e of [fast, slow]) expect(e.commit({ summary: '受傷。', changes: [{ op: 'actor.track', id: e.state.pc!, track: 'hp', delta: -5 }] })).toBeNull()
    same()
  })

  it('被動效果真的少算（同一份狀態，包的那一局算的次數比較少）', () => {
    const fast = start()
    const slow = start()
    const spy = computes()
    fast.partyRows()
    const n = spy.mock.calls.length
    spy.mockClear()
    plain(() => slow.partyRows())
    const m = spy.mock.calls.length
    spy.mockRestore()
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(m)
  })

  it('原始碼：partyRows 用 keepAll 包住整個隊伍（同一份快照的狀態）', () => {
    const body = storeSrc.slice(storeSrc.indexOf('const partyRows = byState('))
    expect(body.slice(0, 200)).toContain('return passivesNow()(() => s.party.flatMap(')
    expect(storeSrc).toContain('const passivesNow = byState(() => game.k.passives.keepAll(game.state))')
  })
})

// ===================================================================================================================
// (2) GridMap 的棋子
// ===================================================================================================================

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const mapHtml = (props: Record<string, unknown>) => {
  const app = createSSRApp(GridMap, { cell: () => ({ kind: 'street' }), label: '測', pad: false, ...props })
  app.use(createPinia())
  return renderToString(app).then(clean)
}
const BIG = { w: 40, h: 30, viewport: { w: 15, h: 11 } }
/** 標籤是 label 的那個棋子的 style 屬性 */
const tokStyle = (h: string, label: string): string => h.match(new RegExp(`<button type="button" class="[^"]*\\btok\\b[^"]*" style="([^"]*)"[^>]*aria-label="${label}"`))?.[1] ?? ''
const pct = (style: string, prop: string): number => Number(style.match(new RegExp(`(?:^|;)${prop}:([-0-9.e]+)%`))?.[1] ?? NaN)
const shift = (style: string): [number, number] => {
  const m = style.match(/transform:translate\(([-0-9.e]+)%, ([-0-9.e]+)%\)/)
  return m ? [Number(m[1]), Number(m[2])] : [NaN, NaN]
}
const ME = (x: number, y: number) => [{ id: 'me', x, y, label: '我', kind: 'me' as const }, { id: 'mate', x: x + 1, y: y + 1, label: '伴', kind: 'ally' as const }]

describe('0dj GridMap：棋子的位置用 transform，動畫交給合成器', () => {
  it('棋子的 style 沒有 left／top，只有一格的寬高與 transform 平移', async () => {
    const h = await mapHtml({ ...BIG, center: { x: 20, y: 15 }, tokens: ME(20, 15) })
    const s = tokStyle(h, '我')
    expect(s).not.toBe('')
    expect(s).not.toMatch(/(^|;)(left|top):/)
    expect(pct(s, 'width')).toBeCloseTo((1 / 15) * 100, 9)
    expect(pct(s, 'height')).toBeCloseTo((1 / 11) * 100, 9)
    expect(shift(s)).toEqual([700, 500])
  })

  it('視窗捲動（主角往右走一格）：同一個棋子的寬高不變，只有 transform 變', async () => {
    const a = tokStyle(await mapHtml({ ...BIG, center: { x: 20, y: 15 }, tokens: ME(20, 15) }), '伴')
    const b = tokStyle(await mapHtml({ ...BIG, center: { x: 21, y: 15 }, tokens: ME(20, 15) }), '伴')
    expect(a.replace(/transform:[^;]*/, '')).toBe(b.replace(/transform:[^;]*/, ''))
    expect(shift(a)).toEqual([800, 600])
    expect(shift(b)).toEqual([700, 600])
  })

  it('停下來的位置和以前的 left／top 一樣：平移 (x − ox) 個自己的寬 = (x − ox) ÷ vw；視窗的邊、地圖比視窗小、沒給 viewport 都一樣', async () => {
    const cases: Array<{ props: Record<string, unknown>; x: number; y: number; ox: number; oy: number; vw: number; vh: number }> = [
      { props: { ...BIG, center: { x: 20, y: 15 } }, x: 22, y: 16, ox: 13, oy: 10, vw: 15, vh: 11 },
      { props: { ...BIG, center: { x: 0, y: 0 } }, x: 3, y: 2, ox: 0, oy: 0, vw: 15, vh: 11 },
      { props: { ...BIG, center: { x: 39, y: 29 } }, x: 38, y: 28, ox: 25, oy: 19, vw: 15, vh: 11 },
      { props: { w: 13, h: 9, viewport: { w: 15, h: 11 }, center: { x: 6, y: 4 } }, x: 7, y: 5, ox: 0, oy: 0, vw: 13, vh: 9 },
      { props: { w: 6, h: 4 }, x: 4, y: 2, ox: 0, oy: 0, vw: 6, vh: 4 },
    ]
    for (const c of cases) {
      const s = tokStyle(await mapHtml({ ...c.props, tokens: [{ id: 't', x: c.x, y: c.y, label: '棋', kind: 'me' }] }), '棋')
      const [tx, ty] = shift(s)
      const w = pct(s, 'width')
      const h = pct(s, 'height')
      expect(w).toBeCloseTo((1 / c.vw) * 100, 9)
      expect(h).toBeCloseTo((1 / c.vh) * 100, 9)
      // 以前：left = (x − ox) / vw × 100%、top = (y − oy) / vh × 100%
      expect((tx / 100) * w).toBeCloseTo(((c.x - c.ox) / c.vw) * 100, 9)
      expect((ty / 100) * h).toBeCloseTo(((c.y - c.oy) / c.vh) * 100, 9)
    }
  })

  it('原始碼：棋子用 tokBox；.tok 的 transition 只動 transform（不再 transition left／top）；prefers-reduced-motion 照舊不動畫', () => {
    // 0lj-A／0lj-G 之後 class="tok" 後面多了 :class 綁定，所以允許中間夾別的屬性
    expect(gridSrc).toMatch(/class="tok"[^>]*:style="tokBox\(t\.x, t\.y\)"/)
    expect(gridSrc).not.toMatch(/class="tok"[^>]*:style="box\(/)
    const tok = gridSrc.match(/\n\.tok \{([^}]*)\}/)?.[1] ?? ''
    expect(tok).toContain('left: 0; top: 0;')
    expect(tok).toContain('transition: transform var(--dur-fast) linear;')
    expect(tok).not.toMatch(/transition:[^;]*\b(left|top)\b/)
    // fx-D 把減少動態收進 motion.css／tokens.css：transition 用 --dur-fast，減少動態時該代幣歸零，元件不再自帶 media 規則
    expect(gridSrc).not.toContain('@media (prefers-reduced-motion')
    expect(tokensCss).toMatch(/data-reduce-motion="true"\][^}]*--dur-fast: 0ms/)
    // 別的 .tok 規則不碰 transform（不然會蓋掉位置）
    expect([...gridSrc.matchAll(/\.tok[^{]*\{([^}]*)\}/g)].filter((m) => /transform\s*:/.test(m[1]!))).toEqual([])
  })
})
