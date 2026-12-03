// 驗收測試：dev/work/M6-core-gaps.md（cpp-architect 角色）。
// 核心掛點 turn.control 多一個回答 auto：這一回合由 AI 替他打、敵我照舊（u.autopilot；傀儡 puppet 是反過來打自己人，兩個不一樣）。
// 規格：ENEMIES 第 537 行（殘響接手：第一回合由 AI 接手）；ITEMS 14.6 節（通用備援路線一 echo）；dev/adr/0021 文末 W106。
// 內容用測試自帶的最小假資料；測試自己掛 turn.control 的回答。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, BattleUnitInit, Feature, Kernel } from '../../src'
import { BattleRun, advance, aiStep, battleProblems, beginTurn, clone, createKernel, hostileSide, hostiles, setupBattle } from '../../src'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { TEST_COMBAT, enemyUnit, makeBattleGame, makeGame, makeState, partyUnit, playOut, stateHash } from '../../src/testkit'

type Out = { puppet?: boolean; auto?: boolean; why?: string }
type Answer = (unit: BattleUnit, out: Out, run: BattleRun) => void

const raw = (u: BattleUnitInit) => ({ from: 'unit' as const, unit: u as unknown as Record<string, unknown> })
const tough = { now: 400, max: 400 }

/** 回答 turn.control 的功能（測試用）。 */
const answering = (answer: Answer): Feature => ({
  id: 'test_control',
  install(k: Kernel) {
    k.battle.on('turn.control', 'test_control', ({ run, unit, out }) => answer(unit as BattleUnit, out, run as BattleRun))
  },
})

/** 兩個我方（a1、a2，都是玩家操縱）對一個敵人（f1），直接拿 BattleRun 來問。 */
function arena(answer: Answer) {
  const k = createKernel([characterFeature, combatFeature, answering(answer)])
  const state = makeState()
  const setup: BattleSetup = {
    mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: [raw(partyUnit(0, 1, { hp: tough })), raw(partyUnit(1, 1, { hp: tough }))],
    foes: [raw(enemyUnit('elite', 1, { hp: tough, weapon: 'pistol' }))],
  }
  const battle = clone(setupBattle(k, state, setup).battle)
  const run = new BattleRun(k, state, battle)
  const u = battle.units as Record<string, BattleUnit>
  return { k, run, battle, a1: u.a1!, a2: u.a2!, f1: u.f1! }
}

/** 讓 AI 替 u 做幾步，回傳他打了誰（攻擊的拍子的 target）。 */
function aiTargets(run: BattleRun, u: BattleUnit): string[] {
  for (let i = 0; i < 6 && u.ap.now > 0 && !run.over; i++) if (!aiStep(run, u)) break
  return run.beats.filter((b) => b.data?.attacker === u.id && typeof b.data?.target === 'string').map((b) => b.data!.target as string)
}

