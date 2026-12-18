// L7 外殼：AI 的設定。形狀沿用介面那邊 localStorage 鍵 cpp-ai-v1 的物件（docs/mockups/settings.html 的 AI0），
// 所以 ui 的 store 把讀到的物件原樣傳進來就行。引擎只收設定物件，不碰 localStorage。
// 這是這台機器的偏好，所有存檔共用，不進存檔（AI_TASKS 2.5 節）。

import type { ProviderFactory, ProviderId, ProviderSource, Provider, TaskEffort, TaskParams } from './provider'
import { TASK_EFFORTS } from './provider'
import { bool, clamp, int, isRecord } from '../../core/util/sanitize'

/** 成人場景的 AI 開到哪一層。 */
export const SCENE_AI_MODES = ['off', 'closing', 'full'] as const
export type SceneAiMode = (typeof SCENE_AI_MODES)[number]

export interface AiSettings {
  /** 總開關：關掉時每一步都走程式的退路 */
  ai: boolean
  /** 自由行動的判定 */
  judge_free: boolean
  /** 打工的一班 */
  judge_work: boolean
  /** 事件的「我要做別的」 */
  judge_other: boolean
  /** 玩家要求的結果也夾值（預設開） */
  clamp_asked: boolean
  /** 敘事：所有的正文 */
  narrate: boolean
  trade_text: boolean
  combat_text: boolean
  /** 哪幾種鏈開了潤色，鍵是鏈的代號（free、move、trade……） */
  polish: Record<string, boolean>
  sexrec: boolean
  /**
   * 成人場景的 AI（dev/work/M4-core-scene-ai.md；AI_TASKS 3.5～3.8 節）：off 不問任何場景任務（只剩結束之後整場的正文）；
   * closing 只跑進場（scene_gate）與收尾（reward、sex_record、sink、tendency、relate），預設；full 另外每回合跑 scene_turn 與 scene_talk（花費高，玩家自己打開）。
   * 選填：沒寫就是預設（closing；用 sceneAiOf 讀）。cpp-ai-v1 的形狀（mockups 的 AI0）沒有這一格，所以預設的物件裡不放它。
   */
  sceneAi?: SceneAiMode
  /**
   * 未登錄零件的起名與怪癖（任務 design_part；M4-core-part-ai）：false 時 Game.unregDeliver 不發請求，直接用預設清單的文字交貨。
   * 選填：沒寫就是開（用 partAiOf 讀）。和 sceneAi 一樣，預設的物件裡不放它（cpp-ai-v1 的形狀不變）。
   */
  partAi?: boolean
  /**
   * 判讀的開關（dev/work/M5-core-ai.md；k.intents）：鍵是判讀的 id，false 時 Game.readIntent 不發請求、直接走退路。選填：沒寫的判讀當開（用 intentOn 讀）。
   * 和 sceneAi、partAi 一樣，預設的物件裡不放它（cpp-ai-v1 的形狀不變）。
   */
  intents?: Record<string, boolean>
  /**
   * 文字槽的開關（k.texts）：鍵是文字槽的 id，false 時這一槽不發請求、原本的字留著。選填：沒寫的當開（用 textOn 讀）。
   * 現有的 bg_stream_goal、bg_stream_chat、bg_footage_caption 是同名文字槽（stream_goal、stream_chat、footage_caption）的開關，兩邊都開才算開。
   */
  texts?: Record<string, boolean>
  /**
   * 填表的開關（k.forms；dev/adr/0027 第一節）：鍵是表的 id，false 時這一張不發請求（讀走退路、填不寫回）。選填：沒寫的當開（用 formOn 讀）。
   * 現有的 bg_flavor_shop、bg_flavor_roster、bg_npc_news 是同名的表（flavor_shop、flavor_roster、npc_news）的開關，兩邊都開才算開。
   */
  forms?: Record<string, boolean>
  bg_flavor_shop: boolean
  bg_flavor_roster: boolean
  bg_npc_news: boolean
  bg_stream_goal: boolean
  bg_stream_chat: boolean
  bg_footage_caption: boolean
  /** Agent 模式 */
  agent: boolean
  query_only: boolean
  hook_text: boolean
  hook_block: boolean
  hook_night: boolean
  hook_comm: boolean
  hook_shop: boolean
  lim_hook: number
  lim_visit: number
  lim_event: number
  lim_night: number
  lim_comm: number
  lim_shop: number
  /** 任務鏈列：0 出錯時展開、1 一直展開、2 隱藏 */
  chainbar: number
  /** 每個任務出錯時自動重試的次數（0～3，預設 1），鍵是任務 id；鍵 * 是沒有另外設定的任務用的次數 */
  retry: Record<string, number>
  /** 每個任務用哪個來源，鍵是任務 id，值是來源的名字 */
  src: Record<string, string>
  /** 每個任務的備用來源 */
  fb: Record<string, string>
  /** 成人路由的來源，鍵是 narrate_adult、scene、aftercare…… */
  adult: Record<string, string>
  /**
   * 每個任務的參數（PROMPTS 2.13；M7-ai-core 第 3 項）：鍵是任務的 id，鍵 * 是沒有另外設定的任務用的。runTask 逐欄照「任務自己的 → * → 沒有」帶進 AiRequest.params（paramsFor）。
   * 選填：沒寫就是都不送。和 sceneAi、partAi 一樣，預設的物件裡不放它（cpp-ai-v1 的形狀不變）；sanitizeAiSettings 丟掉不合法的值、空的那一列。
   * 存法照 AiSettings：這台機器的偏好，不進存檔
   */
  params?: Record<string, TaskParams>
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  ai: true, judge_free: true, judge_work: true, judge_other: true, clamp_asked: true, narrate: true, trade_text: true, combat_text: false,
  polish: {}, sexrec: true,
  bg_flavor_shop: true, bg_flavor_roster: true, bg_npc_news: true, bg_stream_goal: true, bg_stream_chat: true, bg_footage_caption: true,
  agent: false, query_only: false, hook_text: true, hook_block: true, hook_night: true, hook_comm: true, hook_shop: true,
  lim_hook: 1, lim_visit: 10, lim_event: 3, lim_night: 10, lim_comm: 10, lim_shop: 10, chainbar: 1,
  retry: {}, src: {}, fb: {}, adult: {},
}

