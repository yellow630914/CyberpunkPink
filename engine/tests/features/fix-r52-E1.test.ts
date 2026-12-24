// 工單 fix-r52 的 E1（引擎的部分）：歷練倍率乘在每一筆歷練點上；改存檔規則在活動中做得到、正在打的時候不行；回到快照不把改過的規則改回去。
import { describe, expect, it } from 'vitest'
import type { Change, ReportDraft } from '../../src'
import { ActionBlocked, RULES_ACTION, effectCtx, scaledXp } from '../../src'
import { abilitiesFeature, abilitiesOf, xpShares } from '../../src/features/abilities'
import { DEFAULT_COMMISSION_RULES, xpFor } from '../../src/features/commission'
import { allFeatures } from '../../src/features'
import { BATTLE_SETUPS, TEST_ACTIVITY, makeActor, makeBattleGame, makeGame, makeKernel, TOY, toyOf } from '../../src/testkit'

const rules = (patch: Record<string, unknown>): ReportDraft => ({
  kind: 'system', action: RULES_ACTION, location: {}, party: [], timeline: [], changes: [{ op: 'rules', patch }], outcome: { result: 'ok', summary: '改了規則。' },
})
const note = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.note', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '記一筆。' } })

describe('歷練倍率乘在每一筆歷練點上', () => {
  const pal = makeActor({ id: 'along', name: '同行者', role: 'companion' })
  const game = () => makeGame({ features: [abilitiesFeature], actors: [pal], patch: { party: ['along'] } }).game
  const give = (g: ReturnType<typeof game>, amount: number, source: 'builtin' | 'ai' = 'builtin') => {
    const r = g.k.effects.resolve([{ kind: 'xp', amount }], effectCtx(g.k as never, g.state, { source }))
    expect(r.errors).toEqual([])
    g.commit(note(r.changes))
    return r.lines[0]
  }

  it('局中改倍率之後，不是委託給的歷練點（任務、事件、AI）也照新的倍率；寫給玩家的數字是實際拿到的', () => {
    const g = game()
    give(g, 5)
    expect([abilitiesOf(g.state, 'pc').xp, abilitiesOf(g.state, 'along').xp]).toEqual([5, 5])
    g.commit(rules({ xpMult: 2 }))
    expect(give(g, 5)).toBe('歷練點 +10；同行者 +10')
    expect([abilitiesOf(g.state, 'pc').xp, abilitiesOf(g.state, 'along').xp]).toEqual([15, 15])
    // AI 一件事最多 10 點：上限管乘之前的量
    expect(give(g, 30, 'ai')).toBe('歷練點 +20；同行者 +20')
  })

  it('×0.5 四捨五入；委託的預估和真的發的是同一個數，不會乘兩次', () => {
    const g = game()
    g.commit(rules({ xpMult: 0.5 }))
    const shown = xpFor(g.state, DEFAULT_COMMISSION_RULES, 'medium')
    expect(shown).toBe(18)
    expect(xpShares(g.k, g.state, 'pc', DEFAULT_COMMISSION_RULES.xp_medium).map((s) => s.share)).toEqual([18, 18])
    expect(scaledXp({ xpMult: 1.5 }, 20)).toBe(30)
  })
})

describe('改存檔規則（rules.set）什麼時候做得到', () => {
  it('戰鬥中擋下，原因是戰鬥自己的那一句，規則不變', () => {
    const { game } = makeBattleGame({ battle: BATTLE_SETUPS.hopeless() })
    expect(() => game.commit(rules({ difficulty: 'easy' }))).toThrow(ActionBlocked)
    expect(game.blockOf(`commit:${RULES_ACTION}`)).toBe('正在戰鬥，先把這一場打完。')
    expect(game.state.rules.difficulty).toBe('normal')
  })

  it('別的活動進行中做得到，那一段活動不受影響', () => {
    const { game } = makeGame({ features: [TEST_ACTIVITY] })
    game.launch(TOY, {})
    expect(toyOf(game.state)).toBeTruthy()
    game.commit(rules({ difficulty: 'hard' }))
    expect(game.state.rules).toMatchObject({ difficulty: 'hard', dcOffset: 1 })
    expect(toyOf(game.state)).toBeTruthy()
  })

  it('正式的每一種活動：只有戰鬥、輿論戰與等著選的戰敗不放行', () => {
    const k = makeKernel(allFeatures())
    const shut = k.activity.list().filter((d) => !d.allow.some((p) => `commit:${RULES_ACTION}`.startsWith(p))).map((d) => d.kind).sort()
    expect(shut).toEqual(['battle', 'defeat', 'defeat.entry', 'face.opinion', 'opinion'])
  })
})

describe('回到快照：後來改的存檔規則留著', () => {
  it('撤退、重來回到快照時錢跟著回去，難度、倍率、內容篩選不回去', () => {
    const { game } = makeGame({ scenario: 'withMoney' })
    const cash = game.state.money.cash
    game.commit(note([{ op: 'snapshot.take', kind: 'entry', label: '入口' } as Change, { op: 'cash', delta: -100 }]))
    game.commit(rules({ difficulty: 'easy', billMult: 0.5, contentOff: ['ntr'] }))
    expect(game.rewindToKind('entry', '回到入口。')).toBeNull()
    expect(game.state.money.cash).toBe(cash)
    expect(game.state.rules).toMatchObject({ difficulty: 'easy', dcOffset: -1, billMult: 0.5, contentOff: ['ntr'] })
  })
})
