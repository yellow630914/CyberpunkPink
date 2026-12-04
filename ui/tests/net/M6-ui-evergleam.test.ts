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
import { endLineOf } from '../../src/lib/evergleamView'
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
  const run = { id: 'd1', since: 0, depth: 1, seas: ['sea_1'], sea: 'sea_1', state: 'calm', layer: 2, boss: null, float1: false, seed: 7, pending: 'current' }
  commit(e, [{ op: 'ext', key: 'deep', value: { seq: 1, run } }], 'deep.test')
  const r = await e.deep.use('deep.colony')
  expect(r.status, r.reason).toBe('applied')
}
/** 打到結束（沒有任何手動操作，敵我都由 AI 走）、結算 */
async function fightOut(e: Eng): Promise<string> {
  for (let i = 0; i < 3000 && e.battleOptions()?.waiting !== 'over'; i++) if (e.battleNext({ anyone: true }).status !== 'applied') break
  expect(e.battleOptions()?.waiting).toBe('over')
  const outcome = e.state.battle?.result?.outcome ?? ''
  expect((await e.finishBattle()).status).toBe('applied')
  return outcome
}
/** 走：路上被巡邏撞上就打完（打贏為止；結算是引擎的）再走 */
async function walkTo(e: Eng, at: [number, number]): Promise<void> {
  for (let i = 0; i < 6; i++) {
    const r = e.net.walk(at)
    if (r.ok) return
    if (!e.inBattle) throw new Error(r.reason ?? "走不到。")
    expect(await fightOut(e)).toBe('win')
  }
}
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
/** 站到閘門上：直接放過去（路上有遭遇守著、有巡邏；畫面測試不重打每一場，和 M6-ui-outside 的「走到船心」一樣放人）；往下一層與結帳是引擎的 */
function toGate(e: Eng): void {
  const g = cells(e, 'g')[0]!.at
  const at = st(e).maps.at
  commit(e, [{ op: 'map.at', to: { map: at.map, sheet: at.sheet, x: g[0], y: g[1] } }])
}

/** 「這裡」的一個選項有沒有灰掉（HereOptions 的按鈕） */
const optOf = (h: string, id: string): string => h.split('<button').find((b) => b.includes(`data-opt="${id}"`)) ?? ''
const disabled = (h: string, id: string): boolean => optOf(h, id).includes('aria-disabled="true"')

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
    await walkTo(e, doorAt(e))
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
  await walkTo(e, doorAt(e))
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
    expect(optOf(h, 'descend')).not.toBe('')
    expect(disabled(h, 'descend')).toBe(true)
    expect(e.evergleam.view().tollBlock).toBeTruthy()
    expect(text(optOf(h, 'descend'))).toContain(e.evergleam.view().tollBlock!)
    expect((await e.net.descend()).status).toBe('refused')
    // 選「沉溺 +2」結清：沉溺是引擎加的
    const before = e.state.actors[e.state.pc!]!.sink
    expect((await e.evergleam.use('evergleam.toll:sink')).status).toBe('applied')
    expect(e.state.actors[e.state.pc!]!.sink).toBe(before + 2)
    expect(e.evergleam.view().toll).toHaveLength(0)
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(optOf(h, 'descend')).not.toBe('')
    expect(disabled(h, 'descend')).toBe(false)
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
    // 打贏接待員（守閘門的都處理完了）：引擎要求 netrun 收掉這一趟，報告 evergleam.end 說散場的一句
    clearFoes(e)
    v = e.evergleam.view()
    expect(v.active).toBe(false)
    expect(v.last).toMatchObject({ how: 'clear', layer: 4 })
    expect(e.net.view()).toBeNull()
    const line = endLineOf(e.state.reports.slice(-3))
    expect(line).toContain('散場')
    expect(e.state.reports.some((r) => r.action === 'evergleam.end')).toBe(true)
  })
})

/** 站到某個標記上（直接放過去；做事是引擎的） */
function standOn(e: Eng, mark: string, n = 0): void {
  const c = cells(e, mark)[n]!.at
  const at = st(e).maps.at
  commit(e, [{ op: 'map.at', to: { map: at.map, sheet: at.sheet, x: c[0], y: c[1] } }])
}
async function down(e: Eng): Promise<void> {
  clearFoes(e)
  toGate(e)
  const r = await e.net.descend()
  expect(r.status, r.reason).toBe('applied')
}

