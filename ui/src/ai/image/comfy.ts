// ComfyUI（本機）：上傳底圖與遮罩 → POST /prompt → 輪詢 /history/<id> → GET /view。設定組、能力表、工作流程圖在 comfyProfile.ts，
// 送出前的檢查與錯誤翻譯在 comfyInfo.ts。用注入的 fetch；整張不重送（要不要重送由引擎的佇列決定）。
// 上限（W1、S6-2）：整張最多 timeoutMs（預設 10 分鐘），每一步的連線另有自己的上限；取消的善後最多 5 秒。
// ComfyUI 收下工作之後，查進度、拿圖失敗只再問一次同一張，不重送（會畫第二張）。
// H5：提示詞、負面、工作流程、模型名、LoRA 名原樣送，不加不刪、不檢查內容。

import { AiError } from '@engine/src'
import type { ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from '@engine/src'
import { classifyError } from '../providers/errors'
import { ctxOf, failure, guarded, imageMimeOf, loaded, send } from './http'
import { withTimeout } from '../withTimeout'
import type { CallCtx, ImageDeps } from './http'
import { activeComfyProfile, buildComfyGraph, comfyCaps, comfyOptionsOf, COMFY_DEFAULT_URL } from './comfyProfile'
import type { ComfyGraph, ComfyInput } from './comfyProfile'
import { checkGraph, describeCheck, explainComfyError, explainExecutionError, parseObjectInfo } from './comfyInfo'
import type { ComfyInfo } from './comfyInfo'

export const COMFY_INFO_TTL_MS = 30_000
const DEFAULT_POLL_MS = 1000
const DEFAULT_TIMEOUT_MS = 10 * 60_000
/** 整張的時限多留的收尾時間 */
const TIMEOUT_GRACE_MS = 5_000
/** 小的請求（節點清單、送工作、查進度）與搬圖（上傳、拿圖）各自的上限 */
export const COMFY_STEP_TIMEOUT_MS = 60_000
export const COMFY_FILE_TIMEOUT_MS = 2 * 60_000
/** 取消時去 ComfyUI 停掉自己那一張最多花多久（W1） */
export const COMFY_CANCEL_TIMEOUT_MS = 5_000
/** 查進度連續失敗幾次才放棄；拿圖最多試幾次 */
const QUERY_TRIES = 30
const VIEW_TRIES = 3

/** 一時的錯（連不上、服務忙、逾時）：同一個查詢再問一次就好。 */
const transient = (e: unknown): e is AiError => e instanceof AiError && ['network', 'overloaded', 'timeout', 'rate_limit'].includes(e.kind)

/** ComfyUI 的一步：有自己的上限。 */
function step<T>(c: CallCtx, ms: number, what: string, run: (c: CallCtx) => Promise<T>): Promise<T> {
  return withTimeout(ms, c.signal, `${what}：ComfyUI 超過 ${ms / 1000} 秒沒有回應（電腦睡著、顯示卡卡住或網路斷了都會這樣）。`, (signal) => run({ ...c, signal }))
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)

const trimUrl = (u: string | undefined): string => (u ?? COMFY_DEFAULT_URL).replace(/\/+$/, '')

function headersOf(source: Pick<ImageSource, 'apiKey'>, extra: Record<string, string> = {}): Record<string, string> {
  return { ...(source.apiKey ? { authorization: `Bearer ${source.apiKey}` } : {}), ...extra }
}

const fetchOf = (c: CallCtx): typeof fetch => c.deps.fetch ?? globalThis.fetch.bind(globalThis)

/** 打一次：不是 2xx 就分類丟出；400 用 ComfyUI 自己的錯誤格式翻成白話。 */
async function call(url: string, init: RequestInit, c: CallCtx): Promise<Response> {
  let res: Response
  try { res = await fetchOf(c)(url, { ...init, signal: c.signal }) } catch (e) { throw classifyError(e, ctxOf(c)) }
  if (res.ok) return res
  let text = ''
  try { text = await res.text() } catch { /* 讀不到本文就只用狀態碼 */ }
  if (res.status === 400) throw new AiError('bad_request', explainComfyError(text), [text.trim().slice(0, 400)])
  throw classifyError(failure(res, text), ctxOf(c))
}

async function json(res: Response): Promise<unknown> {
  try { return await res.json() } catch { throw new AiError('bad_request', 'ComfyUI 回的不是 JSON。這個網址真的是 ComfyUI 嗎？') }
}

const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!
const tagOf = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')
const uuid = (): string => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `cpp-${tagOf()}${tagOf()}`)

