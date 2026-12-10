// 驗收測試：dev/work/0dd-ai-cover.md 第一節（B1；使用者 2026-12-10 裁決）。不變式 2892。
//   敵人挑目標時，手上這一把對他打不出傷害（神經、快感打沒有感載＝沒有橋的人）的候選權重 ×0；
//   用手上那一把攻擊一次的行動（weapon_attack）對打不出傷害的人不列——全場都打不動時不再空開槍，改用有分數的別的行動（或什麼都不做）。
//   打得出傷害的判斷和 run.damage 一開頭的同一條；打得動的人照舊（權重和以前一樣）。
// 規格：ENEMIES 4.1 節（挑目標的修正表「打不出傷害」）、4.3 節；COMBAT_SYSTEM 第 5 節（神經、快感對沒有橋的目標無效）。
// 只用測試自帶的單位與 TEST_COMBAT（核心的骨架）；打遮蔽與換武器是功能的行動，在 tests/features/0dd-ai-cover.test.ts。
// 跑法：npx vitest run tests/core/0dd-ai-harm.test.ts

import { describe, expect, it } from 'vitest'
import type { BattleUnit, DamageType } from '../../src'
import { aiStep, targetWeight, weaponDamageType, weaponHarms, wielded } from '../../src'
import { testWeapon } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Init = ReturnType<typeof one>

/** 沒有橋的人：沒有感載那一條、沒有 RAM（和 unitFromActor 對 ext.bridge === null 的做法一樣）。 */
function noBridge(u: Init): Init {
  const x = { ...u, pools: {}, tags: [...(u.tags ?? []), 'unbridged'] }
  delete (x as { load?: unknown }).load
  return x
}

/** 拿神經槍（感官彈槍，射程 2～5）的敵人，打法 neural。 */
const neuralFoe = () => foe('minion', { weapon: 'stun', ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: [2], coverUse: 0.5 } })

/** 讓一個 AI 單位做滿一個回合（行動點補滿、清掉這回合的記號），回傳他這一回合做了幾步。 */
function aiTurn(run: ReturnType<ReturnType<typeof arena>['run']>, u: BattleUnit): number {
  u.ap.now = u.ap.max
  for (const k of Object.keys(u.uses)) if (k.startsWith('turn:')) delete u.uses[k]
  run.battle.aiSteps = 0
  let n = 0
  while (!run.over && aiStep(run, u)) n++
  return n
}

describe('B1：打不出傷害的判斷（weaponHarms）', () => {
  it('神經、快感打沒有感載的人打不出傷害；打有感載的人、物理打誰都打得出；特殊彈或武器 fx 換了傷害類型的照換過的算', () => {
    const a = arena(duel([one({}, 1), noBridge(one({}, 2))], [neuralFoe()]))
    const run = a.run()
    const stun = wielded(a.foe(1))!
    expect(weaponDamageType(run, stun)).toBe('neural')
    expect(weaponHarms(run, stun, a.ally(1))).toBe(true)
    expect(weaponHarms(run, stun, a.ally(2))).toBe(false)
    const pistol = testWeapon('pistol', 3)
    expect(weaponHarms(run, pistol, a.ally(2))).toBe(true)
    // 武器的附帶效果把傷害換成快感（ext.fx.type；攻擊時 attack.before 也是這樣換）
    const lewd = { ...pistol, ext: { fx: { type: 'pleasure' } } }
    expect(weaponDamageType(run, lewd)).toBe('pleasure')
    expect(weaponHarms(run, lewd, a.ally(1))).toBe(true)
    expect(weaponHarms(run, lewd, a.ally(2))).toBe(false)
  })

  it('和 run.damage 一致：五種傷害類型 × 有橋、沒有橋，weaponHarms 說打得出的，一筆夠大的傷害真的扣得到；說打不出的扣 0', () => {
    for (const type of ['physical', 'thermal', 'em', 'neural', 'pleasure'] as DamageType[]) {
      for (const bridged of [true, false]) {
        const target = bridged ? one({ armor: 0 }, 1) : noBridge(one({ armor: 0 }, 1))
        const a = arena(duel([target], [foe()]))
        const run = a.run()
        const w = { ...testWeapon('pistol', 3), type }
        const t = a.ally(1)
        const dealt = run.damage(t, 12, type, a.foe(1)).dealt
        expect(weaponHarms(run, w, t), `${type} ${bridged ? '有橋' : '沒有橋'}`).toBe(dealt > 0)
      }
    }
  })
})

