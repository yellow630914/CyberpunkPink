// OpenAI 圖片：/images/generations（JSON）與 /images/edits（multipart；圖生圖、參考圖、局部重繪）。只當一般路由（不收成人）。
// 直接用注入的 fetch 打（不經 SDK：不多帶一包程式，也保證每一種錯誤只打一次，重試由引擎的佇列做）。
// 不送負面提示詞與種子（能力表說不支援，引擎已經拿掉）。H5：提示詞照引擎組好的原樣送。

import { AiError } from '@engine/src'
import type { ImageCaps, ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from '@engine/src'
import { fromBase64, guarded, loaded, send } from './http'
import type { CallCtx, ImageDeps } from './http'
import { canvasMaskConverter } from './mask'
import { extraParamsOf } from './sources'

export const OPENAI_IMAGE_DEFAULT_URL = 'https://api.openai.com/v1'
export const OPENAI_IMAGE_DEFAULT_MODEL = 'gpt-image-1'

export const OPENAI_IMAGE_CAPS: ImageCaps = {
  negative: false,
  seed: false,
  sizes: { fixed: [{ w: 1024, h: 1024 }, { w: 1024, h: 1536 }, { w: 1536, h: 1024 }] },
  img2img: true,
  inpaint: true,
  references: 4,
  multiChar: false,
  adult: false,
  promptMode: 'sentence',
  maxConcurrent: 2,
  minIntervalMs: 0,
}

export function makeOpenAiImage(deps: ImageDeps = {}): ImageProviderFactory {
  return (source: ImageSource): ImageProvider => ({
    source,
    caps: OPENAI_IMAGE_CAPS,
    async render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult> {
      const base = (source.baseUrl ?? OPENAI_IMAGE_DEFAULT_URL).replace(/\/+$/, '')
      const model = source.model ?? OPENAI_IMAGE_DEFAULT_MODEL
      const size = `${req.params.w}x${req.params.h}`
      const c: CallCtx = { deps, baseUrl: source.baseUrl, secret: source.apiKey, signal: o.signal }
      const auth = { authorization: `Bearer ${source.apiKey ?? ''}` }
      return guarded(async () => {
        if (!source.apiKey) throw new AiError('auth', '還沒有填 OpenAI 的金鑰。')
        const dalle = model.startsWith('dall-e')
        const inputs = [...(req.init ? [req.init] : []), ...(req.refs ?? [])]
        let res: Response
        if (inputs.length === 0) {
          res = await send(`${base}/images/generations`, {
            method: 'POST', headers: { 'content-type': 'application/json', ...auth },
            body: JSON.stringify({ model, prompt: req.positive, size, n: 1, ...(dalle ? { response_format: 'b64_json' } : {}), ...(extraParamsOf(source) ?? {}) }),
          }, c)
        } else {
          const form = new FormData()
          form.append('model', model)
          form.append('prompt', req.positive)
          form.append('size', size)
          form.append('n', '1')
          for (const [k, v] of Object.entries(extraParamsOf(source) ?? {})) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') form.append(k, String(v))
          let i = 0
          for (const ref of inputs) {
            const img = await loaded(o, ref)
            form.append('image[]', new Blob([img.bytes as BlobPart], { type: img.mime }), `image-${i++}.png`)
          }
          if (req.mask) {
            // 遮罩約定是「白色是要重畫的地方」；OpenAI 要「透明的地方重畫」，在這裡轉
            const raw = await loaded(o, req.mask)
            const m = await (deps.convertMask ?? canvasMaskConverter)(raw.bytes, raw.mime).catch((e: unknown) => { throw new AiError('bad_request', e instanceof Error ? e.message : '遮罩轉換失敗。') })
            form.append('mask', new Blob([m.bytes as BlobPart], { type: m.mime }), 'mask.png')
          }
          res = await send(`${base}/images/edits`, { method: 'POST', headers: auth, body: form }, c) // content-type 讓瀏覽器帶 boundary
        }
        const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> }
        const first = json.data?.[0]
        let bytes: Uint8Array
        if (first?.b64_json) bytes = fromBase64(first.b64_json)
        else if (first?.url) bytes = new Uint8Array(await (await send(first.url, { method: 'GET' }, c)).arrayBuffer())
        else throw new AiError('bad_request', '生圖服務沒有回圖。')
        o.progress?.(1)
        return { data: new Blob([bytes as BlobPart], { type: 'image/png' }), w: req.params.w, h: req.params.h, mime: 'image/png', bytes: bytes.length }
      }, c)
    },
  })
}
