// 驗收測試：dev/work/M7-net-gaps.md 的核心那一半（cpp-architect；dev/adr/0028）。
// 一、run.sitOut：開戰時留在場外（只能在 battle.start 裡用；out 是 ABSENT；不發 out.before／out、不算進全隊拔線、三條軌不寫回）。
// 二、run.gainSink 的 exact：量是規則算好的，sink.before 的倍率與上限不套（block 照擋）。
// 三、掛點 explore.spend 與 spendExplore：別的功能花探索回合的共用入口。

import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleSetup, BattleUnit, Feature, GameState } from '../../src'
import { ABSENT, BATTLE_EVENTS, BattleRun as Run, HookBus, MOD_KINDS, MOD_NAMES, clone, createKernel, endBattle, spendExplore } from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, TEST_NET_COMBAT, makeActor, makeBattleGame, makeGame, makeState, partyUnit, testHull } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>

/** 測試的開場：PLAN.out 列的單位 id 在 battle.start 用 sitOut 留在場外，回傳值記在 PLAN.got。 */
const PLAN: { out: string[]; got: boolean[]; outEvents: string[]; ready: Array<(u: BattleUnit) => void> } = { out: [], got: [], outEvents: [], ready: [] }
const SIT: Feature = {
  id: 'm7_sit_test',
  install(k) {
    k.battle.on('unit.ready', 'm7_sit_test', ({ unit }) => { for (const f of PLAN.ready) f(unit) })
    k.battle.on('battle.start', 'm7_sit_test', ({ run }) => {
      for (const id of PLAN.out) PLAN.got.push(run.sitOut(run.unit(id), `${run.unit(id).name} 這一場不在場。`, { why: 'test' }))
    })
    k.battle.on('out.before', 'm7_sit_test', ({ unit, how }) => void PLAN.outEvents.push(`before:${unit.id}:${how}`))
    k.battle.on('out', 'm7_sit_test', ({ unit, how }) => void PLAN.outEvents.push(`out:${unit.id}:${how}`))
  },
}

function fresh(out: string[], ready: Array<(u: BattleUnit) => void> = []): void {
  PLAN.out = out
  PLAN.got = []
  PLAN.outEvents = []
  PLAN.ready = ready
}

const beats = (g: ReturnType<typeof makeBattleGame>['game']) => g.state.reports.flatMap((r) => r.timeline)

