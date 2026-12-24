import type { Report } from '@engine/src'
import { logEntryOf } from '../engineView'
import { rollMargin } from '../lifeView'

/**
 * 進場景之前那一次互動的結果（0fr C13）：誘惑、交易這類行動成功之後場景直接蓋上來，擲骰結果被擋在後面，確認框裡先交代一次。
 * 只看最近一份 scene.start 的前一份報告（中間夾著的背景系統報告，例如餘韻退掉，跳過）：它不是場景的報告、而且帶擲骰才算（事件、戰後處置帶出來的場景沒有擲骰，不顯示）。
 * 文字照日誌的寫法（logEntryOf），不另外組句子。
 */
export interface BeforeScene { /** 那一次互動的報告 id（0lf-C：確認框把它的正文一起畫出來，不只剩一行摘要） */ reportId: string; summary: string; roll: string; grade: string; fail: boolean; margin: string; /** 重擲了幾次（日誌寫「重擲 ×N」，確認框也要寫；0 是沒重擲） */ rerolls: number
  /** 判定那幾步（判定、進不進場景……）的 AI 思考，原文（報告的 narration.thinking.judge；0lh-D：進場景時不補寫正文，確認框留這一份）；沒有思考沒有這個鍵 */
  thinking?: string }

export function resultBeforeScene(reports: readonly Report[]): BeforeScene | null {
  let at = -1
  for (let i = reports.length - 1; i >= 0; i--) if (reports[i]!.action === 'scene.start') { at = i; break }
  // 誘惑那段時間裡餘韻退掉會多一份系統報告（character.afterglow）夾在誘惑和場景中間：跳過這種背景的系統報告，找真正的那一次互動（0id N1）
  let p = at - 1
  while (p > 0 && reports[p]!.kind === 'system' && !(reports[p]!.action ?? '').startsWith('scene.')) p--
  const prev = at > 0 && p >= 0 ? reports[p] : undefined
  if (!prev || (prev.action ?? '').startsWith('scene.')) return null
  const entry = logEntryOf(prev)
  const r = entry.roll
  if (!r) return null
  const total = r.die + r.mod
  return {
    reportId: prev.id,
    summary: entry.summary ?? '',
    roll: `${r.skill} 1d20(${r.die}) ${r.mod < 0 ? '−' : '+'} ${Math.abs(r.mod)} = ${total} 對 DC ${r.dc}${r.hurt ? `（${r.hurt.join('、')}）` : ''}`,
    grade: r.result,
    fail: r.result.includes('失敗'),
    margin: rollMargin(r),
    rerolls: r.rerolls ?? 0,
    ...(entry.thinking?.judge ? { thinking: entry.thinking.judge } : {}),
  }
}
