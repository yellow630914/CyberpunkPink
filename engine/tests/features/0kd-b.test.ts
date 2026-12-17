// 0kd-B（測試報告附帶的錯誤，委託的部分）。不變式 3726～3727：
//  ・內海面的原因要說實話：甲板在、只是剛裝上還在休養，不能說「隊上沒有人有橋與甲板」；真的沒有才這樣說。
//  ・「★ 進行場景」有引擎的 sceneBlock：沒走到 ★ 給原因、走到了是 null，和 playScene 的條件一致。
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { chooseFace, commissionView, readRun, sceneBlock, playScene } from '../../src/features/commission'
import { cyberOf } from '../../src/features/cyberware'
import { go } from '../../src/features/fixer'
import { makeNetCommissionGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 90_000 })

const sysDraft = (changes: Change[], action = 'netrun.test') => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const netBlock = (g: ReturnType<typeof makeNetCommissionGame>['game']): string | null => commissionView(g.k, g.state)!.faces.find((f) => f.face === 'net')!.block

describe('0kd-B 2：內海面的原因', () => {
  it('甲板剛裝上、還在休養：原因說甲板在休養（不說沒有人有橋與甲板）；休養好了就選得了', () => {
    const { game: g, job, runner } = makeNetCommissionGame()
    // 夥伴沒有橋：隊上只剩主角；主角的甲板設成還在休養
    g.commit(sysDraft([{ op: 'actor.ext', id: runner, key: 'bridge', value: null }]))
    const now = g.state.time
    const cyber = JSON.parse(JSON.stringify(g.state.actors.pc!.ext.cyber)) as { pieces: Array<Record<string, unknown>> }
    const until = (now.day * 24 + now.hour) * 60 + now.minute + 3 * 24 * 60
    for (const p of cyber.pieces) if (p.slot === 'brain') p.ready_at = until
    expect(cyberOf(g.state, 'pc').some((p) => p.slot === 'brain')).toBe(true)
    g.commit(sysDraft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: cyber }, { op: 'actor.condition', id: 'pc', condition: 'recovering', until }]))
    g.commit(go(g.k, g.state, job))
    const why = netBlock(g)
    expect(why).toMatch(/休養/)
    expect(why).not.toMatch(/沒有人有橋與甲板/)
    expect(() => chooseFace(g.k, g.state, 'net')).toThrow(/休養/)
    // 休養好了（時間過去）：選得了
    g.commit(sysDraft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: cyber.pieces.map((p) => { const { ready_at: _r, ...rest } = p; return rest }) } }, { op: 'actor.condition', id: 'pc', condition: 'recovering', remove: true }]))
    expect(netBlock(g)).toBeNull()
  })

  it('真的沒有橋：還是說隊上沒有人有橋與甲板', () => {
    const { game: g, job, runner } = makeNetCommissionGame()
    g.commit(sysDraft([{ op: 'actor.ext', id: runner, key: 'bridge', value: null }, { op: 'actor.ext', id: 'pc', key: 'bridge', value: null }]))
    g.commit(go(g.k, g.state, job))
    expect(netBlock(g)).toMatch(/沒有人有橋與甲板/)
  })
})

describe('0kd-B 4：★ 進行場景的原因', () => {
  it('sceneBlock：不在副本裡、還沒選面都是原因；和 playScene 的丟錯同一句', () => {
    const { game: g, job } = makeNetCommissionGame()
    expect(sceneBlock(g.k, g.state)).toBe('現在沒有在委託的副本裡。')
    g.commit(go(g.k, g.state, job))
    expect(readRun(g.state)).not.toBeNull()
    const why = sceneBlock(g.k, g.state)
    expect(why).toBeTruthy()
    expect(() => playScene(g.k, g.state)).toThrow(why!)
  })
})
