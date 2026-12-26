// M7-image-core（dev/work/M7-image-core.md）的驗收：生圖的注入、人物資料（image.subject）、兩個任務、組提示詞、路由、佇列、版本、自動觸發。
// 規格：PROMPTS 第 10 節；DATA 第 16 節；dev/adr/0024 D11 與文末「實作補記：M7-image-core」。
// 用假的生圖服務（fakeImageFactory）、記憶體的存放（MemoryImageStore）、注入的計時（now、sleep 不真的睡）。
// 跑法：npx vitest run tests/shell/M7-image-core.test.ts
import { describe, expect, it } from 'vitest'
import type { Feature, FakeReply, FakeImageScript, ImageCaps, ImageJobView, ImageSource, ImageSubjectPart, ImageVersionMeta, Report, ReportDraft } from '../../src'
import {
  AiError, DEFAULT_IMAGE_PROMPTS, DEFAULT_IMAGE_SETTINGS, DEFAULT_NEGATIVE, FakeProvider, Game, IMAGE_H16_SECTION, IMAGE_H5_RULE, MemoryImageStore,
  ADULT_SCENES_NO_SERVICE, NO_ADULT_SERVICE, NO_IMAGE_SERVICE, REWOUND_REASON, RUN_ID_PATTERN, SCENES_NEED_AI, SEX_FACT_KEY, SUBJECT_NONE, SUBJECT_UNDERAGE, askSubject, clampRequest, fakeImageFactory,
  imageRuleSections, imageSystem, inputOf, mergeSubject, sectionOf, newRunId, normalizeCaps, planStorage, portraitKey, pruneVersions, reportStamp, runOf,
  sanitizeImageDefaults, sanitizeImagePrompts, subjectPrint,
} from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

type Answer = Omit<ImageSubjectPart, 'from'>
type Answers = Record<string, Record<string, Answer>>

/** 一個回答 image.subject 的假功能：照表回答（鍵是 `<kind>:<id>`）；表可以在測試中途改。 */
function subjectFeature(id: string, table: Record<string, Answer>): Feature {
  return {
    id,
    install(k) {
      k.hooks.on('image.subject', id, ({ subject }) => {
        const a = table[`${subject.kind}:${subject.id}`]
        return a ? { from: id, ...clone(a) } : undefined
      })
    },
  }
}

const baseAnswers = (): Answers => ({
  feat_look: {
    'player:pc': { name: '主角', age: 25, facts: [{ key: 'look.hair', value: 'pink' }, { key: 'look.body.bust_size', value: '中' }, { key: 'look.private.mark', value: 'P', adult: true }] },
    'npc:npc_b': { name: '阿B', age: 30, facts: [{ key: 'look.hair', value: 'blue' }] },
    'npc:npc_c': { name: '阿C', facts: [{ key: 'look.hair', value: 'green' }] },
  },
})

/** 測試用的提示詞：頭髮與私處各一條對照、兩個年齡段、一串體型（都是中性的佔位字）。 */
const PROMPTS = {
  ...DEFAULT_IMAGE_PROMPTS,
  tags: {
    ...DEFAULT_IMAGE_PROMPTS.tags,
    facts: { 'look.hair': { any: 'hair_{v}' }, 'look.private': { any: 'private_{v}' } },
    age: [{ min: 18, tags: 'BAND_A' }, { min: 40, tags: 'BAND_B' }],
    body: 'BODY_FIXED',
  },
}
const STYLE = DEFAULT_IMAGE_PROMPTS.styles[0]!.text

const MAIN: ImageSource = { name: 'main', provider: 'fake', apiKey: 'SECRET-KEY', model: 'fake-main' }
const NSFW: ImageSource = { name: 'nsfw', provider: 'fake', model: 'fake-nsfw' }

interface Setup {
  answers?: Answers
  caps?: Partial<ImageCaps>
  script?: FakeImageScript[]
  settings?: Record<string, unknown>
  /** null：不傳 imagePrompts（用預設） */
  prompts?: unknown
  /** GameOptions.imageDefaults（資料的預設；M7-image-fix） */
  defaults?: unknown
  /** 開局的 run（GameState.run；M7-image-fix） */
  run?: string
  sources?: Record<string, ImageSource>
  /** false：不注入生圖服務 */
  inject?: boolean
  /** AI 開著，接這個假的文字服務 */
  ai?: FakeProvider
  store?: MemoryImageStore
  /** 另外裝的功能（0ek-E：回答 image.newcomers 的假功能） */
  extra?: Feature[]
}

/** 回答 image.newcomers 的假功能（0ek-E）：紀錄的 args.meet 列的人當成「第一次出現在人際關係裡」。 */
/** 測試的掛點從 report.args.meet 讀「第一次見面的人」（ActionInput 沒有這一欄，轉型）。 */
const meetArgs = (ids: string[]): ReportDraft['args'] => ({ kind: 'test.scene', meet: ids }) as unknown as ReportDraft['args']

function meetFeature(): Feature {
  return {
    id: 'feat_meet',
    install(k) {
      k.hooks.on('image.newcomers', 'feat_meet', ({ state, report }) => {
        const meet = (report.args as { meet?: unknown } | undefined)?.meet
        return Array.isArray(meet) ? meet.filter((id): id is string => typeof id === 'string').map((id) => ({ kind: id === state.pc ? 'player' : 'npc', id })) : undefined
      })
    },
  }
}

function setup(o: Setup = {}) {
  const clock = { t: 1_000 }
  const sleeps: number[] = []
  const now = (): number => clock.t
  const sleep = async (ms: number, signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) throw new AiError('cancel', '取消')
    sleeps.push(ms)
    clock.t += ms
  }
  const answers = o.answers ?? baseAnswers()
  const factory = fakeImageFactory({ ...(o.caps ? { caps: o.caps } : {}), ...(o.script ? { script: o.script } : {}), now })
  const store = o.store ?? new MemoryImageStore()
  const game = new Game({
    features: [...Object.entries(answers).map(([id, table]) => subjectFeature(id, table)), ...(o.extra ?? [])], strict: true,
    ai: o.ai ? { ai: 1 } : { ai: 0 }, fakeProvider: o.ai ?? null, now, sleep, idleTimeoutMs: 200,
    ...(o.inject === false ? {} : { imageProviders: { fake: factory }, imageSources: o.sources ?? { main: MAIN, nsfw: NSFW } }),
    imageStore: store, imageSettings: { route: { general: 'main', adult: 'nsfw' }, ...o.settings },
    ...(o.prompts === null ? {} : { imagePrompts: o.prompts ?? PROMPTS }), ...(o.defaults !== undefined ? { imageDefaults: o.defaults } : {}),
  })
  game.newGame({ seed: TEST_SEED, ...(o.run !== undefined ? { run: o.run } : {}) })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' }), makeActor({ id: 'npc_c', name: '阿C', role: 'npc' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules })
  game.undo.clear()
  const provider = (name: string) => factory.made.find((p) => p.source.name === name)
  return { game, img: game.images, store, clock, sleeps, factory, provider, answers }
}

/** 提交一則有正文的紀錄（三段）。 */
function commit(game: Game, o: Partial<ReportDraft> = {}): Report {
  return game.commit({
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '第一段。\n第二段。\n第三段。' }, ...o,
  })[0]!
}

const PC = { kind: 'player', id: 'pc' }
const NPC_B = { kind: 'npc', id: 'npc_b' }
const NPC_C = { kind: 'npc', id: 'npc_c' }

