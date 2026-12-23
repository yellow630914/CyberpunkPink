// 夥伴長期記憶的第二次修（使用者 2026-12-23「記憶七項都修」；dev/adr/0139）。不變式 4522～4524。
// 重驗 r51：第 3 天問潘妮第 1 天的事，仗、借錢、押金都沒給 AI。這裡照那一局的共同記憶重排一次。
import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { makeActor, makeGame } from '../../src/testkit'
import { daysIn, importanceOf, memoryChanges, npcsFeature, recallForAi } from '../../src/features/npcs'
import { favorsFeature } from '../../src/features/favors'
import judge from '../../data/prompts/tasks/judge.json'
import relate from '../../data/prompts/tasks/relate.json'
import narrate from '../../data/prompts/tasks/narrate.json'

const NPCS = [{ id: 'npc_mt_pen', name: '潘妮', kind: 'citizen' }, { id: 'npc_mt_lei', name: '雷', kind: 'citizen' }]
const draft = (over: Partial<ReportDraft>): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' }, ...over }) as ReportDraft
const HOME = { district: 'd_h', block: 'b_h', facility: 'F1' }
const setup = () => {
  const { game: g } = makeGame({
    features: [npcsFeature, favorsFeature], content: [{ id: 'mt', content: { npc: NPCS } } as never], actors: NPCS.map((n) => makeActor({ id: n.id, name: n.name, role: 'npc' })),
    patch: { time: { day: 3, hour: 11, minute: 42 } },
  })
  g.commit(draft({ changes: NPCS.map((n) => ({ op: 'npcs.meet', npc: n.id, time: { day: 1, hour: 8, minute: 0 } })) as never }))
  g.state.location = { ...HOME } as never
  g.state.party = [g.state.pc!, 'npc_mt_pen']
  const rows: Array<[number, number, number, string, number, boolean]> = [
    [1, 8, 0, '進名冊', 2, true], [1, 9, 4, '並肩作戰', 1, false], [1, 15, 4, '押金做完', 2, false], [1, 15, 36, '借三百塊', 1, false], [1, 20, 34, '晚上聊天', 1, true],
    [3, 10, 12, '問欠款', 1, true], [3, 10, 27, '問雷', 1, true], [3, 10, 57, '聊天失敗', 1, true], [3, 11, 20, '吃麵', 1, true], [3, 11, 40, '買汽水', 1, true],
  ]
  g.commit(draft({ changes: rows.map(([day, hour, minute, text, weight, home]) => ({ op: 'npcs.memory.add', at: { day, hour, minute }, who: ['npc_mt_pen'], text, weight, where: home ? HOME : { district: 'd_h', block: 'b_x' } })) as never }))
  return g
}
const FIRST_DAY = ['借三百塊', '並肩作戰', '押金做完', '晚上聊天', '進名冊'].sort()

describe('不變式 4522：挑哪幾筆', () => {
  const top = (g: ReturnType<typeof setup>, said: string) => recallForAi(g.k, g.state, { who: ['npc_mt_pen'], said }).slice(0, 6).map((m) => m.text)
  it('問「第一天」：前六筆有那一天的每一筆', () => {
    const g = setup()
    expect(top(g, '潘妮，第一天我們一起打過一場仗，我還借了你錢，這些你還記得嗎？').slice(0, 5).sort()).toEqual(FIRST_DAY)
    expect(top(g, '昨天、前天的事呢？').slice(0, 5).sort()).toEqual(FIRST_DAY)
  })
  it('沒指明哪一天：最近的與更早的輪流，在外面做完的重要的事進得來', () => {
    const got = top(setup(), '最近好嗎？')
    expect(got).toContain('押金做完')
    expect(got.filter((t) => FIRST_DAY.includes(t)).length).toBeGreaterThanOrEqual(3)
  })
  it('只認寫明的日子', () => {
    const s = { time: { day: 14, hour: 0, minute: 0 } }
    const days = (t: string) => [...daysIn(s, t)]
    expect(days('第一天')).toEqual([1])
    expect(days('第 12 天')).toEqual([12])
    expect(days('第十天、第十二天、第二十天、第二十三天')).toEqual([10, 12, 20, 23])
    expect(days('昨晚和前天')).toEqual([13, 12])
    expect(days('上次那件事，過了三天')).toEqual([])
    expect(daysIn(s, undefined).size).toBe(0)
  })
  it('判定、算關係、正文的配方給一樣多筆', () => {
    const n = (t: { recipe: Array<{ kind: string; count: number[] }> }) => t.recipe.find((r) => r.kind === 'memories')!.count[0]
    expect([n(judge), n(relate), n(narrate)]).toEqual([6, 6, 6])
  })
})

