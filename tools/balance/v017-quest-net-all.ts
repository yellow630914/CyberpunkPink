// v0.1.7 F13：任務線的內海戰，一個人（或帶夥伴）打得過幾成。只量。
//   nograde：沒寫等級的任務點（引擎照人站的那一區）當成第幾級，裝備也照它。
//   node tools/balance/v017-net-run.mjs v017-quest-net-all.ts --what=nodes|commissions --n=24 --teams=1 [--lag=0,1] [--only=cp_ray] [--scale=0] [--nograde=3] [--try=…] [--st=…]
// nodes：全部任務點的 netfight（敵人照人數縮，和任務點開戰同一支；--scale=0 照寫的；裝備＝那一場的等級減 lag）。
// commissions：任務委託裡主面是內海、或有「只能走內海」階段的：每一個只能走內海的階段打兩場（路上的一般遭遇、守閘門的），組合照人數縮，感載與重創帶到下一場、階段之間不休息；一樣的組合只量一次。
import { argsOf, mean, newGame, winText } from './v017-net-lib'
import { matesFor, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
import { drawnRanks } from '@engine/src/features/netrun/start'
import { netrunRules } from '@engine/src/features/netrun/rules'
import { sureAttacker } from '@engine/src/features/netrun/fight'
import { fewerNetFoes } from '@engine/src/features/quest/run'
import { endBattle } from '@engine/src/core/battle/step'
const FACTIONS = ['none', 'nightingale', 'kaleido', 'hizakura', 'orihime', 'starbelle', 'nectar']
export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv), n = Number(a.n ?? 24)
  const game = newGame(engine, 7, (c) => {
    // try=rg_queen/2b:en_a*1+en_b*2：試改那一點的敵人；st=en_x:0.8：那個敵人的感載上限再乘幾倍
    for (const x of (a.try ?? '').split(',').filter(Boolean)) { const [at, l] = x.split(':'), [q, n] = at!.split('/'); (c.quest as any[]).find((y) => y.id === q).nodes.find((y: any) => y.id === n).netfight.foes = l!.split('+').map((y) => ({ en: y.split('*')[0], n: Number(y.split('*')[1] ?? 1) })) }
    for (const x of (a.st ?? '').split(',').filter(Boolean)) { const [e, v] = x.split(':'); const m = (c.enemy as any[]).find((y) => y.id === e); const base = { ...(c.enemy as any[]).find((y) => y.id === m.base)?.mods, ...m.mods }; m.mods = { ...base, load: (base.load ?? 1) * Number(v) } }
  }) as any, s = game.state
  const nums = (k: string, d: string): number[] => (a[k] ?? d).split(',').map(Number)
  const quests = game.k.content.list('quest').filter((q: any) => !a.only || a.only.split(',').includes(q.id))
  const opts = quests.flatMap((q: any) => q.nodes.flatMap((x: any) => [x, ...(x.options ?? [])].map((o: any) => ({ key: `${q.id} ${x.id}`, o }))))
  const fresh = (i: number, gear: number, t: number): void => { s.battle = null; s.reports = []; s.snapshots = []; s.rng = { seed: 1000 + i, cursor: 0 }; realParty(game, gear, { abilities: true, mates: matesFor(i, t - 1) }) }
  const allies = (): any[] => s.party.map((id: string) => ({ from: 'actor', id }))
  if ((a.what ?? 'nodes') === 'nodes') {
    for (const { key, o } of opts.filter((x: any) => x.o.netfight)) for (const t of nums('teams', '1')) for (const lag of nums('lag', '0')) {
      const f = o.netfight, g = f.grade ?? Number(a.nograde ?? 1), gear = Math.max(1, g - lag)
      const foes = f.foes.flatMap((x: any) => Array.from({ length: x.n ?? 1 }, () => x.en))
      const res = Array.from({ length: n }, (_, i) => { fresh(i, gear, t); game.startBattle({ mode: 'net', grade: g, allies: allies(), foes: (a.scale === '0' ? foes : fewerNetFoes(game.k, foes, t)).map((id: string) => ({ from: 'enemy', id })), origin: { escapable: true } }, { snapshot: false }); return playNet(game, { style: 'smart', gear: 'deep' }) })
      console.log(JSON.stringify({ key, ...(a.try || a.st ? { 試: a.try ?? a.st } : {}), g, gear, team: t, escort: !!f.escort, foes: f.foes.map((x: any) => `${game.k.content.get('enemy', x.en)?.name}×${x.n ?? 1}`).join('、'), win: winText(res.filter((r) => r.outcome === 'win').length, n), rounds: +mean(res.map((r) => r.rounds)).toFixed(1) }))
    }
    return
  }
  const groups = new Map<string, { g: number; stages: string[][]; keys: string[] }>()
  for (const { key, o } of opts) for (const id of [o.commission, ...(o.variants ?? []).map((v: any) => v.commission)].filter((x: any) => typeof x === 'string')) {
    const c = game.k.content.get('commission', id)
    const only = (c?.stages ?? []).filter((x: any) => x.faces.net && Object.keys(x.faces).length === 1)
    if (!only.length) continue
    const st = only.map((x: any) => x.faces.net.encounter ?? ['elite', 'elite', 'minion']), sig = `${c.grade}/${JSON.stringify(st)}`
    if (!groups.has(sig)) groups.set(sig, { g: Number(c.grade), stages: st, keys: [] })
    groups.get(sig)!.keys.push(key)
  }
  for (const { g, stages, keys } of groups.values()) for (const t of nums('teams', '1')) for (const lag of nums('lag', '0')) {
    const gear = Math.max(1, g - lag), pass = stages.map(() => 0)
    for (let i = 0; i < n; i++) {
      fresh(i, gear, t)
      run: for (const [q, enc] of stages.entries()) {
        for (const [w, list] of [netrunRules(game.k).encounter.plain, enc].entries()) {
          const ranks = drawnRanks(list as never, {} as never, t)
          s.battle = null; s.reports = []; s.snapshots = []
          game.startBattle({ mode: 'net', grade: g, cover: 'medium', allies: allies(), foes: sureAttacker(ranks.map((rank: any, j: number) => ({ from: 'enemy_pick', faction: FACTIONS[(i + q) % FACTIONS.length], grade: g, rank, seed: `${i}/${q}/${w}/${j}` })) as never), field: { trace: 0 }, origin: { escapable: true, place: '模擬' } }, { snapshot: false })
          if (playNet(game, { style: 'smart', gear: 'deep' }).outcome !== 'win') break run
          game.commit(endBattle(game.k, s))
        }
        pass[q]!++
      }
    }
    console.log(JSON.stringify({ keys, g, gear, team: t, stages: stages.map((x) => `${x.map((r) => r[0]).join('')}→${drawnRanks(x as never, {} as never, t).map((r: any) => r[0]).join('')}`), 每一階段通過: pass.map((x) => Math.round(100 * x / n)), 全過: winText(pass.at(-1)!, n) }))
  }
}
