// L7 外殼：生圖的設定（ImageSettings；dev/work/M7-image-core.md「生圖的設定」、PROMPTS 10.5～10.9、DATA 第 16 節）。
// 和 AiSettings 一樣跟著瀏覽器、不進存檔；介面存、引擎讀。來源（ImageSource，有金鑰）另外用 sanitizeImageSources 清。

import { isRecord } from '../../core/util/sanitize'
import type { ImageCaps, ImageProviderId, ImageSource } from './types'
import { IMAGE_PROVIDER_IDS } from './types'

export const AUTO_SCENES = ['off', 'adult', 'all'] as const
export type AutoScenes = (typeof AUTO_SCENES)[number]

export interface ImageSettings {
  /**
   * 路由：一般與成人的服務（來源的名字）。一般的沒設時用第一個接得上的來源（暫定）；成人的沒設，成人的那幾張失敗。
   * scene 是紀錄插圖的一般服務（R3，0ek-E）：沒指定就和立繪一樣（general）；成人的紀錄照舊整則走 adult
   */
  route: { general?: string; scene?: string; adult?: string }
  auto: {
    /** 第一次在紀錄裡出現、還沒有立繪的人，自動排一張立繪 */
    portrait: boolean
    /** 紀錄的插圖：off、adult（只有成人場景）、all */
    scenes: AutoScenes
    /**
     * 自動插圖與日誌的插圖按鈕一次最多幾張（0ek-E，照 ElondiaRPG 的 SCENE_COUNTS：AI 在上限內挑）：1～4，
     * 或 length（照正文長度：約每 400 字一張，最多 4、不超過段數）
     */
    count: number | 'length'
  }
  /**
   * 每個生圖來源用哪一種預處理寫法（0ek-E，B3）：來源的名字 → 寫法 id（內建的 danbooru、english、json、moss，提示詞組裡自訂的，或 none 不預處理）。
   * 沒寫的照服務的預設：OpenAI 圖片不預處理，標籤模式的 Danbooru，句子模式的英文句子（照 ElondiaRPG）
   */
  writing: Record<string, string>
  /** 每個服務同時最多幾張（0ek-E，E1：照 ElondiaRPG 預設 1；再受服務自己的 maxConcurrent 限制） */
  perSource: number
  /** 進階：預處理完先停下來等玩家確認再送出 */
  review: boolean
  /** 一張圖最多留幾版（目前那一版不算在被刪的裡面） */
  maxVersions: number
  /** 整個佇列同時送出的上限（再受每個服務自己的 maxConcurrent 限制） */
  concurrency: number
  /** 存圖的總量上限（MB；PROMPTS 10.9、DATA 第 16 節：預設 500） */
  storageMB: number
}

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  route: {},
  auto: { portrait: false, scenes: 'off', count: 1 },
  writing: {},
  perSource: 1,
  review: false,
  maxVersions: 8,
  concurrency: 2,
  storageMB: 500,
}

export const AUTO_COUNT_RANGE = [1, 4] as const
export const MAX_VERSIONS_RANGE = [1, 50] as const
export const CONCURRENCY_RANGE = [1, 8] as const
export const PER_SOURCE_RANGE = [1, 8] as const
export const STORAGE_MB_RANGE = [50, 100_000] as const

const intIn = (v: unknown, [lo, hi]: readonly [number, number]): number | undefined =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi ? v : undefined
const name = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

