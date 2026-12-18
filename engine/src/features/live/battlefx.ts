// L6 功能 live 的戰鬥效果 live.heat（0km-W9；dev/work/0km-plan.md G8 與 3.14）。
//   { op: 'live.heat', amount }   戰鬥裡的效果（技能、構裝、啟動時）讓直播的熱度 +amount（負的減）。
//     現在有開直播（state.ext.live 有進行中的一場）才算：沒開直播什麼都不做，也不留拍子。
//     效果本身只在 timeline 留一拍；熱度由 live 自己的 report.before（events.ts）在結算這份戰鬥報告時加（變更 live.heat；回退、重來時熱度跟著走）。
//   那一拍的標籤：BATTLE_EVENTS 是核心的封閉清單（不變式第 54 條）、現在沒有 live_heat，所以拍子用既有的 media 標籤（直播與攝影的事；音效是快門聲），
//     data.live_heat 帶數字——讀的人只看 data.live_heat，不看文字。核心哪天補上 live_heat 標籤，改 HEAT_BEAT_TAG 一個字就好。

import type { BattleEffectCtx, Kernel, TimelineBeat } from '../../core'
import { isRecord, isSafeInt } from '../../core'
import { OWNER, liveSession } from './model'

export const HEAT_OP = 'live.heat'
/** 留的那一拍的標籤（見檔頭）與 data 裡帶數字的鍵 */
export const HEAT_BEAT_TAG = 'media'
export const HEAT_BEAT_KEY = 'live_heat'

/** 這一拍帶的熱度（不是這種拍子、數字不對是 0）。 */
export function heatOfBeat(b: Pick<TimelineBeat, 'tag' | 'data'>): number {
  if (b.tag !== HEAT_BEAT_TAG || !isRecord(b.data)) return 0
  const v = b.data[HEAT_BEAT_KEY]
  return isSafeInt(v) ? v : 0
}

function problems(e: Record<string, unknown>): string[] {
  const out = Object.keys(e).filter((f) => f !== 'op' && f !== 'who' && f !== 'if' && f !== 'amount').map((f) => `不認得的欄位 ${f}（只有 amount）`)
  if (!(isSafeInt(e.amount) && e.amount !== 0)) out.push('amount：要是不為 0 的整數（正的加直播熱度、負的減）')
  return out
}

function heatOp(ctx: BattleEffectCtx, e: Record<string, unknown>): void {
  const amount = e.amount
  if (!isSafeInt(amount) || amount === 0) return
  // 沒開直播：什麼都不做
  if (!liveSession(ctx.run.state)) return
  ctx.run.say(`直播熱度 ${amount > 0 ? '+' : '−'}${Math.abs(amount)}。`, HEAT_BEAT_TAG, { [HEAT_BEAT_KEY]: amount, by: ctx.user.id }, ctx.user)
}

export function installBattleEffects(k: Kernel): void {
  k.battle.effect(HEAT_OP, OWNER, heatOp, { problems })
}
