// v0.1.8 T2：具名敵人的每一場（任務點寫死的與委託指定的）打得過幾成。只量，不改任何東西。
//   node tools/balance/v017-net-run.mjs v018-bosses.ts face=meat|net n=30 sizes=1,2,4 brains=smart,dumb [only=fx_mara/4c,fc_suppress_c_lily] [paths=gunner] [samples=2]
//     [set='en_nm_x.mods.hp=0.9;en_nm_x.strength=1'] [enc='fx_a_c_b/5=boss,minion'] [foes='rg_xian/2a=en_a*1+en_b*2@3'（@ 後面是等級）] [grade='pth_gunner_c_6=2'] [all=1] [from=1000]
// set、enc、foes、grade 是試改（只在這一次的記憶體裡）；set 寫 mods 的某一項時，先把 base 的 mods 抄過來（引擎的 mods 整組蓋掉 base 的）。
// 沒寫 only 是全部有具名敵人的場次；all=1 連沒有具名敵人的任務點也量。敵人的來法照正式開戰：任務點的現實戰照寫的放、內海照人數縮；委託照 encounter 與 encounter_who 湊、照人數縮。
// 現實：smart＝v017-meat-lib 的認真玩家，dumb＝內建代打（不熟的人）。內海：smart＝v017-net-play 的 smart（深檔），dumb＝simple（只會攻擊、換構裝、回填，不換檔）。裝備＝那一場的等級。
import { FAST, args, fight, makeParty, makeWorld, summary } from './v017-meat-lib'
import { mean, newGame } from './v017-net-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
// @ts-ignore
import { encounterPoints, scaleEncounter } from '@engine/src/core/rules/encounter'
// @ts-ignore
import { namedRef } from '@engine/src/features/commission/guards'
// @ts-ignore
import { fewerNetFoes } from '@engine/src/features/quest/run'
type Any = any
const ELSE = ['police', 'nectar', 'chrome', 'hizakura', 'starbelle', 'kaleido', 'nightingale']
const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }
const num = (g: Any): number => ROMAN[g] ?? Number(g)
const split = (s: string | undefined, by: string): string[] => (s ?? '').split(by).filter(Boolean)
function patch(c: Any, a: Record<string, string>): void {
  const by = (kind: string, id: string): Any => { const x = c[kind].find((y: Any) => y.id === id); if (!x) throw new Error(`沒有 ${id}`); return x }
  for (const x of split(a.set, ';')) {
    const at = x.indexOf('='), [id, ...keys] = x.slice(0, at).split('.'), v = JSON.parse(x.slice(at + 1)), e = by('enemy', id!)
    if (keys[0] === 'mods' && !e.mods) e.mods = structuredClone(e.base ? by('enemy', e.base).mods ?? {} : {})
    let o = e
    for (const k of keys.slice(0, -1)) o = o[k] ??= {}
    if (v === null) delete o[keys.at(-1)!]; else o[keys.at(-1)!] = v
  }
  for (const x of split(a.enc, ';')) { const [at, l] = x.split('='), [id, st] = at!.split('/'); by('commission', id!).stages[Number(st) - 1].faces[a.face ?? 'meat'].encounter = l!.split(',') }
  for (const x of split(a.foes, ';')) { const [at, l] = x.split('='), [q, n] = at!.split('/'); const node = by('quest', q!).nodes.find((y: Any) => y.id === n), [who, g] = l!.split('@'), f = node.combat ?? node.netfight; if (g) f.grade = Number(g); f.foes = who!.split('+').map((y) => ({ en: y.split('*')[0], n: Number(y.split('*')[1] ?? 1) })) }
  for (const x of split(a.grade, ';')) { const [id, g] = x.split('='); by('commission', id!).grade = Number(g) }
}
export async function main(argv: string[], { engine }: any): Promise<void> {
  const a = args(argv.map((x) => x.replace(/^(\w+)=/, '$1='))) as Record<string, string>
  for (const x of argv) { const at = x.indexOf('='); if (at > 0) a[x.slice(0, at).replace(/^--/, '')] = x.slice(at + 1) }
  FAST.on = a.fast !== '0'
  const from = Number(a.from ?? 1000)
  const n = Number(a.n ?? 30), face = (a.face ?? 'meat') as 'meat' | 'net', only = split(a.only, ','), brains = split(a.brains ?? 'smart,dumb', ',')
  const g = (face === 'meat' ? makeWorld(engine, (c: Any) => patch(c.base, a)) : newGame(engine, 7, (c: Any) => patch(c, a))) as Any
  const enemy = (id: string): Any => g.k.content.get('enemy', id)
  const want = (key: string): boolean => !only.length || only.some((x) => key === x || key.startsWith(`${x}/`))
  const able = new Map<string, boolean>()
  const can = (state: Any, faction: string, grade: number, rank: string): boolean => {
    const key = `${faction}/${grade}/${rank}`
    if (!able.has(key)) { try { g.k.battle.getUnitSource('enemy_pick')({ from: 'enemy_pick', faction, grade, rank, seed: 't', stable: true }, { k: g.k.battle, state, side: 'foe', mode: face, grade, allyCount: 1 }); able.set(key, true) } catch { able.set(key, false) } }
    return able.get(key)!
  }
  const fights: Array<{ key: string; grade: number; foes: (state: Any, size: number, i: number) => Any[] }> = []
  for (const q of g.k.content.list('quest') as Any[]) for (const node of q.nodes) for (const o of [node, ...(node.options ?? [])]) {
    const f = face === 'meat' ? o.combat : o.netfight, key = `${q.id}/${node.id}`
    if (!f || !want(key)) continue
    const ids = f.foes.flatMap((x: Any) => Array.from({ length: x.n ?? 1 }, () => x.en))
    const named = ids.map(enemy).filter((e: Any) => e?.named && e.rank !== 'minion')
    if (!named.length && !a.all && !only.length) continue
    fights.push({ key, grade: f.grade ?? named[0]?.grades[0] ?? Number(a.nograde ?? 2), foes: (_s, size) => (face === 'net' ? fewerNetFoes(g.k, ids, size) : ids).map((id: string) => ({ from: 'enemy', id })) })
  }
  for (const c of g.k.content.list('commission') as Any[]) for (const [q, st] of c.stages.entries()) {
    const f = st.faces[face], key = `${c.id}/${q + 1}`, grade = num(c.grade)
    if (!f?.encounter?.length || !want(key) || (!f.encounter_who?.length && !only.length)) continue
    fights.push({ key, grade, foes: (state, size, i) => {
      const who = f.encounter_who ?? []
      const refs = f.encounter.map((rank: string, j: number) => (who[j] ? namedRef(g.k, state, who[j], grade, face) : undefined)
        ?? { from: 'enemy_pick', faction: [c.target_faction, ...ELSE].find((x) => can(state, x, grade, rank)) ?? c.target_faction, grade, rank, seed: `${i}/${j}`, stable: true })
      const foes = scaleEncounter(refs as never, encounterPoints(f.encounter as never), size).foes as Any[]
      const at = foes.findIndex((x) => x.from === 'enemy_pick')
      return foes.map((x, j) => (j === at ? { ...x, mates: structuredClone(foes.filter((_, y) => y !== at)) } : x))
    } })
  }
  for (const x of fights) for (const size of split(a.sizes ?? '1,2,4', ',').map(Number)) {
    let shown = ''
    const out: Record<string, string> = {}
    for (const brain of brains) for (const p of face === 'meat' ? split(a.paths ?? 'gunner', ',') : ['net']) {
      let win = 0, rounds = 0, left = 0
      if (face === 'meat') {
        const { state } = makeParty(g, p, x.grade, size, { mates: ['npc_jo', 'npc_ray', 'npc_mashiro'], matePaths: ['gunner', 'fixer', 'pilot'] })
        const s = summary(Array.from({ length: n }, (_, i) => fight(g, state, { brain: brain as 'smart' | 'dumb', seed: from + i, grade: x.grade, foes: x.foes(state, size, from + i), cover: 'medium', samples: Number(a.samples ?? 2), watch: (run: Any) => { shown ||= (Object.values(run.battle.units) as Any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} ${u.hp?.max}`).join('、') } })))
        win = s.win; rounds = s.rounds; left = s.hp
      } else {
        const s = g.state
        const rs = Array.from({ length: n }, (_, i) => {
          s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: from + i, cursor: 0 }
          realParty(g, x.grade, { abilities: true, mates: matesFor(from + i, size - 1) })
          g.startBattle({ mode: 'net', grade: x.grade, ...(x.key.includes('_c_') ? { cover: 'medium', field: { trace: 0 } } : {}), allies: s.party.map((id: string) => ({ from: 'actor', id })), foes: x.foes(s, size, from + i), origin: { escapable: true } }, { snapshot: false })
          shown ||= (Object.values(s.battle.units) as Any[]).filter((u) => u.side === 'foe').map((u) => `${u.name} ${u.load?.max}×${u.layersMax + 1}`).join('、')
          return playNet(g, brain === 'smart' ? { style: 'smart', gear: 'deep' } : { style: 'simple' })
        })
        win = rs.filter((r) => r.outcome === 'win').length / n; rounds = mean(rs.map((r) => r.rounds))
      }
      out[p === 'net' || !a.paths ? brain : `${brain}/${p}`] = `${Math.round(100 * win)}%（${rounds.toFixed(1)} 回合${face === 'meat' ? `，剩 ${Math.round(100 * left)}%` : ''}）`
    }
    console.log(JSON.stringify({ 場: x.key, 級: x.grade, 人: size, ...out, 敵: shown }))
  }
}
