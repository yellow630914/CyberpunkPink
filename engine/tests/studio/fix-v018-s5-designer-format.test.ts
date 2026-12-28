// v0.1.8 S5（使用者 2026-12-28「都照建議」；dev/work/triage-sd9.md 乙 5、丙 2、3）：兩個設計師的格式補強。
//   重寫附上一版與「想怎麼改」；好感怎麼加的參考；事件的「先不要」；事件與任務點的時段；任務點的「全部／任一」；編輯器提醒走不到的失敗結局。

import { describe, expect, it } from 'vitest'
import { FakeProvider, checkEntryQuick, checkWorld, sectionOf } from '../../src'
import type { AiRequest, ContentEntry, DesignerOutline, SeriesEventDraft, SeriesPlan, SeriesPlanItem } from '../../src'
import { checkOutline } from '../../src/shell/ai/questDesigner'
import type { DesignerBeat, DesignerFacilityRow } from '../../src/shell/ai/questDesigner'
import { SERIES_DESIGNER_TASK, checkSeriesEvents, checkSeriesPlan } from '../../src/shell/ai/seriesDesigner'
import { assembleQuest, designerProblems, packDraft, emptyDesignerForm, runOutline, runRest, startDesign, unpackDraft } from '../../src/studio/designer'
import { chooseOption, eventView } from '../../src/features/director'
import { openNode } from '../../src/features/quest/run'
import { buildView } from '../../src'
import { makeGame, makePack } from '../../src/testkit'
import { FIELD_TABLES } from '../../data/schemas'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { AHSU, HEBO, PACK, PLAN, SETTINGS, eventDraft, json, planItem, playSeries, questDesign, questSettings, sd6, visit, withPerson, worldCtx, worldView, written } from '../helpers/series-design'
import { closeEvents as closed, commitChanges as commit0 } from '../helpers/0cs-pack'

type Rec = Record<string, any>
const commit = (g: ReturnType<typeof playSeries>, changes: unknown[]): void => { commit0(g, changes as never) }
const WISH = '結局改成兩個人一起離開；他再兇一點。<b>原樣</b>'
const newGame = (byTask: Record<string, unknown[]> = {}) => {
  const fake = new FakeProvider({ byTask } as never)
  return { fake, game: makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game }
}
const systemOf = (r: AiRequest): string => JSON.stringify(r.system)
const read = (r: AiRequest, tag: string): any => { const t = sectionOf(r, tag); return t === null || t === undefined ? undefined : JSON.parse(t) }
const RULE = '<last> 是上一版'

