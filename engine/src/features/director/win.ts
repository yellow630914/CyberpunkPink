// L6 功能 director：戰鬥指示的 on_win（打贏了才給的效果；M7-engine-H BO8、dev/adr/0054 第六節）。
//
// 事件寫 { kind: 'fight', ..., on_win: [效果] }：選的那一刻代號換好（run.ts 的 choose；換不到的那一筆略過，和結果裡的效果同一套），
// 帶在戰鬥的 origin.ext.on_win；戰鬥以 win 結束時（k.battle.onEnd）用結束之前的狀態結算，變更與句子併進 battle.end 那一份報告。
// 輸、逃、投降、全員拔線都不給。做不成的那一筆（例：那時候已經沒有那個人）不擋戰鬥的結算：略過，寫一行說明。

import type { Change, GameState, Kernel } from '../../core'
import { effectCtx, isRecord } from '../../core'
import { dropIdleSeams } from './seams'

/** 戰鬥的 origin.ext 裡放 on_win 的鍵。 */
export const ON_WIN_KEY = 'on_win'

/** 戰鬥結束時加進來的（和核心 BattleEndExtra 同一個形狀）。 */
export interface WinExtra {
  changes: Change[]
  lines: string[]
}

/** 這一場是事件開的（origin.ext.event）、帶 on_win、而且打贏了：結算那些效果；其餘是 undefined。 */
export function winExtra(k: Kernel, state: GameState, ext: unknown, outcome: string): WinExtra | undefined {
  if (outcome !== 'win' || !isRecord(ext) || typeof ext.event !== 'string' || !Array.isArray(ext[ON_WIN_KEY])) return undefined
  const list = dropIdleSeams(k, (ext[ON_WIN_KEY] as unknown[]).filter(isRecord))
  if (list.length === 0) return undefined
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const all = k.effects.resolve(list, ctx, ON_WIN_KEY)
  if (all.errors.length === 0) return { changes: all.changes, lines: all.lines.filter((x) => x.length > 0) }
  // 有做不成的：一筆一筆來，做得成的照給，做不成的寫一行
  const out: WinExtra = { changes: [], lines: [] }
  list.forEach((e, i) => {
    const one = k.effects.resolve([e], ctx, `${ON_WIN_KEY}[${i}]`)
    if (one.errors.length > 0) out.lines.push(`打贏了該給的 ${String(e.kind)} 沒給成：${one.errors.join('；')}`)
    else {
      out.changes.push(...one.changes)
      out.lines.push(...one.lines.filter((x) => x.length > 0))
    }
  })
  return out.changes.length > 0 || out.lines.length > 0 ? out : undefined
}

/** 裝上：k.battle.onEnd 讀這一場的 origin.ext。 */
export function installFightWin(k: Kernel, owner: string): void {
  k.battle.onEnd(owner, ({ state, battle, outcome }) => winExtra(k, state, battle.origin.ext, outcome))
}
