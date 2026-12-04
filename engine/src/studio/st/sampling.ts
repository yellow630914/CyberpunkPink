// 取樣與請求設定（M7-st-import 第 6 項；PROMPTS 2.6 對應表「取樣與請求設定」）：只放進 block.sampling，只套在寫正文。
// 其他頂層的鍵：認得而由別的地方處理的不列；本遊戲沒有的列進略過（只寫鍵名，不讀值）。

import type { StReportBuilder } from './report'
import { safeKey } from './report'
import { ST_LIMITS } from './types'
import type { StEffort, StSampling } from './types'

const COPY = ['temperature', 'top_p', 'top_k', 'frequency_penalty', 'presence_penalty'] as const
const EFFORTS: readonly StEffort[] = ['low', 'medium', 'high', 'xhigh', 'max']

/** 由匯入的其他地方處理的頂層鍵（不列進略過）。 */
export const ST_HANDLED_KEYS: readonly string[] = [
  'prompts', 'prompt_order', 'extensions', ...COPY, 'openai_max_tokens', 'reasoning_effort',
  'assistant_prefill', 'continue_prefill', 'assistant_impersonation', 'squash_system_messages', 'function_calling',
  'main_prompt', 'nsfw_prompt', 'jailbreak_prompt',
]

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function readStSampling(p: Record<string, unknown>, r: StReportBuilder): StSampling {
  const s: StSampling = {}
  for (const k of COPY) {
    const v = num(p[k])
    if (v === undefined) continue
    s[k] = v
    r.kept('sampling', '照原樣，只套在寫正文', k)
  }
  const mt = num(p.openai_max_tokens)
  if (mt !== undefined) {
    const [lo, hi] = ST_LIMITS.maxTokens
    const v = Math.min(hi, Math.max(lo, Math.round(mt)))
    s.max_tokens = v
    if (v !== mt) r.adapted('sampling', `openai_max_tokens 夾在 ${lo}～${hi}（改成 ${v}）`, 'openai_max_tokens')
    else r.kept('sampling', '照原樣，當成寫正文的 max_tokens', 'openai_max_tokens')
  }
  if (typeof p.reasoning_effort === 'string') {
    const e = p.reasoning_effort.trim().toLowerCase()
    if ((EFFORTS as readonly string[]).includes(e)) {
      s.effort = e as StEffort
      r.kept('sampling', '照原樣，當成寫正文的思考強度', 'reasoning_effort')
    } else if (e === 'min' || e === 'minimal') {
      s.effort = 'low'
      r.adapted('sampling', `${e} 換成 low`, 'reasoning_effort')
    } else if (e !== '' && e !== 'auto') {
      r.skipped('sampling', '認不得的思考強度，不設', 'reasoning_effort')
    }
  }
  if (s.temperature !== undefined || s.top_p !== undefined || s.top_k !== undefined) {
    r.warn('sampling', 'Anthropic 現在的模型不收溫度、top_p、top_k；用這個預設接 Anthropic 時這三個不送')
  }
  return s
}

/** 其他頂層的鍵：function_calling 改用遊戲自己的工具；其餘本遊戲沒有，列進略過。 */
export function reportStSettings(p: Record<string, unknown>, r: StReportBuilder): void {
  if (p.function_calling === true) r.adapted('setting', '預設的工具呼叫不執行，改用本遊戲自己的工具', 'function_calling')
  for (const k of Object.keys(p)) {
    if (ST_HANDLED_KEYS.includes(k)) continue
    r.skipped('setting', '本遊戲沒有這個設定，略過', safeKey(k))
  }
}
