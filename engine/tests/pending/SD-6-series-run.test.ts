// SD-6（dev/work/quest-designer-v2.md 第 3.8、3.9、4 節與檔尾的工單；dev/adr/0141）：系列的編排。
// 改大綱時哪些要重寫、分批與接著跑、整組檢查的錯誤分回哪一件只回送一次、草稿的存讀。AI 全部是假的服務商。接線在 SD-6-series-wiring.test.ts。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, SERIES_DESIGNER_CHAIN, SERIES_DESIGNER_TASK, goodReply, inputOf, sectionOf, seriesBrief } from '../../src'
import type { AiRequest, FakeScriptEntry, SeriesPlanItem } from '../../src'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import type { SeriesDesign, SeriesPlanEdit, SeriesRunOpts } from '../../src/studio/designer/series'
import { makeGame } from '../../src/testkit'
import type { Rec } from '../helpers/0cs-pack'
import { ADULT, HEBO, PACK, PLAN, SETTINGS, eventDraft, json, planItem, questDesign, sd6, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const QUEST = 'quest_designer', SERIES = SERIES_DESIGNER_TASK
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}
/** 傳進去之前凍起來（函式不能改傳進來的那一份）。 */
const frozen = (d: SeriesDesign): SeriesDesign => deepFreeze(json(d))
const newGame = (byTask: Record<string, FakeScriptEntry[]> = {}, ai = true) => {
  const fake = new FakeProvider({ byTask })
  return { fake, game: makeGame({ ...(ai ? { fake } : {}), promptDefaults: PROMPT_DEFAULTS }).game }
}
const stages = (fake: FakeProvider): string[] => fake.requests.map((r) => `${r.task === SERIES ? 'series' : 'quest'}.${inputOf<Rec>(r).stage}`)
const start = (o: Partial<typeof SETTINGS> = {}): SeriesDesign => sd6.startSeries(worldView(), { ...SETTINGS, ...o })
/** 只有大綱、什麼都還沒寫。 */
const planned = (): SeriesDesign => ({ ...start(), plan: json(PLAN), outcome: 'done' })
const run = (game: ReturnType<typeof newGame>['game'], d: SeriesDesign, keys?: readonly string[], o?: SeriesRunOpts) => sd6.runItems(game, worldCtx(), PACK, frozen(d), keys, o)
const edit = (d: SeriesDesign, e: SeriesPlanEdit): SeriesDesign => sd6.editPlan(frozen(d), e)
const itemOf = (d: SeriesDesign, key: string): SeriesPlanItem => d.plan!.items.find((x) => x.key === key)!
/** 不合格的稿（自動重送 2 次都一樣，所以要三份）。 */
const BAD: FakeScriptEntry[] = [{ json: {} }, { json: {} }, { json: {} }]
const good = (req: AiRequest) => goodReply(req)