describe('不變式 5038：重寫的請求附上一版與玩家寫的「想怎麼改」；第一次寫與回送都沒有', () => {
  it('任務：大綱、任務點、報酬三個階段都帶上一版；玩家寫的字一字不改；不寫就沒有那一段；不用 <draft>', async () => {
    const { fake, game } = newGame()
    const was = questDesign()
    const first = await runOutline(game, startDesign(worldView(), questSettings()))
    await runRest(game, worldCtx(), PACK, first)
    expect(fake.requests).toHaveLength(3)
    for (const r of fake.requests) expect([sectionOf(r, 'last') ?? null, sectionOf(r, 'wish') ?? null, systemOf(r).includes(RULE)]).toEqual([null, null, false])

    fake.requests.length = 0
    await runOutline(game, startDesign(worldView(), questSettings()), { rewrite: { wish: WISH, last: was } })
    await runRest(game, worldCtx(), PACK, was, { rewrite: { wish: '  ' } })
    const [outline, nodes, rewards] = fake.requests as [AiRequest, AiRequest, AiRequest]
    expect(sectionOf(outline, 'wish')).toBe(WISH)
    expect(read(outline, 'last')).toEqual(was.outline)
    expect([read(nodes, 'last'), sectionOf(nodes, 'wish') ?? null]).toEqual([was.nodes, null])
    // 選項變了，上一版的報酬只帶對得上的那幾格
    expect(read(rewards, 'last').length).toBeGreaterThan(0)
    for (const r of [outline, nodes, rewards]) {
      expect(systemOf(r)).toContain(RULE)
      expect(sectionOf(r, 'draft') ?? null).toBeNull()
    }
  })

  it('系列：人物、大綱、事件、任務都一樣；還沒寫過的那一件沒有上一版', async () => {
    const { fake, game } = newGame()
    const d = written()
    await sd6.runSeriesPlan(game, d, { wish: WISH })
    await sd6.runItems(game, worldCtx(), PACK, d, ['find', 'meet'], { wish: WISH })
    await sd6.runSeriesPerson(game, worldView(), withPerson(), null, { wish: WISH })
    const [plan, outline, nodes, rewards, event, person] = fake.requests as AiRequest[]
    expect(read(plan!, 'last')).toEqual(PLAN)
    expect(read(outline!, 'last')).toEqual(d.quests.find!.outline)
    expect(read(event!, 'last')).toEqual([d.events.meet])
    expect(read(person!, 'last')).toMatchObject({ name: AHSU.name })
    for (const r of [plan, outline, nodes, rewards, event, person]) expect(sectionOf(r!, 'wish')).toBe(WISH)

    fake.requests.length = 0
    const blank = { ...d, events: {} }
    await sd6.runItems(game, worldCtx(), PACK, blank, ['meet'])
    expect([sectionOf(fake.requests[0]!, 'last') ?? null, systemOf(fake.requests[0]!).includes(RULE)]).toEqual([null, false])
  })

  it('大綱沒過世界的檢查再送一次時只帶 <draft>', async () => {
    const net = worldView().kinds.block!.find((b) => typeof (b.layers.at(-1)!.entry as Rec).net_zone === 'string')!
    const district = String((net.layers.at(-1)!.entry as Rec).district)
    const settings = { ...SETTINGS, districts: [district] }
    const bad: SeriesPlan = { ...json(PLAN), items: [planItem('meet', 'event', { block: net.id })] }
    const { fake, game } = newGame({ [SERIES_DESIGNER_TASK]: [{ json: bad }] })
    await sd6.runSeriesPlan(game, { ...sd6.startSeries(worldView(), settings), plan: json(PLAN) }, { wish: WISH })
    expect(fake.requests.map((r) => ['last', 'wish', 'draft'].map((t) => (sectionOf(r, t) ?? null) !== null))).toEqual([[true, true, false], [false, false, true]])
  })
})

describe('不變式 5039：系列大綱的請求帶好感怎麼加，數字照世界現在的規則', () => {
  const catalogText = async (packs: ReturnType<typeof makePack>[]): Promise<string> => {
    const { fake, game } = newGame()
    await sd6.runSeriesPlan(game, sd6.startSeries(buildView({ ...worldCtx(), packs } as never), SETTINGS))
    return sectionOf(fake.requests[0]!, 'catalog')!
  }
  it('正式的規則；玩家的包改了規則就跟著變；沒有寫的那一種不列', async () => {
    const rule = worldView().kinds.npc_interact_rule!.find((e) => e.id === 'default')!.layers.at(-1)!.entry as Rec
    const top = Math.max(...rule.gift.tiers.map((t: number[]) => t[1])) + rule.gift.liked
    expect(await catalogText([])).toContain(`聊天 +${rule.chat.success}（一天一次）、送禮 +${rule.gift.tiers[0][1]}～+${top}（一天一次，看價值與喜好）、誘惑成功 +${rule.seduce.success}。`)
    const mine = await catalogText([makePack('player', { npc_interact_rule: [{ id: 'default', name: '改過的', chat: { ...rule.chat, success: 7 } }] } as never, { id: 'other' })])
    expect(mine).toContain('好感的參考：聊天 +7（一天一次）。')
  })
})

