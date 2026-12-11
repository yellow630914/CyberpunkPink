// 不變式 3229～3232（dev/work/0il-deep-sea.md 第三節）。
// 驗收測試：dev/work/0il-deep-sea.md（cpp-ui／cpp-feature）。強角色存檔（0s 做的，engine/tests/fixtures/deep-sea/）讀進畫面：
// ① 從標題讀到網內的存檔落在子網頁；主畫面在牆外時不列網內格子的動作（「通過出口」沒接上）；② 狀態列與主畫面的地點寫人在牆外的哪裡；④ 無燈海的標籤。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；引擎用真的正式包。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { useSaves } from '../../src/stores/saves'
import MainScreen from '../../src/screens/MainScreen.vue'
import OutsideScreen from '../../src/screens/OutsideScreen.vue'
import { landingPage } from '../../src/lib/landingPage'
import { netPlaceNote, netPlaceOf, type NetPlaceInput } from '../../src/lib/netPlace'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
const fixture = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../engine/tests/fixtures/deep-sea/${f}`, import.meta.url)), 'utf8')
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
async function render(pinia: Pinia, comp: Component, path = '/'): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: ['/', '/subnet', '/outside', '/title'].map((p) => ({ path: p, component: { render: () => null } })) })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
function load(name: string) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.pickWorld('formal')
  expect(useSaves().loadRaw(fixture(name))).toBeNull()
  return { pinia, e, g: useGame() }
}
/** 狀態列「區＋街區」那一格的字 */
const statusPlace = (h: string): string => text(h.match(/data-status-district[^>]*>[\s\S]*?<\/div>/)![0].replace(/^data-status-district[^>]*>/, ''))
const act = (e: ReturnType<typeof useEngine>) => ({ net: e.net.view() !== null, outside: e.outside.where() !== null, site: !!(e.sites.site() || e.sites.area()) })

beforeEach(() => setActivePinia(createPinia()))

describe('netPlaceOf：牆外的地名', () => {
  const none: NetPlaceInput = { net: null, outside: null, deep: { sea: null, layer: { index: 1, total: 2, name: '' } }, wreck: null, reef: { passage: null }, colony: null }
  it('深海的一趟：海域與層；沉船帶：船與層；其餘的子網不改（回 null）', () => {
    expect(netPlaceOf({ ...none, net: { region: { id: 'deep', name: '深海' }, layer: { index: 2, total: 2, name: '海域的中心', names: [] } }, deep: { sea: { id: 's', name: '鏡潮', axis: null }, layer: { index: 2, total: 2, name: '海域的中心' } } })).toEqual({ district: '深海', block: '鏡潮・海域的中心', page: '/subnet' })
    expect(netPlaceOf({ ...none, net: { region: { id: 'wreck', name: '沉船帶' }, layer: { index: 1, total: 4, name: '甲板', names: [] } }, wreck: { ship: '白鯨號', layer: { index: 1, total: 4, name: '甲板' } } })).toEqual({ district: '沉船帶', block: '白鯨號・甲板', page: '/subnet' })
    expect(netPlaceOf({ ...none, net: { region: { id: 'subnet', name: '子網' }, layer: { index: 1, total: 3, name: '大廳', names: [] } } })).toBeNull()
    expect(netPlaceOf(none)).toBeNull()
  })
  it('牆外的頁：過礁、海流三選一、群落與渡口', () => {
    expect(netPlaceOf({ ...none, outside: 'reef', reef: { passage: { back: false } } as never })).toEqual({ district: '暗礁', block: '通路', page: '/outside' })
    expect(netPlaceOf({ ...none, outside: 'reef', reef: { passage: { back: true } } as never })).toEqual({ district: '暗礁', block: '回程', page: '/outside' })
    expect(netPlaceOf({ ...none, outside: 'deep', deep: { sea: { id: 's', name: '鏡潮', axis: null }, layer: { index: 2, total: 2, name: '' } } })).toEqual({ district: '深海', block: '鏡潮', page: '/outside' })
    expect(netPlaceOf({ ...none, outside: 'colony', colony: { name: '無燈海', deep: true } as never })).toEqual({ district: '深海', block: '無燈海', page: '/outside' })
    expect(netPlaceOf({ ...none, outside: 'colony', colony: { name: '渡口', wall: true } as never })).toEqual({ district: '牆外', block: '渡口', page: '/outside' })
  })
  it('說明句：兩種頁各一句，都寫人在哪', () => {
    expect(netPlaceNote({ district: '深海', block: '鏡潮', page: '/subnet' })).toContain('深海・鏡潮')
    expect(netPlaceNote({ district: '牆外', block: '渡口', page: '/outside' })).toContain('牆外・渡口')
  })
})

describe('landingPage：從標題進主畫面時落在活動的頁（0il ①）', () => {
  const idle = { net: false, outside: false, site: false }
  it('只有從不在局裡的頁進主畫面才換；網內優先，其次牆外、地點', () => {
    expect(landingPage('/', '/title', { ...idle, net: true })).toBe('/subnet')
    expect(landingPage('/', '/title', { ...idle, outside: true })).toBe('/outside')
    expect(landingPage('/', '/title', { ...idle, site: true })).toBe('/site')
    expect(landingPage('/', '/newgame', { ...idle, net: true })).toBe('/subnet')
    expect(landingPage('/', '/title', idle)).toBeNull()
  })
  it('玩家從子網頁自己按「← 主畫面」不彈回去；去別的頁也不管', () => {
    expect(landingPage('/', '/subnet', { ...idle, net: true })).toBeNull()
    expect(landingPage('/', '/outside', { ...idle, outside: true })).toBeNull()
    expect(landingPage('/subnet', '/title', { ...idle, net: true })).toBeNull()
  })
})

describe('讀深海存檔（強角色・沉溺 100，站在閘門上）', () => {
  it('①：讀完人在網內，從標題進主畫面會換到子網頁', () => {
    const { e } = load('strong-sink100.json')
    expect(e.net.view()?.region.id).toBe('deep')
    expect(landingPage('/', '/title', act(e))).toBe('/subnet')
  })
  it('②：狀態列、日誌地點寫深海的海域與層，不寫潛入點「鯨落・蚌殼市的老攤」', () => {
    const { g } = load('strong-sink100.json')
    expect(g.netPlace).toEqual({ district: '深海', block: '鏡潮・海域的中心', page: '/subnet' })
    expect(g.districtName).toBe('深海')
    expect(g.blockName).toBe('鏡潮・海域的中心')
    expect(g.facility).toBeNull()
    expect(g.placeLabel).toBe('深海 · 鏡潮・海域的中心')
    expect(g.placeLabel).not.toMatch(/鯨落|老攤|內海/)
  })
  it('①②：主畫面不畫現實的街區圖、不列網內格子的動作（通過出口），地點寫深海，有回子網的鈕', async () => {
    const { pinia, e } = load('strong-sink100.json')
    expect(e.world.grid()!.here.uses.map((u) => u.id)).toEqual(['pass'])
    const h = await render(pinia, MainScreen)
    expect(h).toContain('data-in-net')
    expect(h).toContain('data-net-place')
    expect(h).toContain('data-to-net-place')
    expect(h).toContain('data-here-net')
    expect(h).not.toContain('data-block-map')
    expect(h).not.toContain('data-here=')
    const t = text(h)
    expect(t).not.toContain('通過出口')
    expect(t).toContain('深海・鏡潮・海域的中心')
    expect(t).toContain('回到子網')
    // 狀態列的地點、左欄的地圖抬頭、右欄的「地點」都不寫潛入點（日誌每一則的地點是引擎的報告記的，另一件事）
    expect(statusPlace(h)).toBe('深海鏡潮・海域的中心')
    const left = h.slice(h.indexOf('class="col left"'), h.indexOf('class="col center"'))
    const right = h.slice(h.indexOf('class="col right"'), h.indexOf('class="col mtools"'))
    for (const part of [left, right]) { expect(text(part)).not.toMatch(/鯨落|老攤/); expect(text(part)).not.toContain('通過出口') }
    expect(text(right)).toContain('地點：深海・鏡潮・海域的中心')
  })
  it('走完這一層、選「往更深處」：人在無燈海，地名寫無燈海，主畫面的鈕是回到牆外', async () => {
    const { pinia, e, g } = load('strong-sink100.json')
    expect((await e.net.use('pass')).status).toBe('applied')
    // 海域走完等著三選一：牆外的頁，地名是海域
    expect(e.outside.where()).toBe('deep')
    expect(g.netPlace).toEqual({ district: '深海', block: '鏡潮', page: '/outside' })
    expect((await e.deep.use('deep.deeper')).status).toBe('applied')
    expect(e.outside.where()).toBe('colony')
    expect(g.netPlace).toEqual({ district: '深海', block: '無燈海', page: '/outside' })
    expect(landingPage('/', '/title', act(e))).toBe('/outside')
    const h = await render(pinia, MainScreen)
    expect(h).toContain('data-net-page="/outside"')
    expect(text(h)).toContain('回到牆外')
    expect(statusPlace(h)).toBe('深海無燈海')
  })
  it('④：無燈海的標籤是「更深的地方」，不是「牆邊的渡口」；渡口才寫牆邊的渡口', async () => {
    const abyss = load('strong-sink100.json')
    await abyss.e.net.use('pass')
    await abyss.e.deep.use('deep.deeper')
    const h = await render(abyss.pinia, OutsideScreen, '/outside')
    expect(h).toContain('data-colony-deep')
    expect(h).not.toContain('data-colony-wall')
    expect(text(h)).toContain('更深的地方')
    expect(text(h)).not.toContain('牆邊的渡口')
    expect(text(h)).toContain('更深處：無燈海')
    const ferry = load('strong-sink100.json')
    await ferry.e.net.use('pass')
    await ferry.e.deep.use('deep.ferry')
    const f = await render(ferry.pinia, OutsideScreen, '/outside')
    expect(f).toContain('data-colony-wall')
    expect(f).not.toContain('data-colony-deep')
    expect(text(f)).toContain('牆邊的渡口')
  })
})

describe('讀潛入中、還沒進網內的存檔（強角色・正常沉溺）', () => {
  it('不在牆外：照常寫引擎說的所在與街區圖，不套牆外的說法', async () => {
    const { pinia, e, g } = load('strong-normal.json')
    expect(e.net.view()).toBeNull()
    expect(g.netPlace).toBeNull()
    expect(g.districtName).toBe('內海')
    expect(landingPage('/', '/title', act(e))).toBeNull()
    const h = await render(pinia, MainScreen)
    expect(h).toContain('data-block-map')
    expect(h).not.toContain('data-in-net')
  })
})