describe('不變式（待編號）：改大綱只影響改到的那一件；稿不會因為調先後而壞掉', () => {
  it('改先後、成功或失敗之後、好感門檻、系列的名字：沒有一件要重寫，稿原樣', () => {
    const d = written()
    for (const e of [
      { op: 'item', key: 'thanks', patch: { after: ['meet'], on: 'any', affinity: 30 } }, { op: 'item', key: 'find', patch: { affinity: 0 } }, { op: 'meta', title: '另一個名字', summary: '另一句。' },
    ] as SeriesPlanEdit[]) {
      const r = edit(d, e)
      expect(r.stale).toEqual({})
      expect(r.quests).toEqual(json(d.quests))
      expect(r.events).toEqual(d.events)
    }
    expect(edit(d, { op: 'meta', title: '另一個名字' }).plan).toMatchObject({ title: '另一個名字', summary: PLAN.summary })
    expect(itemOf(edit(d, { op: 'item', key: 'thanks', patch: { after: ['meet'], on: 'any', affinity: 30 } }), 'thanks')).toMatchObject({ after: ['meet'], on: 'any', affinity: 30, title: '門縫裡的回信' })
  })

  it('改標題、說明、地點、時機、人：只有那一件標建議重寫；還沒寫的不標；改回一樣的不標', () => {
    const d = written()
    for (const patch of [{ title: '新的' }, { gist: '新的' }, { block: 'b_hive_tower4' }, { moment: 'home', block: '' }, { who: [HEBO] }] as Array<Partial<SeriesPlanItem>>) {
      const r = edit(d, { op: 'item', key: 'regret', patch })
      expect(r.stale, JSON.stringify(patch)).toEqual({ regret: ['item'] })
      expect(r.events).toEqual(d.events)
      expect(sd6.itemStatus(r, 'regret')).toBe('done') // 照樣能用
      expect(sd6.pendingItems(r)).toEqual([])
    }
    expect(edit(d, { op: 'item', key: 'find', patch: { title: '新的' } }).stale).toEqual({ find: ['item'] })
    expect(edit(d, { op: 'item', key: 'regret', patch: { title: itemOf(d, 'regret').title } }).stale).toEqual({})
    expect(edit(planned(), { op: 'item', key: 'regret', patch: { title: '新的' } }).stale).toEqual({})
  })

  it('刪一件：接在它後面的改接在它前面那幾件；沒有前面的變成一開始就遇得到；它的稿收進沒用到的', () => {
    const d = written()
    const r = edit(d, { op: 'remove', key: 'find' })
    expect(r.plan!.items.map((x) => x.key)).toEqual(['meet', 'thanks', 'regret', 'old', 'shop'])
    expect(itemOf(r, 'thanks')).toMatchObject({ after: ['meet'], on: 'good' })
    expect(itemOf(r, 'old')).toMatchObject({ after: ['meet'], on: 'good' })
    expect(r.quests).toEqual({})
    expect(r.unused).toHaveLength(1)
    expect(r.unused[0]).toMatchObject({ kind: 'quest', item: { key: 'find' }, draft: { outline: { title: '寄信的人' } } })
    expect(r.stale).toEqual({})
    const s = edit(d, { op: 'remove', key: 'meet' })
    expect(itemOf(s, 'find')).toMatchObject({ after: [], on: 'any', affinity: 20 })
    expect(itemOf(s, 'shop')).toMatchObject({ after: [], on: 'any' })
    expect(s.unused[0]).toMatchObject({ kind: 'event', draft: { key: 'meet' } })
    expect(edit(d, { op: 'remove', key: '沒有這一件' })).toEqual(json(d))
    expect(edit(planned(), { op: 'remove', key: 'find' }).unused).toEqual([])
  })

  it('加一件只多那一件要寫；代號撞到就不加；沒用到的稿可以放回種類一樣的一件', () => {
    const d = written()
    const r = edit(d, { op: 'add', item: planItem('extra', 'event'), at: 1 })
    expect(r.plan!.items.map((x) => x.key)).toEqual(['meet', 'extra', 'find', 'thanks', 'regret', 'old', 'shop'])
    expect(sd6.pendingItems(r)).toEqual(['extra'])
    expect(edit(d, { op: 'add', item: planItem('meet', 'event') }).plan).toEqual(d.plan)
    const removed = edit(r, { op: 'remove', key: 'meet' })
    const back = sd6.restoreDraft(frozen(removed), 0, 'extra')
    expect(back.events.extra).toEqual({ ...d.events.meet, key: 'extra' })
    expect(back.unused).toEqual([])
    expect(sd6.pendingItems(back)).toEqual([])
    expect(sd6.restoreDraft(frozen(removed), 0, 'find')).toEqual(json(removed)) // 種類不一樣
    expect(sd6.restoreDraft(frozen(removed), 9, 'extra')).toEqual(json(removed))
    // 放到已經有稿的一件：原本的稿換到沒用到的那一堆，不會不見
    const swap = sd6.restoreDraft(frozen(removed), 0, 'thanks')
    expect(swap.events.thanks!.options).toHaveLength(3)
    expect(swap.unused).toHaveLength(1)
    expect(swap.unused[0]).toMatchObject({ kind: 'event', item: { key: 'thanks' }, draft: { text: 'thanks 的正文。' } })
  })

  it('任務指到已經有的任務線：不用寫，稿留著；取消就變回來；事件不能指', () => {
    const d = planned()
    const r = edit(d, { op: 'link', key: 'find', quest: 'org_hive' })
    expect([sd6.itemStatus(d, 'find'), sd6.itemStatus(r, 'find')]).toEqual(['todo', 'link'])
    expect(sd6.pendingItems(r)).not.toContain('find')
    expect(sd6.itemStatus(edit(r, { op: 'link', key: 'find', quest: null }), 'find')).toBe('todo')
    const w = edit(written(), { op: 'link', key: 'find', quest: 'org_hive' })
    expect(sd6.itemStatus(edit(w, { op: 'link', key: 'find', quest: null }), 'find')).toBe('done')
    expect(edit(d, { op: 'link', key: 'meet', quest: 'org_hive' }).links).toEqual({})
  })

  it('大綱的問題：和 AI 交的同一套檢查，再加接不起來的（線索接在已經有的任務線後面、接在不會失敗的一件失敗之後）', () => {
    const d = written()
    expect(sd6.planProblems(d)).toEqual([])
    expect(sd6.planProblems(start())).toHaveLength(1)
    expect(sd6.planProblems(edit(d, { op: 'item', key: 'meet', patch: { block: 'b_nowhere' } })).join()).toContain('b_nowhere')
    const linked = sd6.planProblems(edit(d, { op: 'link', key: 'find', quest: 'org_hive' }))
    expect(linked.join()).toContain('舊郵局')
    const noFail: SeriesDesign = { ...d, quests: { find: questDesign({ outline: { endings: [{ key: 'done', title: '找到了', summary: '', failed: false }] } }) } }
    const two = sd6.planProblems(noFail)
    expect(two).toHaveLength(1)
    expect(two[0]).toContain('空的信箱')
    const noCheck: SeriesDesign = { ...d, events: { ...d.events, meet: { ...d.events.meet!, options: d.events.meet!.options.slice(1) } } }
    expect(sd6.planProblems(noCheck).join()).toContain('麵攤的閒話')
  })
})

