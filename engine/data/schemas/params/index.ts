// 參數表的索引（dev/work/M7-data-params.md；格式見 engine/schemas/README.md「參數表」）：效果、戰鬥效果、條件、事件結果的指示各一種一張。
// 照資料夾（effect、battle、condition、outcome）、檔名排序，一個檔一行 import。validate 照舊是唯一的真相，參數表只給世界編輯器的子編輯器畫表單。
import type { ParamTable } from '../../../src/studio'
import effectAddiction from './effect/addiction.json'
import effectAffinity from './effect/affinity.json'
import effectAfterglow from './effect/afterglow.json'
import effectAired from './effect/aired.json'
import effectAlert from './effect/alert.json'
import effectAuctionBan from './effect/auction_ban.json'
import effectAuctionRef from './effect/auction_ref.json'
import effectAwayTrouble from './effect/away_trouble.json'
import effectBargain from './effect/bargain.json'
import effectBill from './effect/bill.json'
import effectBlueprint from './effect/blueprint.json'
import effectBodyStep from './effect/body_step.json'
import effectBridge from './effect/bridge.json'
import effectBridgeRight from './effect/bridge_right.json'
import effectBuzz from './effect/buzz.json'
import effectBuzzEnd from './effect/buzz_end.json'
import effectCamLost from './effect/cam_lost.json'
import effectCash from './effect/cash.json'
import effectChannelFund from './effect/channel_fund.json'
import effectCityEvent from './effect/city_event.json'
import effectClue from './effect/clue.json'
import effectCommissionLink from './effect/commission_link.json'
import effectCommissionMod from './effect/commission_mod.json'
import effectCondition from './effect/condition.json'
import effectContractEnd from './effect/contract_end.json'
import effectContractHold from './effect/contract_hold.json'
import effectContractRelation from './effect/contract_relation.json'
import effectContractRelease from './effect/contract_release.json'
import effectContractTerm from './effect/contract_term.json'
import effectContractSign from './effect/contract_sign.json'
import effectCounters from './effect/counters.json'
import effectCred from './effect/cred.json'
import effectCredibility from './effect/credibility.json'
import effectCurtainGig from './effect/curtain_gig.json'
import effectCurtainInvite from './effect/curtain_invite.json'
import effectCurtainLead from './effect/curtain_lead.json'
import effectCurtainPatron from './effect/curtain_patron.json'
import effectCyberInstall from './effect/cyber_install.json'
import effectCyberLock from './effect/cyber_lock.json'
import effectCyberTake from './effect/cyber_take.json'
import effectCyberUnlock from './effect/cyber_unlock.json'
import effectDebt from './effect/debt.json'
import effectDebtContract from './effect/debt_contract.json'
import effectDeckKit from './effect/deck_kit.json'
import effectDeckRental from './effect/deck_rental.json'
import effectDeckScriptUse from './effect/deck_script_use.json'
import effectDeckUnslot from './effect/deck_unslot.json'
import effectDeepSediment from './effect/deep_sediment.json'
import effectDistrictState from './effect/district_state.json'
import effectDress from './effect/dress.json'
import effectDrug from './effect/drug.json'
import effectEventSeed from './effect/event_seed.json'
import effectEvergleamSediment from './effect/evergleam_sediment.json'
import effectFame from './effect/fame.json'
import effectFameWeekly from './effect/fame_weekly.json'
import effectFavor from './effect/favor.json'
import effectFavorSpend from './effect/favor_spend.json'
import effectFeed from './effect/feed.json'
import effectFlag from './effect/flag.json'
import effectFollowers from './effect/followers.json'
import effectFootage from './effect/footage.json'
import effectFreeTreat from './effect/free_treat.json'
import effectGateClear from './effect/gate_clear.json'
import effectGearGive from './effect/gear_give.json'
import effectGearTake from './effect/gear_take.json'
import effectGrace from './effect/grace.json'
import effectGuardBonus from './effect/guard_bonus.json'
import effectGuardUse from './effect/guard_use.json'
import effectHeat from './effect/heat.json'
import effectHighlight from './effect/highlight.json'
import effectHomeBurgle from './effect/home_burgle.json'
import effectHomeExpose from './effect/home_expose.json'
import effectHomeSeize from './effect/home_seize.json'
import effectHomeTake from './effect/home_take.json'
import effectHomeVisitor from './effect/home_visitor.json'
import effectHostility from './effect/hostility.json'
import effectHostilityFloor from './effect/hostility_floor.json'
import effectHp from './effect/hp.json'
import effectInsight from './effect/insight.json'
import effectItem from './effect/item.json'
import effectLater from './effect/later.json'
import effectLoad from './effect/load.json'
import effectLoyalty from './effect/loyalty.json'
import effectLure from './effect/lure.json'
import effectMalware from './effect/malware.json'
import effectMalwareClean from './effect/malware_clean.json'
import effectMalwarePush from './effect/malware_push.json'
import effectMalwareReveal from './effect/malware_reveal.json'
import effectMechAuction from './effect/mech_auction.json'
import effectMechGrant from './effect/mech_grant.json'
import effectMechStrip from './effect/mech_strip.json'
import effectMeet from './effect/meet.json'
import effectMemory from './effect/memory.json'
import effectMove from './effect/move.json'
import effectNeighborhood from './effect/neighborhood.json'
import effectNetDescend from './effect/net_descend.json'
import effectNetLogout from './effect/net_logout.json'
import effectNightSkill from './effect/night_skill.json'
import effectNpcDesc from './effect/npc_desc.json'
import effectNpcKnown from './effect/npc_known.json'
import effectNpcNews from './effect/npc_news.json'
import effectNpcRelease from './effect/npc_release.json'
import effectNpcState from './effect/npc_state.json'
import effectOrder from './effect/order.json'
import effectOrderDone from './effect/order_done.json'
import effectOrderState from './effect/order_state.json'
import effectOwed from './effect/owed.json'
import effectOwedToPc from './effect/owed_to_pc.json'
import effectPartUnreg from './effect/part_unreg.json'
import effectPerk from './effect/perk.json'
import effectPopularity from './effect/popularity.json'
import effectReco from './effect/reco.json'
import effectRecordLeak from './effect/record_leak.json'
import effectReefChart from './effect/reef_chart.json'
import effectRelationTag from './effect/relation_tag.json'
import effectRep from './effect/rep.json'
import effectRosterAdd from './effect/roster_add.json'
import effectRumor from './effect/rumor.json'
import effectSatisfaction from './effect/satisfaction.json'
import effectScoutReveal from './effect/scout_reveal.json'
import effectSeriesStart from './effect/series_start.json'
import effectSink from './effect/sink.json'
import effectSinkFloor from './effect/sink_floor.json'
import effectSponsor from './effect/sponsor.json'
import effectStageHeat from './effect/stage_heat.json'
import effectStanding from './effect/standing.json'
import effectStartCommission from './effect/start_commission.json'
import effectStartQuest from './effect/start_quest.json'
import effectSubs from './effect/subs.json'
import effectTendency from './effect/tendency.json'
import effectTime from './effect/time.json'
import effectTrace from './effect/trace.json'
import effectTreated from './effect/treated.json'
import effectTuning from './effect/tuning.json'
import effectTuningFuse from './effect/tuning_fuse.json'
import effectTuningRemove from './effect/tuning_remove.json'
import effectUndress from './effect/undress.json'
import effectVehicleGrant from './effect/vehicle_grant.json'
import effectWoundHeal from './effect/wound_heal.json'
import effectWreckVortex from './effect/wreck_vortex.json'
import effectXp from './effect/xp.json'
import battleAfterglow from './battle/afterglow.json'
import battleAp from './battle/ap.json'
import battleAttack from './battle/attack.json'
import battleBind from './battle/bind.json'
import battleBranch from './battle/branch.json'
import battleBuff from './battle/buff.json'
import battleCallIn from './battle/call_in.json'
import battleCheck from './battle/check.json'
import battleCleanse from './battle/cleanse.json'
import battleCount from './battle/count.json'
import battleCover from './battle/cover.json'
import battleDamage from './battle/damage.json'
import battleDecoy from './battle/decoy.json'
import battleDetonate from './battle/detonate.json'
import battleDroneAct from './battle/drone.act.json'
import battleDroneDeploy from './battle/drone.deploy.json'
import battleDroneEscort from './battle/drone.escort.json'
import battleDroneGuard from './battle/drone.guard.json'
import battleDroneMove from './battle/drone.move.json'
import battleDroneRam from './battle/drone.ram.json'
import battleDroneRepair from './battle/drone.repair.json'
import battleDroneSmoke from './battle/drone.smoke.json'
import battleDroneStun from './battle/drone.stun.json'
import battleDrug from './battle/drug.json'
import battleField from './battle/field.json'
import battleFlip from './battle/flip.json'
import battleHackCheck from './battle/hack.check.json'
import battleHackDetonate from './battle/hack.detonate.json'
import battleHackDot from './battle/hack.dot.json'
import battleHackMechLink from './battle/hack.mech_link.json'
import battleHackMechLock from './battle/hack.mech_lock.json'
import battleHackMechPush from './battle/hack.mech_push.json'
import battleHackNode from './battle/hack.node.json'
import battleHackTakeover from './battle/hack.takeover.json'
import battleHeal from './battle/heal.json'
import battleHullBacklashMult from './battle/hull.backlash_mult.json'
import battleHullGearMax from './battle/hull.gear_max.json'
import battleHullTurns from './battle/hull.turns.json'
import battleLiveHeat from './battle/live.heat.json'
import battleImplant from './battle/implant.json'
import battleImplantInstall from './battle/implant_install.json'
import battleLayersMax from './battle/layers_max.json'
import battleLinkDump from './battle/link.dump.json'
import battleLinkEach from './battle/link.each.json'
import battleLoad from './battle/load.json'
import battleMag from './battle/mag.json'
import battleMagCap from './battle/mag_cap.json'
import battleMove from './battle/move.json'
import battleNegate from './battle/negate.json'
import battleNetAdminSpend from './battle/net.admin_spend.json'
import battleNetBreak from './battle/net.break.json'
import battleNetCrack from './battle/net.crack.json'
import battleNetCrowd from './battle/net.crowd.json'
import battleNetCoverReset from './battle/net.cover_reset.json'
import battleNetCut from './battle/net.cut.json'
import battleNetDelayReinforce from './battle/net.delay_reinforce.json'
import battleNetFix from './battle/net.fix.json'
import battleNetJam from './battle/net.jam.json'
import battleNetPin from './battle/net.pin.json'
import battleNetRam from './battle/net.ram.json'
import battleNetSwap from './battle/net.swap.json'
import battleNetSync from './battle/net.sync.json'
import battleNetTether from './battle/net.tether.json'
import battleNetTrace from './battle/net.trace.json'
import battleNetUnpin from './battle/net.unpin.json'
import battleNetUntether from './battle/net.untether.json'
import battleOneOf from './battle/one_of.json'
import battleOrder from './battle/order.json'
import battleOut from './battle/out.json'
import battleOverloadExtra from './battle/overload_extra.json'
import battlePickRandom from './battle/pick_random.json'
import battlePool from './battle/pool.json'
import battleReveal from './battle/reveal.json'
import battleRevive from './battle/revive.json'
import battleShift from './battle/shift.json'
import battleSink from './battle/sink.json'
import battleSoftCover from './battle/soft_cover.json'
import battleStatus from './battle/status.json'
import battleSteal from './battle/steal.json'
import battleStrike from './battle/strike.json'
import battleStrikeLater from './battle/strike_later.json'
import battleSubdue from './battle/subdue.json'
import battleSwap from './battle/swap.json'
import battleTease from './battle/tease.json'
import battleThrow from './battle/throw.json'
import battleTreat from './battle/treat.json'
import battleUnstatus from './battle/unstatus.json'
import battleVent from './battle/vent.json'
import battleWard from './battle/ward.json'
import battleWound from './battle/wound.json'
import battleWoundTreat from './battle/wound_treat.json'
import conditionAbility from './condition/ability.json'
import conditionAddicted from './condition/addicted.json'
import conditionAffinity from './condition/affinity.json'
import conditionAffinityStage from './condition/affinity_stage.json'
import conditionAlert from './condition/alert.json'
import conditionAllyNear from './condition/ally_near.json'
import conditionAtFacility from './condition/at_facility.json'
import conditionAtHome from './condition/at_home.json'
import conditionAtOwnShop from './condition/at_own_shop.json'
import conditionAttr from './condition/attr.json'
import conditionAuctionMember from './condition/auction_member.json'
import conditionAvatar from './condition/avatar.json'
import conditionAwayOut from './condition/away_out.json'
import conditionBeast from './condition/beast.json'
import conditionBillItem from './condition/bill_item.json'
import conditionBillOverdue from './condition/bill_overdue.json'
import conditionBridge from './condition/bridge.json'
import conditionBuzz from './condition/buzz.json'
import conditionCanTeach from './condition/can_teach.json'
import conditionCanTutor from './condition/can_tutor.json'
import conditionChannelLevel from './condition/channel_level.json'
import conditionChannelOpen from './condition/channel_open.json'
import conditionChannelPath from './condition/channel_path.json'
import conditionChannelStaff from './condition/channel_staff.json'
import conditionCityEvent from './condition/city_event.json'
import conditionContentOn from './condition/content_on.json'
import conditionContract from './condition/contract.json'
import conditionCounter from './condition/counter.json'
import conditionCredibility from './condition/credibility.json'
import conditionCurtainMember from './condition/curtain_member.json'
import conditionCyber from './condition/cyber.json'
import conditionDefeatNet from './condition/defeat_net.json'
import conditionDefeatTethered from './condition/defeat_tethered.json'
import conditionDistrictState from './condition/district_state.json'
import conditionDressLocked from './condition/dress_locked.json'
import conditionDrugActive from './condition/drug_active.json'
import conditionExposure from './condition/exposure.json'
import conditionFame from './condition/fame.json'
import conditionFavor from './condition/favor.json'
import conditionFavorTier from './condition/favor_tier.json'
import conditionFlag from './condition/flag.json'
import conditionFollowers from './condition/followers.json'
import conditionGateWaiting from './condition/gate_waiting.json'
import conditionGuardTier from './condition/guard_tier.json'
import conditionHasBridge from './condition/has_bridge.json'
import conditionHasCondition from './condition/has_condition.json'
import conditionHasDeck from './condition/has_deck.json'
import conditionHasFavor from './condition/has_favor.json'
import conditionHasFootage from './condition/has_footage.json'
import conditionHasHome from './condition/has_home.json'
import conditionHasItem from './condition/has_item.json'
import conditionHasOutfit from './condition/has_outfit.json'
import conditionHasPerk from './condition/has_perk.json'
import conditionHasShop from './condition/has_shop.json'
import conditionHasSponsor from './condition/has_sponsor.json'
import conditionHasVehicle from './condition/has_vehicle.json'
import conditionHomeExposed from './condition/home_exposed.json'
import conditionHomeHasItem from './condition/home_has_item.json'
import conditionHomeLevel from './condition/home_level.json'
import conditionHomeMod from './condition/home_mod.json'
import conditionHomeLocked from './condition/home_locked.json'
import conditionHomeResident from './condition/home_resident.json'
import conditionHomeRoom from './condition/home_room.json'
import conditionHomeStaff from './condition/home_staff.json'
import conditionHomeUse from './condition/home_use.json'
import conditionHomeVisitor from './condition/home_visitor.json'
import conditionHostility from './condition/hostility.json'
import conditionHostilityFloor from './condition/hostility_floor.json'
import conditionHostilityTier from './condition/hostility_tier.json'
import conditionHourRange from './condition/hour_range.json'
import conditionInBlock from './condition/in_block.json'
import conditionInDistrict from './condition/in_district.json'
import conditionInParty from './condition/in_party.json'
import conditionInRoster from './condition/in_roster.json'
import conditionInScene from './condition/in_scene.json'
import conditionInTagalong from './condition/in_tagalong.json'
import conditionInsight from './condition/insight.json'
import conditionLead from './condition/lead.json'
import conditionJobStage from './condition/job_stage.json'
import conditionKnows from './condition/knows.json'
import conditionLiveOn from './condition/live_on.json'
import conditionLook from './condition/look.json'
import conditionLookBody from './condition/look_body.json'
import conditionLover from './condition/lover.json'
import conditionLoyalty from './condition/loyalty.json'
import conditionLureCount from './condition/lure_count.json'
import conditionLureMode from './condition/lure_mode.json'
import conditionLureOpen from './condition/lure_open.json'
import conditionMalware from './condition/malware.json'
import conditionMalwareLeak from './condition/malware_leak.json'
import conditionMechActive from './condition/mech_active.json'
import conditionMoney from './condition/money.json'
import conditionNeighborhood from './condition/neighborhood.json'
import conditionNightSkill from './condition/night_skill.json'
import conditionNightTier from './condition/night_tier.json'
import conditionNpcHere from './condition/npc_here.json'
import conditionNpcNear from './condition/npc_near.json'
import conditionOrderPending from './condition/order_pending.json'
import conditionOrigin from './condition/origin.json'
import conditionPartnered from './condition/partnered.json'
import conditionPopularity from './condition/popularity.json'
import conditionQuest from './condition/quest.json'
import conditionRecOn from './condition/rec_on.json'
import conditionReco from './condition/reco.json'
import conditionRecordLeak from './condition/record_leak.json'
import conditionRelationTag from './condition/relation_tag.json'
import conditionRep from './condition/rep.json'
import conditionRosterFixed from './condition/roster_fixed.json'
import conditionRosterHas from './condition/roster_has.json'
import conditionSatisfaction from './condition/satisfaction.json'
import conditionScanOption from './condition/scan_option.json'
import conditionSceneInit from './condition/scene_init.json'
import conditionSceneNature from './condition/scene_nature.json'
import conditionSceneRole from './condition/scene_role.json'
import conditionSceneGoal from './condition/scene_goal.json'
import conditionSceneOccasion from './condition/scene_occasion.json'
import conditionScenePlace from './condition/scene_place.json'
import conditionSceneWatched from './condition/scene_watched.json'
import conditionSceneVsExp from './condition/scene_vs_exp.json'
import conditionShiftMode from './condition/shift_mode.json'
import conditionShiftNotFumble from './condition/shift_not_fumble.json'
import conditionSceneVsTag from './condition/scene_vs_tag.json'
import conditionSceneStyleMatch from './condition/scene_style_match.json'
import conditionSceneBody from './condition/scene_body.json'
import conditionSceneSkin from './condition/scene_skin.json'
import conditionSceneVsFavorite from './condition/scene_vs_favorite.json'
import conditionSceneVsContracted from './condition/scene_vs_contracted.json'
import conditionSceneVsLook from './condition/scene_vs_look.json'
import conditionSceneVsBeast from './condition/scene_vs_beast.json'
import conditionSeries from './condition/series.json'
import conditionSkill from './condition/skill.json'
import conditionSkinExposure from './condition/skin_exposure.json'
import conditionSkinStyle from './condition/skin_style.json'
import conditionSleptWithin from './condition/slept_within.json'
import conditionStageHeat from './condition/stage_heat.json'
import conditionStanding from './condition/standing.json'
import conditionStyle from './condition/style.json'
import conditionSubs from './condition/subs.json'
import conditionSunk from './condition/sunk.json'
import conditionTendencyAxis from './condition/tendency_axis.json'
import conditionTendencyTag from './condition/tendency_tag.json'
import conditionTime from './condition/time.json'
import conditionTrace from './condition/trace.json'
import conditionTrack from './condition/track.json'
import conditionTuning from './condition/tuning.json'
import conditionVehicleOwned from './condition/vehicle_owned.json'
import conditionWatched from './condition/watched.json'
import conditionWearing from './condition/wearing.json'
import conditionWorksHere from './condition/works_here.json'
import conditionWounded from './condition/wounded.json'
import outcomeChain from './outcome/chain.json'
import outcomeFight from './outcome/fight.json'
import outcomeStart from './outcome/start.json'

