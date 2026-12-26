// 長局錯誤修正 T4 的功能部分（dev/work/fix-long.md 2、4、5、13、15、41）：記憶、人情、世界書。
import { describe, expect, it } from 'vitest'
import type { AiRequest, Change, ReportDraft } from '../../src'
import type { Memory } from '../../src/features/npcs'
import { makeActor, makeGame } from '../../src/testkit'
import {
  DEFAULT_LIFE_RULES, MEMORY_MERGE_QUEUE, MEMORY_MERGE_TEXTS, MEMORY_MERGE_WAIT, MERGE_FORM, TEMP_FLAG, compactMemories, memoriesOf, memoryChanges, memoryMergesOf, npcsFeature, participantsOf,
} from '../../src/features/npcs'
import { favorsFeature, favorsOf, spend, spendBlock } from '../../src/features/favors'
import { answerLore, loreFeature } from '../../src/features/lore'
import { sectionOf } from '../../src/shell/ai/fakeProvider'

type Rec = Record<string, any>
const NPCS = [{ id: 'npc_pen', name: '潘妮', kind: 'citizen' }, { id: 'npc_nana', name: '奈奈', kind: 'citizen' }, { id: 'npc_lei', name: '雷', kind: 'citizen' }]
const draft = (over: Partial<ReportDraft>): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' }, ...over }) as ReportDraft
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const setup = (fake?: Rec) => {
  const t = makeGame({
    features: [npcsFeature, favorsFeature], content: [{ id: 'mt', content: { npc: NPCS } } as never],
    // 奈奈沒有橋
    actors: NPCS.map((n) => makeActor({ id: n.id, name: n.name, role: 'npc', ext: { bridge: n.id === 'npc_nana' ? null : { ...BRIDGE } } })),
    patch: { time: { day: 3, hour: 11, minute: 42 } }, ...(fake ? { fake: fake as never } : {}),
  })
  t.game.commit(draft({ changes: NPCS.map((n) => ({ op: 'npcs.meet', npc: n.id, time: { day: 1, hour: 8, minute: 0 } })) as never }))
  t.game.state.party = [t.game.state.pc!, 'npc_pen', 'npc_nana']
  return t
}
type G = ReturnType<typeof setup>['game']
const rows = (g: G, kind: string, q: Rec): string[] => g.k.prompts.data.get(kind)!.rows(g.state, { task: 'judge', target: 'judge', who: [], adult: false, scan: '', ...q } as never)
const add = (o: Rec): Change => ({ op: 'npcs.memory.add', who: [], weight: 1, ...o }) as Change

describe('fix-long 2：網內的事不算沒有橋的隊友', () => {
  it('潛入、網內的戰鬥、帶著子網的報告：只有有橋的人；現實的戰鬥照舊是全隊', () => {
    const { game: g } = setup()
    const party = g.state.party.map((id) => ({ id })) as never
    expect(participantsOf(g.state, draft({ kind: 'netrun', action: 'dive.enter' }))).toEqual(['npc_pen'])
    expect(participantsOf(g.state, draft({ kind: 'netrun', action: 'battle.end', party }))).toEqual(['npc_pen'])
    expect(participantsOf(g.state, draft({ kind: 'action', party, location: { subnet: { id: 's', layer: 1 } } as never }))).toEqual(['npc_pen'])
    expect(participantsOf(g.state, draft({ kind: 'combat', action: 'battle.end', party }))).toEqual(['npc_nana', 'npc_pen'])
    // 沒寫 bridge 的當有（舊存檔）
    delete (g.state.actors.npc_nana!.ext as Rec).bridge
    expect(participantsOf(g.state, draft({ kind: 'netrun', action: 'dive.enter' }))).toEqual(['npc_nana', 'npc_pen'])
  })
})

