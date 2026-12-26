// v0.1.7 F13：任務寫死的內海戰（netfight）。只量。
//   node tools/balance/v017-net-run.mjs v017-quest-net.ts --quest=rg_queen --node=2b --n=40 --grades=3,4 --teams=1,2,3,4 [--foes=id*n,id*n]
// 隊伍：主角加真的夥伴（realParty），裝備照 grades；敵人照任務點寫的，人數不縮（任務戰不縮）。--foes 換成別的陣容（量以前的）。
import { argsOf, mean, newGame, winText } from './v017-net-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), n = Number(a.n ?? 40)
  const game = newGame(engine, 7) as any
  const node = game.k.content.get('quest', a.quest).nodes.find((x: any) => x.id === a.node)
  const list = a.foes ? a.foes.split(',').map((x) => { const [en, k] = x.split('*'); return { en, n: Number(k ?? 1) } }) : node.netfight.foes
  const foes = list.flatMap((f: any) => Array.from({ length: f.n ?? 1 }, () => ({ from: 'enemy', id: f.en })))
  for (const g of (a.grades ?? '3,4').split(',').map(Number)) for (const t of (a.teams ?? '1,2,3,4').split(',').map(Number)) {
    const res: any[] = []
    let shown = ''
    for (let i = 0; i < n; i++) {
      const s = game.state
      s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: 1000 + i, cursor: 0 }
      realParty(game, g, { abilities: true, mates: matesFor(i, t - 1) })
      game.startBattle({ mode: 'net', grade: node.netfight.grade, allies: s.party.map((id: string) => ({ from: 'actor', id })), foes, origin: { escapable: true } }, { snapshot: false })
      shown ||= (Object.values(game.battle.units) as any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} 感載${u.load.max}×${u.layersMax + 1}層`).join('、')
      const r = playNet(game, { style: 'smart', gear: 'deep' })
      const al = (Object.values(game.battle.units) as any[]).filter((u) => u.side === 'ally')
      res.push({ ...r, down: al.filter((u) => u.out).length, load: mean(al.map((u) => (u.out ? 1 : (u.layers * u.load.max + u.load.now) / ((u.layersMax + 1) * u.load.max)))) })
    }
    const win = res.filter((r) => r.outcome === 'win').length
    console.log(JSON.stringify({ quest: a.quest, node: a.node, foes: a.foes ?? '現在', gear: g, team: t, n, win: winText(win, n), rounds: +mean(res.map((r) => r.rounds)).toFixed(1), down: +mean(res.map((r) => r.down)).toFixed(2), loadUsed: +mean(res.map((r) => r.load)).toFixed(2), shown }))
  }
}
