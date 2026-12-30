// v0.1.9 H2：玩家按「自動戰鬥」（引擎代打）和「會玩的打法」打同一批戰鬥：勝率、回合、消耗。只量，不改數字。
//   node tools/balance/v017-net-run.mjs v019-auto.ts --where=meat|net --n=40 --grades=1,2,3 --sizes=1,3 --enc=normal|plain,guard,boss [--path=gunner] [--abil] [--seed=1000] [--from=0（從第幾場開始，分批跑用）] [--only=auto（只跑自動）]
//   內海另有 [--trace=0（開戰時的追蹤度）]；改前改後比對用 CPP_ENGINE=<改之前的 engine 複本>。v0.1.9 H10
// 現實用 v017-meat-lib（同級的裝備；三人是主角加喬、雷），內海用 v017-net-build（三人是主角加兩位真的夥伴）。同一場（種子、敵人、遮蔽）兩種打法各打一次。
// 自動＝核心的 aiStep，和 battleAuto({ anyone: true }) 同一條路；會玩的＝現實 smartStep、內海 playNet 的 smart。
import { BUILDS, FAST, foesOf, factionFor, fight, makeParty, makeWorld, wilson } from './v017-meat-lib'
import { argsOf, mean, newGame, pct } from './v017-net-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
import { drawnRanks } from '@engine/src/features/netrun/start'
import { netrunRules } from '@engine/src/features/netrun/rules'
import { sureAttacker } from '@engine/src/features/netrun/fight'

type Any = any
interface Row { win: boolean; stuck: boolean; rounds: number; left: number; pc: number; down: number; items: number; trace: number; peak: number; located: boolean; out: string }

const quickQty = (units: Any[]): number => units.reduce((s, u) => s + (u.quick ?? []).reduce((x: number, q: Any) => x + q.qty, 0), 0)
const alliesOf = (b: Any): Any[] => (Object.values(b.units) as Any[]).filter((u) => u.side === 'ally' && u.actor)

function line(head: Record<string, unknown>, a: Row[], b: Row[]): void {
  const n = a.length
  const f = (r: Row[]) => {
    const w = r.filter((x) => x.win); const [lo, hi] = wilson(w.length, n)
    return { 勝率: `${pct(w.length / n)}（${pct(lo)}～${pct(hi)}）`, 打不完: r.filter((x) => x.stuck).length, 回合: +mean(r.map((x) => x.rounds)).toFixed(1), 贏了剩: pct(mean(w.map((x) => x.left))), 主角剩: pct(mean(w.map((x) => x.pc))), 倒下: +mean(r.map((x) => x.down)).toFixed(2), 用掉道具: +mean(r.map((x) => x.items)).toFixed(2), ...(head.where === 'net' ? { 追蹤度: +mean(r.map((x) => x.trace)).toFixed(0), 最高追蹤度: +mean(r.map((x) => x.peak)).toFixed(0), 結束時九十以上: r.filter((x) => x.trace >= 90).length, 被定位: r.filter((x) => x.located).length } : {}) }
  }
  if (!b.length) { console.log(JSON.stringify({ ...head, n, 自動: f(a) })); return }
  const both = a.filter((x, i) => x.win && b[i]!.win).length
  console.log(JSON.stringify({ ...head, n, 自動: f(a), 會玩: f(b), 都贏: both, 只有會玩贏: b.filter((x, i) => x.win && !a[i]!.win).length, 只有自動贏: a.filter((x, i) => x.win && !b[i]!.win).length }))
}

function meat(engine: string, a: Record<string, string>, n: number, grades: number[], sizes: number[]): void {
  FAST.on = true
  const g = makeWorld(engine)
  const path = a.path ?? 'gunner'
  if (!BUILDS[path]) throw new Error(`沒有這條路：${path}`)
  for (const grade of grades) for (const size of sizes) for (const kind of (a.enc ?? 'normal').split(',')) {
    const { state } = makeParty(g, path, grade, size)
    const rows: Record<string, Row[]> = { dumb: [], smart: [] }
    for (let i = Number(a.from ?? 0), end = i + n; i < end; i++) {
      const seed = Number(a.seed ?? 1000) + i
      const foes = foesOf(kind, size, grade, factionFor(g, state, i, kind, size, grade), `s${seed}`)
      for (const brain of ['dumb', 'smart'] as const) {
        let start = 0
        const r = fight(g, state, { seed, foes: structuredClone(foes), grade, brain, samples: 1, watch: (run) => { if (!start) start = quickQty(alliesOf(run.battle)) } })
        const us = alliesOf(r.run.battle)
        rows[brain]!.push({ win: r.win, stuck: r.outcome === 'timeout', rounds: r.rounds, left: r.hp, pc: r.pcHp, down: us.filter((u) => u.out).length, items: start - quickQty(us), trace: 0, peak: 0, located: false, out: r.outcome })
      }
    }
    line({ where: 'meat', 等級: grade, 人數: size, 遭遇: kind, 路數: path }, rows.dumb!, rows.smart!)
  }
}

