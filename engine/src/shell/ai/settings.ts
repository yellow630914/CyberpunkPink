// L7 外殼：AI 的設定。形狀沿用介面那邊 localStorage 鍵 cpp-ai-v1 的物件（docs/mockups/settings.html 的 AI0），
// 所以 ui 的 store 把讀到的物件原樣傳進來就行。引擎只收設定物件，不碰 localStorage。
// 這是這台機器的偏好，所有存檔共用，不進存檔（AI_TASKS 2.5 節）。

import type { ProviderFactory, ProviderSource, Provider } from './provider'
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
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  ai: true, judge_free: true, judge_work: true, judge_other: true, clamp_asked: true, narrate: true, trade_text: true, combat_text: false,
  polish: {}, sexrec: true,
  bg_flavor_shop: true, bg_flavor_roster: true, bg_npc_news: true, bg_stream_goal: true, bg_stream_chat: true, bg_footage_caption: true,
  agent: false, query_only: false, hook_text: true, hook_block: true, hook_night: true, hook_comm: true, hook_shop: true,
  lim_hook: 1, lim_visit: 10, lim_event: 3, lim_night: 10, lim_comm: 10, lim_shop: 10, chainbar: 0,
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
 */
export const ADULT_SOURCE_KEY: Record<string, string> = {
  narrate: 'narrate_adult', polish: 'narrate_adult',
  scene_gate: 'scene', scene_turn: 'scene', scene_talk: 'scene',
  sex_record: 'aftercare', sink: 'aftercare', tendency: 'aftercare',
  npc_news: 'npc_news_adult', image: 'image_adult',
}
export const RETRY_DEFAULT = 1
export const RETRY_MAX = 3

const record = <T>(v: unknown, pick: (x: unknown) => T | undefined): Record<string, T> => {
  const out: Record<string, T> = {}
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) { const y = pick(x); if (y !== undefined) out[k] = y }
  return out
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
  const intents = switches(r.intents), texts = switches(r.texts)
  if (intents) out.intents = intents
  if (texts) out.texts = texts
  out.polish = record(r.polish, (x) => (x === true || x === 1 ? true : x === false || x === 0 ? false : undefined))
  out.retry = record(r.retry, (x) => (typeof x === 'number' && Number.isFinite(x) ? clamp(Math.round(x), 0, RETRY_MAX) : undefined))
  for (const k of ['src', 'fb', 'adult'] as const) out[k] = record(r[k], (x) => (typeof x === 'string' && x ? x : undefined))
  return out as unknown as AiSettings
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

/** 成人場景的 AI 開到哪一層（沒寫是 closing）。 */
export const sceneAiOf = (settings: Pick<AiSettings, 'sceneAi'>): SceneAiMode => settings.sceneAi ?? 'closing'

export function retriesFor(settings: AiSettings, task: string): number {
  return settings.retry[task] ?? settings.retry['*'] ?? RETRY_DEFAULT
}

/**
 * 服務商的總管：照設定替每個任務找出要用的服務商。
 * - 總開關關著：一律沒有（走退路）。
 * - 任務指到的來源有金鑰、而且那一家的服務商已經接上（factories 裡有）：用真的。
 * - 否則用假的服務商（有給的話）；沒給就沒有（走退路）。
 */
export class ProviderHub {
  /** 真的服務商：照 provider id 註冊。M0 是空的 */
  readonly factories: Partial<Record<string, ProviderFactory>> = {}
  private cache = new Map<string, Provider>()

  constructor(public sources: Record<string, ProviderSource> = {}, public fake: Provider | null = null) {}

  /**
   * 這個任務用哪個來源（名字）。adult：走成人路由（由引擎看狀態決定，不看 AI；AI_TASKS 第 1 節第 9 條）：設定的 adult 表有指定就用它，
   * 沒有指定就和一般的一樣（成人的來源預設和一般的相同）。
   */
  sourceNameFor(settings: AiSettings, task: string, o: { adult?: boolean } = {}): string {
    if (o.adult) {
      const adult = settings.adult[ADULT_SOURCE_KEY[task] ?? task]
      if (adult) return adult
    }
    return settings.src[task] ?? DEFAULT_TASK_SOURCE[task] ?? DEFAULT_SOURCE_NAME
  }

  resolve(settings: AiSettings, task: string, o: { adult?: boolean } = {}): Provider | null {
    if (!settings.ai) return null
    const source = this.sources[this.sourceNameFor(settings, task, o)]
    const factory = source ? this.factories[source.provider] : undefined
    if (source?.apiKey && factory) {
      const key = `${source.name}/${source.provider}/${source.model}`
      if (!this.cache.has(key)) this.cache.set(key, factory(source))
      return this.cache.get(key)!
    }
    return this.fake
  }
}
