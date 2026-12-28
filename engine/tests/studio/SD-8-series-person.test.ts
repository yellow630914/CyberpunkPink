// SD-8（dev/work/quest-designer-v2.md 第 3.3、4、9 節；dev/adr/0141）：系列的新人物，引擎的編排。
// 起草、改、只重寫；之後的大綱、任務、事件都認得他；整組放進世界包時一起放、id 不撞；草稿存讀；起始裝備候選；調順序；設定還缺什麼。
// AI 全部是假的服務商。放進世界包之後真的玩一遍在 SD-8-series-person-play.test.ts。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, SERIES_DESIGNER_TASK, inputOf, sectionOf } from '../../src'
import type { FakeScriptEntry, SeriesPerson, SeriesSettings, WorldContext } from '../../src'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { checkWorld } from '../../src/studio/world/check'
import { buildView, withEntry } from '../../src/studio/world/view'
import * as series from '../../src/studio/designer/series'
import { SERIES_NEW_PERSON } from '../../src/shell/ai/seriesDesigner'
import type { SeriesDesign, SeriesPackEntry } from '../../src/studio/designer/series'
import { makeGame } from '../../src/testkit'
import type { Rec } from '../helpers/0cs-pack'
import { AHSU, HEBO, NEW, PACK, json, sd8, withPerson, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const SERIES = SERIES_DESIGNER_TASK
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') { for (const x of Object.values(v as Rec)) deepFreeze(x); Object.freeze(v) }
  return v
}
const errorsIn = (d: SeriesDesign) => d.problems.filter((p) => p.problem.level === 'error')
const frozen = (d: SeriesDesign): SeriesDesign => deepFreeze(json(d))
const newGame = (byTask: Record<string, FakeScriptEntry[]> = {}) => {
  const fake = new FakeProvider({ byTask })
  return { fake, game: makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game }
}
const BAD: FakeScriptEntry[] = [{ json: {} }, { json: {} }, { json: {} }]
const start = (o: Partial<SeriesSettings> = {}): SeriesDesign => sd8.startSeries(worldView(), { ...NEW, ...o })
const sent = (fake: FakeProvider): string => JSON.stringify(fake.requests.map((r) => r.messages))
const npcOf = (entries: readonly SeriesPackEntry[]): Rec => entries.find((e) => e.kind === 'npc')!.entry
const put = (ctx: WorldContext, entries: readonly SeriesPackEntry[]): WorldContext => entries.reduce((c, e) => withEntry(c, PACK, e.kind, e.entry), ctx)
const ofWorld = (d: SeriesDesign, person: Partial<SeriesPerson>, ctx = worldCtx()): Rec => npcOf(sd8.assembleSeries(buildView(ctx), { ...d, person: { ...d.person!, ...person } }).entries)

