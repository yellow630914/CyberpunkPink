// 驗收測試：dev/work/M6-ui-evergleam.md（cpp-ui）。永晝園的畫面：園門、四層的抬頭、沉溺條、留一會兒、離開時的帳、出口鈴、原點的散場、開播被擋、示意模式。
// 引擎用真的（示意世界包的門町群落、前庭、兩個園區、原點、碎片）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；
// 「點按鈕」就是呼叫 store 的 evergleam／net／colony 動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { DIVE_SHOP } from '../../src/data/demo/net'
import { EVERGLEAM_DEMO_FOES } from '../../src/data/demo'
import SubnetScreen from '../../src/screens/SubnetScreen.vue'
import OutsideScreen from '../../src/screens/OutsideScreen.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: ['/', '/subnet', '/outside'].map((path) => ({ path, component: { render: () => null } })) })
async function render(pinia: Pinia, comp: Component, path = '/outside'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

async function setup(demo: { sink?: boolean } = { sink: true }, seed = 5): Promise<{ pinia: Pinia; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true, ...demo } })).toEqual([])
  e.setAi({ useAi: false })
  return { pinia, e }
}

type Sheet = { id: string; cells?: Array<{ id: string; mark: string; at: [number, number] }> }
type Inst = { ext?: { net?: { foes?: Record<string, Record<string, { done?: boolean }>> } & Record<string, unknown> } & Record<string, unknown>; gen?: { map: { sheets: Sheet[] } } }
type St = { maps: { at: { map: string; sheet: string; x: number; y: number }; instances: Record<string, Inst> } }
const st = (e: Eng) => e.state as unknown as St
const inst = (e: Eng): Inst => st(e).maps.instances[st(e).maps.at.map]!
const sheetNow = (e: Eng): Sheet => inst(e).gen!.map.sheets.find((s) => s.id === st(e).maps.at.sheet)!
const cells = (e: Eng, mark: string) => (sheetNow(e).cells ?? []).filter((c) => c.mark === mark)
const commit = (e: Eng, changes: unknown[], action = 'evergleam.test') => expect(e.commit({ summary: '測試', action, changes: changes as never })).toBeNull()

/** 去門町：潛入 → 深海海域走完 → 去群落（和 M6-ui-outside 的測試同一條路） */
async function toColony(e: Eng): Promise<void> {
  const shop = e.world.entry<{ block: string; facility: string }>('shop', DIVE_SHOP)!
  expect((await e.world.arrive(shop.block, shop.facility)).status).toBe('applied')
  expect((await e.dive.enter()).status).toBe('applied')
  const run = { id: 'd1', since: 0, depth: 1, seas: ['sea_tether'], sea: 'sea_tether', state: 'calm', layer: 2, boss: null, float1: false, seed: 7, pending: 'current' }
  commit(e, [{ op: 'ext', key: 'deep', value: { seq: 1, run } }], 'deep.test')
  const r = await e.deep.use('deep.colony')
  expect(r.status, r.reason).toBe('applied')
}
const walkTo = (e: Eng, at: [number, number]) => { console.log('DBG', JSON.stringify(st(e).maps.at), JSON.stringify(at), JSON.stringify((e.state as any).battle?.origin), (e.state as any).reports.at(-1)?.action) }
const walkTo0 = (e: Eng, at: [number, number]) => expect(e.net.walk(at)).toMatchObject({ ok: true })
const doorAt = (e: Eng): [number, number] => e.colony.view()!.doors[0]!.at
const idsHere = (e: Eng): string[] => (e.net.grid()?.here.uses ?? []).map((u) => u.id)

/** 標記都處理過了（這一層守著的遭遇當作打完）：畫面測試不重打每一場；打贏的結算是引擎的 */
function clearFoes(e: Eng): void {
  const i = inst(e)
  const net = i.ext!.net!
  const foes = { ...(net.foes ?? {}) }
  const sheet = st(e).maps.at.sheet
  foes[sheet] = { ...(foes[sheet] ?? {}) }
  for (const id of Object.keys(foes[sheet]!)) foes[sheet]![id] = { ...foes[sheet]![id], done: true }
  commit(e, [{ op: 'map.ext', map: st(e).maps.at.map, value: { ...i.ext, net: { ...net, foes } } }])
}
/** 走到閘門（路上遇到事情會停下來：再走一次） */
function toGate(e: Eng): void {
  const g = cells(e, 'g')[0]!.at
  for (let i = 0; i < 8 && (st(e).maps.at.x !== g[0] || st(e).maps.at.y !== g[1]); i++) walkTo(e, g)
  expect([st(e).maps.at.x, st(e).maps.at.y]).toEqual(g)
}

beforeEach(() => setActivePinia(createPinia()))

