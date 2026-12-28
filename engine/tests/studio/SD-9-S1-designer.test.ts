// SD-9 的 S1（dev/work/triage-sd9.md 甲 1、2、3，乙 3）：真 AI 測試找到的四件：橋接區的街上事件、找人談的開頭、走不到的失敗結局、寫到一半的請求紀錄。
// AI 全部是假的服務商；系列的稿照 ../helpers/series-design。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, effectCtx, QUEST_DESIGNER_TASK, SERIES_DESIGNER_TASK, goodReply, inputOf, sectionOf } from '../../src'
import type { DesignerNode, DesignerOutline, FakeScriptEntry, SeriesPlan, SeriesPlanItem } from '../../src'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { eventView } from '../../src/features/director'
import { introText, talkQuest } from '../../src/features/quest'
import { arrive } from '../../src/features/world/arrive'
import { assembleDesign } from '../../src/studio/designer'
import type { QuestDesign } from '../../src/studio/designer'
import type { SeriesDesign } from '../../src/studio/designer/series'
import { makeGame } from '../../src/testkit'
import { closeEvents, pass, type Rec } from '../helpers/0cs-pack'
import { EVENTS, HEBO, PACK, PLAN, SETTINGS, json, planItem, playSeries, questDesign, sd6, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const newGame = (byTask: Record<string, FakeScriptEntry[]> = {}) => {
  const fake = new FakeProvider({ byTask })
  return { fake, game: makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game }
}
const stages = (fake: FakeProvider): string[] => fake.requests.map((r) => `${r.task === SERIES_DESIGNER_TASK ? 'series' : 'quest'}.${inputOf<Rec>(r).stage}`)

const BRIDGE = 'br_lower_gate', SEA = 'b_avenue_port'
/** 只有一件街上的事件，放在 block。 */
const oneEvent = (block: string, o: Partial<SeriesPlanItem> = {}): SeriesDesign => {
  const plan: SeriesPlan = { ...json(PLAN), items: [planItem('meet', 'event', { title: '橋上的人', block, ...o })] }
  return { ...sd6.startSeries(worldView(), { ...SETTINGS, districts: ['hive', 'inner_sea'] }), plan, events: { meet: json(EVENTS.shop!) }, outcome: 'done' }
}

describe('不變式 4994：系列的街上事件放在橋接區也遇得到；內海的街區不給這一種時機', () => {
  it('真的走進橋接區就開（橋接區發的是 enter_bridge）；一般街區照舊', () => {
    for (const block of [BRIDGE, 'b_hive_atrium']) {
      const { ids, entries } = sd6.assembleSeries(worldView(), oneEvent(block))
      const g = playSeries(entries)
      g.commit(arrive(g.k as never, g.state, block))
      expect(eventView(g.k, g.state)?.event, block).toBe(ids.items.meet)
    }
  })

  it('內海的街區：街上的時機列成大綱的問題；進店的不列，而且真的遇得到', () => {
    const [p, ...more] = sd6.planProblems(oneEvent(SEA))
    expect(more).toEqual([])
    expect(p).toContain('橋上的人')
    expect(p).not.toMatch(/street|moment|b_avenue/)
    expect(sd6.planProblems(oneEvent(BRIDGE))).toEqual([])
    const shop = oneEvent(SEA, { moment: 'facility', facility: 'F3' })
    expect(sd6.planProblems(shop)).toEqual([])
    const { ids, entries } = sd6.assembleSeries(worldView(), shop)
    const g = playSeries(entries)
    g.commit({ kind: 'action', action: 'test.step', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }], triggers: [{ point: 'enter_facility', where: { district: 'inner_sea', block: SEA, facility: 'cash_exchange', marker: 'F3' } }], outcome: { result: 'ok', summary: '走過去。' } } as never)
    expect(eventView(g.k, g.state)?.event).toBe(ids.items.meet)
  })

  it('AI 把街上的時機放在內海：帶那一份大綱與哪一件錯回送一次；改好就沒有問題，還是錯就留給玩家', async () => {
    const start = sd6.startSeries(worldView(), { ...SETTINGS, districts: ['inner_sea'] })
    const bad: SeriesPlan = { ...json(PLAN), items: [planItem('dock', 'event', { block: SEA }), planItem('shop', 'event', { moment: 'facility', block: SEA, facility: 'F3' })] }
    const good: SeriesPlan = { ...bad, items: [{ ...bad.items[0]!, moment: 'facility', facility: 'F1' }, bad.items[1]!] }
    const a = newGame({ [SERIES_DESIGNER_TASK]: [{ json: bad }, { json: good }] })
    const r = await sd6.runSeriesPlan(a.game, start)
    expect(stages(a.fake)).toEqual(['series.plan', 'series.plan'])
    expect(JSON.parse(sectionOf(a.fake.requests[1]!, 'draft')!)).toEqual(bad)
    const told = sectionOf(a.fake.requests[1]!, 'previous_error')!
    expect(told).toContain('dock 的 moment')
    expect(told).not.toContain('shop')
    expect([r.outcome, r.plan, r.records.length, sd6.planProblems(r)]).toEqual(['done', good, 2, []])
    const b = newGame({ [SERIES_DESIGNER_TASK]: [{ json: bad }, { json: bad }, { json: bad }] })
    const s = await sd6.runSeriesPlan(b.game, start)
    expect([b.fake.requests.length, s.outcome, s.plan, sd6.planProblems(s).length]).toEqual([2, 'done', bad, 1])
    // 第二次沒拿到合格的稿：第一份是能用的，留著
    const c = newGame({ [SERIES_DESIGNER_TASK]: [{ json: bad }, { json: {} }, { json: {} }, { json: {} }] })
    const t = await sd6.runSeriesPlan(c.game, start)
    expect([t.outcome, t.plan]).toEqual(['failed', bad])
  })
})