/** 把外面來的設定清乾淨：不合格的欄位用預設，不認得的欄位丟掉。 */
export function sanitizeImageSettings(raw: unknown): ImageSettings {
  const d = DEFAULT_IMAGE_SETTINGS
  const r = isRecord(raw) ? raw : {}
  const route = isRecord(r.route) ? r.route : {}
  const auto = isRecord(r.auto) ? r.auto : {}
  const general = name(route.general), scene = name(route.scene), adult = name(route.adult)
  const count = auto.count === 'length' ? 'length' : intIn(auto.count, AUTO_COUNT_RANGE) ?? d.auto.count
  const writing: Record<string, string> = {}
  if (isRecord(r.writing)) for (const [k, v] of Object.entries(r.writing)) { const id = name(v); if (k.trim() && id) writing[k.trim()] = id }
  return {
    route: { ...(general ? { general } : {}), ...(scene ? { scene } : {}), ...(adult ? { adult } : {}) },
    auto: {
      portrait: typeof auto.portrait === 'boolean' ? auto.portrait : d.auto.portrait,
      scenes: (AUTO_SCENES as readonly unknown[]).includes(auto.scenes) ? (auto.scenes as AutoScenes) : d.auto.scenes,
      count,
    },
    writing,
    perSource: intIn(r.perSource, PER_SOURCE_RANGE) ?? d.perSource,
    review: typeof r.review === 'boolean' ? r.review : d.review,
    maxVersions: intIn(r.maxVersions, MAX_VERSIONS_RANGE) ?? d.maxVersions,
    concurrency: intIn(r.concurrency, CONCURRENCY_RANGE) ?? d.concurrency,
    storageMB: intIn(r.storageMB, STORAGE_MB_RANGE) ?? d.storageMB,
  }
}

/** 最多幾個生圖來源。 */
export const MAX_IMAGE_SOURCES = 8
/** 生圖來源的 options 最多多大（JSON 之後的 UTF-8 位元組）：ComfyUI 的自訂流程會比文字來源的大很多，所以放寬到 256 KB（暫定） */
export const IMAGE_SOURCE_OPTIONS_MAX_BYTES = 256 * 1024

function utf8Length(s: string): number {
  let n = 0
  for (const ch of s) {
    const c = ch.codePointAt(0)!
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
  }
  return n
}

function plainOptions(raw: unknown): Record<string, unknown> | undefined {
  if (!isRecord(raw)) return undefined
  const proto = Object.getPrototypeOf(raw)
  if (proto !== Object.prototype && proto !== null) return undefined
  let text: string | undefined
  try {
    text = JSON.stringify(raw)
  } catch {
    return undefined
  }
  if (typeof text !== 'string' || utf8Length(text) > IMAGE_SOURCE_OPTIONS_MAX_BYTES) return undefined
  return JSON.parse(text) as Record<string, unknown>
}

/**
 * 把外面來的生圖來源清乾淨（同 sanitizeSources 的規矩）：收陣列或「名字 → 來源」，回「名字 → 來源」。
 * 整筆丟掉：名字是空的或重複、provider 不認得、已經有 8 個。只丟那一欄：baseUrl 不是 http／https、apiKey 不是非空字串、model 是空的、
 * options 不是普通物件或超過 256 KB、negative 是空的、sizes 的寬高不是正整數、params 的數字不是正數或名字是空的。不認得的欄位丟掉。
 */
