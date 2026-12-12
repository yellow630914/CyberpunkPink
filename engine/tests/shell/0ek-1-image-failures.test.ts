// 0ek-1（dev/work/0ek-1-image-failures.md；dev/adr/0110）的驗收：生圖照 ElondiaRPG 改的第一張，引擎部分。
// - 分鏡與預處理失敗（被拒、回覆是空的、不是 JSON、被截斷、連線錯誤、模型來源沒設定好）時停下寫原因、可以重試，不送規則組（退路）的請求。
// - AI 全關（R1）：立繪照規則組（prep: 'rules'）；紀錄插圖不畫（illustrateBlock 說原因）。
// - 分鏡寬鬆地讀、預處理的標籤去重（B7）。成人的紀錄整則走成人路由（K2）。工作的檢視帶 ahead、part、batch、prep（E2）。
// 用假的文字服務（FakeProvider）與假的生圖服務（fakeImageFactory）；計時是注入的。
// 跑法：npx vitest run tests/shell/0ek-1-image-failures.test.ts
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Feature, FakeReply, FakeImageScript, ImageCaps, ImageJobView, ImageSource, ImageSubjectPart, Report, ReportDraft } from '../../src'
import {
  ADULT_SCENES_NO_SERVICE, AiError, DEFAULT_IMAGE_PROMPTS, FakeProvider, Game, IMAGE_RATINGS, MemoryImageStore, SCENES_NEED_AI, checkStoryboard, cleanTags, extractStoryboardJson,
  fakeImageFactory, queueAheadText, ratingRank, readImagePrompt, sceneProgressText,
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
    },
  }
}

const ANSWERS: Record<string, Answer> = {
  'player:pc': { name: '主角', age: 25, facts: [{ key: 'look.hair', value: 'pink' }] },
  'npc:npc_b': { name: '阿B', age: 30, facts: [{ key: 'look.hair', value: 'blue' }] },
}
const PROMPTS = {
  ...DEFAULT_IMAGE_PROMPTS,
  tags: { ...DEFAULT_IMAGE_PROMPTS.tags, facts: { 'look.hair': { any: 'hair_{v}' } }, age: [{ min: 18, tags: 'BAND_A' }], body: 'BODY_FIXED' },
}
const STYLE = DEFAULT_IMAGE_PROMPTS.styles[0]!.text
const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }
const NSFW: ImageSource = { name: 'nsfw', provider: 'fake', model: 'fake-nsfw' }

interface Setup {
  /** AI 開著、接這個假的文字服務 */
  ai?: FakeProvider
  /** AI 開著、但沒有假的文字服務也沒有設定來源（正式模式沒填金鑰） */
  aiNoSource?: boolean
  caps?: Partial<ImageCaps>
  script?: FakeImageScript[]
  settings?: Record<string, unknown>
}

function setup(o: Setup = {}) {
  const clock = { t: 1_000 }
  const now = (): number => clock.t
  const sleep = async (ms: number, signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) throw new AiError('cancel', '取消')
    clock.t += ms
  }
  const factory = fakeImageFactory({ ...(o.caps ? { caps: o.caps } : {}), ...(o.script ? { script: o.script } : {}), now })
  const game = new Game({
    features: [subjectFeature('feat_look', ANSWERS)], strict: true,
    ai: o.ai || o.aiNoSource ? { ai: 1 } : { ai: 0 }, fakeProvider: o.ai ?? null, now, sleep, idleTimeoutMs: 200,
    imageProviders: { fake: factory }, imageSources: { main: MAIN, nsfw: NSFW },
    imageStore: new MemoryImageStore(), imageSettings: { route: { general: 'main', adult: 'nsfw' }, ...o.settings }, imagePrompts: PROMPTS,
  })
  game.newGame({ seed: TEST_SEED })
  const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' })] })
  Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules })
  game.undo.clear()
  const provider = (name: string) => factory.made.find((p) => p.source.name === name)
  /** 送到生圖服務的請求一共幾個 */
  const renders = (): number => factory.made.reduce((n, p) => n + p.requests.length, 0)
  return { game, img: game.images, clock, factory, provider, renders }
}

function commit(game: Game, o: Partial<ReportDraft> = {}): Report {
  return game.commit({
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '第一段。\n第二段。\n第三段。' }, ...o,
  })[0]!
}