describe('一、run.sitOut：開戰時留在場外', () => {
  it('battle.start 裡 sitOut：out 是 absent、離開站位與先攻順序、記一拍 absent（帶 unit、side 與呼叫的人給的 data）；後排往前補；不發 out.before 與 out', () => {
    fresh(['a2'])
    const { game: g } = makeBattleGame({ battle: 'encounter', features: [TEST_COMBAT, SIT] })
    const b = g.state.battle!
    expect(PLAN.got).toEqual([true])
    expect(ABSENT).toBe('absent')
    expect(BATTLE_EVENTS).toContain('absent')
    const a2 = b.units.a2!
    expect(a2.out).toBe('absent')
    expect(a2.slot).toBe(0)
    expect(b.order).not.toContain('a2')
    expect(b.reserve.ally).not.toContain('a2')
    // a3、a4 往前補：第 2、3 格
    expect([b.units.a1!.slot, b.units.a3!.slot, b.units.a4!.slot]).toEqual([1, 2, 3])
    const beat = beats(g).find((x) => x.tag === 'absent')!
    expect(beat.text).toBe(`${a2.name} 這一場不在場。`)
    expect(beat.data).toMatchObject({ unit: 'a2', side: 'ally', why: 'test' })
    expect(PLAN.outEvents).toEqual([])
    // 開打的人數少一（士氣的分母）
    expect(b.origin.headcount).toEqual({ ally: 3, foe: 4 })
  })

  it('開場以外的時候呼叫丟錯（打到一半退出用 setOut）', () => {
    fresh([])
    const { game: g } = makeBattleGame({ battle: 'encounter', features: [TEST_COMBAT, SIT] })
    const run = new Run(g.k, g.state, clone(g.state.battle!))
    expect(run.opening).toBe(false)
    expect(() => run.sitOut(run.unit('a2'), '不在場。')).toThrow(/只能在開場的時候用/)
  })

  it('這一方最後一個還在的人不能留在場外（回傳 false、什麼都不動）；已經留在場外的再叫一次回傳 false', () => {
    fresh(['a1', 'a2', 'a3', 'a4', 'a1'])
    const { game: g } = makeBattleGame({ battle: 'encounter', features: [TEST_COMBAT, SIT] })
    expect(PLAN.got).toEqual([true, true, true, false, false])
    const b = g.state.battle!
    expect(b.units.a4!.out).toBeUndefined()
    expect(b.units.a4!.slot).toBe(1)
    expect(b.result).toBeUndefined()
  })

  it('後方排隊的人補進空出來的格子（reinforce）', () => {
    fresh(['a1'])
    const setup = BATTLE_SETUPS.encounter(1)
    const allies = [0, 1, 2, 3, 0].map((i, n) => ({ from: 'unit', unit: { ...partyUnit(i, 1), name: `隊員${n + 1}` } })) as BattleSetup['allies']
    const { game: g } = makeBattleGame({ battle: { ...setup, allies }, features: [TEST_COMBAT, SIT] })
    const b = g.state.battle!
    expect(b.units.a1!.out).toBe('absent')
    expect(b.units.a5!.slot).toBeGreaterThan(0)
    expect(b.reserve.ally).toEqual([])
    expect(b.order).toContain('a5')
  })

  it('全隊拔線的脫離不看留在場外的人（內海：其餘的人都拔線，結果是 jack_out，不是戰敗）', () => {
    fresh(['a4'])
    const { game: g } = makeBattleGame({ battle: 'net', features: [TEST_NET_COMBAT, SIT] })
    const run = new Run(g.k, g.state, clone(g.state.battle!))
    for (const id of ['a1', 'a2', 'a3']) run.setOut(run.unit(id), 'jacked_out')
    expect(run.battle.result?.outcome).toBe(run.mode.leave!.outcome)
  })

  it('戰鬥結束時核心不把他的三條軌寫回角色（開場時功能掛上去的不跟著回去）；在場的人照寫', () => {
    const c1 = makeActor({ id: 'c1', name: '同伴', role: 'companion' })
    const hurt = (u: BattleUnit) => { if (u.hp) u.hp.now = Math.max(1, u.hp.now - 5) }
    fresh(['a2'], [hurt])
    const t = makeGame({ features: [TEST_COMBAT, SIT], actors: [c1] })
    const setup: BattleSetup = { ...BATTLE_SETUPS.encounter(1), allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'c1' }] }
    t.game.startBattle(setup)
    expect(t.game.state.battle!.units.a2!.out).toBe('absent')
    const state = clone(t.game.state)
    const run = new Run(t.game.k, state, state.battle!)
    run.finish('win', '測試：結束。')
    const draft = endBattle(t.game.k, state)
    const tracks = draft.changes.filter((c) => c.op === 'actor.track') as unknown as Array<{ id: string; track: string }>
    expect(tracks.filter((c) => c.id === 'c1')).toEqual([])
    expect(tracks.some((c) => c.id === 'pc' && c.track === 'hp')).toBe(true)
  })
})

describe('二、run.gainSink 的 exact', () => {
  const MULT: Feature = {
    id: 'm7_mult_test',
    install(k) {
      k.battle.on('sink.before', 'm7_mult_test', ({ unit, exact, out }) => {
        SEEN.push(exact === true)
        if (unit.tags.includes('t.block')) out.block = true
        out.mul(2)
        out.capAt(3)
      })
    },
  }
  const SEEN: boolean[] = []

  it('沒有 exact：倍率與上限照套（2 → ×2 = 4 → 夾到 3）；有 exact：照給的量（2），payload 帶 exact: true', () => {
    SEEN.length = 0
    const { game: g } = makeBattleGame({ battle: 'net', features: [TEST_NET_COMBAT, MULT] })
    const run = new Run(g.k, g.state, clone(g.state.battle!))
    const u = run.unit('a1')
    expect(run.gainSink(u, 2)).toBe(3)
    expect(run.gainSink(u, 2, { exact: true })).toBe(2)
    expect(u.sink).toBe(5)
    expect(SEEN).toEqual([false, true])
  })

  it('exact 照樣擋得下（block 最優先）；sink_resist 照算（每次 −1、最少 1）', () => {
    const { game: g } = makeBattleGame({ battle: 'net', features: [TEST_NET_COMBAT, MULT] })
    const run = new Run(g.k, g.state, clone(g.state.battle!))
    const u = run.unit('a1')
    u.tags = [...u.tags, 't.block']
    expect(run.gainSink(u, 4, { exact: true })).toBe(0)
    const v = run.unit('a2')
    v.tags = [...v.tags, 'sink_resist']
    expect(run.gainSink(v, 4, { exact: true })).toBe(3)
  })
})

