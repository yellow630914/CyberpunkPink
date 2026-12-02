// L6 功能 live 的「在內海開播，追蹤度持續上升」（MEDIA 第 6 節；dev/work/M5-live-houses.md 要做的 1）。
// 對方的潛網者可以從直播訊號反查位置：活動直播開著的時候，每個探索回合（掛點 netrun.round）與每個戰鬥回合（戰鬥的修正 trace_round，netcombat 每輪開頭問）追蹤度多加幾點，
// 數字是模板的 trace_round（沒寫用規則的 trace_round，預設 1）。區沒有追蹤度的地方（迷宮館、簾後館：量表 trace 不收那一座圖；戰鬥的 field.trace 不是數字）不作用。
// 掛點 netrun.round 是 features/netrun 宣告的：這裡只認名字與格式，不 import。

import type { Change, GameState, Kernel, RollPart } from '../../core'
import { onField, unitsOf } from '../../core'
import { OWNER, liveRules, liveSession, templateById } from './model'

const TRACE = 'trace'

/** 這一刻每一回合多加幾點追蹤度（沒有在播活動直播是 0）。 */
export function liveTraceRound(k: Kernel, state: GameState): number {
  const s = liveSession(state)
  if (!s || s.mode !== 'activity') return 0
  return Math.max(0, templateById(k, s.template)?.trace_round ?? liveRules(k).trace_round)
}

/** 掛點 netrun.round：這一座圖有追蹤度才加（量表自己說收不收這一座圖）。 */
export function onNetRound(k: Kernel, state: GameState, run: { map: string }): Change[] | undefined {
  const amount = liveTraceRound(k, state)
  if (amount <= 0 || !k.meters.has(TRACE)) return undefined
  if (k.meters.get(TRACE)?.accepts?.(state, run.map) != null) return undefined
  return [{ op: 'meter', kind: TRACE, key: run.map, delta: amount }]
}

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

export function installTrace(k: Kernel): void {
  ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('netrun.round', OWNER, (({ state, run }: { state: GameState; run: { map: string } }) => onNetRound(k, state, run)) as never)
  // 戰鬥的回合：netcombat 對我方每個在場的人各問一次 trace_round 再加起來，所以只給第一個在場的人
  k.battle.modifier(OWNER, (q): RollPart[] => {
    if (q.kind !== 'trace_round' || q.view.mode.layer !== 'net' || typeof q.view.battle.field.trace !== 'number') return []
    const first = unitsOf(q.view.battle, 'ally')[0]
    if (!first || first.id !== q.unit.id || !onField(q.unit)) return []
    const amount = liveTraceRound(k, q.view.state)
    return amount > 0 ? [{ label: '直播', value: amount, source: 'situation' }] : []
  })
}
