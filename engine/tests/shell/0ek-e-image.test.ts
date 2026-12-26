// 0ek-E（dev/work/0ek-e.md；dev/adr/0117）的驗收：生圖照 ElondiaRPG 的引擎部分（原本的 0ek-3、0ek-5、0ek-6、0ek-7）。
// - 立繪：描述模板 → 這個服務的寫法預處理（或不預處理）→ 新的一版設成目前；記住描述、依資料重組；穿在裡面、身體背面、構圖。
// - 插圖：分鏡一次寫完每個人（不再每人問預處理）、畫風接在最後、手動分段、錨點與舊圖、重畫照記下的分鏡、重新分鏡。
// - 微調照 Elondia、刪除的語意、自動（第一次產生關係、性別變了）、用量、匯出匯入與清理、紀錄插圖另外指定服務、每個服務同時幾張。
// 用假的文字服務（FakeProvider，自動模式讀文字的請求）與假的生圖服務（fakeImageFactory）；計時是注入的。
// 跑法：npx vitest run tests/shell/0ek-e-image.test.ts
import { describe, expect, it } from 'vitest'
import type { Feature, FakeReply, ImageCaps, ImageSource, ImageSubjectPart, Report, ReportDraft } from '../../src'
import {
  AiError, BACK_MARK, DEFAULT_IMAGE_PROMPTS, FakeProvider, Game, HIDDEN_MARK, MemoryImageStore, SCENE_NO_PLAN, TWEAK_TEXT_STRENGTH, compositionOf, fakeImageFactory,
  packSave, sanitizeImageSettings, sectionOf, unpackSave,
} from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

type Answer = Omit<ImageSubjectPart, 'from'>

function subjectFeature(id: string, table: Record<string, Answer>): Feature {
  return {
    id,
    install(k) {
      k.hooks.on('image.subject', id, ({ subject }) => {
        const a = table[`${subject.kind}:${subject.id}`]
        return a ? { from: id, ...clone(a) } : undefined
      })
      // 第一次出現在人際關係裡的人：紀錄的 args.meet
      k.hooks.on('image.newcomers', id, ({ state, report }) => {
        const meet = (report.args as { meet?: unknown } | undefined)?.meet
        return Array.isArray(meet) ? meet.filter((x): x is string => typeof x === 'string').map((x) => ({ kind: x === state.pc ? 'player' : 'npc', id: x })) : undefined
      })
    },
  }
}

const answers = (): Record<string, Answer> => ({
  'player:pc': { name: '主角', sex: 'SEX_F', age: 25, facts: [{ key: 'look.hair', value: 'pink' }, { key: 'look.gender', value: 'female' }] },
  'npc:npc_b': { name: '阿B', age: 30, facts: [{ key: 'look.hair', value: 'blue' }] },
})
const PROMPTS = {
  ...DEFAULT_IMAGE_PROMPTS,
  tags: { ...DEFAULT_IMAGE_PROMPTS.tags, facts: { 'look.hair': { any: 'hair_{v}' } }, age: [{ min: 18, tags: 'BAND_A' }], body: 'BODY_FIXED' },
}
const STYLE = DEFAULT_IMAGE_PROMPTS.styles[0]!.text
const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }
const ALT: ImageSource = { name: 'alt', provider: 'fake', model: 'fake-alt' }
const NSFW: ImageSource = { name: 'nsfw', provider: 'fake', model: 'fake-nsfw' }

interface Setup {
  ai?: FakeProvider
  caps?: Partial<ImageCaps>
  settings?: Record<string, unknown>
  table?: Record<string, Answer>
  store?: MemoryImageStore
  run?: string
  /** main 當成 OpenAI 圖片（假的服務接在 openai_image 這個種類上） */
  openai?: boolean
}

/** 測試的掛點從 report.args.meet 讀「第一次見面的人」（ActionInput 沒有這一欄，轉型）。 */
const meetArgs = (ids: string[]): ReportDraft['args'] => ({ kind: 'test.scene', meet: ids }) as unknown as ReportDraft['args']

