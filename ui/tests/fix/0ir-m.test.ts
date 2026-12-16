// 驗收測試：dev/work/0ir-m.md（cpp-feature）。0ip 小抽驗返工：其他。
// 純函式直接測；元件看原始碼（畫面行為在瀏覽器驗）；地圖視窗用伺服器端渲染數格子。
import { describe, expect, it } from 'vitest'
import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ConstructEntry } from '@engine/src/features/deck'
import { constructLines } from '../../src/lib/deckView'
import { gradeOfId, withOtherKinds } from '../../src/lib/gearView'
import type { GearLookup } from '../../src/lib/gearView'
import { sellAmountInCart } from '../../src/lib/lifeView'
import type { CartRow } from '../../src/lib/lifeView'
import { EDGE_SLACK, fitSpan } from '../../src/lib/mapViewport'
import GridMap from '../../src/components/GridMap.vue'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import netSrc from '../../src/dialogs/character/NetTab.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const mapHtml = (props: Record<string, unknown>) => {
  const app = createSSRApp(GridMap, { cell: () => ({ kind: 'street' }), label: '測', pad: false, ...props })
  app.use(createPinia())
  return renderToString(app).then(clean)
}
const origin = (h: string) => h.match(/data-viewport="(\d+),(\d+),(\d+),(\d+)"/)?.slice(1).map(Number) as [number, number, number, number]
const cellsOf = (h: string) => [...h.matchAll(/data-x="(\d+)" data-y="(\d+)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))

describe('0ir 網內店「賣」分頁的構裝等級（和背包同一個來源）', () => {
  const look: GearLookup = { blueprint: () => undefined, item: () => undefined, part: () => undefined, quickBlock: () => null } as never
  const wrapped = withOtherKinds(look, (kind, id) => (kind === 'construct' && id === 'cs_a' ? '審判' : undefined), (id) => (id === 'cs_a' ? { grade: 4, legal: 'banned' } : undefined))
  it('gradeOfId：構裝照內容寫的等級（不是 I）；查不到是 undefined', () => {
    expect(gradeOfId(wrapped, 'cs_a')).toBe(4)
    expect(gradeOfId(wrapped, 'nope')).toBeUndefined()
  })
  it('物品、零件、設計圖也走同一個函式', () => {
    const l = { ...look, item: (id: string) => (id === 'it' ? { grade: 2 } : undefined), part: (id: string) => (id === 'pt' ? { grade: 3 } : undefined), blueprint: (id: string) => (id === 'bp' ? { grade: 5 } : undefined) } as never as GearLookup
    expect([gradeOfId(l, 'it'), gradeOfId(l, 'pt'), gradeOfId(l, 'bp')]).toEqual([2, 3, 5])
  })
  it('商店畫面：用 withOtherKinds 的查詢；賣分頁的物品格帶等級；沒有一律寫 1', () => {
    expect(shopSrc).toContain('withOtherKinds(e.gear.look, e.contentName, e.deck.construct)')
    expect(shopSrc).toContain('gradeOfId(look, id)')
    expect(shopSrc).toContain('slotOf(r.item, r.name, undefined, gradeOf(r.item))')
  })
})

describe('0ir 背包與構裝槽點開看得到做什麼、效果、佔幾槽', () => {
  const weapon = { id: 'cs_x_3', class: 'weapon', name: '構裝「懺悔」', grade: 3, legal: 'banned', slots: 1, archetype: 'shotgun', dice: '4d6', type: 'neural', range: [1, 3], ram: 1, cover_mult: 1.5, brand: 'sanctum' } as unknown as ConstructEntry
  it('武器：種類（含原型名）、傷害、射程、RAM、類型、遮蔽倍率、合法性、佔幾槽（1 槽也寫）', () => {
    const rows = Object.fromEntries(constructLines(weapon, (id) => (id === 'shotgun' ? '霰彈槍' : undefined)))
    expect(rows['種類']).toBe('武器構裝・霰彈槍')
    expect(rows['傷害']).toBe('4d6')
    expect(rows['射程']).toBe('1～3')
    expect(rows['每次攻擊 RAM']).toBe('1')
    expect(rows['遮蔽倍率']).toBe('×1.5')
    expect(rows['合法性']).toBe('違禁')
    expect(rows['佔用']).toBe('1 個構裝槽')
  })
  it('防護、工具（被動與否）、構裝體（耐久照等級取、佔 2 槽）、干擾武器寫不加感載', () => {
    expect(Object.fromEntries(constructLines({ id: 'd', class: 'defense', name: 'd', grade: 2, legal: 'free', guard: 3 } as unknown as ConstructEntry))).toMatchObject({ 種類: '防護構裝', 防護: '3', 佔用: '1 個構裝槽' })
    expect(Object.fromEntries(constructLines({ id: 't', class: 'tool', name: 't', grade: 2, legal: 'free', ap: 2, ram: 2 } as unknown as ConstructEntry))).toMatchObject({ 行動點: '2', RAM: '2' })
    expect(Object.fromEntries(constructLines({ id: 't', class: 'tool', name: 't', grade: 2, legal: 'free', passive: true } as unknown as ConstructEntry))).toMatchObject({ 被動: '裝著就有效' })
    const body = Object.fromEntries(constructLines({ id: 'b', class: 'body', name: 'b', grade: 2, legal: 'permit', slots: 2, durability: [30, 50, 70], guard_bonus: 4 } as unknown as ConstructEntry))
    expect(body).toMatchObject({ 耐久: '50', 機體護甲: '+4', 佔用: '2 個構裝槽' })
    expect(Object.fromEntries(constructLines({ ...weapon, type: 'jam' } as unknown as ConstructEntry))['傷害']).toBe('不加感載（干擾）')
  })
  it('背包與構裝槽的詳情都寫說明（desc）與這些行；背包不再另外寫「佔用」（constructLines 已經寫了）', () => {
    expect(bagSrc).toContain('data-construct-desc')
    expect(bagSrc).toContain('constructLines(construct, archetypeName)')
    expect(bagSrc).not.toContain('data-construct-slots')
    expect(netSrc).toContain('data-construct-desc')
    expect(netSrc).toContain("constructLines(selEntry, (id) => eng.contentName('weapon_class', id))")
  })
})

describe('0ir 賣價前後一致（引擎同一個算法）', () => {
  const planOf = (decayAfter: Record<string, number>) => (cart: { sell?: Array<{ item: string; uid?: string; qty: number }> }) => {
    // 假的 planCheckout：車裡第 n 件同類別的東西價錢 × 0.97^n（和引擎的收購遞減同形）
    let n = 0
    return { sell: (cart.sell ?? []).map((l) => { const base = decayAfter[l.item] ?? 100; const p = Math.round(base * Math.pow(0.97, n)); n += l.qty; return { item: l.item, ...(l.uid !== undefined ? { uid: l.uid } : {}), prices: [p] } }) }
  }
  const rows = (...items: string[]): CartRow[] => items.map((item) => ({ mode: 'sell', item, qty: 1 }))
  it('空車：就是引擎給的那一列的價', () => {
    expect(sellAmountInCart([], { item: 'b' }, 80, planOf({ a: 1680, b: 80 }))).toBe(80)
    expect(sellAmountInCart([{ mode: 'buy', item: 'x', qty: 1 }], { item: 'b' }, 80, planOf({ b: 80 }))).toBe(80)
  })
  it('車裡已經有同類別的賣：後面那一件寫實收的價（彈幕先放進車，客服專線 80 → 78）', () => {
    expect(sellAmountInCart(rows('a'), { item: 'b' }, 80, planOf({ a: 1680, b: 80 }))).toBe(78)
  })
  it('這一列已經在車裡：寫車裡那一列的價；引擎沒算出那一列就退回原價', () => {
    expect(sellAmountInCart(rows('a', 'b'), { item: 'b' }, 80, planOf({ a: 1680, b: 80 }))).toBe(78)
    expect(sellAmountInCart(rows('a'), { item: 'zz' }, 55, () => ({ sell: [] }))).toBe(55)
  })
  it('商店畫面：賣分頁每一列的價用它；背包「賣給這裡」寫收購遞減', () => {
    expect(shopSrc).toContain('sellAmountInCart(rows.value, r, r.price')
    expect(shopSrc).toContain(':amount="sellAmountOf(r)"')
    expect(bagSrc).toContain('data-sell-decay')
    expect(bagSrc).toContain("steps.find((x) => x.id === 'decay')")
  })
})

describe('0ir 蜂巢西棟小地圖不切掉最右、最下一格', () => {
  it('fitSpan：只比視窗大 EDGE_SLACK 以內就整邊都畫；更大的照舊捲動', () => {
    expect(EDGE_SLACK).toBe(2)
    expect(fitSpan(13, 11)).toBe(13)
    expect(fitSpan(9, 8)).toBe(9)
    expect(fitSpan(10, 11)).toBe(10)
    expect(fitSpan(14, 11)).toBe(11)
    expect(fitSpan(40, 15)).toBe(15)
  })
  it('13 × 9 的街區在 11 × 8 的視窗：整張都畫，輕軌站 (11,6) 不管主角在哪都看得到', async () => {
    for (const center of [{ x: 3, y: 2 }, { x: 0, y: 0 }, { x: 12, y: 8 }]) {
      const h = await mapHtml({ w: 13, h: 9, viewport: { w: 11, h: 8 }, center })
      expect(origin(h)).toEqual([0, 0, 13, 9])
      const cs = cellsOf(h)
      expect(cs).toContainEqual({ x: 11, y: 6 })
      expect(cs).toContainEqual({ x: 12, y: 8 })
    }
  })
  it('比視窗大很多的地圖：捲到盡頭時最右、最下一格一定在視窗裡（原點最大是 地圖 − 視窗）', async () => {
    const h = await mapHtml({ w: 40, h: 30, viewport: { w: 15, h: 11 }, center: { x: 39, y: 29 } })
    expect(origin(h)).toEqual([25, 19, 15, 11])
    expect(cellsOf(h)).toContainEqual({ x: 39, y: 29 })
  })
})

describe('0ir 副本縮小階段框後底下的粉紅條不蓋住按鈕列', () => {
  it('主畫面在條出現時（縮小、選面或選路）底下讓出條的高度', () => {
    expect(mainSrc).toContain(":data-stage-bar=\"stageBar ? 'on' : undefined\"")
    expect(mainSrc).toContain("const stageBar = computed(() => !!runView.value && (runView.value.step === 'face' || runView.value.step === 'branch') && !stageOpen.value)")
    expect(mainSrc).toMatch(/\.screen\[data-stage-bar\] \.main \{ padding-bottom: calc\(var\(--space-4\) \+ var\(--stage-bar-h, 44px\) \+ var\(--space-3\)\); \}/)
  })
})
