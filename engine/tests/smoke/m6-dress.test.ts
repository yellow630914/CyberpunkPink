// 冒煙 M6・穿著（dev/work/M6-smoke.md 第 2 點 m6-dress）：固定種子、AI 關閉。
//   dress_shift：咖啡店（issue 制服）上班那一份換上（鎖到這一班）、這一班的事件開著時還穿著、事件走完換回原本的白襯衫與百褶裙；
//   帶喬一起：兩個人都換上、都換回；喬那一份的錢與忙碌。存讀在事件開著的時候也一樣。

import { describe, expect, it } from 'vitest'
import { openEventOf } from '../../src/features/director'
import { gearOf, locksOf } from '../../src/features/gear'
import { SHIFT_ACTION, SHIFT_END_ACTION, UNIFORM_OFF_ACTION, shiftBlock, shift } from '../../src/features/work'
import type { Game } from '../../src/shell/game'
import { M6_ACTION_PREFIXES, M6_JOB, M6_PILOTS, M6_SETUPS, M6_UNIFORM, observed, prefixProblems, roundTrip, untilIdle } from '../../src/testkit'

const worn = (g: Game, who: string): Record<string, string> => ({ ...gearOf(g.state, who).worn }) as Record<string, string>
const inUniform = (g: Game, who: string): boolean => Object.values(worn(g, who)).some((uid) => uid.endsWith(`#${M6_UNIFORM}`))

describe('冒煙 M6：dress_shift（咖啡店的制服）', () => {
  it('一個人：上班換上、事件開著時還穿著、事件走完換回；存讀之後一樣', async () => {
    const { game: g } = M6_SETUPS.dress_shift()
    expect(worn(g, 'pc')).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    const { violations } = await observed(g, async () => {
      const rs = g.commit(shift(g.k, g.state, M6_JOB, 4))
      expect(rs.map((r) => r.action)).toEqual([SHIFT_ACTION, 'event.open', SHIFT_END_ACTION])
      expect(openEventOf(g.state)).not.toBeNull()
      expect(inUniform(g, 'pc')).toBe(true)
      expect(locksOf(g.state, 'pc')).toHaveLength(1)
      roundTrip(g, '事件開著')
      expect(inUniform(g, 'pc')).toBe(true)
      await untilIdle(g)
    })
    expect(violations).toEqual([])
    expect(openEventOf(g.state)).toBeNull()
    expect(g.state.reports.at(-1)!.action).toBe(UNIFORM_OFF_ACTION)
    expect(worn(g, 'pc')).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })

  it('帶喬一起：兩個人都換上、都換回；喬那一份的拍子在這一班的報告裡', async () => {
    const { game: g } = M6_SETUPS.dress_shift()
    expect(shiftBlock(g.k, g.state, M6_JOB, 4, undefined, M6_PILOTS.joe)).toBeNull()
    const { violations } = await observed(g, async () => {
      const [rep] = g.commit(shift(g.k, g.state, M6_JOB, 4, undefined, M6_PILOTS.joe))
      expect(rep!.party.map((p) => (typeof p === 'string' ? p : p.id))).toContain(M6_PILOTS.joe)
      expect(inUniform(g, 'pc')).toBe(true)
      expect(inUniform(g, M6_PILOTS.joe)).toBe(true)
      await untilIdle(g)
    })
    expect(violations).toEqual([])
    expect(worn(g, 'pc')).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(worn(g, M6_PILOTS.joe)).toEqual({ upper: 'u_joe' })
    expect(locksOf(g.state, M6_PILOTS.joe)).toEqual([])
    roundTrip(g, '下班')
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