describe('turn.control 的 auto：這一回合由 AI 接手、敵我照舊', () => {
  it('己方單位被回答 auto：control 變成 ai、記著原本是誰；說一句（status、auto: true）；打的是敵方，不是自己人', () => {
    const { run, a1 } = arena((u, out) => { if (u.id === 'a1') { out.auto = true; out.why = '的機甲由殘響接手了這一回合' } })
    expect(a1.control).toBe('player')
    beginTurn(run, a1)
    expect(a1.control).toBe('ai')
    expect(a1.autopilot).toEqual({ control: 'player', why: '的機甲由殘響接手了這一回合' })
    expect(a1.puppet).toBeUndefined()
    const line = run.beats.find((b) => b.data?.auto === true)
    expect(line).toMatchObject({ tag: 'status', text: '奈奈 的機甲由殘響接手了這一回合。', data: { unit: 'a1', auto: true } })
    // 敵我不變：hostileSide 只看 puppet
    expect(hostileSide(a1)).toBe('foe')
    expect(hostiles(run.battle, a1).map((x) => x.id)).toEqual(['f1'])
    const hit = aiTargets(run, a1)
    expect(hit.length).toBeGreaterThan(0)
    expect(new Set(hit)).toEqual(new Set(['f1']))
  })

  it('沒給 why：用預設那一句；回合結束 control 還原、autopilot 拿掉；下一回合沒有人回答就照舊由玩家操作', () => {
    let answer = true
    const { run, battle, a1 } = arena((u, out) => { if (u.id === 'a1' && answer) out.auto = true })
    beginTurn(run, a1)
    expect(a1.autopilot).toEqual({ control: 'player' })
    expect(run.beats.some((b) => b.text === '奈奈 這一回合由 AI 接手。')).toBe(true)
    battle.turn = battle.order.indexOf('a1')
    advance(run)
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    // 下一回合：沒有人回答
    answer = false
    const before = run.beats.length
    beginTurn(run, a1)
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    expect(run.beats.slice(before).some((b) => b.data?.auto === true)).toBe(false)
  })

  it('同一回合同時回答 puppet 與 auto：只當傀儡（打自己人），autopilot 不出現', () => {
    const { run, a1 } = arena((u, out) => { if (u.id === 'a1') { out.puppet = true; out.auto = true } })
    beginTurn(run, a1)
    expect(a1.control).toBe('ai')
    expect(a1.puppet).toEqual({ control: 'player' })
    expect(a1.autopilot).toBeUndefined()
    expect(run.beats.some((b) => b.data?.auto === true)).toBe(false)
    expect(hostileSide(a1)).toBe('ally')
    const hit = aiTargets(run, a1)
    expect(hit.length).toBeGreaterThan(0)
    expect(new Set(hit)).toEqual(new Set(['a2']))
  })

  it('敵方（本來就是 ai）被回答 auto：沒有變化、沒有那一句話', () => {
    const { run, f1 } = arena((u, out) => { if (u.id === 'f1') { out.auto = true; out.why = '不該出現的話' } })
    const before = run.beats.length
    beginTurn(run, f1)
    expect(f1.control).toBe('ai')
    expect(f1.autopilot).toBeUndefined()
    expect(run.beats.slice(before).some((b) => b.data?.auto === true || b.text.includes('不該出現的話'))).toBe(false)
  })

  it('倒下的單位不接手：開始前就倒下的不問；回答的人在掛點裡把他打倒再回答 auto 也不接手', () => {
    const a = arena((u, out) => { if (u.id === 'a1') out.auto = true })
    ;(a.a1 as { out?: string }).out = 'down'
    beginTurn(a.run, a.a1)
    expect(a.a1.control).toBe('player')
    expect(a.a1.autopilot).toBeUndefined()
    const b = arena((u, out, run) => { if (u.id === 'a1') { run.setOut(u, 'down'); out.auto = true } })
    beginTurn(b.run, b.a1)
    expect(b.a1.out).toBeTruthy()
    expect(b.a1.control).toBe('player')
    expect(b.a1.autopilot).toBeUndefined()
  })

  it('battleProblems：autopilot、puppet 的形狀（control 是 player 或 ai、why 選填非空字串）', () => {
    const { battle } = arena(() => {})
    const ok = clone(battle)
    ok.units.a1!.autopilot = { control: 'player', why: '殘響接手' }
    ok.units.a2!.puppet = { control: 'player' }
    expect(battleProblems(ok)).toEqual([])
    for (const bad of [{ control: 'nobody' }, { control: 'player', why: '' }, { control: 'ai', why: 3 }, 'player', null]) {
      for (const key of ['autopilot', 'puppet'] as const) {
        const b = clone(battle)
        ;(b.units.a1 as unknown as Record<string, unknown>)[key] = bad
        expect(battleProblems(b), `${key} ${JSON.stringify(bad)}`).toEqual([`units.a1：${key} 要是 { control: player 或 ai, why?: 非空字串 }`])
      }
    }
  })
})

