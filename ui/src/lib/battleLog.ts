import type { LogBeat } from './netView'
import { logBeats } from './netView'

/**
 * 戰鬥紀錄的整理（UI-BATTLE-TOKEN-1；M7-DD4 的「之後要接的」）：純函式，不寫規則、不擲骰。
 * 兩件事：
 *  1. 代幣操作的四種拍子分類（偷取、反轉、引爆、打不到）：照引擎寫在拍子裡的 tag 與 data 認，字是引擎的。
 *  2. 回合開始的發作（流血、燃燒、感載持續傷害……）排在「輪到某某」之後：引擎先發作、再記「輪到」，畫面把「輪到」提到前面，發作屬於新的回合。
 */

/** 代幣操作的拍子：steal 偷取、flip 反轉、detonate 引爆（結束那一拍與接著的扣血）、unreachable 打不到（落空的反擊） */
export type TokenBeatKind = 'steal' | 'flip' | 'detonate' | 'unreachable'

export const TOKEN_BEAT_NAME: Record<TokenBeatKind, string> = { steal: '偷取', flip: '反轉', detonate: '引爆', unreachable: '打不到' }

/**
 * 一拍是不是代幣操作：
 * 偷取＝tag status 而 data.stolen；反轉＝tag status 而 data.flipped（反轉之後的名字）；引爆＝tag status.end 而 data.detonate，與緊接的 tag damage 而 data.detonate；
 * 打不到＝沒有 tag、data.unreachable（原因）、data.reaction（反應裡的攻擊）。都不是回傳 null。
 */
export function tokenBeat(b: { tag?: string; data?: Record<string, unknown> }): TokenBeatKind | null {
  const d = b.data
  if (!d) return null
  if (b.tag === 'status') {
    if (d.stolen === true) return 'steal'
    if (d.flipped !== undefined) return 'flip'
    return null
  }
  if ((b.tag === 'status.end' || b.tag === 'damage') && d.detonate !== undefined && d.detonate !== false) return 'detonate'
  if (!b.tag && d.unreachable !== undefined) return 'unreachable'
  return null
}

/** 紀錄的一行（畫面用）：文字、樣式、圖示、代幣操作的種類、是不是回合開始的發作（屬於哪個單位的回合） */
export interface LogLine extends LogBeat {
  token: TokenBeatKind | null
  /** 這一拍是 turnStart 單位的回合開始時發作的（已經排在他的「輪到」之後） */
  turnStart?: string
}

/**
 * 這一拍是不是「某人回合開始的發作」：落在他身上的、狀態自己的扣血（damage 帶 status、沒有 type 的一般傷害）、
 * 狀態的感載（引擎的 addLoad 帶 label 時括號寫在「感載」前面）、狀態結束與發作（status、status.end）、回復。
 * 攻擊造成的傷害與感載（damage 帶 type、沒有括號標籤的 load）不算。
 */
function isTurnStartBeat(b: LogBeat, unit: string): boolean {
  const d = b.data
  if (!d || b.tag === undefined) return false
  if (d.target !== unit && d.unit !== unit) return false
  if (d.attacker !== undefined || d.reaction === true) return false
  switch (b.tag) {
    case 'damage': return typeof d.status === 'string'
    case 'load': return /）感載 \+/.test(b.text)
    case 'status': case 'status.end': case 'heal': case 'overload': return true
    default: return false
  }
}

/**
 * 一份報告的拍子整理成紀錄的行：先照 logBeats 併狀態的「發動」，再把每個「輪到某某」（與「失去這一回合」）前面屬於他的回合開始發作，
 * 移到「輪到」之後，並標 turnStart。回合分隔（round）與別人的行動不動。
 */
export function logLines(timeline: ReadonlyArray<{ text: string; tag?: string; data?: Record<string, unknown> }>): LogLine[] {
  const beats: LogLine[] = logBeats(timeline).map((b) => ({ ...b, token: tokenBeat(b) }))
  // 被分成代幣操作的拍子，不要再套「新上身的狀態」的樣式
  for (const b of beats) if (b.token) b.status = null
  for (let i = 0; i < beats.length; i++) {
    const head = beats[i]!
    if (head.tag !== 'turn' && head.tag !== 'turn.skip') continue
    const unit = head.data?.unit
    if (typeof unit !== 'string') continue
    let from = i
    while (from > 0 && isTurnStartBeat(beats[from - 1]!, unit)) from--
    if (from === i) continue
    const block = beats.splice(from, i - from)
    for (const x of block) x.turnStart = unit
    // 「輪到」排在這一段前面；失去回合的那一句照舊排在後面（它是這一段發作的結果）
    beats.splice(head.tag === 'turn' ? from + 1 : from, 0, ...block)
    i = from + block.length
  }
  return beats
}
