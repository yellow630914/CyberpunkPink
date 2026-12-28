// SD-6 的白箱（dev/work/quest-designer-v2.md 第 9.2 節「測試沒有涵蓋、自己補的」）：回送中途取消、同一批兩件都錯、草稿裡大綱沒有的代號，
// 和放過世界包之後再改大綱時 id 怎麼沿用、連帶的錯不算在別件頭上、程式寫的欄位出錯不送 AI。驗收在 SD-6-series-run 與 SD-6-series-wiring。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, SERIES_DESIGNER_TASK, goodReply, inputOf, sectionOf } from '../../src'
import type { AiRequest, FakeScriptEntry } from '../../src'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { eventView } from '../../src/features/director'
import * as series from '../../src/studio/designer/series'
import type { SeriesDesign, SeriesPlanEdit, SeriesRunOpts } from '../../src/studio/designer/series'
import { makeGame } from '../../src/testkit'
import type { Rec } from '../helpers/0cs-pack'
import { HEBO, PACK, PLAN, eventDraft, json, planItem, playSeries, questDesign, visit, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const QUEST = 'quest_designer', SERIES = SERIES_DESIGNER_TASK
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') { for (const x of Object.values(v as Rec)) deepFreeze(x); Object.freeze(v) }
  return v
}
const frozen = (d: SeriesDesign): SeriesDesign => deepFreeze(json(d))
const newGame = (byTask: Record<string, FakeScriptEntry[]> = {}) => {
  const fake = new FakeProvider({ byTask })
  return { fake, game: makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game }
}
const BAD: FakeScriptEntry[] = [{ json: {} }, { json: {} }, { json: {} }]
const good = (req: AiRequest) => goodReply(req)
const batches = (fake: FakeProvider): string[][] => fake.requestsFor(SERIES).map((r) => sectionOf(r, 'batch')!.split('\n').map((l) => l.split('：')[0]!))
const edit = (d: SeriesDesign, e: SeriesPlanEdit): SeriesDesign => series.editPlan(frozen(d), e)
const check = (d: SeriesDesign) => series.checkSeries(worldCtx(), PACK, frozen(d)).problems.filter((p) => p.problem.level === 'error')
const fix = (game: ReturnType<typeof newGame>['game'], d: SeriesDesign, o?: SeriesRunOpts) => series.runSeriesFix(game, worldCtx(), PACK, frozen(d), o)
/** 階段的檢查收（在目錄裡）、試載入不收的物品。 */
const FAKE = { kind: 'item' as const, who: '', amount: 0, item: 'it_fake_letter', qty: 1 }
const broken = (...keys: string[]): SeriesDesign => {
  const d = written()
  d.catalog.items.push({ id: FAKE.item, name: '假的信', note: '' })
  for (const k of keys) d.events[k]!.options[1]!.success = [FAKE]
  return d
}

