// 驗收測試：dev/work/0o-scene-opening.md（待修清單 0o；dev/adr/0080 第九節）。不變式 2812～2816（編號暫編，提交時重排）；2817 是「後續」（起因寫選項文字）。
// 成人場景一進來要交代：在哪裡、和誰、為什麼開始、兩人的位置與穿著、現在的狀態（還沒碰到彼此）。
// AI 關著：開場那一拍的字由程式用場景資料組（features/scene/intro.ts 的 introOf）；AI 開著：同一份資料放進 scene_turn 的輸入（<opening>、scene.opening）。
// 內容一律用測試自帶的最小假資料：面對面一個體位、兩個假技能；假的地點描述與假的穿著（掛點 image.subject 的回答，同裝備功能的格式）；安。
// 世界情境的那一條走真的導演（事件的選項帶 adult_scene）。describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Origin, Report } from '../../src'
import { FakeProvider, sectionOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneRaw } from '../../src/features/scene'
import { NOTE_LEN, causeText, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { chooseOption } from '../../src/features/director'
import { actNode as questActNode, questFeature } from '../../src/features/quest'
import { causeOfOption } from '../../src/features/quest/roles'
import { briefOf, playOf } from '../../src/shell/ai/sceneBrief'
import { CITY_PC, METER_CONTENT, makeActor, makeCityGame, makeGame, meterFeature, sceneCast, testMeter } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

// ---- 假內容 ----

const POS = {
  id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
  links: [
    { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] },
    { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['b', 'hand_r'], to: ['a', 'chest'] }, { from: ['a', 'front'], to: ['b', 'front'] },
  ],
}
const PACK: ContentPack = { id: 'opening_test', content: { night_skill: [], position: [POS], tendency_tag: [] } } as unknown as ContentPack
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const PC = 'pc'
const ANN = 'npc_ann'

/** 假的地點（描述登錄表，role place）與假的穿著（掛點 image.subject，key 與值的格式同 features/gear/subject.ts）。 */
const scenery: Feature = {
  id: 'test-scenery',
  install(k) {
    k.prompts.desc.define({
      kind: 'test_lot', name: '測試地點', owner: 'test-scenery', role: 'place', rank: 10, fields: [],
      read: (_s, id) => ({ name: id === 'lot' ? '後巷' : id, fields: [] }), here: () => ['lot'],
    })
    k.hooks.on('image.subject', 'gear', ({ subject }) => {
      if (subject.id === PC) {
        return { from: 'gear', facts: [{ key: 'gear.worn.top', value: '上身・短外套' }, { key: 'gear.worn.legs', value: '下身・長褲' }, { key: 'gear.acc.neck', value: '頸・項鍊（被外套蓋住）' }, { key: 'look.body.height', value: '高' }] }
      }
      if (subject.id === ANN) return { from: 'gear', facts: [{ key: 'gear.worn.top', value: '上身・吊帶背心' }] }
      return undefined
    })
  },
}

interface Opts { fake?: FakeProvider; scenery?: boolean; sceneAi?: 'off' | 'closing' | 'full' }

function game(o: Opts = {}) {
  const ann = makeActor({ id: ANN, name: '安', role: 'npc', gender: 'female', ext: { bridge: BRIDGE } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, ...(o.scenery ? [scenery] : [])],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge: BRIDGE, tendency: { axes: {}, points: {}, tags: {} } } },
    actors: [ann],
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.sceneAi ? { sceneAi: o.sceneAi } : {}) } } : { ai: { ai: 0 } }),
  }).game
}
type G = ReturnType<typeof game>

const S = (g: G): SceneRaw => sceneRawOf(g.state)!
const startOf = (rs: Report[]): Report => rs.find((r) => r.action === 'scene.start')!
const startText = (g: G): string => g.state.reports.find((r) => r.action === 'scene.start')!.timeline[0]!.text
const begin = (g: G, setup: Record<string, unknown> = {}, origin: Origin = { by: 'test' }): Report[] =>
  g.launch('scene', { with: [ANN], nature: 'mutual', mode: 'simple', ...setup }, origin)

