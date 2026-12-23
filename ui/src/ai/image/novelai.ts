// NovelAI（V4.5）：POST /ai/generate-image，回一個壓縮檔（裡面一張 PNG）。文生圖、圖生圖（img2img）、局部重繪（infill，專用模型）、
// V4 的分人物描述（每人一段、中心點）。能力表照 PROMPTS 10.4。
// H5：提示詞照引擎組好的原樣送，不另外加、不另外刪詞。
// 送出到拿到圖最多等 5 分鐘（IMAGE_TIMEOUT_MS）；服務回了 2xx 之後讀不出圖的，不讓引擎自動重送（會再扣點）。

import { AiError } from '@engine/src'
import type { ImageCaps, ImageProvider, ImageProviderFactory, ImageRenderOpts, ImageRequest, ImageResult, ImageSource } from '@engine/src'
import { IMAGE_TIMEOUT_MS, afterAccepted, guarded, imageMimeOf, isPng, loaded, sendPaid, serviceMessage, toBase64 } from './http'
import { withTimeout } from '../withTimeout'
import type { CallCtx, ImageDeps } from './http'
import { firstFileOfZip } from './zip'
import { extraParamsOf } from './sources'

export const NOVELAI_DEFAULT_URL = 'https://image.novelai.net'
export const NOVELAI_DEFAULT_MODEL = 'nai-diffusion-4-5-full'

export const NOVELAI_CAPS: ImageCaps = {
  negative: true,
  seed: true,
  steps: { min: 1, max: 50 },
  cfg: { min: 0, max: 10 },
  samplers: ['k_euler', 'k_euler_ancestral', 'k_dpmpp_2s_ancestral', 'k_dpmpp_2m', 'k_dpmpp_sde', 'k_dpmpp_2m_sde', 'ddim_v3'],
  schedulers: ['karras', 'native', 'exponential', 'polyexponential'],
  sizes: { fixed: [{ w: 832, h: 1216 }, { w: 1216, h: 832 }, { w: 1024, h: 1024 }, { w: 512, h: 768 }, { w: 768, h: 512 }] },
  img2img: true,
  inpaint: true,
  references: 0,
  multiChar: true,
  adult: true,
  promptMode: 'tags',
  maxConcurrent: 1,
  minIntervalMs: 0,
}

type Rec = Record<string, unknown>

/** 組請求本文（純函式；底圖與遮罩已經是 base64）。 */
export function buildNovelAiBody(source: ImageSource, req: ImageRequest, seed: number, img?: { image: string; mask?: string }): Rec {
  const p = req.params
  const negative = req.negative ?? ''
  const chars = req.chars ?? []
  const captions = (text: (c: (typeof chars)[number]) => string) => chars.map((c) => ({ char_caption: text(c), centers: [c.center ?? { x: 0.5, y: 0.5 }] }))
  const base = source.model ?? NOVELAI_DEFAULT_MODEL
  const action = img?.mask ? 'infill' : img ? 'img2img' : 'generate'
  const parameters: Rec = {
    params_version: 3,
    width: p.w, height: p.h,
    scale: p.cfg ?? 5, steps: p.steps ?? 28, sampler: p.sampler ?? 'k_euler_ancestral', noise_schedule: p.scheduler ?? 'karras',
    seed, n_samples: 1,
    ucPreset: 0, qualityToggle: false, dynamic_thresholding: false, legacy: false, legacy_v3_extend: false, cfg_rescale: 0, add_original_image: true,
    negative_prompt: negative,
    v4_prompt: { caption: { base_caption: req.positive, char_captions: captions((c) => c.prompt) }, use_coords: chars.some((c) => c.center !== undefined), use_order: true },
    v4_negative_prompt: { caption: { base_caption: negative, char_captions: captions(() => '') }, legacy_uc: false },
  }
  if (img) {
    parameters.image = img.image
    parameters.strength = p.strength ?? 0.7
    parameters.noise = 0
    parameters.extra_noise_seed = seed
    if (img.mask) parameters.mask = img.mask
  }
  // 額外參數（I7）：設定頁填的 JSON 物件原樣併進 parameters
  const extra = extraParamsOf(source)
  if (extra) Object.assign(parameters, extra)
  const model = action === 'infill' && !base.endsWith('-inpainting') ? `${base}-inpainting` : base
  return { input: req.positive, model, action, parameters }
}

/**
 * 沒給種子時（重畫、圖生圖：引擎刻意拿掉種子要一張新的）由這裡挑一個 32 位元的新種子，回報在結果裡。
 * 用 crypto.getRandomValues，不用 Math 的亂數：這個數字送到外面的服務、記在圖的版本上，不進遊戲狀態。
 */
function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!
}

export function makeNovelAi(deps: ImageDeps = {}): ImageProviderFactory {
  return (source: ImageSource): ImageProvider => ({
    source,
    caps: NOVELAI_CAPS,
    async render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult> {
      const base = (source.baseUrl ?? NOVELAI_DEFAULT_URL).replace(/\/+$/, '')
      const outer: CallCtx = { deps, baseUrl: source.baseUrl, secret: source.apiKey, signal: o.signal }
      return guarded(() => withTimeout(IMAGE_TIMEOUT_MS, o.signal, `等了 ${IMAGE_TIMEOUT_MS / 60_000} 分鐘，NovelAI 還沒把圖回完，當作失敗。請求已經送出去，服務可能照樣畫了、也扣了點數；沒有自動重送，要再畫請按「重試」。`, async (signal) => {
        const c: CallCtx = { ...outer, signal }
        if (!source.apiKey) throw new AiError('auth', '還沒有填 NovelAI 的金鑰。')
        const seed = req.params.seed ?? newSeed()
        let img: { image: string; mask?: string } | undefined
        if (req.init) {
          img = { image: toBase64((await loaded(o, req.init)).bytes) }
          if (req.mask) img.mask = toBase64((await loaded(o, req.mask)).bytes)
        }
        const res = await sendPaid(`${base}/ai/generate-image`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${source.apiKey}`, accept: 'application/zip' },
          body: JSON.stringify(buildNovelAiBody(source, req, seed, img)),
        }, c)
        const data = await afterAccepted(c, '圖多半畫好了，但回來的檔案讀不出來。', async () => {
          const body = new Uint8Array(await res.arrayBuffer())
          if (isPng(body)) return body
          if (body[0] === 0x7b) {
            // 用 200 回 { error } 的轉接服務：把原話帶出來
            let json: { error?: unknown } | null
            try { json = JSON.parse(new TextDecoder().decode(body)) as typeof json } catch { json = null }
            const said = json?.error ? serviceMessage(json, source.apiKey) : undefined
            if (said) throw new AiError('bad_request', `生圖服務沒有回圖。服務商說：${said}`, [said])
          }
          return firstFileOfZip(body)
        })
        const mime = imageMimeOf(data)
        if (!mime) throw new AiError('bad_request', '回來的不是圖片檔，沒有存進圖庫。沒有自動重送（服務可能已經收費），要再畫請按「重試」。')
        o.progress?.(1)
        return { data: new Blob([data as BlobPart], { type: mime }), w: req.params.w, h: req.params.h, seed, mime, bytes: data.length }
      }), outer)
    },
  })
}