const job = (img: Game['images'], id: string): ImageJobView => img.jobs().find((j) => j.id === id)!
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++) await tick()
  if (!cond()) throw new Error('等不到')
}
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void
  const promise = new Promise<void>((r) => { resolve = r })
  return { promise, resolve }
}
const many = (n: number, e: FakeReply | ((req: Parameters<typeof inputOf>[0]) => FakeReply)) => Array.from({ length: n }, () => e)
/** 預處理回分鏡給的描述（沒有就回固定的一句） */
const echoHint = (req: Parameters<typeof inputOf>[0]): FakeReply => ({ json: { positive: String(inputOf(req).hint ?? 'AI_PORTRAIT') } })

describe('注入', () => {
  it('注入的假服務會被用到：立繪畫完、存進存放', async () => {
    const g = setup()
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, id).status).toBe('done')
    expect(g.provider('main')!.requests).toHaveLength(1)
    expect(g.game.state.run).toMatch(RUN_ID_PATTERN)
    const vs = await g.img.versions(portraitKey(g.game.state.run!, PC))
    expect(vs).toHaveLength(1)
    expect(vs[0]).toMatchObject({ current: true, from: 'generate', source: 'main', subject: 'player:pc', adult: false, rating: 'general', mime: 'image/png' })
    expect(g.store.size).toBe(1)
  })

  it('沒有注入：加工作直接失敗，原因句對', async () => {
    const g = setup({ inject: false })
    const a = g.img.portrait(PC)
    const r = commit(g.game)
    const b = g.img.illustrate(r.id)
    expect(job(g.img, a)).toMatchObject({ status: 'failed', error: NO_IMAGE_SERVICE })
    expect(job(g.img, b)).toMatchObject({ status: 'failed', error: NO_IMAGE_SERVICE })
    expect(NO_IMAGE_SERVICE).toContain('還沒有設定生圖服務。')
  })
})

describe('人物（image.subject）', () => {
  it('兩個功能回答：照 from 排序合併，同一個 key 先到的算數', () => {
    const answers: Answers = {
      // 先註冊 feat_z，再註冊 feat_a：合併照 from 排序，feat_a 在前
      feat_z: { 'player:pc': { name: 'Z 的名字', facts: [{ key: 'look.hair', value: 'Z' }, { key: 'gear.outfit', value: '外套' }], text: 'Z 說' } },
      feat_a: { 'player:pc': { facts: [{ key: 'look.hair', value: 'A' }, { key: 'cyberware', value: '左臂・軍規' }], text: 'A 說' } },
    }
    const g = setup({ answers })
    const ask = askSubject(g.game.k, g.game.state, PC)
    expect(ask.ok).toBe(true)
    if (!ask.ok) return
    expect(ask.sheet.from).toEqual(['feat_a', 'feat_z'])
    expect(ask.sheet.facts).toEqual([{ key: 'look.hair', value: 'A' }, { key: 'cyberware', value: '左臂・軍規' }, { key: 'gear.outfit', value: '外套' }])
    expect(ask.sheet.name).toBe('Z 的名字')
    expect(ask.sheet.text).toBe('A 說\nZ 說')
  })

  it('沒有人回答：不能畫', async () => {
    const g = setup()
    const id = g.img.portrait({ kind: 'npc', id: 'npc_nobody' })
    expect(job(g.img, id)).toMatchObject({ status: 'failed', error: SUBJECT_NONE })
    expect(SUBJECT_NONE).toBe('這個人物沒有可以畫的資料。')
    expect(g.provider('main')?.requests ?? []).toHaveLength(0)
  })

  it('age 17 不畫；好幾個回答取最小的年齡', async () => {
    const answers: Answers = { feat_a: { 'npc:x': { age: 30, facts: [{ key: 'look.hair', value: 'x' }] } }, feat_b: { 'npc:x': { age: 17, facts: [] } } }
    const g = setup({ answers })
    const id = g.img.portrait({ kind: 'npc', id: 'x' })
    expect(job(g.img, id)).toMatchObject({ status: 'failed', error: SUBJECT_UNDERAGE })
    expect(SUBJECT_UNDERAGE).toBe('這個人物的年齡資料不到 18 歲，不畫。')
    // 預處理時再問一次：中途變成 17 的也不畫
    const g2 = setup()
    g2.img.pauseAll()
    const later = g2.img.portrait(NPC_B)
    g2.img.pause(later)
    g2.answers.feat_look!['npc:npc_b']!.age = 17
    g2.img.resume(later)
    await g2.img.idle()
    expect(job(g2.img, later)).toMatchObject({ status: 'failed', error: SUBJECT_UNDERAGE })
  })
})

describe('成人的事實與指紋', () => {
  // 0ek-E（照 ElondiaRPG）：預處理的 <input> 是模板組好的角色形象描述（文字），私處那一條在 Appearance 那一行（「private mark: P」）
  const privateIn = (fake: FakeProvider): boolean[] =>
    fake.requestsFor('image_prompt').map((r) => (sectionOf(r, 'input') ?? '').includes('private mark: P'))

  it('adult 的事實只在成人路由而且 intimate_body 開著時進預處理的輸入', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake })
    g.img.portrait(PC)
    await g.img.idle()
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    g.game.state.rules.contentOff = ['intimate_body']
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    expect(privateIn(fake)).toEqual([false, true, false])
    // 標籤對照的摘錄（描述的 Required tags 那一行）也一樣
    const excerpts = fake.requestsFor('image_prompt').map((r) => sectionOf(r, 'input') ?? '')
    expect(excerpts.map((e) => e.includes('private_P'))).toEqual([false, true, false])
  })

  it('AI 關著的退路：一般路由的正向裡沒有成人的標籤', async () => {
    const g = setup()
    g.img.portrait(PC)
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.positive).not.toContain('private_P')
    expect(g.provider('nsfw')!.requests[0]!.req.positive).toContain('private_P')
  })

  it('畫完立繪 stale 是 false；改一條事實變 true；改回來又是 false', async () => {
    const g = setup()
    g.img.portrait(PC)
    await g.img.idle()
    const key = g.img.portraitKey(PC)
    expect(await g.img.stale(key)).toBe(false)
    const fact = g.answers.feat_look!['player:pc']!.facts[0]!
    fact.value = 'black'
    expect(await g.img.stale(key)).toBe(true)
    fact.value = 'pink'
    expect(await g.img.stale(key)).toBe(false)
    // 成人的事實也算進指紋
    g.answers.feat_look!['player:pc']!.facts[2]!.value = 'Q'
    expect(await g.img.stale(key)).toBe(true)
    // 插圖、沒有畫過、沒有人回答的都是 false
    expect(await g.img.stale(g.img.portraitKey(NPC_B))).toBe(false)
    expect(await g.img.stale(`${runOf(g.game.state)}:r:r1@abc#1`)).toBe(false)
    expect(subjectPrint({ facts: [{ key: 'b', value: '1' }, { key: 'a', value: '2' }] })).toBe(subjectPrint({ facts: [{ key: 'a', value: '2' }, { key: 'b', value: '1' }] }))
  })
})

