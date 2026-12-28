// SD-4（dev/work/quest-designer-v2.md 第 3 節；dev/adr/0141）：外殼的系列設計師 series_designer，與任務設計師的 series 那一格、<input> 瘦身。
//
// fixtures/designer/quest-designer-v1.json 是第一版（SD-4 之前）的程式組出來的請求：九種輸入的 user 訊息（<input> 除外）、照階段送的規則、輸出格式。
// 「區」那一行後來補了等級（以前規則叫 AI 照等級訂難度，請求卻沒寫）；v0.1.8 S2 任務點多一組大綱用到的地點，成人那一段只在任務點送，樣本跟著改；S4 改了 combat 那一句與敵人那一組的組名；
// S5 大綱多了時段與「全部／任一」（規則、格式、目錄的「時段」組），打輸的那句搬到共用規則；其餘一字不動。
// 第一版的規則之後有意改字時，連同那一份一起改。全部用假的服務商與測試自帶的小目錄。

import { describe, expect, it } from 'vitest'
import v1 from '../fixtures/designer/quest-designer-v1.json'
import { promptSampleProblems, SERIES_DESIGNER_RULES, FakeProvider, SERIES_DESIGNER_CHAIN, SERIES_DESIGNER_TASK, checkSeriesEvents, checkSeriesPerson, checkSeriesPlan, goodReply, inputOf, optionCost, outputSchemaProblems, promptTree, promptsCtx, questDesignerSchema, sectionOf, seriesBrief, seriesDesignerSchema, seriesPlanText } from '../../src'
import type { AiRequest, QuestDesignerInput, SeriesCatalog, SeriesDesignerInput, SeriesEventDraft, SeriesEventsInput, SeriesPerson, SeriesPersonInput, SeriesPlan, SeriesPlanInput, SeriesPlanItem, SeriesQuestBrief, SeriesSettings } from '../../src'
import { makeGame } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES } from '../../data/prompts'
import REAL from '../../packs/base/pack.json'

type Rec = Record<string, any>
type Check = { ok: true; value: unknown } | { ok: false; errors: string[] }
const errorsOf = (r: Check): string[] => (r.ok ? [] : r.errors)

const row = (id: string, name: string, note = '') => ({ id, name, note })
const CATALOG: SeriesCatalog = {
  districts: [row('hive', '蜂巢', '等級 1')],
  blocks: [
    { ...row('b_hive_atrium', '天井市場'), district: 'hive', facilities: [row('F1', '阿蓮雜貨'), row('F7', '牆報板')] },
    { ...row('b_hive_tower4', '四號塔'), district: 'hive', facilities: [] },
  ],
  sites: [], npcs: [row('npc_hebo', '何伯', '樓長'), row('npc_lian', '阿蓮')], people: [{ id: 'npc_hebo', name: '何伯', text: '說明：四號塔的樓長' }],
  factions: [row('nora', '野貓')], attrs: [], skills: [row('investigate', '調查'), row('negotiate', '交涉')], enemies: [], defeats: [], items: [row('it_medgel_1', '醫療凝膠')], boardTextMax: 40,
  paths: [row('gunner', '槍手'), row('pilot', '機師'), row('medic', '改造師'), row('idol', '偶像')], kit: [row('wear_hoodie', '連帽T')],
}
const SETTINGS: SeriesSettings = { request: '替何伯做一個小系列。\n第二行  <b>{{city}}</b>', districts: ['hive'], person: 'npc_hebo', quests: 1, events: 3, tags: [] }
const ADULT: SeriesSettings = { ...SETTINGS, tags: ['female_partner'] }
const item = (key: string, kind: 'quest' | 'event', o: Partial<SeriesPlanItem> = {}): SeriesPlanItem =>
  ({ key, kind, title: `標題${key}`, gist: `${key}的說明。`, moment: kind === 'event' ? 'street' : '', block: kind === 'event' ? 'b_hive_atrium' : '', facility: '', after: [], on: 'any', affinity: 0, who: [], ...o })