describe('不變式 4913：回送一件一件送；停在哪裡，之前改好的都留著', () => {
  it('兩件都錯：各送一次、各帶自己的錯；其中一件交不出合格的稿，另一件照樣送；再按一次不重送', async () => {
    const both = newGame()
    const r = await fix(both.game, broken('regret', 'shop'))
    expect(batches(both.fake)).toEqual([['regret'], ['shop']])
    for (const req of both.fake.requestsFor(SERIES)) expect(sectionOf(req, 'previous_error')).toContain(sectionOf(req, 'batch')!.split('：')[0])
    expect([r.outcome, r.feedback, r.problems.filter((p) => p.problem.level === 'error')]).toEqual(['done', { regret: 1, shop: 1 }, []])

    const one = newGame({ [SERIES]: [...BAD, good] })
    const s = await fix(one.game, broken('regret', 'shop'))
    expect(s.outcome).toBe('failed')
    expect(series.itemStatus(s, 'regret')).toBe('failed')
    expect(series.pendingItems(s)).toEqual([]) // 原本的稿還在，不算還沒寫
    expect(s.events.regret).toEqual(broken('regret').events.regret)
    expect([...new Set(s.problems.filter((p) => p.problem.level === 'error').map((p) => p.key))]).toEqual(['regret'])
    const sent = one.fake.requests.length
    await fix(one.game, s)
    expect(one.fake.requests).toHaveLength(sent)
  })

  it('中途取消：改好的那一件留著、還沒送的不算送過，下一次從那裡接', async () => {
    const stop = new AbortController()
    const { fake, game } = newGame()
    const d = await fix(game, broken('regret', 'shop'), { signal: stop.signal, onDraft: () => stop.abort() })
    expect(batches(fake)).toEqual([['regret']])
    expect([d.outcome, d.feedback, d.errors]).toEqual(['cancelled', { regret: 1 }, {}])
    expect([...new Set(d.problems.filter((p) => p.problem.level === 'error').map((p) => p.key))]).toEqual(['shop'])
    const again = newGame()
    const r = await fix(again.game, d)
    expect(batches(again.fake)).toEqual([['shop']])
    expect([r.outcome, r.error]).toEqual(['done', undefined])
  })

  it('回送只改列出來的錯：那一件原本的建議重寫還在；玩家改過稿就可以再送一次', async () => {
    const d = { ...broken('regret'), stale: { regret: ['before' as const] } }
    const r = await fix(newGame().game, d)
    expect(r.stale).toEqual({ regret: ['before'] })
    const mine = series.editItem(frozen(r), 'regret', d.events.regret!)
    expect([mine.feedback, mine.stale]).toEqual([{}, {}])
    const { fake, game } = newGame()
    await fix(game, mine)
    expect(batches(fake)).toEqual([['regret']])
  })
})

describe('不變式 4914：整組檢查只把錯算在源頭；程式寫的欄位出錯不送 AI', () => {
  it('線索載不進去：揭開它的任務、系列、更後面的都不算錯；給玩家看的一句沒有代號與欄位名', () => {
    const d = written()
    d.events.old!.hint = '字'.repeat(61)
    const errs = check(d)
    expect(errs.map((p) => p.key)).toEqual(['old'])
    expect(errs[0]!.line).toBe('事件 old 的 hint：最多 60 字')
    expect(errs[0]!.shown).toBe('「舊郵局」線索的一句話：最多 60 字')
  })

  it('事件的結果有錯：給玩家寫第幾個選項的哪一種結果，給 AI 寫它交的稿的欄位', () => {
    const [p] = check(broken('regret'))
    expect(p!.shown).toMatch(/^「空的信箱」選項 2 結果第 1 項：/)
    expect(p!.line).toMatch(/^事件 regret 的 options\[1\]\.success\[0\]：/)
  })

  it('標題是空的（玩家在大綱改的）：錯在那一件，但重寫事件修不好，不送', async () => {
    const d = edit(written(), { op: 'item', key: 'regret', patch: { title: '' } })
    expect([...new Set(check(d).map((p) => p.key))]).toEqual(['regret'])
    const { fake, game } = newGame()
    await fix(game, d)
    expect(fake.requests).toEqual([])
  })

  it('任務錯在大綱：留給玩家，不送', async () => {
    const d = written()
    d.quests.find!.outline!.beats[0]!.at.id = 'b_nowhere'
    expect([...new Set(check(d).map((p) => p.key))]).toEqual(['find'])
    const { fake, game } = newGame()
    expect((await fix(game, d)).quests).toEqual(json(d.quests))
    expect(fake.requests).toEqual([])
  })
})

