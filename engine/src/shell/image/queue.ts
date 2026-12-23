// L7 外殼：生圖佇列（PROMPTS 10.5 節；dev/work/M7-image-core.md 第 6 項；dev/adr/0024 D11）。
// 排隊 → 預處理（或分鏡）→（進階：等你確認）→ 等空位 → 生成中 → 完成／失敗／取消；暫停可以從任何還沒開始生成的狀態進來。
// - 依序：照佇列的順序取下一張；同時最多 ImageSettings.concurrency 張，每個服務不超過 caps.maxConcurrent，兩次送出之間至少 caps.minIntervalMs。
// - 重試：rate_limit 等 retryAfterMs（沒有就 5、10、20 秒）最多 3 次；network、overloaded 等 2、8 秒最多 2 次；其餘不重試。
//   MaybePaidError（OpenAI、NovelAI 送出後斷線或 503 以外的 5xx）與 timeout 不自動重送：請求已經送出去，服務可能照樣畫了、收了費；玩家看到原因後自己按重試。
// - 送出用「送出那一刻」的設定：等空位時換了服務、刪了來源、調大張數，等著的照新的走。
// - 佇列與版本不進 GameState、不進存檔、不改遊戲狀態。快照（snapshot）可以 JSON 化：不含圖的位元組、不含金鑰。
// 預處理怎麼做由 host.prepare 給（GameImages）；佇列只管狀態、順序、名額、重試與存版本。
// 0ek-1（照 ElondiaRPG；dev/adr/0110）：檢視帶「前面還有幾張」（ahead）、「第幾張／共幾張」（part、batch）與這一張是 AI 預處理還是規則組（prep）；
// 失敗的原因分類（errorKind）多了 ai_off（AI 全關）與 no_source（文字的模型來源沒設定好）。

import { logArchiveOf } from '../../core/state/archive'
import type { Probe } from '../../core/state/probe'
import type { GameState, ImageSubjectRef } from '../../core/types'
import { isRecord } from '../../core/util/sanitize'
import type { AiErrorKind } from '../ai/provider'
import { AiError, aiErrorText } from '../ai/provider'
import { capsFor, clampRequest, kindOfKey } from './compose'
import type { ImageHub, ImageRoute } from './hub'
import { NO_ADULT_SERVICE, NO_IMAGE_SERVICE } from './hub'
import { findReport, reportStamp } from './report'
import type { ImageSettings } from './settings'
import { subjectId } from './subject'
import type { ImagePurpose } from './hub'
import type { ImagePrep, StoryboardImage } from './types'
import type { ImageCaps, ImageFrom, ImageRating, ImageRequest, ImageResult, ImageStore } from './types'
import { addVersion, parseImageKey, removeImage, runOf } from './versions'

export const IMAGE_JOB_KINDS = ['portrait', 'scenes', 'scene', 'tweak', 'studio'] as const
export type ImageJobKind = (typeof IMAGE_JOB_KINDS)[number]
export const IMAGE_JOB_STATUSES = ['queued', 'preprocess', 'review', 'waiting', 'render', 'done', 'failed', 'canceled', 'paused'] as const
export type ImageJobStatus = (typeof IMAGE_JOB_STATUSES)[number]

/** 介面顯示的中文。 */
export const IMAGE_JOB_STATUS_TEXT: Record<ImageJobStatus, string> = {
  queued: '排隊', preprocess: '預處理', review: '等你確認', waiting: '等空位', render: '生成中', done: '完成', failed: '失敗', canceled: '取消', paused: '暫停',
}

/** 佔著名額的狀態。 */
const ACTIVE: ReadonlySet<ImageJobStatus> = new Set(['preprocess', 'waiting', 'render'])
/** 做完了的狀態（完成、失敗、取消）。 */
export const FINISHED_STATUSES: ReadonlySet<ImageJobStatus> = new Set(['done', 'failed', 'canceled'])
/** 還沒開始生成、可以暫停的狀態。 */
const PAUSABLE: ReadonlySet<ImageJobStatus> = new Set(['queued', 'preprocess', 'review', 'waiting'])

/** 還原時做完了的只留最近幾筆。 */
export const KEEP_FINISHED = 50
export const REWOUND_REASON = '這段紀錄被回退了。'
/** 中斷的原因是「那段紀錄已經不在」（回退、換局）時的記號（signal.reason）：用掉的 token 不再記到那一則。 */
export const STALE_ABORT = 'image-stale'
/** 存圖失敗的句子（給玩家看的中文；畫好的圖留在記憶體，重試只再存一次）。 */
export function saveFailureText(e: unknown): string {
  const full = isRecord(e) || e instanceof Error ? (e as { name?: unknown; message?: unknown }) : {}
  const why = /quota/i.test(`${String(full.name ?? '')} ${String(full.message ?? '')}`) ? '瀏覽器的儲存空間滿了' : '瀏覽器的圖庫寫不進去'
  return `存圖失敗：${why}。原本的圖沒有動；畫好的這一張先留在這個頁面上，清出空間（刪掉一些圖或舊版本）之後按「重試」只會再存一次，不會重畫、不會再收費（重新整理頁面就沒了）。`
}
export const UNSWITCHED_NOTE = '新圖存好了，但沒有換成目前的那一版：到版本裡選它。'
export const QUEUE_SNAPSHOT_VERSION = 1

/**
 * 失敗的分類：AI 的錯誤分類（預處理、分鏡被拒、讀不出來、連線……；生成時的服務錯誤也用它）、service（生圖服務沒有設定、人物不能畫、存圖失敗）、
 * ai_off（AI 全關時不畫紀錄插圖，R1）、no_source（預處理或分鏡的模型來源還沒設定好）。
 */
