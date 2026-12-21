// 0iu-C（dev/work/0iu-c.md）：0ir／0h5 抽驗的小事——賣價拆解跟著車、背包的構裝說明與賣價的錢包、擲一次的字、沉溺條的人稱。
// 新不變式（待編號）見 dev/work/0iu-c.md。畫面用原始碼掃描（和 0ir-m 同一個做法），算法用 lib 的純函式。
import { describe, expect, it } from 'vitest'
import { sellLineInCart, sellQuoteInCart, sellAmountInCart } from '../../src/lib/lifeView'
import type { CartRow } from '../../src/lib/lifeView'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import infoSrc from '../../src/components/ItemInfo.vue?raw'
import runHereSrc from '../../src/components/commission/RunHere.vue?raw'
import sinkSrc from '../../src/components/outside/SinkStrip.vue?raw'

type Q = { price: number; steps: Array<{ id: string; mult: number }> }
const quoteOf = (price: number, decay: number): Q => ({ price, steps: decay < 1 ? [{ id: 'base', mult: 1 }, { id: 'decay', mult: decay }] : [{ id: 'base', mult: 1 }] })

describe('0iu-C 項 4、5：賣分頁的價格拆解與「收購 ×」標籤跟著車', () => {
  // 假的 planCheckout：車裡第 n 件同類別的東西 ×0.97^n，拆解多一步 decay
  const planOf = (base: Record<string, number>) => (cart: { sell?: Array<{ item: string; uid?: string; qty: number }> }) => {
    let n = 0
    return {
      sell: (cart.sell ?? []).map((l) => {
        const mult = Math.pow(0.97, n)
        n += l.qty
        const p = Math.round((base[l.item] ?? 100) * mult)
        return { item: l.item, ...(l.uid !== undefined ? { uid: l.uid } : {}), prices: [p], quote: quoteOf(p, mult < 1 ? 0.97 : 1) }
      }),
    }
  }
  const rows = (...items: string[]): CartRow[] => items.map((item) => ({ mode: 'sell', item, qty: 1 }))
  it('車裡已經有同類別的賣：拆解多一步收購遞減，合計和車上寫的價一致', () => {
    const plan = planOf({ a: 1680, b: 80 })
    const fallback = quoteOf(80, 1)
    const q = sellQuoteInCart(rows('a'), { item: 'b' }, fallback, plan)
    expect(q.steps.find((s) => s.id === 'decay')?.mult).toBe(0.97)
    expect(q.price).toBe(sellAmountInCart(rows('a'), { item: 'b' }, 80, plan))
    expect(q.price).toBe(78)
  })
  it('空車或車裡只有買的：拆解就是引擎給的那一列（沒有收購遞減）', () => {
    const plan = planOf({ b: 80 })
    const fallback = quoteOf(80, 1)
    expect(sellQuoteInCart([], { item: 'b' }, fallback, plan)).toBe(fallback)
    expect(sellQuoteInCart([{ mode: 'buy', item: 'x', qty: 1 }], { item: 'b' }, fallback, plan)).toBe(fallback)
    expect(sellLineInCart([], { item: 'b' }, plan)).toBeUndefined()
  })
  it('商店畫面：拆解用 sellQuoteOf、標籤用 sellDecayOf（都是車裡那一列），不再讀空車時的 r.decay', () => {
    expect(shopSrc).toContain('sellQuoteInCart(okRows.value, r, r.quote')
    expect(shopSrc).toContain('quote: sellQuoteOf(row)')
    expect(shopSrc).toContain('sellDecayOf(r) < 1')
    expect(shopSrc).not.toContain('r.decay.toFixed')
  })
})

describe('0iu-C 項 6、7：背包的構裝說明只寫一次、賣價用實際收錢的錢包', () => {
  it('ItemInfo 有 noDesc；背包的構裝（說明已經在標題下面）把它打開', () => {
    expect(infoSrc).toContain('info.desc && !noDesc')
    expect(bagSrc).toContain(':no-desc="!!construct"')
    expect(bagSrc).toContain('data-construct-desc')
  })
  it('賣給這裡的價錢：錢包用 sellPoolOf（商店預設先用現金晶片，不收現金的店才是帳戶），不再一律畫帳戶的圖示', () => {
    expect(bagSrc).toContain('sellPoolOf(r.shop)')
    expect(bagSrc).not.toMatch(/<MoneyTag kind="acc" :amount="r\.price"/)
  })
})

describe('0iu-C 項 11：副本的檢定按鈕不寫「擲一次」', () => {
  it('按鈕字寫「沒過警戒會上升，可以再試」；原來的「（擲一次）」拿掉', () => {
    expect(runHereSrc).not.toContain('（擲一次）')
    expect(runHereSrc).toContain('data-check-note')
    expect(runHereSrc).toContain('可以再試')
  })
})

describe('0iu-C 項 16：沉溺條的人稱', () => {
  it('「深海對你很溫和」：對的是玩家，不寫「他」', () => {
    expect(sinkSrc).toContain('深海對你很溫和')
    expect(sinkSrc).not.toContain('深海對他')
  })
})