function setup(o: Setup = {}) {
  const clock = { t: 1_000 }
  const now = (): number => clock.t
  const sleep = async (ms: number, signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) throw new AiError('cancel', '取消')
    clock.t += ms
  }
  const table = o.table ?? answers()
  const factory = fakeImageFactory({ ...(o.caps ? { caps: o.caps } : {}), now })
  const store = o.store ?? new MemoryImageStore()
  const game = new Game({
    features: [subjectFeature('feat_look', table)], strict: true,
    ai: o.ai ? { ai: 1 } : { ai: 0 }, fakeProvider: o.ai ?? null, now, sleep, idleTimeoutMs: 200,
    imageProviders: { fake: factory, ...(o.openai ? { openai_image: factory } : {}) }, imageSources: { main: o.openai ? { ...MAIN, provider: 'openai_image' } : MAIN, alt: ALT, nsfw: NSFW },
    imageStore: store, imageSettings: { route: { general: 'main', adult: 'nsfw' }, ...o.settings }, imagePrompts: PROMPTS,
  })
  game.newGame({ seed: TEST_SEED, ...(o.run ? { run: o.run } : {}) })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules, run: game.state.run })
  game.undo.clear()
  const provider = (name: string) => factory.made.find((p) => p.source.name === name)
  const renders = (): number => factory.made.reduce((n, p) => n + p.requests.length, 0)
  return { game, img: game.images, clock, factory, provider, renders, table, store }
}

const TEXT = '第一段，主角走進酒吧。\n第二段，阿B在吧台。\n第三段，兩人對望。'
function commit(game: Game, o: Partial<ReportDraft> = {}): Report {
  return game.commit({
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: TEXT }, ...o,
  })[0]!
}

const PC = { kind: 'player', id: 'pc' }
const NPC_B = { kind: 'npc', id: 'npc_b' }
/** 請求裡真正的 <input>（規則的文字裡也會提到「<input>」，取最後一段）。 */
function inputOf(req: Parameters<typeof sectionOf>[0]): string {
  const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  const at = user.lastIndexOf('<input>\n')
  return at < 0 ? '' : user.slice(at + '<input>\n'.length, user.indexOf('</input>', at)).replace(/\n$/, '')
}
const one = (after: number, scene = `S${after}`, prompt = `B${after}`) => ({ after, rating: 'general', scene, characters: [{ id: 'npc_b', position: 'right', prompt }] })
const board = (...afters: number[]): FakeReply => ({ text: JSON.stringify({ images: afters.map((a) => one(a)) }) })