export type ImageErrorKind = AiErrorKind | 'service' | 'ai_off' | 'no_source'

/** 排隊的一句（照 ElondiaRPG imageQueue.ts 的 queueText）：前面還有幾張。 */
export const queueAheadText = (ahead: number): string => (ahead > 0 ? `排隊中（前面還有 ${ahead} 張）…` : '排隊中…')
/** 一則紀錄的插圖畫到第幾張（照 ElondiaRPG 的 SceneStatus）：done 是畫完的張數。 */
export const sceneProgressText = (done: number, total: number): string => `生成插圖中（${Math.min(done + 1, total)}／${total}）…`

/** 重試的等待（毫秒）。 */
export const RATE_LIMIT_WAITS = [5_000, 10_000, 20_000] as const
export const CONNECTION_WAITS = [2_000, 8_000] as const
const MB = 1024 * 1024

/** 一張工作（可以 JSON 化：快照照原樣存）。 */
export interface ImageJob {
  id: string
  kind: ImageJobKind
  status: ImageJobStatus
  /** 這一局的鍵（runOf） */
  run: string
  created: number
  /** 目標的鍵（立繪、插圖、微調的那一張；scenes 展開之前沒有） */
  key?: string
  /** 立繪的人物 */
  subject?: ImageSubjectRef
  /** 插圖：報告的 id 與戳記 */
  report?: string
  stamp?: string
  /** scenes：要幾張；manual 是手動（最多 6） */
  count?: number
  manual?: boolean
  pov?: 'first' | 'third'
  /** scene：分鏡的那一張 */
  plan?: StoryboardImage
  /**
   * scenes（0ek-E，照 ElondiaRPG 的手動分段，A8）：玩家勾的位置（段落編號，從 1 起）、已經有而且留著的位置、續寫從第幾段起、每個位置的方向。
   * 沒有 spots 是自動分段：分鏡成功之後換掉這則全部的插圖（A9）
   */
  spots?: number[]
  kept?: number[]
  since?: number
  directions?: Record<string, string>
  /** scene：插在那一段的錨點（0ek-E，H2） */
  anchor?: string
  /** 立繪：指定的描述（工作台改過、或記住的；0ek-E，D4）。沒有就照模板重組 */
  description?: string
  /** 立繪：預處理之前的描述（完成時記進版本，F5） */
  semantic?: string
  /** 預處理用的寫法 id（none 是不預處理） */
  writing?: string
  /** 立繪：畫的時候的性別（R2） */
  gender?: string
  /** 微調、圖生圖：從哪一版改（版本的鍵） */
  base?: string
  preset?: string
  text?: string
  strength?: number
  /** 走哪條路（立繪的成人要玩家明確選；插圖照評級） */
  route: ImageRoute
  /** 這一張指定要等確認 */
  review?: boolean
  /** 完成後設成目前 */
  current?: boolean
  from: ImageFrom
  note?: string
  /** 預處理的結果：組好、夾過的請求（studio 是玩家給的） */
  request?: ImageRequest
  source?: string
  model?: string
  rating?: ImageRating
  /** 立繪：人物資料的指紋 */
  sheet?: string
  confirmed?: boolean
  edited?: boolean
  /** 夾值的提醒（給玩家看的句子） */
  notes: string[]
  error?: string
  errorKind?: ImageErrorKind
  /** 自動重試了幾次 */
  tries: number
  progress: number | null
  /** scenes 展開出來的那幾張；scene 的 parent 是它的 scenes */
  children?: string[]
  parent?: string
  /** scene：這一則的第幾張、共幾張（展開時填） */
  part?: { n: number; of: number }
  /**
   * 預處理是怎麼做的：ai 是 AI 預處理過；rules 是照規則組組的（只有 AI 全關時的立繪，R1）；none 是這個服務選了「不預處理」（0ek-E，描述原樣送出）。
   * 微調、進階送出的沒有（不預處理）。介面「等你確認」照它寫「預處理好了」或「用規則組組好了」
   */
  prep?: ImagePrep
  /** 完成的那一版 */
  version?: string
  finished?: number
  /** 插圖（重新分段換掉舊圖）：新圖第一次存好之後才刪的舊圖的鍵；失敗、取消時舊圖留著（0ip-I） */
  retire?: string[]
}

/** 給介面的一列。 */
export interface ImageJobView {
  id: string
  kind: ImageJobKind
  status: ImageJobStatus
  /** 狀態的中文 */
  text: string
  /** 進度 0～1；不知道是 null */
  progress: number | null
  /** 錯誤句 */
  error?: string
  /** 目標的鍵 */
  key?: string
  created: number
  report?: string
  subject?: ImageSubjectRef
  notes: string[]
  version?: string
  parent?: string
  adult: boolean
  tries: number
  /** 失敗的分類（errorKind） */
  errorKind?: ImageErrorKind
  /** 預處理是 AI、規則組還是不預處理（ImageJob.prep） */
  prep?: ImagePrep
  /** scene：第幾張、共幾張 */
  part?: { n: number; of: number }
  /**
   * 前面還有幾張（照 ElondiaRPG：介面寫「排隊中（前面還有 N 張）…」，queueAheadText）。排隊的：佔著名額的與排在它前面的排隊工作；
   * 等空位而且知道服務的：同一個服務正在生成的與排在它前面、等同一個服務的。其他狀態沒有
   */
  ahead?: number
  /** scenes 展開之後：這一則的插圖畫完幾張、失敗（含取消）幾張、共幾張（介面寫「生成插圖中（k／N）…」，sceneProgressText） */
  batch?: { done: number; failed: number; total: number }
}

