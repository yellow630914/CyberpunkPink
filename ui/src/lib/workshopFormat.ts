import type { AiErrorKind } from '@engine/src'
import { aiErrorText } from '@engine/src'
import { clipChars } from './displayName'

/**
 * AI 工坊的顯示用字（只整理，不算任何規則）：毫秒、百分比、token、錯誤分類、試跑的狀態名。
 */
export const fmtMs = (ms: number | null | undefined): string => (ms === null || ms === undefined ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1)} 秒` : `${Math.round(ms)} 毫秒`)
export const fmtPct = (r: number | null | undefined): string => (r === null || r === undefined ? '—' : `${Math.round(r * 100)}%`)
export const fmtNum = (n: number): string => n.toLocaleString('en-US')
export const fmtCost = (c: number | undefined): string => (c === undefined ? '—' : `$${c.toFixed(c < 1 ? 4 : 2)}`)
export const kindText = (k: AiErrorKind): string => aiErrorText(k)

export const TRIAL_STATUS: Record<string, { name: string; tone: 'ok' | 'warn' | 'bad' | 'dim' }> = {
  done: { name: '通過', tone: 'ok' }, fallback: { name: '沒用 AI 的結果', tone: 'warn' }, failed: { name: '失敗', tone: 'bad' }, cancelled: { name: '已取消', tone: 'dim' }, invalid: { name: '輸入不合這個任務', tone: 'bad' },
}

/** 一個值顯示成文字（物件縮排；文字原樣）。 */
export const showValue = (v: unknown): string => (v === undefined ? '（沒有）' : typeof v === 'string' ? v : JSON.stringify(v, null, 2))

/** 一段很長的文字只顯示前面（畫面上的預覽；全文在展開的區塊裡）。 */
export const head = (s: string, n = 80): string => (Array.from(s).length <= n ? s : `${clipChars(s, n)}…`)
