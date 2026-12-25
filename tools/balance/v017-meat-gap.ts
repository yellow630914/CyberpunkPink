// 真的生成的委託，派出來的現實敵人比委託高幾級（enemy_pick 找不到同級兵種時用最近的一級）。
//   node tools/balance/v017-meat.mjs v017-meat-gap.ts days=20
import { args, makeParty, makeWorld } from './v017-meat-lib'
// @ts-ignore
import { generate } from '@engine/src/features/fixer/gen'
// @ts-ignore
import { REP_TIER_MIN } from '@engine/src/core/rules/grades'
// @ts-ignore
import { meterOf } from '@engine/src/core/state/meters'
// @ts-ignore
import { pickCandidates } from '@engine/src/features/enemies/pick'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine); const { state } = makeParty(g, 'gunner', 1, 1)
  const t: Record<string, number[]> = {}
  for (const rep of [0, 1, 2, 3, 4, 5]) {
    g.k.changes.applyAll(state, [{ op: 'meter', kind: 'rep', key: '_', delta: REP_TIER_MIN[rep]! - meterOf(g.k, state, 'rep') }])
    for (const f of g.k.content.list('fixer') as any[]) for (let d = 0; d < Number(a.days ?? 20); d++) {
      const o = generate(g.k, state, { fixer: f, seed: `${f.id}/${rep}/${d}` })
      if (!o) continue
      const grade = o.commission.grade
      for (const s of o.commission.stages as any[]) for (const rank of new Set((s.faces.meat?.encounter ?? []) as string[])) {
        const ids = pickCandidates(g.k, { faction: o.commission.target_faction, grade, rank } as any)
        if (!ids.length) continue
        const row = (t[`${grade}/${rank}`] ??= [0, 0, 0, 0, 0])
        for (const id of ids) { const r = (g.k.content.get('enemy', id) as any).grades; const gap = Math.min(5, Math.max(grade, r[0]), r[1]) - grade; const at = gap < 0 ? 4 : gap; row[at] = row[at]! + 1 / ids.length }
      }
    }
  }
  console.log('委託等級/位階：同級、高 1、高 2、高 3 以上、低於委託')
  for (const [k, r] of Object.entries(t).sort()) { const n = r.reduce((x, y) => x + y, 0); console.log(k, `n=${n.toFixed(0)}`, r.map((x) => `${Math.round(100 * x / n)}%`).join(' ')) }
}
