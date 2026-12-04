// 匯入報告的小工具：四類清單加計數。每一項都要有 why；name 只放名字（條目名、鍵名、標籤名），不引用內容、不寫網址。

import { ST_COUNT_KEYS } from './types'
import type { StItem, StReport, StWhat } from './types'

export interface StReportBuilder {
  report: StReport
  kept(what: StWhat, why: string, name?: string, size?: number): void
  adapted(what: StWhat, why: string, name?: string, size?: number): void
  skipped(what: StWhat, why: string, name?: string, size?: number): void
  warn(what: StWhat, why: string, name?: string, size?: number): void
  count(key: string, n?: number): void
}

const item = (what: StWhat, why: string, name?: string, size?: number): StItem => ({
  what, ...(name !== undefined && name !== '' ? { name } : {}), why, ...(size !== undefined ? { size } : {}),
})

export function newReport(): StReportBuilder {
  const counts: Record<string, number> = {}
  for (const k of ST_COUNT_KEYS) counts[k] = 0
  const report: StReport = { kept: [], adapted: [], skipped: [], warnings: [], counts }
  return {
    report,
    kept: (w, why, n, s) => void report.kept.push(item(w, why, n, s)),
    adapted: (w, why, n, s) => void report.adapted.push(item(w, why, n, s)),
    skipped: (w, why, n, s) => void report.skipped.push(item(w, why, n, s)),
    warn: (w, why, n, s) => void report.warnings.push(item(w, why, n, s)),
    count: (k, n = 1) => void (counts[k] = (counts[k] ?? 0) + n),
  }
}

/** 鍵名進報告前：像網址或主機名稱的不寫（匯入不保存網址），太長截斷。 */
export const safeKey = (k: string): string =>
  /:\/\/|^www\.|^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/i.test(k) ? '（鍵名像網址，不列）' : k.length > 60 ? `${k.slice(0, 60)}…` : k

/** 名字的長度上限（報告裡的名字只是給人認，太長截斷）。 */
export const nameOf = (v: unknown, fallback: string): string => {
  const s = typeof v === 'string' && v.trim() ? v.trim() : fallback
  return s.length > 80 ? `${s.slice(0, 80)}…` : s
}