describe('不變式 4995：找人談的任務，開頭那一幕看得到', () => {
  const NOTICE = '何伯把一疊信推到你面前：「替我找出是誰寄的。」'
  it('AI 起草的「和某人談」：報告的摘要接著那一幕，寫正文的 <story> 也是它', () => {
    const d: SeriesDesign = { ...written(), plan: { ...json(PLAN), items: [planItem('find', 'quest', { title: '寄信的人' })] }, events: {} }
    d.quests.find = questDesign({ outline: { start: { kind: 'npc', npc: HEBO, block: '', facility: '', district: '', text: NOTICE } } })
    const { ids, entries } = sd6.assembleSeries(worldView(), d)
    const g = playSeries(entries)
    g.commit({ kind: 'action', action: 'test.meet', location: { ...g.state.location }, party: [], timeline: [], changes: g.k.effects.resolve([{ kind: 'meet', npc: HEBO }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes, outcome: { result: 'ok', summary: '認識了。' } } as never)
    pass(g, 60)
    closeEvents(g)
    const draft = talkQuest(g.k, g.state, ids.items.find!, { remote: true })
    expect(draft.outcome.summary).toBe(`「寄信的人」開始了。${NOTICE}`)
    expect(draft.narration!.story![0]).toContain(NOTICE)
    expect(draft.narration!.story!.join('')).not.toContain('找出每個月寄信的人') // 有開頭那一幕就不用線的簡介
  })
  it('先看 text、再看 notice、再看簡介', () => {
    const q = (start: Rec) => introText({ id: 'oth_x', title: '名字', summary: '簡介', start: { kind: 'npc', npc: HEBO, ...start }, nodes: [], endings: [] } as never)
    expect([q({ text: '甲', notice: '乙' }), q({ notice: '乙' }), q({})]).toEqual(['甲', '乙', '簡介'])
  })
})

// ---- 走不到的失敗結局 ----

const NO_CHECK = { attr: '', skill: '', dc: 0 }, NO_FIGHT = { foes: [], defeat: '' }
const CHECK = { attr: 'charm', skill: 'negotiate', dc: 13 }
const TITLES: Record<string, string> = { ask: '問他', pick: '兩條路', bribe: '塞點好處', back: '回去說' }
const beat = (key: string, kind: DesignerOutline['beats'][number]['kind'], after: string[]): DesignerOutline['beats'][number] =>
  ({ key, title: TITLES[key]!, kind, at: { where: 'block', id: 'b_hive_atrium', facility: '', floor: 0 }, who: [], after, gist: '' })
const node = (key: string, o: Partial<DesignerNode> = {}): DesignerNode =>
  ({ key, text: '一句。', check: NO_CHECK, fight: NO_FIGHT, options: [], success: '成了。', fail: '', ends: '', fail_ends: '', ...o })
const option = (label: string, o: Rec = {}) => ({ label, text: '', check: NO_CHECK, fight: NO_FIGHT, success: '好。', fail: '', ends: '', fail_ends: '', ...o })
/** ask（檢定）→ pick（選項）→ bribe（檢定）→ back（劇情）：失敗都往下走，和測試第 ④ 組一樣。 */
const draftOf = (nodes: Partial<Record<string, Partial<DesignerNode>>> = {}, beats = [beat('ask', 'check', []), beat('pick', 'choice', ['ask']), beat('bribe', 'check', ['pick']), beat('back', 'story', ['bribe'])]): QuestDesign => {
  const base: Record<string, DesignerNode> = {
    ask: node('ask', { check: CHECK, fail: '他搖頭。' }), pick: node('pick', { success: '', options: [option('走過去'), option('繞路', { check: CHECK, fail: '撞見人。' })] as never }),
    bribe: node('bribe', { check: CHECK, fail: '換個說法再試。' }), back: node('back'),
  }
  const d = questDesign({ outline: { beats } })
  return { ...d, nodes: beats.map((b) => ({ ...(b.kind === 'story' ? node(b.key) : base[b.key]!), ...nodes[b.key] })), slots: [], rewards: [] }
}
const seriesWith = (q: QuestDesign, keys: string[] = ['find', 'regret']): SeriesDesign => {
  const d = written()
  return { ...d, plan: { ...json(PLAN), items: d.plan!.items.filter((x) => keys.includes(x.key)).map((x) => ({ ...x, after: x.after.filter((k) => keys.includes(k)) })) }, quests: { find: q } }
}
const about = (d: SeriesDesign) => sd6.checkSeries(worldCtx(), PACK, d).problems.filter((p) => p.shown.includes('沒找到'))

describe('不變式 4996：失敗的結局要有任務點走得到；有事件接在失敗之後時算錯，回送給 AI 改', () => {
  it('每一點失敗都往下走：錯誤寫明改哪一個任務點、哪一格、寫什麼；給玩家看的寫標題', () => {
    const [p, ...more] = about(seriesWith(draftOf()))
    expect(more).toEqual([])
    expect(p).toMatchObject({ key: 'find', problem: { level: 'error', kind: 'quest', path: 'nodes[2].fail_ends' } })
    for (const w of ['任務點「bribe」', 'fail_ends', 'lost']) expect(p!.line).toContain(w)
    expect(p!.shown).toContain('塞點好處')
    expect(p!.shown).not.toMatch(/bribe|fail_ends|lost|nodes/)
  })
  it('沒有事件接在失敗之後：只提醒；單條的任務設計師也是提醒', () => {
    expect(about(seriesWith(draftOf(), ['find', 'thanks'])).map((p) => p.problem.level)).toEqual(['warning'])
    expect(about(seriesWith(draftOf(), ['find'])).map((p) => p.problem.level)).toEqual(['warning'])
    const one = assembleDesign(worldCtx(), PACK, draftOf()).problems.filter((p) => p.shown.includes('沒找到'))
    expect(one.map((p) => [p.problem.level, p.stage])).toEqual([['warning', 'nodes']])
  })
  it('看接好線的結果，不誤擋：有一點寫了 fail_ends、選項直接走到、最後一點的檢定由程式接', () => {
    expect(about(seriesWith(draftOf({ ask: { fail_ends: 'lost' } })))).toEqual([])
    expect(about(seriesWith(draftOf({ pick: { options: [option('走過去', { ends: 'lost' }), option('繞路')] as never } })))).toEqual([])
    const last = [beat('ask', 'story', []), beat('bribe', 'check', ['ask'])]
    expect(about(seriesWith(draftOf({}, last)))).toEqual([]) // AI 的 fail_ends 是空的，程式接到失敗的結局
    // 同一條、但失敗可以再試：走不到
    expect(about(seriesWith(draftOf({ bribe: { fail: '' } }, last))).map((p) => p.problem.path)).toEqual(['nodes[1].fail_ends'])
  })
  it('要檢定的只有選項：指到那個選項；選項都沒有檢定：改 ends；全是劇情：改大綱', () => {
    const pick = [beat('pick', 'choice', []), beat('back', 'story', ['pick'])]
    const [a] = about(seriesWith(draftOf({}, pick)))
    expect(a!.problem.path).toBe('nodes[0].options[1].fail_ends')
    expect(a!.line).toContain('任務點「pick」 第 2 個選項')
    const [b] = about(seriesWith(draftOf({ pick: { options: [option('走過去'), option('繞路')] as never } }, pick)))
    expect(b!.problem.path).toBe('nodes[0].options[1].ends')
    const [c] = about(seriesWith(draftOf({}, [beat('ask', 'story', []), beat('back', 'story', ['ask'])])))
    expect(c!.problem).toMatchObject({ level: 'error', path: 'endings[1]' })
  })
  it('系列的回送：只重寫任務點，帶那一句錯與上一份稿；改好就沒有錯', async () => {
    const d = seriesWith(draftOf())
    const fixed = json(d.quests.find!.nodes!).map((n) => (n.key === 'bribe' ? { ...n, fail_ends: 'lost' } : n))
    const { fake, game } = newGame({ [QUEST_DESIGNER_TASK]: [{ json: { nodes: fixed } }, goodReply, goodReply] })
    const r = await sd6.runSeriesFix(game, worldCtx(), PACK, d)
    expect(stages(fake)[0]).toBe('quest.nodes')
    expect(sectionOf(fake.requests[0]!, 'previous_error')).toContain('任務點「bribe」')
    expect(sectionOf(fake.requests[0]!, 'draft')).toContain('換個說法再試')
    expect(r.problems.filter((p) => p.problem.level === 'error')).toEqual([])
    expect(r.feedback).toEqual({ find: 1 })
  })
  it('系列裡寫任務的當下就回送，不用等整組檢查；沒有事件接在失敗之後的不多送', async () => {
    const q = draftOf(), nodes = q.nodes!
    for (const [keys, want] of [[['find', 'regret'], ['quest.outline', 'quest.nodes', 'quest.rewards', 'quest.nodes']], [['find', 'thanks'], ['quest.outline', 'quest.nodes', 'quest.rewards']]] as const) {
      const d = { ...seriesWith(q, [...keys]), quests: {} }
      const { fake, game } = newGame({ [QUEST_DESIGNER_TASK]: [{ json: q.outline }, { json: { nodes } }, goodReply, { json: { nodes: nodes.map((n) => (n.key === 'bribe' ? { ...n, fail_ends: 'lost' } : n)) } }, goodReply] })
      const r = await sd6.runItems(game, worldCtx(), PACK, d, ['find'])
      expect(stages(fake).slice(0, 4), keys.join()).toEqual(want)
      expect(r.outcome).toBe('done')
    }
  })
})

describe('不變式 4997：寫到一半交出來的稿帶著到目前為止的請求紀錄，中途關窗也不少記', () => {
  it('每交一份都是接在前一份後面；任務每寫完一個階段就多一筆', async () => {
    const { game } = newGame()
    const seen: Rec[][] = []
    const d: SeriesDesign = { ...sd6.startSeries(worldView(), SETTINGS), plan: json(PLAN), outcome: 'done' }
    const out = await sd6.runItems(game, worldCtx(), PACK, d, undefined, { onDraft: (x) => { seen.push(x.records as never); expect(x.quests.find?.records ?? []).toEqual([]) } })
    expect(seen.map((r) => r.length).slice(0, 3)).toEqual([1, 2, 3])
    expect(out.records).toHaveLength(5)
    for (const r of seen) expect(out.records.slice(0, r.length)).toEqual(r)
  })
  it('重寫與回送：原本的稿還沒換掉，紀錄先交；寫不成也沒有少或重複', async () => {
    const { game } = newGame({ [QUEST_DESIGNER_TASK]: [goodReply, goodReply, { json: {} }, { json: {} }, { json: {} }] })
    const d = written(), seen: SeriesDesign[] = []
    const out = await sd6.runItems(game, worldCtx(), PACK, d, ['find'], { onDraft: (x) => seen.push(x) })
    expect(seen.map((x) => [x.records.length, x.quests.find!.outline!.title])).toEqual([[1, '寄信的人'], [2, '寄信的人']])
    expect(out.outcome).toBe('failed')
    expect(out.records.slice(0, 2)).toEqual(seen[1]!.records)
    const s = seriesWith(draftOf()), again: SeriesDesign[] = []
    const fix = newGame({ [QUEST_DESIGNER_TASK]: [{ json: { nodes: s.quests.find!.nodes!.map((n) => (n.key === 'bribe' ? { ...n, fail_ends: 'lost' } : n)) } }, goodReply, goodReply] })
    const r = await sd6.runSeriesFix(fix.game, worldCtx(), PACK, s, { onDraft: (x) => again.push(x) })
    expect(again[0]!.records).toHaveLength(1)
    expect(r.records).toHaveLength(fix.fake.requests.length)
  })
})