describe('兩個任務', () => {
  const input = (o: Record<string, unknown> = {}) => ({
    paragraphs: ['一', '二', '三'], cast: [{ ref: 'player', role: 'player', line: 'p' }, { ref: 'npc_b', role: 'party', line: 'b' }], count: 2, cap: 'general', pov: 'third', place: 'PLACE', mode: 'tags', prompts: PROMPTS, ...o,
  })
  const img = (o: Record<string, unknown> = {}) => ({ after: 1, rating: 'general', scene: 'S', characters: [{ ref: 'player', prompt: 'P' }], ...o })

  // 0ek-1 改了這一則：分鏡照 ElondiaRPG 寬鬆地讀（B7），after 超出範圍、不認得的人、多的張數、第 5 個人以後都是**略過**那一張或那個人，不再整份不過；
  // 一張都沒有才不過。評級超過上限照舊夾下來並記一筆。
  it('storyboard 的檢查：after 超出範圍的那一張、ref 不在名單的那個人、多的張數都略過；一張都沒有才不過；評級超過上限夾下來並記一筆', () => {
    const g = setup()
    const def = g.game.tasks.get('storyboard')!
    const ctx = { settings: g.game.settings }
    const check = (raw: unknown, o?: Record<string, unknown>) => def.check(raw, input(o) as never, ctx)
    expect(check({ images: [img({ after: 4 })] })).toMatchObject({ ok: false, errors: [expect.stringContaining('沒有一張寫出畫面')] })
    expect(check({ images: [img({ after: 0 })] }).ok).toBe(false)
    expect(check({ images: [img({ after: 0 }), img({ after: 2 })] })).toMatchObject({ ok: true, value: { images: [{ after: 2 }] } })
    expect(check({ images: [img({ characters: [{ ref: 'npc_x', prompt: 'P' }] })] })).toMatchObject({ ok: true, value: { images: [{ characters: [] }] } })
    expect(check({ images: [img({ after: 3 }), img({ after: 1 }), img({ after: 2 })] })).toMatchObject({ ok: true, value: { images: [{ after: 1 }, { after: 2 }] } })
    const five = check({ images: [img({ characters: [...Array.from({ length: 5 }, (_, i) => ({ ref: 'player', prompt: String(i) })), { ref: 'npc_b', prompt: 'B' }] })] })
    expect(five).toMatchObject({ ok: true, value: { images: [{ characters: [{ ref: 'player' }, { ref: 'npc_b' }] }] } })
    const clamped = check({ images: [img({ rating: 'explicit' })] })
    expect(clamped).toMatchObject({ ok: true, value: { images: [{ rating: 'general' }] }, clamps: [{ path: 'images[0].rating', from: 'explicit', to: 'general' }] })
    expect(check({ images: [img({ rating: 'explicit' })] }, { cap: 'explicit' })).toMatchObject({ ok: true, value: { images: [{ rating: 'explicit' }] }, clamps: [] })
  })

  it('image_prompt 的檢查：positive 要是不空的文字；內容照原樣（不做詞表檢查）', () => {
    const g = setup()
    const def = g.game.tasks.get('image_prompt')!
    const ctx = { settings: g.game.settings }
    expect(def.check({}, {} as never, ctx).ok).toBe(false)
    expect(def.check({ positive: '  ' }, {} as never, ctx).ok).toBe(false)
    expect(def.check({ positive: 'anything, (at:1.2)' }, {} as never, ctx)).toEqual({ ok: true, value: { positive: 'anything, (at:1.2)' } })
  })

  // 0ek-1 改了這一則（R1）：AI 全關時立繪照規則組（結果和以前的退路一樣）；紀錄插圖不畫（分鏡沒有退路了），試跑說原因。
  it('AI 關著：立繪照規則組，結果固定；紀錄插圖不畫，說原因', async () => {
    const g = setup()
    const r = commit(g.game, { args: { kind: 'talk', target: 'npc_c' } })
    const scenes = await g.img.preview({ kind: 'scenes', report: r.id })
    expect(scenes).toEqual({ ok: false, reason: SCENES_NEED_AI })
    const portrait = await g.img.preview({ kind: 'portrait', subject: PC })
    // 0ek-E（H6）：畫風接在最後
    expect(portrait.ok && portrait.items[0]!.request.positive).toBe(`hair_pink, BAND_A, BODY_FIXED, ${STYLE}`)
  })
})

describe('組提示詞', () => {
  it('人物資料的固定標籤（年齡段、體型）一定在正向裡，預處理的結果裡沒有也一樣；年齡段照年齡選', async () => {
    const fake = new FakeProvider({ byTask: { image_prompt: many(4, { json: { positive: 'ONLY_THIS' } }) } })
    const answers = baseAnswers()
    answers.feat_look!['npc:npc_b']!.age = 45
    const g = setup({ ai: fake, answers })
    g.img.portrait(PC)
    g.img.portrait(NPC_B)
    g.img.portrait(NPC_C)
    await g.img.idle()
    const pos = g.provider('main')!.requests.map((r) => r.req.positive)
    // 0ek-E（照 ElondiaRPG）：AI 預處理時畫風在描述模板裡、由預處理寫，程式不另外接
    expect(pos[0]).toBe('ONLY_THIS, BAND_A, BODY_FIXED')
    expect(pos[1]).toBe('ONLY_THIS, BAND_B, BODY_FIXED')
    // 沒有年齡資料：照最低的成年段
    expect(pos[2]).toBe('ONLY_THIS, BAND_A, BODY_FIXED')
  })

  it('負面提示詞：只有提示詞組的那一段加上這一張自己加的；預設只有畫質類', async () => {
    const g = setup({ prompts: { ...PROMPTS, negative: { general: '', adult: '' } } })
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.negative).toBeUndefined()
    g.img.studio(g.img.portraitKey(PC), { positive: 'x', negative: 'MY_NEG', params: { w: 832, h: 1216 }, adult: false })
    await g.img.idle()
    expect(g.provider('main')!.requests[1]!.req.negative).toBe('MY_NEG')
    const d = setup()
    d.img.portrait(PC)
    await d.img.idle()
    expect(d.provider('main')!.requests[0]!.req.negative).toBe(DEFAULT_NEGATIVE)
    expect(DEFAULT_IMAGE_PROMPTS.negative).toEqual({ general: DEFAULT_NEGATIVE, adult: DEFAULT_NEGATIVE })
    // 預設的年齡段與體型是空的（預設不寫年齡類的詞；由資料或玩家給）
    expect(DEFAULT_IMAGE_PROMPTS.tags.age).toEqual([])
    expect(DEFAULT_IMAGE_PROMPTS.tags.body).toBe('')
  })

  it('H5 那一句：兩個任務的請求都有、在規則的最後、不在任何段落 id 底下；覆寫段落也蓋不掉', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id)
    g.img.portrait(PC)
    await g.img.idle()
    for (const task of ['image_prompt', 'storyboard'] as const) {
      const reqs = fake.requestsFor(task)
      expect(reqs.length).toBeGreaterThan(0)
      for (const req of reqs) expect(req.system.endsWith(IMAGE_H5_RULE)).toBe(true)
      expect(imageRuleSections(task, sanitizeImagePrompts(PROMPTS)).some((s) => s.text.includes(IMAGE_H5_RULE))).toBe(false)
      const over = sanitizeImagePrompts({ ...PROMPTS, rules: { [task]: { role: 'R', framework: 'F', execution: 'E', 'hard.H16': 'NOPE', other: 'X' } } })
      const sys = imageSystem(task, over)
      expect(sys.endsWith(IMAGE_H5_RULE)).toBe(true)
      expect(sys).not.toContain('NOPE')
      expect(sys.startsWith('R\n\nF\n\n')).toBe(true)
    }
    expect(IMAGE_H5_RULE).toBe('所有人物都是成年人，寫成年的體型。')
    // 年齡段只收 18 以上的段
    expect(sanitizeImagePrompts({ tags: { age: [{ min: 16, tags: 'LOW' }, { min: 21, tags: 'OK' }] } }).tags.age).toEqual([{ min: 21, tags: 'OK' }])
  })

  it('H16 那一段的段落 id 是 hard.H16，一律帶著', () => {
    expect(IMAGE_H16_SECTION).toBe('hard.H16')
    for (const task of ['image_prompt', 'storyboard'] as const) {
      const sections = imageRuleSections(task, sanitizeImagePrompts(PROMPTS))
      expect(sections.map((s) => s.id)).toEqual(['role', 'framework', 'hard.H16', 'execution'])
      expect(imageSystem(task, sanitizeImagePrompts(PROMPTS))).toContain(sections.find((s) => s.id === 'hard.H16')!.text)
    }
  })

  it('正向提示詞不被引擎改寫或擋下：任意的預處理結果照原樣在裡面', async () => {
    const odd = 'whatever_token (weight:1.3), odd/words; 中文也行 [[x]]'
    const fake = new FakeProvider({ byTask: { image_prompt: [{ json: { positive: odd } }] } })
    const g = setup({ ai: fake })
    g.img.portrait(PC)
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.positive).toContain(odd)
  })

  it('caps 的夾值：固定尺寸取最接近的、步數夾範圍、不支援的參數拿掉並記一筆', async () => {
    const caps = normalizeCaps({ negative: false, seed: false, steps: { min: 1, max: 28 }, sizes: { fixed: [{ w: 1024, h: 1024 }, { w: 832, h: 1216 }, { w: 1216, h: 832 }] }, promptMode: 'tags' })
    const c = clampRequest({ positive: 'p', negative: 'n', params: { w: 800, h: 1200, seed: 5, steps: 40, cfg: 7, sampler: 'euler' }, adult: false, init: { key: 'k~1' } }, caps)
    expect(c.request.params).toEqual({ w: 832, h: 1216, steps: 28 })
    expect(c.request.negative).toBeUndefined()
    expect(c.request.init).toBeUndefined()
    expect(c.notes).toEqual(expect.arrayContaining(['這個服務不支援種子', '這個服務不支援 cfg', '這個服務不支援取樣器', '這個服務不支援負面提示詞', '這個服務不支援圖生圖']))
    // 經過佇列：夾過的提醒記在工作上
    const g = setup({ caps: { seed: false, sizes: { fixed: [{ w: 1024, h: 1024 }] } } })
    const id = g.img.studio(g.img.portraitKey(PC), { positive: 'x', params: { w: 900, h: 1100, seed: 9 }, adult: false })
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.params).toEqual({ w: 1024, h: 1024 })
    expect(job(g.img, id).notes).toContain('這個服務不支援種子')
  })

  it('第一人稱的 POV：主角不在人物裡、有第一人稱鏡頭的標籤', async () => {
    const plan = { images: [{ after: 2, rating: 'general', scene: 'SCENE_X', characters: [{ ref: 'player', prompt: 'PLAYER_POSE' }, { ref: 'npc_b', prompt: 'NPCB_POSE' }] }] }
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan }], image_prompt: many(4, echoHint) } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    g.img.illustrate(r.id, { pov: 'first' })
    await g.img.idle()
    const pos = g.provider('main')!.requests[0]!.req.positive
    // 0ek-E：分鏡一次寫完每個人（H5，不再每人問預處理）、畫風接在最後（H6）
    expect(pos).toBe(`${DEFAULT_IMAGE_PROMPTS.tags.pov}, SCENE_X, NPCB_POSE, BAND_A, BODY_FIXED, ${STYLE}`)
    expect(pos).not.toContain('PLAYER_POSE')
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
  })
})

