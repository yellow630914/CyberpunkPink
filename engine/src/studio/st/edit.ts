// 匯入的酒館預設條目改字與還原（M7-small-al-p；PROMPTS 2.6「條目可以逐條開關、改內容」；dev/work/M7-small-al-p.md 一）。
// 純函式：不改傳進來的提示詞組，回傳新的一份。條目在 Promptset.imported.entries[]，改的是草稿，按「存下來」才存進提示詞組。
// - 第一次改字把當時的 text 記進 orig（匯入的原文）；之後再改不動 orig；改回和 orig 一樣就拿掉 orig（算沒改過）。
// - 最高準則：不做任何內容檢查，不剔除、不改寫、不 trim；HTML、<script>、巨集、空字串原樣收。只擋格式（沒有匯入、沒有這一條、槽位、不是字串、超過單條上限）。

import { isRecord } from '../../core'
import { ST_LIMITS } from './types'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export type StEditResult<T> = { ok: true; set: T } | { ok: false; reason: string }

function entriesOf(set: { imported?: unknown }): Record<string, unknown>[] | null {
  const imp = set.imported
  if (!isRecord(imp) || !Array.isArray(imp.entries)) return null
  return imp.entries as Record<string, unknown>[]
}

const find = (list: unknown[], id: string): Record<string, unknown> | undefined => list.find((e): e is Record<string, unknown> => isRecord(e) && e.id === id)

/** 改一條的文字。成功回新的提示詞組；不接受的回原因（只有格式上的）。 */
export function editStEntry<T extends { imported?: unknown }>(set: T, id: string, text: unknown): StEditResult<T> {
  if (typeof text !== 'string') return { ok: false, reason: '條目的文字要是字串。' }
  if (text.length > ST_LIMITS.entryChars) return { ok: false, reason: `這一條的文字有 ${text.length.toLocaleString('en-US')} 字，超過單條 ${ST_LIMITS.entryChars.toLocaleString('en-US')} 字的上限，沒有改。` }
  const out = clone(set)
  const list = entriesOf(out)
  if (!list) return { ok: false, reason: '這一組沒有匯入的酒館預設。' }
  const hit = find(list, id)
  if (!hit) return { ok: false, reason: '匯入的預設裡沒有這一條。' }
  if (typeof hit.marker === 'string' && hit.marker) return { ok: false, reason: '這是由遊戲提供的槽位，沒有文字可以改。' }
  const cur = typeof hit.text === 'string' ? hit.text : ''
  const orig = typeof hit.orig === 'string' ? hit.orig : cur
  hit.text = text
  if (text === orig) delete hit.orig
  else hit.orig = orig
  return { ok: true, set: out }
}

/** 還原成匯入的原文（沒改過的原樣回一份複本）。 */
export function restoreStEntry<T extends { imported?: unknown }>(set: T, id: string): T {
  const out = clone(set)
  const list = entriesOf(out)
  const hit = list ? find(list, id) : undefined
  if (hit && typeof hit.orig === 'string') {
    hit.text = hit.orig
    delete hit.orig
  }
  return out
}

/** 改過字的條目 id（照條目的順序）。 */
export function stEditedIds(set: { imported?: unknown }): string[] {
  const list = entriesOf(set)
  return list ? list.filter((e) => isRecord(e) && typeof e.id === 'string' && typeof e.orig === 'string').map((e) => e.id as string) : []
}