describe('不變式（待編號）：系列分步驟寫，寫好的都留著，接著跑只送剩下的', () => {
  it('大綱：一次請求、算在任務設計師的用量；AI 關著或沒拿到合格的稿時原本的都留著', async () => {
    const { fake, game } = newGame()
    const d = await sd6.runSeriesPlan(game, frozen(start()))
    expect(stages(fake)).toEqual(['series.plan'])
    expect(fake.requests[0]!.meta?.chain ?? SERIES_DESIGNER_CHAIN).toBe(SERIES_DESIGNER_CHAIN)
    expect(d.outcome).toBe('done')
    expect(d.plan!.items.map((x) => x.key)).toEqual(['e1', 'q1', 'e2', 'e3', 'e4', 'e5'])
    expect(d.records).toHaveLength(1)
    expect(sd6.pendingItems(d)).toEqual(['q1', 'e1', 'e2', 'e3', 'e4', 'e5']) // 任務在前：事件要看任務的結局

    const off = await sd6.runSeriesPlan(newGame({}, false).game, frozen(written()))
    expect(off.outcome).toBe('unavailable')
    expect(off.plan).toEqual(PLAN)
    const bad = await sd6.runSeriesPlan(newGame({ [SERIES]: [...BAD] }).game, frozen(written()))
    expect(bad.outcome).toBe('failed')
    expect(bad.planErrors.length).toBeGreaterThan(0)
    expect([bad.plan, bad.events]).toEqual([PLAN, written().events])
  })

  it('整份大綱重寫：代號與種類對得上的稿留著（內容變了標建議重寫），對不上的收進沒用到的', async () => {
    const next = { ...json(PLAN), items: [json(PLAN.items[0]!), { ...json(PLAN.items[1]!), title: '新的標題' }, { ...planItem('thanks', 'event', { title: '門縫裡的回信', moment: 'home', block: '', after: ['find'], on: 'good' }) }, planItem('fresh', 'event')] }
    const { game } = newGame({ [SERIES]: [{ json: next }] })
    const r = await sd6.runSeriesPlan(game, frozen(written()))
    expect(r.outcome).toBe('done')
    expect(Object.keys(r.quests)).toEqual(['find'])
    expect(Object.keys(r.events).sort()).toEqual(['meet', 'thanks'])
    expect(r.unused.map((u) => u.item.key).sort()).toEqual(['old', 'regret', 'shop'])
    expect(r.stale.find).toEqual(['item'])
    expect(r.stale.meet).toBeUndefined()
    expect(sd6.pendingItems(r)).toEqual(['fresh'])
  })

  it('全部寫完：任務走第一版的三個階段、帶 <series>；事件每批最多 3 件、帶任務的結局；每寫好一段交一份稿', async () => {
    const { fake, game } = newGame()
    const drafts: SeriesDesign[] = []
    const steps: string[] = []
    const d = await run(game, planned(), undefined, { onDraft: (x) => drafts.push(x), onProgress: (p) => steps.push(`${p.step}:${p.keys.join('+')}:${p.done}/${p.total}`) })
    expect(d.outcome).toBe('done')
    expect(sd6.pendingItems(d)).toEqual([])
    expect(stages(fake)).toEqual(['quest.outline', 'quest.nodes', 'quest.rewards', 'series.events', 'series.events'])
    const brief = seriesBrief(PLAN, d.catalog, 'find')
    for (const r of fake.requestsFor(QUEST)) expect(sectionOf(r, 'series')).toBe(brief)
    const batches = fake.requestsFor(SERIES).map((r) => sectionOf(r, 'batch')!.split('\n').map((l) => l.split('：')[0]))
    expect(batches).toEqual([['meet', 'thanks', 'regret'], ['old', 'shop']])
    for (const r of fake.requestsFor(SERIES)) {
      expect(sectionOf(r, 'quests')).toContain(d.quests.find!.outline!.endings[0]!.title)
      expect(sectionOf(r, 'previous_error')).toBeNull()
    }
    expect(drafts.length).toBeGreaterThanOrEqual(3)
    expect(Object.keys(drafts.at(-2)!.events).sort()).toEqual(['meet', 'regret', 'thanks'])
    expect(steps[0]).toBe('quest:find:0/6')
    expect(steps.at(-1)).toBe('events:old+shop:4/6')
    expect(d.records).toHaveLength(5)
    expect(d.quests.find!.records).toEqual([]) // 用量只記在系列那一份，不重複算
  })

  it('主要人物與題材跟著每一條任務；玩家改過的稿才是後面看到的', async () => {
    const { fake, game } = newGame()
    const d: SeriesDesign = { ...planned(), quests: { find: questDesign({ outline: { endings: [{ key: 'done', title: '玩家改的結局', summary: '', failed: false }, { key: 'lost', title: '沒了', summary: '', failed: true }] } }) } }
    await run(game, d, ['thanks'])
    expect(stages(fake)).toEqual(['series.events'])
    expect(sectionOf(fake.requests[0]!, 'quests')).toContain('玩家改的結局')
    expect(sectionOf(fake.requests[0]!, 'batch')!.split('\n')).toHaveLength(1)
    const adult = newGame()
    const a = await run(adult.game, { ...sd6.startSeries(worldView(), ADULT), plan: json(PLAN), outcome: 'done' }, ['find'])
    expect(a.quests.find!.settings).toMatchObject({ prefix: 'oth', people: [HEBO], tags: ['female_partner'], request: ADULT.request })
    for (const r of adult.fake.requests) expect(inputOf<Rec>(r).adult).toBe(true)
  })

  it('停在半路：寫好的那一批留著，錯誤記在那幾件；再跑一次只送剩下的', async () => {
    const { game } = newGame({ [SERIES]: [good, ...BAD] })
    const d = await run(game, planned())
    expect(d.outcome).toBe('failed')
    expect(Object.keys(d.events).sort()).toEqual(['meet', 'regret', 'thanks'])
    expect(Object.keys(d.errors).sort()).toEqual(['old', 'shop'])
    expect(sd6.itemStatus(d, 'old')).toBe('failed')
    expect(sd6.pendingItems(d)).toEqual(['old', 'shop'])
    const again = newGame()
    const r = await run(again.game, d)
    expect(stages(again.fake)).toEqual(['series.events'])
    expect(r.errors).toEqual({})
    expect(r.outcome).toBe('done')
    expect(r.events.meet).toEqual(d.events.meet)
  })

  it('任務寫到一半：下一次從那一階段接，不重寫大綱與任務點', async () => {
    const { game } = newGame({ [QUEST]: [good, good, ...BAD] })
    const d = await run(game, planned())
    expect(d.outcome).toBe('failed')
    expect(sd6.itemStatus(d, 'find')).toBe('failed')
    expect(d.quests.find!.nodes).not.toBeNull()
    expect(d.events).toEqual({}) // 停在失敗的那一件，後面的不跑
    const again = newGame()
    const r = await run(again.game, d, ['find'])
    expect(stages(again.fake)).toEqual(['quest.rewards'])
    expect(r.quests.find!.outline).toEqual(d.quests.find!.outline)
    expect(sd6.itemStatus(r, 'find')).toBe('done')
  })

  it('取消、AI 關著：寫好的都在，不丟錯；先取消的一次請求都不送', async () => {
    const gone = new AbortController()
    gone.abort()
    const { fake, game } = newGame()
    const d = await run(game, planned(), undefined, { signal: gone.signal })
    expect([d.outcome, fake.requests.length, d.errors]).toEqual(['cancelled', 0, {}])
    const off = await run(newGame({}, false).game, { ...planned(), quests: { find: questDesign() } })
    expect(off.outcome).toBe('unavailable')
    expect(Object.keys(off.quests)).toEqual(['find'])
    expect(sd6.pendingItems(off)).toEqual(['meet', 'thanks', 'regret', 'old', 'shop'])
  })

  it('重寫一條任務：接在它後面的事件標建議重寫；沒寫成時原本的那一份留著；重寫一件之後它的標記拿掉', async () => {
    const d: SeriesDesign = { ...written(), stale: { find: ['item'], meet: ['item'] } }
    const r = await run(newGame().game, d, ['find'])
    expect(r.quests.find!.outline!.title).toContain('假的服務商')
    expect(r.stale).toEqual({ meet: ['item'], thanks: ['before'], regret: ['before'], old: ['before'] })
    const bad = await run(newGame({ [QUEST]: [...BAD] }).game, d, ['find'])
    expect(bad.outcome).toBe('failed')
    expect(bad.quests.find!.outline!.title).toBe('寄信的人')
    expect(bad.stale.find).toEqual(['item'])
    const e = await run(newGame().game, { ...d, stale: { meet: ['item'], thanks: ['before'] } }, ['meet'])
    expect(e.stale).toEqual({ thanks: ['before'] })
    const mine = sd6.editItem(frozen(d), 'meet', eventDraft('meet', { text: '玩家自己寫的。' }))
    expect(mine.events.meet!.text).toBe('玩家自己寫的。')
    expect(mine.stale).toEqual({ find: ['item'] })
  })

  it('指到已經有的任務線：不送任務的請求，事件看得到那條線的結局', async () => {
    const { fake, game } = newGame()
    const d = edit(planned(), { op: 'link', key: 'find', quest: 'org_hive' })
    const r = await run(game, d, ['find', 'thanks'])
    expect(stages(fake)).toEqual(['series.events'])
    const theirs = worldView().kinds.quest!.find((q) => q.id === 'org_hive')!.layers.at(-1)!.entry as Rec
    expect(sectionOf(fake.requests[0]!, 'quests')).toContain(theirs.title)
    expect(r.quests).toEqual({})
  })
})

