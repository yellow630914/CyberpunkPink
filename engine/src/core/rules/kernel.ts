// L4 規則核心：這一層的核心物件。

import type { StateKernel } from '../state/kernel'
import { createStateKernel } from '../state/kernel'
import type { Probe } from '../state/probe'
import { registerBuzzChanges, registerBuzzRules } from './buzz'
import { ConditionRegistry, registerCoreConditions } from './conditions'
import { registerCoreEffects } from './coreEffects'
import { registerDistrictChanges, registerDistrictCheck, registerDistrictKinds, registerDistrictRules } from './district'
import { EffectRegistry } from './effects'
import { registerMeterRules } from './meters'
import { PassiveRegistry } from './passive'
import { StatRegistry } from './stats'
import { registerIncomeFamily } from './income'
import { registerAudience } from './audience'
import { registerVsFamilies } from './vs'
import { registerSyncRuleKind, registerSyncStats } from './sync'

export interface RulesKernel extends StateKernel {
  stats: StatRegistry
  effects: EffectRegistry
  conditions: ConditionRegistry
  /** 被動效果的來源（義體、藥、調校、怪癖……）：功能登記「這個人身上有哪幾筆」，核心替它接到屬性、衍生數值、檢定修正（戰鬥的修正與單位標籤在 createKernel）。dev/adr/0019 第二節 */
  passives: PassiveRegistry
}

/** probe：要共用的探針（見 createStateKernel）。 */
export function createRulesKernel(probe?: Probe): RulesKernel {
  const base = createStateKernel(probe)
  // 同步原則的表（CORE_RULES 第 5 節；規則表，資料 sync_rule/default 蓋得掉預設）
  registerSyncRuleKind(base.content)
  const effects = new EffectRegistry(base.probe, base.changes)
  registerCoreEffects(effects)
  const conditions = new ConditionRegistry(base.probe)
  registerCoreConditions(conditions, base.content)
  // 每定義一種量表（k.meters.define）就自動有同名的效果與條件（dev/adr/0016 第三節）
  base.meters.onDefine((def) => registerMeterRules(def, base.meters, effects, conditions, base.content))
  const stats = new StatRegistry(base.probe, base.content)
  registerSyncStats(stats)
  // 某個場合的收入加成 income_pct.<場合>（CHARACTER 5.2 節；M7-perk-stats）：數值家族，讀的人照自己的場合問（core/rules/income.ts）
  registerIncomeFamily(stats)
  // 只對某一個人的數值 assist_vs.<人>、docility_vs.<人>（M7-tuning-engine E5、E6；core/rules/vs.ts）
  registerVsFamilies(stats)
  // 被動效果：屬性、衍生數值（每一個 id 都問）、檢定修正各掛一次，功能不必自己掛
  const passives = new PassiveRegistry(base.probe, stats, conditions, base)
  stats.addAttrProvider('passives', (state, actor, attr) => passives.parts(state, actor, 'attr', attr))
  stats.addStatProvider('*', 'passives', (state, actor, stat) => passives.parts(state, actor, 'stat', stat))
  stats.addCheckModifier('passives', (state, actor, ctx) => passives.checkParts(state, actor, ctx))
  // 有人在看（M7-tuning-engine E1、E2；core/rules/audience.ts）：掛點 audience、條件 watched、情境標籤 watched 與 audience:<n>
  registerAudience(base, stats, conditions)
  // 區域狀態（DOWNTIME 第 6 節；dev/adr/0025）：兩個內容種類、兩種變更、效果與條件 district_state、檢定修正 district。
  // 傳 base 本身（不是複製）：timeRules 之後被外殼換掉時，查詢讀到的是新的
  registerDistrictKinds(base.content)
  registerDistrictChanges(base.changes, base.content)
  registerDistrictRules(base, effects, conditions)
  registerDistrictCheck(base, stats)
  // 閒話（MEDIA 13.3 節；dev/adr/0026 第七節）：變更 buzz.add、效果與條件 buzz。讀的人一律經 buzzList（core/rules/buzz.ts）
  registerBuzzChanges(base.changes)
  registerBuzzRules(base, effects, conditions)
  return Object.assign(base, { stats, effects, conditions, passives })
}