export const PARAM_TABLES: ParamTable[] = [
  effectAddiction as ParamTable,
  effectAffinity as ParamTable,
  effectAfterglow as ParamTable,
  effectAired as ParamTable,
  effectAlert as ParamTable,
  effectAuctionBan as ParamTable,
  effectAuctionRef as ParamTable,
  effectAwayTrouble as ParamTable,
  effectBargain as ParamTable,
  effectBill as ParamTable,
  effectBlueprint as ParamTable,
  effectBodyStep as ParamTable,
  effectBridge as ParamTable,
  effectBridgeRight as ParamTable,
  effectBuzz as ParamTable,
  effectBuzzEnd as ParamTable,
  effectCamLost as ParamTable,
  effectCash as ParamTable,
  effectChannelFund as ParamTable,
  effectCityEvent as ParamTable,
  effectClue as ParamTable,
  effectCommissionLink as ParamTable,
  effectCommissionMod as ParamTable,
  effectCondition as ParamTable,
  effectContractEnd as ParamTable,
  effectContractHold as ParamTable,
  effectContractRelation as ParamTable,
  effectContractRelease as ParamTable,
  effectContractTerm as ParamTable,
  effectContractSign as ParamTable,
  effectCounters as ParamTable,
  effectCred as ParamTable,
  effectCredibility as ParamTable,
  effectCurtainGig as ParamTable,
  effectCurtainInvite as ParamTable,
  effectCurtainLead as ParamTable,
  effectCurtainPatron as ParamTable,
  effectCyberInstall as ParamTable,
  effectCyberLock as ParamTable,
  effectCyberTake as ParamTable,
  effectCyberUnlock as ParamTable,
  effectDebt as ParamTable,
  effectDebtContract as ParamTable,
  effectDeckKit as ParamTable,
  effectDeckRental as ParamTable,
  effectDeckScriptUse as ParamTable,
  effectDeckUnslot as ParamTable,
  effectDeepSediment as ParamTable,
  effectDistrictState as ParamTable,
  effectDress as ParamTable,
  effectDrug as ParamTable,
  effectEventSeed as ParamTable,
  effectEvergleamSediment as ParamTable,
  effectFame as ParamTable,
  effectFameWeekly as ParamTable,
  effectFavor as ParamTable,
  effectFavorSpend as ParamTable,
  effectFeed as ParamTable,
  effectFlag as ParamTable,
  effectFollowers as ParamTable,
  effectFootage as ParamTable,
  effectFreeTreat as ParamTable,
  effectGateClear as ParamTable,
  effectGearGive as ParamTable,
  effectGearTake as ParamTable,
  effectGrace as ParamTable,
  effectGuardBonus as ParamTable,
  effectGuardUse as ParamTable,
  effectHeat as ParamTable,
  effectHighlight as ParamTable,
  effectHomeBurgle as ParamTable,
  effectHomeExpose as ParamTable,
  effectHomeSeize as ParamTable,
  effectHomeTake as ParamTable,
  effectHomeVisitor as ParamTable,
  effectHostility as ParamTable,
  effectHostilityFloor as ParamTable,
  effectHp as ParamTable,
  effectInsight as ParamTable,
  effectItem as ParamTable,
  effectLater as ParamTable,
  effectLoad as ParamTable,
  effectLoyalty as ParamTable,
  effectLure as ParamTable,
  effectMalware as ParamTable,
  effectMalwareClean as ParamTable,
  effectMalwarePush as ParamTable,
  effectMalwareReveal as ParamTable,
  effectMechAuction as ParamTable,
  effectMechGrant as ParamTable,
  effectMechStrip as ParamTable,
  effectMeet as ParamTable,
  effectMemory as ParamTable,
  effectMove as ParamTable,
  effectNeighborhood as ParamTable,
  effectNetDescend as ParamTable,
  effectNetLogout as ParamTable,
  effectNightSkill as ParamTable,
  effectNpcDesc as ParamTable,
  effectNpcKnown as ParamTable,
  effectNpcNews as ParamTable,
  effectNpcRelease as ParamTable,
  effectNpcState as ParamTable,
  effectOrder as ParamTable,
  effectOrderDone as ParamTable,
  effectOrderState as ParamTable,
  effectOwed as ParamTable,
  effectOwedToPc as ParamTable,
  effectPartUnreg as ParamTable,
  effectPerk as ParamTable,
  effectPopularity as ParamTable,
  effectReco as ParamTable,
  effectRecordLeak as ParamTable,
  effectReefChart as ParamTable,
  effectRelationTag as ParamTable,
  effectRep as ParamTable,
  effectRosterAdd as ParamTable,
  effectRumor as ParamTable,
  effectSatisfaction as ParamTable,
  effectScoutReveal as ParamTable,
  effectSeriesStart as ParamTable,
  effectSink as ParamTable,
  effectSinkFloor as ParamTable,
  effectSponsor as ParamTable,
  effectStageHeat as ParamTable,
  effectStanding as ParamTable,
  effectStartCommission as ParamTable,
  effectStartQuest as ParamTable,
  effectSubs as ParamTable,
  effectTendency as ParamTable,
  effectTime as ParamTable,
  effectTrace as ParamTable,
  effectTreated as ParamTable,
  effectTuning as ParamTable,
  effectTuningFuse as ParamTable,
  effectTuningRemove as ParamTable,
  effectUndress as ParamTable,
  effectVehicleGrant as ParamTable,
  effectWoundHeal as ParamTable,
  effectWreckVortex as ParamTable,
  effectXp as ParamTable,
  battleAfterglow as ParamTable,
  battleAp as ParamTable,
  battleAttack as ParamTable,
  battleBind as ParamTable,
  battleBranch as ParamTable,
  battleBuff as ParamTable,
  battleCallIn as ParamTable,
  battleCheck as ParamTable,
  battleCleanse as ParamTable,
  battleCount as ParamTable,
  battleCover as ParamTable,
  battleDamage as ParamTable,
  battleDecoy as ParamTable,
  battleDetonate as ParamTable,
  battleDroneAct as ParamTable,
  battleDroneDeploy as ParamTable,
  battleDroneEscort as ParamTable,
  battleDroneGuard as ParamTable,
  battleDroneMove as ParamTable,
  battleDroneRam as ParamTable,
  battleDroneRepair as ParamTable,
  battleDroneSmoke as ParamTable,
  battleDroneStun as ParamTable,
  battleDrug as ParamTable,
  battleField as ParamTable,
  battleFlip as ParamTable,
  battleHackCheck as ParamTable,
  battleHackDetonate as ParamTable,
  battleHackDot as ParamTable,
  battleHackMechLink as ParamTable,
  battleHackMechLock as ParamTable,
  battleHackMechPush as ParamTable,
  battleHackNode as ParamTable,
  battleHackTakeover as ParamTable,
  battleHeal as ParamTable,
  battleHullBacklashMult as ParamTable,
  battleHullGearMax as ParamTable,
  battleHullTurns as ParamTable,
  battleLiveHeat as ParamTable,
  battleImplant as ParamTable,
  battleImplantInstall as ParamTable,
  battleLayersMax as ParamTable,
  battleLinkDump as ParamTable,
  battleLinkEach as ParamTable,
  battleLoad as ParamTable,
  battleMag as ParamTable,
  battleMagCap as ParamTable,
  battleMove as ParamTable,
  battleNegate as ParamTable,
  battleNetAdminSpend as ParamTable,
  battleNetBreak as ParamTable,
  battleNetCrack as ParamTable,
  battleNetCrowd as ParamTable,
  battleNetCoverReset as ParamTable,
  battleNetCut as ParamTable,
  battleNetDelayReinforce as ParamTable,
  battleNetFix as ParamTable,
  battleNetJam as ParamTable,
  battleNetPin as ParamTable,
  battleNetRam as ParamTable,
  battleNetSwap as ParamTable,
  battleNetSync as ParamTable,
  battleNetTether as ParamTable,
  battleNetTrace as ParamTable,
  battleNetUnpin as ParamTable,
  battleNetUntether as ParamTable,
  battleOneOf as ParamTable,
  battleOrder as ParamTable,
  battleOut as ParamTable,
  battleOverloadExtra as ParamTable,
  battlePickRandom as ParamTable,
  battlePool as ParamTable,
  battleReveal as ParamTable,
  battleRevive as ParamTable,
  battleShift as ParamTable,
  battleSink as ParamTable,
  battleSoftCover as ParamTable,
  battleStatus as ParamTable,
  battleSteal as ParamTable,
  battleStrike as ParamTable,
  battleStrikeLater as ParamTable,
  battleSubdue as ParamTable,
  battleSwap as ParamTable,
  battleTease as ParamTable,
  battleThrow as ParamTable,
  battleTreat as ParamTable,
  battleUnstatus as ParamTable,
  battleVent as ParamTable,
  battleWard as ParamTable,
  battleWound as ParamTable,
  battleWoundTreat as ParamTable,
  conditionAbility as ParamTable,
  conditionAddicted as ParamTable,
  conditionAffinity as ParamTable,
  conditionShiftMode as ParamTable,
  conditionShiftNotFumble as ParamTable,
  conditionAffinityStage as ParamTable,
  conditionAlert as ParamTable,
  conditionAllyNear as ParamTable,
  conditionAtFacility as ParamTable,
  conditionAtHome as ParamTable,
  conditionAtOwnShop as ParamTable,
  conditionAttr as ParamTable,
  conditionAuctionMember as ParamTable,
  conditionAvatar as ParamTable,
  conditionAwayOut as ParamTable,
  conditionBeast as ParamTable,
  conditionBillItem as ParamTable,
  conditionBillOverdue as ParamTable,
  conditionBridge as ParamTable,
  conditionBuzz as ParamTable,
  conditionCanTeach as ParamTable,
  conditionCanTutor as ParamTable,
  conditionChannelLevel as ParamTable,
  conditionChannelOpen as ParamTable,
  conditionChannelPath as ParamTable,
  conditionChannelStaff as ParamTable,
  conditionCityEvent as ParamTable,
  conditionContentOn as ParamTable,
  conditionContract as ParamTable,
  conditionCounter as ParamTable,
  conditionCredibility as ParamTable,
  conditionCurtainMember as ParamTable,
  conditionCyber as ParamTable,
  conditionDefeatNet as ParamTable,
  conditionDefeatTethered as ParamTable,
  conditionDistrictState as ParamTable,
  conditionDressLocked as ParamTable,
  conditionDrugActive as ParamTable,
  conditionExposure as ParamTable,
  conditionFame as ParamTable,
  conditionFavor as ParamTable,
  conditionFavorTier as ParamTable,
  conditionFlag as ParamTable,
  conditionFollowers as ParamTable,
  conditionGateWaiting as ParamTable,
  conditionGuardTier as ParamTable,
  conditionHasBridge as ParamTable,
  conditionHasCondition as ParamTable,
  conditionHasDeck as ParamTable,
  conditionHasFavor as ParamTable,
  conditionHasFootage as ParamTable,
  conditionHasHome as ParamTable,
  conditionHasItem as ParamTable,
  conditionHasOutfit as ParamTable,
  conditionHasPerk as ParamTable,
  conditionHasShop as ParamTable,
  conditionHasSponsor as ParamTable,
  conditionHasVehicle as ParamTable,
  conditionHomeExposed as ParamTable,
  conditionHomeHasItem as ParamTable,
  conditionHomeLevel as ParamTable,
  conditionHomeMod as ParamTable,
  conditionHomeLocked as ParamTable,
  conditionHomeResident as ParamTable,
  conditionHomeRoom as ParamTable,
  conditionHomeStaff as ParamTable,
  conditionHomeUse as ParamTable,
  conditionHomeVisitor as ParamTable,
  conditionHostility as ParamTable,
  conditionHostilityFloor as ParamTable,
  conditionHostilityTier as ParamTable,
  conditionHourRange as ParamTable,
  conditionInBlock as ParamTable,
  conditionInDistrict as ParamTable,
  conditionInParty as ParamTable,
  conditionInRoster as ParamTable,
  conditionInScene as ParamTable,
  conditionInTagalong as ParamTable,
  conditionInsight as ParamTable,
  conditionLead as ParamTable,
  conditionJobStage as ParamTable,
  conditionKnows as ParamTable,
  conditionLiveOn as ParamTable,
  conditionLook as ParamTable,
  conditionLookBody as ParamTable,
  conditionLover as ParamTable,
  conditionLoyalty as ParamTable,
  conditionLureCount as ParamTable,
  conditionLureMode as ParamTable,
  conditionLureOpen as ParamTable,
  conditionMalware as ParamTable,
  conditionMalwareLeak as ParamTable,
  conditionMechActive as ParamTable,
  conditionMoney as ParamTable,
  conditionNeighborhood as ParamTable,
  conditionNightSkill as ParamTable,
  conditionNightTier as ParamTable,
  conditionNpcHere as ParamTable,
  conditionNpcNear as ParamTable,
  conditionOrderPending as ParamTable,
  conditionOrigin as ParamTable,
  conditionPartnered as ParamTable,
  conditionPopularity as ParamTable,
  conditionQuest as ParamTable,
  conditionRecOn as ParamTable,
  conditionReco as ParamTable,
  conditionRecordLeak as ParamTable,
  conditionRelationTag as ParamTable,
  conditionRep as ParamTable,
  conditionRosterFixed as ParamTable,
  conditionRosterHas as ParamTable,
  conditionSatisfaction as ParamTable,
  conditionScanOption as ParamTable,
  conditionSceneInit as ParamTable,
  conditionSceneNature as ParamTable,
  conditionSceneRole as ParamTable,
  conditionSceneGoal as ParamTable,
  conditionSceneOccasion as ParamTable,
  conditionScenePlace as ParamTable,
  conditionSceneWatched as ParamTable,
  conditionSceneVsExp as ParamTable,
  conditionSceneVsTag as ParamTable,
  conditionSceneStyleMatch as ParamTable,
  conditionSceneBody as ParamTable,
  conditionSceneSkin as ParamTable,
  conditionSceneVsFavorite as ParamTable,
  conditionSceneVsContracted as ParamTable,
  conditionSceneVsLook as ParamTable,
  conditionSceneVsBeast as ParamTable,
  conditionSeries as ParamTable,
  conditionSkill as ParamTable,
  conditionSkinExposure as ParamTable,
  conditionSkinStyle as ParamTable,
  conditionSleptWithin as ParamTable,
  conditionStageHeat as ParamTable,
  conditionStanding as ParamTable,
  conditionStyle as ParamTable,
  conditionSubs as ParamTable,
  conditionSunk as ParamTable,
  conditionTendencyAxis as ParamTable,
  conditionTendencyTag as ParamTable,
  conditionTime as ParamTable,
  conditionTrace as ParamTable,
  conditionTrack as ParamTable,
  conditionTuning as ParamTable,
  conditionVehicleOwned as ParamTable,
  conditionWatched as ParamTable,
  conditionWearing as ParamTable,
  conditionWorksHere as ParamTable,
  conditionWounded as ParamTable,
  outcomeChain as ParamTable,
  outcomeFight as ParamTable,
  outcomeStart as ParamTable,
]
