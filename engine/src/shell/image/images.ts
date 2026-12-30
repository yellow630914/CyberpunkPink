// L7 外殼：Game.images（生圖對介面的入口；dev/work/M7-image-core.md 第 7、8 項）。
// 把人物資料、兩個任務、組提示詞、路由、佇列、版本與自動觸發接起來。佇列與版本不進 GameState、不改遊戲狀態：
// 這裡只讀狀態（掛點 image.subject、image.newcomers 照嚴格模式檢查）。
// 0ek-1（照 ElondiaRPG；dev/adr/0110）：
// - 分鏡與預處理失敗（模型來源沒設定好、被拒、回覆是空的、讀不出來、被截斷而一張都沒寫完、連線錯誤）時停下，原因寫在工作上，可以重試；不再默默用規則組。
// - AI 全關（R1）：立繪照規則組（工作帶 prep: 'rules'）；紀錄插圖不畫（illustrateBlock 說原因，介面照它灰掉按鈕）。
// - 成人的紀錄整則走成人路由（K2）：分鏡與每一張的生圖都用成人的；成人路由沒設定好時整則失敗，不偷偷用一般的服務。
// 0ek-E（照 ElondiaRPG；dev/adr/0117）：
// - 立繪：描述模板 → 這個服務的寫法預處理（或不預處理）→ 新的一版設成目前；重畫走 portrait()；記住描述、只預處理（preview）、依資料重組（describe、remember）。
// - 插圖：分鏡一次寫完每個人（H5）、畫風接在最後（H6）、自動與手動分段（A7～A9）、錨點與舊圖（H1、H2）、重畫照記下的分鏡重組（A3）、重新分鏡（replan，D11）。
// - 微調照 Elondia（D1、D2）、刪除的語意（F4）、ChatGPT 插圖自動帶參考圖（D10）、紀錄插圖另外指定服務（R3）。
// - 自動觸發（A4 第一次產生關係、A5、A6 續寫、R2 性別變了）、用量（L1）、匯出匯入與清理（M1、M2、F6）。

import type { Kernel } from '../../core/kernel'
import type { Probe } from '../../core/state/probe'
import { logArchiveOf } from '../../core/state/archive'
import type { GameState, ImageSubjectRef, Report, TokenTally } from '../../core/types'
import { ADULT_SOURCE_KEY } from '../ai/settings'
import type { AiSettings } from '../ai/settings'
import type { TaskDef, TaskEnv, TaskOutcome, TaskRegistry } from '../ai/tasks'
import { runTask, usageOfAttempts } from '../ai/tasks'
import type { ComposeChar } from './compose'
import { capsFor, clampRequest, composeRequest, fixedTags, joinPrompt, kindOfKey, positionCenter, tagExcerpt } from './compose'
import { castDescription, portraitDescription, writingById, writingIdFor } from './describe'
import type { ImagePurpose, ImageResolve, ImageRoute } from './hub'
import { ImageHub, NO_ADULT_SERVICE } from './hub'
import type { ImagePrompts, ImageWriting } from './prompts'
import { IMAGE_PROMPT_TASK, STORYBOARD_TASK, WRITING_NONE, sanitizeImageDefaults, sanitizeImagePrompts } from './prompts'
import type { ImageErrorKind, ImageJob, ImageJobSpec, ImageJobView, ImagePrepared, ImagePrepareResult, ImageQueueSnapshot } from './queue'
import { FINISHED_STATUSES, ImageQueue, REWOUND_REASON, STALE_ABORT, purposeOf } from './queue'
import type { CastEntry } from './report'
import {
  AUTO_SCENES_MAX, MANUAL_SCENES_MAX, PLAYER_REF, anchorMatches, autoCount, findReport, hasProse, paragraphAnchor, ratingCap, reportCast, reportParagraphs, reportRoute, reportStamp,
} from './report'
import type { ImageSettings } from './settings'
import { DEFAULT_IMAGE_SETTINGS, sanitizeImageSettings } from './settings'
import type { SubjectAsk, SubjectSheet } from './subject'
import { SEX_FACT_KEY, askSubject, sheetView, subjectPrint } from './subject'
import type { ImagePromptInput, ImagePromptOutput, StoryboardInput, StoryboardPlan, StoryboardSegments } from './tasks'
import { imagePromptFallback, storyboardProblemOf } from './tasks'
import type { ImageCaps, ImageFrom, ImagePrep, ImageProviderFactory, ImageProviderId, ImageRating, ImageRef, ImageRequest, ImageSource, ImageStore, ImageVersionMeta, StoryboardImage } from './types'
import {
  MemoryImageStore, addVersion, attachKey, clearCurrent, descKey, isVersionMeta, parseImageKey, portraitKey, removeCurrentVersion, removeImage, removeVersion, requestOf, runOf, sceneKey,
  setCurrentVersion, updateMeta,
} from './versions'

export const REPORT_MISSING = '找不到這段紀錄。'
export const VERSION_MISSING = '找不到這一版。'
export const NO_IMG2IMG = '這個服務不支援圖生圖。'
/** AI 全關時不畫紀錄插圖（R1：插圖要 AI 整理分鏡；立繪照樣可以畫，用規則組）。 */
export const SCENES_NEED_AI = 'AI 全關時不畫紀錄插圖：插圖要用 AI 整理分鏡。到設定打開 AI 才能畫（立繪照樣可以畫，用規則組）。'
/** 成人的紀錄整則走成人的生圖服務（K2）；成人路由沒設定好時整則不畫。 */
export const ADULT_SCENES_NO_SERVICE = `這段是成人的紀錄，整則的插圖都走成人的生圖服務。${NO_ADULT_SERVICE}到設定的生圖「路由」選一個收成人內容的服務。`
/** 目前的那一版不能單獨刪（0ek-E，照 ElondiaRPG；F4）：立繪用 removeCurrent（換前一版），插圖用 removeScene（刪整張）。 */
export const REMOVE_CURRENT_BLOCK = '這一版是目前的圖，先換成別張再刪。'
/** 插圖的重畫照分鏡重組（A3）：舊的版本沒有記下分鏡。 */
export const SCENE_NO_PLAN = '這張插圖沒有記下分鏡，請用日誌底下的插圖按鈕重新生成。'
/** 整則在畫的時候不能重畫其中一張（A3，照 ElondiaRPG）。 */
export const SCENE_BUSY = '這則紀錄的插圖正在畫，畫完再重畫這張。'
/** 手動分段的位置 AI 沒有畫出來（A8，照 ElondiaRPG 的提示）。 */
export const missedSpots = (list: readonly number[]): string => `有 ${list.length} 個位置 AI 沒有畫出來（${list.map((a) => `第 ${a} 段之後`).join('、')}），可以再用手動分段補畫。`
/** 手動分段一個位置的方向最多幾個字（照 ElondiaRPG 的 SCENE_NOTE_MAX）。 */
export const SCENE_NOTE_MAX = 200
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
  /**
   * 預處理、分鏡用掉的 token 記到哪一則紀錄（0ek-E，L1；照 ElondiaRPG：分鏡記在那則日誌）。Game 接到 spendUsage。
   * 立繪的預處理沒有紀錄，不經這裡（介面用 onUsage 記到「其他」）。
   */
  spent?(report: string, usage: TokenTally): void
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

/**
 * 加一張立繪的選項：adult 是玩家在進階裡明確選成人；review 這一張要等確認；current 完成後設成目前（0ek-E 起預設是，照 ElondiaRPG；false 是不設）；
 * description 是指定的描述（工作台改過的；D4「預處理並生圖」），沒給用記住的描述，再沒有照模板重組。
 */
export interface PortraitOpts {
  adult?: boolean
  review?: boolean
  current?: boolean
  description?: string
}

/**
 * 紀錄插圖的選項（0ek-E，照 ElondiaRPG）：
 * - count 最多幾張（自動分段；AI 在上限內挑）：沒給照設定（autoCount），手動最多 6、自動觸發最多 4。
 * - spots 是手動分段（A8）：玩家勾的位置（段落編號，從 1 起，最多 6）。已經有插圖而且對得上的位置照舊留著（沒寫方向的不重畫）；寫了方向的照方向重畫成新的一版；
 *   沒勾的那幾張刪掉。notes 是每個位置的方向（200 字內）。沒有 spots 是自動分段：分鏡成功之後換掉這則全部的插圖（A9）。
 * - since：續寫從第幾段起（A6，autoContinued 用）。pov 視角（first 是第一人稱的鏡頭）；manual 預設 true（自動觸發是 false）。
 */