/** 新工作的內容（id、狀態、建立時間由佇列填）。 */
export type ImageJobSpec = Omit<ImageJob, 'id' | 'status' | 'run' | 'created' | 'notes' | 'tries' | 'progress'> & { notes?: string[] }

export interface ImagePrepared {
  request: ImageRequest
  source: string
  model?: string
  notes: string[]
  rating: ImageRating
  sheet?: string
  /** AI 預處理過（ai）、照規則組組的（rules）或服務選了不預處理（none）；微調、進階沒有 */
  prep?: ImagePrep
  /** 立繪：預處理之前的描述；寫法 id（0ek-E） */
  semantic?: string
  writing?: string
  /** 插圖：那一段的錨點 */
  anchor?: string
  /** 立繪：性別（R2） */
  gender?: string
}

export type ImagePrepareResult =
  | { ok: true; prepared: ImagePrepared }
  | { ok: true; expand: ImageJobSpec[]; notes: string[] }
  | { ok: false; reason: string; kind?: ImageErrorKind }

export interface ImageQueueHost {
  now(): number
  sleep(ms: number, signal?: AbortSignal): Promise<void>
  probe: Probe
  settings(): ImageSettings
  hub: ImageHub
  store: ImageStore
  /** 現在這一局的鍵 */
  run(): string
  /** 現在的狀態（重試、送出之前看工作指的那段紀錄還在不在） */
  state(): GameState
  /** 預處理（立繪、插圖的人物）或分鏡（scenes 回 expand）；組好、夾過的請求 */
  prepare(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult>
}

export interface ImageQueueSnapshot {
  v: number
  seq: number
  jobs: ImageJob[]
}

const cancelError = (): AiError => new AiError('cancel', '取消')

/** 現在的名額規則（送出那一刻的）；null 是這張工作已經不走這個服務了。 */
type Slot = { caps: ImageCaps; perSource: number } | null

/** 一個服務的名額與間隔：照先來後到排成一列，只有最前面的那一個拿名額。 */
class SourceGate {
  active = 0
  last = -Infinity
  private line: Array<{ wake: () => void }> = []

  constructor(private host: Pick<ImageQueueHost, 'now' | 'sleep'>) {}

  /** 拿到名額回 true；路由換了、來源沒了回 false（呼叫的人重新看一次要送到哪裡）；中斷丟出。 */
  async acquire(read: () => Slot, signal: AbortSignal): Promise<boolean> {
    const me = { wake: (): void => undefined }
    this.line.push(me)
    try {
      for (;;) {
        if (signal.aborted) throw cancelError()
        const now = read()
        if (!now) return false
        if (this.line[0] === me && this.active < Math.max(1, Math.min(now.caps.maxConcurrent, now.perSource))) {
          const wait = this.last + now.caps.minIntervalMs - this.host.now()
          if (wait <= 0) {
            this.active++
            this.last = this.host.now()
            return true
          }
          await this.host.sleep(wait, signal)
          continue
        }
        await new Promise<void>((resolve, reject) => {
          const onAbort = (): void => reject(cancelError())
          me.wake = (): void => { signal.removeEventListener('abort', onAbort); resolve() }
          signal.addEventListener('abort', onAbort, { once: true })
        })
      }
    } finally {
      // 不管是拿到、換路由還是取消，離開隊伍時叫後面的再看一次
      this.line.splice(this.line.indexOf(me), 1)
      this.wake()
    }
  }

  release(): void {
    this.active = Math.max(0, this.active - 1)
    this.wake()
  }

  /** 叫等著的再看一次（名額空出來、設定或來源改了）。 */
  wake(): void {
    for (const w of [...this.line]) w.wake()
  }
}

/** 送到收費的服務之後才斷掉（使用者 2026-12-23）：圖可能已經畫好、收了費，佇列不自動重送；種類照舊，畫面的說法不變。 */
export class MaybePaidError extends AiError {}

/** 這個錯誤要不要自動重試、等多久；不重試是 null。tries 是已經重試了幾次。 */
export function retryDelay(err: AiError, tries: number): number | null {
  if (err instanceof MaybePaidError) return null
  if (err.kind === 'rate_limit') return tries < RATE_LIMIT_WAITS.length ? err.retryAfterMs ?? RATE_LIMIT_WAITS[tries]! : null
  if (err.kind === 'network' || err.kind === 'overloaded') return tries < CONNECTION_WAITS.length ? CONNECTION_WAITS[tries]! : null
  return null
}

/** 一張工作的用途（R3，0ek-E）：插圖（scenes、scene、插圖的鍵）走 scene，其餘（立繪）走 portrait。 */
export function purposeOf(job: Pick<ImageJob, 'kind' | 'key'>): ImagePurpose {
  if (job.kind === 'scenes' || job.kind === 'scene') return 'scene'
  return job.key && parseImageKey(job.key)?.type === 'r' ? 'scene' : 'portrait'
}

/** 版本 meta 的 subject：立繪 `<kind>:<id>`，插圖 `r:<reportId>`。 */
function subjectOfKey(job: ImageJob): string {
  if (job.subject) return subjectId(job.subject)
  const p = job.key ? parseImageKey(job.key) : null
  if (p?.type === 'p') return `${p.kind}:${p.id}`
  if (p?.type === 'r') return `r:${p.report}`
  return job.key ?? ''
}

export class ImageQueue {
  private jobs: ImageJob[] = []
  private seq = 0
  private aborts = new Map<string, AbortController>()
  /** 每一次開始跑一張工作的記號：被暫停、取消、還原之後，舊的那一輪不再動它 */
  private tokens = new Map<string, number>()
  private tokenSeq = 0
  private gates = new Map<string, SourceGate>()
  private listeners: Array<(jobs: ImageJobView[]) => void> = []
  private idlers: Array<() => void> = []
  private pumping = false
  private repump = false
  /** 一次動很多張（全部暫停、對帳）的時候先不叫下一張 */
  private holding = false
  /** 新圖已經定案、還在收尾的工作：取消不了（圖已經換上了） */
  private saving = new Set<string>()
  /** 畫好了但存不進去的圖（工作 id → 結果）：重試只再存一次，不重畫。只在記憶體 */
  private unsaved = new Map<string, ImageResult>()
  /** 上一次存完圖之後，總量刪完還超過上限（介面提醒玩家） */
  storageOver = false