describe('不變式（待編號）：整組檢查的錯分回是哪一件，只把那一件回送一次', () => {
  /** 世界裡沒有的物品：階段的檢查收（在目錄裡），整組試載入不收。 */
  const FAKE_ITEM = { kind: 'item' as const, who: '', amount: 0, item: 'it_fake_letter', qty: 1 }
  const broken = (): SeriesDesign => {
    const d = written()
    d.catalog.items.push({ id: FAKE_ITEM.item, name: '假的信', note: '' })
    d.events.regret!.options[1]!.success = [FAKE_ITEM]
    return d
  }
  const check = (d: SeriesDesign) => sd6.checkSeries(worldCtx(), PACK, frozen(d))
  const errorsOf = (d: SeriesDesign) => d.problems.filter((p) => p.problem.level === 'error')

  it('沒有錯的系列：沒有錯誤；有錯的分到那一件，給玩家看的一句寫標題、不出現代號', () => {
    expect(errorsOf(check(written()))).toEqual([])
    const errs = errorsOf(check(broken()))
    expect(errs.length).toBeGreaterThan(0)
    for (const e of errs) {
      expect(e.key, e.line).toBe('regret') // 系列那一筆查不到被剔除的事件，是連帶的，不另外列
      expect(e.line).toContain('it_fake_letter')
      expect(e.shown).toContain('空的信箱')
      expect(e.shown).not.toMatch(/regret|options|outcomes|ev_/)
    }
  })

  it('只回送有錯的那一件、帶上一次的稿與錯誤；修好了就沒有錯', async () => {
    const { fake, game } = newGame()
    const r = await sd6.runSeriesFix(game, worldCtx(), PACK, frozen(broken()))
    expect(stages(fake)).toEqual(['series.events'])
    const req = fake.requests[0]!
    expect(sectionOf(req, 'batch')!.split('\n')).toHaveLength(1)
    expect(sectionOf(req, 'batch')).toMatch(/^regret：/)
    expect(sectionOf(req, 'previous_error')).toContain('it_fake_letter')
    expect(JSON.parse(sectionOf(req, 'draft')!)).toEqual([broken().events.regret])
    expect(errorsOf(r)).toEqual([])
    expect(r.feedback).toEqual({ regret: 1 })
    expect([r.outcome, r.events.meet]).toEqual(['done', written().events.meet])
  })

  it('回送一次還是錯：留給玩家，不再送', async () => {
    const same = (req: AiRequest) => ({ json: { events: JSON.parse(sectionOf(req, 'draft')!) } })
    const { fake, game } = newGame({ [SERIES]: [same, same, same] })
    const r = await sd6.runSeriesFix(game, worldCtx(), PACK, frozen(broken()))
    expect(fake.requests).toHaveLength(1)
    expect(errorsOf(r).map((p) => p.key)).toContain('regret')
    const twice = await sd6.runSeriesFix(game, worldCtx(), PACK, frozen(r))
    expect(fake.requests).toHaveLength(1)
    expect(twice.events).toEqual(r.events)
    expect((await sd6.runSeriesFix(game, worldCtx(), PACK, frozen(written()))).problems.filter((p) => p.problem.level === 'error')).toEqual([])
    expect(fake.requests).toHaveLength(1)
  })

  it('任務有錯：走第一版的回送（只重送有錯的那一階段），請求照樣帶 <series>；程式寫的欄位出的錯不回送', async () => {
    const d = written()
    const q = d.quests.find!
    q.catalog.enemies.push({ id: 'en_fake_one', name: '假的', note: '' })
    d.catalog.enemies.push({ id: 'en_fake_one', name: '假的', note: '' })
    q.nodes![0]!.options[0]!.fight = { foes: [{ en: 'en_fake_one', n: 1 }], defeat: '' }
    // 接在它後面的事件查不到這條任務，也是連帶的：不算在事件頭上
    expect([...new Set(errorsOf(check(d)).map((p) => p.key))]).toEqual(['find'])
    const { fake, game } = newGame()
    const r = await sd6.runSeriesFix(game, worldCtx(), PACK, frozen(d))
    expect(stages(fake)[0]).toBe('quest.nodes')
    expect(stages(fake).filter((s) => s !== 'quest.nodes' && s !== 'quest.rewards')).toEqual([])
    expect(sectionOf(fake.requests[0]!, 'previous_error')).toContain('en_fake_one')
    expect(sectionOf(fake.requests[0]!, 'series')).toBe(seriesBrief(d.plan!, d.catalog, 'find'))
    expect(r.feedback).toEqual({ find: 1 })
    expect(r.quests.find!.outline).toEqual(q.outline)
    // 系列那一筆的錯（key 是 null）沒有哪一件可以回送
    const series = { ...written(), plan: { ...json(PLAN), title: '' } }
    const { fake: none, game: g } = newGame()
    await sd6.runSeriesFix(g, worldCtx(), PACK, frozen(series))
    expect(none.requests).toEqual([])
  })
})