const PLAN: SeriesPlan = {
  title: '樓長的信', summary: '何伯在等一封信。', slug: 'hebo_letter', items: [
    item('e1', 'event', { who: ['npc_hebo'] }), item('q1', 'quest', { after: ['e1'], affinity: 20 }),
    item('e2', 'event', { moment: 'home', block: '', after: ['q1'], on: 'good' }), item('e3', 'event', { moment: 'lead', facility: 'F1', after: ['q1'], on: 'bad' }),
  ],
}
const QUESTS: SeriesQuestBrief[] = [{ key: 'q1', title: '寄信的人', beats: [{ title: '舊信封', result: '郵局早就關了。' }], endings: [{ title: '找到了', summary: '他答應再寫一封。', failed: false }, { title: '沒找到', summary: '', failed: true }] }]
const personIn = (o: Partial<SeriesPersonInput> = {}): SeriesPersonInput => ({ stage: 'person', settings: { ...SETTINGS, person: '' }, catalog: { ...CATALOG, people: [] }, ...o })
const planIn = (o: Partial<SeriesPlanInput> = {}): SeriesPlanInput => ({ stage: 'plan', settings: SETTINGS, catalog: CATALOG, ...o })
const eventsIn = (o: Partial<SeriesEventsInput> = {}): SeriesEventsInput => ({ stage: 'events', settings: SETTINGS, catalog: CATALOG, plan: PLAN, keys: ['e1', 'e2', 'e3'], quests: QUESTS, ...o })
const INPUTS: Array<[string, SeriesDesignerInput]> = [
  ['person', personIn()], ['plan', planIn()], ['events', eventsIn()],
  ['person／成人', personIn({ settings: ADULT })], ['plan／成人', planIn({ settings: ADULT })], ['events／成人', eventsIn({ settings: ADULT })],
]
const { game } = makeGame({ fake: new FakeProvider() })
const adultOf = (i: { settings: { tags: string[] } }) => (i.settings.tags.length > 0 ? { adult: true } : {})
const preview = (i: SeriesDesignerInput) => game.prompts.preview(SERIES_DESIGNER_TASK, i, adultOf(i))
/** 假的服務商照這份輸入交的稿。 */
const fakeOf = <T,>(i: SeriesDesignerInput): T => goodReply({ ...preview(i).request, task: SERIES_DESIGNER_TASK } as AiRequest).json as T
const checkOf = (raw: unknown, i: SeriesDesignerInput): Check => (i.stage === 'person' ? checkSeriesPerson(raw, i) : i.stage === 'plan' ? checkSeriesPlan(raw, i) : checkSeriesEvents(raw, i))

describe('不變式 4900：沒給 series 時，任務設計師的請求和第一版一字不差；<input> 只留 stage、adult、keys', () => {
  const cut = (s: string): string => s.replace(/<input>[\s\S]*<\/input>/, '<input></input>')
  const requestOf = (input: QuestDesignerInput) => {
    const p = game.prompts.preview('quest_designer', input, { ...adultOf(input), ...(input.draft ? { previousError: ['大綱：少了一個結局。', '第二條。'] } : {}) })
    return { user: p.request.messages.map((m) => m.content).join('\n'), blocks: p.composed.blocks }
  }
  for (const c of v1.cases) {
    const input = c.input as unknown as QuestDesignerInput
    it(c.name, () => {
      for (const same of [input, { ...input, series: undefined }, { ...input, series: '' }, { ...input, series: ' \n' }] as QuestDesignerInput[]) {
        const r = requestOf(same)
        expect(cut(r.user)).toBe(c.user)
        const rules = r.blocks.filter((b) => b.id.startsWith('rules.'))
        expect(rules.map((b) => b.id)).toEqual(c.rules)
        for (const b of rules) expect(b.text, b.id).toBe((v1.rules as Rec)[b.id])
        expect(r.blocks.find((b) => b.id === 'output')!.text).toBe(c.output)
        expect(questDesignerSchema(same)).toEqual(c.schema)
        expect(JSON.parse(/<input>([\s\S]*)<\/input>/.exec(r.user)![1]!)).toEqual({ stage: input.stage, adult: input.settings.tags.length > 0, ...(input.stage === 'nodes' ? { keys: input.keys } : {}) })
      }
    })
    it(`${c.name}：給了 series 只多 <series> 那一段與它的規則，字原樣`, () => {
      const text = '系列「甲」：乙\n現在要寫的是第 1 件 {{city}}'
      const r = requestOf({ ...input, series: text } as QuestDesignerInput)
      expect(cut(r.user).replace(`<series>\n${text}\n</series>\n\n`, '')).toBe(c.user)
      expect(r.user.indexOf('</people>')).toBeLessThan(r.user.indexOf('<series>'))
      expect(r.blocks.filter((b) => b.id.startsWith('rules.')).map((b) => b.id).filter((id) => id !== 'rules.series')).toEqual(c.rules)
      expect(r.blocks.some((b) => b.id === 'rules.series')).toBe(true)
    })
  }
})

