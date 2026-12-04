// L7 外殼：生圖佇列（PROMPTS 10.5 節；dev/work/M7-image-core.md 第 6 項；dev/adr/0024 D11）。
// 排隊 → 預處理（或分鏡）→（進階：等你確認）→ 等空位 → 生成中 → 完成／失敗／取消；暫停可以從任何還沒開始生成的狀態進來。
// - 依序：照佇列的順序取下一張；同時最多 ImageSettings.concurrency 張，每個服務不超過 caps.maxConcurrent，兩次送出之間至少 caps.minIntervalMs。
// - 重試：rate_limit 等 retryAfterMs（沒有就 5、10、20 秒）最多 3 次；network、timeout、overloaded 等 2、8 秒最多 2 次；其餘不重試。
// - 佇列與版本不進 GameState、不進存檔、不改遊戲狀態。快照（snapshot）可以 JSON 化：不含圖的位元組、不含金鑰。
// 預處理怎麼做由 host.prepare 給（GameImages）；佇列只管狀態、順序、名額、重試與存版本。

import type { Probe } from '../../core/state/probe'
import type { GameState, ImageSubjectRef } from '../../core/types'
import { isRecord } from '../../core/util/sanitize'
import type { AiErrorKind } from '../ai/provider'
import { AiError, aiErrorText } from '../ai/provider'
import { clampRequest } from './compose'
import type { ImageHub, ImageRoute } from './hub'
import { NO_ADULT_SERVICE, NO_IMAGE_SERVICE } from './hub'
import { findReport, reportStamp } from './report'
import type { ImageSettings } from './settings'
import { subjectId } from './subject'
import type { StoryboardImage } from './tasks'
import type { ImageCaps, ImageFrom, ImageRating, ImageRequest, ImageResult, ImageStore, ImageVersionMeta } from './types'
import { parseImageKey, planStorage, pruneVersions, runOf, versionKey } from './versions'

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
export const QUEUE_SNAPSHOT_VERSION = 1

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
  errorKind?: AiErrorKind | 'service'
  /** 自動重試了幾次 */
  tries: number
  progress: number | null
  /** scenes 展開出來的那幾張；scene 的 parent 是它的 scenes */
  children?: string[]
  parent?: string
  /** 完成的那一版 */
  version?: string
  finished?: number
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
}

export type ImagePrepareResult =
  | { ok: true; prepared: ImagePrepared }
  | { ok: true; expand: ImageJobSpec[]; notes: string[] }
  | { ok: false; reason: string }

export interface ImageQueueHost {
  now(): number
  sleep(ms: number, signal?: AbortSignal): Promise<void>
  probe: Probe
  settings(): ImageSettings
  hub: ImageHub
  store: ImageStore
  /** 現在這一局的鍵 */
  run(): string
  /** 預處理（立繪、插圖的人物）或分鏡（scenes 回 expand）；組好、夾過的請求 */
  prepare(job: ImageJob, signal: AbortSignal): Promise<ImagePrepareResult>
}

export interface ImageQueueSnapshot {
  v: number
  seq: number
  jobs: ImageJob[]
}

const cancelError = (): AiError => new AiError('cancel', '取消')

/** 一個服務的名額與間隔：照佇列的順序等。 */
class SourceGate {
  active = 0
  last = -Infinity
  private waiters: Array<() => void> = []

  constructor(private host: Pick<ImageQueueHost, 'now' | 'sleep'>) {}

  async acquire(caps: ImageCaps, signal: AbortSignal): Promise<void> {
    for (;;) {
      if (signal.aborted) throw cancelError()
      if (this.active < caps.maxConcurrent) {
        const wait = this.last + caps.minIntervalMs - this.host.now()
        if (wait <= 0) {
          this.active++
          this.last = this.host.now()
          return
        }
        await this.host.sleep(wait, signal)
        continue
      }
      await new Promise<void>((resolve, reject) => {
        const wake = (): void => { signal.removeEventListener('abort', onAbort); resolve() }
        const onAbort = (): void => { this.waiters = this.waiters.filter((w) => w !== wake); reject(cancelError()) }
        this.waiters.push(wake)
        signal.addEventListener('abort', onAbort, { once: true })
      })
    }
  }

  release(): void {
    this.active = Math.max(0, this.active - 1)
    this.waiters.shift()?.()
  }
}

