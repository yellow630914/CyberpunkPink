// B070、B071（cpp-tester-probe，M5 收尾的探針：輿論委託）。修好之後把 it.fails 改成 it。
// 報告：dev/bugs/B070-commission-opinion-no-audience.md、dev/bugs/B071-opinion-lost-no-enemy-hostility.md；追蹤紀錄：dev/probes/opinion-2026-12-02.md。

import { describe, expect, it, vi } from 'vitest'
import type { Feature } from '../../src'
import { meterOf } from '../../src'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { accept, go, latestJob } from '../../src/features/fixer'
import { FIXER, OPINION_SETUPS, OP_COMMISSION, libraryGame, opinionPlay, playStage, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 90_000 })
type Rec = Record<string, any>

describe('B070：走了輿論的委託做完，COMMISSIONS 8 說額外得到觀眾、公信力、人氣，實際什麼都沒給', () => {
  it('短戰 → 現實 → 輿論（贏）做完：訂閱或公信力有增加（COMMISSIONS 第 8 節：最後一場大勝／小勝給一次訂閱與公信力）', async () => {
    const { game: g } = OPINION_SETUPS.commission()
    const k = g.k
    const before = { subs: meterOf(k, g.state, 'subs'), cred: meterOf(k, g.state, 'credibility'), pop: meterOf(k, g.state, 'popularity', g.state.pc!) }
    g.commit(go(k, g.state, latestJob(g.state)!.id))
    g.commit(chooseFace(k, g.state, 'opinion'))
    g.commit(chooseBranch(k, g.state, 'assault'))
    opinionPlay(g)
    await playStage(g)
    g.commit(chooseFace(k, g.state, 'opinion'))
    g.commit(chooseBranch(k, g.state, 'assault'))
    opinionPlay(g)
    const after = { subs: meterOf(k, g.state, 'subs'), cred: meterOf(k, g.state, 'credibility'), pop: meterOf(k, g.state, 'popularity', g.state.pc!) }
    expect(after.subs + after.cred + after.pop).toBeGreaterThan(before.subs + before.cred + before.pop)
  })
})

const FOE = (strength: number, faction: string, hard: boolean): Rec => ({ id: `pr_b071_${faction}_${strength}`, name: '探針的對手', faction, strength, start: 'opposite', cell_priority: {}, actions: hard ? [{ do: 'chase', when: 'always' }, { do: 'release', when: 'always' }, { do: 'release', when: 'always' }, { do: 'release', when: 'always' }] : [{ do: 'release', when: 'round > 99' }] })
const C: Rec = structuredClone(OP_COMMISSION)
C.id = 'cm_b071'
C.stages[0].faces.opinion.opponent = FOE(3, 'f_corp', true)
const OFFER: Feature = {
  id: 'b071_offer',
  install(k) {
    k.hooks.on('fixer.offers', 'b071_offer', ({ fixer }) => ((fixer as { id?: string }).id !== FIXER ? [] : [{ id: 'of_b071', commission: structuredClone(C) as never, title: 'b071', brief: 'b071', reward: 800, unknowns: [], min_rep: 0 }]))
  },
}

describe('B071：非最後階段的輿論戰輸了，COMMISSIONS 2.3 說對手勢力另加敵對值 +3（op_enemy_hostility），實際沒有', () => {
  it('第一階段對手（f_corp）強到贏不了：對手勢力 f_corp 的敵對值 +3', () => {
    const t = libraryGame({ seed: 6, noGear: false, content: [{ id: 'b071', content: { commission: [C as never] } } as never], features: [OFFER] })
    const g = t.game
    const k = g.k
    standAt(g, 'tw_market', 'E1')
    g.commit(accept(k, g.state, { id: 'of_b071', fixer: FIXER }, { pay: 'cash' }))
    const h0 = meterOf(k, g.state, 'hostility', 'f_corp')
    g.commit(go(k, g.state, latestJob(g.state)!.id))
    g.commit(chooseFace(k, g.state, 'opinion'))
    g.commit(chooseBranch(k, g.state, 'assault'))
    opinionPlay(g, { lost: 'stop' })
    expect(meterOf(k, g.state, 'hostility', 'f_gang')).toBe(3) // 目標勢力 +3（op_lost_hostility）：這一條是對的
    expect(meterOf(k, g.state, 'hostility', 'f_corp') - h0).toBe(3)
  })
})
