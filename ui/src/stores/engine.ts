import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { BattleToken, BattleUnit, ActionInput, ContentEntry, ItemStack, Feature, ContentPack, ItemEntry, Actor, AttributeEntry, BattleInput, BattleMode, BattleOptions, BattleSetup, BattleStepResult, Change, GameState, GridDir, GridView, Report, ReportDraft, SkillEntry, OriginEntry, PerkEntry } from '@engine/src'
import { useUi } from './ui'
import { RULES_ACTION, REP_TIERS, REP_TIER_NAME, repTierOf, Sheet, mapDef, gridPeople, structuredCopy, lockedTarget, ActionBlocked, ChangeError, FakeProvider, Game, stackPart, partTypeName, productOf, productPrice, slotProblems, SYNC_GEARS, gridHere, approachOf, meterOf, placeOf, sightOf, syncBlocks, syncCapOf, syncRuleOf, modeOf, statusRuleOf, statusFlags, statusSelectorPhrase, unpackSave, attrMod as engineAttrMod, blankState, sanitizeRules, contentAllowed, intentOn, textOn, buzzView, FOLD_TAG, resolveReport } from '@engine/src'
import { styleChoices as engineStyleChoices, styleName as engineStyleName } from '@engine/src'
import type { BuzzQuery, BuzzRow, LogArchiveEntry, LogUsage } from '@engine/src'
import type { ActStatus, AskedTask, IntentResult, StepActions, LoadReport, PromptsCtx, DescriberInfo, Promptset, PromptRunOpts, RecentInput, ChainTemplate, ChainRun, TrialSource, TrialSample, TrialOpts, TrialResult, ReviewOpts, PromptReviewResult, QuestDesign, DesignerRunOpts, SeriesDesign, SeriesRunOpts, WorldContext, WorldView as StudioView } from '@engine/src'
import { effectKinds as studioEffectKinds, paramIndex, type KindInfo } from '@engine/src'
import { PARAM_TABLE_LIST } from '../lib/paramTables'
import { buildPreview, stepStateOf, previewWorld, promptsCtx, trialSources as engineTrialSources, runTrial as engineRunTrial, runPromptReview, runOutline, runRest, runFix, runSeriesPerson, runSeriesPlan, runItems, runSeriesFix } from '@engine/src'
import type { StepRecord, JudgingView, LiveText } from '@engine/src'
import { JUDGING_BLOCK, LOG_KEEP_DEFAULT } from '@engine/src'
import { CORE_PACK, IMAGE_DEFAULTS, PROMPT_DEFAULTS, PROMPT_HISTORY } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { CAP_STAT, LOAD_STAT, armorOf, concealment, dyeBlock as gearDyeBlock, dyeDraft as gearDyeDraft, dyeOf as gearDyeOf, dyeShopHere, equip as gearEquip, equipBlock as gearEquipBlock, coveredSlots, gearOf, gearRules, overweight as gearOverweight, quickBlock, quickCapacity, scanFinds, styleOf, unequip as gearUnequip, reachBlock as gearReachBlock, unequipBlock as gearUnequipBlock, dressLockChange, dressRules, dyeQuote as gearDyeQuote, weaponOf, stockFacts, pieceArmor } from '@engine/src/features/gear'
import type { DressView, DyeOpts } from '@engine/src/features/gear'
import * as craftFx from '@engine/src/features/craft'
import { dissectDraft, dissectOptions, unitFormView } from '@engine/src/features/enemies'
import type { UnitFormView } from '@engine/src/features/enemies'
import * as curtainFx from '@engine/src/features/curtain'
import * as unregFx from '@engine/src/features/unreg'
import * as auctionFx from '@engine/src/features/auction'
import * as mediaFx from '@engine/src/features/media'
import * as channelFx from '@engine/src/features/channel'
import * as liveFx from '@engine/src/features/live'
import * as awayFx from '@engine/src/features/away'
import * as idolFx from '@engine/src/features/idol'
import * as opinionFx from '@engine/src/features/opinion'
import * as socialFx from '@engine/src/features/social'
import * as questFx from '@engine/src/features/quest'
import * as guidesFx from '@engine/src/features/guides'
import { cityEventsView } from '@engine/src/features/cityevent'
import { dressView as gearDressView } from '@engine/src/features/gear'
import type { QuestMarkerSet } from '../lib/questView'
import type { AbilitySource } from '../lib/skillView'
import type { DissectOption } from '@engine/src/features/enemies'
import type { BlueprintEntry, PartEntry } from '@engine/src/features/gear'
import type { GearLookup } from '../lib/gearView'
import { itemInfoOf, type InfoNames, type ItemInfo } from '../lib/itemInfo'
import { brandName as infoBrandName } from '../lib/displayName'
import { STEP_BROKEN, playerReason } from '../lib/refusal'
import { abilitiesOf, abilityView, learnCost, pathRows, pathSlot, prepView, prep as abilityPrep, prepBlock as abilityPrepBlock, prepForJob, prepNextJob, prepList as abilityPrepList, stanceList as abilityStanceList, stance as abilityStance, stanceBlock as abilityStanceBlock, usesOf as abilityUses, capacityOf, applyLoadout, loadoutMinutes, loadoutBlock as abilityLoadoutBlock, learn as abilityLearn, learnBlock as abilityLearnBlock, resonanceOn, treeTier, TREE_XP, skillUpBlock, skillUpCost, skillUpDraft, respecBlock, respecDraft, respecQuote, SKILL_UP_ACTION, RESPEC_ACTION } from '@engine/src/features/abilities'
import type { AbilityEntry, AbilityState, PathEntry, PrepInput, PrepView } from '@engine/src/features/abilities'
import { arenaBlock, arenaOptions, arenaView, enterBlock, enterDraft, enterProblems, enterQuote, oddsOf } from '@engine/src/features/arena'
import type { ArenaOptions, ArenaQuote, ArenaView, EnterOpts } from '@engine/src/features/arena'
import { readSeries, seriesLog } from '@engine/src/features/series'
import { buyLeadDraft, leadBoard, leadLog, leadMarkers, readLeadDraft } from '@engine/src/features/leads'
import type { BoardRow as LeadBoardRow, LeadLog, LeadMarker } from '@engine/src/features/leads'
import type { SeriesRow } from '@engine/src/features/series'
import { acceptDefeat, chooseDefeatOption, defeatOf, defeatView, retryDefeat, skipDefeat, stageDefeat, watchDefeat } from '@engine/src/features/defeat'
import type { DefeatViewInfo } from '@engine/src/features/defeat'
import { battlePlaceOf } from '@engine/src/features/commission'
import { auxChance, breathe as commissionBreathe, chooseBranch, chooseFace, commissionView, conditionNames, checkBlock as commissionCheckBlock, checkGoal as commissionCheckGoal, playScene as commissionPlayScene, sceneBlock as commissionSceneBlock, replay as commissionReplay, retreat as commissionRetreat } from '@engine/src/features/commission'
import type { AuxChance, AlertPartsView, CommissionView, GoalView, PreviewView } from '@engine/src/features/commission'
import { abandonRepOf, firstFixer, fixersHere, accept as fixerAccept, activeJobs, board as fixerBoard, borrowOption, buyIntel as fixerBuyIntel, drop as fixerDrop, fixerRules, go as fixerGo, goBlock as fixerGoBlock, haggle as fixerHaggle, hire as fixerHire, hireOptions as fixerHireOptions, jobOf, jobsOf, repGainOf, scout as fixerScout, scoutView as fixerScoutView, splitPreview, unhire as fixerUnhire } from '@engine/src/features/fixer'
import type { AuxFace, BoardView, FixerEntry, FixerHere, HireInput, HireOption, IntelWith, Job, Offer, PayKind, ScoutView, Split } from '@engine/src/features/fixer'
import { muster as rosterMuster, musterBlocks, rosterRules, rosterView, recruitBlock as rosterRecruitBlock, recruitDc, recruitInput, readRoster, leave as rosterLeave, isRunner as rosterIsRunner } from '@engine/src/features/roster'
import type { Candidate as RosterCandidate } from '@engine/src/features/roster'
import { CALL_MAX, GIFT_NOTE_MAX, nearBlock as npcNearBlock, messageInput, messageOptions, nearbyPeople, passersHere, callNamesBlock, callNamesDraft, callNamesOf, callExamples, affinityStage, editMemory, forgetMemory, interactInput, interactions, memoriesWith, meetNpc, newsOf, npcOf, npcsHere, npcView, readNpcs, recall, relationOf, relTags, counterOf, setRel as npcSetRel, setRelBlock as npcSetRelBlock, confirmRel as npcConfirmRel, dismissRel as npcDismissRel, relPending as npcRelPending, lifeSettings as npcLifeSettings, setLifeSettings as npcSetLifeSettings, successChance, watchNpc } from '@engine/src/features/npcs'
import type { Counter, InteractExtra, InteractKind, InteractionView, LifeSettings, MessageView, MsgKind, NearbyPerson, PasserView, Memory, MemoryPatch, NewsItem, Npc, NpcView, Relation, StageView } from '@engine/src/features/npcs'
import { call as favorCall, callBlock as favorCallBlock, callMinutes as favorCallMinutes, favorWho, favorsOf, spend as favorSpend, spendBlock as favorSpendBlock } from '@engine/src/features/favors'
import type { Favor, FavorsState } from '@engine/src/features/favors'
import { WOUND_LABEL } from '../lib/conditionRows'
import { bodyRepairBlock, bodyRepairDraft, bodyRepairRows, lendBlock, lendDraft, lentTo, wornSkin } from '@engine/src/features/deck'
import type { BodyRepairRow, RepairHow } from '@engine/src/features/deck'
import { mechView } from '@engine/src/features/mech'
import * as mechFx from '@engine/src/features/mech'
import type { MechView } from '@engine/src/features/mech'
import { askGuard as exploreAskGuard, contactAct as exploreContactAct, contactView as exploreContactView, doorView as exploreDoorView, guardView as exploreGuardView, waitTurn as exploreWaitTurn } from '@engine/src/features/explore'
import type { CarryView, ContactView, DoorView, GroupView } from '@engine/src/features/explore'
import { exploreFeature, loopCamera as exploreLoopCamera, masterOf as exploreMasterOf, unlock as exploreUnlock, unlockBlock as exploreUnlockBlock, cameras as exploreCameras, carryView as exploreCarryView, doorsView as exploreDoorsView } from '@engine/src/features/explore'
import type { GridKernel } from '@engine/src'
import { SKILL_KIND as NIGHT_SKILL_KIND, RESONANCE_KIND, toyUses, resonanceOf, sexRecordOf, ratingOf, sceneCanSkip, sceneCancel, sceneCancelBlock, sceneGateSummary, sceneOptions, sceneRawOf, sceneRules, sceneView, setSceneMode, sceneModeOf, mountInfos, unmountDraft } from '@engine/src/features/scene'
import type { SceneInput, SceneMode, SceneOptions, SceneView, StartSummary } from '@engine/src/features/scene'
import { learnBlock as nightLearnBlock, learnDraft as nightLearnDraft, nightList } from '@engine/src/features/nightclass'
import type { NightListView } from '@engine/src/features/nightclass'
import { AVATAR_GENDERS, AVATAR_PARTS, AVATAR_SAVES_MAX, AVATAR_TEXT_MAX, avatarBlock, avatarDraft, avatarOf } from '@engine/src/features/deck'
import type { Avatar, AvatarOpts } from '@engine/src/features/deck'
import type { SceneResult } from '@engine/src'
import { setupFromEncounter } from '@engine/src/features/enemies'
import { netBattleView, repairBlock as netRepairBlock, repairDraft as netRepairDraft, repairHere as netRepairHere, repairRows as netRepairRows, repairTeam } from '@engine/src/features/netcombat'
import type { RepairRow as NetRepairRow } from '@engine/src/features/netcombat'
import { deckOf, deckView, equipDraft as deckEquipDraft, installBlock as deckInstallBlock, installDraft as deckInstallDraft, removeDraft as deckRemoveDraft, scriptsBlock as deckScriptsBlock, scriptsDraft as deckScriptsDraft, skinDraft as deckSkinDraft, deckExtOf } from '@engine/src/features/deck'
import type { ConstructEntry, DeckView, ScriptEntry } from '@engine/src/features/deck'
import type { NetBattleView } from '@engine/src/features/netcombat'
import * as sitesFx from '@engine/src/features/sites'
import type { AreaView, SiteView } from '@engine/src/features/sites'
import { descend as netDescend, keptOf, logout as netLogout, netExt, netrunView, useNode as netUseNode } from '@engine/src/features/netrun'
import { diveOptions, diveView, enter as diveEnter, exit as diveExit, go as diveGo } from '@engine/src/features/dive'
import { buyDraft as reefBuyDraft, chooseDraft as reefChooseDraft, legDraft as reefLegDraft, reefView, useWreck, wreckView } from '@engine/src/features/wreck'
import type { LegOpts as ReefLegOpts, ReefChoice, ReefView, WreckView } from '@engine/src/features/wreck'
import { changeBackBlock as deepChangeBackBlock, changeBackDraft as deepChangeBackDraft, deepView, resetShapeBlock as deepResetShapeBlock, resetShapeDraft as deepResetShapeDraft, useDeep } from '@engine/src/features/deep'
import type { DeepView } from '@engine/src/features/deep'
import { colonyFeature, colonyView } from '@engine/src/features/colony'
import type { ColonyView } from '@engine/src/features/colony'
import { evergleamFeature, evergleamView, evRules as evergleamRules } from '@engine/src/features/evergleam'
import type { EvergleamView } from '@engine/src/features/evergleam'
import type { DiveOptions, DiveView } from '@engine/src/features/dive'
import { brackets as mazeBrackets, enter as mazeEnter, mazeView, useMaze } from '@engine/src/features/maze'
import type { BracketRow, MazeView } from '@engine/src/features/maze'
import type { NetrunView } from '@engine/src/features/netrun'
import { regionView as worldRegion, worldOf as worldStateOf } from '@engine/src/features/world'
import { networkView as transitNetwork, routeBetween as transitRoute } from '@engine/src/features/transit'
import { arrive as worldArrive, closedReason, goExit, enterFacility, leaveFacility, cityGraph, facilityHours, facilityOpen, forceBridge, hoursText, payBridge, worldView } from '@engine/src/features/world'
import { cityStateView, districtStateView } from '@engine/src'
import type { DistrictStateViewData } from '@engine/src'
import type { CityGraph, FacilityDef, WorldView } from '@engine/src/features/world'
import { advance as transitAdvance, advanceBlock as transitAdvanceBlock, alight as transitAlight, board as transitBoard, boardBlock as transitBoardBlock, taxi as transitTaxi, taxiArrival as transitTaxiArrival, rideView as transitRideView, transitView, wait as transitWait } from '@engine/src/features/transit'
import type { BoardInput, TransitView, RideUse } from '@engine/src/features/transit'
import { destBlock as transitDestBlock, rideUses as transitRideUses, setDest as transitSetDest } from '@engine/src/features/transit'
import * as vehFx from '@engine/src/features/vehicles'
import { settleOf, type EvergleamSettleData } from '../lib/outsideView'
import { callEvent, callEventBlock, chooseOption, directorView, eventView, openEventOf, windowDraft as directorWindowDraft } from '@engine/src/features/director'
import type { DirectorView, EventView } from '@engine/src/features/director'
import { signed } from '../lib/format'
import { toMinutes, fromMinutes, formatTime, weekdayOf } from '@engine/src'
import type { PendingItem } from '@engine/src'
import { hostilityView, scanView } from '@engine/src/features/security'
import type { HostilityRow, ScanView } from '@engine/src/features/security'
import { reportLabelOf } from '@engine/src'
import { facilityShut, programItem as tradeProgramItem, wornCount as tradeWornCount } from '@engine/src/features/trade'
import { bargainByFavor, bargainInput, buyBlock as tradeBuyBlock, checkout as tradeCheckout, escortBlock as tradeEscortBlock, escortDraft as tradeEscortDraft, launderBlock as tradeLaunderBlock, launderDraft as tradeLaunderDraft, launderRows as tradeLaunderRows, longBlock as tradeLongBlock, negotiateLong as tradeNegotiateLong, planCheckout, reserveDraft as tradeReserveDraft, routesHint, sellBlock as tradeSellBlock, sellHere, shopView } from '@engine/src/features/trade'
import type { BargainMethod, Cart, CheckoutPlan, LaunderOpts, LaunderRow, RoutesHint, SellHere, ShopView } from '@engine/src/features/trade'
import { alarmLeft as sitesAlarmLeft } from '@engine/src/features/sites'
import { dealInput as npcDealInput } from '@engine/src/features/npcs'
import type { FormResult, MoreTextMode, MoreTextResult } from '@engine/src'
import { billPreview, debtRows, repayDebt, setBill } from '@engine/src/features/bills'
import type { BillPreview, BillSetting, DebtRow } from '@engine/src/features/bills'
import { jobsHere, shift as workShift, shiftBlock as workShiftBlock } from '@engine/src/features/work'
import type { JobView } from '@engine/src/features/work'
import { breathBlock, breathDraft, readRest, restRules, sleepBlock, sleepDraft, sleepLengths, sleepOptions } from '@engine/src/features/rest'
import type { SleepLength, SleepOption, SleepSpotId } from '@engine/src/features/rest'
import { depositOf, homeOf, homeRules, leaveBlock, leaveDraft, rentBlock, rentDraft, residencePools } from '@engine/src/features/home'
import type { Level, ResidenceEntry } from '@engine/src/features/home'
import * as homeFx from '@engine/src/features/home'
import * as cyberware from '@engine/src/features/cyberware'
import * as medical from '@engine/src/features/medical'
import * as drugs from '@engine/src/features/drugs'
import * as sink from '@engine/src/features/sink'
import * as contractFx from '@engine/src/features/contract'
import { conditionDefs, conditionView, type ConditionViewRow } from '@engine/src/features/condition'
import * as malwareFx from '@engine/src/features/malware'
import * as tuningFx from '@engine/src/features/tuning'
import * as bodyworkFx from '@engine/src/features/bodywork'
import { bodyOf, bodyValue } from '@engine/src'
import type { BodyField, BodySheet } from '@engine/src'
import * as lureFx from '@engine/src/features/lure'
import { lessonBlock as trainBlock, lessonDraft as trainDraft, teachOptions as trainOptions, tutorBlock as tutorBlockFx, tutorDraft as tutorDraftFx, tutorMax, tutorOptions as tutorOptionsFx, FACILITY_MAX } from '@engine/src/features/abilities'
import type { LessonOpts as TrainOpts, TeachOption, TutorOpts, TutorOption } from '@engine/src/features/abilities'
import { AXES, AXIS_NAME, BRIDGE_PARAMS, PARAM_NAME, TAG_KIND, bridgeOf as lewdBridgeOf, tendencyOf } from '@engine/src/features/lewd'
import type { TagEntry } from '@engine/src/features/lewd'

import { PASSIVE_SOURCE_NAMES, bridgeParamEffect, paramStatId, treeTierOf } from '@engine/src'
import type { RollPart } from '@engine/src'
import type { BodyBag, BodyBagKind, BodyPassive } from '../lib/bodyView'
import type { PartyMember } from '../data/types'
import { FORMAL_CONTENT } from '../data/formal'
import type { CreationBlock, CreationDraft, LookPrivate } from '@engine/src/features/creation'
import { MAX_KINKS, TABLE_NAME, privateBlock, privateDraft, privateOf, abilitiesStepBlock, ageBlock, askStep, attrBlock, attrBudget, attrStepBlock, attrTotals, buildCreationReport, creationBlocks, creationCatalog, creationLimits, creationLook, lookTexts, suggestedKit, creationSummary, cyberStepBlock, gearStepBlock, pointsOverBlock, kinkChoices, kinkRoll, lifepathProblems, lifepathResults, lifepathRoll, lifepathTables, originView, perkBlock, perkFilterBlock, perkSummary, skillBlock, skillLeft, startMoney } from '@engine/src/features/creation'
import type { BodyStep, DerivedLook, LifepathTable } from '@engine/src/features/creation'
/** 還沒有建角草稿時的外觀（不問引擎）：沒有外露的義體、獸化、風格，也沒有下拉 */
const EMPTY_LOOK = { cyber: [], beast: [], style: { tags: [], main: null, line: '' }, body: [], private: { groups: [], detail: [] } } as unknown as DerivedLook
import { NO_BRIDGE_ABILITY, NO_BRIDGE_NOTE } from '@engine/src/features'
import { debriefOf } from '../lib/scene/sceneView'
import { routeToBlock, whereNowView } from '@engine/src'
import type { RouteView } from '@engine/src'
import type { Destination } from '../lib/wayView'
import type { WhereNowView } from '@engine/src'
import { nightBeatsOf } from '../lib/scene/nightBeats'
import type { Debrief } from '../lib/scene/sceneView'
import { lastRound as auctionLastRound, settlementOf as auctionSettlementOf } from '../lib/auctionView'
import { hoursShown } from '../lib/hoursShown'
import { setSkillNames } from '../lib/craftView'
import { logHidden, contentOffWith, filterIsOn, rulesFromUi, uiFromRules, type UiRules, type FilterKey, actorNamesFromReports, aiSettingsFromUi, archiveRows, logEntryOf, reportsAfter, type ArchiveRow, type EngineLogEntry, type UiAiFields } from '../lib/engineView'
import { walkOnly } from '../lib/walkOnly'
import { LOG_TIER_CFG_DEFAULT, archiveShown, logShown, type LogTierCfg } from '../lib/logTier'
import { PROVIDERS, loadSources, saveSources, toEngineSources } from '../ai/providers'
import { textKey } from '../i18n/script'
import type { StoredSource } from '../ai/providers'
import { IMAGE_PROVIDERS, defaultImageStore, defaultStorage as imageStorage, loadImageQueue, loadImageSettings, loadImageSources, saveImageQueue, saveImageSettings, saveImageSources } from '../ai/image'
import type { ImageSettings, ImageSource, ImageJobView, ImageJob, ImagePrompts, ImagePreview, ImagePreviewSpec, ImageQueueSnapshot, ImageVersionMeta, ImageRequest, ImageRef, ImageTweak, ImageBlock, ImageUsage, ImageWriting, SaveImage } from '@engine/src'
import { parseImageKey, reportParagraphs, runOf, writingsOf } from '@engine/src'
import { restoreItemsOf, saveImagesOf } from '../lib/imageData'
import { sanitizeImageSources, sanitizeImagePrompts } from '@engine/src'

/**
 * 包住引擎的 store：呼叫引擎的動作、拿回報告、把狀態交給畫面。不寫規則。
 * 引擎的 state 是普通物件、會被整份換掉內容，所以每次變化後把一份複製放進 shallowRef。
 */
/** 這一局載哪個世界：只有正式基本世界（engine/packs/base/pack.json；0cy：示意世界已退役，舊存檔的 world 欄不是 formal 的拒絕載入，見 lib/engineSave） */
export type WorldKind = 'formal'
export interface ActOutcome {
  status: ActStatus | 'busy'
  reason?: string
  /** 提醒（玩家寫的寫法指令被截到 200 字、AI 關著指令用不到） */
  notices?: string[]
  /** 這一步提交的報告（沒有成立是空的）。要讀「剛做完那一份」用 ownReport，不要讀 state.reports 的最後一份：背景填字（text.fill）可能在 await 之前先提交了一份 */
  reports: Report[]
}
/** 剛做完那一步的報告：這一步提交的報告裡第一份不是背景填字（text.fill）的；引擎把行動本身放第一份，指南、城市大事、帳單、週結都接在後面（v0.1.8 G9 甲 5）。沒有就是 undefined */
export const ownReport = (r: Pick<ActOutcome, 'reports'>): Report | undefined => r.reports.find((x) => x.action !== 'text.fill')
/** 自己潛進去的一趟離開時的帳（見 store 的 lastEnd）：報告的句子、拿到的東西、迷宮館的結算 */
/** 直播進行中抄下來的一份（收播之後結算卡要用的字；數字不在這裡，數字是引擎記的那一筆） */
export interface LiveSessionMemo { id: string; mode: string; name: string; goals: Array<{ text: string; heat: number; tip: number; met: boolean }>; firstPerson: boolean; secret: boolean; hours: number | null }
/** 一張結算卡：引擎記的那一筆（熱度、達成幾條、訂閱、打賞、有沒有留下紀錄）加直播進行中抄下的目標字 */
/** 城市大事的一列（畫面用；world.cityEvents） */
export interface CityEventRow { id: string; name: string; text: string; phase: 'soon' | 'on'; daysLeft: number; leftText: string; districts: string[]; districtIds: string[]; stateIds: string[] }
export interface LiveSettleCard { seq: number; entry: liveFx.LiveSettled; memo: LiveSessionMemo }

/** 一場輿論戰結束時的結算卡（M5-ui-opinion）：引擎結束那一份報告的結果、句子與變更的每一行，加上結束前最後一眼的棋盤（分數、料、對手）；數字都是引擎的，不算 */
export interface OpinionEndCard {
  seq: number
  action: string
  /** 結果的四級（major、minor、draw、lost）或 captured（被帶走）、bribed 之類報告自己的 result */
  outcome: string
  summary: string
  /** 結束那一份報告的 id（戰役結束之後 opinion.log() 讀它的每一拍；FIX-scene-log） */
  report: string
  /** 這一步自己的拍子（收進來的整場經過不列；FIX-scene-log） */
  beats: string[]
  /** 報告變更的每一行（引擎的 k.changes.describe） */
  changes: string[]
  /** 結束前最後一次看到的戰役（戰役在同一份報告裡結束時，結果還沒寫進去：分數是那時的） */
  war: Extract<opinionFx.OpinionView, { active: true }> | null
  /** 報告帶出去的後續（被帶走：戰敗的入口） */
  launched: boolean
}

export interface EndRecord {
  seq: number
  action: string
  outcome: string
  summary: string
  lines: string[]
  loot: Array<{ name: string; qty: number }>
  region: string
  layers: number
  rounds: number
  dig: boolean
  maze: { summary: string; data: Record<string, unknown> } | null
  /** 簾後館的結算（curtain.result 的資料：獎金、打賞、票根、保證金；引擎算好的） */
  curtain: { summary: string; data: Record<string, unknown> } | null
}

/** 住處的抬頭（引擎的住處與押金、欠繳）：哪一間、週租、押金、欠了幾週、鎖了沒有 */
export interface HomeView { id: string; name: string; rent: number; level: Level; deposit: number; pool: 'cred' | 'cash'; arrears: number; locked: boolean; lockWeeks: number }
/** 內容裡的一處住處：押金照引擎的規則（週租 × 週數）；block_reason 是現在租不了的原因（引擎的 rentBlock），租得了是 null */
export interface ResidenceView { id: string; name: string; rent: number; level: Level; deposit: number; pools: Array<'cred' | 'cash'>; block: string | null; block_reason: string | null; /** 這一處就是現在的家（引擎 listings 的 current） */ current: boolean }

const EFFECT_PARAMS = paramIndex(PARAM_TABLE_LIST)
/** 預備時的委託選「下一件委託」：不指定（引擎的 prepNextJob 為真的才列得出來） */
export const NEXT_JOB = '*next'

export const useEngine = defineStore('engine', () => {
  // 正式世界不用介面接：建角提交時引擎的 home 照出身的 residence 換家、放人（M7-small-16）。
  // 成人場景的模式（設定 scene_mode，預設精簡；下一場生效）：每個新建的引擎都套上現在的設定
  let sceneModeNow: SceneMode = 'simple'
  // 完整保留最近幾則日誌（M7-log-ui-2；設定「顯示」頁）：玩家的設定、跟著這台機器；每個新建的引擎都再設一次（引擎夾在 50～5000）
  let logKeepNow: number = LOG_KEEP_DEFAULT
  // 模型來源（設定的「AI 來源」頁）：存在這台機器的 localStorage，金鑰不進存檔。每次建新的 Game 都帶著真的服務商與目前的來源（M7-ai-providers）
  const aiSources = ref<StoredSource[]>(loadSources())
  // 生圖來源與設定（設定的「生圖來源」頁；M7-image-providers）：同樣存在這台機器的 localStorage，金鑰不進存檔。圖放 IndexedDB，佇列快照放 localStorage。
  const imageSources = ref<ImageSource[]>(Object.values(loadImageSources()))
  const imageSettings = ref<ImageSettings>(loadImageSettings())
  /** 生圖佇列的列（引擎每次變動送一份；換了 Game 就換成新的那一份） */
  const imageJobs = shallowRef<ImageJobView[]>([])
  /** 最近一次還原佇列時，這一局沒做完而被暫停的張數（面板的「上次有 N 張沒畫完」；按了繼續或全部丟掉就清掉） */
  const imageRestored = ref(0)
  const imageSourceMap = (): Record<string, ImageSource> => sanitizeImageSources(imageSources.value)
  // ---- 圖的快取（M7-ui-image-b）：元件同步讀；每一版的 meta、圖的網址、立繪的 stale 都是引擎與存放給的，這裡只存結果 ----
  interface ImageEntry { versions: ImageVersionMeta[]; stale: boolean; urls: Record<string, string | null> }
  const imageCache = shallowRef<Record<string, ImageEntry>>({})
  /** 一則紀錄現在有圖的鍵、插在第幾段之後、是不是舊的（正文重寫之後對不上，H2）（引擎的 scenesOf 排好的：照位置，舊的在最後） */
  interface SceneRef { key: string; after: number; stale: boolean }
  const imageScenes = shallowRef<Record<string, SceneRef[]>>({})
  /**
   * 回退、讀檔之後同一個 id 的紀錄可能是另一件事（S5a-19）。引擎的插圖鍵帶著那一則的指紋（時間、action、玩家的那一句、任務鏈），
   * 這幾樣碰巧都一樣時分不出來，所以這裡再看地點與結果（簡述在裡面）：一版插圖算在第一次看到它時的那一件事上（圖本身不刪，讀回原本那一份存檔照樣看得到）。
   */
  const imageOwner = new Map<string, string>()
  /** 插圖清單是照那一則什麼樣子讀的 */
  const sceneSeen = new Map<string, string>()
  /** 紀錄現在是哪一件事；查不到（沒有了、封存了）是 undefined */
  const reportSig = (id: string): string | undefined => {
    const r = game.state.reports.find((x) => x.id === id)
    return r ? JSON.stringify([game.images.sceneKey(id, 0), r.location, r.outcome]) : undefined
  }
  /** 這張圖有沒有一版是替現在這一件事畫的；紀錄查不到就不擋 */
  function imageBelongs(key: string, sig: string | undefined): boolean {
    if (sig === undefined) return true
    const versions = imageCache.value[key]?.versions ?? []
    for (const m of versions) if (!imageOwner.has(m.version)) imageOwner.set(m.version, sig)
    return versions.length === 0 || versions.some((m) => imageOwner.get(m.version) === sig)
  }
  /** 紀錄換了（回退、重試、讀檔之後同一個 id 是另一件事，或沒有了）：那一則的插圖清單丟掉，還在的重讀 */
  function pruneScenes(): void {
    const stale = Object.keys(imageScenes.value).filter((id) => sceneSeen.get(id) !== reportSig(id))
    if (stale.length === 0) return
    const rest = { ...imageScenes.value }
    for (const id of stale) { delete rest[id]; sceneSeen.delete(id) }
    imageScenes.value = rest
    const again = stale.filter((id) => game.images.sceneKey(id, 0) !== null)
    if (again.length > 0) void loadImageScenesFor(again)
  }
  /** 立繪的預處理用掉的 token（沒有紀錄可記，照 ElondiaRPG 記到「其他」；這一次開啟之後的合計，不進存檔） */
  /** 預處理、分鏡每跑一次任務就叫一次（AI 工坊的用量帳聽這個） */
  const imageUsageFns = new Set<(u: ImageUsage) => void>()
  /** 聽「不寫在任務鏈上的請求」的人（工坊的用量帳）；重建 Game 之後照樣接著聽 */
  const askedFns = new Set<(u: AskedTask) => void>()
  const imageOther = ref({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, count: 0 })
  const imageTick = ref(0)
  const imageUrlMap = new Map<string, string>()
  const imageDoneSeen = new Set<string>()
  /** 圖的位元組換成網址：Blob 和位元組都行，別的（假服務的物件）沒有網址 */
  function blobUrl(data: unknown, mime: string | undefined): string | null {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null
    try {
      if (typeof Blob !== 'undefined' && data instanceof Blob) return URL.createObjectURL(data)
      if (data instanceof Uint8Array || data instanceof ArrayBuffer) return URL.createObjectURL(new Blob([data as BlobPart], { type: mime ?? 'image/png' }))
    } catch { /* 做不出網址就畫「無法預覽」 */ }
    return null
  }
  /** 讀這張圖的版本與 stale（圖的位元組要顯示時才讀：ensureImageUrl） */
  async function loadImageKey(key: string): Promise<void> {
    const g = game
    const versions = await g.images.versions(key)
    const stale = await g.images.stale(key)
    if (g !== game) return
    const old = imageCache.value[key]
    const urls: Record<string, string | null> = {}
    for (const m of versions) urls[m.version] = old?.urls[m.version] ?? null
    if (old) for (const m of old.versions) if (!(m.version in urls)) { const u = imageUrlMap.get(m.version); if (u) { try { URL.revokeObjectURL(u) } catch { /* 沒有網址的環境 */ } imageUrlMap.delete(m.version) } }
    imageCache.value = { ...imageCache.value, [key]: { versions, stale, urls } }
  }
  /** 要顯示的那一版：把圖讀出來換成網址（只讀這一版） */
  async function ensureImageUrl(key: string, version: string): Promise<void> {
    const g = game
    const e = imageCache.value[key]
    if (!e || !(version in e.urls) || e.urls[version]) return
    const got = await g.images.image(version)
    if (g !== game) return
    const u = got ? blobUrl(got.data, got.meta.mime) : null
    if (!u) return
    imageUrlMap.set(version, u)
    const cur = imageCache.value[key]
    if (cur && version in cur.urls) imageCache.value = { ...imageCache.value, [key]: { ...cur, urls: { ...cur.urls, [version]: u } } }
  }
  /**
   * 把要顯示的幾則紀錄的插圖鍵列出來：逐則問引擎的 scenesOf（照插在第幾段之後排好的），不掃整個圖庫、也不自己切鍵的前綴；每張圖的版本也進快取。
   * 已經問過的（imageScenes 裡有）略過，除非 force（工作做完、換局時用）。沒給 ids 就是這一局所有紀錄。
   */
  async function loadImageScenesFor(ids?: readonly string[], force = false): Promise<void> {
    const g = game
    const want = (ids ?? state.value.reports.map((r) => r.id)).filter((id) => force || !(id in imageScenes.value))
    if (want.length === 0) return
    const asked = new Map(want.map((id) => [id, reportSig(id)]))
    const found = await Promise.all(want.map(async (id) => [id, await g.images.scenesOf(id)] as const))
    if (g !== game) return
    for (const [, list] of found) for (const sc of list) await loadImageKey(sc.key)
    if (g !== game) return
    // 讀的這段時間紀錄換掉的那幾則不收（pruneScenes 會重讀）
    const fresh = found.filter(([id]) => asked.get(id) === reportSig(id))
    for (const [id] of fresh) { const sig = asked.get(id); if (sig === undefined) sceneSeen.delete(id); else sceneSeen.set(id, sig) }
    imageScenes.value = { ...imageScenes.value, ...Object.fromEntries(fresh.map(([id, list]) => [id, list.filter((sc) => imageBelongs(sc.key, asked.get(id))).map((sc): SceneRef => ({ key: sc.key, after: sc.after, stale: sc.stale }))])) }
  }
  const loadImageScenes = (reportId: string): Promise<void> => loadImageScenesFor([reportId], true)
  /** 工作做完了：重讀那張圖與那則紀錄的插圖清單（每一件只讀一次） */
  function imageDone(jobs: ImageJobView[]): void {
    imageTick.value++
    for (const j of jobs) {
      // 一則紀錄的分鏡出來、展開成幾張的那一刻：舊的圖（自動分段換掉整則）可能已經刪了，清單先重讀一次
      if (j.kind === 'scenes' && j.report && (j.batch || j.status === 'failed' || j.status === 'canceled')) {
        const mark = `scenes:${j.id}:${j.batch ? 'x' : j.status}`
        if (!imageDoneSeen.has(mark)) { imageDoneSeen.add(mark); const r = j.report; void loadImageScenes(r).then(() => { imageTick.value++ }) }
      }
      if (j.status !== 'done' || !j.key) continue
      const mark = `${j.id}:${j.version ?? ''}`
      if (imageDoneSeen.has(mark)) continue
      imageDoneSeen.add(mark)
      const k = j.key
      void loadImageKey(k).then(() => (j.report ? loadImageScenes(j.report) : undefined)).then(() => { imageTick.value++ })
    }
  }
  /** 每次提交之後：已載入的立繪重查 stale（身體變了就提醒；不自動重畫） */
  function restaleImages(): void {
    const g = game
    for (const key of Object.keys(imageCache.value)) {
      if (parseImageKey(key)?.type !== 'p') continue
      void g.images.stale(key).then((s) => {
        const e = imageCache.value[key]
        if (g === game && e && e.stale !== s) imageCache.value = { ...imageCache.value, [key]: { ...e, stale: s } }
      })
    }
  }
  function resetImageCache(): void {
    for (const u of imageUrlMap.values()) { try { URL.revokeObjectURL(u) } catch { /* 沒有網址的環境 */ } }
    imageUrlMap.clear()
    imageDoneSeen.clear()
    imageCache.value = {}
    imageScenes.value = {}
    sceneSeen.clear()
    imageOther.value = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, count: 0 }
  }
  /** 佇列每次變動就存快照（有過工作之後才存，免得新開的局把上一局沒畫完的快照蓋成空的） */
  const watchImageQueue = (g: Game): Game => {
    let had = false
    g.images.on((jobs) => {
      if (g === game) { imageJobs.value = jobs; imageDone(jobs) }
      if (jobs.length > 0 || had) { had = true; saveImageQueue(imageStorage(), g.images.snapshot()) }
    })
    // 預處理、分鏡用掉的 token：有紀錄的引擎已經記進那一則（narration.usage）；立繪的預處理沒有紀錄，記到「其他」
    // 重寫、續寫正文、文字槽、判讀、填表這些不寫在任務鏈上的請求：換過局的也記（它送出去過，u.run 是送出時的那一局）
    g.onAsked((u) => { for (const fn of [...askedFns]) fn(u) })
    g.images.onUsage((u: ImageUsage) => {
      if (g !== game) return
      for (const fn of [...imageUsageFns]) { try { fn(u) } catch { /* 聽的人出錯不影響生圖 */ } }
      if (u.report !== undefined) return
      const o = imageOther.value
      imageOther.value = { input: o.input + (u.usage.input ?? 0), output: o.output + (u.usage.output ?? 0), cacheRead: o.cacheRead + (u.usage.cacheRead ?? 0), cacheWrite: o.cacheWrite + (u.usage.cacheWrite ?? 0), count: o.count + 1 }
    })
    return g
  }
  /** 玩家現在用的提示詞組（AI 工坊切換時記下來；重建 Game 時帶進去，不然開新局就掉回全部照預設） */
  let promptsetNow: unknown
  // textFold：繁簡不分的比對鍵（0ks-engine；dev/adr/0129）：AI 回傳的名字、照抄的一段字對資料時用，不分 AI 的輸出語言一律給
  const build = (extra: ContentPack[] = [], features: Feature[] = [], provider?: FakeProvider, packs: readonly unknown[] = [], formal = true): Game => withSceneMode(watchImageQueue(new Game({ packs, promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY, ...(promptsetNow !== undefined && promptsetNow !== null ? { promptset: promptsetNow } : {}), imageDefaults: IMAGE_DEFAULTS, imageProviders: IMAGE_PROVIDERS, imageStore: defaultImageStore(), imageSources: imageSourceMap(), imageSettings: imageSettings.value, features: [...allFeatures(), ...features], content: [...(formal ? FORMAL_CONTENT : [CORE_PACK]), ...extra], fakeProvider: provider ?? (formal ? null : new FakeProvider()), providers: PROVIDERS, sources: toEngineSources(aiSources.value), textFold: textKey })))
  // 最後一次交給引擎的 AI 設定（引擎的形狀；setAi 時存）：換世界、開新局重建 Game 時一併補上，任務指到哪個來源、AI 總開關才不會退回預設（待修清單 0a）
  let aiNow: Record<string, unknown> | null = null
  const withSceneMode = (g: Game): Game => { setSceneMode(g.k, sceneModeNow); g.setLogKeep(logKeepNow); if (aiNow !== null) g.setAiSettings(JSON.parse(JSON.stringify(aiNow))); return g }
  /** 現在這個引擎載的世界（只有正式基本世界；讀檔不是正式世界的存檔拒絕載入，見 saves.loadRaw） */
  const worldKind = ref<WorldKind>('formal')
  /** 現在的引擎是測試自帶內容的（核心包加 testContent，不是正式世界）：開新局、讀檔要換成正式世界時照舊換（只給測試用，畫面與正式流程不會是 true） */
  let testWorld = false
  let game = build()
  // ---- 世界包（M7-ui-editor-io；UI 15.3）：疊哪些包、載入報告都是引擎的（Game.setPacks、loadReport）；這裡只轉接與記「現在疊的是哪一組」 ----
  /** 載入報告（開新局、換包、讀檔之後換成引擎現在的那一份；元件讀這個，不直接拿 game） */
  const report = shallowRef<LoadReport>(game.loadReport)
  /** 現在這個引擎疊的玩家的包（原樣的 JSON，比對用；沒有玩家的包是 '[]'） */
  let packsKey = '[]'
  /**
   * 用這一組玩家的包（照順序）重建世界：同一份狀態、照讀檔的流程。和現在疊的一樣就什麼都不做。回傳失敗的原因（null 是成功）。
   * 內建的包出錯整批擋下時引擎會丟錯，這裡也轉成原因。
   */
  function usePacks(list: readonly unknown[]): string | null {
    const key = JSON.stringify(list)
    if (key === packsKey) return null
    try {
      const err = game.setPacks(list)
      if (err !== null) return err
    } catch (e) { return (e as Error).message }
    packsKey = key
    clearQueued()
    report.value = { ...game.loadReport }
    refresh()
    return null
  }
  /**
   * 不動現在的這一局、不建 Game，照這一組包試載入，回傳載入報告（開新局的「世界」頁在選包時用；引擎的 previewWorld）。
   * 內建的包出錯會丟錯：回傳 error。
   */
  function previewPacks(list: readonly unknown[]): { report: LoadReport; error?: undefined } | { report?: undefined; error: string } {
    try { return { report: previewWorld(list, { features: allFeatures(), content: FORMAL_CONTENT }).report } } catch (e) { return { error: (e as Error).message } }
  }
  /** 開過幾次新局（開新局時加一；讀檔不加）：畫面的 store 看它在新局重設只屬於上一局的東西（例：被打爛的街車，M6-fix-ui 己 4） */
  const newGameSeq = ref(0)
  /** 讀檔成功的次數（0kd：指南的「開局就有的紅點不跳」要在開新局與讀檔時各做一次） */
  const loadSeq = ref(0)
  /** 回退過幾次：紀錄上展開的小選單看它收起來 */
  const undoSeq = ref(0)
  /** 指路的目的地（玩家回饋③）：只是畫面記著的，不進存檔；開新局、讀檔時清掉 */
  const destination = shallowRef<Destination | null>(null)
  /** 任務線：最近一次結算與擲骰的字（任務視窗顯示）；日誌的「看過」是引擎的（quest.seen，存進存檔） */
  const questResult = shallowRef<{ seq: number; quest: string; node: string | null; texts: string[]; ended: boolean; /** 結算那一份報告的 id（結果卡串流顯示它的正文；M7-live-text-ui-2） */ report: string } | null>(null)
  const questRoll = shallowRef<{ quest: string; node: string; text: string } | null>(null)
  let questSeq = 0
  /** 每次提交之後看有沒有任務點結算、擲骰：記下它們的字（引擎的報告 tag quest.node、quest.end、quest.roll） */
  function recordQuest(reports: Report[]): void {
    for (const r of reports) {
      const texts: string[] = []
      let node: { quest: string; node: string } | null = null
      let ended = false
      for (const b of r.timeline) {
        const d = (b.data ?? {}) as Record<string, unknown>
        if (b.tag === questFx.NODE_TAG) { node = { quest: String(d.quest), node: String(d.node) }; if (b.text) texts.push(b.text) }
        else if (b.tag === questFx.END_TAG) { ended = true; if (b.text) texts.push(b.text); node = node ?? { quest: String(d.quest), node: '' } }
        else if (b.tag === 'quest.roll') questRoll.value = { quest: String(d.quest), node: String(d.node), text: b.text }
      }
      if (node) { questRoll.value = null; questResult.value = { seq: ++questSeq, quest: node.quest, node: node.node || null, texts, ended, report: r.id } }
    }
  }

  /** 畫面拿的狀態快照：和 structuredClone 語意相同、便宜的複製（核心的 structuredCopy；0cc） */
  const snapshot = (): GameState => structuredCopy(game.state)
  const state = shallowRef<GameState>(snapshot())
  /**
   * 走路以外最後一次的快照（v0.1.8 P2）：只走了路的一步（walkOnly）不會改日誌上的字、正文的狀態、錄影對到哪一則，這幾樣只看這一份，走路時不重算、日誌不重畫。
   * 說不準的（正文寫回去、讀檔、回退、換包……）都算走路以外，馬上換。
   */
  const settled = shallowRef<GameState>(state.value)
  /**
   * 依狀態複本快取一個查詢（0bh）：同一份 state.value 之內不管被問幾次只算一次，狀態一換（refresh）下一次問才重算。
   * 畫面上好幾個地方各自問同一件事（主畫面與附近的人的名單、格子圖、素材視圖……）以前每問一次就把引擎算一遍，一步之後要算好幾遍。
   * 只給「不收參數、結果只看引擎的狀態」的查詢用；回傳的物件是共用的，呼叫的人不要改它。
   */
  function byState<T>(f: () => T, from = state): () => T {
    let at: GameState | null = null
    let value!: T
    return () => {
      const s = from.value
      if (s !== at) { value = f(); at = s }
      return value
    }
  }
  /** 和 byState 一樣，但問的時候帶一個可選的 id（住處、店面）：同一份狀態、同一個 id 只算一次（換狀態就全部重算；丟錯不留） */
  function byStateArg<T>(f: (id?: string) => T): (id?: string) => T {
    let at: GameState | null = null
    const seen = new Map<string, T>()
    return (id) => {
      const s = state.value
      if (s !== at) { seen.clear(); at = s }
      const k = id ?? '\0'
      if (seen.has(k)) return seen.get(k) as T
      const v = f(id)
      seen.set(k, v)
      return v
    }
  }
  /**
   * 這一刻站在主角這一張圖上的人（引擎的 gridPeople；0cc）：同一份狀態只排一次全城的人，格子圖、附近的人、店裡誰在顧都用這一份（引擎的 PeopleOpt）。
   * 失效條件和其他 byState 一樣：狀態一換（refresh）下一次問才重算。
   */
  const peopleNow = byState((): ReturnType<typeof gridPeople> => gridPeople(game.k, game.state))
  /** 這一刻隊上每個人的被動效果（引擎的 keepAll；v0.1.8 P2）：小隊、素材、潛入的視圖都要從頭算它，各自要畫時才問，問的時候共用同一份 */
  const passivesNow = byState(() => game.k.passives.keepAll(game.state))
  /** 現在這一張格子圖（引擎的 gridView）：街區、內海、據點、車上各畫面共用同一份（byState） */
  const gridNow = byState((): GridView | null => game.gridView({ people: peopleNow() }))
  const steps = shallowRef<StepRecord[]>([])
  const undoSize = ref(0)
  const busy = ref(false)
  /**
   * 判定卡與日誌的即時正文（M7-live-text；AI_TASKS 2.9 節）：引擎的 Game.judging、Game.liveTexts 的複本。
   * 引擎每一段串流都通知（onLive），這裡最多每 LIVE_MS 毫秒抄一次；畫面照抄來的顯示，不自己判斷。
   */
  const judging = shallowRef<JudgingView | null>(null)
  const liveTexts = shallowRef<LiveText[]>([])
  /** 正在等的那一步的行動名（0bk；DialogHost 照 closeOnLog 的 { keep } 規則決定視窗關不關）：隨判定卡更新，讀不到是 null */
  const waitingAction = computed<string | null>(() => { void judging.value; return game.waitingAction() })
  const LIVE_MS = 60
  let liveTimer: ReturnType<typeof setTimeout> | null = null
  /** still：只走了路。沒有在寫的正文、引擎也沒有等著抄的通知，就留著原本那一份（日誌靠它知道正文的狀態變了；v0.1.8 P2） */
  function refreshLive(still = false): void {
    const told = liveTimer !== null
    if (liveTimer !== null) { clearTimeout(liveTimer); liveTimer = null }
    judging.value = game.judging()
    const texts = game.liveTexts()
    if (!still || told || texts.length > 0 || liveTexts.value.length > 0) liveTexts.value = texts
  }
  const onLive = (): void => {
    if (liveTimer !== null) return
    liveTimer = setTimeout(() => { liveTimer = null; refreshLive() }, LIVE_MS)
  }
  /** 每一步之後看有沒有可以交的未登錄零件：有就排一次交貨（微任務；不在同一次提交裡再提交） */
  function scheduleDeliver(): void {
    if (unregFx.readyParts(game.k, game.state).some((p) => !game.unregPaused().includes(p.id))) queueMicrotask(() => { void deliverReady() })
  }

  function refreshSteps(): void {
    steps.value = structuredClone(game.lastRun?.steps ?? [])
    judging.value = game.judging()
  }
  /** refresh 跑過幾次（走路用它看引擎的提交通知已經替它刷新過了沒有） */
  let refreshed = 0
  /** 走路以外的變動有幾次（v0.1.5 Q6）：存檔靠它分「只走了路」和別的變動。說不準的（沒有報告的通知、別處直接刷新）都算走路以外 */
  const beyondWalk = ref(0)
  function refresh(walked = false): void {
    refreshed++
    if (!walked) beyondWalk.value++
    state.value = snapshot()
    if (!walked) { settled.value = state.value; pruneScenes() }
    undoSize.value = game.undo.size
    refreshSteps()
    refreshLive(walked)
    rememberLive()
    rememberWar()
  }
  /**
   * 這一步提交新產生的報告（引擎每次提交通知的那一份）：App 靠它開帳單、顯示通知。
   * 報告的 id 每一局都從 r1 起算，所以不能用「上次看到的 id」往回找；這裡每次提交換一份、seq 加一。
   * 讀檔、開新局不算新報告（讀進來的舊紀錄不會再觸發一次）。
   */
  const feed = shallowRef<{ seq: number; reports: Report[] }>({ seq: 0, reports: [] })
  /** AI 設定改過就加一（畫面問「這個判讀、這一槽現在開不開」時靠它重算） */
  const aiTick = ref(0)
  /** 背景填字（text.fill）的系統報告：紀錄列略過、不算「新發生的事」 */
  const TEXT_FILL = 'text.fill'
  /**
   * 委託的內海階段離開時的那份帳（M3-ui-commission-net）：引擎把這一趟拿到的東西放在 activity.end 的結果裡，不留在副本的狀態上，
   * 畫面在這一段還開著的時候每次提交都抄一份引擎的 netrunView（loot、controls、層數），這一段結束後副本頁拿它寫「拿到的東西」。不算任何東西。
   */
  const netStageMemo = shallowRef<{ run: string; commission: string; stage: number; loot: Array<{ name: string; qty: number }>; controls: number; layers: number; rounds: number } | null>(null)
  function rememberNetStage(): void {
    const nv = netrunView(game.k, game.state)
    const cv = commissionView(game.k, game.state)
    if (!cv) { netStageMemo.value = null; return }
    if (!nv || nv.kind !== 'face.net') return
    netStageMemo.value = { run: nv.id, commission: cv.id, stage: cv.stage, loot: nv.loot.map((l) => ({ name: l.name, qty: l.qty })), controls: nv.controls.length, layers: nv.layer.total, rounds: nv.round }
  }
  /**
   * 自己潛進去的那一趟（netrun）離開時的帳（M3-ui-dive）：拿到的東西只在 activity.end 的 result 裡，所以畫面開著的時候每次提交都抄一份引擎的 netrunView（loot、設施、層數），
   * 離開那一份報告（netrun.logout／end／located）進來時，連同報告的句子（敵對值、後門、丟掉的東西是引擎寫的）與迷宮館的結算（maze.result 的資料）收成一份給畫面。不算任何東西。
   */
  const runMemo = shallowRef<{ id: string; kind: string; region: string; loot: Array<{ name: string; qty: number }>; layers: number; rounds: number; site: string | null } | null>(null)
  const lastEnd = shallowRef<EndRecord | null>(null)
  function rememberRun(): void {
    const nv = netrunView(game.k, game.state)
    if (nv && nv.kind === 'netrun' && runMemo.value?.id !== nv.id) lastEnd.value = null
    // 行程沒了又沒有結束報告收走（接受戰敗、回退……）：舊的帳不留
    if (!nv && runMemo.value) runMemo.value = null
    if (nv && nv.kind === 'netrun') runMemo.value = { id: nv.id, kind: nv.kind, region: nv.region.name, loot: nv.loot.map((l) => ({ name: l.name, qty: l.qty })), layers: nv.layer.total, rounds: nv.round, site: nv.dig?.site ?? null }
  }
  /** 永晝園散場結算頁（evergleam.end／evergleam.close 的報告；按「好」關掉；讀檔、回退、開新局清掉，所以讀檔回到那份報告不會重開） */
  const evSettled = shallowRef<EvergleamSettleData | null>(null)
  /** 讀檔、回退、開新局、重來：這一趟的帳都不算數了，清掉（之後只認引擎現在的行程） */
  function clearMemos(): void { runMemo.value = null; lastEnd.value = null; netStageMemo.value = null; liveMemo.value = null; liveSettled.value = null; evSettled.value = null; warMemo.value = null; opinionEnd.value = null; rememberRun(); rememberNetStage() }
  function recordEnd(reports: Report[]): void {
    const end = reports.find((r) => r.action === 'netrun.logout' || r.action === 'netrun.end' || r.action === 'netrun.located')
    const memo = runMemo.value
    if (!end || !memo) return
    const maze = reports.find((r) => r.action === 'maze.result')
    const curtainResult = reports.find((r) => r.action === 'curtain.result')
    lastEnd.value = {
      seq: feed.value.seq, action: end.action ?? '', outcome: end.outcome.result, summary: end.outcome.summary, lines: [...(end.narration?.results ?? [])],
      loot: memo.loot, region: memo.region, layers: memo.layers, rounds: memo.rounds, dig: memo.site !== null,
      maze: maze ? { summary: maze.outcome.summary, data: (maze.timeline[0]?.data ?? {}) as Record<string, unknown> } : null,
      curtain: curtainResult ? { summary: curtainResult.outcome.summary, data: (curtainResult.timeline[0]?.data ?? {}) as Record<string, unknown> } : null,
    }
    runMemo.value = null
  }
  /**
   * 一場直播收播的結算（M5-ui-live）：引擎收播時把結果記進 liveView().log 的最後一筆；目標的字與有沒有第一人稱這些只在直播進行中看得到，
   * 所以直播開著的時候每次提交都抄一份，收掉之後和引擎記的那一筆配成一張結算卡。不算任何東西：數字都是引擎記的那一筆。
   */
  const liveMemo = shallowRef<LiveSessionMemo | null>(null)
  const liveSettled = shallowRef<LiveSettleCard | null>(null)
  let settleSeq = 0
  /**
   * 輿論戰（M5-ui-opinion）：進行中每次提交抄一份引擎的 opinionView；戰役在同一份報告裡結束（認輸、收買、被帶走）時，結果卡用結束前最後一眼的棋盤。
   * 結束那一份報告進來時（opinion.end、concede、bribe、visit、accept、outsource）收成一張結算卡給畫面。不算任何東西：數字與句子都是引擎的報告。
   */
  const warMemo = shallowRef<Extract<opinionFx.OpinionView, { active: true }> | null>(null)
  const opinionEnd = shallowRef<OpinionEndCard | null>(null)
  let endSeq = 0
  const OPINION_ENDERS = new Set(['opinion.end', 'opinion.concede', 'opinion.bribe', 'opinion.visit', 'opinion.accept', 'opinion.outsource'])
  function rememberWar(): void {
    if (!opinionFx.readWar(game.state)) return
    const v = opinionFx.opinionView(game.k, game.state)
    if (v.active) warMemo.value = v
  }
  function recordOpinionEnd(reports: Report[]): void {
    if (opinionFx.readWar(game.state)) return
    const r = reports.find((x) => x.action !== undefined && OPINION_ENDERS.has(x.action))
    if (!r) return
    opinionEnd.value = {
      seq: ++endSeq, action: r.action ?? '', outcome: r.outcome.result, summary: r.outcome.summary, report: r.id, beats: r.timeline.filter((b) => b.tag !== FOLD_TAG).map((b) => b.text),
      changes: describeChanges(game.state, r.changes).filter((l) => l.trim() !== ''), war: warMemo.value ? structuredClone(warMemo.value) : null, launched: (r.launch?.length ?? 0) > 0,
    }
  }
  function rememberLive(): void {
    const v = liveFx.liveView(game.k, game.state)
    const s = v.session
    if (s) {
      liveMemo.value = {
        id: s.id, mode: s.mode, name: s.template.name, goals: s.goals.map((g) => ({ text: g.text, heat: g.heat, tip: g.tip, met: g.met })),
        firstPerson: s.first_person, secret: s.secret, hours: s.slot?.hours ?? null,
      }
      return
    }
    const memo = liveMemo.value
    liveMemo.value = null
    const last = v.log.at(-1)
    if (memo && last && last.id === memo.id) liveSettled.value = { seq: ++settleSeq, entry: structuredClone(last), memo }
  }
  /** 這一步提交的報告裡有永晝園的收尾（evergleam.end 通關、evergleam.close 其餘）：記下來，畫面開結算頁 */
  function recordEvergleamEnd(reports: Report[]): void {
    for (const r of reports) {
      const d = settleOf(r)
      if (d) evSettled.value = d
    }
  }
  const onCommit = (_state: GameState, reports: Report[]): void => {
    if (reports.length > 0) feed.value = { seq: feed.value.seq + 1, reports: structuredClone(reports) }
    refresh(walkOnly(reports))
    rememberNetStage()
    recordEnd(reports)
    recordEvergleamEnd(reports)
    recordOpinionEnd(reports)
    recordQuest(reports)
    rememberRun()
    scheduleDeliver()
    restaleImages()
  }
  /** 引擎說背景的事沒照期望做（潤色沒成功、保留潤色前的正文）：跳一則提示 */
  const onNotice = (text: string): void => { useUi().toast(text, 'warn') }
  game.subscribe(onCommit)
  game.onLive(onLive)
  game.onNotice(onNotice)

  /** 一份報告轉成日誌的一筆卡（變動標籤用名稱）：事件視窗的結果卡用 */
  const logEntry = (r: Report): EngineLogEntry => logEntryOf(r, (c: Change[]) => describeChanges(game.state, c), placeName)
  const hasCharacter = computed(() => state.value.pc !== null)
  const pc = computed<Actor | null>(() => (state.value.pc === null ? null : state.value.actors[state.value.pc] ?? null))
  const money = computed(() => ({ cred: state.value.money.cred, cash: state.value.money.cash }))
  const timeLabel = computed(() => `${String(state.value.time.hour).padStart(2, '0')}:${String(state.value.time.minute).padStart(2, '0')}`)
  /** 日誌顯示到第幾層（0ld；設定 logTier 與兩個影響分層的設定）：設定 store 改了就推進來 */
  const logTierCfg = ref<LogTierCfg>({ ...LOG_TIER_CFG_DEFAULT })
  const setLogTier = (c: LogTierCfg): void => { logTierCfg.value = { ...c } }
  const log = computed<EngineLogEntry[]>(() => {
    const describe = (c: Change[]): string[] => describeChanges(settled.value, c)
    // 走路（grid.move）每一步都是一份報告，不放進紀錄（位置與時間在狀態列；到了哪、碰到什麼事各有自己的報告）
    // 日誌分層（0ld）：最低層是 1（預設）時和以前一模一樣（只問 logHidden）；調高時才一份一份問引擎的正文狀態
    const cfg = logTierCfg.value
    const need = cfg.min > 1
    if (need) void liveTexts.value
    return settled.value.reports.filter((r) => (need ? logShown(r, game.textInfo(r.id), cfg) : !logHidden(r))).map((r) => logEntryOf(r, describe, placeName)).reverse()
  })
  /**
   * 封存的紀錄（M7-log-ui-2；引擎的 logArchive，舊到新）：存檔時比「完整保留最近幾則」更舊的紀錄整理成只有文字的精簡紀錄。
   * 只讀引擎給的；讀檔、回到快照之後才會有（遊玩中的狀態不動）。
   */
  const archiveNow = computed(() => state.value.logArchive)
  const kernelNow = computed(() => { void state.value; return game.k })
  const afterArchive = computed(() => state.value.reports[0]?.location)
  const archived = computed<LogArchiveEntry[]>(() => { void archiveNow.value; return game.logArchive().entries })
  /** 封存的紀錄畫成的列（新的在前；過濾與 log 一樣）。封存、下一則的地點、內容包（地名）、分層設定都沒變就不重畫（v0.1.7 F8：以前每走一格整份重算） */
  const archivedRows = computed<ArchiveRow[]>(() => { void kernelNow.value; return archiveRows(archived.value, placeName, afterArchive.value, (e) => archiveShown(e, logTierCfg.value)) })
  /** 存檔裡記得到的用量（引擎的 logUsage：完整的報告、封存的、合計；失敗的請求不在裡面，完整的帳在 AI 工坊的用量） */
  const usage = computed<LogUsage>(() => { void state.value; return game.logUsage() })
  /** 現在的「完整保留最近幾則日誌」（引擎夾過的值） */
  const logKeepNow_ = (): number => game.logKeep
  /** 改「完整保留最近幾則日誌」：馬上設進引擎（引擎夾在 50～5000），之後每個新建的引擎都再設一次；回傳夾過的值 */
  function setLogKeep(n: unknown): number {
    logKeepNow = game.setLogKeep(n)
    return logKeepNow
  }
  /** 做之前最新一則報告的 id（沒有報告是 null）；做完用 reportsAfter 取這一步新增的報告（位置會因封存改變，id 不會） */
  const latestReportId = (): string | null => game.state.reports.at(-1)?.id ?? null
  /** 報告上的地點（區、街區、設施的 id）換成名字；查不到的照原樣。報告帶 label（牆外、委託副本裡的地名；引擎的 report.where，0im ②）就只寫它 */
  const placeName = (loc: { district?: string; block?: string; facility?: string; label?: string[] }): string => {
    if (loc.label?.length) return loc.label.join(' · ')
    const d = loc.district ? game.k.content.get<ContentEntry & { name?: string }>('district', loc.district)?.name ?? loc.district : ''
    const b = loc.block ? game.k.content.get<ContentEntry & { name?: string; facilities?: Record<string, { name?: string }> }>('block', loc.block) : undefined
    const f = loc.facility ? b?.facilities?.[loc.facility]?.name ?? loc.facility : ''
    return [d, loc.block ? b?.name ?? loc.block : '', f].filter(Boolean).join(' · ')
  }
  /**
   * 戰鬥結算與戰敗頁寫的地點（0i7；0go-8）：在委託的現實副本裡，主角的 state.location 還停在進副本前的店（例：阿蓮雜貨），
   * 要寫副本那一頁的圖名（引擎 features/commission/place.ts 的 runPlaceOf、battlePlaceOf（剛打贏的那一段已經結算掉時退回那一段的圖名，0ik⑩））；不在副本裡就是所在地的名字。
   */
  const battlePlace = (): string => {
    void state.value
    const run = ask(() => battlePlaceOf(game.k, game.state), undefined)
    if (run?.place) return run.place
    // 網內戰鬥等：所在地的標籤是掛點 report.where 的答案（0kx-C：以前只看 state.location，網內戰敗事件寫成潛入前的地點）
    const label = ask(() => reportLabelOf(game.k, game.state), null)
    return label?.length ? label.join(' · ') : placeName(game.state.location)
  }
  const STEP_GONE = '這一步已經不在這條任務鏈上。'
  const chainSteps = computed(() => steps.value)
  const canUndo = computed(() => undoSize.value > 0)
  /**
   * 回退按鈕不能按的原因（null 是可以按）：沒有可以回退的步驟，或進行中的活動擋住（直播中：引擎的 Game.undoBlock）。
   * 按鈕是 canUndo 而且 undoBlock() 是 null；被擋時說明用引擎的句子。
   */
  const undoWhy = computed<string | null>(() => {
    void state.value
    // 判定中不能回退（引擎的 undoBlock 也這樣說；busy 讓它跟著重算）
    if (busy.value) return JUDGING_BLOCK
    if (undoSize.value <= 0) return '沒有可以回退的步驟。'
    return game.undoBlock()
  })
  /**
   * 判定中（M7-live-text）：主要的按鈕灰掉時顯示的原因（引擎的 JUDGING_BLOCK）；不在判定是 null。
   * 寫正文在背景時不算：玩家可以接著做下一件事。
   */
  const judgeWhy = computed<string | null>(() => (busy.value ? JUDGING_BLOCK : null))

  /** 建角被擋下：newGame 的 setup 丟它，讓引擎把原本那一局原樣留著 */
  class CreationBlocked extends Error {}
  /** 建角畫面還沒開始時預覽用的規則（難度、特質點）：有設定時，建角的檢查拿一份只有這些規則的空狀態去問引擎，不動現在這一局。 */
  const previewRules = shallowRef<object | null>(null)
  const cstate = (): GameState => {
    if (!previewRules.value) return game.state
    const s = blankState(0)
    s.rules = sanitizeRules(previewRules.value)
    return s
  }

  /**
   * 換成正式世界的引擎（開新局與讀檔用；現在的引擎是測試自帶內容的時候才會真的換）：回傳「換回去」的函式。新的引擎沒有局、沒有玩家的包（packsKey '[]'）；
   * 出身的白給與建議組合是正式 origin 自己的 kit_free、suggested。
   */
  function swapWorld(kind: WorldKind): () => void {
    const prev = { game, packsKey, testWorld, kind: worldKind.value }
    clearQueued()
    game = build()
    worldKind.value = kind
    packsKey = '[]'
    testWorld = false
    imageJobs.value = []
    imageRestored.value = 0
    resetImageCache()
    game.subscribe(onCommit)
    game.onLive(onLive)
    game.onNotice(onNotice)
    report.value = { ...game.loadReport }
    return () => {
      clearQueued()
      game = prev.game
      // 換走的這段時間設定可能改過：換回來的那一個引擎也補上最後一次的 AI 設定
      withSceneMode(game)
      packsKey = prev.packsKey
      testWorld = prev.testWorld
      worldKind.value = prev.kind
      report.value = { ...game.loadReport }
      refresh()
    }
  }
  /**
   * 開新局畫面選世界：建角的選項（出身、技能、建議組合……）讀的是現在這個引擎的內容，所以選了就先換（沒有局、沒有玩家的包）。
   * 原本那一局留著：離開畫面沒開局就 releaseWorld 換回去；開局成功（landed）就放手。回到原本的世界就直接換回去。
   */
  let hold: { back: () => void; kind: WorldKind } | null = null
  function pickWorld(kind: WorldKind): void {
    if (kind === worldKind.value && !testWorld) return
    const from = worldKind.value
    const back = swapWorld(kind)
    hold = hold ?? { back, kind: from }
    refresh()
  }
  /** 離開開新局畫面、沒有開局：把原本那一局換回來 */
  function releaseWorld(): void {
    if (!hold) return
    const h = hold
    hold = null
    h.back()
  }
  /** 讀檔前換世界（存檔記著它是哪個世界的）：換不換都回傳「換回去」的函式，沒換就是 null */
  const setWorldKind = (kind: WorldKind): (() => void) | null => (kind === worldKind.value && !testWorld ? null : swapWorld(kind))

  /**
   * 開新局；有 draft 時開局與建角一起提交（被擋下就原樣回傳是哪一步，原本那一局完全不動）。
   * packs（M7-deferred-entry；引擎 Game.newGame 的 packs）：這一局要疊的玩家的世界包。建角的檢查、開局的報告都在新的世界上跑，
   * 整件事成功才換上新的世界；任何一步失敗（含內建的包出錯）進行中的局完全不動，錯誤丟出去（訊息是引擎的原因）。
   * 換了世界（kernel）之後，綁在 kernel 上的設定（成人場景的模式）重新套一次。
   */
  function newGame(opts: { seed: number; run?: string; rules?: object; draft?: CreationDraft; testContent?: ContentPack[]; testFeatures?: Feature[]; testProvider?: FakeProvider; packs?: readonly unknown[]; /** 這一局載哪個世界（只有正式世界；現在是測試自帶內容的引擎時換回正式世界） */ world?: WorldKind }): CreationBlock[] {
    const { draft, testContent, testFeatures, testProvider, packs, world: wantWorld, ...rest } = opts
    // 只給測試用：把測試自帶的最小內容接在核心的內容後面，換一個新的引擎（畫面與正式的流程不傳這個參數）
    // 傳了假服務商（testProvider）也算：正式世界沒有假服務商（0cy），要假服務商就是「核心包加測試自帶內容（可以是空的）」
    if (testContent || testProvider) {
      clearQueued()
      game = build(testContent ?? [], testFeatures, testProvider, [], false)
      imageJobs.value = []
      imageRestored.value = 0
      resetImageCache()
      packsKey = '[]'
      testWorld = true
      game.subscribe(onCommit)
      game.onLive(onLive)
      game.onNotice(onNotice)
    }
    // 換世界（現在是測試自帶內容的引擎、要開正式世界的局時）：新的引擎建好才開局；開局被擋下或出錯就把原本那一個換回來，原本那一局完全不動
    const back = !testContent && !testProvider && wantWorld !== undefined && (wantWorld !== worldKind.value || testWorld) ? swapWorld(wantWorld) : null
    /** 成功之後才動的介面狀態：開局次數、任務的字、世界包的記錄、載入報告、kernel 上的設定 */
    const landed = (): void => {
      hold = null
      newGameSeq.value++
      destination.value = null
      questResult.value = null; questRoll.value = null
      previewRules.value = null
      defeatDirection.value = ''
      defeatResult.value = null
      imageRestored.value = 0
      clearQueued()
      if (packs !== undefined) packsKey = JSON.stringify(packs)
      setSceneMode(game.k, sceneModeNow)
      report.value = { ...game.loadReport }
    }
    if (draft) {
      let blocks: CreationBlock[] = []
      try {
        game.newGame({
          ...rest, ...(packs !== undefined ? { packs } : {}),
          setup: (state, k) => {
            // 建角的檢查在這一局要用的世界上做（有換包時 k 是新的）；被擋下就丟出去，引擎讓原本那一局完全不動
            const found = creationBlocks(k, state, draft)
            if (found.length > 0) { blocks = found; throw new CreationBlocked() }
            return buildCreationReport(k, state, draft)
          },
        })
      } catch (e) {
        back?.()
        if (e instanceof CreationBlocked) return blocks
        throw e
      }
      landed()
      return []
    }
    try { game.newGame({ ...rest, ...(packs !== undefined ? { packs } : {}) }) } catch (e) { back?.(); throw e }
    landed()
    return []
  }

  /** 先問引擎每一步行不行；有問題原樣回傳、狀態不動；沒問題才提交。 */
  function createCharacter(draft: CreationDraft): CreationBlock[] {
    const blocks = creationBlocks(game.k, game.state, draft)
    if (blocks.length > 0) return blocks
    game.commit(buildCreationReport(game.k, game.state, draft))
    return []
  }

  const stepBlocksOf = (draft: CreationDraft, step: BodyStep): string[] => {
    const blocks = askStep(game.k, cstate(), draft, step).blocks
    const top = (step === 'cyber' ? cyberStepBlock : step === 'abilities' ? abilitiesStepBlock : gearStepBlock)(game.k, cstate(), draft)
    const out = top && !blocks.includes(top.reason) ? [...blocks, top.reason] : blocks
    // 點數超過另外列（0i8）：別的原因先擋時 top 只是那一個，超過的那一句不見了，點數不夠的件也選得上
    const over = step === 'cyber' || step === 'gear' ? pointsOverBlock(game.k, cstate(), draft, step) : null
    return over && !out.includes(over) ? [...out, over] : out
  }

  const creation = {
    ageBlock,
    attrTotals,
    attrBudget: (bonus: Parameters<typeof attrTotals>[1]) => attrBudget(game.k, bonus),
    attrBlock: (pick: Parameters<typeof attrTotals>[0], bonus: Parameters<typeof attrTotals>[1]) => attrBlock(game.k, pick, bonus),
    skillLeft: (levels: Record<string, number>) => skillLeft(game.k, cstate(), levels),
    skillBlock: (levels: Record<string, number>) => skillBlock(game.k, cstate(), levels),
    perkSummary: (picked: string[]) => perkSummary(game.k, cstate(), picked),
    perkBlock: (picked: string[]) => perkBlock(game.k, cstate(), picked),
    /** 這個特質被內容篩選關掉的原因（沒關是 null）：照樣列出、灰掉、寫這句 */
    perkFilterBlock: (id: string) => perkFilterBlock(game.k, cstate(), id),
    blocks: (draft: CreationDraft) => creationBlocks(game.k, cstate(), draft),
    /** 建角畫面開著的時候，把設定頁的存檔規則交給引擎預覽（rulesFromUi 的輸出）；newGame 之後清掉 */
    previewRules: (rules: object | null) => { previewRules.value = rules },
    /** 建角的數字（給畫面顯示與下拉選單用，來源是引擎的資料與規則） */
    get limits() { return creationLimits(game.k, cstate()) },
    /** 按一下屬性的 ± 會不會被擋（問引擎）；null 是可以 */
    attrStepBlock: (pick: Parameters<typeof attrTotals>[0], bonus: Parameters<typeof attrTotals>[1], a: string, delta: 1 | -1): string | null => attrStepBlock(game.k, pick, bonus, a as never, delta),
    /** 建角買得到什麼（第 6 步的橋與義體、第 9 步的裝備，分四組）：引擎的 creationCatalog（各功能回答、出身買不買得到的原因在每一列的 block） */
    catalog: (draft: CreationDraft) => creationCatalog(game.k, cstate(), draft),
    /** 這件義體的每週授權費（引擎的 licenseAnswer().fee_weekly，和帳單同一個式子；沒有授權鎖、不是義體、查不到是 0；0ik） */
    licenseFee: (id: string): number => ask(() => cyberware.licenseAnswer(game.k, game.state, id)?.fee_weekly ?? 0, 0),
    /** 出身的建議組合（引擎的 suggestedKit：照點數裁過）；出身沒寫是 has: false */
    suggested: (draft: CreationDraft) => suggestedKit(game.k, cstate(), draft),
    /** 外觀裡推出來的三樣（外露的義體、獸化、風格與穿著）：引擎的 creationLook */
    look: (draft: CreationDraft | undefined) => (draft ? creationLook(game.k, cstate(), draft) : EMPTY_LOOK),
    /** 獸化的系（引擎的外觀文字表：預設加上資料蓋掉的） */
    beastLines: (): string[] => Object.keys(lookTexts(game.k).beast_lines),
    /** 出身給畫面顯示用的名字：勢力（id＋短名）、開場名冊（id＋名字） */
    originView: (id: string) => originView(game.k, id),
    /** 起始的錢（含沒花完的義體與裝備點數換的現金） */
    startMoney: (draft: Parameters<typeof startMoney>[2]) => startMoney(game.k, cstate(), draft),
    // ---- 第 5 步：生命軌跡（features/creation 的 lifepath；畫面只編排） ----
    lifepath: {
      /** 每張表看得到的條目（照出身換好說法、照內容篩選過濾；整張被濾掉的表不列） */
      tables: (draft: CreationDraft) => lifepathTables(game.k, cstate(), draft),
      /** 擲一張表（照這份存檔的種子；reroll 是第幾次重擲，0 是第一次）；沒有條目是 null */
      roll: (draft: CreationDraft, table: LifepathTable, reroll = 0): string | null => lifepathRoll(game.k, cstate(), draft, table, reroll),
      /** 每一條選的會變成什麼（一句一句） */
      results: (draft: CreationDraft) => lifepathResults(game.k, cstate(), draft),
      /** 可以自己挑的潛在性癖標籤 */
      kinks: () => kinkChoices(game.k, cstate()),
      /** 擲一個還能選的潛在性癖（照這份存檔的種子；taken 是已選的標籤，reroll 是第幾次，0 是第一次）；沒有還能選的是 null */
      kinkRoll: (taken: readonly string[], reroll = 0): string | null => kinkRoll(game.k, cstate(), taken, reroll),
      /** 全部的問題（第一條也是擋住下一步的原因） */
      problems: (draft: CreationDraft): string[] => lifepathProblems(game.k, cstate(), draft),
      /** 這個選項（生命軌跡條目）的內容有寫生活系列時，那個系列的名字；沒有是 null（只讀內容資料） */
      seriesOf: (id: string): string | null => ask((): string | null => { const sid = game.k.content.get<{ id: string; result?: { series?: unknown } }>('lifepath_entry', id)?.result?.series; return typeof sid === 'string' ? (game.k.content.get<{ id: string; name?: string }>('series', sid)?.name ?? sid) : null }, null),
      kinkMax: MAX_KINKS,
      tableName: (t: LifepathTable): string => TABLE_NAME[t],
    },
    // ---- 第 6、8、9 步：橋與義體、技能、錢與裝備（features/creation 的 creationSummary 與 askStep；點數、原因、白給的全是引擎的） ----
    /** 三種點數與換多少現金、沉溺的起點、四類容量、身上已經有的、每一步的提醒與擋住的原因 */
    summary: (draft: CreationDraft) => creationSummary(game.k, cstate(), draft),
    /** 第 6 步（橋與義體）的選項：設計圖的內容（名字、牌子、等級、說明）與要不要選左右 */
    blueprint: (id: string): (BlueprintEntry & { needsSide: boolean }) | null => {
      const bp = game.k.content.get<BlueprintEntry>('blueprint', id)
      return bp ? { ...bp, needsSide: bp.kind === 'cyberware' && cyberware.partIdOf(bp.slot) === null } : null
    },
    /** 部位的名字（義體；arm、leg 要給左右） */
    partName: (slot: string | undefined, side?: 'l' | 'r'): string => { const id = cyberware.partIdOf(slot, side); return id ? cyberware.PART_NAME[id] : '' },
    /** 物品的內容（名字、類別、等級、說明、價錢；顯示用） */
    entryOf: (kind: string, id: string): { id: string; name: string; desc?: string; category?: string; grade?: number; price?: number } | null => game.k.content.get(kind, id) as never ?? null,
    /**
     * 只選這一件的話：花幾點、沉溺的成本、各功能擋住的原因（沒有橋之類和別的選擇有關的原因也在裡面，畫面用 addBlock 看「加進去之後」多了什麼）。
     * 選項照 creation.step 掛點的格式：cyber { blueprint, side?, bridge? }、gear { id, qty? }。
     */
    lone: (draft: CreationDraft, step: 'cyber' | 'gear', pick: { blueprint?: string; side?: 'l' | 'r'; bridge?: boolean; id?: string; qty?: number }) => {
      const { bridge: _b, cyber: _c, gear: _g, abilities: _a, cyberSpent: _x, gearSpent: _y, ...rest } = draft
      const only: CreationDraft = step === 'cyber'
        ? { ...rest, ...(pick.bridge ? { bridge: pick.blueprint! } : { cyber: [{ blueprint: pick.blueprint!, ...(pick.side ? { side: pick.side } : {}) }] }) }
        : { ...rest, gear: [{ id: pick.id!, ...(pick.qty ? { qty: pick.qty } : {}) }] }
      const r = askStep(game.k, cstate(), only, step)
      return { points: r.points ?? 0, sink: r.sink, blocks: r.blocks }
    },
    /** 這一步現在的每一條問題（一條一個條件）；點數超過也算（引擎的那一句） */
    stepBlocks: (draft: CreationDraft, step: BodyStep): string[] => stepBlocksOf(draft, step),
    /** 從 before 改成 after 之後這一步多了什麼原因（這一次動作被擋下的那一句）；沒有是 null */
    addBlock: (before: CreationDraft, after: CreationDraft, step: BodyStep): string | null => {
      const was = new Set(stepBlocksOf(before, step))
      return stepBlocksOf(after, step).find((b) => !was.has(b)) ?? null
    },
    /** 選了「沒有橋」的後果：引擎在那一步的提醒（先讓玩家知道，再讓他確認） */
    noBridgeNotes: (draft: CreationDraft): string[] => creationSummary(game.k, cstate(), { ...draft, bridge: null }).notes.cyber,
    /** 沒有橋時第 8 步整頁的那一句（引擎的） */
    noBridgeAbility: NO_BRIDGE_ABILITY,
    /** 第 8 步學的技能的狀態：歷練點、學會的（引擎擋下的不在裡面）、每棵樹累計花的 */
    abilityState: (draft: CreationDraft): AbilityState => {
      const change = askStep(game.k, cstate(), draft, 'abilities').changes.find((c) => (c as { key?: string }).key === 'abilities') as { value?: AbilityState } | undefined
      return change?.value ?? { xp: cstate().rules.startXp, learned: [], equipped: [], spent: {} }
    },
    /** 一棵樹開到第幾階（引擎的 treeTierOf） */
    treeTier: (spent: number): number => treeTierOf(spent),
    /** 引擎的屬性調整值（（屬性 − 10）÷ 2 捨去）：畫面只顯示，不自己算 */
    attrMod: (v: number) => engineAttrMod(v),
    /** 主角現在的私處（引擎的 privateOf：actor.ext.profile.look.private，讀成新格式；沒有是空的） */
    privateNow: (): LookPrivate => { void state.value; return game.state.pc ? privateOf(game.state, game.state.pc) : {} },
    /** 這樣改現在行不行的原因（引擎的 privateBlock：性別有沒有那一組、詞條在不在清單）；行是 null */
    privateBlock: (priv: LookPrivate | null): string | null => (priv === null || Object.keys(priv).length === 0 ? null : privateBlock(priv, game.state.pc ? game.state.actors[game.state.pc]?.gender : undefined)),
    /** 建角之後改私處（引擎的動作 creation.private）；null 是清掉。被擋下（內容篩選關掉、沒有外觀資料）回傳引擎的原因 */
    setPrivate: (priv: LookPrivate | null): Promise<ActOutcome> => commitDrafts(() => privateDraft(game.k, game.state, game.state.pc ?? '', priv), '改私處'),
    get attributes(): AttributeEntry[] { return game.k.content.list<AttributeEntry>('attribute') },
    get skills(): SkillEntry[] { return game.k.content.list<SkillEntry>('skill') },
    get origins(): OriginEntry[] { return game.k.content.list<OriginEntry>('origin') },
    /** 出身開局送的家具的物品 id（FIX-start-bed；引擎的 startFurnitureOf：查不到、不是家具的略過） */
    startFurniture: (originId: string): string[] => homeFx.startFurnitureOf(game.k, originId).map((f) => f.id),
    get perks(): PerkEntry[] { return game.k.content.list<PerkEntry>('perk') },
  }

  async function run(f: () => Promise<{ status: ActStatus; reason?: string; notices?: string[]; reports?: Report[] }>): Promise<ActOutcome> {
    // 上一條鏈還在跑：這一次不送進引擎，也不碰 busy（第一條鏈結束時才由它放開）
    if (busy.value) return { status: 'busy', reason: '上一條任務鏈還在跑。', reports: [] }
    busy.value = true
    const timer = setInterval(refreshSteps, 120)
    try {
      // 引擎在 f() 的同步段就換了新的一條鏈（lastRun）：馬上把複本換成新的，不要等 120 毫秒的計時。
      // 否則 busy 變了引起的重畫會拿「上一條鏈的步驟」去問「這一條鏈」的步驟名與按鈕，引擎丟例外，任務鏈列的渲染中斷，Vue 的樹留下半成品（0as U28）
      const pending = f()
      refreshSteps()
      const r = await pending
      return { status: r.status, ...(r.reason !== undefined ? { reason: playerReason(r.reason) } : {}), ...(r.notices && r.notices.length > 0 ? { notices: r.notices } : {}), reports: r.reports ?? [] }
    } finally {
      clearInterval(timer)
      busy.value = false
      refresh()
      scheduleDeliver()
    }
  }
  const act = async (input: ActionInput): Promise<ActOutcome> => {
    const r = await run(() => game.act(input))
    await drainQueued() // 事件用自由行動收掉之後，留著的草稿（計程車的抵達）接著提交
    return r
  }
  /** 續寫、重寫一份報告的正文（引擎的 moreText；玩家寫的意圖原樣送出、不篩選）。結果的 status 照引擎的說明顯示 */
  const moreText = async (reportId: string, o: { mode: MoreTextMode; direction?: string }): Promise<MoreTextResult> => {
    try { return await game.moreText(reportId, o) } finally { refresh() }
  }
  /** 這份報告現在的正文（續寫與重寫之前暫存上一版用）；沒有是 null */
  /**
   * 這份報告的正文是怎麼回事（引擎的 Game.textInfo；M7-ui-wire-3／8a）：status（written 有正文、writing 寫作中、missing 沒寫成、quiet 照設計不寫、off AI 或寫正文關著、none 不是任務鏈的報告）、
   * merged（沒算新的一樓、併進上一樓）、why（沒有正文的原因）、chainName（走的那一條鏈的名字；舊存檔改名之前的鏈 id 引擎已經照新名字查）。找不到是 null。紀錄的工具列與標記讀這個，介面不自己判斷。
   */
  const textInfo = (reportId: string): ReturnType<Game['textInfo']> => { void settled.value; void liveTexts.value; return game.textInfo(reportId) }
  /** 這份報告的正文沒過格式檢查的原因（引擎 narration.unchecked；沒有是 []）。重寫走 rewriteText（EP） */
  const uncheckedOf = (reportId: string): string[] => { void state.value; return [...(game.state.reports.find((r) => r.id === reportId && !r.retracted)?.narration?.unchecked ?? [])] }
  const textOf = (reportId: string): string | null => { void state.value; return game.state.reports.find((r) => r.id === reportId && !r.retracted)?.narration?.text ?? null }
  /**
   * 角色卡（M7-ui-gaps B12）：名字、出身、街頭信譽與稱號（引擎的 rep 量表與 repTierOf）、特質與缺陷（主角的 perks 查內容）、六屬性的基礎值與有效值（引擎的 effectiveAttr）。
   * 還沒有主角是 null。加成的來源是引擎的 attrBreakdown（src 是各來源的加減組成的一句，沒有來源是 null）。
   */
  interface CharacterCard { name: string; origin: string; rep: number; repTitle: string; traits: { good: string[]; bad: string[] }; attrs: Array<{ id: string; name: string; base: number; eff: number; src: string | null }> }
  const characterCard = (): CharacterCard | null => {
    void state.value
    const pcId = game.state.pc
    const a = pcId ? game.state.actors[pcId] : undefined
    if (!pcId || !a) return null
    const o = a.ext.origin as { id?: string } | undefined
    const rep = game.k.meters.has('rep') ? meterOf(game.k, game.state, 'rep') : 0
    const perks = a.perks.map((id) => game.k.content.get<PerkEntry>('perk', id)).filter((p): p is PerkEntry => !!p)
    return {
      name: a.name,
      origin: o?.id ? (game.k.content.get<OriginEntry>('origin', o.id)?.name ?? '') : '',
      rep, repTitle: REP_TIER_NAME[REP_TIERS[repTierOf(rep)]!],
      traits: { good: perks.filter((p) => !p.flaw).map((p) => p.name), bad: perks.filter((p) => p.flaw).map((p) => p.name) },
      attrs: game.k.content.list<AttributeEntry>('attribute').map((at) => {
        // 來源的一句：引擎的 attrBreakdown（義體、藥、狀態……各來源的加減，0 的不列；超過上限寫夾在多少）；沒有來源是 null
        const b = game.k.stats.attrBreakdown(game.state, pcId, at.id as never)
        const src = b.parts.length === 0 ? null : `${b.parts.map((p) => `${p.label} ${signed(p.value)}`).join('、')}${b.capped ? `（上限 ${b.value}）` : ''}`
        return { id: at.id, name: at.name, base: b.base, eff: b.value, src }
      }),
    }
  }
  const retryStep = (id: string) => run(() => game.retryStep(id))
  const useRules = (id: string) => run(() => game.useRules(id))
  /** 重擲：沒給 id 是引擎預設的擲骰那一步；給了就重擲那一步（引擎的 stepActions 說能重擲的那一步，0hp） */
  const reroll = (id?: string) => run(() => game.reroll(id))

  /** 這一步現在能按哪些鈕。畫面拿到的步驟清單可能比引擎的鏈舊一拍：引擎找不到那一步會丟例外，渲染中不可以丟，當作都不能按。 */
  const stepActions = (stepId: string): StepActions => {
    try { return game.stepActions(stepId) } catch { return { retry: STEP_GONE, useRules: STEP_GONE, reroll: STEP_GONE } }
  }
  /** 任務鏈列上一步的白話名字（引擎的 stepName：判定卡用同一份）；查不到（鏈已經換了）回 id，由畫面退回自己的名稱表 */
  const stepName = (stepId: string): string => {
    try { return game.lastRun?.stepName(stepId) ?? stepId } catch { return stepId }
  }

  // ---- 判定卡與日誌的即時正文（M7-live-text；引擎的 Game.judging、liveTexts、stopText、rewriteText、cancelJudging） ----
  /** 這一份報告的即時正文（寫作中、失敗、被停掉）；寫好寫回報告之後沒有（畫面改讀報告的正文） */
  const liveOf = (reportId: string): LiveText | null => liveTexts.value.find((x) => x.key === reportId) ?? liveTexts.value.find((x) => x.report === reportId) ?? null
  /** 這一份報告本來要寫正文、但現在沒有（失敗、被停掉、寫到一半存的檔讀回來；引擎的 textMissing）：那一則放「重寫」 */
  const textMissing = (reportId: string): boolean => { void state.value; void liveTexts.value; return game.textMissing(reportId) }
  /** 停掉一條正在寫的正文：已經寫的字留著（只在畫面上，不進存檔）。沒有在寫回 false */
  const stopText = (key: string): boolean => { const ok = game.stopText(key); refreshLive(); return ok }
  /** 這一條現在能不能重寫（null 是可以，字串是原因；引擎的 rewriteBlock） */
  const rewriteBlock = (key: string): string | null => { void liveTexts.value; void state.value; return game.rewriteBlock(key) }
  /** 重寫一條的正文（背景，不擋玩家）：回傳擋住的原因，開始了回 null */
  const rewriteText = (key: string): string | null => { const why = game.rewriteText(key); refreshLive(); return why }
  /** 取消判定：判定中的取消（那一次行動不算）、停在半路的作廢。回 true 表示有東西被取消 */
  const cancelJudging = (): boolean => { const ok = game.cancelJudging(); refresh(); return ok }
  /** 回到標題：背景還在寫的正文都停掉（引擎的 stopAllText） */
  const stopAllText = (): void => { game.stopAllText(); refreshLive() }
  /** 背景還在寫的正文都寫完（或停掉）之後才回來（引擎的 textIdle）；測試與要等正文的地方用 */
  const textIdle = async (): Promise<void> => { await game.textIdle(); refreshLive() }

  function setAi(ui: Partial<UiAiFields>): void {
    const raw = aiSettingsFromUi(ui)
    aiNow = { ...(aiNow ?? {}), ...(JSON.parse(JSON.stringify(raw)) as Record<string, unknown>) }
    game.setAiSettings(raw)
    aiTick.value++
  }
  /** 換一組來源：存進 localStorage（存不了回 false，這一次照樣用得到）、過 sanitizeSources 交給引擎。 */
  function setAiSources(list: StoredSource[]): boolean {
    aiSources.value = list
    const saved = saveSources(list)
    game.setSources(toEngineSources(list))
    aiTick.value++
    return saved
  }
  /** 換一組生圖來源：存進 localStorage（存不了回 false，這一次照樣用得到）、過 sanitizeImageSources 交給引擎。 */
  function setImageSources(list: ImageSource[]): boolean {
    imageSources.value = list
    const saved = saveImageSources(imageStorage(), list)
    game.setImageSources(imageSourceMap())
    aiTick.value++
    return saved
  }
  /** 換生圖設定（路由、自動、版本與總量上限……）。 */
  function setImageSettings(next: ImageSettings): boolean {
    imageSettings.value = next
    const saved = saveImageSettings(imageStorage(), next)
    game.images.setSettings(next)
    aiTick.value++
    return saved
  }
  /** 這個來源的能力表（設定頁灰掉不支援的路由）；接不上是 null。 */
  const imageCaps = (name: string) => { void aiTick.value; return game.images.caps(name) }
  /** 讀檔之後把上次存下來的佇列接回來：這一局沒做完的全部暫停、不自動續跑（引擎的 restore）。 */
  const restoreImageQueue = (): { dropped: number; paused: number } => {
    const r = game.images.restore(loadImageQueue(imageStorage()))
    imageJobs.value = game.images.jobs()
    imageRestored.value = game.images.jobs().filter((j) => j.status === 'paused').length
    return r
  }
  /** 打包成存檔的文字；images 是要帶的圖（玩家勾「帶圖」時，images.saveImages() 取出的；預設不帶） */
  function save(images?: readonly SaveImage[]): string {
    return game.save('manual', new Date().toISOString(), undefined, images)
  }
  /** 只驗證、不套用：引擎的存檔讀得進來嗎（錯誤訊息；null 是可以）。 */
  function checkSave(raw: string): string | null {
    const r = unpackSave(raw)
    if (!r.ok) return r.error
    // 沒有主角的格子（舊版在標題畫面存出來的）：讀之前就擋。先讀進來再退回的話，回退紀錄與背景正在寫的正文都沒了（S5a-6）
    return game.state.pc && !r.file.state.pc ? '這一格沒有角色（不是進行中的局），讀不進來。' : null
  }
  /** 現在疊著的玩家的包（原樣的 JSON；存檔失敗要換回來、讀檔失敗退回時用） */
  const packsInUse = (): unknown[] => JSON.parse(packsKey) as unknown[]
  /**
   * 讀檔。packSource（0jc）：給了就先照存檔記的包（state.packs，照存檔的順序）用 id 向它要玩家本機的包、用 usePacks 套上再讀，
   * 存檔沒記包就換回不疊包（不沿用上一局的包）；找不到的包不擋（引擎讀檔時比對、記在 report.save，由呼叫的人提醒）。
   * 不給就不動現在疊的包（回退用）。讀檔失敗（回傳原因或丟錯）時包換回讀檔前那一組。包原樣套上，不檢查不過濾。
   */
  function load(raw: string, packSource?: (id: string) => unknown): string | null {
    let before: unknown[] | null = null
    if (packSource) {
      const r = unpackSave(raw)
      if (!r.ok) return r.error
      const want = ((r.file.state.packs ?? []) as readonly { id: string }[]).map((ref) => packSource(ref.id)).filter((p) => p !== undefined && p !== null)
      before = packsInUse()
      const swapped = usePacks(want)
      if (swapped !== null) return swapped
    }
    let err: string | null
    try { err = game.load(raw) } catch (e) { if (before) usePacks(before); throw e }
    if (err !== null && before) usePacks(before)
    if (err === null) { loadSeq.value++; destination.value = null; defeatDirection.value = ''; defeatResult.value = null; clearQueued(); questResult.value = null; questRoll.value = null; report.value = { ...game.loadReport }; restoreImageQueue() }
    refresh()
    return err
  }
  /** 撤退：狀態回到快照，快照之後的紀錄留著並標成被收回，多一則交代這件事的。回傳錯誤訊息或 null。 */
  function rewind(raw: string, summary: string): string | null {
    const err = game.rewind(raw, { summary })
    if (err === null) { clearQueued(); defeatDirection.value = ''; defeatResult.value = null }
    refresh()
    return err
  }
  const clock = computed(() => { void state.value; return game.clock() })
  function undo(): boolean {
    const ok = game.undoSteps(1)
    if (ok) { undoSeq.value++; clearQueued(); defeatDirection.value = ''; defeatResult.value = null }
    refresh()
    return ok
  }
  /** 能回退的每一步的名字（最新的在前；引擎的 UndoStack.labels，最多五步；讀檔、開新局之後是空的） */
  const undoLabels = (): string[] => { void state.value; return game.undo.labels().reverse() }
  /** 一次回退 n 步（n 從 1 起，1 是最新一步）；被進行中的活動擋下回傳 false、什麼都不動（原因是 undoWhy） */
  function undoTo(n: number): boolean {
    const ok = game.undoSteps(n)
    if (ok) { undoSeq.value++; clearQueued(); defeatDirection.value = ''; defeatResult.value = null }
    refresh()
    return ok
  }
  /**
   * 還沒搬進引擎的舊系統（useGame）要動時間、錢、紀錄時走這裡，讓兩邊不各走各的。
   * action 是 'ui.money'、'ui.time' 的報告不顯示在紀錄裡（只是帳）；'ui.legacy' 是舊系統寫的一則紀錄。
   * 戰鬥中、或有等著選的戰敗時，引擎不收別的報告：回傳擋住的原因（沒有被擋回傳 null），狀態不變。
   */
  function commit(parts: { summary: string; changes?: Change[]; action?: string; prose?: string[]; results?: string[]; place?: string }, opts?: { attach?: boolean }): string | null {
    try {
      game.commit({
        kind: 'system', action: parts.action ?? 'ui.legacy', location: parts.place ? { facility: parts.place } : {}, party: [], timeline: [], changes: parts.changes ?? [],
        outcome: { result: 'ok', summary: parts.summary },
        ...(parts.prose || parts.results ? { narration: { ...(parts.prose ? { text: parts.prose.join('\n\n') } : {}), ...(parts.results ? { results: parts.results } : {}) } } : {}),
      }, opts?.attach ? { attach: true } : undefined)
      return null
    } catch (e) {
      if (e instanceof ActionBlocked) return e.reason
      throw e
    }
  }
  /** 錢與時間的帳（不進紀錄）。被擋下時回傳原因（見 commit）。 */
  function ledger(changes: Change[]): string | null {
    const real = changes.filter((c) => c.delta !== 0)
    return real.length ? commit({ summary: '帳', action: 'ui.money', changes: real }, { attach: true }) : null
  }

  // ---- 戰鬥（COMBAT_SYSTEM；dev/work/M1-ui-combat.md）：包住引擎的 battle*，畫面只讀這裡的東西 ----
  /**
   * 畫面看到的戰鬥（引擎的 Game.battleShown；M7-ui-wire-3／EA）：對面藏起來的單位 hidden: true，生命、感載、機體只剩 0～100 的比例，沒有狀態、buff、姿態、監視；
   * 對面攤開（revealed.foe）就照實。畫面讀這一份，不直接讀 state.battle。戰鬥紀錄（每一拍的擲骰與結果）照舊不過濾（FA (a)）。沒有在打是 null。
   */
  const battle = computed(() => { void state.value; return game.battleShown() })
  const inBattle = computed(() => state.value.battle !== null)
  const defeat = computed(() => defeatOf(state.value))
  /** 現在輪到誰、能做什麼（引擎算）；沒有在打是 null。每次呼叫都問一次引擎，所以回傳的是新的一份。 */
  function battleOptions(): BattleOptions | null {
    void state.value
    return game.battleOptions()
  }
  /**
   * 等著玩家三選一的戰敗（引擎的判斷：打輸之後開打前的快照還在）；沒有在等是 null。這段時間引擎不收別的事。
   * defeat（上面）是戰敗事件的內容（哪一個事件、接受的話會發生什麼）。
   */
  const pendingDefeat = computed(() => { void state.value; return game.pendingDefeat })
  /** 現在這件事做不做得成（戰鬥中、等著選的戰敗）：回傳擋住的原因，可以做回傳 null。 */
  const blockOf = (doing: string): string | null => game.blockOf(doing)
  /** 開打。回傳提交的報告：第一份是 battle.start，開場的每一拍在它的 timeline（畫面放進戰鬥紀錄）。 */
  function startBattle(setup: BattleSetup): Report[] {
    const reports = game.startBattle(setup)
    refresh()
    return reports
  }
  /** 照遭遇的 id 開打：我方是隊上的人；找不到這個遭遇就丟錯（畫面先用 encounterIds 查）。回傳開打的報告（見 startBattle）。 */
  function startEncounter(id: string): Report[] {
    return startBattle(setupFromEncounter(game.k, game.state, id, { allies: game.state.party.map((a) => ({ from: 'actor' as const, id: a })) }))
  }
  /** 內容裡的遭遇 id（照引擎給的順序）與它的等級，給畫面挑預設的一場。 */
  function encounters(): Array<{ id: string; grade: number }> {
    return game.k.content.list<{ id: string; grade: number }>('encounter').map((e) => ({ id: e.id, grade: e.grade }))
  }
  function battleAct(input: BattleInput): BattleStepResult {
    const r = game.battleAct(input)
    if (r.status === 'applied') refresh()
    return r
  }
  function battleNext(o?: { anyone?: boolean }): BattleStepResult {
    const r = game.battleNext(o)
    if (r.status === 'applied') refresh()
    return r
  }
  /** 戰鬥結束的結算；direction 是玩家寫的「想怎麼寫這一場」（原樣送出、不篩選；引擎截到 200 字、AI 關著時回提醒） */
  const finishBattle = (direction?: string) => run(() => game.finishBattle(direction ? { direction } : {}))
  /** 戰敗畫面的「想怎麼發生」：戰敗事件演的每一步（事件選項的正文）帶著它；接受結果之後清掉 */
  const defeatDirection = ref('')
  /** 戰敗畫面裡戰敗事件選完的結果卡（「剛才」）：放在這裡，回標題再回來還在（fix-v016 S7）；離開這一次戰敗、讀檔、回退、開新局就清 */
  const defeatResult = shallowRef<EngineLogEntry | null>(null)
  /** 戰敗是不是從戰鬥以外的入口來的（輿論戰被帶走）：重來與回到階段走引擎的 retryDefeat、stageDefeat，不走 Game.retryBattle、rewindToStage（M5-defeat-entry） */
  const defeatEntry = (): boolean => defeatView(game.k, game.state)?.entry != null
  function retryBattle(): string | null {
    if (defeatEntry()) {
      const why = commitMade(() => retryDefeat(game.k, game.state))
      if (why === null) { clearQueued(); defeatResult.value = null; void replayFace() }
      return why
    }
    const err = game.retryBattle()
    if (err === null) { clearQueued(); defeatResult.value = null; refresh() }
    return err
  }
  /** 回到這個階段開始時（戰敗三選一的第三個）：規則在引擎（Game.rewindToStage，COMBAT_SYSTEM 8.4 節），這裡只轉接。 */
  function rewindToStage(): string | null {
    if (defeatEntry()) {
      const why = commitMade(() => stageDefeat(game.k, game.state))
      if (why === null) { clearQueued(); defeatResult.value = null }
      return why
    }
    const err = game.rewindToStage()
    if (err === null) { clearQueued(); defeatResult.value = null; refresh() }
    return err
  }
  function acceptDefeatNow(): void {
    game.commit(acceptDefeat(game.k, game.state))
    refresh()
  }
  // ---- 戰敗之後（M2-ui-battle-after）：全部轉接 features/defeat 與 commission，畫面不自己判斷 ----
  /** 把引擎做好的一份報告草稿提交（Game.commit：帶 launch、rewind 的也在同一次提交裡）；被擋下回傳引擎的原因，成功回傳 null */
  let madeReport: Report | undefined
  /** 上一次 commitMade 提交的那一份報告的結果句（行動本身那一份，不是接在後面的）；做完馬上讀 */
  const madeSummary = (): string | null => madeReport?.outcome.summary ?? null
  function commitMade(make: () => ReportDraft): string | null {
    try {
      madeReport = ownReport({ reports: game.commit(make()) })
      refresh()
      return null
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return why
    }
  }
  const defeatFlow = {
    /** 現在在哪一步、哪一件事件與版本、能做的選擇與原因、接受的話會怎樣（引擎的 defeatView）；沒有在等是 null */
    view: (): DefeatViewInfo | null => { void state.value; return defeatView(game.k, game.state) },
    /** 先問的時候選「看」：事件視窗開起來 */
    watch: (): string | null => commitMade(() => watchDefeat(game.k, game.state)),
    /** 先問的時候選「不看」：只列出結果 */
    skip: (): string | null => commitMade(() => skipDefeat(game.k, game.state)),
    /** 接受結果：被擋下（事件還沒做完……）回傳引擎的原因；在副本裡而且算失敗時，引擎在同一次提交裡回退 */
    accept: (): string | null => {
      const why = commitMade(() => acceptDefeat(game.k, game.state))
      if (why === null) { defeatDirection.value = ''; defeatResult.value = null }
      return why
    },
    /** 玩家寫的寫法指令（戰敗事件的正文）；畫面直接綁它 */
    direction: defeatDirection,
    /** 戰敗事件選完的結果卡（「剛才」）；畫面直接綁它 */
    result: defeatResult,
    /** 別的功能多給的選項（被贖回……）：選了就結算 */
    choose: (id: string): string | null => {
      const why = commitMade(() => chooseDefeatOption(game.k, game.state, id))
      if (why === null) defeatResult.value = null
      return why
    },
    /** 人在不在委託的副本裡（引擎的 commissionView）；不在是 null */
    commission: (): { id: string; name: string; stage: number; stages: number } | null => {
      void state.value
      const v = commissionView(game.k, game.state)
      return v ? { id: v.id, name: v.name, stage: v.stage, stages: v.stages } : null
    },
    /** 這一場是哪一條任務線的任務點開的（引擎的 windowView：任務視窗還在等它做完）；不是是 null */
    quest: (): string | null => { void state.value; const w = questFx.windowView(game.k, game.state); return w?.step === 'wait' ? w.quest_title : null },
  }
  // ---- 成人場景（M2-ui-scene、M4-ui-scene）：全部轉接 Game.sceneBegin／sceneStep／sceneFinish 與 features/scene、nightclass，畫面不算感載、契合、主動權、預覽，也不判斷能不能做 ----
  /** 這一場結束之後的那一份報告（scene.end）：戰報卡用；按「回去」之後清掉 */
  const sceneEnded = shallowRef<Report | null>(null)
  /** 最近一步的提醒（寫法指令被截斷、AI 關著指令用不到） */
  const sceneNotices = ref<string[]>([])
  /** 場景的一步（sceneBegin、sceneStep、sceneFinish 共用）：走 run（上一條鏈還在跑就不送）、記下結束的那一份報告與提醒 */
  async function sceneRun(f: () => Promise<SceneResult>): Promise<ActOutcome & { ended: boolean }> {
    const before = latestReportId()
    let ended = false
    const r = await run(async () => {
      const x = await f()
      ended = x.ended
      return x
    })
    // 結束那一份從這一步回報的報告找：做之前最新的那一則可能已經被收掉了（FIX-scene-log）；找不到才照舊往後找
    const end = r.reports.find((x) => x.action === 'scene.end') ?? reportsAfter(game.state.reports, before).find((x) => x.action === 'scene.end')
    if (end) sceneEnded.value = structuredClone(end)
    sceneNotices.value = r.notices ?? []
    return { ...r, ended: ended || !!end }
  }
  const scene = {
    active: (): boolean => { void state.value; return sceneRawOf(game.state) !== null },
    /** 0kn-S4：這個人帶出場的掛載（角色卡的成人分頁） */
    mounts: (id: string) => { void state.value; return mountInfos(game.k, game.state, id) },
    /** 0kn-S4：場外解開掛著的東西（有鑰匙免檢定；沒鑰匙擲一次檢定） */
    unmount: (id: string, item: string): string | null => commitMade(() => unmountDraft(game.k, game.state, id, item)),
    /** 畫面要的全部；selected 給一個行動就多一份它的原因與預覽 */
    view: (selected?: SceneInput): SceneView | null => { void state.value; return sceneView(game.k, game.state, selected) },
    /** 行動一次列出來：花費、原因、要選的部位、技能與道具與體位各自的選項、預覽 */
    options: (target?: string | null): SceneOptions | null => { void state.value; return sceneOptions(game.k, game.state, target ? { target } : {}) },
    /** 這一場每一回合的那一句（照角色的 id：多人時哪一句是誰說的）；名字是狀態裡的 */
    lines: (): Array<{ round: number; who: string; name: string; text: string; said?: string }> => {
      void state.value
      const raw = sceneRawOf(game.state)
      if (!raw) return []
      // 玩家說的原文：引擎記在那一句的 said（SceneLine.said；FIX-scene-said），原文逐字顯示；沒說話的行沒有
      return raw.lines.map((l) => ({
        round: l.round, who: l.who, name: l.who === raw.pc ? '你' : personName(l.who), text: l.text, ...(l.said !== undefined ? { said: l.said } : {}),
      }))
    },
    /** 這一場夜課技能的拍子（被動、反應、主動、道具、姿態、反應的開關、體位每回合）：引擎寫的字，分好類；舊的在前 */
    nightBeats: () => { void state.value; return nightBeatsOf(game.state.reports) },
    /** 現在輪到誰（角色的 id）、主角是誰；沒有場景是 null。畫面判斷「輪到對方了嗎」只看它 */
    turn: (): { turn: string; pc: string } | null => { void state.value; const raw = sceneRawOf(game.state); return raw ? { turn: raw.turn, pc: raw.pc } : null },
    /** 開場的確認框用的摘要（引擎的 sceneGateSummary）：誰、性質、身分、目的、會碰到的標籤、是不是單人、在哪一層；沒有場景是 null */
    gate: (): StartSummary | null => { void state.value; return sceneGateSummary(game.k, game.state) },
    /** 現在能不能略過（引擎的 sceneCanSkip：還沒有任何行動才行）：能略過是 null，不能是引擎的原因。確認框看它決定要不要出來 */
    skipBlock: (): string | null => { void state.value; return sceneCanSkip(game.state) },
    /** 進場前能不能「先不做」（引擎的 sceneCancelBlock：任務點開的、還沒有任何行動）：能是 null；cancel 照做，那一步回到還沒做的樣子 */
    cancelBlock: (): string | null => { void state.value; return sceneCancelBlock(game.k, game.state) },
    cancel: (): string | null => commitMade(() => sceneCancel(game.k, game.state)),
    /** 評價的名字（引擎的評價表；契合條旁邊與別的圈用） */
    rating: (fit: number): string => ratingOf(sceneRules(game.k), fit).name,
    /** 成人場景的 AI 走到哪裡（引擎的 sceneRoute）：pure 沒有 AI、text 只有整場的正文、closing 進場與收尾、full 每回合都問 */
    route: (): 'pure' | 'text' | 'closing' | 'full' => { void state.value; return game.sceneRoute() },
    /** 內容篩選關掉的題材（存檔規則的 contentOff） */
    contentOff: (): string[] => [...state.value.rules.contentOff],
    /** 設定的模式（精簡 simple、完整 full）；下一場生效 */
    mode: (): SceneMode => sceneModeNow,
    setMode(mode: SceneMode): void { sceneModeNow = mode; setSceneMode(game.k, mode) },
    modeOfEngine: (): SceneMode => sceneModeOf(game.k),
    ended: sceneEnded,
    notices: sceneNotices,
    /** 戰報卡的欄位（評價、體悟、關係、餘韻、AI 的正文、每個對象各一列）；還沒有結束是 null */
    debrief: (): Debrief | null => {
      // 結束那一刻存的是副本，背景寫好的正文是之後才寫進狀態裡的同一份報告：讀現在的那一份（找不到才用副本），正文寫完才不會從戰報卡上消失（待修 0q）
      const snap = sceneEnded.value
      const r = snap ? state.value.reports.find((x) => x.id === snap.id) ?? snap : null
      return r ? debriefOf(r, (c) => describeChanges(state.value, c), (fit) => ratingOf(sceneRules(game.k), fit).name, personName) : null
    },
    clearEnded(): void { sceneEnded.value = null; sceneNotices.value = [] },
    /** 玩家的一步（Game.sceneStep；給 stop 就是結束） */
    act: (input: SceneInput) => sceneRun(() => game.sceneStep(input)),
    /** 對方的一步（輪到他的時候；Game.sceneStep 不給行動）。多人時一次走完一整輪 */
    next: () => sceneRun(() => game.sceneStep()),
    /**
     * 只走規則、完全不問 AI 的一步（Game 的 ActOptions.rulesOnly；0bj）：等 AI 太久、玩家按「改用規則繼續」時用。
     * 引擎在 AI 關著時本來就是這個走法，所以結果和關掉 AI 玩一樣；對方的回合照規則走、結束照規則收尾（不寫整場正文）。
     */
    byRules: {
      act: (input: SceneInput) => sceneRun(() => game.sceneStep(input, { rulesOnly: true })),
      next: () => sceneRun(() => game.sceneStep(undefined, { rulesOnly: true })),
      finish: (o: { how?: 'stop' | 'skip' | 'interrupt'; direction?: string } = {}) => sceneRun(() => game.sceneFinish(o, { rulesOnly: true })),
    },
    /** 結束：停下（預設）、略過（還沒有任何行動時才行；direction 是「想怎麼發生」，原樣送出、不篩選）、被外面打斷 */
    finish: (o: { how?: 'stop' | 'skip' | 'interrupt'; direction?: string } = {}) => sceneRun(() => game.sceneFinish(o)),
    /** 略過：不操作，引擎直接算出結果；寫法指令原樣交給引擎 */
    skip: (direction?: string) => sceneRun(() => game.sceneFinish({ how: 'skip', ...(direction !== undefined && direction !== '' ? { direction } : {}) })),
    /** 輪到對方的時候一步一步呼叫對方的一步，直到交回給玩家或場景結束；wait 是每一步之間等幾毫秒（給畫面看得清楚） */
    async partnerTurn(wait = 0): Promise<void> {
      for (let i = 0; i < 40; i++) {
        const raw = sceneRawOf(game.state)
        if (!raw || raw.turn === raw.pc) return
        if (wait > 0) await new Promise((res) => setTimeout(res, wait))
        const r = await scene.next()
        if (r.status !== 'applied') return
      }
    },
    /** 開一場（Game.sceneBegin；測試與示範用，平常是委託、戰敗事件、事件的效果開的）：引擎擋下回傳原因，開成回傳 null */
    async begin(setup: unknown, origin: { by: string; ref?: string } = { by: 'ui' }): Promise<string | null> {
      sceneEnded.value = null
      sceneNotices.value = []
      const r = await run(() => game.sceneBegin(setup as never, { origin: origin as never }))
      return r.status === 'applied' ? null : r.reason ?? '開不起來。'
    },
    /** 在住處獨處（單人）：開一場單人的場景。引擎擋下（沒有橋、被內容篩選擋下……）回傳原因 */
    soloAtHome: (): Promise<string | null> => scene.begin({ solo: true, place: '住處' }, { by: 'ui', ref: 'solo_home' }),
  }
  /**
   * 事件帶出來的成人場景（俘虜「帶走」、戰敗事件的選項）：場景開起來時畫面會自己換到 #/scene；回到戰敗畫面時的兩個按鈕是進入場景與略過。
   * 略過走 Game.sceneFinish({ how: 'skip', direction })，結果那一份報告（scene.end）在 state.reports 最後。
   */
  const sceneGate = {
    active: (): boolean => { void state.value; return game.k.activity.active(game.state).some((a) => a.kind === 'scene') },
    skip: (direction?: string): Promise<ActOutcome & { ended: boolean }> => scene.skip(direction),
  }
  /** 有幾個面板把事件視窗嵌在自己裡面（戰敗、戰利品與俘虜）：大於 0 時全域的事件對話框讓出來 */
  const eventInline = ref(0)
  const hostEvent = (on: boolean): void => { eventInline.value = Math.max(0, eventInline.value + (on ? 1 : -1)) }
  /** 這個戰場的規則（遮蔽的名字、數值：照這一局的內容，不是預設值）；沒有在打是 null。 */
  function battleMode(): BattleMode | null {
    const b = state.value.battle
    return b ? modeOf(game.k.content, b.mode) ?? null : null
  }
  /** 這個戰場在哪一層（現實 meat、內海 net；引擎的戰場資料）；沒有在打是 null。畫面照它換頁與換皮，不看網址 */
  function battleLayer(): string | null { return battleMode()?.layer ?? null }
  /**
   * 內海戰鬥的畫面資料（features/netcombat 的 netBattleView：每個我方單位的檔位與每一檔的原因、破損的槽、管理行動的次數、追蹤度與門檻、定位的倒數、是不是在委託副本裡）。
   * 沒有在打、或打的不是內海是 null。
   */
  function netBattle(): NetBattleView | null {
    void state.value
    return state.value.battle ? netBattleView(game.k, state.value) : null
  }
  /**
   * 一個單位的機甲現在的樣子（features/mech 的 mechView：準備好了嗎、啟動的條件與原因、四個檔位與灰掉的原因、主砲充能標出的格、部位的狀態）。
   * 沒有在打、單位不存在、或這個單位沒有機甲（沒有 mech_ready、也沒有機體）是 null；畫面照它畫，不自己算。
   */
  function mechOf(unitId: string): MechView | null {
    void state.value
    const b = state.value.battle
    if (!b || !b.units[unitId]) return null
    try {
      const view = game.battleView()
      const v = view ? mechView(view, unitId) : null
      if (!v || !(v.ready || v.active)) return null
      // 藏起來的敵方機體：只留主砲標在哪幾格（場上看得到的瞄準），檔位、回灌、部位、停機、開艙、剩的耐久都不給（EA）
      if (game.battleShown()?.units[unitId]?.hidden) {
        const { gear: _g, backlash_pct: _b, left: _l, broke: _k, ...rest } = v
        return { ...rest, gears: [], parts: { arm: [], leg: false, sensor: false, link: false }, stalled: false, open: false }
      }
      return v
    } catch { return null }
  }
  /** 戰鬥狀態的名字（引擎的規則表，核心自帶的失去回合與閃斷也查得到）；查不到是 undefined */
  const statusName = (id: string): string | undefined => statusRuleOf(game.k.content, id)?.name
  /** 戰鬥狀態的資料（引擎的規則表）：還能發動幾次（charges）、最多幾層、說明；小牌子與滑過去的提示用 */
  const statusRule = (id: string): { kind?: string; charges?: number; stacksMax?: number; desc?: string; flags?: string[] } | undefined => {
    const r = statusRuleOf(game.k.content, id)
    return r ? { kind: r.kind, ...(r.charges ? { charges: r.charges } : {}), ...(r.stacksMax ? { stacksMax: r.stacksMax } : {}), desc: r.desc, ...(statusFlags(r).length ? { flags: statusFlags(r) } : {}) } : undefined
  }
  /**
   * 單位身上的代幣（UI-BATTLE-TOKEN-1；引擎的 k.battle.tokensOf，M7-DD4／ADR 0051）：核心的戰鬥狀態與技能的 buff 一起，每一筆有名字、種類、層數、是不是持續傷害、可以被反轉成什麼。
   * 小牌子照它畫；傳進來的單位照畫面看到的那一份（battle，敵方藏起來的不給），這裡不判斷誰該藏。
   */
  const tokensOf = (u: BattleUnit): BattleToken[] => game.k.battle.tokensOf(game.k.content, u)
  /** 一個技能這一次要花幾次管理行動（內海；引擎的技能資料 use.net.admin）；不花是 0。技能清單用它標出來 */
  function skillAdminCost(id: string): number {
    const ab = game.k.content.get<AbilityEntry>('ability', id)
    if (!ab) return 0
    const net = abilityUses(ab).find((u) => u.field === 'net' || u.field === null)
    return net?.use.admin ?? 0
  }
  /** 內容的名字（道具、狀態……；顯示用，查內容不是規則）；查不到是 undefined */
  const contentName = (kind: string, id: string): string | undefined => game.k.content.get<{ id: string; name?: string }>(kind, id)?.name
  setSkillNames((id) => contentName('skill', id))
  /** 報告變更的每一行：引擎的 k.changes.describe（item 的名稱引擎已寫，待修 0w；介面不再特別處理）。 */
  function describeChanges(s: GameState, changes: readonly Change[]): string[] {
    return game.k.changes.describe(withLeftNames(s), changes)
  }
  /**
   * 已經不在 state.actors 的人的名字（0dy）：事件臨時生成的人（tmp_*）、借來的人離場後角色被拿掉，引擎描述變更時查不到就露出 id（「親密度（tmp_1_a） +1」）。
   * 名字取自紀錄裡當時的 actor.add 變更（引擎寫進報告的資料）；引擎目前沒有「已離場的人的名字」的查法（見 dev/work/0dy-change-chip-names.md）。
   * 只補 state.actors 沒有的 id（在場的人照引擎）；沒有缺的就原樣回傳。
   */
  function withLeftNames(s: GameState): GameState {
    const gone = leftNamesOf(s)
    const missing = Object.keys(gone).filter((id) => !(id in s.actors))
    if (missing.length === 0) return s
    const stubs: Record<string, Actor> = {}
    for (const id of missing) stubs[id] = { id, name: gone[id]! } as Actor
    return { ...s, actors: { ...stubs, ...s.actors } }
  }
  /** 人的名字：在場的、離場的（紀錄裡當時的名字）、內容裡的固定 NPC；都查不到才原樣 */
  function personName(id: string): string {
    const s = withLeftNames(state.value)
    return s.actors[id]?.name || contentName('npc', id) || id
  }
  let leftNamesMemo: { reports: unknown; n: number; names: Record<string, string> } | null = null
  function leftNamesOf(s: GameState): Record<string, string> {
    const m = leftNamesMemo
    if (m && m.reports === s.reports && m.n === s.reports.length) return m.names
    const names = actorNamesFromReports(s.reports)
    leftNamesMemo = { reports: s.reports, n: s.reports.length, names }
    return names
  }


  // ---- 裝備與背包（EQUIPMENT；dev/work/M1b-ui-gear.md）：全部轉接 features/gear，畫面不自己判斷 ----
  /** 查內容（名字、等級、零件）；顯示用，不是規則 */
  const gearLook: GearLookup = {
    blueprint: (id) => game.k.content.get<BlueprintEntry>('blueprint', id),
    item: (id) => game.k.content.get<ItemEntry>('item', id),
    part: (id) => game.k.content.get<PartEntry>('part', id),
    stackPart: (st) => stackPart(game.k.content, st),
    quickBlock: (id) => quickBlock(game.k, id),
    styleName: (id) => engineStyleName(game.k.content, id) ?? id,
    // 外套扣上時被蓋住的穿著格：引擎的 coveredSlots（M4 收尾修正批；介面不再自己從 styleOf 推）
    covered: () => {
      void state.value
      const pc = game.state.pc
      if (pc === null || !game.state.actors[pc]) return []
      return [...coveredSlots(game.k, game.state, pc)]
    },
  }
  /** 引擎擋下的原因：ChangeError 的訊息前面有「changes[0]（gear.quick）：」，去掉它只留引擎寫的那一句 */
  const reasonOf = (e: unknown): string | null => {
    if (e instanceof ActionBlocked) return playerReason(e.reason)
    if (e instanceof ChangeError) return e.problems.map((p) => p.replace(/^changes\[\d+\]（[^）]*）：/, '')).join('')
    if (e instanceof Error) return e.message
    return null
  }
  const NO_PC = '還沒有主角。'
  /**
   * 問引擎時丟出例外的處理（不把引擎的原因換成介面自己的句子）：引擎擋下（ActionBlocked／ChangeError）時，答案是字串或字串陣列的就用引擎的那一句；
   * 其他例外是引擎的程式錯誤，記到 console 再回 fallback（不悄悄吞掉）。
   */
  function failedAs<T>(e: unknown, fallback: T): T {
    if (e instanceof ActionBlocked || e instanceof ChangeError) {
      const why = reasonOf(e)
      if (why) {
        if (typeof fallback === 'string') return why as T
        if (Array.isArray(fallback) && fallback.length > 0 && fallback.every((x) => typeof x === 'string')) return [why] as T
      }
      return fallback
    }
    console.error(e)
    return fallback
  }
  /** 提交一份裝備的報告；被擋下回傳原因，成功回傳 null */
  function commitGear(make: (pc: string) => Parameters<Game['commit']>[0]): string | null {
    const pcId = game.state.pc
    if (pcId === null) return NO_PC
    try {
      game.commit(make(pcId))
      return null
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return why
    }
  }
  const gearDraft = (action: string, summary: string, changes: Change[]) => ({
    kind: 'system' as const, action, location: structuredClone(game.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary },
  })
  const gear = {
    look: gearLook,
    /** 現在的主角（沒有是 null） */
    get actor(): string | null { void state.value; return game.state.pc },
    /** 戰鬥中或等著選戰敗時整頁唯讀：引擎給的原因；可以動回傳 null */
    lock: (): string | null => { void state.value; return game.blockOf('commit:gear.equip') },
    of: () => { void state.value; return gearOf(game.state, game.state.pc ?? '') },
    inventory: () => { void state.value; return game.state.inventory },
    /** 這一件能不能穿、帶、戴（可以是 null；slot 只給武器用） */
    equipBlock: (what: string, slot?: string, actor?: string): string | null => {
      void state.value
      if (game.state.pc === null) return NO_PC
      return game.blockOf('commit:gear.equip') ?? gearEquipBlock(game.k, game.state, actor ?? game.state.pc, what, slot)
    },
    /** 穿上之後會佔哪幾格（照引擎的報告草稿；穿不上是空的）。畫面用它寫「裝到哪一格」 */
    equipSlots: (what: string, slot?: string): string[] => {
      void state.value
      if (game.state.pc === null) return []
      try {
        return gearEquip(game.k, game.state, game.state.pc, what, slot).changes.filter((c) => c.op === 'gear.slot' && c.item === what).map((c) => c.slot as string)
      } catch {
        return []
      }
    },
    /** 換上、脫下；給 actor 是替夥伴換（引擎的 equip／unequip 收 actor；鎖與原因句是引擎的）。沒給是主角 */
    equip: (what: string, slot?: string, actor?: string): string | null => commitGear((pc) => gearEquip(game.k, game.state, actor ?? pc, what, slot)),
    unequip: (what: string, actor?: string): string | null => commitGear((pc) => gearUnequip(game.k, game.state, actor ?? pc, what)),
    /** 存檔規則「穿著鎖」（state.rules.dressLock；開是事件、任務、打工要求的穿著真的會鎖住）：現在開不開，改它走引擎的 rules 變更 */
    dressLock: (): boolean => { void state.value; return dressRules(game.state).dress_lock },
    setDressLock: (on: boolean): string | null => commitGear(() => gearDraft('gear.dress_lock', on ? '穿著鎖打開了。' : '穿著鎖關掉了。', [dressLockChange(game.state, on)])),
    /** 替這個人換、脫、染現在不行的原因（引擎的 reachBlock：不在隊上、也不和主角同一處；「她不在你身邊。」）；在場是 null。穿著本身仍可看 */
    reach: (actor: string): string | null => { void state.value; return game.state.pc === null ? NO_PC : gearReachBlock(game.k, game.state, actor) },
    /** 這一格現在不能脫的原因（引擎的 unequipBlock：鎖住、被收起來、戰鬥中不能換裝備）；能脫是 null。沒給 actor 是主角 */
    unequipBlock: (slot: string, actor?: string): string | null => {
      void state.value
      const who = actor ?? game.state.pc
      return who ? gearUnequipBlock(game.k, game.state, who, slot) : NO_PC
    },
    /** 整份換掉快取格；放不下、背包不夠時引擎擋下，回傳它的原因 */
    setQuick: (items: Array<{ item: string; qty: number }>): string | null => commitGear((pc) => gearDraft('gear.quick', '整理快取格。', [{ op: 'gear.quick', id: pc, items }])),
    setCoat: (coat: 'open' | 'closed'): string | null => commitGear((pc) => gearDraft('gear.coat', coat === 'closed' ? '外套扣上了。' : '外套敞開了。', [{ op: 'gear.coat', id: pc, coat }])),
    quickCapacity: (): number => { void state.value; return quickCapacity(game.k, game.state, gearOf(game.state, game.state.pc ?? '')) },
    /** 全身的護甲：戰鬥讀的那一個衍生數值（衣物加義體等被動效果；0i8：以前只算衣物，義腿的護甲 +1 沒進來） */
    armor: (): number => { void state.value; return game.state.pc === null ? 0 : game.k.stats.stat(game.state, game.state.pc, 'armor') },
    /** 護甲的來源：衣物自己的（引擎的 armorOf）與義體等額外給的（總數減衣物） */
    armorSplit: (): { worn: number; extra: number } => {
      void state.value
      if (game.state.pc === null) return { worn: 0, extra: 0 }
      const worn = armorOf(game.k, game.state, game.state.pc)
      return { worn, extra: Math.max(0, game.k.stats.stat(game.state, game.state.pc, 'armor') - worn) }
    },
    /** 別人看到的樣子：曝露度、風格（主要的標籤、是不是一致）、風格值、威脅感，與身上的重量和上限（全是引擎的 styleOf 與衍生數值）；沒有主角是 null */
    style: () => {
      void state.value
      const pc = game.state.pc
      if (pc === null || !game.state.actors[pc]) return null
      const info = styleOf(game.k, game.state, pc)
      const stat = (id: string): number => game.k.stats.stat(game.state, pc, id)
      return {
        exposure: stat('exposure'), styleValue: stat('style_value'), main: info.main, mainName: info.main ? (engineStyleName(game.k.content, info.main) ?? info.main) : null, unified: info.unified, tags: info.tags, threat: info.threat,
        load: stat(LOAD_STAT), cap: stat(CAP_STAT), over: gearOverweight(game.k, game.state, pc),
        unifiedMin: gearRules(game.k).unified_min, unifiedBonus: gearRules(game.k).unified_bonus,
      }
    },
    /** 一個人的穿著：每一格的鎖（誰要求、期限、原因句）、疊著的鎖、收納（原本穿的）；引擎的 dressView。沒給 actor 是主角；沒有這個人是 null */
    dress: (actor?: string): DressView | null => {
      void state.value
      const who = actor ?? game.state.pc
      if (!who || !game.state.actors[who]) return null
      return gearDressView(game.k, game.state, who)
    },
    concealment: () => { void state.value; return game.state.pc === null ? { capacity: 0, hidden: [] as string[], shown: [] as string[] } : concealment(game.k, game.state, game.state.pc) },
    scanFinds: (strength: number): string[] => { void state.value; return game.state.pc === null ? [] : scanFinds(game.k, game.state, game.state.pc, strength) },
    /** 一件組好的武器在戰鬥裡的數字；不是武器或找不到是 null */
    weapon: (uid: string) => {
      void state.value
      if (game.state.pc === null) return null
      try {
        return weaponOf(game.k, game.state, game.state.pc, uid)
      } catch {
        return null
      }
    },
    /**
     * 一件東西的詳細性能與功用（0bb；設計圖、物品、零件、甲板、構裝、SKIN 都從這裡查）：規格、被動效果、戰鬥行動、道具用法。
     * 內容與數字是引擎的（武器與護甲的合計是 stockFacts、義體的戰鬥欄位是 readBattle），畫面只排版（lib/itemInfo.ts）。查不到是 null。
     * part 給了就用它（未登錄的內嵌零件不在內容裡）。
     */
    /** 背包裡一件組好的護甲現在的護甲值（引擎的 pieceArmor）；不是護甲是 0 */
    armorOfStack: (stack: ItemStack): number => {
      void state.value
      const bp = game.k.content.get<BlueprintEntry>('blueprint', stack.id)
      return bp?.kind === 'armor' ? pieceArmor(game.k, stack, bp) : 0
    },
    info: (id: string, part?: PartEntry): ItemInfo | null => {
      void state.value
      const c = game.k.content
      const infoNames: InfoNames = {
        attr: (a) => game.k.stats.attrName(a as never), skill: (x) => game.k.stats.skillName(x), status: statusName,
        brand: (b) => infoBrandName(b), content: (kind, cid) => c.get<{ id: string; name?: string }>(kind, cid)?.name, partType: (t) => partTypeName(t),
      }
      try {
        const bp = c.get<BlueprintEntry>('blueprint', id)
        if (bp) {
          // 還沒裝的橋：容量是引擎的 capacityOfProduct（原廠組合；data 不給）與規則表的 cap_min
          const isBridgeBp = bp.kind === 'cyberware' && bp.slot === 'bridge'
          return itemInfoOf({ blueprint: bp, facts: stockFacts(game.k, game.state, id), ...(cyberware.readBattle(bp.battle) ? { battle: cyberware.readBattle(bp.battle)! } : {}), ...(isBridgeBp ? { bridge: cyberware.capacityOfProduct(game.k, id, undefined, cyberware.cyberRules(game.k).cap_min) } : {}) }, infoNames)
        }
        const it = c.get<ItemEntry>('item', id)
        if (it) { const ku = medical.kitUses(game.k, game.state, id) ?? toyUses(game.k, game.state, id); return itemInfoOf({ item: it, ...(ku ? { usesLeft: ku } : {}) }, infoNames) }
        const pt = part ?? c.get<PartEntry>('part', id)
        if (pt) return itemInfoOf({ part: pt }, infoNames)
        for (const kind of ['deck', 'construct', 'skin', 'quickhack'] as const) {
          const o = c.get<{ id: string; name?: string; desc?: string; grade?: number; brand?: string; price?: number; legal?: string }>(kind, id)
          if (!o?.name) continue
          // 快駭程式沒有單值的 grade／price／legal（只有 grades 與逐級陣列）：照商店的 programItem 取最低那一級（0kx-C）
          const low = kind === 'quickhack' ? tradeProgramItem(game.k, id) : undefined
          const grade = low ? low.grade : o.grade ?? 1
          const price = low ? low.price : o.price
          const legal = low ? low.legal : o.legal
          return itemInfoOf({ other: { kind, name: o.name, desc: o.desc ?? '', grade, ...(o.brand ? { brand: o.brand } : {}), ...(price !== undefined ? { price } : {}), ...(legal ? { legal } : {}) } }, infoNames)
        }
      } catch {
        return null
      }
      return null
    },
  }

  // ---- 組裝、拆解、換零件、學設計圖、解剖、染色（CRAFTING 10；dev/work/M4-ui-craft.md）：全部轉接 features/craft、enemies 的解剖與 gear 的染色，畫面不自己判斷 ----
  /** 提交一份引擎做好的草稿並把報告的結果交回去：被擋下回傳 why；成功時 result 是報告的結果、lines 是報告給玩家的句子（畫面照寫，不自己拼） */
  interface Done { why: string | null; result: string; lines: string[] }
  function commitDone(make: () => ReportDraft): Done {
    let draft: ReportDraft
    try {
      draft = make()
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return { why, result: '', lines: [] }
    }
    const why = commitMade(() => draft)
    return { why, result: why ? '' : draft.outcome?.result ?? '', lines: why ? [] : [...(draft.narration?.results ?? [])] }
  }
  /** 背包裡一疊零件的資料：內嵌的零件（未登錄）是那一整筆，內容的零件是 id */
  const refOfStack = (stack: ItemStack): unknown => (stack.data && typeof stack.data.part === 'object' && stack.data.part !== null ? stack.data.part : stack.id)
  const craft = {
    /** 會做的設計圖（照學會的順序） */
    known: () => { void state.value; return craftFx.knownBlueprints(game.k, game.state) },
    /** 這裡有誰可以做（自己動手一直列；站的設施帶 craft 的多一種）；每一種帶現在選它不行的原因 */
    /** 動手的人：主角在前，加上隊上的隊友（引擎的 by 收這幾個人） */
    crew: (): Array<{ id: string; name: string; me: boolean }> => {
      void state.value
      const s = game.state
      const ids = [...new Set([...(s.pc ? [s.pc] : []), ...s.party])]
      return ids.flatMap((id) => (s.actors[id] ? [{ id, name: s.actors[id]!.name, me: id === s.pc }] : []))
    },
    makers: (by?: string): craftFx.MakerOption[] => { void state.value; return craftFx.makers(game.k, game.state, by) },
    /** 站的設施帶 craft 的話：是哪一種、叫什麼（沒有是 null） */
    here: () => { void state.value; return craftFx.craftHere(game.k, game.state) },
    /** 組裝的預覽：每一個數字都是引擎的 */
    preview: (o: craftFx.PreviewOpts): craftFx.AssemblyPreview => { void state.value; return craftFx.assemblyPreview(game.k, game.state, o) },
    assemble: (o: craftFx.AssembleOpts): Done => commitDone(() => craftFx.assembleDraft(game.k, game.state, o)),
    /** 背包裡能拿來組的零件（有零件資料的那幾疊）：key 是指名用的 id 或 uid */
    parts: () => {
      void state.value
      return game.state.inventory.filter((s) => s.qty > 0).flatMap((stack) => {
        const part = stackPart(game.k.content, stack)
        return part ? [{ key: typeof stack.data?.uid === 'string' ? stack.data.uid : stack.id, stack, part }] : []
      })
    },
    /** 這個零件放進這張設計圖的這個槽行不行：原因（一條一句）與是不是超規（引擎的 slotProblems） */
    slotCheck: (bp: string, type: string, stack: ItemStack): { problems: string[]; overspec: boolean } => slotProblems(game.k.content, bp, type, refOfStack(stack)),
    /** 背包裡的成品（id 是設計圖、帶 uid 的那幾疊） */
    products: (): ItemStack[] => { void state.value; return game.state.inventory.filter((s) => s.qty > 0 && typeof s.data?.uid === 'string' && game.k.content.has('blueprint', s.id)) },
    /** 一件成品現在的樣子（零件、數值、品質、怪癖）與目錄價；查不到設計圖是 null */
    detail: (stack: ItemStack) => {
      void state.value
      const info = productOf(game.k.content, stack.id, stack.data)
      return info ? { info, price: productPrice(game.k.content, stack.id, stack.data) } : null
    },
    salvagePreview: (o: craftFx.SalvageOpts): craftFx.SalvagePreview => { void state.value; return craftFx.salvagePreview(game.k, game.state, o) },
    salvage: (o: craftFx.SalvageOpts): Done => commitDone(() => craftFx.salvageDraft(game.k, game.state, o)),
    swapPreview: (o: craftFx.SwapOpts): craftFx.SwapPreview => { void state.value; return craftFx.swapPreview(game.k, game.state, o) },
    swap: (o: craftFx.SwapOpts): Done => commitDone(() => craftFx.swapDraft(game.k, game.state, o)),
    /** 授權書：教哪一張設計圖、會不會了；不是授權書是 null */
    licence: (itemId: string): { teaches: string; name: string; known: boolean } | null => {
      void state.value
      const it = game.k.content.get<craftFx.LicenceItem>('item', itemId)
      if (!it || typeof it.teaches !== 'string') return null
      return { teaches: it.teaches, name: game.k.content.get<BlueprintEntry>('blueprint', it.teaches)?.name ?? it.teaches, known: craftFx.isKnown(game.state, it.teaches) }
    },
    learnBlock: (o: craftFx.LearnOpts): string | null => { void state.value; return craftFx.learnBlock(game.k, game.state, o) },
    learn: (o: craftFx.LearnOpts): Done => commitDone(() => craftFx.learnDraft(game.k, game.state, o)),
    /** 戰後可以解剖的對象（一小時內、一場一次）；沒有是空的 */
    dissectOptions: (by?: string): DissectOption[] => { void state.value; return dissectOptions(game.k, game.state, by) },
    dissect: (target: string, by?: string): Done => commitDone(() => dissectDraft(game.k, game.state, { target, ...(by ? { by } : {}) })),
  }
  /**
   * 站的這個設施提供哪些服務（引擎問設施種類的欄位：clinic／bodywork、vehicle_shop、mech_service、dye）。
   * 這一份取代舊的示意資料裡寫死在設施上的服務清單；沒有引擎入口的（中間人的店）還在示意資料裡。
   */
  const placeServices = {
    list: (): Array<{ id: 'clinic' | 'bodywork' | 'garage' | 'dye'; block: string | null }> => {
      void state.value
      const out: Array<{ id: 'clinic' | 'bodywork' | 'garage' | 'dye'; block: string | null }> = []
      if (game.state.pc === null) return out
      const gate = body.clinicGate()
      if (ask(() => cyberware.clinicHere(game.k, game.state), null)) out.push({ id: 'clinic', block: gate })
      else if (ask(() => bodyworkFx.bodyworkHere(game.k, game.state), null)) out.push({ id: 'bodywork', block: gate })
      if (ask(() => vehFx.shopHere(game.k, game.state), null)) out.push({ id: 'garage', block: null })
      if (ask(() => dyeShopHere(game.k, game.state), false)) out.push({ id: 'dye', block: null })
      return out
    },
  }
  const dye = {
    /** 這一件現在的顏色（染過的，或設計圖的預設；都沒有是空的） */
    colorsOf: (uid: string) => { void state.value; return gearDyeOf(game.k, game.state, uid) },
    /** 店家代染的價錢與時間、自己染的時間（引擎的規則表；只給說明文字用） */
    rules: () => { const r = gearRules(game.k); return { shopPrice: r.dye_shop_price, shopMinutes: r.dye_shop_minutes, selfMinutes: r.dye_self_minutes } },
    shopHere: (): boolean => { void state.value; return dyeShopHere(game.k, game.state) },
    block: (o: DyeOpts): string | null => { void state.value; return gearDyeBlock(game.k, game.state, o) },
    /** 這樣染要付多少現金（引擎的 dyeQuote：價錢與擋下的原因）、花幾分鐘、用掉哪些染料（照引擎的草稿讀）；染不了時 block 是引擎的原因 */
    quote: (o: DyeOpts): { block: string | null; cash: number; minutes: number; uses: Array<{ item: string; qty: number }> } => {
      void state.value
      const q = gearDyeQuote(game.k, game.state, o)
      if (q.block !== null) return { block: q.block, cash: 0, minutes: 0, uses: [] }
      try {
        const changes = gearDyeDraft(game.k, game.state, o).changes as Array<Record<string, unknown>>
        return {
          block: null, cash: q.price,
          minutes: changes.filter((c) => c.op === 'time').reduce((n, c) => n + Number(c.minutes), 0),
          uses: changes.filter((c) => c.op === 'item').map((c) => ({ item: String(c.id), qty: -Number(c.qty) })),
        }
      } catch (e) {
        const why = reasonOf(e)
        if (why === null) throw e
        return { block: why, cash: 0, minutes: 0, uses: [] }
      }
    },
    apply: (o: DyeOpts): Done => commitDone(() => gearDyeDraft(game.k, game.state, o)),
  }

  // ---- 技能與橋（SKILLS 1.3、1.4；dev/work/M1b-ui-skills.md）：全部轉接 features/abilities，畫面不自己判斷 ----
  const skills = {
    /** 內容裡的路數與技能（照內容登錄表的順序） */
    paths: (): PathEntry[] => game.k.content.list<PathEntry>('path'),
    abilities: (): AbilityEntry[] => game.k.content.list<AbilityEntry>('ability'),
    /** 歷練點、學會的、裝著的、每棵樹累計花的（沒有主角是空的）；who 是名冊上的夥伴（引擎的 abilityView：路數本來就會的也算學會），沒給是主角 */
    mine: (who?: string) => { void state.value; return abilityView(game.k, game.state, who ?? game.state.pc ?? '') },
    /** 這棵樹開到第幾階（引擎算） */
    tierOf: (path: string, who?: string): number => { void state.value; return treeTier(game.k, game.state, who ?? game.state.pc ?? '', path) },
    /** 夥伴身上的每一條路數、職能、現在到幾階（花歷練點升上去的也算） */
    pathsOf: (who: string): Array<{ path: string; slot: string; tier: number }> => { void state.value; return pathRows(game.state, who).map((p) => ({ path: p.path, slot: pathSlot(game.state, who, p.path)?.slot ?? '', tier: treeTier(game.k, game.state, who, p.path) })) },
    /** 名冊上的夥伴的技能樹（AbilityTreeView 的來源）：只列他的職能，花他自己的歷練點；每棵樹最多到幾階、學一個要花幾點、擋下的原因都是引擎的 */
    sourceOf: (who: string): AbilitySource => ({
      paths: () => { void state.value; return skills.paths().filter((p) => pathSlot(game.state, who, p.id) !== undefined) },
      abilities: () => skills.abilities(),
      mine: () => skills.mine(who),
      tierOf: (path) => skills.tierOf(path, who),
      tierMax: (path) => pathSlot(game.state, who, path)?.max ?? TREE_XP.length,
      treeXp: TREE_XP,
      resonanceOn: (path, tier) => skills.resonanceOn(path, tier, who),
      lock: () => null,
      costOf: (ab) => { void state.value; return learnCost(game.state, who, ab) },
      learnBlock: (id) => skills.learnBlock(id, who),
      learn: (id) => skills.learn(id, who),
    }),
    treeXp: TREE_XP,
    /** 這棵樹第 tier 階的共鳴現在生效嗎（引擎算：樹階到了、而且裝著這棵樹的招牌） */
    resonanceOn: (path: string, tier: number, who?: string): boolean => { void state.value; return resonanceOn(game.k, game.state, who ?? game.state.pc ?? '', path, tier) },
    /** 「要帶著……」的受詞（引擎的 statusSelectorPhrase：種類寫「任何一種控制類的狀態」，記號 tag:<字> 列出帶著它的狀態名） */
    statusPhrase: (sels: readonly string[]): string => statusSelectorPhrase(game.k.content, sels),
    /** 戰鬥中或等著選戰敗時整頁唯讀：引擎給的原因；可以動回傳 null */
    lock: (): string | null => { void state.value; return game.blockOf('commit:ability.equip') },
    /** 現在學不學得到：先看整頁的鎖，再問引擎；可以學是 null。who 是名冊上的夥伴，沒給是主角 */
    learnBlock: (id: string, who?: string): string | null => {
      void state.value
      if (game.state.pc === null) return NO_PC
      return game.blockOf('commit:ability.learn') ?? abilityLearnBlock(game.k, game.state, who ?? game.state.pc, id)
    },
    learn: (id: string, who?: string): string | null => commitGear((pc) => abilityLearn(game.k, game.state, who ?? pc, id)),
    // ---- 基本功升級與洗點（CORE_RULES 7.2 節；features/abilities 的 train）：歷練點、花多少、能不能、原因都是引擎的；基本功的 who 是名冊上的夥伴（花他自己的歷練點），沒給是主角 ----
    /** 這項基本功現在幾級 */
    basicLevel: (skill: string, who?: string): number => { void state.value; return game.state.actors[who ?? game.state.pc ?? '']?.skills[skill] ?? 0 },
    /** 升到下一級要花幾點歷練點（引擎的 skillUpCost） */
    basicCost: (skill: string, who?: string): number => { void state.value; return skillUpCost(game.k, game.state.actors[who ?? game.state.pc ?? '']?.skills[skill] ?? 0) },
    /** 現在升不升得了：引擎的原因（5、6 級要有人教也是引擎那一句）；可以升是 null */
    basicBlock: (skill: string, who?: string): string | null => {
      void state.value
      if (game.state.pc === null) return NO_PC
      return game.blockOf(`commit:${SKILL_UP_ACTION}`) ?? skillUpBlock(game.k, game.state, who ?? game.state.pc, skill)
    },
    /** 升一級（花歷練點、基本功 +1）；擋下就回傳原因 */
    basicUp: (skill: string, who?: string): string | null => commitGear((pc) => skillUpDraft(game.k, game.state, who ?? pc, skill)),
    /** 洗點的報價（洗哪些、退多少歷練點、付多少錢、休養多久）；沒有主角是 null */
    respecQuote: (path?: string) => { void state.value; return game.state.pc === null ? null : respecQuote(game.k, game.state, game.state.pc, path !== undefined ? { path } : {}) },
    /** 現在洗不洗得了（要在調校診所）：引擎的原因；可以洗是 null */
    respecBlock: (path?: string): string | null => {
      void state.value
      if (game.state.pc === null) return NO_PC
      return game.blockOf(`commit:${RESPEC_ACTION}`) ?? respecBlock(game.k, game.state, game.state.pc, path !== undefined ? { path } : {})
    },
    respec: (path?: string): string | null => commitGear((pc) => respecDraft(game.k, game.state, pc, path !== undefined ? { path } : {})),
    /** 橋四類的容量（used 是裝著的，max 是橋） */
    capacity: () => { void state.value; return capacityOf(game.k, game.state, game.state.pc ?? '') },
    /** 整份換掉裝著的清單；引擎擋下就回傳原因（狀態不動） */
    /** 現在換不換得了配置（要在住處或調校診所、不在副本）：引擎的原因，可以換是 null */
    loadoutBlock: (): string | null => { void state.value; return game.state.pc === null ? NO_PC : game.blockOf('commit:ability.loadout') ?? abilityLoadoutBlock(game.k, game.state, game.state.pc) },
    /** 換一次配置要花幾分鐘（引擎的衍生數值 loadout_minutes）；沒有主角是 0 */
    loadoutMinutes: (): number => { void state.value; return game.state.pc === null ? 0 : loadoutMinutes(game.k, game.state, game.state.pc) },
    /** 套用一整組（引擎的 applyLoadout：花半小時、地點與容量由引擎檢查）；擋下時回傳原因 */
    equip: (ids: string[]): string | null => commitGear((pc) => applyLoadout(game.k, game.state, pc, ids)),
  }

  // ---- 城市、搭車、事件視窗、掃橋（M2-ui-world）：全部轉接 features/world、transit、director、security，畫面不自己判斷 ----
  /**
   * 留著等引擎放行的草稿：只有「同一個動作的前一份已經提交、後面那份被擋下」才留（例：計程車出發之後事件開了，抵達先等）。
   * 整個動作被引擎擋下（refused）的草稿不留：引擎沒做、狀態不變，之後也不會自己生效。
   * make 在放行的時候才呼叫，照當下的狀態重做；做不出來（引擎擋下）就丟掉。
   */
  interface Queued { action: string; make: () => ReportDraft }
  const queued: Queued[] = []
  /** 開新局、讀檔、回退、回到階段開始、重來戰鬥：狀態換了，留著的草稿都是舊的，全部丟掉 */
  const clearQueued = (): void => { queued.length = 0; clearMemos() }
  /** run，提交時丟出來的例外也換成 refused 與一句話（fix-v017）：畫面按下去是「等結果、不是 applied 就提示原因」，例外往外丟的話那顆鈕就像沒反應。引擎的錯記到 console。 */
  async function runDraft(f: Parameters<typeof run>[0]): Promise<ActOutcome> {
    try {
      return await run(f)
    } catch (e) {
      if (e instanceof ActionBlocked || e instanceof ChangeError) return { status: 'refused', reason: reasonOf(e) ?? STEP_BROKEN, reports: [] }
      console.error(e)
      return { status: 'refused', reason: STEP_BROKEN, reports: [] }
    }
  }
  /**
   * 把一份（或幾份）報告草稿交給引擎提交（走 commitNarrated：AI 關著就是一般的提交）。草稿做不出來（被擋下）回傳原因。
   * remake(i)：第 i 份草稿（i ≥ 1）若要留著等放行，放行時用它照當下狀態重做；沒給就用原來那一份。
   */
  async function commitDrafts(make: () => ReportDraft | ReportDraft[], label?: string, remake?: (i: number) => ReportDraft, extra?: { direction?: string }): Promise<ActOutcome> {
    let drafts: ReportDraft[]
    try {
      const made = make()
      drafts = Array.isArray(made) ? made : [made]
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return { status: 'refused', reason: why, reports: [] }
    }
    let last: ActOutcome = { status: 'applied', reports: [] }
    const all: Report[] = []
    for (const [i, d] of drafts.entries()) {
      const r = await runDraft(() => game.commitNarrated(d, { mode: 'new', ...(label ? { label } : {}), ...(extra?.direction ? { direction: extra.direction } : {}) }))
      last = r
      all.push(...r.reports)
      if (r.status !== 'applied') {
        // 前面的已經提交了、這一份被擋下（例：出發之後事件開了）：留著，等引擎放行再提交（計程車的抵達）。第一份就被擋下的不留。
        if (i > 0) for (let j = i; j < drafts.length; j++) queued.push({ action: drafts[j]!.action ?? '', make: remake ? () => remake(j) : () => drafts[j]! })
        return { ...r, reports: all }
      }
    }
    return { ...last, reports: all }
  }
  /** 引擎放行了就把留著的草稿提交掉（事件做完之後呼叫） */
  async function drainQueued(): Promise<void> {
    while (queued.length > 0 && game.blockOf(`commit:${queued[0]!.action}`) === null) {
      const q = queued.shift()!
      let d: ReportDraft
      try { d = q.make() } catch (e) { if (reasonOf(e) === null) throw e; continue }
      await run(() => game.commitNarrated(d, { mode: 'new' }))
    }
  }
  /** 計程車抵達那一份，照現在的狀態重做（引擎的 taxiArrival；只做抵達，不問付不付得起）。 */
  const taxiArrival = (to: string): ReportDraft => transitTaxiArrival(game.k, game.state, to)

  const world = {
    /** 現在在哪一區哪一塊、出口與設施（引擎的 worldView） */
    view: byState((): WorldView => worldView(game.k, game.state)),
    /** 區與街區怎麼連（城市地圖用） */
    graph: (): CityGraph => { void state.value; return cityGraph(game.k) },
    /** 指路的目的地（lib/wayView）；沒選是 null。只記著要去哪，不走路 */
    destination: (): Destination | null => destination.value,
    setDestination: (d: Destination | null): void => { destination.value = d },
    /** 往一塊街區怎麼走（引擎的 routeToBlock；純讀）：下一塊、要過幾個出口；街區不存在是 null */
    routeTo: (block: string): RouteView | null => { void state.value; return routeToBlock(game.k, game.state, block) },
    /** 區域地圖：這一區的街區、設施、要地入口與連接（0dt） */
    region: (district?: string) => { void state.value; return worldRegion(game.k, game.state, district) },
    /** 內容的原始資料（區、街區的名字與內容多給的欄位；顯示用，不是規則） */
    entry: <T extends object>(kind: string, id: string): T | undefined => game.k.content.get<T & { id: string }>(kind, id),
    /** 現在這一塊的格子：看過的格子、站的位置、這一格能做的事、四個方向走不走得過去 */
    grid: gridNow,
    /** 一塊街區裡的店與設施（城市地圖右欄用；0go-3）：名字、種類名、營業時間的字（帶鐘點）、現在開不開（open：只看營業時間）、沒開的原因（reason：區域狀態那一句，其次打烊那一句，都是引擎的；開著是 null）。純讀引擎的 facilityHours／facilityOpen／hoursText／facilityShut；沒有這塊街區或沒有設施是 [] */
    blockPlaces: (blockId: string): Array<{ marker: string; name: string; type: string; typeName: string; hours: string; open: boolean; reason: string | null }> => {
      void state.value
      const b = game.k.content.get<{ id: string; facilities?: Record<string, FacilityDef> }>('block', blockId)
      const list = b && typeof b.facilities === 'object' && b.facilities !== null ? b.facilities : {}
      return Object.entries(list).map(([marker, f]) => {
        const hours = hoursShown(hoursText(facilityHours(game.k, f), game.k.timeRules))
        const open = facilityOpen(game.k, game.state, f)
        return {
          marker, name: f.name, type: f.type,
          typeName: game.k.content.get<{ id: string; name?: string }>('facility_type', f.type)?.name ?? f.type,
          hours, open, reason: facilityShut(game.k, game.state, blockId, marker) ?? (open ? null : `${f.name}${closedReason(hours)}`),
        }
      })
    },
    /** 現在站的這一張圖的地圖定義 id 與層（任務標記的 at 用的是地圖定義的 id，gridView.map 是這一局的實例 id，不能直接比）；不在格子上是 null */
    mapKey: (): { map: string; sheet: string } | null => {
      void state.value
      const h = gridHere(game.k, game.state)
      return h ? { map: h.map.id, sheet: h.at.sheet } : null
    },
    /** 把人帶到一塊街區（報告 world.arrive）。測試與還沒有出口的畫面用；平常是走到出口那一格。 */
    arrive: (block: string, at?: string) => commitDrafts(() => worldArrive(game.k, game.state, block, at)),
    /** 站在有小地圖的 F（門）上進店（引擎的 world.enter）；不在門上、打烊回 refused 與引擎的原因，狀態不動 */
    enter: (): Promise<ActOutcome> => commitDrafts(() => enterFacility(game.k, game.state)),
    /** 站在店裡的門口出店（引擎的 world.leave）；不在店裡回 refused（「你不在店裡。」） */
    leave: (): Promise<ActOutcome> => commitDrafts(() => leaveFacility(game.k, game.state)),
    /**
     * 站在出口那一格上「前往」（引擎在這一格列的 world.go，GO_USE）：引擎的 goExit（和走上出口那一步一樣花一格時間；0lm-乙）。
     * 不在出口上、出口封著回 refused 與引擎的原因，狀態不動。
     */
    go(): Promise<ActOutcome> {
      return commitDrafts(() => goExit(game.k, game.state))
    },
    /** 一區現在的區域狀態（DOWNTIME 6.3 節；引擎的 districtStateView）；沒寫區是現在這一區。剩多久的字是引擎寫好的 */
    districtStates: (district?: string): DistrictStateViewData => { void state.value; return districtStateView(game.k, game.state, district) },
    /**
     * 城市的大事（預告中、進行中；0cs-1D；引擎的 cityEventsView）：名字、那一句話、階段與剩幾天都是引擎給的，
     * 這裡只把區的代號換成名字、把天數寫成一句話（「還有 3 天開始」「剩 2 天結束」）。沒有大事是空陣列。
     */
    cityEvents: (): CityEventRow[] => {
      void state.value
      return cityEventsView(game.k, game.state).map((e) => ({
        id: e.id, name: e.name, text: e.text, phase: e.phase, daysLeft: e.days_left,
        leftText: e.phase === 'soon' ? (e.days_left <= 0 ? '今天開始' : `還有 ${e.days_left} 天開始`) : (e.days_left <= 0 ? '今天結束' : `剩 ${e.days_left} 天結束`),
        districts: e.districts.map((d) => game.k.content.get<{ id: string; name?: string }>('district', d)?.name ?? d),
        districtIds: [...e.districts],
        // 這件大事開出哪幾種區域狀態（內容的 states；顯示「祭典是因為新年參拜」用，只讀不算）
        stateIds: (game.k.content.get<{ id: string; states?: Array<{ state?: string }> }>('city_event', e.id)?.states ?? []).map((r) => r.state ?? '').filter((x) => x !== ''),
      }))
    },
    /**
     * 這一區的某個區域狀態是哪件進行中的大事帶來的（0js-B）：引擎的狀態列只記 source 'city'，沒有記是哪一件；
     * 這裡照大事內容的 states 與 districts 對：進行中、同一種狀態、同一區的那一件的名字。對不上（不是大事帶來的）是 null。
     */
    stateWhy: (stateId: string, source: string, district: string): string | null => {
      if (source !== 'city') return null
      const hit = world.cityEvents().find((c) => c.phase === 'on' && c.stateIds.includes(stateId) && c.districtIds.includes(district))
      return hit ? `因為「${hit.name}」。` : null
    },
    /** 每一區現在的區域狀態（城市地圖用；引擎的 cityStateView） */
    cityStates: (): DistrictStateViewData[] => { void state.value; return cityStateView(game.k, game.state) },
    /** 腳下的出口（worldView 的 exits 裡位置等於站的這一格的那一個）；不在出口上是 undefined */
    exitUnderfoot() {
      const view = worldView(game.k, game.state)
      const at = game.gridView()?.at
      return at ? view.exits.find(x => x.at !== null && x.at[0] === at[0] && x.at[1] === at[1]) : undefined
    },
    /** 封住的橋：站在出口上付錢過（引擎的 payBridge；價與帳戶或現金、擋下的原因都是引擎的，DOWNTIME 6.2 節） */
    pay(how: 'cash' | 'cred'): Promise<ActOutcome> {
      const exit = world.exitUnderfoot()
      if (!exit) return Promise.resolve({ status: 'refused', reason: '這一格不是出口。', reports: [] })
      return commitDrafts(() => payBridge(game.k, game.state, exit.marker, how))
    },
    /** 封住的橋：硬闖（引擎的 forceBridge；威嚇或交涉，DC 與結果是引擎的） */
    force(skill: 'intimidate' | 'negotiate'): Promise<ActOutcome> {
      const exit = world.exitUnderfoot()
      if (!exit) return Promise.resolve({ status: 'refused', reason: '這一格不是出口。', reports: [] })
      return commitDrafts(() => forceBridge(game.k, game.state, exit.marker, skill))
    },
    /** 「走過去」：走到那一格旁邊要走到哪一格、幾步（引擎的 approachOf；已經相鄰是 0 步，走不到或不在格子圖上是 null）。附近的人自己帶 approach，這裡給別的畫面問一格用 */
    approach: (at: [number, number]): { to: [number, number]; steps: number } | null => { void state.value; return approachOf(game.k, game.state, at) },
    /** 走：一個方向（一格）或一個目的地（照最短路走，遇到事情就停）。被擋下回傳引擎的原因。 */
    walk(to: GridDir | [number, number]): { ok: boolean; reason?: string } {
      const seen = refreshed
      const r = game.gridMove(to)
      // 走路不經過 run()：任務鏈列的步驟複本與狀態在這裡同步（換鏈時拿舊步驟問新鏈的 U28 由 run() 的同步段處理，這裡不換鏈）。
      // 走成了的那一步引擎提交完就通知過（onCommit 已經 refresh；之後補上的正文、指南記號也各自通知），不再整份狀態複製第二遍（0bh）；被擋下的沒有提交，照舊刷新（狀態沒變，不算走路以外的變動）
      if (refreshed === seen) refresh(r.status === 'refused')
      if (r.status === 'refused') return { ok: false, reason: r.reason ? playerReason(r.reason) : '現在走不了。' }
      return { ok: true }
    },
  }

  // ---- 子網（M3-ui-subnet）：全部轉接 features/netrun 與核心的格子；畫面不自己判斷（巡邏、陷阱、追蹤度、能不能做都是引擎的） ----
  /** 這一層看過的標記（名字、位置、種類、處理過了沒有）與視野半徑：畫面用它畫節點的圖示與打勾；沒看過的格子不給 */
  interface NetMarker { id: string; name: string; mark: string; kind: string; at: [number, number]; used: boolean }
  /** 引擎的標記視圖 → 畫面的一列（只換座標的寫法；名字、種類、處理過了沒有照引擎的） */
  const markerRowOf = (m: { id: string; mark: string; at: { x: number; y: number }; name?: string; used: boolean; kind: string }): NetMarker => ({ id: m.id, name: m.name ?? '', mark: m.mark, kind: m.kind, at: [m.at.x, m.at.y], used: m.used })
  /** scan：這一層所有標記（含沒看過的），只給測試與除錯對位用；畫面不讀它（任務標記的位置是引擎給的 at、格子的標記讀視圖的 markers） */
  interface NetSheet { sight: number; visible: Set<string>; markers: NetMarker[]; scan: Array<{ id: string; mark: string; at: [number, number] }> }
  const net = {
    /** 現在這一趟的畫面資料（引擎的 netrunView）；沒有在網內是 null */
    view: (): NetrunView | null => { void state.value; return netrunView(game.k, game.state) },
    /** 這一層的格子（看過的、站的位置）：和街區圖同一份 gridView */
    grid: gridNow,
    /** 這一層看過的標記與現在看得到的格子（視野半徑與看穿是引擎的） */
    sheet: (): NetSheet | null => {
      void state.value
      const h = gridHere(game.k, game.state)
      if (!h) return null
      const sight = sightOf(h.sheet.def)
      // 名字、種類、處理過了沒有：全是引擎視圖的欄位（netrunView().markers；沒有在竄網的一趟，例如群落，問 sites 的 markersOfSheet）；沒看過的（kind 是 unknown）不給
      const view = (netrunView(game.k, game.state)?.markers ?? sitesFx.markersOfSheet(h.sheet.def, h.sheetState.seen, h.sheetState.cells, h.sheet))
      const markers = view.filter((m) => m.kind !== 'unknown').map(markerRowOf)
      const visible = new Set<string>()
      for (const key of h.sheet.visibleFrom({ x: h.at.x, y: h.at.y }, sight)) visible.add(key)
      return { sight, visible, markers, scan: sitesFx.markersScan(h.sheet.def).map((m) => ({ id: m.id, mark: m.mark, at: [m.at[0], m.at[1]] as [number, number] })) }
    },
    /** 這一層的任務標記（固定子網：引擎的 questMarkers，place 是 { net, floor }；不是固定子網的一趟沒有） */
    markers: (): questFx.QuestMarker[] => {
      void state.value
      const p = placeOf(game.state)
      return p && p.where === 'net' ? questFx.questMarkers(game.k, game.state, { net: p.id, floor: p.sheet }) : []
    },
    /** 隊員的化身：感載、餘韻與同步檔位上限（引擎的衍生數值與規則） */
    party: (): Array<{ id: string; name: string; load: [number, number]; afterglow: number; syncCap: string; me: boolean }> => {
      void state.value
      const rule = syncRuleOf(game.k.content)
      // 進網的隊員（引擎的 netrunView.party）：委託的內海面只帶選去的人，不是整個 state.party（0in）
      return (netrunView(game.k, game.state)?.party ?? game.state.party).flatMap((id) => {
        const a = game.state.actors[id]
        if (!a) return []
        const cap = rule.gears[syncCapOf(game.k, game.state, id)]
        return [{ id, name: a.name, load: [a.load, statOf(id, 'load_cap', Math.max(1, a.load))] as [number, number], afterglow: a.afterglow, syncCap: cap?.name ?? '', me: id === game.state.pc }]
      })
    },
    /** 走（一個方向或一個目的地，照最短路走，遇到事情就停）；被擋下回傳引擎的原因 */
    walk: (to: GridDir | [number, number]): { ok: boolean; reason?: string } => world.walk(to),
    /** 做一件事：id 是引擎列的（fight、sneak、rest、descend、pass、download、crack、wipe……），at 是站在旁邊的遭遇節點的 id */
    use: (id: string, at?: string): Promise<ActOutcome> => commitDrafts(() => netUseNode(game.k, game.state, id, at)),
    descend: (): Promise<ActOutcome> => commitDrafts(() => netDescend(game.k, game.state)),
    logout: (): Promise<ActOutcome> => commitDrafts(() => netLogout(game.k, game.state)),
    /** 開一趟（測試與示範用；平常是委託副本的內海面與自己潛進去的入口開的）：引擎擋下回傳原因，開成回傳 null */
    begin(setup: unknown, kind: 'netrun' | 'face.net' = 'netrun', origin: { by: string; ref?: string; ext?: Record<string, unknown> } = { by: 'ui' }): string | null {
      try {
        game.launch(kind, setup, origin)
        refresh()
        return null
      } catch (e) {
        const w = reasonOf(e)
        if (w === null) throw e
        return w
      }
    },
  }

  // ---- 要地與任務區域（M6-ui-sites）：全部轉接 features/sites 與核心的格子；看得到哪幾格、陷阱的 DC、藏貨、重擺、任務標記的位置都是引擎的，畫面只讀 ----
  /** 這一層看過的標記（含處理過了沒有）與現在看得到的格子；視野半徑是引擎 gridView 的 sight（地圖預設與光線的回答） */
  type SiteMarkerRow = NetMarker
  interface SiteSheet { sight: number; visible: Set<string>; markers: SiteMarkerRow[]; scan: Array<{ id: string; mark: string; at: [number, number] }> }
  /** 任務標記問引擎的 place：要地、任務區域、固定子網都只寫那一處與站的這一層（block 還是門外的街區，不給） */
  const placeQuery = (): { site?: string; area?: string; net?: string; floor: string } | null => {
    const p = placeOf(game.state)
    if (!p) return null
    return { [p.where]: p.id, floor: p.sheet } as { site?: string; area?: string; net?: string; floor: string }
  }
  const sites = {
    /** 在要地裡：地點、第幾層、入口（引擎的 siteView）；不在是 null */
    site: (): SiteView | null => { void state.value; return sitesFx.siteView(game.k, game.state) },
    /** 警報還剩幾分鐘增援到（引擎的 alarmLeft）；沒有進行中的警報是 null */
    alarmLeft: (): number | null => { void state.value; return sitesAlarmLeft(game.state) },
    /** 在任務區域裡：區、第幾層、光線、視野、刷新、還沒處理的遭遇與藏貨（引擎的 areaView）；不在是 null */
    area: (): AreaView | null => { void state.value; return sitesFx.areaView(game.k, game.state) },
    /** 這一層的格子（看過的、站的位置、這一格能做的事）；不在要地或任務區域是 null */
    grid: (): GridView | null => {
      void state.value
      return sitesFx.siteView(game.k, game.state) || sitesFx.areaView(game.k, game.state) ? gridNow() : null
    },
    /** 這一層看過的標記與現在看得到的格子 */
    sheet: (): SiteSheet | null => {
      void state.value
      const h = gridHere(game.k, game.state)
      if (!h) return null
      const sight = gridNow()?.sight ?? sightOf(h.sheet.def)
      // 標記：引擎的 siteView／areaView 的 markers（name、kind、used 都是它的）；沒看過的（kind 是 unknown）不給
      const list = (sitesFx.siteView(game.k, game.state) ?? sitesFx.areaView(game.k, game.state))?.markers ?? sitesFx.markersOfSheet(h.sheet.def, h.sheetState.seen, h.sheetState.cells, h.sheet)
      const markers = list.filter((m) => m.kind !== 'unknown').map(markerRowOf)
      const visible = new Set<string>()
      for (const key of h.sheet.visibleFrom({ x: h.at.x, y: h.at.y }, sight)) visible.add(key)
      return { sight, visible, markers, scan: sitesFx.markersScan(h.sheet.def).map((m) => ({ id: m.id, mark: m.mark, at: [m.at[0], m.at[1]] as [number, number] })) }
    },
    /** 走（一個方向或一個目的地）；被擋下回傳引擎的原因 */
    walk: (to: GridDir | [number, number]): { ok: boolean; reason?: string } => world.walk(to),
    /** 做這一格列的事（sites.enter／leave／cross／area／exit／loot／rest）：引擎的 useHere；被擋下回傳引擎的原因 */
    use: (id: string): Promise<ActOutcome> => commitDrafts(() => sitesFx.sitesFeature.useHere(game.k, game.state, id)),
    /** 站在街上某個設施時，這裡的要地入口與灰掉的原因 */
    entries: (): sitesFx.SiteEntryRow[] => { void state.value; return sitesFx.siteEntries(game.k, game.state) },
    /** 這一層的任務標記（引擎的 questMarkers；位置是它的 at） */
    markers: (): questFx.QuestMarker[] => {
      void state.value
      const q = placeQuery()
      return q ? questFx.questMarkers(game.k, game.state, q) : []
    },
  }

  // ---- 牆外（M6-ui-outside）：全部轉接 features/wreck、deep、colony；沉溺、DC、成功率、門開不開、三選一灰不灰都是引擎的 view，畫面只讀 ----
  /** 暗礁：水道圖、過礁的一段一段與事件的選擇（引擎的 reefView）；開始過礁要在潛入中站在水道口 */
  const reef = {
    view: (): ReefView => { void state.value; return reefView(game.k, game.state) },
    buy: (): Promise<ActOutcome> => commitDrafts(() => reefBuyDraft(game.k, game.state)),
    /** 開始過礁（活動 reef）：引擎擋下回傳原因 */
    start(): string | null {
      try {
        game.launch('reef', {}, { by: 'ui' })
        refresh()
        return null
      } catch (e) {
        const w = reasonOf(e)
        if (w === null) throw e
        return w
      }
    },
    leg: (o: ReefLegOpts): Promise<ActOutcome> => commitDrafts(() => reefLegDraft(game.k, game.state, o)),
    choose: (choice: ReefChoice, item?: string): Promise<ActOutcome> => commitDrafts(() => reefChooseDraft(game.k, game.state, { choice, ...(item ? { item } : {}) })),
  }
  /** 沉船帶：抬頭的資料（錨點、大件、接縫）；穿過接縫與走回程是格子上的事（wreck.seam、wreck.back） */
  const wreck = {
    view: (): WreckView | null => { void state.value; return wreckView(game.k, game.state) },
    use: (id: string): Promise<ActOutcome> => commitDrafts(() => useWreck(game.k, game.state, id)),
  }
  /** 深海：抬頭、三選一（deep.surface／current／colony／ferry）、浮點、換回與 SKIN 店的重設 */
  const deep = {
    view: (): DeepView => { void state.value; return deepView(game.k, game.state) },
    use: (id: string): Promise<ActOutcome> => commitDrafts(() => useDeep(game.k, game.state, id)),
    changeBackBlock: (): string | null => { void state.value; return deepChangeBackBlock(game.state, game.k) },
    changeBack: (): Promise<ActOutcome> => commitDrafts(() => deepChangeBackDraft(game.state, game.k)),
    resetShapeBlock: (): string | null => { void state.value; return deepResetShapeBlock(game.k, game.state) },
    resetShape: (): Promise<ActOutcome> => commitDrafts(() => deepResetShapeDraft(game.k, game.state)),
  }
  /** 群落與渡口：地圖照核心的格子（net.grid／net.sheet 同一份），這一格能做的事是 gridView.here.uses */
  const colony = {
    view: (): ColonyView | null => { void state.value; return colonyView(game.k, game.state) },
    /** at 是站在旁邊的人（流竄 AI）的標記 id（附近的人的 ref）：搭話是 colony.talk 加 at，id 不帶流竄 AI 的名字 */
    use: (id: string, at?: string): Promise<ActOutcome> => commitDrafts(() => colonyFeature.useHere(game.k, game.state, id, at)),
  }
  /**
   * 永晝園（M6-ui-evergleam）：全部轉接 features/evergleam；層、園區的給與取、帳、出口鈴、沉溺、能不能做與原因都是引擎的 view 與格子上的 uses，畫面只讀。
   * 進園（evergleam.enter:<園區>）、留一會兒、結帳、敲出口鈴都是格子上的事（gridView.here.uses），做事走 use。
   */
  const evergleam = {
    view: (): EvergleamView => { void state.value; return evergleamView(game.k, game.state) },
    use: (id: string): Promise<ActOutcome> => commitDrafts(() => evergleamFeature.useHere(game.k, game.state, id)),
    /** 散場結算（最近一份 evergleam.end／evergleam.close 報告的 data）；沒有要看的是 null。按「好」就是 dismissSettled */
    settled: (): EvergleamSettleData | null => evSettled.value,
    dismissSettled: (): void => { evSettled.value = null },
    /** 留一會兒的規則數字（沉溺加幾、清不清負面狀況）：引擎的規則表，畫面只排字 */
    stayRule: (): { sink: number; tendency: number } => { void state.value; const r = evergleamRules(game.k).stay; return { sink: r.sink, tendency: r.tendency } },
  }
  /**
   * 牆外現在有哪一件事要在牆外的頁面上看（只問引擎的 view，不判斷規則）：過礁中、深海海域走完等著三選一、在群落裡。
   * 在網內的一趟裡（子網頁）不算：子網頁自己顯示。
   */
  const outside = {
    where: (): 'reef' | 'deep' | 'colony' | null => {
      void state.value
      if (netrunView(game.k, game.state)) return null
      if (reefView(game.k, game.state).passage) return 'reef'
      if (colonyView(game.k, game.state)) return 'colony'
      const d = deepView(game.k, game.state)
      return d.active && d.pending ? 'deep' : null
    },
  }

  // ---- 潛入與登出（M3-ui-dive）：全部轉接 features/dive 與 features/maze；費用、能不能去、評價、押金都是引擎的 ----
  const dive = {
    options: (): DiveOptions => { void state.value; return diveOptions(game.k, game.state) },
    view: byState((): DiveView => passivesNow()(() => diveView(game.k, game.state))),
    /** 潛入（付費、租甲板、記下身體在哪）；被擋下回傳引擎的原因 */
    enter: (): Promise<ActOutcome> => commitDrafts(() => diveEnter(game.k, game.state), '潛入'),
    /** 選一個去處（自己去挖的子網、街區……） */
    go: (siteId: string): Promise<ActOutcome> => commitDrafts(() => diveGo(game.k, game.state, siteId), '前往'),
    /** 登出：回到身體的位置、收回租的甲板、退押金 */
    exit: (): Promise<ActOutcome> => commitDrafts(() => diveExit(game.k, game.state), '登出'),
    /** 留著的那座子網（自己去挖的，七天內再進去是同一張圖）上次離開的時間（總分鐘）與現在的差幾天；沒有留著的是 null */
    kept(site: string): { daysAgo: number; trace: number; located: boolean } | null {
      void state.value
      const inst = keptOf(game.state, site)
      const left = inst ? netExt(game.state, inst.id)?.left : undefined
      if (!left) return null
      return { daysAgo: Math.floor((toMinutes(game.state.time) - left.at) / 1440), trace: left.trace, located: left.located === true }
    },
    /** 上一趟離開的帳；看過就清掉 */
    lastEnd: (): EndRecord | null => lastEnd.value,
    clearEnd: (): void => { lastEnd.value = null },
  }
  // 迷宮館（報名、機關與寶箱、這一趟的回合數與預估的評價）
  const maze = {
    brackets: (): BracketRow[] => { void state.value; return mazeBrackets(game.k, game.state) },
    view: (): MazeView | null => { void state.value; return mazeView(game.k, game.state) },
    enter: (bracket: string, grade?: number): Promise<ActOutcome> => commitDrafts(() => mazeEnter(game.k, game.state, bracket, grade !== undefined ? { grade } : {}), '報名'),
    /** 開寶箱或解機關：id 是引擎列的（open、solve:<辦法>），at 是機關或寶箱的標記 */
    use: (id: string, at?: string): Promise<ActOutcome> => commitDrafts(() => useMaze(game.k, game.state, id, at), '迷宮館'),
  }

  const transit = {
    /** 城市地圖的路網：線別、站、步行（0dt） */
    network: () => { void state.value; return transitNetwork(game.k, game.state, worldStateOf(game.state).visited) },
    /** 兩站之間怎麼走（0dt 查路線） */
    route: (from: string, to: string) => { void state.value; return transitRoute(game.k, game.state, from, to) },
    view: byState((): TransitView => transitView(game.k, game.state)),
    /** 只問「現在在不在車上、路線條長什麼樣」（引擎的 rideView，就是 view().ride；不算計程車每一站的車資）：主畫面每步都問，用這個不必每步把全部站的車資算一遍（0df） */
    ride: byState((): TransitView['ride'] => transitRideView(game.k, game.state)),
    /** 上車的原因（可以上車回傳 null） */
    boardBlock: (input: BoardInput): string | null => { void state.value; return game.blockOf('commit:transit.board') ?? transitBoardBlock(game.k, game.state, input) },
    board: (input: BoardInput) => commitDrafts(() => transitBoard(game.k, game.state, input)),
    wait: () => commitDrafts(() => transitWait(game.k, game.state)),
    advance: () => commitDrafts(() => transitAdvance(game.k, game.state)),
    alight: () => commitDrafts(() => transitAlight(game.k, game.state)),
    /** 這一趟現在能做的事（引擎的 rideUses）：transit 自己的、主動行動、別的功能回答的；做不到的帶原因 */
    uses: (): RideUse[] => ask(() => transitRideUses(game.k, game.state), []),
    /** 換不了目的地的原因（dest 是站的 id，null 是不選目的地）；換得了是 null */
    destBlock: (dest: string | null): string | null => ask(() => transitDestBlock(game.k, game.state, dest), '現在換不了目的地。'),
    /** 途中換目的地：只改記號、沒有正文（報告 transit.dest），不走寫正文的那一條。被擋下回傳引擎的原因，成功回傳 null */
    setDest: (dest: string | null): string | null => commitMade(() => transitSetDest(game.k, game.state, dest)),
    /** 看窗外（director 的 director.window）：kind 是這條線的種類、stop 是現在停的站 id；一則傳聞的字在報告裡 */
    window: (at: { line: string; kind: string; stop: string }) => commitDrafts(() => directorWindowDraft(game.k, game.state, at), '看窗外'),
    /** 計程車：出發與抵達各一份報告，照順序提交 */
    taxi: (to: string) => commitDrafts(() => transitTaxi(game.k, game.state, to), '叫計程車', () => taxiArrival(to)),
    /**
     * 坐到目的地：一站一站呼叫引擎，路上開了事件（或引擎說坐不下去）就停。到了目的地也停，不自動下車。
     * stopped：dest 到了、event 路上開了事件、blocked 引擎擋下（reason 是它的原因）、none 沒有目的地。
     */
    async rideToDest(): Promise<{ stopped: 'dest' | 'event' | 'blocked' | 'none'; stops: number; reason?: string }> {
      let stops = 0
      for (let guard = 0; guard < 200; guard++) {
        const ride = transitView(game.k, game.state).ride
        if (!ride || ride.dest === null) return { stopped: 'none', stops }
        if (ride.toDest === null) return { stopped: 'dest', stops }
        if (ride.phase === 'platform') {
          const w = await commitDrafts(() => transitWait(game.k, game.state))
          if (w.status !== 'applied') return { stopped: 'blocked', stops, ...(w.reason ? { reason: w.reason } : {}) }
          if (eventView(game.k, game.state)) return { stopped: 'event', stops }
          continue
        }
        const why = transitAdvanceBlock(game.k, game.state)
        if (why) return { stopped: 'blocked', stops, reason: why }
        const r = await commitDrafts(() => transitAdvance(game.k, game.state))
        if (r.status !== 'applied') return { stopped: 'blocked', stops, ...(r.reason ? { reason: r.reason } : {}) }
        stops += 1
        if (eventView(game.k, game.state)) return { stopped: 'event', stops }
      }
      return { stopped: 'blocked', stops, reason: '坐了太多站，先停一下。' }
    },
  }

  /** 現在開著的事件第一段的 event.open 報告（只看報告的動作與事件 id）；不是第一段或沒有是 null */
  function openReportOf(): Report | null {
    void state.value
    const v = eventView(game.k, game.state)
    if (!v || v.stage.index !== 0) return null
    for (let i = game.state.reports.length - 1; i >= 0; i--) {
      const r = game.state.reports[i]!
      if (r.retracted || r.action !== 'event.open') continue
      const d = r.timeline.find((b) => b.tag === 'event.open')?.data as { event?: string } | undefined
      if (d?.event !== v.event) continue
      return r
    }
    return null
  }
  const event = {
    /** 開著的事件（正文、選項、檢定的成功率）；沒有是 null */
    view: (): EventView | null => { void state.value; return eventView(game.k, game.state) },
    /** 開著的事件自己的名字（事件資料的 name，沒有就看 title）；沒寫是 null，視窗標題維持「事件」（0jd） */
    name: (): string | null => {
      void state.value
      const open = openEventOf(game.state)
      if (!open) return null
      const entry = (open.inline ?? game.k.content.get('event', open.event)) as { name?: unknown; title?: unknown } | undefined
      const n = typeof entry?.name === 'string' && entry.name.trim() ? entry.name : typeof entry?.title === 'string' && entry.title.trim() ? entry.title : ''
      return n || null
    },
    /** 延後的事件、排隊的通知有幾件 */
    director: (): DirectorView => { void state.value; return directorView(game.state) },
    /** 排隊的擋住型事件現在能不能手動叫出來（引擎的 callEventBlock；null 是可以，字串是原因）。待處理清單的「叫出來」用（M7-ui-wire-3／8d） */
    callBlock: (event: string): string | null => { void state.value; return ask(() => callEventBlock(game.k, game.state, event), null) },
    /** 叫出來：引擎照導演放行的同一套開事件視窗（callEvent），報告交給提交；被擋下回傳原因。事件視窗開著就由全域的事件對話框接手 */
    call: (event: string): Promise<ActOutcome> => commitDrafts(() => callEvent(game.k, game.state, event), '叫出來'),
    /** 選一個選項；做完回傳這一步提交的報告（擲骰與結果在裡面）。被擋下回傳原因。 */
    async choose(id: string): Promise<ActOutcome & { reports?: Report[] }> {
      const before = latestReportId()
      // 戰敗事件在演的時候，玩家在戰敗畫面寫的「想怎麼發生」跟著這一步的正文一起送（原樣；引擎截到 200 字、AI 關著時回提醒）
      const direction = defeatOf(game.state) && defeatDirection.value ? defeatDirection.value : undefined
      const r = await commitDrafts(() => chooseOption(game.k, game.state, id), undefined, undefined, direction ? { direction } : undefined)
      await drainQueued()
      return { ...r, reports: structuredClone(reportsAfter(game.state.reports, before)) }
    },
    /** 事件開著時直接做自由行動（「我要做別的」）；做完事件以 free 收尾，留著的草稿接著提交 */
    free: (text: string) => act({ kind: 'free', text }),
    /** 掃橋的事件開著時：四步、身上會被掃到的東西、怎麼過；沒有是 null */
    scan: (): ScanView | null => { void state.value; return scanView(game.k, game.state) },
    /**
     * 開頭的正文（M7-ai-wiring-a）：事件剛開（第一段）而且 event.open 那一份有 AI 寫的 narration.text 時，顯示它取代模板的開頭；沒有是 null（顯示模板的字）。
     * 原樣回傳、不改寫、不篩選；找哪一份只看報告的動作與事件 id。
     */
    openText: (): string | null => {
      const r = openReportOf()
      return r?.narration?.text ? r.narration.text : null
    },
    /** 開頭那一份 event.open 報告的 id（M7-live-text-ui-2：事件視窗在這一份的正文寫作中時串流顯示、可以停止與重寫）；沒有是 null */
    openReport: (): string | null => openReportOf()?.id ?? null,
  }


  // ---- 中間人與委託（M2-ui-commission）：全部轉接 features/fixer、commission、roster、explore，畫面不自己判斷 ----
  interface OfferGen { value: { title: string; brief: string; stages: Array<{ name: string; line: string }> } | null }
  const offerGens = ref<Record<string, OfferGen | 'loading'>>({})
  const genKey = (id: string): string => `${newGameSeq.value}|${loadSeq.value}|${id}`
  const fixer = {
    /** 站的這一間設施的店主是哪幾位中間人、肯不肯見你（引擎的 fixersHere；不在店裡是空的）。名字是中間人資料的名字，原因是引擎的句子 */
    here: (): FixerHere[] => ask(() => fixersHere(game.k, game.state), []),
    /** 內容裡的中間人（id 照內容的順序）與一位的資料 */
    ids: (): string[] => game.k.content.list<FixerEntry>('fixer').map((f) => f.id),
    entry: (id: string): FixerEntry | undefined => game.k.content.get<FixerEntry>('fixer', id),
    /** 沒指定時先看哪一位（引擎的 firstFixer；r51） */
    first: (): string => { void state.value; return firstFixer(game.k, game.state) },
    /** 這位中間人今天的委託、信譽夠不夠、簡報與三種付法（引擎的 board） */
    board: (id: string): BoardView => { void state.value; return fixerBoard(game.k, game.state, id) },
    /** 手上進行中的委託（最近接的在最前） */
    jobs: (): Job[] => { void state.value; return structuredClone(activeJobs(game.state)) },
    job: (id: string): Job | null => { void state.value; const j = jobOf(game.state, id); return j ? structuredClone(j) : null },
    /** 接案前的一輪交涉 */
    haggle: (offer: Pick<Offer, 'id' | 'fixer'>) => commitDrafts(() => fixerHaggle(game.k, game.state, offer), '交涉'),
    /** 簡報打開時問一次 AI 寫的委託內容（標題、簡報、各階段一句；引擎的讀表 commission_gen）。AI 關著或沒成：value 是 null，接案照模板 */
    gen: (offer: Pick<Offer, 'id' | 'fixer'>): Promise<FormResult> => game.readForm('commission_gen', { fixer: offer.fixer, offer: offer.id }),
    /** 同上，但一件委託只問一次、結果留在這裡：關掉中間人的店再打開是同一份簡報，不重寫（長局第二輪 B8）。沒寫成（value 是 null）的不留，重開會再問；讀檔、新開局之後重來 */
    askGen: async (offer: Pick<Offer, 'id' | 'fixer'>): Promise<void> => {
      const key = genKey(offer.id)
      const had = offerGens.value[key]
      if (had === 'loading' || had?.value) return
      offerGens.value = { ...offerGens.value, [key]: 'loading' }
      let got: OfferGen = { value: null }
      try { const r = await fixer.gen(offer); got = { value: r.value as OfferGen['value'] } } finally { offerGens.value = { ...offerGens.value, [key]: got } }
    },
    /** askGen 問到的：'loading' 是正在寫，null 是還沒問過 */
    genOf: (id: string): OfferGen | 'loading' | null => offerGens.value[genKey(id)] ?? null,
    /** 接案；gen 是 gen() 拿到的 value（null 或沒給就不帶；引擎會再驗一次） */
    accept: (offer: Pick<Offer, 'id' | 'fixer'>, pay: PayKind, gen?: unknown) => commitDrafts(() => fixerAccept(game.k, game.state, offer, { pay, ...(gen !== undefined && gen !== null ? { gen } : {}) }), '接案'),
    /** 接案那一份報告的正文（中間人的開場；AI 寫的，沒有是 null）：找 fixer.accept 帶這件委託的那一份 */
    pitch: (jobId: string): string | null => {
      void state.value
      for (let i = game.state.reports.length - 1; i >= 0; i--) {
        const r = game.state.reports[i]!
        if (r.retracted || r.action !== 'fixer.accept') continue
        const take = (r.changes ?? []).find((c) => c.op === 'fixer.take') as { job?: { id?: string } } | undefined
        if (take?.job?.id === jobId) return r.narration?.text ? r.narration.text : null
      }
      return null
    },
    /** 放棄一件委託信譽掉多少（負數；引擎的 abandonRepOf：出發前 rep_abandon_early、出發過 rep_abandon；沒給 id 或找不到那件就是出發前的），確認框寫給玩家看 */
    abandonRep: (jobId?: string): number => {
      void state.value
      const j = jobId ? jobOf(game.state, jobId) : null
      return abandonRepOf(game.k, j ?? {})
    },
    /** 失敗一件委託信譽掉多少（負數；引擎的規則 rep_failed），副本裡的預告寫給玩家看 */
    repFailed: (): number => { void state.value; return fixerRules(game.k).rep_failed },
    /** 一件副本剛結束、入帳過的那件委託（done 或 failed；有入帳紀錄，信譽實際的變化在 payout.rep）；撤退（委託還在手上）與找不到是 null */
    settledJob: (commissionId: string): Job | null => {
      void state.value
      const j = jobsOf(game.state).filter((x) => x.commission.id === commissionId && x.status !== 'active' && x.payout !== null).sort((a, b) => b.seq - a.seq)[0]
      return j ? structuredClone(j) : null
    },
    /** 完成這件委託信譽加多少（引擎的 repGainOf，照主角現在的級；評價預設 B，S 的加成另算在 topBonus） */
    repGain: (commission: Job['commission'], rating: 'S' | 'A' | 'B' | 'C' = 'B'): { amount: number; relation: 'higher' | 'same' | 'lower'; topBonus: number } => {
      void state.value
      const g = repGainOf(game.k, game.state, { commission }, rating)
      const s = repGainOf(game.k, game.state, { commission }, 'S')
      return { amount: g.amount, relation: g.relation, topBonus: s.amount - g.amount }
    },
    drop: (jobId: string) => commitDrafts(() => fixerDrop(game.k, game.state, jobId), '放棄委託'),
    /** 踩點頁的資料（未知清單、次數與難度、手段與原因、買情報、上一次的結果） */
    scoutView: (jobId: string): ScoutView => { void state.value; return fixerScoutView(game.k, game.state, jobId) },
    scout: (jobId: string, method: string) => commitDrafts(() => fixerScout(game.k, game.state, jobId, method), '踩點'),
    buyIntel: (jobId: string, unknownId: string, pay: IntelWith) => commitDrafts(() => fixerBuyIntel(game.k, game.state, jobId, unknownId, pay), '買情報'),
    /** 召集：分帳預覽、輔助面請人的辦法與原因、借人、請與退 */
    split: (jobId: string): Split | null => { void state.value; const j = jobOf(game.state, jobId); return j ? splitPreview(game.k, game.state, j) : null },
    hireOptions: (jobId: string, face: AuxFace, actor: string): HireOption[] => { void state.value; const j = jobOf(game.state, jobId); return j ? fixerHireOptions(game.k, game.state, j, face, actor) : [] },
    borrowOption: (jobId: string, face: AuxFace): HireOption | null => { void state.value; const j = jobOf(game.state, jobId); return j ? borrowOption(game.k, game.state, j, face) : null },
    hire: (jobId: string, input: HireInput) => commitDrafts(() => fixerHire(game.k, game.state, jobId, input), '請人'),
    unhire: (jobId: string, actor: string) => commitDrafts(() => fixerUnhire(game.k, game.state, jobId, actor), '退人'),
    /** 派這些人去這一面的算式與成功率（還沒進副本也能問）；沒有人是 null */
    auxChance: (jobId: string, face: AuxFace, actors: string[], borrowed: string[] = []): AuxChance | null => {
      void state.value
      const j = jobOf(game.state, jobId)
      return j ? auxChance(game.k, game.state, j.commission as never, face, actors, borrowed) : null
    },
    /** 出發不成立的原因（可以出發是 null；戰鬥中、事件開著等引擎的放行也算） */
    goBlock: (jobId: string): string | null => {
      void state.value
      const j = jobOf(game.state, jobId)
      return j ? fixerGoBlock(game.k, game.state, j) ?? game.blockOf('commit:fixer.go') : '手上沒有這件委託。'
    },
    go: (jobId: string) => commitDrafts(() => fixerGo(game.k, game.state, jobId), '出發'),
    /** 名冊（成員、容量、有沒有空）與召集 */
    roster: () => { void state.value; return rosterView(game.k, game.state) },
    musterBlocks: (party: string[], tagalong: string[]): string[] => { void state.value; return musterBlocks(game.k, game.state, { party, tagalong }) },
    muster: (party: string[], tagalong: string[]) => commitDrafts(() => rosterMuster(game.k, game.state, { party, tagalong }), '召集'),
    /** 隊上現在的人（含主角） */
    party: (): string[] => { void state.value; return [...game.state.party] },
    /** 隊伍與同行的人數上限（引擎的名冊規則 party_max、tagalong_max；資料可以蓋掉） */
    crewRules: (): { party: number; tagalong: number } => { void state.value; const r = rosterRules(game.k); return { party: r.party_max, tagalong: r.tagalong_max } },
    /** 角色的名字（顯示用） */
    actorName: (id: string): string => personName(id),
  }

  const commission = {
    /** 附帶條件給玩家看的名字（引擎的 conditionNames） */
    conditionNames: (list: readonly string[]): string[] => conditionNames(game.k, list),
    /** 現在這件副本的樣子（階段軌、面、分支與原因、連動、警戒、喘口氣與撤退、評價預估）；不在副本裡是 null */
    view: (): CommissionView | null => { void state.value; return commissionView(game.k, game.state) },
    /** 剛做完的內海階段留下的帳（離開時拿到的東西）；這件委託與這個階段對得上才給 */
    netStage: (stage: number): { loot: Array<{ name: string; qty: number }>; controls: number; layers: number; rounds: number } | null => {
      void state.value
      const m = netStageMemo.value
      const cv = commissionView(game.k, game.state)
      return m && cv && m.commission === cv.id && m.stage === stage ? m : null
    },
    chooseFace: (face: 'meat' | 'net' | 'opinion') => commitDrafts(() => chooseFace(game.k, game.state, face), '選面'),
    chooseBranch: (id: string, input: { desk?: unknown[]; bring?: string[]; outsource?: string } = {}) => commitDrafts(() => chooseBranch(game.k, game.state, id, input), '進入這一段'),
    breathe: () => commitDrafts(() => commissionBreathe(game.k, game.state), '喘口氣'),
    retreat: () => commitDrafts(() => commissionRetreat(game.k, game.state), '撤退'),
    check: () => commitDrafts(() => commissionCheckGoal(game.k, game.state), '動手'),
    /** 「動手（擲一次）」現在按不按得下去（0eh）：先問活動的白名單（戰鬥中等），再問引擎的 checkBlock（不在標記上、目標不是動手、已經成功）；能按是 null。不擲骰、不提交 */
    checkBlock: (): string | null => { void state.value; return game.blockOf('commit:commission.check') ?? ask(() => commissionCheckBlock(game.k, game.state), null) },
    scene: () => commitDrafts(() => commissionPlayScene(game.k, game.state), '場景'),
    /** 「★ 進行場景」現在按不按得下去（0kd-B）：先問活動的白名單，再問引擎的 sceneBlock（沒走到 ★、遭遇卡待選、場景沒開放…）；能按是 null。不提交 */
    sceneBlock: (): string | null => { void state.value; return game.blockOf('commit:commission.scene') ?? ask(() => commissionSceneBlock(game.k, game.state), null) },
    replay: () => commitDrafts(() => commissionReplay(game.k, game.state), '再來一次'),
    /** 這一格能做的事（引擎的 grid.here.uses；id 對應 explore 的 take、plug、key、seize、open、carry、leave） */
    use: (id: string) => commitDrafts(() => exploreFeature.useHere(game.k as unknown as GridKernel, game.state, id), '這一格'),
    /** 身邊上鎖的門：撬鎖（pick）或破門（break） */
    unlock: (at: [number, number], how: 'pick' | 'break' | 'hack') => commitDrafts(() => exploreUnlock(game.k as unknown as GridKernel, game.state, at, how), how === 'pick' ? '撬鎖' : how === 'hack' ? '駭開' : '破門'),
    /** 戰鬥外會快駭的那一位（引擎的 masterOf：隊上主控最高、至少一級；沒有人會是 null）；名字是角色的名字 */
    master: (): { id: string; name: string } | null => ask(() => {
      const id = exploreMasterOf(game.k as unknown as GridKernel, game.state)
      return id === null ? null : { id, name: personName(id) }
    }, null),
    /** 對身邊這一扇上鎖的門，這個方式現在行不行：不行是引擎的原因（方式不對、不在旁邊、有憑證或已經接管、駭開要有人會主控）；行是 null。引擎的 unlockBlock，不提交 */
    unlockBlock: (at: [number, number], how: 'pick' | 'break' | 'hack'): string | null => ask(() => exploreUnlockBlock(game.k as unknown as GridKernel, game.state, at, how), '現在開不了這扇門。'),
    /** 這張圖上看得到的監視器（引擎的 cameras 每一支都列，這裡只濾掉格子還沒看過的）：每支帶迴圈的原因（loopBlock；可以是 null）、這一區已經迴圈或接管了沒有 */
    cameras: (): Array<{ id: string; name: string; at: [number, number]; block: string | null; looped: boolean; controlled: boolean; zoneName?: string; cells: Array<[number, number]> }> => ask(() => exploreCameras(game.k as unknown as GridKernel, game.state)
      .filter((c) => c.seen).map((c) => ({ id: c.id, name: c.name, at: c.at, cells: c.cells, block: c.block, looped: c.looped, controlled: c.controlled, ...(c.zoneName !== undefined ? { zoneName: c.zoneName } : {}) })), []),
    /** 把一支監視器駭成迴圈 */
    loop: (id: string) => commitDrafts(() => exploreLoopCamera(game.k as unknown as GridKernel, game.state, id), '迴圈監視器'),
    // ---- 副本模式（0ew-5）：守衛、門、遭遇卡、目標、警戒明細、選路預覽；全部讀引擎，畫面不算視線、巡邏、成功率 ----
    /** 玩家所在這張圖上的每一組守衛（站崗或巡邏、看得到的格子 sight、路線 route、下一步 next、看到你沒有、打倒了沒）；不在地圖上是 [] */
    guards: (): GroupView[] => ask(() => exploreGuardView(game.k as unknown as GridKernel, game.state), []),
    /** 一扇上鎖的門的每一種開法（成功率、會加的警戒、不能用的原因）與為什麼是開的；不是上鎖的門是 null */
    door: (at: [number, number]): DoorView | null => ask(() => exploreDoorView(game.k as unknown as GridKernel, game.state, at), null),
    /** 這一張圖頁每一扇上鎖的門（鎖頭圖層一次要整張；每一扇和 door(at) 同一份；0h8） */
    doors: (): DoorView[] => ask(() => exploreDoorsView(game.k as unknown as GridKernel, game.state), []),
    /** 帶在身上的東西：拿到的憑證、帶走的人（狀態列；0h8） */
    carry: (): CarryView => ask(() => exploreCarryView(game.k as unknown as GridKernel, game.state), { keys: [], people: [] }),
    /** 待選的遭遇卡；沒有是 null */
    contact: (): ContactView | null => ask(() => exploreContactView(game.k as unknown as GridKernel, game.state), null),
    /** 遭遇卡選一個動作（choice 是 contact().choices 的 id） */
    contactAct: (choice: string) => commitDrafts(() => exploreContactAct(game.k as unknown as GridKernel, game.state, choice), '遭遇'),
    /** 點守衛那一格：主動找他打（member 是守衛 G 的 id） */
    askGuard: (member: string) => commitDrafts(() => exploreAskGuard(game.k as unknown as GridKernel, game.state, member), '找守衛'),
    /** 原地等一格（巡邏的人走一格） */
    wait: () => commitDrafts(() => exploreWaitTurn(game.k as unknown as GridKernel, game.state), '等一格'),
    /** 這一段的目標（text、done、★ 在哪 at）；不在副本、還沒開始玩是 null */
    goal: (): GoalView | null => { void state.value; return ask(() => commissionView(game.k, game.state)?.goal ?? null, null) },
    /** 警戒的明細：起始的每一筆與這一段走路時的每一筆；不在副本是 null */
    alertParts: (): AlertPartsView | null => ask(() => commissionView(game.k, game.state)?.alert.parts ?? null, null),
    /** 選路時的地圖預覽（入口、★、踩點看過的守衛）；沒有是 null */
    preview: (): PreviewView | null => ask(() => commissionView(game.k, game.state)?.preview ?? null, null),
    /** 選路預覽那一張圖頁的版面（每一格的種類；只讀內容裡的地圖定義，不涉及規則）；沒有預覽是 null */
    previewSheet: (): { w: number; h: number; kinds: string[][] } | null => ask(() => {
      const p = commissionView(game.k, game.state)?.preview
      if (!p) return null
      const def = mapDef(game.k as unknown as GridKernel, p.map).sheets.find((x) => x.id === p.sheet)
      if (!def) return null
      // 前面的段開過的門照開著的畫（進去時就是那樣）
      const sheet = new Sheet(def, Object.fromEntries((p.doors ?? []).map((at) => [at, { kind: 'door' as const }])))
      return { w: sheet.w, h: sheet.h, kinds: Array.from({ length: sheet.h }, (_, y) => Array.from({ length: sheet.w }, (_, x) => sheet.kindAt(x, y) as string)) }
    }, null),
  }

  // ---- 內容篩選（這一局的存檔規則 contentOff）：設定頁「內容篩選」在一局進行中讀寫的就是這裡，不是設定 store 的預設值 ----
  const contentFilter = {
    /** 這一局關掉的標籤（存檔規則的 contentOff） */
    off: (): string[] => { void state.value; return [...game.state.rules.contentOff] },
    /** 設定頁的一列現在開著嗎（那一組標籤沒有任何一個在 contentOff 裡）；沒有局時回 null */
    isOn: (k: FilterKey): boolean | null => { void state.value; return game.state.pc === null ? null : filterIsOn(game.state.rules.contentOff, k) },
    /** 開或關一列：提交引擎的 rules 變更（寫進這一局的存檔、立刻生效、可回退）；被擋下（戰鬥中……）回傳原因，成功回傳 null */
    set: (k: FilterKey, on: boolean): string | null => {
      if (game.state.pc === null) return NO_PC
      const next = contentOffWith(game.state.rules.contentOff, k, on)
      try {
        game.commit({
          kind: 'system', action: 'rules.content_off', location: structuredClone(game.state.location), party: [], timeline: [],
          changes: [{ op: 'rules', patch: { contentOff: next } }], outcome: { result: 'ok', summary: on ? '內容篩選：打開了一項題材。' : '內容篩選：關掉了一項題材。' },
        }, { label: '改內容篩選', turn: false })
        return null
      } catch (e) {
        const why = reasonOf(e)
        if (why === null) throw e
        return why
      }
    },
  }

  // ---- 這一局的存檔規則（難度、倍率、戰敗、快速移動、名冊會死）：設定的「遊戲」頁在一局進行中讀寫的就是這裡，不是設定 store 的預設值 ----
  const RULES_LABEL = '改存檔規則'
  const saveRules = {
    /** 這一局現在的規則，換成設定頁的字；沒有局時回 null */
    view: (): UiRules | null => { void state.value; return game.state.pc === null ? null : uiFromRules(game.state.rules) },
    /** 現在不能改的原因（引擎的：戰鬥中、戰敗還在等選擇、判定中）；可以改是 null */
    lock: (): string | null => { void state.value; return game.state.pc === null ? NO_PC : judgeWhy.value ?? game.blockOf(`commit:${RULES_ACTION}`) },
    /**
     * 改幾項：提交引擎的 rules 變更，馬上生效；被擋下回傳原因，成功回傳 null。
     * 連著改好幾項（倍率一格一格按）算同一步回退：回退只留五步，不能被調設定擠光。
     */
    set: (patch: Partial<UiRules>): string | null => {
      if (game.state.pc === null) return NO_PC
      const again = game.state.reports.at(-1)?.action === RULES_ACTION && game.undo.labels().at(-1) === RULES_LABEL
      try {
        game.commit({
          kind: 'system', action: RULES_ACTION, location: structuredClone(game.state.location), party: [], timeline: [],
          changes: [{ op: 'rules', patch: rulesFromUi(patch) }], outcome: { result: 'ok', summary: '改了這一局的存檔規則。' },
        }, { label: RULES_LABEL, turn: false, ...(again ? { attach: true } : {}) })
        return null
      } catch (e) {
        const why = reasonOf(e)
        if (why === null) throw e
        return why
      }
    },
  }

  // ---- 過日子（M2-ui-life）：全部轉接 features/trade、bills、work、rest，畫面不算價錢、報酬、回復量，也不判斷能不能做 ----
  const shopExists = (id: string): boolean => !!game.k.content.get('shop', id)
  const trade = {
    has: (id: string): boolean => { void state.value; return shopExists(id) },
    /** 一間店的畫面（抬頭、貨架與每一列的價錢拆解與原因、背包裡這間店收的東西、殺價）；沒有這間店是 null */
    view: (id: string): ShopView | null => { void state.value; return shopExists(id) ? shopView(game.k, game.state, id) : null },
    /** 進行中的活動（委託副本……）擋住結帳與殺價時的原因；可以做是 null */
    lock: (): string | null => { void state.value; return game.blockOf('commit:trade.checkout') },
    /** 這一車結不結得了：每一列的價錢、淨額與所有不成立的原因（引擎的 planCheckout）；不改任何東西 */
    plan: (id: string, cart: Cart): CheckoutPlan => { void state.value; return planCheckout(game.k, game.state, id, cart) },
    /** 這一樣買（或賣）到 qty 個行不行（架上剩幾個、背包裡能賣幾個；不看付款方式與錢夠不夠）：原因是引擎的 buyBlock、sellBlock */
    countBlock: (id: string, mode: 'buy' | 'sell', item: string, qty: number, uid?: string): string | null => {
      void state.value
      return mode === 'buy' ? tradeBuyBlock(game.k, game.state, id, item, qty) : tradeSellBlock(game.k, game.state, id, item, qty, uid)
    },
    /** 背包裡這一件在腳下的店賣得到多少（每一間收這一類的店各一列，價高的在前，附原因）；腳下沒有店是空的 */
    sellHere: (item: string, uid?: string): SellHere[] => { void state.value; try { return sellHere(game.k, game.state, item, uid) } catch { return [] } },
    /** 這樣東西在哪幾區便宜、哪幾區貴（價差提示）；沒有定價是 null */
    routes: (item: string): RoutesHint | null => {
      void state.value
      try { return routesHint(game.k, game.state, item) } catch { return null }
    },
    /** 要選風格的東西（style_pick）可選的清單：引擎的 styleChoices（from 有寫照它，沒寫是風格表全部；名字查不到退回 id） */
    styleChoices: (pick: { from?: readonly string[] }): Array<{ id: string; name: string }> => {
      void state.value
      return engineStyleChoices(game.k.content, pick.from ? { from: [...pick.from] } : {}).map((r) => ({ id: r.id, name: r.name }))
    },
    checkout: (id: string, cart: Cart) => commitDrafts(() => tradeCheckout(game.k, game.state, id, cart), '結帳'),
    /** 預約（藝廊這類「買要先預約」的店；引擎的 reserveDraft：一次魅力＋交涉的檢定，成功這一週買得了，失敗要等下週）。能不能約、DC、狀態看 shopView(id).perks.reserve */
    reserve: (id: string) => commitDrafts(() => tradeReserveDraft(game.k, game.state, id), '預約'),
    /** 進店時請外殼背景填一次今天的優惠（flavor_shop；不等它；AI 關著或這張表關掉不發請求）。填好之後狀態提交，shopView().deals 自己出現 */
    fillDeals: (id: string): Promise<void> => game.fillForms('flavor_shop', [id]),
    /** 黑市：請中間人帶進去（用掉一個小人情，當天有效）的原因與動作 */
    escortBlock: (id: string): string | null => ask(() => tradeEscortBlock(game.k, game.state, id), '現在查不到。'),
    escort: (id: string) => commitDrafts(() => tradeEscortDraft(game.k, game.state, id), '帶路'),
    /** 洗錢：每個據點的現況（手續費、上限、這一週洗了多少、現在洗不了的原因） */
    launderRows: (): LaunderRow[] => ask(() => tradeLaunderRows(game.k, game.state), []),
    /** 腳下這間店是哪一個洗錢據點的店（內容的 shop.launder；不是是 null） */
    launderSite: (shopId: string): string | null => { void state.value; const s = game.k.content.get<{ id: string; launder?: string }>('shop', shopId); return typeof s?.launder === 'string' ? s.launder : null },
    launderBlock: (o: LaunderOpts): string | null => ask(() => tradeLaunderBlock(game.k, game.state, o), '現在查不到。'),
    launder: (o: LaunderOpts) => commitDrafts(() => tradeLaunderDraft(game.k, game.state, o), '洗錢'),
    /** 長期折扣：現在談不談得起的原因（null 是談得起）與談一次（魅力＋交涉，引擎擲） */
    longBlock: (id: string): string | null => ask(() => tradeLongBlock(game.k, game.state, id), '現在查不到。'),
    negotiateLong: (id: string) => commitDrafts(() => tradeNegotiateLong(game.k, game.state, id), '長期折扣'),
    /** 殺價（整車、每間店每天一次）：擲骰的送主動行動，用人情的直接提交 */
    bargain: (id: string, method: BargainMethod): Promise<ActOutcome> =>
      method === 'favor' ? commitDrafts(() => bargainByFavor(game.k, game.state, id), '殺價') : act(bargainInput(game.k, game.state, id, method)),
  }

  const bills = {
    /** 下一次要付的每一項、帳戶與現金夠不夠、會停在哪一項、下坡的四格（引擎的 billPreview） */
    preview: byState((): BillPreview => billPreview(game.k, game.state)),
    /** 改設定被活動擋住的原因（副本裡不能改）；可以改是 null */
    lock: (): string | null => { void state.value; return game.blockOf('commit:bill.set') },
    /** 一項改成用現金付、或這一項不付了 */
    set: (item: string, patch: BillSetting) => commitDrafts(() => setBill(game.k, game.state, item, patch), '帳單'),
    /** 現在欠的每一筆債：本金、從哪一種錢還、還不了的原因（副本裡不能還也算） */
    debts: byState((): DebtRow[] => {
      const lock = game.blockOf('commit:bill.repay')
      return debtRows(game.k, game.state).map((d) => ({ ...d, block: lock ?? d.block }))
    }),
    /** 一次還清一筆債的本金 */
    repay: (id: string) => commitDrafts(() => repayDebt(game.k, game.state, id), '還債'),
    /** 最近一份結算的報告（bill.settle）；還沒結過是 null。每一項付了多少、欠多少在 timeline 的 data */
    lastSettle: (): Report | null => {
      const list = state.value.reports
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.action === 'bill.settle') return structuredClone(list[i]!)
      return null
    },
  }

  const work = {
    /** 站的這個位置能做的工作（階段、升階的條件與進度、預計的錢與成功率、現在不能做的原因、上一班） */
    here: (): JobView[] => { void state.value; return jobsHere(game.k, game.state) },
    lock: (): string | null => { void state.value; return game.blockOf('commit:work.shift') },
    /** 上一班：升階的詢問是事件，做完之後事件視窗自己打開 */
    shift: (job: string, hours: number, withId?: string, mode?: string) => commitDrafts(() => workShift(game.k, game.state, job, hours, mode, withId), '打工'),
    /** 帶這個人一起上這一班現在不行的原因（引擎的 shiftBlock；可以是 null） */
    shiftBlock: (job: string, hours: number, withId?: string, mode?: string): string | null => { void state.value; return workShiftBlock(game.k, game.state, job, hours, mode, withId) },
  }

  const rest = {
    /** 睡處的選項（回復率、價錢、選不了的原因） */
    options: (): SleepOption[] => { void state.value; return sleepOptions(game.k, game.state) },
    /** 睡一覺本身現在不能做的原因（活動擋住、距上次太近）；能是 null */
    sleepBlock: (): string | null => { void state.value; return sleepBlock(game.k, game.state) },
    breathBlock: (): string | null => { void state.value; return breathBlock(game.k, game.state) },
    /** 兩次睡一覺之間喘口氣會回生命值的次數：已經用了幾次、一共幾次 */
    breaths: (): { used: number; heals: number } => { void state.value; return { used: readRest(game.state).breaths, heals: restRules(game.k).breath_heals } },
    /** 睡一覺可以選的時數（0ht：預設 4、6、8 小時；default 是預設選的；ratio 是回復量占睡滿的幾成） */
    lengths: (): SleepLength[] => { void state.value; return sleepLengths(game.k) },
    /** 再睡的間隔（上次睡醒後幾小時；0ht） */
    gapHours: (): number => { void state.value; return restRules(game.k).sleep_gap_hours },
    sleep: (spot?: SleepSpotId, pay?: 'cred' | 'cash', hours?: number) => commitDrafts(() => sleepDraft(game.k, game.state, { ...(spot ? { spot } : {}), ...(pay ? { pay } : {}), ...(hours !== undefined ? { hours } : {}) }), '睡一覺'),
    breath: () => commitDrafts(() => breathDraft(game.k, game.state), '喘口氣'),
    home: (): HomeView | null => {
      void state.value
      const h = homeOf(game.k, game.state)
      return h ? { id: h.residence.id, name: h.residence.name, rent: h.residence.rent, level: h.residence.level, deposit: h.home.deposit, pool: h.home.pool, arrears: h.home.arrears, locked: h.home.locked, lockWeeks: homeRules(game.k).lock_weeks } : null
    },
    /** 內容裡的住處與現在租不租得了（原因是引擎的）；押金是引擎的 depositOf */
    residences: (): ResidenceView[] => {
      void state.value
      const main = game.state.ext.home ? homeFx.readHome(game.state).main : null
      return game.k.content.list<ResidenceEntry>('residence').map((r) => ({
        id: r.id, name: r.name, rent: r.rent, level: r.level, deposit: depositOf(game.k, r), pools: residencePools(r),
        block: game.k.content.get<{ id: string; name?: string }>('block', r.block)?.name ?? null, block_reason: rentBlock(game.k, game.state, r.id), current: main === r.id,
      }))
    },
    leaveBlock: (): string | null => { void state.value; return leaveBlock(game.k, game.state) },
    rent: (id: string, pay?: 'cred' | 'cash') => commitDrafts(() => rentDraft(game.k, game.state, id, pay ? { pay } : {}), '租房'),
    leave: () => commitDrafts(() => leaveDraft(game.k, game.state), '退租'),
  }


  // ---- 家園（M5-ui-home）：全部轉接 features/home 與核心的格子；畫面不判斷（放不放得下、用途、舒適度、儲物、機率、能不能做都是引擎的） ----
  /** 版面的一張圖：每一格的種類、屬於哪間房（zones 的字母）、標記（版面的資料，不是規則） */
  interface HomeSheet { id: string; name: string; w: number; h: number; kinds: string[][]; zones: Array<Array<string | null>>; marks: Array<{ x: number; y: number; mark: string; name: string }> }
  interface HomeLayoutView { id: string; sheets: HomeSheet[]; rooms: Record<string, { name: string; slots?: number; fixed_use?: string; garage?: boolean; store?: boolean }> }
  /** 擺好的家具：位置、轉向與引擎的家具定義（佔地、舒適、功能） */
  interface HomeFurnRow { uid: string; item: string; sheet: string; x: number; y: number; rot: homeFx.Rot; name: string; w: number; h: number; funcs: string[]; comfort: number; fixed: boolean; adult: boolean; beds: number; storage: number }
  /** 背包裡帶 furniture 欄位的一疊 */
  interface HomeBagRow { item: string; name: string; qty: number; w: number; h: number; comfort: number; funcs: string[]; fixed: boolean; stack?: string; icon?: string }
  type HomeOdds = homeFx.SocialOdds
  const homeBase = (id?: string) => homeFx.pickBase(game.state, id)
  /** 提交一份擺設或存取的報告：不進敘事（擺設不是故事），被擋下回傳引擎的原因 */
  const commitQuiet = (make: () => ReportDraft): Promise<ActOutcome> => run(async () => {
    try {
      game.commit(make())
      return { status: 'applied' as const }
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return { status: 'refused' as const, reason: why }
    }
  })
  const homeFurnRow = (r: homeFx.Base['furniture'][number]): HomeFurnRow => {
    const d = homeFx.defOfRow(game.k, r)
    const fp = homeFx.footprint(d, r.rot)
    return { uid: r.uid, item: r.item, sheet: r.sheet, x: r.x, y: r.y, rot: r.rot, name: d.name, w: fp.w, h: fp.h, funcs: d.funcs, comfort: d.comfort, fixed: d.fixed, adult: d.adult, beds: d.beds, storage: d.storage }
  }
  const home = {
    /** 每一處（家排第一）：抬頭、升級的錢與工期、待擺放（引擎的 homeView） */
    bases: (): homeFx.BaseView[] => { void state.value; return homeFx.homeView(game.k, game.state) },
    /** 腳下這塊街區能租的住處與現在租不租得到（引擎的 listings） */
    listings: byState((): homeFx.Listing[] => homeFx.listings(game.k, game.state)),
    /** 看的是哪一處：人在裡面的、站著的，再沒有是家（引擎的 pickBase） */
    baseId: (): string | null => { void state.value; return homeBase()?.id ?? null },
    /** 人現在在哪一處的地圖裡；不在家裡是 null */
    inside: (): { base: string; map: string } | null => { void state.value; const i = homeFx.insideOf(game.state); return i ? { base: i.base, map: i.map } : null },
    /** 家的地圖現在的格子（引擎的 gridView）；不在家裡是 null */
    grid: (): GridView | null => { void state.value; return homeFx.insideOf(game.state) ? gridNow() : null },
    /** 這一處這一級的版面（special_map 的資料）：每一格的種類、房間的字母、房間的名字；沒畫版面是 null */
    layout: (baseId?: string): HomeLayoutView | null => {
      void state.value
      const b = homeBase(baseId)
      // 住處自己寫的版面，沒寫的退回引擎內建預設（內建的不在 content 裡，同 layoutDef）
      const map = b ? homeFx.homeLayout(game.k, b, b.level) : null
      if (!map) return null
      const sheets = map.sheets.map((def): HomeSheet => {
        const sh = new Sheet(def)
        const rows = (f: (x: number, y: number) => unknown): unknown[][] => Array.from({ length: sh.h }, (_, y) => Array.from({ length: sh.w }, (_, x) => f(x, y)))
        return { id: def.id, name: def.name, w: sh.w, h: sh.h, kinds: rows((x, y) => sh.kindAt(x, y)) as string[][], zones: rows((x, y) => sh.zoneAt(x, y) ?? null) as Array<Array<string | null>>, marks: (def.cells ?? []).map((m) => ({ x: m.at[0], y: m.at[1], mark: m.mark, name: m.name })) }
      })
      return { id: map.id, sheets, rooms: ((map as unknown as { rooms?: HomeLayoutView['rooms'] }).rooms) ?? {} }
    },
    /** 擺好的家具 */
    furniture: (baseId?: string): HomeFurnRow[] => { void state.value; return (homeBase(baseId)?.furniture ?? []).map(homeFurnRow) },
    /** 一件物品的家具定義（佔地、舒適、功能）；不是家具是 null */
    def: (item: string): { name: string; w: number; h: number; comfort: number; funcs: string[]; fixed: boolean } | null => { void state.value; const d = homeFx.furnDef(game.k, item); return d ? { name: d.name, w: d.w, h: d.h, comfort: d.comfort, funcs: d.funcs, fixed: d.fixed } : null },
    /** 背包裡的家具（引擎認得 furniture 欄位的） */
    bag: (): HomeBagRow[] => {
      void state.value
      const out: HomeBagRow[] = []
      for (const s of game.state.inventory) {
        const d = homeFx.furnDef(game.k, s.id)
        if (!d) continue
        const uid = typeof s.data?.uid === 'string' ? s.data.uid : undefined
        out.push({ item: s.id, name: d.name, qty: s.qty, w: d.w, h: d.h, comfort: d.comfort, funcs: d.funcs, fixed: d.fixed, ...(uid ? { stack: uid } : {}) })
      }
      return out
    },
    /** 擺放的檢查：行回傳房間與佔的格子，不行回傳原因（引擎的 placeCheck；預覽每移一格問一次） */
    placeCheck: (req: homeFx.PlaceReq): homeFx.PlaceResult => ask(() => homeFx.placeCheck(game.k, game.state, req), { ok: false, reason: '現在查不到。' } as homeFx.PlaceResult),
    place: (req: homeFx.PlaceReq): Promise<ActOutcome> => commitQuiet(() => homeFx.place(game.k, game.state, req)),
    move: (req: homeFx.MoveReq): Promise<ActOutcome> => commitQuiet(() => homeFx.move(game.k, game.state, req)),
    rotate: (uid: string, o: { base?: string; rot?: homeFx.Rot } = {}): Promise<ActOutcome> => commitQuiet(() => homeFx.rotate(game.k, game.state, uid, o)),
    pickUp: (uid: string, o: { base?: string } = {}): Promise<ActOutcome> => commitQuiet(() => homeFx.pickUp(game.k, game.state, uid, o)),
    pickUpBlock: (uid: string): string | null => ask(() => homeFx.pickUpBlock(game.k, game.state, uid), '現在查不到。'),
    /** 每間房：名字、格數、家具幾件／家具位、滿足的用途（下拉選單）、現在的用途（引擎的 roomsView） */
    rooms: byStateArg((baseId?: string): homeFx.RoomView[] => homeFx.roomsView(game.k, game.state, baseId)),
    setRoomUse: (room: string, use: string | null, o: homeFx.UseOpts = {}): Promise<ActOutcome> => commitQuiet(() => homeFx.setRoomUse(game.k, game.state, room, use, o)),
    /** 舒適度與拆解、到了哪一段、下一段的門檻（引擎的 comfortView） */
    comfort: (baseId?: string): homeFx.ComfortBreakdown | null => { void state.value; return homeFx.comfortView(game.k, game.state, baseId) },
    /** 儲物：每個格子的容量、用掉幾種、裡面有什麼、拿不拿得到（引擎的 stashView） */
    stash: byStateArg((baseId?: string): homeFx.StashView | null => homeFx.stashView(game.k, game.state, baseId)),
    stashPut: (req: homeFx.StashPutReq): Promise<ActOutcome> => commitQuiet(() => homeFx.stashPut(game.k, game.state, req)),
    stashTake: (req: homeFx.StashTakeReq): Promise<ActOutcome> => commitQuiet(() => homeFx.stashTake(game.k, game.state, req)),
    stashCash: (req: homeFx.StashCashReq): Promise<ActOutcome> => commitQuiet(() => homeFx.stashCash(game.k, game.state, req)),
    /** 寄放處（超載、退租、搬家時放不下的都進來；引擎的 depotView）：看、取到背包或箱子、現金存進保險箱；灰掉的原因都是引擎的 */
    depot: (): homeFx.DepotView => { void state.value; return ask(() => homeFx.depotView(game.k, game.state), { furniture: [], stacks: [], cash: 0, counts: { furniture: 0, kinds: 0 }, empty: true, can_take: false, why: '現在查不到寄放處。' }) },
    depotTake: (req: homeFx.DepotTakeReq): Promise<ActOutcome> => commitQuiet(() => homeFx.depotTake(game.k, game.state, req)),
    depotCash: (req: homeFx.DepotCashReq = {}): Promise<ActOutcome> => commitQuiet(() => homeFx.depotCash(game.k, game.state, req)),
    depotTakeBlock: (req: homeFx.DepotTakeReq): string | null => ask(() => homeFx.depotTakeBlock(game.k, game.state, req), '現在查不到。'),
    depotCashBlock: (req: homeFx.DepotCashReq = {}): string | null => ask(() => homeFx.depotCashBlock(game.k, game.state, req), '現在查不到。'),
    stashPutBlock: (req: homeFx.StashPutReq): string | null => ask(() => homeFx.stashPutBlock(game.k, game.state, req), '現在查不到。'),
    /** 站在家具旁邊能做的事（引擎的 hereUses；只列入口的 id） */
    uses: (): homeFx.HereUse[] => { void state.value; return homeFx.hereUses(game.k, game.state) },
    /** 住戶、家務、訪客（引擎的 peopleView）；安全屋沒有人是 null */
    people: byStateArg((baseId?: string): homeFx.PeopleView | null => homeFx.peopleView(game.k, game.state, baseId)),
    /** 這一週有人找上門的機會與式子的每一項（引擎的 visitChance） */
    visit: (): homeFx.VisitOdds | null => { void state.value; return ask(() => homeFx.visitChance(game.k, game.state), null) },
    /** 認識的、還沒住進來的人（請住進來、帶回家用）：有親密度的關係 */
    knownPeople: (): Array<{ id: string; name: string }> => { void state.value; return Object.keys(readNpcs(game.state).rel).sort().filter((id) => game.state.actors[id]).map((id) => ({ id, name: game.state.actors[id]!.name })) },
    inviteChance: (npc: string): HomeOdds | null => ask(() => homeFx.inviteChance(game.k, game.state, npc), null),
    inviteBlock: (npc: string, kind: homeFx.ResidentKind): string | null => ask(() => homeFx.inviteBlock(game.k, game.state, npc, kind), '現在查不到。'),
    invite: (npc: string, kind: homeFx.ResidentKind): Promise<ActOutcome> => commitDrafts(() => homeFx.invite(game.k, game.state, npc, kind), '請他住進來'),
    askLeaveBlock: (npc: string): string | null => ask(() => homeFx.askLeaveBlock(game.k, game.state, npc), '現在查不到。'),
    askLeave: (npc: string): Promise<ActOutcome> => commitDrafts(() => homeFx.askLeave(game.k, game.state, npc), '請他搬走'),
    bringChance: (npc: string): HomeOdds | null => ask(() => homeFx.bringChance(game.k, game.state, npc), null),
    bringBlock: (npc: string): string | null => ask(() => homeFx.bringBlock(game.k, game.state, npc), '現在查不到。'),
    bringHome: (npc: string): Promise<ActOutcome> => commitDrafts(() => homeFx.bringHome(game.k, game.state, npc), '帶人回來'),
    seeOffBlock: (npc: string): string | null => ask(() => homeFx.seeOffBlock(game.k, game.state, npc), '現在查不到。'),
    seeOff: (npc: string): Promise<ActOutcome> => commitDrafts(() => homeFx.seeOff(game.k, game.state, npc), '送走'),
    stayOverBlock: (npc: string, shared = false): string | null => ask(() => homeFx.stayOverBlock(game.k, game.state, npc, { shared }), '現在查不到。'),
    stayOver: (npc: string, shared = false): Promise<ActOutcome> => commitDrafts(() => homeFx.stayOver(game.k, game.state, npc, { shared }), '留他過夜'),
    hireChance: (npc: string): HomeOdds | null => ask(() => homeFx.hireChance(game.k, game.state, npc), null),
    /** 家務的職位表（引擎的 staffJobs：名字、工錢、效果、要什麼家具） */
    jobs: (): homeFx.StaffJobEntry[] => ask(() => homeFx.staffJobs(game.k), []),
    hireBlock: (job: string, o: homeFx.HireOpts = {}): string | null => ask(() => homeFx.hireBlock(game.k, game.state, job, o), '現在查不到。'),
    /** 這個家務職位的資料（有沒有「看門」的效果，要不要選付保護費的勢力；有沒有可換的韌體）；查不到是 null。只讀職位的資料欄位，不判斷能不能雇 */
    jobTraits: (job: string): { guard: boolean; hackable: boolean } | null => {
      void state.value
      const j = homeFx.staffJob(game.k, job)
      return j ? { guard: j.effect.key === 'guard' || j.alt?.key === 'guard', hackable: j.hackable === true } : null
    },
    /** 可以付保護費的勢力（內容裡的勢力，id 與名字）；看門的雇用時要選 */
    factions: (): Array<{ id: string; name: string }> => { void state.value; return game.k.content.list<{ id: string; name?: string; short?: string }>('faction').map((f) => ({ id: f.id, name: f.short ?? f.name ?? f.id })) },
    /** 家務這一筆是不是換過同人韌體（耳目、被駭的旗標不給畫面看，只給換過沒有） */
    reflashed: (staffId: string): boolean => {
      void state.value
      const h = homeFx.readHome(game.state)
      const b = h.main ? h.bases[h.main] : undefined
      return b?.staff.find((x) => x.id === staffId)?.firmware === 'doujin'
    },
    /** 換同人韌體：現在行不行（引擎的 reflashBlock）與做（花多少、清掉什麼是引擎的） */
    reflashBlock: (id: string): string | null => ask(() => homeFx.reflashBlock(game.k, game.state, id), '現在查不到。'),
    reflash: (id: string): Promise<ActOutcome> => commitDrafts(() => homeFx.reflashDraft(game.k, game.state, id), '換韌體'),
    hire: (job: string, o: homeFx.HireOpts = {}): Promise<ActOutcome> => commitDrafts(() => homeFx.hire(game.k, game.state, job, o), '雇人'),
    fireBlock: (id: string): string | null => ask(() => homeFx.fireBlock(game.k, game.state, id), '現在查不到。'),
    fire: (id: string): Promise<ActOutcome> => commitDrafts(() => homeFx.fire(game.k, game.state, id), '辭掉'),
    /** 進門與出門（引擎的 enterDraft／exitDraft）：回家的入口在主畫面的「這裡」 */
    enterBlock: (base?: string): string | null => ask(() => homeFx.enterBlock(game.k, game.state, base), '現在進不去。'),
    enter: (base?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.enterDraft(game.k, game.state, base), '進門'),
    exitBlock: (): string | null => ask(() => homeFx.exitBlock(game.k, game.state), '現在出不去。'),
    exit: (): Promise<ActOutcome> => commitDrafts(() => homeFx.exitDraft(game.k, game.state), '出門'),
    /** 住處的買賣、搬家、升級、改裝、補繳（引擎的 …Block 與 …Draft） */
    rentBlock: (id: string): string | null => ask(() => homeFx.rentBlock(game.k, game.state, id), '現在查不到。'),
    rent: (id: string, pay?: 'cred' | 'cash'): Promise<ActOutcome> => commitDrafts(() => homeFx.rent(game.k, game.state, id, pay ? { pay } : {}), '租房'),
    leaveBlock: (id?: string): string | null => ask(() => homeFx.leaveBlock(game.k, game.state, id), '現在查不到。'),
    leave: (id?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.leave(game.k, game.state, id), '退租'),
    buyBlock: (id: string): string | null => ask(() => homeFx.buyBlock(game.k, game.state, id), '現在查不到。'),
    buy: (id: string): Promise<ActOutcome> => commitDrafts(() => homeFx.buy(game.k, game.state, id), '買斷'),
    sellBlock: (id?: string): string | null => ask(() => homeFx.sellBlock(game.k, game.state, id), '現在查不到。'),
    sell: (id?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.sell(game.k, game.state, id), '賣回'),
    setMainBlock: (id: string, hire = false): string | null => ask(() => homeFx.setMainBlock(game.k, game.state, id, { hire }), '現在查不到。'),
    setMain: (id: string, hire = false): Promise<ActOutcome> => commitDrafts(() => homeFx.setMain(game.k, game.state, id, { hire }), '搬家'),
    upgradeBlock: (id: string): string | null => ask(() => homeFx.upgradeBlock(game.k, game.state, id), '現在查不到。'),
    upgrade: (id: string): Promise<ActOutcome> => commitDrafts(() => homeFx.upgrade(game.k, game.state, id), '升級'),
    /** 改裝的五種（引擎的 modTable）：費用、工期 */
    mods: (): homeFx.ModEntry[] => ask(() => homeFx.modTable(game.k), []),
    addModBlock: (id: string, mod: string): string | null => ask(() => homeFx.addModBlock(game.k, game.state, id, mod), '現在查不到。'),
    addMod: (id: string, mod: string): Promise<ActOutcome> => commitDrafts(() => homeFx.addMod(game.k, game.state, id, mod), '改裝'),
    payArrearsBlock: (id?: string): string | null => ask(() => homeFx.payArrearsBlock(game.k, game.state, id), '現在查不到。'),
    payArrears: (id?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.payArrears(game.k, game.state, id), '補繳'),
    /** 欠的總額（引擎的 arrearsOwed） */
    arrearsOwed: (id: string): number => ask(() => { const b = game.state.ext.home ? homeFx.readHome(game.state).bases[id] : undefined; return b ? homeFx.arrearsOwed(game.k, b) : 0 }, 0),
  }

  // ---- 派工、店面、親衛隊（M5-ui-away-shop）：全部轉接 features/away、home（店面）、idol；成功率、錢、能不能做都是引擎的 ----
  const away = {
    /** 名冊上每個人能不能派、可以派去的每一件事與成功率、預估的錢、已經派出去的、上一週的結果（引擎的 awayView） */
    view: (): awayFx.AwayView => { void state.value; return awayFx.awayView(game.k, game.state) },
    /** 派工的錢進哪一種錢（引擎派工規則的 pool） */
    pool: (): 'cred' | 'cash' => ask(() => awayFx.awayRules(game.k).pool, 'cred'),
    /** 派這個人去做這件事、選這個等級的成功率與預估的錢（引擎的 awayChance）；查不到是 null */
    chance: (who: string, job: string, grade?: number): awayFx.AwayChance | null => ask(() => awayFx.awayChance(game.k, game.state, who, job, grade), null),
    /** 這一件現在派不派得了的全部原因（一條一個條件）；可以派是空的 */
    blocks: (who: string, job: string, grade?: number): string[] => ask(() => awayFx.assignBlocks(game.k, game.state, who, job, grade), ['現在查不到。']),
    assign: (input: awayFx.AssignInput): Promise<ActOutcome> => commitDrafts(() => awayFx.assign(game.k, game.state, input), '派工'),
    recallBlock: (who: string): string | null => ask(() => awayFx.recallBlock(game.k, game.state, who), '現在查不到。'),
    recall: (who: string): Promise<ActOutcome> => commitDrafts(() => awayFx.recall(game.k, game.state, who), '叫回來'),
  }
  const shop = {
    /** 這一處的店面（種類、階段、店長、這一週的預估與式子的每一項、附帶、上一週的結果）；沒有店是 null（引擎的 shopView） */
    view: (base?: string): homeFx.ShopView | null => ask(() => homeFx.shopView(game.k, game.state, base), null),
    /** 能開哪幾種店面與擋下的原因（引擎的 shopKinds） */
    kinds: (base?: string): homeFx.KindOption[] => ask(() => homeFx.shopKinds(game.k, game.state, base), []),
    /** 每種店面的資料：基礎營收、經營看哪一項基本功、附帶一行（引擎的 shopKindTable） */
    kindTable: (): homeFx.ShopKindEntry[] => ask(() => homeFx.shopKindTable(game.k), []),
    openBlock: (o: homeFx.OpenOpts): string | null => ask(() => homeFx.openShopBlock(game.k, game.state, o), '現在查不到。'),
    open: (o: homeFx.OpenOpts): Promise<ActOutcome> => commitDrafts(() => homeFx.openShop(game.k, game.state, o), '開店'),
    closeBlock: (base?: string): string | null => ask(() => homeFx.closeShopBlock(game.k, game.state, base), '現在查不到。'),
    close: (base?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.closeShop(game.k, game.state, base), '結束營業'),
    managerBlock: (o: homeFx.ManagerOpts): string | null => ask(() => homeFx.setManagerBlock(game.k, game.state, o), '現在查不到。'),
    setManager: (o: homeFx.ManagerOpts): Promise<ActOutcome> => commitDrafts(() => homeFx.setManager(game.k, game.state, o), '店長'),
    /** 每週帳單的店面兩列（營收、營運費）各對到哪一家店的畫面資料：給帳單旁邊「?」的式子（引擎的 incomeLineId、upkeepLineId） */
    lineViews: (): Record<string, homeFx.ShopView> => ask(() => {
      const out: Record<string, homeFx.ShopView> = {}
      for (const b of homeFx.shopBases(homeFx.readHome(game.state))) {
        const v = homeFx.shopView(game.k, game.state, b.id)
        if (v) { out[homeFx.incomeLineId(b)] = v; out[homeFx.upkeepLineId(b)] = v }
      }
      return out
    }, {}),
    /** 人現在站在自己的店裡的那一處（引擎的 ownShopHere）；不在是 null */
    hereBase: (): string | null => { void state.value; return ask(() => homeFx.ownShopHere(game.k, game.state)?.id ?? null, null) },
    shiftBlock: (hours: number, base?: string, withId?: string): string | null => ask(() => homeFx.shopShiftBlock(game.k, game.state, hours, { ...(base ? { base } : {}), ...(withId ? { with: withId } : {}) }), '現在查不到。'),
    /** 在自己的店工作；with 是名冊上要一起顧店的人（引擎的 shopShiftBlock 說帶不帶得了） */
    shift: (hours: number, base?: string, withId?: string): Promise<ActOutcome> => commitDrafts(() => homeFx.workShift(game.k, game.state, hours, { ...(base ? { base } : {}), ...(withId ? { with: withId } : {}) }), '在自己的店工作'),
    /** 一樓店面那張圖的 id（版面的第二張圖）；這一處不是三級是 null */
    sheet: (base?: string): string | null => { void state.value; const b = homeBase(base); return b ? homeFx.shopSheetOf(game.k, b) : null },
  }
  const idol = {
    /** 偶像面板：人氣、親衛隊的級與樣子、這一週還能動用幾次、能叫他們做什麼與灰掉的原因（引擎的 idolView） */
    view: (who?: string): idolFx.IdolView | null => ask(() => idolFx.idolView(game.k, game.state, who), null),
    useGuard: (what: idolFx.GuardWhat): Promise<ActOutcome> => commitDrafts(() => idolFx.useGuard(game.k, game.state, { what }), '動用親衛隊'),
    /** 隊上會「唱出來」的人（引擎的 singers；v0.1.8 G12）：沒有人會就是空的，畫面不畫這一項 */
    singers: (): Array<{ id: string; name: string }> => ask(() => idolFx.singers(game.k, game.state).map((id) => ({ id, name: personName(id) })), []),
    /** 唱一首花幾個時段（引擎的規則表） */
    singSlots: (): number => ask(() => idolFx.idolRules(game.k).sing.slots, idolFx.DEFAULT_IDOL_RULES.sing.slots),
    singBlock: (o: idolFx.SingInput): string | null => ask(() => idolFx.singBlock(game.k, game.state, o), '現在唱不了。'),
    /** 這一首會多多少訂閱與人氣：引擎做好的那一份報告裡的效果句子（只做不提交）；唱不了是空的 */
    singLines: (o: idolFx.SingInput): string[] => ask(() => (idolFx.singBlock(game.k, game.state, o) ? [] : idolFx.singOut(game.k, game.state, o).timeline[0]?.data?.effect_lines as string[] | undefined ?? []), []),
    sing: (o: idolFx.SingInput): Promise<ActOutcome> => commitDrafts(() => idolFx.singOut(game.k, game.state, o), '唱出來'),
  }

  // ---- 人（M2-ui-people）：全部轉接 features/npcs、roster、favors、abilities，畫面不算 DC、成功率、親密度的階段、容量 ----
  /** 查內容的名字（顯示用，不是規則） */
  const nameIn = (kind: string, id: string): string => game.k.content.get<{ id: string; name?: string; short?: string }>(kind, id)?.name ?? id
  const peopleLook = {
    tag: (id: string): string => nameIn('tendency_tag', id),
    faction: (id: string): string => game.k.content.get<{ id: string; short?: string; name?: string }>('faction', id)?.short ?? nameIn('faction', id),
    path: (id: string): string => nameIn('path', id),
    item: (id: string): string => nameIn('item', id),
    place: (loc: { district?: string; block?: string; facility?: string }): string => placeName(loc),
  }
  const people = {
    look: peopleLook,
    /** 這個位置、時段與星期對得上出沒表的人（引擎的 npcsHere） */
    here: (): Npc[] => { void state.value; return npcsHere(game.k, game.state) },
    /** 這間店誰在顧、站得夠不夠近（引擎的 counterOf）；不在店裡是 null */
    counter: byState((): Counter | null => counterOf(game.k, game.state, { people: peopleNow() })),
    /** 附近的人（引擎的 nearbyPeople）：near 是相鄰而且現在有事可做的，folded 是其他看得到的人（寫原因、帶「走過去」）；名單、順序、原因都是引擎的 */
    nearby: byState((): { near: NearbyPerson[]; folded: NearbyPerson[] } => nearbyPeople(game.k, game.state, { people: peopleNow() })),
    /** 這張圖上看得到的無名路人（引擎的 passersHere；只讀）：名字、格子與現在在做什麼（doing）；點路人的畫面用它寫一句（0io） */
    passers: byState((): PasserView[] => passersHere(game.k, game.state, { people: peopleNow() })),
    /** 遠端傳訊的選單（關係頁的「傳訊」）：每一項能不能做、原因、DC、成功率；話題帶 topic（任務話題由 quest.talk 帶 remote 做） */
    messageOptions: (id: string): MessageView[] => { void state.value; return messageOptions(game.k, game.state, id) },
    /** 送出一則傳訊（傳訊聊天、問近況、約見面；約見面的 where 是街區 id，不給就是現在站的街區）：被擋下的原因是引擎的 */
    message: (kind: MsgKind, id: string, extra: { where?: string } = {}): Promise<ActOutcome> => {
      try {
        return act(messageInput(game.k, game.state, kind, id, extra))
      } catch (e) {
        return Promise.resolve({ status: 'refused', reason: reasonOf(e) ?? '現在傳不了訊。', reports: [] })
      }
    },
    npc: (id: string): Npc | null => { void state.value; return npcOf(game.k, game.state, id) ?? null },
    /**
     * 畫面上的年齡：固定人物的內容沒寫年齡（存檔也沒改過）時寫「年齡不明」。引擎補給他的預設值只在內部用（照樣是成年人），
     * 這裡只管顯示，不影響任何判斷。
     */
    ageText: (id: string): string => {
      void state.value
      const n = npcOf(game.k, game.state, id)
      if (!n) return ''
      const unknown = n.source === 'fixed' && !Number.isSafeInteger(game.k.content.get<{ id: string; age?: unknown }>('npc', id)?.age) && readNpcs(game.state).over[id]?.age === undefined
      return unknown ? '年齡不明' : `${n.age} 歲`
    },
    /** 認識的人（有關係條目）的 id */
    known: (): string[] => { void state.value; return Object.keys(readNpcs(game.state).rel).sort() },
    rel: (id: string): Relation | null => { void state.value; return relationOf(game.state, id) ?? null },
    affinity: (id: string): number => { void state.value; return meterOf(game.k, game.state, 'affinity', id) },
    stage: (id: string): StageView => { void state.value; return affinityStage(meterOf(game.k, game.state, 'affinity', id)) },
    /** 忠誠（名冊上的人才有意義；不在名冊上是 null） */
    loyalty: (id: string): number | null => { void state.value; return Object.hasOwn(readRoster(game.state).members, id) ? meterOf(game.k, game.state, 'loyalty', id) : null },
    /** 對這個人每一種互動：能不能做、原因、DC 與成功率（引擎的 interactions） */
    interactions: (id: string): InteractionView[] => { void state.value; return interactions(game.k, game.state, id) },
    /** 送出一個互動（主動行動：先擲骰再判定）；被擋下的原因是引擎的 */
    interact: (kind: InteractKind, id: string, extra: InteractExtra = {}): Promise<ActOutcome> => {
      try {
        return act(interactInput(game.k, game.state, kind, id, extra))
      } catch (e) {
        return Promise.resolve({ status: 'refused', reason: reasonOf(e) ?? '現在做不了。', reports: [] })
      }
    },
    /** 稱呼（NPC_SYSTEM 7.0）：你怎麼叫他、他怎麼叫你；沒填的是空字串。字數上限、能不能改與原因是引擎的 */
    callNames: (id: string): { call_them: string; call_me: string } => { void state.value; const c = callNamesOf(game.state, id); return { call_them: c.call_them ?? '', call_me: c.call_me ?? '' } },
    callMax: CALL_MAX,
    /** 稱呼範例（引擎的 callExamples；內容篩選與排序是引擎的）：只是可以點的字，點了填進輸入框，玩家照樣自己寫 */
    callExamples: (side: 'them' | 'me'): Array<{ id: string; text: string; group: string | null }> => { void state.value; return ask(() => callExamples(game.k, game.state, side), []) },
    callNamesBlock: (id: string, names: { call_them: string; call_me: string }): string | null => { void state.value; return callNamesBlock(game.state, id, names) },
    /** 改稱呼：玩家寫的字原樣送出（空字串是清掉） */
    setCallNames: (id: string, names: { call_them: string; call_me: string }) => commitDrafts(() => callNamesDraft(game.k, game.state, id, names), '改稱呼'),
    /** 送禮附的一句話字數上限（引擎的 GIFT_NOTE_MAX） */
    giftNoteMax: GIFT_NOTE_MAX,
    /** 還不認識的人在這裡：先認識他（引擎的 meetNpc） */
    meet: (id: string) => commitDrafts(() => meetNpc(game.k, game.state, id), '認識'),
    watch: (id: string, on: boolean) => commitDrafts(() => watchNpc(game.k, game.state, id, on), on ? '關注' : '取消關注'),
    /** 共同記憶：這個人的（照引擎的檢索取前幾筆，沒給 limit 就是引擎的預設）或全部 */
    recall: (id: string, limit?: number): Memory[] => {
      void state.value
      const l = game.state.location
      return recall(game.k, game.state, { who: id, where: { ...(l.district ? { district: l.district } : {}), ...(l.block ? { block: l.block } : {}), ...(l.facility ? { facility: l.facility } : {}) }, ...(limit !== undefined ? { limit } : {}) })
    },
    /** 這個人參與過的記憶（引擎的 memoriesWith，新到舊）；不是檢索 */
    memoriesOf: (id: string): Memory[] => { void state.value; return memoriesWith(game.state, id) },
    editMemory: (id: string, patch: MemoryPatch) => commitDrafts(() => editMemory(game.k, game.state, id, patch), '改記憶'),
    forgetMemory: (id: string) => commitDrafts(() => forgetMemory(game.k, game.state, id), '刪記憶'),
    news: (id: string): NewsItem[] => { void state.value; return newsOf(game.state, id) },
    /** 生成的人的細節（填表 flavor_roster 寫進 actor.ext.flavor；沒有是 null）：欄位原樣給，空字串的不給 */
    flavor: (id: string): Array<{ key: string; label: string; text: string }> | null => {
      void state.value
      const f = game.state.actors[id]?.ext.flavor
      if (!f || typeof f !== 'object') return null
      const LABEL: Array<[string, string]> = [['appearance', '外觀'], ['personality', '性格'], ['background', '背景'], ['job', '職業'], ['quirk', '口癖'], ['hook', '鉤子']]
      const rows = LABEL.flatMap(([key, label]) => { const v = (f as Record<string, unknown>)[key]; return typeof v === 'string' && v !== '' ? [{ key, label, text: v }] : [] })
      return rows.length ? rows : null
    },
    /** 重逢時 AI 寫的近況（填表 npc_news 寫進 actor.ext.npc_news.text；沒有是 null） */
    newsText: (id: string): string | null => {
      void state.value
      const n = game.state.actors[id]?.ext.npc_news as { text?: unknown } | undefined
      return n && typeof n.text === 'string' && n.text !== '' ? n.text : null
    },
    /** 「請他幫一個大忙」之前：問 AI 列談判的做法（讀表 npc_act；goal 是玩家寫的一句，原樣給，可以不寫）。AI 關著用引擎的退路三條 */
    askBigOptions: (id: string, goal?: string): Promise<FormResult> => game.readForm('npc_act', { npc: id, ...(goal !== undefined && goal !== '' ? { goal } : {}) }),
    /** 照選的那一列做「請他幫一個大忙」（引擎的 dealInput 組輸入，主動行動先擲骰再判定）；row 是 askBigOptions 的 options 其中一列 */
    askBig: (id: string, row: unknown): Promise<ActOutcome> => {
      try {
        return act(npcDealInput(game.k, game.state, id, row))
      } catch (e) {
        return Promise.resolve({ status: 'refused', reason: reasonOf(e) ?? '現在做不了。', reports: [] })
      }
    },
    /** 和這個人的互動紀錄（引擎的報告）：最近 limit 則，新的在前（LogView 收的順序；以前給舊的在前，打開視窗停在最舊的一則，0ih） */
    talkLog: (id: string, limit = 12): EngineLogEntry[] => {
      void state.value
      return game.state.reports.filter((r) => r.args?.target === id && r.action !== 'ui.legacy' && r.action !== TEXT_FILL).slice(-limit).reverse()
        .map((r) => logEntryOf(r, (c: Change[]) => describeChanges(game.state, c), placeName))
    },
    /** 名冊：容量、成員（出場費、忠誠、有空沒有）、候選人、同行 */
    roster: () => { void state.value; return rosterView(game.k, game.state) },
    isRunner: (id: string): boolean => { void state.value; return rosterIsRunner(game.state, id) },
    /** 某人此刻在哪（引擎的 whereNowView；純讀）：名字、這一塊與否、走過去的下一塊街區；不在任何地方是 null */
    whereNow: (id: string): WhereNowView | null => { void state.value; return whereNowView(game.k, game.state, id) },
    /** 招募：現在能不能（引擎的原因）、DC 與每一條來源、成功率 */
    recruitInfo: (id: string): { block: string | null; /** 招募要站到旁邊（引擎 npcs 的 nearBlock；0kx-C：在這一塊卻不在街區圖上、看不到、不相鄰的人以前按了沒反應） */ far: string | null; dc: number; mods: Array<{ label: string; value: number }>; chance: number | null } => {
      void state.value
      const block = rosterRecruitBlock(game.k, game.state, id)
      const npc = npcOf(game.k, game.state, id)
      const far = npc ? npcNearBlock(game.k, game.state, npc) : null
      const d = recruitDc(game.k, game.state, id)
      const def = game.k.actions.get('npc_recruit')
      const input = { kind: 'npc_recruit', target: id }
      let chance: number | null = null
      try { chance = def ? successChance(game.k, game.state, def, input, d.dc) : null } catch { chance = null }
      return { block, far, dc: d.dc, mods: d.mods, chance }
    },
    recruit: (id: string): Promise<ActOutcome> => {
      try {
        return act(recruitInput(game.k, game.state, id))
      } catch (e) {
        return Promise.resolve({ status: 'refused', reason: reasonOf(e) ?? '現在招募不了。', reports: [] })
      }
    },
    /** 把成員拿出名冊（引擎的 leave） */
    removeMember: (id: string) => commitDrafts(() => rosterLeave(game.state, id, 'removed'), '拿出名冊'),
    /** 這個人是候選人嗎（候選人名單的列） */
    candidates: (): RosterCandidate[] => { void state.value; return readRoster(game.state).candidates },
    /** 一個人的人物卡（M6-ui-people）：三段描述（npcDescOf；固定 NPC 才有）、關係標籤、等確認的提議、下一道好感度門檻（只有 at 與一句說明）。引擎的 npcView */
    view: (id: string): NpcView | null => { void state.value; return npcView(game.k, game.state, id) ?? null },
    /** 關係標籤的清單（內建五個加內容的）：下拉用 */
    relTags: (): Array<{ id: string; name: string }> => { void state.value; return relTags(game.k) },
    /** 自己改標籤（tag 是 null 就是清除）：現在不行的原因是引擎的 */
    relBlock: (id: string, tag: string | null): string | null => { void state.value; return npcSetRelBlock(game.k, game.state, id, tag) },
    setRel: (id: string, tag: string | null) => commitDrafts(() => npcSetRel(game.k, game.state, id, tag), '改關係標籤'),
    /** 等玩家確認的提議（照引擎的順序；確認、不要都用它的位置） */
    relPending: () => { void state.value; return npcRelPending(game.state) },
    confirmRel: (index: number) => commitDrafts(() => npcConfirmRel(game.k, game.state, index), '確認關係標籤'),
    dismissRel: (index: number) => commitDrafts(() => npcDismissRel(game.k, game.state, index), '不採用關係標籤'),
    /** NPC 日子的三個數字（幾天擲一次、補擲上限、專情的門檻）：引擎的 lifeSettings；範圍與夾值是引擎的 */
    lifeSettings: (): LifeSettings => { void state.value; return npcLifeSettings(game.state, game.k) },
    setLifeSettings: (patch: Partial<LifeSettings>) => commitDrafts(() => npcSetLifeSettings(game.k, game.state, patch), '改 NPC 日子的規則'),
    /** 人情：欠你的與你欠的（引擎的 favorsOf） */
    favors: (): FavorsState => { void state.value; return favorsOf(game.state) },
    /** 人情的對象（角色、固定 NPC 或勢力）的名字；臨時人物離場後用記下時的名字（引擎的 favorWho），舊存檔沒記的從紀錄裡找 */
    favorName: (who: string, f?: Favor): string => {
      if (!(who in state.value.actors) && game.k.content.has('faction', who)) return peopleLook.faction(who)
      const noted = f ? favorWho(game.k, state.value, f) : who
      return noted !== who ? noted : personName(who)
    },
    favorUseBlock: (id: string): string | null => { void state.value; return favorSpendBlock(game.k, game.state, { id }) },
    favorUse: (id: string) => commitDrafts(() => favorSpend(game.k, game.state, { id }), '用掉人情'),
    /** 答應還這一筆：現在不行的原因、要花幾分鐘（都是引擎的） */
    favorAnswerBlock: (id: string): string | null => { void state.value; return favorCallBlock(game.k, game.state, id) },
    favorAnswerMinutes: (f: Pick<Favor, 'size'>): number => favorCallMinutes(game.k, f.size),
    /** 答應（do：花一段時間、清掉）或回絕（refuse） */
    favorAnswer: (id: string, answer: 'do' | 'refuse') => commitDrafts(() => favorCall(game.k, game.state, id, answer), answer === 'do' ? '答應' : '回絕'),
  }

  // ---- 主畫面的小隊與狀態列的敵對值：讀引擎的隊伍、生命值、感載與量表 ----
  const statOf = (id: string, stat: string, fallback: number): number => (game.k.stats.hasStat(stat) ? Math.max(1, game.k.stats.stat(game.state, id, stat)) : fallback)
  /**
   * 小隊（引擎的 state.party；生命值與感載上限是引擎的衍生數值 max_hp、load_cap）。主職是路數的名字（沒有路數的主角不寫）
   * 每個人問四個衍生數值，每一個都要從頭算那個人的被動效果：整段包在引擎的 k.passives.keepAll 裡，同一份狀態、同一個人只算一次（0dj、v0.1.8 P2；結果一樣）
   */
  const partyRows = byState((): PartyMember[] => {
    const s = game.state
    return passivesNow()(() => s.party.flatMap((id): PartyMember[] => {
      const a = s.actors[id]
      if (!a) return []
      const main = (Array.isArray(a.ext.paths) ? a.ext.paths as Array<{ path: string; slot: string }> : []).find((p) => p.slot === 'main')
      return [{ id, name: a.name, role: main ? peopleLook.path(main.path) : '', sink: a.sink, hp: [a.hp, statOf(id, 'max_hp', Math.max(1, a.hp))], load: [a.load, statOf(id, 'load_cap', Math.max(1, a.load))], afterglow: a.afterglow, ...(game.k.stats.hasStat('afterglow_cap') ? { afterglowCap: game.k.stats.stat(game.state, id, 'afterglow_cap') } : {}), me: id === s.pc, ...(body.painBlind(id) ? { hpBlur: true } : {}) }]
    }))
  })
  /** 敵對值清單（引擎的 hostilityView：floor 已是永久與有期限取較高，floor_days 是有期限的那一個剩幾天） */
  function hostilityRows(): HostilityRow[] {
    void state.value
    return hostilityView(game.k, game.state)
  }
  /** 敵對值最高的幾個勢力（引擎的量表 hostility；0 的不列）。名字是勢力的短名 */
  function hostilityTop(n = 2): Array<[string, number]> {
    void state.value
    return game.k.content.list<{ id: string }>('faction')
      .map((f): [string, number] => [peopleLook.faction(f.id), meterOf(game.k, game.state, 'hostility', f.id)])
      .filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n)
  }


  // ---- 內海分頁：甲板、構裝槽、SKIN、腳本（features/deck；M3-ui-deck）。這裡只轉接，能不能裝、為什麼、數字都是引擎的答案 ----
  const deckStat = (id: string): number => { const pc = game.state.pc; return pc !== null && game.k.stats.hasStat(id) ? game.k.stats.stat(game.state, pc, id) : 0 }
  const deck = {
    /** 現在的主角（沒有是 null） */
    get actor(): string | null { void state.value; return game.state.pc },
    /** 整頁唯讀的原因（戰鬥中、網內的行程進行中……；引擎的那一句）；可以動是 null */
    lock: (): string | null => { void state.value; return game.blockOf('commit:deck.install') },
    view: (): DeckView | null => { void state.value; return game.state.pc === null ? null : deckView(game.k, game.state, game.state.pc) },
    /** 現在穿著的 SKIN 的 id（引擎的 wornSkin，讀 ext.deck.skin；沒有甲板的角色也有）；沒穿是 null */
    wornSkin: (): string | null => { void state.value; return game.state.pc === null ? null : wornSkin(game.k, game.state, game.state.pc)?.id ?? null },
    /** 構裝的內容（畫面寫它的種類與數字；查不到是 undefined） */
    construct: (id: string): ConstructEntry | undefined => game.k.content.get<ConstructEntry>('construct', id),
    /** 構裝或快駭程式的等級與合法性（背包、商店「賣」分頁顯示用）；快駭程式照商店的 programItem 取最低一級（0kx-C） */
    program: (id: string): { grade?: number; legal?: string } | undefined => {
      const c = game.k.content.get<ConstructEntry>('construct', id)
      if (c) return c as { grade?: number; legal?: string }
      const t = tradeProgramItem(game.k, id)
      return t && t.category === ('quickhack' as never) ? { grade: t.grade, legal: t.legal } : undefined
    },
    /** 網內的數字（引擎的衍生數值）；沒有主角全是 0 */
    numbers: () => {
      void state.value
      const pc = game.state.pc
      const info = pc === null ? null : deckOf(game.k, game.state, pc)
      return {
        ramMax: deckStat('ram_max'), ramRegen: deckStat('ram_regen'), guard: deckStat('net_guard'), firewall: deckStat('deck_firewall'), slots: deckStat('deck_slots'), reserved: deckStat('deck_slots_reserved'),
        loadCap: deckStat('load_cap'), layers: deckStat('afterglow_cap'), grade: deckStat('deck_grade'), hasDeck: info?.has ?? false,
      }
    },
    /** 同步四檔：名字、開得到不到（上限那一檔以下可以）、開不了的原因（引擎每個沒夠的條件一句） */
    sync: (): { cap: string; gears: Array<{ id: string; name: string; ok: boolean; why: string[] }> } | null => {
      void state.value
      const pc = game.state.pc
      if (pc === null) return null
      const rule = syncRuleOf(game.k.content)
      return { cap: syncCapOf(game.k, game.state, pc), gears: SYNC_GEARS.map((g) => { const why = syncBlocks(game.k, game.state, pc, g); return { id: g, name: `${rule.gears[g].name}檔`, ok: why.length === 0, why } }) }
    },
    /** 帶著的腳本（原樣，改的時候整份換） */
    scriptList: (): ScriptEntry[] => { void state.value; return game.state.pc === null ? [] : deckExtOf(game.state, game.state.pc).scripts.map((s) => ({ ...s })) },
    /** 這一件現在裝不裝得上：不行是引擎的原因（借來的槽不能自己換、槽滿了……） */
    installBlock: (item: string): string | null => ask(() => (game.state.pc === null ? NO_PC : deckInstallBlock(game.k, game.state, game.state.pc, item)), NO_PC),
    install: (item: string): string | null => commitGear((pc) => deckInstallDraft(game.k, game.state, pc, item)),
    remove: (item: string): string | null => commitGear((pc) => deckRemoveDraft(game.k, game.state, pc, item)),
    equip: (uid: string | null): string | null => commitGear((pc) => deckEquipDraft(game.k, game.state, pc, uid)),
    skin: (item: string | null): string | null => commitGear((pc) => deckSkinDraft(game.k, game.state, pc, item)),
    /** 這一份腳本清單帶不帶得了（引擎的原因；可以是 null） */
    scriptsBlock: (list: ScriptEntry[]): string | null => { void state.value; return game.state.pc === null ? '還沒有主角。' : deckScriptsBlock(game.k, game.state, game.state.pc, list) },
    scripts: (list: ScriptEntry[]): string | null => commitGear((pc) => deckScriptsDraft(game.k, game.state, pc, list)),
    /** 化身（M4-scene-net）：內海的場景裡的樣子。部位只有加裝、尾、觸手，最多存 AVATAR_SAVES_MAX 套；數字與擋住的原因是引擎的 */
    avatar: {
      get: (): Avatar | null => { void state.value; return game.state.pc === null ? null : avatarOf(game.state, game.state.pc) },
      /** 可以開的部位的 id、五個性別值、最多存幾套（引擎的常數；名字是畫面的） */
      parts: AVATAR_PARTS as readonly string[],
      genders: AVATAR_GENDERS as readonly string[],
      /** 外觀描述的字數上限（引擎的 AVATAR_TEXT_MAX） */
      textMax: AVATAR_TEXT_MAX,
      savesMax: AVATAR_SAVES_MAX,
      /** 這樣改現在行不行：不行是引擎的原因，行是 null */
      block: (o: AvatarOpts): string | null => { void state.value; return game.state.pc === null ? '還沒有主角。' : avatarBlock(game.k, game.state, game.state.pc, o) },
      set: (o: AvatarOpts): string | null => commitGear((pc) => avatarDraft(game.k, game.state, pc, o)),
    },
    /**
     * 帶潛（M7-ui-net；NETRUNNING 第 3 節）：主角有自己的甲板時，把甲板上裝著的構裝借給沒有甲板的隊友。
     * 能不能借、原因、一次借幾槽都是引擎的 lendBlock、lendDraft、lentTo；這裡只轉接、排名字。
     */
    lend: {
      /** 現在借出去的（給誰、哪幾件、幾槽）；沒有是 null */
      now: (): { to: string; toName: string; ids: string[]; names: string[]; slots: number } | null => ask(() => {
        const pc = game.state.pc
        const l = pc === null ? null : lentTo(game.k, game.state, pc)
        return l ? { ...l, toName: game.state.actors[l.to]?.name ?? l.to, names: l.ids.map((id) => game.k.content.get<{ id: string; name?: string }>('construct', id)?.name ?? id) } : null
      }, null),
      /** 隊友（不含主角），每人現在的甲板：自己有、借來的（from 是帶他的人）、沒有 */
      mates: (): Array<{ id: string; name: string; deck: 'own' | 'borrowed' | 'none'; from: string | null; fromName: string | null }> => ask(() => game.state.party.filter((id) => id !== game.state.pc && game.state.actors[id]).map((id) => {
        const d = deckOf(game.k, game.state, id)
        return { id, name: game.state.actors[id]!.name, deck: d.source === 'borrowed' ? 'borrowed' as const : d.has ? 'own' as const : 'none' as const, from: d.from ?? null, fromName: d.from ? (game.state.actors[d.from]?.name ?? d.from) : null }
      }), []),
      /** 某人的甲板是不是借來的（角色卡、名冊顯示「借來的」用）；from 是帶他的人 */
      borrowedOf: (id: string): { from: string; fromName: string; slots: number } | null => ask(() => {
        const d = deckOf(game.k, game.state, id)
        return d.source === 'borrowed' && d.from ? { from: d.from, fromName: game.state.actors[d.from]?.name ?? d.from, slots: d.capacity } : null
      }, null),
      /** 借給他這幾件現在行不行（空陣列是收回）：不行是引擎的原因 */
      block: (to: string, ids: string[]): string | null => ask(() => (game.state.pc === null ? NO_PC : lendBlock(game.k, game.state, game.state.pc, to, ids)), NO_PC),
      /** 借出（空陣列是收回）；被擋下回傳引擎的原因，做完是 null */
      set: (to: string, ids: string[]): string | null => commitGear((pc) => lendDraft(game.k, game.state, pc, to, ids)),
    },
  }

  // ---- 夜課的學習（M4-ui-scene）：全部轉接 features/nightclass 與 scene；開階、看得到哪些、學得了學不了與原因都是引擎的 ----
  const night = {
    /** 五個分支各自開到幾階、看得到的技能（狀態：學會了、能學、階沒開、條件不夠）、現在的體悟；沒有主角是 null */
    list: (): NightListView | null => { void state.value; return game.state.pc === null ? null : nightList(game.k, game.state, game.state.pc) },
    /** 共鳴的清單（night_resonance）：每一筆它的分支與階、有沒有生效、一句說明；照內容的順序。生不生效是引擎的 resonanceOf（不在場景裡，照雙人算） */
    resonances: (): Array<{ id: string; name: string; branch: string; tier: number; desc: string; on: boolean }> => {
      void state.value
      if (!game.k.content.hasKind(RESONANCE_KIND)) return []
      const on = game.state.pc === null ? [] : resonanceOf(game.k, game.state, game.state.pc, false).ids
      return game.k.content.list<{ id: string; name?: string; branch?: string; tier?: number; desc?: string }>(RESONANCE_KIND).map((r) => ({
        id: r.id, name: r.name ?? r.id, branch: r.branch ?? '', tier: r.tier ?? 0, desc: r.desc ?? '', on: on.includes(r.id),
      }))
    },
    /** 技能的內容（說明、掛的標籤的名字）；顯示用 */
    skill: (id: string): { desc: string; how: string; tagName: string | null } => {
      const e = game.k.content.get<{ id: string; desc?: string; how?: string; tag?: string }>(NIGHT_SKILL_KIND, id)
      return { desc: e?.desc ?? '', how: e?.how ?? '', tagName: e?.tag ? (game.k.content.get<{ id: string; name?: string }>('tendency_tag', e.tag)?.name ?? e.tag) : null }
    },
    /** 現在學不學得了：學得了是 null，否則是引擎的第一個原因（戰鬥中、場景進行中也擋） */
    learnBlock: (id: string): string | null => { void state.value; return game.state.pc === null ? '還沒有主角。' : nightLearnBlock(game.k, game.state, game.state.pc, id) },
    learn: (id: string): string | null => commitGear((pc) => nightLearnDraft(game.k, game.state, pc, id)),
  }

  // ---- 角色的成人分頁（UI 8.2 節）：傾向、性經歷、豔名都讀引擎（lewd 的 tendencyOf、scene 的 sexRecordOf、量表 fame）；只讀 ----
  const adult = {
    /** 傾向：四條軸（等級）與每條軸上「有」或「深」的標籤（潛在的、被內容篩選關掉的不列）；沒有主角是空的 */
    tendency: (): Array<{ axis: string; name: string; level: number; tags: Array<{ id: string; name: string; deep: boolean }> }> => {
      void state.value
      const pc = game.state.pc
      if (pc === null || !game.state.actors[pc]) return []
      const t = tendencyOf(game.state, pc)
      const entries = game.k.content.hasKind(TAG_KIND) ? game.k.content.list<TagEntry>(TAG_KIND) : []
      return AXES.map((axis) => ({
        axis, name: AXIS_NAME[axis], level: t.axes[axis],
        tags: entries.filter((e) => e.axis === axis && (t.tags[e.id] === 'has' || t.tags[e.id] === 'deep') && contentAllowed(game.state.rules, e.id)).map((e) => ({ id: e.id, name: e.name, deep: t.tags[e.id] === 'deep' })),
      }))
    },
    /** 性經歷：次數、對象的人數、第一次、最喜歡的人（名字）；引擎的 sexRecordOf */
    sex: (): { times: number; partners: number; services: number; first: { who: string; note: string } | null; favorite: string | null } => {
      void state.value
      const pc = game.state.pc
      const r = sexRecordOf(pc === null ? undefined : game.state.actors[pc])
      const nm = personName
      return { times: r.times, partners: r.partners, services: r.service_times, first: r.first ? { who: nm(r.first.with), note: r.first.note } : null, favorite: r.favorite ? nm(r.favorite) : null }
    },
    /** 豔名：每一區各一格（引擎的量表 fame，照區）；在哪一區是引擎的世界視圖 */
    fame: (): Array<{ id: string; name: string; value: number; here: boolean }> => {
      void state.value
      if (!game.k.meters.has('fame')) return []
      const here = worldView(game.k, game.state).district?.id ?? null
      return cityGraph(game.k).districts.map((d) => ({ id: d.id, name: d.name, value: meterOf(game.k, game.state, 'fame', d.id), here: d.id === here }))
    },
  }

  // ---- 義體、醫療、藥、沉溺（M4-ui-body）：全部轉接 features/cyberware、medical、drugs、sink、lewd，畫面不算費用、成本、機率與原因 ----
  // 每個入口都是「報價（quote）、擋住的原因（block）、送出（動作）」三件：報價與原因問引擎，送出就是提交引擎做好的報告草稿。
  const NO_BODY = '還沒有主角。'
  /** 有主角時用主角 id 問；沒有主角給預設值。每次都讀引擎現在的狀態 */
  function onPc<T>(f: (pc: string) => T, none: T): T {
    void state.value
    const pc = game.state.pc
    if (pc === null || !game.state.actors[pc]) return none
    try {
      return f(pc)
    } catch (e) {
      return failedAs(e, none)
    }
  }
  /** 提交一份引擎做好的草稿（有主角才做）；被擋下回傳引擎的原因 */
  function doOnPc(make: (pc: string) => ReportDraft): string | null {
    const pc = game.state.pc
    if (pc === null || !game.state.actors[pc]) return NO_BODY
    return commitMade(() => make(pc))
  }
  /** 誰能替主角動刀：引擎的 surgeons（診所、主角自己），加上隊上現在自己動得了刀的人（一人一項，by 是他） */
  const surgeonsFor = (pc: string): Array<cyberware.SurgeonOption & { by?: string }> => [
    ...cyberware.surgeons(game.k, game.state, pc),
    ...game.state.party.filter((id) => id !== pc && !!game.state.actors[id]).flatMap((id) => cyberware.surgeons(game.k, game.state, pc, id).filter((s) => s.id === 'self' && s.block === null).map((s) => ({ ...s, name: `${personName(id)}動刀`, by: id }))),
  ]
  const bagKindOf = (stackId: string): { kind: BodyBagKind; slot: string | null; name: string; grade: number } | null => {
    const bp = game.k.content.get<{ id: string; kind?: string; slot?: string; name: string; grade: number; deck?: unknown }>('blueprint', stackId)
    if (bp && bp.kind === 'cyberware') return { kind: bp.slot === 'bridge' ? 'bridge' : bp.deck ? 'deck' : 'cyber', slot: bp.slot ?? null, name: bp.name, grade: bp.grade }
    const dk = game.k.content.hasKind('deck') ? game.k.content.get<{ id: string; name: string; grade: number }>('deck', stackId) : undefined
    return dk ? { kind: 'deck', slot: 'brain', name: dk.name, grade: dk.grade } : null
  }
  const body = {
    /** 主角的 id（沒有是 null） */
    get actor(): string | null { void state.value; return game.state.pc },
    /** 身上的義體：每個部位的每一槽（引擎的 cyberView） */
    cyber: (): cyberware.CyberView | null => onPc((pc) => cyberware.cyberView(game.k, game.state, pc), null),
    /** 背包裡能裝的義體（成品與甲板，帶 uid 的） */
    bag: (): BodyBag[] => {
      void state.value
      return game.state.inventory.flatMap((s) => {
        const uid = typeof s.data?.uid === 'string' ? s.data.uid : null
        const info = uid ? bagKindOf(s.id) : null
        return uid && info ? [{ uid, id: s.id, name: info.name, grade: info.grade, kind: info.kind, slot: info.slot }] : []
      })
    },
    /** 背包裡能拿來換的零件（某一類）：key 是交給引擎的名字（有 uid 的給 uid，其餘給零件的 id） */
    partsBag: (type: string): Array<{ key: string; name: string; grade: number; material: string; state: string; qty: number }> => {
      void state.value
      return game.state.inventory.flatMap((s) => {
        const p = stackPart(game.k.content, s)
        if (!p || p.type !== type) return []
        return [{ key: typeof s.data?.uid === 'string' ? s.data.uid : s.id, name: p.name, grade: p.grade, material: p.material, state: p.state, qty: s.qty }]
      })
    },
    /** 設計圖要哪幾類零件（換零件選槽用）：類型與數量 */
    slotsOf: (bp: string): Array<{ type: string; count: number }> => {
      void state.value
      const b = game.k.content.get<{ id: string; require?: Array<{ type: string; count?: number }>; optional?: Array<{ type: string; count?: number }> }>('blueprint', bp)
      return b ? [...(b.require ?? []), ...(b.optional ?? [])].map((n) => ({ type: n.type, count: n.count ?? 1 })) : []
    },
    /** 零件類型的名字（引擎的 partTypeName） */
    typeName: (type: string): string => partTypeName(type),
    /** 屬性與基本功的名字（引擎的內容） */
    names: {
      attr: (id: string): string => game.k.stats.attrName(id as never),
      skill: (id: string): string => game.k.stats.skillName(id),
    },
    /** 身上一件義體的組成：設計圖的資料、每個零件（甲板沒有零件）；找不到是 null */
    compose: (uid: string): { brand: string[]; legal: string; invasiveness: string; allBio: boolean; seams: number; parts: Array<{ type: string; typeName: string; name: string; grade: number; material: string; state: string }> } | null => onPc((pc) => {
      const piece = cyberware.cyberOf(game.state, pc).find((p) => p.uid === uid)
      if (!piece || piece.kind_of === 'deck') return null
      const info = productOf(game.k.content, piece.bp, piece)
      if (!info) return null
      return {
        brand: info.brands, legal: info.legal, invasiveness: info.bp.invasiveness ?? 'light', allBio: info.allBio, seams: info.seams,
        parts: info.parts.map(({ type, part }) => ({ type, typeName: partTypeName(type), name: part.name, grade: part.grade, material: part.material, state: part.state })),
      }
    }, null),
    /** 沒有橋的說明（引擎的 NO_BRIDGE_NOTE：沒感載、沒技能、不能潛入、不能再選接在橋上的義體） */
    noBridgeNote: NO_BRIDGE_NOTE,
    /** 現在站的診所（沒有是 null） */
    clinic: (): { type: string; name: string; grade: 'clinic' | 'unlicensed' | 'black' } | null => { void state.value; return cyberware.clinicHere(game.k, game.state) },
    /** 這個人現在可以請誰動刀（引擎的 surgeons；站在診所是那一種診所，加上條件夠的話自己動刀） */
    surgeons: (): Array<cyberware.SurgeonOption & { by?: string }> => onPc((pc) => surgeonsFor(pc), []),
    /**
     * 診所對話框開不開得了：有人可以動刀（診所、本人、隊上會的人）是 null，沒有是一句話；整個判斷是引擎的 surgeryGate。
     */
    cyberGate: (): string | null => {
      void state.value
      if (game.state.pc === null) return NO_BODY
      return cyberware.surgeryGate(game.k, game.state, game.state.pc)
    },
    /** 診所對話框開得了嗎：義體手術（cyberGate）或蜜腺療養院的身體療程（腳下的設施種類有 bodywork 欄位）擇一 */
    clinicGate: (): string | null => {
      void state.value
      const why = body.cyberGate()
      return why === null || bodyworkFx.bodyworkHere(game.k, game.state) ? null : why
    },
    installQuote: (o: Omit<cyberware.InstallOpts, 'actor'>): cyberware.InstallQuote | null => onPc((pc) => cyberware.installQuote(game.k, game.state, { ...o, actor: pc }), null),
    installBlock: (o: Omit<cyberware.InstallOpts, 'actor'>): string | null => onPc((pc) => cyberware.installBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    install: (o: Omit<cyberware.InstallOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.installDraft(game.k, game.state, { ...o, actor: pc })),
    removeQuote: (o: Omit<cyberware.RemoveOpts, 'actor'>): cyberware.RemoveQuote | null => onPc((pc) => cyberware.removeQuote(game.k, game.state, { ...o, actor: pc }), null),
    removeBlock: (o: Omit<cyberware.RemoveOpts, 'actor'>): string | null => onPc((pc) => cyberware.removeBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    remove: (o: Omit<cyberware.RemoveOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.removeDraft(game.k, game.state, { ...o, actor: pc })),
    bridgeQuote: (o: Omit<cyberware.BridgeOpts, 'actor'>): cyberware.BridgeQuote | null => onPc((pc) => cyberware.bridgeQuote(game.k, game.state, { ...o, actor: pc }), null),
    bridgeBlock: (o: Omit<cyberware.BridgeOpts, 'actor'>): string | null => onPc((pc) => cyberware.swapBridgeBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    swapBridge: (o: Omit<cyberware.BridgeOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.swapBridgeDraft(game.k, game.state, { ...o, actor: pc })),
    /** 橋的四類容量與組成（引擎的衍生數值 bridge_cap_*；沒有橋是全 0） */
    capacity: (): cyberware.BridgeCapacity | null => onPc((pc) => cyberware.bridgeCapacityOf(game.k, game.state, pc), null),
    /** 身上那一座橋的詳細（型號、等級、機能的效果、狀態）；沒有橋是 null */
    bridge: (): cyberware.ViewPiece | null => onPc((pc) => {
      const piece = cyberware.bridgeOf(game.state, pc)
      return piece ? cyberware.viewPiece(game.k, game.state, pc, piece.uid) ?? null : null
    }, null),
    /** 四項橋參數：基本值、有效值（引擎的衍生數值 bridge_*）與每個來源；沒有橋是 null */
    bridgeParams: (): Array<{ id: string; name: string; /** 這一項的效果說明句（引擎的 bridgeParamEffect，數字讀現在的規則） */ effect: string; base: number; value: number; band: number; parts: RollPart[] }> | null => onPc((pc) => {
      const v = lewdBridgeOf(game.k, game.state, pc)
      if (!v) return null
      return BRIDGE_PARAMS.map((p) => {
        const sid = paramStatId(p)
        return { id: p, name: PARAM_NAME[p], effect: bridgeParamEffect(game.k, p), base: v[p].base, value: v[p].value, band: v[p].band, parts: game.k.stats.hasStat(sid) ? game.k.stats.statParts(game.state, pc, sid).filter((x) => x.source !== 'base') : [] }
      })
    }, null),
    /** 授權鎖：身上有鎖的每一件 */
    locks: (): cyberware.LockViewItem[] => onPc((pc) => cyberware.lockView(game.k, game.state, pc), []),
    payBlock: (uid: string, pay?: 'cred' | 'cash'): string | null => onPc((pc) => cyberware.payLockBlock(game.k, game.state, { actor: pc, uid, ...(pay ? { pay } : {}) }), NO_BODY),
    pay: (uid: string, pay?: 'cred' | 'cash'): string | null => doOnPc((pc) => cyberware.payLockDraft(game.k, game.state, { actor: pc, uid, ...(pay ? { pay } : {}) })),
    crackQuote: (uid: string, by?: string): cyberware.CrackQuote | null => onPc((pc) => cyberware.crackQuote(game.k, game.state, { actor: pc, uid, ...(by ? { by } : {}) }), null),
    crackBlock: (uid: string, by?: string): string | null => onPc((pc) => cyberware.crackBlock(game.k, game.state, { actor: pc, uid, ...(by ? { by } : {}) }), NO_BODY),
    crack: (uid: string, by?: string): string | null => doOnPc((pc) => cyberware.crackDraft(game.k, game.state, { actor: pc, uid, ...(by ? { by } : {}) })),
    /** 第三種解鎖：請人偽造授權（引擎的 forge*：夥伴辦擲檢定、中間人辦付成品價的幾成）；價錢、DC、成功率與擋下的原因都是引擎的 */
    forgeQuote: (o: Omit<cyberware.ForgeOpts, 'actor'>): cyberware.ForgeQuote | null => onPc((pc) => cyberware.forgeQuote(game.k, game.state, { ...o, actor: pc }), null),
    forgeBlock: (o: Omit<cyberware.ForgeOpts, 'actor'>): string | null => onPc((pc) => cyberware.forgeBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    forge: (o: Omit<cyberware.ForgeOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.forgeDraft(game.k, game.state, { ...o, actor: pc })),
    /** 身上的藥泵：容量與預裝的藥（引擎的 pumpView） */
    pumps: (): cyberware.PumpView[] => onPc((pc) => cyberware.pumpView(game.k, game.state, pc), []),
    /** 背包裡帶 drug 欄位的東西：放得進藥泵的 block 是 null，放不進去的是引擎的原因（pumpItemBlock） */
    pumpItems: (): Array<{ item: string; name: string; qty: number; block: string | null }> => {
      void state.value
      const seen = new Map<string, number>()
      for (const st of game.state.inventory) seen.set(st.id, (seen.get(st.id) ?? 0) + st.qty)
      return [...seen.entries()].flatMap(([id, qty]) => {
        const e = game.k.content.get<ContentEntry & { name?: string; drug?: unknown; category?: string }>('item', id)
        if (!e || (e.drug === undefined && e.category !== 'drug')) return []
        return [{ item: id, name: e.name ?? id, qty, block: cyberware.pumpItemBlock(game.k, id) }]
      })
    },
    pumpBlock: (o: Omit<cyberware.PumpOpts, 'actor'>): string | null => onPc((pc) => cyberware.pumpBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    pumpLoad: (o: Omit<cyberware.PumpOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.loadPumpDraft(game.k, game.state, { ...o, actor: pc })),
    repairQuote: (o: Omit<cyberware.RepairOpts, 'actor'>): cyberware.RepairQuote | null => onPc((pc) => cyberware.repairQuote(game.k, game.state, { ...o, actor: pc }), null),
    repairBlock: (o: Omit<cyberware.RepairOpts, 'actor'>): string | null => onPc((pc) => cyberware.repairBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    repair: (o: Omit<cyberware.RepairOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.repairDraft(game.k, game.state, { ...o, actor: pc })),
    modifyQuote: (o: Omit<cyberware.ModifyOpts, 'actor'>): cyberware.ModifyQuote | null => onPc((pc) => cyberware.modifyQuote(game.k, game.state, { ...o, actor: pc }), null),
    modifyBlock: (o: Omit<cyberware.ModifyOpts, 'actor'>): string | null => onPc((pc) => cyberware.modifyBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    modify: (o: Omit<cyberware.ModifyOpts, 'actor'>): string | null => doOnPc((pc) => cyberware.modifyDraft(game.k, game.state, { ...o, actor: pc })),
    /** 這個部位要不要選左右（引擎的 partIdOf：部位 id 不是單一部位就要選）：建角用的 blueprint().needsSide 同一個判斷 */
    needsSide: (slot: string | null): boolean => slot !== null && cyberware.partIdOf(slot) === null,
    /** 身上現在生效的被動效果（來源是義體、怪癖、藥、沉溺、戒斷、傷勢……）：引擎的 k.passives */
    passives: (): BodyPassive[] => onPc((pc) => game.k.passives.of(game.state, pc).map((e) => ({ ...e })), []),
    /** 生命值要不要模糊顯示：引擎的衍生數值 hp_blur（痛覺編輯器生效中是 1；cyberView.hp_blur 的同一個答案），介面不認標籤名 */
    painBlind: (id?: string): boolean => {
      void state.value
      const who = id ?? game.state.pc
      if (who === null || who === undefined || !game.state.actors[who] || !game.k.stats.hasStat(cyberware.HP_BLUR_STAT)) return false
      return game.k.stats.stat(game.state, who, cyberware.HP_BLUR_STAT) > 0
    },
    // ---- 醫療 ----
    medical: (by?: string): medical.MedicalView | null => { void state.value; return game.state.pc === null ? null : medical.medicalView(game.k, game.state, by ? { by } : {}) },
    aid: (by: string, target: string): string | null => commitMade(() => medical.aidDraft(game.k, game.state, { by, target })),
    heal: (target: string, pay?: 'cred' | 'cash'): string | null => commitMade(() => medical.clinicHealDraft(game.k, game.state, { target, ...(pay ? { pay } : {}) })),
    woundSurgery: (o: medical.WoundSurgeryOpts): string | null => commitMade(() => medical.woundSurgeryDraft(game.k, game.state, o)),
    // ---- 藥 ----
    drugs: (): drugs.DrugView | null => onPc((pc) => drugs.drugView(game.k, game.state, pc), null),
    useDrug: (item: string): string | null => doOnPc((pc) => drugs.useDraft(game.k, game.state, { actor: pc, item })),
    detox: (drug: string, pay?: 'cred' | 'cash'): string | null => doOnPc((pc) => drugs.detoxDraft(game.k, game.state, { actor: pc, drug, ...(pay ? { pay } : {}) })),
    suppressantBlock: (weekly: boolean): string | null => onPc(() => drugs.suppressantBlock(game.k, game.state, { weekly }), NO_BODY),
    suppressant: (weekly: boolean): string | null => doOnPc(() => drugs.suppressantDraft(game.k, game.state, { weekly })),
    // ---- 沉溺 ----
    sink: (): sink.SinkView | null => onPc((pc) => sink.sinkView(game.k, game.state, pc), null),
    therapyHere: (): sink.TherapyFacility | null => { void state.value; return sink.therapyHere(game.k, game.state) },
    therapyQuote: (o: sink.TherapyOpts = {}): sink.TherapyQuote | null => { void state.value; try { return sink.therapyQuote(game.k, game.state, o) } catch { return null } },
    therapyBlock: (o: sink.TherapyOpts = {}): string | null => ask(() => sink.therapyBlock(game.k, game.state, o), '現在不能做治療。'),
    /** 進傳教所只是開始（引擎的活動 retreat）；之後在 RetreatPanel 待下去或提早離開 */
    therapy: (o: sink.TherapyOpts = {}): string | null => commitMade(() => sink.therapyDraft(game.k, game.state, o)),
    /** 進行中的斷線靜修（哪一間、還剩幾天、結束時最多降多少、進去時的沉溺）；沒有是 null */
    retreat: (): sink.RetreatView | null => { void state.value; return sink.retreatView(game.state) },
    /** 橋現在是關著的嗎（引擎的 k.activity.bridgeClosed：斷線靜修期間為真，技能不算數、容量 0） */
    bridgeClosed: (): boolean => { void state.value; return game.k.activity.bridgeClosed(game.state) },
    stayBlock: (): string | null => ask(() => sink.retreatStayBlock(game.k, game.state), '現在待不下去。'),
    stay: (): string | null => commitMade(() => sink.retreatStayDraft(game.k, game.state)),
    leaveBlock: (): string | null => ask(() => sink.retreatLeaveBlock(game.k, game.state), '現在離不開。'),
    leave: (): string | null => commitMade(() => sink.retreatLeaveDraft(game.k, game.state)),
    /** 被動效果來源的名字（引擎的 PASSIVE_SOURCE_NAMES） */
    sourceName: (source: string): string => (PASSIVE_SOURCE_NAMES as Record<string, string>)[source] ?? source,
  }

  // ---- 身體療程與生殖器手術（M7-ts-ui；features/bodywork）：價錢、天數、原因句、性別都是引擎的，這裡只轉接 ----
  /** 問引擎「現在做不做得了」：照做一份草稿看丟不丟 ActionBlocked，不提交；能做是 null */
  const blockOfDraft = (make: () => ReportDraft): string | null => {
    void state.value
    if (game.state.pc === null || !game.state.actors[game.state.pc]) return NO_BODY
    try { make(); return null } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return why
    }
  }
  const payOpt = (pay?: 'cred' | 'cash', who?: string) => (pay || who ? { ...(pay ? { pay } : {}), ...(who ? { who } : {}) } : undefined)
  const bodywork = {
    /** 給畫面的整理（腳下的療養院、進度、要不要先驗受體、手術有沒有出現、術後休養到什麼時候）；who 是夥伴時看他的；沒有主角是 null */
    view: (who?: string): bodyworkFx.BodyworkView | null => onPc(() => bodyworkFx.bodyworkView(game.k, game.state, who), null),
    /** 名冊上身體有人管的夥伴（同意不夠的也列；原因句在 quote／courseBlock） */
    patients: (): bodyworkFx.BodyPatient[] => onPc(() => bodyworkFx.bodyPatients(game.k, game.state), []),
    /** 這位夥伴現在能不能做療程／手術（同意不夠的原因句，引擎的 companionProblem）；能是 null */
    patientBlock: (who: string, need: 'course' | 'surgery'): string | null => { void state.value; return bodyworkFx.companionProblem(game.k, game.state, bodyworkFx.bodyworkRule(game.k), need, who) },
    /** 進行中的療程的原始紀錄（每格的級數 steps；「第 N／M 次」的 M 只取最大值，不算別的）；沒有是 null */
    running: (who?: string): bodyworkFx.CourseRec | null => { void state.value; return game.state.pc === null ? null : bodyworkFx.readBodywork(game.state, who).course ?? null },
    /** 對象現在的身體（器官、十四欄存的值、私處）；沒有主角是 null */
    sheet: (who?: string): BodySheet | null => onPc((pc) => bodyOf(game.k, game.state, who ?? pc), null),
    /** 一格現在的值（沒存的照預設；形狀類沒存是 null） */
    current: (field: BodyField, who?: string): string | null => onPc((pc) => { const s = bodyOf(game.k, game.state, who ?? pc); return s ? bodyValue(s.body, field, s.gender) : null }, null),
    /** 規則表（只用來顯示「驗受體多少錢」「休養幾天」） */
    rule: (): bodyworkFx.BodyworkRule => { void state.value; return bodyworkFx.bodyworkRule(game.k) },
    quote: (cells: bodyworkFx.CourseCellInput[], who?: string): bodyworkFx.CourseQuote | string => ask(() => bodyworkFx.courseQuote(game.k, game.state, cells, who), NO_BODY),
    courseBlock: (cells: bodyworkFx.CourseCellInput[], pay?: 'cred' | 'cash', who?: string): string | null => blockOfDraft(() => bodyworkFx.courseDraft(game.k, game.state, cells, payOpt(pay, who))),
    course: (cells: bodyworkFx.CourseCellInput[], pay?: 'cred' | 'cash', who?: string): string | null => doOnPc(() => bodyworkFx.courseDraft(game.k, game.state, cells, payOpt(pay, who))),
    /** 停療程不必在療養院、不退錢 */
    stopBlock: (who?: string): string | null => blockOfDraft(() => bodyworkFx.stopDraft(game.k, game.state, who)),
    stop: (who?: string): string | null => doOnPc(() => bodyworkFx.stopDraft(game.k, game.state, who)),
    receptorBlock: (pay?: 'cred' | 'cash', who?: string): string | null => blockOfDraft(() => bodyworkFx.receptorDraft(game.k, game.state, payOpt(pay, who))),
    receptor: (pay?: 'cred' | 'cash', who?: string): string | null => doOnPc(() => bodyworkFx.receptorDraft(game.k, game.state, payOpt(pay, who))),
    surgeryQuote: (plan: bodyworkFx.SurgeryPlan, who?: string): bodyworkFx.SurgeryQuote | string => ask(() => bodyworkFx.surgeryQuote(game.k, game.state, plan, who), NO_BODY),
    surgeryBlock: (plan: bodyworkFx.SurgeryPlan, pay?: 'cred' | 'cash', who?: string): string | null => blockOfDraft(() => bodyworkFx.surgeryDraft(game.k, game.state, plan, payOpt(pay, who))),
    surgery: (plan: bodyworkFx.SurgeryPlan, pay?: 'cred' | 'cash', who?: string): string | null => doOnPc(() => bodyworkFx.surgeryDraft(game.k, game.state, plan, payOpt(pay, who))),
    /** 最近一份 bodywork.* 報告的摘要（做完之後的提示用） */
    lastSummary: (): string | null => { void state.value; return game.state.reports.filter((r) => r.action?.startsWith('bodywork.')).at(-1)?.outcome.summary ?? null },
  }

  // ---- 契約、惡意韌體、調校、蠱惑、請教（M4-ui-contract）：全部轉接引擎的匯出，畫面不算 DC、成功率、價錢、能不能做 ----
  /** 問引擎「現在做不做得了」：引擎擋下就用它的原因（字串答案），其他例外記 console 後回 fallback */
  const ask = <T>(f: () => T, fallback: T): T => { void state.value; try { return f() } catch (e) { return failedAs(e, fallback) } }
  const contract = {
    /** 主角是契約人時的面板（引擎的 boundView；沒有契約是 null） */
    bound: (): contractFx.BoundView | null => ask(() => contractFx.boundView(game.k, game.state), null),
    /** 主角持有的人（引擎的 heldPeople） */
    held: (): Array<{ id: string; home: contractFx.ContractHome }> => ask(() => contractFx.heldPeople(game.state), []),
    /** 持約人那一面的契約頁（引擎的 holderContractView） */
    holder: (npc: string): contractFx.HolderContractView | null => ask(() => contractFx.holderContractView(game.k, game.state, npc), null),
    /** 持約人那一面的事件頁：五種事各自能不能做、原因（引擎的 holderEvents） */
    events: (npc: string): contractFx.HolderEvent[] => ask(() => contractFx.holderEvents(game.k, game.state, npc), []),
    /** 他的名字（角色的名字） */
    nameOf: (id: string): string => personName(id),
    /** 重傷（生命低於一半）讓檢定減多少：引擎檢定修正裡「重傷」那一項的值；沒有重傷、或有東西讓它不算（痛覺編輯器）是 null。沒給角色是主角 */
    wound: (actor?: string): number | null => ask((): number | null => { const id = actor ?? game.state.pc; return id ? game.k.stats.checkModifiers(game.state, id, { attr: 'body', tags: [] }).find((p) => p.source === 'condition' && p.label === WOUND_LABEL)?.value ?? null : null }, null),
    /** 身上的暫時狀態（引擎的 conditionView；沒給角色是主角）：每一列的名字、剩多久、效果，只對某個人的帶 vs */
    conditions: (actor?: string): ConditionViewRow[] => ask(() => { const id = actor ?? game.state.pc; return id ? conditionView(game.k, game.state, id) : [] }, []),
    /** 一個狀態（名字）的效果原文（引擎狀態表的 text）；查不到是 undefined。戰敗頁的名詞說明用 */
    conditionText: (name: string): string | undefined => ask(() => conditionDefs(game.k).find((d) => d.name === name)?.text || undefined, undefined),
    /** 身上被裝了什麼（引擎的 cyberView；可以問任何一個角色） */
    cyberOf: (id: string): cyberware.CyberView | null => ask(() => cyberware.cyberView(game.k, game.state, id), null),
    choose: (order: string, how: 'comply' | 'resist'): string | null => commitMade(() => contractFx.chooseDraft(game.k, game.state, { order, how })),
    chooseBlock: (order: string, how: 'comply' | 'resist'): string | null => ask(() => contractFx.chooseBlock(game.k, game.state, { order, how }), null),
    arriveBlock: (order: string): string | null => ask(() => contractFx.arriveBlock(game.k, game.state, { order }), '現在去不了。'),
    arrive: (order: string): string | null => commitMade(() => contractFx.arriveDraft(game.k, game.state, { order })),
    /** 最近一次「到了」的結果（報告 contract.arrive）：dress 是穿著不合規矩（outcome.result 是 arrived_dress，UI-ENGINE-I-1）；text 是引擎寫的那一句。沒有是 null */
    lastArrival: (): { dress: boolean; text: string } | null => {
      void state.value
      const r = [...game.state.reports].reverse().find((x) => x.action === 'contract.arrive' && !x.retracted)
      return r ? { dress: r.outcome.result === 'arrived_dress', text: r.outcome.summary } : null
    },
    completeBlock: (order: string): string | null => ask(() => contractFx.completeBlock(game.k, game.state, { order }), '現在做不了。'),
    complete: (order: string): string | null => commitMade(() => contractFx.completeDraft(game.k, game.state, { order })),
    askBlock: (kind: contractFx.OrderKind): string | null => ask(() => contractFx.askOrderBlock(game.k, game.state, { kind }), '現在要不了。'),
    askOrder: (kind: contractFx.OrderKind): string | null => commitMade(() => contractFx.askOrderDraft(game.k, game.state, { kind })),
    /** 向持約人提出談判（M7-engine-H 5.2；同一份契約 7 天一次）：null 是現在談得了，字串是引擎的原因（例「再等 N 天」） */
    negotiateBlock: (): string | null => ask(() => contractFx.negotiateBlock(game.k, game.state), '現在談不了。'),
    negotiate: (): string | null => commitMade(() => contractFx.negotiateDraft(game.k, game.state)),
    payoffQuote: (): contractFx.PayoffQuote | null => ask(() => contractFx.payoffQuote(game.k, game.state), null),
    payoffBlock: (o: contractFx.PayoffOpts = {}): string | null => ask(() => contractFx.payoffBlock(game.k, game.state, o), '現在還不了。'),
    payoff: (o: contractFx.PayoffOpts = {}): string | null => commitMade(() => contractFx.payoffDraft(game.k, game.state, o)),
    coverBlock: (covered: boolean): string | null => ask(() => contractFx.coverMarkBlock(game.k, game.state, { covered }), '現在改不了。'),
    cover: (covered: boolean): string | null => commitMade(() => contractFx.coverMarkDraft(game.k, game.state, { covered })),
    triggerBlock: (npc: string, kind: contractFx.HolderEventKind): string | null => ask(() => contractFx.triggerBlock(game.k, game.state, { npc, kind }), '現在做不了。'),
    trigger: (npc: string, kind: contractFx.HolderEventKind): string | null => commitMade(() => contractFx.triggerDraft(game.k, game.state, { npc, kind })),
    adjustBlock: (npc: string, patch: contractFx.AdjustPatch): string | null => ask(() => contractFx.adjustBlock(game.k, game.state, { npc, patch }), '現在改不了。'),
    adjust: (npc: string, patch: contractFx.AdjustPatch): string | null => commitMade(() => contractFx.adjustDraft(game.k, game.state, { npc, patch })),
    releaseBlock: (npc: string, stay?: boolean): string | null => ask(() => contractFx.releaseBlock(game.k, game.state, { npc, ...(stay ? { stay } : {}) }), '現在解不了約。'),
    release: (npc: string, stay?: boolean): string | null => commitMade(() => contractFx.releaseDraft(game.k, game.state, { npc, ...(stay ? { stay } : {}) })),
  }

  /** 身上的惡意韌體：每一筆的階段、效果、清除的每一條路（引擎的 malwareView） */
  const malware = {
    view: (id?: string): malwareFx.MalwareView[] => onPc((pc) => malwareFx.malwareView(game.k, game.state, id ?? pc), []),
    cleanBlock: (o: Omit<malwareFx.CleanOpts, 'actor'>): string | null => onPc((pc) => malwareFx.cleanBlock(game.k, game.state, { ...o, actor: pc }), NO_BODY),
    clean: (o: Omit<malwareFx.CleanOpts, 'actor'>): string | null => doOnPc((pc) => malwareFx.cleanDraft(game.k, game.state, { ...o, actor: pc })),
  }

  /** 調校：兩個槽、四項橋參數的來源、能裝的清單、站的地方做不做調校與靜室（引擎的 tuning） */
  const tuning = {
    view: (): tuningFx.BridgeViewOfTuning | null => onPc((pc) => tuningFx.bridgeView(game.k, game.state, pc), null),
    list: () => onPc((pc) => tuningFx.tuningList(game.k, game.state, pc), []),
    here: (): tuningFx.TuningFacility | null => ask(() => tuningFx.tuningHere(game.k, game.state), null),
    installQuote: (id: string): tuningFx.TuningQuote | null => onPc((pc) => tuningFx.installQuote(game.k, game.state, { actor: pc, id }), null),
    installBlock: (id: string): string | null => onPc((pc) => tuningFx.installBlock(game.k, game.state, { actor: pc, id }), NO_BODY),
    /** target：調校寫了 target 的要帶（選人清單 targetChoices） */
    install: (id: string, target?: string): string | null => doOnPc((pc) => tuningFx.installDraft(game.k, game.state, { actor: pc, id, ...(target !== undefined ? { target } : {}) })),
    installBlockFor: (id: string, target?: string): string | null => onPc((pc) => tuningFx.installBlock(game.k, game.state, { actor: pc, id, ...(target !== undefined ? { target } : {}) }), NO_BODY),
    /** 能指定的人（引擎已篩過、隊上的在前） */
    targetChoices: (kind: 'person' | 'ally') => onPc((pc) => tuningFx.targetChoices(game.k, game.state, pc, kind), []),
    /** 換成一般版（焊死的）：報價、擋住的原因、提交；提交回 { why, result }，result 是 swapped｜failed */
    swapQuote: (id: string): tuningFx.SwapQuote | null => onPc((pc) => tuningFx.swapQuote(game.k, game.state, { actor: pc, id }), null),
    swapBlock: (id: string): string | null => onPc((pc) => tuningFx.swapBlock(game.k, game.state, { actor: pc, id }), NO_BODY),
    swap: (id: string): { why: string | null; result: string | null } => {
      const pc = game.state.pc
      if (pc === null || !game.state.actors[pc]) return { why: NO_BODY, result: null }
      try {
        const rs = game.commit(tuningFx.swapDraft(game.k, game.state, { actor: pc, id }))
        refresh()
        const r = Array.isArray(rs) ? rs.at(-1) : null
        return { why: null, result: (r?.outcome?.result as string | undefined) ?? null }
      } catch (e) {
        const why = reasonOf(e)
        if (why === null) throw e
        return { why, result: null }
      }
    },
    removeQuote: (id: string): tuningFx.TuningQuote | null => onPc((pc) => tuningFx.removeQuote(game.k, game.state, { actor: pc, id }), null),
    removeBlock: (id: string): string | null => onPc((pc) => tuningFx.removeBlock(game.k, game.state, { actor: pc, id }), NO_BODY),
    remove: (id: string): string | null => doOnPc((pc) => tuningFx.removeDraft(game.k, game.state, { actor: pc, id })),
    quietQuote: (param: tuningFx.QuietOpts['param'], dir: 1 | -1): tuningFx.QuietQuote | null => onPc((pc) => tuningFx.quietQuote(game.k, game.state, { actor: pc, param, dir }), null),
    quietBlock: (param: tuningFx.QuietOpts['param'], dir: 1 | -1): string | null => onPc((pc) => tuningFx.quietBlock(game.k, game.state, { actor: pc, param, dir }), NO_BODY),
    quiet: (param: tuningFx.QuietOpts['param'], dir: 1 | -1): string | null => doOnPc((pc) => tuningFx.quietDraft(game.k, game.state, { actor: pc, param, dir })),
  }

  /** 蠱惑：找過主角的流竄 AI（順著幾次、揭開了哪幾格；引擎的 lureView） */
  const lure = {
    view: (): lureFx.LureViewRow[] => ask(() => lureFx.lureView(game.k, game.state), []),
  }

  /** 請教與上課（引擎的 teachOptions、lessonDraft）：npc 是向人請教，facility 是去機構上課（不給是腳下的設施種類） */
  const training = {
    /** 誰能來上課：主角與隊上的隊友（主角在前） */
    students: (): Array<{ id: string; name: string }> => { void state.value; return repairTeam(game.state).map((id) => ({ id, name: personName(id) })) },
    options: (o: { npc?: string; facility?: string; actor?: string } = {}): TeachOption[] => ask(() => trainOptions(game.k, game.state, o), []),
    block: (o: TrainOpts): string | null => ask(() => trainBlock(game.k, game.state, o), '現在上不了課。'),
    lesson: (o: TrainOpts): string | null => commitMade(() => trainDraft(game.k, game.state, o)),
    /** 向 NPC 學工藝（M4-craft-teach；基本功 0～2 級）：互動選單「請教」的 handoff 帶 also 時兩邊都列。學費、時段、擋住的原因全是引擎的 */
    tutorOptions: (npc: string, who?: string): TutorOption[] => ask(() => tutorOptionsFx(game.k, game.state, { npc, ...(who !== undefined ? { who } : {}) }), []),
    tutorBlock: (o: TutorOpts): string | null => ask(() => tutorBlockFx(game.k, game.state, o), '現在上不了課。'),
    tutorLesson: (o: TutorOpts): string | null => commitMade(() => tutorDraftFx(game.k, game.state, o)),
    skillName: (id: string): string => game.k.content.get<{ id: string; name?: string }>('skill', id)?.name ?? id,
    /** 說明文字用的數字（引擎的常數與規則）：機構最多教到幾級、工藝課最多教到幾級 */
    limits: (): { facilityMax: number; tutorMax: number } => ({ facilityMax: FACILITY_MAX, tutorMax: tutorMax(game.k) }),
  }

  // ---- 戰鬥外的預備技能與姿態（M7-deferred-entry；SKILLS 1.11、features/abilities 的 prep.ts、out.ts）：全部轉接，能不能做與原因都是引擎的 ----
  // 主角與隊上的人都列（v0.1.8 G11）：不是主角的那幾列帶 who 與 whoName；動作的 who 不給就是主角
  const mateOf = (id: string): { who?: string; whoName?: string } => (id === game.state.pc ? {} : { who: id, whoName: personName(id) })
  const doerOf = (who?: string): string => who ?? game.state.pc ?? ''
  const abilities = {
    prep: {
      /** 會的預備技能（引擎的 prepList；裝上了沒有由引擎的 prepBlock 說） */
      list: (): Array<AbilityEntry & { who?: string; whoName?: string; forJob: boolean; forNext: boolean }> => { void state.value; return abilityPrepList(game.k, game.state).map((r) => ({ ...r.ability, ...mateOf(r.who), forJob: prepForJob(r.ability), forNext: prepNextJob(r.ability) })) },
      /** 現在預備好、等著帶進戰鬥的（引擎的 prepView：名字、剩多久 left、提示 hint、綁哪件委託、選了誰；畫面照抄） */
      prepared: (): Array<PrepView & { who?: string; whoName?: string }> => { void state.value; return repairTeam(game.state).flatMap((id) => prepView(game.k, game.state, id).map((p) => ({ ...p, keyLabel: p.keyLabel ?? activeJobs(game.state).find((j) => j.commission.id === p.key)?.title ?? null, ...mateOf(id) }))) },
      /** 預備時要選的人（prep.target 是 person 的）：附近的人（引擎的 nearbyPeople 的 near） */
      people: byState((): Array<{ id: string; name: string }> => ask(() => people.nearby().near.map((n) => ({ id: n.id, name: n.name })), [])),
      /** 手上還沒做完的委託（最近接的在前）：預備在出發前做，要說算在哪一件；id 是出發之後副本用的那一個 */
      jobs: (): Array<{ id: string; title: string }> => { void state.value; return ask(() => activeJobs(game.state).map((j) => ({ id: j.commission.id, title: j.title })), []) },
      /** 預備時算在哪一件委託：進行中的那件（引擎的 commissionView），沒有就是選的那件、再來是最近接的；都沒有是 undefined */
      commission: (job?: string): string | undefined => { void state.value; return ask(() => commissionView(game.k, game.state)?.id, undefined) ?? (job || abilities.prep.jobs()[0]?.id) },
      /** 現在預備得了嗎：先看進行中的活動，再問引擎的 prepBlock；可以是 null */
      block: (id: string, target?: string, who?: string, job?: string): string | null => {
        void state.value
        if (game.state.pc === null) return NO_PC
        return game.blockOf('commit:ability.prep') ?? abilityPrepBlock(game.k, game.state, doerOf(who), id, prepInput(target, job))
      },
      /** 預備一次（報告 ability.prep 進紀錄）；做完回傳報告的說明，擋下回傳原因 */
      do: (id: string, target?: string, who?: string, job?: string): Done => commitDone(() => abilityPrep(game.k, game.state, doerOf(who), id, prepInput(target, job))),
    },
    stance: {
      /** 會的姿態（引擎的 stanceList；戰鬥外開不開得了由引擎的 stanceBlock 說） */
      list: (): Array<AbilityEntry & { who?: string; whoName?: string }> => { void state.value; return abilityStanceList(game.k, game.state).map((r) => ({ ...r.ability, ...mateOf(r.who) })) },
      /** 現在開著的姿態（技能 id；沒有開是 null） */
      current: (who?: string): string | null => { void state.value; return doerOf(who) ? abilitiesOf(game.state, doerOf(who)).stance ?? null : null },
      block: (id: string, who?: string): string | null => {
        void state.value
        if (game.state.pc === null) return NO_PC
        return game.blockOf('commit:ability.stance') ?? abilityStanceBlock(game.k, game.state, doerOf(who), id)
      },
      /** 開或關（開著的再按就是關）；擋下回傳原因，做完是 null */
      set: (id: string, who?: string): string | null => commitMade(() => abilityStance(game.k, game.state, doerOf(who), id)),
    },
  }
  const prepInput = (target?: string, job?: string): PrepInput => {
    const commission = job === NEXT_JOB ? undefined : abilities.prep.commission(job)
    return { ...(target !== undefined && target !== '' ? { target } : {}), ...(commission !== undefined ? { commission } : {}) }
  }

  // ---- 系列（0cs-3D；features/series）：備忘錄「任務」頁的系列分組；哪些可見、成員什麼狀態都是引擎的，這裡只轉接 ----
  const series = {
    /** 照種類分組（story／legend／commission_series／life／contract；沒有的種類沒有鍵）；還沒可見的不列、還沒開始的成員不列 */
    /** 這個系列綁的人的名字（引擎的 readSeries.bound → 人名）；沒綁人是 null */
    boundName: (id: string): string | null => ask((): string | null => { void state.value; const who = readSeries(game.state).bound[id]; return who === undefined ? null : personName(who) }, null),
    log: byState((): Partial<Record<string, SeriesRow[]>> => ask((): Partial<Record<string, SeriesRow[]>> => seriesLog(game.k, game.state), {})),
  }

  // ---- 線索（0cs-2D；features/leads）：備忘錄「線索」頁、地圖標記、牆報貼文、向中間人買；哪些已知、過期、公開在牆報、標在哪一格、買不買得到都是引擎的，這裡只轉接 ----
  const leads = {
    /** 備忘錄的線索頁：已知（還沒做）、做完、過期（引擎的 leadLog） */
    log: byState((): LeadLog => ask((): LeadLog => leadLog(game.k, game.state), { known: [], done: [], gone: [] })),
    /** 這條線索的內容資料有寫的街區（where.block）；沒寫是 null（只顯示資料，不推算） */
    blockOf: (id: string): string | null => ask((): string | null => { const w = game.k.content.get<{ id: string; where?: { block?: unknown } }>('lead', id)?.where; return typeof w?.block === 'string' && w.block !== '' ? w.block : null }, null),
    /** 這一塊街區上已知、還沒做的線索標記（引擎的 leadMarkers；位置是它的 cell）；不在街區上、人在店裡（畫的是店內地圖）是空的 */
    markers: byState((): LeadMarker[] => ask((): LeadMarker[] => {
      const block = game.state.location.block
      return block && !world.view().room ? leadMarkers(game.k, game.state, block) : []
    }, [])),
    /** 牆報板上這一區這一批公開、還沒讀的線索（引擎的 leadBoard）；不在牆報板前是空的 */
    board: byState((): LeadBoardRow[] => ask((): LeadBoardRow[] => {
      const district = game.state.location.district
      return questFx.onBoard(game.k, game.state) && district ? leadBoard(game.k, game.state, { district }) : []
    }, [])),
    /** 讀牆報上的一條（引擎的 readLeadDraft）；讀了就算得知 */
    read: (id: string): Promise<ActOutcome> => commitDrafts(() => readLeadDraft(game.k, game.state, id), '讀牆報'),
    /** 向中間人買一條（引擎的 buyLeadDraft；價錢、買不買得到與原因都是引擎的） */
    buy: (): Promise<ActOutcome> => commitDrafts(() => buyLeadDraft(game.k, game.state), '買消息'),
  }

  // ---- 感官擂台（M7-deferred-entry；features/arena）：今天的對手、賠率、押多少、報名都是引擎的；這裡只轉接 ----
  const arena = {
    /** 這裡能不能打、擂台的規矩（級別、押的上限、賠率的規則）、你的感載上限與戰績；不在擂台 name 是 null */
    options: byState((): ArenaOptions | null => ask(() => arenaOptions(game.k, game.state), null)),
    /** 這裡的擂台、戰績與給的每個對手各自的報價（押 stake、場次 grade）與不能的原因 */
    view: (o: { foes?: string[]; stake?: number; grade?: number } = {}): ArenaView | null => ask(() => arenaView(game.k, game.state, o), null),
    /** 這裡能不能報名（不看對手與押多少）：第一條原因；能是 null */
    block: (): string | null => ask(() => arenaBlock(game.k, game.state), '現在不能報名。'),
    /** 這一次報名現在行不行：全部的原因（行是空的） */
    problems: (o: EnterOpts): string[] => ask(() => enterProblems(game.k, game.state, o), ['現在不能報名。']),
    problem: (o: EnterOpts): string | null => ask(() => enterBlock(game.k, game.state, o), '現在不能報名。'),
    /** 這一次報名的報價（賠率、贏了拿多少、雙方的感載上限）；現在不行是 null */
    quote: (o: EnterOpts): ArenaQuote | null => ask(() => enterQuote(game.k, game.state, o), null),
    /** 賠率（照雙方的感載上限，引擎的 oddsOf） */
    odds: (myCap: number, foeCap: number): number => oddsOf(arenaOptions(game.k, game.state).rules, myCap, foeCap),
    /** 報名：報告 arena.enter，帶 launch 開一場現實戰場的一對一（打開之後 App 換到戰鬥畫面）；擋下回傳引擎的原因，成功是 null */
    enter: (o: EnterOpts): string | null => commitMade(() => enterDraft(game.k, game.state, o)),
  }

  // ---- 修理構裝（M4-ui-followups；features/netcombat 的 repairRows／repairBlock／repairDraft）：站在有 repair_construct 的設施上才列；價錢與原因全是引擎的 ----
  const repair = {
    /** 現在站的設施提供修理構裝嗎（設施種類的名字；不是 null） */
    here: (): string | null => ask(() => netRepairHere(game.k, game.state), null),
    /** 要修的人，一人一列：主角在前，加上隊上的隊友（和 craft.crew 同一批人）；身上沒有破損的不列 */
    crew: (): Array<{ id: string; name: string; me: boolean; rows: NetRepairRow[] }> => ask(() => repairTeam(game.state).map((id) => ({ id, name: personName(id), me: id === game.state.pc, rows: netRepairRows(game.k, game.state, id) })).filter((c) => c.rows.length > 0), []),
    /** 修某一件（id 沒給是全修；who 沒給是主角）現在行不行：不行是引擎的原因 */
    block: (id?: string, who = game.state.pc): string | null => ask(() => (who === null ? NO_BODY : netRepairBlock(game.k, game.state, who, id)), NO_BODY),
    /** 付錢修；被擋下回傳引擎的原因，修好是 null */
    fix: (id?: string, who = game.state.pc): string | null => commitMade(() => netRepairDraft(game.k, game.state, who ?? '', id)),
    /** 修內海的構裝體（M6-construct；格子上「送修」「自己修」的項目，deck.body_repair）：付錢、過一夜；被擋下回傳引擎的原因，做完（自己修失敗也算做完，錢照扣）是 null */
    body: (how: RepairHow, id: string): string | null => commitMade(() => bodyRepairDraft(game.k, game.state, game.state.pc ?? '', how, id)),
    /** 打爛的構裝體，一件一列（送修價、自修價、原廠價〔站在它的原廠才有〕、DC、時間；引擎的 bodyRepairRows） */
    bodyRows: (): BodyRepairRow[] => ask(() => (game.state.pc === null ? [] : bodyRepairRows(game.k, game.state, game.state.pc)), []),
    /** 這樣修現在行不行：不行是引擎的原因（不是構裝店時送修與自修灰掉、不是原廠時原廠修灰掉、現金不夠……） */
    bodyBlock: (how: RepairHow, id: string): string | null => ask(() => (game.state.pc === null ? NO_BODY : bodyRepairBlock(game.k, game.state, game.state.pc, how, id)), NO_BODY),
  }



  // ---- 載具（M7-gaps-ui；features/vehicles）：買、賣、選一台、修、改裝、後車廂、開車過去。錢、分鐘、掩體耐久、賣回價、修理費、改裝價、灰掉的原因全是引擎的 vehiclesView 等；畫面不算、不擲 ----
  const NO_VEHICLES: vehFx.VehiclesView = { shop: null, owned: [], active: null }
  const vehicles = {
    /** 車店（站在店裡才有）、自己的每一台、現在開哪一台 */
    view: (): vehFx.VehiclesView => ask(() => vehFx.vehiclesView(game.k, game.state), NO_VEHICLES),
    /** 後車廂裡有什麼（一種一列）；沒有這一台是 null */
    stash: (uid: string): Array<{ key: string; name: string; qty: number }> | null => ask(() => vehFx.stashView(game.k, game.state, uid), null),
    /** 每台最多幾個改裝（規則表 vehicle_rule 的 mod_slots，顯示「n／3」用；引擎的視圖還沒有給這個數，所以只讀規則表那一筆，沒寫就是引擎匯出的預設） */
    modSlots: (): number => ask(() => {
      const r = game.k.content.hasKind('vehicle_rule') && game.k.content.has('vehicle_rule', 'default') ? (game.k.content.get('vehicle_rule', 'default') as unknown as { mod_slots?: unknown }).mod_slots : undefined
      return typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= 6 ? r : vehFx.DEFAULT_VEHICLE_RULE.mod_slots
    }, vehFx.DEFAULT_VEHICLE_RULE.mod_slots),
    /** 站的地方修不修得了車（設施種類的 id；不是是 null） */
    repairHere: (): string | null => ask(() => vehFx.repairHere(game.k, game.state), null),
    buyBlock: (id: string): string | null => ask(() => vehFx.buyBlock(game.k, game.state, { id }), '現在買不了。'),
    buy: (id: string): Done => commitDone(() => vehFx.buyDraft(game.k, game.state, { id })),
    sellBlock: (uid: string): string | null => ask(() => vehFx.sellBlock(game.k, game.state, { uid }), '現在賣不了。'),
    sell: (uid: string): Done => commitDone(() => vehFx.sellDraft(game.k, game.state, { uid })),
    pickBlock: (uid: string): string | null => ask(() => vehFx.pickBlock(game.k, game.state, { uid }), '現在選不了。'),
    pick: (uid: string): Done => commitDone(() => vehFx.pickDraft(game.k, game.state, { uid })),
    repairBlock: (uid: string): string | null => ask(() => vehFx.repairBlock(game.k, game.state, { uid }), '現在修不了。'),
    repair: (uid: string): Done => commitDone(() => vehFx.repairDraft(game.k, game.state, { uid })),
    modBlock: (o: vehFx.ModInput): string | null => ask(() => vehFx.modBlock(game.k, game.state, o), '現在改裝不了。'),
    mod: (o: vehFx.ModInput): Done => commitDone(() => vehFx.modDraft(game.k, game.state, o)),
    stashBlock: (o: vehFx.StashInput): string | null => ask(() => vehFx.stashBlock(game.k, game.state, o), '現在放不了。'),
    stashDo: (o: vehFx.StashInput): Done => commitDone(() => vehFx.stashDraft(game.k, game.state, o)),
    /** 開車過去：所有街區照區分組，每塊的分鐘數與灰掉的原因（城市地圖用） */
    driveTargets: (): vehFx.DriveGroup[] => ask(() => vehFx.driveTargets(game.k, game.state), []),
    /** 到這塊街區要幾分鐘（沒有可開的車是 null） */
    driveQuote: (block: string): vehFx.DriveQuote | null => ask(() => vehFx.driveQuote(game.k, game.state, block), null),
    driveBlock: (block: string): string | null => ask(() => vehFx.driveBlock(game.k, game.state, block), '現在開不了車。'),
    /** 出發與抵達各一份報告，照順序提交（照計程車）；出發之後事件開了，抵達先等，放行時照當下的狀態重做 */
    drive: (block: string) => commitDrafts(() => vehFx.drive(game.k, game.state, block), '開車', () => vehFx.driveArrival(game.k, game.state, block)),
  }

  // ---- 機甲整備（M6-ui-garage；features/mech 的 ownView、garageView、repairQuote、overhaulQuote、upgradeQuote、reframeQuote、routeOffers 與各動作）：
  // 全部轉接引擎的匯出，畫面不算修理費、耐久上限、回合數、能不能做；換裝的預覽是「在一份複本上套引擎做好的報告，再問 garageView」 ----
  type MechSlot = mechFx.RefitSlot
  /** 買備援路線的一筆（引擎 buyDraft 的參數） */
  interface MechBuy { route: mechFx.RouteId; key: string; pilot?: string; pay?: 'cred' | 'cash'; haggle?: boolean }
  /** 換裝的候選：背包裡這一格放得下的東西，每一件帶引擎說現在放不放得進去的原因（放得進去是 null） */
  interface RefitChoice { item: string; name: string; qty: number; grade: number | null; block: string | null }
  const garage = {
    /** 站的地方能整備機甲的服務（引擎的 servicesHere：家裡的整備架、修車廠、整備坑、原廠）；沒有是空的 */
    here: (): Array<{ service: string; name: string }> => ask(() => mechFx.servicesHere(game.k, game.state), []),
    /** 機庫：每一具一列（引擎的 ownView：骨架、級、機師、在哪、耐久、狀態、能不能啟動的五項） */
    list: (): mechFx.OwnMechView[] => ask(() => mechFx.ownView(game.k, game.state), []),
    /** 一具的整備視圖（全身圖、耐久條、三種槽、啟動摘要、修理與升級的估價、放哪的入口） */
    view: (id: string): mechFx.GarageView | null => ask(() => mechFx.garageView(game.k, game.state, id), null),
    /** 修 points 點（沒給是修到滿）的兩欄估價 */
    repairQuote: (id: string, points?: number): mechFx.RepairQuote | null => ask(() => mechFx.repairQuote(game.k, game.state, id, points), null),
    overhaulQuote: (id: string): mechFx.OverhaulQuote | null => ask(() => mechFx.overhaulQuote(game.k, game.state, id), null),
    /** 修理：how 是自己修（整備架）或送修（站的那種修理的地方）；被擋下回傳引擎的原因 */
    repair: (id: string, points: number, how: 'self' | 'shop'): Done => commitDone(() => mechFx.repairDraft(game.k, game.state, { id, points, service: how === 'self' ? 'rack' : mechFx.repairQuote(game.k, game.state, id, points)?.shop.service })),
    overhaul: (id: string, how: 'self' | 'shop'): Done => commitDone(() => mechFx.overhaulDraft(game.k, game.state, { id, service: how === 'self' ? 'rack' : mechFx.overhaulQuote(game.k, game.state, id)?.shop.service })),
    upgrade: (id: string, how: 'self' | 'shop'): Done => commitDone(() => mechFx.upgradeDraft(game.k, game.state, { id, service: how === 'self' ? 'rack' : mechFx.upgradeQuote(game.k, game.state, id)?.shop.service })),
    patchBlock: (id: string): string | null => ask(() => mechFx.patchBlock(game.k, game.state, { id }), '現在不能緊急處理。'),
    patch: (id: string): Done => commitDone(() => mechFx.patchDraft(game.k, game.state, { id })),
    /** 換裝：背包裡放得進這一格的東西（引擎的 refitOptions：武器格列機甲武器、板槽與輔助槽列零件；放不進去的帶引擎的原因） */
    refitChoices: (id: string, slot: MechSlot, index: number): RefitChoice[] => ask(() => mechFx.refitOptions(game.k, game.state, id, slot, index).map((o) => ({ item: o.part, name: o.name, qty: o.qty, grade: o.grade, block: o.block })), []),
    refitBlock: (id: string, slot: MechSlot, index: number, item: string | null): string | null => ask(() => mechFx.refitBlock(game.k, game.state, { id, slot, index, item }), '現在不能換裝。'),
    /** 換了之後的整備視圖（引擎的 garageView 套在一份複本上）：耐久、命中、持續、回灌都是引擎算的；做不成是 null */
    refitPreview: (id: string, slot: MechSlot, index: number, item: string | null): mechFx.GarageView | null => ask(() => mechFx.refitPreview(game.k, game.state, { id, slot, index, item }), null),
    refit: (id: string, slot: MechSlot, index: number, item: string | null): Done => commitDone(() => mechFx.refitDraft(game.k, game.state, { id, slot, index, item })),
    /** 換骨架的候選：內容裡每一副骨架（目前這副除外）各一列，帶價、DC、成功率與現在不行的原因 */
    reframeChoices: (id: string): mechFx.ReframeQuote[] => ask(() => mechFx.reframeOptions(game.k, game.state, id), []),
    reframe: (id: string, frame: string): Done => commitDone(() => mechFx.reframeDraft(game.k, game.state, { id, frame })),
    /** 放哪：放進車庫、帶出來、在整備坑領走、放上車、從車上卸下 */
    moveBlock: (id: string, to: mechFx.GarageOpts['to']): string | null => ask(() => mechFx.garageBlock(game.k, game.state, { id, to }), '現在搬不了。'),
    move: (id: string, to: mechFx.GarageOpts['to']): Done => commitDone(() => mechFx.garageDraft(game.k, game.state, { id, to })),
    takeBlock: (id: string): string | null => ask(() => mechFx.takeBlock(game.k, game.state, id), '現在領不了。'),
    take: (id: string): Done => commitDone(() => mechFx.takeDraft(game.k, game.state, id)),
    stowBlock: (id: string): string | null => ask(() => mechFx.stowBlock(game.k, game.state, id), '現在放不上車。'),
    stow: (id: string): Done => commitDone(() => mechFx.stowDraft(game.k, game.state, id)),
    unstowBlock: (id: string): string | null => ask(() => mechFx.unstowBlock(game.k, game.state, id), '現在卸不下來。'),
    unstow: (id: string): Done => commitDone(() => mechFx.unstowDraft(game.k, game.state, id)),
    /** 備援路線：這一週墳場的三具、標售的日子與擔保、黑市拍賣的出價、可以當機師的人（引擎的 routeOffers） */
    routes: (): mechFx.RouteOffers | null => ask(() => mechFx.routeOffers(game.k, game.state), null),
    buyBlock: (o: MechBuy): string | null => ask(() => mechFx.buyBlock(game.k, game.state, o), '現在買不了。'),
    buy: (o: MechBuy): Done => commitDone(() => mechFx.buyDraft(game.k, game.state, o)),
    /** 黑市拍賣喊價（一階一階加，對手當場回應；引擎的 bidDraft）；不付錢，買下是 buy */
    bidBlock: (key: string, pay?: 'cred' | 'cash'): string | null => ask(() => mechFx.bidBlock(game.k, game.state, { key, ...(pay ? { pay } : {}) }), '現在不能出價。'),
    bid: (key: string, pay?: 'cred' | 'cash'): Done => commitDone(() => mechFx.bidDraft(game.k, game.state, { key, ...(pay ? { pay } : {}) })),
    rebootBlock: (id: string): string | null => ask(() => mechFx.rebootBlock(game.k, game.state, { id }), '現在不能重啟。'),
    reboot: (id: string): Done => commitDone(() => mechFx.rebootDraft(game.k, game.state, { id })),
    /** 帳單那一行（mech_upkeep:<id>）對應的機甲欠了幾週整備費；不是整備費的那一行是 null */
    owedOf: (billId: string): number | null => ask(() => {
      if (!billId.startsWith(mechFx.UPKEEP_PREFIX)) return null
      return mechFx.mechOf(game.state, billId.slice(mechFx.UPKEEP_PREFIX.length))?.upkeep_owed ?? null
    }, null),
    /** 機甲武器、零件的名字（內容的 name） */
    itemName: (id: string): string => ask(() => {
      const w = game.k.content.hasKind('mech_weapon') ? game.k.content.get<{ id: string; name?: string }>('mech_weapon', id) : undefined
      return w?.name ?? mechFx.partInfo(game.k, id)?.name ?? id
    }, id),
    /** 骨架的牌子（勢力的名字；沒有牌子是 null） */
    brandOf: (frameId: string): string | null => ask(() => {
      const b = mechFx.frameOf(game.k, frameId)?.brand
      return b ? game.k.content.get<{ id: string; name?: string }>('faction', b)?.name ?? b : null
    }, null),
    /** 規則表上的數字（欠整備費每欠一週上限少多少）：只給說明文字用 */
    rules: () => ask(() => ({ owedCut: mechFx.mechRules(game.k).owed_cut }), { owedCut: 0 }),
  }

  // ---- 未登錄零件（M4-ui-parts；features/unreg、Game.unregDeliver）：全部轉接引擎的匯出，畫面不算價錢、等級上限、能不能訂、能不能換、怪癖的候選 ----
  /** 一筆等著交貨的零件給畫面看的樣子：引擎的 pendingView（框架、還要幾天、交不交得了與原因）加上停在半路與否（引擎的 Game.unregPaused） */
  type PendingRow = unregFx.PendingView & { /** 交貨停在半路（套用沒有成；寫正文沒寫成不再停，M7-live-text），等玩家處理 */ paused: boolean }
  /** 交一件貨：AI 開著走任務鏈（沿用現有的任務鏈列），否則直接提交。被擋下回傳 refused 與原因 */
  async function deliver(id: string, opts: { autoRules?: boolean } = {}): Promise<ActOutcome> {
    let r: ActOutcome
    try {
      r = await run(() => game.unregDeliver(id, opts))
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return { status: 'refused', reason: why, reports: [] }
    }
    return r
  }
  let delivering = false
  /** 每一步之後交掉可以交的（被活動擋住的留到下一步；停在半路的不再自動碰） */
  async function deliverReady(): Promise<void> {
    if (delivering || busy.value) return
    delivering = true
    try {
      for (let guard = 0; guard < 20; guard++) {
        const next = unregFx.readyParts(game.k, game.state).find((p) => !game.unregPaused().includes(p.id) && unregFx.deliverBlock(game.k, game.state, p.id) === null)
        if (!next) break
        const r = await deliver(next.id)
        if (r.status !== 'applied') break
      }
    } finally {
      delivering = false
    }
  }
  const unreg = {
    /** 全部等著交貨的（背包的小區塊與委託台的訂單頁） */
    pending: (): PendingRow[] => ask(() => { const paused = game.unregPaused(); return unregFx.pendingView(game.k, game.state).map((p) => ({ ...p, paused: paused.includes(p.id) })) }, []),
    /** 腳下的委託台（設施種類帶 unreg_desk）；不在是 null */
    desk: (): unregFx.DeskHere | null => ask(() => unregFx.deskHere(game.k, game.state), null),
    orderView: (): unregFx.OrderView => { void state.value; return unregFx.orderOptions(game.k, game.state) },
    orderBlock: (o: unregFx.OrderInput): string | null => ask(() => unregFx.orderBlock(game.k, game.state, o), '現在訂不了。'),
    order: (o: unregFx.OrderInput): Promise<ActOutcome> => commitDrafts(() => unregFx.orderDraft(game.k, game.state, o), '訂做零件'),
    windowOptions: (): unregFx.WindowOption[] => ask(() => unregFx.windowOptions(game.k, game.state), []),
    windowBlock: (o: unregFx.WindowInput): string | null => ask(() => unregFx.windowBlock(game.k, game.state, o), '現在換不了。'),
    window: (o: unregFx.WindowInput): Promise<ActOutcome> => commitDrafts(() => unregFx.windowDraft(game.k, game.state, o), '換零件'),
    deliver,
    /** 這一件現在能交嗎（引擎的 deliverBlock）；能交是 null */
    deliverBlock: (id: string): string | null => ask(() => unregFx.deliverBlock(game.k, game.state, id), '現在交不了貨。'),
    /** 現在的分鐘數（訂做還要幾天的算式用） */
    now: (): number => { void state.value; return toMinutes(game.state.time) },
  }

  // ---- 拍賣行（M4-ui-auction；features/auction）：全部轉接引擎的匯出；仿品的記號與競標者的預算不經過這裡（只用 catalogView、auctionView、bidOptions） ----
  /** 拍賣的報告：一般的回合直接提交；落槌之後整場結束的那一份走 commitNarrated（結尾的正文） */
  async function commitAuction(make: () => ReportDraft): Promise<ActOutcome> {
    let d: ReportDraft
    try {
      d = make()
    } catch (e) {
      const why = reasonOf(e)
      if (why === null) throw e
      return { status: 'refused', reason: why, reports: [] }
    }
    if ((d.outcome as { closed?: boolean }).closed === true) return commitDrafts(() => d, '拍賣結束')
    const why = commitMade(() => d)
    return why ? { status: 'refused', reason: why, reports: [] } : { status: 'applied', reports: [] }
  }
  const auction = {
    /** 腳下的設施是哪幾家拍賣行（設施種類的欄位 auction.house） */
    here: (): auctionFx.HouseHere[] => ask(() => auctionFx.housesHere(game.k, game.state), []),
    session: (house: string): auctionFx.Session | null => ask(() => auctionFx.sessionOf(game.k, game.state, house), null),
    catalog: (house: string): auctionFx.CatalogView | null => ask(() => auctionFx.catalogView(game.k, game.state, house), null),
    member: (house: string): auctionFx.Membership => ask(() => auctionFx.memberOf(game.k, game.state, house), { house, member: false, blocks: ['現在查不到會員的資料。'], reason: '現在查不到會員的資料。' }),
    refOptions: (house: string): auctionFx.RefOption[] => ask(() => auctionFx.refOptions(game.k, game.state, house), []),
    refBlock: (o: auctionFx.RefInput): string | null => ask(() => auctionFx.refBlock(game.k, game.state, o), '現在請不了推薦函。'),
    ref: (o: auctionFx.RefInput): Promise<ActOutcome> => commitDrafts(() => auctionFx.refDraft(game.k, game.state, o), '推薦函'),
    inspectOptions: (house: string, by?: string): auctionFx.InspectOption[] => ask(() => auctionFx.inspectOptions(game.k, game.state, house, by), []),
    inspectBlock: (o: auctionFx.InspectInput): string | null => ask(() => auctionFx.inspectBlock(game.k, game.state, o), '現在看不了貨。'),
    inspect: (o: auctionFx.InspectInput): Promise<ActOutcome> => commitAuction(() => auctionFx.inspectDraft(game.k, game.state, o)),
    enterBlocks: (house: string): string[] => ask(() => auctionFx.enterBlocks(game.k, game.state, house), ['現在進不了場。']),
    enter: (house: string, pay: 'cash' | 'cred'): Promise<ActOutcome> => commitAuction(() => auctionFx.enterDraft(game.k, game.state, { house, pay })),
    /** 這家的目錄裡還沒有 AI 鑑定書的拍品（引擎的 certRefs）：打開目錄時交給 ai.fill('auction_cert', …) */
    certRefs: (house: string): string[] => ask(() => auctionFx.certRefs(game.k, game.state, house), []),
    view: (): auctionFx.AuctionView | null => ask(() => auctionFx.auctionView(game.k, game.state), null),
    bidOptions: (): auctionFx.BidOptions | null => ask(() => auctionFx.bidOptions(game.k, game.state), null),
    bid: (input: auctionFx.BidInput | auctionFx.AutoInput): Promise<ActOutcome> => commitAuction(() => auctionFx.bidDraft(game.k, game.state, input)),
    /** 這樣喊現在行不行（含自動跟價 { auto: { max } }）：引擎的第一個原因，行是 null */
    bidBlock: (input: auctionFx.BidInput | auctionFx.AutoInput): string | null => ask(() => auctionFx.bidBlock(game.k, game.state, input), '現在不能喊。'),
    leaveBlock: (): string | null => ask(() => auctionFx.leaveBlock(game.k, game.state), '現在不在拍賣廳裡。'),
    leave: (): Promise<ActOutcome> => commitAuction(() => auctionFx.leaveDraft(game.k, game.state)),
    /** 引擎的分鐘數寫成「第 N 天 HH:MM（週幾）」（開槌與公布的時間） */
    at: (minutes: number): string => { const t = fromMinutes(minutes); return `${formatTime(t)}（${unregFx.weekdaysText([weekdayOf(t, game.k.timeRules)])}）` },
    /** 現在的分鐘數（階段是照它分的） */
    now: (): number => { void state.value; return toMinutes(game.state.time) },
    /** 最近一場結束了的拍賣（從報告讀：落槌的結果、玩家得標的、花了多少、結束時間）；進行中或沒有是 null */
    settlement: () => auctionSettlementOf(state.value.reports),
    /** 最近一份拍賣回合的報告（這一回合每個人的動作在它的 timeline） */
    lastRound: () => auctionLastRound(state.value.reports),
  }

  // ---- 簾後館（M4-ui-curtain）：全部轉接 features/curtain 與 enemies 的 unitFormView；入會、費用、場熱、打賞、三條路的數字與能不能做都是引擎的 ----
  const curtain = {
    /** 會員的全貌（邀請函、席次、會費、這一週的主打、今晚還能報幾場、每個席次能不能升與原因）；引擎的 memberView */
    member: (): curtainFx.MemberView | null => ask(() => curtainFx.memberView(game.k, game.state), null),
    /** 檔期榜與月榜（M5-curtain-board）：這一週到現在的打賞、上一週的榜、月榜的累計與還剩幾週；別隊只有代號與數字 */
    board: (): curtainFx.BoardView | null => ask(() => curtainFx.boardView(game.k, game.state), null),
    /** 簾口：現在站的位置不是簾口時報名不成立的原因；站在簾口或這一局沒有簾口這回事是 null（引擎的 doorBlock） */
    door: (): string | null => ask(() => curtainFx.doorBlock(game.k, game.state), null),
    interviewBlocks: (o: curtainFx.InterviewOpts): string[] => ask(() => curtainFx.interviewBlocks(game.k, game.state, o), ['現在談不了。']),
    interviewBlock: (o: curtainFx.InterviewOpts): string | null => ask(() => curtainFx.interviewBlock(game.k, game.state, o), '現在談不了。'),
    interview: (o: curtainFx.InterviewOpts): Promise<ActOutcome> => commitDrafts(() => curtainFx.interviewDraft(game.k, game.state, o), '面談'),
    tasteOptions: (): curtainFx.TasteOption[] => ask(() => curtainFx.tasteOptions(game.k, game.state), []),
    tasteBlock: (tags: string[]): string | null => ask(() => curtainFx.tasteBlock(game.k, game.state, tags), '現在改不了口味單。'),
    taste: (tags: string[]): Promise<ActOutcome> => commitDrafts(() => curtainFx.tasteDraft(game.k, game.state, tags), '口味單'),
    /** 這一週抽得到的夜（口味單與內容篩選之下）與是不是純舞台場次 */
    pool: (): curtainFx.NightPool | null => ask(() => curtainFx.nightPool(game.k, game.state), null),
    quote: (o: curtainFx.EnterOpts): curtainFx.EnterQuote | null => ask(() => curtainFx.enterQuote(game.k, game.state, o), null),
    enterBlocks: (o: curtainFx.EnterOpts): string[] => ask(() => curtainFx.enterBlocks(game.k, game.state, o), ['現在報不了名。']),
    enter: (o: curtainFx.EnterOpts): Promise<ActOutcome> => commitDrafts(() => curtainFx.enterDraft(game.k, game.state, o), '報名'),
    /** 一趟裡的畫面資料（第幾幕、場熱與三段、票根、點單、贊助人、這裡能做的事）；沒有在簾後館的一趟裡是 null */
    view: (): curtainFx.CurtainView | null => ask(() => curtainFx.curtainView(game.k, game.state), null),
    /** 做一件事：id 是引擎列的（order、order:accept、order:refuse、chest、clause、clause:sign、shortcut、prize、book），at 是節點的 id；合演的對象用 opts.with */
    use: (id: string, at?: string, opts: { with?: string } = {}): Promise<ActOutcome> => commitDrafts(() => curtainFx.useCurtain(game.k, game.state, id, at, opts), '簾後館'),
    /** 看過、等著決定的點單（內容、接受與拒絕各自能不能做、合演可以選的對象） */
    orders: (): ReturnType<typeof curtainFx.orderChoices> => ask(() => curtainFx.orderChoices(game.k, game.state), null),
    /** 化妝室：book 是贊助人在場時的包場 */
    rest: (o: { book?: boolean } = {}): Promise<ActOutcome> => commitDrafts(() => curtainFx.restDraft(game.k, game.state, o), '化妝室'),
    /** 最近一次進化妝室的那一份報告的句子（引擎寫的） */
    roomLines: (): string[] => { void state.value; const r = [...game.state.reports].reverse().find((x) => x.action === 'curtain.rest'); return r ? [...(r.narration?.results ?? [r.outcome.summary])] : [] },
    encoreBlocks: (): string[] => ask(() => curtainFx.encoreBlocks(game.k, game.state), ['現在沒有加演。']),
    encoreOf: (): curtainFx.EncoreRec | null => ask(() => curtainFx.encoreOf(game.state), null),
    encore: (): Promise<ActOutcome> => commitDrafts(() => curtainFx.encoreDraft(game.k, game.state), '加演'),
    /** 帳與母帶（不必在落幕之後也看得到）：欠款與上限與每週利息、簽著的檔期、每一支母帶；全部是引擎的 accountView（沒有欠的是 null 與空的） */
    account: (): curtainFx.AccountView => ask(() => curtainFx.accountView(game.k, game.state), { tab: null, gig: null, tapes: [] }),
    /** 落幕之後：現在在哪一步（補演或三條路）、數字與能不能選（引擎的 fallView）；沒有是 null */
    fall: (): curtainFx.FallView | null => ask(() => curtainFx.fallView(game.k, game.state), null),
    replay: (): Promise<ActOutcome> => commitDrafts(() => curtainFx.replayDraft(game.k, game.state), '補演'),
    callOff: (): Promise<ActOutcome> => commitDrafts(() => curtainFx.callOffDraft(game.k, game.state), '喊停'),
    settleBlock: (how: curtainFx.HowSettle): string | null => ask(() => curtainFx.settleBlock(game.k, game.state, how), '現在選不了。'),
    settle: (how: curtainFx.HowSettle): Promise<ActOutcome> => commitDrafts(() => curtainFx.settleDraft(game.k, game.state, { how }), '落幕之後'),
    payTabBlock: (amount?: number): string | null => ask(() => curtainFx.payTabBlock(game.k, game.state, amount === undefined ? {} : { amount }), '現在還不了。'),
    payTab: (amount?: number): Promise<ActOutcome> => commitDrafts(() => curtainFx.payTabDraft(game.k, game.state, amount === undefined ? {} : { amount }), '還款'),
    buybackBlock: (tape: string): string | null => ask(() => curtainFx.buybackBlock(game.k, game.state, { tape }), '現在買不回來。'),
    buyback: (tape: string): Promise<ActOutcome> => commitDrafts(() => curtainFx.buybackDraft(game.k, game.state, { tape }), '買回母帶'),
    /** 敵人的名牌與立繪：這個敵人現在對 target（它鎖定的目標；沒有就照主角）是哪一個形象，與兩種可能的樣子（引擎的 unitFormView）；沒有雙形象是 null */
    unitForm: (unitId: string): UnitFormView | null => ask(() => {
      const b = game.state.battle
      const u = b?.units[unitId]
      if (!b || !u) return null
      return unitFormView(game.k, game.state, u, lockedTarget(b, u)) ?? null
    }, null),
    /** 內容裡的名字（夜、勢力、傾向標籤） */
    nameOf: (kind: string, id: string): string => game.k.content.get<{ id: string; name?: string }>(kind, id)?.name ?? id,
  }

  // ---- 素材與剪片（M5-ui-media；features/media）：全部轉接引擎的匯出；品質、三個數字、次數、價錢、風險、能不能剪都是引擎的答案，畫面不算 ----
  const EMPTY_MEDIA: mediaFx.MediaView = { rec: true, recording: false, recorder: null, lenses: [], cams: [], records: [], footage: [], clips: [] }
  const media = {
    /** 錄影的開關、現在在場的鏡頭、夾著的攝影臂與針孔、紀錄、素材庫與片（引擎的 mediaView） */
    view: byState((): mediaFx.MediaView => ask(() => passivesNow()(() => mediaFx.mediaView(game.k, game.state)), EMPTY_MEDIA)),
    /** 開或關錄影不成立的原因（已經是那個樣子、有活動擋著）；成立是 null */
    recordingBlock: (on: boolean): string | null => ask(() => mediaFx.recordingBlock(game.k, game.state, on), '現在開關不了錄影。'),
    setRecording: (on: boolean): Promise<ActOutcome> => commitDrafts(() => mediaFx.setRecording(game.k, game.state, on), '錄影'),
    /** 一則紀錄現在轉成素材的品質、上限與每一項（引擎的 qualityParts）；沒有這則是 null */
    recordQuote: (id: string): { value: number; cap: number; parts: Array<{ label: string; value: number }> } | null => ask(() => {
      const rec = mediaFx.readMedia(game.state).records[id]
      return rec ? mediaFx.qualityParts(game.k, game.state, rec) : null
    }, null),
    convertBlock: (id: string): string | null => ask(() => mediaFx.convertBlock(game.k, game.state, id), '現在轉不了。'),
    convert: (id: string): Promise<ActOutcome> => commitDrafts(() => mediaFx.convertDraft(game.k, game.state, id), '做成素材'),
    /** 這幾段素材現在七種角度各自選不選得了與原因（引擎的 angleOptions） */
    angles: (parts: string[]): mediaFx.AngleOption[] => ask(() => mediaFx.angleOptions(game.k, game.state, parts), []),
    /** 七種角度（引擎的內容 footage_angle）：名字、組別、進輿論戰是哪一種牌（重剪時灰掉用，另外問 recutBlock） */
    angleList: (): Array<{ id: string; name: string; group: mediaFx.AngleGroup; card: mediaFx.CardKind | null }> => ask(() => mediaFx.anglesOf(game.k).map((a) => ({ id: a.id, name: a.name, group: a.group, card: a.card })), []),
    /** 剪之前先看：三個數字與每一項、片的次數、標題與簡介、截斷的提醒、多機位等加成（引擎的 cutPreview） */
    preview: (o: mediaFx.CutInput): mediaFx.CutPreview => ask(() => mediaFx.cutPreview(game.k, game.state, o), { ok: false, block: '現在查不到剪片的預覽。', detail: null, risk_warn: mediaFx.DEFAULT_MEDIA_RULES.risk.forged }),
    cut: (o: mediaFx.CutInput): Promise<ActOutcome> => commitDrafts(() => mediaFx.cut(game.k, game.state, o), '剪片'),
    recutBlock: (o: mediaFx.RecutInput): string | null => ask(() => mediaFx.recutBlock(game.k, game.state, o), '現在重剪不了。'),
    recut: (o: mediaFx.RecutInput): Promise<ActOutcome> => commitDrafts(() => mediaFx.recut(game.k, game.state, o), '重剪'),
    retitleBlock: (ref: string, o: { title?: string; intro?: string }): string | null => ask(() => mediaFx.retitleBlock(game.k, game.state, ref, o), '現在改不了。'),
    /** 玩家寫的標題與簡介原樣送出：不 trim、不篩選；上限與截斷是引擎的 */
    retitle: (ref: string, o: { title?: string; intro?: string }): Promise<ActOutcome> => commitDrafts(() => mediaFx.retitle(game.k, game.state, ref, o), '片的標題'),
    /** 現在站的地方能不能剪片、偽造（住處或帶剪輯設備的設施）；不能是 null */
    place: (): mediaFx.EditPlace | null => ask(() => mediaFx.editPlace(game.k, game.state), null),
    forgeQuote: (): mediaFx.ForgeQuote | null => ask(() => mediaFx.forgeQuote(game.k, game.state), null),
    forgeBlock: (o: mediaFx.ForgeInput): string | null => ask(() => mediaFx.forgeBlock(game.k, game.state, o), '現在偽造不了。'),
    forge: (o: mediaFx.ForgeInput): Promise<ActOutcome> => commitDrafts(() => mediaFx.forge(game.k, game.state, o), '偽造'),
    /** 館方授權的料（tags 有 house: 開頭的）：回那一館的標籤，不是就 null；上架要多選一個地方（via） */
    houseOf: (m: { tags: string[] }): string | null => mediaFx.materialHouse(m),
    uploadPreview: (o: mediaFx.UploadOpts): mediaFx.UploadPreview | null => ask(() => mediaFx.uploadPreview(game.k, game.state, o), null),
    upload: (o: mediaFx.UploadOpts): Promise<ActOutcome> => commitDrafts(() => mediaFx.upload(game.k, game.state, o), '上架'),
    sellPrice: (ref: string): number | null => ask(() => mediaFx.sellPrice(game.k, game.state, ref), null),
    sellBlock: (ref: string): string | null => ask(() => mediaFx.sellBlock(game.k, game.state, ref), '現在賣不了。'),
    sell: (ref: string): Promise<ActOutcome> => commitDrafts(() => mediaFx.sell(game.k, game.state, ref), '賣斷'),
    dealTargets: (ref: string): mediaFx.DealTarget[] => ask(() => mediaFx.dealTargets(game.k, game.state, ref), []),
    dealBlock: (o: mediaFx.DealOpts): string | null => ask(() => mediaFx.dealBlock(game.k, game.state, o), '現在談不了。'),
    deal: (o: mediaFx.DealOpts): Promise<ActOutcome> => commitDrafts(() => mediaFx.deal(game.k, game.state, o), '談判'),
    /** 內容裡的勢力（偽造與抹黑要選的） */
    factions: (): Array<{ id: string; name: string }> => ask(() => (game.k.content.hasKind('faction') ? game.k.content.list<{ id: string; name?: string }>('faction').map((f) => ({ id: f.id, name: f.name ?? f.id })) : []), []),
    /** 一個勢力或人的名字（勢力、角色、NPC 的內容；都沒有就原樣） */
    nameOf: (id: string): string => ask(() => {
      const k = game.k
      const pick = (kind: string): string | undefined => (k.content.hasKind(kind) ? k.content.get<{ id: string; name?: string }>(kind, id)?.name : undefined)
      return pick('faction') ?? personName(id)
    }, id),
    /** 背包裡的攝影臂與針孔（夾上與藏下用）：引擎的 camItem 認得的物品 */
    camItems: (): Array<{ item: string; name: string; kind: 'arm' | 'pinhole'; grade: number; qty: number }> => ask(() => game.state.inventory.flatMap((s) => {
      const it = mediaFx.camItem(game.k, s.id)
      // 戴著的那一支還算在背包裡，但夾不了：件數扣掉戴著的，扣完就不列（長局第二輪 L12 ⑤）
      const qty = s.qty - (it?.kind === 'arm' ? tradeWornCount(game.state, s.id) : 0)
      return it && qty > 0 ? [{ item: s.id, name: it.name, kind: it.kind, grade: it.grade, qty }] : []
    }), []),
    camBlock: (o: mediaFx.CamInput): { block: string | null; minutes: number } => ask(() => { const p = mediaFx.camBlock(game.k, game.state, o); return { block: p.block, minutes: p.minutes } }, { block: '現在夾不了、藏不了。', minutes: 0 }),
    setCamera: (o: mediaFx.CamInput): Promise<ActOutcome> => commitDrafts(() => mediaFx.setCamera(game.k, game.state, o), '架設鏡頭'),
    /** 收回夾著的攝影臂、拆掉針孔（id 是留在現場那一筆；要回到那個地點，原因在 CamRow.retrieve） */
    retrieveCamera: (id: string): Promise<ActOutcome> => commitDrafts(() => mediaFx.retrieveCamera(game.k, game.state, id), '收回鏡頭'),
    /** 最近一份媒體報告的提醒（引擎的 clamps：標題與簡介超過字數被截掉）：剪完與改標題之後畫面照它顯示 */
    lastNotices: (): string[] => ask(() => {
      const r = [...game.state.reports].reverse().find((x) => x.action?.startsWith('media.'))
      return r?.clamps?.map((c) => c.notice) ?? []
    }, []),
    /** 紀錄對到哪一份報告（引擎記的 source.report：戰鬥、直播有，場景與事件沒有）：報告 id → 那一份報告留下的紀錄（id 與有沒有錄到）；主畫面紀錄的一則上放記號用 */
    byReport: byState((): Record<string, Array<{ id: string; got: boolean }>> => ask(() => {
      const out: Record<string, Array<{ id: string; got: boolean }>> = {}
      for (const r of Object.values(mediaFx.readMedia(game.state).records)) {
        const rep = r.source.report
        // 戰鬥或活動收合之後，被收的 id 對到收它的那一份（待修 0ak；引擎的 resolveReport）
        const key = rep ? resolveReport(game.state, rep)?.id ?? rep : ''
        if (key) (out[key] ??= []).push({ id: r.id, got: r.by !== null })
      }
      return out
    }, {}), settled),
    /** 一件料的使用次數上限（引擎的規則表 uses；畫面畫三格就是這個數字） */
    usesMax: (): number => ask(() => mediaFx.mediaRules(game.k).uses, mediaFx.DEFAULT_MEDIA_RULES.uses),
    /** 標題與簡介的字數上限（引擎的常數） */
    limits: { title: mediaFx.CLIP_TITLE_MAX, intro: mediaFx.CLIP_INTRO_MAX },
  }


  // ---- 頻道（M5-ui-channel；features/channel）：全部轉接引擎的匯出；機率、評價、能不能開、灰掉的原因、算式的每一項都是引擎的答案，畫面不算 ----
  const channel = {
    /** 頻道現在的樣子（引擎的 channelView）：沒有頻道是 { open: false, note } */
    view: (): channelFx.ChannelView => ask(() => channelFx.channelView(game.k, game.state), { open: false, note: '還沒有頻道。' } as channelFx.ChannelView),
    /** 規則表的數字（成人檔的倍率、設備的上限、名字的字數上限）：畫面寫字用 */
    rules: (): channelFx.ChannelRules => ask(() => channelFx.channelRules(game.k), channelFx.DEFAULT_CHANNEL_RULES),
    openBlock: (name: string): string | null => ask(() => channelFx.openBlock(game.k, game.state, name), '現在開不了頻道。'),
    open: (name: string): Promise<ActOutcome> => commitDrafts(() => channelFx.openChannel(game.k, game.state, name), '開頻道'),
    fundBlock: (o: channelFx.FundInput): string | null => ask(() => channelFx.fundBlock(game.k, game.state, o), '現在補貼不了。'),
    fund: (o: channelFx.FundInput): Promise<ActOutcome> => commitDrafts(() => channelFx.fund(game.k, game.state, o), '補貼'),
    withdrawPreview: (o: channelFx.WithdrawInput): channelFx.WithdrawPreview => ask(() => channelFx.withdrawPreview(game.k, game.state, o), { ok: false, block: '現在查不到。', pool: o.pool, purse: o.purse ?? 'cred', amount: o.amount, free: 0, over: 0, steps: 0, faction: null, favor: 0, hostility: 0, quota_before: 0, quota_after: 0 }),
    withdraw: (o: channelFx.WithdrawInput): Promise<ActOutcome> => commitDrafts(() => channelFx.withdraw(game.k, game.state, o), '拿出預算'),
    endSponsorBlock: (faction: string): string | null => ask(() => channelFx.endSponsorBlock(game.k, game.state, faction), '現在終止不了。'),
    endSponsor: (faction: string): Promise<ActOutcome> => commitDrafts(() => channelFx.endSponsor(game.k, game.state, faction), '終止贊助'),
    /** 每一種節目現在開不開得出來與原因（上鏡的人預設主角） */
    shows: (host?: string): channelFx.ShowOption[] => ask(() => channelFx.showOptions(game.k, game.state, host ? { host } : {}), []),
    /** 素材庫裡還能用的料（引擎問 media；沒有素材庫是 null） */
    library: (): channelFx.EpisodeMaterial[] | null => ask(() => channelFx.library(game.k, game.state), null),
    /** 這件料放不放得進這個節目（成人檔另收的算進去）：放不進回引擎的一句原因 */
    fit: (showId: string, tier: channelFx.ChannelTier, m: channelFx.EpisodeMaterial): string | null => ask(() => {
      const show = channelFx.showOf(game.k, showId)
      return show ? channelFx.fitReason(show, tier !== 'all', m, game.state) : null
    }, null),
    preview: (o: channelFx.EpisodeInput): channelFx.EpisodePreview => ask(() => channelFx.episodePreview(game.k, game.state, o), { ok: false, block: '現在查不到預覽。', blocks: [], show: null, tier: o.tier ?? 'all', host: null, where: { home: false, stage: null }, cost: null, cost_base: null, company: 0, paid: null, minutes: 0, materials: [], brought: [], roll: null, gear: { total: 0, raw: 0, capped: false, parts: [] }, chance: null, results: null, options: [], risk: null, lines: [], tickets: false, scoop: false, events: [] }),
    /** 開拍：送出；成功之後那一份報告在 lastEpisode */
    air: (o: channelFx.EpisodeInput): Promise<ActOutcome> => commitDrafts(() => channelFx.airEpisode(game.k, game.state, o), '開一集'),
    /** 最近一份開一集的報告（結果的卡片用：擲了多少、評價、每一項變化）；沒有是 null */
    lastEpisode: (): Report | null => {
      const list = state.value.reports
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.action === channelFx.CHANNEL_EPISODE_ACTION) return structuredClone(list[i]!)
      return null
    },
    /** 最近一份每週結算（channel.weekly）；還沒有是 null */
    lastWeekly: (): Report | null => {
      const list = state.value.reports
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.action === channelFx.CHANNEL_WEEKLY_ACTION) return structuredClone(list[i]!)
      return null
    },
    /** 能上鏡的人（引擎的隊伍） */
    hosts: (): Array<{ id: string; name: string; me: boolean }> => ask(() => game.state.party.flatMap((id) => (game.state.actors[id] ? [{ id, name: game.state.actors[id]!.name, me: id === game.state.pc }] : [])), []),
    /** 這個位子的候選人（引擎的 staffCandidates：隊伍夥伴與名冊上的人，每人帶坐得上與坐不上的原因）；認識的人不在裡面（頻道不讀別人的狀態），要請就直接問 hireBlock */
    candidates: (role: channelFx.ChannelRole): channelFx.StaffCandidate[] => ask(() => channelFx.staffCandidates(game.k, game.state, role), []),
    /** 這個位子可以請誰：名冊上的人一個一個列（週薪預覽、忠誠、坐得了與坐不了的原因；引擎的 hireOptions） */
    hireOptions: (role: channelFx.ChannelRole): channelFx.HireOption[] => ask(() => channelFx.hireOptions(game.k, game.state, role), []),
    /** 每一家金主的業配現在掛不掛得了與原因（引擎的 sponsorOptions） */
    sponsorOptions: (tier: channelFx.ChannelTier = 'all'): channelFx.SponsorOption[] => ask(() => channelFx.sponsorOptions(game.k, game.state, tier), []),
    /** 最近一次每週結算的結構化結果（引擎的 lastWeek）；還沒有是 null */
    lastWeek: (): channelFx.WeekResult | null => { void state.value; return ask(() => channelFx.lastWeek(game.state), null) },
    hireBlock: (o: channelFx.HireInput): string | null => ask(() => channelFx.hireBlock(game.k, game.state, o), '現在坐不上去。'),
    seat: (o: channelFx.HireInput): Promise<ActOutcome> => commitDrafts(() => channelFx.seatStaff(game.k, game.state, o), '編制'),
    dismissBlock: (role: channelFx.ChannelRole): string | null => ask(() => channelFx.dismissBlock(game.k, game.state, role), '現在請不走。'),
    dismiss: (role: channelFx.ChannelRole): Promise<ActOutcome> => commitDrafts(() => channelFx.dismissStaff(game.k, game.state, role), '編制'),
    /** 背包裡帶 studio 欄位的物品（引擎的 studioOf 認得的）：裝上用 */
    gearItems: (): Array<{ item: string; name: string; qty: number; studio: channelFx.Studio; block: string | null }> => ask(() => game.state.inventory.flatMap((s) => {
      const st = channelFx.studioOf(game.k, s.id)
      if (!st || s.qty < 1) return []
      return [{ item: s.id, name: game.k.content.get<{ id: string; name?: string }>('item', s.id)?.name ?? s.id, qty: s.qty, studio: st, block: channelFx.mountBlock(game.k, game.state, s.id) }]
    }), []),
    mount: (item: string): Promise<ActOutcome> => commitDrafts(() => channelFx.mountGear(game.k, game.state, item), '裝設備'),
    unmountBlock: (uid: string): string | null => ask(() => channelFx.unmountBlock(game.k, game.state, uid), '現在拆不了。'),
    unmount: (uid: string): Promise<ActOutcome> => commitDrafts(() => channelFx.unmountGear(game.k, game.state, uid), '拆設備'),
    /** 勢力與角色的名字 */
    nameOf: (id: string): string => media.nameOf(id),
    /** 節目的名字（引擎的節目表；查不到就是 id） */
    showName: (id: string): string => ask(() => channelFx.showOf(game.k, id)?.name ?? id, id),
    /** 現在站的地方是不是舞台（引擎的 stageHere） */
    stage: (): channelFx.StageInfo | null => ask(() => channelFx.stageHere(game.k, game.state), null),
  }

  // ---- 直播（M5-ui-live；features/live）：全部轉接引擎的匯出；熱度、觀看數的中心值、目標有沒有達成、訂閱與打賞、能不能開都是引擎的答案，畫面不算 ----
  const EMPTY_PREVIEW: liveFx.LivePreview = { ok: false, blocks: ['現在查不到直播的資料。'], host: null, template: null, goals: [], drop: 0, start_heat: 0, grade: 1, consent: [], secret: false, risk: [], cameras: [], camera: null, first_person: false, house: null, district_mult: 1 }
  const EMPTY_SLOT_PREVIEW: liveFx.SlotPreview = { ok: false, blocks: ['現在查不到時段直播的資料。'], kind: null, hours: null, tags: [], direction: undefined, roll: null, start: null, cap: liveFx.DEFAULT_SLOT.cap, chance: null, gain: { fumble: 0, fail: 0, success: 0, critical: 0 }, heat: null, minutes: null, text_max: 200, cameras: [], camera: null, first_person: false, scene: false, scene_rounds: null, district_mult: 1 }
  // ---- AI 工坊（M7-ui-workshop-a）：只轉呼叫 game.prompts 與 studio/prompts 的純函式；寫提示詞組、比較、檢查的規則都是引擎的 ----
  const prompts = {
    /** 引擎的環境（預設、舊版預設、任務與文字槽、變數字典）；開新局、讀檔之後換成新的那一份 */
    ctx: (): PromptsCtx => { void state.value; void aiTick.value; return promptsCtx(game) },
    /** 引擎現在用的提示詞組（null 是全部照預設） */
    current: (): Promptset | null => { void aiTick.value; return game.prompts.promptset },
    /** 換提示詞組（null 回到預設）；回傳清理時的提醒。記下來，之後開新局也帶著 */
    use: (raw: unknown): string[] => {
      promptsetNow = raw === null || raw === undefined ? undefined : raw
      const notes = game.prompts.use(raw)
      aiTick.value++
      return notes
    },
    /** 描述欄位的登錄表（M7-context-ui；配方表勾欄位用）：照 role 再照 rank，欄位是複製的一份 */
    describers: (): DescriberInfo[] => { void aiTick.value; return game.prompts.describers() },
    /** 注入配方一類資料的中文名（k.prompts.data 登記的 name）；沒登記是 undefined */
    dataName: (kind: string): string | undefined => game.k.prompts.data.get(kind)?.name,
    /** 最近五樓的鏈裡這個任務的輸入（新的在前；只在記憶體） */
    recent: (task?: string): RecentInput[] => { void state.value; return game.prompts.recent(task) },
    /**
     * 照這份輸入、這組提示詞把請求排出來（不送）。輸入是「最近的輸入」（source 給那一份的鏈與步驟）時，帶那一步開始時的狀態（引擎的 stepStateOf）：
     * 排出來的 continuity 和原本那一次一樣，沒有這一次自己寫進去的那一則。樣本（沒有 source）照現在的狀態。
     */
    preview: (task: string, input: unknown, opts: PromptRunOpts = {}, source?: { task: string; chain: string; step: string }) => {
      void state.value
      const at = source ? stepStateOf(game, { kind: 'recent', ...source }) : undefined
      return buildPreview(game, task, input, at ? { ...opts, state: at } : opts)
    },
    /** 引擎登記的任務鏈模板，照註冊的順序（任務鏈分頁用；ChainRegistry.list） */
    chains: (): ChainTemplate[] => game.chains.list().map((d) => d.template),
    /** 一條鏈用在哪（M7-chains；dev/adr/0029 第六節）：路由到它的報告 action、行動種類（有名字顯示名字）、是不是收「其餘的」、這條鏈收什麼（draft 功能算好的結果、action 玩家的行動、沒有是引擎自己叫的）。全部是引擎的回答，只轉成畫面的形狀 */
    chainUses: (chain: string): { actions: string[]; kinds: Array<{ id: string; name: string }>; any: boolean; takes: 'draft' | 'action' | null } => {
      void state.value
      const u = game.chainUses(chain)
      return { actions: u.actions, kinds: u.kinds.map((id) => ({ id, name: game.k.actions.get(id)?.name ?? id })), any: u.any, takes: game.chains.get(chain)?.takes ?? null }
    },
    // ---- M7-ui-workshop-b：試跑、請 AI 看一下、用量的收集、世界書條目、這一局的 id；全部只轉呼叫（規則與整理是 studio/prompts 的） ----
    /** 可以重跑的輸入：最近五樓的（引擎）加呼叫端給的樣本 */
    trialSources: (task?: string, samples: readonly TrialSample[] = []): TrialSource[] => { void state.value; return engineTrialSources(game, task, { samples }) },
    /** 試跑一次（不改遊戲狀態、不進任務鏈；可取消） */
    runTrial: (source: TrialSource, opts: TrialOpts = {}): Promise<TrialResult> => engineRunTrial(game, source, opts),
    /** 請 AI 看一下（只建議） */
    review: (opts: ReviewOpts = {}): Promise<PromptReviewResult> => runPromptReview(game, opts),
    /** 任務設計師（QD-5；dev/adr/0125）：只經過這裡跑 AI，不改遊戲狀態、不自動存；三個階段的編排是 studio/designer 的 */
    design: {
      outline: (d: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign> => runOutline(game, d, o),
      rest: (ctx: WorldContext, packId: string, d: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign> => runRest(game, ctx, packId, d, o),
      fix: (ctx: WorldContext, packId: string, d: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign> => runFix(game, ctx, packId, d, o),
    },
    /** 系列設計（SD-7；dev/adr/0141）：同上，編排是 studio/designer/series 的 */
    series: {
      person: (view: StudioView, d: SeriesDesign, s: GameState | null, o?: SeriesRunOpts): Promise<SeriesDesign> => runSeriesPerson(game, view, d, s, o),
      plan: (d: SeriesDesign, o?: SeriesRunOpts): Promise<SeriesDesign> => runSeriesPlan(game, d, o),
      items: (ctx: WorldContext, packId: string, d: SeriesDesign, keys?: readonly string[], o?: SeriesRunOpts): Promise<SeriesDesign> => runItems(game, ctx, packId, d, keys, o),
      fix: (ctx: WorldContext, packId: string, d: SeriesDesign, o?: SeriesRunOpts): Promise<SeriesDesign> => runSeriesFix(game, ctx, packId, d, o),
    },
    /** 最新一條任務鏈（用量收集用；只讀） */
    lastRun: (): ChainRun | null => game.lastRun,
    /** 正在背景寫正文的鏈（重寫較早的一則時不是最新一條；用量收集用；只讀） */
    writingRuns: (): ChainRun[] => game.writingRuns,
    /** 不寫在任務鏈上的請求每跑完一次叫一次（用量收集用）；回取消的函式 */
    onAsked: (fn: (u: AskedTask) => void): (() => void) => { askedFns.add(fn); return () => { askedFns.delete(fn) } },
    /** 世界裡的世界書條目（內建與世界包；內容登錄表的 lore_entry，原樣） */
    loreEntries: (): Array<Record<string, unknown>> => { void state.value; return game.k.content.list('lore_entry') as unknown as Array<Record<string, unknown>> },
    /** 這一局的 id（用量的「這個存檔」靠它篩；舊存檔沒有就退回種子） */
    saveId: (): string => { const s = state.value as { run?: unknown; rng: { seed: number } }; return typeof s.run === 'string' ? s.run : String(s.rng.seed) },
  }
  // ---- AI 的判讀與文字槽（M5-ai-media）：只包 Game.readIntent／fillTexts／textsIdle；AI 的結果只換成字與選項，判讀的退路、驗證、數字都是引擎的 ----
  const ai = {
    /** AI 總開關（引擎的設定） */
    enabled: (): boolean => { void aiTick.value; return game.settings.ai },
    /** 各任務現在指到哪個來源（引擎設定的 src；任務 id → 來源名，沒指的不在表裡）：測試與設定頁核對用 */
    taskSources: (): Record<string, string> => { void aiTick.value; return { ...game.settings.src } },
    /** 這個任務沒指定來源時實際用哪個（引擎的 defaultNameFor：預設的名字不存在就退回判定用的來源或第一個來源；0kh）：設定頁的「預設（…）」照它寫 */
    defaultSource: (task: string): string => { void aiTick.value; return game.hub.defaultNameFor(game.settings, task) },
    /** 這個任務現在送得出去嗎：總開關開著、指到的來源能用（引擎的 hub.resolve；v0.1.9 E4）。起草面板一打開就看得到，不用填完才知道 */
    ready: (task: string, adult = false): boolean => { void aiTick.value; return game.hub.resolve(game.settings, task, { adult }) !== null },
    /** 這個判讀現在會不會問 AI（總開關與該判讀的開關都開；引擎的 intentOn） */
    intentOn: (id: string): boolean => { void aiTick.value; return game.settings.ai && intentOn(game.settings, id) },
    /** 這一槽現在會不會問 AI（總開關、該槽的開關與舊的背景開關都開；引擎的 textOn） */
    textOn: (id: string): boolean => { void aiTick.value; return game.settings.ai && textOn(game.settings, id) },
    /** 讀玩家寫的字（原樣交出去）；沒有這個判讀或出錯回 null（呼叫的畫面照沒有 AI 的做法） */
    readIntent: async (id: string, text: string, ctx: Record<string, unknown> = {}): Promise<IntentResult | null> => {
      try { return await game.readIntent(id, text, ctx) } catch { return null }
    },
    /** 替還沒有字的幾格補一次（背景；不擋操作、不丟錯）。該槽關著或沒有格子時什麼都不做 */
    fill: (slot: string, refs: string[]): Promise<void> => (refs.length === 0 || !ai.textOn(slot) ? Promise.resolve() : game.fillTexts(slot, refs)),
    /** 背景的文字槽都結束了 */
    idle: (): Promise<void> => game.textsIdle(),
  }
  const live = {
    /** 直播中不能重新開始戰鬥：引擎的原因；沒在直播是 null */
    retryBlock: (): string | null => { void state.value; return liveFx.liveRetryBlock(game.state) },
    /** 這一場還沒補彈幕的亮點批次（引擎的 liveChatRefs）：畫面在每份報告之後交給 ai.fill('stream_chat', …)；戰鬥中也照送，被擋與否是引擎的 */
    chatRefs: (): string[] => ask(() => liveFx.liveChatRefs(game.state), []),
    /** 這一場的樣子（引擎的 liveView）：沒在直播是 { on: false }；log 是最近幾場收播的結果 */
    view: (): liveFx.LiveView => ask(() => liveFx.liveView(game.k, game.state), { on: false, session: null, log: [] } as liveFx.LiveView),
    /** 現在能不能開活動直播、為什麼、抽到哪些目標（camera 是選用的鏡頭 id；沒給就用預設） */
    preview: (camera?: string): liveFx.LivePreview => ask(() => liveFx.livePreview(game.k, game.state, camera), EMPTY_PREVIEW),
    /** 開播：drop 是玩家挑掉的目標 id（引擎說抽多了要挑掉幾個才有），camera 是選用的鏡頭 */
    go: (o: liveFx.GoInput = {}): Promise<ActOutcome> => commitDrafts(() => liveFx.goLive(game.k, game.state, o), '開播'),
    cutBlock: (): string | null => ask(() => liveFx.cutBlock(game.k, game.state), '現在收不了播。'),
    /** 提早收播（活動直播） */
    cut: (): Promise<ActOutcome> => commitDrafts(() => liveFx.cutLive(game.k, game.state), '提早收播'),
    /** 時段直播四種各自開不開得出來與原因 */
    slotOptions: (): liveFx.SlotOption[] => ask(() => liveFx.slotOptions(game.k, game.state), []),
    slotPreview: (o: liveFx.SlotInput): liveFx.SlotPreview => ask(() => liveFx.slotPreview(game.k, game.state, o), EMPTY_SLOT_PREVIEW),
    /** 開播：玩家寫的描述原樣送出（不 trim、不篩選；上限與截斷是引擎的） */
    slotStart: (o: liveFx.SlotInput): Promise<ActOutcome> => commitDrafts(() => liveFx.slotStart(game.k, game.state, o), '時段直播'),
    slotEndBlock: (): string | null => ask(() => liveFx.slotEndBlock(game.k, game.state), '現在收不了播。'),
    slotEnd: (): Promise<ActOutcome> => commitDrafts(() => liveFx.slotEnd(game.k, game.state), '收播'),
    /** 成人時段直播接單人場景（V66）：開始表演能不能做與原因（事件視窗還開著、場景開不起來……）；做了就 launch 一場單人場景 */
    slotSceneBlock: (): string | null => ask(() => liveFx.slotSceneBlock(game.k, game.state), '現在開始不了表演。'),
    slotScene: (): Promise<ActOutcome> => commitDrafts(() => liveFx.slotScene(game.k, game.state), '開始表演'),
    /** 規則表的數字（第一人稱的修正、標籤的上限）：畫面寫字用 */
    rules: (): liveFx.LiveRules => ask(() => liveFx.liveRules(game.k), liveFx.DEFAULT_LIVE_RULES),
    /** 最近收掉的那一場的結算卡；關掉之後是 null */
    settled: (): LiveSettleCard | null => liveSettled.value,
    dismissSettled: (): void => { liveSettled.value = null },
    /** 開播時能選的鏡頭（引擎的 mediaView.lenses，live 標能不能開直播）：沒裝 media 是空的 */
    lenses: (): Array<{ id: string; label: string; pov_text: string; grade: number; first_person: boolean; live: boolean }> => ask(() => mediaFx.mediaView(game.k, game.state).lenses.map((l) => ({ id: l.id, label: l.label, pov_text: l.pov_text, grade: l.grade, first_person: l.first_person, live: l.live })), []),
  }


  // ---- 輿論戰（M5-ui-opinion；features/opinion）：全部轉接引擎的匯出；防守、能不能佔、牌面的數字、對手做什麼、結果、機率都是引擎的答案，畫面不算、不擲骰 ----
  /** 準備畫面看的整理：議題（分數與涉及的東西）、對手、回合數；解不出來（內容缺、類型不對）有原因 */
  interface OpinionPrep {
    block: string | null
    topic: { id: string; name: string; kind: string; kind_name: string; side: 'attack' | 'defend'; scores: Record<opinionFx.Cell, number>; preset: boolean; involves: { factions: string[]; people: string[]; types: string[] }; target_cell: string | null } | null
    foe: { id: string; name: string; strength: number; faction: string | null; desc: string | null; signature: string | null } | null
    rounds: number
    grade: number
  }
  const NO_PREP: OpinionPrep = { block: '現在查不到這一場的準備。', topic: null, foe: null, rounds: 0, grade: 1 }
  const prepOf = (setup: opinionFx.OpinionSetup, origin: { by: string; ref?: string }): OpinionPrep => {
    try {
      const sk = opinionFx.skeleton(game.k, game.state, { ...setup, bring: undefined, desk: undefined }, origin)
      const w = sk.war
      return {
        block: null,
        topic: { id: w.topic.id, name: w.topic.name, kind: w.topic.kind, kind_name: sk.kindEntry.name ?? w.topic.kind, side: w.topic.side, scores: { ...w.topic.scores }, preset: sk.needPreset, involves: structuredClone(w.topic.involves), target_cell: w.topic.target_cell ?? null },
        foe: { id: w.foe.id, name: w.foe.name, strength: w.foe.strength, faction: w.foe.faction ?? null, desc: sk.foeDesc, signature: w.foe.signature?.text ?? null },
        rounds: w.rounds, grade: w.grade,
      }
    } catch (e) {
      return { ...NO_PREP, block: reasonOf(e) ?? NO_PREP.block }
    }
  }
  // ---- 社群（M5-ui-social；features/social）：全部轉接引擎的匯出；觸及、愛心、留言、新追蹤、豔名、動態牆的氛圍數字都是引擎的答案，畫面不算 ----
  const EMPTY_SOCIAL: socialFx.SocialView = { followers: 0, week: { posts: 0, fame: 0, fame_cap: 0 }, posts: [] }
  const social = {
    /** 追蹤、這一週的篇數與豔名、最近的貼文（引擎的 socialView） */
    view: (): socialFx.SocialView => ask(() => socialFx.socialView(game.k, game.state), EMPTY_SOCIAL),
    /** 動態牆（引擎的 feedView；純函式，不改任何狀態） */
    feed: (): socialFx.FeedPost[] => ask(() => socialFx.feedView(game.k, game.state), []),
    /** 動態牆現在顯示的貼文裡還沒有 AI 的字的那幾則（引擎的 feedFillRefs）：打開動態牆時交給 ai.fill('feed_text', …) */
    feedRefs: (): string[] => ask(() => socialFx.feedFillRefs(game.k, game.state), []),
    /** 發這一件的預估（引擎的 postPreview；沒有素材庫、這件用完是 null） */
    preview: (ref: string, o: socialFx.TakeOpts = {}): socialFx.PostPreview | null => ask(() => socialFx.postPreview(game.k, game.state, ref, o), null),
    /** 現在不能發這一件的完整原因（引擎的 postBlock；發得了是 null） */
    block: (ref: string): string | null => ask(() => socialFx.postBlock(game.k, game.state, ref), '現在發不了文。'),
    /** 發一篇（引擎的 post） */
    post: (ref: string, o: socialFx.TakeOpts = {}): Promise<ActOutcome> => commitDrafts(() => socialFx.post(game.k, game.state, ref, o), '發文'),
    /** 發文前先問：AI 怎麼判這一篇對被提到的人與勢力的影響（判讀 post_take）。打碼、AI 關著、判讀關著、沒有被提到的人與勢力、AI 沒成都是 null（預覽與發文照素材種類的固定表）；不發任何別的請求 */
    take: async (ref: string, blur: boolean): Promise<Record<string, string[]> | null> => {
      if (blur) return null
      if (!ai.intentOn(socialFx.POST_TAKE_INTENT)) return null
      const text = ask(() => socialFx.postTakeText(game.k, game.state, ref, { blur }), '')
      if (text === '') return null
      const r = await ai.readIntent(socialFx.POST_TAKE_INTENT, text, { ref, blur: false })
      return r && r.source === 'ai' ? r.picks : null
    },
    /** 每週的規則數字（規則表的轉換與流失，說明用） */
    rules: (): { subs_pct: number; churn_pct: number; minutes: number } => ask(() => { const r = socialFx.socialRules(game.k); return { subs_pct: r.weekly.subs_pct, churn_pct: r.weekly.churn_pct, minutes: r.minutes } }, { subs_pct: 0, churn_pct: 0, minutes: 0 }),
    /** 一個人、勢力的名字（沒有就原樣） */
    nameOf: (id: string): string => ask(() => media.nameOf(id), id),
    districtName: (id: string): string => ask(() => game.k.content.get<{ id: string; name?: string }>('district', id)?.name ?? id, id),
    /** 現在的總分鐘（「多久以前」用） */
    now: (): number => { void state.value; return toMinutes(game.state.time) },
  }
  /** 城裡的閒話（核心的 buzzView；略過玩家關掉的內容標籤）：動態牆的城市傳聞、人物卡與敵對值的「最近在傳」、社群的「城裡在傳你的事」 */
  const buzz = {
    view: (q: BuzzQuery = {}): BuzzRow[] => { void state.value; return ask(() => buzzView(game.k, game.state, q), []) },
  }
  const opinion = {
    /** 現在這一場的樣子（引擎的 opinionView）：沒有輿論戰是 { active: false, note } */
    view: (): opinionFx.OpinionView => ask(() => opinionFx.opinionView(game.k, game.state), { active: false, note: '現在沒有輿論戰。' } as opinionFx.OpinionView),
    /** 戰役外的待扣（花錢與人情的招，結算時才扣）：一行一筆（引擎 opinionView.pending_out，句子是效果自己的）；沒有輿論戰是空的 */
    pending: (): string[] => ask(() => { const v = opinionFx.opinionView(game.k, game.state); return v.active ? [...v.pending_out] : [] }, []),
    /** 結算卡（結束那一份報告收成的）；關掉之後是 null */
    ended: (): OpinionEndCard | null => opinionEnd.value,
    dismissEnded: (): void => { opinionEnd.value = null },
    /** 這一場開始以來的紀錄：每一份輿論報告的每一拍（引擎報告的 timeline），舊的在前；戰役結束之後是結束那一份的每一拍 */
    log: (): Array<{ id: string; action: string; text: string; tag: string | null }> => {
      void state.value
      // 戰役結束之後：每一步已經收進結束那一份（FIX-scene-log）；給結算卡那一份的每一拍
      if (!opinionFx.readWar(game.state)) {
        const card = opinionEnd.value
        const end = card ? game.state.reports.find((r) => r.id === card.report) : undefined
        return end ? end.timeline.map((b, i) => ({ id: `${end.id}.${i}`, action: end.action ?? '', text: b.text, tag: b.tag ?? null })) : []
      }
      const list = game.state.reports.filter((r) => !r.retracted)
      let from = -1
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.action === 'opinion.start') { from = i; break }
      if (from < 0) return []
      return list.slice(from).filter((r) => r.action?.startsWith('opinion.')).flatMap((r) => r.timeline.map((b, i) => ({ id: `${r.id}.${i}`, action: r.action ?? '', text: b.text, tag: b.tag ?? null })))
    },
    /** 隊伍裡誰可以坐編輯台、各自的編輯點與每一項（引擎的 deskOptions） */
    desk: (): opinionFx.DeskOption[] => ask(() => opinionFx.deskOptions(game.k, game.state), []),
    /** 這份座位名單成不成立（引擎 seatsBlock：坐太多人的「編輯台最多坐 N 個人。」等原因；成立是 null）：畫面不自己拼句子 */
    seatsBlock: (desk: string[]): string | null => ask(() => opinionFx.seatsBlock(game.k, game.state, desk, opinionFx.askPassives(game.k, game.state, null, desk).items), null),
    /** 素材庫裡每一件進牌庫會是什麼牌、和議題的關係、不能進的原因（引擎的 bringOptions；沒有素材庫是空的） */
    bring: (topic: opinionFx.TopicLike, desk?: string[]): opinionFx.BringOption[] => ask(() => opinionFx.bringOptions(game.k, game.state, topic, desk), []),
    /** 規則表的數字（聲量與風向的範圍、手牌上限、一次最多帶幾件料）：畫面畫量條用 */
    rules: (): opinionFx.OpinionRules => ask(() => opinionFx.opinionRules(game.k), opinionFx.DEFAULT_OPINION_RULES),
    /** 一次最多帶幾件（規則表 bring_max） */
    /** 公關行動的名字（對手的行動花費那一行用；沒有就是 id） */
    actionName: (id: string): string => ask(() => opinionFx.prActions(game.k).find((a) => a.id === id)?.name ?? id, id),
    bringMax: (): number => ask(() => opinionFx.opinionRules(game.k).bring_max, opinionFx.DEFAULT_OPINION_RULES.bring_max),
    /** 準備：自己發起的議題與對手（引擎的 skeleton，純函式） */
    prep: (setup: opinionFx.OpinionSetup): OpinionPrep => ask(() => prepOf(setup, { by: 'shell' }), NO_PREP),
    /** 委託副本的輿論面在選了分支之後會是什麼：用 chooseBranch 的草稿拿到引擎要交給 face.opinion 的 setup，再問開場表與議題、對手；選不了的原因在 block */
    facePrep: (branch: string): { setup: opinionFx.FaceSetup | null; preview: opinionFx.FaceStartPreview | null; prep: OpinionPrep } => ask(() => {
      try {
        const launch = chooseBranch(game.k, game.state, branch, {}).launch?.[0]
        if (!launch) return { setup: null, preview: null, prep: { ...NO_PREP, block: '這一條路不是輿論面。' } }
        const setup = launch.setup as opinionFx.FaceSetup
        const preview = opinionFx.faceStartPreview(game.k, game.state, setup)
        const prep = preview.block ? { ...NO_PREP, block: preview.block } : prepOf({ ...opinionFx.faceOpenSetup(game.k, setup), mode: 'face' }, launch.origin as { by: string; ref?: string })
        return { setup, preview, prep }
      } catch (e) {
        return { setup: null, preview: null, prep: { ...NO_PREP, block: reasonOf(e) ?? NO_PREP.block } }
      }
    }, { setup: null, preview: null, prep: NO_PREP }),
    /** 外包：名冊上不在隊伍裡的人、各自的勝算與現在能不能（引擎的 outsourceChance 與 outsourceBlock；給的是 facePrep 的 setup） */
    outsourceList: (setup: opinionFx.FaceSetup): Array<{ actor: string; name: string; block: string | null; odds: opinionFx.OutsourceOdds | null }> => ask(() => {
      const ids = Object.keys(readRoster(game.state).members).filter((id) => id !== game.state.pc && !game.state.party.includes(id) && game.state.actors[id])
      return ids.map((actor) => {
        const block = opinionFx.outsourceBlock(game.k, game.state, setup, actor)
        let odds: opinionFx.OutsourceOdds | null = null
        try { odds = opinionFx.outsourceChance(game.k, game.state, setup, actor) } catch { odds = null }
        return { actor, name: game.state.actors[actor]!.name, block, odds }
      })
    }, []),
    /** 議題類型（引擎的 topicKinds，有版面的）：自己發起選類型用 */
    kinds: (): Array<{ id: string; name: string; side: 'attack' | 'defend'; needsTarget: boolean }> => ask(() => opinionFx.topicKinds(game.k).filter((x) => x.layout !== undefined).map((x) => ({ id: x.id, name: x.name ?? x.id, side: x.side ?? 'attack', needsTarget: x.needs_target === true })), []),
    /** 可以當目標的勢力（內容裡的 faction） */
    factions: (): Array<{ id: string; name: string; grade: number | null }> => ask(() => (game.k.content.hasKind('faction') ? game.k.content.list<{ id: string; name?: string }>('faction').map((f) => ({ id: f.id, name: f.name ?? f.id, grade: opinionFx.factionGrade(game.k, f.id) })) : []), []),
    /** 拿一件料自己發起的 setup（頻道的「直接開戰」、素材的「帶進輿論戰」；引擎的 scoopSetup）：料用完或沒涉及勢力又沒指定回原因 */
    scoop: (ref: string, o: { kind?: 'ignite' | 'smear' | 'frame'; faction?: string; target_cell?: string } = {}): { setup: opinionFx.OpinionSetup | null; block: string | null } => ask(() => {
      try { return { setup: opinionFx.scoopSetup(game.k, game.state, ref, o), block: null } } catch (e) { return { setup: null, block: reasonOf(e) } }
    }, { setup: null, block: '現在查不到這件料。' }),
    /** 這件料現在能不能帶進輿論戰（入口按鈕灰不灰）：有戰役在打、料用完、沒有素材庫是原因；目標勢力之後在準備畫面選，所以拿第一個勢力問（只擋真正的原因） */
    scoopBlock: (ref: string): string | null => ask(() => {
      if (opinionFx.readWar(game.state)) return '已經有一場輿論戰在進行了。'
      const f = game.k.content.hasKind('faction') ? game.k.content.list<{ id: string }>('faction')[0]?.id : undefined
      if (f === undefined) return '世界上沒有可以當目標的勢力。'
      try { opinionFx.scoopSetup(game.k, game.state, ref, { faction: f }); return null } catch (err) { return reasonOf(err) }
    }, '現在查不到這件料。'),
    /** 開戰（自己發起）：setup 照引擎的格式；desk 與 bring 是準備畫面選的 */
    start: (setup: opinionFx.OpinionSetup): Promise<ActOutcome> => commitDrafts(() => opinionFx.startWar(game.k, game.state, setup, { by: 'shell' }), '開戰'),
    startBlock: (setup: opinionFx.OpinionSetup): string | null => ask(() => { try { opinionFx.skeleton(game.k, game.state, setup, { by: 'shell' }); return game.blockOf('opinion.start') } catch (e) { return reasonOf(e) } }, '現在開不了。'),
    play: (index: number, o: { cell?: string; actor?: string } = {}): Promise<ActOutcome> => commitDrafts(() => opinionFx.playCard(game.k, game.state, { index, ...(o.cell !== undefined ? { cell: o.cell } : {}), ...(o.actor !== undefined ? { actor: o.actor } : {}) }), '出牌'),
    move: (input: opinionFx.MoveInput): Promise<ActOutcome> => commitDrafts(() => opinionFx.useMove(game.k, game.state, input), '用招'),
    capture: (cell: string): Promise<ActOutcome> => commitDrafts(() => opinionFx.capture(game.k, game.state, { cell }), '佔領'),
    /** 結束回合；reserve 是勾了「留給反應」的那幾個（view.reserve 的 key） */
    endTurn: (reserve: string[] = [], foePlan: opinionFx.EndTurnInput['foe_plan'] | null = null): Promise<ActOutcome> => commitDrafts(() => opinionFx.endTurn(game.k, game.state, { ...(reserve.length > 0 ? { reserve } : {}), ...(foePlan ? { foe_plan: foePlan } : {}) }), '結束回合'),
    /** 結束回合之前先問：對手這一回合想怎麼做（判讀 pr_move）。AI 關著、這個判讀關著、現在不是結束回合的時候、AI 沒成都是 null（沒有計畫，對手照性格表） */
    foePlan: async (): Promise<opinionFx.EndTurnInput['foe_plan'] | null> => {
      if (!ai.intentOn(opinionFx.OPINION_MOVE_INTENT)) return null
      const text = ask(() => opinionFx.foePlanText(game.k, game.state), '')
      if (text === '') return null
      const r = await ai.readIntent(opinionFx.OPINION_MOVE_INTENT, text)
      return r && r.source === 'ai' ? opinionFx.foePlanFromPicks(r.picks) : null
    },
    endTurnBlock: (reserve: string[] = []): string | null => ask(() => opinionFx.endTurnBlock(game.k, game.state, reserve.length > 0 ? { reserve } : {}), '現在結束不了回合。'),
    /** 收買的卡：接受或拒絕 */
    answerBribe: (accept: boolean): Promise<ActOutcome> => commitDrafts(() => opinionFx.answerBribe(game.k, game.state, { accept }), accept ? '收下收買' : '回絕收買'),
    /** 找上門時留守的人（隊伍裡沒坐編輯台的；引擎 opinionView.stay）：名字 */
    stay: (): string[] => ask(() => { const v = opinionFx.opinionView(game.k, game.state); return v.active ? v.stay.map(personName) : [] }, []),
    /** 找上門：結算（沒有選擇） */
    resolveVisit: (): Promise<ActOutcome> => commitDrafts(() => opinionFx.resolveVisit(game.k, game.state), '找上門'),
    concedeBlock: (): string | null => ask(() => opinionFx.concedeBlock(game.k, game.state), '現在不能認輸。'),
    concede: (): Promise<ActOutcome> => commitDrafts(() => opinionFx.concede(game.k, game.state), '認輸'),
    settleBlock: (): string | null => ask(() => opinionFx.settleBlock(game.k, game.state), '現在不能結算。'),
    settle: (): Promise<ActOutcome> => commitDrafts(() => opinionFx.settle(game.k, game.state), '結算'),
    /** 決定性的一場沒贏：重來這一場（回去之後這一段還沒開：副本的 replay 再開一次）、回到這個階段開始、接受結果 */
    retry: async (): Promise<ActOutcome> => {
      const r = await commitDrafts(() => opinionFx.retryWar(game.k, game.state), '重來這一場')
      if (r.status === 'applied') { const again = await replayFace(); if (again) return again }
      return r
    },
    back: (): Promise<ActOutcome> => commitDrafts(() => opinionFx.backToStage(game.k, game.state), '回到這個階段開始'),
    accept: (): Promise<ActOutcome> => commitDrafts(() => opinionFx.acceptLoss(game.k, game.state), '接受結果'),
  }
  /** 回去之後副本停在「這一段還沒開」（輿論面）：呼叫副本的 replay 再開一次（引擎的 replay；M5-defeat-entry 與 M5-commission-opinion 留給介面的那一步）。不在那個狀態回 null */
  async function replayFace(): Promise<ActOutcome | null> {
    const cv = commissionView(game.k, game.state)
    if (!cv || cv.step !== 'play' || cv.faces.find((f) => f.chosen)?.face !== 'opinion' || opinionFx.readWar(game.state)) return null
    return commitDrafts(() => commissionReplay(game.k, game.state), '再來一次')
  }


  // ---- 任務線（M6-ui-quest）：全部轉接 features/quest；標記的位置與狀態、日誌、牆報、視窗的選項與原因、能不能做都是引擎的 ----
  const quest = {
    /** 這一塊街區的任務標記：只問引擎的 questMarkers 一次（不帶設施，設施上的點也在裡面；位置是它的 at，對位在 lib/questView 的 markerLayout） */
    markerSet: byState((): QuestMarkerSet => {
      const w = world.view()
      if (!w.block) return { block: [], boards: [] }
      const place = { ...(w.district ? { district: w.district.id } : {}), block: w.block.id }
      // 哪幾間是牆報板：引擎的 boardsHere（M7-ui-wire-3；介面不自己讀 facility_type.board）
      const boards = questFx.boardsHere(game.k, game.state, w.block.id)
      return { block: questFx.questMarkers(game.k, game.state, place, { people: peopleNow() }), boards }
    }),
    /** 日誌：依線分組（引擎的 questLog） */
    log: (): questFx.QuestLogGroup[] => { void state.value; return questFx.questLog(game.k, game.state) },
    /** 失效的進度（讀檔時內容裡已經沒有的線或任務點）：引擎的 questOrphans，一筆一句 */
    orphans: (): Array<{ quest: string; node: string | null; from: string }> => { void state.value; return questFx.questOrphans(game.state) },
    /** 日誌「看過」：引擎的動作 quest.seen（這條線沒有沒看過的條目時是 refused，不吵）；存進存檔 */
    see: (id: string): Promise<ActOutcome> => commitDrafts(() => questFx.seeQuest(game.k, game.state, id), '翻日誌'),
    /** 站在牆報板上：任務線的貼文（引擎的 boardPosts）；不在牆報板前是空的 */
    posts: (): questFx.BoardPost[] => { void state.value; return questFx.onBoard(game.k, game.state) ? questFx.boardPosts(game.k, game.state, questFx.placeOfState(game.state)) : [] },
    onBoard: (): boolean => { void state.value; return questFx.onBoard(game.k, game.state) },
    /** 同一區中間人的委託（牆報上的委託貼文；接案要選付法，所以「接」打開中間人的店） */
    commissionPosts: (): Array<{ fixer: string; fixerName: string; id: string; title: string; reward: number; block: string | null }> => {
      void state.value
      const district = game.state.location.district
      const out: Array<{ fixer: string; fixerName: string; id: string; title: string; reward: number; block: string | null }> = []
      for (const f of game.k.content.list<FixerEntry>('fixer')) {
        if (f.district !== district) continue
        const b = fixerBoard(game.k, game.state, f.id)
        if (!b.open) continue
        for (const o of b.offers) out.push({ fixer: f.id, fixerName: f.name ?? f.id, id: o.id, title: o.offer.title, reward: o.offer.reward, block: o.block })
      }
      return out
    },
    /** 接牆報上的貼文（引擎的 acceptPost） */
    accept: (id: string): Promise<ActOutcome> => commitDrafts(() => questFx.acceptPost(game.k, game.state, id), '接任務'),
    /** 任務視窗與開頭那一幕 */
    window: (): questFx.WindowView | null => { void state.value; return questFx.windowView(game.k, game.state) },
    intro: (): questFx.IntroView | null => { void state.value; return questFx.introView(game.k, game.state) },
    /** 「現在不管」放著的開頭（引擎的 skippedIntros；0i8）：每一條現在開不開得了、原因 */
    skipped: (): questFx.SkippedIntro[] => { void state.value; return questFx.skippedIntros(game.k, game.state) },
    /** 把放著的開頭再拿出來（引擎的 reopenIntro）：彈出和走進來那一刻一樣的開頭那一幕 */
    reopen: (quest: string): Promise<ActOutcome> => commitDrafts(() => questFx.reopenIntro(game.k, game.state, quest), '現在開'),
    result: () => questResult.value,
    clearResult: (): void => { questResult.value = null },
    roll: () => questRoll.value,
    /** 這個任務點套了 dress：穿著被鎖的原因（引擎的 dressView 的 locks，鎖的 id 是 quest:<線>:<點>） */
    dressLocks: (quest: string, node: string): Array<{ by: string; reason: string; until: string; slots: string[] }> => {
      void state.value
      const pcId = game.state.pc
      if (!pcId) return []
      return gearDressView(game.k, game.state, pcId).locks.filter((l) => l.id === `quest:${quest}:${node}`).map((l) => ({ by: l.by_name, reason: l.reason, until: l.until, slots: l.slots }))
    },
    /** 開任務點的視窗（格子上「任務：…」那一項；引擎擋下回傳原因） */
    open: async (quest: string, node: string): Promise<ActOutcome> => {
      // 按下去當場走到結局的故事點沒有視窗：走「提交並寫正文」，結局才有正文（v0.1.7）；現在開不了就照舊由 launch 說原因
      if (game.blockOf(`${questFx.QUEST_ACTIVITY}.start`) === null && questFx.endingDraft(game.k, game.state, quest, node)) {
        return commitDrafts(() => questFx.endingDraft(game.k, game.state, quest, node)!, '任務')
      }
      try {
        const reports = game.launch(questFx.QUEST_ACTIVITY, { quest, node })
        refresh()
        return { status: 'applied', reports }
      } catch (e) {
        const why = reasonOf(e)
        if (why === null) throw e
        return { status: 'refused', reason: why, reports: [] }
      }
    },
    /** 視窗裡做這一步（選項的 label；story 與單一動作的點不用給） */
    act: (option?: string, pick: questFx.OpinionPick = {}): Promise<ActOutcome> => commitDrafts(() => questFx.actNode(game.k, game.state, option, pick), '任務'),
    /** 這一步開出去的輿論戰會是什麼（用 actNode 的草稿拿到引擎要交給輿論戰的 setup，和委託的 facePrep 同一種做法）；block 是照現在選的座位與料開不開得了的原因 */
    opinionPrep: (option?: string, pick: questFx.OpinionPick = {}): { prep: OpinionPrep; block: string | null } => ask(() => {
      try {
        const launch = questFx.actNode(game.k, game.state, option, pick).launch?.find((x) => x.kind === opinionFx.OPINION_ACTIVITY)
        if (!launch) return { prep: NO_PREP, block: NO_PREP.block }
        const setup = launch.setup as opinionFx.OpinionSetup, origin = launch.origin as { by: string; ref?: string }
        const prep = prepOf(setup, origin)
        if (prep.block) return { prep, block: prep.block }
        try { opinionFx.skeleton(game.k, game.state, setup, origin); return { prep, block: null } } catch (e) { return { prep, block: reasonOf(e) } }
      } catch (e) {
        const block = reasonOf(e) ?? NO_PREP.block
        return { prep: { ...NO_PREP, block }, block }
      }
    }, { prep: NO_PREP, block: NO_PREP.block }),
    leave: (): Promise<ActOutcome> => commitDrafts(() => questFx.leaveNode(game.k, game.state), '先放著'),
    acceptIntro: (): Promise<ActOutcome> => commitDrafts(() => questFx.acceptIntro(game.k, game.state), '接下來'),
    skipIntro: (): Promise<ActOutcome> => commitDrafts(() => questFx.skipIntro(game.k, game.state), '現在不管'),
    /** 對話選單的話題「談那件事」 */
    talk: (quest: string, o: { remote?: boolean } = {}): Promise<ActOutcome> => commitDrafts(() => questFx.talkQuest(game.k, game.state, quest, o), '談那件事'),
    /** 敲流竄 AI 的門 */
    knock: (quest: string): Promise<ActOutcome> => commitDrafts(() => questFx.knockDoor(game.k, game.state, quest), '敲門'),
    /** 格子上列的項目 id → 要做什麼（quest.open:<線>:<點>、quest.board、quest.knock:<線>；不是任務的項目是 null） */
    useOf: (id: string): { kind: 'open'; quest: string; node: string } | { kind: 'board' } | { kind: 'knock'; quest: string } | null => {
      if (id === questFx.BOARD_USE) return { kind: 'board' }
      const o = questFx.parseUseId(id)
      if (o) return { kind: 'open', quest: o.quest, node: o.node }
      const kq = questFx.parseKnockId(id)
      return kq ? { kind: 'knock', quest: kq } : null
    },
    /** 內容裡一條線的名字 */
    titleOf: (id: string): string => { const e = questFx.questEntry(game.k, id); return typeof e?.title === 'string' && e.title ? e.title : id },
  }

  // ---- 生圖（M7-ui-image-a；PROMPTS 第 10 節）：全部只轉呼叫 game.images。預處理與組提示詞、路由、佇列的狀態轉移、能力表的夾值都是引擎的 ----
  const images = {
    /** 佇列的列（響應式；引擎的 ImageJobView） */
    jobs: (): ImageJobView[] => imageJobs.value,
    /** 一張工作的完整內容（等你確認時讀預處理的結果；複製的） */
    job: (id: string): ImageJob | null => { void imageJobs.value; return game.images.job(id) },
    /** 還原時被暫停的張數（0 就不顯示橫幅） */
    restored: (): number => imageRestored.value,
    /** 橫幅用完了（繼續或全部丟掉之後） */
    dismissRestored: (): void => { imageRestored.value = 0 },
    /** 這一組提示詞現在的生圖那一塊（缺的格子已經用預設補上） */
    prompts: (): ImagePrompts => { void aiTick.value; return game.images.prompts },
    /** 預設（資料的 IMAGE_DEFAULTS 經引擎清過） */
    defaults: (): ImagePrompts => game.images.defaults,
    /** 提示詞組草稿的生圖那一塊清成 ImagePrompts（缺的格子用預設）：給畫面顯示草稿的樣子用 */
    cleaned: (raw: unknown): ImagePrompts => sanitizeImagePrompts(raw, game.images.defaults),
    /** 路由唯讀：一般與成人各指到哪個來源、接不接得上、能力（引擎的 hub 照設定回答） */
    route: (kind: 'general' | 'adult', purpose: 'portrait' | 'scene' = 'portrait') => { void aiTick.value; return game.images.hub.resolve(game.images.settings, kind, purpose) },
    /** 試跑：只預處理（或分鏡）、組好提示詞、不送生圖 */
    preview: (spec: ImagePreviewSpec, signal?: AbortSignal): Promise<ImagePreview> => game.images.preview(spec, signal),
    /** 排一張立繪（生成；介面的立繪框與測試用）、排紀錄的插圖：回工作的 id */
    portrait: (subject: { kind: string; id: string }, o: Parameters<typeof game.images.portrait>[1] = {}): string => game.images.portrait(subject, o),
    illustrate: (reportId: string, o: Parameters<typeof game.images.illustrate>[1] = {}): string => game.images.illustrate(reportId, o),
    cancel: (id: string): boolean => game.images.cancel(id),
    pause: (id: string): boolean => game.images.pause(id),
    resume: (id: string): boolean => game.images.resume(id),
    pauseAll: (): number => game.images.pauseAll(),
    resumeAll: (): number => game.images.resumeAll(),
    retry: (id: string, o: { fresh?: boolean } = {}): boolean => game.images.retry(id, o),
    move: (id: string, index: number): boolean => game.images.move(id, index),
    confirm: (id: string, edits: Parameters<typeof game.images.confirm>[1] = {}): boolean => game.images.confirm(id, edits),
    clearFinished: (): number => game.images.clearFinished(),
    /** 清掉一張已結束的工作（「知道了」）：回有沒有清掉 */
    clearJob: (id: string): boolean => game.images.clearJob(id),
    /** 佇列的快照（測試與除錯用） */
    snapshot: (): ImageQueueSnapshot => game.images.snapshot(),

    // ---- M7-ui-image-b：立繪框、正文插圖、進階。全是轉呼叫引擎；快取只是讓畫面同步讀 ----
    /** 工作變動、狀態提交時加一（立繪框據此重查） */
    tick: (): number => { void state.value; return imageTick.value },
    /** 立繪的鍵、一則紀錄第 n 段之後那一張的鍵（報告不在是 null） */
    portraitKey: (subject: { kind: string; id: string }): string => game.images.portraitKey(subject),
    sceneKey: (reportId: string, n: number): string | null => game.images.sceneKey(reportId, n),
    /** 讀這張圖的所有版本（meta、網址、stale）進快取 */
    load: (key: string): Promise<void> => loadImageKey(key),
    /** 這則紀錄所有的插圖讀進快取 */
    loadScenes: (reportId: string): Promise<void> => loadImageScenes(reportId),
    /** 這一局所有紀錄的插圖一次列出（主畫面打開時） */
    loadAllScenes: (): Promise<void> => loadImageScenesFor(undefined, true),
    /** 要顯示的這幾則紀錄的插圖（逐則問引擎的 scenesOf；問過的略過） */
    loadScenesFor: (ids: readonly string[], force = false): Promise<void> => loadImageScenesFor(ids, force),
    /** 要顯示哪一版就先讀那一版的圖（換成網址） */
    ensureUrl: (key: string, version: string): Promise<void> => ensureImageUrl(key, version),
    /** 同步讀快取（還沒載入是空的） */
    view: (key: string): { versions: ImageVersionMeta[]; current: ImageVersionMeta | null; stale: boolean } => {
      const e = imageCache.value[key]
      return { versions: e?.versions ?? [], current: e?.versions.find((m) => m.current) ?? null, stale: e?.stale ?? false }
    },
    /** 一版的圖的網址；沒有（假服務、還沒載入）是 null */
    urlOf: (key: string, version: string): string | null => imageCache.value[key]?.urls[version] ?? null,
    /** 這則紀錄現在有圖的 [鍵, 第幾段之後, 是不是舊的]（引擎的 scenesOf 排好的：照位置，舊的在最後） */
    scenesOf: (reportId: string): Array<{ key: string; after: number; stale: boolean }> => (imageScenes.value[reportId] ?? []).map((x) => ({ ...x })),
    /**
     * 這則紀錄要畫在正文裡的圖（H11，照 ElondiaRPG：有圖才畫）：只有「這個鍵現在有版本」的。還在排隊、預處理、等你確認、生成、失敗的工作不佔格子，
     * 它們的狀態、錯誤、確認寫在這則紀錄的最後（jobsOf、SceneStatus）；單張重畫、微調的狀態寫在那張圖底下。
     */
    figuresOf: (reportId: string): Array<{ key: string; after: number; stale: boolean }> =>
      (imageScenes.value[reportId] ?? []).filter((x) => (imageCache.value[x.key]?.versions.length ?? 0) > 0).map((x) => ({ ...x })),
    /** 這則紀錄的工作狀態（寫在日誌的最後）：整則的分鏡工作，加上展開之後還沒有圖的那幾張（已經有圖的單張重畫，狀態寫在那張圖底下） */
    jobsOf: (reportId: string): ImageJobView[] => imageJobs.value.filter((j) => j.report === reportId && (j.kind === 'scenes' || (j.kind === 'scene' && (!j.key || (imageCache.value[j.key]?.versions.length ?? 0) === 0)))),
    /** 這一則現在有沒有還沒結束的插圖工作（整則在畫時不能重畫其中一張；SCENE_BUSY 是引擎的答案，這裡只用來灰掉按鈕） */
    sceneBusy: (reportId: string): boolean => imageJobs.value.some((j) => j.report === reportId && (j.kind === 'scenes' || j.kind === 'scene') && !['done', 'failed', 'canceled'].includes(j.status)),
    /** 這張圖或這則紀錄的工作（含做完的） */
    jobsFor: (q: { key?: string; report?: string }): ImageJobView[] => imageJobs.value.filter((j) => (q.key !== undefined ? j.key === q.key : true) && (q.report !== undefined ? j.report === q.report : true)),
    /** 插圖的 after 數的是引擎怎麼分段的：這裡直接問引擎（報告不在是 []） */
    paragraphs: (reportId: string): string[] => {
      const r = state.value.reports.find((x) => x.id === reportId)
      return r ? reportParagraphs(r) : []
    },
    /** 微調的預設（提示詞組的 tweaks） */
    tweaks: (): ImageTweak[] => { void aiTick.value; return game.images.prompts.tweaks },
    /** 立繪或插圖的設定（尺寸的預設） */
    sizes: (): ImagePrompts['sizes'] => { void aiTick.value; return game.images.prompts.sizes },
    setCurrent: async (key: string, version: string): Promise<boolean> => { const ok = await game.images.setCurrent(key, version); await loadImageKey(key); return ok },
    /** 刪一版（只刪不是目前的；目前的那一版回 false，原因是引擎的 REMOVE_CURRENT_BLOCK）：進階工作台用 */
    removeVersion: async (key: string, version: string): Promise<boolean> => { const ok = await game.images.removeVersion(key, version); await loadImageKey(key); return ok },
    /** 立繪的「刪除」：刪目前的那一版，前一版變成目前（引擎的 removeCurrent） */
    removeCurrent: async (key: string): Promise<boolean> => { const ok = await game.images.removeCurrent(key); await loadImageKey(key); return ok },
    /** 插圖的「刪除」：刪整張（全部的版本），回刪了幾版；清單與快取跟著重讀，整格消失 */
    removeScene: async (key: string): Promise<number> => {
      const n = await game.images.removeScene(key)
      await loadImageKey(key)
      const p = parseImageKey(key)
      if (p?.type === 'r') await loadImageScenes(p.report)
      imageTick.value++
      return n
    },
    /** 這一版的圖（下載用）：位元組換成 Blob，沒有或換不出來是 null */
    fileOf: async (version: string): Promise<{ blob: Blob; mime: string } | null> => {
      const got = await game.images.image(version)
      if (!got) return null
      const d = got.data
      const mime = got.meta.mime ?? 'image/png'
      if (typeof Blob !== 'undefined' && d instanceof Blob) return { blob: d, mime }
      if (d instanceof Uint8Array || d instanceof ArrayBuffer) return { blob: new Blob([d as BlobPart], { type: mime }), mime }
      return null
    },
    /** 重畫（引擎照種類做：立繪重新取資料預處理、插圖照記下的分鏡重組；新的一版設成目前）；回工作的 id */
    redraw: (key: string, version?: string, o: { current?: boolean } = {}): Promise<string> => game.images.redraw(key, version, o),
    tweak: (key: string, version: string, o: Parameters<typeof game.images.tweak>[2] = {}): string => game.images.tweak(key, version, o),
    studio: (key: string, request: ImageRequest, o: Parameters<typeof game.images.studio>[2] = {}): string => game.images.studio(key, request, o),
    upload: async (key: string, data: unknown, info: Parameters<typeof game.images.upload>[2]): Promise<string> => { const v = await game.images.upload(key, data, info); await loadImageKey(key); return v },
    attach: (data: unknown, info: Parameters<typeof game.images.attach>[1]): Promise<ImageRef> => game.images.attach(data, info),
    /** 立繪的人物資料變了嗎（引擎的 stale；不用快取，要最新的答案時用） */
    stale: (key: string): Promise<boolean> => game.images.stale(key),
    /** 「先不管」（DV／AL；M7-ui-wire-3）：引擎把現在的人物資料指紋記在目前那一版（記在圖庫），下次身體再變才又提醒；記完重讀 stale。回 false 是沒有可以記的 */
    snooze: async (key: string): Promise<boolean> => { const ok = await game.images.snooze(key); await loadImageKey(key); return ok },
    /** 重讀這張圖（外面改了 meta 之後） */
    refresh: (key: string): Promise<void> => loadImageKey(key),

    // ---- 0ek-U：照 ElondiaRPG 的工作台、設定、存檔帶圖。全是轉呼叫引擎 ----
    /** 現在能不能畫紀錄插圖（不能是 { reason, kind }）：灰掉按鈕、寫原因；沒給 reportId 只看一般的服務與 AI */
    illustrateBlock: (reportId?: string): ImageBlock | null => { void aiTick.value; void state.value; void imageJobs.value; return game.images.illustrateBlock(reportId) },
    /** 這個來源用的預處理寫法 id（none 是不預處理） */
    writingOf: (source: string): string => { void aiTick.value; return game.images.writingOf(source) },
    /** 可選的預處理寫法：內建四種加上提示詞組裡自訂的（引擎的 writingsOf） */
    writings: (): ImageWriting[] => { void aiTick.value; return writingsOf(game.images.prompts) },
    /** 預處理與分鏡的文字模型來源現在用不用得上（設定頁的狀態；adult 是成人路由那一組） */
    textSources: (adult = false) => { void aiTick.value; return game.images.textSources(adult) },
    /** 立繪的描述（工作台的第一步）：記住的，沒有就照資料與模板重組；人物答不出來是原因 */
    describe: (subject: { kind: string; id: string }, o: { adult?: boolean } = {}) => game.images.describe(subject, o),
    /** 記住這個人的描述；null 或空的是清掉（依角色資料重組） */
    remember: (subject: { kind: string; id: string }, text: string | null): Promise<void> => game.images.remember(subject, text),
    /** 重新分鏡（插圖的工作台）：回新的分鏡與照它組好的請求，不送出；要送出用 studio(key, request, { plan }) */
    replan: (key: string, note: string, o: { version?: string; signal?: AbortSignal } = {}) => game.images.replan(key, note, o),
    /** 立繪預處理用掉的 token（沒有紀錄可記的那一份；這一次開啟之後的合計） */
    otherUsage: () => ({ ...imageOther.value }),
    /** 預處理、分鏡每次請求的紀錄（含 token；用量帳記帳用）；回取消的函式 */
    onUsage: (fn: (u: ImageUsage) => void): (() => void) => { imageUsageFns.add(fn); return () => { imageUsageFns.delete(fn) } },
    /** 這一局的圖庫現在的局（run）：清理沒用到的圖時留著它 */
    run: (): string => runOf(game.state),
    /** 這一局每一張目前那一版的圖，換成存檔裡的樣子（data URL）；勾了「帶圖」才叫 */
    saveImages: async (): Promise<SaveImage[]> => saveImagesOf(await game.images.exportImages()),
    /** 這一局有幾張可以帶（存檔對話框的「N 張」） */
    countImages: (): Promise<number> => game.images.countImages(),
    /** 還原存檔帶的圖（形狀不對的略過；已經有的略過）：回加了幾張、略過幾張；加完把清單與立繪重讀 */
    importSaved: async (images: readonly SaveImage[]): Promise<{ added: number; skipped: number }> => {
      const r = await game.images.importImages(restoreItemsOf(images), { run: runOf(game.state) })
      const g = game
      for (const k of Object.keys(imageCache.value)) await loadImageKey(k)
      if (g === game) { await loadImageScenesFor(undefined, true); imageTick.value++ }
      return r
    },
    /** 一份引擎存檔的文字帶著的圖（引擎的 unpackSave 只看形狀清過；讀不出來是空的）：匯入時問「還原 N 張」 */
    inSave: (engineText: string): SaveImage[] => { const r = unpackSave(engineText); return r.ok ? [...(r.file.images ?? [])] : [] },
    /** 清掉不屬於任何存檔、也不是現在這一局的圖（刪存檔、啟動時）；keep 是還在的每一局的 run。回刪了幾筆，出錯是 0 */
    pruneRuns: async (keep: readonly string[]): Promise<number> => { try { return await game.images.pruneRuns(keep) } catch { return 0 } },
  }

  // ---- 指南的紀錄與待處理清單（M7-engine-followups-ui；ADR 0030）：全部是轉接，紀錄寫進存檔、清單是引擎排好的 ----
  const guides = {
    /** 收過的、看過的、收過還沒看的（id，照記的順序；引擎的 Game.guides） */
    log: (): { got: string[]; seen: string[]; unseen: string[] } => { void state.value; return game.guides() },
    /** 記一張：got 是第一次碰到、seen 是打開看過；回 true 表示這一次才記上（寫進存檔，不算回合、不進回退） */
    mark: (id: string, mark: 'got' | 'seen'): boolean => {
      const changed = game.markGuide(id, mark)
      if (changed) refresh()
      return changed
    },
    /** 收過的指南照類分組（引擎的 guidesView：內容篩選關掉的不列；類照 UI 3.6 的順序；只列收過的） */
    list: (): Array<{ category: guidesFx.GuideCategory; guides: guidesFx.GuideView[] }> => { void state.value; return guidesFx.guidesView(game.k, game.state) },
    /** 一張指南的資料（標題、頁）；查不到是 null */
    of: (id: string): guidesFx.GuideEntry | null => guidesFx.guideOf(game.k, id),
    /** 介面打開了某個畫面（鍵照指南資料的 trigger.ui）：引擎記上對應的指南；有新收的回 true */
    markUi: (key: string): boolean => {
      const changed = game.markGuideUi(key)
      if (changed) refresh()
      return changed
    },
  }
  const pending = {
    /** 現在待處理的事（引擎排好：擋路的在前，再照期限；沒有人回答是空的） */
    list: (): PendingItem[] => { void state.value; return game.pendingList() },
  }

  // ---- 聲音（M7-audio-player；AUDIO.md）：全部只轉呼叫 game.audio，哪一拍放哪一槽、候選的順序是引擎的 ----
  let manifestOf: { k: typeof game.k; view: ReturnType<typeof game.audio.manifest> } | null = null
  const audio = {
    /** 新提交的報告 → 音效提示 */
    cues: (reports: readonly Report[]) => game.audio.cues(reports),
    /** 現在的候選音樂與環境音槽；o.title 是標題畫面 */
    music: (o?: { title?: boolean }) => game.audio.music(game.audio.context(o)),
    /** 每一槽、素材、預載群組、總設定、製作名單。只看內容（引擎的 audioManifest 讀 k.content）：同一個核心（k）問到的是同一份，換世界包才換（0df：每次提交都問，以前每步重算約 0.3 ms） */
    manifest: (): ReturnType<typeof game.audio.manifest> => {
      const k = game.k
      if (manifestOf?.k !== k) manifestOf = { k, view: game.audio.manifest() }
      return manifestOf.view
    },
  }

  // ---- 特效（fx-2；ui/src/fx/）：新提交的報告 → 引擎推出的特效提示（Game.fx）；怎麼畫是 ui/src/fx/ 的事，分類是引擎的固定表 ----
  const fx = {
    /** 新提交的報告 → 特效提示（唯讀；讀檔、回退交來的 system 報告推不出特效） */
    cues: (reports: readonly Report[]) => game.fx(reports),
  }

  /**
   * 世界編輯器要的登錄表資訊（M7-ui-editor；UI 15.2）：事件效果的每一種（引擎的 effectKinds 加參數表）；子編輯器照 fields 畫表單、照 blank 加一筆。
   * 登錄表在遊戲裡，所以編輯器開著時一定有一局（沒有主角也行，核心與功能是開局就裝好的）。
   */
  const studio = {
    effectKinds: (): KindInfo[] => ask(() => studioEffectKinds(game.k, EFFECT_PARAMS), []),
  }
  return { worldKind, setWorldKind, pickWorld, releaseWorld, studio, series, leads, images, audio, fx, guides, pending, state, report, prompts, usePacks, packsInUse, previewPacks, abilities, arena, imageDefaults: () => game.images.defaults, feed, ai, newGameSeq, loadSeq, undoSeq, beyondWalk, quest, garage, vehicles, adult, away, shop, idol, media, social, buzz, channel, live, opinion, curtain, unreg, auction, repair, body, bodywork, contract, malware, tuning, lure, training, craft, dye, partyRows, hostilityTop, hostilityRows, world, net, sites, reef, wreck, deep, colony, evergleam, madeSummary, outside, dive, maze, transit, people, event, fixer, commission, scene, deck, trade, bills, work, rest, home, placeName, skills, gear, battle, inBattle, defeat, pendingDefeat, blockOf, battleOptions, battleMode, battleLayer, netBattle, mechOf, statusName, statusRule, tokensOf, skillAdminCost, night, startBattle, startEncounter, encounters, battleAct, battleNext, finishBattle, retryBattle, rewindToStage, acceptDefeat: acceptDefeatNow, defeatFlow, sceneGate, eventInline, hostEvent, battlePlace, contentName, hasCharacter, contentFilter, saveRules, pc, money, timeLabel, log, logEntry, describeChanges, archived, archivedRows, usage, logKeepNow: logKeepNow_, setLogKeep, setLogTier, logTierCfg, latestReportId, busy, judging, liveTexts, waitingAction, judgeWhy, liveOf, textMissing, textInfo, uncheckedOf, stopText, rewriteBlock, rewriteText, cancelJudging, stopAllText, textIdle, stepName, chainSteps, placeServices, canUndo, undoWhy, undoLabels, undoTo, clock, newGame, createCharacter, creation, act, moreText, textOf, characterCard, retryStep, useRules, reroll, stepActions, rewind, setAi, aiSources, setAiSources, imageSources, imageSettings, setImageSources, setImageSettings, imageCaps, restoreImageQueue, save, checkSave, load, undo, commit, ledger }
})
