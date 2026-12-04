// 匯入 SillyTavern 的預設與世界書（M7-st-import；PROMPTS 2.6、6.8、第 9 節、13.3；dev/adr/0024 D7）。
// 純函式：只轉換、不執行。預設裡的腳本不執行、不下載、不保存原文與網址；不用 eval、new Function、import()；不偵測、不分類腳本；
// 不做詞表檢查、不審內容（世界書條目只照 H5 擋 age 低於 18 的）。不碰遊戲狀態、不讀時鐘（匯入時間由呼叫的人傳）。

import type { RegexRule } from '../../shell'
import { readStExtensions } from './extensions'
import { convertStLore } from './lore'
import { reportStMacros } from './macros'
import { parseStFile } from './parse'
import { readStLegacy, readStPrompts } from './prompts'
import { convertStRegex } from './regex'
import { newReport } from './report'
import { readStSampling, reportStSettings } from './sampling'
import { cleanTagFor, pairedTags } from './tags'
import type { StBlock, StImportInput, StImportResult } from './types'

/** 檔名去掉資料夾與副檔名。 */
export const stNameOf = (file: string): string => {
  const base = String(file ?? '').split(/[\\/]/).pop() ?? ''
  const name = base.replace(/\.[^.]*$/, '').trim()
  return (name || '匯入的預設').slice(0, 80)
}

/** 匯入一份酒館的檔：chat completion 的預設、舊的三鍵預設，或世界書。 */
export function importSt(input: StImportInput): StImportResult {
  const r = newReport()
  const empty = (): StImportResult => ({ ok: false, regex: [], cleanTags: [], lore: [], report: r.report })
  const parsed = parseStFile(input?.text, r)
  if (!parsed.ok) return empty()
  const { kind, data } = parsed

  if (kind === 'worldbook') {
    const lore = convertStLore(data, r)
    return { ok: true, kind, regex: [], cleanTags: [], lore, report: r.report }
  }

  const got = kind === 'preset' ? readStPrompts(data, r) : readStLegacy(data, r)
  const ext = readStExtensions(data.extensions, r)
  const entries = [...got.entries, ...ext.injections]
  reportStMacros(entries, got.prefill, r)
  const sampling = readStSampling(data, r)
  reportStSettings(data, r)
  const regex: RegexRule[] = convertStRegex(ext.regexScripts, ext.regexBinding, r)
  const cleanTags = pairedTags(entries.filter((e) => e.on && !e.marker).map((e) => e.text)).map(cleanTagFor)
  for (const t of cleanTags) r.adapted('tag', t.mode === 'unwrap' ? '輸出清理：只剝殼留內文' : '輸出清理：整段剝掉（暫定）', t.tag)

  const squash = data.squash_system_messages === true || ext.squash
  const block: StBlock = {
    name: stNameOf(input.file),
    ...(got.orderOf !== undefined ? { orderOf: got.orderOf } : {}),
    entries,
    sampling,
    ...(got.prefill ? { prefill: got.prefill } : {}),
    ...(squash ? { squashSystem: true } : {}),
    ...(typeof input.at === 'string' && input.at ? { importedAt: input.at } : {}),
  }
  return { ok: true, kind, block, regex, cleanTags, lore: [], report: r.report }
}
