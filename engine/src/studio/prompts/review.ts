// studio/prompts：請 AI 看一下（M7-studio-trial；PROMPTS 2.10 的選用檢查、5.11 的 prompt_review）。
// reviewInputOf：從玩家的提示詞組（和預設比較）挑出玩家改過、新增的塊，連同現在有效的硬規則，組成 prompt_review 的輸入（純函式）。
// runPromptReview：真的問 AI 一次（Game.prompts.run，請求的 meta.chain 是 review），回一列建議（哪一塊、哪一段、問題、建議怎麼改）。**只建議**：不擋存檔、不改提示詞組、不改遊戲狀態、不進任務鏈。
// 建議只談矛盾、模糊、互相打架；不談用詞合不合適，引擎也不比對任何文字的內容（不做詞表檢查）。

import type { ClampNote } from '../../core'
import { clone } from '../../core'
import type { AiErrorKind, AttemptLog, Game, Promptset } from '../../shell'
import { sanitizePromptset } from '../../shell'
import type { PromptReviewBlock, PromptReviewInput, ReviewKind, ReviewSuggestion } from '../../shell/ai/promptReview'
import { PROMPT_REVIEW_TASK, REVIEW_CHAIN, REVIEW_KINDS } from '../../shell/ai/promptReview'
import type { CompareKind } from './compare'
import { comparePrompts } from './compare'
import type { PromptsCtx } from './ctx'
import { promptsCtx } from './ctx'
import type { UsageRecord } from './usage'
import { usageRecordsOf } from './usage'

export type { PromptReviewBlock, PromptReviewInput, ReviewKind, ReviewSuggestion }
export { PROMPT_REVIEW_TASK, REVIEW_CHAIN, REVIEW_KINDS }

/** 一次最多送幾塊、每一塊最多送幾字（多的不送；reviewInputOf 的 omitted 記下被略過的）。 */
export const REVIEW_MAX_BLOCKS = 40
export const REVIEW_BLOCK_CHARS = 8_000

export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = { conflict: '矛盾', vague: '模糊', clash: '互相打架' }

/** 看哪幾種列：玩家寫的文字（任務的段落、前後段自訂、共用區塊、文風、自訂條目）。正則、清理、變數、開關不是文字。 */
const TEXT_KINDS: readonly CompareKind[] = ['section', 'task_pre', 'task_post', 'shared', 'style', 'custom']

export interface ReviewPlan {
  input: PromptReviewInput
  /** 超過上限沒送的塊的數量 */
  omitted: number
  /** 被截短的塊（id） */
  truncated: string[]
}

/**
 * 組輸入：玩家改過（status 是 player 或 both）或新增的文字塊，預設的全文放在 default；現在有效的硬規則（預設資料的 hard，扣掉玩家關掉的）與關掉的編號。
 * 沒有任何改過的塊時 input.blocks 是空的（runPromptReview 不會問 AI）。純函式：不改傳進來的提示詞組。
 */
export function reviewInputOf(ctx: Pick<PromptsCtx, 'defaults' | 'defaultsAt'>, set: Promptset): ReviewPlan {
  const rows = comparePrompts(ctx, set).rows.filter((r) => (r.status === 'player' || r.status === 'both') && TEXT_KINDS.includes(r.kind) && typeof r.mine === 'string' && r.mine.trim() !== '')
  const truncated: string[] = []
  const cut = (id: string, s: string): string => {
    if (s.length <= REVIEW_BLOCK_CHARS) return s
    if (!truncated.includes(id)) truncated.push(id)
    return s.slice(0, REVIEW_BLOCK_CHARS)
  }
  const blocks: PromptReviewBlock[] = rows.slice(0, REVIEW_MAX_BLOCKS).map((r): PromptReviewBlock => {
    const dflt = r.theirs ?? r.base
    return { id: r.key, label: r.label, mine: cut(r.key, r.mine!), ...(dflt !== undefined && dflt !== '' ? { default: cut(r.key, dflt) } : {}) }
  })
  const off = Object.entries(set.hard).filter(([, v]) => v === false).map(([k]) => k).sort()
  const hard = Object.entries(ctx.defaults.hard).filter(([k, t]) => !off.includes(k) && typeof t === 'string' && t.trim() !== '').map(([id, text]) => ({ id, text: text as string }))
  return { input: { blocks, hard, hardOff: off }, omitted: Math.max(0, rows.length - REVIEW_MAX_BLOCKS), truncated }
}

