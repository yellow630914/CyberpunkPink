// ComfyUI 的設定組（M7-image-comfy）：型別與清理、能力表照設定組算、組工作流程圖、設定組的清單操作。
// 存在 ImageSource.options（引擎不解讀，只限制總大小）。H5：提示詞、工作流程、模型名原樣用，這裡沒有任何內容檢查。

import { AiError } from '@engine/src'
import type { ImageCaps, ImageChar, ImageSource } from '@engine/src'
import { defaultLayout, enlargedCanvas, mossLayoutJson } from './mossLayout'

export const COMFY_DEFAULT_URL = 'http://127.0.0.1:8188'
export const MAX_COMFY_PROFILES = 12
export const MAX_COMFY_LORAS = 16
export const MAX_WORKFLOW_CHARS = 200_000
/** 固定前綴、負面、LoRA 觸發詞的長度上限（字元）；輸出節點編號的上限 */
export const MAX_COMFY_TEXT = 2000
export const MAX_COMFY_TRIGGER = 300
export const MAX_COMFY_OUTPUT_NODE = 64
/** 設定組自己的尺寸（寬高）的範圍；0 是沒設，照遊戲的尺寸 */
export const COMFY_SIZE_MIN = 64
export const COMFY_SIZE_MAX = 4096

export const COMFY_MODES = ['checkpoint', 'unet', 'moss', 'custom'] as const
export type ComfyMode = (typeof COMFY_MODES)[number]
export const COMFY_MODE_NAME: Record<ComfyMode, string> = { checkpoint: 'Checkpoint', unet: 'UNet 分開載入', moss: 'MOSS-Image', custom: '自訂工作流程' }
/** 模式的一句說明（設定頁） */
export const COMFY_MODE_NOTE: Record<ComfyMode, string> = {
  checkpoint: '一個檔案就包含模型、文字編碼器與 VAE（SD1.5、SDXL……）。',
  unet: '模型、文字編碼器、VAE 分開載入（Flux、Qwen-Image……）。',
  moss: 'MOSS-Image（UNet＋qwen 文字編碼器＋flux2 VAE）：提示詞是版面 JSON，每個框佔畫面的百分比由 AI 寫，座標由程式依畫布換算；LoRA 只接模型。',
  custom: '貼上自己的工作流程（API 格式），可以用任何節點與外掛。',
}

/** 自訂流程可以用的佔位（寫在 JSON 的字串值裡，前後各一個 %）。 */
export const COMFY_PLACEHOLDERS = ['prompt', 'negative', 'width', 'height', 'seed', 'steps', 'scale', 'sampler', 'scheduler', 'model', 'image', 'mask', 'denoise'] as const
export type ComfyPlaceholder = (typeof COMFY_PLACEHOLDERS)[number]

export const COMFY_SAMPLERS = ['euler', 'euler_cfg_pp', 'euler_ancestral', 'euler_ancestral_cfg_pp', 'heun', 'heunpp2', 'dpm_2', 'dpm_2_ancestral', 'lms', 'dpm_fast', 'dpm_adaptive', 'dpmpp_2s_ancestral', 'dpmpp_sde', 'dpmpp_sde_gpu', 'dpmpp_2m', 'dpmpp_2m_cfg_pp', 'dpmpp_2m_sde', 'dpmpp_2m_sde_gpu', 'dpmpp_3m_sde', 'dpmpp_3m_sde_gpu', 'ddpm', 'lcm', 'ipndm', 'ipndm_v', 'deis', 'ddim', 'uni_pc', 'uni_pc_bh2']
export const COMFY_SCHEDULERS = ['simple', 'sgm_uniform', 'karras', 'exponential', 'ddim_uniform', 'beta', 'normal', 'linear_quadratic', 'kl_optimal']
export const COMFY_UPSCALE_METHODS = ['nearest-exact', 'bilinear', 'area', 'bicubic', 'bislerp']