describe('不變式 4901：系列設計師登記成工具任務，還沒接畫面時 AI 工坊與模型設定都看不到', () => {
  it('登記的樣子', () => {
    expect(game.tasks.get(SERIES_DESIGNER_TASK)).toMatchObject({ owner: 'shell', group: 'tools', size: 'L', output: 'json', onExhausted: 'wait', retries: 2, unlisted: true })
    expect(SERIES_DESIGNER_CHAIN).toBe('designer')
  })
  it('promptsCtx 不列它；任務設計師的段落也不列 series', () => {
    const ctx = promptsCtx(game)
    expect(ctx.tasks.has(SERIES_DESIGNER_TASK)).toBe(false)
    expect(ctx.targets.has(SERIES_DESIGNER_TASK)).toBe(false)
    expect(promptTree(ctx).flatMap((g) => g.keys)).not.toContain(SERIES_DESIGNER_TASK)
    expect(ctx.tasks.get('quest_designer')!.sections).toEqual(['role', 'framework', 'outline', 'nodes', 'rewards', 'adult', 'rewrite', 'execution', 'negative'])
  })
})

describe('不變式 4902：系列設計師的請求與格式', () => {
  const tags = (user: string): string[] => [...user.matchAll(/^<(\w+)>$/gm)].map((m) => m[1]!)
  it('三個階段的段落與規則', () => {
    const want: Rec = {
      person: ['task', 'request', 'settings', 'catalog', 'input'], plan: ['task', 'request', 'settings', 'people', 'catalog', 'input'],
      events: ['task', 'request', 'settings', 'people', 'catalog', 'plan', 'quests', 'batch', 'input'],
    }
    for (const [name, input] of INPUTS) {
      const p = preview(input)
      const user = p.request.messages.map((m) => m.content).join('\n')
      expect(tags(user), name).toEqual(want[input.stage])
      expect(sectionOf(p.request, 'request'), name).toBe(input.settings.request)
      const adult = input.settings.tags.length > 0
      const rules = p.composed.blocks.filter((b) => b.id.startsWith('rules.')).map((b) => b.id.slice(6))
      expect(rules, name).toEqual(['role', 'framework', input.stage, ...(adult && input.stage === 'person' ? ['adult_person'] : adult && input.stage === 'events' ? ['adult'] : []), 'execution', 'negative'])
      expect(user.includes('題材標籤'), name).toBe(adult)
      expect(Object.keys(inputOf<Rec>(p.request)), name).toEqual(input.stage === 'plan' ? ['stage', 'adult', 'quests', 'events'] : ['stage', 'adult'])
    }
  })
  it('沒有寫好的任務時不送 <quests>；有上一稿時送 <draft>', () => {
    expect(sectionOf(preview(eventsIn({ quests: [] })).request, 'quests')).toBeNull()
    expect(JSON.parse(sectionOf(preview(planIn({ draft: PLAN })).request, 'draft')!)).toEqual(PLAN)
  })
  it('格式：全部必填、沒有聯集、id 不寫成 enum；成人的欄位只在選了標籤時有', () => {
    const optional = (s: Rec): string[] => [...Object.keys(s.properties ?? {}).filter((k) => !(s.required ?? []).includes(k)), ...Object.values(s.properties ?? {}).flatMap((x) => optional(x as Rec)), ...(s.items ? optional(s.items) : [])]
    for (const [name, input] of INPUTS) {
      const { schema } = seriesDesignerSchema(input)
      expect(outputSchemaProblems(schema), name).toEqual([])
      expect(optional(schema), name).toEqual([])
      const text = JSON.stringify(schema)
      expect(text, name).not.toMatch(/anyOf|b_hive|npc_|investigate/)
      expect(/adult_notes|"scene"/.test(text), name).toBe(input.settings.tags.length > 0 && input.stage !== 'plan')
    }
    expect(seriesDesignerSchema(null as never).name).toBe('submit_series_plan')
  })
  it('大綱的字：地點與人寫名字，不寫 id 與代號；seriesBrief 寫明現在是哪一件，沒有那一件是空字串', () => {
    expect(seriesPlanText(PLAN, CATALOG)).toBe([
      '系列「樓長的信」：何伯在等一封信。',
      '1. 事件「標題e1」：e1的說明。（在街上遇到；在天井市場；有何伯；一開始就能遇到）',
      '2. 任務「標題q1」：q1的說明。（接在「標題e1」之後；好感 20 以上）',
      '3. 事件「標題e2」：e2的說明。（在家裡遇到；接在「標題q1」成功之後）',
      '4. 事件「標題e3」：e3的說明。（照線索找過去才遇到；在天井市場的阿蓮雜貨；接在「標題q1」失敗之後）',
    ].join('\n'))
    expect(seriesBrief(PLAN, CATALOG, 'q1')).toBe(`${seriesPlanText(PLAN, CATALOG)}\n現在要寫的是第 2 件：任務「標題q1」。`)
    expect(seriesBrief(PLAN, CATALOG, 'nope')).toBe('')
  })
  it('這一批的每一行講要不要 hint、後面有沒有接在失敗之後的', () => {
    const plan = { ...PLAN, items: [PLAN.items[0]!, item('e4', 'event', { after: ['e1'], on: 'bad' }), PLAN.items[3]!] }
    expect(sectionOf(preview(eventsIn({ plan, keys: ['e1', 'e3'] })).request, 'batch')).toBe('e1：第 1 件「標題e1」（後面有一件接在失敗之後，要有帶檢定的選項）\ne3：第 3 件「標題e3」（要寫 hint）')
  })
})

