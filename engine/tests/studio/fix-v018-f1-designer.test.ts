// v0.1.8 F1（dev/work/triage-r55.md A1、A2）：設計師起草的系列真的玩過之後找到的。
//   「任一」走完一條就收起其餘；失敗能不能再試和失敗的句子分開寫；請求講後面哪幾件看成功或失敗；檢查提醒接不下去的與好感不夠的。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, sectionOf } from '../../src'
import type { DesignerNode, DesignerOutline, SeriesPlan } from '../../src'
import { QUEST_DESIGNER_TASK, canRetry, checkNodes } from '../../src/shell/ai/questDesigner'
import { deadAfter } from '../../src/shell/ai/seriesDesigner'
import { openNode, questLog } from '../../src/features/quest'
import { actNode } from '../../src/features/quest/run'
import { readStore } from '../../src/features/quest/model'
import { assembleDesign, emptyDesignerForm, packDraft, unpackDraft } from '../../src/studio/designer'
import type { QuestDesign } from '../../src/studio/designer'
import type { SeriesDesign } from '../../src/studio/designer/series'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { closeEvents, commitChanges, type Rec } from '../helpers/0cs-pack'
import { EVENTS, HEBO, PACK, PLAN, SETTINGS, json, planItem, playSeries, questDesign, sd6, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const BLOCK = 'b_hive_atrium'
const NO_CHECK = { attr: '', skill: '', dc: 0 }, NO_FIGHT = { foes: [], defeat: '' }
const EASY = { attr: 'charm', skill: 'negotiate', dc: 1 }, HARD = { ...EASY, dc: 99 }
type Beat = DesignerOutline['beats'][number]
const beat = (key: string, kind: Beat['kind'], after: string[], need: Beat['need'] = 'all'): Beat =>
  ({ key, title: `標題${key}`, kind, at: { where: 'block', id: BLOCK, facility: '', floor: 0 }, who: [], after, need, gist: '' })
const node = (key: string, o: Partial<DesignerNode> = {}): DesignerNode =>
  ({ key, text: '一句。', check: NO_CHECK, fight: NO_FIGHT, options: [], success: '成了。', fail: '', retry: false, ends: '', fail_ends: '', ...o })
const draftOf = (beats: Beat[], nodes: Record<string, Partial<DesignerNode>> = {}): QuestDesign =>
  ({ ...questDesign({ outline: { beats } }), nodes: beats.map((b) => node(b.key, nodes[b.key])), slots: [], rewards: [] })
/** 只有一條任務的系列：好開局、好接線。 */
const only = (q: QuestDesign): SeriesDesign => ({ ...written(), plan: { ...json(PLAN), items: [planItem('find', 'quest', { title: '找人' })] }, events: {}, quests: { find: q } })
const entryOf = (q: QuestDesign): Rec => sd6.assembleSeries(worldView(), only(q)).entries.find((e) => e.kind === 'quest')!.entry as Rec
const missable = (q: QuestDesign): Rec[] => (entryOf(q).missable ?? []) as Rec[]
/** 開一局、任務已經開始；step 站到那裡把一點做完。 */
function play(q: QuestDesign) {
  const { ids, entries } = sd6.assembleSeries(worldView(), only(q))
  const g = playSeries(entries), id = ids.items.find!
  commitChanges(g, [{ op: 'time', minutes: 1440 }] as never)
  closeEvents(g)
  commitChanges(g, [{ op: 'map.at', to: null }, { op: 'location', to: { district: 'hive', block: BLOCK } }] as never)
  const row = () => questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === id)!
  const step = (n: number): Rec => {
    let out = g.commit(openNode(g.k, g.state, id, String(n)))
    if (readStore(g.state).window) out = g.commit(actNode(g.k, g.state)) // 只有劇情的打開就做完了
    closeEvents(g)
    return out[0]! as Rec
  }
  return { g, id, row, step, open: () => row().open.map((x) => x.node), store: () => readStore(g.state) }
}

