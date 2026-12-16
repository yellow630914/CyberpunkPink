// 驗收測試：dev/work/M7-ui-gridmap-viewport.md（cpp-ui）。主畫面的街區圖是固定視窗、跟著主角捲動；完整地圖（放大）已取消（FIX-ui-3 0j）。
// GridMap 用 Vue 的伺服器端渲染轉成 HTML 數格子（沒有瀏覽器）；引擎用真的（正式世界）；沒給 viewport 的地圖行為不變。

import { existsSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { keyAction, SHORTCUTS, type KeyContext } from '../../src/lib/keys'
import { fitSpan } from '../../src/lib/mapViewport'
import GridMap from '../../src/components/GridMap.vue'
import MainScreen from '../../src/screens/MainScreen.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
const mapHtml = (props: Record<string, unknown>) => {
  const app = createSSRApp(GridMap, { cell: () => ({ kind: 'street' }), label: '測', pad: false, ...props })
  app.use(createPinia())
  return renderToString(app).then(clean)
}
const cellsOf = (h: string) => [...h.matchAll(/data-x="(\d+)" data-y="(\d+)"/g)].map(m => ({ x: Number(m[1]), y: Number(m[2]) }))
const origin = (h: string) => h.match(/data-viewport="(\d+),(\d+),(\d+),(\d+)"/)?.slice(1).map(Number) as [number, number, number, number]
const BIG = { w: 40, h: 30, viewport: { w: 15, h: 11 } }

beforeEach(() => setActivePinia(createPinia()))

describe('GridMap 固定視窗', () => {
  it('地圖比視窗大：只畫視窗內的格子（外面多一圈給捲動），座標仍是整張地圖的座標', async () => {
    const h = await mapHtml({ ...BIG, center: { x: 20, y: 15 } })
    expect(origin(h)).toEqual([13, 10, 15, 11])
    const cs = cellsOf(h)
    // 視窗 15 × 11 外加四邊各一圈 = 17 × 13
    expect(cs.length).toBe(17 * 13)
    expect(Math.min(...cs.map(c => c.x))).toBe(12)
    expect(Math.max(...cs.map(c => c.x))).toBe(28)
    expect(Math.min(...cs.map(c => c.y))).toBe(9)
    expect(Math.max(...cs.map(c => c.y))).toBe(21)
    expect(cs.length).toBeLessThan(BIG.w * BIG.h)
  })
  it('主角移動：視窗的原點跟著變，主角在中間；靠邊夾住貼邊不留空白', async () => {
    expect(origin(await mapHtml({ ...BIG, center: { x: 20, y: 15 } }))).toEqual([13, 10, 15, 11])
    expect(origin(await mapHtml({ ...BIG, center: { x: 21, y: 15 } }))).toEqual([14, 10, 15, 11])
    expect(origin(await mapHtml({ ...BIG, center: { x: 20, y: 16 } }))).toEqual([13, 11, 15, 11])
    expect(origin(await mapHtml({ ...BIG, center: { x: 0, y: 0 } }))).toEqual([0, 0, 15, 11])
    expect(origin(await mapHtml({ ...BIG, center: { x: 39, y: 29 } }))).toEqual([25, 19, 15, 11])
    expect(origin(await mapHtml({ ...BIG, center: { x: 3, y: 29 } }))).toEqual([0, 19, 15, 11])
    // 邊上的視窗只多畫朝內的那一圈
    const edge = cellsOf(await mapHtml({ ...BIG, center: { x: 0, y: 0 } }))
    expect(edge.length).toBe(16 * 12)
    expect(Math.min(...edge.map(c => c.x))).toBe(0)
  })
  it('主角的棋子畫在視窗裡；離開視窗範圍的人不畫', async () => {
    const tokens = [{ id: 'me', x: 20, y: 15, label: '我', kind: 'me' as const }, { id: 'far', x: 2, y: 2, label: '遠', kind: 'ally' as const }, { id: 'near', x: 22, y: 16, label: '近', kind: 'ally' as const }]
    const h = await mapHtml({ ...BIG, center: { x: 20, y: 15 }, tokens })
    expect(h).toContain('aria-label="我"')
    expect(h).toContain('aria-label="近"')
    expect(h).not.toContain('aria-label="遠"')
    // 棋子位置是相對視窗原點的格數：我在原點右 7、下 5 格（0dj：位置改用 transform 平移自己寬高的幾倍，一格寬 1 / 15）
    expect(h).toContain(`width:${(1 / 15) * 100}%`)
    expect(h).toContain('transform:translate(700%, 500%)')
  })
  it('地圖比視窗小：整張照原樣畫（不裁、不放大）；一邊小一邊大各自處理', async () => {
    const small = await mapHtml({ w: 13, h: 9, viewport: { w: 15, h: 11 }, center: { x: 6, y: 4 } })
    expect(cellsOf(small).length).toBe(13 * 9)
    expect(origin(small)).toEqual([0, 0, 13, 9])
    const tall = await mapHtml({ w: 10, h: 30, viewport: { w: 15, h: 11 }, center: { x: 5, y: 29 } })
    expect(origin(tall)).toEqual([0, 19, 10, 11])
  })
  it('沒給 viewport：整張照舊，沒有視窗標記（家園、子網、地點、委託不受影響）', async () => {
    const h = await mapHtml({ w: 40, h: 30 })
    expect(cellsOf(h).length).toBe(1200)
    expect(h).not.toContain('data-viewport')
    expect(h).not.toContain('class="gm vp"')
  })
  it('只有視窗有動畫：視窗模式的格子（整層平移）與棋子用同一個 transition，秒數都是 --dur-fast（base.css 在 prefers-reduced-motion 時把它設成 0）', async () => {
    const src = (await import('../../src/components/GridMap.vue?raw')).default
    // 0df：格子不再各自 transition left／top（捲動時每幀重算上百個元素），改成一層 transform（見 tests/fix/0df-style-recalc.test.ts）
    expect(src).toContain('.gm.vp .pan { position: absolute; left: 0; top: 0; transition: transform var(--dur-fast) linear; will-change: transform; }')
    // 0dj：棋子也改成 transform（見 tests/fix/0dj-step-queries.test.ts）
    expect(src).toContain('.tok { position: absolute; left: 0; top: 0; pointer-events: auto; border: 0; padding: 0; background: transparent; display: grid; place-items: center; z-index: 5; cursor: pointer; transition: transform var(--dur-fast) linear; }')
  })
})

describe('主畫面', () => {
  function start() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT })).toEqual([])
    return { e, pinia }
  }
  it('主畫面的街區圖掛視窗、跟著主角（center 是引擎的 gridView.at）；地圖按鈕還在', async () => {
    const { e, pinia } = start()
    // 正式世界開局在自己的家裡（室內沒有街區圖的按鈕）：先出門走到街上
    expect((await e.home.exit()).status).toBe('applied')
    const [gw, gh] = e.world.grid()!.size
    const h = await render(pinia, MainScreen)
    expect(h).toContain('title="區域地圖（M）"')
    expect(h).toContain('data-block-map')
    // 視窗是 11 × 8（UI-LOG-1）：街區比視窗小的那一邊整張顯示，比視窗大的那一邊只畫視窗那麼多；只大一兩格的整張顯示（0ir：不切掉最右、最下一格）
    expect(origin(h)).toEqual([0, 0, fitSpan(gw, 11), fitSpan(gh, 8)])
    expect(mainSrc).toContain(':viewport="viewport" :center="me"')
  })
  it('不變式 2727：沒有放大地圖的模式（FIX-ui-3 0j）：沒有完整地圖的按鈕、對話框與快捷鍵，Shift+M 還是城市地圖', async () => {
    const { pinia } = start()
    const h = await render(pinia, MainScreen)
    expect(h).not.toContain('data-full-map')
    expect(h).not.toContain('完整地圖')
    expect(mainSrc).not.toContain("ui.open('gridmap')")
    const MAIN: KeyContext = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true }
    expect(keyAction({ key: 'M', shiftKey: true }, MAIN)).toEqual({ type: 'city' })
    expect(SHORTCUTS.some(s => s.keys.includes('Shift+M'))).toBe(false)
    expect(existsSync(new URL('../../src/dialogs/GridMapDialog.vue', import.meta.url))).toBe(false)
  })
})