describe('不變式 4903：假的服務商照請求裡的字交得出合格的稿（件數 0～3 與 0～6 的每一種、成人與否）', () => {
  it('三個階段', () => {
    for (const [name, input] of INPUTS) expect(errorsOf(checkOf(fakeOf(input), input)), name).toEqual([])
  })
  it('每一種件數', () => {
    for (let quests = 0; quests <= 3; quests++) for (let events = 0; events <= 6; events++) {
      if (quests + events === 0) continue
      const input = planIn({ settings: { ...SETTINGS, quests, events } })
      const plan = fakeOf<SeriesPlan>(input)
      expect(errorsOf(checkOf(plan, input)), `${quests}／${events}`).toEqual([])
      expect([plan.items.filter((x) => x.kind === 'quest').length, plan.items.filter((x) => x.kind === 'event').length]).toEqual([quests, events])
      const keys = plan.items.filter((x) => x.kind === 'event').map((x) => x.key)
      if (keys.length > 0) { const e = eventsIn({ plan, keys, quests: [] }); expect(errorsOf(checkOf(fakeOf(e), e)), `${quests}／${events} 的事件`).toEqual([]) }
    }
  })
  it('驗不過時帶著錯誤與同一份輸入重送，最多 2 次；AI 關著時交 null', async () => {
    const empty = { json: { title: '甲', summary: '', slug: 'x', items: [] } }
    const fake = new FakeProvider({ byTask: { [SERIES_DESIGNER_TASK]: [empty, empty] } })
    const g = makeGame({ fake }).game
    const out = await g.prompts.run(SERIES_DESIGNER_TASK, planIn(), { chain: SERIES_DESIGNER_CHAIN })
    expect(out.status).toBe('done')
    const reqs = fake.requestsFor(SERIES_DESIGNER_TASK)
    expect(reqs).toHaveLength(3)
    expect(reqs[1]!.meta.chain).toBe('designer')
    expect(sectionOf(reqs[1]!, 'previous_error')).toContain('至少要有一件')
    expect(game.tasks.get(SERIES_DESIGNER_TASK)!.fallback(planIn(), {} as never)).toBeNull()
  })
})