describe('立繪：描述模板、寫法、記住描述（0ek-5，B1、B2、D4）', () => {
  it('describe 照模板組：名字、外觀、構圖、畫風；remember 之後用記住的，null 清掉回到重組的', async () => {
    const g = setup()
    const d = await g.img.describe(PC)
    expect(d.ok).toBe(true)
    if (!d.ok) return
    expect(d.text).toContain('Character: 主角')
    expect(d.text).toContain('hair: pink')
    expect(d.text).toContain('Composition: upper body')
    expect(d.text).toContain(`Art style: ${STYLE}`)
    expect(d.remembered).toBe(false)
    // 一般路由看不到性別（成人的事實）；成人路由看得到
    expect(d.text).not.toContain('SEX_F')
    const adult = await g.img.describe(PC, { adult: true })
    expect(adult.ok && adult.text).toContain('SEX_F')
    await g.img.remember(PC, 'MY OWN DESCRIPTION')
    const kept = await g.img.describe(PC)
    expect(kept).toMatchObject({ ok: true, text: 'MY OWN DESCRIPTION', remembered: true, base: d.text })
    // 記住的描述不算一版
    expect(await g.img.versions(g.img.portraitKey(PC))).toEqual([])
    await g.img.remember(PC, null)
    expect(await g.img.describe(PC)).toMatchObject({ ok: true, text: d.text, remembered: false })
  })

  it('穿在裡面、身體背面照 Elondia 標出來；構圖照看得到的事實拉遠（穿在裡面、背面的不算）', async () => {
    const table = answers()
    table['player:pc']!.facts.push(
      { key: 'gear.worn.underwear_top', value: '內衣・黑蕾絲', hidden: true, frame: 'cowboy_shot' },
      { key: 'look.tattoo.back', value: '背上的蝶', back: true, frame: 'full_body' },
    )
    const g = setup({ table })
    const d = await g.img.describe(PC)
    expect(d.ok && d.text).toContain(`內衣・黑蕾絲${HIDDEN_MARK}`)
    expect(d.ok && d.text).toContain(`背上的蝶${BACK_MARK}`)
    expect(d.ok && d.text).toContain('Composition: upper body')
    table['player:pc']!.facts.push({ key: 'cyberware.leg_l.1', value: '左腿・鉻腿', frame: 'full_body' })
    const far = await g.img.describe(PC)
    expect(far.ok && far.text).toContain('Composition: full body')
    expect(compositionOf([{ key: 'a', value: 'x', frame: 'cowboy_shot' }])).toBe('cowboy shot')
    expect(compositionOf([{ key: 'a', value: 'x', frame: 'cowboy_shot' }, { key: 'b', value: 'y', frame: 'full_body' }])).toBe('full body')
  })

  it('預處理照這個服務的寫法：<writing> 是寫法的指示、<input> 是「角色形象描述：」接描述；新的一版記描述、寫法、預處理方式、性別，設成目前', async () => {
    const fake = new FakeProvider({ byTask: { image_prompt: [{ text: 'tagged, portrait' }] } })
    const g = setup({ ai: fake })
    expect(g.img.writingOf('main')).toBe('danbooru')
    g.img.portrait(PC)
    await g.img.idle()
    const req = fake.requestsFor('image_prompt')[0]!
    expect(sectionOf(req, 'writing')).toContain('Danbooru')
    expect(inputOf(req).startsWith('角色形象描述：\n')).toBe(true)
    expect(inputOf(req)).toContain('Character: 主角')
    // 畫風在描述裡，由預處理寫；程式只接固定標籤
    expect(g.provider('main')!.requests[0]!.req.positive).toBe('tagged, portrait, BAND_A, BODY_FIXED')
    const [v] = await g.img.versions(g.img.portraitKey(PC))
    expect(v).toMatchObject({ current: true, prep: 'ai', writing: 'danbooru' })
    expect(v!.semantic).toContain('Character: 主角')
    expect(typeof v!.gender).toBe('string')
  })

  it('寫法照服務：句子模式的服務預設英文句子；設成 none 不預處理（不問 AI，描述原樣送）；記住的描述照用', async () => {
    const s = setup({ ai: new FakeProvider(), caps: { promptMode: 'sentence' } })
    expect(s.img.writingOf('main')).toBe('english')
    const fake = new FakeProvider()
    const g = setup({ ai: fake, settings: { writing: { main: 'none' } } })
    expect(g.img.writingOf('main')).toBe('none')
    await g.img.remember(PC, 'A woman with pink hair.')
    g.img.portrait(PC)
    await g.img.idle()
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
    expect(g.provider('main')!.requests[0]!.req.positive.startsWith('A woman with pink hair.')).toBe(true)
    expect((await g.img.current(g.img.portraitKey(PC)))!.prep).toBe('none')
  })

  it('指定的描述（工作台的「預處理並生圖」）優先於記住的；preview 只預處理不送生圖', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake })
    await g.img.remember(PC, 'REMEMBERED')
    const p = await g.img.preview({ kind: 'portrait', subject: PC, description: 'EDITED IN STUDIO' })
    expect(p.ok && p.items[0]!.semantic).toBe('EDITED IN STUDIO')
    expect(g.renders()).toBe(0)
    expect(inputOf(fake.requestsFor('image_prompt')[0]!)).toContain('EDITED IN STUDIO')
  })
})