describe('路由', () => {
  const plan = (ratings: string[]) => ({ images: ratings.map((rating, i) => ({ after: i + 1, rating, scene: `S${i + 1}`, characters: [{ ref: 'npc_b', prompt: `B${i + 1}` }] })) })

  it('非成人的紀錄：評級夾到 general、全部走一般', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan(['explicit', 'suggestive']) }], image_prompt: many(4, echoHint) } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    const id = g.img.illustrate(r.id, { count: 2 })
    await g.img.idle()
    expect(g.provider('main')!.requests.map((x) => x.req.adult)).toEqual([false, false])
    expect(g.provider('nsfw')?.requests ?? []).toHaveLength(0)
    expect(job(g.img, id).notes).toContain('這一段的插圖評級超過上限，降到上限。')
    const metas = await g.store.list('')
    expect(metas.map((m) => m.rating).sort()).toEqual(['general', 'general'])
  })

  // 0ek-1 改了這一則（K2，照 ElondiaRPG）：成人的紀錄整則走成人路由，不照每一張的評級分開走；評級照樣記在每一版上。
  it('成人的紀錄：整則都走成人（評級 general 的那一張也是）', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan(['explicit', 'general']) }], image_prompt: many(4, echoHint) } })
    const g = setup({ ai: fake })
    const r = commit(g.game, { adult: true })
    g.img.illustrate(r.id, { count: 2 })
    await g.img.idle()
    expect(g.provider('nsfw')!.requests.map((x) => [x.req.adult, x.req.positive.includes('S1'), x.req.positive.includes('S2')])).toEqual([[true, true, false], [true, false, true]])
    expect(g.provider('main')?.requests ?? []).toHaveLength(0)
    // 分鏡走成人的文字路由（0ek-E：插圖不再問預處理）
    expect(fake.requestsFor('storyboard')[0]!.adult).toBe(true)
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
    expect((await g.store.list('')).map((m) => [m.adult, m.rating]).sort()).toEqual([[true, 'explicit'], [true, 'general']])
  })

  // 0ek-1 改了這一則（K2）：成人路由沒設定好時整則失敗（照 ElondiaRPG 報錯），不送分鏡、不偷偷用一般的服務畫其餘幾張。
  it('成人路由沒設、或設的服務不收成人：整則失敗、說原因，什麼請求都不送', async () => {
    for (const o of [{ settings: { route: { general: 'main' } } }, { sources: { main: MAIN, nsfw: { ...NSFW, options: { caps: { adult: false } } } } }]) {
      const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan(['explicit', 'general']) }], image_prompt: many(4, echoHint) } })
      const g = setup({ ai: fake, ...o })
      const r = commit(g.game, { adult: true })
      const id = g.img.illustrate(r.id, { count: 2 })
      await g.img.idle()
      expect(job(g.img, id)).toMatchObject({ status: 'failed', error: ADULT_SCENES_NO_SERVICE, errorKind: 'service' })
      expect(g.img.illustrateBlock(r.id)).toEqual({ reason: ADULT_SCENES_NO_SERVICE, kind: 'service' })
      expect(g.img.jobs().filter((j) => j.kind === 'scene')).toEqual([])
      expect(fake.requestsFor('storyboard')).toHaveLength(0)
      expect(g.provider('main')?.requests ?? []).toHaveLength(0)
    }
    expect(NO_ADULT_SERVICE).toContain('成人場景沒有設定生圖服務。')
    expect(ADULT_SCENES_NO_SERVICE).toContain(NO_ADULT_SERVICE)
  })
})

