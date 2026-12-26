// v0.1.7 F13：夥伴有自己的屬性與基本功（F1）前後的勝率，分有喬、沒有喬。只量。
//   node tools/balance/v017-meat.mjs v017-meat-mates.ts n=40 sizes=1,2,4 grades=1,2,3 kinds=normal,elite,boss paths=gunner,fixer when=before,after jo=1,0 [brain=dumb]
// before：內容包拿掉 npc 的 attrs、skills（六項屬性都是 10、沒有基本功）。沒有喬的兩人隊輪流帶雷、奈奈、真白、零（每一位 n/4 場）。
import { args, makeParty, makeWorld, many, show, summary } from './v017-meat-lib'
const PATH_OF: Record<string, string> = { npc_jo: 'gunner', npc_ray: 'fixer', npc_nana: 'fixer', npc_mashiro: 'pilot', npc_zero: 'netrunner' }
const TEAMS: Record<string, string[][]> = {
  '1/1': [[]], '2/1': [['npc_jo']], '2/0': [['npc_ray'], ['npc_nana'], ['npc_mashiro'], ['npc_zero']],
  '4/1': [['npc_jo', 'npc_ray', 'npc_mashiro']], '4/0': [['npc_ray', 'npc_mashiro', 'npc_zero']],
}
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv)
  const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const n = Number(a.n ?? 40)
  for (const when of L('when', 'before,after')) {
    const g = makeWorld(engine, when === 'before' ? (c) => { for (const x of c.base.npc) { delete x.attrs; delete x.skills } } : undefined)
    for (const path of L('paths', 'gunner')) for (const size of L('sizes', '1,2,4').map(Number)) for (const jo of L('jo', '1,0')) {
      const teams = TEAMS[`${size}/${jo}`]
      if (!teams || (size === 1 && when === 'before')) continue
      for (const grade of L('grades', '1,2,3').map(Number)) for (const kind of L('kinds', 'normal,elite,boss')) {
        const rs = teams.flatMap((mates, t) => {
          const { state } = makeParty(g, path, grade, size, { mates, matePaths: mates.map((m) => PATH_OF[m]!) })
          return many(g, state, { kind, size, grade, n: Math.ceil(n / teams.length), brain: (a.brain ?? 'smart') as 'smart', seed: 1000 + t * 500 })
        })
        const s = summary(rs)
        console.log(JSON.stringify({ when, path, size, jo: size === 1 ? '-' : jo, grade, kind, win: s.win, lo: s.lo, hi: s.hi, n: s.n, rounds: s.rounds, hp: s.hp, text: show(s) }))
      }
    }
  }
}
