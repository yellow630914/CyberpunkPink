// studio/prompts：用量統計（M7-studio-trial；PROMPTS 2.11；dev/work/M7-studio-trial.md 第 2 項）。
// 從「請求紀錄」彙整：每個任務、每個來源與模型、每天的次數、輸入與輸出 token、快取命中、失敗與重試。
// 純函式：紀錄由外面傳進來（存在瀏覽器、和存檔分開、保留 30 天是介面的事；USAGE_KEEP_DAYS 與 pruneUsage 給介面用）。
// 一筆紀錄是一次請求（一次嘗試）；自動重試與備用模型各一筆。試跑另外標 trial，次數另計（PROMPTS 2.8、2.11）。
//
// token 的算法：input 是沒有命中快取的輸入（各家服務商的 usage 在介面端已經對成這樣：OpenAI 的 prompt 扣掉 cached、Anthropic 本來就分開），
// 所以快取命中率 = cacheRead ÷ （input + cacheRead + cacheWrite）。不看任何文字的內容。

import type { AiErrorKind, AttemptLog, TaskOutcome } from '../../shell'

/** 保留幾天（PROMPTS 2.11：保留 30 天，更早的修掉）。 */
export const USAGE_KEEP_DAYS = 30
const DAY_MS = 86_400_000

/** 請求紀錄的一筆。 */
export interface UsageRecord {
  /** 這一次請求開始的時間（毫秒；照引擎的時鐘） */
  at: number
  /** 存檔編號：「這個存檔」的範圍靠它篩；沒有就是不屬於任何存檔 */
  save?: string
  task: string
  /** 來源的名字（不含金鑰）；介面沒給時是「服務商/模型」 */
  source: string
  /** 服務商實際回答的模型（AttemptLog.served，沒有就是請求的模型） */
  model: string
  /** 這一次是這個任務的第幾次嘗試（1 起） */
  attempt: number
  /** 用了備用模型 */
  fallbackModel: boolean
  /** 這一次請求成功拿到回應（驗證過不過另看 ok） */
  ok: boolean
  /** 失敗的分類（ok 是 false 時有） */
  error?: AiErrorKind
  /** 花了多久（毫秒） */
  ms: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  /** 試跑 */
  trial: boolean
  /** 這是這個任務這一次執行的最後一筆，附上整次的結果：用了退路、有夾值 */
  last?: { status: TaskOutcome['status']; clamped: boolean }
}

export interface UsageRecordOpts {
  trial?: boolean
  save?: string
  /** 來源的名字：字串，或照這一次嘗試算（介面用任務的路由查）；沒給用「服務商/模型」 */
  source?: string | ((log: AttemptLog) => string)
  /** 沒有 start 時間（0）時用這個 */
  at?: number
}

const n0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** 一次任務執行（TaskOutcome）的每一次嘗試轉成請求紀錄。沒有送出任何請求（AI 關著、直接走規則）就是空的。 */
export function usageRecordsOf(task: string, outcome: Pick<TaskOutcome, 'status' | 'attempts' | 'clamps'>, o: UsageRecordOpts = {}): UsageRecord[] {
  const list = outcome.attempts
  return list.map((a, i): UsageRecord => {
    const slash = a.model.indexOf('/')
    const modelOnly = slash >= 0 ? a.model.slice(slash + 1) : a.model
    const source = typeof o.source === 'function' ? o.source(a) : o.source ?? a.model
    const isLast = i === list.length - 1
    return {
      at: a.start > 0 ? a.start : o.at ?? 0, ...(o.save !== undefined ? { save: o.save } : {}), task, source, model: a.served ?? modelOnly, attempt: a.n,
      fallbackModel: a.fallback === true, ok: a.error === undefined || a.error.kind === 'validation' || a.error.kind === 'format' || a.error.kind === 'refusal',
      ...(a.error ? { error: a.error.kind } : {}), ms: Math.max(0, a.end - a.start),
      input: n0(a.usage?.input), output: n0(a.usage?.output), cacheRead: n0(a.usage?.cacheRead), cacheWrite: n0(a.usage?.cacheWrite),
      trial: o.trial === true, ...(isLast ? { last: { status: outcome.status, clamped: outcome.clamps.length > 0 } } : {}),
    }
  })
}