/**
 * @deprecated 空操作（M7-engine-followups 第 1 項）：prompt_review 現在由 Game 在每個 kernel 上登記（shell/game.ts 的 useKernel），不必再補登。
 * 留著只是讓舊的呼叫照樣編得過；之後可以拿掉。
 */
export function ensurePromptReviewTask(_game: Game): void {}

/** 一條建議，加上畫面要的：指到的那一塊的位置與那一段在原文的位置。 */
export interface ReviewItem extends ReviewSuggestion {
  /** 指到的那一塊的位置名（narrate／role） */
  label: string
  /** 打架的另一塊的位置名 */
  withLabel?: string
  kindLabel: string
  /** excerpt 在那一塊全文裡的起點（excerpt 是空的或找不到是 null；畫面標出那一段用） */
  at: number | null
}

export interface PromptReviewResult {
  /**
   * done 拿到建議（可以是空的：AI 看完沒有意見）；empty 沒有改過的塊，沒有問 AI；unavailable AI 關著或沒有回應（退路）；
   * failed 失敗（金鑰錯、被拒絕……；error 有原因）；cancelled 取消
   */
  status: 'done' | 'empty' | 'unavailable' | 'failed' | 'cancelled'
  items: ReviewItem[]
  /** 這一次看了哪幾塊 */
  plan: ReviewPlan
  clamps: ClampNote[]
  error?: { kind: AiErrorKind; message: string; details: string[] }
  /** 這一次的請求紀錄（不算試跑）：交給用量統計 */
  records: UsageRecord[]
}

export interface ReviewOpts {
  /** 要看的提示詞組；沒給用遊戲現在用的（null 或沒有是全部照預設，沒有改過的塊） */
  promptset?: unknown
  signal?: AbortSignal
  save?: string
  sourceName?: string | ((log: AttemptLog) => string)
}

/**
 * 請 AI 看一下（見檔頭）。看的是玩家的提示詞組，但請求本身用預設的提示詞（不受玩家的提示詞組影響，也不把玩家的前後段自訂帶進審稿人的請求）。
 * 永遠不丟錯；不改遊戲狀態與傳進來的提示詞組。
 */
export async function runPromptReview(game: Game, o: ReviewOpts = {}): Promise<PromptReviewResult> {
  const raw = o.promptset === undefined ? game.prompts.promptset : o.promptset
  const set = raw === null || raw === undefined ? null : sanitizePromptset(clone(raw)).set
  const plan = set ? reviewInputOf(promptsCtx(game), set) : { input: { blocks: [], hard: [], hardOff: [] }, omitted: 0, truncated: [] }
  const base = { items: [] as ReviewItem[], plan, clamps: [] as ClampNote[], records: [] as UsageRecord[] }
  if (plan.input.blocks.length === 0) return { status: 'empty', ...base }
  if (o.signal?.aborted) return { status: 'cancelled', ...base, error: { kind: 'cancel', message: '取消', details: [] } }
  // 工具任務：Game.prompts.run（請求的 meta.chain 是 review，不是 trial）
  const outcome = await game.prompts.run(PROMPT_REVIEW_TASK, plan.input, { chain: REVIEW_CHAIN, promptset: null, ...(o.signal ? { signal: o.signal } : {}) })
  const records = usageRecordsOf(PROMPT_REVIEW_TASK, outcome, { trial: false, ...(o.save !== undefined ? { save: o.save } : {}), ...(o.sourceName !== undefined ? { source: o.sourceName } : {}) })
  if (outcome.status === 'failed') {
    const cancelled = outcome.error?.kind === 'cancel'
    return { status: cancelled ? 'cancelled' : 'failed', ...base, records, ...(outcome.error ? { error: clone(outcome.error) } : {}) }
  }
  // 退路（AI 關著、或自動重試都沒拿到合格的回應）：沒有建議，照實說
  if (outcome.status === 'fallback') return { status: 'unavailable', ...base, records, ...(outcome.error ? { error: clone(outcome.error) } : {}) }
  const byId = new Map(plan.input.blocks.map((b) => [b.id, b]))
  const value = outcome.value as { suggestions: ReviewSuggestion[] }
  const items = value.suggestions.map((s): ReviewItem => {
    const block = byId.get(s.block)!
    const at = s.excerpt === '' ? -1 : block.mine.indexOf(s.excerpt)
    return {
      ...s, label: block.label, ...(s.with !== undefined ? { withLabel: byId.get(s.with)?.label ?? s.with } : {}), kindLabel: REVIEW_KIND_LABEL[s.kind], at: at < 0 ? null : at,
    }
  })
  return { status: 'done', items, plan, clamps: clone(outcome.clamps), records }
}
