import { readFileSync, writeFileSync } from 'node:fs'
import { RULES_PACK } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/data'
import { allFeatures } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features'
import { makeGame } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/testkit'
import { quote, shopView, sellBlock, checkout, planCheckout } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features/trade'
const C = JSON.parse(readFileSync('/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/packs/base/pack.json', 'utf8')).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }]
const LOCKP = new Set(C.part.filter((p: any) => (p.traits ?? []).includes('license_lock')).map((p: any) => p.id))
const BLACK = new Set(C.shop_type.filter((t: any) => t.black).map((t: any) => t.id))
const OUT = '/tmp/claude-0/s/689122939558/scratchpad/R61/c/sim/out-lock.json'
it('lock', () => {
  const { game: g } = makeGame({ seed: 5, features: allFeatures(), content: CONTENT as never, pc: { attrs: { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 } } as never })
  const st = g.state as any; const k = g.k
  st.meters.rep = { _: 60 }; st.meters.favor = Object.fromEntries(C.faction.map((f: any) => [f.id, 50])); st.money = { cred: 1e7, cash: 1e7 }
  const at = (shop: any) => { st.location = { district: shop.district, block: shop.block, facility: shop.facility }; st.ext.trade = { ...(st.ext.trade ?? {}), passes: Object.fromEntries(C.shop.filter((s: any) => BLACK.has(s.type)).map((s: any) => [s.id, st.time.day])) } }
  const out: any = { found: [], bought: [] }
  for (const shop of C.shop) { at(shop); let v: any; try { v = shopView(k, st, shop.id) } catch { continue } for (const r of v.shelf ?? []) if (LOCKP.has(r.item) || r.legal === 'permit') out.found.push({ shop: shop.id, type: shop.type, item: r.item, legal: r.legal, price: r.price, block: r.block }) }
  // 買兩件：一件授權鎖零件、一件許可的東西
  const targets = [out.found.find((f: any) => LOCKP.has(f.item) && !f.block), out.found.find((f: any) => !LOCKP.has(f.item) && f.legal === 'permit' && !f.block && !BLACK.has(f.type))].filter(Boolean)
  for (const t of targets) {
    const shop = C.shop.find((s: any) => s.id === t.shop); at(shop)
    const pay = (C.shop_type.find((x: any) => x.id === shop.type).cash === 'only') ? 'cash' : 'cred'
    try { g.commit(checkout(k, st, shop.id, { buy: [{ item: t.item, qty: 1 }], pay } as never)); out.bought.push({ ...t, ok: true }) } catch (e) { out.bought.push({ ...t, err: String(e).slice(0, 200) }) }
  }
  out.inv = st.inventory.filter((s: any) => targets.some((t: any) => t.item === s.id))
  // 黑市列不列、價錢；一般店
  out.sellViews = {}
  for (const sid of ['s_under_drain_hall_f1', 's_oldport_night_market_f1', 's_sakuramachi_denki_f7', 's_kabuki42_lower_f4', 's_kabuki42_knife_alley_f10', 's_hive_west_f3']) {
    const shop = C.shop.find((s: any) => s.id === sid); at(shop)
    try { const v: any = shopView(k, st, sid); out.sellViews[sid] = v.sell.filter((r: any) => targets.some((t: any) => t.item === r.item)).map((r: any) => ({ item: r.item, price: r.price, block: r.block, steps: r.quote?.steps?.map((s: any) => `${s.id}×${s.mult}`) })) } catch (e) { out.sellViews[sid] = String(e).slice(0, 200) }
  }
  writeFileSync(OUT, JSON.stringify(out, null, 1))
})