describe('園門', () => {
  it('沉溺不夠：門關著，原因是引擎的；沉溺 65：門開著，右欄列「走進去」', async () => {
    const { e, pinia } = await setup()
    // 群落要沉溺 50 才進得去；園門要 65（沒有傾向標籤時）：先降到 50 再進
    const pc0 = e.state.pc!
    commit(e, [{ op: 'actor.track', id: pc0, track: 'sink', delta: 50 - e.state.actors[pc0]!.sink }])
    await toColony(e)
    const door = e.colony.view()!.doors[0]!
    expect(door.open).toBe(false)
    walkTo(e, doorAt(e))
    let h = await render(pinia, OutsideScreen)
    expect(h).toContain('data-door="welcome"')
    expect(idsHere(e)).not.toContain('evergleam.enter:welcome')
    if (door.note) expect(text(h)).toContain(door.note)
    // 開了：改成沉溺 65
    const pc = e.state.pc!
    commit(e, [{ op: 'actor.track', id: pc, track: 'sink', delta: 65 - e.state.actors[pc]!.sink }])
    expect(e.colony.view()!.doors[0]!.open).toBe(true)
    h = await render(pinia, OutsideScreen)
    expect(h).toContain('data-opt="evergleam.enter:welcome"')
    expect(text(h)).toContain('走進去')
  })
})

/** 從門町走進永晝園（沉溺 65） */
async function enterYard(): Promise<{ e: Eng; pinia: Pinia }> {
  const { e, pinia } = await setup()
  await toColony(e)
  walkTo(e, doorAt(e))
  const r = await e.evergleam.use('evergleam.enter:welcome')
  expect(r.status, r.reason).toBe('applied')
  return { e, pinia }
}

describe('走完一趟', () => {
  it('前庭 → 歡迎回來廳（抬頭的給與取）→ 離開時的帳（未選完不能往下）→ 湯屋 → 出口鈴不在 → 原點', async () => {
    const { e, pinia } = await enterYard()
    // 前庭：抬頭、沉溺條在地圖之前（畫面正中）、出口鈴在
    let v = e.evergleam.view()
    expect(v).toMatchObject({ active: true, layer: 1, bell: true })
    let h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-evergleam-head')
    expect(text(h)).toContain(`第 1／4 層・${v.layerName}`)
    expect(text(h)).toContain(v.line!)
    expect(h).toContain('data-ev-bell')
    expect(h).toContain('data-sink-strip')
    expect(h.indexOf('data-sink-strip')).toBeLessThan(h.indexOf('的子網圖'))
    expect(h).not.toContain('data-trace-panel')
    // 往下：前庭 → 歡迎回來廳
    clearFoes(e)
    toGate(e)
    const d0 = await e.net.descend()
    expect(d0.status, d0.reason).toBe('applied')
    v = e.evergleam.view()
    expect(v).toMatchObject({ layer: 2, zone: 'welcome', bell: true })
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(text(h)).toContain('第 2／4 層・歡迎回來廳')
    expect(text(h)).toContain(v.line!)
    expect(v.line).toContain('給——')
    expect(v.line).toContain('取——')
    // 離開時的帳：記一筆（這一層拿到的沉積）；走到閘門：列出「交出那一件」與「沉溺 +2」，往下一層灰掉
    clearFoes(e)
    const ev = (e.state.ext as unknown as { evergleam: Record<string, unknown> & { run: Record<string, unknown> } }).evergleam
    commit(e, [{ op: 'item', id: 'it_demo_ev_yarn', qty: 1 }, { op: 'ext', key: 'evergleam', value: { ...ev, run: { ...ev.run, toll: [{ item: 'it_demo_ev_yarn' }] } } }])
    toGate(e)
    expect(e.evergleam.view().toll).toHaveLength(1)
    const uses = e.net.grid()!.here.uses.map((u) => u.id)
    expect(uses).toEqual(expect.arrayContaining(['evergleam.toll:item', 'evergleam.toll:sink']))
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-ev-toll')
    expect(text(h)).toContain('暖毯的線頭')
    expect(h).toContain('data-opt="evergleam.toll:item"')
    expect(h).toMatch(/data-opt="descend"[^>]*aria-disabled="true"/)
    expect((await e.net.descend()).status).toBe('refused')
    // 選「沉溺 +2」結清：沉溺是引擎加的
    const before = e.state.actors[e.state.pc!]!.sink
    expect((await e.evergleam.use('evergleam.toll:sink')).status).toBe('applied')
    expect(e.state.actors[e.state.pc!]!.sink).toBe(before + 2)
    expect(e.evergleam.view().toll).toHaveLength(0)
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).not.toMatch(/data-opt="descend"[^>]*aria-disabled="true"/)
    expect((await e.net.descend()).status).toBe('applied')
    // 湯屋：出口鈴不在
    v = e.evergleam.view()
    expect(v).toMatchObject({ layer: 3, zone: 'bath', bell: false })
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(text(h)).toContain('第 3／4 層・湯屋')
    expect(h).toContain('data-ev-bell-none')
    expect(h).not.toContain('data-ev-bell>')
    // 原點
    clearFoes(e)
    toGate(e)
    expect((await e.net.descend()).status).toBe('applied')
    v = e.evergleam.view()
    expect(v).toMatchObject({ layer: 4 })
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(text(h)).toContain('第 4／4 層')
    expect(h).toContain('data-ev-origin')
    expect(EVERGLEAM_DEMO_FOES.origin).toBeTruthy()
  })
})
