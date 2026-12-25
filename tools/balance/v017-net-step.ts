// v0.1.7 平衡分析：拿遠距離武器的敵人站在太近的格時有沒有還手。一般戰鬥（子網），主角一開始就往前貼。
//   node tools/balance/v017-net-run.mjs v017-net-step.ts --n=60 --grades=1,3,5 --mates=0,2
import { argsOf, newGame, pct } from './v017-net-lib'
import { party } from './v017-net-build'
import { playNet } from './v017-net-play'
import { drawnRanks } from '@engine/src/features/netrun/start'
import { netrunRules } from '@engine/src/features/netrun/rules'
import { sureAttacker } from '@engine/src/features/netrun/fight'

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), n = Number(a.n ?? 60)
  const game = newGame(engine, 7) as any, s = game.state
  const next = game.battleNext.bind(game)
  for (const g of (a.grades ?? '1,3,5').split(',').map(Number)) for (const m of (a.mates ?? '0,2').split(',').map(Number)) {
    const c = { 敵人回合: 0, 太近: 0, 太近且傷到人: 0, 正常: 0, 正常且傷到人: 0, 近戰搆不到: 0 }
    game.battleNext = () => {
      const b = game.battle, id = b.turn?.current ?? game.battleOptions()?.current, u = b.units[id]
      const sum = (): number => Object.values(b.units as Record<string, any>).filter((x) => x.side === 'ally').reduce((t, x) => t + x.layers * x.load.max + x.load.now, 0)
      const before = sum(), rd = u && u.side === 'foe' && !u.out ? { r: u.weapons[u.wield]?.range, sl: u.slot } : null
      const near = rd?.r && rd.r[0] >= 2 && rd.sl < 2
      const far = rd?.r && rd.r[1] <= 1 && rd.sl > 1
      const r = next()
      const nb = game.battle
      const after = Object.values(nb.units as Record<string, any>).filter((x) => x.side === 'ally').reduce((t: number, x: any) => t + x.layers * x.load.max + x.load.now, 0) as number
      if (rd) { c.敵人回合++; const hurt = after > before; if (near) { c.太近++; if (hurt) c.太近且傷到人++ } else { if (far) c.近戰搆不到++; c.正常++; if (hurt) c.正常且傷到人++ } }
      return r
    }
    let win = 0
    for (let i = 0; i < n; i++) {
      s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: 3000 + i, cursor: 0 }
      party(game, g, m, { abilities: true })
      const ranks = drawnRanks(netrunRules(game.k).encounter.plain as never, {} as never, m + 1)
      game.startBattle({ mode: 'net', grade: g, cover: 'medium', allies: s.party.map((id: string) => ({ from: 'actor', id })), foes: sureAttacker(ranks.map((rank: any, j: number) => ({ from: 'enemy_pick', faction: ['none', 'guard', 'starbelle', 'kaleido', 'eden'][i % 5], grade: g, rank, seed: `${i}/${j}` })) as never), field: { trace: 0 }, origin: { escapable: true, place: '模擬' } }, { snapshot: false })
      if (playNet(game, { style: 'smart', gear: 'deep' }).outcome === 'win') win++
    }
    console.log(JSON.stringify({ g, team: m + 1, n, win: pct(win / n), ...c }))
  }
}
