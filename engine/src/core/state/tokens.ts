// L3 狀態核心：token 用量的小工具（M7-log-memory；dev/adr/0034 第四節）。報告的 narration.usage、封存的合計共用。
// 獨立一個檔：coreChanges（narration 變更）與 archive 都用它，免得互相 import。

import type { TokenTally } from '../types'
import { isRecord } from '../util/sanitize'

export const zeroTokens = (): TokenTally => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
const TOKEN_KEYS = ['input', 'output', 'cacheRead', 'cacheWrite'] as const
const count = (v: unknown): number | null => (v === undefined ? 0 : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null)

/** 讀一份用量（四種都要是 0 以上的整數；沒寫的當 0）。不是物件或有一種不合格回 null。 */
export function readTally(v: unknown): TokenTally | null {
  if (!isRecord(v)) return null
  const out = zeroTokens()
  for (const key of TOKEN_KEYS) {
    const n = count(v[key])
    if (n === null) return null
    out[key] = n
  }
  return out
}

/** 兩份用量加起來（回新物件；b 不合格的當 0）。 */
export function addTokens(a: TokenTally, b: unknown): TokenTally {
  const t = readTally(b) ?? zeroTokens()
  return { input: a.input + t.input, output: a.output + t.output, cacheRead: a.cacheRead + t.cacheRead, cacheWrite: a.cacheWrite + t.cacheWrite }
}

export const tokensEmpty = (t: TokenTally): boolean => t.input === 0 && t.output === 0 && t.cacheRead === 0 && t.cacheWrite === 0