describe('不變式 4938：新的人物由 AI 起草，玩家看得到、改得了、可以只重寫', () => {
  it('起草：一次請求，目錄裡沒有他自己；寫好之後之後的階段都認得他，稿裡用同一個代號', async () => {
    const { fake, game } = newGame()
    const d = await sd8.runSeriesPerson(game, worldView(), frozen(start()))
    expect(fake.requests.map((r) => inputOf<Rec>(r).stage)).toEqual(['person'])
    expect([d.outcome, d.person!.name, d.settings.person]).toEqual(['done', '阿假', SERIES_NEW_PERSON])
    expect(d.catalog.npcs).toContainEqual(expect.objectContaining({ id: SERIES_NEW_PERSON, name: '阿假' }))
    expect(d.catalog.people.map((p) => p.id)).toEqual([SERIES_NEW_PERSON])
    expect(d.catalog.people[0]!.text).toContain('（假的服務商）個性')
    expect(d.records).toHaveLength(1)
    const p = await sd8.runSeriesPlan(game, frozen(d))
    expect(sectionOf(fake.requests.at(-1)!, 'people')).toContain('（假的服務商）找上主角的理由')
    expect(sectionOf(fake.requests.at(-1)!, 'settings')).toContain('阿假')
    const all = await sd8.runItems(game, worldCtx(), PACK, frozen(p))
    expect([all.outcome, sd8.pendingItems(all)]).toEqual(['done', []])
    expect(sent(fake)).toContain(SERIES_NEW_PERSON)
  })

  it('只重寫：再送一次人物，舊的他只當上一版附上，不在世界的名單裡（v0.1.8 S5）；寫好的任務與事件標建議重寫、稿都留著', async () => {
    const { fake, game } = newGame()
    const d = withPerson()
    const r = await sd8.runSeriesPerson(game, worldView(), frozen(d))
    expect(r.person!.name).toBe('阿假')
    expect(sectionOf(fake.requests[0]!, 'last')).toContain('阿絮')
    expect(sectionOf(fake.requests[0]!, 'catalog')).not.toContain('阿絮')
    expect(sent(fake)).not.toContain(SERIES_NEW_PERSON)
    expect(r.events).toEqual(d.events)
    expect(r.stale).toEqual({ [series.SERIES_PLAN_KEY]: ['person'], ...Object.fromEntries(['meet', 'find', 'thanks', 'regret', 'old', 'shop'].map((k) => [k, ['person']])) })
  })

  it('沒寫成：記在人物上，原本的他還在；取消也一樣', async () => {
    const bad = newGame({ [SERIES]: BAD })
    const d = withPerson()
    const r = await sd8.runSeriesPerson(bad.game, worldView(), frozen(d))
    expect(r.outcome).toBe('failed')
    expect(r.errors[series.SERIES_PERSON_KEY]!.length).toBeGreaterThan(0)
    expect([r.person, r.stale]).toEqual([d.person, {}])
    const c = new AbortController()
    c.abort()
    expect((await sd8.runSeriesPerson(newGame().game, worldView(), frozen(d), null, { signal: c.signal })).outcome).toBe('cancelled')
  })

  it('改：字換了，之後的請求就是新的字；AI 讀得到的字變了才建議重寫，換住處與裝備不用', () => {
    const d = withPerson()
    const moved = sd8.editPerson(worldView(), frozen(d), { ...AHSU, home: 'b_hive_west', kit: [] })
    expect([moved.person!.home, moved.stale]).toEqual(['b_hive_west', {}])
    // 性別與年齡寫在請求裡（v0.1.8；不變式 5005），改了也要建議重寫
    expect(Object.keys(sd8.editPerson(worldView(), frozen(d), { ...AHSU, age: 40 }).stale)).toContain(series.SERIES_PLAN_KEY)
    const r = sd8.editPerson(worldView(), frozen(d), { ...AHSU, name: '阿緒' })
    expect(r.catalog.people[0]!.name).toBe('阿緒')
    expect(Object.keys(r.stale).sort()).toEqual([series.SERIES_PLAN_KEY, 'find', 'meet', 'old', 'regret', 'shop', 'thanks'].sort())
    const fresh = { ...frozen(d), quests: {}, events: {} }
    expect(sd8.editPerson(worldView(), fresh, { ...AHSU, hook: '新的事。' }).stale).toEqual({ [series.SERIES_PLAN_KEY]: ['person'] })
    // 改大綱、重寫大綱就不再提醒大綱
    expect(sd8.editPlan(r, { op: 'meta', title: '新的' }).stale[series.SERIES_PLAN_KEY]).toBeUndefined()
  })
})