const PC = { kind: 'player', id: 'pc' }
const NPC_B = { kind: 'npc', id: 'npc_b' }
const job = (img: Game['images'], id: string): ImageJobView => img.jobs().find((j) => j.id === id)!
const many = (n: number, e: FakeReply): FakeReply[] => Array.from({ length: n }, () => e)
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++) await tick()
  if (!cond()) throw new Error('等不到')
}
const plan = (n: number) => ({ images: Array.from({ length: n }, (_, i) => ({ after: i + 1, rating: 'general', scene: `S${i + 1}`, characters: [{ ref: 'npc_b', prompt: `B${i + 1}` }] })) })

describe('分鏡失敗：停下、寫原因、可以重試，不送退路的請求', () => {
  it('被拒：原因寫「可能被模型拒絕（成人內容）」與來源；不展開、不送生圖；重試後照常畫', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ refusal: true, refusalCategory: 'sexual' }] } })
    const g = setup({ ai: fake })
    const r = commit(g.game)
    const id = g.img.illustrate(r.id, { count: 2 })
    await g.img.idle()
    const v = job(g.img, id)
    expect(v).toMatchObject({ status: 'failed', errorKind: 'refusal' })
    expect(v.error).toContain('整理分鏡的 AI 拒絕了這次請求')
    expect(v.error).toContain('sexual')
    expect(v.error).toContain('可能被模型拒絕（成人內容）')
    expect(v.error).toContain('紀錄插圖的分鏡')
    expect(fake.requestsFor('storyboard')).toHaveLength(1) // 被拒不自動重試
    expect(g.img.jobs().filter((j) => j.kind === 'scene')).toEqual([])
    expect(g.renders()).toBe(0)
    // 重試：這次分鏡照常（假的服務商自動模式）
    expect(g.img.retry(id)).toBe(true)
    await g.img.idle()
    expect(job(g.img, id).status).toBe('done')
    expect(job(g.img, id).error).toBeUndefined()
    expect(g.img.jobs().filter((j) => j.kind === 'scene').map((j) => j.status)).toEqual(['done', 'done'])
  })

  it('回覆是空的：照 Elondia 說「可能被模型拒絕或輸出額度被思考用完」，建議換來源或調高輸出上限', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: many(4, { text: '' }) } })
    const g = setup({ ai: fake })
    const id = g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    const v = job(g.img, id)
    expect(v).toMatchObject({ status: 'failed', errorKind: 'validation' })
    expect(v.error).toContain('回覆是空的')
    expect(v.error).toContain('輸出額度被思考用完')
    expect(v.error).toContain('調高它的輸出上限')
    expect(g.renders()).toBe(0)
  })

  it('不是 JSON：原因帶回覆的前 80 字；自動重試時告訴 AI 要交 JSON', async () => {
    const said = '抱歉，我不能'.repeat(20)
    const fake = new FakeProvider({ byTask: { storyboard: many(4, { text: said }) } })
    const g = setup({ ai: fake })
    const id = g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    const v = job(g.img, id)
    expect(v.status).toBe('failed')
    expect(v.error).toContain('整理分鏡的 AI 沒有回傳 JSON')
    expect(v.error).toContain(`「${said.slice(0, 80)}…」`)
    const second = fake.requestsFor('storyboard')[1]!
    expect(second.messages.map((m) => m.content).join('\n')).toContain('回覆不是 JSON')
  })

  it('被截斷而一張都沒寫完：說輸出額度不夠；寫完幾張的照畫那幾張並記一筆', async () => {
    const cut = '```json\n{"images": [{"after": 1, "rating": "general", "scene": "S1", "charac'
    const g = setup({ ai: new FakeProvider({ byTask: { storyboard: many(4, { text: cut }) } }) })
    const id = g.img.illustrate(commit(g.game).id, { count: 2 })
    await g.img.idle()
    expect(job(g.img, id).error).toContain('回覆被截斷了')
    expect(job(g.img, id).error).toContain('少畫幾張')
    const half = '{"images": [{"after": 1, "rating": "general", "scene": "S1", "characters": []}, {"after": 2, "scene": "S'
    const h = setup({ ai: new FakeProvider({ byTask: { storyboard: [{ text: half }] } }) })
    const hid = h.img.illustrate(commit(h.game).id, { count: 2 })
    await h.img.idle()
    expect(job(h.img, hid)).toMatchObject({ status: 'done', notes: ['分鏡的回覆被截斷了，只畫寫完的那幾張。'] })
    expect(h.img.jobs().filter((j) => j.kind === 'scene')).toHaveLength(1)
  })

  it('連線錯誤：自動重試完還是失敗，原因寫來源與錯誤', async () => {
    const g = setup({ ai: new FakeProvider({ byTask: { storyboard: many(4, { networkError: '連不上' }) } }) })
    const id = g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', errorKind: 'network' })
    expect(job(g.img, id).error).toMatch(/^整理分鏡失敗（.+）：/)
    expect(g.renders()).toBe(0)
  })

  it('模型來源沒設定好（AI 開著、正式模式沒填金鑰）：說要用哪個來源、到哪裡換；errorKind 是 no_source', async () => {
    const g = setup({ aiNoSource: true })
    const id = g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', errorKind: 'no_source' })
    expect(job(g.img, id).error).toBe('整理插圖的分鏡要用 AI 工坊「模型與路由」裡「紀錄插圖的分鏡」的模型來源（主力），還沒設定好。')
    expect(g.renders()).toBe(0)
    // 成人的紀錄：說成人路由的「成人的圖像」
    const aid = g.img.illustrate(commit(g.game, { adult: true }).id)
    await g.img.idle()
    expect(job(g.img, aid).error).toContain('「成人路由」裡「成人的圖像」')
    // 按鈕不因為文字來源灰掉（照 Elondia：按下去才說原因）
    expect(g.img.illustrateBlock()).toBeNull()
  })
})