/** trigger：觸發詞，開著的 LoRA 的觸發詞接在固定前綴後面（J4）。 */
export interface ComfyLora { name: string; strength: number; on: boolean; trigger?: string }
export interface ComfyHires { on: boolean; scale: number; steps: number; denoise: number; method: string }
export interface ComfyDefaults { steps: number; cfg: number; sampler: string; scheduler: string }
/** MOSS 的 Skip Layer Guidance（SkipLayerGuidanceDiTSimple） */
export interface ComfySlg { on: boolean; layers: string; start: number; end: number }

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
  /** MOSS：ModelSamplingAuraFlow 的 shift（0 是不加這個節點；用 8 步蒸餾 LoRA 時通常不加） */
  shift: number
  /** MOSS：Skip Layer Guidance */
  slg: ComfySlg
  /** 固定前綴（品質、畫風標籤）：接在遊戲組出來的提示詞前面，後面接開著的 LoRA 的觸發詞（J4） */
  prefix: string
  /** 這組自己的負面提示詞：接在遊戲組出來的負面前面 */
  negative: string
  /**
   * 這組固定的尺寸，立繪（width、height）與插圖（sceneWidth、sceneHeight）各一組（0ek-U，使用者 2026-12-12）；0 是沒設（照遊戲的尺寸）。
   * 兩個都有值才算。設了的那一種，能力表的尺寸就只有這一個（ImageCaps.kindSizes）；沒設的那一種照服務那一層、再照提示詞組的。
   * 舊的設定組只有一組（width、height），兩種共用：讀進來時插圖那一組照它補（sanitizeComfyProfile）
   */
  width: number
  height: number
  sceneWidth: number
  sceneHeight: number
  /** 自訂流程：從哪個節點拿成品圖（節點編號；空白時自動挑） */
  outputNode: string
}

/** MOSS 的兩套參數：一般（30 步、CFG 4、shift 5）與 8 步蒸餾 LoRA（DMD2 之類，CFG 1～1.5） */
export const MOSS_PROFILES = {
  standard: { name: '一般（30 步）', steps: 30, cfg: 4, sampler: 'euler', scheduler: 'simple', shift: 5 },
  turbo: { name: '8 步蒸餾 LoRA', steps: 12, cfg: 1.5, sampler: 'euler', scheduler: 'beta', shift: 0 },
} as const
export type MossProfileId = keyof typeof MOSS_PROFILES

export interface ComfyOptions { profiles: ComfyProfile[]; active: string }

export const defaultComfyProfile = (name = '設定組 1', mode: ComfyMode = 'checkpoint'): ComfyProfile => {
  const p: ComfyProfile = {
    name, mode, checkpoint: '', unet: '', weightDtype: 'default', clip: '', clip2: '', clipType: 'stable_diffusion', vae: '',
    loras: [], hires: { on: false, scale: 1.5, steps: 15, denoise: 0.5, method: 'nearest-exact' },
    defaults: { steps: 28, cfg: 6, sampler: 'euler_ancestral', scheduler: 'normal' }, workflow: '', model: '',
    shift: 0, slg: { on: false, layers: '22', start: 0, end: 0.5 },
    prefix: '', negative: '', width: 0, height: 0, sceneWidth: 0, sceneHeight: 0, outputNode: '',
  }
  return mode === 'moss' ? { ...p, ...mossFields(p) } : p
}

/** MOSS 的預設值（文字編碼器類型、一般的一套參數、SLG、高解析修復的倍率）：新增 MOSS 設定組與從別的模式切過來時用。 */
function mossFields(p: ComfyProfile): Pick<ComfyProfile, 'clip2' | 'clipType' | 'shift' | 'slg' | 'defaults' | 'hires'> {
  const s = MOSS_PROFILES.standard
  return {
    clip2: '', clipType: 'moss_image', shift: s.shift, slg: { on: true, layers: '22', start: 0, end: 0.5 },
    defaults: { steps: s.steps, cfg: s.cfg, sampler: s.sampler, scheduler: s.scheduler },
    hires: { ...p.hires, scale: 2, method: 'bilinear', steps: s.steps, denoise: 0.65 },
  }
}

/** 換模式要一起改的欄位：換成 MOSS 時換上 MOSS 的預設（原本不是 MOSS 才換）；從 MOSS 換出去時把 moss_image 的類型換回一般的。 */
export function switchComfyMode(p: ComfyProfile, mode: ComfyMode): Partial<Omit<ComfyProfile, 'name'>> {
  if (mode === p.mode) return {}
  if (mode === 'moss') return { mode, ...mossFields(p) }
  const base = defaultComfyProfile(p.name)
  return p.mode === 'moss'
    ? { mode, clipType: p.clipType === 'moss_image' ? base.clipType : p.clipType, shift: 0, slg: { ...p.slg, on: false }, defaults: base.defaults, hires: base.hires }
    : { mode }
}