export interface IllustrateOpts {
  count?: number
  review?: boolean
  pov?: 'first' | 'third'
  manual?: boolean
  spots?: number[]
  notes?: Record<number, string>
  since?: number
}

export interface TweakOpts {
  /** 微調的預設 id（ImagePrompts.tweaks） */
  preset?: string
  /** 自己寫的一句（有寫就接在後面；有預處理的立繪照它重新預處理，D2） */
  text?: string
  strength?: number
  /** 完成後設成目前（0ek-E 起預設是，照 ElondiaRPG；false 是不設） */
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
  /** 插圖：這一版的分鏡（重新分鏡 replan 的結果；記進版本，之後的重畫照它） */
  plan?: StoryboardImage
}

/** 試跑（只預處理、組好提示詞、不送出）的對象。立繪的 description 是指定的描述（D4「只預處理」）。 */
export type ImagePreviewSpec =
  | { kind: 'portrait'; subject: ImageSubjectRef; adult?: boolean; description?: string }
  | { kind: 'scenes'; report: string; count?: number; pov?: 'first' | 'third'; manual?: boolean; spots?: number[]; notes?: Record<number, string> }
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
  /** 立繪：預處理之前的描述與寫法、預處理的方式（0ek-E） */
  semantic?: string
  writing?: string
  prep?: ImagePrep
}

export type ImagePreview = { ok: true; items: ImagePreviewItem[]; notes: string[] } | { ok: false; reason: string }

/** 立繪的描述（D4；describe）：text 是要用的（記住的，或照模板重組的）；remembered 是有沒有記住的；base 是照現在的人物資料重組的。 */
export type ImageDescription = { ok: true; text: string; remembered: boolean; base: string } | { ok: false; reason: string }

/** 重新分鏡的結果（D11；replan）：新的分鏡與照它組好的請求（由工作台用 studio 送出，plan 帶進去）。 */
export type ImageReplan = { ok: true; plan: StoryboardImage; request: ImageRequest; source: string; notes: string[] } | { ok: false; reason: string }

/** 匯出的一張圖（0ek-E，M1）：目前那一版的 meta 與圖（不透明，介面自己換成存檔裡的文字）。 */
export interface ImageExport {
  meta: ImageVersionMeta
  data: unknown
}

/** 預處理、分鏡用掉的 token（0ek-E，L1；onUsage）：report 是記到哪一則紀錄（立繪沒有，介面記到「其他」）。 */
export interface ImageUsage {
  task: string
  usage: TokenTally
  report?: string
  /** 這個任務每一次請求的紀錄（用量帳逐次記；介面用 usageRecordsOf 轉成一筆一筆） */
  outcome?: Pick<TaskOutcome<unknown>, 'status' | 'attempts' | 'clamps'>
}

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
  /** 鍵的編號（舊的插圖就是插在第幾段之後；0ek-E 起位置看 after） */
  n: number
  /** 插在第幾段之後（目前那一版記的；舊的版本沒有記時是 n） */
  after: number
  /** 那一段的錨點（舊的版本沒有） */
  anchor?: string
  /** 正文重寫之後對不上（H2）：介面把它放到最後、標「這張是舊的經過畫的」 */
  stale: boolean
  /** 目前那一版；都沒選過是 null */
  current: ImageVersionMeta | null
  /** 有幾版 */
  versions: number
}

/** 時段（照 ElondiaRPG 的 TIME_NAME）。 */
const timeName = (hour: number): string => (hour >= 5 && hour < 7 ? '黎明' : hour >= 7 && hour < 17 ? '白天' : hour >= 17 && hour < 19 ? '黃昏' : '夜晚')