const defaultSleep = (ms: number, signal: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new DOMException('aborted', 'AbortError'))
  const t = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
  const onAbort = (): void => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')) }
  signal.addEventListener('abort', onAbort, { once: true })
})

/** 讀伺服器的下拉清單與節點表（設定頁的「讀取清單」、送出前的檢查共用）。連不上、不是 ComfyUI 都丟 AiError。 */
export async function loadComfyInfo(source: Pick<ImageSource, 'baseUrl' | 'apiKey'>, deps: ImageDeps = {}, signal: AbortSignal = new AbortController().signal): Promise<ComfyInfo> {
  const c: CallCtx = { deps, baseUrl: source.baseUrl ?? COMFY_DEFAULT_URL, secret: source.apiKey, signal }
  return guarded(() => step(c, COMFY_STEP_TIMEOUT_MS, '讀取清單', async (s) => parseObjectInfo(await json(await send(`${trimUrl(source.baseUrl)}/object_info`, { method: 'GET', headers: headersOf(source) }, s)))), c)
}

interface Queued { prompt_id?: unknown }

export function makeComfy(deps: ImageDeps = {}): ImageProviderFactory {
  return (source: ImageSource): ImageProvider => {
    const profile = activeComfyProfile(comfyOptionsOf(source))
    const caps = comfyCaps(profile)
    const base = trimUrl(source.baseUrl)
    let cached: { at: number; info: ComfyInfo | null } | null = null

    /** 讀 /object_info（30 秒內快取）；伺服器回非 2xx 當作讀不到（null，跳過檢查）；連不上、掛住照常丟。 */
    async function infoOf(c: CallCtx): Promise<ComfyInfo | null> {
      if (cached && Date.now() - cached.at < COMFY_INFO_TTL_MS) return cached.info
      const info = await step(c, COMFY_STEP_TIMEOUT_MS, '讀節點清單', async (s) => {
        let res: Response
        try { res = await fetchOf(s)(`${base}/object_info`, { method: 'GET', headers: headersOf(source), signal: s.signal }) } catch (e) { throw classifyError(e, ctxOf(s)) }
        // 空的（不是 ComfyUI、或代理回了別的東西）也當作讀不到
        if (!res.ok) return null
        try { const parsed = parseObjectInfo(await res.json()); return Object.keys(parsed.nodes).length > 0 ? parsed : null } catch { return null }
      })
      cached = { at: Date.now(), info }
      return info
    }

    async function upload(o: ImageRenderOpts, ref: Parameters<NonNullable<ImageRenderOpts['load']>>[0], filename: string, c: CallCtx): Promise<string> {
      const img = await loaded(o, ref)
      const form = new FormData()
      form.append('image', new Blob([img.bytes as BlobPart], { type: img.mime }), filename)
      form.append('type', 'input')
      form.append('overwrite', 'true')
      const r = await step(c, COMFY_FILE_TIMEOUT_MS, '上傳底圖', async (s) => (await json(await call(`${base}/upload/image`, { method: 'POST', headers: headersOf(source), body: form }, s))) as Rec)
      const name = typeof r.name === 'string' && r.name ? r.name : filename
      return typeof r.subfolder === 'string' && r.subfolder ? `${r.subfolder}/${name}` : name
    }

    /**
     * 停掉自己那一張（取消、等太久）：照編號找；還沒拿到編號時照送出時的 client_id 找。正在跑就 /interrupt，還在排隊就從佇列刪掉。
     * 整個善後最多 5 秒，任何失敗都吞掉（取消不能因此失敗、也不能卡住後面的圖）。
     */
    async function cancelRemote(mine: { id?: string; client: string }, c: CallCtx): Promise<void> {
      const f = fetchOf(c)
      try {
        await withTimeout(COMFY_CANCEL_TIMEOUT_MS, undefined, '取消逾時', async (signal) => {
          const q = (await (await f(`${base}/queue`, { headers: headersOf(source), signal })).json()) as Rec
          const find = (k: string): unknown[] | undefined => (Array.isArray(q[k]) ? (q[k] as unknown[]) : []).find((e): e is unknown[] => Array.isArray(e) && (mine.id ? e[1] === mine.id : isRec(e[3]) && e[3].client_id === mine.client))
          if (find('queue_running')) await f(`${base}/interrupt`, { method: 'POST', headers: headersOf(source), signal })
          else {
            const waiting = find('queue_pending')
            if (waiting) await f(`${base}/queue`, { method: 'POST', headers: headersOf(source, { 'content-type': 'application/json' }), body: JSON.stringify({ delete: [waiting[1]] }), signal })
          }
        })
      } catch { /* 取消的善後失敗不算錯 */ }
    }

    /** 拿畫好的圖：失敗再試同一張（不重送工作）。 */
    async function fetchImage(file: { filename: string; subfolder: string; type: string }, c: CallCtx, sleep: (ms: number, signal: AbortSignal) => Promise<void>, pollMs: number): Promise<{ bytes: Uint8Array; type: string }> {
      const q = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type })
      for (let n = 1; ; n++) {
        try {
          return await step(c, COMFY_FILE_TIMEOUT_MS, '拿圖', async (s) => {
            const view = await call(`${base}/view?${q.toString()}`, { headers: headersOf(source) }, s)
            try { return { bytes: new Uint8Array(await view.arrayBuffer()), type: view.headers.get('content-type') ?? '' } } catch (e) { throw classifyError(e, ctxOf(s)) }
          })
        } catch (e) {
          if (c.signal.aborted) throw e
          if (!transient(e) || n >= VIEW_TRIES) {
            const why = e instanceof Error ? e.message : String(e)
            throw new AiError('bad_request', `圖畫好了（在 ComfyUI 的 output 資料夾），但拿不回來：${why}沒有自動重畫。`, e instanceof AiError ? e.details : [why])
          }
          await sleep(pollMs, c.signal)
        }
      }
    }

    return {
      source,
      caps,
      async render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult> {
        const outer: CallCtx = { deps, baseUrl: base, secret: source.apiKey, signal: o.signal }
        const totalMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS
        const tooLong = `等了太久，ComfyUI 還沒畫完（超過 ${Math.round(totalMs / 60_000)} 分鐘），當作失敗；沒有自動重送。慢的電腦可以把尺寸調小、步數調少再按「重試」。`
        const sleep = deps.sleep ?? defaultSleep
        const pollMs = deps.pollMs ?? DEFAULT_POLL_MS
        // 送出到畫完：受整張的時限管
        const draw = async (c: CallCtx): Promise<{ file: { filename: string; subfolder: string; type: string }; seed: number }> => {
          const seed = req.params.seed ?? newSeed()
          const d = profile.defaults
          const tag = tagOf()
          const input: ComfyInput = {
            positive: req.positive, negative: req.negative ?? '', w: req.params.w, h: req.params.h, seed,
            steps: req.params.steps ?? d.steps, cfg: req.params.cfg ?? d.cfg, sampler: req.params.sampler ?? d.sampler, scheduler: req.params.scheduler ?? d.scheduler,
            denoise: req.params.strength ?? 0.7,
            ...(req.chars?.length ? { chars: req.chars } : {}),
            ...(req.init ? { image: `cpp-${tag}-init.png` } : {}),
            ...(req.init && req.mask ? { mask: `cpp-${tag}-mask.png` } : {}),
          }
          // 先用暫定的檔名組一次：缺佔位、JSON 壞了在這裡就說，不用先上傳；也拿來檢查節點與檔名在不在
          const draft: ComfyGraph = buildComfyGraph(profile, input)
          const info = await infoOf(c)
          const problem = info ? describeCheck(checkGraph(draft, info)) : null
          if (problem) throw new AiError('bad_request', problem)

          if (req.init) input.image = await upload(o, req.init, input.image!, c)
          if (req.init && req.mask) input.mask = await upload(o, req.mask, input.mask!, c)
          o.progress?.(0.1)
          const graph = req.init ? buildComfyGraph(profile, input) : draft

          const client = uuid()
          let queued: Queued
          try {
            queued = await step(c, COMFY_STEP_TIMEOUT_MS, '送工作', async (s) => (await json(await call(`${base}/prompt`, { method: 'POST', headers: headersOf(source, { 'content-type': 'application/json' }), body: JSON.stringify({ prompt: graph, client_id: client }) }, s))) as Queued)
          } catch (e) {
            // 送出去了但沒拿到編號就取消或逾時：ComfyUI 可能已經收下
            if (c.signal.aborted || (e instanceof AiError && e.kind === 'timeout')) await cancelRemote({ client }, c)
            throw e
          }
          const id = typeof queued.prompt_id === 'string' ? queued.prompt_id : ''
          if (!id) throw new AiError('bad_request', 'ComfyUI 收了工作但沒給編號。')
          o.progress?.(0.2)

          const polls = Math.max(1, Math.ceil(totalMs / Math.max(1, pollMs)))
          let file: { filename: string; subfolder: string; type: string } | null = null
          try {
            let misses = 0
            for (let i = 0; i < polls && !file; i++) {
              let entry: unknown
              try {
                const hist = await step(c, COMFY_STEP_TIMEOUT_MS, '查進度', async (s) => (await json(await call(`${base}/history/${encodeURIComponent(id)}`, { headers: headersOf(source) }, s))) as Rec)
                entry = hist[id]
                misses = 0
              } catch (e) {
                if (c.signal.aborted || !transient(e)) throw e
                // 查一次斷掉不代表沒在畫：再問同一張。一直問不到才放棄（不重送，原本那一張可能還在畫）
                if (++misses >= QUERY_TRIES) throw new AiError('timeout', `查進度連續 ${misses} 次都失敗，圖可能還在 ComfyUI 裡畫；沒有自動重送。${e.message}`, e.details)
              }
              if (isRec(entry)) {
                const status = isRec(entry.status) ? entry.status : {}
                if (status.status_str === 'error') {
                  const msg = (Array.isArray(status.messages) ? status.messages : []).find((m) => Array.isArray(m) && m[0] === 'execution_error') as unknown[] | undefined
                  throw new AiError('bad_request', explainExecutionError(msg?.[1]))
                }
                file = pickOutput(entry.outputs, profile.mode === 'custom' ? profile.outputNode : '')
                if (!file && status.completed === true) throw new AiError('bad_request', 'ComfyUI 畫完了，但工作流程沒有輸出圖片（要有 SaveImage 或 PreviewImage）。')
              }
              if (file) break
              o.progress?.(Math.min(0.9, 0.2 + i * 0.02))
              await sleep(pollMs, c.signal)
            }
          } catch (e) {
            if (c.signal.aborted) await cancelRemote({ id, client }, c)
            throw e
          }
          if (!file) {
            // 放棄了就停掉：不停掉的話下一張會排在它後面，跟著等太久
            await cancelRemote({ id, client }, c)
            throw new AiError('timeout', tooLong)
          }

          return { file, seed }
        }
        return guarded(async () => {
          const { file, seed } = await withTimeout(totalMs + TIMEOUT_GRACE_MS, o.signal, tooLong, (signal) => draw({ ...outer, signal }))
          // 已經畫好：拿圖不受整張的時限管（只有每一次的上限），快到時限才畫完的圖不丟掉
          const got = await fetchImage(file, outer, sleep, pollMs)
          if (!imageMimeOf(got.bytes)) throw new AiError('bad_request', 'ComfyUI 回來的不是圖片檔（可能是一頁網頁或空的檔），沒有存進圖庫。看一下工作流程的輸出節點與中間的代理。')
          const mime = got.type.startsWith('image/') ? got.type.split(';')[0]!.trim() : imageMimeOf(got.bytes)!
          o.progress?.(1)
          return { data: new Blob([got.bytes as BlobPart], { type: mime }), w: req.params.w, h: req.params.h, seed, mime, bytes: got.bytes.length }
        }, outer)
      },
    }
  }
}