describe('不變式 5040：事件的「先不要」選了等於還沒遇過，但不會馬上又跳出來', () => {
  const LATER = { text: '先不要', check: { skill: '', dc: 0 }, success: [], fail: [], later: true }
  const withLater = (o: Partial<SeriesEventDraft> = {}): SeriesEventDraft => { const e = eventDraft('meet', o); return { ...e, options: [e.options[0]!, LATER] } }
  const input = (plan: SeriesPlan, keys = ['meet']) => ({ stage: 'events' as const, settings: SETTINGS, catalog: sd6.seriesCatalog(worldView(), SETTINGS), plan, keys, quests: [] })
  const errorsOf = (e: SeriesEventDraft, plan = PLAN): string => { const r = checkSeriesEvents({ events: [e] }, input(plan, [e.key])); return r.ok ? '' : r.errors.join('\n') }

  it('檢查：最多一個、不能只有它、不帶檢定與效果、線索那一件不能有；舊的稿沒有這一格照收', () => {
    expect(errorsOf(withLater())).toBe('')
    expect(errorsOf(eventDraft('meet'))).toBe('')
    expect(errorsOf({ ...withLater(), options: [LATER, { ...LATER, text: '改天' }] })).toContain('最多一個')
    expect(errorsOf({ ...withLater(), options: [LATER] })).toContain('不能只有')
    expect(errorsOf({ ...withLater(), options: [eventDraft('meet').options[1]!, { ...LATER, success: [{ kind: 'cash', who: '', amount: 5, item: '', qty: 0 }] }] })).toContain('先不要')
    expect(errorsOf({ ...withLater({ hint: '有人看過他。' }), key: 'old' })).toContain('一次機會')
  })

  it('接線：不立旗標、不揭線索；選了之後當天再走過去不會再跳，隔幾天還會遇到，後面那幾件沒開', () => {
    const d = { ...written(), events: { ...written().events, meet: withLater() } }
    const { entries, ids } = sd6.assembleSeries(worldView(), d)
    const event = entries.find((e) => e.key === 'meet')!.entry as Rec
    expect(event.options[1]).toEqual({ id: 'o2', text: '先不要', outcomes: { any: [] } })
    const g = playSeries(entries)
    const id = ids.items.meet!
    expect(visit(g, 'street')).toBe(id)
    g.commit(chooseOption(g.k, g.state, 'o2'))
    expect(Object.keys(g.state.flags).filter((k) => k.startsWith('s:'))).toEqual([])
    commit(g, [{ op: 'location', to: { district: 'hive', block: 'b_hive_tower4' } }])
    for (let i = 0; i < 6; i++) { expect(visit(g, 'street')).not.toBe(id); closed(g) }
    let again = false
    for (let day = 0; day < 20 && !again; day++) {
      commit(g, [{ op: 'time', minutes: 1440 }]); closed(g)
      again = visit(g, 'street') === id
      if (again) { expect(day).toBeGreaterThan(0); expect(eventView(g.k, g.state)!.options.map((o: Rec) => o.id)).toContain('o1') } else closed(g)
    }
    expect(again).toBe(true)
  })

  it('接在失敗之後：先不要那一格留著的檢定不算', () => {
    const d = written()
    d.events.meet = { ...withLater(), options: [{ ...eventDraft('meet').options[1]! }, { ...LATER, check: { skill: 'negotiate', dc: 13 } }] }
    expect(sd6.planProblems(d).join()).toContain('麵攤的閒話')
  })
})

/** 蜂巢裡第一間不是全天開的店，與它不開的一個時段。 */
const SHOP = (() => {
  for (const b of sd6.seriesCatalog(worldView(), SETTINGS).blocks) for (const f of b.facilities as DesignerFacilityRow[]) {
    const shut = (['late', 'dawn', 'prime', 'morning', 'noon', 'afternoon'] as const).find((s) => f.open && !f.open.includes(s))
    if (shut) return { block: b.id, facility: f.id, name: f.name, open: f.open!, shut }
  }
  throw new Error('蜂巢沒有限營業時間的店')
})()