// =================================================================================================================================
describe('不變式 2812：AI 關著，開場有地點、對象、起因、體位、穿著、主動權與還沒碰到彼此', () => {
  it('地點取主角所在最內層的地點名；起因照性質；兩個人的位置與看得到的穿著（被外套蓋住的不列）；最後一句是未接觸', () => {
    const g = game({ scenery: true })
    const r = begin(g, { place_kind: 'private' })
    const text = startOf(r).timeline[0]!.text
    // 第一句和原本的開場一句逐字相同（沒有 setup.place）
    expect(text.startsWith('你和安進入了這一場（兩情相悅）。')).toBe(true)
    expect(text).toContain('你們在後巷（私人的空間）。')
    expect(text).toContain('起因是雙方都願意。')
    expect(text).toMatch(/體位是「面對面」：(你在上位，安在下位|你在下位，安在上位)。/)
    expect(text).toContain('你穿著短外套、長褲；安穿著吊帶背心。')
    expect(text).not.toContain('項鍊')
    expect(text).toContain('開場的主動權在你手上。')
    expect(text.endsWith('你們還沒有碰到彼此。')).toBe(true)
    // 報告的摘要是同一段字
    expect(startOf(r).outcome.summary).toBe(text)
  })

  it('setup.place 有寫就用它（第一句帶地點、不再重複），場所的種類另寫一句；身分有寫才有「你的身分是……」', () => {
    const g = game({ scenery: true })
    const text = startOf(begin(g, { nature: 'work', role: 'worker', place: '蜜腺的門口', place_kind: 'public' })).timeline[0]!.text
    expect(text.startsWith('你和安進入了這一場（工作，蜜腺的門口）。')).toBe(true)
    expect(text).toContain('這裡是公共場所。')
    expect(text).not.toContain('後巷')
    expect(text).toContain('起因是一份工作。')
    expect(text).toContain('你的身分是工作的人。')
    // 沒寫身分的不出現
    const g2 = game()
    expect(startOf(begin(g2)).timeline[0]!.text).not.toContain('你的身分')
  })

  it('被迫：主動權在對方手上，說成「在安手上」', () => {
    const g = game()
    const text = startOf(begin(g, { nature: 'forced' })).timeline[0]!.text
    expect(text).toContain('起因是你被迫走到這一步。')
    expect(text).toContain('開場的主動權在安手上。')
    expect(text.endsWith('你們還沒有碰到彼此。')).toBe(true)
  })
})

// =================================================================================================================================
describe('不變式 2813：資料不夠就退回簡短版（每一句只在有資料時才出現）', () => {
  it('沒有地點描述、沒有穿著、不認得的發起人：第一句、起因、體位、主動權、未接觸', () => {
    const g = game()
    const text = startOf(begin(g, {}, { by: 'someone', ref: 'x' })).timeline[0]!.text
    expect(text.startsWith('你和安進入了這一場（兩情相悅）。')).toBe(true)
    // 沒有地點名字：只有場所的種類（沒寫 place_kind 時由引擎從所在地推；這個假情境沒有所在地）
    expect(text).not.toMatch(/你們在.+（/)
    expect(text).not.toContain('穿著')
    expect(text).toContain('起因是雙方都願意。')
    expect(text).toContain('體位是「面對面」')
    expect(text.endsWith('開場的主動權在你手上。你們還沒有碰到彼此。')).toBe(true)
    expect(S(g).intro!.place).toBeUndefined()
    expect(S(g).intro!.people.every((x) => x.wear === undefined)).toBe(true)
  })

  it('單人場景沒有開場的交代：開場那一句和以前一樣，場景狀態沒有 intro', () => {
    const g = game({ scenery: true })
    const r = g.launch('scene', { solo: true, nature: 'solo', place: '住處' }, { by: 'test' })
    expect(startOf(r).timeline[0]!.text).toMatch(/^你獨自進入了這一場（住處，/)
    expect(S(g).intro).toBeUndefined()
  })
})

// =================================================================================================================================
describe('不變式 2814：開場的交代在開場那一刻算好、存進場景，之後不跟著場上的變化改', () => {
  it('SceneRaw.intro.text 就是玩家看到的開場；接觸之後 intro 不變，briefOf 的 opening 仍是那一份', () => {
    const g = game({ scenery: true })
    const text = startText((begin(g, { place_kind: 'private' }), g))
    const intro = S(g).intro!
    expect(intro.text).toBe(text)
    expect(intro).toMatchObject({ place: '後巷', place_kind: 'private', cause: '起因是雙方都願意', untouched: true, initiative: PC })
    expect(intro.people.map((x) => x.id)).toEqual([PC, ANN])
    expect(intro.people[0]!.wear).toEqual(['短外套', '長褲'])
    expect(intro.people[1]!.wear).toEqual(['吊帶背心'])
    // 主角碰了對方（基本接觸）：接觸的連接有了，開場的交代不變
    g.commit(sceneAct(g.k, g.state, { kind: 'skill', id: 'basic_touch' }))
    const p = playOf(g.k, g.state, S(g))
    expect(p.hasContact(PC, ANN)).toBe(true)
    expect(S(g).intro!.text).toBe(text)
    expect(briefOf(p).opening!.text).toBe(text)
    expect(briefOf(p).pairs[ANN]).toMatchObject({ contact: true })
  })
})

