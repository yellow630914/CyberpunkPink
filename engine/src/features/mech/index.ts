// L6 功能 mech：兩邊共用的機甲規則——骨架與機甲武器的內容、啟動、換檔、手動解除、主砲充能與齊射、開艙、部位、停機、損毀、電磁。
// COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；ITEMS 14.1、14.2、14.4 節；DATA 7.6 節；CORE_RULES 第 5 節；dev/adr/0021 第二節、W1～W6、W13、W83；工單 M6-mech。
//
// 機體的容器在核心（dev/adr/0021 第一節、M6-core-hull）：掛上 run.mountHull、拿下 run.dropHull、改 run.patchHull、整筆打在機體上、溢出丟掉、回灌、停機與開艙的護甲與行動點、
// 回合的行動點與倒數、hull.hit／hull.end／hull.mount／hull.break 掛點。這個功能只管機甲自己的規則：
//
//   內容   mech_frame（骨架，一級一筆）、mech_weapon（機甲武器）、mech_rule（規則表，id default，可以被後載入的包取代）
//   衍生數值 mech_hull_bonus（永久的機體耐久加值）、mech_hull_battle（只在這一場有效的機體耐久加值）、mech_turns_bonus（持續回合加值）、mech_backlash_pct（回灌百分比加減）：這裡只定義（基礎 0），provider 由技能與零件加
//   行動   mech.activate、mech.shift、mech.release、mech.charge、mech.fire（主砲齊射；工單沒寫，充能之後要有地方開火）、mech.hatch（modes: meat）
//   修正   檔位的檢定加減與全檔同步的行動點、感測頭的命中減值
//   掛點   overload（停機）、turn.start（恢復）、round.start（電磁升的一檔還原）、hull.hit（部位、電磁）、hull.end（記剩的耐久、損毀的後果）、attack.before／after
//   單位   unit.ext.mech_ready（只讀；敵方由 enemies、己方由 mech 自己的存檔寫，M6-mech-enemy、M6-mech-own）；unit.ext.mech（這個功能自己的：used、gear、charge、left、broke、parts……）
// 敵方的 AI（ai.ts）與招牌（traits.ts）在 M6-mech-enemy；己方的存檔與帶法、反制都不在這裡。給畫面的是 mechView。報告的拍子標籤一律是核心的 hull。不 import 別的功能。

import type { Feature } from '../../core'
import { MECH_ACTIONS } from './actions'
import { installActive } from './active'
import { COPILOT_ACTIONS, installCopilot } from './copilot'
import { installAi } from './ai'
import { installCarry } from './carry'
import { installCounter } from './counter'
import { installGrant } from './grant'
import { installHooks } from './hooks'
import { installLoadout } from './loadout'
import { FRAME_KIND, OWNER, RULE_KIND, WEAPON_KIND, frameProblems, ruleProblems, weaponProblems } from './model'
import type { MechFrame } from './model'
import { installStore } from './own'
import { installRefit } from './refit'
import { installRepair } from './repair'
import { installRoutes } from './routes'
import { installSpirit } from './spirit'
import { installUpkeep } from './upkeep'
import { installTraits } from './traits'