describe('不變式 5041：事件與任務點可以限時段；和那間店的營業時間沒有重疊就是問題', () => {
  const plan = (o: Partial<SeriesPlanItem>, kind: 'event' | 'quest' = 'event'): SeriesPlan => ({ ...json(PLAN), items: [planItem('meet', kind, o)] })
  const planErrors = (p: SeriesPlan): string => { const r = checkSeriesPlan(p, { stage: 'plan', settings: SETTINGS, catalog: sd6.seriesCatalog(worldView(), SETTINGS) }); return r.ok ? '' : r.errors.join('\n') }
  const beat = (key: string, o: Partial<DesignerBeat> = {}): DesignerBeat => ({ key, title: key, kind: 'story', at: { where: '', id: '', facility: '', floor: 0 }, who: [], after: [], gist: '', ...o })
  const outline = (beats: DesignerBeat[]): DesignerOutline => ({ ...json(questDesign().outline!), beats })
  const outlineErrors = (o: DesignerOutline): string => { const d = startDesign(worldView(), questSettings()); const r = checkOutline(o, { stage: 'outline', settings: d.settings, catalog: d.catalog }); return r.ok ? '' : r.errors.join('\n') }
  const inShop = { where: 'block' as const, id: SHOP.block, facility: SHOP.facility, floor: 0 }

  it('事件的檢查：重疊一個就行；完全不重疊說得出哪一間店；任務與線索不能限；舊的稿沒有這一格照收', () => {
    const at = { moment: 'facility' as const, block: SHOP.block, facility: SHOP.facility }
    expect(planErrors(plan({ ...at, time: [SHOP.shut, SHOP.open[0]!] }))).toBe('')
    expect(planErrors(plan({ ...at, time: [SHOP.shut] }))).toContain(SHOP.name)
    expect(planErrors(plan(at))).toBe('')
    expect(planErrors(plan({ time: ['noonish' as never] }))).toContain('noonish')
    expect(planErrors(plan({ time: ['noon'] }, 'quest'))).toContain('不限時段')
    const lead = { ...json(PLAN), items: json(PLAN).items.map((x) => (x.key === 'old' ? { ...x, time: ['noon' as const] } : x)) }
    expect(planErrors(lead)).toContain('一次機會')
    // 玩家改出來的：寫標題與中文欄位名
    const mine = { ...written(), plan: plan({ ...at, title: '打烊的店', time: [SHOP.shut] }) }
    expect(sd6.planProblems(mine).join()).toMatch(/「打烊的店」.*時段.*沒有重疊/)
  })

  it('任務點的檢查：沒寫地點、沿用前一點的也看得到', () => {
    expect(outlineErrors(outline([beat('a', { at: inShop, time: [SHOP.shut, SHOP.open[0]!] }), beat('b', { after: ['a'] })]))).toBe('')
    const bad = outlineErrors(outline([beat('a', { at: inShop }), beat('b', { after: ['a'], time: [SHOP.shut] })]))
    expect(bad).toContain('任務點 b（beats[1]）的 time')
    expect(bad).toContain(SHOP.name)
  })

  it('事件的接線：不在那個時段遇不到，到了才遇到', () => {
    const d = { ...written(), plan: { ...json(PLAN), items: json(PLAN).items.map((x) => (x.key === 'meet' ? { ...x, time: ['prime' as const] } : x)) } }
    const { entries, ids } = sd6.assembleSeries(worldView(), d)
    expect((entries.find((e) => e.key === 'meet')!.entry as Rec).when).toEqual({ time: ['prime'] })
    const g = playSeries(entries)
    const toHour = (h: number): void => { commit(g, [{ op: 'time', minutes: ((h * 60 - (g.state.time.hour * 60 + g.state.time.minute)) + 1440) % 1440 || 1440 }]); closed(g) }
    toHour(12)
    expect(visit(g, 'street')).not.toBe(ids.items.meet)
    closed(g)
    toHour(20)
    expect(visit(g, 'street')).toBe(ids.items.meet)
  })

  it('任務點的接線：引擎現有的時段條件，沒到時開不了、說得出要等什麼；六個都勾等於不限', () => {
    const q = questDesign()
    const build = (time: string[]) => { const o = json(q.outline!); o.beats[0]!.time = time as never; return assembleQuest({ settings: q.settings, outline: o, nodes: q.nodes!, rewards: q.rewards! }, new Set()) as Rec }
    expect(build(['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']).nodes[0].requires).toBeUndefined()
    const quest = build(['late'])
    expect(quest.nodes[0].requires).toEqual({ time: { segment: ['late'] } })
    expect(designerProblems(worldCtx(), PACK, quest as never, q)).toEqual([])
    const g = playSeries([{ kind: 'quest', key: null, entry: quest as never }])
    commit(g, [{ op: 'map.at', to: null }, { op: 'location', to: { district: 'hive', block: 'b_hive_atrium' } }])
    for (const e of g.k.effects.resolve([{ kind: 'start_quest', id: quest.id }] as never, { state: g.state } as never).changes) commit(g, [e])
    expect(() => openNode(g.k, g.state, quest.id, '1')).toThrow(/深夜/)
  })

  it('兩個請求：大綱階段給時段是幾點；給 AI 的 <plan>、<series> 寫限哪個時段；沒限的不多寫字', async () => {
    const { fake, game } = newGame()
    const d = { ...written(), plan: { ...json(PLAN), items: json(PLAN).items.map((x) => (x.key === 'meet' ? { ...x, time: ['dawn' as const] } : x)) } }
    await sd6.runItems(game, worldCtx(), PACK, d, ['meet'])
    expect(sectionOf(fake.requests[0]!, 'plan')).toContain('只在清晨')
    expect(sectionOf(fake.requests[0]!, 'plan')!.match(/只在/g)).toHaveLength(1)
    const o = await runOutline(game, startDesign(worldView(), questSettings()))
    expect(sectionOf(fake.requests[1]!, 'catalog')).toContain('時段：\ndawn 清晨 ')
    await runRest(game, worldCtx(), PACK, o)
    expect(sectionOf(fake.requests[2]!, 'outline')).not.toMatch(/"time"|"need"/)
  })
})

