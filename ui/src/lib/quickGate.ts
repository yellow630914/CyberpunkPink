import { inCombatNow, quicksaveWhy } from './keys'

/** 讀的幾樣（store 的子集；只讀） */
export interface QuickSource { inBattle: boolean; pendingDefeat: unknown; opinion: { view(): { active: boolean; pending?: unknown } } }

/**
 * 快速存檔現在的狀況（狀態列的鈕與 F5／F9 共用）。
 * fighting：真的在打；戰鬥頁上戰鬥已經結束（戰敗的選擇、戰利品）、輿論戰失利在等選擇都不算。why：不能快速存檔的原因，可以是 null。
 */
export function quickGate(e: QuickSource, path: string): { fighting: boolean; why: string | null } {
  const op = path === '/opinion' ? e.opinion.view() : null
  const lost = !!op?.active && op.pending === 'lost'
  const fighting = inCombatNow(path, !!op?.active && !lost, e.inBattle)
  return { fighting, why: quicksaveWhy(fighting, !!e.pendingDefeat || lost) }
}