describe('不變式 4939：新的人物和系列一起放進世界包；id 不撞；所有人物都是成年人', () => {
  it('一筆 npc：行者的階級、屬性、基本功由程式補；任務、事件指到的都是真的 id，稿裡的代號不外流；系列的內容不列他', () => {
    const { ids, entries } = sd8.assembleSeries(worldView(), frozen(withPerson()))
    expect(ids.person).toBe('npc_ahsu')
    const n = npcOf(entries)
    expect(n).toMatchObject({
      id: 'npc_ahsu', name: '阿絮', kind: 'runner', gender: 'female', age: 27, home: { district: 'hive', block: 'b_hive_tower4' },
      paths: [{ path: 'gunner', slot: 'main', tier: 2 }, { path: 'medic', slot: 'sub', tier: 1 }],
      haunts: [{ district: 'hive', block: 'b_hive_atrium', facility: 'F6', time: ['noon', 'afternoon'] }, { district: 'hive', block: 'b_hive_tower4', time: ['late'] }],
      kit: [{ id: 'wpn_m2_issue_pistol' }, { id: 'wear_alley_hoodie' }], personality: AHSU.personality, lines: AHSU.lines,
    })
    expect(n.fears).toBeUndefined() // 空的不寫
    expect(Object.keys(n.attrs).sort()).toEqual(['body', 'charm', 'intellect', 'reflex', 'resolve', 'tech'])
    expect(n.attrs.reflex).toBeGreaterThanOrEqual(13)
    expect(n.skills.firearms).toBeGreaterThanOrEqual(2)
    expect(Math.max(...Object.values(n.skills as Record<string, number>))).toBeLessThanOrEqual(4)
    expect(JSON.stringify(entries)).not.toContain(SERIES_NEW_PERSON)
    expect(JSON.stringify(entries.filter((e) => e.kind !== 'npc'))).toContain('"npc_ahsu"')
    expect(entries.find((e) => e.kind === 'series')!.entry.members).not.toContainEqual(expect.objectContaining({ id: 'npc_ahsu' }))
    expect(entries.find((e) => e.kind === 'npc')!.key).toBe(series.SERIES_PERSON_KEY)
  })

  it('沒有路數是街坊：不寫路數；潛網者身上有橋與甲板，和世界裡的潛網者一樣', () => {
    const d = withPerson()
    const plain = ofWorld(d, { paths: [], kit: [] })
    expect([plain.kind, plain.paths, plain.kit, plain.attrs]).toEqual(['citizen', undefined, undefined, undefined])
    const net = ofWorld(d, { paths: ['netrunner'] })
    expect(net).toMatchObject({ bridge_bp: expect.any(String), deck_bp: expect.any(String), bridge: { sensitivity: expect.any(Number) } })
    expect(ofWorld(d, {}).bridge_bp).toBeUndefined()
    // 關係還沒寫的那一位不放：遊戲看到一筆不合格會整欄不收
    expect(ofWorld(d, { knows: [...AHSU.knows, { npc: 'npc_lian', rel: ' ' }] }).knows).toEqual([{ npc: HEBO, rel: '付房租給他' }])
  })

  it('id 和世界裡的人撞了就換一個；放過的沿用同一個，再組一次一模一樣', () => {
    const d = withPerson()
    expect(ofWorld(d, { slug: 'hebo' }).id).toBe('npc_hebo_2')
    expect(ofWorld(d, { slug: 'new_person' }).id).not.toBe(SERIES_NEW_PERSON)
    const first = sd8.assembleSeries(worldView(), d)
    const placed = put(worldCtx(), first.entries)
    const again = sd8.assembleSeries(buildView(placed), { ...d, ids: first.ids, person: { ...d.person!, slug: 'other' } })
    expect(again.entries).toEqual(first.entries)
    // 放過之後目錄裡只有一個他
    const cut = sd8.recutSeries(buildView(placed), { ...d, ids: first.ids }, d.settings)
    expect(cut.catalog.npcs.filter((n) => n.name === '阿絮')).toHaveLength(1)
  })

  it('整組檢查包含他：沒有錯；他有錯時算在他頭上，別件連帶的不列，也不送 AI', async () => {
    const d = withPerson()
    expect(errorsIn(sd8.checkSeries(worldCtx(), PACK, frozen(d)))).toEqual([])
    const all = checkWorld(put(worldCtx(), sd8.assembleSeries(worldView(), d).entries))
    expect(all.problems.filter((p) => p.pack === PACK && p.level === 'error')).toEqual([])
    const young = sd8.checkSeries(worldCtx(), PACK, frozen({ ...d, person: { ...AHSU, age: 17 } }))
    expect([...new Set(errorsIn(young).map((p) => p.key))]).toEqual([series.SERIES_PERSON_KEY])
    expect(errorsIn(young)[0]!.shown).toContain('「阿絮」')
    expect(errorsIn(young)[0]!.shown).toContain('年齡')
    const { fake, game } = newGame()
    await sd8.runSeriesFix(game, worldCtx(), PACK, frozen({ ...d, person: { ...AHSU, age: 17 } }))
    expect(fake.requests).toEqual([])
  })

  it('別件的錯提到他：給 AI 的用稿裡的代號，給玩家的用名字', () => {
    const d = withPerson()
    d.events.regret!.options[1]!.success = [{ kind: 'item', who: '', amount: 0, item: 'it_nope', qty: 1 }]
    const r = sd8.checkSeries(worldCtx(), PACK, d)
    expect(errorsIn(r).map((p) => p.key)).toEqual(['regret'])
    expect(JSON.stringify(r.problems.map((p) => [p.line, p.shown]))).not.toContain('npc_ahsu')
  })
})

