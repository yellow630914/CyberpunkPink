// OpenAI 圖片：/images/generations（JSON）與 /images/edits（multipart；圖生圖、參考圖、局部重繪）。只當一般路由（不收成人）。
// 直接用注入的 fetch 打（不經 SDK：不多帶一包程式，也保證每一種錯誤只打一次，重試由引擎的佇列做）。
// 不送負面提示詞與種子（能力表說不支援，引擎已經拿掉）。H5：提示詞照引擎組好的原樣送。
// 送出到拿到圖最多等 5 分鐘（IMAGE_TIMEOUT_MS）；服務回了 2xx 之後讀不出圖的，不讓引擎自動重送（會再收費）。

import { AiError } from '@engine/src'
import type { ImageCaps, ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from '@engine/src'
import { IMAGE_TIMEOUT_MS, afterAccepted, fromBase64, guarded, imageMimeOf, loaded, sendPaid, serviceMessage } from './http'
import { withTimeout } from '../withTimeout'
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
      const outer: CallCtx = { deps, baseUrl: source.baseUrl, secret: source.apiKey, signal: o.signal }
      const auth = { authorization: `Bearer ${source.apiKey ?? ''}` }
      return guarded(() => withTimeout(IMAGE_TIMEOUT_MS, o.signal, `等了 ${IMAGE_TIMEOUT_MS / 60_000} 分鐘，生圖服務還沒把圖回完，當作失敗。請求已經送出去，服務可能照樣畫了、也收了費；沒有自動重送，要再畫請按「重試」。`, async (signal) => {
        const c: CallCtx = { ...outer, signal }
        if (!source.apiKey) throw new AiError('auth', '還沒有填 OpenAI 的金鑰。')
        const dalle = model.startsWith('dall-e')
        const inputs = [...(req.init ? [req.init] : []), ...(req.refs ?? [])]
        let res: Response
        if (inputs.length === 0) {
          res = await sendPaid(`${base}/images/generations`, {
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
          res = await sendPaid(`${base}/images/edits`, { method: 'POST', headers: auth, body: form }, c) // content-type 讓瀏覽器帶 boundary
        }
        const bytes = await afterAccepted(c, '圖多半畫好了，但接收時出錯。', async () => {
          const text = await res.text()
          let json: { data?: Array<{ b64_json?: string; url?: string }> } | null
          try { json = JSON.parse(text) as typeof json } catch {
            throw new AiError('bad_request', '生圖服務回的不是 JSON（網址可能少了 /v1，或這個網址不是生圖服務）。', [text.trim().slice(0, 200)])
          }
          const first = json?.data?.[0]
          if (first?.b64_json) {
            // 有些相容服務在 base64 前面多帶 data:image/…;base64,
            const data = first.b64_json.replace(/^\s*data:[^,]*,/, '')
            return afterAccepted(c, '圖畫好了，但回來的 base64 讀不出來。', async () => fromBase64(data))
          }
          if (first?.url) {
            const url = first.url
            return afterAccepted(c, '圖畫好了，但圖片網址下載不下來（可能被瀏覽器的跨網域規定擋住）。', async () => new Uint8Array(await (await sendPaid(url, { method: 'GET' }, c)).arrayBuffer()))
          }
          const said = serviceMessage(json, source.apiKey)
          throw new AiError('bad_request', said ? `生圖服務沒有回圖。服務商說：${said}` : '生圖服務沒有回圖。', said ? [said] : [])
        })
        const mime = imageMimeOf(bytes)
        if (!mime) throw new AiError('bad_request', '回來的不是圖片檔（可能是一頁網頁或空的回應），沒有存進圖庫。沒有自動重送（服務可能已經收費），要再畫請按「重試」。')
        o.progress?.(1)
        return { data: new Blob([bytes as BlobPart], { type: mime }), w: req.params.w, h: req.params.h, mime, bytes: bytes.length }
      }), outer)
    },
  })
}
