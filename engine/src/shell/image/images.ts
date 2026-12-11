// L7 外殼：Game.images（生圖對介面的入口；dev/work/M7-image-core.md 第 7、8 項）。
// 把人物資料、兩個任務、組提示詞、路由、佇列、版本與自動觸發接起來。佇列與版本不進 GameState、不改遊戲狀態：
// 這裡只讀狀態（掛點 image.subject 照嚴格模式檢查）。
// 0ek-1（照 ElondiaRPG；dev/adr/0110）：
// - 分鏡與預處理失敗（模型來源沒設定好、被拒、回覆是空的、讀不出來、被截斷而一張都沒寫完、連線錯誤）時停下，原因寫在工作上，可以重試；不再默默用規則組。
// - AI 全關（R1）：立繪照規則組（等於 Elondia 的「不預處理」，工作帶 prep: 'rules'）；紀錄插圖不畫（illustrateBlock 說原因，介面照它灰掉按鈕）。
// - 成人的紀錄整則走成人路由（K2）：分鏡、每一張的預處理與生圖都用成人的；成人路由沒設定好時整則失敗，不偷偷用一般的服務。

import type { Kernel } from '../../core/kernel'
import type { Probe } from '../../core/state/probe'
import { logArchiveOf } from '../../core/state/archive'
import type { GameState, ImageSubjectRef, Report } from '../../core/types'
import type { AiSettings } from '../ai/settings'
import type { TaskDef, TaskEnv, TaskOutcome, TaskRegistry } from '../ai/tasks'
import { runTask } from '../ai/tasks'
import type { ComposeChar } from './compose'
import { clampRequest, composeRequest, fixedTags, joinPrompt, positionCenter, tagExcerpt } from './compose'
import type { ImageResolve, ImageRoute } from './hub'
import { ImageHub, NO_ADULT_SERVICE } from './hub'
import type { ImagePrompts } from './prompts'
import { IMAGE_PROMPT_TASK, STORYBOARD_TASK, sanitizeImageDefaults, sanitizeImagePrompts, styleText } from './prompts'
import type { ImageErrorKind, ImageJob, ImageJobSpec, ImageJobView, ImagePrepared, ImagePrepareResult, ImageQueueSnapshot } from './queue'
import { FINISHED_STATUSES, ImageQueue, REWOUND_REASON } from './queue'
import type { CastEntry } from './report'
import { AUTO_SCENES_MAX, MANUAL_SCENES_MAX, PLAYER_REF, autoCount, findReport, hasProse, ratingCap, reportCast, reportParagraphs, reportRoute, reportStamp } from './report'
import type { ImageSettings } from './settings'
import { DEFAULT_IMAGE_SETTINGS, sanitizeImageSettings } from './settings'
import type { SubjectAsk } from './subject'
import { askSubject, sheetView, subjectLine, subjectPrint } from './subject'
import type { ImagePromptInput, ImagePromptOutput, StoryboardImage, StoryboardInput, StoryboardPlan } from './tasks'
import { imagePromptFallback, storyboardProblemOf } from './tasks'
import type { ImageCaps, ImageFrom, ImageProviderFactory, ImageProviderId, ImageRating, ImageRef, ImageRequest, ImageSource, ImageStore, ImageVersionMeta } from './types'
import { MemoryImageStore, addVersion, attachKey, parseImageKey, portraitKey, removeVersion, requestOf, runOf, sceneKey, setCurrentVersion, updateMeta } from './versions'

export const REPORT_MISSING = '找不到這段紀錄。'
export const VERSION_MISSING = '找不到這一版。'
export const NO_IMG2IMG = '這個服務不支援圖生圖。'
/** AI 全關時不畫紀錄插圖（R1：插圖要 AI 整理分鏡；立繪照樣可以畫，用規則組）。 */
export const SCENES_NEED_AI = 'AI 全關時不畫紀錄插圖：插圖要用 AI 整理分鏡。到設定打開 AI 才能畫（立繪照樣可以畫，用規則組）。'
/** 成人的紀錄整則走成人的生圖服務（K2）；成人路由沒設定好時整則不畫。 */
export const ADULT_SCENES_NO_SERVICE = `這段是成人的紀錄，整則的插圖都走成人的生圖服務。${NO_ADULT_SERVICE}到設定的生圖「路由」選一個收成人內容的服務。`
const MB = 1024 * 1024

/** 不能畫的原因與分類（illustrateBlock；介面照它灰掉按鈕、寫原因）。 */
export interface ImageBlock {
  reason: string
  kind: ImageErrorKind
}

/** 預處理或分鏡要用的文字模型來源：用不用得上、名字、玩家到哪裡換。 */
interface TextSource {
  ok: boolean
  name: string
  where: string
}

/** 分鏡失敗的原因（照 ElondiaRPG sceneInfo.ts 的句子；來源寫出名字與玩家到哪裡換）。 */
function storyboardFailure(out: TaskOutcome<unknown>, src: TextSource): ImageBlock {
  const err = out.error
  const last = out.attempts[out.attempts.length - 1]
  if (err?.kind === 'refusal') {
    const cat = last?.refusal?.category
    return { kind: 'refusal', reason: `整理分鏡的 AI 拒絕了這次請求（${src.name}${cat ? `：${cat}` : ''}）：可能被模型拒絕（成人內容）。可以換${src.where}的模型來源。` }
  }
  if (err?.kind === 'validation' || err?.kind === 'format') {
    const got = storyboardProblemOf(last?.raw ?? '')
    const reason = got.problem === 'empty'
      ? `整理分鏡的 AI 回覆是空的（${src.name}）：可能被模型拒絕（成人內容）或輸出額度被思考用完。可以換${src.where}的模型來源，或調高它的輸出上限。`
      : got.problem === 'not_json'
        ? `整理分鏡的 AI 沒有回傳 JSON（${src.name}）：「${got.excerpt ?? ''}」`
        : got.problem === 'truncated'
          ? `整理分鏡的 AI 回覆被截斷了（${src.name}，輸出額度不夠）：可以調高${src.where}的模型來源的輸出上限，或少畫幾張。`
          : `整理分鏡的 AI（${src.name}）沒有寫出畫面（scene）。`
    return { kind: err.kind, reason }
  }
  return { kind: err?.kind ?? 'validation', reason: `整理分鏡失敗（${src.name}）：${err?.message ?? '沒有結果'}` }
}

