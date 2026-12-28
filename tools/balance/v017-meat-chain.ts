// 一件委託三段連打（一般 → 一般 → 最後一段；I 級最後是精英組，II 級以上是首領組），段與段之間照不同的回復規則。
//   node tools/balance/v017-meat.mjs v017-meat-chain.ts brain=smart sizes=1,3 grades=1,3 paths=gunner n=30 heal=none,aid,flat10,flat25,half
//   none：現況（不回血）；aid：每段用一次戰鬥外急救（1d6＋3，每人一次；規則內現在做得到）；flat10、flat25：每段回上限的 10%、25%；half：回掉的血的一半
import { PATHS, args, foesOf, factionFor, fight, makeParty, makeWorld, pct, wilson } from './v017-meat-lib'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine); const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const n = Number(a.n ?? 30); const brain = (a.brain ?? 'smart') as 'smart'
  for (const diff of L('diff', 'normal')) for (const size of L('sizes', '1').map(Number)) for (const grade of L('grades', '1,3').map(Number)) for (const path of L('paths', PATHS.join(','))) {
    const { state } = makeParty(g, path, grade, size, { difficulty: diff, ...(a.main ? { main: a.main } : {}), ...(a.gels ? { gels: Number(a.gels) } : {}) })
    const max = Object.fromEntries(state.party.map((id: string) => [id, state.actors[id].hp])) as Record<string, number>
    for (const heal of L('heal', 'none,aid,flat10,flat25')) {
      const pass = [0, 0, 0]; const left: number[] = []; let rounds = 0
      for (let i = 0; i < n; i++) {
        const hp: Record<string, number> = { ...max }
        for (let s = 0; s < 3; s++) {
          const kind = s < 2 ? 'normal' : grade === 1 ? 'elite' : 'boss'
          const f = factionFor(g, state, i, kind, size, grade)
          const r = fight(g, state, { brain, seed: 3000 + i * 10 + s, grade, foes: foesOf(kind, size, grade, f, `c${i}/${s}`), keepHp: hp, samples: 2 })
          rounds += r.rounds
          if (!r.win) break
          pass[s]!++
          for (const u of Object.values(r.run.battle.units) as any[]) if (u.side === 'ally' && u.actor && max[u.actor]) {
            const now = Math.max(1, u.hp.now); const m = max[u.actor]!
            const add = heal === 'aid' ? 6 : heal === 'flat10' ? m * 0.1 : heal === 'flat25' ? m * 0.25 : heal === 'half' ? (m - now) / 2 : 0
            hp[u.actor] = Math.min(m, Math.round(now + add))
          }
          if (s === 2) left.push(Object.values(hp).reduce((x, y) => x + y, 0) / Object.values(max).reduce((x, y) => x + y, 0))
        }
      }
      const [lo, hi] = wilson(pass[2]!, n)
      const text = `過第一段 ${pct(pass[0]! / n)}、過第二段 ${pct(pass[1]! / n)}、整件做完 ${pct(pass[2]! / n)}（${pct(lo)}～${pct(hi)}）｜共 ${(rounds / n).toFixed(1)} 回合｜做完剩 ${pct(left.reduce((x, y) => x + y, 0) / Math.max(1, left.length))}`
      console.log(JSON.stringify({ tag: a.tag ?? 'chain', brain, diff, size, grade, path, heal, n, pass, done: pass[2]! / n, lo, hi, left: left.reduce((x, y) => x + y, 0) / Math.max(1, left.length), text }))
    }
  }
}