describe('不變式 5042：任務點接在好幾點後面時可以選全部做完或任一個', () => {
  it('任一個接 flags_any，全部（或舊的稿）接 flags；只有一點時一樣', () => {
    const q = questDesign()
    const no = { attr: '', skill: '', dc: 0 }, side = { text: '', check: no, fight: { foes: [], defeat: '' }, success: '好。', fail: '', ends: '', fail_ends: '', options: [] }
    const b = (key: string, after: string[], need?: 'all' | 'any'): DesignerBeat => ({ key, title: key, kind: 'story', at: { where: '', id: '', facility: '', floor: 0 }, who: [HEBO], after, gist: '', ...(need ? { need } : {}) })
    const build = (need?: 'all' | 'any', after = ['a', 'b']) => (assembleQuest({
      settings: q.settings, outline: { ...q.outline!, beats: [b('a', []), b('b', []), b('c', after, need)] }, nodes: ['a', 'b', 'c'].map((key) => ({ key, ...side })), rewards: [],
    }, new Set()) as Rec)
    const flags = build().nodes[2].requires.flags as string[]
    expect(flags).toHaveLength(2)
    expect(build('all').nodes[2].requires).toEqual({ flags })
    expect(build('any').nodes[2].requires).toEqual({ flags_any: flags })
    expect(Object.keys(build('any', ['a']).nodes[2].requires)).toEqual(['flags'])
    expect(designerProblems(worldCtx(), PACK, build('any') as never, q).filter((p) => p.problem.level === 'error')).toEqual([])
  })
})

