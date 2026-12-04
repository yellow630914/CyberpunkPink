// 輸出清理的標籤（M7-st-import 第 8 項；PROMPTS 2.6「輸出清理」，Q17(d) 暫定）。
// 掃開著的條目，找預設要求模型寫的 XML 樣子的標籤（開頭 `<名字>` 與結尾 `</名字>` 都出現的）。
// 外殼只剝殼（unwrap），其餘整段剝（strip）；預設清單裡已經有的用預設的模式。think 開頭的由內建的正則處理、script 與 style 由清理本身處理，不加。

import { DEFAULT_CLEAN_TAGS } from '../../shell'
import type { CleanTag } from '../../shell'

/** 外殼：只剝殼留內文。 */
export const ST_SHELL_TAGS: readonly string[] = ['game', 'content', 'story', 'main', 'text', 'body', '正文']

const NAME = '[A-Za-z_\\u3400-\\u9fff][\\w\\u3400-\\u9fff.:~-]{0,39}'
const OPEN = new RegExp(`<(${NAME})(?:\\s[^<>]{0,200})?>`, 'g')
const CLOSE = new RegExp(`</(${NAME})\\s*>`, 'g')

const skip = (tag: string): boolean => /^think/i.test(tag) || /^(script|style)$/i.test(tag)

/** 一批文字裡成對出現的標籤，照第一次出現的順序。 */
export function pairedTags(texts: readonly string[]): string[] {
  const opens: string[] = []
  const closes = new Set<string>()
  for (const t of texts) {
    for (const m of t.matchAll(OPEN)) if (!opens.includes(m[1]!)) opens.push(m[1]!)
    for (const m of t.matchAll(CLOSE)) closes.add(m[1]!)
  }
  return opens.filter((t) => closes.has(t) && !skip(t))
}

/** 標籤的處理：預設清單有的照預設，外殼 unwrap，其餘 strip。 */
export function cleanTagFor(tag: string): CleanTag {
  const d = DEFAULT_CLEAN_TAGS.find((x) => x.tag === tag)
  if (d) return { tag, mode: d.mode, on: true }
  return { tag, mode: ST_SHELL_TAGS.includes(tag) ? 'unwrap' : 'strip', on: true }
}
