// 驗收測試：dev/work/0kw.md（使用者 2026-12-18 的兩個決定）。
// 1. 戰鬥中自己這一方放的戰鬥狀態，在藏起來的敵方卡片上看得到（核心 shown.ts 的 shownBattle、placedBySide）；敵方自己給自己的、沒寫 by 的照樣藏；
//    現實、內海同一個函式；攤開、單一目標看穿照舊全部照實。規格：dev/adr/0033 第七節；COMBAT_SYSTEM 第 10 節。
// 2. 豁免的紀錄寫出自然 1／自然 20（核心 run.ts 的 save）：自然 20 一定過、自然 1 一定不過（rules/check.ts 的 computeDegree），句型比照命中骰。
// 跑法：npx vitest run tests/core/0kw-shown-natural.test.ts

import { describe, expect, it } from 'vitest'
import type { BattleStatus, BattleUnit } from '../../src'
import { BattleRun, clone, computeDegree, placedBySide, revealKey, shownBattle } from '../../src'
import { jamUnit } from '../../src/features/netcombat/jam'
import { markOf } from '../../src/features/netcombat/admin'
import { laceUnit, makeNetBattleGame, netAvatar } from '../../src/testkit'
import { TEST_STATUSES, arena, duel, foe, netArena, netDuel, one } from '../helpers/battle'

const st = (id: string, by?: string, more: Partial<BattleStatus> = {}): BattleStatus => ({ id, until: { at: 'battle_end' }, ...(by ? { by } : {}), ...more } as BattleStatus)
const ids = (u: { statuses: BattleStatus[] }): string[] => u.statuses.map((s) => s.id)
const withStatuses = (k: { content: { loadPack(p: unknown): void } }) => k.content.loadPack({ id: 'p', content: { battle_status: TEST_STATUSES } })