describe('佇列', () => {
  it('三張依序：maxConcurrent 1 時一次一張；minIntervalMs 生效（注入的計時）', async () => {
    const g = setup({ caps: { maxConcurrent: 1, minIntervalMs: 1000 } })
    g.img.portrait(PC)
    g.img.portrait(NPC_B)
    g.img.portrait(NPC_C)
    await g.img.idle()
    const p = g.provider('main')!
    expect(p.requests).toHaveLength(3)
    expect(p.peak).toBe(1)
    const at = p.requests.map((r) => r.at)
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(1000)
    expect(g.img.jobs().every((j) => j.status === 'done')).toBe(true)
  })

  it('取消排隊中的、取消生成中的（假服務收到中斷）', async () => {
    const g = setup({ script: [{ hang: true }], settings: { concurrency: 1 } })
    const a = g.img.portrait(PC)
    const b = g.img.portrait(NPC_B)
    await until(() => job(g.img, a).status === 'render')
    expect(job(g.img, b).status).toBe('queued')
    expect(g.img.cancel(b)).toBe(true)
    expect(job(g.img, b).status).toBe('canceled')
    expect(g.img.cancel(a)).toBe(true)
    await g.img.idle()
    expect(job(g.img, a).status).toBe('canceled')
    expect(g.provider('main')!.aborted).toBe(1)
    expect(g.provider('main')!.requests).toHaveLength(1)
    expect(await g.store.list('')).toEqual([])
  })

  it('重試失敗的；調順序之後照新順序送；暫停與繼續', async () => {
    const g = setup({ script: [{ error: { kind: 'auth', message: '金鑰不對' } }] })
    const a = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, a)).toMatchObject({ status: 'failed', error: '金鑰不對' })
    expect(g.img.retry(a)).toBe(true)
    await g.img.idle()
    expect(job(g.img, a).status).toBe('done')

    const gate = deferred()
    const m = setup({ script: [{ wait: gate.promise }], settings: { concurrency: 1 } })
    const j1 = m.img.portrait(PC), j2 = m.img.portrait(NPC_B), j3 = m.img.portrait(NPC_C)
    await until(() => job(m.img, j1).status === 'render')
    expect(m.img.move(j1, 2)).toBe(false) // 生成中的不能動
    expect(m.img.move(j3, 1)).toBe(true)
    expect(m.img.jobs().map((j) => j.id)).toEqual([j1, j3, j2])
    expect(m.img.pause(j2)).toBe(true)
    gate.resolve()
    await m.img.idle()
    expect(m.provider('main')!.requests.map((r) => r.req.positive.includes('hair_green'))).toEqual([false, true])
    expect(job(m.img, j2).status).toBe('paused')
    expect(m.img.resume(j2)).toBe(true)
    await m.img.idle()
    expect(m.provider('main')!.requests.map((r) => /hair_(\w+)/.exec(r.req.positive)![1])).toEqual(['pink', 'green', 'blue'])
    expect(m.img.jobs().every((j) => j.status === 'done')).toBe(true)
  })

  it('rate_limit 照 retryAfterMs 等、最多 3 次；沒有就 5、10、20 秒；auth 不重試', async () => {
    const rl = (ms?: number): FakeImageScript => ({ error: { kind: 'rate_limit', ...(ms !== undefined ? { retryAfterMs: ms } : {}) } })
    const g = setup({ script: [rl(3000), rl(3000), rl(3000)] })
    const a = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, a)).toMatchObject({ status: 'done', tries: 3 })
    expect(g.sleeps).toEqual([3000, 3000, 3000])
    expect(g.provider('main')!.requests).toHaveLength(4)

    const h = setup({ script: [rl(), rl(), rl(), rl()] })
    const b = h.img.portrait(PC)
    await h.img.idle()
    expect(job(h.img, b).status).toBe('failed')
    expect(h.sleeps).toEqual([5000, 10000, 20000])
    expect(h.provider('main')!.requests).toHaveLength(4)

    const n = setup({ script: [{ error: { kind: 'network' } }, { error: { kind: 'overloaded' } }, { error: { kind: 'timeout' } }] })
    const c = n.img.portrait(PC)
    await n.img.idle()
    expect(job(n.img, c).status).toBe('failed')
    expect(n.sleeps).toEqual([2000, 8000])

    const x = setup({ script: [{ error: { kind: 'auth' } }] })
    const d = x.img.portrait(PC)
    await x.img.idle()
    expect(job(x.img, d).status).toBe('failed')
    expect(x.provider('main')!.requests).toHaveLength(1)
    expect(x.sleeps).toEqual([])
  })

  it('review：停在等你確認，confirm 帶著改過的正向送出，結果的 meta.from 是 studio', async () => {
    const g = setup({ settings: { review: true } })
    const a = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, a)).toMatchObject({ status: 'review', text: '等你確認' })
    expect(g.provider('main')?.requests ?? []).toHaveLength(0)
    expect(g.img.job(a)!.request!.positive).toContain('hair_pink')
    expect(g.img.confirm(a, { positive: 'EDITED', params: { seed: 42 } })).toBe(true)
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req).toMatchObject({ positive: 'EDITED', params: { seed: 42 } })
    const [meta] = await g.img.versions(g.img.portraitKey(PC))
    expect(meta).toMatchObject({ from: 'studio', positive: 'EDITED', seed: 42 })
    // 沒改就照 generate
    const b = g.img.portrait(NPC_B)
    await g.img.idle()
    g.img.confirm(b)
    await g.img.idle()
    expect((await g.img.versions(g.img.portraitKey(NPC_B)))[0]!.from).toBe('generate')
  })

  it('快照與還原：還原之後全部暫停、生成中的退回；別的局的丟掉並回報張數；JSON 裡沒有金鑰、沒有圖', async () => {
    const g = setup({ script: [{}, { hang: true }], settings: { concurrency: 1 } })
    const done = g.img.portrait(PC)
    await g.img.idle()
    const rendering = g.img.portrait(NPC_B)
    const queued = g.img.portrait(NPC_C)
    await until(() => job(g.img, rendering).status === 'render')
    const json = JSON.stringify(g.img.snapshot())
    expect(json).not.toContain('SECRET-KEY')
    expect(json).not.toContain('"fake":true')
    expect(json).not.toContain('apiKey')

    const h = setup()
    expect(h.img.restore(JSON.parse(json))).toEqual({ dropped: 0, paused: 2 })
    expect(h.img.jobs().map((j) => [j.id, j.status])).toEqual([[done, 'done'], [rendering, 'paused'], [queued, 'paused']])
    expect(h.provider('main')?.requests ?? []).toHaveLength(0)
    // 繼續：生成中退回的那一張不再預處理，直接送
    h.img.resumeAll()
    await h.img.idle()
    expect(h.img.jobs().every((j) => j.status === 'done')).toBe(true)
    expect(h.provider('main')!.requests).toHaveLength(2)

    const other = setup()
    expect(other.img.restore(JSON.parse(json), { run: 'another-run' })).toEqual({ dropped: 3, paused: 0 })
    expect(other.img.jobs()).toEqual([])
    // 新的工作 id 不和還原的撞
    expect(h.img.portrait(PC)).not.toBe(done)
    g.img.cancel(rendering)
  })

  // 0ek-1：AI 全關時紀錄插圖不畫（R1），這一則改用假的文字服務（AI 開著）跑分鏡。
  it('回退：回退到那份報告之前，它的插圖工作被取消（原因句對）；重用同一個 id 的新報告 stamp 不同', async () => {
    const g = setup({ script: [{ hang: true }], ai: new FakeProvider() })
    const r = commit(g.game)
    const stamp = reportStamp(r)
    g.img.illustrate(r.id)
    await until(() => g.img.jobs().some((j) => j.kind === 'scene' && j.status === 'render'))
    expect(g.game.undoSteps(1)).toBe(true)
    const scene = g.img.jobs().find((j) => j.kind === 'scene')!
    expect(scene).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
    expect(REWOUND_REASON).toBe('這段紀錄被回退了。')
    expect(g.provider('main')!.aborted).toBe(1)
    const r2 = commit(g.game, { action: 'test.other' })
    expect(r2.id).toBe(r.id)
    expect(reportStamp(r2)).not.toBe(stamp)
    // 還在排隊的插圖工作也一樣
    const h = setup({ settings: { concurrency: 1 }, script: [{ hang: true }], ai: new FakeProvider() })
    h.img.portrait(PC)
    const r3 = commit(h.game)
    const s = h.img.illustrate(r3.id)
    h.game.undoSteps(1)
    expect(job(h.img, s)).toMatchObject({ status: 'canceled', error: REWOUND_REASON })
    h.img.cancel(h.img.jobs()[0]!.id)
  })
})

