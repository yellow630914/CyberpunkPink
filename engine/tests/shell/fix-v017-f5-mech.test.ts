// v0.1.7 F5（F14 交回）：主角背著摺起來的機甲時，請求的隨身武器後面接一句。不變式 4840
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buyDraft, frameOf, mechsOf, takeDraft } from '../../src/features/mech'
import { HOLD_NONE, holdFor } from '../../src/shell/ai/people'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content

describe('不變式 4840：背著的機甲寫進隨身武器那一欄', () => {
  it('沒背沒有這一句；背著寫骨架的名字與狀態；正開著它、放在別處都沒有', () => {
    const { game: g } = makeGame({
      features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never,
      pc: { skills: { mechanics: 6, sync: 6, firearms: 2 } } as never, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 1_000_000, cash: 1_000_000 } } as never,
    })
    const hold = (): string => holdFor(g.k, g.state, 'pc')
    g.commit({ kind: 'action', action: 't', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'meter', kind: 'rep', key: '_', delta: 60 }], outcome: { result: 'ok', summary: 'x' } } as never)
    g.state.location = { ...g.state.location, district: C.block!.find((b) => b.id === 'b_rustbelt_mech_graveyard')!.district, block: 'b_rustbelt_mech_graveyard', facility: 'F4' }
    g.commit(buyDraft(g.k, g.state, { route: 'yard', key: '0' }))
    expect(hold()).toBe(HOLD_NONE)
    const m = mechsOf(g.state)[0]!
    g.commit(takeDraft(g.k, g.state, m.id))
    const name = frameOf(g.k, m.frame)!.name
    expect(hold()).toMatch(new RegExp(`^${HOLD_NONE}；背上背著摺起來的${name}，(?:受損|重損|損毀)$`))
    const saved = g.state.battle
    g.state.battle = { units: { a1: { actor: 'pc', hull: { owner: 'mech' } } } } as never
    expect(hold()).toBe(HOLD_NONE)
    g.state.battle = saved
    expect(holdFor(g.k, g.state, 'nobody')).toBe('')
  })
})