describe('不變式 4940：主要的人可以換；換成世界裡的人時新的人物留著、不放進去', () => {
  it('換人：大綱、任務、事件裡原本那一位換成新的主要的人，建議重寫；還沒選好之前照舊', () => {
    const d = withPerson()
    const back = sd8.recutSeries(worldView(), frozen(d), { ...d.settings, person: HEBO })
    expect(back.settings.person).toBe(HEBO)
    expect(back.person).toEqual(d.person)
    expect(JSON.stringify([back.plan, back.events, { ...back.quests.find!, catalog: null }])).not.toContain(SERIES_NEW_PERSON)
    expect(back.plan!.items[0]!.who).toEqual([HEBO])
    expect(back.stale.meet).toEqual(['person'])
    const { ids, entries } = sd8.assembleSeries(worldView(), back)
    expect(entries.some((e) => e.kind === 'npc')).toBe(false)
    expect(ids.person).toBeUndefined()
    expect(sd8.recutSeries(worldView(), frozen(d), { ...d.settings, person: '' }).settings.person).toBe(SERIES_NEW_PERSON)
    const early = sd8.recutSeries(worldView(), frozen(written()), { ...written().settings, person: SERIES_NEW_PERSON })
    expect([early.settings.person, early.stale]).toEqual([HEBO, {}])
  })
})

describe('不變式 4941：草稿包含新的人物；沒有他的舊草稿照讀', () => {
  it('存了讀回來一樣，目錄照現在的世界重切、還認得他', () => {
    const d = { ...withPerson(), ids: sd8.assembleSeries(worldView(), withPerson()).ids }
    const back = sd8.unpackSeries(worldView(), json(sd8.packSeries(d)))!
    expect([back.person, back.ids, back.settings]).toEqual([d.person, d.ids, d.settings])
    expect(back.catalog.people.map((p) => p.name)).toEqual(['阿絮'])
    expect(sd8.assembleSeries(worldView(), back).entries).toEqual(sd8.assembleSeries(worldView(), d).entries)
  })

  it('SD-7 存的草稿（沒有新的人物、ids 沒有 person 那一格）讀得到；形狀不對的不收', () => {
    const old = json(sd8.packSeries({ ...written(), ids: { series: 's', items: {}, leads: {} } })) as Rec
    expect(sd8.unpackSeries(worldView(), old)).toMatchObject({ person: null, ids: { series: 's', items: {}, leads: {} } })
    expect(sd8.unpackSeries(worldView(), { ...old, ids: { series: 's', items: {}, leads: {}, person: 3 } })).toBeNull()
  })
})

