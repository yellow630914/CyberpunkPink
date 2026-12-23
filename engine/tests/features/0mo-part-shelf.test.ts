// 0mo（使用者 2026-12-23「讓商店賣零件」）：賣零件的店每天上架單顆零件，買得到、裝得上、賣得掉；原本的貨不受影響。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { itemOf, partCandidatesOf, shopEntry, shopTypeOf, stockOf, type ShopEntry } from '../../src/features/trade/model'
import { checkout, planCheckout } from '../../src/features/trade/checkout'
import { assemblyPreview } from '../../src/features/craft'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const PARTS = new Map(FORMAL.content.part!.map((p) => [p.id as string, p]))
function game(seed = 3): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true })
  g.newGame({ seed })
  return g
}
const partsOn = (g: Game, id: string) => stockOf(g.k, g.state, id).filter((r) => PARTS.has(r.item))
const sellsParts = (s: Rec) => FORMAL.content.shop_type!.find((t) => t.id === s.type)!.catalog.some((c: string) => c === 'part' || c.startsWith('part:') || c === 'electronics')

describe('不變式 4511：catalog 收得到零件的店真的賣單顆零件', () => {
  it('正式包每一間都有貨、數量照規則；兩間零件攤一天 10 種以上', () => {
    const g = game()
    const shops = FORMAL.content.shop!.filter(sellsParts)
    expect(shops.length).toBeGreaterThan(20)
    for (const s of shops) {
      const n = partsOn(g, s.id).length
      const [lo, hi] = shopTypeOf(g.k, shopEntry(g.k, s.id)!)!.part_list ?? [4, 6]
      expect(n, s.id).toBeGreaterThanOrEqual(lo)
      expect(n, s.id).toBeLessThanOrEqual(hi)
    }
    for (const id of ['s_hive_atrium_f4', 's_oldport_warehouse_f6']) expect(partsOn(g, id).length, id).toBeGreaterThanOrEqual(10)
  })

  it('池子：不超過等級、有定價、不含紀念品；槍店只有武器與護甲用的、原廠只有自家的', () => {
    const g = game()
    for (const s of FORMAL.content.shop!.filter(sellsParts)) {
      const t = shopTypeOf(g.k, shopEntry(g.k, s.id)!)!
      for (const it of partCandidatesOf(g.k, t, s.brand)) {
        const p = PARTS.get(it.id)!
        expect(p.grade <= t.grade_max && typeof p.price === 'number' && p.no_shelf !== true, `${s.id} ${it.id}`).toBe(true)
        if (t.id.startsWith('gun_shop')) expect(['barrel', 'action', 'blade', 'plate', 'fiber']).toContain(p.type)
        if (s.brand) expect([s.brand].flat()).toContain(p.brand)
      }
    }
  })

  it('加了零件，原本的貨（種類與件數）一件都沒變', () => {
    const g = game()
    const plain = (s: ShopEntry) => stockOf({ content: { ...bind(g), hasKind: (x: string) => x !== 'part' && g.k.content.hasKind(x) } } as never, g.state, s)
    for (const s of FORMAL.content.shop!.filter(sellsParts)) {
      const e = shopEntry(g.k, s.id)!
      expect(stockOf(g.k, g.state, e).filter((r) => !PARTS.has(r.item)), s.id).toEqual(plain(e))
    }
  })
})
const bind = (g: Game) => { const c = g.k.content; return { get: c.get.bind(c), has: c.has.bind(c), list: c.list.bind(c) } }

describe('不變式 4512：買來的單顆零件是能用的零件', () => {
  it('付標價、進背包、同一天的存貨扣掉；組裝認得它；賣得回去而且不賺', () => {
    const g = game()
    const row = partsOn(g, 's_hive_atrium_f4').find((r) => itemOf(g.k, r.item)!.legal === 'free')!
    const shop = FORMAL.content.shop!.find((s) => s.id === 's_hive_atrium_f4')!
    g.state.location = { district: shop.district, block: shop.block, facility: shop.facility } as never
    g.state.time = { ...g.state.time, hour: 10, minute: 0 }
    g.state.money.cash = 1_000_000
    const plan = planCheckout(g.k, g.state, shop.id, { buy: [{ item: row.item, qty: 2 }], pay: 'cash' } as never)
    expect(plan.problems).toEqual([])
    g.commit(checkout(g.k, g.state, shop.id, { buy: [{ item: row.item, qty: 2 }], pay: 'cash' } as never))
    expect(g.state.money.cash).toBe(1_000_000 - plan.net)
    expect(g.state.inventory.find((s) => s.id === row.item)?.qty).toBe(2)
    expect(stockOf(g.k, g.state, shop.id).find((r) => r.item === row.item)!.left).toBe(row.left - 2)
    const type = PARTS.get(row.item)!.type
    const bp = FORMAL.content.blueprint!.find((b) => b.require.some((r: Rec) => r.type === type && (!r.material || r.material === PARTS.get(row.item)!.material)))!
    const slot = assemblyPreview(g.k, g.state, { blueprint: bp.id, maker: 'self', parts: { [type]: [row.item] } } as never).slots.find((s) => s.type === type)!
    expect(slot.picked.map((p) => [p.id, p.problems])).toEqual([[row.item, []]])
    const back = planCheckout(g.k, g.state, shop.id, { sell: [{ item: row.item, qty: 2 }], pay: 'cash' } as never)
    expect(back.problems).toEqual([])
    expect(back.sellTotal).toBeGreaterThan(0)
    expect(back.sellTotal).toBeLessThan(plan.buyTotal)
  })
})