describe('插圖：分鏡一次寫完、畫風在最後、錨點、手動分段（0ek-6，H1、H5、H6、A7、A8）', () => {
  it('一次分鏡、不問預處理；每個人的提示詞照分鏡、畫風接在最後；版本記分鏡、位置與錨點', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(2)] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    expect(fake.requestsFor('storyboard')).toHaveLength(1)
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
    const input = inputOf(fake.requestsFor('storyboard')[0]!)
    expect(input).toContain('[2] 第二段，阿B在吧台。')
    expect(input).toContain('- id: npc_b｜阿B｜其他人｜')
    const pos = g.provider('main')!.requests[0]!.req.positive
    expect(pos.endsWith(STYLE)).toBe(true)
    expect(pos).toContain('S2')
    expect(pos).toContain('B2')
    const list = await g.img.scenesOf(r.id)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ after: 2, anchor: '第二段，阿B在吧台。', stale: false })
    expect(list[0]!.current!.plan).toMatchObject({ after: 2, scene: 'S2' })
  })

  it('手動分段：<task> 列玩家勾的位置與方向；只畫勾的位置；沒勾的舊圖刪掉、對得上而沒寫方向的留著', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(1), board(3)] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id, { spots: [1] })
    await g.img.idle()
    expect(sectionOf(fake.requestsFor('storyboard')[0]!, 'task')).toContain('玩家指定了 1 個位置：第 1 段之後')
    g.img.illustrate(r.id, { spots: [3], notes: { 3: '看向窗外' } })
    await g.img.idle()
    const task = sectionOf(fake.requestsFor('storyboard')[1]!, 'task')!
    expect(task).toContain('第 3 段之後')
    expect(task).toContain('看向窗外')
    expect((await g.img.scenesOf(r.id)).map((x) => x.after)).toEqual([3])
  })

  it('正文改過、錨點對不上的插圖標舊的（stale）並排到最後', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(1, 3)] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id, { count: 2 })
    await g.img.idle()
    expect((await g.img.scenesOf(r.id)).map((x) => [x.after, x.stale])).toEqual([[1, false], [3, false]])
    g.game.state.reports = g.game.state.reports.map((x) => (x.id === r.id ? { ...x, narration: { ...x.narration, text: '第一段，主角走進酒吧。\n改寫過的第二段。\n改寫過的第三段。' } } : x))
    expect((await g.img.scenesOf(r.id)).map((x) => [x.after, x.stale])).toEqual([[1, false], [3, true]])
  })

  it('OpenAI 圖片：立繪預設不預處理（描述原樣送）；插圖自動帶入鏡的人目前的立繪當參考圖、照位置說明順序（D10）', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(2)] } })
    const g = setup({ ai: fake, openai: true, caps: { references: 2 } })
    expect(g.img.writingOf('main')).toBe('none')
    g.img.portrait(NPC_B)
    await g.img.idle()
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
    const portrait = (await g.img.current(g.img.portraitKey(NPC_B)))!
    g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    const req = g.provider('main')!.requests[1]!.req
    expect(req.refs).toEqual([{ key: portrait.version }])
    expect(req.positive).toContain('Use the reference images for the characters\' faces, hair and outfits, in this order: right.')
  })

  it('紀錄插圖另外指定服務（route.scene，R3）：插圖走它，立繪照舊走一般的', async () => {
    const g = setup({ ai: new FakeProvider({ byTask: { storyboard: [board(1)] } }), settings: { route: { general: 'main', scene: 'alt', adult: 'nsfw' } } })
    g.img.illustrate(commit(g.game).id)
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.provider('alt')!.requests).toHaveLength(1)
    expect(g.provider('main')!.requests).toHaveLength(1)
    expect(g.provider('alt')!.requests[0]!.req.positive).toContain('S1')
  })
})