// =================================================================================================================================
describe('不變式 2815：AI 開著，scene_turn 的輸入帶開場的交代（同一份資料）', () => {
  it('請求有 <opening> 一塊（就是玩家看到的開場那一段字），<scene> 的 opening 帶地點、起因、穿著、未接觸', async () => {
    const fake = new FakeProvider()
    const g = game({ fake, scenery: true, sceneAi: 'full' })
    const b = await g.sceneBegin({ with: [ANN], nature: 'mutual', mode: 'simple', place_kind: 'private' })
    expect(b.status, b.reason).toBe('applied')
    const shown = startText(g)
    expect((await g.sceneStep({ kind: 'end_turn' })).status).toBe('applied')
    expect((await g.sceneStep()).status).toBe('applied')
    const turns = fake.requestsFor('scene_turn')
    expect(turns.length).toBeGreaterThan(0)
    expect(sectionOf(turns[0]!, 'opening')).toBe(shown)
    const scene = JSON.parse(sectionOf(turns[0]!, 'scene')!) as Record<string, any>
    // 那一段字只在 <opening>（v0.1.8 甲 2）
    expect(scene.opening).not.toHaveProperty('text')
    expect(scene.opening).toMatchObject({ place: '後巷', cause: '起因是雙方都願意', untouched: true })
    expect(scene.opening.people[0].wear).toEqual(['短外套', '長褲'])
    expect(scene.pairs[ANN].contact).toBe(false)
  })

  it('單人與沒有開場交代的場景（舊存檔）：不送 <opening>', async () => {
    const fake = new FakeProvider()
    const g = game({ fake, sceneAi: 'full' })
    await g.sceneBegin({ with: [ANN], nature: 'mutual', mode: 'simple' })
    delete (S(g) as { intro?: unknown }).intro
    expect(briefOf(playOf(g.k, g.state, S(g))).opening).toBeUndefined()
  })
})

// =================================================================================================================================
describe('不變式 2816：提示詞資料與程式的退路都有 <opening> 那一句；版本 0.3.3', () => {
  it('scene_turn 的預設資料的規則提到 <opening>，版本升到 0.3.3（之後的版本照樣有）', () => {
    // 0.3.4（0aq）之後再升版：只要不低於 0.3.3
    const v = PROMPT_DEFAULTS.version.split('.').map(Number)
    expect(v[0]! * 1e6 + v[1]! * 1e3 + v[2]!).toBeGreaterThanOrEqual(3_003)
    const task = (PROMPT_DEFAULTS.tasks as Array<Record<string, any>>).find((x) => x.task === 'scene_turn')!
    const framework = ([] as string[]).concat(task.sections.framework)
    expect(framework.some((l) => l.includes('<opening>'))).toBe(true)
  })

  it('沒有預設資料時，程式裡的退路規則也有那一句（請求的 system 帶 <opening>）', async () => {
    const fake = new FakeProvider()
    const g = game({ fake, sceneAi: 'full' })
    await g.sceneBegin({ with: [ANN], nature: 'mutual', mode: 'simple' })
    await g.sceneStep({ kind: 'end_turn' })
    await g.sceneStep()
    const turns = fake.requestsFor('scene_turn')
    expect(turns.length).toBeGreaterThan(0)
    expect(turns[0]!.system).toContain('<opening>')
  })
})

