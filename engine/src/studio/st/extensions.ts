// 擴充與腳本（M7-st-import 第 7 項；PROMPTS 2.6「腳本一律不執行、不偵測、不分類」，第二批裁決第 3 條）。
// 腳本只照位置數個數：tavern_helper 的每一個腳本、SPreset 的 ToolBindings 每一個工具、OutputPreprocessing（script 或 toolCallFormatter.script 有字）、
// FinalRequestProcessing.script、ChatSquash.squashed_post_script。不看內容、不分種類、不管開關。報告只有一條「有 N 個腳本，未執行。」。
// 擴充設定的值一律不讀進結果（只有鍵名與個數）；ChatSquash 只讀 enabled，RegexBinding 只交給正則，MessageInjections 有內容時變成深度條目。

import { isRecord } from '../../core'
import type { StReportBuilder } from './report'
import { safeKey } from './report'
import type { StEntry, StRole } from './types'

export interface StExtensions {
  regexScripts: unknown[]
  regexBinding: unknown[]
  /** SPreset 的 ChatSquash.enabled */
  squash: boolean
  /** SPreset 的 MessageInjections 變成的深度條目 */
  injections: StEntry[]
  /** 腳本的個數 */
  scripts: number
}

const hasText = (v: unknown): boolean => typeof v === 'string' && v.trim() !== ''
const sizeOf = (v: unknown): number => (Array.isArray(v) ? v.length : isRecord(v) ? Object.keys(v).length : 0)

const NO_FEATURE = '本遊戲沒有這個功能，略過'

/** SPreset 裡放程式碼的位置（數腳本用）與由別處處理的鍵。 */
const SPRESET_HANDLED = ['ChatSquash', 'RegexBinding', 'MessageInjections', 'ToolBindings', 'OutputPreprocessing', 'FinalRequestProcessing']

export function readStExtensions(ext: unknown, r: StReportBuilder): StExtensions {
  const out: StExtensions = { regexScripts: [], regexBinding: [], squash: false, injections: [], scripts: 0 }
  if (!isRecord(ext)) return out
  for (const [key, v] of Object.entries(ext)) {
    if (key === 'regex_scripts') {
      if (Array.isArray(v)) out.regexScripts = v
      continue
    }
    if (key === 'tavern_helper') {
      if (Array.isArray(v)) { out.scripts += v.length; continue }
      if (!isRecord(v)) continue
      for (const [k, x] of Object.entries(v)) {
        if (k === 'scripts') out.scripts += sizeOf(x)
        else r.skipped('extension', NO_FEATURE, `tavern_helper.${safeKey(k)}`)
      }
      continue
    }
    // 舊版酒館助手的腳本位置
    if (key === 'TavernHelper_scripts') { out.scripts += sizeOf(v); continue }
    if (key === 'SPreset') {
      if (!isRecord(v)) continue
      readSpreset(v, out, r)
      continue
    }
    r.skipped('extension', '不認得的擴充，略過', `extensions.${safeKey(key)}`)
  }
  if (out.scripts > 0) r.skipped('script', `有 ${out.scripts} 個腳本，未執行。`)
  r.count('scripts', out.scripts)
  return out
}

function readSpreset(sp: Record<string, unknown>, out: StExtensions, r: StReportBuilder): void {
  const chat = sp.ChatSquash
  if (isRecord(chat)) {
    if (chat.enabled === true) {
      out.squash = true
      r.adapted('extension', '合併系統訊息：照意思開啟（其餘的細項不照搬）', 'SPreset.ChatSquash')
    }
    if (hasText(chat.squashed_post_script)) out.scripts++
  }
  if (isRecord(sp.RegexBinding) && Array.isArray(sp.RegexBinding.regexes)) out.regexBinding = sp.RegexBinding.regexes
  out.scripts += sizeOf(sp.ToolBindings)
  const pre = sp.OutputPreprocessing
  if (isRecord(pre) && (hasText(pre.script) || (isRecord(pre.toolCallFormatter) && hasText(pre.toolCallFormatter.script)))) out.scripts++
  if (isRecord(sp.FinalRequestProcessing) && hasText(sp.FinalRequestProcessing.script)) out.scripts++
  readInjections(sp.MessageInjections, out, r)
  for (const k of Object.keys(sp)) {
    if (SPRESET_HANDLED.includes(k)) continue
    r.skipped('extension', NO_FEATURE, `SPreset.${safeKey(k)}`)
  }
}

/** MessageInjections：每一筆有文字（content 或 text）的照意思變成深度條目（depth 沒寫是 4，role 沒寫是 system）；其他的略過。 */
function readInjections(v: unknown, out: StExtensions, r: StReportBuilder): void {
  const list = Array.isArray(v) ? v : isRecord(v) ? Object.values(v) : []
  if (!list.length) return
  let n = 0, bad = 0
  for (const x of list) {
    const text = isRecord(x) ? (typeof x.content === 'string' ? x.content : typeof x.text === 'string' ? x.text : undefined) : undefined
    if (!isRecord(x) || text === undefined) { bad++; continue }
    n++
    const depth = typeof x.depth === 'number' && Number.isInteger(x.depth) && x.depth >= 0 ? x.depth : 4
    const role: StRole = x.role === 'user' || x.role === 'assistant' ? x.role : 'system'
    out.injections.push({
      id: `spreset_injection_${n}`, name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 80) : `SPreset 訊息注入 ${n}`,
      role, text, on: x.enabled !== false, place: { depth },
    })
  }
  if (n) r.adapted('extension', `訊息注入 ${n} 筆：變成深度條目`, 'SPreset.MessageInjections', n)
  if (bad) r.skipped('extension', `訊息注入有 ${bad} 筆讀不懂，略過`, 'SPreset.MessageInjections', bad)
}
