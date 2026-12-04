// ComfyUI 的設定組（M7-image-comfy）：型別與清理、能力表照設定組算、組工作流程圖、設定組的清單操作。
// 存在 ImageSource.options（引擎不解讀，只限制總大小）。H5：提示詞、工作流程、模型名原樣用，這裡沒有任何內容檢查。

import { AiError } from '@engine/src'
import type { ImageCaps, ImageSource } from '@engine/src'

export const COMFY_DEFAULT_URL = 'http://127.0.0.1:8188'
export const MAX_COMFY_PROFILES = 12
export const MAX_COMFY_LORAS = 16
export const MAX_WORKFLOW_CHARS = 200_000

export const COMFY_MODES = ['checkpoint', 'unet', 'custom'] as const
export type ComfyMode = (typeof COMFY_MODES)[number]
export const COMFY_MODE_NAME: Record<ComfyMode, string> = { checkpoint: 'Checkpoint', unet: 'UNet 分開載入', custom: '自訂工作流程' }

/** 自訂流程可以用的佔位（寫在 JSON 的字串值裡，前後各一個 %）。 */
export const COMFY_PLACEHOLDERS = ['prompt', 'negative', 'width', 'height', 'seed', 'steps', 'scale', 'sampler', 'scheduler', 'model', 'image', 'mask', 'denoise'] as const
export type ComfyPlaceholder = (typeof COMFY_PLACEHOLDERS)[number]

export const COMFY_SAMPLERS = ['euler', 'euler_cfg_pp', 'euler_ancestral', 'euler_ancestral_cfg_pp', 'heun', 'heunpp2', 'dpm_2', 'dpm_2_ancestral', 'lms', 'dpm_fast', 'dpm_adaptive', 'dpmpp_2s_ancestral', 'dpmpp_sde', 'dpmpp_sde_gpu', 'dpmpp_2m', 'dpmpp_2m_cfg_pp', 'dpmpp_2m_sde', 'dpmpp_2m_sde_gpu', 'dpmpp_3m_sde', 'dpmpp_3m_sde_gpu', 'ddpm', 'lcm', 'ipndm', 'ipndm_v', 'deis', 'ddim', 'uni_pc', 'uni_pc_bh2']
export const COMFY_SCHEDULERS = ['simple', 'sgm_uniform', 'karras', 'exponential', 'ddim_uniform', 'beta', 'normal', 'linear_quadratic', 'kl_optimal']
export const COMFY_UPSCALE_METHODS = ['nearest-exact', 'bilinear', 'area', 'bicubic', 'bislerp']

export interface ComfyLora { name: string; strength: number; on: boolean }
export interface ComfyHires { on: boolean; scale: number; steps: number; denoise: number; method: string }
export interface ComfyDefaults { steps: number; cfg: number; sampler: string; scheduler: string }

export interface ComfyProfile {
  name: string
  mode: ComfyMode
  /** Checkpoint 模式 */
  checkpoint: string
  /** UNet 分開載入：模型、精度、文字編碼器（第二個可空）、文字編碼器的種類、VAE */
  unet: string
  weightDtype: string
  clip: string
  clip2: string
  clipType: string
  vae: string
  loras: ComfyLora[]
  hires: ComfyHires
  defaults: ComfyDefaults
  /** 自訂流程（API 格式的 JSON 文字） */
  workflow: string
  /** 自訂流程的 %model%；沒填用 checkpoint */
  model: string
}

export interface ComfyOptions { profiles: ComfyProfile[]; active: string }

export const defaultComfyProfile = (name = '設定組 1'): ComfyProfile => ({
  name, mode: 'checkpoint', checkpoint: '', unet: '', weightDtype: 'default', clip: '', clip2: '', clipType: 'stable_diffusion', vae: '',
  loras: [], hires: { on: false, scale: 1.5, steps: 15, denoise: 0.5, method: 'nearest-exact' },
  defaults: { steps: 28, cfg: 6, sampler: 'euler_ancestral', scheduler: 'normal' }, workflow: '', model: '',
})

// ---- 清理（存下來與讀回來都過一次）----

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v.trim() : d)
const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