describe('不變式 4915：放過世界包之後改大綱，不會蓋掉別人的、也不會多出一份', () => {
  const placed = (d: SeriesDesign): SeriesDesign => ({ ...d, ids: series.assembleSeries(worldView(), d).ids })
  const idsOf = (d: SeriesDesign) => series.assembleSeries(worldView(), frozen(d)).ids

  it('任務指過已經有的任務線、放過、又改回要寫的一件：拿新的 id，不會寫進那條任務線', () => {
    const linked = placed(edit(written(), { op: 'link', key: 'find', quest: 'org_hive' }))
    expect(linked.ids!.items.find).toBe('org_hive')
    const back = edit(linked, { op: 'link', key: 'find', quest: null })
    expect(idsOf(back).items.find).toBe('oth_hebo_letter_find')
    expect(idsOf(edit(linked, { op: 'remove', key: 'find' })).items).not.toHaveProperty('find')
  })

  it('刪掉的那一件不在 ids 裡，別件照舊；同一個代號加回來是同一筆，換成事件就換 id；稿暫時不能用的還記著', () => {
    const d = placed(written())
    const gone = edit(d, { op: 'remove', key: 'shop' })
    const { shop, ...rest } = d.ids!.items
    expect(idsOf(gone).items).toEqual(rest)
    const back = edit(gone, { op: 'add', item: planItem('shop', 'event') })
    expect(idsOf(series.restoreDraft(frozen(back), 0, 'shop')).items.shop).toBe(shop)
    const swapped = edit(edit(d, { op: 'remove', key: 'find' }), { op: 'add', item: planItem('find', 'event') })
    expect(idsOf(series.editItem(frozen(swapped), 'find', eventDraft('find'))).items.find).toBe('ev_hebo_letter_find')
    const half = json(d)
    half.quests.find!.status.rewards = 'stale'
    expect(idsOf(half)).toEqual(d.ids)
    expect(series.assembleSeries(worldView(), half).entries.some((e) => e.kind === 'quest')).toBe(false)
  })

  it('代號剛好像別件的編號、或是程式語言自己的字：照樣一件一筆', () => {
    const taken = { ...worldView(), kinds: { ...worldView().kinds, event: [...worldView().kinds.event!, { kind: 'event', id: 'ev_hebo_letter_a', layers: [] }] } }
    const items = ['a', 'a_2', 'constructor', '__proto__'].map((k) => planItem(k, 'event'))
    const d: SeriesDesign = { ...written(), quests: {}, plan: { ...json(PLAN), items }, events: { a: eventDraft('a'), a_2: eventDraft('a_2') } }
    const { entries } = series.assembleSeries(taken, d)
    const got = entries.filter((e) => e.kind === 'event').map((e) => [e.key, e.entry.id])
    expect(got).toEqual([['a', 'ev_hebo_letter_a_2'], ['a_2', 'ev_hebo_letter_a_2_2']])
    expect(series.pendingItems(d)).toEqual(['constructor', '__proto__'])
  })
})