// =================================================================================================================================
describe('不變式 2812（事件）：走導演的事件選項開場景，起因是玩家選的選項文字（2817 的後續）、地點是主角現在的街區', () => {
  const OPTION_TEXT = '試用，然後留下來'
  const EVENT = {
    id: 'ev_try_nectar', name: '蜜腺的試用品', scope: 'street', triggers: ['walk'],
    cast: [{ role: 'a', npc: 'npc_tw_ann' }],
    text: '推廣員排了一列小瓶子。',
    options: [{ id: 'o_stay', text: OPTION_TEXT, outcomes: { any: [] }, adult_scene: { when: 'always', gate: 'fixed', nature: 'work', role: 'worker', goal: 'none', circles: [['$pc', '$a']], place_kind: 'private' } }],
  }
  const cityGame = () => {
    const pack = { id: 'try', content: { npc: [{ id: 'npc_tw_ann', name: 'ann', kind: 'citizen', gender: 'female', age: 26 }], event: [EVENT] } } as unknown as ContentPack
    return makeCityGame({ content: [pack], seed: 11, actors: sceneCast('ann'), pc: CITY_PC }).game
  }
  it('「試用」那一類：開場有選項文字、對象、場所、身分、未接觸（不再寫事件名）', () => {
    const g = cityGame()
    g.launch('event', { event: 'ev_try_nectar' }, { by: 'test', ref: 'x' })
    const rs = g.commit(chooseOption(g.k, g.state, 'o_stay'))
    const text = rs.flatMap((r) => r.timeline).find((b) => b.tag === 'scene.start')!.text
    expect(text.startsWith('你和ann進入了這一場（工作）。')).toBe(true)
    expect(text).toContain(`起因是：${OPTION_TEXT}。`)
    expect(text).not.toContain('蜜腺的試用品')
    expect(text).toContain('你的身分是工作的人。')
    expect(text).toMatch(/你們在.+（私人的空間）。/)
    expect(text.endsWith('你們還沒有碰到彼此。')).toBe(true)
    expect(sceneRawOf(g.state)!.intro!.text).toBe(text)
    expect(sceneRawOf(g.state)!.intro!.cause).toBe(`起因是：${OPTION_TEXT}`)
    // 導演把選項文字放在場景的 origin.ext.cause（原樣、不加標點）；其餘的 origin 不變
    expect(sceneRawOf(g.state)!.origin).toMatchObject({ by: 'director', ref: 'ev_try_nectar', ext: { event: 'ev_try_nectar', cause: OPTION_TEXT } })
  })

  it('沒有 cause（舊存檔、別的發起人沒帶）：退回事件的名字', () => {
    const g = cityGame()
    const rs = g.launch('scene', { with: ['npc_tw_ann'], nature: 'work', role: 'worker', place_kind: 'private' }, { by: 'director', ref: 'ev_try_nectar', ext: { event: 'ev_try_nectar' } })
    const text = rs.flatMap((r) => r.timeline).find((b) => b.tag === 'scene.start')!.text
    expect(text).toContain('起因是事件「蜜腺的試用品」。')
    expect(text).not.toContain('起因是：')
    // cause 是空白或不是字串：同樣退回
    for (const cause of ['   ', '。', 7, null]) {
      const h = cityGame()
      const r2 = h.launch('scene', { with: ['npc_tw_ann'], nature: 'work', role: 'worker' }, { by: 'director', ref: 'ev_try_nectar', ext: { event: 'ev_try_nectar', cause } })
      expect(r2.flatMap((r) => r.timeline).find((b) => b.tag === 'scene.start')!.text).toContain('起因是事件「蜜腺的試用品」。')
    }
  })
})