/** 預處理失敗的原因（照 ElondiaRPG imageInfo.ts 的句子）。 */
function promptFailure(out: TaskOutcome<unknown>, src: TextSource): ImageBlock {
  const err = out.error
  const last = out.attempts[out.attempts.length - 1]
  if (err?.kind === 'refusal') {
    const cat = last?.refusal?.category
    return { kind: 'refusal', reason: `預處理被模型拒絕了（${src.name}${cat ? `：${cat}` : ''}）：可能被模型拒絕（成人內容）。可以換${src.where}的模型來源。` }
  }
  if (err?.kind === 'validation' || err?.kind === 'format') {
    return { kind: err.kind, reason: `模型沒有回傳預處理的結果（${src.name}）：可能被模型拒絕（成人內容）或輸出額度被思考用完。可以換${src.where}的模型來源，或調高它的輸出上限。` }
  }
  return { kind: err?.kind ?? 'validation', reason: `預處理失敗（${src.name}）：${err?.message ?? '沒有結果'}` }
}

/** GameImages 從 Game 拿的東西（kernel、狀態、任務的登錄表換包時會換：用 getter 讀現在的）。 */
export interface GameImagesHost {
  readonly k: Kernel
  readonly state: GameState
  readonly tasks: TaskRegistry
  aiSettings(): AiSettings
  taskEnv: TaskEnv
  probe: Probe
  now(): number
  sleep?(ms: number, signal?: AbortSignal): Promise<void>
}

export interface GameImagesOptions {
  providers?: Partial<Record<ImageProviderId, ImageProviderFactory>>
  /** 存圖的地方；沒給用記憶體的（關掉就沒了） */
  store?: ImageStore
  sources?: Record<string, ImageSource>
  /** ImageSettings（介面存的原樣；這裡消毒） */
  settings?: unknown
  /** 生圖的提示詞（提示詞組的 image 那一塊；這裡消毒）。缺的欄位用 defaults */
  prompts?: unknown
  /**
   * 生圖提示詞的預設（engine/data/image/ 的 IMAGE_DEFAULTS；M7-image-fix 第 2 項）：sanitizeImageDefaults 清過當 prompts 的底。
   * 沒給用程式裡的 DEFAULT_IMAGE_PROMPTS。和玩家的提示詞組走同一套清理（年齡段只收 18 以上的段）
   */
  defaults?: unknown
}

/** 加一張立繪的選項：adult 是玩家在進階裡明確選成人；review 這一張要等確認；current 完成後設成目前。 */
export interface PortraitOpts {
  adult?: boolean
  review?: boolean
  current?: boolean
}

/** 紀錄插圖的選項：count 張數（手動最多 6）；pov 視角（first 是第一人稱的鏡頭）；manual 預設 true（自動觸發是 false）。 */
export interface IllustrateOpts {
  count?: number
  review?: boolean
  pov?: 'first' | 'third'
  manual?: boolean
}

export interface TweakOpts {
  /** 微調的預設 id（ImagePrompts.tweaks） */
  preset?: string
  /** 自己寫的一句（有寫就用它，不用預設的） */
  text?: string
  strength?: number
  current?: boolean
  review?: boolean
}

export interface StudioOpts {
  from?: ImageFrom
  /** 從哪一版改（沒寫用請求的 init） */
  base?: string
  current?: boolean
  note?: string
  rating?: ImageRating
}

/** 試跑（只預處理、組好提示詞、不送出）的對象。 */
export type ImagePreviewSpec =
  | { kind: 'portrait'; subject: ImageSubjectRef; adult?: boolean }
  | { kind: 'scenes'; report: string; count?: number; pov?: 'first' | 'third'; manual?: boolean }
  | { kind: 'tweak'; key: string; version: string; preset?: string; text?: string; strength?: number }

export interface ImagePreviewItem {
  key: string
  route: ImageRoute
  source: string
  request: ImageRequest
  notes: string[]
  rating: ImageRating
  plan?: StoryboardImage
  sheet?: string
}

export type ImagePreview = { ok: true; items: ImagePreviewItem[]; notes: string[] } | { ok: false; reason: string }

const realSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('取消'))
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = (): void => { clearTimeout(t); reject(new Error('取消')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

const CANCELED = '取消'

/** 一則紀錄的一張插圖（GameImages.scenesOf）。 */
export interface SceneImages {
  /** 這一張的鍵（`<run>:r:<reportId>@<stamp>#<n>`） */
  key: string
  /** 插在第幾段之後 */
  n: number
  /** 目前那一版；都沒選過是 null */
  current: ImageVersionMeta | null
  /** 有幾版 */
  versions: number
}

export class GameImages {
  readonly hub: ImageHub
  readonly store: ImageStore
  readonly queue: ImageQueue
  private _settings: ImageSettings
  private _prompts: ImagePrompts
  /** 提示詞的預設（資料的，或程式裡的）：_prompts 缺的欄位從這裡補，「恢復預設」也讀它 */
  private readonly _defaults: ImagePrompts
  /** 自動排過立繪的鍵（同一個人不重複排） */
  private autoAsked = new Set<string>()
  /** 自動觸發還在查存放的那幾件（idle 要等它們） */
  private pending = new Set<Promise<unknown>>()

  constructor(private host: GameImagesHost, o: GameImagesOptions = {}) {
    this.hub = new ImageHub(o.sources ?? {})
    for (const [id, f] of Object.entries(o.providers ?? {})) if (typeof f === 'function') this.hub.factories[id] = f
    this.store = o.store ?? new MemoryImageStore()
    this._settings = o.settings === undefined ? structuredSettings(DEFAULT_IMAGE_SETTINGS) : sanitizeImageSettings(o.settings)
    this._defaults = sanitizeImageDefaults(o.defaults)
    this._prompts = sanitizeImagePrompts(o.prompts, this._defaults)
    const self = this
    this.queue = new ImageQueue({
      now: () => host.now(),
      sleep: (ms, signal) => (host.sleep ?? realSleep)(ms, signal),
      probe: host.probe,
      settings: () => self._settings,
      hub: this.hub,
      store: this.store,
      run: () => runOf(host.state),
      prepare: (job, signal) => self.prepare(job, signal),
    })
  }

  // ---- 設定 ----

  get settings(): ImageSettings {
    return structuredSettings(this._settings)
  }

  /** 換生圖的設定（介面存的原樣傳進來；這裡消毒）。並行上限變大時，等著的接著送。 */
  setSettings(raw: unknown): void {
    this._settings = sanitizeImageSettings(raw)
    this.queue.kick()
  }

  get prompts(): ImagePrompts {
    return sanitizeImagePrompts(this._prompts, this._defaults)
  }

  /** 提示詞的預設（資料的 IMAGE_DEFAULTS，或程式裡的；介面的「恢復預設」「和預設比較」讀它）。回傳的是副本。 */
  get defaults(): ImagePrompts {
    return sanitizeImagePrompts(this._defaults, this._defaults)
  }

  /** 換生圖的提示詞（提示詞組的 image 那一塊）：缺的欄位用預設（defaults）。年齡段只收 18 以上、hard.* 的段落蓋不掉（H5、H16）。 */
  setPrompts(raw: unknown): void {
    this._prompts = sanitizeImagePrompts(raw, this._defaults)
  }

  /** 換一組生圖來源（Game.setImageSources；介面先用 sanitizeImageSources 清過）：清掉建好的服務。 */
  setSources(sources: Record<string, ImageSource>): void {
    this.hub.setSources(sources)
    this.queue.kick()
  }

  /** 這個來源的能力表（介面照它灰掉欄位）；接不上是 null。 */
  caps(sourceName: string): ImageCaps | null {
    return this.hub.caps(sourceName)
  }

  /** 總量刪完之後還超過上限（介面提醒玩家）。 */
  get storageOver(): boolean {
    return this.queue.storageOver
  }

  // ---- 鍵 ----

  portraitKey(subject: ImageSubjectRef): string {
    return portraitKey(runOf(this.host.state), subject)
  }

  /**
   * 一則紀錄插在第 n 段之後的那一張的鍵（報告不在是 null）。封存了的那一則照封存的紀錄算（時間、action、玩家的那一句、任務鏈都照抄，
   * 所以鍵和封存之前一樣，插圖照樣找得到；M7-log-memory，dev/adr/0034 第二節）。
   */
  sceneKey(reportId: string, n: number): string | null {
    const r = findReport(this.host.state, reportId) ?? logArchiveOf(this.host.state).entries.find((e) => e.id === reportId)
    return r ? sceneKey(runOf(this.host.state), r.id, reportStamp(r), n) : null
  }

  /** 還沒結束的插圖工作對著的報告 id（Game 整理日誌時這幾份先不封存）。 */
  pendingReports(): string[] {
    return this.queue.views().filter((j) => !FINISHED_STATUSES.has(j.status) && typeof j.report === 'string').map((j) => j.report!)
  }

  // ---- 加工作 ----

  /** 畫一張立繪。回工作的 id（不能畫、沒有服務的直接失敗，原因在工作上）。 */
  portrait(subject: ImageSubjectRef, o: PortraitOpts = {}): string {
    const route: ImageRoute = o.adult === true ? 'adult' : 'general'
    const spec: ImageJobSpec = {
      kind: 'portrait', subject: { kind: subject.kind, id: subject.id }, key: this.portraitKey(subject), route, from: 'generate',
      ...(o.review !== undefined ? { review: o.review } : {}), ...(o.current ? { current: true } : {}),
    }
    const why = this.routeBlock(route) ?? this.subjectBlock(subject)
    return why ? this.queue.enqueueFailed(spec, why) : this.queue.enqueue(spec)
  }

  /** 紀錄插圖：先跑分鏡，再展開成幾張。回 scenes 那一張工作的 id。 */
  illustrate(reportId: string, o: IllustrateOpts = {}): string {
    const manual = o.manual !== false
    const max = manual ? MANUAL_SCENES_MAX : AUTO_SCENES_MAX
    const count = Math.max(1, Math.min(max, Number.isInteger(o.count) ? o.count! : 1))
    const r = findReport(this.host.state, reportId)
    // 成人的紀錄整則走成人路由（K2）
    const spec: ImageJobSpec = {
      kind: 'scenes', report: reportId, count, manual, route: r ? reportRoute(r) : 'general', from: 'generate',
      ...(r ? { stamp: reportStamp(r) } : {}), ...(o.pov ? { pov: o.pov } : {}), ...(o.review !== undefined ? { review: o.review } : {}),
    }
    const why = this.illustrateBlock(reportId)
    return why ? this.queue.enqueueFailed(spec, why.reason, why.kind) : this.queue.enqueue(spec)
  }

  /**
   * 現在能不能畫紀錄插圖（介面照它灰掉「插圖」按鈕、寫原因；illustrate 加工作時也照它直接失敗）。不能畫回原因，能畫是 null。照順序看：
   * 紀錄不在或被收回（REPORT_MISSING）→ 生圖服務（成人的紀錄整則走成人路由，沒設定好是 ADULT_SCENES_NO_SERVICE；一般的沒有是 NO_IMAGE_SERVICE）
   * → AI 全關（SCENES_NEED_AI，R1）。沒給 reportId 時只看一般的服務與 AI。
   * 分鏡的模型來源沒設定好**不**在這裡擋（照 Elondia：按下去才說原因，工作停在失敗、可以重試）。
   */
  illustrateBlock(reportId?: string): ImageBlock | null {
    let route: ImageRoute = 'general'
    if (reportId !== undefined) {
      const r = findReport(this.host.state, reportId)
      if (!r || r.retracted === true) return { reason: REPORT_MISSING, kind: 'service' }
      route = reportRoute(r)
    }
    const res = this.hub.resolve(this._settings, route)
    if (!res.ok) return { reason: route === 'adult' ? ADULT_SCENES_NO_SERVICE : res.reason, kind: 'service' }
    if (!this.host.aiSettings().ai) return { reason: SCENES_NEED_AI, kind: 'ai_off' }
    return null
  }

  /** 微調：用一版當底圖做圖生圖（預設的一句或自己寫的一句、強度）。 */
  tweak(key: string, version: string, o: TweakOpts = {}): string {
    const spec: ImageJobSpec = {
      kind: 'tweak', key, base: version, route: 'general', from: 'tweak',
      ...(o.preset ? { preset: o.preset } : {}), ...(typeof o.text === 'string' ? { text: o.text } : {}), ...(typeof o.strength === 'number' ? { strength: o.strength } : {}),
      ...(o.current ? { current: true } : {}), ...(o.review !== undefined ? { review: o.review } : {}),
    }
    if (!version.startsWith(`${key}~`)) return this.queue.enqueueFailed(spec, VERSION_MISSING)
    // 路由看那一版是不是成人的：要讀存放，所以在預處理時再決定（先記一般的，預處理時改）
    return this.queue.enqueue(spec)
  }

  /**
   * 進階模式：直接送一個改過的請求（不預處理）。from 沒寫照請求猜：有遮罩是 inpaint、有底圖是 img2img，其餘 studio。
   * 照服務的能力夾值在送出時做。
   */
  studio(key: string, request: ImageRequest, o: StudioOpts = {}): string {
    const req = cleanRequest(request)
    const route: ImageRoute = req.adult ? 'adult' : 'general'
    const from: ImageFrom = o.from ?? (req.mask ? 'inpaint' : req.init ? 'img2img' : 'studio')
    const base = o.base ?? req.init?.key
    const parsed = parseImageKey(key)
    let sheet: string | undefined
    if (parsed?.type === 'p') {
      const ask = askSubject(this.host.k, this.host.state, { kind: parsed.kind, id: parsed.id })
      if (ask.ok) sheet = subjectPrint(ask.sheet)
    }
    const spec: ImageJobSpec = {
      kind: 'studio', key, request: req, route, from, rating: o.rating ?? (route === 'adult' ? 'explicit' : 'general'), confirmed: true,
      ...(base ? { base } : {}), ...(o.current ? { current: true } : {}), ...(o.note ? { note: o.note } : {}), ...(sheet ? { sheet } : {}),
    }
    const why = this.routeBlock(route)
    return why ? this.queue.enqueueFailed(spec, why) : this.queue.enqueue(spec)
  }

  /** 重畫（新種子）：用那一版的提示詞與參數，不帶種子，直接送。 */
  redraw(key: string, version: string, o: { current?: boolean } = {}): Promise<string> {
    return this.store.get(version).then((got) => {
      if (!got || got.meta.key !== key) return this.queue.enqueueFailed({ kind: 'studio', key, route: 'general', from: 'generate' }, VERSION_MISSING)
      const req = requestOf(got.meta)
      delete req.params.seed
      return this.studio(key, req, { from: 'generate', rating: got.meta.rating, ...(o.current ? { current: true } : {}) })
    })
  }

  /** 上傳一張當一版（from 是 upload）。回版本的鍵。 */
  async upload(key: string, data: unknown, info: { w: number; h: number; mime: string; bytes: number; note?: string; current?: boolean; adult?: boolean }): Promise<string> {
    const parsed = parseImageKey(key)
    const subject = parsed?.type === 'p' ? `${parsed.kind}:${parsed.id}` : parsed?.type === 'r' ? `r:${parsed.report}` : key
    const saved = await addVersion(this.store, {
      key, data, time: this.host.now(), current: info.current === true, maxVersions: this._settings.maxVersions, capBytes: this._settings.storageMB * MB,
      meta: {
        subject, from: 'upload', source: '', positive: '', params: { w: info.w, h: info.h }, adult: info.adult === true, rating: info.adult === true ? 'explicit' : 'general',
        bytes: info.bytes, w: info.w, h: info.h, mime: info.mime, ...(info.note ? { note: info.note } : {}),
      },
    })
    this.queue.storageOver = saved.over
    return saved.meta.version
  }

  /** 放一個附件（局部重繪的遮罩、上傳的參考圖）：不是任何一張圖的版本，回請求裡用的 ImageRef。 */
  async attach(data: unknown, info: { w: number; h: number; mime: string; bytes: number }): Promise<ImageRef> {
    let ms = this.host.now()
    while (await this.store.get(attachKey(runOf(this.host.state), ms))) ms++
    const key = attachKey(runOf(this.host.state), ms)
    await this.store.put(key, data, {
      key, version: key, subject: 'attach', current: false, from: 'upload', source: '', positive: '', params: { w: info.w, h: info.h },
      adult: false, rating: 'general', time: ms, bytes: info.bytes, w: info.w, h: info.h, mime: info.mime,
    })
    return { key }
  }

  // ---- 佇列的操作 ----

  cancel(id: string): boolean { return this.queue.cancel(id) }
  pause(id: string): boolean { return this.queue.pause(id) }
  resume(id: string): boolean { return this.queue.resume(id) }
  pauseAll(): number { return this.queue.pauseAll() }
  resumeAll(): number { return this.queue.resumeAll() }
  retry(id: string, o: { fresh?: boolean } = {}): boolean { return this.queue.retry(id, o) }
  move(id: string, index: number): boolean { return this.queue.move(id, index) }
  confirm(id: string, edits: Parameters<ImageQueue['confirm']>[1] = {}): boolean { return this.queue.confirm(id, edits) }
  clearFinished(): number { return this.queue.clearFinished() }
  jobs(): ImageJobView[] { return this.queue.views() }
  job(id: string): ImageJob | null { return this.queue.get(id) }
  on(fn: (jobs: ImageJobView[]) => void): () => void { return this.queue.on(fn) }

  /** 佇列沒有在跑、也沒有等著跑的工作時結束（等你確認、暫停的不算；自動觸發查存放的也等）。測試與冒煙用 */
  async idle(): Promise<void> {
    for (;;) {
      while (this.pending.size) await Promise.all([...this.pending])
      await this.queue.idle()
      if (!this.pending.size) return
    }
  }

  snapshot(): ImageQueueSnapshot {
    return this.queue.snapshot()
  }

  /** 還原佇列的快照（介面開頁面時）：別的局的丟掉、這一局沒做完的全部暫停。run 沒給用現在這一局的。 */
  restore(snap: unknown, o: { run?: string } = {}): { dropped: number; paused: number } {
    return this.queue.restore(snap, { run: o.run ?? runOf(this.host.state) })
  }

  // ---- 版本 ----

  versions(key: string): Promise<ImageVersionMeta[]> {
    return this.store.list(`${key}~`)
  }

  async current(key: string): Promise<ImageVersionMeta | null> {
    return (await this.versions(key)).find((m) => m.current) ?? null
  }

  /**
   * 這一局一則紀錄的插圖（M7-engine-followups 第二輪第 12 項；介面不必再自己掃整個圖庫）：照插在第幾段之後（n）排，
   * 每張給鍵、目前那一版（沒選過是 null）、有幾版。報告不在（被收回的照樣查得到；拿掉的查不到）、沒有插圖是空陣列。唯讀。
   */
  async scenesOf(reportId: string): Promise<SceneImages[]> {
    const one = this.sceneKey(reportId, 0)
    if (!one) return []
    const prefix = one.slice(0, one.lastIndexOf('#') + 1)
    const byKey = new Map<string, ImageVersionMeta[]>()
    for (const m of await this.store.list(prefix)) {
      const parsed = parseImageKey(m.key)
      if (parsed?.type !== 'r' || !m.key.startsWith(prefix)) continue
      const list = byKey.get(m.key) ?? []
      list.push(m)
      byKey.set(m.key, list)
    }
    return [...byKey.entries()]
      .map(([key, list]) => ({ key, n: Number(key.slice(prefix.length)), current: list.find((m) => m.current) ?? null, versions: list.length }))
      .sort((a, b) => a.n - b.n)
  }

  /** 一版的圖與 meta。 */
  image(version: string): Promise<{ data: unknown; meta: ImageVersionMeta } | null> {
    return this.store.get(version)
  }

  setCurrent(key: string, version: string): Promise<boolean> {
    return setCurrentVersion(this.store, key, version)
  }

  removeVersion(key: string, version: string): Promise<boolean> {
    return removeVersion(this.store, key, version)
  }

  /**
   * 立繪的人物資料變了嗎（介面在立繪上顯示「身體變了，要重畫嗎？」；不自動重畫）：目前那一版的 sheet 和現在的指紋不同就是 true。
   * 沒有 sheet 的舊版本、插圖、沒有人回答的人物都是 false。玩家按過「先不管」（snoozed）而且現在的指紋還等於那時的，也是 false；
   * 身體再變（指紋和 snoozed 不同）就照舊 true。重畫出的新一版沒有 snoozed，照舊比 sheet。
   */
  async stale(key: string): Promise<boolean> {
    const parsed = parseImageKey(key)
    if (parsed?.type !== 'p') return false
    const cur = await this.current(key)
    if (!cur?.sheet) return false
    const ask = askSubject(this.host.k, this.host.state, { kind: parsed.kind, id: parsed.id })
    if (!ask.ok) return false
    const now = subjectPrint(ask.sheet)
    return now !== cur.sheet && now !== cur.snoozed
  }

  /**
   * 「先不管」（M7-engine-followups-3 第 3 項；dev/work/M7-small-al-p.md 第二節）：把現在的人物資料指紋記進目前那一版的 snoozed，
   * 之後 stale 在指紋沒再變之前回 false。只對立繪；目前那一版存在、人物答得出來才做。回 false 是沒有可以記的。不進存檔（圖庫本來就不進）。
   */
  async snooze(key: string): Promise<boolean> {
    const parsed = parseImageKey(key)
    if (parsed?.type !== 'p') return false
    const cur = await this.current(key)
    if (!cur) return false
    const ask = askSubject(this.host.k, this.host.state, { kind: parsed.kind, id: parsed.id })
    if (!ask.ok) return false
    await updateMeta(this.store, { ...cur, snoozed: subjectPrint(ask.sheet) })
    return true
  }

  /** 試跑：只預處理（或分鏡）、組好提示詞、不送出（給進階模式與工坊）。 */
  async preview(spec: ImagePreviewSpec, signal: AbortSignal = new AbortController().signal): Promise<ImagePreview> {
    const run = runOf(this.host.state)
    const base = { status: 'queued' as const, run, created: this.host.now(), notes: [] as string[], tries: 0, progress: null, from: 'generate' as ImageFrom }
    let job: ImageJob
    if (spec.kind === 'portrait') {
      job = { ...base, id: 'preview', kind: 'portrait', subject: { ...spec.subject }, key: portraitKey(run, spec.subject), route: spec.adult ? 'adult' : 'general' }
    } else if (spec.kind === 'tweak') {
      job = { ...base, id: 'preview', kind: 'tweak', key: spec.key, base: spec.version, route: 'general', from: 'tweak', ...(spec.preset ? { preset: spec.preset } : {}), ...(spec.text !== undefined ? { text: spec.text } : {}), ...(spec.strength !== undefined ? { strength: spec.strength } : {}) }
    } else {
      const r = findReport(this.host.state, spec.report)
      if (!r) return { ok: false, reason: REPORT_MISSING }
      const manual = spec.manual !== false
      job = { ...base, id: 'preview', kind: 'scenes', report: r.id, stamp: reportStamp(r), count: Math.max(1, Math.min(manual ? MANUAL_SCENES_MAX : AUTO_SCENES_MAX, spec.count ?? 1)), manual, route: reportRoute(r), ...(spec.pov ? { pov: spec.pov } : {}) }
    }
    const res = await this.prepare(job, signal)
    if (!res.ok) return { ok: false, reason: res.reason }
    if ('prepared' in res) return { ok: true, items: [this.previewItem(job, res.prepared)], notes: [] }
    const items: ImagePreviewItem[] = []
    for (const [i, child] of res.expand.entries()) {
      const cj: ImageJob = { ...base, ...child, id: `preview${i + 1}`, notes: [] }
      const got = await this.prepare(cj, signal)
      if (!got.ok) return { ok: false, reason: got.reason }
      if ('prepared' in got) items.push(this.previewItem(cj, got.prepared))
    }
    return { ok: true, items, notes: res.notes }
  }

  // ---- 自動觸發 ----

  /**
   * Game 每一步做完叫一次（notify 之後）：先對帳（別的局的丟掉、回退的插圖取消），再照設定自動排工作。
   * 只看有正文、沒被收回的報告；生圖服務沒有設定時不排。照 ElondiaRPG 的 autoAllowed，不能畫時默默不排（不留失敗的工作）：
   * 插圖要 illustrateBlock 沒擋（AI 全關、成人路由沒設定好都不排）而且分鏡的模型來源用得上；
   * 立繪要 AI 全關（照規則組）或預處理的模型來源用得上。
   */
  observe(reports: readonly Report[]): void {
    const state = this.host.state
    this.queue.reconcile(state)
    const s = this._settings
    if (!reports.length || (s.auto.scenes === 'off' && !s.auto.portrait) || !this.hub.any(s)) return
    const portraitsOk = !this.host.aiSettings().ai || this.textSource(IMAGE_PROMPT_TASK, false).ok
    for (const r of reports) {
      if (r.retracted === true || !hasProse(r)) continue
      if ((s.auto.scenes === 'all' || (s.auto.scenes === 'adult' && r.adult === true)) && !this.illustrateBlock(r.id) && this.textSource(STORYBOARD_TASK, r.adult === true).ok) {
        this.illustrate(r.id, { count: autoCount(s, r), manual: false })
      }
      if (!s.auto.portrait || !portraitsOk) continue
      for (const c of reportCast(state, r)) {
        const key = this.portraitKey(c.subject)
        if (this.autoAsked.has(key)) continue
        this.autoAsked.add(key)
        if (!askSubject(this.host.k, state, c.subject).ok) continue
        const subject = c.subject
        const p = this.current(key).then((cur) => {
          if (cur) return
          if (this.queue.views().some((j) => j.key === key && j.kind === 'portrait' && !FINISHED_STATUSES.has(j.status))) return
          this.portrait(subject)
        }).catch(() => undefined).finally(() => this.pending.delete(p))
        this.pending.add(p)
      }
    }
  }

  // ---- 內部 ----

  private routeBlock(route: ImageRoute): string | null {
    const r = this.hub.resolve(this._settings, route)
    return r.ok ? null : r.reason
  }

  private subjectBlock(subject: ImageSubjectRef): string | null {
    const ask = askSubject(this.host.k, this.host.state, subject)
    return ask.ok ? null : ask.reason
  }

  private previewItem(job: ImageJob, p: ImagePrepared): ImagePreviewItem {
    return {
      key: job.key ?? '', route: job.route, source: p.source, request: p.request, notes: p.notes, rating: p.rating,
      ...(job.plan ? { plan: job.plan } : {}), ...(p.sheet ? { sheet: p.sheet } : {}),
    }
  }

  private ask(subject: ImageSubjectRef): SubjectAsk {
    return askSubject(this.host.k, this.host.state, subject)
  }

  private task<I, O>(id: string): TaskDef<I, O> | undefined {
    return this.host.tasks.get(id) as TaskDef<I, O> | undefined
  }

  /**
   * 預處理或分鏡要用的文字模型來源（照 Elondia 先看來源設定好了沒）：ok 是用得上（有金鑰的真的服務，或示範模式的假的服務商）；
   * where 是玩家到哪裡換（成人路由是「成人路由」的「成人的圖像」，一般的是 AI 工坊這個任務的那一列；開頭是英文字時前面帶一個空白，接在中文後面）。
   */
  private textSource(task: string, adult: boolean): TextSource {
    const settings = this.host.aiSettings(), hub = this.host.taskEnv.hub
    const name = hub.sourceNameFor(settings, task, { adult })
    const where = adult ? '設定「成人路由」裡「成人的圖像」' : ` AI 工坊「模型與路由」裡「${this.task(task)?.name ?? task}」`
    return { ok: settings.ai && hub.resolve(settings, task, { adult }) !== null, name, where }
  }

  /**
   * 跑預處理（0ek-1，照 Elondia）：AI 全關時立繪照規則組（R1，prep 是 rules），一張分鏡裡的人物不畫（SCENES_NEED_AI）；
   * 模型來源沒設定好、被拒、回覆是空的、連線錯誤都停下寫原因（不走規則組）。取消回 CANCELED。
   */
  private async imagePrompt(input: ImagePromptInput, adult: boolean, signal: AbortSignal): Promise<{ ok: true; positive: string; prep: 'ai' | 'rules' } | ({ ok: false } & ImageBlock)> {
    const def = this.task<ImagePromptInput, ImagePromptOutput>(IMAGE_PROMPT_TASK)
    const settings = this.host.aiSettings()
    if (!settings.ai) {
      if (input.purpose === 'scene') return { ok: false, reason: SCENES_NEED_AI, kind: 'ai_off' }
      return { ok: true, positive: imagePromptFallback(input).positive, prep: 'rules' }
    }
    if (!def) return { ok: true, positive: imagePromptFallback(input).positive, prep: 'rules' }
    const src = this.textSource(IMAGE_PROMPT_TASK, adult)
    if (!src.ok) return { ok: false, kind: 'no_source', reason: `預處理要用${src.where}的模型來源（${src.name}），還沒設定好。` }
    const out = await runTask(this.host.taskEnv, def, input, { settings, ...(adult ? { adult: true } : {}) }, { signal })
    if (signal.aborted || out.error?.kind === 'cancel') return { ok: false, reason: CANCELED, kind: 'cancel' }
    if (out.status === 'done' && out.value) return { ok: true, positive: out.value.positive, prep: 'ai' }
    if (out.status === 'fallback') return { ok: false, kind: 'no_source', reason: `預處理要用${src.where}的模型來源（${src.name}），還沒設定好。` }
    return { ok: false, ...promptFailure(out, src) }
  }

  private promptInput(purpose: 'portrait' | 'scene', ask: Extract<SubjectAsk, { ok: true }>, adult: boolean, caps: ImageCaps, hint?: string): ImagePromptInput {
    const state = this.host.state, prompts = this._prompts
    const view = sheetView(ask.sheet, { adult, rules: state.rules })
    return { purpose, sheet: view, mode: caps.promptMode, style: styleText(prompts), excerpt: tagExcerpt(view, prompts, state.rules), ...(hint ? { hint } : {}), prompts }
  }

  private prepared(r: Extract<ImageResolve, { ok: true }>, request: ImageRequest, notes: string[], rating: ImageRating, sheet?: string, prep?: ImagePrepared['prep']): ImagePrepareResult {
    return { ok: true, prepared: { request, source: r.name, ...(r.provider.source.model ? { model: r.provider.source.model } : {}), notes, rating, ...(sheet ? { sheet } : {}), ...(prep ? { prep } : {}) } }
  }

  /** 佇列的預處理：照工作的種類。回組好、夾過的請求；scenes 回展開的幾張。 */
  private async prepare(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    switch (job.kind) {
      case 'portrait': return this.preparePortrait(job, signal)
      case 'scenes': return this.prepareScenes(job, signal)
      case 'scene': return this.prepareScene(job, signal)
      case 'tweak': return this.prepareTweak(job)
      case 'studio': return job.request ? this.prepareStudio(job) : { ok: false, reason: VERSION_MISSING }
    }
  }

  private async preparePortrait(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    const ask = this.ask(job.subject!)
    if (!ask.ok) return ask
    const r = this.hub.resolve(this._settings, job.route)
    if (!r.ok) return r
    const adult = job.route === 'adult'
    const got = await this.imagePrompt(this.promptInput('portrait', ask, adult, r.caps), adult, signal)
    if (!got.ok) return got
    const c = composeRequest({ prompts: this._prompts, caps: r.caps, kind: 'portrait', adult, chars: [{ prompt: got.positive, fixed: fixedTags(ask.sheet, this._prompts, r.caps.promptMode) }] })
    return this.prepared(r, c.request, c.notes, adult ? 'explicit' : 'general', subjectPrint(ask.sheet), got.prep)
  }

  /** 這份報告還是當初那一份嗎（回退之後 id 會重用：看戳記）。 */
  private reportOf(job: ImageJob): Report | null {
    const r = job.report ? findReport(this.host.state, job.report) : undefined
    return r && r.retracted !== true && reportStamp(r) === job.stamp ? r : null
  }

  private placeOf(r: Report): string {
    const p = this._prompts.tags
    const loc = r.location
    for (const id of [loc.facility, loc.block, loc.district]) if (id && p.places[id]) return p.places[id]!
    return p.place
  }

  /**
   * 分鏡（0ek-1，照 Elondia）：成人的紀錄整則走成人路由（K2：分鏡用成人路由的文字來源，展開的每一張都走成人的生圖服務）。
   * 不能畫（illustrateBlock）、模型來源沒設定好、被拒、回覆是空的、讀不出來時停下寫原因（不走規則組；可以重試）。
   */
  private async prepareScenes(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    const state = this.host.state
    const r = this.reportOf(job)
    if (!r) return { ok: false, reason: REWOUND_REASON }
    const block = this.illustrateBlock(r.id)
    if (block) return { ok: false, ...block }
    const route = reportRoute(r)
    job.route = route
    const pick = this.hub.resolve(this._settings, route)
    if (!pick.ok) return { ok: false, reason: pick.reason, kind: 'service' }
    const adult = route === 'adult'
    const def = this.task<StoryboardInput, StoryboardPlan>(STORYBOARD_TASK)
    if (!def) return { ok: false, reason: '整理分鏡失敗：沒有「紀錄插圖的分鏡」這個任務。', kind: 'service' }
    const src = this.textSource(STORYBOARD_TASK, adult)
    const noSource = `整理插圖的分鏡要用${src.where}的模型來源（${src.name}），還沒設定好。`
    if (!src.ok) return { ok: false, reason: noSource, kind: 'no_source' }
    const paragraphs = reportParagraphs(r)
    // 候選人物的摘要也照路由篩：成人的事實（性別、私處、器官）只在成人的紀錄而且「身體的私密描寫」開著時進分鏡
    const cast: StoryboardInput['cast'] = reportCast(state, r).flatMap((c: CastEntry) => {
      const a = this.ask(c.subject)
      return a.ok ? [{ ...c, line: `${c.ref}：${subjectLine(sheetView(a.sheet, { adult, rules: state.rules }))}`, ...(a.sheet.name ? { name: a.sheet.name } : {}) }] : []
    })
    const max = job.manual === false ? AUTO_SCENES_MAX : MANUAL_SCENES_MAX
    const count = Math.max(1, Math.min(job.count ?? 1, max, paragraphs.length))
    const input: StoryboardInput = { paragraphs, cast, count, pov: job.pov ?? 'third', cap: ratingCap(r), place: this.placeOf(r), mode: pick.caps.promptMode, prompts: this._prompts }
    const out = await runTask(this.host.taskEnv, def, input, { settings: this.host.aiSettings(), ...(adult ? { adult: true } : {}) }, { signal })
    if (signal.aborted || out.error?.kind === 'cancel') return { ok: false, reason: CANCELED, kind: 'cancel' }
    if (out.status === 'fallback') return { ok: false, reason: noSource, kind: 'no_source' }
    if (out.status !== 'done' || !out.value) return { ok: false, ...storyboardFailure(out, src) }
    const expand: ImageJobSpec[] = out.value.images.map((img) => ({
      kind: 'scene', report: r.id, stamp: job.stamp!, pov: job.pov ?? 'third', plan: img, manual: job.manual !== false,
      key: sceneKey(job.run, r.id, job.stamp!, img.after), route, rating: img.rating, from: 'generate',
      ...(job.review !== undefined ? { review: job.review } : {}),
    }))
    return { ok: true, expand, notes: out.clamps.map((c) => c.notice) }
  }

  private async prepareScene(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    const state = this.host.state
    const r = this.reportOf(job)
    if (!r || !job.plan) return { ok: false, reason: REWOUND_REASON }
    const res = this.hub.resolve(this._settings, job.route)
    if (!res.ok) return res
    const adult = job.route === 'adult'
    const cast = reportCast(state, r)
    const chars: ComposeChar[] = []
    const notes: string[] = []
    for (const c of job.plan.characters) {
      // 第一人稱的鏡頭：主角不入鏡
      if (job.pov === 'first' && c.ref === PLAYER_REF) continue
      const entry = cast.find((x) => x.ref === c.ref)
      if (!entry) continue
      const ask = this.ask(entry.subject)
      if (!ask.ok) {
        notes.push(`「${ask.reason}」沒有畫 ${c.ref}。`)
        continue
      }
      const got = await this.imagePrompt(this.promptInput('scene', ask, adult, res.caps, c.prompt), adult, signal)
      if (!got.ok) return got
      const center = positionCenter(c.position)
      chars.push({ prompt: got.positive, fixed: fixedTags(ask.sheet, this._prompts, res.caps.promptMode), ...(center ? { center } : {}) })
    }
    // AI 全關時一張分鏡也不畫（R1）：沒有人物、不必預處理的那一張也一樣（分鏡之後才關 AI、或重試時）
    if (!this.host.aiSettings().ai) return { ok: false, reason: SCENES_NEED_AI, kind: 'ai_off' }
    const c = composeRequest({ prompts: this._prompts, caps: res.caps, kind: 'scene', adult, pov: job.pov ?? 'third', scene: job.plan.scene, chars })
    return this.prepared(res, c.request, [...notes, ...c.notes], job.plan.rating, undefined, 'ai')
  }

  private async prepareTweak(job: ImageJob): Promise<ImagePrepareResult> {
    const got = job.base ? await this.store.get(job.base) : null
    if (!got || got.meta.key !== job.key) return { ok: false, reason: VERSION_MISSING }
    job.route = got.meta.adult ? 'adult' : 'general'
    const res = this.hub.resolve(this._settings, job.route)
    if (!res.ok) return res
    if (!res.caps.img2img) return { ok: false, reason: NO_IMG2IMG }
    const preset = this._prompts.tweaks.find((t) => t.id === job.preset)
    const text = job.text ?? preset?.text ?? ''
    const req = requestOf(got.meta)
    req.positive = joinPrompt(res.caps.promptMode, [req.positive, text])
    req.init = { key: got.meta.version }
    delete req.params.seed
    req.params.strength = job.strength ?? preset?.strength ?? 0.5
    const c = clampRequest(req, res.caps)
    return this.prepared(res, c.request, c.notes, got.meta.rating, got.meta.sheet)
  }

  private prepareStudio(job: ImageJob): ImagePrepareResult {
    const res = this.hub.resolve(this._settings, job.route)
    if (!res.ok) return res
    const c = clampRequest(job.request!, res.caps)
    return this.prepared(res, c.request, c.notes, job.rating ?? (job.route === 'adult' ? 'explicit' : 'general'), job.sheet)
  }
}

function structuredSettings(s: ImageSettings): ImageSettings {
  return JSON.parse(JSON.stringify(s)) as ImageSettings
}

/** 外面給的請求：只留認得的欄位（位元組不收：init、mask、refs 只是存放的鍵）。 */
function cleanRequest(r: ImageRequest): ImageRequest {
  const ref = (x: unknown): ImageRef | undefined => (x && typeof x === 'object' && typeof (x as ImageRef).key === 'string' ? { key: (x as ImageRef).key } : undefined)
  const params = { ...(r.params ?? { w: 1024, h: 1024 }) }
  const out: ImageRequest = { positive: typeof r.positive === 'string' ? r.positive : '', params, adult: r.adult === true }
  if (typeof r.negative === 'string') out.negative = r.negative
  const init = ref(r.init), mask = ref(r.mask)
  if (init) out.init = init
  if (mask) out.mask = mask
  if (Array.isArray(r.refs)) out.refs = r.refs.map(ref).filter((x): x is ImageRef => !!x)
  if (Array.isArray(r.chars)) out.chars = r.chars.filter((c) => c && typeof c.prompt === 'string').map((c) => ({ prompt: c.prompt, ...(c.center ? { center: { x: c.center.x, y: c.center.y } } : {}) }))
  return out
}
