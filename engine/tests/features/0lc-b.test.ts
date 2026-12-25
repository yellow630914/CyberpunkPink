// 0lc-B（dev/work/0lc-b.md；r42 重驗的引擎錯誤）：
//   第 1 項  大請託只在對方還不認識你時算錯人
//   第 2 項  對不認識的人問做法不呼叫 AI
//   第 3 項  寫死「他」的引擎／UI 句子
import { describe, expect, it } from 'vitest'
import { FakeProvider, sectionOf } from '../../src'
import { requestReport } from '../../src/shell/ai/fakeProvider'
import { DEAL_FAIL, DEAL_SUCCESS, dealInput, knows, npcOf } from '../../src/features/npcs'
import { NO_ACTION_WHY } from '../../src/features/npcs/nearby'
import { hintText } from '../../src/features/npcs/templates'
import { DISPATCH_HINT } from '../../src/features/fixer/model'
import { M6_BLOCKS, M6_HEBO, m6World, makeActor, makeBodyGame } from '../../src/testkit'

type Rec = Record<string, any>

const MATE = 'npc_kx_mate'

describe('0lc-B 第 1 項：對還不認識的人做大請託，對象是請託的對象', () => {
  const rig = () => {
    const fake = new FakeProvider()
    const t = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' }, actors: [makeActor({ id: MATE, name: '隊友小麥', role: 'npc' })] } as never)
    t.game.commit({ kind: 'system', action: 'test.party', location: {}, party: [], timeline: [], changes: [{ op: 'party', id: MATE }], outcome: { result: 'ok', summary: '小麥歸隊。' } } as never)
    return { game: t.game, fake }
  }

  it('4292 還不認識的人：算關係的 cast 有他、report.target 是他，不是隊友', async () => {
    const { game, fake } = rig()
    expect(knows(game.state, M6_HEBO), '前提：還不認識').toBe(false)
    const out = await game.act({ ...dealInput(game.k, game.state, M6_HEBO, undefined), text: '請你幫我一個忙' } as never)
    expect(out.status, JSON.stringify((out as Rec).reason)).toBe('applied')
    await game.textIdle()
    const req = fake.requestsFor('relate').at(-1)
    expect(req, '算關係要問 AI').toBeDefined()
    const cast = sectionOf(req!, 'cast')!.split('\n').map((l) => l.split('：')[0])
    const report = requestReport<Rec>(req!)
    expect(cast).toEqual(expect.arrayContaining([M6_HEBO, MATE]))
    expect(report.target).toMatchObject({ id: M6_HEBO })
  })

  it('4292 還不認識的人：寫正文的請求 report.target 是他', async () => {
    const { game, fake } = rig()
    await game.act({ ...dealInput(game.k, game.state, M6_HEBO, undefined), text: '請你幫我一個忙' } as never)
    await game.textIdle()
    const req = fake.requestsFor('narrate').at(-1)
    expect(req, '寫正文要問 AI').toBeDefined()
    const report = requestReport<Rec>(req!)
    expect(report.target).toMatchObject({ id: M6_HEBO })
  })
})

describe('0lc-B 第 2 項：對還不認識的人問做法也呼叫 AI', () => {
  it('4293 還不認識的人：readForm npc_act 發 AI 請求、source 是 ai；cast 寫他的名字與親密度', async () => {
    const fake = new FakeProvider()
    const { game } = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' } } as never)
    expect(knows(game.state, M6_HEBO)).toBe(false)
    const out = await game.readForm('npc_act', { npc: M6_HEBO, goal: '借一輛車' })
    const reqs = fake.requestsFor('npc_act')
    expect(reqs).toHaveLength(1)
    expect(out.source, JSON.stringify(out.problems)).toBe('ai')
    expect(sectionOf(reqs[0]!, 'goal')).toContain('借一輛車')
    expect(sectionOf(reqs[0]!, 'cast')).toContain(npcOf(game.k, game.state, M6_HEBO)!.name)
  })

  it('4293 查不到的人仍不問（沒有請求、fallback 是 null）', async () => {
    const fake = new FakeProvider()
    const { game } = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' } } as never)
    const out = await game.readForm('npc_act', { npc: 'npc_nobody' })
    expect(fake.requestsFor('npc_act')).toHaveLength(0)
    expect(out).toMatchObject({ value: null, source: 'fallback' })
  })
})

describe('0lc-B 第 3 項：引擎的固定句子不寫死「他」', () => {
  it('4294 大請託的結果、派工與踩點的指路、沒有事可做的原因：不出現「他」', () => {
    for (const o of [...DEAL_SUCCESS, ...DEAL_FAIL]) expect(o.name, o.id).not.toContain('他')
    expect(DEAL_SUCCESS.find((o) => o.id === 'agree_owe')!.name).toBe('答應，但要你記對方一筆人情')
    expect(DISPATCH_HINT).not.toContain('他')
    expect(NO_ACTION_WHY).not.toContain('他')
  })

  it('4294 被夾住的一句口氣：兩種都照這個人的性別', () => {
    const gate = { need: 'relation_event' } as never
    expect(hintText(gate, { name: 'A', gender: 'female' }).startsWith('她')).toBe(true)
    expect(hintText(gate, { name: 'B', gender: 'male' }).startsWith('他')).toBe(true)
  })
})
