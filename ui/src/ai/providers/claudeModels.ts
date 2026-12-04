// Claude 模型的能力表（Anthropic 服務商用）。照模型名稱的樣式記：思考怎麼送、不送 thinking 時會不會思考、收不收取樣參數、有沒有伺服器端的拒絕備援。
//
// 這張表會過時。Anthropic 的 Models API（models.list 回的 capabilities）有各款模型真正的能力；之後可以改成執行時查，這張表只當查不到時的備案。

export interface ClaudeModelInfo {
  /** adaptive：thinking: { type: 'adaptive' }（現在的模型）；budget：thinking: { type: 'enabled', budget_tokens }（舊的模型） */
  thinking: 'adaptive' | 'budget'
  /** 不送 output_config.effort 時模型自己用的深度（只是記錄，供說明用；沒有就不寫） */
  defaultEffort?: string
  /** 不送 thinking 時模型會不會思考（Opus 4.7、4.8 不會，要明確送 adaptive） */
  thinksByDefault: boolean
  /** 收不收 temperature、top_p、top_k（現在的模型一律不收） */
  temperature: boolean
  /** 收不收預填（最後一則是 assistant；現在的模型會拒絕） */
  prefill: boolean
  /** 有沒有伺服器端的拒絕備援（fallbacks: 'default'；beta server-side-fallback-2026-07-01） */
  serverFallback: boolean
}

/** 現在的模型（也是認不得的名稱的處理方式）：adaptive、不收取樣參數、不收預填、不帶備援。 */
const CURRENT: ClaudeModelInfo = { thinking: 'adaptive', thinksByDefault: true, temperature: false, prefill: false, serverFallback: false }
const LEGACY: ClaudeModelInfo = { thinking: 'budget', thinksByDefault: false, temperature: true, prefill: true, serverFallback: false }

/** 有伺服器端拒絕備援的模型（Q15）。 */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-1', 'claude-sonnet-5-5'])

/** 前面的先比對。樣式比對的是去掉日期尾巴（-20251001）之後的名稱。 */
const TABLE: Array<[RegExp, Partial<ClaudeModelInfo>]> = [
  [/^claude-sonnet-5-5$/, { defaultEffort: 'high' }],
  [/^claude-haiku-5-5$/, { defaultEffort: 'medium' }],
  [/^claude-opus-5-5$/, { defaultEffort: 'medium' }],
  // Opus 4.7、4.8：adaptive，但不送 thinking 就不思考
  [/^claude-opus-4-[78]$/, { thinksByDefault: false }],
  // Opus／Sonnet 4.6：adaptive
  [/^claude-(opus|sonnet)-4-6$/, { thinksByDefault: false }],
]
/** 舊的模型：Claude 3 系列、4.0～4.5（Haiku 4.5、Opus 4.5 都用預算） */
const LEGACY_PATTERN = /^claude-3|^claude-(opus|sonnet|haiku)-[34](-[0-5])?$/

export function claudeModelInfo(model: string): ClaudeModelInfo {
  const name = model.trim().toLowerCase().replace(/-\d{8}$/, '')
  const base = LEGACY_PATTERN.test(name) ? LEGACY : CURRENT
  let info: ClaudeModelInfo = { ...base }
  for (const [re, patch] of TABLE) if (re.test(name)) { info = { ...info, ...patch }; break }
  info.serverFallback = FALLBACK_MODELS.has(name)
  return info
}

/** 設定頁的模型建議：兩款預設的放最前面（DECISIONS「M7 第二批裁決」第 8 條）。 */
export const CLAUDE_MODEL_HINTS: Array<{ id: string; note?: string }> = [
  { id: 'claude-sonnet-5-5', note: '預設的主力' },
  { id: 'claude-haiku-5-5', note: '便宜的任務用（AI_TASKS 第 4 節標「小」的）' },
  { id: 'claude-opus-5-5' },
]