describe('重畫、重新分鏡、微調、刪除（0ek-3，A2、A3、D1、D2、D11、F4）', () => {
  it('插圖重畫照記下的分鏡重組（不再問分鏡、不帶種子），新的一版設成目前；沒有分鏡的說原因；AI 全關也能重畫', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(2)] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const [scene] = await g.img.scenesOf(r.id)
    g.game.setAiSettings({ ...g.game.settings, ai: false })
    await g.img.redraw(scene!.key)
    await g.img.idle()
    expect(fake.requestsFor('storyboard')).toHaveLength(1)
    const vs = await g.img.versions(scene!.key)
    expect(vs).toHaveLength(2)
    expect(vs[1]).toMatchObject({ current: true, after: 2, plan: vs[0]!.plan })
    expect('seed' in g.provider('main')!.requests[1]!.req.params).toBe(false)
    // 上傳的那一版沒有分鏡
    const up = await g.img.upload(scene!.key, {}, { w: 1, h: 1, mime: 'image/png', bytes: 1 })
    const id = await g.img.redraw(scene!.key, up)
    expect(g.img.jobs().find((j) => j.id === id)).toMatchObject({ status: 'failed', error: SCENE_NO_PLAN })
  })

  it('重新分鏡：<task> 是改一張、帶原本的分鏡與玩家的一句；位置不變；studio 帶 plan 送出後新的一版記新的分鏡', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(2)] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const [scene] = await g.img.scenesOf(r.id)
    const re = await g.img.replan(scene!.key, '換成在笑')
    expect(re.ok).toBe(true)
    if (!re.ok) return
    const req = fake.requestsFor('storyboard')[1]!
    expect(sectionOf(req, 'task')!.startsWith('玩家要改一張')).toBe(true)
    expect(inputOf(req)).toContain('玩家想改的地方：換成在笑')
    expect(inputOf(req)).toContain('"scene":"S2"')
    expect(re.plan.after).toBe(2)
    expect(re.request.positive).toContain('fake scene (revised)')
    expect(g.renders()).toBe(1)
    g.img.studio(scene!.key, re.request, { plan: re.plan, current: true })
    await g.img.idle()
    expect((await g.img.current(scene!.key))!.plan).toMatchObject({ scene: 'fake scene (revised)', after: 2 })
  })

  it('微調照 Elondia：修正崩壞帶負面與強度 0.3；自己寫一句的強度 0.55；結果設成目前', async () => {
    const g = setup()
    g.img.portrait(PC)
    await g.img.idle()
    const key = g.img.portraitKey(PC)
    const [first] = await g.img.versions(key)
    g.img.tweak(key, first!.version, { preset: 'fix' })
    await g.img.idle()
    const fix = g.provider('main')!.requests[1]!.req
    expect(fix.negative).toContain('bad hands, bad anatomy, deformed, extra fingers')
    expect(fix.params.strength).toBe(0.3)
    expect(fix.positive.endsWith('detailed face, detailed hands')).toBe(true)
    g.img.tweak(key, first!.version, { text: 'wearing a hat' })
    await g.img.idle()
    const custom = g.provider('main')!.requests[2]!.req
    expect(custom.params.strength).toBe(TWEAK_TEXT_STRENGTH)
    expect(custom.positive.endsWith('wearing a hat')).toBe(true)
    const vs = await g.img.versions(key)
    expect(vs.filter((v) => v.current).map((v) => v.version)).toEqual([vs[2]!.version])
  })

  it('刪除：removeVersion 不刪目前的那一版；removeCurrent 刪目前的、前一版變目前；removeScene 刪整張', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(2)] } })
    const g = setup({ ai: fake })
    const key = g.img.portraitKey(PC)
    for (let i = 0; i < 3; i++) {
      g.img.portrait(PC)
      await g.img.idle()
      g.clock.t += 10
    }
    const vs = await g.img.versions(key)
    expect(vs[2]!.current).toBe(true)
    expect(await g.img.removeVersion(key, vs[2]!.version)).toBe(false)
    expect(await g.img.removeVersion(key, vs[0]!.version)).toBe(true)
    expect(await g.img.removeCurrent(key)).toBe(true)
    expect((await g.img.current(key))!.version).toBe(vs[1]!.version)
    expect(await g.img.removeCurrent(key)).toBe(true)
    expect(await g.img.current(key)).toBeNull()
    expect(await g.img.removeCurrent(key)).toBe(false)
    const r = commit(g.game)
    g.img.illustrate(r.id)
    await g.img.idle()
    const [scene] = await g.img.scenesOf(r.id)
    await g.img.redraw(scene!.key)
    await g.img.idle()
    expect(await g.img.removeScene(scene!.key)).toBe(2)
    expect(await g.img.scenesOf(r.id)).toEqual([])
  })
})

