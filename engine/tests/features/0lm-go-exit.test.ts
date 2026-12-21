// 0lm-乙：站在出口上「前往」（world.go）和走上出口那一步一樣花一格的時間、算一步（r47：原本不花時間，來回點不用時間）。
import { describe, expect, it } from 'vitest'
import { ActionBlocked, gridHere } from '../../src'
import { goExit, worldOf } from '../../src/features/world'
import { BODY_BLOCKS, makeBodyGame } from '../../src/testkit'

describe('不變式 4396：站在出口上「前往」花一格的時間', () => {
  it('診所街 E1 → 店街，再從店街的出口回來：每一次時間都往前、走路步數加一；不在出口上丟原因', () => {
    const t = makeBodyGame({ at: { block: BODY_BLOCKS.clinics, marker: 'E1' } })
    const g = t.game
    const minutes = (): number => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
    const steps = (): number => worldOf(g.state).steps
    const m0 = minutes()
    const s0 = steps()
    g.commit(goExit(g.k as never, g.state))
    expect(g.state.location.block).toBe(BODY_BLOCKS.shops)
    expect(minutes()).toBeGreaterThan(m0)
    const m1 = minutes()
    g.commit(goExit(g.k as never, g.state))
    expect(g.state.location.block).toBe(BODY_BLOCKS.clinics)
    expect(minutes() - m1).toBe(m1 - m0)
    expect(steps() - s0).toBe(2)
    expect(gridHere(g.k as never, g.state)).not.toBeNull()
  })
  it('不在出口上：ActionBlocked「這一格不是出口。」', () => {
    const t = makeBodyGame({ at: { block: BODY_BLOCKS.clinics, marker: 'F1' } })
    expect(() => goExit(t.game.k as never, t.game.state)).toThrow(ActionBlocked)
    expect(() => goExit(t.game.k as never, t.game.state)).toThrow('這一格不是出口。')
  })
})
