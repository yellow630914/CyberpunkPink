// v0.1.8 S4 第 4 項：剛開局的主角（真的建角、出身的建議組合、第 1 級、單人）在 I 級區打 1～3 個雜兵，照 I 級打與照 II 級打各贏幾成。
//   node tools/balance/v017-meat.mjs v018-street-foes.ts --n=40 [--origins=oldport,hive] [--foes=en_rouge_collector] [--counts=1,2,3] [--grades=1,2] [--brain=dumb|smart] [--build=gun|flat]
//   build：gun＝屬性與基本功照手上的武器配（反應或體格 17、那一項基本功買滿）；flat＝屬性平分、不買基本功（隨便配的人）。
//   --level=2 [--paths=gunner,melee]：改用 v017-meat-lib 照路數、等級做的主角（那一級的裝備與技能），打同一級、照勢力輪流挑的一般雜兵；等級高的區人數參考對不對用這個看。
// 遮蔽、地點用開戰的預設（任務點的 combat 沒寫 map 時就是這樣）。只讀引擎與世界包，結果印在 stdout。
import { FACTIONS, PATH_NAME, args, fight, makeParty, makeWorld, pct, show, summary } from './v017-meat-lib'
import type { Any, Result } from './v017-meat-lib'
// @ts-ignore
import { buildCreationReport, creationLimits, suggestedKit } from '@engine/src/features/creation'

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech']
/** 出身建議組合裡的主要武器吃哪一項屬性與基本功。 */
const BLADE = new Set(['sakura'])

function start(g: Any, origin: string, build: string): Any {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a: number, b: number) => b - a)
  const blade = BLADE.has(origin)
  const first = blade ? ['body', 'reflex', 'resolve', 'tech', 'intellect', 'charm'] : ['reflex', 'body', 'resolve', 'tech', 'intellect', 'charm']
  const order = build === 'gun' ? first : ATTRS
  const attrPick = Object.fromEntries(order.map((a, i) => [a, arr[i]]))
  const attrBonus: Any = build === 'gun' ? { [order[0]!]: lim.attrFree } : { body: 1, reflex: 1 }
  const skill = blade ? 'brawl' : 'firearms'
  const favor = g.k.content.get('origin', origin)?.favor?.choose_one?.[0]
  const base: Any = { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: build === 'gun' ? { [skill]: Math.min(lim.skillMax, lim.skillPoints) } : {}, perks: [] }
  const kit = suggestedKit(g.k, g.state, base)
  const draft = { ...base, gear: kit.gear, ...(kit.bridge ? { bridge: kit.bridge } : {}) }
  g.newGame({ seed: 20261228, setup: (state: Any, k: Any) => buildCreationReport(k, state, draft) })
  g.state.party = [g.state.pc]
  return g.state
}

function levels(g: Any, o: Record<string, string>): void {
  const paths = (o.paths ?? 'gunner,melee,fixer,socialite').split(','), n = Number(o.n ?? 40), brain = (o.brain ?? 'smart') as 'smart' | 'dumb'
  for (const grade of o.level!.split(',').map(Number)) for (const count of (o.counts ?? '1,2,3').split(',').map(Number)) {
    const total: Result[] = [], per: string[] = []
    for (const path of paths) {
      const { state } = makeParty(g, path, grade, 1)
      const rs = Array.from({ length: n }, (_, i) => fight(g, state, { seed: 5000 + i, grade, brain, foes: Array.from({ length: count }, (_x, j) => ({ from: 'enemy_pick', faction: FACTIONS.filter((f) => f !== 'nightingale')[i % (FACTIONS.length - 1)], grade, rank: 'minion', seed: `s${i}/${j}` })) }))
      total.push(...rs); per.push(`${PATH_NAME[path]} ${pct(summary(rs).win)}`)
    }
    console.log(`${brain}｜${grade} 級的主角打 ${count} 個同級雜兵：${show(summary(total))}（n=${total.length}）\n    ${per.join('、')}`)
  }
}

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const o = args(argv)
  const g = makeWorld(engine)
  if (o.level) return levels(g, o)
  const all = (g.k.content.list('origin') as Any[]).map((x) => x.id as string)
  const origins = o.origins ? o.origins.split(',') : all
  const foes = (o.foes ?? 'en_rouge_collector,en_rouge_thug,en_strp_driver,en_drone_patrol').split(',')
  const n = Number(o.n ?? 40), brain = (o.brain ?? 'smart') as 'smart' | 'dumb', build = o.build ?? 'gun'
  for (const grade of (o.grades ?? '1,2').split(',').map(Number)) for (const count of (o.counts ?? '1,2,3').split(',').map(Number)) {
    const total: Result[] = [], per: string[] = [], byOrigin: string[] = []
    const rows = new Map<string, Result[]>()
    for (const origin of origins) {
      const state = start(g, origin, build)
      const mine: Result[] = []
      for (const id of foes) {
        const rs = Array.from({ length: n }, (_, i) => fight(g, state, { seed: 5000 + i, grade: 1, brain, cover: null as Any, foes: Array.from({ length: count }, () => ({ from: 'enemy', id, grade })) }))
        rows.set(id, [...(rows.get(id) ?? []), ...rs]); mine.push(...rs); total.push(...rs)
      }
      byOrigin.push(`${g.k.content.get('origin', origin).name} ${pct(summary(mine).win)}`)
    }
    for (const [id, rs] of rows) per.push(`${g.k.content.get('enemy', id).name} ${pct(summary(rs).win)}`)
    console.log(`${build} ${brain}｜照 ${grade} 級打 ${count} 個：${show(summary(total))}（n=${total.length}）\n    敵人：${per.join('、')}\n    出身：${byOrigin.join('、')}`)
  }
}
