// L6 功能 tuning 的戰鬥（dev/work/M4-tuning.md 第 3 點 no_load_decay）。
// 開關 no_load_decay（渴求的反面：感載不自然消退）：只在現實的戰場，一個戰鬥修正 decay 把自然消退的基礎（decayBase ＋ mod(意志)，最少 0）整個抵掉；
// 其他來源給的消退（靜水的 +2、藥）照舊加在後面。內海的戰場本來就不自然消退（基礎 0），net_load_decay 不動。
// 戰鬥外的消退是休息的事（features/rest、features/character），不在這裡。
// 開關 hp_to_load（痛覺轉譯）：掛點 damage.hp（核心，生命傷害要扣下去之前）把規則表 hp_to_load_pct（兩成）的生命傷害改成感載（M4-core-gaps 第 11 項）；
// 沒有橋的單位沒有感載，核心不轉；生命至少還是扣 1 點。
// M7-tuning-engine（dev/adr/0059 第二節；LEWD_SYSTEM 第 4 節第 5、8、10 條）：
//   guard_target      掛點 round.start：每一輪開始時，帶著它的人（在場上）替那一槽指定的人（同一邊、在場上）掛一層護衛 bodyguard（by 是自己；
//                     到自己第二次回合開始，下一輪開始時重掛，所以整輪都有、每輪兩次）。指定的人身上已經有別人給的護衛不蓋。資料沒有 bodyguard 這個狀態就不做。
//   partner_overload  掛點 overload：指定的人過載的那一刻，帶著它的人（在場上、有感載）感載加上自己感載上限的一半（無條件捨去；照實數加，不再乘敏感度）。
//                     這一下讓他過載就照常過載，但不回傳給搭檔（不連鎖：處理這一下的時候發的 overload 不理）。
//   partner_down      掛點 out（0km-W11）：指定的人倒下（how 是 down 或 burnout）的那一刻，帶著它的人（在場上、還沒退出）身上掛一層 ap_minus_1（下一回合少 1 點行動點）。
//                     資料沒有 ap_minus_1 這個狀態就不做；指定的人自己不算；制伏、投降、逃走不算倒下。
//   afterglow_none    單位標籤（開打時由被動效果加上）；餘韻的正面效果由核心的 run.afterglowPer 認得它、一律算 0（M7-tuning-core 搬回核心，這裡不另抵）。

import type { BattleUnit, Kernel } from '../../core'
import { attrMod, onField, statusRuleOf } from '../../core'
import { OWNER, FLAG_NAME, PARTNER_DOWN_HOWS, PARTNER_DOWN_STATUS, tuningRules } from './model'
import { activeFlags, flagTargets } from './passive'

/** 戰鬥的護衛狀態（data/rules/battle_statuses.json）。 */
export const BODYGUARD = 'bodyguard'
/** 掛一次護衛的回合數（到給的人第二次回合開始；下一輪開頭重掛）。 */
export const GUARD_TURNS = 2

/** 正在替搭檔加感載（partner_overload）：這段時間發的 overload 不理，不連鎖。 */
let echoing = false

export function installBattle(k: Kernel): void {
  k.battle.on('damage.hp', OWNER, ({ run, target, amount, out }) => {
    if (!target.actor || !run.state.actors[target.actor] || !activeFlags(k, run.state, target.actor).has('hp_to_load')) return
    out.toLoad = Math.round((amount * tuningRules(k).hp_to_load_pct) / 100)
  })
  k.battle.modifier(OWNER, (q) => {
    if (q.kind !== 'decay' || q.view.mode.decayStat || !q.unit.actor) return []
    const state = q.view.state
    if (!state.actors[q.unit.actor] || !activeFlags(k, state, q.unit.actor).has('no_load_decay')) return []
    const natural = q.view.n.decayBase + attrMod(q.unit.attrs.resolve ?? 10)
    return natural > 0 ? [{ label: FLAG_NAME.no_load_decay, value: -natural, source: 'tuning' }] : []
  })

  // guard_target：每一輪開始時替指定的人掛一層護衛
  k.battle.on('round.start', OWNER, ({ run }) => {
    if (!statusRuleOf(k.content, BODYGUARD)) return
    const units = Object.values(run.battle.units)
    for (const u of units) {
      if (!u.actor || !onField(u) || !run.state.actors[u.actor]) continue
      for (const who of flagTargets(k, run.state, u.actor, 'guard_target')) {
        const t = units.find((x) => x.actor === who && x.id !== u.id && x.side === u.side && onField(x))
        if (!t) continue
        if (t.statuses.some((st) => st.id === BODYGUARD && st.by !== undefined && st.by !== u.id)) continue
        run.applyStatus(t, BODYGUARD, { by: u, until: 'source_turn_start', turns: GUARD_TURNS })
      }
    }
  })

  // partner_overload：搭檔過載時自己也受一半（不連鎖）
  k.battle.on('overload', OWNER, ({ run, unit }) => {
    if (echoing || !unit.actor) return
    const partner = unit.actor
    const hit: BattleUnit[] = []
    for (const u of Object.values(run.battle.units)) {
      if (u.id === unit.id || !u.actor || !u.load || u.out || !onField(u) || !run.state.actors[u.actor]) continue
      if (flagTargets(k, run.state, u.actor, 'partner_overload').includes(partner)) hit.push(u)
    }
    if (hit.length === 0) return
    echoing = true
    try {
      for (const u of hit) {
        const n = Math.floor(u.load!.max / 2)
        if (n > 0 && !u.out) run.addLoad(u, n, undefined, { exact: true, label: FLAG_NAME.partner_overload })
      }
    } finally {
      echoing = false
    }
  })

  // partner_down：指定的人倒下時，自己下一回合少 1 點行動點
  k.battle.on('out', OWNER, ({ run, unit, how }) => {
    if (!unit.actor || !PARTNER_DOWN_HOWS.includes(how) || !statusRuleOf(k.content, PARTNER_DOWN_STATUS)) return
    const partner = unit.actor
    for (const u of Object.values(run.battle.units)) {
      if (u.id === unit.id || !u.actor || u.out || !onField(u) || !run.state.actors[u.actor]) continue
      if (!flagTargets(k, run.state, u.actor, 'partner_down').includes(partner)) continue
      // by 是自己：他自己的回合正在進行時，計時從下一回合才開始數（skipsOwnTurnEnd），不會當回合就少掉
      run.applyStatus(u, PARTNER_DOWN_STATUS, { by: u, force: true })
    }
  })
}