describe('不變式 4904：人物的檢查', () => {
  const good = (): SeriesPerson => fakeOf<SeriesPerson>(personIn())
  const bad: Array<[string, Rec, string]> = [
    ['名字空白', { name: ' ' }, 'name：要寫名字。'],
    ['代號', { slug: 'A-1' }, 'slug：只能用小寫英文、數字、底線（拿到 A-1）。'],
    ['性別', { gender: 'x' }, 'gender：要是 female、male、femboy、trans_f、futa 其中一個（拿到 x）。'],
    ['未滿 18', { age: 17 }, 'age：要是 18 以上的整數（拿到 17）。'],
    ['年齡不是整數', { age: 20.5 }, 'age：要是整數（拿到 20.5）。'],
    ['沒有住處', { home: '' }, 'home：要填住的街區。'],
    ['查不到住處', { home: 'b_hive_atrum' }, 'home：查不到街區 b_hive_atrum；可以用：b_hive_atrium（天井市場）、b_hive_tower4（四號塔）。'],
    ['路數太多', { paths: ['gunner', 'pilot', 'medic', 'idol'] }, 'paths：最多 3 個（拿到 4 個）。'],
    ['路數重複', { paths: ['gunner', 'gunner'] }, 'paths：gunner 重複了。'],
    ['裝備查不到', { kit: ['wear_x'] }, 'kit：查不到起始裝備 wear_x；可以用：wear_hoodie（連帽T）。'],
    ['沒有出沒的地方', { haunts: [] }, 'haunts：要有 1～4 處（拿到 0 處）。'],
    ['設施不在那個街區', { haunts: [{ block: 'b_hive_atrium', facility: 'F9', time: ['noon'] }] }, 'haunts[0].facility：查不到街區 b_hive_atrium 的設施 F9；可以用：F1（阿蓮雜貨）、F7（牆報板）。'],
    ['時段', { haunts: [{ block: 'b_hive_atrium', facility: '', time: ['night'] }] }, 'haunts[0].time：要是 dawn、morning、noon、afternoon、prime、late 其中的（拿到 night）。'],
    ['沒有時段', { haunts: [{ block: 'b_hive_atrium', facility: '', time: [] }] }, 'haunts[0].time：至少要有一個時段。'],
    ['口氣太多句', { lines: ['1', '2', '3', '4', '5'] }, 'lines：最多 4 句（拿到 5 句）。'],
    ['認識的人', { knows: [{ npc: 'npc_x', rel: '朋友' }] }, 'knows[0].npc：查不到人 npc_x；可以用：npc_hebo（何伯）、npc_lian（阿蓮）。'],
    ['沒選標籤時交了成人的欄位', { adult_notes: '' }, 'adult_notes：沒有這個欄位。'],
  ]
  for (const [name, patch, line] of bad) it(name, () => expect(errorsOf(checkSeriesPerson({ ...good(), ...patch }, personIn()))).toEqual([line]))
  it('不掃字、不夾值：空的描述、沒有路數、和世界裡的人同名都過，交回的值原樣', () => {
    const v = { ...good(), name: '何伯', paths: [], kit: [], appearance: '', lines: [], age: 80 }
    expect(checkSeriesPerson(v, personIn())).toEqual({ ok: true, value: v })
  })
  it('選了標籤時少了 adult_notes 是錯', () => expect(errorsOf(checkSeriesPerson(good(), personIn({ settings: ADULT })))).toEqual(['adult_notes：少了這個欄位。']))
})

