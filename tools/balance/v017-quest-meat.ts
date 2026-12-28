// v0.1.7 F13：任務寫死的現實戰（combat）。只量。
//   node tools/balance/v017-meat.mjs v017-quest-meat.ts quest=fc_honey node=3b n=40 grades=1,2 sizes=1,2,4 paths=gunner,fixer [foes=id*n,id*n]
// 夥伴是喬、雷、真白（真的屬性與基本功）；jo=0 換成雷、真白、零。敵人照任務點寫的，人數不縮。
import { args, fight, makeParty, makeWorld, show, summary } from './v017-meat-lib'
const JO = [['npc_jo', 'npc_ray', 'npc_mashiro'], ['gunner', 'fixer', 'pilot']], NO = [['npc_ray', 'npc_mashiro', 'npc_zero'], ['fixer', 'pilot', 'netrunner']]
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv), n = Number(a.n ?? 40), g = makeWorld(engine)
  const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const node = g.k.content.get('quest', a.quest).nodes.find((x: any) => x.id === a.node)
  const list = a.foes ? a.foes.split(',').map((x) => { const [en, k] = x.split('*'); return { en, n: Number(k ?? 1) } }) : node.combat.foes
  const foes = list.flatMap((f: any) => Array.from({ length: f.n ?? 1 }, () => ({ from: 'enemy', id: f.en })))
  for (const path of L('paths', 'gunner,fixer')) for (const grade of L('grades', '1,2').map(Number)) for (const size of L('sizes', '1,2,4').map(Number)) for (const jo of size === 1 ? ['1'] : L('jo', '1')) {
    const [mates, matePaths] = jo === '1' ? JO : NO
    const { state } = makeParty(g, path, grade, size, { mates, matePaths })
    let shown = ''
    const rs = Array.from({ length: n }, (_, i) => fight(g, state, { brain: 'smart', seed: 1000 + i, grade: node.combat.grade, foes, cover: 'medium', watch: (run: any) => { shown ||= (Object.values(run.battle.units) as any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} 生命${u.hp?.max}`).join('、') } }))
    console.log(JSON.stringify({ quest: a.quest, node: a.node, foes: a.foes ?? '現在', path, gear: grade, size, jo, text: show(summary(rs)), shown }))
  }
}