  constructor(private host: ImageQueueHost) {}

  // ---- 讀 ----

  views(): ImageJobView[] {
    const active = this.jobs.filter((j) => ACTIVE.has(j.status)).length
    let queuedBefore = 0
    return this.jobs.map((j, i) => {
      let ahead: number | undefined
      if (j.status === 'queued') ahead = active + queuedBefore++
      else if (j.status === 'waiting' && j.source) {
        ahead = this.jobs.filter((x, xi) => x.source === j.source && (x.status === 'render' || (x.status === 'waiting' && xi < i))).length
      }
      const kids = j.children?.map((id) => this.find(id)).filter((c): c is ImageJob => !!c)
      return {
        id: j.id, kind: j.kind, status: j.status, text: IMAGE_JOB_STATUS_TEXT[j.status], progress: j.progress,
        ...(j.error ? { error: j.error } : {}), ...(j.errorKind ? { errorKind: j.errorKind } : {}), ...(j.key ? { key: j.key } : {}), created: j.created,
        ...(j.report ? { report: j.report } : {}), ...(j.subject ? { subject: { ...j.subject } } : {}),
        notes: [...j.notes], ...(j.version ? { version: j.version } : {}), ...(j.parent ? { parent: j.parent } : {}),
        adult: j.route === 'adult', tries: j.tries,
        ...(j.prep ? { prep: j.prep } : {}), ...(j.part ? { part: { ...j.part } } : {}), ...(ahead !== undefined ? { ahead } : {}),
        ...(j.children?.length ? {
          batch: {
            done: kids!.filter((c) => c.status === 'done').length,
            failed: kids!.filter((c) => c.status === 'failed' || c.status === 'canceled').length,
            total: j.children.length,
          },
        } : {}),
      }
    })
  }

  /** 一張工作的完整內容（複製的；進階模式讀預處理的結果） */
  get(id: string): ImageJob | null {
    const j = this.find(id)
    return j ? (JSON.parse(JSON.stringify(j)) as ImageJob) : null
  }

  /** 每次狀態改變送一份 JSONView[]；回傳取消訂閱。 */
  on(fn: (jobs: ImageJobView[]) => void): () => void {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter((x) => x !== fn) }
  }

  /** 佇列裡沒有在跑、也沒有等著跑的工作時結束（等你確認、暫停的不算）。測試與冒煙用 */
  idle(): Promise<void> {
    if (!this.busy()) return Promise.resolve()
    return new Promise((resolve) => this.idlers.push(resolve))
  }

  // ---- 操作 ----

  enqueue(spec: ImageJobSpec): string {
    const job = this.make(spec)
    this.jobs.push(job)
    this.emit(job, null, 'queued')
    this.changed()
    this.pump()
    return job.id
  }

  /** 失敗：加進佇列就直接失敗的（沒有設定生圖服務、人物不能畫、AI 全關時的紀錄插圖）。kind 是失敗的分類（預設 service）。回 id。 */
  enqueueFailed(spec: ImageJobSpec, reason: string, kind: ImageErrorKind = 'service'): string {
    const job = this.make(spec)
    this.jobs.push(job)
    this.emit(job, null, 'queued')
    this.fail(job, reason, kind)
    return job.id
  }

  /** 取消：排隊、暫停、等確認的直接取消；生成中的用 AbortSignal 中斷。reason 是給玩家看的原因（可以沒有）。 */
  cancel(id: string, reason?: string): boolean {
    const job = this.find(id)
    if (!job || FINISHED_STATUSES.has(job.status) || this.saving.has(id)) return false
    this.stop(job, reason === REWOUND_REASON)
    if (reason) job.error = reason
    this.set(job, 'canceled', reason)
    this.pump()
    return true
  }

  /** 暫停一張（還沒開始生成的才行）。 */
  pause(id: string): boolean {
    const job = this.find(id)
    if (!job || !PAUSABLE.has(job.status)) return false
    this.stop(job)
    this.set(job, 'paused')
    this.pump()
    return true
  }

  resume(id: string): boolean {
    const job = this.find(id)
    if (!job || job.status !== 'paused') return false
    this.set(job, 'queued')
    this.pump()
    return true
  }

  pauseAll(): number {
    let n = 0
    this.holding = true
    try {
      for (const j of [...this.jobs]) if (PAUSABLE.has(j.status) && this.pause(j.id)) n++
    } finally {
      this.holding = false
    }
    this.pump()
    return n
  }

  resumeAll(): number {
    let n = 0
    for (const j of [...this.jobs]) if (j.status === 'paused') {
      this.set(j, 'queued')
      n++
    }
    this.pump()
    return n
  }