describe('預處理失敗：停下、寫原因、可以重試，不用規則組', () => {
  it('立繪的預處理被拒：失敗、說原因；不送生圖；重試後畫完、prep 是 ai', async () => {
    const fake = new FakeProvider({ byTask: { image_prompt: [{ refusal: true }] } })
    const g = setup({ ai: fake })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', errorKind: 'refusal' })
    expect(job(g.img, id).error).toContain('預處理被模型拒絕了')
    expect(job(g.img, id).error).toContain('可能被模型拒絕（成人內容）')
    expect(g.renders()).toBe(0)
    expect(g.img.retry(id)).toBe(true)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'done', prep: 'ai' })
    expect(g.provider('main')!.requests[0]!.req.positive).toContain('fake portrait')
  })

  it('預處理回空的：「模型沒有回傳預處理的結果」；預處理的模型來源沒設定好：說來源', async () => {
    const g = setup({ ai: new FakeProvider({ byTask: { image_prompt: many(4, { text: '```\n```' }) } }) })
    const id = g.img.portrait(PC)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', errorKind: 'validation' })
    expect(job(g.img, id).error).toContain('模型沒有回傳預處理的結果')
    expect(g.renders()).toBe(0)
    const h = setup({ aiNoSource: true })
    const hid = h.img.portrait(PC)
    await h.img.idle()
    expect(job(h.img, hid)).toMatchObject({ status: 'failed', errorKind: 'no_source' })
    expect(job(h.img, hid).error).toContain('預處理要用 AI 工坊「模型與路由」裡「生成立繪、紀錄插圖」的模型來源')
    expect(h.renders()).toBe(0)
  })

  // 0ek-E（H5，照 ElondiaRPG）：分鏡一次寫完每個人的提示詞，插圖不再每人問一次預處理；預處理被拒不影響插圖
  it('插圖不問預處理：預處理會被拒也照畫；第幾張／共幾張、整則的進度', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan(2) }], image_prompt: [{ refusal: true }] } })
    const g = setup({ ai: fake, settings: { concurrency: 1 } })
    const sid = g.img.illustrate(commit(g.game).id, { count: 2 })
    await g.img.idle()
    const scenes = g.img.jobs().filter((j) => j.kind === 'scene')
    expect(scenes.map((j) => [j.status, j.part, j.errorKind ?? null])).toEqual([['done', { n: 1, of: 2 }, null], ['done', { n: 2, of: 2 }, null]])
    expect(job(g.img, sid).batch).toEqual({ done: 2, failed: 0, total: 2 })
    expect(fake.requestsFor('image_prompt')).toHaveLength(0)
    expect(g.renders()).toBe(2)
  })
})