describe('fix-long 4：合併的每一句都進摘要請求；參與的人不同不併在一起', () => {
  const oneDay = (n: number, who: string[], day: number, tag: string): Change[] => Array.from({ length: n }, (_, i) => add({ who, text: `${tag}${i}`, at: { day, hour: 9, minute: i % 60 } }))
  const reply = (req: AiRequest) => {
    const from = (JSON.parse(sectionOf(req, 'input')!) as Rec).fields.summaries.of.id.from as Array<{ id: string }>
    return { json: { summaries: from.map((o) => ({ id: [o.id], text: `摘要 ${o.id}` })) } }
  }
  it('同一天同一群人 56 筆：分成幾筆，每一筆最多 20 句，56 句全在請求裡，每一筆都換成摘要', async () => {
    const { game: g, fake } = setup({ byTask: { [MERGE_FORM]: Array.from({ length: 12 }, () => reply) } })
    g.commit(draft({ changes: [...oneDay(56, ['npc_pen'], 1, '第一天的事'), ...oneDay(145, ['npc_pen'], 2, '第二天的事')] }))
    const waiting = memoryMergesOf(g.state)
    expect(waiting.every((q) => q.texts.length <= MEMORY_MERGE_TEXTS)).toBe(true)
    await g.formsIdle()
    const sent = fake!.requestsFor(MERGE_FORM).map((r) => sectionOf(r, 'merged')!).join('\n').split('\n')
    for (let i = 0; i < 56; i++) expect(sent).toContain(`- 第一天的事${i}`)
    expect(memoryMergesOf(g.state)).toEqual([])
    for (const m of memoriesOf(g.state)) if (m.merged) expect(m.text).toBe(`摘要 ${m.id}`)
  })
  it('比一次請求多的合併：寫回一批之後接著問下一批，全部問完', async () => {
    const { game: g, fake } = setup({ byTask: { [MERGE_FORM]: Array.from({ length: 12 }, () => reply) } })
    g.commit(draft({ changes: Array.from({ length: 20 }, (_, d) => oneDay(12, ['npc_pen'], d + 1, `第${d}日`)).flat() }))
    const before = memoryMergesOf(g.state)
    expect(before.length).toBeGreaterThan(MEMORY_MERGE_QUEUE)
    await g.formsIdle()
    expect(memoryMergesOf(g.state)).toEqual([])
    const sent = fake!.requestsFor(MERGE_FORM).map((r) => sectionOf(r, 'merged')!).join('\n')
    for (const q of before) for (const t of q.texts) expect(sent).toContain(`- ${t}\n`.trimEnd())
  })
  it('參與的人不同的不併；程式的筆數守恆', () => {
    const list: Memory[] = Array.from({ length: 240 }, (_, i) => ({ id: `a${i}`, at: { day: 1, hour: 9, minute: 0 }, where: {}, who: i % 3 === 0 ? ['npc_lei', 'npc_pen'] : ['npc_pen'], text: `事${i}`, weight: 1 }))
    let n = 0
    const out = compactMemories(list, DEFAULT_LIFE_RULES.memory, () => `m${n++}`)
    expect(out.length).toBeLessThanOrEqual(200)
    expect(out.reduce((s, m) => s + (m.merged ?? 1), 0)).toBe(240)
    expect(new Set(out.map((m) => m.who.join()))).toEqual(new Set(['npc_pen', 'npc_lei,npc_pen']))
    expect(out.filter((m) => m.merged && m.who.length === 2).reduce((s, m) => s + m.merged!, 0)).toBeLessThanOrEqual(80)
  })
  it('AI 關著：佇列有上限，記憶壓得下去，字是程式的', () => {
    const { game: g } = setup()
    for (let d = 1; d <= 80; d++) g.commit(draft({ changes: oneDay(12, [d % 2 ? 'npc_pen' : 'npc_lei'], d, `第${d}日`) }))
    const texts = memoryMergesOf(g.state).reduce((s, q) => s + q.texts.length, 0)
    expect(texts).toBeGreaterThan(0)
    expect(texts).toBeLessThanOrEqual(MEMORY_MERGE_WAIT)
    const list = memoriesOf(g.state)
    expect(list.length).toBeLessThanOrEqual(DEFAULT_LIFE_RULES.memory.limit)
    expect(list.reduce((s, m) => s + (m.merged ?? 1), 0)).toBe(960)
    for (const m of list) if (m.merged) expect(m.text).toMatch(/^合併 \d+ 筆：/)
  })
})

