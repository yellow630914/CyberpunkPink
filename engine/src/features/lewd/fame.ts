// L6 橋：算進每週上限的豔名（效果 fame_weekly；LEWD_SYSTEM 第 5 節）。dev/work/fix-decisions.md D3。
// 成人場景有人看或上鏡（features/scene）、打工做到成人階段的一班（features/work）走這個效果，兩項合計每一區每週最多 lewd_rule.fame_week_cap 點。
// 上限比的是實際加的點數：區的 fame_mult 與主角的 fame_gain_pct 乘過、量表的 100 夾過之後。其他給豔名的地方照舊用量表的 fame 效果，不算進來。
// 寫法 { kind: 'fame_weekly', amount: 1 以上的整數, key?: 區 }；key 沒寫是主角所在的區（不在任何一區就整筆拿掉）。內建的來源才收（ai: false）。
// 這一週加了多少記在 state.ext.lewd：{ week, fame: { 區: 點數 } }。week 是核心的週次（週一 06:00 換週，和每週結算同一刻）；週次不同、沒有這一筆（舊存檔）都當 0。

import type { Change, Effect, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt, meterPushWithin, weekNumberOf } from '../../core'
import { OWNER, lewdRules } from './model'

export const FAME_WEEKLY = 'fame_weekly'
export const LEWD_EXT = 'lewd'

interface FameWeekly extends Effect { amount: number; key?: string }

/** 這一週各區已經加了幾點（別的週的、形狀不對的不算）。 */
export function fameThisWeek(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'ext' | 'time'>): Record<string, number> {
  const raw = state.ext[LEWD_EXT]
  const out: Record<string, number> = {}
  if (!isRecord(raw) || raw.week !== weekNumberOf(state.time, k.timeRules) || !isRecord(raw.fame)) return out
  for (const [d, n] of Object.entries(raw.fame)) if (isSafeInt(n) && n > 0) out[d] = n
  return out
}

export function installFame(k: Kernel): void {
  k.effects.register<FameWeekly>({
    kind: FAME_WEEKLY, owner: OWNER, ai: false,
    validate: (raw, ctx) => [
      ...(isSafeInt(raw.amount) && raw.amount >= 1 ? [] : ['amount 要是 1 以上的整數']),
      ...(raw.key === undefined || (typeof raw.key === 'string' && ctx.content.hasKind('district') && ctx.content.has('district', raw.key)) ? [] : ['key 要是區的 id（沒寫是主角所在的區）']),
    ],
    clamp(e, ctx) {
      const key = e.key ?? ctx.state.location.district
      if (!key) return { effect: null }
      const left = lewdRules(k).fame_week_cap - (fameThisWeek(k, ctx.state)[key] ?? 0)
      const push = left > 0 ? meterPushWithin(k, ctx.state, 'fame', key, e.amount, {}) : null
      return { effect: push ? { kind: FAME_WEEKLY, key, amount: Math.min(push.amount, left) } : null }
    },
    toChanges(e, ctx): Change[] {
      const fame = fameThisWeek(k, ctx.state)
      return [
        { op: 'meter', kind: 'fame', key: e.key!, delta: e.amount },
        { op: 'ext', key: LEWD_EXT, value: { week: weekNumberOf(ctx.state.time, k.timeRules), fame: { ...fame, [e.key!]: (fame[e.key!] ?? 0) + e.amount } } },
      ]
    },
    // 和量表的 fame 效果同一個寫法
    describe: (e, ctx) => k.effects.render({ kind: 'fame', key: e.key!, amount: e.amount, adjusted: true }, { ...ctx })?.line ?? '',
  })
}
