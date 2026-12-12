// ComfyUI（本機）：上傳底圖與遮罩 → POST /prompt → 輪詢 /history/<id> → GET /view。設定組、能力表、工作流程圖在 comfyProfile.ts，
// 送出前的檢查與錯誤翻譯在 comfyInfo.ts。用注入的 fetch；不重試（重試由引擎的佇列做）。
// H5：提示詞、負面、工作流程、模型名、LoRA 名原樣送，不加不刪、不檢查內容。

import { AiError } from '@engine/src'
import type { ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from '@engine/src'
import { classifyError } from '../providers/errors'
import { ctxOf, failure, guarded, loaded, send } from './http'
import type { CallCtx, ImageDeps } from './http'
import { activeComfyProfile, buildComfyGraph, comfyCaps, comfyOptionsOf, COMFY_DEFAULT_URL } from './comfyProfile'
import type { ComfyGraph, ComfyInput } from './comfyProfile'
import { checkGraph, describeCheck, explainComfyError, explainExecutionError, parseObjectInfo } from './comfyInfo'
import type { ComfyInfo } from './comfyInfo'

export const COMFY_INFO_TTL_MS = 30_000
const DEFAULT_POLL_MS = 1000
const DEFAULT_TIMEOUT_MS = 10 * 60_000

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
  return guarded(async () => parseObjectInfo(await json(await send(`${trimUrl(source.baseUrl)}/object_info`, { method: 'GET', headers: headersOf(source) }, c))), c)
}

interface Queued { prompt_id?: unknown }

export function makeComfy(deps: ImageDeps = {}): ImageProviderFactory {
  return (source: ImageSource): ImageProvider => {
    const profile = activeComfyProfile(comfyOptionsOf(source))
    const caps = comfyCaps(profile)
    const base = trimUrl(source.baseUrl)
    let cached: { at: number; info: ComfyInfo | null } | null = null

    /** 讀 /object_info（30 秒內快取）；伺服器回非 2xx 當作讀不到（null，跳過檢查）；連不上照常丟。 */
    async function infoOf(c: CallCtx): Promise<ComfyInfo | null> {
      if (cached && Date.now() - cached.at < COMFY_INFO_TTL_MS) return cached.info
      let res: Response
      try { res = await fetchOf(c)(`${base}/object_info`, { method: 'GET', headers: headersOf(source), signal: c.signal }) } catch (e) { throw classifyError(e, ctxOf(c)) }
      let info: ComfyInfo | null = null
      // 空的（不是 ComfyUI、或代理回了別的東西）也當作讀不到
      if (res.ok) { try { const parsed = parseObjectInfo(await res.json()); info = Object.keys(parsed.nodes).length > 0 ? parsed : null } catch { info = null } }
      cached = { at: Date.now(), info }
      return info
    }

    async function upload(o: ImageRenderOpts, ref: Parameters<NonNullable<ImageRenderOpts['load']>>[0], filename: string, c: CallCtx): Promise<string> {
      const img = await loaded(o, ref)
      const form = new FormData()
      form.append('image', new Blob([img.bytes as BlobPart], { type: img.mime }), filename)
      form.append('type', 'input')
      form.append('overwrite', 'true')
      const r = (await json(await call(`${base}/upload/image`, { method: 'POST', headers: headersOf(source), body: form }, c))) as Rec
      const name = typeof r.name === 'string' && r.name ? r.name : filename
      return typeof r.subfolder === 'string' && r.subfolder ? `${r.subfolder}/${name}` : name
    }

    /** 取消：只動自己的 prompt。正在跑就 /interrupt，還在排隊就從佇列刪掉。任何失敗都吞掉（取消不能因此失敗）。 */
    async function cancelRemote(id: string, c: CallCtx): Promise<void> {
      const f = fetchOf(c)
      try {
        const q = (await (await f(`${base}/queue`, { headers: headersOf(source) })).json()) as Rec
        const has = (k: string): boolean => Array.isArray(q[k]) && (q[k] as unknown[]).some((e) => Array.isArray(e) && e[1] === id)
        if (has('queue_running')) await f(`${base}/interrupt`, { method: 'POST', headers: headersOf(source) })
        else if (has('queue_pending')) await f(`${base}/queue`, { method: 'POST', headers: headersOf(source, { 'content-type': 'application/json' }), body: JSON.stringify({ delete: [id] }) })
      } catch { /* 取消的善後失敗不算錯 */ }
    }

    return {
      source,
      caps,
      async render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult> {
        const c: CallCtx = { deps, baseUrl: base, secret: source.apiKey, signal: o.signal }
        return guarded(async () => {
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

          const queued = (await json(await call(`${base}/prompt`, { method: 'POST', headers: headersOf(source, { 'content-type': 'application/json' }), body: JSON.stringify({ prompt: graph, client_id: uuid() }) }, c))) as Queued
          const id = typeof queued.prompt_id === 'string' ? queued.prompt_id : ''
          if (!id) throw new AiError('bad_request', 'ComfyUI 收了工作但沒給編號。')
          o.progress?.(0.2)

          const sleep = deps.sleep ?? defaultSleep
          const pollMs = deps.pollMs ?? DEFAULT_POLL_MS
          const polls = Math.max(1, Math.ceil((deps.timeoutMs ?? DEFAULT_TIMEOUT_MS) / Math.max(1, pollMs)))
          let file: { filename: string; subfolder: string; type: string } | null = null
          try {
            for (let i = 0; i < polls && !file; i++) {
              const hist = (await json(await call(`${base}/history/${encodeURIComponent(id)}`, { headers: headersOf(source) }, c))) as Rec
              const entry = hist[id]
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
              await sleep(pollMs, o.signal)
            }
          } catch (e) {
            if (o.signal.aborted) await cancelRemote(id, c)
            throw e
          }
          if (!file) throw new AiError('timeout', `等了太久，ComfyUI 還沒畫完（超過 ${Math.round((deps.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 60_000)} 分鐘）。圖可能還在 ComfyUI 的佇列裡。`)

          const q = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type })
          const view = await call(`${base}/view?${q.toString()}`, { headers: headersOf(source) }, c)
          const bytes = new Uint8Array(await view.arrayBuffer())
          const ct = view.headers.get('content-type') ?? ''
          const mime = ct.startsWith('image/') ? ct.split(';')[0]!.trim() : 'image/png'
          o.progress?.(1)
          return { data: new Blob([bytes as BlobPart], { type: mime }), w: req.params.w, h: req.params.h, seed, mime, bytes: bytes.length }
        }, c)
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