/**
 * history 的 outputs 裡挑一張圖：指定的節點（只有自訂流程；節點有圖才算）→ 有存到 output 的節點裡最後一個 → 最後一個有圖的節點（PreviewImage 的暫存）。
 * 只拿第一個會拿到「第一次採樣」或「修復前」的圖（J4）。
 */
export function pickOutput(outputs: unknown, outputNode = ''): { filename: string; subfolder: string; type: string } | null {
  if (!isRec(outputs)) return null
  type F = { filename: string; subfolder: string; type: string }
  const imagesOf = (node: unknown): F[] => {
    if (!isRec(node) || !Array.isArray(node.images)) return []
    const out: F[] = []
    for (const im of node.images) if (isRec(im) && typeof im.filename === 'string') out.push({ filename: im.filename, subfolder: typeof im.subfolder === 'string' ? im.subfolder : '', type: typeof im.type === 'string' ? im.type : 'output' })
    return out
  }
  const chosen = outputNode ? imagesOf(outputs[outputNode]) : []
  if (chosen.length) return chosen.find((f) => f.type === 'output') ?? chosen[0]!
  const nodes = Object.values(outputs).map(imagesOf).filter((l) => l.length > 0)
  const saved = nodes.filter((l) => l.some((f) => f.type === 'output'))
  const pick = (saved.length ? saved : nodes).at(-1)
  return pick ? (pick.find((f) => f.type === 'output') ?? pick[0]!) : null
}