describe('版本', () => {
  // 0ek-E（F4，照 ElondiaRPG）：新畫的立繪預設設成目前；目前那一版不能用 removeVersion 刪（要用 removeCurrent，目前換成前一版）
  it('新的一版預設成為目前；第 9 版進來時刪最舊的不是目前的；setCurrent 換目前；刪目前的那一版換成前一版', async () => {
    const g = setup()
    const key = g.img.portraitKey(PC)
    for (let i = 0; i < 9; i++) {
      g.img.portrait(PC)
      await g.img.idle()
      g.clock.t += 5
    }
    const vs = await g.img.versions(key)
    expect(vs).toHaveLength(8)
    expect(vs[7]!.current).toBe(true)
    expect(vs.filter((m) => m.current)).toHaveLength(1)
    expect(vs.map((m) => m.time)).toEqual([1005, 1010, 1015, 1020, 1025, 1030, 1035, 1040])
    expect(await g.img.setCurrent(key, vs[3]!.version)).toBe(true)
    const after = await g.img.versions(key)
    expect(after.filter((m) => m.current).map((m) => m.version)).toEqual([vs[3]!.version])
    expect(await g.img.removeVersion(key, vs[3]!.version)).toBe(false)
    expect(await g.img.removeCurrent(key)).toBe(true)
    expect((await g.img.current(key))!.version).toBe(vs[2]!.version)
    // 指定不設成目前
    g.img.portrait(PC, { current: false })
    await g.img.idle()
    expect((await g.img.current(key))!.version).toBe(vs[2]!.version)
  })

  it('pruneVersions 與 planStorage：不刪任何一張目前的那一版', () => {
    const m = (key: string, t: number, current = false, bytes = 100): ImageVersionMeta => ({
      key, version: `${key}~${t}`, subject: 's', current, from: 'generate', source: 'main', positive: '', params: { w: 1, h: 1 }, adult: false, rating: 'general', time: t, bytes, w: 1, h: 1,
    })
    expect(pruneVersions([m('a', 1, true), m('a', 2), m('a', 3), m('b', 1)], 2)).toEqual(['a~2'])
    expect(pruneVersions([m('a', 1, true), m('a', 2, true)], 1)).toEqual([])
    const metas = [m('a', 1, true), m('a', 2), m('b', 3, true), m('b', 4)]
    expect(planStorage(metas, 250)).toEqual({ remove: ['a~2', 'b~4'], bytes: 200, over: false })
    expect(planStorage(metas, 150)).toEqual({ remove: ['a~2', 'b~4'], bytes: 200, over: true })
    expect(planStorage(metas, 400)).toEqual({ remove: [], bytes: 400, over: false })
  })

  it('上傳也照總量上限修剪；刪完還超過就 storageOver', async () => {
    const MB = 1024 * 1024
    const g = setup({ settings: { storageMB: 50 } })
    const up = (key: string, bytes: number) => g.img.upload(key, {}, { w: 1, h: 1, mime: 'image/png', bytes })
    const key = g.img.portraitKey(PC)
    await up(key, 30 * MB)
    await up(key, 10 * MB)
    await up(key, 15 * MB)
    expect((await g.store.list('')).map((m) => m.bytes)).toEqual([30 * MB, 15 * MB])
    expect(g.img.storageOver).toBe(false)
    await up(g.img.portraitKey({ kind: 'npc', id: 'npc_b' }), 30 * MB)
    const left = await g.store.list('')
    expect(left.map((m) => m.bytes)).toEqual([30 * MB, 30 * MB])
    expect(left.every((m) => m.current && m.from === 'upload')).toBe(true)
    expect(g.img.storageOver).toBe(true)
  })

  it('微調：用那一版做圖生圖，記 parent 與 tweak', async () => {
    const g = setup()
    g.img.portrait(PC)
    await g.img.idle()
    const key = g.img.portraitKey(PC)
    const [first] = await g.img.versions(key)
    g.img.tweak(key, first!.version, { preset: 'smile' })
    await g.img.idle()
    const req = g.provider('main')!.requests[1]!.req
    expect(req.init).toEqual({ key: first!.version })
    expect(req.params.strength).toBe(0.5)
    expect(req.positive.endsWith('smile, happy')).toBe(true)
    const vs = await g.img.versions(key)
    // 0ek-E（照 ElondiaRPG）：微調的那一版預設設成目前
    expect(vs[1]).toMatchObject({ from: 'tweak', parent: first!.version, current: true })
  })
})

describe('自動觸發', () => {
  it('auto.scenes：off 不排、all 每則有正文的都排、adult 只有成人的紀錄', async () => {
    const count = (g: ReturnType<typeof setup>) => g.img.jobs().filter((j) => j.kind === 'scenes').length
    const off = setup()
    commit(off.game)
    expect(count(off)).toBe(0)
    // 0ek-1 改了這一則：AI 全關時紀錄插圖不畫（R1），自動也不排（照 ElondiaRPG 的 autoAllowed，默默不排、不留失敗的工作）；
    // 下面改用假的文字服務（AI 開著），分鏡照要的張數（2）畫。
    const aiOff = setup({ settings: { auto: { scenes: 'all', count: 2 } } })
    commit(aiOff.game)
    await aiOff.img.idle()
    expect(aiOff.img.jobs()).toEqual([])
    const all = setup({ settings: { auto: { scenes: 'all', count: 2 } }, ai: new FakeProvider() })
    commit(all.game)
    commit(all.game, { narration: {} })
    await all.img.idle()
    expect(count(all)).toBe(1)
    expect(all.img.jobs().filter((j) => j.kind === 'scene')).toHaveLength(2)
    const adult = setup({ settings: { auto: { scenes: 'adult' } }, ai: new FakeProvider() })
    commit(adult.game)
    await adult.img.idle()
    expect(count(adult)).toBe(0)
    // 0ek-E：自動排插圖之前先看這一則有沒有插圖（非同步），等一下才排
    commit(adult.game, { adult: true })
    await adult.img.idle()
    expect(count(adult)).toBe(1)
    // 沒有設定生圖服務：不排
    const none = setup({ inject: false, settings: { auto: { scenes: 'all', portrait: true } } })
    commit(none.game)
    await none.img.idle()
    expect(none.img.jobs()).toEqual([])
  })

  // 0ek-E 改了這一則（A4，照 ElondiaRPG）：自動立繪只畫「這份紀錄裡第一次出現在人際關係裡的人」（掛點 image.newcomers 回答），主角不畫
  it('auto.portrait：只畫 image.newcomers 回答的人，同一個人不重複排；主角、不能畫的人、已經有立繪的人不排', async () => {
    const answers = baseAnswers()
    answers.feat_look!['npc:npc_c']!.age = 17
    const g = setup({ answers, settings: { auto: { portrait: true } }, extra: [meetFeature()] })
    commit(g.game, { args: meetArgs(['pc', 'npc_b', 'npc_c']) })
    await g.img.idle()
    commit(g.game, { args: meetArgs(['npc_b']) })
    await g.img.idle()
    const portraits = g.img.jobs().filter((j) => j.kind === 'portrait')
    expect(portraits.map((j) => j.subject)).toEqual([NPC_B])
    expect(portraits.every((j) => j.status === 'done')).toBe(true)
    // 沒有人回答：不排
    const none = setup({ settings: { auto: { portrait: true } } })
    commit(none.game, { args: meetArgs(['npc_b']) })
    await none.img.idle()
    expect(none.img.jobs()).toEqual([])
    // 已經有立繪的人不排
    const h = setup({ settings: { auto: { portrait: true } }, extra: [meetFeature()] })
    h.img.portrait(NPC_B)
    await h.img.idle()
    commit(h.game, { args: meetArgs(['npc_b']) })
    await h.img.idle()
    expect(h.img.jobs().filter((j) => j.kind === 'portrait').map((j) => j.subject)).toEqual([NPC_B])
  })
})

