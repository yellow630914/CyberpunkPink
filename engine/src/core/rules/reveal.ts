// L4 規則：揭露的條件（世界書條目的 gate、人物的 secret.gate 同一個讀法；PROMPTS 9.2 節；DATA 1.4 節；dev/adr/0036 W4）。
//
// gate = { flags?: 旗標的陣列, minSink?: 主角的沉溺下限 }：旗標全部成立、而且主角的沉溺到下限才算揭露；沒寫的那一邊不限。
// 旗標的讀法和世界書一樣（原本在 features/lore/answer.ts 的 flagHolds，搬到這裡讓人物的秘密也用；lore 之後改用這裡的，M7-context-features）：
// `filter:no_<題材>` 是虛擬旗標（玩家把那個題材關掉時成立），其餘讀 state.flags，undefined／false／0／'' 是不成立。純函式，不改狀態。

import type { GameState } from '../types'

export interface RevealGate {
  flags?: readonly string[]
  minSink?: number
}

/** 一個旗標現在成不成立（變體與揭露條件共用）。 */
export function flagHolds(state: GameState, flag: string): boolean {
  if (flag.startsWith('filter:')) {
    const f = flag.slice('filter:'.length)
    return f.startsWith('no_') && state.rules.contentOff.includes(f.slice('no_'.length))
  }
  const v = state.flags[flag]
  return v !== undefined && v !== false && v !== 0 && v !== ''
}

/** 揭露了沒：旗標全部成立，而且主角的沉溺到下限（沒有主角時沉溺當 0）。 */
export function gateHolds(state: GameState, gate: RevealGate): boolean {
  const sink = state.pc ? state.actors[state.pc]?.sink ?? 0 : 0
  if (gate.minSink !== undefined && sink < gate.minSink) return false
  return (gate.flags ?? []).every((f) => flagHolds(state, f))
}
