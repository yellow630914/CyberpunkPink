// fix-decisions D5：指路在網內不畫、住處裡標大門、長地名不拆「出口」；輿論戰手牌長按有說明。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useEngine } from '../../src/stores/engine'
import { entryOf } from '../../src/lib/worldView'
import WayLine from '../../src/components/WayLine.vue'
import GridMap from '../../src/components/GridMap.vue'
import { wayShut } from '../../src/lib/wayView'
import OpHand from '../../src/components/opinion/OpHand.vue'
import MainScreen from '../../src/screens/MainScreen.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
let pinia: ReturnType<typeof createPinia>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
async function render(comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)*', component: { template: '<i/>' } }] })
  await router.push('/')
  app.use(pinia).use(router)
  return renderToString(app)
}
function start() {
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return e
}
const mark = (html: string) => { const m = html.match(/data-way-mark data-wx="(\d+)" data-wy="(\d+)"/); return m ? [Number(m[1]), Number(m[2])] : null }

describe('D5 指路', () => {
  it('在自己的住處裡：有那一行，標的是大門，原因是引擎的；出門後標街上的出口', async () => {
    const e = start()
    expect(e.home.inside()).not.toBeNull()
    e.world.setDestination({ block: 'b_hive_rooftop', name: '屋頂村' })
    const html = await render(MainScreen)
    expect(html).toContain('data-way-to')
    expect(html).toContain('data-home-map')
    const door = entryOf(e.home.grid())
    expect(door).not.toBeNull()
    expect(mark(html)).toEqual(door)
    if (e.home.exitBlock()) expect(html).toContain(e.home.exitBlock()!)
  })
  it('意識在網內（身體躺在這一塊）：沒有那一行、沒有框；登出後又出現', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    e.world.setDestination({ block: 'b_hive_rooftop', name: '屋頂村' })
    const real = e.dive.view
    expect(await render(MainScreen)).toContain('data-way-to')
    const on = { ...real(), diving: true, dive: { ...(real().dive ?? {}), name: '接入艙', deck: 'own', over: null, body: { district: 'hive', block: 'b_hive_atrium' } } }
    ;(e.dive as { view: unknown }).view = () => on
    const html = await render(MainScreen)
    expect(html).not.toContain('data-way-to')
    expect(mark(html)).toBeNull()
    ;(e.dive as { view: unknown }).view = real
    expect(await render(MainScreen)).toContain('data-way-to')
  })
  it('一行：長的地名才縮，「走」「出口」在自己的格子裡不縮；整句寫在 title', async () => {
    const via = '豎井（月台市 ↔ 轉播站）'
    const html = await render(WayLine, { way: { text: `往 四號塔：走 ${via} 出口`, to: '四號塔', via, tail: ' 出口', at: null, why: null } })
    expect(html).toContain(`title="往 四號塔：走 ${via} 出口"`)
    expect(html).toMatch(/class="nm"[^>]*data-way-to/)
    expect(html).toMatch(/class="cut nm"[^>]*data-way-via|class="nm cut"[^>]*data-way-via/)
    expect(html).toMatch(/<i[^>]*>\u00a0出口<\/i>/)
  })
})

describe('指路剩下的兩處', () => {
  const seen = (cells: string[]) => (x: number, y: number) => (cells.includes(`${x},${y}`) ? 'visible' as const : 'hidden' as const)
  const at = async (way: { x: number; y: number }, fog?: (x: number, y: number) => 'visible' | 'hidden') => {
    const h = await render(GridMap, { w: 30, h: 30, cell: () => ({ kind: 'street' }), label: '圖', viewport: { w: 11, h: 9 }, center: { x: 15, y: 15 }, way, fog })
    const m = h.match(/data-way-mark[^>]*><i[^>]*>([^<]*)<\/i>/)
    const pos = h.match(/translate\((-?[\d.]+)%, ?(-?[\d.]+)%\);" data-way-mark/)
    const v = h.match(/data-viewport="(\d+),(\d+)/)!
    return m && pos ? [Number(pos[1]) / 100 + Number(v[1]), Number(pos[2]) / 100 + Number(v[2]), m[1]] : null
  }
  it('該走的那一格還沒探索：箭頭畫在離它最近的看過的格子上，黑格上沒有框；探索到了就框它', async () => {
    const known = ['15,15', '16,15', '17,15', '15,14']
    expect(await at({ x: 19, y: 15 }, seen(known))).toEqual([17, 15, '→'])
    expect(await at({ x: 15, y: 11 }, seen(known))).toEqual([15, 14, '↑'])
    // 目標在視窗外又沒探索：也不畫在邊上的黑格
    expect(await at({ x: 29, y: 15 }, seen(known))).toEqual([17, 15, '→'])
    expect(await at({ x: 19, y: 15 }, seen([...known, '19,15']))).toEqual([19, 15, ''])
  })
  it('目的地的店沒開：寫引擎的那一句（帶店名），指路照舊；開著、只指到街區就不寫', async () => {
    const e = start()
    const all = e.world.graph().blocks.flatMap((b) => e.world.blockPlaces(b.id).map((p) => ({ ...p, block: b.id })))
    const shut = all.find((p) => !p.open)!, open = all.find((p) => p.open)!
    const dest = (p: typeof shut) => ({ block: p.block, marker: p.marker, name: p.name })
    const text = `${shut.name}現在沒有開。營業時間：${shut.hours}。`
    expect(wayShut(dest(shut), e.world.blockPlaces(shut.block))).toBe(text)
    expect(wayShut(dest(open), e.world.blockPlaces(open.block))).toBeNull()
    expect(wayShut({ block: shut.block, name: '那一塊' }, e.world.blockPlaces(shut.block))).toBeNull()
    e.world.setDestination(dest(shut))
    const html = await render(MainScreen)
    expect(html).toContain(text)
    expect(html).toContain('data-way-mark')
  })
})

describe('D5 長按', () => {
  it('輿論戰手牌：出得了的牌 title 是引擎的說明，出不了的是原因', async () => {
    start()
    const card = (x: object) => ({ index: 0, id: 'c', name: '加碼', kind: 'fuel', cost: 1, text: '聲量 +3', can: true, reason: null, pick: null, fake: false, ...x })
    const html = await render(OpHand, { v: { hand: [card({}), card({ index: 1, can: false, reason: '題材不夠。' })], brought: [] }, live: true, selected: null })
    expect(html).toContain('title="聲量 +3"')
    expect(html).toContain('title="題材不夠。"')
  })
})