describe('0kw 新不變式（4104～4106）：藏起來的單位身上只留看的人那一方放的戰鬥狀態', () => {
  it('敵方沒攤開：我方放的（by 是我方單位）留著、剩幾回合與層數照實；敵方自己給的、沒寫 by 的、給的人不在場上名單的都藏；我方照實；純函式', () => {
    const a = arena(duel([one(), one({}, 2)], [foe('elite'), foe()]))
    const f1 = a.foe(1)
    f1.statuses.push(
      st('marked', 'a1', { until: { at: 'turn_start', of: 'source', turns: 2 } as never, stacks: 2 }),
      st('suppressed', 'a2'),
      st('dazed', 'f1'),
      st('bleeding', 'f2'),
      st('burning'),
      st('jammed', 'ghost'),
    )
    a.ally(1).statuses.push(st('frozen', 'f1'))
    const before = JSON.stringify(a.battle)
    const v = shownBattle(a.battle)
    expect(JSON.stringify(a.battle)).toBe(before)
    const hf = v.units.f1!
    expect(hf.hidden).toBe(true)
    expect(ids(hf)).toEqual(['marked', 'suppressed'])
    expect(hf.statuses[0]).toEqual({ id: 'marked', by: 'a1', until: { at: 'turn_start', of: 'source', turns: 2 }, stacks: 2 })
    // 留下的是複本：改它不動原本的戰鬥
    hf.statuses[0]!.stacks = 9
    expect(f1.statuses[0]!.stacks).toBe(2)
    // 沒有任何我方放的狀態的敵人照舊是空的
    expect(v.units.f2!.statuses).toEqual([])
    // 我方照實（敵方給我方的也在）
    expect(v.units.a1!.hidden).toBeUndefined()
    expect(ids(v.units.a1!)).toEqual(['frozen'])
    // 其餘照舊藏：量條是比例、沒有重創
    expect(hf.hp!.max).toBe(100)
    expect(hf.wounds).toEqual({})
  })

  it('從敵方看（viewer: foe）：藏起來的我方單位只留敵方放的', () => {
    const a = arena(duel([one()], [foe('elite')]))
    a.ally(1).statuses.push(st('frozen', 'f1'), st('dazed', 'a1'), st('burning'))
    const v = shownBattle(a.battle, 'foe')
    expect(v.units.a1!.hidden).toBe(true)
    expect(ids(v.units.a1!)).toEqual(['frozen'])
  })

  it('攤開（reveal:foe）與單一目標看穿：照舊全部照實（敵方自己給的也看得到）', () => {
    const a = arena(duel([one()], [foe('elite'), foe()]))
    a.foe(1).statuses.push(st('marked', 'a1'), st('dazed', 'f1'), st('burning'))
    a.foe(2).statuses.push(st('marked', 'a1'), st('dazed', 'f2'))
    const seen = shownBattle(a.battle, 'ally', undefined, (u) => u.id === 'f2')
    expect(ids(seen.units.f1!)).toEqual(['marked'])
    expect(seen.units.f2!.hidden).toBeUndefined()
    expect(ids(seen.units.f2!)).toEqual(['marked', 'dazed'])
    a.battle.field[revealKey('foe')] = true
    const open = shownBattle(a.battle)
    expect(open.units.f1!.hidden).toBeUndefined()
    expect(ids(open.units.f1!)).toEqual(['marked', 'dazed', 'burning'])
  })

  it('placedBySide：by 的單位在 viewer 那一方才算；沒寫 by、名單裡沒有這個人都不算', () => {
    const a = arena(duel([one()], [foe()]))
    expect(placedBySide(a.battle, { by: 'a1' }, 'ally')).toBe(true)
    expect(placedBySide(a.battle, { by: 'a1' }, 'foe')).toBe(false)
    expect(placedBySide(a.battle, { by: 'f1' }, 'foe')).toBe(true)
    expect(placedBySide(a.battle, {}, 'ally')).toBe(false)
    expect(placedBySide(a.battle, { by: 'nobody' }, 'ally')).toBe(false)
  })

  it('照真的流程給（run.applyStatus 記下 by）：我方給敵人的看得到，敵人給自己的看不到；退出的我方單位放的照樣看得到', () => {
    const a = arena(duel([one(), one({}, 2)], [foe('elite')]), undefined, withStatuses)
    const run = a.run()
    expect(run.applyStatus(a.foe(1), 'suppressed', { by: a.ally(1), force: true })).toBe(true)
    expect(run.applyStatus(a.foe(1), 'jammed', { by: a.ally(2), force: true })).toBe(true)
    expect(run.applyStatus(a.foe(1), 'dazed', { by: a.foe(1), force: true })).toBe(true)
    expect(run.applyStatus(a.foe(1), 'burning', { force: true })).toBe(true)
    a.ally(2).out = 'down'
    const hf = shownBattle(a.battle).units.f1!
    expect(hf.hidden).toBe(true)
    expect(ids(hf).sort()).toEqual(['jammed', 'suppressed'])
    expect(hf.statuses.find((s) => s.id === 'suppressed')!.until).toEqual(a.foe(1).statuses.find((s) => s.id === 'suppressed')!.until)
  })

  it('內海同一個函式：對面的蕾絲身上我方放的留著、她自己的藏', () => {
    const a = netArena(netDuel([netAvatar(0)], [laceUnit()]))
    const me = Object.values(a.battle.units).find((u) => u.side === 'ally')!
    const f = Object.values(a.battle.units).find((u) => u.side === 'foe')!
    f.statuses.push(st('jam_weapon', me.id), st('flash', f.id))
    const v = shownBattle(a.battle)
    expect(v.mode).toBe('net')
    expect(v.units[f.id]!.hidden).toBe(true)
    expect(ids(v.units[f.id]!)).toEqual(['jam_weapon'])
  })
})