/** 修掉太舊的（預設保留 USAGE_KEEP_DAYS 天；now 是現在的毫秒）。不改傳進來的陣列。 */
export function pruneUsage(records: readonly UsageRecord[], now: number, days = USAGE_KEEP_DAYS): UsageRecord[] {
  const from = now - days * DAY_MS
  return records.filter((r) => r.at >= from)
}

export type UsageScope = 'save' | 'week' | 'all'

export interface UsageQuery {
  /** save：這個存檔（要給 save）；week：最近七天（要給 now）；all：全部 */
  scope?: UsageScope
  save?: string
  now?: number
  /** 試跑：預設分開算（trial 與正式各自一組欄位）；only 只看試跑、exclude 不含試跑 */
  trial?: 'split' | 'only' | 'exclude'
  /** 每天的分組用的時區偏移（分鐘；台灣是 480）；預設 0（UTC） */
  utcOffsetMin?: number
  /** 每百萬 token 的價目（模型 → 價目）；有給才算花費 */
  prices?: Readonly<Record<string, UsagePrice>>
}

export interface UsagePrice {
  input: number
  output: number
  cacheRead?: number
  cacheWrite?: number
}

/** 一組的合計（一列）。 */
export interface UsageTotals {
  /** 正式的請求數（含自動重試與備用）；試跑另計在 trialRequests */
  requests: number
  trialRequests: number
  /** 其中重試的（第 2 次以後的嘗試） */
  retries: number
  /** 失敗的請求數（含驗證不過、格式不對這類要重試的）與各分類的次數 */
  failures: number
  failuresByKind: Partial<Record<AiErrorKind, number>>
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  /** 快取命中率：cacheRead ÷（input + cacheRead + cacheWrite）；沒有輸入是 null */
  cacheHitRate: number | null
  /** 失敗率：failures ÷ requests；沒有請求是 null */
  failureRate: number | null
  /** 平均與第 90 百分位的總時間（毫秒）；沒有請求是 null */
  avgMs: number | null
  p90Ms: number | null
  /** 任務執行的次數（每次執行的最後一筆）、用了退路的、有夾值的 */
  runs: number
  fallbackRuns: number
  clampedRuns: number
  /** 退路率與夾值率：占 runs 的比例；沒有 runs 是 null */
  fallbackRate: number | null
  clampRate: number | null
  /** 有給價目才有；沒有價目的模型當 0 */
  cost?: number
  /** 這一組有沒有任何一筆是試跑 */
  hasTrial: boolean
}

export interface UsageRow extends UsageTotals {
  /** 任務 id、「來源／模型」，或日期（YYYY-MM-DD） */
  key: string
}

export interface UsageSourceRow extends UsageRow {
  source: string
  model: string
}

export interface UsageSummary {
  /** 篩完之後用到的紀錄數 */
  count: number
  total: UsageTotals
  byTask: UsageRow[]
  bySource: UsageSourceRow[]
  /** 每天（日期由小到大） */
  byDay: UsageRow[]
  /** 提示（快取命中率偏低的任務等） */
  hints: UsageHint[]
}

const rate = (a: number, b: number): number | null => (b > 0 ? a / b : null)

function percentile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)]!
}