describe('fix-long 5、13：話裡提到的人的關係、人情與沒參與', () => {
  it('relations：話裡提到的認識的人也給，不在這裡的寫明不在場；涉及的人照舊', () => {
    const { game: g } = setup()
    const got = rows(g, 'relations', { who: ['npc_pen'], said: '你記得雷嗎？' })
    expect(got).toHaveLength(2)
    expect(got[0]).toMatch(/^潘妮：親密度/)
    expect(got[0]).not.toContain('不在場')
    expect(got[1]).toMatch(/^雷：親密度.*；不在場$/)
    expect(rows(g, 'relations', { who: ['npc_pen'] })).toHaveLength(1)
  })
  it('favors：別人的人情寫明對話的人不知情，他自己的不寫', () => {
    const { game: g } = setup()
    g.commit(draft({ changes: [{ op: 'favor.add', dir: 'owed_by_pc', who: 'npc_lei', size: 'mid', note: '借車', at: { day: 2, hour: 1, minute: 0 } }, { op: 'favor.add', dir: 'owed_to_pc', who: 'npc_pen', size: 'small', at: { day: 2, hour: 1, minute: 0 } }] as never }))
    expect(rows(g, 'favors', { who: ['npc_pen'], said: '雷那件事' })).toEqual(['潘妮欠你一個小人情（第 2 天）', '你欠雷一個中人情（第 2 天：借車；潘妮不知情）'])
    expect(rows(g, 'favors', { said: '雷那件事' })).toEqual(['你欠雷一個中人情（第 2 天：借車）'])
  })
  it('一人一句的記憶（with）、入帳的記憶：在場的隊友不寫成沒參與', () => {
    const { game: g } = setup()
    g.commit(draft({ changes: [add({ who: ['npc_lei'], text: '一起打贏', with: ['npc_lei', 'npc_pen'], at: { day: 2, hour: 9, minute: 0 } }), add({ who: ['npc_lei'], text: '單獨見面', at: { day: 2, hour: 10, minute: 0 } })] }))
    const got = rows(g, 'memories', { who: ['npc_pen'], said: '雷的事' })
    expect(got).toContain('第 2 天（雷；潘妮也在場）：一起打贏')
    expect(got).toContain('第 2 天（雷；潘妮沒參與）：單獨見面')
    const pay = memoryChanges(g.k, g.state, draft({ kind: 'gig', action: 'fixer.payout', changes: [{ op: 'fixer.settle', npc: 'npc_lei' }] as never }))
    expect(pay[0]).toMatchObject({ who: ['npc_lei'], with: g.state.party })
  })
})

