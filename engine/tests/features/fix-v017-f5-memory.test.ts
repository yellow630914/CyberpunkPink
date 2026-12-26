// v0.1.7 F5 B11（dev/work/fix-v017-waves.md）：問到早期的事時選得進那一筆記憶，日常入帳類排後面。不變式 4837～4839
import { describe, expect, it } from 'vitest'
import type { Feature, ReportDraft } from '../../src'
import { makeActor, makeGame } from '../../src/testkit'
import { memoryChanges, npcsFeature, recallForAi } from '../../src/features/npcs'
import { plainMemory } from '../../src/features/npcs/memory'

const NPCS = [{ id: 'npc_f5_a', name: '阿葵', kind: 'citizen' }, { id: 'npc_f5_b', name: '老周', kind: 'citizen' }]
const draft = (over: Partial<ReportDraft>): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' }, ...over }) as ReportDraft
type Row = [day: number, hour: number, text: string, weight: number]
const setup = (rows: Row[]) => {
  const { game: g } = makeGame({ features: [npcsFeature], content: [{ id: 'f5m', content: { npc: NPCS } } as never], actors: NPCS.map((n) => makeActor({ id: n.id, name: n.name, role: 'npc' })), patch: { time: { day: 20, hour: 12, minute: 0 } } })
  g.commit(draft({ changes: NPCS.map((n) => ({ op: 'npcs.meet', npc: n.id, time: { day: 1, hour: 8, minute: 0 } })) as never }))
  g.commit(draft({ changes: rows.map(([day, hour, text, weight]) => ({ op: 'npcs.memory.add', at: { day, hour, minute: 0 }, who: ['npc_f5_a'], text, weight })) as never }))
  return (said: string): string[] => recallForAi(g.k, g.state, { who: ['npc_f5_a'], said }).map((m) => m.text)
}
const PAY: Row[] = Array.from({ length: 24 }, (_, i) => [2 + Math.floor(i / 2) + 6, i % 2 ? 20 : 10, `「第 ${i} 件差事」入帳：你實拿 ${100 + i} 信用點。`, 2])
const OLD: Row = [2, 15, '阿葵在屋頂上把壞掉的收音機修好，送給了你。', 1]

describe('不變式 4837：問到早期的事', () => {
  it('話裡講到那件事（沒說哪一天、說的字只有一部分一樣）：那一筆排第一', () => {
    expect(setup([OLD, ...PAY])('阿葵，那台收音機妳是在哪修好的？')[0]).toBe(OLD[2])
  })
  it('問的是那件事時，日常入帳排在別的記憶後面', () => {
    const got = setup([OLD, ...PAY, [3, 9, '一起搬了一張舊沙發。', 1], [19, 9, '在市場吃了麵。', 1]])('那台收音機妳是在哪修好的？')
    const lastOther = Math.max(...['一起搬了一張舊沙發。', '在市場吃了麵。', OLD[2]].map((t) => got.indexOf(t)))
    expect(lastOther).toBeLessThan(got.findIndex((t) => t.includes('入帳')))
  })
  it('只有名字相同、或只有一組字相同：不算講到，順序和沒說話時一樣', () => {
    const top = setup([OLD, ...PAY])
    expect(top('阿葵，今天天氣不錯。')).toEqual(top(''))
    expect(top('屋頂好冷。')).toEqual(top(''))
  })
  it('一筆都不少：只改順序', () => {
    const top = setup([OLD, ...PAY])
    expect([...top('那台收音機妳是在哪修好的？')].sort()).toEqual([...top('')].sort())
  })
})

// ---- F15：舊的事選不到（L14 第 29 天的存檔：任務的記憶 who 是空的、隊友只在 with） ----

const CASTS: Feature = {
  id: 'f5_casts',
  install: (k) => {
    k.content.defineKind({ kind: 'quest', owner: 'f5_casts', validate: () => [] })
    // 任務點的對象、事件登場的人（真的由 quest、director 回答）
    k.hooks.on('relate.cast', 'f5_casts', (q) => (q.action === 'quest.node' ? ['npc_f5_b', 'ai_f5'] : q.action === 'event.choose' ? ['npc_f5_b'] : undefined))
  },
}
const QUESTS = [
  { id: 'own', title: '阿葵「還沒走的那一段」', line: 'partner', start: { kind: 'npc', npc: 'npc_f5_a' }, nodes: [{ id: 'n', title: '十四個月' }, { id: 'm', title: '行規' }] },
  { id: 'pair', title: '阿葵 × 老周：第三邊', line: 'other', start: { kind: 'auto' }, nodes: [{ id: 'n', title: '牌桌' }] },
]
const world = () => {
  const { game: g } = makeGame({
    features: [npcsFeature, CASTS], content: [{ id: 'f15', content: { npc: [...NPCS, { id: 'npc_f5_c', name: '小雪', kind: 'citizen' }], quest: QUESTS } } as never],
    actors: [...NPCS, { id: 'npc_f5_c', name: '小雪' }].map((n) => makeActor({ id: n.id, name: n.name, role: 'npc' })), patch: { time: { day: 20, hour: 12, minute: 0 } },
  })
  g.commit(draft({ changes: ['npc_f5_a', 'npc_f5_b', 'npc_f5_c'].map((npc) => ({ op: 'npcs.meet', npc, time: { day: 1, hour: 8, minute: 0 } })) as never }))
  g.state.party = [g.state.pc!, 'npc_f5_c']
  return g
}
const node = (quest: string, id: string, summary: string): ReportDraft => draft({ kind: 'event', action: 'quest.node', timeline: [{ layer: 'meat', text: summary, tag: 'quest.node', data: { quest, node: id } }] as never, outcome: { result: 'ok', summary } })

