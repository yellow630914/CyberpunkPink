import type { StImportInput, StImportResult } from '@engine/src'

/**
 * 酒館預設的匯入（M7-ui-st；PROMPTS 2.6「匯入在 Worker 裡跑，有逾時」）。匯入本身是引擎的 importSt，這裡只負責「在 Worker 裡跑、時限到了就中止」。
 * 逾時秒數規格書沒寫（計畫表寫 10 秒，沒有出處）：先用 10 秒、做成常數，等使用者決定。
 * Worker 只收 { file, text, at }、只回 { ok, result }；沒有 Worker 的環境不在主執行緒補跑（匯入可能很慢）。
 */
export const ST_IMPORT_TIMEOUT_MS = 10_000

/** Worker 的最小介面（真的 Worker 與測試用的假 Worker 都合）。 */
export interface StWorkerLike {
  postMessage(message: unknown): void
  terminate(): void
  onmessage: ((e: { data: unknown }) => void) | null
  onerror: ((e: unknown) => void) | null
}

export type StRun =
  | { kind: 'ok'; result: StImportResult }
  | { kind: 'timeout'; ms: number }
  | { kind: 'error'; why: string }
  | { kind: 'unsupported' }

/** 真的 Worker；沒有 Worker 的環境（測試、很舊的瀏覽器）回 null。 */
export function makeStWorker(): StWorkerLike | null {
  if (typeof Worker === 'undefined') return null
  return new Worker(new URL('./stImport.worker.ts', import.meta.url), { type: 'module' }) as unknown as StWorkerLike
}

export interface StRunOptions {
  timeoutMs?: number
  /** 開 Worker 的工廠（測試換假的）；回 null 是這個環境不能開 */
  make?: () => StWorkerLike | null
  /** 呼叫的人想取消：呼叫它就中止，promise 以 error 結案（原因 'cancelled'） */
  onCancel?: (cancel: () => void) => void
}

/** 在 Worker 裡匯入一份檔。一定只結案一次；結案時 Worker 一定收掉；時限到了之後晚到的回答不算。 */
export function runStImport(input: StImportInput, opts: StRunOptions = {}): Promise<StRun> {
  const ms = opts.timeoutMs ?? ST_IMPORT_TIMEOUT_MS
  const worker = (opts.make ?? makeStWorker)()
  if (!worker) return Promise.resolve({ kind: 'unsupported' })
  return new Promise<StRun>((resolve) => {
    let done = false
    const finish = (r: StRun): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      worker.onmessage = null
      worker.onerror = null
      try { worker.terminate() } catch { /* 收不掉也不影響結果 */ }
      resolve(r)
    }
    const timer = setTimeout(() => finish({ kind: 'timeout', ms }), ms)
    worker.onmessage = (e) => {
      const d = e.data as { ok?: boolean; result?: StImportResult; why?: string } | null
      if (d && d.ok === true && d.result) finish({ kind: 'ok', result: d.result })
      else finish({ kind: 'error', why: typeof d?.why === 'string' && d.why ? d.why : '匯入沒有回應正確的結果。' })
    }
    worker.onerror = (e) => {
      const why = (e as { message?: unknown } | null)?.message
      finish({ kind: 'error', why: typeof why === 'string' && why ? why : 'Worker 出錯了。' })
    }
    opts.onCancel?.(() => finish({ kind: 'error', why: 'cancelled' }))
    try { worker.postMessage(input) } catch (err) { finish({ kind: 'error', why: String((err as Error)?.message ?? err) }) }
  })
}
