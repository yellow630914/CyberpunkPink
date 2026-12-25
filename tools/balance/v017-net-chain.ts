// v0.1.7 平衡分析：深海連打一整層（感載、餘韻、重創都帶到下一場；中間一個休息點清感載與餘韻）。
//   node tools/balance/v017-net-run.mjs v017-net-chain.ts --n=60 --grades=4,5 --mates=0,2 [--seq=plain,guard,rest,plain,boss] [--patch=duel] [--where=deep|subnet]
import { argsOf, mean, newGame, winText } from './v017-net-lib'
import { party } from './v017-net-build'
import { playNet } from './v017-net-play'
import { UNIT_PATCH } from './v017-net-patches'
import { drawnRanks } from '@engine/src/features/netrun/start'
import { netrunRules } from '@engine/src/features/netrun/rules'
import { sureAttacker } from '@engine/src/features/netrun/fight'
import { pickBoss, pickFoe } from '@engine/src/features/deep/foes'
import { deepRules } from '@engine/src/features/deep/model'
import { endBattle } from '@engine/src/core/battle/step'

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), n = Number(a.n ?? 60), deep = (a.where ?? 'deep') === 'deep'
  const game = newGame(engine, 7) as any, s = game.state
  const seas = game.k.content.list('deep_sea').map((x: any) => x.id)
  const seq = (a.seq ?? 'plain,guard,rest,plain,boss').split(',')
  for (const g of (a.grades ?? '4,5').split(',').map(Number)) for (const m of (a.mates ?? '0').split(',').map(Number)) {
    const pass = seq.map(() => 0), rounds: number[] = []
    let shown = false, err = ''
    for (let i = 0; i < n; i++) {
      s.battle = null; s.rng = { seed: 5000 + i, cursor: 0 }
      party(game, g, m, { abilities: true })
      let tot = 0
      for (let q = 0; q < seq.length; q++) {
        const enc = seq[q]!
        if (enc === 'rest') { for (const id of s.party) { const x = s.actors[id]; x.load = 0; if ('layers' in x) x.layers = 0 } pass[q]!++; continue }
        s.battle = null; s.reports = []; s.snapshots = []
        const ranks = drawnRanks(netrunRules(game.k).encounter[enc as 'plain'] as never, {} as never, m + 1)
        const foes = deep ? ranks.map((rank: any, j: number) => ({ from: 'enemy', id: (enc === 'boss' && rank === 'boss' ? pickBoss(game.k, deepRules(game.k), i % 2 ? 'vortex' : 'whale', i, `b/${j}`) : null) ?? pickFoe(game.k, s, deepRules(game.k), { sea: seas[i % seas.length]!, rank, seed: i, key: `${q}/${j}` })!.id, grade: g }))
          : sureAttacker(ranks.map((rank: any, j: number) => ({ from: 'enemy_pick', faction: 'none', grade: g, rank, seed: `${i}/${q}/${j}` })) as never)
        try {
          game.startBattle({ mode: 'net', grade: g, cover: 'medium', allies: s.party.map((id: string) => ({ from: 'actor', id })), foes, field: deep ? {} : { trace: 0 }, origin: { escapable: true, place: '模擬' } }, { snapshot: false })
          if (a.patch) UNIT_PATCH[a.patch]!(game)
          const r = playNet(game, { style: 'smart', gear: 'deep' })
          tot += r.rounds
          if (r.outcome !== 'win') break
          game.commit(endBattle(game.k, s))
          if (!shown) { shown = true; console.log('  （檢查：第一場之後主角的感載帶著）', JSON.stringify(s.actors.pc.load), JSON.stringify(s.actors.pc.conditions ?? s.actors.pc.statuses ?? null)?.slice(0, 200)) }
        } catch (e) { err ||= String((e as Error).message).slice(0, 160); break }
        pass[q]!++
      }
      rounds.push(tot)
    }
    console.log(JSON.stringify({ where: deep ? 'deep' : 'subnet', g, team: m + 1, patch: a.patch, n, 每一站通過: Object.fromEntries(seq.map((x, q) => [`${q + 1} ${x}`, Math.round(100 * pass[q]! / n)])), 全通: winText(pass.at(-1)!, n), 總回合: +mean(rounds).toFixed(1), err: err || undefined }))
  }
}
