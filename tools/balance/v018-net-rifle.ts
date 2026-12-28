// v0.1.8 T2：內海拿步槍、狙擊的敵人被貼近之後退不退、有沒有拖長戰鬥。只量。
//   node tools/balance/v017-net-run.mjs v018-net-rifle.ts n=30 sizes=1,2 [foes=en_a@3,en_b@4]
// 貼近＝離最近的我方不到這把的最近射程。每一個這種敵人的回合：開始時貼近幾次、結束時還貼近幾次（沒退開）、其中有沒有開火、那幾發的命中率，和沒貼近的比。
// 改法對照不改引擎：mode=keep 是現在；mode=away 是每個敵人回合開始前，貼近而後一格是空的就先把他挪開（花 1 點），看回合數與勝率差多少。
import { mean, newGame } from './v017-net-lib'
import { args } from './v017-meat-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
type Any = any
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv), n = Number(a.n ?? 30), g = newGame(engine, 7) as Any, s = g.state
  const list = (a.foes ?? 'en_nc_lace_nurse@3,en_nc_lace_flux@3,en_kl_lace_keeper@3,en_whisper_navigator@3,en_whisper_ferryman@3,en_ng_chief@4,en_game_turret@2,en_kd_rundown@3').split(',')
  for (const x of list) for (const size of (a.sizes ?? '1,2').split(',').map(Number)) for (const mode of (a.modes ?? 'keep,away').split(',')) {
    const [id, gr] = x.split('@'), grade = Number(gr)
    let turns = 0, start = 0, end = 0
    const near = (b: Any, u: Any): boolean => { const w = u.weapons[u.wield]; const us = Object.values(b.units).filter((y: Any) => y.side === 'ally' && !y.out && y.slot > 0) as Any[]; return !!w && w.range[0] > 1 && us.length > 0 && Math.min(...us.map((y) => y.slot + u.slot - 1)) < w.range[0] }
    const rs = Array.from({ length: n }, (_, i) => {
      s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: 1000 + i, cursor: 0 }
      realParty(g, grade, { abilities: true, mates: matesFor(i, size - 1) })
      g.startBattle({ mode: 'net', grade, cover: 'medium', allies: s.party.map((y: string) => ({ from: 'actor', id: y })), foes: [{ from: 'enemy', id }], origin: { escapable: true } }, { snapshot: false })
      let cur = '', isNear = false
      const next = g.battleNext.bind(g)
      const me = (b: Any): Any => b.units[g.battleOptions()?.current]
      g.battleNext = (...r: Any[]) => {
        const u = me(g.battle)
        if (u?.side === 'foe' && `${g.battle.round}/${u.id}` !== cur) {
          cur = `${g.battle.round}/${u.id}`; turns++; isNear = near(g.battle, u)
          if (isNear) start++
          if (isNear && mode === 'away' && u.slot < 4 && u.ap.now >= 1 && !(Object.values(g.battle.units) as Any[]).some((y) => y.side === 'foe' && !y.out && y.slot === u.slot + 1)) { u.slot += 1; u.ap.now -= 1; isNear = near(g.battle, u) }
        }
        const out = next(...r)
        const b = g.battle
        if (u?.side === 'foe' && b && (b.result || me(b)?.id !== u.id)) { const v = b.units[u.id]; if (!v.out && near(b, v)) end++ }
        return out
      }
      try { return playNet(g, { style: 'smart', gear: 'deep' }) } finally { g.battleNext = next }
    })
    console.log(JSON.stringify({ 敵: g.k.content.get('enemy', id).name, 級: grade, 人: size, 走法: mode, 勝: `${Math.round(100 * rs.filter((r) => r.outcome === 'win').length / n)}%`, 回合: +mean(rs.map((r) => r.rounds)).toFixed(1), 敵人回合: turns, 開始時被貼近: `${Math.round(100 * start / turns)}%`, 結束時仍被貼近: `${Math.round(100 * end / turns)}%` }))
  }
}
