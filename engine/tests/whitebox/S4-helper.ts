// 白箱 S4 共用的假環境（dev/work/long-run-2026-12-23.md 第二節）：假的生圖服務、可以弄壞的圖庫、假的文字服務商。不送任何真的請求。
// 計時是注入的：sleep 不真的等（要停在等待時傳 holdSleep）。

import type { Feature, FakeImageScript, ImageCaps, ImageJobView, ImageProviderFactory, ImageResult, ImageSource, ImageSubjectPart, ImageVersionMeta, Report, ReportDraft } from '../../src'
import { AiError, DEFAULT_IMAGE_PROMPTS, FakeProvider, Game, MemoryImageStore, fakeImageFactory } from '../../src'
import { clone } from '../../src/core/util/clone'
import { TEST_SEED, makeActor, makeState } from '../../src/testkit'

export type Answer = Omit<ImageSubjectPart, 'from'>

export const S4_ANSWERS = (): Record<string, Answer> => ({
  'player:pc': { name: '主角', age: 25, facts: [{ key: 'look.hair', value: 'pink' }] },
  'npc:npc_b': { name: '阿B', age: 30, facts: [{ key: 'look.hair', value: 'blue' }] },
  'npc:npc_c': { name: '阿C', age: 28, facts: [{ key: 'look.hair', value: 'green' }] },
})

export const S4_PROMPTS = {
  ...DEFAULT_IMAGE_PROMPTS,
  tags: { ...DEFAULT_IMAGE_PROMPTS.tags, facts: { 'look.hair': { any: 'hair_{v}' } }, age: [{ min: 18, tags: 'BAND_A' }], body: 'BODY_FIXED' },
}

/** 瀏覽器說空間滿了的那個錯誤。 */
export const QUOTA = (): Error => Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' })

/** 可以弄壞的圖庫：下一次的哪個動作丟錯；put 可以卡住（等測試放行）。 */
export class ShakyStore extends MemoryImageStore {
  failPut = 0
  failRemove = 0
  failList = 0
  /** 有值時每次 list 先等它 */
  holdList: Promise<unknown> | null = null
  holdPut: Promise<unknown> | null = null
  override async put(key: string, data: unknown, meta: ImageVersionMeta): Promise<void> {
    if (this.holdPut) await this.holdPut
    if (this.failPut > 0) { this.failPut--; throw QUOTA() }
    return super.put(key, data, meta)
  }
  override async remove(key: string): Promise<void> {
    if (this.failRemove > 0) { this.failRemove--; throw new Error('remove 失敗') }
    return super.remove(key)
  }
  override async list(prefix: string): Promise<ImageVersionMeta[]> {
    if (this.holdList) await this.holdList
    if (this.failList > 0) { this.failList--; throw new Error('資料庫打不開') }
    return super.list(prefix)
  }
}

export interface S4Setup {
  ai?: FakeProvider
  answers?: Record<string, Answer>
  caps?: Partial<ImageCaps>
  script?: FakeImageScript[]
  settings?: Record<string, unknown>
  sources?: Record<string, ImageSource>
  factory?: ImageProviderFactory
  store?: MemoryImageStore
  prompts?: unknown
  /** 每次要等待時先等這個（回 undefined 就不等） */
  holdSleep?: (ms: number) => Promise<unknown> | undefined
  extra?: Feature[]
  /** 不改成測試用的狀態（照 newGame 出來的） */
  bare?: boolean
}

export const MAIN: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }
export const OTHER: ImageSource = { name: 'other', provider: 'fake', model: 'fake-other' }
export const NSFW: ImageSource = { name: 'nsfw', provider: 'fake', model: 'fake-nsfw' }

/** image.newcomers：紀錄的 args.meet 列的人。 */
const meetFeature: Feature = {
  id: 'feat_meet',
  install(k) {
    k.hooks.on('image.newcomers', 'feat_meet', ({ report }) => {
      const meet = (report.args as { meet?: unknown } | undefined)?.meet
      return Array.isArray(meet) ? meet.map((id) => ({ kind: 'npc', id: String(id) })) : undefined
    })
  },
}
export const meetArgs = (...ids: string[]): ReportDraft['args'] => ({ kind: 'test.scene', meet: ids }) as unknown as ReportDraft['args']

