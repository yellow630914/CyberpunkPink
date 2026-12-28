import { readFileSync, writeFileSync } from 'node:fs'
import { RULES_PACK } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/data'
import { allFeatures } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features'
import { makeGame } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/testkit'
import { quote, shopView, sellBlock } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features/trade'
const C = JSON.parse(readFileSync('/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/packs/base/pack.json', 'utf8')).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }]
const ITEMS: Record<string, any> = Object.fromEntries(C.item.map((i: any) => [i.id, i]))
const BLACK = new Set(C.shop_type.filter((t: any) => t.black).map((t: any) => t.id))
const OUT = '/tmp/claude-0/s/689122939558/scratchpad/R61/c/sim/out-arb.json'
function mk(perks: string[]) {
  const { game: g } = makeGame({ seed: 11, features: allFeatures(), content: CONTENT as never, pc: { attrs: { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 }, perks } as never })
  const st = g.state as any
  st.meters.rep = { _: 60 }
  st.meters.favor = Object.fromEntries(C.faction.map((f: any) => [f.id, 50]))
  st.money = { cred: 10_000_000, cash: 10_000_000 }
  return g
}
const at = (st: any, shop: any, day: number) => {
  st.location = { district: shop.district, block: shop.block, facility: shop.facility }
  st.time = { day, hour: 12, minute: 0 }
  st.ext.trade = { ...(st.ext.trade ?? {}), passes: Object.fromEntries(C.shop.filter((s: any) => BLACK.has(s.type)).map((s: any) => [s.id, day])) }
}
const safe = <T,>(f: () => T): T | null => { try { return f() } catch { return null } }
it('arbitrage scan', () => {
  const res: any = {}
  for (const perks of [[], ['pk_trader'], ['black_market_regular']]) {
    const g = mk(perks); const st = g.state as any; const k = g.k
    const DAYS = Array.from({ length: 14 }, (_, i) => i + 1)
    // 1. 每個東西最便宜的買價（每天、每家店）
    const buyMin: Record<string, { price: number; shop: string; day: number; black: boolean }> = {}
    for (const day of DAYS) for (const shop of C.shop) {
      at(st, shop, day)
      const v = safe(() => shopView(k, st, shop.id) as any); if (!v) continue
      for (const r of v.shelf ?? []) {
        if (r.block) continue
        if (!buyMin[r.item] || r.price < buyMin[r.item].price) buyMin[r.item] = { price: r.price, shop: shop.id, day, black: BLACK.has(shop.type) }
      }
    }
    // 2. 每個東西最好的賣價：一般店第 1 天；黑市 1～14 天
    const items = Object.keys(buyMin).filter((id) => typeof ITEMS[id]?.price === 'number')
    st.inventory = items.map((id) => ({ id, qty: 1 }))
    const sellMax: Record<string, { price: number; shop: string; day: number; black: boolean }> = {}
    for (const shop of C.shop) {
      const days = BLACK.has(shop.type) ? DAYS : [1]
      for (const day of days) {
        at(st, shop, day)
        for (const id of items) {
          if (safe(() => sellBlock(k, st, shop.id, id)) !== null) continue
          const q = safe(() => quote(k, st, shop.id, id, 'sell')); if (!q) continue
          if (!sellMax[id] || q.price > sellMax[id].price) sellMax[id] = { price: q.price, shop: shop.id, day, black: BLACK.has(shop.type) }
        }
      }
    }
    const loops = items.filter((id) => sellMax[id] && sellMax[id].price > buyMin[id].price)
      .map((id) => ({ id, name: ITEMS[id].name, legal: ITEMS[id].legal, catalog: ITEMS[id].price, buy: buyMin[id], sell: sellMax[id], net: sellMax[id].price - buyMin[id].price }))
      .sort((a, b) => b.net - a.net)
    // 黑市買了再賣回黑市
    const blackBack = items.filter((id) => buyMin[id].black).map((id) => ({ id, legal: ITEMS[id].legal, buy: buyMin[id].price, sell: sellMax[id]?.price ?? null, where: sellMax[id]?.shop }))
    // 賣贓：黑市收贓 vs 一般店最好價（違禁品）
    const fence = items.filter((id) => ITEMS[id].legal === 'banned').map((id) => {
      let bm = 0, bmShop = '', gen = 0, genShop = ''
      for (const shop of C.shop) {
        const days = BLACK.has(shop.type) ? DAYS : [1]
        for (const day of days) { at(st, shop, day); if (safe(() => sellBlock(k, st, shop.id, id)) !== null) continue; const q = safe(() => quote(k, st, shop.id, id, 'sell')); if (!q) continue
          if (BLACK.has(shop.type)) { if (q.price > bm) { bm = q.price; bmShop = shop.id } } else if (q.price > gen) { gen = q.price; genShop = shop.id } }
      }
      return { id, name: ITEMS[id].name, catalog: ITEMS[id].price, blackBest: bm, bmShop, generalBest: gen, genShop }
    })
    res[perks.join('+') || 'none'] = { nItems: items.length, loops: loops.slice(0, 40), nLoops: loops.length, blackBack, fence }
    writeFileSync(OUT, JSON.stringify(res, null, 1))
  }
})