describe('不變式 4523：重要程度與字', () => {
  it('問話擲出大成功還是 1；親密度跨階段才 2', () => {
    const g = setup()
    const roll = [{ layer: 'meat', text: 'x', roll: { degree: 'critical' } }] as never
    expect(importanceOf(g.k, g.state, draft({ kind: 'action', timeline: roll }), ['npc_mt_pen'])).toBe(1)
    expect(importanceOf(g.k, g.state, draft({ kind: 'action', timeline: roll, changes: [{ op: 'meter', kind: 'affinity', key: 'npc_mt_pen', delta: 90 }] as never }), ['npc_mt_pen'])).toBe(2)
  })
  it('記憶不帶擲骰的數字', () => {
    const g = setup()
    const c = memoryChanges(g.k, g.state, draft({ kind: 'social', action: 'npcs.act.chat', args: { target: 'npc_mt_pen' } as never, outcome: { result: 'fail', summary: '白鷺：聊天，失敗（骰 8，合計 13，對 DC 16）。潘妮敷衍地應著。' } }))
    expect(c[0]!.text).toBe('白鷺：聊天，失敗。潘妮敷衍地應著。')
  })
})

describe('不變式 4524：人情與誰沒參與', () => {
  const rows = (g: ReturnType<typeof setup>, kind: string, q: Record<string, unknown>) => g.k.prompts.data.get(kind)!.rows(g.state, { task: 'judge', target: 'judge', who: [], adult: false, scan: '', ...q } as never)
  it('涉及的人、話裡提到的人的人情都給；別人的不給；三個任務的配方都有', () => {
    const g = setup()
    g.commit(draft({ changes: [{ op: 'favor.add', dir: 'owed_to_pc', who: 'npc_mt_pen', size: 'small', note: '借了三百塊', at: { day: 1, hour: 15, minute: 36 } }, { op: 'favor.add', dir: 'owed_by_pc', who: 'npc_mt_lei', size: 'mid', at: { day: 2, hour: 1, minute: 0 } }] as never }))
    expect(rows(g, 'favors', { who: ['npc_mt_pen'] })).toEqual(['潘妮欠你一個小人情（第 1 天：借了三百塊）'])
    expect(rows(g, 'favors', { said: '我是不是欠雷什麼？' })).toEqual(['你欠雷一個中人情（第 2 天）'])
    expect(rows(g, 'favors', {})).toEqual([])
    for (const t of [judge, relate, narrate]) expect(t.recipe.map((r) => r.kind)).toContain('favors')
  })
  it('問甲關於乙的事：乙的記憶寫明甲沒參與，甲自己的不寫', () => {
    const g = setup()
    g.commit(draft({ changes: [{ op: 'npcs.memory.add', at: { day: 2, hour: 11, minute: 0 }, who: ['npc_mt_lei'], text: '討債做完', weight: 2 }] as never }))
    const got = rows(g, 'memories', { who: [g.state.pc!, 'npc_mt_pen'], said: '你覺得雷怎麼樣？' })
    expect(got).toContain('第 2 天（雷；潘妮沒參與）：討債做完')
    expect(got.filter((r) => r.includes('（潘妮）'))).not.toHaveLength(0)
  })
})
