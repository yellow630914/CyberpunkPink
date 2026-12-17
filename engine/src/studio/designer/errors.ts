// 任務設計師的錯誤怎麼給玩家看（QD-7；dev/adr/0125）：面板只顯示第一句白話，技術細節（網址、英文例外）收在可展開的「細節」。純函式。

import type { QuestDesign } from './types'

/** 面板要顯示的錯誤：head 是第一句白話；more 是其餘的句子與技術細節（面板收在可展開的地方，不直接顯示）。 */
export interface DesignerErrorBrief {
  head: string
  more: string[]
}

/** 錯誤的種類是「驗證不過、格式不對」：它的 details 是一條一句的檢查結果（玩家看得懂，列在階段底下）；其他種類的 details 是技術細節。 */
export const isLineError = (kind: string | undefined): boolean => kind === 'validation' || kind === 'format'

/**
 * 一個失敗（QuestDesign.error）拆成第一句白話與其餘。第一句是到第一個句號為止（沒有句號就整句）；
 * 驗證不過、格式不對沒有可說的白話：寫「這一階段沒有拿到合格的稿」，檢查結果由階段底下列。
 */
export function designerErrorBrief(error: { kind?: string; message?: string; details?: readonly string[] } | undefined | null): DesignerErrorBrief {
  if (!error) return { head: '這一次沒成功。', more: [] }
  if (isLineError(error.kind)) return { head: '這一階段沒有拿到合格的稿。', more: [] }
  const message = (typeof error.message === 'string' ? error.message : '').trim()
  const at = message.indexOf('。')
  const head = message === '' ? '這一次沒成功。' : at >= 0 ? message.slice(0, at + 1) : message
  const rest = at >= 0 ? message.slice(at + 1).trim() : ''
  const details = (Array.isArray(error.details) ? error.details : []).filter((x): x is string => typeof x === 'string' && x.trim() !== '' && x.trim() !== message)
  return { head, more: [...(rest !== '' ? [rest] : []), ...details] }
}

/** 面板要不要給「請 AI 再修一次」：有哪一階段失敗了、或整條檢查有錯誤。 */
export function designerNeedsFix(design: QuestDesign): boolean {
  return (['outline', 'nodes', 'rewards'] as const).some((s) => design.status[s] === 'failed') || design.problems.some((p) => p.problem.level === 'error')
}