describe('AI 全關（R1）', () => {
  it('立繪照規則組（prep 是 rules，等你確認時介面寫「用規則組組好了」）；不送文字請求', async () => {
    const g = setup()
    const id = g.img.portrait(PC, { review: true })
    await until(() => job(g.img, id).status === 'review')
    expect(job(g.img, id).prep).toBe('rules')
    // 0ek-E（H6）：畫風接在最後
    expect(g.img.job(id)!.request!.positive).toBe(`hair_pink, BAND_A, BODY_FIXED, ${STYLE}`)
    const on = setup({ ai: new FakeProvider() })
    const oid = on.img.portrait(PC, { review: true })
    await until(() => job(on.img, oid).status === 'review')
    expect(job(on.img, oid).prep).toBe('ai')
  })

  it('紀錄插圖不畫：illustrateBlock 說原因（介面灰掉按鈕）；按了直接失敗（ai_off），不送分鏡、不送生圖', async () => {
    const g = setup()
    const r = commit(g.game)
    expect(g.img.illustrateBlock(r.id)).toEqual({ reason: SCENES_NEED_AI, kind: 'ai_off' })
    expect(g.img.illustrateBlock()).toEqual({ reason: SCENES_NEED_AI, kind: 'ai_off' })
    const id = g.img.illustrate(r.id)
    await g.img.idle()
    expect(job(g.img, id)).toMatchObject({ status: 'failed', error: SCENES_NEED_AI, errorKind: 'ai_off' })
    expect(g.renders()).toBe(0)
    // 自動插圖也不排（不留失敗的工作）
    const auto = setup({ settings: { auto: { scenes: 'all' } } })
    commit(auto.game)
    await auto.img.idle()
    expect(auto.img.jobs()).toEqual([])
  })

  it('分鏡之後才關 AI：還沒畫的那幾張失敗（ai_off）、說原因；打開 AI 重試就畫', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: plan(1) }] } })
    const g = setup({ ai: fake })
    const sid = g.img.illustrate(commit(g.game).id, { review: true })
    await until(() => g.img.jobs().some((j) => j.kind === 'scene' && j.status === 'review'))
    // 等確認的那一張已經預處理好：關 AI 之後確認照樣送（已經有請求）
    const scene = g.img.jobs().find((j) => j.kind === 'scene')!
    expect(scene.prep).toBe('ai')
    g.game.setAiSettings({ ...g.game.settings, ai: false })
    expect(g.img.retry(sid)).toBe(false) // scenes 已經完成
    expect(g.img.cancel(scene.id)).toBe(true)
    expect(g.img.retry(scene.id, { fresh: true })).toBe(true)
    await g.img.idle()
    expect(job(g.img, scene.id)).toMatchObject({ status: 'failed', error: SCENES_NEED_AI, errorKind: 'ai_off' })
    g.game.setAiSettings({ ...g.game.settings, ai: true })
    expect(g.img.retry(scene.id, { fresh: true })).toBe(true)
    await until(() => job(g.img, scene.id).status === 'review')
  })
})

describe('分鏡寬鬆地讀、標籤去重（B7，照 Elondia）', () => {
  it('程式碼框、前後的說明、after 寫成「第 2 段」、多餘的逗號、人物寫名字都讀得懂', async () => {
    const text = '好的，這是分鏡：\n```json\n{"images": [{"after": "第2段", "rating": "general", "scene": "S2", "characters": [{"ref": "阿B", "position": "右邊", "prompt": "B2"},],},]}\n```\n以上。'
    const g = setup({ ai: new FakeProvider({ byTask: { storyboard: [{ text }] } }) })
    g.img.illustrate(commit(g.game).id)
    await g.img.idle()
    const scene = g.img.jobs().find((j) => j.kind === 'scene')!
    expect(g.img.job(scene.id)!.plan).toEqual({ after: 2, rating: 'general', scene: 'S2', characters: [{ ref: 'npc_b', position: 'right', prompt: 'B2' }] })
    expect(scene.status).toBe('done')
  })

  it('預處理的標籤：拿掉程式碼框與「tags:」、不分大小寫去重', async () => {
    const g = setup({ ai: new FakeProvider({ byTask: { image_prompt: [{ text: '```\ntags: a, b, A, c\nb, d\n```' }] } }) })
    g.img.portrait(PC)
    await g.img.idle()
    // 0ek-E（照 ElondiaRPG）：AI 預處理時畫風在描述模板的 Art style 那一行，由預處理寫進去，程式不另外接；固定標籤照接
    expect(g.provider('main')!.requests[0]!.req.positive).toBe('a, b, c, d, BAND_A, BODY_FIXED')
  })

  it('純函式：cleanTags、readImagePrompt、extractStoryboardJson', () => {
    expect(cleanTags('```\nTags:\n"a", `b`,  A ，c、b\n```')).toBe('a, b, c')
    expect(cleanTags('prompt: x  y, X  Y')).toBe('x y')
    // 0g7：性質測試 F 找到的反例——去引號之後頭尾又露出空白，要整理到不再變（冪等）
    expect(cleanTags("! '")).toBe('!')
    expect(cleanTags(cleanTags(`" ' a ' "`))).toBe(cleanTags(`" ' a ' "`))
    expect(readImagePrompt('{"positive": "a, a, b"}', 'tags')).toBe('a, b')
    expect(readImagePrompt({ positive: ' natural sentence. ' }, 'sentence')).toBe('natural sentence.')
    expect(readImagePrompt('{強調}, a', 'tags')).toBe('{強調}, a')
    expect(extractStoryboardJson('')).toEqual({ ok: false, problem: 'empty' })
    expect(extractStoryboardJson('不要')).toEqual({ ok: false, problem: 'not_json', excerpt: '不要' })
    expect(extractStoryboardJson('{"images": [')).toEqual({ ok: false, problem: 'truncated' })
    expect(extractStoryboardJson('{"images": [{"after": "7", "scene": "x"}]}')).toEqual({ ok: true, raw: { images: [{ after: 7, scene: 'x' }] }, truncated: false })
    expect(extractStoryboardJson('{"images": [{"after": 1, "scene": "a{b}"}, {"after": 2')).toEqual({ ok: true, raw: { images: [{ after: 1, scene: 'a{b}' }] }, truncated: true })
  })
})

