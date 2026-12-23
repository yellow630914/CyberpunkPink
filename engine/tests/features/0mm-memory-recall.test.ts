// 夥伴的長期記憶（使用者 2026-12-23「記憶五項都照建議一起修」；dev/adr/0138）。不變式 4503～4507。
// L2 第 14 天的存檔：給 AI 的只有「最新的幾筆」，隊友什麼都在場，把對象的記憶擠光；委託收尾的名稱對不上，從來沒記過。
import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { makeActor, makeGame } from '../../src/testkit'
import { npcsFeature, importanceOf, memoriesOf, memoryChanges, mentionedIn, participantsOf, recallForAi } from '../../src/features/npcs'
import { rewardWithoutMemories } from '../../src/shell/ai/freeAction'
import { effectCtx } from '../../src'

const NPCS = [
  { id: 'npc_mm_pal', name: '燈', kind: 'citizen' }, { id: 'npc_mm_fix', name: '白鷺千早', kind: 'citizen' }, { id: 'npc_mm_bar', name: '卡門', kind: 'citizen' },
  { id: 'npc_mm_cap', name: '親衛隊長', kind: 'citizen', occupation: '地下偶像的親衛隊長，名叫鐵板' },
]
const make = () => makeGame({
  features: [npcsFeature], content: [{ id: 'mm', content: { npc: NPCS } } as never], actors: NPCS.map((n) => makeActor({ id: n.id, name: n.name, role: 'npc' })),
  patch: { time: { day: 14, hour: 12, minute: 0 } },
}).game
type G = ReturnType<typeof make>
const draft = (over: Partial<ReportDraft>): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' }, ...over }) as ReportDraft
const setup = (): G => {
  const g = make()
  g.commit(draft({ changes: NPCS.map((n) => ({ op: 'npcs.meet', npc: n.id, time: { day: 1, hour: 8, minute: 0 } })) as never }))
  g.state.party = [g.state.pc!, 'npc_mm_pal']
  return g
}
const fill = (g: G, rows: Array<{ day: number; who: string[]; text: string; weight?: number }>) =>
  g.commit(draft({ changes: rows.map((r, i) => ({ op: 'npcs.memory.add', at: { day: r.day, hour: 8, minute: i % 60 }, who: r.who, text: r.text, weight: r.weight ?? 2 })) as never }))

describe('給 AI 的記憶（recallForAi）', () => {
  it('不變式 4503：隊友當天有再多記憶，對象的記憶照樣拿得到——任何長度的前段都有一半是對象的，第一筆是對象的', () => {
    const g = setup()
    fill(g, [...[3, 7, 8].map((d) => ({ day: d, who: ['npc_mm_bar'], text: `卡門${d}` })), ...Array.from({ length: 20 }, (_, i) => ({ day: 14, who: ['npc_mm_pal'], text: `燈${i}` }))])
    const got = recallForAi(g.k, g.state, { who: ['npc_mm_bar', g.state.pc!, 'npc_mm_pal'] })
    expect(got.slice(0, 6).filter((m) => m.who.includes('npc_mm_bar'))).toHaveLength(3)
    expect(got[0]!.who).toEqual(['npc_mm_bar'])
    expect(got.slice(0, 2).map((m) => m.who[0])).toEqual(['npc_mm_bar', 'npc_mm_pal'])
  })
  it('不變式 4504：沒選對象、只在話裡提到認識的人（全名、後兩個字、身分裡的本名），也拿得到他的記憶；沒提到就沒有', () => {
    const g = setup()
    fill(g, [{ day: 3, who: ['npc_mm_fix'], text: '千早的事' }, { day: 4, who: ['npc_mm_cap'], text: '鐵板的事' }, { day: 5, who: ['npc_mm_bar'], text: '卡門的事' }])
    const texts = (said?: string) => recallForAi(g.k, g.state, { who: [], ...(said ? { said } : {}) }).map((m) => m.text)
    expect(texts('問千早：「你記得什麼？」')).toEqual(['千早的事'])
    expect(texts('問鐵板')).toEqual(['鐵板的事'])
    expect(texts('問卡門')).toEqual(['卡門的事'])
    expect(texts('看看四周')).toEqual([])
    expect(texts()).toEqual([])
    expect(mentionedIn(g.k, g.state, '白鷺千早和卡門').sort()).toEqual(['npc_mm_bar', 'npc_mm_fix'])
  })
  it('不變式 4505：難忘的舊事贏過最近的重要的事；最近的事不會佔滿；同一刻同一群人的第二筆排最後', () => {
    const g = setup()
    fill(g, [{ day: 1, who: ['npc_mm_pal'], text: '第一場公演', weight: 3 }, { day: 2, who: ['npc_mm_pal'], text: '舊的重要' }, ...Array.from({ length: 10 }, (_, i) => ({ day: 13, who: ['npc_mm_pal'], text: `昨天${i}` }))])
    const got = recallForAi(g.k, g.state, { who: ['npc_mm_pal'] }).map((m) => m.text)
    expect(got[0]).toBe('第一場公演')
    expect(got.slice(0, 4)).toContain('舊的重要')
    g.commit(draft({ changes: ['甲', '乙'].map((text) => ({ op: 'npcs.memory.add', at: { day: 13, hour: 20, minute: 0 }, who: ['npc_mm_pal'], text, weight: 2 })) as never }))
    const all = recallForAi(g.k, g.state, { who: ['npc_mm_pal'] }).map((m) => m.text)
    expect(['甲', '乙']).toContain(all[all.length - 1])
  })
})