/** 這個錯誤要不要自動重試、等多久；不重試是 null。tries 是已經重試了幾次。 */
export function retryDelay(err: AiError, tries: number): number | null {
  if (err.kind === 'rate_limit') return tries < RATE_LIMIT_WAITS.length ? err.retryAfterMs ?? RATE_LIMIT_WAITS[tries]! : null
  if (err.kind === 'network' || err.kind === 'timeout' || err.kind === 'overloaded') return tries < CONNECTION_WAITS.length ? CONNECTION_WAITS[tries]! : null
  return null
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
  /** 上一次存完圖之後，總量刪完還超過上限（介面提醒玩家） */
  storageOver = false

  constructor(private host: ImageQueueHost) {}

  // ---- 讀 ----

  views(): ImageJobView[] {
    return this.jobs.map((j) => ({
      id: j.id, kind: j.kind, status: j.status, text: IMAGE_JOB_STATUS_TEXT[j.status], progress: j.progress,
      ...(j.error ? { error: j.error } : {}), ...(j.key ? { key: j.key } : {}), created: j.created,
      ...(j.report ? { report: j.report } : {}), ...(j.subject ? { subject: { ...j.subject } } : {}),
      notes: [...j.notes], ...(j.version ? { version: j.version } : {}), ...(j.parent ? { parent: j.parent } : {}),
      adult: j.route === 'adult', tries: j.tries,
    }))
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

  /** 失敗：加進佇列就直接失敗的（沒有設定生圖服務、人物不能畫）。回 id。 */
  enqueueFailed(spec: ImageJobSpec, reason: string): string {
    const job = this.make(spec)
    this.jobs.push(job)
    this.emit(job, null, 'queued')
    this.fail(job, reason, 'service')
    return job.id
  }

  /** 取消：排隊、暫停、等確認的直接取消；生成中的用 AbortSignal 中斷。reason 是給玩家看的原因（可以沒有）。 */
  cancel(id: string, reason?: string): boolean {
    const job = this.find(id)
    if (!job || FINISHED_STATUSES.has(job.status)) return false
    this.stop(job)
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
    for (const j of [...this.jobs]) if (PAUSABLE.has(j.status) && this.pause(j.id)) n++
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
    if (o.fresh && job.kind !== 'studio') {
      delete job.request
      delete job.source
      delete job.model
      delete job.confirmed
      delete job.edited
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
    const r = this.host.hub.resolve(this.host.settings(), job.route)
    if (r.ok) {
      const c = clampRequest(req, r.caps)
      job.request = c.request
      job.notes = [...new Set([...job.notes, ...c.notes])]
    } else job.request = req
    job.confirmed = true
    if (edited) job.edited = true
    this.set(job, 'queued')
    this.pump()
    return true
  }

  /** 清掉完成、失敗、取消的。 */
  clearFinished(): number {
    const before = this.jobs.length
    this.jobs = this.jobs.filter((j) => !FINISHED_STATUSES.has(j.status))
    if (this.jobs.length !== before) this.changed()
    return before - this.jobs.length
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
   * 讀檔、回退、開新局之後對帳：別的局的工作丟掉（回丟掉幾張）；插圖工作的報告不在了、被收回、或戳記對不上，取消（「這段紀錄被回退了。」）。
   */
  reconcile(state: GameState): { dropped: number; canceled: number } {
    const run = runOf(state)
    let dropped = 0, canceled = 0
    const other = this.jobs.filter((j) => j.run !== run)
    if (other.length) {
      for (const j of other) this.stop(j)
      dropped = other.filter((j) => !FINISHED_STATUSES.has(j.status)).length
      this.jobs = this.jobs.filter((j) => j.run === run)
      this.changed()
    }
    for (const j of [...this.jobs]) {
      if (FINISHED_STATUSES.has(j.status) || !j.report || !j.stamp) continue
      const r = findReport(state, j.report)
      if (!r || r.retracted === true || reportStamp(r) !== j.stamp) {
        if (this.cancel(j.id, REWOUND_REASON)) canceled++
      }
    }
    this.pump()
    return { dropped, canceled }
  }

  // ---- 內部 ----

  private find(id: string): ImageJob | undefined {
    return this.jobs.find((j) => j.id === id)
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

  /** 讓正在跑的那一輪停下來（中斷預處理、等空位、生成）。 */
  private stop(job: ImageJob): void {
    this.tokens.delete(job.id)
    const ac = this.aborts.get(job.id)
    this.aborts.delete(job.id)
    ac?.abort()
  }

  /** 這一輪還算數嗎：沒被暫停、取消、還原換掉。 */
  private live(job: ImageJob, token: number): boolean {
    return this.tokens.get(job.id) === token && this.jobs.includes(job) && ACTIVE.has(job.status)
  }

  private pump(): void {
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
    if (job.request && this.needsReview(job) && !job.confirmed) return this.set(job, 'review')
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
        if (!res.ok) return this.fail(job, res.reason, 'service')
        if ('expand' in res) return this.expand(job, res.expand, res.notes)
        const p = res.prepared
        job.request = p.request
        job.source = p.source
        job.rating = p.rating
        job.notes = [...new Set([...job.notes, ...p.notes])]
        if (p.model) job.model = p.model
        if (p.sheet) job.sheet = p.sheet
      }
      if (this.needsReview(job) && !job.confirmed) {
        this.tokens.delete(job.id)
        this.aborts.delete(job.id)
        this.set(job, 'review')
        return
      }
      await this.render(job, ac, token)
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

  private async render(job: ImageJob, ac: AbortController, token: number): Promise<void> {
    for (;;) {
      if (!this.live(job, token)) return
      this.set(job, 'waiting')
      // 服務照路由再拿一次（來源可能在等的時候換了）：請求照它的能力再夾一次
      const r = this.host.hub.resolve(this.host.settings(), job.route)
      if (!r.ok) return this.fail(job, r.reason || (job.route === 'adult' ? NO_ADULT_SERVICE : NO_IMAGE_SERVICE), 'service')
      const clamped = clampRequest(job.request!, r.caps)
      job.request = clamped.request
      job.notes = [...new Set([...job.notes, ...clamped.notes])]
      job.source = r.name
      if (r.provider.source.model) job.model = r.provider.source.model
      const gate = this.gate(r.name)
      try {
        await gate.acquire(r.caps, ac.signal)
      } catch {
        return
      }
      if (!this.live(job, token)) {
        gate.release()
        return
      }
      this.set(job, 'render')
      job.progress = 0
      let result: ImageResult
      try {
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
      try {
        await this.finish(job, result)
      } catch (e) {
        if (this.live(job, token)) this.fail(job, `存圖失敗：${e instanceof Error ? e.message : String(e)}`, 'service')
        return
      }
      if (this.live(job, token)) {
        job.progress = 1
        this.set(job, 'done')
      }
      return
    }
  }

  /** 存一版：這一張原本沒有目前的版本、或工作指定設成目前，就設成目前；修剪版本與總量。 */
  private async finish(job: ImageJob, result: ImageResult): Promise<void> {
    const store = this.host.store, settings = this.host.settings(), key = job.key!, req = job.request!
    const existing = await store.list(`${key}~`)
    let t = this.host.now()
    let version = versionKey(key, t)
    while (existing.some((m) => m.version === version)) version = versionKey(key, ++t)
    const makeCurrent = !existing.some((m) => m.current) || job.current === true
    const updated = existing.map((m) => (makeCurrent && m.current ? { ...m, current: false } : m))
    for (const m of updated) if (m.current !== existing.find((x) => x.version === m.version)!.current) await setMeta(store, m)
    const meta: ImageVersionMeta = {
      key, version, subject: subjectOfKey(job), current: makeCurrent, from: job.edited ? 'studio' : job.from,
      source: job.source ?? '', ...(job.model ? { model: job.model } : {}), positive: req.positive, ...(req.negative !== undefined ? { negative: req.negative } : {}),
      params: { ...req.params }, ...(result.seed !== undefined ? { seed: result.seed } : {}), adult: req.adult, rating: job.rating ?? (req.adult ? 'explicit' : 'general'),
      ...(job.base ? { parent: job.base } : {}), ...(job.note ? { note: job.note } : {}),
      time: t, bytes: result.bytes, w: result.w, h: result.h, mime: result.mime, ...(job.sheet ? { sheet: job.sheet } : {}),
    }
    await store.put(version, result.data, meta)
    job.version = version
    for (const v of pruneVersions([...updated, meta], settings.maxVersions)) await store.remove(v)
    const plan = planStorage(await store.list(''), settings.storageMB * MB)
    for (const v of plan.remove) await store.remove(v)
    this.storageOver = plan.over
  }

  /** scenes 跑完分鏡：展開成幾張 scene，接在它後面；它自己完成。 */
  private expand(job: ImageJob, specs: ImageJobSpec[], notes: string[]): void {
    const children = specs.map((s) => this.make({ ...s, parent: job.id }))
    this.jobs.splice(this.jobs.indexOf(job) + 1, 0, ...children)
    for (const c of children) this.emit(c, null, 'queued')
    job.children = children.map((c) => c.id)
    job.notes = [...new Set([...job.notes, ...notes])]
    job.progress = 1
    this.set(job, 'done')
  }
}

async function setMeta(store: ImageStore, meta: ImageVersionMeta): Promise<void> {
  if (store.setMeta) return store.setMeta(meta.version, meta)
  const got = await store.get(meta.version)
  if (got) await store.put(meta.version, got.data, meta)
}

/** 快照裡的一張工作：形狀不對的丟掉（介面存的東西可能被改過）。 */
function sanitizeJob(x: unknown): ImageJob | null {
  if (!isRecord(x)) return null
  if (typeof x.id !== 'string' || !/^j\d+$/.test(x.id) || typeof x.run !== 'string') return null
  if (!(IMAGE_JOB_KINDS as readonly unknown[]).includes(x.kind) || !(IMAGE_JOB_STATUSES as readonly unknown[]).includes(x.status)) return null
  if (x.route !== 'general' && x.route !== 'adult') return null
  const job = JSON.parse(JSON.stringify(x)) as ImageJob
  job.notes = Array.isArray(job.notes) ? job.notes.filter((n) => typeof n === 'string') : []
  job.tries = typeof job.tries === 'number' && Number.isSafeInteger(job.tries) ? job.tries : 0
  job.progress = null
  job.created = typeof job.created === 'number' ? job.created : 0
  return job
}