describe('成人的紀錄整則走成人路由（K2）', () => {
  it('分鏡、預處理、生圖都走成人；成人路由沒設定好時按鈕就說原因（介面灰掉）', async () => {
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: { images: [{ after: 3, rating: 'suggestive', scene: 'S', characters: [] }] } }] } })
    const g = setup({ ai: fake })
    const r = commit(g.game, { adult: true })
    const id = g.img.illustrate(r.id)
    expect(job(g.img, id).adult).toBe(true)
    await g.img.idle()
    expect(fake.requestsFor('storyboard')[0]!.adult).toBe(true)
    expect(g.provider('nsfw')!.requests.map((x) => x.req.adult)).toEqual([true])
    expect(g.provider('main')?.requests ?? []).toHaveLength(0)
    const h = setup({ ai: new FakeProvider(), settings: { route: { general: 'main' } } })
    const hr = commit(h.game, { adult: true })
    expect(h.img.illustrateBlock(hr.id)).toEqual({ reason: ADULT_SCENES_NO_SERVICE, kind: 'service' })
    expect(h.img.illustrateBlock(commit(h.game).id)).toBeNull()
  })
})

describe('工作的檢視：前面還有幾張、第幾張／共幾張（E2）', () => {
  it('排隊的 ahead 是佔著名額的加上排在前面的；等同一個服務的 ahead 是那個服務正在畫的加上排在前面的', async () => {
    const g = setup({ settings: { concurrency: 2 }, caps: { maxConcurrent: 1 }, script: [{ hang: true }] })
    const a = g.img.portrait(PC)
    const b = g.img.portrait(NPC_B)
    const c = g.img.portrait(PC)
    const d = g.img.portrait(NPC_B)
    await until(() => job(g.img, a).status === 'render' && job(g.img, b).status === 'waiting')
    expect(job(g.img, a).ahead).toBeUndefined()
    expect(job(g.img, b).ahead).toBe(1)
    expect([job(g.img, c).ahead, job(g.img, d).ahead]).toEqual([2, 3])
    expect(queueAheadText(job(g.img, c).ahead!)).toBe('排隊中（前面還有 2 張）…')
    expect(queueAheadText(0)).toBe('排隊中…')
    for (const id of [a, b, c, d]) g.img.cancel(id)
  })

  it('一則紀錄的插圖：每一張帶第幾張、共幾張；母工作帶整則的進度', async () => {
    const g = setup({ ai: new FakeProvider() })
    const sid = g.img.illustrate(commit(g.game).id, { count: 3 })
    await g.img.idle()
    expect(g.img.jobs().filter((j) => j.kind === 'scene').map((j) => j.part)).toEqual([{ n: 1, of: 3 }, { n: 2, of: 3 }, { n: 3, of: 3 }])
    expect(job(g.img, sid).batch).toEqual({ done: 3, failed: 0, total: 3 })
    expect(sceneProgressText(0, 3)).toBe('生成插圖中（1／3）…')
    expect(sceneProgressText(3, 3)).toBe('生成插圖中（3／3）…')
  })

  it('快照：prep 與 part 跟著存、還原；形狀不對的丟掉', async () => {
    const g = setup({ ai: new FakeProvider() })
    g.img.illustrate(commit(g.game).id, { count: 2 })
    await g.img.idle()
    const snap = JSON.parse(JSON.stringify(g.img.snapshot())) as { jobs: Array<Record<string, unknown>> }
    snap.jobs[1]!.prep = 'magic'
    snap.jobs[2]!.part = { n: 'x' }
    const h = setup()
    h.img.restore(snap, { run: g.game.state.run! })
    const scenes = h.img.jobs().filter((j) => j.kind === 'scene')
    expect(scenes.map((j) => [j.prep ?? null, j.part ?? null])).toEqual([[null, { n: 1, of: 2 }], ['ai', null]])
  })
})

