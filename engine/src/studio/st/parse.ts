// 認格式（M7-st-import 第 1 項；PROMPTS 2.6「支援的格式與上限」）。
// 先看大小（8 MB）、再看巢狀（64 層；只掃括號，不解析）、再用 JSON.parse（不用 eval），最後認形狀。

import { isRecord } from '../../core'
import type { StReportBuilder } from './report'
import { ST_LIMITS } from './types'
import type { StFileKind } from './types'

/** UTF-8 的位元組數（不靠 TextEncoder）。 */
export function utf8Bytes(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdfff ? 2 : 3
  }
  return n
}

/** JSON 文字的最深巢狀（物件與陣列的括號；字串裡的不算）。 */
export function jsonDepth(text: string): number {
  let depth = 0, max = 0, inStr = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (inStr) {
      if (c === 92) i++ // \
      else if (c === 34) inStr = false // "
      continue
    }
    if (c === 34) inStr = true
    else if (c === 123 || c === 91) { depth++; if (depth > max) max = depth }
    else if (c === 125 || c === 93) depth--
  }
  return max
}

/** 超過 limit 層的物件與陣列換成 null（最外層是第 1 層）。回傳截過的值與截掉了幾處。 */
export function clipDepth(v: unknown, limit: number): { value: unknown; clipped: number } {
  let clipped = 0
  const walk = (x: unknown, d: number): unknown => {
    if (Array.isArray(x)) {
      if (d > limit) { clipped++; return null }
      return x.map((y) => walk(y, d + 1))
    }
    if (isRecord(x)) {
      if (d > limit) { clipped++; return null }
      const out: Record<string, unknown> = {}
      for (const [k, y] of Object.entries(x)) out[k] = walk(y, d + 1)
      return out
    }
    return x
  }
  return { value: walk(v, 1), clipped }
}

export type StParsed = { ok: true; kind: StFileKind; data: Record<string, unknown> } | { ok: false }

const UNSUPPORTED = '這不是 chat completion 的預設，不支援'

/** 讀一份檔：不合格的在報告的 skipped 寫原因並回 ok: false。 */
export function parseStFile(text: string, r: StReportBuilder): StParsed {
  if (typeof text !== 'string') {
    r.skipped('file', '讀不到文字')
    return { ok: false }
  }
  // 粗估就超過時不逐字算
  const bytes = text.length > ST_LIMITS.fileBytes ? text.length : text.length * 3 <= ST_LIMITS.fileBytes ? 0 : utf8Bytes(text)
  if (bytes > ST_LIMITS.fileBytes) {
    r.skipped('file', '檔案太大（超過 8 MB），不解析', undefined, bytes)
    return { ok: false }
  }
  const depth = jsonDepth(text)
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    r.skipped('file', '不是 JSON，讀不了')
    return { ok: false }
  }
  if (depth > ST_LIMITS.depth) {
    const c = clipDepth(raw, ST_LIMITS.depth)
    raw = c.value
    r.count('truncated', c.clipped)
    r.warn('file', `JSON 巢狀超過 ${ST_LIMITS.depth} 層，更深的部分截掉了`, undefined, depth)
  }
  if (!isRecord(raw)) {
    r.skipped('file', UNSUPPORTED)
    return { ok: false }
  }
  if (Array.isArray(raw.prompts)) return { ok: true, kind: 'preset', data: raw }
  if (isRecord(raw.entries) || Array.isArray(raw.entries)) return { ok: true, kind: 'worldbook', data: raw }
  if (['main_prompt', 'nsfw_prompt', 'jailbreak_prompt'].some((k) => typeof raw[k as keyof typeof raw] === 'string')) return { ok: true, kind: 'legacy', data: raw }
  r.skipped('file', UNSUPPORTED)
  return { ok: false }
}