describe('休息室與出口鈴', () => {
  it('休息室：「休息」與「留一會兒」兩個選項，後者寫清楚代價；留一會兒之後沉溺 +2（引擎），同一層第二次灰掉', async () => {
    const { e, pinia } = await enterYard()
    standOn(e, 'r')
    expect(idsHere(e)).toContain('evergleam.stay')
    let h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-opt="rest"')
    expect(h).toContain('data-opt="evergleam.stay"')
    const rule = e.evergleam.stayRule()
    expect(rule.sink).toBe(2)
    expect(e.evergleam.view().stayLine).toBeTruthy()
    expect(text(optOf(h, 'evergleam.stay'))).toContain(e.evergleam.view().stayLine!)
    const pc = e.state.pc!
    const before = e.state.actors[pc]!.sink
    const r = await e.evergleam.use('evergleam.stay')
    expect(r.status, r.reason).toBe('applied')
    expect(e.state.actors[pc]!.sink - before).toBe(2)
    expect(e.evergleam.view().sinks.find((s) => s.id === pc)!.sink).toBe(before + 2)
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain(`data-sink="${pc}"`)
    expect(disabled(h, 'evergleam.stay')).toBe(true)
    const again = e.net.grid()!.here.uses.find((u) => u.id === 'evergleam.stay')!
    expect(again.block).toBeTruthy()
    expect(optOf(h, 'evergleam.stay')).toContain(again.block!)
  })

  it('出口鈴：前庭有，敲了就出來（報告 evergleam.close）；湯屋那層沒有：地圖上沒有鈴、抬頭寫沒有', async () => {
    const { e, pinia } = await enterYard()
    standOn(e, 'b')
    let h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-opt="evergleam.bell"')
    expect(disabled(h, 'evergleam.bell')).toBe(false)
    // 湯屋（第 3 層）：沒有出口鈴
    await down(e)
    await down(e)
    expect(e.evergleam.view()).toMatchObject({ layer: 3, bell: false })
    expect(cells(e, 'b')).toHaveLength(0)
    h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-ev-bell-none')
    expect(idsHere(e)).not.toContain('evergleam.bell')
    // 回到有鈴的地方敲：用另一趟
    const second = await enterYard()
    standOn(second.e, 'b')
    const r = await second.e.evergleam.use('evergleam.bell')
    expect(r.status, r.reason).toBe('applied')
    expect(second.e.evergleam.view()).toMatchObject({ active: false, last: { how: 'bell', layer: 1 } })
    expect(second.e.net.view()).toBeNull()
    expect(endLineOf(second.e.state.reports.slice(-3))).toContain('出口鈴')
  })
})

describe('開播與碎片', () => {
  it('在園裡按開播灰掉，原因是引擎的「牆外沒有訊號出去。」', async () => {
    const { e, pinia } = await enterYard()
    const pv = e.live.preview()
    expect(pv.ok).toBe(false)
    expect(pv.blocks).toContain('牆外沒有訊號出去。')
    const h = await render(pinia, SubnetScreen, '/subnet')
    expect(h).toContain('data-live-open')
    expect(optOf(h, 'x')).toBe('')
    const btn = h.split('<button').find((b) => b.includes('data-live-open')) ?? ''
    expect(btn).toContain('aria-disabled="true"')
    expect(btn).toContain('牆外沒有訊號出去。')
  })

  it('碎片的名牌與描述跟著它鎖定的目標換：守閘門的層主對主角是引擎給的那一個形象（兩個形象都是示意包寫的）', async () => {
    const { e } = await enterYard()
    await down(e)
    const f = (e.state as unknown as St).maps.at
    expect(f.sheet).toBe('l2')
    // 站到守閘門的遭遇旁邊、開戰
    const foe = cells(e, 'f').map((c) => c.id).find((id) => (inst(e).ext!.net!.foes![f.sheet]![id] as { gate?: boolean }).gate)!
    const m = cells(e, 'f').find((c) => c.id === foe)!
    const side = (inst(e).ext!.net as unknown as { graph: Record<string, { edges: Array<{ a: string; b: string; cells: Array<[number, number]> }> }> }).graph[f.sheet]!.edges.find((x) => x.a === foe || x.b === foe)!.cells.slice(-1)[0] ?? [m.at[0], m.at[1] + 1]
    const near = side as [number, number]
    commit(e, [{ op: 'map.at', to: { map: f.map, sheet: f.sheet, x: near[0], y: near[1] } }])
    const r = await e.net.use('fight', foe)
    expect(r.status, r.reason).toBe('applied')
    expect(e.inBattle).toBe(true)
    const foes = Object.values(e.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.length).toBeGreaterThan(0)
    const lord = foes.find((u) => e.curtain.unitForm(u.id)?.current.name !== undefined)
    expect(lord, '至少有一隻敵人有雙形象').toBeTruthy()
    // 守閘門的層主可能是示意包的碎片，也可能是 engine/data 的正式碎片（welcome 區）
    const names = ['披肩的人影', '織披肩的人', '披肩的女人影', '披肩的年長男聲']
    expect(names).toContain(e.curtain.unitForm(lord!.id)!.current.name)
    // 名牌讀的是 store 的 unitForm（元件掃一遍）
    const board = (await import('../../src/components/combat/BattleBoard.vue?raw')).default as string
    expect(board).toContain('engine.curtain.unitForm(id)')
    expect(board).toContain('data-nameplate')
  })
})