function totalsOf(list: readonly UsageRecord[], prices?: UsageQuery['prices']): UsageTotals {
  const real = list.filter((r) => !r.trial)
  const t: UsageTotals = {
    requests: real.length, trialRequests: list.length - real.length, retries: 0, failures: 0, failuresByKind: {},
    input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cacheHitRate: null, failureRate: null, avgMs: null, p90Ms: null,
    runs: 0, fallbackRuns: 0, clampedRuns: 0, fallbackRate: null, clampRate: null, hasTrial: list.some((r) => r.trial),
  }
  let cost = 0
  for (const r of list) {
    t.input += r.input
    t.output += r.output
    t.cacheRead += r.cacheRead
    t.cacheWrite += r.cacheWrite
    if (prices) {
      const p = prices[r.model]
      if (p) cost += (r.input * p.input + r.output * p.output + r.cacheRead * (p.cacheRead ?? p.input) + r.cacheWrite * (p.cacheWrite ?? p.input)) / 1_000_000
    }
    if (r.trial) continue
    if (r.attempt > 1) t.retries++
    if (r.error) {
      t.failures++
      t.failuresByKind[r.error] = (t.failuresByKind[r.error] ?? 0) + 1
    }
    if (r.last) {
      t.runs++
      if (r.last.status === 'fallback') t.fallbackRuns++
      if (r.last.clamped) t.clampedRuns++
    }
  }
  t.cacheHitRate = rate(t.cacheRead, t.input + t.cacheRead + t.cacheWrite)
  t.failureRate = rate(t.failures, t.requests)
  t.fallbackRate = rate(t.fallbackRuns, t.runs)
  t.clampRate = rate(t.clampedRuns, t.runs)
  if (real.length > 0) {
    const ms = real.map((r) => r.ms).sort((a, b) => a - b)
    t.avgMs = ms.reduce((n, x) => n + x, 0) / ms.length
    t.p90Ms = percentile(ms, 0.9)
  }
  if (prices) t.cost = cost
  return t
}

/** 這一筆屬於哪一天（YYYY-MM-DD；utcOffsetMin 是時區偏移的分鐘）。 */
export function dayOf(at: number, utcOffsetMin = 0): string {
  return new Date(at + utcOffsetMin * 60_000).toISOString().slice(0, 10)
}

function groupBy(list: readonly UsageRecord[], key: (r: UsageRecord) => string): Map<string, UsageRecord[]> {
  const m = new Map<string, UsageRecord[]>()
  for (const r of list) {
    const k = key(r)
    const g = m.get(k)
    if (g) g.push(r)
    else m.set(k, [r])
  }
  return m
}

/** 快取命中率偏低時的提示：次數夠、輸入夠大、命中率低於這個值。 */
export const CACHE_HINT_RATE = 0.3
export const CACHE_HINT_MIN_REQUESTS = 3

export interface UsageHint {
  code: 'low_cache_hit'
  task: string
  message: string
}

/**
 * 彙整（見檔頭）。query.scope：save 只看 query.save 那個存檔的、week 只看 now 往前七天、all（預設）全部。
 * 範圍沒給需要的參數（save 沒給 save、week 沒給 now）就當全部。不改傳進來的陣列。
 */
export function summarizeUsage(records: readonly UsageRecord[], q: UsageQuery = {}): UsageSummary {
  let list = [...records]
  if (q.scope === 'save' && q.save !== undefined) list = list.filter((r) => r.save === q.save)
  else if (q.scope === 'week' && q.now !== undefined) list = list.filter((r) => r.at >= q.now! - 7 * DAY_MS && r.at <= q.now!)
  if (q.trial === 'only') list = list.filter((r) => r.trial)
  else if (q.trial === 'exclude') list = list.filter((r) => !r.trial)
  const rows = (key: (r: UsageRecord) => string): UsageRow[] => [...groupBy(list, key)].map(([k, g]) => ({ key: k, ...totalsOf(g, q.prices) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const byTask = rows((r) => r.task)
  const bySource = [...groupBy(list, (r) => `${r.source}\u0000${r.model}`)].map(([k, g]): UsageSourceRow => {
    const [source, model] = k.split('\u0000') as [string, string]
    return { key: `${source}／${model}`, source, model, ...totalsOf(g, q.prices) }
  }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const byDay = rows((r) => dayOf(r.at, q.utcOffsetMin))
  const hints: UsageHint[] = byTask.flatMap((t): UsageHint[] => (
    t.requests >= CACHE_HINT_MIN_REQUESTS && t.cacheHitRate !== null && t.cacheHitRate < CACHE_HINT_RATE
      ? [{ code: 'low_cache_hit', task: t.key, message: `${t.key} 的快取命中率只有 ${Math.round(t.cacheHitRate * 100)}%。常見的原因：前段自訂裡放了每次都會變的變數，或前面的段落每次的內容不一樣。` }]
      : []
  ))
  return { count: list.length, total: totalsOf(list, q.prices), byTask, bySource, byDay, hints }
}