describe('不改遊戲狀態', () => {
  // 0ek-E（L1，照 ElondiaRPG）：分鏡用掉的 token 記進那一則紀錄的 narration.usage（只經由 narration 變更往上加）；除了這一欄，狀態深度相等
  it('整串生圖前後 GameState 深度相等（嚴格模式照開；紀錄的 usage 只會變多）', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake, settings: { auto: { scenes: 'all', portrait: true } } })
    const r = commit(g.game, { adult: true, args: { kind: 'talk', target: 'npc_c' } })
    await g.img.idle()
    const before = clone(g.game.state)
    g.img.illustrate(r.id, { count: 3 })
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    const key = g.img.portraitKey(PC)
    const [v] = await g.img.versions(key)
    g.img.tweak(key, v!.version, { preset: 'variation' })
    await g.img.preview({ kind: 'scenes', report: r.id, count: 2 })
    await g.img.stale(key)
    await g.img.idle()
    const up = await g.img.upload(key, {}, { w: 1, h: 1, mime: 'image/png', bytes: 1 })
    expect(await g.img.setCurrent(key, up)).toBe(true)
    expect(await g.img.removeCurrent(key)).toBe(true)
    const withoutUsage = (st: typeof before): typeof before => {
      const c = clone(st)
      c.reports = c.reports.map((x) => { if (!x.narration) return x; const { usage: _usage, ...narration } = x.narration; return { ...x, narration } })
      return c
    }
    expect(withoutUsage(g.game.state)).toEqual(withoutUsage(before))
    const tokens = (st: typeof before): number => st.reports.reduce((n, x) => n + (x.narration?.usage?.input ?? 0) + (x.narration?.usage?.output ?? 0), 0)
    expect(tokens(g.game.state)).toBeGreaterThan(tokens(before))
    expect(g.img.jobs().filter((j) => j.status === 'failed')).toEqual([])
    expect(DEFAULT_IMAGE_SETTINGS).toMatchObject({ auto: { portrait: false, scenes: 'off', count: 1 }, review: false, maxVersions: 8, concurrency: 2 })
  })
})

// ---- M7-image-fix（dev/work/M7-image-fix.md）：性別經成人過濾、預設從資料讀、局的 id ----

/** 有性別、成人的事實都用好認的值（找字串用）。 */
const sexAnswers = (): Answers => ({
  feat_look: {
    'player:pc': { name: '主角', sex: 'SEX_F', age: 25, facts: [{ key: 'look.hair', value: 'pink' }, { key: 'look.private.mark', value: 'PRIV_MARK', adult: true }] },
    'npc:npc_b': { name: '阿B', sex: 'SEX_M', age: 30, facts: [{ key: 'look.hair', value: 'blue' }] },
  },
})

describe('M7-image-fix：性別是成人的事實', () => {
  it('合併成一條 { key: sex, adult: true }（排最前面、第一個給的算數）；SubjectSheet 沒有頂層的 sex；功能直接寫 key 是 sex 的也當成人的', () => {
    const merged = mergeSubject(PC, [
      { from: 'b', sex: 'SEX_B', facts: [{ key: 'look.hair', value: 'x' }] },
      { from: 'a', sex: 'SEX_A', facts: [{ key: SEX_FACT_KEY, value: 'IGNORED' }] },
    ])
    expect(merged.ok && merged.sheet.facts).toEqual([{ key: SEX_FACT_KEY, value: 'SEX_A', adult: true }, { key: 'look.hair', value: 'x' }])
    expect(merged.ok && 'sex' in merged.sheet).toBe(false)
    const raw = mergeSubject(PC, [{ from: 'a', facts: [{ key: SEX_FACT_KEY, value: 'SEX_RAW' }] }])
    expect(raw.ok && raw.sheet.facts).toEqual([{ key: SEX_FACT_KEY, value: 'SEX_RAW', adult: true }])
    // 只有性別也算有資料（一般路由看不到，但成人路由畫得了）
    expect(mergeSubject(PC, [{ from: 'a', sex: 'SEX_ONLY', facts: [] }]).ok).toBe(true)
  })

  it('預處理的輸入只在成人路由而且 intimate_body 開著時有性別', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake, answers: sexAnswers() })
    g.img.portrait(PC)
    await g.img.idle()
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    g.game.state.rules.contentOff = ['intimate_body']
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    // 0ek-E：<input> 是模板組好的描述（文字）；性別接在 Character 那一行的性別後面
    const inputs = fake.requestsFor('image_prompt').map((r) => sectionOf(r, 'input') ?? '')
    expect(inputs.map((x) => x.includes('SEX_F'))).toEqual([false, true, false])
  })

  it('標籤對照的性別（AI 關著的退路）：一般路由的正向沒有，成人路由有；關掉 intimate_body 也沒有', async () => {
    const prompts = { ...PROMPTS, tags: { ...PROMPTS.tags, facts: { ...PROMPTS.tags.facts, [SEX_FACT_KEY]: { values: { SEX_F: 'SEXTAG_F' } } } } }
    const g = setup({ answers: sexAnswers(), prompts })
    g.img.portrait(PC)
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    expect(g.provider('main')!.requests[0]!.req.positive).not.toContain('SEXTAG_F')
    expect(g.provider('nsfw')!.requests[0]!.req.positive).toContain('SEXTAG_F')
    g.game.state.rules.contentOff = ['intimate_body']
    g.img.portrait(PC, { adult: true })
    await g.img.idle()
    expect(g.provider('nsfw')!.requests[1]!.req.positive).not.toContain('SEXTAG_F')
  })

  it('分鏡的候選人物摘要也照路由篩：一般的紀錄看不到性別與成人的事實，成人的紀錄看得到', async () => {
    const fake = new FakeProvider()
    const g = setup({ ai: fake, answers: sexAnswers() })
    const plain = commit(g.game)
    g.img.illustrate(plain.id)
    await g.img.idle()
    const adult = commit(g.game, { adult: true, action: 'test.adult' })
    g.img.illustrate(adult.id)
    await g.img.idle()
    // 0ek-E：<input> 是文字，「可以登場的人：」之後一人一行
    const casts = fake.requestsFor('storyboard').map((r) => (sectionOf(r, 'input') ?? '').split('可以登場的人：')[1] ?? '')
    expect(casts).toHaveLength(2)
    expect(casts[0]).toContain('pink')
    for (const word of ['SEX_F', 'SEX_M', 'PRIV_MARK']) expect(casts[0]).not.toContain(word)
    for (const word of ['SEX_F', 'SEX_M', 'PRIV_MARK']) expect(casts[1]).toContain(word)
  })

  it('指紋算進性別：性別變了 stale 是 true', async () => {
    const g = setup({ answers: sexAnswers() })
    g.img.portrait(PC)
    await g.img.idle()
    const key = g.img.portraitKey(PC)
    expect(await g.img.stale(key)).toBe(false)
    g.answers.feat_look!['player:pc']!.sex = 'SEX_X'
    expect(await g.img.stale(key)).toBe(true)
  })
})