  /** 重試失敗或取消的：回到排隊。預處理的結果留著，除非 fresh（重新預處理；studio 的請求是玩家給的，照樣留著）。 */
  retry(id: string, o: { fresh?: boolean } = {}): boolean {
    const job = this.find(id)
    if (!job || (job.status !== 'failed' && job.status !== 'canceled')) return false
    // 那段紀錄已經回退掉了：再說一次原因，不送出
    if (this.rewound(job, this.host.state())) {
      this.unsaved.delete(job.id)
      job.error = REWOUND_REASON
      delete job.errorKind
      this.set(job, 'canceled', REWOUND_REASON)
      this.changed()
      return false
    }
    if (o.fresh) this.unsaved.delete(job.id)
    if (o.fresh && job.kind !== 'studio') {
      delete job.request
      delete job.source
      delete job.model
      delete job.confirmed
      delete job.edited
      delete job.prep
      delete job.semantic
      delete job.writing
      job.notes = []
    }
    delete job.error
    delete job.errorKind
    delete job.version
    delete job.finished
    job.tries = 0
    job.progress = null
    this.set(job, 'queued')
    this.pump()
    return true
  }

  /** 調順序：只能動還沒開始的（排隊、暫停）。index 是整個佇列裡的位置。 */
  move(id: string, index: number): boolean {
    const job = this.find(id)
    if (!job || (job.status !== 'queued' && job.status !== 'paused') || !Number.isInteger(index)) return false
    this.jobs.splice(this.jobs.indexOf(job), 1)
    this.jobs.splice(Math.max(0, Math.min(this.jobs.length, index)), 0, job)
    this.changed()
    this.pump()
    return true
  }

  /**
   * 確認等你確認的那一張：帶著玩家改過的正向、負向、參數送出（照服務的能力再夾一次）。有改就是 studio（版本的 from）。
   */
  confirm(id: string, edits: { positive?: string; negative?: string; params?: Partial<ImageRequest['params']> } = {}): boolean {
    const job = this.find(id)
    if (!job || job.status !== 'review' || !job.request) return false
    const req: ImageRequest = { ...job.request, params: { ...job.request.params } }
    let edited = false
    if (typeof edits.positive === 'string' && edits.positive !== req.positive) {
      req.positive = edits.positive
      edited = true
    }
    if (typeof edits.negative === 'string' && edits.negative !== (req.negative ?? '')) {
      if (edits.negative === '') delete req.negative
      else req.negative = edits.negative
      edited = true
    }
    if (edits.params) for (const [k, v] of Object.entries(edits.params)) {
      if ((req.params as unknown as Record<string, unknown>)[k] === v) continue
      if (v === undefined) delete (req.params as unknown as Record<string, unknown>)[k]
      else (req.params as unknown as Record<string, unknown>)[k] = v
      edited = true
    }
    const r = this.host.hub.resolve(this.host.settings(), job.route, purposeOf(job))
    if (r.ok) {
      const c = clampRequest(req, capsFor(r.caps, kindOfKey(job.key)))
      job.request = c.request
      job.notes = [...new Set([...job.notes, ...c.notes])]
    } else job.request = req
    job.confirmed = true
    if (edited) job.edited = true
    this.set(job, 'queued')
    this.pump()
    return true
  }

  /** 照新的設定（並行上限、路由）或來源再看一次：等空位的重新看要送到哪裡、有沒有空位。 */
  kick(): void {
    for (const g of this.gates.values()) g.wake()
    this.pump()
  }

  /** 清掉完成、失敗、取消的。 */
  clearFinished(): number {
    const before = this.jobs.length
    this.jobs = this.jobs.filter((j) => !FINISHED_STATUSES.has(j.status))
    for (const id of [...this.unsaved.keys()]) if (!this.find(id)) this.unsaved.delete(id)
    if (this.jobs.length !== before) this.changed()
    return before - this.jobs.length
  }

  /** 清掉一張已結束的（「知道了」把那則提示收掉）；還沒結束或沒有這張回 false。 */
  clearJob(id: string): boolean {
    const job = this.jobs.find((j) => j.id === id)
    if (!job || !FINISHED_STATUSES.has(job.status)) return false
    this.jobs = this.jobs.filter((j) => j !== job)
    this.unsaved.delete(id)
    this.changed()
    return true
  }

  // ---- 快照、還原、對帳 ----

  /** 可以 JSON 化的佇列：不含圖的位元組（請求裡只有存放的鍵）、不含金鑰（只有來源的名字）。 */
  snapshot(): ImageQueueSnapshot {
    return { v: QUEUE_SNAPSHOT_VERSION, seq: this.seq, jobs: JSON.parse(JSON.stringify(this.jobs)) as ImageJob[] }
  }

  /**
   * 還原快照（介面開頁面時）。別的局（run 不同）的丟掉；這一局沒做完的全部變成暫停（生成中的退回排隊再暫停），不自動續跑；
   * 做完的只留最近 50 筆。現在佇列裡的工作全部換掉。回丟掉幾張、暫停了幾張。
   */
  restore(raw: unknown, o: { run: string }): { dropped: number; paused: number } {
    for (const j of this.jobs) this.stop(j)
    this.unsaved.clear()
    const snap = isRecord(raw) && Array.isArray(raw.jobs) ? raw : { jobs: [] as unknown[] }
    let dropped = 0, paused = 0
    const kept: ImageJob[] = []
    for (const x of snap.jobs as unknown[]) {
      const job = sanitizeJob(x)
      if (!job) continue
      if (job.run !== o.run) {
        dropped++
        continue
      }
      if (!FINISHED_STATUSES.has(job.status)) {
        if (job.status !== 'paused') paused++
        job.status = 'paused'
        job.progress = null
      }
      kept.push(job)
    }
    const finished = kept.filter((j) => FINISHED_STATUSES.has(j.status)).sort((a, b) => (b.finished ?? 0) - (a.finished ?? 0)).slice(0, KEEP_FINISHED)
    const keep = new Set(finished.map((j) => j.id))
    this.jobs = kept.filter((j) => !FINISHED_STATUSES.has(j.status) || keep.has(j.id))
    const nums = this.jobs.map((j) => Number(j.id.slice(1))).filter((n) => Number.isSafeInteger(n))
    const snapSeq = isRecord(raw) && typeof raw.seq === 'number' && Number.isSafeInteger(raw.seq) ? raw.seq : 0
    this.seq = Math.max(this.seq, snapSeq, ...nums)
    this.changed()
    return { dropped, paused }
  }