describe('整場戰鬥：接手只一回合、接手中存檔讀檔', () => {
  const setup: BattleSetup = {
    mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: [raw(partyUnit(0, 1, { hp: tough })), raw(partyUnit(1, 1, { hp: tough }))],
    foes: [raw(enemyUnit('elite', 1, { hp: tough, weapon: 'pistol' }))],
    origin: { escapable: false, place: '測試用的停機坪' },
  }
  /** a1 的第一個回合由 AI 接手（只答一次）。 */
  const once = () => {
    const box = { left: 1 }
    const feature = answering((u, out) => { if (u.id === 'a1' && box.left > 0) { box.left -= 1; out.auto = true; out.why = '的機甲由殘響接手了這一回合' } })
    return { box, features: [characterFeature, combatFeature, feature] }
  }
  const current = (b: NonNullable<ReturnType<typeof makeGame>['game']['battle']>) => b.units[b.order[b.turn]!]!

  it('接手的那一回合等 AI（waiting: ai），不收玩家的指令；存檔再讀檔照樣接著打，回合結束還原；下一回合輪到他時等玩家', () => {
    const { features } = once()
    const { game } = makeBattleGame({ features, battle: setup })
    // 走到 a1 被接手的那一刻（其他人由程式代打）
    for (let i = 0; i < 50 && !(current(game.battle!).id === 'a1' && current(game.battle!).autopilot); i++) game.battleNext({ anyone: true })
    const me = current(game.battle!)
    expect(me.id).toBe('a1')
    expect(me.control).toBe('ai')
    expect(me.autopilot).toEqual({ control: 'player', why: '的機甲由殘響接手了這一回合' })
    expect(game.battleOptions()!.waiting).toBe('ai')
    expect(game.battleAct({ action: 'shoot', target: { unit: 'f1' } }).status).toBe('refused')

    // 接手中的那一刻存檔，換一局讀進來（battleProblems 不擋）
    const text = game.save()
    const other = makeGame({ features })
    expect(other.game.load(text)).toBeNull()
    const g = other.game
    expect(current(g.battle!).autopilot).toEqual({ control: 'player', why: '的機甲由殘響接手了這一回合' })
    // 不帶 anyone 也能往下走（輪到的是 AI）；他打的都是敵方
    const targets: string[] = []
    for (let i = 0; i < 10 && current(g.battle!).id === 'a1' && !g.battle!.result; i++) {
      const r = g.battleNext()
      expect(r.status).toBe('applied')
      for (const rep of r.reports) for (const b of rep.timeline) if (b.data?.attacker === 'a1' && typeof b.data?.target === 'string') targets.push(b.data.target as string)
    }
    expect(targets.every((t) => t.startsWith('f'))).toBe(true)
    const a1 = g.battle!.units.a1!
    expect(a1.control).toBe('player')
    expect(a1.autopilot).toBeUndefined()
    // 下一次輪到 a1：沒有人回答，照舊等玩家
    for (let i = 0; i < 50 && current(g.battle!).id !== 'a1' && !g.battle!.result; i++) g.battleNext({ anyone: true })
    expect(current(g.battle!).id).toBe('a1')
    expect(g.battleOptions()!.waiting).toBe('player')
    expect(g.battle!.units.a1!.autopilot).toBeUndefined()
    expect(g.battleNext().status).toBe('refused')
  })

  it('沒有人回答 auto 時逐位元組照舊：只對本來就是 ai 的敵人回答 auto 的一場，和沒有回答的一場結果相同', () => {
    const base = makeBattleGame({ features: [TEST_COMBAT], battle: 'encounter' })
    playOut(base.game)
    const noisy = makeBattleGame({ features: [TEST_COMBAT, answering((u, out) => { if (u.side === 'foe') { out.auto = true; out.why = '無效' } })], battle: 'encounter' })
    playOut(noisy.game)
    expect(stateHash(noisy.game.state)).toBe(stateHash(base.game.state))
  })
})