export function s4(o: S4Setup = {}) {
  const clock = { t: 1_000 }
  const sleeps: number[] = []
  const now = (): number => clock.t
  const sleep = async (ms: number, signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) throw new AiError('cancel', '取消')
    sleeps.push(ms)
    const hold = o.holdSleep?.(ms)
    if (hold) {
      await new Promise<void>((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new AiError('cancel', '取消')), { once: true })
        void hold.then(() => resolve())
      })
    }
    clock.t += ms
  }
  const answers = o.answers ?? S4_ANSWERS()
  const look: Feature = {
    id: 'feat_look',
    install(k) {
      k.hooks.on('image.subject', 'feat_look', ({ subject }) => {
        const a = answers[`${subject.kind}:${subject.id}`]
        return a ? { from: 'feat_look', ...clone(a) } : undefined
      })
    },
  }
  const fake = fakeImageFactory({ ...(o.caps ? { caps: o.caps } : {}), ...(o.script ? { script: o.script } : {}), now })
  const store = o.store ?? new MemoryImageStore()
  const game = new Game({
    features: [look, meetFeature, ...(o.extra ?? [])], strict: true, ai: o.ai ? { ai: 1 } : { ai: 0 }, fakeProvider: o.ai ?? null, now, sleep, idleTimeoutMs: 200,
    imageProviders: { fake: o.factory ?? fake }, imageSources: o.sources ?? { main: MAIN, other: OTHER, nsfw: NSFW },
    imageStore: store, imageSettings: { route: { general: 'main', adult: 'nsfw' }, ...o.settings }, imagePrompts: o.prompts ?? S4_PROMPTS,
  })
  const fill = (): void => {
    if (o.bare) return
    const s = makeState({ actors: [makeActor({ id: 'npc_b', name: '阿B', role: 'companion' }), makeActor({ id: 'npc_c', name: '阿C', role: 'npc' })] })
    Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules, run: game.state.run })
    game.undo.clear()
  }
  game.newGame({ seed: TEST_SEED, run: 'run_a' })
  fill()
  const provider = (name: string) => fake.made.filter((p) => p.source.name === name).at(-1)
  /** 送到某個來源（沒給是全部）的請求 */
  const sent = (name?: string): string[] => fake.made.filter((p) => !name || p.source.name === name).flatMap((p) => p.requests.map((r) => r.req.positive))
  /** 開新的一局（run 不同），擺成同樣的測試狀態 */
  const another = (run = 'run_b'): void => { game.newGame({ seed: TEST_SEED, run }); fill() }
  return { game, img: game.images, store, clock, sleeps, fake, provider, sent, answers, another }
}

/** 提交一則有正文的紀錄（三段）。 */
export function commit(game: Game, o: Partial<ReportDraft> = {}): Report {
  return game.commit({
    kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' },
    party: [{ id: 'pc', name: '主角' }, { id: 'npc_b', name: '阿B' }], timeline: [], changes: [],
    outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '第一段。\n第二段。\n第三段。' }, ...o,
  })[0]!
}

export const PC = { kind: 'player', id: 'pc' }
export const NPC_B = { kind: 'npc', id: 'npc_b' }
export const NPC_C = { kind: 'npc', id: 'npc_c' }

export const job = (g: { img: Game['images'] }, id: string): ImageJobView => g.img.jobs().find((j) => j.id === id)!
export const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms))
export async function until(cond: () => boolean, what = '條件'): Promise<void> {
  for (let i = 0; i < 300 && !cond(); i++) await tick()
  if (!cond()) throw new Error(`等不到：${what}`)
}
export function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void
  const promise = new Promise<void>((r) => { resolve = r })
  return { promise, resolve }
}
/** 分鏡的回覆：第 1～n 段之後各一張，阿B 入鏡。 */
export const plan = (n: number) => ({ images: Array.from({ length: n }, (_, i) => ({ after: i + 1, rating: 'general', scene: `S${i + 1}`, characters: [{ id: 'npc_b', prompt: `B${i + 1}` }] })) })
export const board = (n: number) => ({ text: JSON.stringify(plan(n)) })
export const result = (o: Partial<ImageResult> = {}): ImageResult => ({ data: { ok: true }, w: 1024, h: 1024, mime: 'image/png', bytes: 1000, ...o })