/** 人物資料的性別（sex 與 look.gender 的值；R2 比對用）。 */
const genderOf = (sheet: Pick<SubjectSheet, 'facts'>): string =>
  sheet.facts.filter((f) => f.key === SEX_FACT_KEY || f.key === 'look.gender').map((f) => `${f.key}=${f.value}`).sort().join('|')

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
  /** 自動排過插圖的紀錄（`<run>:<id>@<stamp>`；同一則不重複排。紀錄回退掉了就清掉，重做之後照樣畫） */
  private autoScened = new Map<string, { run: string; id: string; stamp: string }>()
  /** 自動觸發還在查存放的那幾件（idle 要等它們） */
  private pending = new Set<Promise<unknown>>()
  private usageFns = new Set<(u: ImageUsage) => void>()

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
      state: () => host.state,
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

  /**
   * 這個來源用的寫法（0ek-E，B3）：設定選的，沒選照服務的預設（OpenAI 圖片不預處理、標籤模式 Danbooru、句子模式英文句子）。
   * 回寫法的 id（none 是不預處理）；來源接不上時照標籤模式的預設。
   */
  writingOf(sourceName: string): string {
    const got = this.hub.get(sourceName)
    return writingIdFor(this._settings, this._prompts, sourceName, this.hub.sources[sourceName]?.provider, got?.caps ?? { promptMode: 'tags' })
  }

  /**
   * 預處理與分鏡要用的文字模型來源現在用不用得上（0ek-U，J3：設定頁寫出文字來源的狀態；照 ElondiaRPG 的「還沒設定好」）。
   * adult 是成人路由那一組（成人的紀錄整則走成人路由的文字來源）。AI 全關時 ok 都是 false。唯讀。
   */
  textSources(adult = false): Array<{ task: 'image_prompt' | 'storyboard'; ok: boolean; name: string; where: string }> {
    return ([IMAGE_PROMPT_TASK, STORYBOARD_TASK] as const).map((task) => ({ task, ...this.textSource(task, adult) }))
  }

  /** 總量刪完之後還超過上限（介面提醒玩家）。 */
  get storageOver(): boolean {
    return this.queue.storageOver
  }

  /** 預處理、分鏡用掉的 token（L1）：每跑一次任務叫一次。立繪的沒有 report（介面記到「其他」）；有 report 的 Game 已經記到那一則，介面不必再記。回取消的函式。 */
  onUsage(fn: (u: ImageUsage) => void): () => void {
    this.usageFns.add(fn)
    return () => this.usageFns.delete(fn)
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

  /** 畫一張立繪（A1、A2：重新取人物資料、預處理、照設定等確認，新的一版設成目前）。回工作的 id（不能畫、沒有服務的直接失敗，原因在工作上）。 */
  portrait(subject: ImageSubjectRef, o: PortraitOpts = {}): string {
    const route: ImageRoute = o.adult === true ? 'adult' : 'general'
    const spec: ImageJobSpec = {
      kind: 'portrait', subject: { kind: subject.kind, id: subject.id }, key: this.portraitKey(subject), route, from: 'generate',
      ...(o.review !== undefined ? { review: o.review } : {}), ...(o.current === false ? {} : { current: true }),
      ...(typeof o.description === 'string' && o.description.trim() ? { description: o.description } : {}),
    }
    const why = this.routeBlock(route, 'portrait') ?? this.subjectBlock(subject)
    return why ? this.queue.enqueueFailed(spec, why) : this.queue.enqueue(spec)
  }

  /** 紀錄插圖：先跑分鏡，再展開成幾張。回 scenes 那一張工作的 id。 */
  illustrate(reportId: string, o: IllustrateOpts = {}): string {
    const manual = o.manual !== false
    const max = manual ? MANUAL_SCENES_MAX : AUTO_SCENES_MAX
    const r = findReport(this.host.state, reportId)
    const want = Number.isInteger(o.count) ? o.count! : r ? autoCount(this._settings, r) : 1
    const count = Math.max(1, Math.min(max, want))
    const spots = Array.isArray(o.spots) ? [...new Set(o.spots.filter((a) => Number.isInteger(a) && a >= 1))].sort((a, b) => a - b).slice(0, MANUAL_SCENES_MAX) : undefined
    const directions: Record<string, string> = {}
    for (const [a, t] of Object.entries(o.notes ?? {})) if (typeof t === 'string' && t.trim() && spots?.includes(Number(a))) directions[a] = t.trim().slice(0, SCENE_NOTE_MAX)
    // 成人的紀錄整則走成人路由（K2）
    const spec: ImageJobSpec = {
      kind: 'scenes', report: reportId, count: spots ? spots.length || 1 : count, manual, route: r ? reportRoute(r) : 'general', from: 'generate',
      ...(r ? { stamp: reportStamp(r) } : {}), ...(o.pov ? { pov: o.pov } : {}), ...(o.review !== undefined ? { review: o.review } : {}),
      ...(spots ? { spots, directions } : {}), ...(Number.isInteger(o.since) && o.since! >= 1 ? { since: o.since! } : {}),
    }
    const why = this.illustrateBlock(reportId)
    return why ? this.queue.enqueueFailed(spec, why.reason, why.kind) : this.queue.enqueue(spec)
  }

  /**
   * 現在能不能畫紀錄插圖（介面照它灰掉「插圖」按鈕、寫原因；illustrate 加工作時也照它直接失敗）。不能畫回原因，能畫是 null。照順序看：
   * 紀錄不在或被收回（REPORT_MISSING）→ 生圖服務（成人的紀錄整則走成人路由，沒設定好是 ADULT_SCENES_NO_SERVICE；一般的照 route.scene、再照立繪的，沒有是 NO_IMAGE_SERVICE）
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
    const res = this.hub.resolve(this._settings, route, 'scene')
    if (!res.ok) return { reason: route === 'adult' ? ADULT_SCENES_NO_SERVICE : res.reason, kind: 'service' }
    if (!this.host.aiSettings().ai) return { reason: SCENES_NEED_AI, kind: 'ai_off' }
    return null
  }

  /**
   * 微調（D1、D2，照 ElondiaRPG）：用一版當底圖做圖生圖（預設的一句或自己寫的一句、強度）；結果是新的一版而且設成目前（current: false 不設）。
   * 自己寫的一句而且那一版有預處理過的描述：把「這次要改的」接在描述後重新預處理；OpenAI 圖片寫成改圖的指示。
   */
  tweak(key: string, version: string, o: TweakOpts = {}): string {
    const spec: ImageJobSpec = {
      kind: 'tweak', key, base: version, route: 'general', from: 'tweak',
      ...(o.preset ? { preset: o.preset } : {}), ...(typeof o.text === 'string' ? { text: o.text } : {}), ...(typeof o.strength === 'number' ? { strength: o.strength } : {}),
      ...(o.current === false ? {} : { current: true }), ...(o.review !== undefined ? { review: o.review } : {}),
    }
    if (!version.startsWith(`${key}~`)) return this.queue.enqueueFailed(spec, VERSION_MISSING)
    // 路由看那一版是不是成人的：要讀存放，所以在預處理時再決定（先記一般的，預處理時改）
    return this.queue.enqueue(spec)
  }

  /**
   * 進階模式：直接送一個改過的請求（不預處理）。from 沒寫照請求猜：有遮罩是 inpaint、有底圖是 img2img，其餘 studio。
   * 照服務的能力夾值在送出時做。插圖可以帶 plan（重新分鏡的結果）：記進版本，位置與錨點照它。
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
    let anchor: string | undefined
    if (parsed?.type === 'r' && o.plan) {
      const r = findReport(this.host.state, parsed.report)
      const p = r ? reportParagraphs(r)[o.plan.after - 1] : undefined
      if (p !== undefined) anchor = paragraphAnchor(p)
    }
    const spec: ImageJobSpec = {
      kind: 'studio', key, request: req, route, from, rating: o.rating ?? (route === 'adult' ? 'explicit' : 'general'), confirmed: true,
      ...(base ? { base } : {}), ...(o.current ? { current: true } : {}), ...(o.note ? { note: o.note } : {}), ...(sheet ? { sheet } : {}),
      ...(o.plan ? { plan: JSON.parse(JSON.stringify(o.plan)) as StoryboardImage } : {}), ...(anchor !== undefined ? { anchor } : {}),
    }
    const why = this.routeBlock(route, purposeOf({ kind: 'studio', key }))
    return why ? this.queue.enqueueFailed(spec, why) : this.queue.enqueue(spec)
  }

  /**
   * 重畫（0ek-E，照 ElondiaRPG；A2、A3）：
   * - 立繪：走 portrait()：照現在的人物資料（或記住的描述）重組、重新預處理、照設定等確認，新的一版設成目前（成人那一版照舊走成人路由）。
   * - 插圖：照那一版記的分鏡（沒給 version 用目前那一版）用現在的畫風與服務重組、換種子，新的一版設成目前；沒有分鏡（SCENE_NO_PLAN）、
   *   這則紀錄的插圖還在畫（SCENE_BUSY）時直接失敗。AI 全關也可以重畫（不問 AI）。
   * - 其他（附件、背景）：用那一版的提示詞與參數、不帶種子直接送（舊的做法）。
   */
  async redraw(key: string, version?: string, o: { current?: boolean } = {}): Promise<string> {
    const parsed = parseImageKey(key)
    const got = version ? await this.store.get(version) : null
    const meta = got?.meta ?? (version ? null : await this.current(key))
    if (version && (!meta || meta.key !== key)) return this.queue.enqueueFailed({ kind: 'studio', key, route: 'general', from: 'generate' }, VERSION_MISSING)
    if (parsed?.type === 'p') return this.portrait({ kind: parsed.kind, id: parsed.id }, { ...(meta?.adult ? { adult: true } : {}), ...(o.current === false ? { current: false } : {}) })
    if (parsed?.type === 'r') {
      const r = findReport(this.host.state, parsed.report)
      const spec: ImageJobSpec = {
        kind: 'scene', key, report: parsed.report, stamp: parsed.stamp, route: r ? reportRoute(r) : meta?.adult ? 'adult' : 'general', from: 'generate', rating: meta?.rating ?? 'general',
        ...(o.current === false ? {} : { current: true }), ...(meta?.plan ? { plan: meta.plan } : {}), ...(meta?.anchor !== undefined ? { anchor: meta.anchor } : {}),
      }
      if (!meta?.plan) return this.queue.enqueueFailed(spec, SCENE_NO_PLAN)
      if (this.queue.views().some((j) => j.report === parsed.report && (j.kind === 'scenes' || j.kind === 'scene') && !FINISHED_STATUSES.has(j.status))) return this.queue.enqueueFailed(spec, SCENE_BUSY)
      const why = r ? this.illustrateBlock(r.id) : { reason: REPORT_MISSING, kind: 'service' as const }
      // AI 全關不擋重畫（不問 AI）
      if (why && why.kind !== 'ai_off') return this.queue.enqueueFailed(spec, why.reason, why.kind)
      return this.queue.enqueue(spec)
    }
    if (!meta) return this.queue.enqueueFailed({ kind: 'studio', key, route: 'general', from: 'generate' }, VERSION_MISSING)
    const req = requestOf(meta)
    delete req.params.seed
    return this.studio(key, req, { from: 'generate', rating: meta.rating, ...(o.current ? { current: true } : {}) })
  }

  /**
   * 續寫之後自動補一張（0ek-E，A6，照 ElondiaRPG 的 autoContinued）：自動插圖開著而且能畫時，只畫續寫的段落（since 起），插在最後一段之後；
   * 原本對得上的插圖留著。Game 在續寫寫回去之後叫。回工作的 id；不畫是 null。
   */
  async continued(reportId: string, since: number): Promise<string | null> {
    const r = findReport(this.host.state, reportId)
    if (!r || !this.autoAllowed(r)) return null
    const paragraphs = reportParagraphs(r)
    if (since > paragraphs.length) return null
    const valid = (await this.scenesOf(reportId)).filter((x) => !x.stale && x.after < since).map((x) => x.after)
    return this.illustrate(reportId, { spots: [...new Set([...valid, paragraphs.length])], since, manual: false })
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
  /** 清掉一張已結束的工作（介面的「知道了」）；沒結束或沒有回 false */
  clearJob(id: string): boolean { return this.queue.clearJob(id) }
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
   * 這一局一則紀錄的插圖（M7-engine-followups 第二輪第 12 項）：每張給鍵、位置（after）、錨點、是不是舊的（stale，H2）、目前那一版（沒選過是 null）、有幾版。
   * 照位置排，正文重寫之後對不上的（stale）排到最後（照 ElondiaRPG）。報告不在（被收回的照樣查得到；拿掉的查不到）、沒有插圖是空陣列。唯讀。
   */
  async scenesOf(reportId: string): Promise<SceneImages[]> {
    const one = this.sceneKey(reportId, 0)
    if (!one) return []
    const prefix = one.slice(0, one.lastIndexOf('#') + 1)
    const byKey = new Map<string, ImageVersionMeta[]>()
    for (const m of await this.store.list(prefix)) {
      const parsed = parseImageKey(m.key)
      if (parsed?.type !== 'r' || !m.key.startsWith(prefix) || !isVersionMeta(m)) continue
      const list = byKey.get(m.key) ?? []
      list.push(m)
      byKey.set(m.key, list)
    }
    // 封存了的那一則沒有正文可比，不算舊的
    const r = findReport(this.host.state, reportId)
    const paragraphs = r && hasProse(r) ? reportParagraphs(r) : []
    return [...byKey.entries()]
      .map(([key, list]): SceneImages => {
        const n = Number(key.slice(prefix.length))
        const cur = list.find((m) => m.current) ?? null
        const ref = cur ?? [...list].sort((a, b) => b.time - a.time)[0]!
        const after = Number.isInteger(ref.after) ? ref.after! : n
        const stale = ref.anchor !== undefined && paragraphs.length > 0 && !anchorMatches(paragraphs, after, ref.anchor)
        return { key, n, after, ...(ref.anchor !== undefined ? { anchor: ref.anchor } : {}), stale, current: cur, versions: list.length }
      })
      .sort((a, b) => Number(a.stale) - Number(b.stale) || a.after - b.after || a.n - b.n)
  }

  /** 一版的圖與 meta。 */
  image(version: string): Promise<{ data: unknown; meta: ImageVersionMeta } | null> {
    return this.store.get(version)
  }

  setCurrent(key: string, version: string): Promise<boolean> {
    return setCurrentVersion(this.store, key, version)
  }

  /** 刪一版（F4，照 ElondiaRPG）：目前的那一版不能單獨刪（回 false；原因 REMOVE_CURRENT_BLOCK），先換成別張。回 false 也可能是那一版不在。 */
  removeVersion(key: string, version: string): Promise<boolean> {
    return removeVersion(this.store, key, version)
  }

  /** 立繪的「刪除」（F4，照 ElondiaRPG）：刪目前的那一版，前一版變成目前（沒有前一版換後一版；都沒有就沒有立繪了）。回 false 是沒有目前的那一版。 */
  async removeCurrent(key: string): Promise<boolean> {
    return (await removeCurrentVersion(this.store, key)).removed
  }

  /** 插圖的「刪除」（F4，照 ElondiaRPG）：刪整張（全部的版本）。回刪了幾版。 */
  removeScene(key: string): Promise<number> {
    return removeImage(this.store, key)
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

  // ---- 描述（D4） ----

  /**
   * 立繪的描述（D4，照 ElondiaRPG 的 describe）：記住的描述，沒有就照現在的人物資料與提示詞組的模板重組（adult 是成人路由：成人的事實照「身體的私密描寫」）。
   * base 是重組的那一份（「依角色資料重組」顯示它）。人物答不出來回原因。
   */
  async describe(subject: ImageSubjectRef, o: { adult?: boolean } = {}): Promise<ImageDescription> {
    const ask = this.ask(subject)
    if (!ask.ok) return { ok: false, reason: ask.reason }
    const base = portraitDescription(sheetView(ask.sheet, { adult: o.adult === true, rules: this.host.state.rules }), this._prompts, this.host.state.rules)
    const kept = await this.remembered(this.portraitKey(subject))
    return { ok: true, text: kept ?? base, remembered: kept !== null, base }
  }

  /** 記住這個人的描述（D4「記住描述」）；null 或空的是清掉（「依角色資料重組」）。之後的生成、重畫照記住的描述。只在這個瀏覽器的圖庫，不進存檔。 */
  async remember(subject: ImageSubjectRef, text: string | null): Promise<void> {
    const key = descKey(this.portraitKey(subject))
    if (text === null || !text.trim()) return this.store.remove(key)
    await this.store.put(key, text, {
      key, version: key, subject: `${subject.kind}:${subject.id}`, current: true, from: 'upload', source: '', positive: text, params: { w: 0, h: 0 },
      adult: false, rating: 'general', time: this.host.now(), bytes: 0, w: 0, h: 0,
    })
  }

  // ---- 重新分鏡（D11） ----

  /**
   * 重新分鏡（D11，照 ElondiaRPG 的 replan）：玩家寫一句想改的，AI 照那一版（沒給用目前那一版）記的分鏡改寫，回新的分鏡與照它組好的請求；
   * 不送出（工作台用 studio(key, request, { plan }) 送）。沒有分鏡、紀錄不在、分鏡失敗時回原因。用掉的 token 記到那一則紀錄。
   */
  async replan(key: string, note: string, o: { version?: string; signal?: AbortSignal } = {}): Promise<ImageReplan> {
    const parsed = parseImageKey(key)
    if (parsed?.type !== 'r') return { ok: false, reason: SCENE_NO_PLAN }
    const meta = o.version ? (await this.store.get(o.version))?.meta ?? null : await this.current(key)
    if (!meta || meta.key !== key) return { ok: false, reason: VERSION_MISSING }
    if (!meta.plan) return { ok: false, reason: SCENE_NO_PLAN }
    const r = findReport(this.host.state, parsed.report)
    if (!r || r.retracted === true || reportStamp(r) !== parsed.stamp) return { ok: false, reason: REPORT_MISSING }
    const block = this.illustrateBlock(r.id)
    if (block) return { ok: false, reason: block.reason }
    const route = reportRoute(r)
    const pick = this.hub.resolve(this._settings, route, 'scene')
    if (!pick.ok) return { ok: false, reason: pick.reason }
    const paragraphs = reportParagraphs(r)
    const signal = o.signal ?? new AbortController().signal
    const out = await this.storyboard(r, pick, route, {
      count: 1, pov: 'third', revise: { plan: meta.plan, note: note.trim().slice(0, SCENE_NOTE_MAX), moment: paragraphs[meta.plan.after - 1] ?? '' },
    }, signal)
    if (!out.ok) return { ok: false, reason: out.reason }
    const plan = out.plan.images[0]!
    const job: ImageJob = {
      id: 'replan', kind: 'scene', status: 'queued', run: runOf(this.host.state), created: this.host.now(), notes: [], tries: 0, progress: null, from: 'studio',
      key, report: r.id, stamp: parsed.stamp, route, plan, rating: plan.rating,
    }
    const res = await this.prepareScene(job, signal, true)
    if (!res.ok) return { ok: false, reason: res.reason }
    if (!('prepared' in res)) return { ok: false, reason: SCENE_NO_PLAN }
    return { ok: true, plan, request: res.prepared.request, source: res.prepared.source, notes: [...out.notes, ...res.prepared.notes] }
  }

  // ---- 匯出、匯入、清理（M1、M2、F6） ----

  /** 這一局（沒給 run 用現在的）每一張立繪與插圖目前的那一版（0ek-E，M1，照 ElondiaRPG：不含舊版與記住的描述、附件）。 */
  async exportImages(run: string = runOf(this.host.state)): Promise<ImageExport[]> {
    const out: ImageExport[] = []
    for (const m of await this.store.list(`${run}:`)) {
      const p = parseImageKey(m.key)
      if (!m.current || !isVersionMeta(m) || !p || p.run !== run || (p.type !== 'p' && p.type !== 'r')) continue
      const got = await this.store.get(m.version)
      if (got) out.push({ meta: got.meta, data: got.data })
    }
    return out
  }

  /** 這一局有幾張可以匯出的圖（M1 勾選旁的「N 張」）。 */
  async countImages(run: string = runOf(this.host.state)): Promise<number> {
    return (await this.store.list(`${run}:`)).filter((m) => m.current && isVersionMeta(m) && ['p', 'r'].includes(parseImageKey(m.key)?.type ?? '')).length
  }

  /**
   * 還原匯入的圖（0ek-E，M2）：只收形狀對的（meta 的 key 是立繪或插圖的鍵、version 是那個鍵的版本、時間與大小是數字）；給了 run 只收那一局的。
   * 已經有同一版的略過；那一張還沒有目前的那一版時設成目前。不看圖與文字的內容（最高準則：不審核玩家匯入的東西）。回加了幾張、略過幾張。
   */
  async importImages(items: unknown, o: { run?: string } = {}): Promise<{ added: number; skipped: number }> {
    let added = 0, skipped = 0
    for (const x of Array.isArray(items) ? items : []) {
      const meta = x && typeof x === 'object' ? (x as { meta?: unknown }).meta : undefined
      const m = meta && typeof meta === 'object' ? (meta as ImageVersionMeta) : null
      const p = m && typeof m.key === 'string' ? parseImageKey(m.key) : null
      const ok = !!m && !!p && (p.type === 'p' || p.type === 'r') && (!o.run || p.run === o.run) && typeof m.version === 'string' && m.version.startsWith(`${m.key}~`) && isVersionMeta(m)
        && Number.isFinite(m.time) && Number.isFinite(m.bytes) && 'data' in (x as object)
      if (!ok || (await this.store.get(m!.version))) { skipped++; continue }
      const hasCurrent = (await this.store.list(`${m!.key}~`)).some((v) => v.current)
      await this.store.put(m!.version, (x as { data: unknown }).data, { ...JSON.parse(JSON.stringify(m)) as ImageVersionMeta, current: !hasCurrent })
      added++
    }
    return { added, skipped }
  }

  /**
   * 清掉不屬於任何一局的圖（0ek-E，F6，照 ElondiaRPG：刪存檔、啟動時清掉不屬於任何存檔的圖）：keep 是還在的每一局的鍵（介面給：每個存檔的 state.run 與現在這一局）。
   * 版本、記住的描述、附件都算。回刪了幾筆。現在這一局一定留著。
   */
  async pruneRuns(keep: readonly string[]): Promise<number> {
    const runs = new Set([...keep, runOf(this.host.state)])
    let n = 0
    for (const m of await this.store.list('')) {
      const run = m.version.slice(0, m.version.indexOf(':'))
      if (!run || runs.has(run)) continue
      await this.store.remove(m.version)
      n++
    }
    return n
  }

  /** 試跑：只預處理（或分鏡）、組好提示詞、不送出（給進階模式與工坊；立繪的 description 是工作台的「只預處理」）。 */
  async preview(spec: ImagePreviewSpec, signal: AbortSignal = new AbortController().signal): Promise<ImagePreview> {
    const run = runOf(this.host.state)
    const base = { status: 'queued' as const, run, created: this.host.now(), notes: [] as string[], tries: 0, progress: null, from: 'generate' as ImageFrom }
    let job: ImageJob
    if (spec.kind === 'portrait') {
      job = { ...base, id: 'preview', kind: 'portrait', subject: { ...spec.subject }, key: portraitKey(run, spec.subject), route: spec.adult ? 'adult' : 'general', ...(spec.description ? { description: spec.description } : {}) }
    } else if (spec.kind === 'tweak') {
      job = { ...base, id: 'preview', kind: 'tweak', key: spec.key, base: spec.version, route: 'general', from: 'tweak', ...(spec.preset ? { preset: spec.preset } : {}), ...(spec.text !== undefined ? { text: spec.text } : {}), ...(spec.strength !== undefined ? { strength: spec.strength } : {}) }
    } else {
      const r = findReport(this.host.state, spec.report)
      if (!r) return { ok: false, reason: REPORT_MISSING }
      const manual = spec.manual !== false
      const spots = spec.spots?.filter((a) => Number.isInteger(a) && a >= 1)
      job = {
        ...base, id: 'preview', kind: 'scenes', report: r.id, stamp: reportStamp(r), count: Math.max(1, Math.min(manual ? MANUAL_SCENES_MAX : AUTO_SCENES_MAX, spec.count ?? autoCount(this._settings, r))), manual, route: reportRoute(r),
        ...(spec.pov ? { pov: spec.pov } : {}), ...(spots?.length ? { spots, directions: Object.fromEntries(Object.entries(spec.notes ?? {}).map(([a, t]) => [a, String(t)])) } : {}),
      }
    }
    const res = await this.prepare(job, signal, true)
    if (!res.ok) return { ok: false, reason: res.reason }
    if ('prepared' in res) return { ok: true, items: [this.previewItem(job, res.prepared)], notes: [] }
    const items: ImagePreviewItem[] = []
    for (const [i, child] of res.expand.entries()) {
      const cj: ImageJob = { ...base, ...child, id: `preview${i + 1}`, notes: [] }
      const got = await this.prepare(cj, signal, true)
      if (!got.ok) return { ok: false, reason: got.reason }
      if ('prepared' in got) items.push(this.previewItem(cj, got.prepared))
    }
    return { ok: true, items, notes: res.notes }
  }

  // ---- 自動觸發 ----

  /**
   * Game 每一步做完叫一次（notify 之後）：先對帳（別的局的丟掉、回退的插圖取消），再照設定自動排工作（0ek-E，照 ElondiaRPG 的 autoAllowed）。
   * 只看有正文、沒被收回的報告；生圖服務沒有設定時不排。不能畫時默默不排（不留失敗的工作）：
   * - 插圖（A5）：設定是每一則或只有成人場景；illustrateBlock 沒擋（AI 全關、成人路由沒設定好都不排）；分鏡的模型來源用得上；
   *   這一則還沒有插圖、也沒有在畫（同一則只排一次）。
   * - 立繪（A4）：掛點 image.newcomers 回答的「這份紀錄裡第一次出現在人際關係裡的人」（主角不畫），還沒有立繪、沒有在畫的才排；
   *   預處理的模型來源要用得上（AI 全關時照規則組）。
   * - 性別變了（R2）：自動立繪開著時，紀錄的登場名單裡目前的立繪畫的時候的性別和現在不同的人：目前的圖退成舊版、清掉記住的描述、排一張新的（設成目前）。
   */
  observe(reports: readonly Report[]): void {
    const state = this.host.state
    this.queue.reconcile(state)
    this.forgetScened(state)
    const run = runOf(state)
    const s = this._settings
    if (!reports.length || (s.auto.scenes === 'off' && !s.auto.portrait) || !this.hub.any(s)) return
    const portraitsOk = !this.host.aiSettings().ai || this.textSource(IMAGE_PROMPT_TASK, false).ok
    for (const r of reports) {
      if (r.retracted === true || !hasProse(r)) continue
      const stamp = reportStamp(r), mark = `${run}:${r.id}@${stamp}`
      if (this.autoAllowed(r) && !this.autoScened.has(mark)) {
        const id = r.id
        this.autoScened.set(mark, { run, id, stamp })
        this.track(this.scenesOf(id).then((list) => {
          // 查圖庫的時候可能已經讀了另一局或回退了
          const now = findReport(this.host.state, id)
          if (runOf(this.host.state) !== run || !now || reportStamp(now) !== stamp) return
          if (list.length || this.queue.views().some((j) => j.report === id && (j.kind === 'scenes' || j.kind === 'scene') && !FINISHED_STATUSES.has(j.status))) return
          this.illustrate(id, { count: autoCount(s, r), manual: false })
        }))
      }
      if (!s.auto.portrait || !portraitsOk) continue
      const fresh = this.host.k.hooks.run('image.newcomers', { state, report: r }).flatMap(({ result }) => (Array.isArray(result) ? result : []))
      for (const subject of fresh) {
        if (!subject || typeof subject.kind !== 'string' || typeof subject.id !== 'string' || subject.kind === 'player' || subject.id === state.pc) continue
        const key = this.portraitKey(subject)
        // 立繪走一般的路由：接不上就默默不排（只有成人的服務接得上時，不留失敗的工作）
        if (this.autoAsked.has(key) || this.routeBlock('general', 'portrait')) continue
        this.autoAsked.add(key)
        if (!askSubject(this.host.k, state, subject).ok) continue
        this.track(this.current(key).then((cur) => {
          if (runOf(this.host.state) !== run || cur || this.portraitBusy(key)) return
          this.portrait({ kind: subject.kind, id: subject.id })
        }))
      }
      for (const c of reportCast(state, r)) this.track(this.retireIfChanged(c.subject))
    }
  }

  // ---- 內部 ----

  private track(p: Promise<unknown>): void {
    const q: Promise<unknown> = p.catch(() => undefined).finally(() => this.pending.delete(q))
    this.pending.add(q)
  }

  /** 自動插圖的記號指到的紀錄不在了（回退、換局；封存了的不會再走自動觸發，一併清掉）：清掉。 */
  private forgetScened(state: GameState): void {
    if (!this.autoScened.size) return
    const run = runOf(state)
    const stamps = new Map(state.reports.filter((r) => r.retracted !== true).map((r) => [r.id, reportStamp(r)]))
    for (const [mark, m] of this.autoScened) if (m.run !== run || stamps.get(m.id) !== m.stamp) this.autoScened.delete(mark)
  }

  private portraitBusy(key: string): boolean {
    return this.queue.views().some((j) => j.key === key && j.kind === 'portrait' && !FINISHED_STATUSES.has(j.status))
  }

  /** 自動插圖能不能畫這一則（A5）：設定、illustrateBlock、分鏡的模型來源。 */
  private autoAllowed(r: Report): boolean {
    const s = this._settings
    if (r.retracted === true || !hasProse(r)) return false
    if (!(s.auto.scenes === 'all' || (s.auto.scenes === 'adult' && r.adult === true))) return false
    return !this.illustrateBlock(r.id) && this.textSource(STORYBOARD_TASK, r.adult === true).ok
  }

  /** R2：目前的立繪畫的時候的性別和現在不同時，退成舊版、清掉記住的描述、排一張新的。 */
  private async retireIfChanged(subject: ImageSubjectRef): Promise<void> {
    const run = runOf(this.host.state), key = this.portraitKey(subject)
    const cur = await this.current(key)
    // 查圖庫的時候換了局：不拿另一局的人物去比；要用的服務接不上：舊的立繪留著，不退成舊版
    if (runOf(this.host.state) !== run || !cur || cur.gender === undefined || this.portraitBusy(key) || this.routeBlock(cur.adult ? 'adult' : 'general', 'portrait')) return
    const ask = this.ask(subject)
    if (!ask.ok || genderOf(ask.sheet) === cur.gender) return
    await clearCurrent(this.store, key)
    await this.remember(subject, null)
    this.portrait(subject, { ...(cur.adult ? { adult: true } : {}) })
  }

  private routeBlock(route: ImageRoute, purpose: ImagePurpose): string | null {
    const r = this.hub.resolve(this._settings, route, purpose)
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
      ...(p.semantic !== undefined ? { semantic: p.semantic } : {}), ...(p.writing ? { writing: p.writing } : {}), ...(p.prep ? { prep: p.prep } : {}),
    }
  }

  private ask(subject: ImageSubjectRef): SubjectAsk {
    return askSubject(this.host.k, this.host.state, subject)
  }

  private task<I, O>(id: string): TaskDef<I, O> | undefined {
    return this.host.tasks.get(id) as TaskDef<I, O> | undefined
  }

  /** 記住的描述（沒有是 null）。 */
  private async remembered(key: string): Promise<string | null> {
    const got = await this.store.get(descKey(key))
    return got && typeof got.data === 'string' && got.data.trim() ? got.data : null
  }

  /** 一個任務用掉的 token：有紀錄的記到那一則（host.spent），再告訴 onUsage 的聽眾。 */
  private spend(task: string, out: TaskOutcome<unknown>, report?: string): void {
    const usage = usageOfAttempts(out.attempts)
    if (!usage) return
    if (report) this.host.spent?.(report, usage)
    for (const fn of [...this.usageFns]) {
      try {
        fn({
          task, usage: { ...usage }, ...(report ? { report } : {}),
          outcome: JSON.parse(JSON.stringify({ status: out.status, attempts: out.attempts, clamps: out.clamps })) as NonNullable<ImageUsage['outcome']>,
        })
      } catch {
        // 聽眾的錯不影響生圖
      }
    }
  }

  /** 這個服務選的寫法（none 是 null）。 */
  private writingFor(r: Extract<ImageResolve, { ok: true }>): { id: string; writing: ImageWriting | null } {
    const id = writingIdFor(this._settings, this._prompts, r.name, r.provider.source.provider, r.caps)
    return { id, writing: writingById(this._prompts, id) }
  }

  /**
   * 預處理或分鏡要用的文字模型來源（照 Elondia 先看來源設定好了沒）：ok 是用得上（有金鑰的真的服務，或示範模式的假的服務商）；
   * where 是玩家到哪裡換（成人路由指定了是「成人路由」的「成人的圖像」；沒指定就是照一般的，寫一般的那一列並說明成人路由沒指定——名字和地方要對得上，0kh；
   * 一般的是 AI 工坊這個任務的那一列；開頭是英文字時前面帶一個空白，接在中文後面）。
   */
  private textSource(task: string, adult: boolean): TextSource {
    const settings = this.host.aiSettings(), hub = this.host.taskEnv.hub
    const name = hub.sourceNameFor(settings, task, { adult })
    const general = ` AI 工坊「模型與路由」裡「${this.task(task)?.name ?? task}」`
    const named = adult && !!settings.adult[ADULT_SOURCE_KEY[task] ?? task]
    const where = !adult ? general : named ? '設定「成人路由」裡「成人的圖像」' : `${general}（設定「成人路由」裡「成人的圖像」沒有指定，所以照這裡）`
    return { ok: settings.ai && hub.resolve(settings, task, { adult }) !== null, name, where }
  }

  /** runTask 回 fallback（這次沒有送出或沒有結果）時的原因：現在的來源真的用不上才說「還沒設定好」，否則照實說這次沒成功（0kh）。 */
  private fellBack(task: string, adult: boolean, label: string, out: TaskOutcome<unknown>, noSource: (src: TextSource) => string): ImageBlock {
    const src = this.textSource(task, adult)
    if (!src.ok) return { kind: 'no_source', reason: noSource(src) }
    const err = out.error
    return { kind: err?.kind ?? 'service', reason: `${label}這一次沒有成功（${src.name}）：${err?.message ?? '沒有拿到結果'}。可以按「重試」。` }
  }

  /**
   * 跑預處理（照這個服務的寫法；0ek-1、0ek-E，照 Elondia）：模型來源沒設定好、被拒、回覆是空的、版面壞掉、連線錯誤都停下寫原因（不走規則組）。取消回 CANCELED。
   * AI 全關時這裡不會被叫（立繪照規則組，R1）。用掉的 token 告訴 onUsage（立繪沒有紀錄）。
   */
  private async imagePrompt(input: ImagePromptInput, adult: boolean, signal: AbortSignal): Promise<{ ok: true; positive: string } | ({ ok: false } & ImageBlock)> {
    const def = this.task<ImagePromptInput, ImagePromptOutput>(IMAGE_PROMPT_TASK)
    const settings = this.host.aiSettings()
    if (!def) return { ok: true, positive: imagePromptFallback(input).positive }
    const src = this.textSource(IMAGE_PROMPT_TASK, adult)
    const noSource = (x: TextSource): string => `預處理要用${x.where}的模型來源（${x.name}），還沒設定好。`
    if (!src.ok) return { ok: false, kind: 'no_source', reason: noSource(src) }
    const out = await runTask(this.host.taskEnv, def, input, { settings, ...(adult ? { adult: true } : {}) }, { signal })
    this.spend(IMAGE_PROMPT_TASK, out)
    if (signal.aborted || out.error?.kind === 'cancel') return { ok: false, reason: CANCELED, kind: 'cancel' }
    if (out.status === 'done' && out.value) return { ok: true, positive: out.value.positive }
    if (out.status === 'fallback') return { ok: false, ...this.fellBack(IMAGE_PROMPT_TASK, adult, '預處理', out, noSource) }
    return { ok: false, ...promptFailure(out, src) }
  }

  private prepared(r: Extract<ImageResolve, { ok: true }>, request: ImageRequest, notes: string[], rating: ImageRating, extra: Partial<ImagePrepared> = {}): ImagePrepareResult {
    return { ok: true, prepared: { request, source: r.name, ...(r.provider.source.model ? { model: r.provider.source.model } : {}), notes, rating, ...extra } }
  }

  /** 佇列的預處理：照工作的種類。回組好、夾過的請求；scenes 回展開的幾張。dry 是試跑（不刪舊的插圖）。 */
  private async prepare(job: ImageJob, signal: AbortSignal, dry = false): Promise<ImagePrepareResult> {
    switch (job.kind) {
      case 'portrait': return this.preparePortrait(job, signal)
      case 'scenes': return this.prepareScenes(job, signal, dry)
      case 'scene': return this.prepareScene(job, signal)
      case 'tweak': return this.prepareTweak(job, signal)
      case 'studio': return job.request ? this.prepareStudio(job) : { ok: false, reason: VERSION_MISSING }
    }
  }

  /**
   * 立繪（0ek-E，照 ElondiaRPG 的 generate）：描述＝指定的（工作台）→ 記住的 → 照模板重組；再照這個服務的寫法：
   * none 原樣送出（prep none）；AI 全關照規則組（prep rules，R1；畫風接在最後）；其餘問 AI（prep ai）。描述的模板自己帶畫風，AI 與 none 不再接畫風。
   * 成年的固定標籤一律接在後面（H5）。
   */
  private async preparePortrait(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    const ask = this.ask(job.subject!)
    if (!ask.ok) return ask
    const r = this.hub.resolve(this._settings, job.route, 'portrait')
    if (!r.ok) return r
    const adult = job.route === 'adult'
    const rules = this.host.state.rules
    const view = sheetView(ask.sheet, { adult, rules })
    const semantic = job.description ?? (await this.remembered(job.key!)) ?? portraitDescription(view, this._prompts, rules)
    const { id: writingId, writing } = this.writingFor(r)
    const mode = r.caps.promptMode
    let positive: string, prep: ImagePrep, style = false
    if (!writing) {
      positive = semantic
      prep = 'none'
    } else if (!this.host.aiSettings().ai) {
      positive = imagePromptFallback({ excerpt: tagExcerpt(view, this._prompts, rules), mode }).positive
      prep = 'rules'
      style = true
    } else {
      const got = await this.imagePrompt({ purpose: 'portrait', description: semantic, writing, mode, excerpt: tagExcerpt(view, this._prompts, rules, { latinOnly: true }), prompts: this._prompts }, adult, signal)
      if (!got.ok) return got
      positive = got.positive
      prep = 'ai'
    }
    const src = this.hub.sources[r.name]
    const c = composeRequest({ prompts: this._prompts, caps: r.caps, kind: 'portrait', adult, style, ...(src ? { source: src } : {}), chars: [{ prompt: positive, fixed: fixedTags(ask.sheet, this._prompts, mode) }] })
    return this.prepared(r, c.request, c.notes, adult ? 'explicit' : 'general', { sheet: subjectPrint(ask.sheet), prep, semantic, writing: writingId, gender: genderOf(ask.sheet) })
  }

  /** 這份報告還是當初那一份嗎（回退之後 id 會重用：看戳記）。 */
  private reportOf(job: ImageJob): Report | null {
    const r = job.report ? findReport(this.host.state, job.report) : undefined
    return r && r.retracted !== true && reportStamp(r) === job.stamp ? r : null
  }

  /** 紀錄的地點（給分鏡）：報告的地名（report.where），沒有時是標籤對照的地點標籤。 */
  private placeOf(r: Report): string {
    if (Array.isArray(r.location.label) && r.location.label.length) return r.location.label.join('・')
    const p = this._prompts.tags
    const loc = r.location
    for (const id of [loc.facility, loc.block, loc.district]) if (id && p.places[id]) return p.places[id]!
    return p.place
  }

  /** 跑一次分鏡（prepareScenes 與 replan 共用）：輸入照 ElondiaRPG 的 scenePrompt；失敗回原因。用掉的 token 記到那一則紀錄。 */
  private async storyboard(
    r: Report, pick: Extract<ImageResolve, { ok: true }>, route: ImageRoute,
    o: { count: number; pov: 'first' | 'third'; segments?: StoryboardSegments; revise?: StoryboardInput['revise'] }, signal: AbortSignal,
  ): Promise<{ ok: true; plan: StoryboardPlan; notes: string[] } | ({ ok: false } & ImageBlock)> {
    const state = this.host.state
    const adult = route === 'adult'
    const def = this.task<StoryboardInput, StoryboardPlan>(STORYBOARD_TASK)
    if (!def) return { ok: false, reason: '整理分鏡失敗：沒有「紀錄插圖的分鏡」這個任務。', kind: 'service' }
    const src = this.textSource(STORYBOARD_TASK, adult)
    const noSource = (x: TextSource): string => `整理插圖的分鏡要用${x.where}的模型來源（${x.name}），還沒設定好。`
    if (!src.ok) return { ok: false, reason: noSource(src), kind: 'no_source' }
    // 候選人物的描述也照路由篩：成人的事實（性別、私處、器官）只在成人的紀錄而且「身體的私密描寫」開著時進分鏡
    const cast: StoryboardInput['cast'] = reportCast(state, r).flatMap((c: CastEntry) => {
      const a = this.ask(c.subject)
      return a.ok ? [{ ...c, line: castDescription(sheetView(a.sheet, { adult, rules: state.rules }), this._prompts, state.rules), ...(a.sheet.name ? { name: a.sheet.name } : {}) }] : []
    })
    const t = r.time.start
    const input: StoryboardInput = {
      paragraphs: reportParagraphs(r), cast, count: o.count, pov: o.pov, cap: ratingCap(r), mode: pick.caps.promptMode, place: this.placeOf(r),
      time: `第 ${t.day} 天・${timeName(t.hour)}`, ...(r.outcome.summary ? { summary: r.outcome.summary } : {}), ...(r.input ? { intent: r.input } : {}),
      adult, ...(o.segments ? { segments: o.segments } : {}), ...(o.revise ? { revise: o.revise } : {}),
      writing: this.writingFor(pick).writing, multi: pick.caps.multiChar, prompts: this._prompts,
      ...(this.host.k.textFold ? { fold: this.host.k.textFold } : {}),
    }
    const run = runOf(state), stamp = reportStamp(r)
    const out = await runTask(this.host.taskEnv, def, input, { settings: this.host.aiSettings(), ...(adult ? { adult: true } : {}) }, { signal })
    // 換過局、回退掉了的不記到紀錄上（同一個 id 可能已經是別的紀錄）：只告訴 onUsage，介面記到「其他」
    const now = findReport(this.host.state, r.id)
    const same = signal.reason !== STALE_ABORT && runOf(this.host.state) === run && !!now && now.retracted !== true && reportStamp(now) === stamp
    this.spend(STORYBOARD_TASK, out, same ? r.id : undefined)
    if (signal.aborted || out.error?.kind === 'cancel') return { ok: false, reason: CANCELED, kind: 'cancel' }
    if (out.status === 'fallback') return { ok: false, ...this.fellBack(STORYBOARD_TASK, adult, '整理分鏡', out, noSource) }
    if (out.status !== 'done' || !out.value) return { ok: false, ...storyboardFailure(out, src) }
    return { ok: true, plan: out.value, notes: out.clamps.map((c) => c.notice) }
  }

  /**
   * 分鏡（0ek-1、0ek-E，照 ElondiaRPG 的 generate）：成人的紀錄整則走成人路由（K2）。不能畫、模型來源沒設定好、被拒、回覆是空的、讀不出來時停下寫原因。
   * - 自動分段（沒有 spots）：AI 在上限內挑張數；分鏡成功之後換掉這則全部的插圖（A9）。
   * - 手動分段（spots，A8）：對得上的舊插圖沒寫方向的留著（kept）、寫了方向的照方向重畫成那一張的新的一版；沒勾的刪掉；AI 漏掉的位置記一筆提示。
   * 每一張展開成一個 scene 工作（帶分鏡、錨點、設成目前）。dry 是試跑：不刪、不換。
   */
  private async prepareScenes(job: ImageJob, signal: AbortSignal, dry = false): Promise<ImagePrepareResult> {
    const r = this.reportOf(job)
    if (!r) return { ok: false, reason: REWOUND_REASON }
    const block = this.illustrateBlock(r.id)
    if (block) return { ok: false, ...block }
    const route = reportRoute(r)
    job.route = route
    const pick = this.hub.resolve(this._settings, route, 'scene')
    if (!pick.ok) return { ok: false, reason: pick.reason, kind: 'service' }
    const paragraphs = reportParagraphs(r)
    const existing = await this.scenesOf(r.id)
    const valid = new Map(existing.filter((x) => !x.stale).map((x) => [x.after, x] as const))
    let segments: StoryboardSegments = { kind: 'auto' }
    let count: number
    let draw: number[] = []
    // 要換掉的舊圖：新圖第一次存好才刪（失敗、取消時舊的留著）
    const retire: string[] = []
    if (job.spots) {
      const spots = job.spots.filter((a) => a <= paragraphs.length)
      const notes = job.directions ?? {}
      const kept = spots.filter((a) => valid.has(a) && !notes[String(a)]?.trim())
      draw = spots.filter((a) => !kept.includes(a))
      segments = { kind: 'manual', after: draw, kept, ...(job.since ? { since: job.since } : {}), notes }
      count = draw.length
      for (const [after, x] of valid) if (!spots.includes(after)) retire.push(x.key)
      // 沒有要重畫的：不會有新圖，沒勾的現在直接刪（玩家就是要這樣）
      if (!draw.length) {
        if (!dry) for (const k of retire) await removeImage(this.store, k)
        return { ok: true, expand: [], notes: [] }
      }
    } else {
      const max = job.manual === false ? AUTO_SCENES_MAX : MANUAL_SCENES_MAX
      count = Math.max(1, Math.min(job.count ?? 1, max, paragraphs.length))
    }
    const out = await this.storyboard(r, pick, route, { count, pov: job.pov ?? 'third', segments }, signal)
    if (!out.ok) return out
    const notes = [...out.notes]
    const images = out.plan.images
    if (job.spots) {
      const missed = draw.filter((a) => !images.some((img) => img.after === a))
      if (missed.length) notes.push(missedSpots(missed))
    } else if (!dry) {
      // 自動分段換掉這則全部的插圖（A9）：不在這裡刪，等新圖畫好（0ip-I）
      for (const x of existing) retire.push(x.key)
    }
    const taken = new Set<string>(dry ? [] : (await this.scenesOf(r.id)).map((x) => x.key))
    let next = Math.max(paragraphs.length, ...existing.map((x) => x.n)) + 1
    const expand: ImageJobSpec[] = images.map((img) => {
      let key = job.spots ? valid.get(img.after)?.key : undefined
      if (!key) {
        const want = sceneKey(job.run, r.id, job.stamp!, img.after)
        key = taken.has(want) ? sceneKey(job.run, r.id, job.stamp!, next++) : want
      }
      taken.add(key)
      const p = paragraphs[img.after - 1]
      return {
        kind: 'scene', report: r.id, stamp: job.stamp!, pov: job.pov ?? 'third', plan: img, manual: job.manual !== false,
        key, route, rating: img.rating, from: 'generate', current: true, ...(p !== undefined ? { anchor: paragraphAnchor(p) } : {}),
        ...(job.review !== undefined ? { review: job.review } : {}),
        ...(!dry && retire.length ? { retire: retire.filter((k) => k !== key) } : {}),
      }
    })
    return { ok: true, expand, notes }
  }

  /**
   * 一張插圖（0ek-E，照 ElondiaRPG 的 composeScene；H5、H6、D10）：分鏡已經寫好每個人的提示詞（不再每人問一次預處理）；
   * 成年的固定標籤照人物資料接上；畫風接在最後；MOSS 版面寫成版面 JSON；OpenAI 圖片自動帶登場的人目前的立繪當參考圖（照位置的順序）。
   * 展開出來的那幾張在 AI 全關時不畫（R1）；重畫（沒有 parent）照分鏡重組，不問 AI，照樣可以畫。
   */
  private async prepareScene(job: ImageJob, _signal: AbortSignal, quiet = false): Promise<ImagePrepareResult> {
    void _signal
    const state = this.host.state
    const r = this.reportOf(job)
    if (!r || !job.plan) return { ok: false, reason: REWOUND_REASON }
    const res = this.hub.resolve(this._settings, job.route, 'scene')
    if (!res.ok) return res
    if (!quiet && job.parent && !this.host.aiSettings().ai) return { ok: false, reason: SCENES_NEED_AI, kind: 'ai_off' }
    const adult = job.route === 'adult'
    const { id: writingId, writing } = this.writingFor(res)
    const layout = writing?.output === 'layout'
    const cast = reportCast(state, r)
    const chars: ComposeChar[] = []
    const notes: string[] = []
    const refs: ImageRef[] = []
    const order: string[] = []
    const openai = res.provider.source.provider === 'openai_image' && res.caps.references > 0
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
      const center = positionCenter(c.position)
      chars.push({ prompt: c.prompt, fixed: fixedTags(ask.sheet, this._prompts, res.caps.promptMode), ...(center ? { center } : {}), ...(c.x && c.y ? { box: { x: c.x, y: c.y } } : {}) })
      if (openai && refs.length < res.caps.references) {
        const cur = await this.current(this.portraitKey(entry.subject))
        if (cur) {
          refs.push({ key: cur.version })
          order.push(c.position ?? 'center')
        }
      }
    }
    const src = this.hub.sources[res.name]
    const c = composeRequest({
      prompts: this._prompts, caps: res.caps, kind: 'scene', adult, pov: job.pov ?? 'third', scene: job.plan.scene, chars, ...(src ? { source: src } : {}),
      ...(layout ? { layout: { ...(job.plan.items ? { items: job.plan.items } : {}), ...(job.plan.negative ? { negative: job.plan.negative } : {}) } } : job.plan.negative ? { negative: job.plan.negative } : {}),
      ...(refs.length ? { refs, refNote: `Use the reference images for the characters' faces, hair and outfits, in this order: ${order.join(', ')}.` } : {}),
    })
    return this.prepared(res, c.request, [...notes, ...c.notes], job.plan.rating, { prep: 'ai', writing: writingId, ...(job.anchor !== undefined ? { anchor: job.anchor } : {}) })
  }

  /**
   * 微調（0ek-E，照 ElondiaRPG 的 tweak；D1、D2）：以那一版為底圖、換種子；預設的一句接在後面、另加它的負面；
   * OpenAI 圖片寫成改圖的指示（editInstruction）；自己寫的一句而且那一版有預處理過的描述（AI 開著）：把「這次要改的」接在描述後重新預處理；
   * 其餘接在原本的正向後面。強度：玩家給的，否則有自己寫的一句是 0.55、預設照它的。插圖的分鏡與位置跟著這一版走。
   */
  private async prepareTweak(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult> {
    const got = job.base ? await this.store.get(job.base) : null
    if (!got || got.meta.key !== job.key) return { ok: false, reason: VERSION_MISSING }
    const meta = got.meta
    job.route = meta.adult ? 'adult' : 'general'
    const res = this.hub.resolve(this._settings, job.route, purposeOf(job))
    if (!res.ok) return res
    if (!res.caps.img2img) return { ok: false, reason: NO_IMG2IMG }
    const mode = res.caps.promptMode
    const preset = this._prompts.tweaks.find((t) => t.id === job.preset)
    const add = preset?.text ?? ''
    const change = (job.text ?? '').trim()
    const req = requestOf(meta)
    let semantic = meta.semantic, prep: ImagePrep | undefined
    const writing = meta.writing ? writingById(this._prompts, meta.writing) : null
    if (res.provider.source.provider === 'openai_image') req.positive = editInstruction(joinPrompt('tags', [add, change]))
    else if (change && meta.semantic && writing && meta.writing !== WRITING_NONE && this.host.aiSettings().ai) {
      semantic = `${meta.semantic}\nChange in this version (must be reflected): ${change}`
      const parsed = parseImageKey(meta.key)
      const ask = parsed?.type === 'p' ? this.ask({ kind: parsed.kind, id: parsed.id }) : null
      const view = ask?.ok ? sheetView(ask.sheet, { adult: meta.adult, rules: this.host.state.rules }) : null
      const out = await this.imagePrompt({ purpose: 'portrait', description: semantic, writing, mode, excerpt: view ? tagExcerpt(view, this._prompts, this.host.state.rules, { latinOnly: true }) : [], prompts: this._prompts }, meta.adult, signal)
      if (!out.ok) return out
      req.positive = joinPrompt(mode, [out.positive, add, ask?.ok ? fixedTags(ask.sheet, this._prompts, mode) : ''])
      prep = 'ai'
    } else req.positive = joinPrompt(mode, [req.positive, add, change])
    const negative = joinPrompt('tags', [req.negative, preset?.negative])
    if (negative) req.negative = negative
    req.init = { key: meta.version }
    delete req.params.seed
    req.params.strength = job.strength ?? (change ? TWEAK_TEXT_STRENGTH : preset?.strength ?? 0.5)
    if (meta.plan) job.plan = meta.plan
    const c = clampRequest(req, capsFor(res.caps, kindOfKey(meta.key)))
    return this.prepared(res, c.request, c.notes, meta.rating, {
      ...(meta.sheet ? { sheet: meta.sheet } : {}), ...(prep ? { prep } : {}), ...(semantic !== undefined ? { semantic } : {}), ...(meta.writing ? { writing: meta.writing } : {}),
      ...(meta.anchor !== undefined ? { anchor: meta.anchor } : {}), ...(meta.gender !== undefined ? { gender: meta.gender } : {}),
    })
  }

  private prepareStudio(job: ImageJob): ImagePrepareResult {
    const res = this.hub.resolve(this._settings, job.route, purposeOf(job))
    if (!res.ok) return res
    const c = clampRequest(job.request!, capsFor(res.caps, kindOfKey(job.key)))
    return this.prepared(res, c.request, c.notes, job.rating ?? (job.route === 'adult' ? 'explicit' : 'general'), job.sheet ? { sheet: job.sheet } : {})
  }
}

/** 自己寫一句的微調強度（照 ElondiaRPG 的 TWEAK_TEXT_STRENGTH）。 */
export const TWEAK_TEXT_STRENGTH = 0.55

/** OpenAI 圖片的改圖指示（照 ElondiaRPG 的 editInstruction）。 */
export function editInstruction(change: string): string {
  return [
    change ? `Edit this image: ${change}.` : 'Redraw this image with small natural variations.',
    'Keep the same character, face, hairstyle, outfit, art style and composition.',
  ].join(' ')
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