  /**
   * 讀檔、回退、開新局之後對帳：別的局的工作丟掉（回丟掉幾張）；指著某段紀錄的工作（插圖，和插圖的微調、進階送出），
   * 那份報告不在了、被收回、或戳記對不上，取消（「這段紀錄被回退了。」）。
   */
  reconcile(state: GameState): { dropped: number; canceled: number } {
    const run = runOf(state)
    let dropped = 0, canceled = 0
    this.holding = true
    try {
      const other = this.jobs.filter((j) => j.run !== run)
      if (other.length) {
        for (const j of other) {
          this.stop(j, true)
          this.unsaved.delete(j.id)
        }
        dropped = other.filter((j) => !FINISHED_STATUSES.has(j.status)).length
        this.jobs = this.jobs.filter((j) => j.run === run)
        this.changed()
      }
      for (const j of [...this.jobs]) {
        if (FINISHED_STATUSES.has(j.status) || !this.rewound(j, state)) continue
        if (this.cancel(j.id, REWOUND_REASON)) canceled++
      }
    } finally {
      this.holding = false
    }
    this.pump()
    return { dropped, canceled }
  }

  // ---- 內部 ----

  private find(id: string): ImageJob | undefined {
    return this.jobs.find((j) => j.id === id)
  }

  /** 這張工作指的那段紀錄不在了嗎（沒指任何紀錄的是 false）。插圖工作記在工作上；微調、進階從目標的鍵拆。封存了的那一則還在。 */
  private rewound(job: ImageJob, state: GameState): boolean {
    let report = job.report, stamp = job.stamp
    if (!report && (job.kind === 'tweak' || job.kind === 'studio') && job.key) {
      const p = parseImageKey(job.key)
      if (p?.type === 'r') {
        report = p.report
        stamp = p.stamp
      }
    }
    if (!report || !stamp) return false
    const r = findReport(state, report)
    if (r) return r.retracted === true || reportStamp(r) !== stamp
    const kept = logArchiveOf(state).entries.find((e) => e.id === report)
    return !kept || reportStamp(kept) !== stamp
  }

  private make(spec: ImageJobSpec): ImageJob {
    this.seq++
    return {
      ...(JSON.parse(JSON.stringify(spec)) as ImageJobSpec),
      id: `j${this.seq}`, status: 'queued', run: this.host.run(), created: this.host.now(),
      notes: [...(spec.notes ?? [])], tries: 0, progress: null,
    }
  }

  private busy(): boolean {
    return this.jobs.some((j) => ACTIVE.has(j.status) || j.status === 'queued')
  }

  private emit(job: ImageJob, from: ImageJobStatus | null, to: ImageJobStatus, reason?: string): void {
    this.host.probe.emit('shell/image/queue', 'job.status', () => ({ id: job.id, kind: job.kind, from, to, ...(reason ? { reason } : {}) }))
  }

  private set(job: ImageJob, to: ImageJobStatus, reason?: string): void {
    const from = job.status
    if (from === to) return
    job.status = to
    if (FINISHED_STATUSES.has(to)) job.finished = this.host.now()
    this.emit(job, from, to, reason)
    this.changed()
  }

  private changed(): void {
    if (this.listeners.length) {
      const views = this.views()
      for (const fn of [...this.listeners]) fn(views)
    }
    if (this.idlers.length && !this.busy()) {
      const list = this.idlers
      this.idlers = []
      for (const r of list) r()
    }
  }

  private fail(job: ImageJob, reason: string, kind: ImageJob['errorKind']): void {
    job.error = reason
    if (kind) job.errorKind = kind
    this.set(job, 'failed', reason)
  }

  /** 讓正在跑的那一輪停下來（中斷預處理、等空位、生成）。stale 是那段紀錄已經不在（回退、換局）。 */
  private stop(job: ImageJob, stale = false): void {
    this.tokens.delete(job.id)
    const ac = this.aborts.get(job.id)
    this.aborts.delete(job.id)
    if (stale) ac?.abort(STALE_ABORT)
    else ac?.abort()
  }

  /** 這一輪還算數嗎：沒被暫停、取消、還原換掉。 */
  private live(job: ImageJob, token: number): boolean {
    return this.tokens.get(job.id) === token && this.jobs.includes(job) && ACTIVE.has(job.status)
  }

  private pump(): void {
    if (this.holding) return
    if (this.pumping) {
      this.repump = true
      return
    }
    this.pumping = true
    try {
      do {
        this.repump = false
        const limit = this.host.settings().concurrency
        let active = this.jobs.filter((j) => ACTIVE.has(j.status)).length
        for (const job of [...this.jobs]) {
          if (active >= limit) break
          if (job.status !== 'queued') continue
          active++
          void this.drive(job)
        }
      } while (this.repump)
    } finally {
      this.pumping = false
    }
  }

  private needsReview(job: ImageJob): boolean {
    if (job.kind === 'studio' || job.kind === 'scenes') return false
    return job.review ?? this.host.settings().review
  }

