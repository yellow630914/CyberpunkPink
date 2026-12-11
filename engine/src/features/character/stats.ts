// L6 角色：衍生數值與重傷（CORE_RULES 第 1、4.1、4.2 節；COMBAT_SYSTEM 第 45 行；CYBERSPACE 第 278 行）。

import type { ActorId, GameState, Kernel, StatRegistry } from '../../core'
import { HURT_TAG, IGNORE_WOUND_PENALTY, SINK_GAIN_STAT, SINK_WEEKLY_STAT, attrMod } from '../../core'

export const OWNER = 'character'

/**
 * 耐受是橋參數：讀效力（衍生數值 bridge_tolerance_power，0ic：有效值超過 100 的部分遞減）；沒有它時讀有效值（衍生數值 bridge_tolerance，橋的功能 lewd 定義；義體、藥、調校加的都在裡面）；沒有人定義時讀 ext.bridge.tolerance，不是數字就當 0
 * （dev/adr/0019 P14）。
 */
function tolerance(stats: StatRegistry, state: GameState, actor: ActorId): number {
  // 耐受的效力（0ic；lewd 定義，超過 100 的部分邊際遞減；和承受層數用同一個數字）；沒有人定義時讀有效值
  if (stats.hasStat('bridge_tolerance_power')) return stats.stat(state, actor, 'bridge_tolerance_power')
  if (stats.hasStat('bridge_tolerance')) return stats.stat(state, actor, 'bridge_tolerance')
  const bridge = state.actors[actor]?.ext.bridge as { tolerance?: unknown } | undefined
  const t = bridge?.tolerance
  return typeof t === 'number' && Number.isFinite(t) ? t : 0
}

/** 重傷：生命值低於上限的一半（剛好一半不算）。檢定的 −2 與 wounded 條件共用這一個判斷。 */
export function isWounded(stats: StatRegistry, state: GameState, actor: ActorId): boolean {
  const a = state.actors[actor]
  return !!a && a.hp * 2 < stats.stat(state, actor, 'max_hp')
}

export function installStats(k: Kernel): void {
  const s = k.stats
  const mod = (state: GameState, actor: ActorId, attr: Parameters<StatRegistry['effectiveAttr']>[2]) => attrMod(s.effectiveAttr(state, actor, attr))

  s.defineStat({ id: 'max_hp', owner: OWNER, name: '生命值上限', base: (st, a) => 20 + s.effectiveAttr(st, a, 'body') * 2 })
  s.defineStat({ id: 'load_cap', owner: OWNER, name: '感載上限', base: (st, a) => 20 + Math.floor(tolerance(s, st, a) / 2) + mod(st, a, 'resolve') * 3 })
  s.defineStat({ id: 'ap_max', owner: OWNER, name: '行動點上限', base: (st, a) => 4 + Math.floor((mod(st, a, 'reflex') + mod(st, a, 'charm')) / 2) })
  // 「最少 4」只管公式那一行（max(4, 4 + mod(智識)))，甲板、技能、構裝的加值加在它上面（CYBERSPACE 6.3 節；B027），所以衍生數值自己不設 min
  s.defineStat({ id: 'ram_max', owner: OWNER, name: 'RAM 上限', base: (st, a) => Math.max(4, 4 + mod(st, a, 'intellect')) })
  // 現在每個人都是 3；敵人的層數照位階，是 M1 的事
  s.defineStat({ id: 'afterglow_cap', owner: OWNER, name: '承受層數', base: () => 3 })

  // 沉溺的下限（CORE_RULES 4.3 節「沉溺的下限」）：基礎 0，身上的義體、藥、調校加上去；sink 效果往回走的那一邊不低於它（effects.ts）。
  // 暫時或永久的下限加減由 provider 與被動效果給，這裡不自己加
  s.defineStat({ id: 'sink_floor', owner: OWNER, name: '沉溺的下限', base: () => 0, min: 0 })
  // 沉溺每一次上升的加減（CHARACTER 5.2 節：不容易上癮 −1、容易上癮 +1；M7-perk-stats）：核心的 sinkStepOf 讀它，和調校的 sink_resist 相加，上升的量最少 1
  s.defineStat({ id: SINK_GAIN_STAT, owner: OWNER, name: '沉溺每次上升的加減', base: () => 0, min: -5, max: 5 })
  // 每週一沉溺往上加幾點（M7-small-5；dev/adr/0060 第四節）：基礎 0；調校的 sink_weekly 給 +1，原型的「沉溺每週 +2」寫 cons { stat, amount: 2 }。
  // 每週一的那一份由 tuning 結算（報告 tuning.week）
  s.defineStat({ id: SINK_WEEKLY_STAT, owner: OWNER, name: '沉溺每週的上升', base: () => 0, min: 0, max: 10 })

  // 重傷的檢定 −2；身上有 ignore_wound_penalty 的標籤（痛覺編輯器：被動效果 { unit_tag }）的人不算（戰鬥裡同一條在 run.mods；M4-core-gaps 第 1 項）
  s.addCheckModifier(OWNER, (st, a) => (isWounded(s, st, a) && !k.passives.unitTags(st, a).includes(IGNORE_WOUND_PENALTY) ? [{ label: '重傷', value: -2, source: 'condition' }] : []))
  // 檢定的情境標籤 hurt（M7-perk-stats；怕痛這類「重傷時」的特質讀它）：重傷就發，不看痛覺編輯器（那只拿掉重傷本身的 −2）。
  // 戰鬥裡的檢定（ctx.battle）由核心照單位的生命發，這裡不發（角色身上的生命在戰鬥結束前不會更新）
  s.addCheckTags(OWNER, (st, a, ctx) => (!ctx.battle && isWounded(s, st, a) ? [HURT_TAG] : []))
}