describe('不變式 5043：編輯器對走不到的失敗結局只提醒，和 AI 的稿同一個判斷', () => {
  const table = FIELD_TABLES.quest!
  const dead = (q: unknown) => checkEntryQuick(table, q).filter((p) => p.code === 'dead_fail')
  const base = (): Rec => ({ id: 'oth_x', title: '試', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: '一', kind: 'check', check: { skill: 'negotiate', dc: 13 }, success: { complete: 'done' }, fail: { complete: 'lost' } }], endings: [{ id: 'done', title: '成' }, { id: 'lost', title: '敗', failed: true }] })

  it('內建的任務一條都沒有', () => {
    const quests = worldView().kinds.quest!
    expect(quests.length).toBeGreaterThan(100)
    expect(quests.flatMap((e) => dead(e.layers.at(-1)!.entry).map((p) => `${e.id} ${p.msg}`))).toEqual([])
  })

  it('改掉失敗的去處就提醒，不算錯；沒有會失敗的動作，寫了 fail 也走不到；別的走法（追加的結果、分版本、期限）都算走得到', () => {
    expect(dead(base())).toEqual([])
    const cut = base(); delete cut.nodes[0].fail.complete
    expect(dead(cut)).toMatchObject([{ level: 'warning', path: 'endings[1]', msg: '失敗的結局「敗」沒有任何任務點走得到。' }])
    const calm = base(); calm.nodes[0].kind = 'story'; delete calm.nodes[0].check
    expect(dead(calm)).toHaveLength(1)
    for (const add of [{ extra: [{ complete: 'lost' }] }, { variants: [{ id: 'v', commission: 'c', ending: 'lost' }] }, { deadline: { hours: 5, complete: 'lost' } }, { kind: 'opinion', opinion: {}, fail: { complete: 'lost' } }]) {
      expect(dead({ ...cut, nodes: [{ ...cut.nodes[0], ...add }] }), JSON.stringify(add)).toEqual([])
    }
  })

  it('存進包裡的那一筆在編輯器看得到；AI 的稿只列一次', () => {
    const q = questDesign(), bad = json(q)
    bad.nodes![0]!.options[1]!.ends = 'done'
    const quest = assembleQuest({ settings: bad.settings, outline: bad.outline!, nodes: bad.nodes!, rewards: bad.rewards! }, new Set())
    const packs = [makePack('player', { quest: [quest] } as never, { id: PACK })]
    expect(checkWorld({ ...worldCtx(), packs }, { schema: [PACK], trial: false }).problems.filter((p) => p.code === 'dead_fail')).toMatchObject([{ kind: 'quest', id: quest.id, pack: PACK }])
    expect(designerProblems(worldCtx(), PACK, quest as ContentEntry, bad).map((p) => p.shown).filter((s) => s.includes('沒找到'))).toHaveLength(1)
    const s = { ...written(), quests: { find: bad } }
    expect(sd6.checkSeries(worldCtx(), PACK, s).problems.filter((p) => p.shown.includes('沒找到'))).toHaveLength(1)
  })
})

describe('不變式 5044：敵人清單寫的等級就是在選的區裡打起來的等級', () => {
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
  const catalogOf = (districts: string[]) => startDesign(worldView(), { ...questSettings(), districts }).catalog
  const districts = worldView().kinds.district!.map((e) => e.layers.at(-1)!.entry as Rec)
  const foes = new Map(worldView().kinds.enemy!.map((e) => [e.id, e.layers.at(-1)!.entry as Rec]))
  const range = (id: string): [number, number] => { const e = foes.get(id)!; return e.grades ?? range(e.base) }
  it('一個區：組裝後的敵人（壓低的看 foes.grade，其他夾在自己的範圍裡）和清單寫的一樣', () => {
    let pressed = 0
    for (const d of districts.filter((x) => typeof x.grade === 'number')) {
      const cat = catalogOf([d.id])
      for (const foe of cat.enemies) {
        const o: DesignerOutline = { ...json(questDesign().outline!), beats: [{ key: 'a', title: 'a', kind: 'combat', at: { where: '', id: '', facility: '', floor: 0 }, who: [], after: [], gist: '' }] }
        const no = { attr: '', skill: '', dc: 0 }
        const node = { key: 'a', text: '', check: no, fight: { foes: [{ en: foe.id, n: 1 }], defeat: '' }, options: [], success: '好。', fail: '', ends: '', fail_ends: '' }
        const out = assembleQuest({ settings: { ...questSettings(), districts: [d.id] }, outline: o, nodes: [node], rewards: [], catalog: cat }, new Set()) as Rec
        const written = out.nodes[0].combat.foes[0].grade as number | undefined
        const [lo, hi] = range(foe.id), real = written ?? Math.min(hi, Math.max(lo, d.grade))
        if (written !== undefined) pressed++
        expect(foe.note, `${d.id} ${foe.id}`).toMatch(new RegExp(`(^|，)${ROMAN[real]} 級`))
      }
    }
    expect(pressed).toBeGreaterThan(0)
  })
  it('選了等級不同的兩區：寫最低到最高', () => {
    const low = districts.find((d) => d.grade === 1)!, high = districts.find((d) => d.grade > 1)!
    const notes = catalogOf([low.id, high.id]).enemies.map((e) => e.note)
    expect(notes.filter((n) => !/(^|，)I(～| 級)/.test(n))).toEqual([]) // 在 I 級那一區遇到就是 I 級
    expect(notes.some((n) => n.includes(`I～${ROMAN[high.grade]} 級`))).toBe(true)
  })
})

