// L7 外殼：組生圖的請求（純函式；PROMPTS 10.1～10.4 節、dev/work/M7-image-core.md 第 4 項）。
// 正向：畫風 → 視角（第一人稱鏡頭）→ 場景 → 每個人物（預處理的結果，加上照人物資料固定接上的年齡段與體型標籤）。
// 負面：提示詞組的負面（一般或成人）→ 這一張自己加的。引擎不另外接任何標籤。
// **不做送出前的詞表檢查**（第二批裁決第 5 條）：預處理的結果照原樣放進去，不改寫、不擋。
// 參數照服務的能力夾：尺寸取最接近的、步數與 cfg 夾範圍、不支援的欄位拿掉並記一筆「這個服務不支援…」。

import type { GameState } from '../../core/types'
import { contentAllowed } from '../../core/state/saveRules'
import { WEAR_FACT_PREFIX, seenWearOf } from '../../core/action/wear'
import type { ImagePrompts, ImageTagRule } from './prompts'
import { ADULT_AGE, styleText } from './prompts'
import type { SubjectSheet } from './subject'
import type { ImageCaps, ImageParams, ImageRef, ImageRequest, ImageSource, StoryboardItem } from './types'
import { parseImageKey } from './versions'

/** 圖的種類（尺寸分立繪與插圖）：立繪的鍵是 portrait，其餘（紀錄插圖、附件）是 scene。 */
export type ImageKind = 'portrait' | 'scene'
export const kindOfKey = (key: string | undefined): ImageKind => (key !== undefined && parseImageKey(key)?.type === 'p' ? 'portrait' : 'scene')

/** 這種圖的能力表（0ek-U）：caps.kindSizes 有這一種的尺寸就換上，其餘照 caps.sizes。回新的物件，不改傳進來的。 */
export function capsFor(caps: ImageCaps, kind: ImageKind): ImageCaps {
  const s = caps.kindSizes?.[kind]
  return s ? { ...caps, sizes: s } : caps
}

/** 一段一段接起來：標籤用半形逗號，句子用換行。每一段只去頭尾的空白，內容不動。 */
export function joinPrompt(mode: ImageCaps['promptMode'], parts: ReadonlyArray<string | undefined>): string {
  return parts.map((p) => (p ?? '').trim()).filter((p) => p !== '').join(mode === 'tags' ? ', ' : '\n')
}

/**
 * 標籤去重（只用在規則組的退路：AI 全關的立繪，0g3 J4）：照半形逗號切開、去頭尾空白、不分大小寫去掉重複，用「, 」接回去。
 * 只去掉一模一樣的標籤，順序、寫法與內容不動（不是 cleanTags：不拿引號、字頭、程式碼框）。
 */
export function dedupeTags(text: string): string {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(',')) {
    const t = raw.trim()
    if (!t || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    out.push(t)
  }
  return out.join(', ')
}

/** 標籤對照找一條事實的規則：先找整個 key，再一段一段往前縮（look.body.bust_size → look.body → look）。 */
export function tagRuleFor(prompts: ImagePrompts, key: string): ImageTagRule | undefined {
  const parts = key.split('.')
  for (let n = parts.length; n > 0; n--) {
    const rule = prompts.tags.facts[parts.slice(0, n).join('.')]
    if (rule) return rule
  }
  return undefined
}

