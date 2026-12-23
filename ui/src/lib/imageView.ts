import { capsFor, kindOfKey, queueAheadText, sceneProgressText } from '@engine/src'
import type { ImageCaps, ImageFrom, ImageJobView, ImageRating, ImageRequest, ImageTweak, ImageVersionMeta } from '@engine/src'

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

/**
 * 尺寸能填的範圍（自由尺寸）或固定的幾種；介面只用來提示，夾值是引擎的。
 * key 是這張圖的鍵（立繪與插圖的尺寸可以不同：能力表的 kindSizes，引擎的 capsFor）；沒給照 caps.sizes。
 */
export function sizeChoices(caps: ImageCaps | null, key?: string): Array<{ w: number; h: number }> | null {
  const c = caps && key !== undefined ? capsFor(caps, kindOfKey(key)) : caps
  return c && 'fixed' in c.sizes ? c.sizes.fixed : null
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

/**
 * 把這則紀錄的圖分到各段之後：回 段落序號（1 起算）→ 圖的清單。
 * 舊的（stale：正文重寫之後對不上，H2）一律放在最後一段之後，排在對得上的後面（引擎的 scenesOf 已經照這個排好）。
 */
export function groupAfter<T extends { after: number; stale?: boolean }>(items: readonly T[], paragraphs: number): Map<number, T[]> {
  const out = new Map<number, T[]>()
  const ordered = [...items.filter((x) => x.stale !== true), ...items.filter((x) => x.stale === true)]
  for (const it of ordered) {
    const at = it.stale === true ? Math.max(0, paragraphs) : placeAfter(it.after, paragraphs)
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
  /** 帶進表單時那一版的種子：種子欄沒改過就不算「自己填的」 */
  verSeed?: string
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

/** 圖讀得出來、但存不進圖庫時的原因（讀不出檔案是另一句）。 */
export function uploadFailText(e: unknown): string {
  const err = (e ?? {}) as { name?: unknown; message?: unknown }
  const full = /quota/i.test(`${String(err.name ?? '')} ${String(err.message ?? '')}`)
  return full ? '沒有存進圖庫：瀏覽器的儲存空間滿了。刪掉一些圖或舊版本之後再上傳。' : '沒有存進圖庫：瀏覽器的圖庫寫不進去。'
}

/** 一版的提示詞與參數帶進表單。 */
export function formOf(m: ImageVersionMeta): StudioForm {
  const p = m.params
  const seed = p.seed !== undefined ? String(p.seed) : m.seed !== undefined ? String(m.seed) : ''
  return {
    positive: m.positive, negative: m.negative ?? '', w: String(p.w), h: String(p.h),
    seed, verSeed: seed, steps: p.steps !== undefined ? String(p.steps) : '', cfg: p.cfg !== undefined ? String(p.cfg) : '',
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
  if (seed !== undefined && (f.mode !== 'redraw' || f.keepSeed || f.seed.trim() !== (f.verSeed ?? ''))) params.seed = seed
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


// ---- 0ek-U：工作的字、圖下的字、微調的預設、分鏡的位置 ----

/** 評級的中文（圖下的「人物名・一般／暗示／成人」，H10） */
export const RATING_TEXT: Record<ImageRating, string> = { general: '一般', suggestive: '暗示', explicit: '成人' }

/**
 * 一件工作現在要寫的字（E2，照 ElondiaRPG）：排隊的寫「排隊中（前面還有 N 張）…」；一則紀錄的插圖寫「生成插圖中（k／N）…」；
 * 展開的那一張後面加「第 n／共 m 張」；AI 全關、規則組組好的立繪停在等你確認時另外說一句。其餘照引擎的狀態字。數字全是引擎給的。
 */
export function jobText(j: Pick<ImageJobView, 'kind' | 'status' | 'text' | 'ahead' | 'batch' | 'part' | 'prep'>): string {
  if (j.status === 'queued') return queueAheadText(j.ahead ?? 0)
  if (j.status === 'waiting' && (j.ahead ?? 0) > 0) return queueAheadText(j.ahead!)
  if (j.kind === 'scenes' && j.batch && (j.status === 'render' || j.status === 'waiting' || j.status === 'preprocess')) return sceneProgressText(j.batch.done, j.batch.total)
  if (j.status === 'review' && j.prep === 'rules') return '用規則組組好了（AI 全關），等你確認'
  if (j.part && j.part.of > 1 && j.status !== 'done' && j.status !== 'failed' && j.status !== 'canceled') return `${j.text}（第 ${j.part.n}／${j.part.of} 張）`
  return j.text
}

/** 失敗的那一句前面寫是哪一張：「第 2／3 張：」；不是一組裡的一張就不寫。 */
export const failLead = (j: Pick<ImageJobView, 'part'>): string => (j.part && j.part.of > 1 ? `第 ${j.part.n}／${j.part.of} 張：` : '')

/** 失敗的分類裡，要去設定改的那幾種（沒有來源、服務、被拒、AI 全關）。 */
export const SETTINGS_ERROR_KINDS: ReadonlySet<string> = new Set(['no_source', 'service', 'refusal', 'ai_off'])

/**
 * 「沒設服務」的舊失敗：原因句是引擎的 NO_IMAGE_SERVICE／NO_ADULT_SERVICE（引擎把它與 HTTP 500 都標 errorKind 'service'，
 * 所以先比對原因句；建議引擎另給 kind）。路由現在接得上（routeOk 是引擎 images.route 的答案）就是過期的，列不再顯示。
 */
export function isStaleNoService(j: Pick<ImageJobView, 'error' | 'text'>, routeOk: (adult: boolean) => boolean): boolean {
  const s = j.error ?? j.text ?? ''
  if (s.includes('成人場景沒有設定生圖服務')) return routeOk(true)
  if (s.includes('還沒有設定生圖服務')) return routeOk(false)
  return false
}

/**
 * 「文字模型來源沒設定好」的舊失敗（0kh）：原因句是設定改好之前寫的，現在那個來源接得上了（srcOk 是引擎 images.textSources 的答案）就是過期的，列不再顯示
 * （再按「插圖」「重試」都會用最新的設定重新判斷）。預處理的原因句開頭是「預處理」，其餘是分鏡。
 */
export function isStaleNoSource(j: Pick<ImageJobView, 'error' | 'text' | 'errorKind' | 'adult'>, srcOk: (task: 'image_prompt' | 'storyboard', adult: boolean) => boolean): boolean {
  if (j.errorKind !== 'no_source') return false
  const task = (j.error ?? j.text ?? '').startsWith('預處理') ? 'image_prompt' : 'storyboard'
  return srcOk(task, j.adult === true)
}

/** 這一版在版本清單裡的順位，下載檔名用「v{序號}」（同 versionLabel 的算法；找不到回 1）。 */
export function versionNumber(versions: readonly ImageVersionMeta[], version: string): number {
  const i = indexOfVersion(versions, version)
  return i < 0 ? 1 : i + 1
}

/** 預處理好了之後那一句：AI 全關時立繪是照規則組組的，不是 AI 寫的。 */
export const reviewLead = (prep: ImageJobView['prep'] | undefined): string => (prep === 'rules' ? '用規則組組好了（AI 全關），等你確認。' : prep === 'none' ? '這個服務選了不預處理，描述原樣送出，等你確認。' : '預處理好了，等你確認。')

/** 圖下的字：「人物名・人物名・成人」。人物與評級是分鏡記在版本上的；沒有分鏡（舊的、上傳的）只寫評級，立繪沒有。 */
export function figureCaption(m: Pick<ImageVersionMeta, 'plan' | 'rating'> | null, nameOf: (ref: string) => string | undefined): string {
  if (!m?.plan) return ''
  const names = m.plan.characters.map((c) => nameOf(c.ref) ?? '').filter((n) => n !== '')
  return [...names, RATING_TEXT[m.rating] ?? RATING_TEXT.general].join('・')
}

/** 微調的預設：立繪全給，插圖只給標了 scene 的（小幅變化、修正崩壞、自己寫一句；0ek-E）。 */
export const tweakChoices = (all: readonly ImageTweak[], key: string): ImageTweak[] => (kindOfKey(key) === 'portrait' ? [...all] : all.filter((t) => t.scene === true))
/** 「自己寫一句」才要打字：只看 id（小幅變化的句子也是空的，但它不用打字）。 */
export const isCustomTweak = (t: Pick<ImageTweak, 'id'> | null | undefined): boolean => t?.id === 'custom'

/** 手動分段的選項：最多勾幾個、每個位置的方向最多幾個字都是引擎的常數；這裡只把已有的位置預先勾好（對得上的、不是舊的）。 */
export function presetSpots(scenes: ReadonlyArray<{ after: number; stale: boolean }>, paragraphs: number, max: number): number[] {
  const out = scenes.filter((s) => !s.stale && s.after >= 1 && s.after <= paragraphs).map((s) => s.after)
  return [...new Set(out)].sort((a, b) => a - b).slice(0, max)
}

