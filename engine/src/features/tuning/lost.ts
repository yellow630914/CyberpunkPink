// L6 功能 tuning 的「搭檔離開」（0km-W11；dev/work/0km-plan.md 3.7；LEWD_SYSTEM 第 4 節第 5 條忠犬的反面「他死了或背叛時沉溺大漲」）。
//   partner_lost  聽 report.after：看到 features/roster 的 roster.leave 報告、原因是 loyalty（忠誠太低離開，「背叛」的近似），
//                 報告的 roster.leave 變更指的人，是某個人身上裝著的 partner_lost 那一槽指定的人：那個人沉溺一次加 PARTNER_LOST_SINK 點（走 sink 效果，沒有人註冊就略過；
//                 別的來源給的沉溺抵抗、冰后這類照常算）。接一份 tuning.lost 說明報告。
// 近似：引擎沒有「死亡」，所以只收「忠誠太低離開」這一條路；玩家自己拿掉（removed）、對方沉溺到頂（sunk）、看見主角沉得太深（pc_sunk）都不算。
// 要接「死亡」之類的劇情，寫在事件的結果裡（sink 效果）。句子不帶機制數字。

import type { GameState, Kernel, Report, ReportDraft } from '../../core'
import { effectCtx } from '../../core'
import { tuningReport } from './install'
import { flagTargets } from './passive'
import { LOST_ACTION, PARTNER_LOST_REASON, PARTNER_LOST_SINK, ROSTER_LEAVE_ACTION, SINK_EFFECT, nameOfActor } from './model'

/** report.after：搭檔因為忠誠太低離開了名冊，裝著 partner_lost 的人沉溺大漲；沒有事是 []。 */
export function lostDrafts(k: Kernel, state: GameState, report: Report): ReportDraft[] {
  if (report.action !== ROSTER_LEAVE_ACTION || report.outcome.result !== PARTNER_LOST_REASON || !k.effects.has(SINK_EFFECT)) return []
  const gone = new Set<string>()
  for (const c of report.changes) {
    const t = c as { op: string; who?: unknown }
    if (t.op === ROSTER_LEAVE_ACTION && typeof t.who === 'string') gone.add(t.who)
  }
  if (gone.size === 0) return []
  const out: ReportDraft[] = []
  for (const holder of Object.keys(state.actors)) {
    const lost = flagTargets(k, state, holder, 'partner_lost').filter((id) => gone.has(id))
    for (const partner of lost) {
      const ctx = effectCtx(k, state, { source: 'builtin', actor: holder })
      const fx = [{ kind: SINK_EFFECT, amount: PARTNER_LOST_SINK }]
      if (k.effects.validate(fx, ctx).length > 0) continue
      const res = k.effects.resolve(fx, ctx)
      if (res.errors.length > 0 || res.changes.length === 0) continue
      const text = `${nameOfActor(state, partner)}走了。${nameOfActor(state, holder)}橋裡的調校還牽著那個人，這一下空了，人往下沉了一大截。`
      out.push(tuningReport(state, LOST_ACTION, holder, res.changes, [text], 'lost', { partner }))
    }
  }
  return out
}
