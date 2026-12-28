// v0.1.7 平衡分析：內海（一般子網）與深海的單場戰鬥。
//   node tools/balance/v017-net-run.mjs v017-net-battle.ts --n=200 --grades=1,2 --mates=0,2 --where=subnet|deep --enc=plain,guard,boss --policy=simple|smart --gear=auto [--abil] [--patch=名字] [--team=real [--grow]] [--bossload=0.5]
// 敵人照遊戲的規矩抽（enemy_pick、深海照海域抽），人數照遊戲的縮減（少一人扣 1.5 點）。輸出一行一格 JSON，最後一張表。
import { argsOf, mean, newGame, quant, winText } from './v017-net-lib'
import type { BuildOpts } from './v017-net-build'
import { matesFor, party, realParty } from './v017-net-build'
import { playNet } from './v017-net-play'
import { PATCHES, UNIT_PATCH } from './v017-net-patches'
import { drawnRanks } from '@engine/src/features/netrun/start'
import { netrunRules } from '@engine/src/features/netrun/rules'
import { sureAttacker } from '@engine/src/features/netrun/fight'
import { pickBoss, pickFoe } from '@engine/src/features/deep/foes'
import { deepRules } from '@engine/src/features/deep/model'

const FACTIONS = ['none', 'nightingale', 'kaleido', 'hizakura', 'sanctum', 'eden', 'orihime', 'starbelle', 'nectar', 'guard']

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv)
  const n = Number(a.n ?? 100)
  const grades = (a.grades ?? '1,2,3,4,5').split(',').map(Number)
  const mates = (a.mates ?? '0,2').split(',').map(Number)
  const encs = (a.enc ?? 'plain').split(',') as Array<'plain' | 'guard' | 'boss'>
  const deep = a.where === 'deep'
  const game = newGame(engine, 7, a.patch ? PATCHES[a.patch] : undefined)
  const unitPatch = a.patch ? UNIT_PATCH[a.patch] : undefined
  const factions = FACTIONS.filter((f) => f === 'none' || game.k.content.has('faction', f))
  const seas = deep ? game.k.content.list<any>('deep_sea').map((s) => s.id) : []
  const s = game.state as any
  const build: BuildOpts = { abilities: a.abil === '1', scripts: a.noscript !== '1' }
  for (const g of grades) for (const m of mates) for (const enc of encs) {
    const res: any[] = []
    for (let i = 0; i < n; i++) {
      s.battle = null; s.reports = []; s.snapshots = []; s.logArchive = Array.isArray(s.logArchive) ? [] : s.logArchive
      s.rng = { seed: 1000 + i, cursor: 0 }
      if (a.team === 'real') realParty(game, g, { ...build, mates: matesFor(i, m), grow: a.grow === '1' })
      else party(game, g, m, build)
      const rr = netrunRules(game.k)
      const ranks = drawnRanks(rr.encounter[enc] as never, {} as never, m + 1)
      const faction = factions[i % factions.length]!
      const foes = deep
        ? ranks.map((rank, j) => {
          const boss = enc === 'boss' && rank === 'boss' ? pickBoss(game.k, deepRules(game.k), i % 2 ? 'vortex' : 'whale', i, `b/${j}`) : null
          return { from: 'enemy', id: boss ?? pickFoe(game.k, s, deepRules(game.k), { sea: seas[i % seas.length]!, rank, seed: i, key: `x/${j}` })!.id, grade: g }
        })
        : sureAttacker(ranks.map((rank, j) => ({ from: 'enemy_pick', faction, grade: g, rank, seed: `f${i}/${j}` })) as never)
      try {
        game.startBattle({ mode: 'net', grade: g, cover: 'medium', allies: s.party.map((id: string) => ({ from: 'actor', id })), foes, field: deep ? {} : { trace: Number(a.trace ?? 0) }, origin: { escapable: true, place: '模擬' } } as never, { snapshot: false })
      } catch (e) { res.push({ outcome: 'error', msg: String((e as Error).message).slice(0, 100) }); continue }
      // --bossload=0.5：開戰後把首領的感載上限改乘這個倍率（stats.ts 自己還有倍率的話會疊上去）
      if (a.bossload) for (const u of Object.values((game.battle as any).units) as any[]) if (u.side === 'foe' && u.load && (u.rank ?? game.k.content.get<any>('enemy', u.enemy)?.rank) === 'boss') u.load.max = Math.max(1, Math.round(u.load.max * Number(a.bossload)))
      if (unitPatch) unitPatch(game)
      const r = playNet(game, { style: (a.policy ?? 'smart') as never, gear: (a.gear ?? 'auto') as never })
      const us = Object.values((game.battle as any).units) as any[]
      const al = us.filter((u) => u.side === 'ally'), fo = us.filter((u) => u.side === 'foe')
      const stuckLong = fo.some((u) => u.slot === 1 && !u.out && (u.weapons[u.wield]?.range?.[0] ?? 1) >= 3)
      res.push({ ...r, foes: fo.map((u) => u.enemy), n: fo.length,
        over: al.reduce((x, u) => x + (u.uses?.overloads ?? u.layers), 0) / al.length, down: al.filter((u) => u.out).length,
        load: mean(al.map((u) => u.out ? 1 : (u.layers * u.load.max + u.load.now) / ((u.layersMax + 1) * u.load.max))),
        broke: al.filter((u) => (u.ext.net?.broken ?? []).length || u.ext.net?.dice_loss).length / al.length, heavy: al.filter((u) => u.ext.net?.heavy).length / al.length, dice: al.filter((u) => u.ext.net?.dice_loss).length / al.length,
        located: (game.battle as any).field?.located === true, fbroke: fo.filter((u) => (u.ext.net?.broken ?? []).length || u.ext.net?.dice_loss).length, long: stuckLong })
    }
    const okd = res.filter((r) => r.outcome !== 'error')
    const win = okd.filter((r) => r.outcome === 'win').length
    const lose = okd.filter((r) => r.outcome === 'lose').length
    console.log(JSON.stringify({ where: deep ? 'deep' : 'subnet', g, team: m + 1, enc, foeN: +mean(okd.map((r) => r.n)).toFixed(1), n: okd.length, win: winText(win, okd.length), lose, located: okd.filter((r) => r.located).length, stuck: okd.filter((r) => r.outcome === 'stuck').length, other: okd.length - win - lose,
      err: res.length - okd.length, rounds: +mean(okd.map((r) => r.rounds)).toFixed(1), r90: quant(okd.map((r) => r.rounds), 0.9), loadUsed: +mean(okd.map((r) => r.load)).toFixed(2), down: +mean(okd.map((r) => r.down)).toFixed(2),
      broke: +mean(okd.map((r) => r.broke)).toFixed(2), heavy: +mean(okd.map((r) => r.heavy)).toFixed(2), dice: +mean(okd.map((r) => r.dice)).toFixed(2) }))
    if (a.detail) {
      const by: Record<string, [number, number]> = {}
      for (const r of okd) for (const id of new Set(r.foes as string[])) { by[id] ??= [0, 0]; by[id]![0] += r.outcome === 'win' ? 1 : 0; by[id]![1]++ }
      console.log('  ', Object.entries(by).filter(([, v]) => v[1] >= 3).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]).map(([id, v]) => `${id} ${v[0]}/${v[1]}`).join(' | '))
      const msgs = [...new Set(res.filter((r) => r.outcome === 'error').map((r) => r.msg))]
      if (msgs.length) console.log('   錯誤', msgs.join(' / '))
    }
  }
}