describe('不變式（待編號）：系列的草稿存得下來、讀得回來，壞掉的不會讓面板打不開', () => {
  const view = () => worldView()
  it('存成純資料：沒有目錄、請求紀錄、錯誤的技術細節；讀回來稿、接線的資料都在，目錄照現在的世界重切', () => {
    const d: SeriesDesign = {
      ...edit(written(), { op: 'remove', key: 'shop' }), stale: { meet: ['item'] }, links: { other: 'org_hive' }, feedback: { meet: 1 }, errors: { regret: ['第一條。'] },
      ids: { series: 'hebo_letter', items: { meet: 'ev_x' }, leads: {} }, outcome: 'failed', error: { kind: 'network' as never, message: '斷線', details: ['raw secret detail'] }, records: [{} as never],
    }
    const raw = json(sd6.packSeries(frozen(d)))
    const text = JSON.stringify(raw)
    expect(text).not.toContain('"catalog"')
    expect(text).not.toContain('raw secret detail')
    expect(text.length).toBeLessThan(20_000)
    const back = sd6.unpackSeries(view(), raw)!
    for (const k of ['settings', 'plan', 'links', 'events', 'stale', 'errors', 'feedback', 'ids', 'outcome', 'person'] as const) expect(back[k], k).toEqual(d[k])
    expect(back.quests.find).toMatchObject({ outline: d.quests.find!.outline, nodes: d.quests.find!.nodes, rewards: d.quests.find!.rewards, slots: d.quests.find!.slots, status: d.quests.find!.status })
    expect(back.unused).toHaveLength(1)
    expect(back.catalog).toEqual(start().catalog)
    expect([back.records, back.problems, back.error?.details ?? []]).toEqual([[], [], []])
    expect(sd6.assembleSeries(view(), back)).toEqual(sd6.assembleSeries(view(), d))
  })

  it('還沒有大綱、任務寫到一半的也存得下來；接著跑只送剩下的', async () => {
    expect(sd6.unpackSeries(view(), json(sd6.packSeries(frozen(start()))))).toMatchObject({ plan: null, quests: {}, events: {}, outcome: 'none' })
    const half = await run(newGame({ [QUEST]: [good, good, ...BAD] }).game, planned(), ['find'])
    const back = sd6.unpackSeries(view(), json(sd6.packSeries(frozen(half))))!
    const { fake, game } = newGame()
    await run(game, back, ['find'])
    expect(stages(fake)).toEqual(['quest.rewards'])
  })

  it('版本不認得、形狀不對：回 null，不丟錯', () => {
    const raw = json(sd6.packSeries(frozen(written()))) as Rec
    for (const bad of [null, 3, 'x', [], {}, { ...raw, v: 99 }, { ...raw, plan: { items: 3 } }, { ...raw, events: { meet: { key: 'meet' } } }, { ...raw, quests: { find: 5 } }, { ...raw, settings: {} }, { ...raw, unused: [{}] }]) {
      expect(sd6.unpackSeries(view(), bad), JSON.stringify(bad)?.slice(0, 60)).toBeNull()
    }
  })
})