export { activateBlocks, hatchBlocks, mountMech, setGear } from './actions'
export { HULL_PARTS, hullPartDesc } from './hooks'
export {
  DEFAULT_MECH_RULES, JAM_REASON, JAM_STATUS, LOCK_STATUS, PUSH_STATUS, isJammed, FRAME_KIND, MAIN_GUN_TAG, MECH_WEAPON_TRAITS, RULE_KIND, WEAPON_KIND, advancedBlock, backlashOf, durationOf, frameOf, gearBlocks, gearOf, isMech, mechExt, mechRules, readyOf, toBattleWeapon, weaponDefOf,
} from './model'
export type { MechExt, MechFrame, MechPartRule, MechReady, MechRules, MechWeaponDef } from './model'
export { ACTIVATE_ROUND, BASELINE_ATTACK_SCORE, MAIN_GUN_SCORE, mainGunScore } from './ai'
export { MECH_TRAITS, TRAIT_DEFAULTS, hullTraits, peekAi, traitIds, traitParams } from './traits'
export type { MechAiExt, MechTraitId } from './traits'
export { STAND_DOWN_KEY } from './counter'
export { mechView } from './view'
export { copilotOf, pilotOfCopilot } from './copilot'
export type { MechGearView, MechView } from './view'
// 己方的機甲（M6-mech-own）
export { MECH_STATES, STATE_NAME, WHERES, mechOf, mechsOf, pilotMech, readMech, stateFor, unitProblems, upkeepCut, upkeepCutBy } from './own'
export type { MechMounts, MechState, MechStore, MechUnit, MechWhere } from './own'
export { grantBlock, grantChanges } from './grant'
export { hasFormation, loadable, mountedWeapons, pilotSync, pilotTier, readyFor } from './loadout'
export { STOW_ACTION, TAKE_ACTION, UNSTOW_ACTION, hasVehicle, serviceHere, stowBlock, stowDraft, takeBlock, takeDraft, unstowBlock, unstowDraft } from './carry'
export { START_CHECKS, hullMax, mechStateOf, ownView } from './ownview'
export type { OwnMechView, StartCheck } from './ownview'
// 整備與備援路線（M6-mech-garage）
export { CLEAR, seizedText } from './own'
export { DEFAULT_GARAGE_RULES, SERVICES, SERVICE_NAME } from './garage_rules'
export type { GarageRules, Service } from './garage_rules'
export { UPKEEP_PREFIX, upkeepDue, upkeepId, upkeepLines } from './upkeep'
// 崑崙的器靈訂閱（CRAFTING 15.2；ADR 0022「實作補記：器靈訂閱」）
export { SPIRIT_PREFIX, SPIRIT_TRAIT, spiritId, spiritLines, spiritSub } from './spirit'
export type { SpiritSubView } from './spirit'
export { servicesHere, spiritAmount, spiritBranded, spiritLapsed } from './garage_common'
export { OVERHAUL_ACTION, PATCH_ACTION, REPAIR_ACTION, overhaulDraft, overhaulQuote, patchBlock, patchDraft, repairBlock, repairDraft, repairQuote } from './repair'
export type { OverhaulQuote, RepairColumn, RepairQuote } from './repair'
export { REFIT_ACTION, REFRAME_ACTION, UPGRADE_ACTION, nextFrame, refitBlock, refitDraft, refitOptions, refitPreview, reframeBlock, reframeDraft, reframeOptions, reframeQuote, seriesOf, upgradeBlock, upgradeDraft, upgradeQuote } from './refit'
export type { ReframeQuote, RefitOption, RefitSlot, UpgradeQuote } from './refit'
export { GARAGE_ACTION, garageBlock, garageDraft, garageView } from './garage'
export type { GarageOpts, GarageSlot, GarageView } from './garage'
export { AUCTION_EFFECT, BID_ACTION, BUY_ACTION, REBOOT_ACTION, ROUTES, auctionPrices, bidBlock, bidDraft, buyBlock, buyDraft, rebootBlock, rebootDraft, retireDay, routeOffers, routePilots, yardWeek } from './routes'
export { answerPay } from './pay'
export type { BidOpts, BuyOpts, RouteId, RouteOffer, RouteOffers, RouteView } from './routes'
export { AUX_TYPES, auxTypes, partInfo, plateBonus, plateCap } from './parts'
export type { AuxType, PartInfo } from './parts'

export const mechFeature: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind<MechFrame>({
      kind: FRAME_KIND, owner: OWNER, validate: frameProblems,
      refs: (e) => (e.stock ?? []).map((id): [string, string] => [WEAPON_KIND, id]),
    })
    k.content.defineKind({ kind: WEAPON_KIND, owner: OWNER, validate: weaponProblems })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 衍生數值：基礎 0，只定義；機師樹的技能與零件之後給 provider（ADR 0021 第十三節）
    // mech_hull_bonus：永久的（共鳴、板材）；mech_hull_battle：只在這一場有效的加值（例：機師「整備」的預備；啟動時同時加在現在與上限上，戰後先被打掉）。StatDef 沒有說明欄，說明寫在這裡
    k.stats.defineStat({ id: 'mech_hull_bonus', owner: OWNER, name: '機體耐久加值', base: () => 0, min: -999 })
    k.stats.defineStat({ id: 'mech_hull_battle', owner: OWNER, name: '這一場的機體耐久加值', base: () => 0, min: -999 })
    k.stats.defineStat({ id: 'mech_turns_bonus', owner: OWNER, name: '機甲持續回合加值', base: () => 0, min: -9 })
    k.stats.defineStat({ id: 'mech_backlash_pct', owner: OWNER, name: '機甲回灌百分比加減', base: () => 0, min: -100, max: 100 })
    for (const def of [...MECH_ACTIONS, ...COPILOT_ACTIONS]) k.battle.action(def)
    installHooks(k)
    installSpirit(k)
    // 條件 mech_active 與副駕（M6-mech-skills）
    installActive(k)
    installCopilot(k)
    // 敵方機甲的 AI（啟動、換檔、主砲、逃生艙）與型號的招牌（M6-mech-enemy）
    installTraits(k)
    installAi(k)
    // 反制：讀 hack 放的狀態（鏈路干擾、鎖槍、推檔）與橋權（M6-mech-counter）
    installCounter(k)
    // 己方：存檔與變更、取得與被拆的效果、帶進戰鬥與寫回、放在哪（領走、放上車、佔主武器格、臨檢）（M6-mech-own）
    installStore(k)
    installGrant(k)
    installLoadout(k)
    installCarry(k)
    // 整備：每週整備費、修理與大修、緊急處理、換裝與升級的衍生數值、備援路線（M6-mech-garage）
    installUpkeep(k)
    installRepair(k)
    installRefit(k)
    installRoutes(k)
  },
}
