// 白箱：頻道編制（hireBlock／seatStaff／dismissBlock／dismissStaff／busyReason／wageOf）沒有走到的條件組合。
// 規格：MEDIA 4.5 節（三種位子；位子數 = 頻道等級 + 1；不能是主角自己；同一個人只坐一個位子；沒空的人：忙、受傷、躲風頭、被抓；手術後休養不擋）；dev/adr/0020 V15（薪水：雇來的拿 wage.hired、名冊上的人是出場費的一半）。
// 做法：recorder 情境（頻道開著）加三個額外的角色，逐條件試；狀況用 actor.condition 變更（附 until）造。

import { describe, expect, it } from 'vitest'
import { ActionBlocked, toMinutes } from '../../src'
import type { Change } from '../../src'
import { busyReason } from '../../src/features/channel/staff'
import { channelSeats, dismissBlock, dismissStaff, hireBlock, readChannel, seatStaff, wageOf } from '../../src/features/channel'
import { makeActor, recorderGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

const A = 'a_wb_one', B = 'a_wb_two', C = 'a_wb_three'
function game(): Game {
  return recorderGame({ actors: [A, B, C].map((id, i) => makeActor({ id, name: `員工${i + 1}號`, role: 'npc' })) }).game
}
const cond = (g: Game, id: string, condition: string, until?: number): void => void g.commit({
  kind: 'system', action: 'test.whitebox', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '白箱用的提交。' },
  changes: [{ op: 'actor.condition', id, condition, ...(until !== undefined ? { until } : {}) } as Change],
})
const block = (g: Game, role: string, who: string) => hireBlock(g.k, g.state, { role: role as never, who })

describe('白箱 M5 頻道編制：坐上位子的條件（MEDIA 4.5）', () => {
  it('頻道沒開、位子不對、沒指定人、查無此人、主角自己：各有原因', () => {
    const g = game()
    expect(block(g, 'producer', A)).toBeNull()
    expect(block(g, 'boss', A)).toContain('製作、線人或公關')
    expect(block(g, 'producer', '')).toContain('要先指定是誰')
    expect(block(g, 'producer', 'a_nobody')).toContain('要先認識對方')
    expect(block(g, 'producer', g.state.pc!)).toContain('你自己不用坐')
    const closed = recorderGame({ noChannel: true }).game
    expect(hireBlock(closed.k, closed.state, { role: 'producer', who: 'pc' })).toBe('還沒有頻道。')
    expect(() => seatStaff(g.k, g.state, { role: 'producer', who: 'a_nobody' })).toThrow(ActionBlocked)
  })

  it('位子已有人、同一個人不能坐兩個位子；位子數 = 頻道等級 + 1（坐滿了擋下）', () => {
    const g = game()
    g.commit(seatStaff(g.k, g.state, { role: 'producer', who: A }))
    expect(block(g, 'producer', B)).toContain('位子已經有人')
    expect(block(g, 'source', A)).toContain('已經坐在')
    const seats = channelSeats(g.k, g.state)
    expect(seats).toBeGreaterThanOrEqual(2)
    // 坐到滿：用掉剩下的位子（最多三種位子）
    const roles = ['source', 'pr'] as const
    const who = [B, C]
    let used = 1
    for (let i = 0; i < roles.length && used < seats; i++) { g.commit(seatStaff(g.k, g.state, { role: roles[i]!, who: who[i]! })); used++ }
    if (seats < 3) {
      const next = roles[used - 1]!
      expect(block(g, next, C)).toContain(`只有 ${seats} 個位子`)
    }
  })

  it('沒空的人：忙、受傷、躲風頭、被抓各自的原因；狀況過期（until 已過）就沒事；手術後休養不擋；busyReason 查無此人回 null', () => {
    const g = game()
    const now = toMinutes(g.state.time)
    for (const [c, re] of [['busy', /正在忙別的事/], ['injured', /受傷了/], ['lying_low', /躲風頭/], ['arrested', /被抓了/]] as const) {
      cond(g, A, c, now + 600)
      expect(block(g, 'producer', A), c).toMatch(re)
      expect(busyReason(g.state, A), c).toMatch(re)
      g.state.actors[A]!.conditions = []
    }
    // 沒有 until 的永久狀況
    cond(g, A, 'injured')
    expect(block(g, 'producer', A)).toContain('受傷了')
    g.state.actors[A]!.conditions = []
    // 過期的狀況不算
    cond(g, A, 'injured', now - 10)
    expect(block(g, 'producer', A)).toBeNull()
    g.state.actors[A]!.conditions = []
    cond(g, A, 'recovering', now + 600)
    expect(block(g, 'producer', A)).toBeNull()
    expect(busyReason(g.state, 'a_nobody')).toBeNull()
  })

  it('薪水：不在名冊上的雇來的拿 wage.hired（250）；沒有名冊條件也一樣；坐上去那一刻定下（記在 staff 上）', () => {
    const g = game()
    const w = wageOf(g.k, g.state, A)
    expect(w.hired).toBe(true)
    expect(w.wage).toBe(250)
    g.commit(seatStaff(g.k, g.state, { role: 'source', who: A }))
    expect(readChannel(g.state).staff.source).toMatchObject({ who: A, hired: true, wage: 250, unpaid_weeks: 0 })
  })
})

describe('白箱 M5 頻道編制：請他離開', () => {
  it('位子本來沒有人、位子不對、頻道沒開：各有原因；有人的請走之後位子空出來、可以換別人坐', () => {
    const g = game()
    expect(dismissBlock(g.k, g.state, 'producer')).toContain('本來就沒有人')
    expect(dismissBlock(g.k, g.state, 'boss' as never)).toContain('製作、線人或公關')
    const closed = recorderGame({ noChannel: true }).game
    expect(dismissBlock(closed.k, closed.state, 'producer')).toBe('還沒有頻道。')
    expect(() => dismissStaff(g.k, g.state, 'producer')).toThrow(ActionBlocked)
    g.commit(seatStaff(g.k, g.state, { role: 'producer', who: A }))
    const d = dismissStaff(g.k, g.state, 'producer')
    expect(d.outcome.summary).toContain('離開了')
    g.commit(d)
    expect(readChannel(g.state).staff.producer).toBeUndefined()
    expect(block(g, 'producer', B)).toBeNull()
    // 被請走的人可以坐別的位子
    expect(block(g, 'source', A)).toBeNull()
  })
})