// =================================================================================================================================
describe('不變式 2818：任務選項開的成人場景，起因寫玩家選的選項文字（沒有 label 退回任務名）', () => {
  const QHOME = { where: 'block', block: 'blk_home' }
  const SCENE = { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', goal: 'none', circles: [[PC, ANN]], place_kind: 'private' }
  const questStubs: Feature = {
    id: 'q_stubs',
    install(k) {
      for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'q_stubs', validate: () => [] })
      for (const kind of ['in_party', 'in_roster', 'npc_here', 'city_event']) k.conditions.register({ kind, owner: 'q_stubs', validate: () => [], test: () => false })
    },
  }
  const QUEST = (nodes: Array<Record<string, unknown>>): Record<string, unknown> => ({
    id: 'fx_t', title: '蜜腺的差事', summary: '測試用。', line: 'fixer', start: { kind: 'block', block: 'blk_home' }, tags: ['ntr'], nodes,
    endings: [{ id: 'good', title: '好結局' }],
  })
  const OPTIONS = [
    { label: '  接下他的提議，$pc 留下來  ', adult_scene: SCENE, success: { complete: 'good' } },
    { label: '拒絕', success: {} },
  ]
  const NODE = { id: 'c', title: '選一邊', kind: 'choice', at: QHOME, options: OPTIONS }
  const questGame = (nodes: Array<Record<string, unknown>>) => {
    const content = [
      PACK, METER_CONTENT,
      { id: 'q_support', content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }] } } as unknown as ContentPack,
      { id: 'q_quests', content: { quest: [QUEST(nodes)] } } as unknown as ContentPack,
    ]
    const ann = makeActor({ id: ANN, name: '安', role: 'npc', gender: 'female', ext: { bridge: BRIDGE } })
    const g = makeGame({
      features: [questStubs, questFeature, characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature], content,
      pc: { ext: { bridge: BRIDGE, tendency: { axes: {}, points: {}, tags: {} } } }, actors: [ann], ai: { ai: 0 },
    }).game
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(r.errors).toEqual([])
    g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
    return g
  }
  const openingOf = (rs: Report[]): string => rs.flatMap((r) => r.timeline).find((b) => b.tag === 'scene.start')!.text

  it('玩家選了帶場景的選項：origin.ext.cause 是選項 label（$pc 換成名字、去頭尾空白），開場寫「起因是：<label>」', () => {
    const g = questGame([NODE])
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    const rs = g.commit(questActNode(g.k, g.state, OPTIONS[0]!.label))
    const text = openingOf(rs)
    const label = `接下他的提議，${g.state.actors[g.state.pc!]!.name} 留下來`
    expect(text).toContain(`起因是：${label}。`)
    expect(text).not.toContain('起因是任務')
    expect(S(g).origin).toMatchObject({ by: 'quest', ref: 'fx_t.c', ext: { quest: 'fx_t', node: 'c', cause: label } })
    expect(S(g).intro!.cause).toBe(`起因是：${label}`)
  })

  it('沒有選項（任務點自己帶場景）或選項的 label 是空白：不帶 cause，開場退回任務名', () => {
    const g = questGame([{ id: 's', title: '直接開', kind: 'story', at: QHOME, adult_scene: SCENE, success: { complete: 'good' } }])
    const rs = g.launch('quest', { quest: 'fx_t', node: 's' })
    expect(openingOf(rs)).toContain('起因是任務「蜜腺的差事」。')
    expect((S(g).origin.ext as Record<string, unknown>).cause).toBeUndefined()
    expect(causeOfOption(g.state, '   ')).toBeUndefined()
    expect(causeOfOption(g.state, undefined)).toBeUndefined()
    expect(causeOfOption(g.state, null)).toBeUndefined()
    expect(causeOfOption(g.state, '付他 C$2000')).toBe('付他 C$2000')
  })
})

// =================================================================================================================================
describe('不變式 2817：起因文字（origin.ext.cause）收下的樣子——去句尾標點、過長截短（NOTE_LEN）；AI 開著 <opening> 同一份', () => {
  it('句尾的句號、驚嘆號、刪節號不重複；超過 NOTE_LEN 字只留前面（照字算）', () => {
    expect(causeText('跟他走。')).toBe('跟他走')
    expect(causeText('  接受他的提議……  ')).toBe('接受他的提議')
    expect(causeText('試用，然後留下來')).toBe('試用，然後留下來')
    const long = '字'.repeat(NOTE_LEN + 30)
    expect(Array.from(causeText(long)!).length).toBe(NOTE_LEN)
    // 補字（超過 BMP 的字）不被切開
    expect(Array.from(causeText('𠀀'.repeat(NOTE_LEN + 5))!).length).toBe(NOTE_LEN)
    expect(causeText('')).toBeUndefined()
    expect(causeText('。。')).toBeUndefined()
    expect(causeText(undefined)).toBeUndefined()
    expect(causeText(3)).toBeUndefined()
  })

  it('任何發起人帶了 cause 都優先用它（不看 by 與性質）；太長的在開場裡也是截短的', () => {
    const g = game()
    const long = '很長的選項文字'.repeat(30)
    const text = startOf(begin(g, {}, { by: 'someone', ref: 'x', ext: { cause: long } })).timeline[0]!.text
    expect(text).toContain(`起因是：${causeText(long)}。`)
    expect(text).not.toContain('起因是雙方都願意')
    expect(S(g).intro!.cause).toBe(`起因是：${causeText(long)}`)
  })

  it('AI 開著：<opening> 與 scene.opening.cause 帶選項文字', async () => {
    const fake = new FakeProvider()
    const g = game({ fake, sceneAi: 'full' })
    const b = await g.sceneBegin({ with: [ANN], nature: 'work', mode: 'simple' }, { origin: { by: 'director', ref: 'ev_x', ext: { event: 'ev_x', cause: '試用，然後留下來' } } })
    expect(b.status, b.reason).toBe('applied')
    expect((await g.sceneStep({ kind: 'end_turn' })).status).toBe('applied')
    expect((await g.sceneStep()).status).toBe('applied')
    const turns = fake.requestsFor('scene_turn')
    expect(turns.length).toBeGreaterThan(0)
    expect(sectionOf(turns[0]!, 'opening')).toContain('起因是：試用，然後留下來。')
    expect((JSON.parse(sectionOf(turns[0]!, 'scene')!) as Record<string, any>).opening.cause).toBe('起因是：試用，然後留下來')
  })
})
