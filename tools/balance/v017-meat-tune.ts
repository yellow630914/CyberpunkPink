// 校正「認真的玩家」：每一路試幾組打法，哪一組贏最多就用哪一組（不碰遊戲數字）。
import { PATHS, STYLE, USED, args, makeParty, makeWorld, many, show, summary } from './v017-meat-lib'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine)
  for (const path of (a.paths ?? PATHS.join(',')).split(',')) for (const grade of (a.grades ?? '2').split(',').map(Number)) {
    const { state } = makeParty(g, path, grade, 1)
    const kind = a.kind ?? 'elite'
    console.log(path, grade, kind, 'dumb', show(summary(many(g, state, { kind, size: 1, grade, n: 60, brain: 'dumb' }))))
    for (const da of (a.track ?? 'min,hp').split(',')) for (const top of (a.df ?? '0.1,0.3,0.7').split(',').map(Number)) { USED.clear(); STYLE.track = da as 'min'; STYLE.df = top; console.log(path, grade, 'smart', da, top, show(summary(many(g, state, { kind, size: 1, grade, n: Number(a.n ?? 24) }))), [...USED].sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, v]) => `${k}:${v}`).join(' ')) }
  }
}