describe('fix-long 41：臨時人物離場之後，人情與記憶還有名字', () => {
  it('記下時連名字一起記；離場後不露代號；用掉的那一行也是名字', () => {
    const { game: g } = setup()
    g.commit(draft({ changes: [{ op: 'actor.add', actor: makeActor({ id: 'tmp_r9_a', name: '杜珮瑜', role: 'npc', ext: { [TEMP_FLAG]: true } }) }] as never }))
    g.commit(draft({ changes: [{ op: 'favor.add', dir: 'owed_to_pc', who: 'tmp_r9_a', size: 'small' }, add({ who: ['tmp_r9_a'], text: '借了手機' })] as never }))
    g.commit(draft({ changes: [{ op: 'npcs.sweep' }] as never }))
    expect(g.state.actors.tmp_r9_a).toBeUndefined()
    expect(favorsOf(g.state).owed_to_pc[0]!.name).toBe('杜珮瑜')
    expect(rows(g, 'favors', { who: ['tmp_r9_a'] })).toEqual(['杜珮瑜欠你一個小人情（第 3 天）'])
    expect(rows(g, 'memories', { who: ['tmp_r9_a'] })[0]).toBe('第 3 天（杜珮瑜）：借了手機')
    const used = spend(g.k, g.state, { size: 'small' })
    expect(used.outcome.summary).toContain('杜珮瑜')
    expect(JSON.stringify([used.outcome, used.narration])).not.toContain('tmp_')
    // 內容裡的人照舊現查，不多記
    g.commit(draft({ changes: [{ op: 'favor.add', dir: 'owed_to_pc', who: 'npc_pen', size: 'small' }] as never }))
    expect(favorsOf(g.state).owed_to_pc.find((f) => f.who === 'npc_pen')!.name).toBeUndefined()
  })
})

describe('人情的結果行不露代號', () => {
  it('內容裡的人還不是存檔裡的角色時：記下、用掉、還清、作不了的原因都是名字', () => {
    const { game: g } = setup()
    delete g.state.actors.npc_lei
    const line = (c: Rec): string => g.k.changes.describe(g.state, [c as never])[0]!
    const lines = [line({ op: 'favor.add', dir: 'owed_to_pc', who: 'npc_lei', size: 'small' }), line({ op: 'favor.add', dir: 'owed_by_pc', who: 'npc_lei', size: 'mid' })]
    g.commit(draft({ changes: [{ op: 'favor.add', dir: 'owed_to_pc', who: 'npc_lei', size: 'small' }, { op: 'favor.add', dir: 'owed_by_pc', who: 'npc_lei', size: 'mid' }] as never }))
    lines.push(line({ op: 'favor.spend', who: 'npc_lei', size: 'small' }), line({ op: 'favor.spend', dir: 'owed_by_pc', who: 'npc_lei', size: 'mid' }), spendBlock(g.k, g.state, { who: 'npc_lei', size: 'big' })!)
    expect(lines).toEqual(['人情：記下雷欠你一個小人情', '人情：記下你欠雷一個中人情', '人情：用掉雷欠你的一個小人情', '人情：還清你欠雷的一個中人情', expect.stringMatching(/^雷欠你的人情/)])
  })
})

describe('fix-long 15：世界書的英文關鍵字要整個字', () => {
  const E = (uid: number, key: string[], sec: string[] = []): Rec => ({ id: `l${uid}`, uid, comment: `條目${uid}`, key, keysecondary: sec, content: `TEXT${uid}`, order: 100, constant: false, disable: false, extensions: { cpp: {} } })
  const { game } = makeGame({ features: [loreFeature], content: [{ id: 'b', content: { lore_entry: [E(1, ['Min']), E(2, ['K']), E(3, ['流竄 AI']), E(4, ['咖啡']), E(5, ['店'], ['Jo'])] as never } }] })
  const hit = (scan: string): string[] => answerLore(game.k, { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan, budget: 12000, explain: true }).filter((h) => h.status === 'triggered').map((h) => h.id)
  it('minutes、admin、npc_min 不算 Min；前後是中文、標點、頭尾就算；中文照子字串', () => {
    expect(hit('{"minutes":10,"kind":"admin"} npc_min')).toEqual([])
    expect(hit('去找Min聊聊')).toEqual(['l1'])
    expect(hit('MIN')).toEqual(['l1'])
    expect(hit('minutes 10；Min。')).toEqual(['l1'])
    expect(hit('OK 了')).toEqual([])
    expect(hit('K 說')).toEqual(['l2'])
    expect(hit('流竄 AI的牆')).toEqual(['l3'])
    expect(hit('熱咖啡館')).toEqual(['l4'])
    expect(hit('店裡 job')).toEqual([])
    expect(hit('店裡 Jo 在')).toEqual(['l5'])
  })
})
