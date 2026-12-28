import { readFileSync, writeFileSync } from 'node:fs'
import { RULES_PACK } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/data'
import { allFeatures } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features'
import { makeGame } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/testkit'
import { quote, shopView, sellHere } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features/trade'
const C = JSON.parse(readFileSync('/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/packs/base/pack.json', 'utf8')).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }]
it('probe', () => {
  const { game: g } = makeGame({ seed: 5, features: allFeatures(), content: CONTENT as never, pc: { attrs: { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 } } as never })
  const st = g.state
  const shop = C.shop.find((s: any) => s.id === 's_under_drain_hall_f1')
  st.location = { district: shop.district, block: shop.block, facility: shop.facility } as never
  st.ext.trade = { passes: { [shop.id]: st.time.day } }
  g.k.changes.applyAll(st, [{ op: 'item', id: 'it_frag_grenade_3', qty: 1 }, { op: 'item', id: 'cs_lure', qty: 1 }] as never)
  const v = shopView(g.k, st, shop.id) as any
  const out: any = { keys: Object.keys(v), shelf0: v.shelf?.[0], sell: v.sell, inv: st.inventory.slice(-3), time: st.time }
  out.q = quote(g.k, st, shop.id, 'it_frag_grenade_3', 'sell')
  out.lure = (() => { try { return quote(g.k, st, shop.id, 'cs_lure', 'sell') } catch (e) { return String(e) } })()
  out.fan = quote(g.k, st, 's_oldport_night_market_f7', 'it_frag_grenade_3', 'sell')
  writeFileSync('/tmp/claude-0/s/689122939558/scratchpad/R61/c/sim/out-probe.json', JSON.stringify(out, null, 1))
})
