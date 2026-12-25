// 敵人的回合有多少是空的（沒有打、沒有行動）：照武器類型與開打時站的格分。
//   node tools/balance/v017-meat.mjs v017-meat-idle.ts grades=1,3 sizes=3,4 kinds=normal n=200 [scale=0]
import { args, factionFor, fight, foesOf, makeParty, makeWorld, pct, show, summary } from './v017-meat-lib'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); 
  // sidearm=1：只有近戰武器的兵種多帶一把手槍（試改用，只蓋在記憶體裡的內容上）
  const g = makeWorld(engine, a.sidearm === '1' ? (c: any) => { for (const e of (c.base ?? c).enemy ?? []) if (e.weapons?.length && e.weapons.every((w: any) => w.class === 'melee' || w.class === 'neural_melee')) e.weapons.push({ class: 'pistol', name: '備用手槍' }) } : undefined); const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const n = Number(a.n ?? 200)
  for (const size of L('sizes', '3').map(Number)) for (const grade of L('grades', '1,3').map(Number)) for (const kind of L('kinds', 'normal')) {
    const { state } = makeParty(g, a.path ?? 'gunner', grade, size, { mates: ['npc_jo', 'npc_ray', 'npc_nana'] })
    const tab = new Map<string, { turns: number; idle: number; moved: number; dmg: number; units: Set<string> }>()
    const rs = []
    for (let i = 0; i < n; i++) {
      const start: Record<string, number> = {}; let acts: string[] = []
      rs.push(fight(g, state, { brain: 'dumb', seed: 7000 + i, grade, foes: foesOf(kind, size, grade, factionFor(g, state, i, kind, size, grade), `i${i}`, a.scale !== '0'), watch: (run, u, acted) => {
        if (u.side !== 'foe') return
        for (const v of Object.values(run.battle.units) as any[]) start[v.id] ??= v.slot
        if (acted) acts.push(run.acts.length ? run.acts.at(-1).action : run.beats.some((b: any) => /move/.test(b.tag ?? '')) ? 'move' : 'other')
        else {
          const w = u.weapons[u.wield]
          if (w && !u.enemy?.includes('drone')) {
            const key = `${w.traits.includes('melee') ? '近戰' : w.class} 開場第 ${start[u.id]} 格`
            const t = tab.get(key) ?? { turns: 0, idle: 0, moved: 0, dmg: 0, units: new Set<string>() }
            t.turns++; if (!acts.some((x) => x !== 'move')) t.idle++
            if (acts.includes('move')) t.moved++
            t.units.add(u.enemy); tab.set(key, t)
          }
          acts = []
        }
      } }))
    }
    console.log(`== ${size} 人隊、${grade} 級、${kind}${a.scale === '0' ? '（不縮減）' : ''}：我方 ${show(summary(rs))}`)
    for (const [k, t] of [...tab].sort()) console.log(`  ${k}：${t.turns} 個回合，空的 ${pct(t.idle / t.turns)}，有換位 ${pct(t.moved / t.turns)}（${t.units.size} 種兵種）`)
  }
}