describe('自動、續寫、用量（0ek-7，A4、A5、A6、L1、R2）', () => {
  it('自動立繪只畫第一次出現在人際關係裡的人（image.newcomers），主角不畫；性別變了（R2）目前的退成舊版、清掉記住的描述、畫新的', async () => {
    const g = setup({ settings: { auto: { portrait: true } } })
    commit(g.game, { args: meetArgs(['pc', 'npc_b']) })
    await g.img.idle()
    expect(g.img.jobs().filter((j) => j.kind === 'portrait').map((j) => j.subject)).toEqual([NPC_B])
    // 主角的立繪（玩家自己畫的），記住一份描述；之後性別變了
    g.img.portrait(PC)
    await g.img.idle()
    await g.img.remember(PC, 'OLD LOOK')
    const key = g.img.portraitKey(PC)
    const before = (await g.img.current(key))!
    g.table['player:pc']!.sex = 'SEX_M'
    commit(g.game)
    await g.img.idle()
    const now = (await g.img.current(key))!
    expect(now.version).not.toBe(before.version)
    expect((await g.img.versions(key)).find((v) => v.version === before.version)!.current).toBe(false)
    expect(await g.img.describe(PC)).toMatchObject({ ok: true, remembered: false })
    // 性別沒再變：不再重畫
    const n = g.renders()
    commit(g.game)
    await g.img.idle()
    expect(g.renders()).toBe(n)
  })

  it('續寫之後（continued）只畫續寫的段落：<task> 寫第幾段起是續寫；原本的插圖留著', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(1), board(5)] } })
    const g = setup({ ai: fake, settings: { auto: { scenes: 'all' } } })
    const r = commit(g.game)
    await g.img.idle()
    expect((await g.img.scenesOf(r.id)).map((x) => x.after)).toEqual([1])
    g.game.state.reports = g.game.state.reports.map((x) => (x.id === r.id ? { ...x, narration: { ...x.narration, text: `${TEXT}\n第四段，續寫。\n第五段，續寫完。` } } : x))
    const id = await g.img.continued(r.id, 4)
    expect(id).not.toBeNull()
    await g.img.idle()
    expect(sectionOf(fake.requestsFor('storyboard')[1]!, 'task')).toContain('第 4 段起是這次續寫的段落')
    expect((await g.img.scenesOf(r.id)).map((x) => x.after)).toEqual([1, 5])
    // 自動插圖關著：不畫
    const off = setup({ ai: new FakeProvider() })
    expect(await off.img.continued(commit(off.game).id, 2)).toBeNull()
  })

  it('分鏡用掉的 token 記進那一則紀錄、也通知 onUsage；立繪的預處理只通知（沒有紀錄）', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [board(1)] } })
    const g = setup({ ai: fake })
    const seen: Array<{ task: string; report?: string }> = []
    g.img.onUsage((u) => seen.push({ task: u.task, ...(u.report ? { report: u.report } : {}) }))
    const r = commit(g.game)
    g.img.illustrate(r.id)
    g.img.portrait(PC)
    await g.img.idle()
    expect(seen).toEqual(expect.arrayContaining([{ task: 'storyboard', report: r.id }, { task: 'image_prompt' }]))
    const usage = g.game.state.reports.find((x) => x.id === r.id)!.narration!.usage
    expect((usage?.input ?? 0) + (usage?.output ?? 0)).toBeGreaterThan(0)
  })
})