describe('性質：寬鬆地讀也守住形狀', () => {
  const cast = [{ ref: 'player', role: 'player' as const, line: 'p', name: '主角', subject: PC }, { ref: 'npc_b', role: 'party' as const, line: 'b', name: '阿B', subject: NPC_B }]
  const anyChar = fc.record({ ref: fc.constantFrom('player', 'npc_b', '阿B', 'npc_x', '', 3), position: fc.constantFrom('左', 'right', '中間', 'top', undefined), prompt: fc.constantFrom('P', '', '  ', 1) }, { requiredKeys: [] })
  const anyImage = fc.record({
    after: fc.oneof(fc.integer({ min: -2, max: 8 }), fc.constantFrom('2', '第3段', 1.5, null)),
    rating: fc.constantFrom('general', 'suggestive', 'explicit', 'nsfw', undefined),
    scene: fc.constantFrom('S', '', '  ', undefined, 7),
    characters: fc.array(anyChar, { maxLength: 7 }),
  }, { requiredKeys: [] })

  it('不變式 2975 E：checkStoryboard 的結果每張 after 在段落範圍內、不重複、照順序、張數不超過、人物最多 4 個而且認得不重複、位置與評級合法', () => {
    fc.assert(fc.property(fc.array(anyImage, { maxLength: 9 }), fc.integer({ min: 1, max: 6 }), fc.integer({ min: 1, max: 6 }), fc.constantFrom(...IMAGE_RATINGS), (images, n, count, cap) => {
      const got = checkStoryboard({ images }, { paragraphs: Array.from({ length: n }, (_, i) => `p${i}`), cast, count, cap })
      if (!got.ok) return
      const afters = got.value.images.map((x) => x.after)
      expect(afters.length).toBeGreaterThan(0)
      expect(afters.length).toBeLessThanOrEqual(count)
      expect([...afters].sort((a, b) => a - b)).toEqual(afters)
      expect(new Set(afters).size).toBe(afters.length)
      for (const img of got.value.images) {
        expect(img.after >= 1 && img.after <= n).toBe(true)
        expect(img.scene.trim()).not.toBe('')
        expect(ratingRank(img.rating)).toBeLessThanOrEqual(ratingRank(cap))
        expect(img.characters.length).toBeLessThanOrEqual(4)
        expect(new Set(img.characters.map((c) => c.ref)).size).toBe(img.characters.length)
        for (const c of img.characters) {
          expect(['player', 'npc_b']).toContain(c.ref)
          expect(['left', 'center', 'right']).toContain(c.position)
          expect(c.prompt.trim()).not.toBe('')
        }
      }
    }), { numRuns: 300 })
  })

  it('不變式 2976 F：cleanTags 冪等，結果沒有空的標籤、沒有不分大小寫重複的標籤；extractStoryboardJson 對任何文字都不丟錯', () => {
    fc.assert(fc.property(fc.string({ maxLength: 80 }), (text) => {
      const once = cleanTags(text)
      expect(cleanTags(once)).toBe(once)
      const tags = once ? once.split(', ') : []
      expect(tags.every((t) => t.trim() !== '')).toBe(true)
      expect(new Set(tags.map((t) => t.toLowerCase())).size).toBe(tags.length)
      expect(() => extractStoryboardJson(text)).not.toThrow()
    }), { numRuns: 500 })
  })
})
