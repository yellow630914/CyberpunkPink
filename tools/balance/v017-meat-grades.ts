// 檢查：每一種遭遇挑到的敵人實際是幾級、哪些兵種（主表有沒有混進別級的敵人）。
//   node tools/balance/v017-meat.mjs v017-meat-grades.ts n=40
import { args, factionFor, foesOf, makeParty, makeWorld } from './v017-meat-lib'
// @ts-ignore
import { setupBattle } from '@engine/src/core/battle'
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv); const g = makeWorld(engine); const n = Number(a.n ?? 40)
  for (const size of [1, 3]) for (const grade of [1, 2, 3, 4, 5]) for (const kind of ['normal', 'elite', 'boss']) {
    const { state } = makeParty(g, 'gunner', grade, size); const c: Record<string, number> = {}; const wrong: Record<string, number> = {}
    for (let i = 0; i < n; i++) {
      const f = factionFor(g, state, i, kind, size, grade)
      const b: any = setupBattle(g.k, state, { mode: 'meat', grade, cover: 'medium', allies: state.party.map((id: string) => ({ from: 'actor', id })), foes: foesOf(kind, size, grade, f, `g${i}`) } as any)
      for (const u of Object.values((b.battle ?? b).units) as any[]) if (u.side === 'foe') { const key = `${u.rank}${u.grade}`; c[key] = (c[key] ?? 0) + 1; if (u.grade !== grade) wrong[`${f}/${u.enemy}`] = (wrong[`${f}/${u.enemy}`] ?? 0) + 1 }
    }
    console.log(size, grade, kind, JSON.stringify(c), Object.keys(wrong).length ? JSON.stringify(wrong) : '')
  }
}
