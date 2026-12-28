import { readFileSync, writeFileSync } from 'node:fs'
import { RULES_PACK } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/data'
import { allFeatures } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features'
import { BATTLE_SETUPS, makeBattleGame, makeGame } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/testkit'
import { quote, sellBlock } from '/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/src/features/trade'
const C = JSON.parse(readFileSync('/tmp/claude-0/s/689122939558/scratchpad/wt-47/engine/packs/base/pack.json', 'utf8')).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }]
const ITEMS: Record<string, any> = Object.fromEntries(C.item.map((i: any) => [i.id, i]))
const ENEMY: Record<string, any> = Object.fromEntries(C.enemy.map((e: any) => [e.id, e]))
const OUT = '/tmp/claude-0/s/689122939558/scratchpad/R61/c/sim/out-loot.json'
const REAL: Record<string, number> = { en_strp_driver: 41, en_strp_picker: 40, en_chrome_rider: 38, en_chrome_brawler: 32, en_strp_cutter: 10, en_lace_white_lamp: 3, en_lace_pink_maid: 3, en_drone_shield: 3, en_drown_singer: 3, en_nora_roofhunter: 3, en_hz_patrol: 3, en_game_mimic: 2, en_game_grunt: 2, en_nora_courier: 2, en_rouge_collector: 2, en_rouge_thug: 2, en_game_turret: 2, en_lace_white_keys: 2, en_lace_wild_lamp: 2, en_chrome_pourer: 2, en_drown_lost: 2, en_nora_heatcat: 2, en_ls_patrol: 2, en_ls_sergeant: 2, en_nora_pickpocket: 2, en_kl_outer: 1, en_prog_hound: 1, en_ghost_oldhound: 1, en_ghost_wreck: 1, en_drone_spider: 1, en_game_midboss: 1, en_ls_pointman: 1, en_nora_hound: 1 }
const ALL = C.enemy.filter((e: any) => Array.isArray(e.grades) && e.grades[0] <= 3).map((e: any) => e.id)
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 } }
const pickW = (r: () => number, w: Record<string, number>) => { const t = Object.values(w).reduce((a, b) => a + b, 0); let x = r() * t; for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k } return Object.keys(w)[0]! }
const FLAG = (d: any) => d && (d.locked || d.registered_to || d.fresh_cut)
async function battle(seed: number, foes: string[], grade: number) {
  const test = makeBattleGame({ features: allFeatures(), content: CONTENT as never, seed,
    battle: { mode: 'meat', grade, cover: 'medium', allies: BATTLE_SETUPS.encounter(1).allies, foes: foes.map((id) => ({ from: 'enemy', id })) as never, origin: { escapable: true, place: '倉庫' } } as never })
  const game = test.game
  for (const u of Object.values(game.state.battle!.units)) if ((u as any).side === 'foe') (u as any).out = 'down'
  game.state.battle!.result = { outcome: 'win', text: '打完了。' } as never
  const res: any = await game.finishBattle()
  const rep = res.reports.find((r: any) => r.action === 'battle.end')
  const items = (rep?.changes ?? []).filter((c: any) => c.op === 'item' && c.qty > 0).map((c: any) => ({ id: c.id, qty: c.qty, data: c.data ?? null }))
  const cash = (rep?.changes ?? []).filter((c: any) => c.op === 'cash').reduce((n: number, c: any) => n + c.delta, 0)
  const flagged = game.state.inventory.filter((s: any) => FLAG(s.data)).map((s: any) => ({ id: s.id, data: s.data }))
  return { items, cash, flagged }
}
it('一週掉落', async () => {
  // 估價用的局
  const { game: tg } = makeGame({ seed: 5, features: allFeatures(), content: CONTENT as never, pc: { attrs: { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 } } as never })
  const st = tg.state as any
  const priceAt = (shopId: string, id: string, day: number) => { const shop = C.shop.find((s: any) => s.id === shopId); st.location = { district: shop.district, block: shop.block, facility: shop.facility }; st.time = { day, hour: 12, minute: 0 }; st.ext.trade = { passes: { [shopId]: day } }; st.inventory = [{ id, qty: 1 }]; const b = (() => { try { return sellBlock(tg.k, st, shopId, id) } catch (e) { return String(e) } })(); if (b) return { blocked: b, price: 0 }; return { blocked: null, price: quote(tg.k, st, shopId, id, 'sell').price } }
  const out: any = { runs: [] }
  for (const pool of ['real', 'all'] as const) for (const seed of [1, 2, 3]) {
    const r = rng(seed * 7919 + (pool === 'all' ? 1 : 0))
    const W = pool === 'real' ? REAL : Object.fromEntries(ALL.map((id: string) => [id, 1]))
    const run: any = { pool, seed, battles: 25, foes: 0, cash: 0, items: {} as Record<string, number>, fenceable: [] as any[], flagged: [] as any[] }
    for (let b = 0; b < 25; b++) {
      const n = 1 + Math.floor(r() * 2)
      const foes = Array.from({ length: n }, () => pickW(r, W))
      const lo = Math.min(...foes.map((id) => ENEMY[id].grades?.[0] ?? 1)), hi = Math.max(1, Math.min(3, ...foes.map((id) => ENEMY[id].grades?.[1] ?? 3)))
      const grade = Math.max(1, Math.min(hi, lo + Math.floor(r() * (hi - lo + 1))))
      let got
      try { got = await battle(seed * 1000 + b, foes, grade) } catch (e) { run.err = (run.err ?? []).concat(String(e).slice(0, 160)); continue }
      run.foes += n; run.cash += got.cash
      for (const it of got.items) { run.items[it.id] = (run.items[it.id] ?? 0) + it.qty; const I = ITEMS[it.id]; if ((I && I.legal === 'banned') || FLAG(it.data)) run.fenceable.push({ ...it, name: I?.name, legal: I?.legal, catalog: I?.price }) }
      run.flagged.push(...got.flagged)
    }
    // 估價：一週 7 天黑市（交易台）平均、一般店最好的（同人攤、當舖）
    let bm = 0, gen = 0, genPawn = 0, itemsVal = 0
    for (const f of run.fenceable) {
      let s = 0; for (let d = 1; d <= 7; d++) s += priceAt('s_under_drain_hall_f1', f.id, d).price; bm += (s / 7) * f.qty
      gen += priceAt('s_oldport_night_market_f7', f.id, 1).price * f.qty
      genPawn += priceAt('s_kabuki42_lower_f4', f.id, 1).price * f.qty
    }
    for (const [id, q] of Object.entries(run.items)) { const p = priceAt('s_kabuki42_lower_f4', id, 1); itemsVal += p.price * (q as number) }
    run.value = { blackAvg: Math.round(bm), fanStall: gen, pawn: genPawn, allLootAtPawn: itemsVal }
    out.runs.push(run)
    writeFileSync(OUT, JSON.stringify(out, null, 1))
  }
})