/** 套用 MOSS 的一套參數（步數、CFG、取樣器、排程、shift）；高解析修復的步數跟著。 */
export function mossProfileChange(p: ComfyProfile, id: MossProfileId): Partial<Omit<ComfyProfile, 'name'>> {
  const s = MOSS_PROFILES[id]
  return { defaults: { steps: s.steps, cfg: s.cfg, sampler: s.sampler, scheduler: s.scheduler }, shift: s.shift, hires: { ...p.hires, steps: s.steps } }
}

// ---- 清理（存下來與讀回來都過一次）----

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v.trim() : d)
const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)

/** 寬高：兩個都是數字才收，夾進範圍、取 8（MOSS 取 16）的倍數；缺一個或不合理就是沒設（0）。 */
function sizeOf(w: unknown, h: unknown, mode: ComfyMode): { width: number; height: number } {
  const step = mode === 'moss' ? 16 : 8
  const fit = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(COMFY_SIZE_MAX, Math.max(COMFY_SIZE_MIN, Math.round(v / step) * step)) : 0)
  const width = fit(w)
  const height = fit(h)
  return width && height ? { width, height } : { width: 0, height: 0 }
}

/** 清一組設定組：缺的欄位補預設、數字夾進範圍、字串去頭尾空白。名字空的回 null。 */
export function sanitizeComfyProfile(raw: unknown): ComfyProfile | null {
  if (!isRec(raw)) return null
  const name = str(raw.name)
  if (!name) return null
  const mode: ComfyMode = (COMFY_MODES as readonly unknown[]).includes(raw.mode) ? (raw.mode as ComfyMode) : 'checkpoint'
  const d = defaultComfyProfile(name, mode)
  // 尺寸：立繪一組、插圖一組；舊的（只有 width、height）兩種共用，插圖那一組照它補
  const portrait = sizeOf(raw.width, raw.height, mode)
  const scene = 'sceneWidth' in raw || 'sceneHeight' in raw ? sizeOf(raw.sceneWidth, raw.sceneHeight, mode) : portrait
  const sizes = { width: portrait.width, height: portrait.height, sceneWidth: scene.width, sceneHeight: scene.height }
  const sl = isRec(raw.slg) ? raw.slg : {}
  const h = isRec(raw.hires) ? raw.hires : {}
  const df = isRec(raw.defaults) ? raw.defaults : {}
  const loras: ComfyLora[] = []
  for (const l of Array.isArray(raw.loras) ? raw.loras : []) {
    if (loras.length >= MAX_COMFY_LORAS) break
    if (!isRec(l) || !str(l.name)) continue
    const trigger = str(l.trigger).slice(0, MAX_COMFY_TRIGGER)
    loras.push({ name: str(l.name), strength: num(l.strength, 1, -4, 4), on: l.on !== false, ...(trigger ? { trigger } : {}) })
  }
  return {
    name,
    mode,
    checkpoint: str(raw.checkpoint), unet: str(raw.unet), weightDtype: str(raw.weightDtype, d.weightDtype) || d.weightDtype,
    clip: str(raw.clip), clip2: str(raw.clip2), clipType: str(raw.clipType, d.clipType) || d.clipType, vae: str(raw.vae),
    loras,
    hires: { on: h.on === true, scale: num(h.scale, d.hires.scale, 1, 4), steps: Math.round(num(h.steps, d.hires.steps, 1, 150)), denoise: num(h.denoise, d.hires.denoise, 0, 1), method: str(h.method, d.hires.method) || d.hires.method },
    defaults: { steps: Math.round(num(df.steps, d.defaults.steps, 1, 150)), cfg: num(df.cfg, d.defaults.cfg, 0, 30), sampler: str(df.sampler, d.defaults.sampler) || d.defaults.sampler, scheduler: str(df.scheduler, d.defaults.scheduler) || d.defaults.scheduler },
    workflow: typeof raw.workflow === 'string' && raw.workflow.length <= MAX_WORKFLOW_CHARS ? raw.workflow : '',
    model: str(raw.model),
    shift: num(raw.shift, d.shift, 0, 20),
    prefix: str(raw.prefix).slice(0, MAX_COMFY_TEXT), negative: str(raw.negative).slice(0, MAX_COMFY_TEXT),
    ...sizes,
    outputNode: str(raw.outputNode).slice(0, MAX_COMFY_OUTPUT_NODE),
    slg: { on: typeof sl.on === 'boolean' ? sl.on : d.slg.on, layers: str(sl.layers, d.slg.layers) || d.slg.layers, start: num(sl.start, d.slg.start, 0, 1), end: num(sl.end, d.slg.end, 0, 1) },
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

// ---- 固定前綴、負面、觸發詞（J4）----

const tidyTags = (s: string): string => s.trim().replace(/^[,，\s]+|[,，\s]+$/g, '')

/**
 * 固定前綴加上開著的 LoRA 的觸發詞（逗號接起來；空的略過）。
 * 自訂流程沒有 LoRA 這一塊（畫面上不顯示、遊戲也不串 LoRA 節點，LoRA 寫在玩家自己的工作流程裡），觸發詞跟著不接：看得到的才送出（0ip-I）。
 */
export function promptPrefix(p: ComfyProfile): string {
  return [tidyTags(p.prefix), ...(p.mode === 'custom' ? [] : p.loras).filter((l) => l.on && l.name.trim() && l.trigger?.trim()).map((l) => tidyTags(l.trigger!))].filter(Boolean).join(', ')
}

/** 送出的正向提示詞：前綴＋遊戲組的（原樣，不改寫內容）。 */
export function fullPrompt(p: ComfyProfile, prompt: string): string {
  const prefix = promptPrefix(p)
  return prefix ? `${prefix}, ${prompt}` : prompt
}

/** 送出的負面：這組的負面在前、遊戲的在後；兩段一樣的只留一段。 */
export function fullNegative(p: ComfyProfile, negative: string | undefined): string {
  const parts = [tidyTags(p.negative), tidyTags(negative ?? '')].filter(Boolean)
  return parts.length === 2 && parts[0] === parts[1] ? parts[0]! : parts.join(', ')
}

/** 這組自己的尺寸（沒設是 null）：立繪或插圖。 */
export const profileSize = (p: ComfyProfile, kind: 'portrait' | 'scene' = 'portrait'): { w: number; h: number } | null => {
  const w = kind === 'portrait' ? p.width : p.sceneWidth, h = kind === 'portrait' ? p.height : p.sceneHeight
  return w > 0 && h > 0 ? { w, h } : null
}
/** 設定組有的尺寸換成能力表的 kindSizes（立繪、插圖各自固定一個）；兩種都沒設是 undefined。 */
function kindSizesOf(p: ComfyProfile): ImageCaps['kindSizes'] | undefined {
  const portrait = profileSize(p, 'portrait'), scene = profileSize(p, 'scene')
  return portrait || scene ? { ...(portrait ? { portrait: { fixed: [portrait] } } : {}), ...(scene ? { scene: { fixed: [scene] } } : {}) } : undefined
}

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
  /** MOSS：一張圖裡分開描述的人（引擎給的 chars；沒有框時依它補人物框） */
  chars?: readonly ImageChar[]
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
  const base = { references: 0, multiChar: false, adult: true, promptMode: 'tags' as 'tags' | 'sentence', maxConcurrent: 1, minIntervalMs: 0 }
  const own = kindSizesOf(p)
  if (p.mode === 'moss') {
    // 預處理寫英文句子（版面的描述）；一張多人分開描述：每人一個框；尺寸是 16 的倍數（flux2 的 VAE）
    return {
      ...base, promptMode: 'sentence', multiChar: true, negative: true, seed: true, steps: { min: 1, max: 150 }, cfg: { min: 0, max: 30 },
      samplers: withDefault(COMFY_SAMPLERS, p.defaults.sampler), schedulers: withDefault(COMFY_SCHEDULERS, p.defaults.scheduler),
      sizes: { min: 64, max: 4096, step: 16 }, ...(own ? { kindSizes: own } : {}), img2img: true, inpaint: true,
    }
  }
  if (p.mode !== 'custom') {
    return {
      ...base, negative: true, seed: true, steps: { min: 1, max: 150 }, cfg: { min: 0, max: 30 },
      samplers: withDefault(COMFY_SAMPLERS, p.defaults.sampler), schedulers: withDefault(COMFY_SCHEDULERS, p.defaults.scheduler),
      sizes: { min: 64, max: 4096, step: 8 }, ...(own ? { kindSizes: own } : {}), img2img: true, inpaint: true,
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
  if (has.has('width') && has.has('height')) {
    if (own) caps.kindSizes = own
  } else {
    const lit = literalSize(p.workflow)
    if (lit) caps.sizes = { fixed: [lit] }
  }
  return caps
}

// ---- 內建兩種模式的圖 ----

type Link = [string, number]

type Add = (class_type: string, inputs: Record<string, unknown>, title?: string) => string

function graphBuilder(): { g: ComfyGraph; add: Add } {
  const g: ComfyGraph = {}
  let n = 0
  const add: Add = (class_type, inputs, title) => { const id = String(++n); g[id] = { class_type, inputs, ...(title ? { _meta: { title } } : {}) }; return id }
  return { g, add }
}

/** 圖生圖與局部重繪的潛空間：底圖縮放到這一張的尺寸 → VAEEncode；有遮罩再加 SetLatentNoiseMask（遮罩白色是要重畫的地方）。文生圖回 null。 */
function imageLatent(add: Add, input: ComfyInput, vae: Link): Link | null {
  if (input.image === undefined) return null
  const scaled = (file: string): string => {
    const load = add('LoadImage', { image: file })
    return add('ImageScale', { image: [load, 0], upscale_method: 'lanczos', width: input.w, height: input.h, crop: 'disabled' })
  }
  let latent: Link = [add('VAEEncode', { pixels: [scaled(input.image), 0], vae }), 0]
  if (input.mask !== undefined) {
    const m = add('ImageToMask', { image: [scaled(input.mask), 0], channel: 'red' })
    latent = [add('SetLatentNoiseMask', { samples: latent, mask: [m, 0] }), 0]
  }
  return latent
}

/** Checkpoint、UNet 分開載入、MOSS。圖生圖與局部重繪看有沒有 image、mask；高解析修復只用在文生圖。 */
export function buildComfyGraph(p: ComfyProfile, given: ComfyInput): ComfyGraph {
  const negative = fullNegative(p, given.negative)
  // MOSS 的正向是版面 JSON：前綴接在描述前面（buildMoss 做），不接在 JSON 前面
  const input: ComfyInput = p.mode === 'moss' ? { ...given, negative } : { ...given, positive: fullPrompt(p, given.positive), negative }
  if (p.mode === 'custom') return fillWorkflow(p, input)
  if (p.mode === 'moss') return buildMoss(p, input)
  const { g, add } = graphBuilder()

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

  const fromImage = imageLatent(add, input, vae)
  const img2img = fromImage !== null
  const latent: Link = fromImage ?? [add('EmptyLatentImage', { width: input.w, height: input.h, batch_size: 1 }), 0]
  const sampler = (samples: Link, steps: number, d: number): string => add('KSampler', {
    model, seed: input.seed, steps, cfg: input.cfg, sampler_name: input.sampler, scheduler: input.scheduler, positive: [pos, 0], negative: [neg, 0], latent_image: samples, denoise: d,
  })
  let out = sampler(latent, input.steps, img2img ? input.denoise : 1)
  if (!img2img && p.hires.on) {
    const up = add('LatentUpscaleBy', { samples: [out, 0], upscale_method: p.hires.method, scale_by: p.hires.scale })
    out = sampler([up, 0], p.hires.steps, p.hires.denoise)
  }
  const dec = add('VAEDecode', { samples: [out, 0], vae })
  add('PreviewImage', { images: [dec, 0] })
  return g
}

/** 逗號接起來，每段去掉結尾的逗號與空白。 */
const joinTags = (...parts: Array<string | undefined>): string => parts.map((x) => (x ?? '').trim().replace(/[,，\s]+$/, '')).filter(Boolean).join(', ')

/**
 * MOSS-Image：UNETLoader → LoraLoaderModelOnly ×N →（ModelSamplingAuraFlow）→（SkipLayerGuidanceDiTSimple）→ KSampler；
 * CLIPLoader（moss_image）、EmptyFlux2LatentImage、VAELoader。正向提示詞是版面 JSON：
 * 把相對版面（input.positive 裡的版面，沒有就用 chars 與預設框補）依這一遍的畫布換算，高解析修復的第二遍用放大後的畫布再編碼一次。
 * 負面提示詞：這一張的負面（input.negative）接上版面裡這張圖專屬的。
 */
function buildMoss(p: ComfyProfile, input: ComfyInput): ComfyGraph {
  const { g, add } = graphBuilder()
  const layout = defaultLayout(input.positive, input.chars, input.w, input.h)
  let model: Link = [add('UNETLoader', { unet_name: p.unet, weight_dtype: p.weightDtype || 'default' }), 0]
  const clip: Link = [add('CLIPLoader', { clip_name: p.clip, type: p.clipType.trim() || 'moss_image' }), 0]
  const vae: Link = [add('VAELoader', { vae_name: p.vae }), 0]
  for (const l of p.loras) {
    if (!l.on || !l.name.trim()) continue
    model = [add('LoraLoaderModelOnly', { lora_name: l.name, strength_model: l.strength, model }), 0]
  }
  if (p.shift > 0) model = [add('ModelSamplingAuraFlow', { shift: p.shift, model }), 0]
  if (p.slg.on) model = [add('SkipLayerGuidanceDiTSimple', { double_layers: '', single_layers: p.slg.layers, start_percent: p.slg.start, end_percent: p.slg.end, model }, 'SLG'), 0]
  const prefix = promptPrefix(p)
  const encode = (w: number, h: number, title: string): Link => [add('CLIPTextEncode', { text: mossLayoutJson(layout, w, h, prefix), clip }, title), 0]
  const positive = encode(input.w, input.h, '正向（版面 JSON）')
  const neg: Link = [add('CLIPTextEncode', { text: joinTags(input.negative, layout.negative), clip }, '反向'), 0]
  const fromImage = imageLatent(add, input, vae)
  const img2img = fromImage !== null
  const latent: Link = fromImage ?? [add('EmptyFlux2LatentImage', { width: input.w, height: input.h, batch_size: 1 }), 0]
  const sampler = { seed: input.seed, sampler_name: input.sampler, scheduler: input.scheduler, model, negative: neg }
  let samples = add('KSampler', { ...sampler, positive, steps: input.steps, cfg: input.cfg, denoise: img2img ? input.denoise : 1, latent_image: latent })
  if (p.hires.on && !img2img) {
    // 第二遍的畫布放大了：版面的座標照新的畫布重算
    const c = enlargedCanvas(input.w, input.h, p.hires.scale)
    const up = add('LatentUpscaleBy', { upscale_method: p.hires.method, scale_by: p.hires.scale, samples: [samples, 0] })
    samples = add('KSampler', { ...sampler, positive: encode(c.w, c.h, '正向（第二遍的版面）'), steps: p.hires.steps, cfg: input.cfg, denoise: p.hires.denoise, latent_image: [up, 0] }, '高解析修復')
  }
  const dec = add('VAEDecode', { samples: [samples, 0], vae })
  add('PreviewImage', { images: [dec, 0] })
  return g
}

/** 沒有 /object_info 時，設定組缺什麼欄位還沒填（給設定頁提醒；自訂流程看 JSON 讀不讀得進來）。 */
export function profileProblems(p: ComfyProfile): string[] {
  const out: string[] = []
  if (p.mode === 'checkpoint' && !p.checkpoint) out.push('還沒選 checkpoint。')
  if (p.mode === 'unet' || p.mode === 'moss') {
    if (!p.unet) out.push('還沒選 UNet 模型。')
    if (!p.clip) out.push('還沒選文字編碼器。')
    if (!p.vae) out.push('還沒選 VAE。')
  }
  if (p.mode === 'custom') {
    if (!p.workflow.trim()) out.push('還沒貼上工作流程。')
    else {
      try {
        const g = parseWorkflow(p.workflow)
        if (p.outputNode && !(p.outputNode in g)) out.push(`成品圖的節點編號「${p.outputNode}」不在這份工作流程裡。`)
      } catch (e) { out.push((e as Error).message) }
    }
  }
  return out
}