describe('B1：挑目標的權重（ENEMIES 4.1 節）', () => {
  it('打不出傷害的人權重 ×0（ignoreHarm 當成沒有這一條）；打得出的人權重和不看這一條時一樣', () => {
    const a = arena(duel([one({}, 1), noBridge(one({}, 2)), one({}, 3)], [neuralFoe()]))
    const run = a.run()
    const me = a.foe(1)
    expect(targetWeight(run, me, a.ally(2))).toBe(0)
    expect(targetWeight(run, me, a.ally(2), { ignoreHarm: true })).toBeGreaterThan(0)
    for (const i of [1, 3]) {
      expect(targetWeight(run, me, a.ally(i))).toBeGreaterThan(0)
      expect(targetWeight(run, me, a.ally(i))).toBe(targetWeight(run, me, a.ally(i), { ignoreHarm: true }))
    }
  })

  it('神經槍的敵人連打十個回合：只挑有橋的人（從不鎖定沒有橋的人），沒有一槍打在沒有橋的人身上；有橋的人吃到感載', () => {
    const a = arena(duel([one({}, 1), noBridge(one({}, 2)), noBridge(one({}, 3))], [neuralFoe()]))
    const run = a.run()
    const me = a.foe(1)
    const locked = new Set<string>()
    for (let turn = 0; turn < 10 && !run.over; turn++) {
      aiTurn(run, me)
      if (me.lock) locked.add(me.lock)
    }
    expect([...locked]).toEqual(['a1'])
    expect(run.beats.some((b) => /沒有橋/.test(b.text))).toBe(false)
    expect(run.beats.some((b) => b.tag === 'hit' || b.tag === 'miss' || b.tag === 'crit')).toBe(true)
    expect(a.ally(2).hp!.now).toBe(a.ally(2).hp!.max)
    expect(a.ally(3).hp!.now).toBe(a.ally(3).hp!.max)
  })
})

describe('B1：全場都打不動時不再空開槍', () => {
  it('神經槍的敵人對上全部沒有橋的人：一槍都不開（彈匣不動、沒有命中骰、沒有「沒有橋」那一句），什麼都不做就結束回合', () => {
    const a = arena(duel([noBridge(one({}, 1)), noBridge(one({}, 2))], [neuralFoe()]))
    const run = a.run()
    const me = a.foe(1)
    const mag = wielded(me)!.mag!.now
    for (let turn = 0; turn < 5; turn++) aiTurn(run, me)
    expect(wielded(me)!.mag!.now).toBe(mag)
    expect(run.beats.some((b) => b.tag === 'hit' || b.tag === 'miss' || b.tag === 'crit')).toBe(false)
    expect(run.beats.some((b) => /沒有橋/.test(b.text))).toBe(false)
    // 測試用的行動裡只有監視（命中率都低於 35% 才列）可以做；不管列不列，都不是開槍
    expect(run.beats.every((b) => b.tag === 'watch' || b.tag === 'move' || b.tag === undefined)).toBe(true)
  })

  it('同一個敵人換成物理的槍：照舊開槍打沒有橋的人（條件不成立時行為不變）', () => {
    const a = arena(duel([noBridge(one({}, 1)), noBridge(one({}, 2))], [foe('minion', { weapon: 'pistol' })]))
    const run = a.run()
    for (let turn = 0; turn < 3; turn++) aiTurn(run, a.foe(1))
    expect(run.beats.some((b) => b.tag === 'hit' || b.tag === 'miss' || b.tag === 'crit')).toBe(true)
  })
})
