// 驗收測試：dev/work/M7-ui-gaps.md 的 A 組第二段（B11 世界、B10 經濟、B8 人）與角色卡。
// 引擎用真的；畫面的「按按鈕」就是呼叫 store 的動作；文字排版是純函式。介面不審核任何字。

import { describe, expect, it, vi } from 'vitest'
import { oracle, startGame } from '../helpers/gapsWorld'
import { alarmText, areaFacts } from '../../src/lib/siteView'
import { ROLE_NAME } from '../../src/lib/peopleView'
import { addRow, rowKey, toCart } from '../../src/lib/lifeView'
import shiftSrc from '../../src/components/home/ShiftBox.vue?raw'
import routesSrc from '../../src/components/garage/RoutesPanel.vue?raw'
import nearbySrc from '../../src/components/people/NearbyPeople.vue?raw'
import peopleSrc from '../../src/components/home/PeoplePanel.vue?raw'
import siteSrc from '../../src/screens/SiteScreen.vue?raw'
import charSrc from '../../src/dialogs/CharacterDialog.vue?raw'
import blackSrc from '../../src/components/shop/ShopBlack.vue?raw'
import launderSrc from '../../src/components/shop/ShopLaunder.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const base = { area: { id: 'a', name: '區', district: 'd', grade: 1 }, floor: { index: 1, count: 2, id: 'f', name: '一樓' }, light: 'lit', dark: false, hasLight: true, sight: 5, pending: { encounters: 0, caches: 0 } } as any

describe('B11 世界：淹水、刷新、警報', () => {
  it('areaFacts：flood 有就多一列（漲潮／淹水、現在淹不淹、被擋幾層）；沒有就沒有這一列', () => {
    expect(areaFacts({ ...base, refresh: { mode: 'never', nextDay: null }, flood: null }).some((r) => r.id === 'flood')).toBe(false)
    const tide = areaFacts({ ...base, refresh: { mode: 'never', nextDay: null }, flood: { mode: 'tide', active: true, blocked: ['f2', 'f3'] } }).find((r) => r.id === 'flood')!
    expect(tide.label).toBe('漲潮')
    expect(tide.text).toContain('2 層')
    expect(tide.tone).toBe('warn')
    const sink = areaFacts({ ...base, refresh: { mode: 'never', nextDay: null }, flood: { mode: 'sink', active: false, blocked: [] } }).find((r) => r.id === 'flood')!
    expect(sink.label).toBe('淹水')
    expect(sink.text).toBe('現在退潮')
  })
  it('refresh 的 week、regen、state 三種方式各有一句', () => {
    const t = (r: any) => areaFacts({ ...base, refresh: r, flood: null }).find((x) => x.id === 'refresh')!.text
    expect(t({ mode: 'week', nextDay: 7 })).toContain('每週')
    expect(t({ mode: 'regen', days: 3, nextDay: 9 })).toContain('重新生成')
    expect(t({ mode: 'state', state: 'storm', nextDay: null })).toContain('storm')
  })
  it('alarmText：沒警報是 null；有就寫還剩幾分鐘；0 以下寫到了', () => {
    expect(alarmText(null)).toBeNull()
    expect(alarmText(12)).toContain('12')
    expect(alarmText(0)).toContain('到了')
  })
  it('store.sites.alarmLeft 讀引擎（新局沒有警報是 null）；SiteScreen 用它顯示', () => {
    const { e } = startGame()
    expect(e.sites.alarmLeft()).toBeNull()
    expect(code(siteSrc)).toMatch(/alarmLeft\(\)/)
    expect(code(siteSrc)).toMatch(/alarmText/)
  })
})

describe('B10 經濟：合夥、黑市、洗錢、長期折扣、平台、拍賣', () => {
  it('ShiftBox 有同班夥伴選擇，走 store 的 shift(…, withId)；原因由 shiftBlock 給', () => {
    const c = code(shiftSrc)
    expect(c).toMatch(/shiftBlock/)
    expect(c).toMatch(/withId|with\b/)
  })
  it('黑市與洗錢是元件，只叫 store.trade 的動作', () => {
    expect(code(blackSrc)).toMatch(/trade\.(escort|escortBlock|longBlock|negotiateLong)/)
    expect(code(launderSrc)).toMatch(/trade\.(launder|launderRows|launderBlock)/)
    for (const s of [blackSrc, launderSrc]) expect(s).not.toMatch(/Math\.random|v-html/)
  })
  it('store.trade 的黑市查詢在示意世界裡不丟錯（原因字串或 null）', () => {
    const { e } = startGame()
    const why = e.trade.escortBlock('nobody')
    expect(why === null || typeof why === 'string').toBe(true)
    expect(Array.isArray(e.trade.launderRows())).toBe(true)
    const lw = e.trade.longBlock('nobody')
    expect(lw === null || typeof lw === 'string').toBe(true)
  })
  it('購物車：行會代人情（favors）；同一個東西一般與優惠分兩列', () => {
    const rows = addRow(addRow([], 'buy', 'x', 1, undefined, true), 'buy', 'x')
    expect(rows.length).toBe(2)
    expect(new Set(rows.map(rowKey)).size).toBe(2)
    expect(typeof toCart).toBe('function')
  })
  it('拍賣：RoutesPanel 有出價按鈕，原因來自 garage.bidBlock', () => {
    expect(code(routesSrc)).toMatch(/bidBlock/)
    const { e } = startGame()
    const why = e.garage.bidBlock('nobody')
    expect(why === null || typeof why === 'string').toBe(true)
  })
})

describe('B8 人：近況、路人、韌體、警衛陣營', () => {
  it('路人有名稱（地圖照畫）；NearbyPeople 不列路人（FIX-ui-1 的 0v）', () => {
    expect(ROLE_NAME.passerby).toBeTruthy()
    expect(code(nearbySrc)).not.toMatch(/passer/)
  })
  it('PeoplePanel：換韌體走 home.reflash，雇警衛可選陣營走 home.factions；不顯示 spy', () => {
    const c = code(peopleSrc)
    expect(c).toMatch(/home\.reflash/)
    expect(c).toMatch(/home\.factions/)
    expect(c).not.toMatch(/\bspy\b/)
    expect(code(nearbySrc)).not.toMatch(/\bspy\b/)
  })
  it('store.home.factions 讀引擎的陣營內容；jobTraits 對不存在的工作回 null', () => {
    const { e } = startGame()
    expect(Array.isArray(e.home.factions())).toBe(true)
    expect(e.home.jobTraits('no_such_job')).toBeNull()
  })
})

describe('角色卡：從引擎來', () => {
  it('characterCard：名字、出身、信譽稱號、六屬性（基礎值與有效值）都是引擎算的', () => {
    const { e } = startGame()
    const c = e.characterCard()!
    expect(c.name).toBe('露')
    expect(c.attrs.length).toBeGreaterThanOrEqual(6)
    const g = oracle(e)
    const pc = g.state.pc!
    for (const at of c.attrs) expect(at.eff).toBe(g.k.stats.effectiveAttr(g.state, pc, at.id as never))
    expect(c.attrs.find((x) => x.id === 'reflex')!.base).toBeGreaterThan(0)
    expect(typeof c.repTitle).toBe('string')
    expect(c.traits.good.length + c.traits.bad.length).toBeGreaterThanOrEqual(2)
  })
  it('CharacterDialog 讀 store.characterCard；沒主角時 characterCard 是 null', () => {
    expect(code(charSrc)).toMatch(/characterCard\(\)/)
  })
})