  private async drive(job: ImageJob): Promise<void> {
    // 預處理過、要等確認、還沒確認的（暫停之後繼續）：直接回到等你確認
    if (job.request && this.needsReview(job) && !job.confirmed) {
      this.set(job, 'review')
      // 這一張不佔名額：叫下一張
      this.pump()
      return
    }
    const token = ++this.tokenSeq
    const ac = new AbortController()
    this.tokens.set(job.id, token)
    this.aborts.set(job.id, ac)
    // 先換狀態（還在 pump 的迴圈裡：佔著名額的要看得到）
    this.set(job, job.request ? 'waiting' : 'preprocess')
    try {
      if (!job.request) {
        let res: ImagePrepareResult
        try {
          res = await this.host.prepare(job, ac.signal)
        } catch (e) {
          res = { ok: false, reason: e instanceof Error ? e.message : String(e) }
        }
        if (!this.live(job, token)) return
        if (!res.ok) return this.fail(job, res.reason, res.kind ?? 'service')
        if ('expand' in res) return this.expand(job, res.expand, res.notes)
        const p = res.prepared
        job.request = p.request
        job.source = p.source
        job.rating = p.rating
        job.notes = [...new Set([...job.notes, ...p.notes])]
        if (p.model) job.model = p.model
        if (p.sheet) job.sheet = p.sheet
        if (p.prep) job.prep = p.prep
        if (p.semantic !== undefined) job.semantic = p.semantic
        if (p.writing) job.writing = p.writing
        if (p.anchor !== undefined) job.anchor = p.anchor
        if (p.gender !== undefined) job.gender = p.gender
      }
      if (this.needsReview(job) && !job.confirmed) {
        this.tokens.delete(job.id)
        this.aborts.delete(job.id)
        this.set(job, 'review')
        return
      }
      await this.render(job, ac, token)
    } catch (e) {
      // 沒料到的錯：停在失敗、還名額，不留「等空位」的工作
      if (this.live(job, token)) this.fail(job, `生圖出錯：${e instanceof Error ? e.message : String(e)}`, 'service')
    } finally {
      if (this.tokens.get(job.id) === token) {
        this.tokens.delete(job.id)
        this.aborts.delete(job.id)
      }
      this.pump()
    }
  }

  private gate(name: string): SourceGate {
    let g = this.gates.get(name)
    if (!g) this.gates.set(name, (g = new SourceGate(this.host)))
    return g
  }

  /** 這張工作現在還是走這個服務嗎（等空位的時候設定或來源可能換了）。 */
  private slot(job: ImageJob, was: { name: string; provider: unknown }): Slot {
    const settings = this.host.settings()
    const now = this.host.hub.resolve(settings, job.route, purposeOf(job))
    return now.ok && now.name === was.name && now.provider === was.provider ? { caps: now.caps, perSource: settings.perSource } : null
  }

  private async render(job: ImageJob, ac: AbortController, token: number): Promise<void> {
    // 上次畫好了只是沒存進去：再存一次就好，不送出
    const kept = this.unsaved.get(job.id)
    if (kept) {
      this.set(job, 'render')
      return this.save(job, kept, token)
    }
    for (;;) {
      if (!this.live(job, token)) return
      if (this.rewound(job, this.host.state())) {
        this.cancel(job.id, REWOUND_REASON)
        return
      }
      this.set(job, 'waiting')
      // 服務照路由再拿一次（來源可能在等的時候換了）
      const r = this.host.hub.resolve(this.host.settings(), job.route, purposeOf(job))
      if (!r.ok) return this.fail(job, r.reason || (job.route === 'adult' ? NO_ADULT_SERVICE : NO_IMAGE_SERVICE), 'service')
      job.source = r.name
      const gate = this.gate(r.name)
      let got: boolean
      try {
        got = await gate.acquire(() => this.slot(job, r), ac.signal)
      } catch {
        return
      }
      if (!got) continue
      if (!this.live(job, token)) {
        gate.release()
        return
      }
      let result: ImageResult
      try {
        // 送出那一刻才照這個服務的能力夾值：等的時候換過服務，不會被前一個服務的能力先削掉
        const clamped = clampRequest(job.request!, capsFor(r.caps, kindOfKey(job.key)))
        job.request = clamped.request
        job.notes = [...new Set([...job.notes, ...clamped.notes])]
        if (r.provider.source.model) job.model = r.provider.source.model
        else delete job.model
        this.set(job, 'render')
        job.progress = 0
        result = await r.provider.render(job.request, {
          signal: ac.signal,
          progress: (p) => {
            if (!this.live(job, token) || !Number.isFinite(p)) return
            job.progress = Math.max(0, Math.min(1, p))
            this.changed()
          },
          load: async (ref) => {
            const got = await this.host.store.get(ref.key)
            return got ? { data: got.data, ...(got.meta.mime ? { mime: got.meta.mime } : {}) } : null
          },
        })
      } catch (e) {
        gate.release()
        if (!this.live(job, token)) return
        const err = e instanceof AiError ? e : new AiError('network', e instanceof Error ? e.message : String(e))
        const wait = retryDelay(err, job.tries)
        if (wait === null) return this.fail(job, err.message || aiErrorText(err.kind), err.kind)
        job.tries++
        job.progress = null
        this.set(job, 'waiting')
        try {
          await this.host.sleep(wait, ac.signal)
        } catch {
          return
        }
        continue
      }
      gate.release()
      if (!this.live(job, token)) return
      return this.save(job, result, token)
    }
  }

