// studio/world：搜尋（⌘K；UI 15.2.1）。跨所有種類，用名字、id 或內文找；回種類、id、顯示名、命中的欄位。
// 空白隔開的幾個詞要全部對得上（每個詞在 id、名字或任何一個文字欄位出現就算）；不分大小寫。排序：名字或 id 和整句完全相同、id 包含、名字包含、只在內文；同分照種類與筆的順序。純函式。
// 繁簡不分（0ks-engine；dev/adr/0129）：給了比對鍵（SearchOptions.fold；ui 給逐字轉成簡體）時，原文對不上再比比對鍵（輸入簡體也找得到繁體的資料）；
// 只有英數的詞不換（id 照舊）。

import type { TextFold } from '../../core'
import { isRecord, textIndexOf } from '../../core'
import type { FieldTable } from '../schema'
import type { WorldView } from './types'
import { titleOf, winnerOf } from './view'

export interface SearchHit {
  kind: string
  id: string
  title: string
  /** 種類的中文名（有欄位表才有） */
  kindLabel?: string
  /** 命中的欄位（路徑；`id`、`name`、`options[0].text`）與前後文，最多 5 個 */
  fields: Array<{ path: string; snippet: string }>
  score: number
}

export interface SearchOptions {
  tables?: Readonly<Record<string, FieldTable>>
  /** 最多回幾筆（預設 50） */
  limit?: number
  /** 只找這幾種 */
  kinds?: readonly string[]
  /** 繁簡不分的比對鍵（ui 給 i18n/script.ts 的 textKey）；沒給只比原文 */
  fold?: TextFold
}

const SNIPPET = 24

/** 一個文字欄位裡命中的位置前後各取一段（比對鍵換過長度的，位置夾在原文的範圍裡）。 */
function snippetOf(text: string, at: number, len: number): string {
  const from = Math.max(0, Math.min(at, text.length) - SNIPPET)
  const to = Math.min(text.length, at + len + SNIPPET)
  return `${from > 0 ? '…' : ''}${text.slice(from, to)}${to < text.length ? '…' : ''}`
}

/** 一筆裡所有文字欄位（鍵與索引的路徑）。 */
function leaves(v: unknown, path: string, out: Array<[string, string]>, depth = 0): void {
  if (depth > 32) return
  if (typeof v === 'string') out.push([path, v])
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out, depth + 1))
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out, depth + 1)
}

/** 搜尋整個世界（生效的那一筆）。沒有詞（空字串、全是空白）回空陣列。 */
export function searchWorld(view: WorldView, query: string, opts: SearchOptions = {}): SearchHit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t !== '')
  if (tokens.length === 0) return []
  const fold = opts.fold
  const whole = query.trim().toLowerCase()
  // 原文先找，找不到再比比對鍵（只有英數的詞 textIndexOf 不換）
  const has = (hay: string, t: string): boolean => textIndexOf(hay, t, fold) >= 0
  const out: Array<SearchHit & { order: number }> = []
  let order = 0
  for (const [kind, list] of Object.entries(view.kinds)) {
    if (opts.kinds && !opts.kinds.includes(kind)) continue
    const table = opts.tables?.[kind]
    if (table?.['x-cpp']?.edit === 'hidden') continue
    for (const e of list) {
      order++
      const entry = winnerOf(e).entry
      const title = titleOf(table, entry)
      const idLow = e.id.toLowerCase()
      const titleLow = title.toLowerCase()
      const texts: Array<[string, string]> = []
      leaves(entry, '', texts)
      const fields: SearchHit['fields'] = []
      let ok = true
      // 整句就是名字（繁簡同一把比對鍵）：排在只是含這幾個字的前面（v0.1.9 E1）
      let score = titleLow.length === whole.length && textIndexOf(titleLow, whole, fold) === 0 ? 200 : 0
      for (const t of tokens) {
        let hit = false
        if (idLow === t) { score += 100; hit = true } else if (idLow.includes(t)) { score += 60; hit = true }
        if (has(titleLow, t)) { score += 50; hit = true }
        for (const [path, text] of texts) {
          const at = textIndexOf(text.toLowerCase(), t, fold)
          if (at < 0) continue
          hit = true
          if (path !== 'id' && !fields.some((f) => f.path === path)) fields.push({ path, snippet: snippetOf(text, at, t.length) })
        }
        if (!hit) { ok = false; break }
        if (!fields.some((f) => f.path === 'id') && idLow.includes(t)) fields.unshift({ path: 'id', snippet: e.id })
        score += 1
      }
      if (!ok) continue
      out.push({ kind, id: e.id, title, ...(table ? { kindLabel: table['x-cpp'].label } : {}), fields: fields.slice(0, 5), score, order })
    }
  }
  out.sort((a, b) => b.score - a.score || a.order - b.order)
  return out.slice(0, Math.max(1, opts.limit ?? 50)).map(({ order: _o, ...hit }) => hit)
}