/** 清一組設定組：缺的欄位補預設、數字夾進範圍、字串去頭尾空白。名字空的回 null。 */
export function sanitizeComfyProfile(raw: unknown): ComfyProfile | null {
  if (!isRec(raw)) return null
  const name = str(raw.name)
  if (!name) return null
  const d = defaultComfyProfile(name)
  const h = isRec(raw.hires) ? raw.hires : {}
  const df = isRec(raw.defaults) ? raw.defaults : {}
  const loras: ComfyLora[] = []
  for (const l of Array.isArray(raw.loras) ? raw.loras : []) {
    if (loras.length >= MAX_COMFY_LORAS) break
    if (!isRec(l) || !str(l.name)) continue
    loras.push({ name: str(l.name), strength: num(l.strength, 1, -4, 4), on: l.on !== false })
  }
  return {
    name,
    mode: (COMFY_MODES as readonly unknown[]).includes(raw.mode) ? (raw.mode as ComfyMode) : d.mode,
    checkpoint: str(raw.checkpoint), unet: str(raw.unet), weightDtype: str(raw.weightDtype, d.weightDtype) || d.weightDtype,
    clip: str(raw.clip), clip2: str(raw.clip2), clipType: str(raw.clipType, d.clipType) || d.clipType, vae: str(raw.vae),
    loras,
    hires: { on: h.on === true, scale: num(h.scale, d.hires.scale, 1, 4), steps: Math.round(num(h.steps, d.hires.steps, 1, 150)), denoise: num(h.denoise, d.hires.denoise, 0, 1), method: str(h.method, d.hires.method) || d.hires.method },
    defaults: { steps: Math.round(num(df.steps, d.defaults.steps, 1, 150)), cfg: num(df.cfg, d.defaults.cfg, 0, 30), sampler: str(df.sampler, d.defaults.sampler) || d.defaults.sampler, scheduler: str(df.scheduler, d.defaults.scheduler) || d.defaults.scheduler },
    workflow: typeof raw.workflow === 'string' && raw.workflow.length <= MAX_WORKFLOW_CHARS ? raw.workflow : '',
    model: str(raw.model),
  }
}

/** 清整份 options：名字重複的後者丟掉、最多 12 組；一組都沒有給一組預設的；active 不在清單裡用第一組。 */
export function sanitizeComfyOptions(raw: unknown): ComfyOptions {
  const profiles: ComfyProfile[] = []
  const src = isRec(raw) && Array.isArray(raw.profiles) ? raw.profiles : []
  for (const p of src) {
    if (profiles.length >= MAX_COMFY_PROFILES) break
    const c = sanitizeComfyProfile(p)
    if (c && !profiles.some((x) => x.name === c.name)) profiles.push(c)
  }
  if (profiles.length === 0) profiles.push(defaultComfyProfile())
  const active = isRec(raw) && typeof raw.active === 'string' && profiles.some((p) => p.name === raw.active) ? raw.active : profiles[0]!.name
  return { profiles, active }
}

export const comfyOptionsOf = (source: Pick<ImageSource, 'options'>): ComfyOptions => sanitizeComfyOptions(source.options)
export const activeComfyProfile = (o: ComfyOptions): ComfyProfile => o.profiles.find((p) => p.name === o.active) ?? o.profiles[0]!

// ---- 設定組的清單操作（設定頁用；都回新的 options，不改原本的）----

export interface ComfyOpResult { options: ComfyOptions; error: string | null }
const fail = (options: ComfyOptions, error: string): ComfyOpResult => ({ options, error })

export function uniqueProfileName(o: ComfyOptions, base = '設定組'): string {
  for (let i = o.profiles.length + 1; ; i++) if (!o.profiles.some((p) => p.name === `${base} ${i}`)) return `${base} ${i}`
}

export function addComfyProfile(o: ComfyOptions, profile?: ComfyProfile): ComfyOpResult {
  if (o.profiles.length >= MAX_COMFY_PROFILES) return fail(o, `最多 ${MAX_COMFY_PROFILES} 組設定組。`)
  const p = profile ? sanitizeComfyProfile(profile) : defaultComfyProfile(uniqueProfileName(o))
  if (!p) return fail(o, '設定組要有名字。')
  if (o.profiles.some((x) => x.name === p.name)) p.name = uniqueProfileName(o, p.name)
  return { options: { profiles: [...o.profiles, p], active: p.name }, error: null }
}

