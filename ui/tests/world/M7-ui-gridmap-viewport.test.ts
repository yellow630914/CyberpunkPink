// 驗收測試：dev/work/M7-ui-gridmap-viewport.md（cpp-ui）。主畫面的街區圖是固定視窗、跟著主角捲動；「完整地圖」對話框畫整張、點格子走過去。
// GridMap 用 Vue 的伺服器端渲染轉成 HTML 數格子（沒有瀏覽器）；引擎用真的（示意模式）；沒給 viewport 的地圖行為不變。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { keyAction, SHORTCUTS, type KeyContext } from '../../src/lib/keys'
import GridMap from '../../src/components/GridMap.vue'
import GridMapDialog from '../../src/dialogs/GridMapDialog.vue'
import DialogHost from '../../src/components/DialogHost.vue'
import MainScreen from '../../src/screens/MainScreen.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import { mountHeadless } from '../helpers/headlessMount'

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
    // 棋子位置是相對視窗原點的百分比：我在原點右 7、下 5 格
    expect(h).toContain(`left:${(7 / 15) * 100}%`)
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
  it('只有視窗有動畫：視窗模式的格子與棋子用同一個 transition，prefers-reduced-motion 時秒數是 0（--dur-fast）', async () => {
    const src = (await import('../../src/components/GridMap.vue?raw')).default
    expect(src).toContain('.gm.vp .c { position: absolute; transition: left var(--dur-fast) linear, top var(--dur-fast) linear; }')
    expect(src).toContain('.tok { position: absolute; pointer-events: auto; border: 0; padding: 0; background: transparent; display: grid; place-items: center; z-index: 5; cursor: pointer; transition: left var(--dur-fast) linear, top var(--dur-fast) linear; }')
    const base = (await import('node:fs')).readFileSync(new URL('../../src/styles/base.css', import.meta.url), 'utf-8')
    expect(base).toContain('prefers-reduced-motion: reduce) { :root { --dur-fast: 0ms')
  })
})

describe('主畫面與完整地圖', () => {
  function start() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true, quest: false } })).toEqual([])
    return { e, pinia }
  }
  it('主畫面的街區圖掛視窗、跟著主角（center 是引擎的 gridView.at）；地圖框有「完整地圖」按鈕，城市按鈕還在', async () => {
    const { e, pinia } = start()
    const [gw, gh] = e.world.grid()!.size
    const h = await render(pinia, MainScreen)
    expect(h).toContain('data-full-map')
    expect(h).toContain('完整地圖')
    expect(h).toContain('title="城市地圖（M）"')
    expect(h).toContain('data-block-map')
    // 示意街區在 15 × 11 以內時整張都在視窗裡
    if (gw <= 15 && gh <= 11) expect(origin(h)).toEqual([0, 0, gw, gh])
    expect(mainSrc).toContain(':viewport="viewport" :center="me"')
    expect(mainSrc).toContain("ui.open('gridmap')")
  })
  it('完整地圖：登記在對話框層，畫整張（比視窗大的格子也都在）、不登記成可以走的地圖', async () => {
    const { e, pinia } = start()
    const ui = useUi()
    ui.open('gridmap')
    expect(ui.top?.name).toBe('gridmap')
    const h = await render(pinia, DialogHost)
    expect(h).toContain('data-full-grid')
    const [gw, gh] = e.world.grid()!.size
    expect(cellsOf(h).length).toBe(gw * gh)
    expect(h).not.toContain('data-viewport')
    expect(h).not.toContain('class="pad"')
    expect(ui.mover).toBeNull()
  })
  it('點完整地圖的格子：走路交給引擎（同主畫面的走路），走成了就關掉對話框；走不了留著並提示引擎的原因', async () => {
    const { e, pinia } = start()
    const ui = useUi()
    const w = e.world.view()
    const [ax, ay] = e.world.grid()!.at
    const fac = w.facilities.find(f => f.at && !(f.at[0] === ax && f.at[1] === ay))!
    ui.open('gridmap')
    const id = ui.top!.id
    const h = mountHeadless(GridMapDialog, { entryId: id }, [pinia])
    const t0 = e.world.view().steps
    h.setup().onCell({ x: fac.at![0], y: fac.at![1] }, id)
    expect(e.world.grid()!.at).toEqual(fac.at)
    expect(e.world.view().steps).toBeGreaterThan(t0)
    expect(ui.stack.some(d => d.id === id)).toBe(false)
    // 牆上走不過去：對話框還在、有提示
    ui.open('gridmap')
    const id2 = ui.top!.id
    const [gw] = e.world.grid()!.size
    const before = e.world.grid()!.at
    const wall = { x: gw + 5, y: 0 }
    h.setup().onCell(wall, id2)
    expect(e.world.grid()!.at).toEqual(before)
    expect(ui.stack.some(d => d.id === id2)).toBe(true)
    expect(ui.toasts.length).toBeGreaterThan(0)
    h.unmount()
  })
  it('快捷鍵：Shift+M 開完整地圖（只在主畫面），M 還是城市地圖；設定的快捷鍵表有這一列', () => {
    const MAIN: KeyContext = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true }
    expect(keyAction({ key: 'M', shiftKey: true }, MAIN)).toEqual({ type: 'gridmap' })
    expect(keyAction({ key: 'm' }, MAIN)).toEqual({ type: 'city' })
    expect(keyAction({ key: 'M', shiftKey: true }, { ...MAIN, onMain: false })).toBeNull()
    expect(keyAction({ key: 'M', shiftKey: true }, { ...MAIN, dialogOpen: true })).toBeNull()
    expect(SHORTCUTS.some(s => s.keys.includes('Shift+M'))).toBe(true)
  })
})