  /** 畫好的圖存起來、換掉要換的舊圖。存不進去：舊圖不動，結果留著讓重試只再存一次。 */
  private async save(job: ImageJob, result: ImageResult, token: number): Promise<void> {
    try {
      if (!(await this.finish(job, result, token))) return
      this.unsaved.delete(job.id)
      await this.retireOld(job)
    } catch (e) {
      if (this.live(job, token)) {
        this.unsaved.set(job.id, result)
        this.fail(job, saveFailureText(e), 'service')
      }
      return
    } finally {
      this.saving.delete(job.id)
    }
    if (this.live(job, token)) {
      job.progress = 1
      this.set(job, 'done')
    }
  }

  /** 新圖存好了：這一批要換掉的舊圖現在才刪（只刪一次；刪失敗不影響這張新圖）。 */
  private async retireOld(job: ImageJob): Promise<void> {
    const keys = job.retire
    if (!keys?.length) return
    // 同一批的其他張共用這份名單：先清掉，免得重複刪
    const mine = new Set(keys)
    for (const j of this.jobs) if (job.parent && j.parent === job.parent && j.retire) j.retire = j.retire.filter((k) => !mine.has(k))
    job.retire = []
    for (const k of keys) {
      if (k === job.key) continue
      try { await removeImage(this.host.store, k) } catch { /* 舊圖刪不掉就留著 */ }
    }
  }

  /** 存一版：這一張原本沒有目前的版本、或工作指定設成目前，就設成目前；修剪版本與總量。 */
  private async finish(job: ImageJob, result: ImageResult, token: number): Promise<boolean> {
    const settings = this.host.settings(), req = job.request!
    const saved = await addVersion(this.host.store, {
      key: job.key!, data: result.data, time: this.host.now(), current: job.current === true, maxVersions: settings.maxVersions, capBytes: settings.storageMB * MB,
      // 存的途中被取消就不要了（舊圖照舊）；定案之後到收尾完，取消不了
      wanted: () => this.live(job, token), committed: () => { this.saving.add(job.id) },
      meta: {
        subject: subjectOfKey(job), from: job.edited ? 'studio' : job.from,
        source: job.source ?? '', ...(job.model ? { model: job.model } : {}), positive: req.positive, ...(req.negative !== undefined ? { negative: req.negative } : {}),
        params: { ...req.params }, ...(result.seed !== undefined ? { seed: result.seed } : {}), adult: req.adult, rating: job.rating ?? (req.adult ? 'explicit' : 'general'),
        ...(job.base ? { parent: job.base } : {}), ...(job.note ? { note: job.note } : {}),
        bytes: result.bytes, w: result.w, h: result.h, mime: result.mime, ...(job.sheet ? { sheet: job.sheet } : {}),
        // 0ek-E（F5）：描述、預處理的方式與寫法、插圖的分鏡與位置
        ...(job.semantic !== undefined && !job.edited ? { semantic: job.semantic } : {}), ...(job.prep ? { prep: job.prep } : {}), ...(job.writing ? { writing: job.writing } : {}),
        ...(job.kind !== 'scenes' && job.plan ? { plan: JSON.parse(JSON.stringify(job.plan)) as StoryboardImage, after: job.plan.after } : {}),
        ...(job.anchor !== undefined ? { anchor: job.anchor } : {}), ...(job.gender !== undefined ? { gender: job.gender } : {}),
      },
    })
    if (saved.dropped) return false
    job.version = saved.meta.version
    if (saved.unswitched) job.notes = [...new Set([...job.notes, UNSWITCHED_NOTE])]
    this.storageOver = saved.over
    return true
  }

  /** scenes 跑完分鏡：展開成幾張 scene（帶第幾張、共幾張），接在它後面；它自己完成。 */
  private expand(job: ImageJob, specs: ImageJobSpec[], notes: string[]): void {
    const children = specs.map((s, i) => this.make({ ...s, parent: job.id, part: { n: i + 1, of: specs.length } }))
    this.jobs.splice(this.jobs.indexOf(job) + 1, 0, ...children)
    for (const c of children) this.emit(c, null, 'queued')
    job.children = children.map((c) => c.id)
    job.notes = [...new Set([...job.notes, ...notes])]
    job.progress = 1
    this.set(job, 'done')
  }
}

/** 快照裡的一張工作：形狀不對的丟掉（介面存的東西可能被改過）。 */
function sanitizeJob(x: unknown): ImageJob | null {
  if (!isRecord(x)) return null
  if (typeof x.id !== 'string' || !/^j\d+$/.test(x.id) || typeof x.run !== 'string') return null
  if (!(IMAGE_JOB_KINDS as readonly unknown[]).includes(x.kind) || !(IMAGE_JOB_STATUSES as readonly unknown[]).includes(x.status)) return null
  if (x.route !== 'general' && x.route !== 'adult') return null
  const job = JSON.parse(JSON.stringify(x)) as ImageJob
  // 請求不是一個請求（存的東西被改壞）：整筆丟掉
  if (job.request !== undefined && !(isRecord(job.request) && typeof job.request.positive === 'string' && isRecord(job.request.params))) return null
  job.notes = Array.isArray(job.notes) ? job.notes.filter((n) => typeof n === 'string') : []
  job.tries = typeof job.tries === 'number' && Number.isSafeInteger(job.tries) ? job.tries : 0
  job.progress = null
  job.created = typeof job.created === 'number' ? job.created : 0
  if (job.prep !== undefined && job.prep !== 'ai' && job.prep !== 'rules' && job.prep !== 'none') delete job.prep
  if (job.part !== undefined && !(isRecord(job.part) && Number.isSafeInteger(job.part.n) && Number.isSafeInteger(job.part.of))) delete job.part
  return job
}