export const duplicateComfyProfile = (o: ComfyOptions, name: string): ComfyOpResult => {
  const p = o.profiles.find((x) => x.name === name)
  return p ? addComfyProfile(o, { ...structuredClone(p), name: uniqueProfileName(o, `${p.name} 複本`) }) : fail(o, `找不到「${name}」這組設定組。`)
}

export function removeComfyProfile(o: ComfyOptions, name: string): ComfyOpResult {
  if (o.profiles.length <= 1) return fail(o, '至少要留一組設定組。')
  const profiles = o.profiles.filter((p) => p.name !== name)
  return { options: { profiles, active: o.active === name || !profiles.some((p) => p.name === o.active) ? profiles[0]!.name : o.active }, error: null }
}

export function renameComfyProfile(o: ComfyOptions, name: string, to: string): ComfyOpResult {
  const next = to.trim()
  if (!next) return fail(o, '設定組要有名字。')
  if (next === name) return { options: o, error: null }
  if (o.profiles.some((p) => p.name === next)) return fail(o, `已經有叫「${next}」的設定組。`)
  if (!o.profiles.some((p) => p.name === name)) return fail(o, `找不到「${name}」這組設定組。`)
  return { options: { profiles: o.profiles.map((p) => (p.name === name ? { ...p, name: next } : p)), active: o.active === name ? next : o.active }, error: null }
}

export function patchComfyProfile(o: ComfyOptions, name: string, change: Partial<Omit<ComfyProfile, 'name'>>): ComfyOptions {
  return { ...o, profiles: o.profiles.map((p) => (p.name === name ? (sanitizeComfyProfile({ ...p, ...change }) ?? p) : p)) }
}

export const selectComfyProfile = (o: ComfyOptions, name: string): ComfyOptions => (o.profiles.some((p) => p.name === name) ? { ...o, active: name } : o)

// ---- 佔位 ----

const PH_RE = /%([a-z]+)%/g

/** 工作流程文字裡用到哪些佔位（只認清單裡的十三個）。 */
export function placeholdersIn(text: string): Set<ComfyPlaceholder> {
  const out = new Set<ComfyPlaceholder>()
  for (const m of text.matchAll(PH_RE)) if ((COMFY_PLACEHOLDERS as readonly string[]).includes(m[1]!)) out.add(m[1] as ComfyPlaceholder)
  return out
}

export type ComfyGraphNode = { class_type: string; inputs: Record<string, unknown>; _meta?: Record<string, unknown> }
export type ComfyGraph = Record<string, ComfyGraphNode>

const bad = (msg: string): AiError => new AiError('bad_request', msg)

/** 字串外面的 %name% 補上引號（掃一遍，記得現在在不在字串裡，字串裡的文字不動）。 */
function quoteBarePlaceholders(text: string): string {
  let out = ''
  let inStr = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (inStr) {
      out += ch
      if (ch === '\\') out += text[++i] ?? ''
      else if (ch === '"') inStr = false
    } else if (ch === '"') { inStr = true; out += ch }
    else if (ch === '%') {
      const m = /^%[a-z]+%/.exec(text.slice(i))
      if (m) { out += `"${m[0]}"`; i += m[0].length - 1 } else out += ch
    } else out += ch
  }
  return out
}

/** 把自訂流程的文字解成圖。不是合法 JSON、是編輯器格式（不是 API 格式）都說清楚。沒加引號的佔位先補上引號。 */
export function parseWorkflow(text: string): ComfyGraph {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    // 沒加引號的佔位（"width": %width%）：只在原本讀不進來時才補引號，而且只補字串外面的
    try { raw = JSON.parse(quoteBarePlaceholders(text)) } catch { throw bad(`自訂工作流程不是合法的 JSON：${(e as Error).message}`) }
  }
  if (!isRec(raw)) throw bad('自訂工作流程要是一個物件（API 格式）。')
  if (Array.isArray(raw.nodes) && raw.links !== undefined) throw bad('這是 ComfyUI 編輯器存的格式，不是 API 格式。請在 ComfyUI 開「開發者模式」，用「儲存（API 格式）」匯出。')
  const graph: ComfyGraph = {}
  for (const [id, n] of Object.entries(raw)) if (isRec(n) && typeof n.class_type === 'string' && isRec(n.inputs)) graph[id] = n as unknown as ComfyGraphNode
  if (Object.keys(graph).length === 0) throw bad('自訂工作流程裡找不到節點（每個節點要有 class_type 與 inputs）。')
  return graph
}

