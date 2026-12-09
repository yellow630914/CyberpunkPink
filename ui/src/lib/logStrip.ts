/**
 * 手機地圖分頁底下固定的那一條最新日誌（0ac）：只挑最新一則的一行字，過長交給 CSS 省略。
 * 日誌 entries 是新的在前（store 的 log）；摘要沒有就取正文第一段；都沒有回 null（不畫那一條）。
 */
export interface StripSource { time: string; place: string; summary?: string; prose: string[] }
export function latestLogLine(entries: readonly StripSource[]): { meta: string; text: string } | null {
  const e = entries[0]
  if (!e) return null
  const text = (e.summary ?? e.prose[0] ?? '').replace(/\s+/g, ' ').trim()
  return text === '' ? null : { meta: `${e.time} · ${e.place}`, text }
}