describe('示意模式', () => {
  it('「示意：沉溺 65」只在示意模式開著才出現；開了，主角開局的沉溺是 65；關著是不夠的', async () => {
    const src = (await import('../../src/screens/NewGameScreen.vue?raw')).default as string
    expect(src.indexOf('data-demo-sink')).toBeGreaterThan(src.indexOf('<template v-if="demoOn">'))
    expect(src).toContain('示意：沉溺 65')
    expect(src).toContain('sink: demoOn.value && demoSink.value')
    const off = await setup({ sink: false })
    expect(off.e.state.actors[off.e.state.pc!]!.sink).toBeLessThan(65)
    const on = await setup({ sink: true })
    expect(on.e.state.actors[on.e.state.pc!]!.sink).toBe(65)
  })

  it('示意包的門町有園門、兩筆碎片與一位接待員（接待員的碎片：原點、沒有流竄 AI）', async () => {
    const { e } = await setup()
    const entry = (id: string) => e.world.entry<{ fragment?: { zone: string; source: string | null; lord: boolean } }>('enemy', id)
    expect(entry(EVERGLEAM_DEMO_FOES.welcome)!.fragment).toMatchObject({ zone: 'welcome', lord: true })
    expect(entry(EVERGLEAM_DEMO_FOES.bath)!.fragment).toMatchObject({ zone: 'bath', lord: true })
    expect(entry(EVERGLEAM_DEMO_FOES.origin)!.fragment).toMatchObject({ zone: 'origin', source: null })
  })
})

describe('掃原始碼', () => {
  it('元件沒有沉溺與帳的算式（只排引擎給的欄位）', async () => {
    const files = import.meta.glob(['../../src/components/outside/*.vue', '../../src/screens/OutsideScreen.vue', '../../src/screens/SubnetScreen.vue', '../../src/lib/evergleamView.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).some((n) => n.includes('EvergleamHead.vue'))).toBe(true)
    expect(Object.keys(files).some((n) => n.includes('evergleamView.ts'))).toBe(true)
    // 永晝園的選項真的會出現的畫面（子網頁）也掃
    expect(Object.keys(files).some((n) => n.includes('SubnetScreen.vue'))).toBe(true)
    for (const [name, src] of Object.entries(files)) {
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '')
      expect(code, name).not.toMatch(/calm_at|leave_toll|battle_sink|step_sink|sink_min|door_sink|rules\./)
      expect(code, name).not.toMatch(/(?:\.|\b)(?:sink|toll|value|dc)\s*(?:\+=|-=|\+\+|--|>=|<=|>|<)\s*\d/)
      expect(code, name).not.toMatch(/\b(?:sink|toll)\s*[+\-*]\s*\d/)
    }
    const head = files['../../src/components/outside/EvergleamHead.vue'] ?? ''
    expect(head).toContain('evergleamHead(props.view)')
  })
})
