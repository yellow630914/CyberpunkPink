// L7 外殼：假的生圖服務（測試與冒煙用；dev/work/M7-image-core.md 第 1 項）。和真的服務同一個介面：
// 畫一張固定大小的假圖（一個普通物件，不是位元組）；可以照劇本回錯誤、卡住到被取消、等測試放行；記下每一次收到的請求。

import type { AiErrorKind } from '../ai/provider'
import { AiError } from '../ai/provider'
import type { ImageCaps, ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from './types'

export interface FakeImageReply {
  /** 丟一個指定分類的錯誤（rate_limit 可以帶 retryAfterMs） */
  error?: { kind: AiErrorKind; message?: string; retryAfterMs?: number }
  /** 一直不回，直到被取消 */
  hang?: boolean
  /** 等這個 promise 結束才回（測試控制什麼時候畫完） */
  wait?: Promise<unknown>
  /** 圖的大小（位元組）；沒寫是 1000 */
  bytes?: number
}

export type FakeImageScript = FakeImageReply | ((req: ImageRequest) => FakeImageReply)

export interface FakeImageOpts {
  source?: Partial<ImageSource>
  caps?: Partial<ImageCaps>
  /** 依序用的劇本；用完之後每一張都成功 */
  script?: FakeImageScript[]
  /** 記錄送出時間用的時鐘（測試注入的計時） */
  now?: () => number
}

/** 假的服務的能力：什麼都支援、收成人、一次一張。 */
export const FAKE_IMAGE_CAPS: ImageCaps = {
  negative: true, seed: true, steps: { min: 1, max: 50 }, cfg: { min: 1, max: 20 }, samplers: ['euler', 'dpm'], schedulers: ['normal', 'karras'],
  sizes: { min: 256, max: 2048, step: 8 }, img2img: true, inpaint: true, references: 2, multiChar: false, adult: true, promptMode: 'tags',
  maxConcurrent: 1, minIntervalMs: 0,
}

export const FAKE_IMAGE_SOURCE: ImageSource = { name: '假的生圖', provider: 'fake', model: 'fake-image-1' }

export class FakeImageProvider implements ImageProvider {
  readonly source: ImageSource
  readonly caps: ImageCaps
  /** 收到的每一次請求（送出的時間照 now） */
  readonly requests: Array<{ req: ImageRequest; at: number }> = []
  /** 被取消（收到中斷）幾次 */
  aborted = 0
  /** 正在畫的張數、同時最多幾張 */
  active = 0
  peak = 0
  private script: FakeImageScript[]
  private now: () => number

  constructor(opts: FakeImageOpts = {}) {
    this.source = { ...FAKE_IMAGE_SOURCE, ...(opts.source ?? {}) }
    // 來源的 options.caps 可以再蓋一次（同一個工廠建好幾個來源、能力各不相同：測試路由用）
    const own = this.source.options?.caps
    this.caps = { ...FAKE_IMAGE_CAPS, ...(opts.caps ?? {}), ...(own && typeof own === 'object' ? (own as Partial<ImageCaps>) : {}) }
    this.script = [...(opts.script ?? [])]
    this.now = opts.now ?? (() => 0)
  }

  /** 劇本加一筆（測試中途加） */
  push(...entries: FakeImageScript[]): void {
    this.script.push(...entries)
  }

  async render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult> {
    this.requests.push({ req: JSON.parse(JSON.stringify(req)) as ImageRequest, at: this.now() })
    const n = this.requests.length
    const entry = this.script.shift()
    const reply = typeof entry === 'function' ? entry(req) : (entry ?? {})
    this.active++
    this.peak = Math.max(this.peak, this.active)
    try {
      if (o.signal.aborted) throw this.cancel()
      if (reply.hang || reply.wait) {
        await new Promise<void>((resolve, reject) => {
          const onAbort = (): void => reject(this.cancel())
          o.signal.addEventListener('abort', onAbort, { once: true })
          if (reply.wait) reply.wait.then(() => { o.signal.removeEventListener('abort', onAbort); resolve() }, reject)
        })
      }
      if (reply.error) throw new AiError(reply.error.kind, reply.error.message ?? `假的生圖：${reply.error.kind}`, [], { retryAfterMs: reply.error.retryAfterMs })
      o.progress?.(1)
      const bytes = reply.bytes ?? 1000
      return { data: { fake: true, n, w: req.params.w, h: req.params.h }, w: req.params.w, h: req.params.h, seed: req.params.seed ?? n, mime: 'image/png', bytes }
    } finally {
      this.active--
    }
  }

  private cancel(): AiError {
    this.aborted++
    return new AiError('cancel', '取消')
  }
}

/** 假的服務的工廠（GameOptions.imageProviders.fake）：每個來源一個，用同一組選項；拿得到建好的那幾個。 */
export function fakeImageFactory(opts: FakeImageOpts = {}): ImageProviderFactory & { made: FakeImageProvider[] } {
  const made: FakeImageProvider[] = []
  const make = (s: ImageSource): FakeImageProvider => {
    const p = new FakeImageProvider({ ...opts, source: { ...(opts.source ?? {}), ...s } })
    made.push(p)
    return p
  }
  return Object.assign(make, { made })
}