describe('不變式 5091：「任一」的任務點，做完一條其餘的收起來', () => {
  const TWO = [beat('a', 'story', []), beat('b', 'story', []), beat('back', 'story', ['a', 'b'], 'any')]
  it('做完其中一條：另一條寫成錯過、不再列出來；線照樣走到結局，備忘錄看得到做了哪些', () => {
    const p = play(draftOf(TWO))
    expect(p.open()).toEqual(['1', '2'])
    p.step(2)
    expect(p.open()).toEqual(['3'])
    expect([p.row().status, p.row().missed.map((x) => x.title), p.row().done.map((x) => x.node)]).toEqual(['active', ['標題a'], ['2']])
    p.step(3)
    expect([p.row().status, p.row().ending?.title, p.row().missed.map((x) => x.title)]).toEqual(['done', '找到了', ['標題a']])
  })
  it('接點還沒到能做的時段：線不會被當成錯過', () => {
    const late = [TWO[0]!, TWO[1]!, { ...TWO[2]!, time: ['late' as const] }]
    const p = play(draftOf(late))
    p.step(1)
    expect([p.row().status, Object.keys(p.store().closed)]).toEqual(['active', []])
  })
  it('好幾步的一條：走完的是整條才收；別處還用得到的、共用的前幾步不收；全部做完的不收', () => {
    const f = (n: number) => expect.stringMatching(new RegExp(`_${n}$`))
    // 頭 → a1 → a2、頭 → b；任一 [a2, b]
    const long = [beat('head', 'story', []), beat('a1', 'story', ['head']), beat('a2', 'story', ['a1']), beat('b', 'story', ['head']), beat('back', 'story', ['a2', 'b'], 'any')]
    expect(missable(draftOf(long))).toEqual([{ node: '2', closed_by: [f(4)] }, { node: '3', closed_by: [f(4)] }, { node: '4', closed_by: [f(3)] }])
    // b 另外還接著一點：a 做完不收 b
    expect(missable(draftOf([...TWO, beat('extra', 'story', ['b'])]))).toEqual([{ node: '1', closed_by: [f(2)] }])
    // a 本身接在 b 後面：b 不收 a
    expect(missable(draftOf([beat('b', 'story', []), beat('a', 'story', ['b']), beat('back', 'story', ['a', 'b'], 'any')]))).toEqual([])
    expect(entryOf(draftOf([TWO[0]!, TWO[1]!, beat('back', 'story', ['a', 'b'])])).missable).toBeUndefined()
  })
  it('整條檢查沒有錯；失敗了可以再試的那一條不會把別條收起來', () => {
    const q = draftOf(TWO.map((b) => (b.key === 'a' ? { ...b, kind: 'check' as const } : b)), { a: { check: HARD, fail: '他搖頭。', retry: true } })
    expect(assembleDesign(worldCtx(), PACK, q).problems.filter((p) => p.problem.level === 'error')).toEqual([])
    const p = play(q)
    p.step(1)
    expect(p.open()).toEqual(['1', '2'])
  })
})

describe('不變式 5092：失敗的句子與失敗之後能不能再試分開寫', () => {
  const beats = [beat('ask', 'check', []), beat('back', 'story', ['ask'])]
  const sideOf = (o: Partial<DesignerNode>): Rec | undefined => entryOf(draftOf(beats, { ask: { check: HARD, ...o } })).nodes[0].fail
  it('可以再試：照念那一句、任務點還開著；算做完：下一點開了，句子可以空著', () => {
    const p = play(draftOf(beats, { ask: { check: HARD, fail: '他搖頭，叫你想清楚再來。', retry: true } }))
    const r = p.step(1)
    expect(JSON.stringify(r)).toContain('叫你想清楚再來')
    expect([p.open(), r.outcome.result]).toEqual([['1'], 'retry'])
    const q = play(draftOf(beats, { ask: { check: HARD, fail: '', retry: false } }))
    q.step(1)
    expect(q.open()).toEqual(['2'])
  })
  it('接線：再試不立旗標；算做完立；走到結局的照結局；最後一點算做完接失敗的結局；沒有檢定的不寫失敗', () => {
    expect(sideOf({ fail: '甲', retry: true })).toEqual({ text: '甲', retry: true })
    expect(sideOf({ retry: false })).toEqual({ set_flags: [expect.any(String)] })
    expect(sideOf({ fail: '甲', retry: false, fail_ends: 'lost' })).toEqual({ text: '甲', complete: 'lost' })
    expect(entryOf(draftOf([beat('ask', 'check', [])], { ask: { check: HARD } })).nodes[0].fail).toEqual({ complete: 'lost' })
    expect(entryOf(draftOf(beats, { ask: { check: HARD } })).nodes[1].fail).toBeUndefined()
  })
  it('舊的稿沒有這一格：照原本的意思讀，組出來的一樣；存著的草稿讀得回來', () => {
    const old = (o: Partial<DesignerNode>) => { const { retry: _r, ...n } = node('ask', { check: HARD, ...o }); return n }
    expect([canRetry(old({})), canRetry(old({ fail: '甲' })), canRetry(old({ fail_ends: 'lost' }))]).toEqual([true, false, false])
    const q = (o: Partial<DesignerNode>): QuestDesign => ({ ...draftOf(beats), nodes: [old(o), node('back')] })
    expect(entryOf(q({})).nodes[0].fail).toBeUndefined()
    expect(entryOf(q({ fail: '甲' })).nodes[0].fail).toEqual({ text: '甲', set_flags: [expect.any(String)] })
    const read = (d: QuestDesign) => unpackDraft(worldView(), json(packDraft(emptyDesignerForm(), d)))?.design?.nodes?.[0]
    expect(read(q({ fail: '甲' }))).toEqual(old({ fail: '甲' }))
    expect(read(draftOf(beats, { ask: { check: HARD, retry: true } }))?.retry).toBe(true)
    expect(read(draftOf(beats, { ask: { retry: '要' as never } }))).toBeUndefined()
  })
  it('AI 交的稿：這一格一定要寫在格式裡、舊稿沒有也收；寫了走到結局又說可以再試是錯', () => {
    const d = draftOf(beats)
    const errors = (o: Partial<DesignerNode>): string => {
      const r = checkNodes({ nodes: [node('ask', { check: EASY, ...o }), node('back')] }, { stage: 'nodes', settings: d.settings, catalog: d.catalog, outline: d.outline!, keys: ['ask', 'back'] })
      return r.ok ? '' : r.errors.join('\n')
    }
    expect([errors({ retry: true }), errors({ retry: undefined }).includes('retry'), errors({ retry: true, fail_ends: 'lost' })]).toEqual(['', true, expect.stringContaining('retry')])
    const r = checkNodes({ nodes: [json({ ...node('ask', { check: EASY }), retry: undefined }), node('back')] }, { stage: 'nodes', settings: d.settings, catalog: d.catalog, outline: d.outline!, keys: ['ask', 'back'] })
    expect(r.ok).toBe(true)
  })
})

