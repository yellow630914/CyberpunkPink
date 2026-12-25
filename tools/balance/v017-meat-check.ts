// 檢查：每一路數組出來的單位數字、總價、技能，以及一場的速度。node tools/balance/v017-meat.mjs v017-meat-check.ts
import { PATHS, PATH_NAME, USED, args, costOf, foesOf, many, makeParty, makeWorld, show, summary } from './v017-meat-lib'
// @ts-ignore
import { setupBattle } from '@engine/src/core/battle'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine)
  for (const grade of a.grades === '0' ? [] : (a.grades ?? '1,2,3,4,5').split(',').map(Number)) for (const p of PATHS) {
    const { state, list } = makeParty(g, p, grade, 3)
    const run: any = setupBattle(g.k, state, { mode: 'meat', grade, allies: state.party.map((id: string) => ({ from: 'actor', id })), foes: foesOf('normal', 3, grade, 'starbelle', 's') as never, cover: 'medium' } as never)
    const u = run.battle.units.a1
    console.log(`${grade} ${PATH_NAME[p]} 價 ${list.reduce((s, x) => s + costOf(g, x), 0)} 命 ${u.hp.max} 甲 ${u.armor} 迴 ${u.evade} 感 ${u.load?.now}/${u.load?.max} 層 ${u.layersMax} 點 ${u.ap.now}/${u.ap.max}+${u.ap.regen} ram ${u.pools.ram?.max} 武器 ${u.weapons.map((w: any) => `${w.name} ${w.dice}d+${w.flat} 命${w.hit} 穿${w.pierce} 匣${w.mag?.max ?? '-'}`).join('；')} 快取 ${u.quick.length} 技能 ${state.actors.pc.ext.abilities.equipped.map((x: string) => x.split('_').slice(2).join('_')).join(',')}`)
    if (p === 'gunner') for (const id of ['a2', 'a3', 'f1', 'f2']) { const v = run.battle.units[id]; console.log(`   ${v.name} 命 ${v.hp?.max} 甲 ${v.armor} 迴 ${v.evade} 感 ${v.load?.max} 點 ${v.ap.max}+${v.ap.regen} ${v.weapons.map((w: any) => `${w.name} ${w.dice}d+${w.flat} 命${w.hit}`).join('；')}`) }
  }
  for (const brain of ['dumb', 'smart'] as const) {
    const t = Date.now(); const { state } = makeParty(g, a.path ?? 'gunner', Number(a.g ?? 1), Number(a.size ?? 1))
    const n = Number(a.n ?? 20); USED.clear()
    const rs = many(g, state, { kind: a.kind ?? 'normal', size: Number(a.size ?? 1), grade: Number(a.g ?? 1), n, brain })
    console.log(brain, show(summary(rs)), `${((Date.now() - t) / n).toFixed(0)} ms/場`)
  }
  console.log([...USED].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}:${v}`).join(' '))
}