describe('三、掛點 explore.spend 與 spendExplore', () => {
  const k0 = () => {
    const k = createKernel([])
    return k
  }

  it('沒有人回答是 null；第一個回答算數（字串是原因、物件是花掉的變更）；空字串略過', () => {
    const k = k0()
    const state = makeState()
    expect(spendExplore(k, state, { rounds: 1, why: '測試', by: 't' })).toBeNull()
    k.hooks.on('explore.spend', 'a', () => '   ')
    k.hooks.on('explore.spend', 'b', (q) => ({ changes: [{ op: 'time', minutes: q.rounds * 10 }], lines: [`${q.why}。`] }))
    k.hooks.on('explore.spend', 'c', () => '不會輪到我。')
    expect(spendExplore(k, state, { rounds: 2, why: '換衣服', by: 't' })).toEqual({ changes: [{ op: 'time', minutes: 20 }], lines: ['換衣服。'] })
  })

  it('回答原因的：回傳那一句', () => {
    const k = k0()
    k.hooks.on('explore.spend', 'a', () => '正在戰鬥，先把這一場打完。')
    expect(spendExplore(k, makeState(), { rounds: 1, why: '測試', by: 't' })).toBe('正在戰鬥，先把這一場打完。')
  })

  it('rounds 不是正整數丟錯', () => {
    const k = k0()
    for (const rounds of [0, -1, 1.5, Number.NaN]) expect(() => spendExplore(k, makeState(), { rounds, why: 'x', by: 't' })).toThrow(/正整數/)
  })

  it('嚴格模式：處理函式直接改狀態丟錯', () => {
    const k = Object.assign(k0(), { strict: true })
    k.hooks.on('explore.spend', 'bad', ({ state }) => {
      ;(state as GameState).flags.touched = true
      return undefined
    })
    expect(() => spendExplore(k, makeState(), { rounds: 1, why: 'x', by: 't' })).toThrow(/直接改了狀態/)
  })

  it('HookBus 的型別：explore.spend 是核心的掛點', () => {
    const bus = new HookBus({ emit: () => {} } as never)
    bus.on('explore.spend', 'x', () => undefined)
    expect(bus.owners('explore.spend')).toEqual(['x'])
  })
})

// 型別用到（避免沒用到的匯入被編譯器抱怨）
export type _Unused = BattleRun | Rec

describe('四、修正 hull_backlash：機體每吃一下，回灌到本人身上的感載加減（dev/adr/0028 第四節）', () => {
  const BUFFER: Feature = {
    id: 'm7_hull_buffer',
    install(k) {
      k.battle.modifier('m7_hull_buffer', (q) => (q.kind === 'hull_backlash' && q.unit.tags.includes('t.buffer') ? [{ label: '回灌緩衝', value: -2 }] : []))
    },
  }
  const pilot = () => {
    const a = arena(duel([one()], [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 } })]), [TEST_COMBAT, BUFFER])
    return { a, t: a.foe(1) }
  }

  it('每一下 −2：10 × 0.5 = 5 → 3；沒有修正的人照 5', () => {
    const { a, t } = pilot()
    const run = a.run()
    t.tags = [...t.tags, 't.buffer']
    run.mountHull(t, testHull(1, { hp: { now: 30, max: 33 }, armor: 0, backlash: 0.5 }))
    run.damage(t, 10, 'physical')
    expect(t.load!.now).toBe(3)
    const { a: b, t: u } = pilot()
    const run2 = b.run()
    run2.mountHull(u, testHull(1, { hp: { now: 30, max: 33 }, armor: 0, backlash: 0.5 }))
    run2.damage(u, 10, 'physical')
    expect(u.load!.now).toBe(5)
  })

  it('加完最少 0；照比例算出來是 0 的那一下不加（正的修正也不加）', () => {
    const { a, t } = pilot()
    const run = a.run()
    t.tags = [...t.tags, 't.buffer']
    run.mountHull(t, testHull(1, { hp: { now: 30, max: 33 }, armor: 0, backlash: 0.1 }))
    run.damage(t, 10, 'physical')
    expect(t.load!.now).toBe(0)
    const { a: b, t: u } = pilot()
    const run2 = b.run()
    run2.mountHull(u, testHull(1, { hp: { now: 30, max: 33 }, armor: 0, backlash: 0 }))
    run2.damage(u, 10, 'physical')
    expect(u.load!.now).toBe(0)
  })

  it('MOD_KINDS 有 hull_backlash、顯示的名字有', () => {
    expect(MOD_KINDS).toContain('hull_backlash')
    expect(MOD_NAMES.hull_backlash).toBe('機體回灌')
  })
})