describe('匯出匯入、清理、存檔帶圖、設定（0ek-7，M1、M2、F6、R3、I5）', () => {
  it('exportImages 只給這一局每張目前的那一版；importImages 還原（重複的略過、別局與壞的略過、沒有目前的設成目前）', async () => {
    const g = setup({ run: 'run_a' })
    g.img.portrait(PC)
    await g.img.idle()
    g.img.portrait(PC)
    await g.img.idle()
    g.img.portrait(NPC_B)
    await g.img.idle()
    await g.img.remember(PC, 'DESC')
    const out = await g.img.exportImages()
    expect(out).toHaveLength(2)
    expect(await g.img.countImages()).toBe(2)
    expect(out.every((x) => x.meta.current)).toBe(true)
    const h = setup({ run: 'run_a' })
    const bad = [{ meta: { key: 'nope', version: 'nope~1' }, data: 'x' }, 'junk', { meta: { ...out[0]!.meta, key: 'run_b:p:npc:x', version: 'run_b:p:npc:x~1' }, data: 'y' }]
    expect(await h.img.importImages([...out, ...bad], { run: 'run_a' })).toEqual({ added: 2, skipped: 3 })
    expect(await h.img.importImages(out)).toEqual({ added: 0, skipped: 2 })
    expect((await h.img.current(h.img.portraitKey(PC)))!.version).toBe(out.find((x) => x.meta.key === h.img.portraitKey(PC))!.meta.version)
  })

  it('pruneRuns 清掉不屬於任何一局的圖（版本、記住的描述都算），現在這一局一定留著', async () => {
    const store = new MemoryImageStore()
    const a = setup({ run: 'run_old', store })
    a.img.portrait(PC)
    await a.img.idle()
    await a.img.remember(PC, 'OLD')
    const b = setup({ run: 'run_new', store })
    b.img.portrait(PC)
    await b.img.idle()
    expect(await b.img.pruneRuns(['run_keep'])).toBe(2)
    expect((await store.list('')).every((m) => m.version.startsWith('run_new:'))).toBe(true)
    expect(await b.img.pruneRuns([])).toBe(0)
  })

  it('存檔帶圖：packSave 帶 images，unpackSave 照形狀清（壞的丟掉、不擋讀檔）；沒給不帶', async () => {
    const g = setup()
    const meta = JSON.parse(g.game.save('manual', 't')).meta
    const good = { meta: { key: 'r:p:player:pc', version: 'r:p:player:pc~1', current: true }, data: 'data:image/png;base64,AAAA' }
    const raw = packSave(g.game.state, meta, [good as never, { meta: 1, data: 'x' } as never])
    const un = unpackSave(raw)
    expect(un.ok).toBe(true)
    if (!un.ok) return
    expect(un.file.images).toEqual([good])
    const plain = unpackSave(g.game.save('manual', 't'))
    expect(plain.ok && 'images' in plain.file).toBe(false)
  })

  it('設定：每個服務的寫法（文字，none 是不預處理）、每個服務同時幾張在 1～8（超出用預設 1）、紀錄插圖的路由、自動的張數可以照長度', () => {
    const s = sanitizeImageSettings({ writing: { main: 'moss', bad: 3, '': 'x' }, perSource: 3, route: { general: 'main', scene: 'alt' }, auto: { count: 'length' } })
    expect(s.writing).toEqual({ main: 'moss' })
    expect(s.perSource).toBe(3)
    expect(s.route.scene).toBe('alt')
    expect(s.auto.count).toBe('length')
    expect(sanitizeImageSettings({ perSource: 99 }).perSource).toBe(1)
    expect(sanitizeImageSettings({ perSource: 0 }).perSource).toBe(1)
    expect(sanitizeImageSettings({}).perSource).toBe(1)
  })
})
