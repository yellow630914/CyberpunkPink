// v0.1.7 平衡分析：內海戰鬥的自動打法。simple 和 testkit/netPlay.ts 一樣（只會攻擊、換構裝、回填）；smart 多會：
// 集火最快倒的人、選同步檔位、感載高時貼退熱貼、用技能（迴圈、灌頂、破冰、黑冰）、標記。真人還會用位置、造牆、斷路、釘住、腳本、撤退，所以 smart 仍比熟手差。
import type { Game } from '@engine/src'

export type Gear = 'shallow' | 'standard' | 'deep' | 'auto'
export interface Policy { style: 'simple' | 'smart'; gear?: Gear }
export interface Outcome { outcome: string; rounds: number; steps: number }

const left = (u: any): number => (u.layersMax - u.layers) * u.load.max + (u.load.max - u.load.now)

export function playNet(game: Game, p: Policy, maxSteps = 1500): Outcome {
  let steps = 0
  while (game.battle && !game.battle.result) {
    if (++steps > maxSteps) return { outcome: 'stuck', rounds: game.battle.round, steps }
    if (game.battle.round > 60) return { outcome: 'stuck', rounds: game.battle.round, steps }
    const o = game.battleOptions()
    if (!o || o.waiting === 'over') break
    if (o.waiting === 'ai') {
      const r = game.battleNext()
      if (r.status !== 'applied') throw new Error(`AI 一步沒成立：${(r.reasons ?? []).join(' ')}`)
      continue
    }
    const b = game.battle as any
    const u = b.units[o.current!]
    const act = (id: string): any => o.actions.find((a: any) => a.id === id && a.ok)
    let input: any
    if (p.style === 'smart') input = smart(b, u, act, p.gear ?? 'auto')
    else input = simple(o, b, u, act)
    input ??= { action: 'end_turn' }
    let r = game.battleAct(input)
    if (r.status !== 'applied' && input.action !== 'end_turn') r = game.battleAct({ action: 'end_turn' } as never)
    if (r.status !== 'applied') throw new Error(`我方一步沒成立（${input.action}）：${(r.reasons ?? []).join(' ')}`)
  }
  return { outcome: game.battle?.result?.outcome ?? 'none', rounds: game.battle?.round ?? 0, steps }
}

function simple(o: any, b: any, u: any, ok: (id: string) => any): any {
  const strike = ok('net_attack') ?? ok('net_melee')
  const t = strike?.targets.find((x: any) => !x.blocks.length && 'unit' in x.target)
  if (t) return { action: strike.id, target: t.target }
  if (ok('net_swap') && u.weapons.length > 1 && !ok('net_attack') && (u.ext.net?.broken ?? []).includes(u.weapons[u.wield]?.id)) return { action: 'net_swap' }
  if (ok('net_refill') && (u.pools.ram?.now ?? 99) < 2) return { action: 'net_refill' }
  return null
}

function smart(b: any, u: any, ok: (id: string) => any, gear: Gear): any {
  const foes = Object.values(b.units).filter((x: any) => x.side === 'foe' && !x.out) as any[]
  const hot = u.load.now / u.load.max
  // 檔位：auto 是平常深檔打人、感載過四成或層數快滿退淺檔
  const net = u.ext.net ?? {}
  const caps = ['shallow', 'standard', 'deep', 'full']
  let want = gear === 'auto' ? (hot >= 0.35 || u.layers >= u.layersMax ? 'shallow' : 'standard') : gear
  if (caps.indexOf(want) > caps.indexOf(net.sync_max)) want = net.sync_max
  if (ok('net_shift') && net.sync !== want && !u.uses['turn:shift']) return { action: 'net_shift', pick: { gear: want } }
  if (hot >= 0.5 && ok('net_script') && (u.quick ?? []).some((q: any) => q.qty > 0 && q.item.includes('cooldown'))) return { action: 'net_script', target: { unit: u.id }, pick: { item: u.quick.find((q: any) => q.item.includes('cooldown')).item } }
  const ram = u.pools.ram?.now ?? 0
  const strike = ok('net_attack') ?? ok('net_melee')
  const list = (strike?.targets ?? []).filter((x: any) => !x.blocks.length && 'unit' in x.target)
    .map((x: any) => ({ t: b.units[x.target.unit], chance: x.hint?.chance ?? 50 }))
    .sort((a: any, c: any) => left(a.t) / Math.max(5, a.chance) - left(c.t) / Math.max(5, c.chance))
  const best = list[0]?.t ?? foes.sort((a, c) => left(a) - left(c))[0]
  if (best) {
    const at = { unit: best.id }
    // 追蹤度快到定位（90）前先擦痕跡；敵方有白蕾絲在場一輪 +8，早一點擦
    if (ok('adm_wipe') && typeof b.field.trace === 'number' && b.field.trace >= 40) return { action: 'adm_wipe' }
    if (ok('adm_mark') && ram >= 5 && u.uses?.['turn:admin'] === undefined && !(best.statuses ?? []).some((s: any) => String(s.id).includes('mark'))) return { action: 'adm_mark', target: at }
    if (ok('sk_netrunner_black_ice') && u.ap.now >= 4) return { action: 'sk_netrunner_black_ice', target: at }
    if (ok('sk_netrunner_inject') && ram >= 5) return { action: 'sk_netrunner_inject', target: at }
    if (ok('sk_netrunner_loop') && ram >= 4 && left(best) > 15) {
      const fresh = foes.find((f) => left(f) > 15 && !(f.statuses ?? []).some((s: any) => /dot|loop/.test(String(s.id))))
      if (fresh) return { action: 'sk_netrunner_loop', target: { unit: fresh.id } }
    }
    if (ok('sk_netrunner_break_ice') && ram >= 3 && (b.cover?.foe?.[best.slot - 1] ?? 0) > 0) return { action: 'sk_netrunner_break_ice', target: at }
    if (strike) return { action: strike.id, target: at }
  }
  if (ok('net_swap') && (net.broken ?? []).includes(u.weapons[u.wield]?.id)) return { action: 'net_swap' }
  if (ok('net_refill') && ram < 3) return { action: 'net_refill' }
  return null
}