describe('不變式 4838：任務與事件的記憶記對人、看得出是哪一件事', () => {
  it('任務點：對象與個人線的本人在 who，在旁邊的隊友在 with；流竄 AI 的 id 不進 who', () => {
    const g = world()
    expect(memoryChanges(g.k, g.state, node('own', 'n', '十四個月：選了「找老海」。'))[0]).toMatchObject({ who: ['npc_f5_a', 'npc_f5_b'], with: ['npc_f5_c'], text: '十四個月：選了「找老海」。' })
    g.state.party = [g.state.pc!, 'npc_f5_a']
    expect(memoryChanges(g.k, g.state, node('own', 'n', '十四個月：做完了。'))[0]).not.toHaveProperty('with')
  })
  it('線的名字寫著的兩個人都算；事件登場的人算', () => {
    const g = world()
    expect(memoryChanges(g.k, g.state, node('pair', 'n', '牌桌：選了「促成」。'))[0]).toMatchObject({ who: ['npc_f5_a', 'npc_f5_b'] })
    expect(memoryChanges(g.k, g.state, draft({ kind: 'event', action: 'event.close', outcome: { result: 'ok', summary: '他把傘借給你。' } }))[0]).toMatchObject({ who: ['npc_f5_b'], with: ['npc_f5_c'] })
  })
  it('結果的字看不出是哪一件：補上任務點與線的名字；不帶數值', () => {
    const g = world()
    expect(memoryChanges(g.k, g.state, node('own', 'm', '成功。預付四成。'))[0]!.text).toBe('行規（阿葵「還沒走的那一段」）：成功。預付四成。')
    expect(plainMemory('門口：選了「請他喝茶，還掉人情」。人情：還清一個小人情。拿到：現金 168。親密度（老周）：+5。拿到：字據。歷練點 +20；阿葵 +20、老周 +20。')).toBe('門口：選了「請他喝茶，還掉人情」。人情：還清一個小人情。拿到：字據。')
    expect(plainMemory('「破壞・倉庫」入帳：你實拿 141 現金。')).toBe('「破壞・倉庫」入帳：你實拿 141 現金。')
    expect(plainMemory('他說「不是。你去。」')).toBe('他說「不是。你去。」')
    expect(plainMemory('歷練點 +20。')).toBe('歷練點 +20。')
  })
})

describe('不變式 4839：沒記下是誰的、只是在旁邊的，對得上才選得到', () => {
  const g = world()
  const add = (day: number, who: string[], text: string, beside?: string[]) => ({ op: 'npcs.memory.add', at: { day, hour: 9, minute: 0 }, who, text, weight: 1, ...(beside ? { with: beside } : {}) })
  g.commit(draft({ changes: [add(5, [], '十四個月：選了「找老海」。'), add(6, ['npc_f5_a'], '阿葵在車廠換油管，沒理你。', ['npc_f5_c']), add(7, ['npc_f5_c'], '一起吃了麵。'), add(8, [], '門口的事件：做完了。')] as never }))
  const rows = (said: string): string[] => g.k.prompts.data.get('memories')!.rows(g.state, { task: 'narrate', target: 'narrate', who: [g.state.pc!, 'npc_f5_c'], adult: false, scan: said, said } as never)
  it('對得上字：排第一；沒記下是誰的不寫人、不寫誰沒參與', () => {
    expect(rows('小雪，還記得找老海那次嗎？')[0]).toBe('第 5 天：十四個月：選了「找老海」。')
  })
  it('問的是話裡提到的另一個人：在旁邊的寫也在場', () => {
    expect(rows('小雪，跟阿葵那次聊得怎麼樣？')[0]).toBe('第 6 天（阿葵；小雪也在場）：阿葵在車廠換油管，沒理你。')
  })
  it('指明那一天：那一天的都選得到；沒問舊事：兩種都不進來', () => {
    expect(rows('第 8 天我們做了什麼？')[0]).toBe('第 8 天：門口的事件：做完了。')
    expect(rows('小雪，麵好吃嗎？')).toEqual(['第 7 天（小雪）：一起吃了麵。'])
  })
})