describe('記什麼、多重要', () => {
  const rec = (g: G, d: ReportDraft) => memoryChanges(g.k, g.state, d).map((c) => ({ who: c.who, weight: c.weight }))
  it('不變式 4506：委託收尾與失敗、直播、節目、輿論戰的收尾都記在隊友身上；入帳記在中間人身上；接案、殺價、教學不掛隊友；戰鬥一場一筆', () => {
    const g = setup()
    for (const action of ['commission.finish', 'commission.failed']) expect(rec(g, draft({ kind: 'gig', action }))).toEqual([{ who: ['npc_mm_pal'], weight: 2 }])
    expect(rec(g, draft({ kind: 'broadcast', action: 'live.end' }))).toEqual([{ who: ['npc_mm_pal'], weight: 1 }])
    expect(rec(g, draft({ kind: 'broadcast', action: 'channel.episode' }))).toEqual([{ who: ['npc_mm_pal'], weight: 1 }])
    expect(rec(g, draft({ kind: 'broadcast', action: 'opinion.end' }))).toEqual([{ who: ['npc_mm_pal'], weight: 2 }])
    expect(rec(g, draft({ kind: 'gig', action: 'fixer.payout', changes: [{ op: 'fixer.settle', job: 'j', npc: 'npc_mm_fix' }, { op: 'meter', kind: 'affinity', key: 'npc_mm_pal', delta: 2 }] as never }))).toEqual([{ who: ['npc_mm_fix'], weight: 2 }])
    expect(rec(g, draft({ kind: 'gig', action: 'fixer.accept', changes: [{ op: 'fixer.take', npc: 'npc_mm_fix' }] as never }))).toEqual([{ who: ['npc_mm_fix'], weight: 1 }])
    expect(participantsOf(g.state, draft({ kind: 'event', action: 'quest.open' }))).toEqual([])
    expect(participantsOf(g.state, draft({ kind: 'deal', action: 'fixer.haggle' }))).toEqual([])
    expect(rec(g, draft({ kind: 'combat', action: 'battle.step', outcome: { result: 'win', summary: '勝利。' } }))).toEqual([])
    expect(rec(g, draft({ kind: 'combat', action: 'battle.end', outcome: { result: 'win', summary: '勝利。' } }))).toEqual([{ who: ['npc_mm_pal'], weight: 1 }])
  })
  it('不變式 4507：一般事件 1、任務點做完 2；走到結局、第一場公演、隊友倒下 3；AI 寫的那一句由程式定重要程度，事件指定的不動；算關係寫了就不收算回報的', () => {
    const g = setup()
    const w = (d: ReportDraft) => importanceOf(g.k, g.state, d, participantsOf(g.state, d))
    const beat = (tag: string, data: Record<string, unknown> = {}, actor?: string) => ({ layer: 'meat', text: 'x', tag, data, ...(actor ? { actor } : {}) }) as never
    expect(w(draft({ kind: 'event', action: 'event.close' }))).toBe(1)
    expect(w(draft({ kind: 'event', action: 'quest.node', timeline: [beat('quest.node', { quest: 'q', node: '1' })] }))).toBe(2)
    expect(w(draft({ kind: 'event', action: 'quest.act', timeline: [beat('quest.node', { quest: 'pth_idol', node: '1' })] }))).toBe(3)
    expect(w(draft({ kind: 'event', action: 'quest.node', timeline: [beat('quest.end')] }))).toBe(3)
    expect(w(draft({ kind: 'combat', action: 'battle.end', timeline: [beat('down', { side: 'ally' }, 'npc_mm_pal')] }))).toBe(3)
    expect(w(draft({ kind: 'combat', action: 'battle.end', timeline: [beat('down', { side: 'ally' }, g.state.pc!)] }))).toBe(2)
    const add = (text: string, auto: boolean) => ({ op: 'npcs.memory.add', who: ['npc_mm_pal'], text, weight: 1, ...(auto ? { auto: true } : {}) })
    g.commit(draft({ kind: 'gig', action: 'commission.finish', changes: [add('AI 寫的', true), add('事件指定的', false)] as never }))
    expect(memoriesOf(g.state).filter((m) => m.who.includes('npc_mm_pal')).map((m) => [m.text, m.weight])).toEqual([['AI 寫的', 2], ['事件指定的', 1]])

    const reward = g.k.effects.resolve([{ kind: 'memory', text: '同一件事', who: ['npc_mm_pal'] }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(rewardWithoutMemories(g.k, g.state, reward, { changes: [add('整件事', true)] as never, lines: [] })).toMatchObject({ effects: [], changes: [], lines: [] })
    expect(rewardWithoutMemories(g.k, g.state, reward, undefined)).toBe(reward)
  })
})