describe('不變式 5093：寫事件的請求講後面哪幾件看它的成功或失敗', () => {
  const requestOf = async (plan: SeriesPlan, key: string): Promise<string> => {
    const fake = new FakeProvider({})
    await sd6.runItems(makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game, worldCtx(), PACK, { ...sd6.startSeries(worldView(), SETTINGS), plan }, [key])
    return sectionOf(fake.requests[0]!, 'batch')!
  }
  const plan = (...items: SeriesPlan['items']): SeriesPlan => ({ ...json(PLAN), items })
  it('只有成功之後的：寫明失敗了後面全都走不到；兩邊都有的只寫各是第幾件；都不分的不寫', async () => {
    expect(await requestOf(plan(planItem('a', 'event'), planItem('b', 'event', { after: ['a'], on: 'good' }), planItem('c', 'event', { after: ['b'] })), 'a')).toBe('a：第 1 件「第a件」（成功才開第 2 件；失敗了後面全都走不到）')
    expect(await requestOf(plan(planItem('a', 'event'), planItem('b', 'event', { after: ['a'], on: 'good' }), planItem('c', 'event', { after: ['a'], on: 'bad' })), 'a')).toBe('a：第 1 件「第a件」（成功才開第 2 件；失敗才開第 3 件，要有帶檢定的選項）')
    expect(await requestOf(plan(planItem('a', 'event'), planItem('b', 'event', { after: ['a'] })), 'a')).toBe('a：第 1 件「第a件」')
  })
  it('走不走得到：連著的後面都算；要兩件都做完的，一件走不到就走不到；還有一件走得到就不算斷', () => {
    const items = [planItem('a', 'event'), planItem('b', 'event', { after: ['a'], on: 'good' }), planItem('x', 'event'), planItem('c', 'event', { after: ['b', 'x'] })]
    expect([deadAfter(items, 'a', 'bad'), deadAfter(items, 'a', 'good'), deadAfter(items, 'c', 'bad')]).toEqual([['b', 'c'], [], []])
    expect(deadAfter([...items, planItem('d', 'event', { after: ['a'] })], 'a', 'bad')).toEqual([])
  })
})

