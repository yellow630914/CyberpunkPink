// 委託的錢：真的用中間人的生成器抽 60 天的看板，算每一級、每種規模的報酬、抽成、夥伴分走的、主角實拿；再配上支出的牌價。
//   node tools/balance/v017-meat.mjs v017-meat-econ.ts [days=40]
import { args, makeParty, makeWorld } from './v017-meat-lib'
// @ts-ignore
import { generate } from '@engine/src/features/fixer/gen'
// @ts-ignore
import { REP_TIER_MIN } from '@engine/src/core/rules/grades'
// @ts-ignore
import { meterOf } from '@engine/src/core/state/meters'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine); const { state } = makeParty(g, 'gunner', 1, 1)
  const rows: any[] = []
  const fixers = g.k.content.list('fixer') as any[]
  for (const rep of [0, 1, 2, 3, 4, 5]) {
    // 信譽推到那一階的門檻
    const want = REP_TIER_MIN[rep]!
    g.k.changes.applyAll(state, [{ op: 'meter', kind: 'rep', key: '_', delta: want - meterOf(g.k, state, 'rep') }])
    for (const f of fixers) for (let d = 0; d < Number(a.days ?? 20); d++) {
      const o = generate(g.k, { ...state, rng: { seed: state.rng.seed, cursor: 0 } }, { fixer: f, seed: `${f.id}/${rep}/${d}` })
      if (o) rows.push({ rep, grade: o.commission.grade, scale: o.commission.scale, stages: o.commission.stages.length, reward: o.reward, cut: f.cut ?? 0.1, main: Object.keys(o.commission.stages.at(-1).faces)[0], fights: o.commission.stages.filter((s: any) => s.faces.meat).length })
    }
  }
  const by = new Map<string, any[]>()
  for (const r of rows) for (const key of [`${r.grade}/${r.scale}`, `${r.grade}/全部`]) by.set(key, [...(by.get(key) ?? []), r])
  const mean = (xs: number[]): number => xs.reduce((x, y) => x + y, 0) / xs.length
  for (const [key, xs] of [...by].sort()) console.log(key, `${xs.length} 件`, `報酬平均 ${mean(xs.map((x) => x.reward)).toFixed(0)}（${Math.min(...xs.map((x) => x.reward))}～${Math.max(...xs.map((x) => x.reward))}）`, `段數 ${mean(xs.map((x) => x.stages)).toFixed(1)}`, `有現實面的段 ${mean(xs.map((x) => x.fights)).toFixed(1)}`, `抽成 ${(mean(xs.map((x) => x.cut)) * 100).toFixed(0)}%`)
  console.log('每一階信譽看板上的等級：', [0, 1, 2, 3, 4, 5].map((r) => { const xs = rows.filter((x) => x.rep === r); return `${r}階 ` + [1, 2, 3, 4, 5].map((q) => `${q}級${Math.round(100 * xs.filter((x) => x.grade === q).length / Math.max(1, xs.length))}%`).join(' ') }).join('｜'))
}
