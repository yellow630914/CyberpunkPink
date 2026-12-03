// 冒煙 M6・機甲（dev/work/M6-smoke.md 第 2 點 m6-mech）：固定種子、AI 關閉。
//   mech_duel：徒步四人對女武神（精英）＋戰姬機咲（首領）跑完；敵方照時機啟動（首領第 1 輪、精英第 2 輪）、咲的主砲充能再開火、電磁與瞄準部位、開艙的條件、
//              機體時間到與歸零兩種下來（幾個種子合起來看）。
//   mech_own：主角與喬各啟動一具、第三位灰掉（原因對）、戰後寫回存檔、週一付整備費、送修（修車廠）、大修。

import { describe, expect, it, vi } from 'vitest'
import type { BattleUnit, Change, Report, TimelineBeat } from '../../src'
import { mechOf, overhaulDraft, overhaulQuote, repairDraft, repairQuote, upkeepLines } from '../../src/features/mech'
import type { Game } from '../../src/shell/game'
import {
  M6_ACTION_PREFIXES, M6_BLOCKS, M6_MECH, M6_PILOTS, M6_SETUPS, MECH_OWN_BATTLE, observed, passUntil, playOut, prefixProblems, roundTrip, standAt, testWeapon,
} from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

/** 這一局到目前的拍子（戰鬥裡每一步都是一份報告，進行中的也在 state.reports）。 */
const beats = (g: Game): TimelineBeat[] => g.state.reports.flatMap((r) => r.timeline ?? [])
const hullBeats = (g: Game) => beats(g).filter((b) => b.tag === 'hull').map((b) => (b.data ?? {}) as Record<string, unknown>)
const foeOf = (g: Game, enemy: string): BattleUnit | undefined => Object.values(g.battle?.units ?? {}).find((u) => u.enemy === enemy)
const turnOf = (g: Game): BattleUnit => g.battle!.units[g.battle!.order[g.battle!.turn]!]!
const put = (g: Game, changes: Change[], action = 'mech.test'): Report[] =>
  g.commit({ kind: 'system', action, location: structuredClone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

interface DuelLog { mount: Record<string, number>; actions: Array<[string, string]>; ends: string[] }
/** 跑一場 mech_duel：記下每台機甲啟動的那一輪、每一個行動（誰、哪個）、機體下來的原因。aim：第 1 格的人每一回合先做一次（回傳 true 表示做了）。 */
async function duel(seed: number, aim?: (g: Game, u: BattleUnit) => boolean, watch = true): Promise<{ g: Game; log: DuelLog; outcome: string; violations: string[] }> {
  const { game: g, setup } = M6_SETUPS.mech_duel({ seed })
  const log: DuelLog = { mount: {}, actions: [], ends: [] }
  g.k.battle.on('hull.mount', 'smoke', ({ run, unit }) => { if (unit.enemy) log.mount[unit.enemy] = run.battle.round })
  g.k.battle.on('action.done', 'smoke', ({ unit, action }) => void log.actions.push([unit.enemy ?? unit.id, action]))
  g.k.battle.on('hull.end', 'smoke', ({ why }) => void log.ends.push(why))
  let outcome = ''
  const run = async (): Promise<void> => {
    g.startBattle(setup)
    for (let i = 0; i < 2000 && g.battle && !g.battle.result; i++) {
      const u = turnOf(g)
      if (aim && u.side === 'ally' && aim(g, u)) continue
      const r = g.battleNext({ anyone: true })
      if (r.status !== 'applied') throw new Error(`自動戰鬥的一步沒有成立：${(r.reasons ?? []).join(' ')}`)
    }
    outcome = g.battle!.result!.outcome
    await g.finishBattle()
  }
  // 探針逐步記事件很慢：只在要看不變式的那一場開
  const violations = watch ? (await observed(g, run)).violations : (await run(), [])
  return { g, log, outcome, violations }
}

describe('冒煙 M6：mech_duel（徒步四人對女武神＋咲）', () => {
  it('兩個種子各跑完：不丟錯、不變式沒壞；兩台都啟動過（咲第 1 輪、女武神第 2 輪起）；咲充能過主砲再開火；報告的前綴都在清單裡', async () => {
    const ends: string[] = []
    for (const seed of [1, 2]) {
      const { g, log, outcome, violations } = await duel(seed, undefined, seed === 1)
      expect(['win', 'lose', 'escape']).toContain(outcome)
      expect(violations).toEqual([])
      expect(Object.keys(log.mount).sort(), `種子 ${seed}`).toEqual([M6_MECH.enemySaki, M6_MECH.enemyValkyrie].sort())
      expect(log.mount[M6_MECH.enemySaki]).toBe(1)
      expect(log.mount[M6_MECH.enemyValkyrie]).toBeGreaterThanOrEqual(2)
      const saki = log.actions.filter(([who]) => who === M6_MECH.enemySaki).map(([, a]) => a)
      expect(saki).toContain('mech.charge')
      expect(saki.indexOf('mech.fire')).toBeGreaterThan(saki.indexOf('mech.charge'))
      expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
      ends.push(...log.ends)
    }
    // 機體下來的兩種：時間到（time）與歸零（break）；兩個種子合起來兩種都看得到（種子 1 女武神歸零、咲時間到）
    expect([...new Set(ends)].sort(), ends.join(',')).toEqual(expect.arrayContaining(['break', 'time']))
  })

  it('電磁與部位：第 1 格的人拿一把會瞄準的電磁槍，瞄準咲的武裝臂開一槍；機體記下電磁（回灌升級）與打中的部位', async () => {
    let shots = 0
    const { g, violations } = await duel(4, (game, u) => {
      if (shots > 0 || u.slot !== 1) return false
      const saki = foeOf(game, M6_MECH.enemySaki)
      if (!saki?.hull) return false
      u.weapons = [{ ...testWeapon('sniper', 30), type: 'em', range: [1, 7] }] as never
      u.ap.now = Math.max(u.ap.now, 3)
      const r = game.battleAct({ action: 'shoot', target: { unit: saki.id }, pick: { hull_part: 'arm' } })
      shots++
      expect(r.status, (r.reasons ?? []).join(' ')).toBe('applied')
      return true
    })
    expect(violations).toEqual([])
    expect(shots).toBe(1)
    const hb = hullBeats(g)
    expect(hb.some((d) => d.em === true)).toBe(true)
    expect(hb.some((d) => d.part === 'arm')).toBe(true)
  })

  it('開艙：機甲沒停機時「開艙」對它是灰的（原因寫出來）；不丟錯', async () => {
    const { game: g, setup } = M6_SETUPS.mech_duel({ seed: 5 })
    g.startBattle(setup)
    for (let i = 0; i < 200 && g.battle && !foeOf(g, M6_MECH.enemySaki)?.hull; i++) g.battleNext({ anyone: true })
    expect(foeOf(g, M6_MECH.enemySaki)?.hull).toBeDefined()
    for (let i = 0; i < 50 && turnOf(g).side !== 'ally'; i++) g.battleNext({ anyone: true })
    const view = g.battleOptions()!
    const hatch = view.actions.find((a) => a.id === 'mech.hatch')
    expect(hatch, '開艙要列在戰術裡').toBeDefined()
    const blocks = (hatch!.targets ?? []).flatMap((t) => t.blocks)
    expect(blocks.length).toBeGreaterThan(0)
    const r = g.battleAct({ action: 'mech.hatch', target: { unit: foeOf(g, M6_MECH.enemySaki)!.id } })
    expect(r.status).toBe('refused')
  })
})

describe('冒煙 M6：mech_own（主角與喬各一具）', () => {
  /** 打到輪到 who（a1 主角、a2 喬、a3 路人）。 */
  const untilTurn = (g: Game, who: string): BattleUnit | null => {
    for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
      const u = turnOf(g)
      if (u.actor === who) return u
      g.battleNext({ anyone: true })
    }
    return null
  }

  it('兩具同場、第三位灰掉、戰後寫回、週一付整備費、送修、大修；中途存讀', async () => {
    const { game: g } = M6_SETUPS.mech_own()
    expect(Object.keys(g.state.ext.mech as object)).toContain('units')
    g.startBattle(structuredClone(MECH_OWN_BATTLE))
    for (const id of ['a1', 'a2', 'a3']) expect(g.battle!.units[id]!.ext.mech_ready, id).toBeDefined()
    // 主角、喬各啟動一具
    for (const who of ['pc', M6_PILOTS.joe]) {
      const u = untilTurn(g, who)
      expect(u, `輪到 ${who}`).not.toBeNull()
      const r = g.battleAct({ action: 'mech.activate' })
      expect(r.status, (r.reasons ?? []).join(' ')).toBe('applied')
      expect(g.battle!.units[u!.id]!.hull).toBeDefined()
    }
    // 第三位灰掉
    expect(untilTurn(g, M6_PILOTS.third), '輪到路人').not.toBeNull()
    const greyed = g.battleAct({ action: 'mech.activate' })
    expect(greyed.status).toBe('refused')
    expect(greyed.reasons).toEqual(['場上已有兩具己方機甲。'])
    playOut(g)
    await g.finishBattle()
    // 戰後寫回：兩具都有一行結果；沒啟動的路人那一具不動
    expect(mechOf(g.state, 'm1')!.durability_now).toBeLessThanOrEqual(33)
    expect(['intact', 'damaged', 'heavy', 'wrecked']).toContain(mechOf(g.state, 'm1')!.state)
    expect(mechOf(g.state, 'm3')).toMatchObject({ durability_now: 33, state: 'intact' })
    roundTrip(g, '戰後')
    // 週一付整備費（第 13 天；三具都是第 1 天取得，第一個週一免、第二個週一起收；喬與路人在名冊）
    const due = upkeepLines(g.k, g.state, 2).reduce((n, l) => n + l.amount, 0)
    expect(upkeepLines(g.k, g.state, 2).map((l) => l.id).sort()).toEqual(['mech_upkeep:m1', 'mech_upkeep:m2', 'mech_upkeep:m3'])
    expect(due).toBeGreaterThan(0)
    const cred0 = g.state.money.cred
    passUntil(g, { day: 14, hour: 8 })
    expect(cred0 - g.state.money.cred).toBeGreaterThanOrEqual(due)
    expect(mechOf(g.state, 'm1')!.upkeep_owed).toBe(0)
    // 送修：打掉一半，到修車廠修滿
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 10, state: 'heavy' } } as unknown as Change])
    standAt(g, M6_BLOCKS.garage, 'F2')
    const q = repairQuote(g.k, g.state, 'm1')!
    expect(q.shop.block).toBeNull()
    g.commit(repairDraft(g.k, g.state, { id: 'm1' }))
    expect(mechOf(g.state, 'm1')).toMatchObject({ state: 'intact' })
    expect(mechOf(g.state, 'm1')!.durability_now).toBeGreaterThanOrEqual(33)
    // 大修：喬那一具損毀
    put(g, [{ op: 'mech.patch', id: 'm2', patch: { durability_now: 0, state: 'wrecked', overhauled: false } } as unknown as Change])
    expect(overhaulQuote(g.k, g.state, 'm2')!.shop.block).toBeNull()
    g.commit(overhaulDraft(g.k, g.state, { id: 'm2' }))
    expect(mechOf(g.state, 'm2')).toMatchObject({ overhauled: true, state: 'intact', durability_now: 33 })
    roundTrip(g, '修完')
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
