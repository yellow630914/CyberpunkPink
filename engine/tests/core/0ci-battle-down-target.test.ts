// 驗收測試：dev/work/0ci-scale-reach-target.md 第二節（待修清單第 3 項的引擎那一半，B120）。不變式 2884。
//   敵人的 AI 挑目標只挑還站在場上的人：倒下（out）的人不在候選裡；偏好格（prefer_slots）是敵人自己想站哪一格，不是挑目標，
//   偏好第 1 格的敵人在我方第 1 格的人倒下之後，照樣打還站著、打得到的人。
//   主角倒下、夥伴還站著，戰鬥繼續（COMBAT_SYSTEM 8.1 節）；全隊倒下才是戰敗。
// 這幾條查證時已經成立（核心的 hostiles → unitsOf → onField 濾掉退出的人；checkResult 看全隊），這一檔是回歸用的。
// B120 卡住的真正原因（神經武器打沒有橋的夥伴、空手的夥伴碰不到後排）不在這裡，寫在工單第二節，等總指揮決定。
// 規格：COMBAT_SYSTEM 8.1 節；ENEMIES 4.1、4.2 節。只用測試自帶的單位與 TEST_COMBAT。
// 跑法：npx vitest run tests/core/0ci-battle-down-target.test.ts

import { describe, expect, it } from 'vitest'
import { aiStep, hostiles } from '../../src'
import { arena, duel, foe, one } from '../helpers/battle'

/**
 * 我方三個人（主角 a1 在第 1 格，夥伴 a2、a3 在第 2、3 格，都拿槍），敵方兩個偏好第 1 格的雜兵（手槍，打得到第 2、3 格）。
 * 我方第 1 格有掩體（B120 的樣子：主角倒下之後第 1 格空著但遮蔽還在，後排不補位），其餘暴露。
 */
function field() {
  const allies = [one({}, 1), one({}, 2), one({}, 3)]
  const foes = [0, 1].map(() => foe('minion', { ai: { focus: 1, floor: 1, mode: 'lethal', fleeBelow: 0, prefer_slots: [1], coverUse: 0.5 } }))
  return arena(duel(allies, foes, { ally: [2, 0, 0, 0], foe: [0, 0, 0, 0] }))
}

describe('敵人不挑倒下的人', () => {
  it('主角在第 1 格倒下：候選（hostiles）只剩還站著的夥伴', () => {
    const a = field()
    const run = a.run()
    run.setOut(a.ally(1), 'down')
    expect(hostiles(a.battle, a.foe(1)).map((u) => u.id)).toEqual(['a2', 'a3'])
    // 第 1 格空著但有掩體：後排留在原地（COMBAT_SYSTEM 2.4 節）
    expect([a.ally(2).slot, a.ally(3).slot]).toEqual([2, 3])
  })

  it('偏好第 1 格的敵人一直打還站著的夥伴，從不鎖定倒下的主角；夥伴真的掉血', () => {
    const a = field()
    const run = a.run()
    run.setOut(a.ally(1), 'down')
    const hpBefore = a.ally(2).hp!.now + a.ally(3).hp!.now
    const locked: string[] = []
    for (let turn = 0; turn < 12 && !run.over; turn++) {
      for (const f of [a.foe(1), a.foe(2)]) {
        if (f.out) continue
        f.ap.now = f.ap.max
        f.uses = {}
        a.battle.aiSteps = 0
        while (!run.over && aiStep(run, f)) if (f.lock) locked.push(f.lock)
      }
    }
    expect(locked.length).toBeGreaterThan(0)
    expect(locked).not.toContain('a1')
    for (const id of locked) expect(['a2', 'a3']).toContain(id)
    expect(a.ally(2).hp!.now + a.ally(3).hp!.now).toBeLessThan(hpBefore)
  })

  it('主角倒下、夥伴還站著：戰鬥沒有結束；夥伴也倒下才是戰敗', () => {
    const a = field()
    const run = a.run()
    run.setOut(a.ally(1), 'down')
    expect(run.over).toBe(false)
    expect(a.battle.result).toBeUndefined()
    run.setOut(a.ally(2), 'down')
    expect(run.over).toBe(false)
    run.setOut(a.ally(3), 'down')
    expect(run.over).toBe(true)
    expect(a.battle.result?.outcome).toBe('lose')
  })
})
