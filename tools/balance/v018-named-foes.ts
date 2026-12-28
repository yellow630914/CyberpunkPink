// v0.1.8 G2：委託面指定的人（encounter_who）打得過幾成。只量，不改任何東西。
//   node tools/balance/v017-meat.mjs v018-named-foes.ts face=meat n=30 sizes=1,2,4 [paths=gunner] [only=fx_monroe,rg_ako] [samples=3] [brain=dumb] [before=<改之前的 pack.json>]
//   node tools/balance/v017-net-run.mjs v018-named-foes.ts face=net n=30 sizes=1,2,4 [only=…] [before=…]
// 每一段照委託開戰的做法湊人：前幾位是指定的人（commission/guards.ts 的 namedRef），其餘照位階抽目標勢力，再照人數縮減；裝備＝委託等級。
// before 有給時，同一段用舊的 encounter（照位階抽）多量一次。現實面用 v017-meat-lib 的隊伍與「認真的玩家」（brain=dumb 是內建代打，當作不熟的人），內海面用 v017-net-play 的 smart。
import { readFileSync } from 'node:fs'
import { args, fight, makeParty, makeWorld, show, summary } from './v017-meat-lib'
import { mean, newGame, winText } from './v017-net-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
// @ts-ignore
import { encounterPoints, scaleEncounter } from '@engine/src/core/rules/encounter'
// @ts-ignore
import { namedRef } from '@engine/src/features/commission/guards'
type Any = any
const ELSE = ['police', 'nectar', 'chrome', 'hizakura', 'starbelle', 'kaleido', 'nightingale']
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv), n = Number(a.n ?? 30), mode = (a.face ?? 'meat') as 'meat' | 'net'
  const L = (k: string, d: string): string[] => (a[k] ?? d).split(',')
  const g = (mode === 'meat' ? makeWorld(engine) : newGame(engine, 7)) as Any
  const old: Any[] = a.before ? JSON.parse(readFileSync(a.before, 'utf8')).content.commission : []
  const able = new Map<string, boolean>()
  /** 這個戰場、這一級、這個勢力抽得到這個位階嗎（正式的委託也會換一個勢力派人） */
  const can = (state: Any, faction: string, grade: number, rank: string): boolean => {
    const key = `${faction}/${grade}/${rank}`
    if (!able.has(key)) { try { g.k.battle.getUnitSource('enemy_pick')({ from: 'enemy_pick', faction, grade, rank, seed: 't', stable: true }, { k: g.k.battle, state, side: 'foe', mode, grade, allyCount: 1 }); able.set(key, true) } catch { able.set(key, false) } }
    return able.get(key)!
  }
  const foesOf = (state: Any, c: Any, enc: string[], who: string[], size: number, i: number): Any[] => {
    const refs = enc.map((rank, j) => {
      const one = who[j] ? namedRef(g.k, state, who[j], c.grade, mode) : undefined
      const f = [c.target_faction, ...ELSE].find((x) => can(state, x, c.grade, rank)) ?? c.target_faction
      return one ?? { from: 'enemy_pick', faction: f, grade: c.grade, rank, seed: `${i}/${j}`, stable: true }
    })
    const foes = scaleEncounter(refs as never, encounterPoints(enc as never), size).foes as Any[]
    const at = foes.findIndex((f) => f.from === 'enemy_pick')
    return foes.map((f, j) => (j === at ? { ...f, mates: structuredClone(foes.filter((_, q) => q !== at)) } : f))
  }
  for (const c of g.k.content.list('commission') as Any[]) for (const [q, st] of c.stages.entries()) {
    const face = st.faces[mode]
    if (!face?.encounter_who?.length || (a.only && !L('only', '').some((x) => c.id.startsWith(x)))) continue
    const was = old.find((x) => x.id === c.id)?.stages[q]?.faces[mode]
    for (const size of L('sizes', '1,2,4').map(Number)) for (const [when, f] of [['現在', face], ...(was?.encounter?.length ? [['以前', was]] : [])] as Array<[string, Any]>) {
      let shown = '', text = ''
      if (mode === 'meat') for (const p of L('paths', 'gunner')) {
        const { state } = makeParty(g, p, c.grade, size, { mates: ['npc_jo', 'npc_ray', 'npc_mashiro'], matePaths: ['gunner', 'fixer', 'pilot'] })
        const rs = Array.from({ length: n }, (_, i) => fight(g, state, { brain: (a.brain ?? 'smart') as 'smart' | 'dumb', seed: 1000 + i, grade: c.grade, foes: foesOf(state, c, f.encounter, f.encounter_who ?? [], size, i), cover: 'medium', samples: Number(a.samples ?? 3), watch: (run: Any) => { shown ||= (Object.values(run.battle.units) as Any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} ${u.hp?.max}`).join('、') } }))
        text += `${p} ${show(summary(rs))} `
      } else {
        const s = g.state
        const rs = Array.from({ length: n }, (_, i) => {
          s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: 1000 + i, cursor: 0 }
          realParty(g, c.grade, { abilities: true, mates: matesFor(i, size - 1) })
          g.startBattle({ mode: 'net', grade: c.grade, cover: 'medium', allies: s.party.map((id: string) => ({ from: 'actor', id })), foes: foesOf(s, c, f.encounter, f.encounter_who ?? [], size, i), field: { trace: 0 }, origin: { escapable: true } }, { snapshot: false })
          shown ||= (Object.values(s.battle.units) as Any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} ${u.load?.max}×${u.layersMax ?? 1}`).join('、')
          return playNet(g, { style: 'smart', gear: 'deep' })
        })
        text = `勝 ${winText(rs.filter((r) => r.outcome === 'win').length, n)}｜${mean(rs.map((r) => r.rounds)).toFixed(1)} 回合`
      }
      console.log(JSON.stringify({ id: c.id, 段: q + 1, 級: c.grade, 人: size, 哪一版: when, 敵: shown, 結果: text.trim() }))
    }
  }
}