describe('不變式 5094：整組檢查提醒接不下去的與好感不夠的，不擋也不回送', () => {
  const notes = (d: SeriesDesign): string[] => sd6.checkSeries(worldCtx(), PACK, d).problems.filter((p) => p.problem.level === 'warning').map((p) => p.shown)
  const cut = (keys: string[], o: Record<string, Rec> = {}): SeriesDesign => {
    const d = written()
    return { ...d, plan: { ...json(PLAN), items: d.plan!.items.filter((x) => keys.includes(x.key)).map((x) => ({ ...x, affinity: 0, ...o[x.key] })) } }
  }
  it('任務失敗之後沒有別的路：提醒，用標題；補上失敗之後的那一件就沒有；失敗不了的不提醒', () => {
    expect(notes(cut(['meet', 'find', 'thanks']))).toEqual(['「寄信的人」失敗之後，後面的「門縫裡的回信」都走不到。'])
    expect(notes(cut(['meet', 'find', 'thanks', 'regret']))).toEqual([])
    const d = cut(['meet', 'thanks'], { thanks: { after: ['meet'], on: 'good' } })
    expect(notes(d)).toEqual(['「樓梯間的信箱」失敗之後，後面的「門縫裡的回信」都走不到。'])
    d.events.meet = { ...json(EVENTS.meet!), options: json(EVENTS.meet!.options).slice(1) } // 沒有檢定就失敗不了
    expect(notes(d)).toEqual([])
  })
  it('好感：算到那一件之前最多拿得到多少（事件取最多的選項、任務加結局的報酬）；夠了、補得到就不提醒', () => {
    expect(notes(cut(['meet', 'find', 'regret', 'thanks'], { find: { affinity: 20 } }))).toEqual(['「寄信的人」要好感 20，照系列走到這裡最多 5。'])
    expect(notes(cut(['meet', 'find', 'regret', 'thanks'], { find: { affinity: 5 } }))).toEqual([])
    // 過了 20 的門檻，之後就是從 20 往上算
    const like = (amount: number) => [{ kind: 'affinity', who: HEBO, amount, item: '', qty: 0 }]
    const d = cut(['meet', 'find', 'regret', 'thanks'], { find: { affinity: 20 }, thanks: { affinity: 30 }, regret: { affinity: 24 } })
    d.quests.find!.rewards = [{ slot: 'end:done', xp: 0, effects: like(8) }, { slot: 'end:lost', xp: 0, effects: like(2) }, { slot: 'beat:ask:1', xp: 0, effects: like(1) }] as never
    expect(notes(d)).toEqual(['「寄信的人」要好感 20，照系列走到這裡最多 5。', '「門縫裡的回信」要好感 30，照系列走到這裡最多 29。', '「空的信箱」要好感 24，照系列走到這裡最多 23。'])
  })
  it('任一的兩條只算多的那一條', () => {
    const like = (amount: number) => [{ kind: 'affinity', who: HEBO, amount, item: '', qty: 0 }]
    const d = cut(['find', 'thanks', 'regret'], { find: { after: [] }, thanks: { affinity: 9 } })
    d.quests.find = { ...draftOf([beat('a', 'check', []), beat('b', 'story', []), beat('back', 'story', ['a', 'b'], 'any')], { a: { check: EASY, retry: false, fail_ends: 'lost' } }) }
    d.quests.find.rewards = [{ slot: 'beat:a', xp: 0, effects: like(4) }, { slot: 'beat:b', xp: 0, effects: like(6) }, { slot: 'beat:back', xp: 0, effects: like(2) }] as never
    expect(notes(d)).toEqual(['「門縫裡的回信」要好感 9，照系列走到這裡最多 8。'])
  })
  it('自動回送只送錯誤：這些提醒不會多送一次', async () => {
    const fake = new FakeProvider({})
    const d = cut(['meet', 'find', 'thanks'], { find: { affinity: 20 } })
    const r = await sd6.runSeriesFix(makeGame({ fake }).game, worldCtx(), PACK, d)
    expect([fake.requests.length, r.outcome]).toEqual([0, 'done'])
  })
})

describe('不變式 5095：任務設計師的請求講人與主角在哪；一段目錄只有一個結尾', () => {
  it('三個階段都有那一句；<catalog> 只開一次、關一次', async () => {
    const fake = new FakeProvider({})
    await sd6.runItems(makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game, worldCtx(), PACK, written())
    const quest = fake.requests.filter((r) => r.task === QUEST_DESIGNER_TASK)
    expect(quest).toHaveLength(0) // 都寫好了：不用再寫
    await sd6.runItems(makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game, worldCtx(), PACK, { ...written(), quests: {}, events: {} })
    expect(fake.requests.filter((r) => r.task === QUEST_DESIGNER_TASK)).toHaveLength(3)
    for (const r of fake.requests) {
      const user = r.messages.map((m) => m.content).join('\n')
      expect([user.match(/<catalog>/g)?.length, user.match(/<\/catalog>/g)?.length]).toEqual([1, 1])
      if (r.task === QUEST_DESIGNER_TASK) expect(JSON.stringify(r.system)).toContain('主角留在原地')
    }
  })
})
