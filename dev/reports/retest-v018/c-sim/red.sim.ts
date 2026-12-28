import { readFileSync, writeFileSync } from 'node:fs'
import { RULES_PACK } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/data'
import { allFeatures } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features'
import { makeGame } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/testkit'
import { quote, shopView, checkout } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features/trade'
const C = JSON.parse(readFileSync('/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/packs/base/pack.json', 'utf8')).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }]
const OUT = '/tmp/claude-0/s/689122939558/scratchpad/R61/c/sim/out-red.json'
it('red loop', () => {
  const out: any = { days: [], loop: [] }
  for (const seed of [1, 2, 3]) {
    const { game: g } = makeGame({ seed, features: allFeatures(), content: CONTENT as never, pc: { attrs: { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 } } as never })
    const st = g.state as any; const k = g.k
    st.meters.rep = { _: 20 }; st.meters.favor = { rouge: 50 }; st.money = { cred: 0, cash: 20000 }
    const at = (sid: string, day: number) => { const s = C.shop.find((x: any) => x.id === sid); st.location = { district: s.district, block: s.block, facility: s.facility }; st.time = { day, hour: 12, minute: 0 } }
    const row: any = { seed, perDay: [] }
    for (let day = 1; day <= 14; day++) {
      at('s_oldport_night_market_f1', day)
      const v: any = shopView(k, st, 's_oldport_night_market_f1')
      const r = v.shelf.find((x: any) => x.item === 'cargo_redline_box')
      const r2 = v.shelf.find((x: any) => x.item === 'cargo_black_tape_roll')
      row.perDay.push({ day, red: r ? [r.price, r.left, r.block] : null, tape: r2 ? [r2.price, r2.left, r2.block] : null })
    }
    out.days.push(row)
    // 真的走一輪：在最便宜的一天買光，賣到同人攤（櫻町）
    const best = row.perDay.filter((d: any) => d.red && !d.red[2]).sort((a: any, b: any) => a.red[0] - b.red[0])[0]
    if (best) {
      at('s_oldport_night_market_f1', best.day)
      const qty = best.red[1]
      const cash0 = st.money.cash
      try { g.commit(checkout(k, st, 's_oldport_night_market_f1', { buy: [{ item: 'cargo_redline_box', qty }], pay: 'cash' } as never)) } catch (e) { out.loop.push({ seed, err: String(e).slice(0, 200) }); continue }
      const spent = cash0 - st.money.cash
      at('s_sakuramachi_denki_f7', best.day)
      const view: any = shopView(k, st, 's_sakuramachi_denki_f7')
      const srow = view.sell.find((x: any) => x.item === 'cargo_redline_box')
      const c1 = st.money.cash
      try { g.commit(checkout(k, st, 's_sakuramachi_denki_f7', { sell: [{ item: 'cargo_redline_box', qty }], pay: 'cash' } as never)) } catch (e) { out.loop.push({ seed, err2: String(e).slice(0, 200) }); continue }
      out.loop.push({ seed, day: best.day, qty, spent, sellPrices: srow?.prices, got: st.money.cash - c1, net: st.money.cash - cash0 })
    }
  }
  writeFileSync(OUT, JSON.stringify(out, null, 1))
})
