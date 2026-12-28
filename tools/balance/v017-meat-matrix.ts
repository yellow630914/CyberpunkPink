// 主表：路數 × 等級 × 遭遇 × 人數 × 打法 × 難度。每格一行 JSON（stdout）。
//   node tools/balance/v017-meat.mjs v017-meat-matrix.ts brain=smart sizes=1 grades=1,2,3,4,5 kinds=normal,elite,boss n=40 [paths=…] [diff=normal,hard] [cover=medium] [subdermal=1] [scale=0]
import { PATHS, USED, args, makeParty, makeWorld, many, show, summary } from './v017-meat-lib'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine)
  const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const n = Number(a.n ?? 40)
  for (const diff of L('diff', 'normal')) for (const size of L('sizes', '1').map(Number)) for (const grade of L('grades', '1,2,3,4,5').map(Number)) for (const path of L('paths', PATHS.join(','))) {
    const { state } = makeParty(g, path, grade, size, { difficulty: diff, subdermal: a.subdermal === '1', starter: a.starter === '1', ...(a.gels ? { gels: Number(a.gels) } : {}), ...(a.main ? { main: a.main } : {}), ...(a.side ? { side: a.side } : {}) })
    for (const kind of L('kinds', 'normal,elite,boss')) for (const cover of L('cover', 'medium')) {
      USED.clear()
      const s = summary(many(g, state, { kind, size, grade, n, brain: (a.brain ?? 'smart') as 'smart', cover, scale: a.scale !== '0', seed: Number(a.seed ?? 1000) }))
      const used = [...USED].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${k}:${v}`).join(' ')
      console.log(JSON.stringify({ tag: a.tag ?? '', brain: a.brain ?? 'smart', diff, size, grade, path, kind, cover, ...s, used, text: show(s) }))
    }
  }
}
