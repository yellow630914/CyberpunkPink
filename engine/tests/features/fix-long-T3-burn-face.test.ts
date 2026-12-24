// 長局修正 T3 第 34 條（dev/work/fix-long.md；L3 錯誤 2）：在網內倒下之後一個小時內不能潛入，選面與選路時就給原因（按鈕才灰得掉），不等開始那一趟才擋。

import { describe, expect, it, vi } from 'vitest'
import { toMinutes } from '../../src'
import type { Change } from '../../src'
import { chooseBranch, chooseFace, commissionView } from '../../src/features/commission'
import { go } from '../../src/features/fixer'
import { makeNetCommissionGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 90_000 })

type G = ReturnType<typeof makeNetCommissionGame>['game']
const WHY = /剛在網內倒下，還在燒傷中，一個小時內不能再潛入。/
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'event', action: 'event.t3', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const burn = (g: G, id: string, minutes = 60) => commit(g, [{ op: 'actor.condition', id, condition: 'net_burn', until: toMinutes(g.state.time) + minutes }])
const view = (g: G) => commissionView(g.k, g.state)!
const net = (g: G) => view(g).faces.find((f) => f.face === 'net')!

function started(): { g: G; runner: string } {
  const { game: g, job, runner } = makeNetCommissionGame()
  g.commit(go(g.k, g.state, job))
  return { g, runner }
}

describe('燒傷還沒過：內海面', () => {
  it('選面：主角或一起進去的隊友在燒傷中，內海面帶原因、選不了；別的面照舊；過了一個小時就選得了', () => {
    const { g, runner } = started()
    expect(net(g).block).toBeNull()
    const other = () => view(g).faces.filter((f) => f.face !== 'net').map((f) => f.block)
    const before = other()
    burn(g, runner)
    expect(net(g).block).toMatch(WHY)
    expect(net(g).block).toContain(g.state.actors[runner]!.name)
    expect(other()).toEqual(before)
    expect(() => chooseFace(g.k, g.state, 'net')).toThrow(WHY)
    commit(g, [{ op: 'time', minutes: 60 }])
    expect(net(g).block).toBeNull()
    burn(g, 'pc')
    expect(net(g).block).toMatch(/^你剛在網內倒下/)
  })

  it('選路：已經選了內海面才倒下的（打輸回到選路框），每一條路都帶原因、出發擋在這裡；燒傷過了照常出發', () => {
    const { g } = started()
    g.commit(chooseFace(g.k, g.state, 'net'))
    expect(view(g).branches.some((b) => b.block === null)).toBe(true)
    burn(g, 'pc')
    const list = view(g).branches
    expect(list.length).toBeGreaterThan(0)
    for (const b of list) expect(b.block).toMatch(WHY)
    expect(() => chooseBranch(g.k, g.state, 'assault')).toThrow(WHY)
    commit(g, [{ op: 'time', minutes: 60 }])
    expect(view(g).branches.find((b) => b.id === 'assault')!.block).toBeNull()
    expect(() => chooseBranch(g.k, g.state, 'assault')).not.toThrow()
  })

  it('選了現實面：路不看燒傷', () => {
    const { g } = started()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    burn(g, 'pc')
    expect(view(g).branches.every((b) => !WHY.test(b.block ?? ''))).toBe(true)
  })
})