export function sanitizeImageSources(raw: unknown): Record<string, ImageSource> {
  const list: unknown[] = Array.isArray(raw) ? raw : isRecord(raw) ? Object.entries(raw).map(([k, v]) => (isRecord(v) && v.name === undefined ? { ...v, name: k } : v)) : []
  const out: Record<string, ImageSource> = {}
  let count = 0
  for (const x of list) {
    if (count >= MAX_IMAGE_SOURCES) break
    if (!isRecord(x)) continue
    const n = name(x.name)
    if (!n || Object.hasOwn(out, n) || !(IMAGE_PROVIDER_IDS as readonly unknown[]).includes(x.provider)) continue
    const src: ImageSource = { name: n, provider: x.provider as ImageProviderId }
    if (typeof x.apiKey === 'string' && x.apiKey !== '') src.apiKey = x.apiKey
    if (typeof x.baseUrl === 'string' && /^https?:\/\/[^\s/?#]+/i.test(x.baseUrl.trim())) src.baseUrl = x.baseUrl.trim()
    const model = name(x.model)
    if (model) src.model = model
    const options = plainOptions(x.options)
    if (options) src.options = options
    if (typeof x.negative === 'string' && x.negative.trim()) src.negative = x.negative.trim()
    const sizes = isRecord(x.sizes) ? x.sizes : {}
    const portrait = whOf(sizes.portrait), scene = whOf(sizes.scene)
    if (portrait || scene) src.sizes = { ...(portrait ? { portrait } : {}), ...(scene ? { scene } : {}) }
    const params = isRecord(x.params) ? x.params : {}
    const p: NonNullable<ImageSource['params']> = {}
    if (finite(params.steps) && params.steps > 0) p.steps = Math.round(params.steps)
    if (finite(params.cfg) && params.cfg > 0) p.cfg = params.cfg
    const sampler = name(params.sampler), scheduler = name(params.scheduler)
    if (sampler) p.sampler = sampler
    if (scheduler) p.scheduler = scheduler
    if (Object.keys(p).length) src.params = p
    out[n] = src
    count++
  }
  return out
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const whOf = (v: unknown): { w: number; h: number } | undefined =>
  isRecord(v) && Number.isSafeInteger(v.w) && Number.isSafeInteger(v.h) && (v.w as number) > 0 && (v.h as number) > 0 ? { w: v.w as number, h: v.h as number } : undefined
const range = (v: unknown): { min: number; max: number } | undefined =>
  isRecord(v) && finite(v.min) && finite(v.max) && v.min <= v.max ? { min: v.min, max: v.max } : undefined
const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : undefined)

/**
 * 把服務給的能力表整理成合格的（介面的服務、測試給的不完整也能用）：不合格的欄位用最保守的值（不支援）。
 * 尺寸沒有合格的就是 512～2048、步進 8；maxConcurrent 至少 1；minIntervalMs 至少 0。
 */
export function normalizeCaps(raw: Partial<ImageCaps> | undefined): ImageCaps {
  const r = (raw ?? {}) as Record<string, unknown>
  const sizeOf = (raw: unknown): ImageCaps['sizes'] | undefined => {
    if (!isRecord(raw)) return undefined
    if (Array.isArray(raw.fixed)) {
      const fixed = raw.fixed.filter((x): x is { w: number; h: number } => isRecord(x) && finite(x.w) && finite(x.h) && x.w > 0 && x.h > 0).map((x) => ({ w: x.w, h: x.h }))
      return fixed.length ? { fixed } : undefined
    }
    return finite(raw.min) && finite(raw.max) && finite(raw.step) && raw.min > 0 && raw.min <= raw.max && raw.step > 0 ? { min: raw.min, max: raw.max, step: raw.step } : undefined
  }
  const sizes: ImageCaps['sizes'] = sizeOf(r.sizes) ?? { min: 512, max: 2048, step: 8 }
  // 立繪、插圖各自的尺寸（0ek-U）：兩種都沒有合格的就不留這一欄
  const kind = isRecord(r.kindSizes) ? r.kindSizes : {}
  const portraitSizes = sizeOf(kind.portrait), sceneSizes = sizeOf(kind.scene)
  const caps: ImageCaps = {
    negative: r.negative === true,
    seed: r.seed === true,
    sizes,
    img2img: r.img2img === true,
    inpaint: r.inpaint === true,
    references: finite(r.references) && r.references > 0 ? Math.floor(r.references) : 0,
    multiChar: r.multiChar === true,
    adult: r.adult === true,
    promptMode: r.promptMode === 'sentence' ? 'sentence' : 'tags',
    maxConcurrent: finite(r.maxConcurrent) && r.maxConcurrent >= 1 ? Math.floor(r.maxConcurrent) : 1,
    minIntervalMs: finite(r.minIntervalMs) && r.minIntervalMs > 0 ? r.minIntervalMs : 0,
  }
  const steps = range(r.steps), cfg = range(r.cfg), samplers = strings(r.samplers), schedulers = strings(r.schedulers)
  if (portraitSizes || sceneSizes) caps.kindSizes = { ...(portraitSizes ? { portrait: portraitSizes } : {}), ...(sceneSizes ? { scene: sceneSizes } : {}) }
  if (steps) caps.steps = steps
  if (cfg) caps.cfg = cfg
  if (samplers?.length) caps.samplers = samplers
  if (schedulers?.length) caps.schedulers = schedulers
  return caps
}
