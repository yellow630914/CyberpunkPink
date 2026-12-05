import type { PromptBlock, StImportResult, StItem, StReport } from '@engine/src'
import { ST_LIMITS, readImported, stEditedIds, stVolatileEntries } from '@engine/src'

/**
 * 酒館預設的畫面整理（M7-ui-st；只整理，不寫規則）：條目清單的列、分組的框、報告的四段、預覽「這一次送了哪些條目」。
 * 開關與單選一律是引擎的 setStEntry、setStImported；匯入的內容原樣給畫面，這裡不看內容、不改內容。
 */

/** 匯入視窗頂端固定的那段話（PROMPTS 2.6）。 */
export const ST_NOTICE = '這個功能匯入 SillyTavern 預設裡的提示詞條目、巨集、取樣與請求設定、正則，盡量照原樣保留它對 AI 的文風與寫法控制。預設只影響正文；遊戲的規則、結果與數字不受預設影響。預設裡的酒館助手（TavernHelper）、SPreset 等擴充的腳本、前端美化與介面不會執行，匯入時會列出略過了什麼。不保證效果和在 SillyTavern 裡完全相同。'

/** 單條文字的上限（引擎的 ST_LIMITS.entryChars；文字框的 maxlength） */
export const ST_ENTRY_MAX = ST_LIMITS.entryChars

/** 替換字串超過這個字數預設折起來。 */
export const ST_FOLD_CHARS = 400

export interface StRow {
  id: string
  name: string
  role: 'system' | 'user' | 'assistant'
  /** 位置的說明：前段、聊天紀錄之後、深度 N */
  where: string
  chars: number
  on: boolean
  /** 槽位（由遊戲提供）：沒有文字、沒有開關 */
  marker: boolean
  group?: { name: string; exclusive: boolean }
  /** 前段每次都不同的巨集（會讓快取失效）：只提醒 */
  volatile: boolean
  /** 玩家改過字（引擎的 stEditedIds）：可以還原成匯入的原文 */
  edited: boolean
  text: string
}

export interface StSection { group?: { name: string; exclusive: boolean }; rows: StRow[] }

export interface StInfo {
  name: string
  on: boolean
  total: number
  enabled: number
  sampling: string[]
  prefill: boolean
  rows: StRow[]
  sections: StSection[]
}

const placeText = (p: 'front' | 'late' | { depth: number }): string => (p === 'front' ? '前段' : p === 'late' ? '聊天紀錄之後' : `深度 ${p.depth}`)

/** 取樣的一行行摘要（只列有值的欄位，數字原樣）。 */
export function samplingLines(s: unknown): string[] {
  if (typeof s !== 'object' || s === null) return []
  const r = s as Record<string, unknown>
  const names: Array<[string, string]> = [['temperature', '溫度'], ['top_p', 'top_p'], ['top_k', 'top_k'], ['frequency_penalty', '頻率懲罰'], ['presence_penalty', '存在懲罰'], ['max_tokens', '上限字元'], ['effort', '思考力度']]
  return names.filter(([k]) => r[k] !== undefined).map(([k, n]) => `${n} ${String(r[k])}`)
}

/** 讀 Promptset.imported 給畫面；沒有匯入回 null。 */
export function stInfo(imported: unknown): StInfo | null {
  const b = readImported(imported)
  if (!b) return null
  const raw = (typeof imported === 'object' && imported !== null ? imported : {}) as { sampling?: unknown }
  const volatile = new Set(stVolatileEntries(b))
  const edited = new Set(stEditedIds({ imported }))
  const rows: StRow[] = b.entries.map((e) => ({
    id: e.id, name: e.name, role: e.role, where: placeText(e.place), chars: e.text.length, on: e.on, marker: e.marker !== undefined,
    ...(e.group ? { group: e.group } : {}), volatile: volatile.has(e), edited: edited.has(e.id), text: e.text,
  }))
  const sections: StSection[] = []
  for (const r of rows) {
    const last = sections[sections.length - 1]
    if (last && r.group && last.group && last.group.name === r.group.name && last.group.exclusive === r.group.exclusive) last.rows.push(r)
    else sections.push({ ...(r.group ? { group: r.group } : {}), rows: [r] })
  }
  return {
    name: b.name, on: b.on, total: rows.length, enabled: rows.filter((r) => r.on && !r.marker).length,
    sampling: samplingLines(raw.sampling), prefill: !!b.prefill, rows, sections,
  }
}

export type ReportKey = 'kept' | 'adapted' | 'skipped' | 'warnings'
export const REPORT_PARTS: Array<[ReportKey, string]> = [['warnings', '提醒'], ['kept', '照原樣'], ['adapted', '改用遊戲的做法'], ['skipped', '略過']]

/** 報告的一項怎麼寫成一行：名字（有的話）加原因；字數（有的話）。內容不引用、不另外判斷。 */
export const itemLine = (i: StItem): { name: string; why: string; size: string } => ({ name: i.name ?? '', why: i.why, size: i.size !== undefined && i.what !== 'script' ? `${i.size.toLocaleString('en-US')}` : '' })

export const reportCount = (r: StReport): number => r.kept.length + r.adapted.length + r.skipped.length + r.warnings.length

/** 報告上方一行的重點數字（引擎的 counts）。 */
export function countsLine(res: StImportResult): string {
  const c = res.report.counts
  if (res.kind === 'worldbook') return `世界書條目 ${c.lore ?? 0} 條`
  return `條目 ${c.prompts ?? 0}、開著 ${c.enabled ?? 0}、正則 ${c.regex ?? 0}、腳本 ${c.scripts ?? 0}`
}

/** 預覽：這一次送了哪些條目（composed.st 的 system 與 before 裡的 st.entry 塊）與對話紀錄的則數。 */
export function sentEntries(st: { system: PromptBlock[]; before: PromptBlock[] } | undefined, names: Map<string, string>): { items: Array<{ id: string; name: string; role: string }>; history: number } {
  if (!st) return { items: [], history: 0 }
  const items: Array<{ id: string; name: string; role: string }> = []
  for (const b of [...st.system, ...st.before]) {
    const m = /^st\.entry:(.+)$/.exec(b.id)
    if (m) items.push({ id: m[1]!, name: names.get(m[1]!) ?? m[1]!, role: b.role ?? 'system' })
  }
  return { items, history: st.before.filter((b) => /^st\.history:/.test(b.id)).length }
}

/** 報告項目的類別名（引擎的 StWhat）。 */
export const WHAT_NAME: Record<string, string> = {
  file: '檔案', entry: '條目', order: '順序', marker: '槽位', prefill: '預填', group: '分組', spreset: 'SPreset', macro: '巨集', regex: '正則',
  sampling: '取樣', setting: '設定', script: '腳本', extension: '擴充', tag: '標籤', lore: '世界書',
}
export const whatName = (w: string): string => WHAT_NAME[w] ?? w

/** 檔案種類的名字。 */
export const KIND_NAME: Record<string, string> = { preset: 'chat completion 預設', legacy: '舊的三鍵預設', worldbook: '世界書' }
