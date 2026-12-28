// 打贏一場真的拿到多少（引擎的戰鬥結算）：現金晶片、掉的東西照牌價值多少。
//   node tools/balance/v017-meat.mjs v017-meat-loot.ts n=60
import { args, makeParty, makeWorld, many } from './v017-meat-lib'
// @ts-ignore
import { endBattle } from '@engine/src/core/battle'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine); const n = Number(a.n ?? 60)
  const priceOf = (id: string): number => g.k.content.get('item', id)?.price ?? g.k.content.get('construct', id)?.price ?? g.k.content.get('part', id)?.price ?? g.k.content.get('blueprint', id)?.price ?? 0
  for (const size of [1, 3]) for (const grade of [1, 2, 3, 4, 5]) for (const kind of ['normal', grade === 1 ? 'elite' : 'boss']) {
    const { state } = makeParty(g, 'gunner', grade, size)
    let cash = 0; let items = 0; let wins = 0; let gels = 0; let who = 0; const seen: Record<string, number> = {}; const seed0 = state.rng.seed; let i = 0
    for (const r of many(g, state, { kind, size, grade, n, brain: 'dumb', seed: 9000 })) {
      if (!r.win) continue
      wins++
      state.battle = r.run.battle
      state.rng.seed = seed0 + ++i * 7919 // 每一場換一把骰子：掉落的骰子照存檔種子算
      who += (Object.values(r.run.battle.units) as any[]).filter((u) => u.side === 'foe').length
      const d = endBattle(g.k, state)
      state.battle = null
      for (const c of d.changes as any[]) {
        if (c.op === 'cash') cash += c.delta
        if (c.op === 'item') { seen[c.id] = (seen[c.id] ?? 0) + (c.qty ?? 0); const v = priceOf(c.id) * (c.delta ?? c.qty ?? 1); if (v > 0) items += v; else gels -= v }
      }
    }
    console.log(`${size} 人 ${grade} 級 ${kind}：贏 ${wins} 場，平均 ${(who / wins).toFixed(1)} 個敵人，每場現金 ${(cash / wins).toFixed(0)}、東西的牌價 ${(items / wins).toFixed(0)}、用掉的東西 ${(gels / wins).toFixed(0)}；最常見 ${Object.entries(seen).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k}×${v}(${priceOf(k)})`).join('、')}`)
    state.rng.seed = seed0
  }
}