export interface ComfyInput {
  positive: string
  negative: string
  w: number
  h: number
  seed: number
  steps: number
  cfg: number
  sampler: string
  scheduler: string
  denoise: number
  /** 上傳後的檔名（含子資料夾） */
  image?: string
  mask?: string
}

/** 自訂流程：把佔位換成值。整個值剛好是佔位時保持原本的型別；夾在字串中間時換成文字。 */
export function fillWorkflow(profile: ComfyProfile, input: ComfyInput): ComfyGraph {
  const need = placeholdersIn(profile.workflow)
  if (need.has('image') && input.image === undefined) throw bad('這個工作流程要用底圖（%image%），但這一張沒有底圖。想兩種都做，可以另存一組沒有 %image% 的設定組。')
  if (need.has('mask') && input.mask === undefined) throw bad('這個工作流程要用遮罩（%mask%），但這一張沒有遮罩。')
  const values: Record<ComfyPlaceholder, string | number> = {
    prompt: input.positive, negative: input.negative, width: input.w, height: input.h, seed: input.seed, steps: input.steps, scale: input.cfg,
    sampler: input.sampler, scheduler: input.scheduler, model: profile.model || profile.checkpoint, image: input.image ?? '', mask: input.mask ?? '', denoise: input.denoise,
  }
  const sub = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const whole = /^%([a-z]+)%$/.exec(v)
      if (whole && whole[1]! in values) return values[whole[1] as ComfyPlaceholder]
      return v.replace(PH_RE, (m, k: string) => (k in values ? String(values[k as ComfyPlaceholder]) : m))
    }
    if (Array.isArray(v)) return v.map(sub)
    if (isRec(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)]))
    return v
  }
  return sub(parseWorkflow(profile.workflow)) as ComfyGraph
}

// ---- 能力表 ----

const withDefault = (list: string[], v: string): string[] => (list.includes(v) ? list : [...list, v])

/** 自訂流程裡寫死的尺寸（找到唯一一種 EmptyLatentImage 的字面值才算）。 */
export function literalSize(text: string): { w: number; h: number } | null {
  let g: ComfyGraph
  try { g = parseWorkflow(text) } catch { return null }
  const sizes = Object.values(g).filter((n) => /Empty.*Latent/i.test(n.class_type) && typeof n.inputs.width === 'number' && typeof n.inputs.height === 'number')
  return sizes.length === 1 ? { w: sizes[0]!.inputs.width as number, h: sizes[0]!.inputs.height as number } : null
}

/** 能力表照設定組算（PROMPTS 10.4）。 */
export function comfyCaps(p: ComfyProfile): ImageCaps {
  const base = { references: 0, multiChar: false, adult: true, promptMode: 'tags', maxConcurrent: 1, minIntervalMs: 0 } as const
  if (p.mode !== 'custom') {
    return {
      ...base, negative: true, seed: true, steps: { min: 1, max: 150 }, cfg: { min: 0, max: 30 },
      samplers: withDefault(COMFY_SAMPLERS, p.defaults.sampler), schedulers: withDefault(COMFY_SCHEDULERS, p.defaults.scheduler),
      sizes: { min: 64, max: 4096, step: 8 }, img2img: true, inpaint: true,
    }
  }
  const has = placeholdersIn(p.workflow)
  const caps: ImageCaps = {
    ...base, negative: has.has('negative'), seed: has.has('seed'), sizes: { min: 64, max: 4096, step: 8 }, img2img: has.has('image'), inpaint: has.has('mask'),
  }
  if (has.has('steps')) caps.steps = { min: 1, max: 150 }
  if (has.has('scale')) caps.cfg = { min: 0, max: 30 }
  if (has.has('sampler')) caps.samplers = withDefault(COMFY_SAMPLERS, p.defaults.sampler)
  if (has.has('scheduler')) caps.schedulers = withDefault(COMFY_SCHEDULERS, p.defaults.scheduler)
  if (!(has.has('width') && has.has('height'))) {
    const lit = literalSize(p.workflow)
    if (lit) caps.sizes = { fixed: [lit] }
  }
  return caps
}