const CJK = /[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/

/** 標籤對照的摘錄：每一條對得到的事實一筆（關掉的題材不接）。給預處理讀，也是退路的來源。 */
export function tagExcerpt(sheet: SubjectSheet, prompts: ImagePrompts, rules: GameState['rules'], o: { latinOnly?: boolean } = {}): Array<{ key: string; value: string; tags: string }> {
  const out: Array<{ key: string; value: string; tags: string }> = []
  for (const f of sheet.facts) {
    const rule = tagRuleFor(prompts, f.key)
    if (!rule || (rule.topic && !contentAllowed(rules, rule.topic))) continue
    // 穿著的事實（gear.*）：值是「格位・名字」，{v} 換成名字（0g3 J4：衣服照實際穿的寫）；被外套蓋住的看不到，不寫（核心的 seenWearOf 的讀法，和寫正文共用）
    let value = f.value
    if (f.key.startsWith(WEAR_FACT_PREFIX)) {
      const seen = seenWearOf([f], { adultFacts: true })[0]
      if (!seen) continue
      value = seen.name
    }
    let tags = rule.values?.[f.value] ?? (rule.any !== undefined ? rule.any.split('{v}').join(value) : undefined)
    // latinOnly（給預處理讀的「Required tags」）：標籤是給用標籤的模型看的，中文的物品名不混進來（名字在描述的 gear 欄裡，AI 會寫成英文標籤；0ip-I）
    if (tags && o.latinOnly) tags = tags.split(',').map((t) => t.trim()).filter((t) => t !== '' && !CJK.test(t)).join(', ')
    if (tags && tags.trim()) out.push({ key: f.key, value: f.value, tags: tags.trim() })
  }
  return out
}

/**
 * 照人物資料固定接上的標籤（H5 的保證之一，沒有開關）：年齡段（人物的年齡在哪一段；沒有年齡照最低的成年段）與成年的體型。
 * 來自標籤對照；預設是空的（我們寫的預設不寫年齡類的詞）；只收 18 以上的段。
 */
export function fixedTags(sheet: Pick<SubjectSheet, 'age'>, prompts: ImagePrompts, mode: ImageCaps['promptMode'] = 'tags'): string {
  const bands = prompts.tags.age.filter((b) => b.min >= ADULT_AGE).sort((a, b) => a.min - b.min)
  const age = sheet.age ?? ADULT_AGE
  const band = [...bands].reverse().find((b) => b.min <= age) ?? bands[0]
  return joinPrompt(mode, [band?.tags, prompts.tags.body])
}

/** 位置的一句（左、中、右；left、center、right）換成中心點；認不得的沒有。 */
export function positionCenter(pos: string | undefined): { x: number; y: number } | undefined {
  const p = (pos ?? '').trim().toLowerCase()
  if (!p) return undefined
  if (p.includes('左') || p.includes('left')) return { x: 0.3, y: 0.5 }
  if (p.includes('右') || p.includes('right')) return { x: 0.7, y: 0.5 }
  if (p.includes('中') || p.includes('center') || p.includes('middle')) return { x: 0.5, y: 0.5 }
  return undefined
}

export interface ComposeChar {
  /** 預處理的結果（照原樣） */
  prompt: string
  /** 照人物資料固定接上的標籤（fixedTags） */
  fixed: string
  center?: { x: number; y: number }
  /** MOSS 版面寫法：這個人佔畫面的範圍（百分比） */
  box?: { x: [number, number]; y: [number, number] }
}

export interface ComposeInput {
  prompts: ImagePrompts
  caps: ImageCaps
  kind: 'portrait' | 'scene'
  adult: boolean
  pov?: 'first' | 'third'
  /** 場景的標籤或句子（分鏡給的） */
  scene?: string
  chars: ComposeChar[]
  /** 這一張自己加的負面 */
  negative?: string
  /** 這一張指定的參數（沒寫的用尺寸的預設） */
  params?: Partial<ImageParams>
  /**
   * 畫風接不接（0ek-E，H6：照 ElondiaRPG 原樣接在最後）。立繪的描述模板自己有 {style}、預處理照它寫，所以 AI 預處理與不預處理的立繪不再接（false）；
   * 規則組的立繪與插圖接在最後（預設 true）
   */
  style?: boolean
  /** 生圖來源（0ek-E：服務自己的負面接在提示詞組的後面、尺寸與步數等參數照它的；I4、I6、I7） */
  source?: Pick<ImageSource, 'negative' | 'sizes' | 'params'>
  /** 參考圖（0ek-E，D10：ChatGPT 插圖自動帶登場角色的立繪）與接在最後的一句（照參考圖的順序） */
  refs?: ImageRef[]
  refNote?: string
  /** MOSS 版面寫法（插圖）：正向寫成版面 JSON（caption 是場景與畫風；每個人一個 character 框；items、negative 照分鏡） */
  layout?: { items?: StoryboardItem[]; negative?: string }
}

/**
 * 標籤模式只接英文標籤（0gj：成人圖的提示詞後半是中文句子）：分鏡的場景若寫成中文，那幾段不送，沒剩下的用預設的場所標籤。
 * 句子模式（sentence）照原樣。只看有沒有中日韓的字；不做內容上的篩選。
 */
export function sceneForMode(mode: ImageCaps['promptMode'], scene: string | undefined, fallbackPlace: string): string | undefined {
  if (mode !== 'tags' || scene === undefined) return scene
  const kept = scene.split(/[,，、。；;]/).map((x) => x.trim()).filter((x) => x !== '' && !/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(x))
  return kept.length > 0 ? kept.join(', ') : fallbackPlace
}

/**
 * 組一張的請求，再照能力夾。notes 是夾值的提醒（給玩家看的句子）。0ek-E 照 ElondiaRPG 的 composeScene：
 * - 順序：第一人稱鏡頭、場景、每個人（預處理的結果＋固定的成年標籤），**畫風接在最後**（H6；style 是 false 時不接）。
 * - 一張多人分開描述（caps.multiChar 的插圖）：正向只有鏡頭、場景與畫風，每個人另外給（照位置的中心點）。
 * - MOSS 版面（layout）：正向寫成版面 JSON（caption 是鏡頭、場景與畫風；每個人一個 character 框，沒有框的照位置排；items、negative 照分鏡）。
 * - 負面：提示詞組的一般或成人那一組，接服務自己的（source.negative），再接這一張的。尺寸與參數：服務自己的優先，再來是提示詞組的。
 * - 參考圖（refs）照給的帶上，refNote 接在正向最後。
 */
export function composeRequest(i: ComposeInput): { request: ImageRequest; notes: string[] } {
  const mode = i.caps.promptMode
  const style = i.style === false ? '' : styleText(i.prompts)
  const pov = i.pov === 'first' ? i.prompts.tags.pov : ''
  const chars = i.chars.map((c) => ({ text: joinPrompt(mode, [c.prompt, c.fixed]), center: c.center, box: c.box }))
  const split = i.kind === 'scene' && i.caps.multiChar && chars.length > 0 && !i.layout
  const scene = i.layout ? i.scene : sceneForMode(mode, i.scene, i.prompts.tags.place)
  let positive: string
  if (i.layout) {
    const n = chars.length
    const items = [
      ...chars.map((c, k) => ({ label: 'character', caption: c.text, ...(c.box ?? boxOf(k, n, c.center)) })),
      ...(i.layout.items ?? []).map((it) => ({ ...it })),
    ]
    positive = JSON.stringify({ caption: joinPrompt(mode, [pov, scene, style]), items, ...(i.layout.negative ? { negative: i.layout.negative } : {}) })
  } else positive = split ? joinPrompt(mode, [pov, scene, style]) : joinPrompt(mode, [pov, scene, ...chars.map((c) => c.text), style])
  if (i.refNote && !i.layout) positive = joinPrompt(mode, [positive, i.refNote])
  const negative = joinPrompt('tags', [i.adult ? i.prompts.negative.adult : i.prompts.negative.general, i.source?.negative, i.negative])
  const size = (i.kind === 'portrait' ? i.source?.sizes?.portrait : i.source?.sizes?.scene) ?? (i.kind === 'portrait' ? i.prompts.sizes.portrait : i.prompts.sizes.scene)
  const params: ImageParams = { w: size.w, h: size.h }
  for (const [k, v] of Object.entries({ ...(i.source?.params ?? {}), ...(i.params ?? {}) })) if (v !== undefined) (params as unknown as Record<string, unknown>)[k] = v
  const request: ImageRequest = {
    positive, params, adult: i.adult,
    ...(negative ? { negative } : {}),
    ...(split ? { chars: chars.map((c) => ({ prompt: c.text, ...(c.center ? { center: { ...c.center } } : {}) })) } : {}),
    ...(i.refs?.length ? { refs: i.refs.map((r) => ({ key: r.key })) } : {}),
  }
  return clampRequest(request, capsFor(i.caps, i.kind))
}

/** MOSS 版面裡第 k 個、共 n 個人沒有框時的預設框（照位置的中心點；沒有時從左到右平均分；照介面 mossLayout.ts 的 characterBox）。 */
function boxOf(k: number, n: number, center?: { x: number; y: number }): { x: [number, number]; y: [number, number] } {
  const half = n <= 1 ? 25 : n === 2 ? 24 : n === 3 ? 17 : 12
  const cx = center ? Math.min(1, Math.max(0, center.x)) * 100 : ((k + 0.5) / Math.max(1, n)) * 100
  const lo = Math.min(100 - 2 * half, Math.max(0, cx - half))
  return { x: [Math.round(lo * 10) / 10, Math.round((lo + 2 * half) * 10) / 10], y: n >= 3 ? [15, 98] : [8, 100] }
}

/** 「這個服務不支援 <參數>」。 */
export const unsupported = (what: string): string => `這個服務不支援${/^[A-Za-z]/.test(what) ? ` ${what}` : what}`

const clampNum = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/**
 * 照服務的能力夾一個請求（純函式，不改傳進來的）。回夾過的請求與提醒：
 * - 尺寸：固定清單取最接近的（|Δw|+|Δh| 最小，同樣近取前面的）；範圍的夾進範圍、取步進的倍數。
 * - 步數、cfg：夾進範圍；服務沒有這一欄就拿掉。種子、取樣器、排程：不支援就拿掉（取樣器、排程不在清單裡也拿掉）。
 * - 負面、圖生圖、局部重繪、參考圖、一張多人分開描述：不支援就拿掉（多人的併進正向）；參考圖超過上限的截掉。
 */
export function clampRequest(req: ImageRequest, caps: ImageCaps): { request: ImageRequest; notes: string[] } {
  const notes: string[] = []
  const p: ImageParams = { ...req.params }
  const out: ImageRequest = { positive: req.positive, params: p, adult: req.adult }
  // 尺寸
  const w0 = Math.round(Number.isFinite(p.w) ? p.w : 1024), h0 = Math.round(Number.isFinite(p.h) ? p.h : 1024)
  let w = w0, h = h0
  if ('fixed' in caps.sizes) {
    let best = caps.sizes.fixed[0]!
    for (const s of caps.sizes.fixed) if (Math.abs(s.w - w0) + Math.abs(s.h - h0) < Math.abs(best.w - w0) + Math.abs(best.h - h0)) best = s
    w = best.w
    h = best.h
  } else {
    const { min, max, step } = caps.sizes
    const fit = (v: number): number => {
      const top = Math.floor(max / step) * step, bottom = Math.ceil(min / step) * step
      return clampNum(Math.round(v / step) * step, Math.min(bottom, top), top)
    }
    w = fit(w0)
    h = fit(h0)
  }
  p.w = w
  p.h = h
  if (w !== req.params.w || h !== req.params.h) notes.push(`尺寸改成 ${w}×${h}（這個服務沒有原本的尺寸）`)
  // 數值的參數
  const num = (key: 'steps' | 'cfg', name: string, cap: { min: number; max: number } | undefined, int: boolean): void => {
    const v = p[key]
    if (v === undefined) return
    if (!cap || !Number.isFinite(v)) {
      delete p[key]
      notes.push(unsupported(name))
      return
    }
    const c = clampNum(int ? Math.round(v) : v, cap.min, cap.max)
    if (c !== v) notes.push(`${/^[A-Za-z]/.test(name) ? `${name} ` : name}改成 ${c}（這個服務的範圍是 ${cap.min}～${cap.max}）`)
    p[key] = c
  }
  num('steps', '步數', caps.steps, true)
  num('cfg', 'cfg', caps.cfg, false)
  if (p.seed !== undefined) {
    if (!caps.seed || !Number.isFinite(p.seed)) {
      delete p.seed
      notes.push(unsupported('種子'))
    } else p.seed = Math.floor(Math.abs(p.seed))
  }
  const pick = (key: 'sampler' | 'scheduler', name: string, list: string[] | undefined): void => {
    const v = p[key]
    if (v === undefined) return
    if (!list?.length) {
      delete p[key]
      notes.push(unsupported(name))
    } else if (!list.includes(v)) {
      delete p[key]
      notes.push(`${unsupported(name)}「${v}」`)
    }
  }
  pick('sampler', '取樣器', caps.samplers)
  pick('scheduler', '排程', caps.schedulers)
  // 負面
  if (req.negative !== undefined && req.negative.trim() !== '') {
    if (caps.negative) out.negative = req.negative
    else notes.push(unsupported('負面提示詞'))
  }
  // 圖生圖、局部重繪、參考圖
  if (req.init) {
    if (caps.img2img) {
      out.init = { key: req.init.key }
      p.strength = clampNum(Number.isFinite(p.strength) ? p.strength! : 0.5, 0, 1)
    } else notes.push(unsupported('圖生圖'))
  }
  if (!out.init) delete p.strength
  if (req.mask) {
    if (!caps.inpaint) notes.push(unsupported('局部重繪'))
    else if (!out.init) notes.push('局部重繪要有一張底圖。')
    else out.mask = { key: req.mask.key }
  }
  if (req.refs?.length) {
    if (caps.references <= 0) notes.push(unsupported('參考圖'))
    else {
      out.refs = req.refs.slice(0, caps.references).map((r) => ({ key: r.key }))
      if (req.refs.length > caps.references) notes.push(`參考圖最多 ${caps.references} 張，多的拿掉了。`)
    }
  }
  if (req.chars?.length) {
    if (caps.multiChar) out.chars = req.chars.map((c) => ({ prompt: c.prompt, ...(c.center ? { center: { ...c.center } } : {}) }))
    else {
      out.positive = joinPrompt(caps.promptMode, [req.positive, ...req.chars.map((c) => c.prompt)])
      notes.push(unsupported('一張多人分開描述'))
    }
  }
  return { request: out, notes }
}
