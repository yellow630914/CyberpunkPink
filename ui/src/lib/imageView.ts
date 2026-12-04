import type { ImageCaps, ImageFrom, ImageJobView, ImageRequest, ImageVersionMeta } from '@engine/src'

/**
 * 立繪框、正文插圖、進階模式的整理（PROMPTS 10.6、UI 15.4）：只決定畫哪些欄位、灰不灰、怎麼排；
 * 能不能畫、走哪條路、夾幾號、評級與張數的上限都是引擎的答案（這裡不判斷、不夾值、不檢查任何文字）。
 */

export const NOT_SUPPORTED = '這個服務不支援'

/** 版本是怎麼來的（meta.from）的中文。 */
export const FROM_TEXT: Record<ImageFrom, string> = {
  generate: '生成', tweak: '微調', studio: '進階', img2img: '圖生圖', inpaint: '局部重繪', upload: '上傳',
}

export type StudioField = 'negative' | 'seed' | 'steps' | 'cfg' | 'sampler' | 'scheduler' | 'size' | 'img2img' | 'inpaint' | 'refs'

/** 這個欄位在這個服務上能不能用；沒有路由（接不上）時全部灰掉。回灰掉的原因，能用是 null。 */
export function fieldWhy(caps: ImageCaps | null, f: StudioField): string | null {
  if (!caps) return NOT_SUPPORTED
  const ok: Record<StudioField, boolean> = {
    negative: caps.negative, seed: caps.seed, steps: !!caps.steps, cfg: !!caps.cfg,
    sampler: !!caps.samplers?.length, scheduler: !!caps.schedulers?.length, size: true,
    img2img: caps.img2img, inpaint: caps.inpaint, refs: caps.references > 0,
  }
  return ok[f] ? null : NOT_SUPPORTED
}

/** 尺寸能填的範圍（自由尺寸）或固定的幾種；介面只用來提示，夾值是引擎的。 */
export function sizeChoices(caps: ImageCaps | null): Array<{ w: number; h: number }> | null {
  return caps && 'fixed' in caps.sizes ? caps.sizes.fixed : null
}

/** 目前在第幾版（0 起算）；找不到是 -1。 */
export const indexOfVersion = (versions: readonly ImageVersionMeta[], version: string | null | undefined): number => versions.findIndex((m) => m.version === version)

/** 左右切換：往前（-1）或往後（+1）一版；到頭就停（回原來的）。 */
export function stepVersion(versions: readonly ImageVersionMeta[], from: string | null | undefined, d: -1 | 1): string | null {
  if (versions.length === 0) return null
  const i = indexOfVersion(versions, from)
  const to = Math.max(0, Math.min(versions.length - 1, (i < 0 ? versions.length - 1 : i) + d))
  return versions[to]!.version
}

/** 「第 2／5 版・微調」。 */
export function versionLabel(versions: readonly ImageVersionMeta[], version: string | null | undefined): string {
  const i = indexOfVersion(versions, version)
  if (i < 0) return ''
  const m = versions[i]!
  return `第 ${i + 1}／${versions.length} 版・${FROM_TEXT[m.from]}${m.current ? '・目前' : ''}`
}

/** 圖要插在第幾段之後：超過段數的放在最後一段之後；沒有段落的放 0（最前面）。 */
export const placeAfter = (after: number, paragraphs: number): number => (paragraphs <= 0 ? 0 : Math.max(1, Math.min(paragraphs, after)))

/** 把這則紀錄的圖與工作分到各段之後：回 段落序號（1 起算）→ 鍵的清單。 */
export function groupAfter<T extends { after: number }>(items: readonly T[], paragraphs: number): Map<number, T[]> {
  const out = new Map<number, T[]>()
  for (const it of items) {
    const at = placeAfter(it.after, paragraphs)
    out.set(at, [...(out.get(at) ?? []), it])
  }
  return out
}

/** 這張圖的工作裡還在動的（沒做完）。 */
export const runningOf = (jobs: readonly ImageJobView[]): ImageJobView[] => jobs.filter((j) => j.status !== 'done' && j.status !== 'failed' && j.status !== 'canceled')
/** 最近一件失敗或取消的（顯示原因與重試）；後面有新的工作在跑就不顯示。 */
export function failedOf(jobs: readonly ImageJobView[]): ImageJobView | null {
  if (runningOf(jobs).length > 0) return null
  const last = jobs[jobs.length - 1]
  return last && (last.status === 'failed' || last.status === 'canceled') ? last : null
}

/** 進階表單（字串欄位，空的是「沿用 / 不指定」）。 */
export interface StudioForm {
  positive: string
  negative: string
  w: string
  h: string
  seed: string
  steps: string
  cfg: string
  sampler: string
  scheduler: string
  strength: string
  mode: 'redraw' | 'img2img' | 'inpaint'
  keepSeed: boolean
}

const num = (s: string): number | undefined => {
  const t = s.trim()
  if (t === '') return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

/** 一版的提示詞與參數帶進表單。 */
export function formOf(m: ImageVersionMeta): StudioForm {
  const p = m.params
  return {
    positive: m.positive, negative: m.negative ?? '', w: String(p.w), h: String(p.h),
    seed: p.seed !== undefined ? String(p.seed) : m.seed !== undefined ? String(m.seed) : '', steps: p.steps !== undefined ? String(p.steps) : '', cfg: p.cfg !== undefined ? String(p.cfg) : '',
    sampler: p.sampler ?? '', scheduler: p.scheduler ?? '', strength: p.strength !== undefined ? String(p.strength) : '0.5', mode: 'redraw', keepSeed: false,
  }
}

/**
 * 表單換成請求（只是形狀：空的欄位不放；不夾值、不檢查文字，引擎照服務的能力夾）。
 * 重畫（redraw）：不帶種子，除非勾「沿用種子」或自己填了；圖生圖：底圖是這一版、帶強度；局部重繪：再加遮罩。
 */
export function requestOfForm(f: StudioForm, o: { adult: boolean; size: { w: number; h: number }; base?: string; mask?: string; refs?: string[] }): ImageRequest {
  const params: ImageRequest['params'] = { w: num(f.w) ?? o.size.w, h: num(f.h) ?? o.size.h }
  const seed = num(f.seed)
  if (seed !== undefined && (f.mode !== 'redraw' || f.keepSeed || f.seed.trim() !== '')) params.seed = seed
  const steps = num(f.steps), cfg = num(f.cfg)
  if (steps !== undefined) params.steps = steps
  if (cfg !== undefined) params.cfg = cfg
  if (f.sampler.trim()) params.sampler = f.sampler.trim()
  if (f.scheduler.trim()) params.scheduler = f.scheduler.trim()
  const req: ImageRequest = { positive: f.positive, params, adult: o.adult }
  if (f.negative !== '') req.negative = f.negative
  if (f.mode !== 'redraw' && o.base) {
    req.init = { key: o.base }
    const strength = num(f.strength)
    if (strength !== undefined) params.strength = strength
  }
  if (f.mode === 'inpaint' && o.mask) req.mask = { key: o.mask }
  if (o.refs?.length) req.refs = o.refs.map((key) => ({ key }))
  return req
}

/** 遮罩畫布的筆刷：一筆是一串點與粗細；白的是要重畫（暫定的遮罩約定）。 */
export interface MaskStroke { size: number; erase: boolean; points: Array<[number, number]> }
