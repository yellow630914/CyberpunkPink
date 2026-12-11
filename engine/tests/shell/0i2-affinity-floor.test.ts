// 0i2 ①（dev/work/0hi-commission-followups.md；測試 session 真 AI：聊天大成功、誘惑成功親密度一直 +0）：
// AI 模式下親密度由算關係那一步給，AI 沒給數字就是 +0，而 AI 全關時同一件事走規則表。
// 修法：聊天與誘惑成功（成功或大成功），算關係與算回報都沒有給對象親密度時，補規則表（tableEffects）的那一筆；給了就照 AI 的。
// 不變式 3134。全部用假的服務商，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ActionInput, Game } from '../../src'
import { FakeProvider, meterOf, prepareAction } from '../../src'
import { interactInput, interactRules, meetNpc } from '../../src/features/npcs'
import { sceneRawOf } from '../../src/features/scene'
import { AFFINITY_FLOOR_KINDS } from '../../src/shell/ai/freeAction'
import { M6_BLOCKS, M6_HEBO, m6World, makeBodyGame } from '../../src/testkit'

const AFFINITY = 'affinity'
type Reply = { json: unknown }

function make(o: { relate?: Reply; reward?: Reply; ai?: Record<string, unknown> } = {}) {
  const empty: Reply = { json: { items: [] } }
  const fake = new FakeProvider({ byTask: { relate: [o.relate ?? empty, o.relate ?? empty], reward: [o.reward ?? empty, o.reward ?? empty] } })
  const t = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' }, ...(o.ai ? { ai: o.ai } : {}) } as never)
  t.game.commit(meetNpc(t.game.k, t.game.state, M6_HEBO))
  return { g: t.game, fake }
}

/** 把判定固定成想要的成功程度的種子。 */
function seedFor(g: Game, input: ActionInput, want: string[]): void {
  for (let seed = 1; seed < 4000; seed++) {
    g.state.rng.seed = seed
    if (want.includes(prepareAction(g.k, g.state, input).roll.degree)) return
  }
  throw new Error('找不到合適的種子')
}
const aff = (g: Game): number => meterOf(g.k, g.state, AFFINITY, M6_HEBO)
async function chat(g: Game, want: string[]) {
  const input = interactInput(g.k, g.state, 'npc_chat', M6_HEBO)
  seedFor(g, input, want)
  return g.act(input)
}

describe('0i2 ①：聊天成功、算關係沒給數字，補規則表的親密度', () => {
  it('寫死的清單只有聊天與誘惑', () => {
    expect([...AFFINITY_FLOOR_KINDS]).toEqual(['npc_chat', 'npc_seduce'])
  })

  it('聊天成功：算回報與算關係都沒給（真 AI 的樣子）→ 親密度 +規則表（成功 +2），結果多一行', async () => {
    const { g } = make()
    const before = aff(g)
    const r = await chat(g, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g) - before).toBe(interactRules(g.k).chat.success)
    expect(r.reports[0]!.narration?.results?.some((l) => l.includes('親密度'))).toBe(true)
  })

  it('聊天大成功：補大成功的數字', async () => {
    const { g } = make()
    const before = aff(g)
    const r = await chat(g, ['critical'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g) - before).toBe(interactRules(g.k).chat.critical)
  })

  it('算關係給了數字（+1）：照 AI 的，不再補（+1 就是 +1）', async () => {
    const { g } = make({ relate: { json: { items: [{ id: M6_HEBO, amount: 1 }] } } })
    const before = aff(g)
    const r = await chat(g, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g) - before).toBe(1)
  })

  it('算關係寫了這個人、amount 是 0：算沒給，補規則表', async () => {
    const { g } = make({ relate: { json: { items: [{ id: M6_HEBO, amount: 0, memory: '他笑了笑。' }] } } })
    const before = aff(g)
    const r = await chat(g, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g) - before).toBe(interactRules(g.k).chat.success)
  })

  it('同一天第二次聊：規則表自己沒有加分（每人每天只有第一次），不補', async () => {
    const { g } = make()
    await chat(g, ['success'])
    const mid = aff(g)
    const r = await chat(g, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g)).toBe(mid)
  })

  it('聊天失敗：不補', async () => {
    const { g } = make()
    const before = aff(g)
    const r = await chat(g, ['fail'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g)).toBe(before)
  })

  it('AI 全關：和以前一樣，走規則表（只有一份 +2）', async () => {
    const { g } = make({ ai: { ai: 0 } })
    const before = aff(g)
    const r = await chat(g, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(g) - before).toBe(interactRules(g.k).chat.success)
    expect((r.reports[0]!.narration?.results ?? []).filter((l) => l.includes('親密度'))).toHaveLength(1)
  })

  it('算回報自己寫了親密度（假的服務商照參考範圍給）：不補第二次', async () => {
    const g0 = make({ reward: { json: { items: [] } } })
    void g0
    const fake = new FakeProvider()
    const t = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' } } as never)
    t.game.commit(meetNpc(t.game.k, t.game.state, M6_HEBO))
    const before = aff(t.game)
    const r = await chat(t.game, ['success'])
    expect(r.status, r.reason).toBe('applied')
    expect(aff(t.game) - before).toBeLessThanOrEqual(interactRules(t.game.k).chat.success)
    expect(aff(t.game) - before).toBeGreaterThan(0)
  })
})

describe('0i2 ①：誘惑成功、沒進場景', () => {
  it('不進場景（親密度不到門檻）：誘惑成功補規則表的 +3', async () => {
    const { g } = make()
    const input = interactInput(g.k, g.state, 'npc_seduce', M6_HEBO)
    seedFor(g, input, ['success'])
    const before = aff(g)
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    expect(sceneRawOf(g.state)).toBeNull()
    expect(aff(g) - before).toBe(interactRules(g.k).seduce.success)
  })
})