describe('不變式 4916：接著寫、放回舊稿、草稿讀回來的細節', () => {
  it('接著寫的任務：大綱是上一次寫的，建議重寫還在；進度帶第一版的階段', async () => {
    const half = questDesign()
    Object.assign(half, { rewards: null, status: { outline: 'done', nodes: 'done', rewards: 'todo' } })
    const d: SeriesDesign = { ...written(), events: {}, quests: { find: half }, stale: { find: ['item'] } }
    const steps: unknown[] = []
    const { fake, game } = newGame()
    const r = await series.runItems(game, worldCtx(), PACK, frozen(d), ['find'], { onProgress: (p) => steps.push(p) })
    expect(fake.requestsFor(QUEST).map((x) => inputOf<Rec>(x).stage)).toEqual(['rewards'])
    expect(steps).toEqual([{ step: 'quest', keys: ['find'], done: 0, total: 1, feedback: false, quest: { stage: 'rewards', batch: 1, batches: 1 } }])
    expect([series.itemStatus(r, 'find'), r.stale]).toEqual(['done', { find: ['item'] }])
  })

  it('重寫沒成功：原本的稿照樣算寫好了，「剩下的」不會再去重寫它', async () => {
    const { game } = newGame({ [SERIES]: [...BAD] })
    const r = await series.runItems(game, worldCtx(), PACK, frozen(written()), ['meet'])
    expect([r.outcome, series.itemStatus(r, 'meet'), series.pendingItems(r)]).toEqual(['failed', 'failed', []])
    expect(series.assembleSeries(worldView(), r).entries.map((e) => e.key)).toContain('meet')
  })

  it('放回一份照別的標題寫的稿：標建議重寫；放回原本那一件不標；指到已經有的任務線的不收', () => {
    const removed = edit(edit(written(), { op: 'add', item: planItem('extra', 'event') }), { op: 'remove', key: 'meet' })
    expect(series.restoreDraft(frozen(removed), 0, 'extra').stale).toEqual({ extra: ['item'] })
    const same = edit(removed, { op: 'add', item: json(PLAN.items[0]!) })
    expect(series.restoreDraft(frozen(same), 0, 'meet').stale).toEqual({})
    const noQuest = edit(written(), { op: 'remove', key: 'find' })
    const linked = edit(edit(noQuest, { op: 'add', item: planItem('find', 'quest') }), { op: 'link', key: 'find', quest: 'org_hive' })
    expect(series.restoreDraft(frozen(linked), 0, 'find')).toEqual(json(linked))
  })

  it('草稿裡大綱沒有的代號：照樣收，不丟掉，也不會組進去', () => {
    const d = written()
    d.events.ghost = eventDraft('ghost')
    const back = series.unpackSeries(worldView(), json(series.packSeries(frozen(d))))!
    expect(back.events.ghost).toEqual(d.events.ghost)
    expect(series.assembleSeries(worldView(), back)).toEqual(series.assembleSeries(worldView(), written()))
  })

  it('大綱的問題給玩家看：寫標題與中文欄位，查不到的 id 照留；玩家自己多加的不算超過', () => {
    const bad = edit(written(), { op: 'item', key: 'meet', patch: { block: 'b_nowhere' } })
    expect(series.planProblems(bad)).toHaveLength(1)
    expect(series.planProblems(bad)[0]).toMatch(/^「樓梯間的信箱」的街區：查不到街區 b_nowhere；可以用：/)
    const loop = edit(written(), { op: 'item', key: 'meet', patch: { after: ['shop'] } })
    expect(series.planProblems(loop).join()).toContain('「樓梯間的信箱」、「麵攤的閒話」')
    const more = edit(written(), { op: 'add', item: planItem('extra', 'event', { title: '多的一件' }) })
    expect(more.settings.events).toBe(5)
    expect(series.planProblems(more)).toEqual([])
  })
})

describe('不變式 4917：從頭到尾：大綱 → 任務 → 事件 → 整組檢查 → 放進世界包，開一局第一件就遇得到', () => {
  it('假的服務商寫的一整個系列：沒有錯誤，載得進遊戲，第一件事件保底出現', async () => {
    const { fake, game } = newGame()
    const settings = { ...written().settings, person: HEBO }
    let d = await series.runSeriesPlan(game, series.startSeries(worldView(), settings))
    d = await series.runItems(game, worldCtx(), PACK, d)
    d = await series.runSeriesFix(game, worldCtx(), PACK, d)
    expect([d.outcome, series.pendingItems(d), d.problems.filter((p) => p.problem.level === 'error')]).toEqual(['done', [], []])
    expect(fake.requests).toHaveLength(d.records.length)
    const { ids, entries } = series.assembleSeries(worldView(), d)
    const first = d.plan!.items.find((x) => x.kind === 'event' && x.after.length === 0)!
    expect(first.moment).toBe('street')
    const block = first.block === 'b_hive_atrium' ? 'street' : 'tower'
    const g = playSeries(entries)
    expect(visit(g, block)).toBe(ids.items[first.key])
    expect(eventView(g.k, g.state)!.options.some((o) => !o.locked)).toBe(true)
  })
})
