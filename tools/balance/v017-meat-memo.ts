// 檢查：記住被動效果（memo）前後，同一批種子的結果一模一樣。
import { fight, foesOf, makeParty, makeWorld } from './v017-meat-lib'
export async function main(_: string[], { engine }: any): Promise<void> {
  const g = makeWorld(engine); let bad = 0
  for (const p of ['gunner', 'medic', 'pilot', 'netrunner']) {
    const { state } = makeParty(g, p, 2, 3)
    for (let i = 0; i < 6; i++) {
      const r = [true, false].map((memo) => { const x = fight(g, state, { brain: 'dumb', seed: 50 + i, grade: 2, foes: foesOf('boss', 3, 2, 'starbelle', `m${i}`), memo }); return `${x.outcome}/${x.rounds}/${x.hp}` })
      if (r[0] !== r[1]) { bad++; console.log(p, i, r) }
    }
  }
  console.log(`不一樣的場數：${bad}／24`)
}
