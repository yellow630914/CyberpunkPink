import type { Report } from '@engine/src'
import { logEntryOf } from '../engineView'
import { rollMargin } from '../lifeView'

/**
 * 進場景之前那一次互動的結果（0fr C13）：誘惑、交易這類行動成功之後場景直接蓋上來，擲骰結果被擋在後面，確認框裡先交代一次。
 * 只看最近一份 scene.start 的前一份報告：它不是場景的報告、而且帶擲骰才算（事件、戰後處置帶出來的場景沒有擲骰，不顯示）。
 * 文字照日誌的寫法（logEntryOf），不另外組句子。
 */
export interface BeforeScene { summary: string; roll: string; grade: string; fail: boolean; margin: string }

export function resultBeforeScene(reports: readonly Report[]): BeforeScene | null {
  let at = -1
  for (let i = reports.length - 1; i >= 0; i--) if (reports[i]!.action === 'scene.start') { at = i; break }
  const prev = at > 0 ? reports[at - 1] : undefined
  if (!prev || (prev.action ?? '').startsWith('scene.')) return null
  const entry = logEntryOf(prev)
  const r = entry.roll
  if (!r) return null
  const total = r.die + r.mod
  return {
    summary: entry.summary ?? '',
    roll: `${r.skill} 1d20(${r.die}) ${r.mod < 0 ? '−' : '+'} ${Math.abs(r.mod)} = ${total} 對 DC ${r.dc}`,
    grade: r.result,
    fail: r.result.includes('失敗'),
    margin: rollMargin(r),
  }
}