describe('M7-image-fix：預設從資料讀（GameOptions.imageDefaults）', () => {
  const DATA = {
    style: 'd2',
    styles: [{ id: 'd1', name: '一', text: 'DATA_STYLE_1' }, { id: 'd2', name: '二', text: 'DATA_STYLE_2' }],
    tags: { facts: { 'look.hair': { any: 'datahair_{v}' } }, pov: 'DATA_POV', place: 'DATA_PLACE', places: { test: 'DATA_DISTRICT' } },
    negative: { general: 'DATA_NEG', adult: 'DATA_NEG_ADULT' },
    tweaks: [{ id: 'subtle', name: '小幅變化', text: 'DATA_TWEAK', strength: 0.3 }],
    sizes: { portrait: { w: 768, h: 1152 }, scene: { w: 1152, h: 768 } },
  }

  it('資料的預設當底：沒給提示詞組時整份照資料；資料缺的欄位用程式裡的現值', async () => {
    const g = setup({ defaults: DATA, prompts: null })
    g.img.portrait(PC)
    await g.img.idle()
    const req = g.provider('main')!.requests[0]!.req
    // 0ek-E（H6）：畫風接在最後
    expect(req.positive).toBe('datahair_pink, DATA_STYLE_2')
    expect(req.negative).toBe('DATA_NEG')
    expect(req.params).toMatchObject({ w: 768, h: 1152 })
    expect(g.img.prompts).toEqual(g.img.defaults)
    expect(g.img.defaults.tweaks).toEqual(DATA.tweaks)
    // 資料沒寫的 rules 用程式裡的（空的覆寫）
    expect(g.img.defaults.rules).toEqual({})
    // 沒給資料：程式裡的 DEFAULT_IMAGE_PROMPTS
    const d = setup({ prompts: null })
    expect(d.img.defaults).toEqual(sanitizeImagePrompts(DEFAULT_IMAGE_PROMPTS))
  })

  it('提示詞組缺的欄位用資料的預設、給了的那一格整格用給的；setPrompts 也一樣', async () => {
    const g = setup({ defaults: DATA, prompts: { negative: { general: 'MINE' }, tags: { facts: { 'look.private': { any: 'p_{v}' } } } } })
    expect(g.img.prompts.negative).toEqual({ general: 'MINE', adult: 'DATA_NEG_ADULT' })
    expect(g.img.prompts.tags.facts).toEqual({ 'look.private': { any: 'p_{v}' } })
    expect(g.img.prompts.tags.pov).toBe('DATA_POV')
    expect(g.img.prompts.style).toBe('d2')
    g.img.setPrompts({ style: 'd1' })
    expect(g.img.prompts.style).toBe('d1')
    expect(g.img.prompts.negative.general).toBe('DATA_NEG')
    // 回傳的是副本：改了不影響預設
    const copy = g.img.defaults
    copy.negative.general = 'CHANGED'
    copy.styles.push({ id: 'x', name: 'x', text: 'x' })
    expect(g.img.defaults.negative.general).toBe('DATA_NEG')
    expect(g.img.defaults.styles).toHaveLength(2)
  })

  it('資料的預設和玩家的提示詞組走同一套清理：年齡段只收 18 以上的段', () => {
    const raw = { ...DATA, tags: { ...DATA.tags, age: [{ min: 17, tags: 'NO' }, { min: 18, tags: 'DATA_BAND' }], body: 'DATA_BODY' } }
    expect(sanitizeImageDefaults(raw).tags).toMatchObject({ age: [{ min: 18, tags: 'DATA_BAND' }], body: 'DATA_BODY' })
    const g = setup({ defaults: raw, prompts: null })
    expect(g.img.defaults.tags).toMatchObject({ age: [{ min: 18, tags: 'DATA_BAND' }], body: 'DATA_BODY' })
    g.img.setPrompts({ tags: { age: [{ min: 17, tags: 'NO' }, { min: 21, tags: 'MINE_BAND' }], body: 'MINE_BODY' } })
    expect(g.img.prompts.tags).toMatchObject({ age: [{ min: 21, tags: 'MINE_BAND' }], body: 'MINE_BODY' })
  })

  it('H5 照舊接在系統提示的最後：資料的預設寫了 rules 也只收 role、framework、execution', () => {
    const p = sanitizeImageDefaults({ rules: { image_prompt: { role: 'DATA_ROLE', 'hard.H16': 'NO', extra: 'NO' }, storyboard: { execution: 'DATA_EXEC' } } })
    expect(p.rules).toEqual({ image_prompt: { role: 'DATA_ROLE' }, storyboard: { execution: 'DATA_EXEC' } })
    for (const task of ['image_prompt', 'storyboard'] as const) {
      const sys = imageSystem(task, p)
      expect(sys.endsWith(IMAGE_H5_RULE)).toBe(true)
      expect(sys).not.toContain('NO')
    }
  })

})

describe('M7-image-fix：局的 id（GameState.run）', () => {
  it('開局產生：同一組開局參數同一個 id、不推進亂數；給了合格的 run 就用它，不合格的照種子推', () => {
    const open = (o: { seed: number; run?: string }) => {
      const game = new Game()
      game.newGame(o)
      return game.state
    }
    const a = open({ seed: 5 }), b = open({ seed: 5 }), c = open({ seed: 6 })
    expect(a.run).toMatch(/^g[0-9a-z]{14}$/)
    expect(a.run).toBe(b.run)
    expect(a.run).not.toBe(c.run)
    expect(a.rng).toEqual({ seed: 5, cursor: 0 })
    expect(a.run).toBe(newRunId({ seed: 5, cursor: 0 }))
    expect(open({ seed: 5, run: 'ui-run_01' }).run).toBe('ui-run_01')
    for (const bad of ['', 'a:b', 'a~b', 'x'.repeat(65), '有中文']) expect(open({ seed: 5, run: bad }).run).toBe(a.run)
  })

  it('生圖的鍵用局的 id；舊狀態沒有 run（或寫法不合格）退回種子', async () => {
    const g = setup({ run: 'run_A' })
    expect(runOf(g.game.state)).toBe('run_A')
    expect(g.img.portraitKey(PC)).toBe('run_A:p:player:pc')
    g.img.portrait(PC)
    await g.img.idle()
    expect((await g.store.list('run_A:'))).toHaveLength(1)
    expect(runOf({ rng: { seed: 42, cursor: 3 } })).toBe('42')
    expect(runOf({ rng: { seed: 42, cursor: 3 }, run: 'a:b' })).toBe('42')
  })

  it('同一個種子、不同 run 的兩局不共用：還原佇列的快照時別的局的工作丟掉', async () => {
    const g = setup({ run: 'run_A', script: [{ hang: true }] })
    g.img.portrait(PC)
    await until(() => g.img.jobs()[0]!.status === 'render')
    const json = JSON.stringify(g.img.snapshot())
    const same = setup({ run: 'run_A' })
    expect(same.img.restore(JSON.parse(json))).toEqual({ dropped: 0, paused: 1 })
    const other = setup({ run: 'run_B' })
    expect(other.img.restore(JSON.parse(json))).toEqual({ dropped: 1, paused: 0 })
    g.img.cancel(g.img.jobs()[0]!.id)
  })

  it('存檔讀檔帶著局的 id；舊存檔沒有就沒有（讀的人退回種子）；寫法不合格的拿掉，不擋讀檔', () => {
    const g = setup({ run: 'run_A' })
    const text = g.game.save()
    const h = setup({ run: 'run_B' })
    expect(h.game.load(text)).toBeNull()
    expect(h.game.state.run).toBe('run_A')
    const edit = (fn: (state: Record<string, unknown>) => void): string => {
      const file = JSON.parse(text) as { state: Record<string, unknown> }
      fn(file.state)
      return JSON.stringify(file)
    }
    expect(h.game.load(edit((s) => { delete s.run }))).toBeNull()
    expect(h.game.state.run).toBeUndefined()
    expect(runOf(h.game.state)).toBe(String(TEST_SEED))
    expect(h.game.load(edit((s) => { s.run = 'a:b' }))).toBeNull()
    expect('run' in h.game.state).toBe(false)
    expect(h.img.portraitKey(PC)).toBe(`${TEST_SEED}:p:player:pc`)
  })
})