describe('不變式 5045：寫失敗結局的階段都讀得到打輸會先接戰敗事件，一份請求只寫一次', () => {
  it('任務的大綱、任務點，系列的大綱', async () => {
    const { fake, game } = newGame()
    await runRest(game, worldCtx(), PACK, await runOutline(game, startDesign(worldView(), questSettings())))
    await sd6.runSeriesPlan(game, sd6.startSeries(worldView(), SETTINGS))
    const [outline, nodes, , plan] = fake.requests as AiRequest[]
    for (const r of [outline, nodes, plan]) expect(systemOf(r!).match(/打輸/g)).toHaveLength(1)
  })
})

describe('不變式 5046：大綱用到、玩家沒點名的人，後面的請求也有他的性別、年齡與說明', () => {
  const npc = (id: string): Rec => worldView().kinds.npc!.find((e) => e.id === id)!.layers.at(-1)!.entry as Rec
  it('任務點與報酬、系列的事件；大綱那一次還沒有；點名的人不重複列', async () => {
    const { fake, game } = newGame()
    const o = json(questDesign().outline!)
    o.beats[0]!.who = [HEBO, 'npc_lian']
    const lian = npc('npc_lian')
    const line = new RegExp(`大綱裡的其他人：\nnpc_lian ${lian.name}（.*${lian.age} 歲；`)
    await runOutline(game, startDesign(worldView(), questSettings()))
    await runRest(game, worldCtx(), PACK, { ...questDesign(), outline: o })
    await sd6.runItems(game, worldCtx(), PACK, written(), ['shop'])
    const [outline, ...rest] = fake.requests.map((r) => sectionOf(r, 'people')!)
    expect(outline).not.toContain('npc_lian')
    expect(rest).toHaveLength(3)
    for (const x of rest) { expect(x).toMatch(line); expect(x.match(/^npc_hebo/gm)).toHaveLength(1) }
  })
})

describe('不變式 5047：S5 之前存的草稿照樣讀得進來', () => {
  it('沒有新格子的任務與系列草稿；新格子存了讀回來一樣；型別不對的不收', () => {
    const raw = json(sd6.packSeries(written())) as Rec
    expect(JSON.stringify(raw)).not.toMatch(/"later"|"need"/)
    expect(sd6.unpackSeries(worldView(), raw)?.plan).toEqual(PLAN)
    const neu = json(raw)
    neu.plan.items[0].time = ['dawn']; neu.events.meet.options[2].later = true
    const back = sd6.unpackSeries(worldView(), neu)!
    expect([back.plan!.items[0]!.time, back.events.meet!.options[2]!.later]).toEqual([['dawn'], true])
    neu.plan.items[0].time = 'dawn'
    expect(sd6.unpackSeries(worldView(), neu)).toBeNull()

    const q = questDesign(), old = json(packDraft(emptyDesignerForm(), q)) as Rec
    expect(unpackDraft(worldView(), old)?.design?.outline).toEqual(q.outline)
    old.design.outline.beats[0].time = ['late']; old.design.outline.beats[0].need = 'any'
    expect(unpackDraft(worldView(), old)?.design?.outline?.beats[0]).toMatchObject({ time: ['late'], need: 'any' })
  })
})