describe('0kw：完整的局（Game.battleShown，內海的真功能）', () => {
  const runOf = (g: ReturnType<typeof makeNetBattleGame>['game']): BattleRun => new BattleRun(g.k, g.state, clone(g.state.battle!))
  it('干擾（jamUnit 帶 by）停用的狀態在敵卡看得到；沒帶 by 的看不到；管理行動的標記（ext.net.marked）在畫面那一份裡；buff 照藏', () => {
    const { game } = makeNetBattleGame()
    const run = runOf(game)
    const pc = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
    const foes = Object.values(run.battle.units).filter((u) => u.side === 'foe')
    expect(jamUnit(run, foes[0]!, 'weapon', pc)).toBe(true)
    expect(jamUnit(run, foes[1]!, 'tool')).toBe(true)
    const net0 = (foes[0]!.ext.net ??= {}) as Record<string, unknown>
    net0.marked = { by: pc.id, side: pc.side, bonus: 2 }
    foes[0]!.ext.abilities = { ...(foes[0]!.ext.abilities as object), buffs: [{ id: 'secret_buff', by: foes[0]!.id }] }
    game.state.battle = run.battle
    const v = game.battleShown()!
    const s0 = v.units[foes[0]!.id]!
    const s1 = v.units[foes[1]!.id]!
    expect(s0.hidden).toBe(true)
    expect(ids(s0)).toContain('jam_weapon')
    expect(s0.statuses.every((s) => s.by === pc.id)).toBe(true)
    expect(markOf(s0 as BattleUnit)).toEqual({ by: pc.id, side: 'ally', bonus: 2 })
    expect((s0.ext.abilities as Record<string, unknown>).buffs).toBeUndefined()
    expect(s1.hidden).toBe(true)
    expect(ids(s1)).not.toContain('jam_tool')
  })
})

describe('0kw 新不變式（4104～4106）：豁免的紀錄寫出自然 1／自然 20，和判定一致', () => {
  it('核心規則：自然 20 一定過、自然 1 一定不過（computeDegree），不只是總值比較', () => {
    expect(computeDegree(20, 5, 40)).toBe('critical')
    expect(computeDegree(1, 40, 5)).toBe('fumble')
  })

  it('自然 20：總值不到 DC 也過，紀錄寫「自然 20，過了」', () => {
    const a = arena(duel([one()], [foe()]))
    const run = a.run([20])
    const r = run.save(a.ally(1), 'resolve', undefined, 60, '定力')
    expect(r.ok).toBe(true)
    expect(r.roll.natural).toBe(20)
    expect(r.roll.total).toBeLessThan(60)
    expect(run.beats.at(-1)!.text).toBe(`${a.ally(1).name} 定力：${r.roll.total} 對 60，自然 20，過了。`)
  })

  it('自然 1：總值超過 DC 也不過，紀錄寫「自然 1，沒過」', () => {
    const a = arena(duel([one()], [foe()]))
    const run = a.run([1])
    const r = run.save(a.ally(1), 'resolve', undefined, -20, '定力')
    expect(r.ok).toBe(false)
    expect(r.roll.total).toBeGreaterThan(-20)
    expect(run.beats.at(-1)!.text).toBe(`${a.ally(1).name} 定力：${r.roll.total} 對 -20，自然 1，沒過。`)
  })

  it('其餘骰面照舊只寫過了／沒過，不提自然骰', () => {
    const a = arena(duel([one()], [foe()]))
    const run = a.run([10, 10])
    const pass = run.save(a.ally(1), 'resolve', undefined, 1, '定力')
    expect(pass.ok).toBe(true)
    expect(run.beats.at(-1)!.text).toBe(`${a.ally(1).name} 定力：${pass.roll.total} 對 1，過了。`)
    const fail = run.save(a.ally(1), 'resolve', undefined, 50, '定力')
    expect(fail.ok).toBe(false)
    expect(run.beats.at(-1)!.text).toBe(`${a.ally(1).name} 定力：${fail.roll.total} 對 50，沒過。`)
    expect(run.beats.some((b) => b.text.includes('自然'))).toBe(false)
  })
})