/** 沒有另外指定時，每個任務用哪個來源（mockups 的 SRC0）。 */
export const DEFAULT_TASK_SOURCE: Record<string, string> = {
  judge: '主力', narrate: '主力', design_part: '主力', reward: '便宜的小模型', relate: '便宜的小模型', flavor_shop: '便宜的小模型',
  // 判讀與文字槽的通用任務（M5-core-ai）：格式固定的小事，用便宜的小模型
  intent: '便宜的小模型', text: '便宜的小模型',
}
export const DEFAULT_SOURCE_NAME = '主力'

/**
 * 成人路由：任務走成人路由時看設定的 adult 表，鍵是「成人來源」的名字（PROMPTS 2.13 節：narrate_adult、scene、aftercare、npc_news_adult、image_adult；預設和一般的來源相同）。
 * 寫正文與潤色共用 narrate_adult；場景的三個任務共用 scene；收尾的三個任務共用 aftercare；表裡沒有的任務用自己的 id 當鍵。
 * 收尾的 reward、relate 在主角有說話時走成人路由（0ae；玩家說的話可能是成人內容，自己的來源可能不收），所以也借 aftercare 的來源（待修 0al）；沒說話走一般路由，不看這張表。
 */
export const ADULT_SOURCE_KEY: Record<string, string> = {
  narrate: 'narrate_adult', polish: 'narrate_adult',
  scene_gate: 'scene', scene_turn: 'scene', scene_talk: 'scene',
  sex_record: 'aftercare', sink: 'aftercare', tendency: 'aftercare', reward: 'aftercare', relate: 'aftercare',
  npc_news: 'npc_news_adult', image: 'image_adult',
  // 生圖的預處理與分鏡（M7-image-core；PROMPTS 10.2 節）：成人的那幾張走 image_adult
  image_prompt: 'image_adult', storyboard: 'image_adult',
}
export const RETRY_DEFAULT = 1
export const RETRY_MAX = 3