describe('不變式 4905：系列大綱的檢查', () => {
  const run = (items: SeriesPlanItem[], settings = { ...SETTINGS, quests: 3, events: 6 }): string[] => errorsOf(checkSeriesPlan({ ...PLAN, items }, planIn({ settings })))
  const e1 = item('e1', 'event')
  it('合格的那一份過', () => expect(checkSeriesPlan(PLAN, planIn())).toEqual({ ok: true, value: PLAN }))
  const bad: Array<[string, SeriesPlanItem[], string[]]> = [
    ['一件都沒有', [], ['items：至少要有一件。']],
    ['代號重複', [e1, item('e1', 'event')], ['e1（items[1]）的 key：和前面的重複了。']],
    ['標題空白', [item('e1', 'event', { title: '' })], ['e1（items[0]）的 title：要寫標題。']],
    ['任務寫了時機', [item('q1', 'quest', { moment: 'home' })], ['q1（items[0]）的 moment：任務的 moment 要寫空字串。']],
    ['事件沒寫時機', [item('e1', 'event', { moment: '' })], ['e1（items[0]）的 moment：事件要寫什麼時候遇到（street、facility、home、lead）。']],
    ['街上沒有街區', [item('e1', 'event', { block: '' })], ['e1（items[0]）的 block：要填街區。']],
    ['店裡沒有設施', [item('e1', 'event', { moment: 'facility' })], ['e1（items[0]）的 facility：moment 是 facility 時要填設施。']],
    ['設施沒有街區', [item('q1', 'quest', { facility: 'F1' })], ['q1（items[0]）的 facility：寫了設施就要寫街區。']],
    ['登場的人太多', [item('e1', 'event', { who: ['npc_hebo', 'npc_hebo'] })], ['e1（items[0]）的 who：npc_hebo 重複了。']],
    ['好感超出範圍', [item('q1', 'quest', { affinity: 101 })], ['q1（items[0]）的 affinity：要是 0～100 的整數（拿到 101）。']],
    ['分成功失敗卻沒有前一件', [item('e1', 'event', { on: 'good' })], ['e1（items[0]）的 on：沒有接在哪一件後面（after 是空的），on 要寫 any。']],
    ['指到不存在的', [e1, item('e2', 'event', { after: ['e9'] })], ['e2（items[1]）的 after：指到不存在的 e9；可以用：e1、e2。']],
    ['指自己', [e1, item('e2', 'event', { after: ['e2'] })], ['e2（items[1]）的 after：不能指自己。']],
    ['繞圈', [e1, item('e2', 'event', { after: ['e3'] }), item('e3', 'event', { after: ['e2'] })], ['items：e2、e3 的 after 繞成一圈，至少拿掉其中一個。']],
    ['沒有一件一開始就能遇到', [item('e1', 'event', { after: ['e2'] }), item('e2', 'event', { after: ['e1'] })], ['items：e1、e2 的 after 繞成一圈，至少拿掉其中一個。', 'items：至少要有一件的 after 是空的（一開始就能遇到）。']],
    ['線索沒有前一件', [e1, item('e2', 'event', { moment: 'lead' })], ['e2（items[1]）的 after：照線索遇到的，要剛好接在一件後面（由那一件給線索）。']],
    ['線索看好感', [e1, item('e2', 'event', { moment: 'lead', after: ['e1'], affinity: 10 })], ['e2（items[1]）的 affinity：照線索遇到的不看好感，要寫 0。']],
    ['接在線索後面', [e1, item('e2', 'event', { moment: 'lead', after: ['e1'] }), item('q1', 'quest', { after: ['e2'] })], ['q1（items[2]）的 after：不能接在 e2 後面：照線索遇到的只有一次機會，後面不接別的。']],
  ]
  for (const [name, items, lines] of bad) it(name, () => expect(run(items)).toEqual(lines))
  it('件數不超過玩家選的', () => {
    expect(run([e1, item('e2', 'event'), item('q1', 'quest')], { ...SETTINGS, quests: 0, events: 1 })).toEqual(['items：任務最多 0 件（拿到 1 件）。', 'items：事件最多 1 件（拿到 2 件）。'])
  })
})