function net(engine: string, a: Record<string, string>, n: number, grades: number[], sizes: number[]): void {
  const game = newGame(engine, 7)
  const s = game.state as Any
  const factions = ['none', 'nightingale', 'kaleido', 'hizakura', 'sanctum', 'eden', 'orihime', 'starbelle', 'nectar', 'guard'].filter((f) => f === 'none' || game.k.content.has('faction', f))
  const at = Number(a.trace ?? 0)
  const hows = a.only === 'auto' ? (['auto'] as const) : (['auto', 'smart'] as const)
  for (const g of grades) for (const size of sizes) for (const enc of (a.enc ?? 'plain').split(',') as Array<'plain' | 'guard' | 'boss'>) {
    const rows: Record<string, Row[]> = { auto: [], smart: [] }
    let refused = 0
    for (let i = Number(a.from ?? 0), end = i + n; i < end; i++) for (const how of hows) {
      s.battle = null; s.reports = []; s.snapshots = []; if (Array.isArray(s.logArchive)) s.logArchive = []
      s.rng = { seed: Number(a.seed ?? 1000) + i, cursor: 0 }
      realParty(game, g, { abilities: a.abil === '1', mates: matesFor(i, size - 1) })
      const ranks = drawnRanks(netrunRules(game.k).encounter[enc] as never, {} as never, size)
      const foes = sureAttacker(ranks.map((rank, j) => ({ from: 'enemy_pick', faction: factions[i % factions.length]!, grade: g, rank, seed: `f${i}/${j}` })) as never)
      game.startBattle({ mode: 'net', grade: g, cover: 'medium', allies: s.party.map((id: string) => ({ from: 'actor', id })), foes, field: { trace: at }, origin: { escapable: true, place: '模擬' } } as never, { snapshot: false })
      const start = quickQty(alliesOf(game.battle))
      let out: string; let rounds: number; let peak = at
      if (how === 'smart') { const r = playNet(game, { style: 'smart', gear: 'auto' }); out = r.outcome; rounds = r.rounds } else {
        let steps = 0
        while (game.battle && !game.battle.result && ++steps < 1500 && game.battle.round <= 60) { if (game.battleNext({ anyone: true }).status !== 'applied') { refused++; break } peak = Math.max(peak, Number(game.battle?.field?.trace ?? 0)) }
        out = game.battle?.result?.outcome ?? 'stuck'; rounds = game.battle?.round ?? 0
      }
      const b = game.battle as Any
      const us = alliesOf(b)
      const room = (u: Any): number => (u.out ? 0 : 1 - (u.layers * u.load.max + u.load.now) / ((u.layersMax + 1) * u.load.max))
      rows[how]!.push({ win: out === 'win', stuck: out === 'stuck', rounds, left: mean(us.map(room)), pc: room(us.find((u) => u.actor === s.pc)), down: us.filter((u) => u.out).length, items: start - quickQty(us), trace: Number(b.field?.trace ?? 0), peak: Math.max(peak, Number(b.field?.trace ?? 0)), located: b.field?.located === true, out })
    }
    line({ where: 'net', 等級: g, 人數: size, 遭遇: enc, 技能: a.abil === '1', 開戰追蹤度: at, ...(refused ? { 代打被擋: refused } : {}) }, rows.auto!, rows.smart!)
  }
}

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv)
  const grades = (a.grades ?? '1,2,3').split(',').map(Number); const sizes = (a.sizes ?? '1,3').split(',').map(Number)
  ;(a.where === 'net' ? net : meat)(engine, a, Number(a.n ?? 40), grades, sizes)
}