const record = <T>(v: unknown, pick: (x: unknown) => T | undefined): Record<string, T> => {
  const out: Record<string, T> = {}
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) { const y = pick(x); if (y !== undefined) out[k] = y }
  return out
}

/** 每個任務的溫度範圍與輸出長度的上限（TaskParams）。 */
export const TEMPERATURE_RANGE = [0, 2] as const
export const MAX_TOKENS_RANGE = [1, 128_000] as const
/** topP 的範圍、topK 的下限、兩個 penalty 的範圍（M7-st-chat）。 */
export const TOP_P_RANGE = [0, 1] as const
export const TOP_K_MIN = 1
export const PENALTY_RANGE = [-2, 2] as const

const inRange = (v: unknown, [lo, hi]: readonly [number, number]): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/**
 * 一列任務參數清乾淨：effort 只收 TASK_EFFORTS，temperature 0～2 的有限數字，maxTokens 1～128000 的整數，topP 0～1，topK 1 以上的整數，
 * frequencyPenalty、presencePenalty −2～2；不合法的那一欄丟掉。全丟光回 undefined。
 */
export function sanitizeTaskParams(raw: unknown): TaskParams | undefined {
  if (!isRecord(raw)) return undefined
  const out: TaskParams = {}
  if ((TASK_EFFORTS as readonly unknown[]).includes(raw.effort)) out.effort = raw.effort as TaskEffort
  if (inRange(raw.temperature, TEMPERATURE_RANGE)) out.temperature = raw.temperature
  const m = raw.maxTokens
  if (typeof m === 'number' && Number.isSafeInteger(m) && m >= MAX_TOKENS_RANGE[0] && m <= MAX_TOKENS_RANGE[1]) out.maxTokens = m
  if (inRange(raw.topP, TOP_P_RANGE)) out.topP = raw.topP
  const k = raw.topK
  if (typeof k === 'number' && Number.isSafeInteger(k) && k >= TOP_K_MIN) out.topK = k
  if (inRange(raw.frequencyPenalty, PENALTY_RANGE)) out.frequencyPenalty = raw.frequencyPenalty
  if (inRange(raw.presencePenalty, PENALTY_RANGE)) out.presencePenalty = raw.presencePenalty
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * 這個任務送出去的參數：每一欄照「任務自己的 → preset → * → 沒有」（逐欄：任務自己只設了 effort，溫度照樣用 preset 或 * 的；**暫定讀法**，PROMPTS 2.13 沒寫兩列怎麼疊）。
 * preset 是匯入的酒館預設的取樣（M7-st-chat；只有寫正文、匯入生效時才給；順序也是**暫定**）。一欄都沒有回 undefined（請求不帶 params）。
 */
export function paramsFor(settings: Pick<AiSettings, 'params'>, task: string, preset?: TaskParams): TaskParams | undefined {
  const own = settings.params?.[task], all = settings.params?.['*']
  const out: TaskParams = { ...(all ?? {}), ...(preset ?? {}), ...(own ?? {}) }
  return Object.keys(out).length > 0 ? out : undefined
}

/** 把外面傳進來的設定清乾淨。開關收布林，也收 0／1（cpp-ai-v1 存的是 0／1）；缺的補預設值。 */
export function sanitizeAiSettings(raw: unknown): AiSettings {
  const r = isRecord(raw) ? raw : {}
  const d = DEFAULT_AI_SETTINGS
  const out = { ...d } as unknown as Record<string, unknown>
  for (const [k, dv] of Object.entries(d)) {
    if (typeof dv === 'boolean') out[k] = bool(r[k], dv)
    else if (typeof dv === 'number') out[k] = Math.max(0, int(r[k], dv))
  }
  if ((SCENE_AI_MODES as readonly unknown[]).includes(r.sceneAi)) out.sceneAi = r.sceneAi
  if (r.partAi === true || r.partAi === false || r.partAi === 1 || r.partAi === 0) out.partAi = bool(r.partAi, true)
  const switches = (v: unknown): Record<string, boolean> | undefined => {
    const m = record(v, (x) => (x === true || x === 1 ? true : x === false || x === 0 ? false : undefined))
    return Object.keys(m).length > 0 ? m : undefined
  }
  const intents = switches(r.intents), texts = switches(r.texts), forms = switches(r.forms)
  if (intents) out.intents = intents
  if (texts) out.texts = texts
  if (forms) out.forms = forms
  out.polish = record(r.polish, (x) => (x === true || x === 1 ? true : x === false || x === 0 ? false : undefined))
  out.retry = record(r.retry, (x) => (typeof x === 'number' && Number.isFinite(x) ? clamp(Math.round(x), 0, RETRY_MAX) : undefined))
  for (const k of ['src', 'fb', 'adult'] as const) out[k] = record(r[k], (x) => (typeof x === 'string' && x ? x : undefined))
  const params = record(r.params, sanitizeTaskParams)
  if (Object.keys(params).length > 0) out.params = params
  return out as unknown as AiSettings
}

// ---- 模型來源（PROMPTS 2.13；M7-ai-core 第 5 項） ----

/** 設定頁出現的五家（fake 不在設定頁出現）。 */
export const PROVIDER_IDS = ['anthropic', 'openai', 'openai_compatible', 'gemini', 'vertex'] as const satisfies readonly ProviderId[]
/** 最多幾個來源（PROMPTS 2.13）。 */
export const MAX_SOURCES = 8
/** 來源的 options 最多多大（JSON.stringify 之後的 UTF-8 位元組）。 */
export const SOURCE_OPTIONS_MAX_BYTES = 8 * 1024

/** UTF-8 的位元組數（引擎不用 TextEncoder 之類的瀏覽器 API）。 */
function utf8Length(s: string): number {
  let n = 0
  for (const ch of s) {
    const c = ch.codePointAt(0)!
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
  }
  return n
}

/** 一個普通物件（不是陣列、不是類別的實例），JSON 之後不超過 8 KB；不是的話回 undefined（整個 options 丟掉）。 */
function sanitizeOptions(raw: unknown): Record<string, unknown> | undefined {
  if (!isRecord(raw)) return undefined
  const proto = Object.getPrototypeOf(raw)
  if (proto !== Object.prototype && proto !== null) return undefined
  let text: string | undefined
  try {
    text = JSON.stringify(raw)
  } catch {
    return undefined
  }
  if (typeof text !== 'string' || utf8Length(text) > SOURCE_OPTIONS_MAX_BYTES) return undefined
  return JSON.parse(text) as Record<string, unknown>
}

const isHttpUrl = (v: unknown): v is string => {
  if (typeof v !== 'string') return false
  const m = /^(https?):\/\/[^\s/?#]+/i.exec(v.trim())
  return !!m
}

/**
 * 把外面來的來源清乾淨（設定頁存之前、交給 Game 之前；M7-ai-core 第 5 項）。收陣列或「名字 → 來源」的物件，回「名字 → 來源」：
 * - 整筆丟掉：名字是空的（去頭尾空白之後）、名字和前面的重複、provider 不是 PROVIDER_IDS 之一、模型是空的、已經有 8 個。
 * - 只丟那一欄：baseUrl 不是 http／https 的網址；maxTokens 不是 1～128000 的整數；apiKey 不是非空字串；serverFallback 不是布林；
 *   options 不是普通物件或 JSON 超過 8 KB（整個 options 丟掉，其餘欄位留著）。不認得的欄位丟掉。
 * - 不檢查 options 裡面的鍵（那是服務商的事）。
 */
export function sanitizeSources(raw: unknown): Record<string, ProviderSource> {
  const list: unknown[] = Array.isArray(raw) ? raw : isRecord(raw) ? Object.entries(raw).map(([k, v]) => (isRecord(v) && v.name === undefined ? { ...v, name: k } : v)) : []
  const out: Record<string, ProviderSource> = {}
  let count = 0
  for (const x of list) {
    if (count >= MAX_SOURCES) break
    if (!isRecord(x)) continue
    const name = typeof x.name === 'string' ? x.name.trim() : ''
    const model = typeof x.model === 'string' ? x.model.trim() : ''
    if (!name || Object.hasOwn(out, name) || !(PROVIDER_IDS as readonly unknown[]).includes(x.provider) || !model) continue
    const src: ProviderSource = { name, provider: x.provider as ProviderId, model }
    if (typeof x.apiKey === 'string' && x.apiKey !== '') src.apiKey = x.apiKey
    if (isHttpUrl(x.baseUrl)) src.baseUrl = (x.baseUrl as string).trim()
    if (typeof x.maxTokens === 'number' && Number.isSafeInteger(x.maxTokens) && x.maxTokens >= MAX_TOKENS_RANGE[0] && x.maxTokens <= MAX_TOKENS_RANGE[1]) src.maxTokens = x.maxTokens
    if (typeof x.serverFallback === 'boolean') src.serverFallback = x.serverFallback
    const options = sanitizeOptions(x.options)
    if (options) src.options = options
    out[name] = src
    count++
  }
  return out
}

/** 未登錄零件的起名要不要問 AI（沒寫是要）。 */
export const partAiOf = (settings: Pick<AiSettings, 'partAi'>): boolean => settings.partAi !== false

/** 這個判讀要不要問 AI（沒寫是要）。總開關另外看（settings.ai）。 */
export const intentOn = (settings: Pick<AiSettings, 'intents'>, id: string): boolean => settings.intents?.[id] !== false

/** 舊的 bg_ 開關對到的文字槽（AI_TASKS 4.5 節的三個媒體任務；M5-core-ai）。 */
export const TEXT_SLOT_SWITCH = { stream_goal: 'bg_stream_goal', stream_chat: 'bg_stream_chat', footage_caption: 'bg_footage_caption' } as const

/** 這一槽要不要問 AI（沒寫是要；有舊開關的那三槽，舊開關也要開）。總開關另外看（settings.ai）。 */
export function textOn(settings: Pick<AiSettings, 'texts' | 'bg_stream_goal' | 'bg_stream_chat' | 'bg_footage_caption'>, id: string): boolean {
  if (settings.texts?.[id] === false) return false
  const legacy = (TEXT_SLOT_SWITCH as Record<string, keyof typeof settings>)[id]
  return legacy === undefined ? true : settings[legacy] !== false
}

/** 舊的 bg_ 開關對到的表（AI_TASKS 4.4 節的三個背景任務；dev/adr/0027 第一節）。 */
export const FORM_SWITCH = { flavor_shop: 'bg_flavor_shop', flavor_roster: 'bg_flavor_roster', npc_news: 'bg_npc_news' } as const

/** 這一張表要不要問 AI（沒寫是要；有舊開關的那三張，舊開關也要開）。總開關另外看（settings.ai）。 */
export function formOn(settings: Pick<AiSettings, 'forms' | 'bg_flavor_shop' | 'bg_flavor_roster' | 'bg_npc_news'>, id: string): boolean {
  if (settings.forms?.[id] === false) return false
  const legacy = (FORM_SWITCH as Record<string, keyof typeof settings>)[id]
  return legacy === undefined ? true : settings[legacy] !== false
}

/** 成人場景的 AI 開到哪一層（沒寫是 closing）。 */
export const sceneAiOf = (settings: Pick<AiSettings, 'sceneAi'>): SceneAiMode => settings.sceneAi ?? 'closing'

export function retriesFor(settings: AiSettings, task: string): number {
  return settings.retry[task] ?? settings.retry['*'] ?? RETRY_DEFAULT
}

/**
 * 服務商的總管：照設定替每個任務找出要用的服務商。
 * - 總開關關著：一律沒有（走退路）。
 * - 任務指到的來源用得上（有金鑰，或是 openai_compatible 而且寫了 baseUrl：本機的 Ollama、LM Studio 常常不要金鑰；M7-ai-core 第 5 項），
 *   而且那一家的服務商已經接上（factories 裡有；GameOptions.providers 注入）：用真的。
 * - 否則用假的服務商（有給的話）；沒給就沒有（走退路）。
 * - 備用模型（PROMPTS 2.13）：resolveFallback。
 */
export class ProviderHub {
  /** 真的服務商：照 provider id 註冊（GameOptions.providers 寫進來；ui 的 PROVIDERS） */
  readonly factories: Partial<Record<string, ProviderFactory>> = {}
  private cache = new Map<string, Provider>()

  constructor(public sources: Record<string, ProviderSource> = {}, public fake: Provider | null = null) {}

  /** 換一組來源（設定頁改了來源；Game.setSources）：清掉建好的服務商，之後的請求照新的來源建。 */
  setSources(sources: Record<string, ProviderSource>): void {
    this.sources = sources
    this.cache.clear()
  }

  /** 這個來源接得上真的服務商：那一家已經注入，而且有金鑰（相容 OpenAI 的服務寫了 baseUrl 也算）。 */
  usable(source: ProviderSource | undefined): source is ProviderSource {
    if (!source || !this.factories[source.provider]) return false
    return !!source.apiKey || (source.provider === 'openai_compatible' && !!source.baseUrl)
  }

  private build(source: ProviderSource): Provider {
    const key = `${source.name}/${source.provider}/${source.model}`
    if (!this.cache.has(key)) this.cache.set(key, this.factories[source.provider]!(source))
    return this.cache.get(key)!
  }

  /**
   * 這個任務的備用模型（PROMPTS 2.13；M7-ai-core 第 2 項）。下面幾種回 null（沒有備用，照舊用主要的來源重試）：
   * 總開關關著；走成人路由（成人路由一律沒有備用）；settings.fb[task] 沒設；指到的來源不存在、用不上（沒有金鑰、那一家沒接上）；
   * 和主要的來源同一個名字。備用沒有假的服務商可以退。
   */
  resolveFallback(settings: AiSettings, task: string, o: { adult?: boolean } = {}): Provider | null {
    if (!settings.ai || o.adult) return null
    const name = settings.fb[task]
    if (!name || name === this.sourceNameFor(settings, task, o)) return null
    const source = this.sources[name]
    return this.usable(source) ? this.build(source) : null
  }

  /**
   * 這個任務用哪個來源（名字）。adult：走成人路由（由引擎看狀態決定，不看 AI；AI_TASKS 第 1 節第 9 條）：設定的 adult 表有指定就用它，
   * 沒有指定就和一般的一樣（成人的來源預設和一般的相同）。
   */
  sourceNameFor(settings: AiSettings, task: string, o: { adult?: boolean } = {}): string {
    if (o.adult) {
      const adult = settings.adult[ADULT_SOURCE_KEY[task] ?? task]
      if (adult) return adult
    }
    return settings.src[task] ?? this.defaultNameFor(settings, task)
  }

  /**
   * 沒指定來源時這個任務用哪個（0kh）：預設的名字（「主力」「便宜的小模型」）真的有這個來源就用它；
   * 玩家的來源不叫這個名字時，不指到不存在的名字，退回主要任務「判定」用的來源（它沒有或接不上就是第一個接得上的來源，再沒有就是第一個來源）。
   * 一個來源都沒有時回預設的名字（說明文字還寫得出名字）。設定頁顯示的「預設（…）」也問這裡，玩家看到的和實際用的一致。
   */
  defaultNameFor(settings: AiSettings, task: string): string {
    const want = DEFAULT_TASK_SOURCE[task] ?? DEFAULT_SOURCE_NAME
    if (this.sources[want]) return want
    const names = Object.keys(this.sources)
    if (names.length === 0) return want
    const judge = settings.src.judge ?? DEFAULT_TASK_SOURCE.judge ?? DEFAULT_SOURCE_NAME
    const order = [judge, ...names]
    return order.find((n) => this.usable(this.sources[n])) ?? order.find((n) => this.sources[n]) ?? want
  }

  resolve(settings: AiSettings, task: string, o: { adult?: boolean } = {}): Provider | null {
    if (!settings.ai) return null
    const source = this.sources[this.sourceNameFor(settings, task, o)]
    return this.usable(source) ? this.build(source) : this.fake
  }
}