describe('不變式 4906：事件的檢查；每一件至少有一個不花錢的選項', () => {
  const cash = (amount: number) => ({ kind: 'cash', who: '', amount, item: '', qty: 0 })
  const free = { text: '走開', check: { skill: '', dc: 0 }, success: [], fail: [] }
  const roll = { text: '幫忙', check: { skill: 'negotiate', dc: 13 }, success: [cash(20)], fail: [] }
  const ev = (o: Partial<SeriesEventDraft> = {}): SeriesEventDraft => ({ key: 'e1', text: '發生了事。', hint: '', options: [roll, free], ...o })
  const run = (events: unknown[], keys = ['e1']): string[] => errorsOf(checkSeriesEvents({ events }, eventsIn({ keys })))
  const bad: Array<[string, unknown[], string[], string[]?]> = [
    ['少了一件', [ev()], ['events：少了事件 e2。'], ['e1', 'e2']],
    ['不在這一批', [ev(), ev({ key: 'e2' })], ['事件 e2 的 key：e2 不在這一批（這一批是 e1）。']],
    ['正文空白', [ev({ text: '' })], ['事件 e1 的 text：要寫遇到什麼事。']],
    ['不是線索卻寫了 hint', [ev({ hint: '有人' })], ['事件 e1 的 hint：不是照線索遇到的，hint 要寫空字串。']],
    ['線索沒寫 hint', [ev({ key: 'e3' })], ['事件 e3 的 hint：照線索遇到的要寫一句線索。'], ['e3']],
    ['hint 太長', [ev({ key: 'e3', hint: '字'.repeat(61) })], ['事件 e3 的 hint：最多 60 字（拿到 61 字）。'], ['e3']],
    ['選項太少', [ev({ options: [free] })], ['事件 e1 的 options：要有 2～4 個選項（拿到 1 個）。']],
    ['選項重複', [ev({ options: [free, free] })], ['事件 e1 的 options[1].text：和前面的選項重複了（走開）。']],
    ['檢定只寫一半', [ev({ options: [{ ...roll, check: { skill: '', dc: 13 } }, free] })], ['事件 e1 的 options[0].check.skill：有檢定時要填基本功。']],
    ['查不到基本功', [ev({ options: [{ ...roll, check: { skill: 'negotiat', dc: 13 } }, free] })], ['事件 e1 的 options[0].check.skill：查不到基本功 negotiat；可以用：negotiate（交涉）、investigate（調查）。']],
    ['沒有檢定卻寫了失敗', [ev({ options: [roll, { ...free, fail: [cash(-5)] }] })], ['事件 e1 的 options[1].fail：沒有檢定，fail 要寫空陣列。']],
    ['效果', [ev({ options: [{ ...roll, success: [{ kind: 'flag', who: '', amount: 1, item: '', qty: 0 }] }, free] })], ['事件 e1 的 options[0].success[0].kind：查不到效果 flag；可以用：cash（錢）、favor（勢力的好感）、item（一件物品）。']],
    ['每個選項都要花錢', [ev({ options: [{ ...free, text: '買', success: [cash(-30)] }, { ...roll, success: [cash(-10)], fail: [cash(-5)] }] })], ['事件 e1 的 options：至少要有一個選項不花錢（身上沒錢時也選得了）。']],
    ['沒選標籤時交了 scene', [ev({ options: [{ ...roll, scene: {} }, free] as never })], ['事件 e1 的 options[0].scene：沒有這個欄位。']],
  ]
  for (const [name, events, lines, keys] of bad) it(name, () => expect(run(events, keys)).toEqual(lines))
  it('不夾值：難度 40、一次給十萬都過', () => expect(run([ev({ options: [{ ...roll, check: { skill: 'negotiate', dc: 40 }, success: [cash(100_000)] }, free] })])).toEqual([]))
  it('optionCost：不論成敗都會付的最少一筆；有一種結果不扣就是 0', () => {
    expect(optionCost({ ...free, success: [cash(-30), cash(-5), cash(10)] })).toBe(35)
    expect(optionCost({ ...roll, success: [cash(-30)], fail: [cash(-10)] })).toBe(10)
    expect(optionCost({ ...roll, success: [cash(-30)], fail: [] })).toBe(0)
    expect(optionCost(free)).toBe(0)
  })
})

describe('不變式 4907：系列設計師的預設資料和程式的退路文字逐字一樣；樣本三個階段各一個，id 都是正式世界真的有的', () => {
  const samples = PROMPT_SAMPLES[SERIES_DESIGNER_TASK] as unknown as Array<{ id: string; adult?: boolean; input: SeriesDesignerInput }>
  it('段落逐字一樣，硬規則沒有改寫；提示詞預設裡有它', () => {
    const data = PROMPT_DEFAULTS.tasks.find((t) => (t as Rec).task === SERIES_DESIGNER_TASK) as Rec
    expect(data.sections).toEqual(JSON.parse(JSON.stringify(SERIES_DESIGNER_RULES)))
    expect([data.hard, data.pre, data.post]).toEqual([{}, '', ''])
  })

  it('樣本：不走成人路由；目錄的 id 都在正式世界；輸入裡的大綱驗得過', () => {
    expect(samples.map((s) => s.input.stage)).toEqual(['person', 'plan', 'events'])
    const has = (kind: string, id: string): boolean => [...((REAL.content as Rec)[kind] ?? []), ...((RULES_PACK.content as Rec)[kind] ?? [])].some((e: Rec) => e.id === id)
    for (const s of samples) {
      const c = s.input.catalog
      expect([s.adult ?? false, s.input.settings.tags], s.id).toEqual([false, []])
      const missing = ([['district', c.districts], ['block', c.blocks], ['npc', c.npcs], ['npc', c.people], ['faction', c.factions], ['skill', c.skills], ['item', c.items], ['path', c.paths]] as const)
        .flatMap(([kind, rows]) => (rows as Array<{ id: string }>).filter((r) => !has(kind, r.id)).map((r) => `${kind} ${r.id}`))
      expect(missing, s.id).toEqual([])
    }
    const e = samples[2]!.input as SeriesEventsInput
    expect(checkSeriesPlan(e.plan, { stage: 'plan', settings: e.settings, catalog: e.catalog })).toMatchObject({ ok: true })
    expect(promptSampleProblems(makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS }).game, { [SERIES_DESIGNER_TASK]: samples } as never)).toEqual([])
  })
})