// ---- 內建兩種模式的圖 ----

type Link = [string, number]

/** Checkpoint 或 UNet 分開載入。圖生圖與局部重繪看有沒有 image、mask；高解析修復只用在文生圖。 */
export function buildComfyGraph(p: ComfyProfile, input: ComfyInput): ComfyGraph {
  if (p.mode === 'custom') return fillWorkflow(p, input)
  const g: ComfyGraph = {}
  let n = 0
  const add = (class_type: string, inputs: Record<string, unknown>): string => { const id = String(++n); g[id] = { class_type, inputs }; return id }

  let model: Link, clip: Link, vae: Link
  if (p.mode === 'checkpoint') {
    const ck = add('CheckpointLoaderSimple', { ckpt_name: p.checkpoint })
    model = [ck, 0]; clip = [ck, 1]; vae = [ck, 2]
  } else {
    const un = add('UNETLoader', { unet_name: p.unet, weight_dtype: p.weightDtype })
    const cl = p.clip2 ? add('DualCLIPLoader', { clip_name1: p.clip, clip_name2: p.clip2, type: p.clipType }) : add('CLIPLoader', { clip_name: p.clip, type: p.clipType })
    const vl = add('VAELoader', { vae_name: p.vae })
    model = [un, 0]; clip = [cl, 0]; vae = [vl, 0]
  }
  for (const l of p.loras) {
    if (!l.on) continue
    const id = add('LoraLoader', { model, clip, lora_name: l.name, strength_model: l.strength, strength_clip: l.strength })
    model = [id, 0]; clip = [id, 1]
  }
  const pos = add('CLIPTextEncode', { text: input.positive, clip })
  const neg = add('CLIPTextEncode', { text: input.negative, clip })

  const scaled = (file: string): string => {
    const load = add('LoadImage', { image: file })
    return add('ImageScale', { image: [load, 0], upscale_method: 'lanczos', width: input.w, height: input.h, crop: 'disabled' })
  }
  let latent: Link
  let denoise = 1
  const img2img = input.image !== undefined
  if (img2img) {
    const enc = add('VAEEncode', { pixels: [scaled(input.image!), 0], vae })
    latent = [enc, 0]
    denoise = input.denoise
    if (input.mask !== undefined) {
      const m = add('ImageToMask', { image: [scaled(input.mask), 0], channel: 'red' })
      latent = [add('SetLatentNoiseMask', { samples: latent, mask: [m, 0] }), 0]
    }
  } else {
    latent = [add('EmptyLatentImage', { width: input.w, height: input.h, batch_size: 1 }), 0]
  }
  const sampler = (samples: Link, steps: number, d: number): string => add('KSampler', {
    model, seed: input.seed, steps, cfg: input.cfg, sampler_name: input.sampler, scheduler: input.scheduler, positive: [pos, 0], negative: [neg, 0], latent_image: samples, denoise: d,
  })
  let out = sampler(latent, input.steps, denoise)
  if (!img2img && p.hires.on) {
    const up = add('LatentUpscaleBy', { samples: [out, 0], upscale_method: p.hires.method, scale_by: p.hires.scale })
    out = sampler([up, 0], p.hires.steps, p.hires.denoise)
  }
  const dec = add('VAEDecode', { samples: [out, 0], vae })
  add('PreviewImage', { images: [dec, 0] })
  return g
}

/** 沒有 /object_info 時，設定組缺什麼欄位還沒填（給設定頁提醒；自訂流程看 JSON 讀不讀得進來）。 */
export function profileProblems(p: ComfyProfile): string[] {
  const out: string[] = []
  if (p.mode === 'checkpoint' && !p.checkpoint) out.push('還沒選 checkpoint。')
  if (p.mode === 'unet') {
    if (!p.unet) out.push('還沒選 UNet 模型。')
    if (!p.clip) out.push('還沒選文字編碼器。')
    if (!p.vae) out.push('還沒選 VAE。')
  }
  if (p.mode === 'custom') {
    if (!p.workflow.trim()) out.push('還沒貼上工作流程。')
    else { try { parseWorkflow(p.workflow) } catch (e) { out.push((e as Error).message) } }
  }
  return out
}