describe('不變式 4942：起始裝備候選有武器與構裝，寫法和內建的夥伴一樣', () => {
  it('武器（設計圖）、衣物、構裝都在，各寫是哪一種；人物階段的請求看得到', async () => {
    const kit = start().catalog.kit
    expect(kit).toContainEqual(expect.objectContaining({ id: 'wpn_m1_issue_pistol', note: expect.stringContaining('武器') }))
    expect(kit).toContainEqual(expect.objectContaining({ id: 'cs_starter_pistol_1', note: expect.stringContaining('構裝') }))
    expect(kit).toContainEqual(expect.objectContaining({ id: 'wear_alley_hoodie', note: expect.stringContaining('衣物') }))
    expect(kit.every((r) => r.name !== '' && r.note !== '')).toBe(true)
    const { fake, game } = newGame()
    await sd8.runSeriesPerson(game, worldView(), start())
    expect(sectionOf(fake.requests[0]!, 'catalog')).toMatch(/wpn_m1_issue_pistol .+（武器）/)
  })
})

describe('不變式 4943：大綱調順序、設定還缺什麼都由引擎算', () => {
  it('調順序：只換大綱上的位置，超過頭尾不動，沒有一件要重寫', () => {
    const d = written()
    const keys = (x: SeriesDesign): string[] => x.plan!.items.map((i) => i.key)
    expect(keys(sd8.editPlan(frozen(d), { op: 'move', key: 'find', by: -1 })).slice(0, 2)).toEqual(['find', 'meet'])
    expect(keys(sd8.editPlan(frozen(d), { op: 'move', key: 'find', by: 1 })).slice(1, 3)).toEqual(['thanks', 'find'])
    for (const e of [{ op: 'move', key: 'meet', by: -1 }, { op: 'move', key: 'shop', by: 1 }, { op: 'move', key: '沒有', by: 1 }] as const) expect(keys(sd8.editPlan(frozen(d), e))).toEqual(keys(d))
    expect(sd8.editPlan(frozen(d), { op: 'move', key: 'find', by: 1 }).stale).toEqual({})
  })

  it('需求那幾格：引擎說還缺什麼；玩家寫的需求不看內容', () => {
    const of = (o: Partial<SeriesSettings>, adult?: boolean): string => sd8.seriesSettingsProblems(worldView(), { ...NEW, ...o }, adult).join('')
    expect(of({})).toBe('')
    expect(of({ request: ' ' })).toContain('需求')
    expect(of({ districts: [] })).toContain('區')
    expect(of({ quests: 0, events: 0 })).toContain('至少要有一件')
    expect(of({}, true)).toContain('題材標籤')
    expect(of({ tags: ['female_partner'] }, true)).toBe('')
  })

  it('主要的人：沒選、查不到、新的還沒寫、寫了不合格，各說一句中文；同名只提醒', () => {
    const of = (d: SeriesDesign): string[] => sd8.seriesPersonProblems(worldView(), d.settings, d.person)
    expect(of(start({ person: '' })).join()).toContain('主要的人')
    expect(of(start({ person: 'npc_gone' })).join()).toContain('npc_gone')
    expect(of(start({ person: HEBO }))).toEqual([])
    expect(of(start()).join()).toContain('新的人')
    const d = withPerson()
    expect(of(d)).toEqual([])
    const bad = of({ ...d, person: { ...AHSU, age: 17, name: '', haunts: [{ block: '', facility: '', time: [] }] } })
    expect(bad.join()).toMatch(/年齡.*18/)
    expect(bad.join()).toContain('名字')
    expect(bad.join()).toContain('出沒地點第 1 處')
    expect(bad.join('').replace(/npc_\w+/g, '')).not.toMatch(/[a-z]{3,}/)
    // 住處不在這次選的區裡也可以：他還是世界裡的人
    expect(of({ ...d, settings: { ...d.settings, districts: ['oldport'] } })).toEqual([])
    expect(sd8.seriesPersonNotes(worldView(), d)).toEqual([])
    expect(sd8.seriesPersonNotes(worldView(), { ...d, person: { ...AHSU, name: '何伯' } })).toHaveLength(1)
    // 選了成人之後才有的那一格：缺了不算錯，寫了、後來取消成人也不算
    expect(of({ ...d, settings: { ...d.settings, tags: ['female_partner'] } })).toEqual([])
    expect(of({ ...d, person: { ...AHSU, adult_notes: '她喜歡慢一點。' } })).toEqual([])
  })
})
