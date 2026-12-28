// L6 功能：家園的第一塊——住處（DOWNTIME 7.1～7.3 節、7.4 節的前三條、第 5、8、9 節；FIXER 第 9 節；UI 第 12 節；dev/adr/0020 第十節、V46、V47、D6；dev/work/M5-home-base.md）。
//
// 接手 rest 的住處：租、退、房租、欠繳與換鎖、開局送的住處；擴成「一個家加最多兩處安全屋」，加上買斷、押金、搬家、升級與工期、改裝五種；
// 進門時把家開成一張格子地圖的實例、出門時關掉。家具、住戶、店面在後三張（M5-home-furnish、M5-home-people、M5-shop）。
//
// 接上核心的地方：
//   內容  residence（從 rest 接手，多了 max_level、buy、conceal、comfort、pay、requires、shop_ok、garage、layouts）、home_rule（id: default，規則表）、home_mod（五種改裝，規則表）；
//         讀：block、district（price_mult）、special_map（版面，kind 要是 home）
//   條件  has_home（有任何一處）、at_home { level_min?, use?, base? }（站在自己住處的設施上、或在那一處的地圖裡；不寫 base 是任何一處、'main' 只認家；
//         level_min 看人所在那一處的等級；use 這一張先收格式、一律不成立）、home_level { min?, max? }（家的等級）、home_locked（人所在的那一處門鎖被換掉了；rest 用它灰掉「睡在家」）。
//         都是唯讀的純函式（M4 的契約會在推演的狀態上問）；都有 describe
//   掛點  bill.signed（帳單欠的簽成債務契約：寫進契約的那幾週欠租清掉，v0.1.8 G4）、
//         bill.collect（每一處一項：家叫 rent、安全屋叫 rent:<id>；買斷的是管理費）、bill.settled（沒付成就累計欠繳週數，欠到 lock_weeks 週門鎖被換掉，付清才開）：
//         宣告在 features/bills，這裡只掛處理函式；
//   掛鉤  game.new（內容裡有 start 的住處，主角一開始就租著它、不收押金）、save.loaded（舊存檔的 ext.rest.home 搬成一個家，搬完清掉）、time.passed（工期到了：發 home.built）
//         report.before（建角提交 creation.commit：照出身的 residence 換家，人還沒站在街區時用 world 的效果 move 放到那一處；start.ts，M7-small-16，dev/adr/0072）
//         report.after（建角提交之後接一份進門：開局人在家裡面、站在大門，不帶觸發點 home；start.ts creationEnterDraft，0cg）
//   內容  出身（origin）多讀選填的 residence（開局的住處 id；ready 擋查不到的）
//   格子  usesOf：人站在自己住處的設施上（每個住處每一級都有版面：自己的或內建的）列「回家」（鎖著的灰掉）；在家的地圖上站在大門列「出門」；peopleOn：家的地圖上回答住戶、家務、訪客站的格子（presence.ts；位置由 people.ts 的 personSpot 推導，不存檔）
//   掛點  report.before（人在家裡面被車、事件帶走：離開住處併進那一份報告）、report.after（沒併到的：關掉家的實例、清掉 inside，報告 home.left；B125）
//   狀態  state.ext.home：{ bases: Record<id, Base>, main, seq, inside }（形狀見 model.ts；只經由報告裡的 ext 變更寫）
//
// M5-home-furnish 多的（DOWNTIME 7.4～7.7、第 8 節；UI 第 12 節；dev/adr/0020 第十節、V47～V49、V59）：
//   家具  物品的 furniture 欄位（furn.ts）、擺放與檢查（place.ts：placeCheck、place、move、rotate、pickUp）、房間的用途（rooms.ts：roomsView、setRoomUse；用途照規則表 home_rule.uses 推）、
//         舒適度（comfort.ts：comfortView 的拆解）、儲物（stash.ts：stashView、stashPut、stashTake、stashCash）、站在家具旁邊能做的事（uses.ts：hereUses）
//   條件  at_home 的 use（這一處有一間房現在的用途是它）、home_use { use, base? }（這一處〔不寫是家；'any' 是自己的任何一處〕有這種用途的房間，不問人在不在）、home_has_item { item, qty?, base? }（人在的那一處〔沒有是家〕的箱子裡有這個東西）
//   效果  home_take { item, qty }：從箱子拿走用掉（只有內建的來源能用）
//   衍生數值  home_beds（床位）、home_comfort（舒適度）；對 sleep_recover_pct、load_cap 加 provider；對 studio_slots 校正（有攝影間 1、沒有 0：channel 的基礎是有住處就 1，沒有攝影間時這裡減 1）
//   檢定修正  基本功 composure 的檢定（睡得好之後 +1）
//   掛鉤  rest.done（睡一覺之後給狀況 rested_1～3、寫計數器 snug:<週>；sleep.ts）
//   報告  kind system 的 home.place（擺、搬、轉、收、改選用途）、home.stash（存取）：DOWNTIME 第 8 節說擺設與存取不出報告，引擎沒有「不進紀錄的提交」，所以做成一般的報告、摘要一句
// M5-home-people 多的（DOWNTIME 7.8～7.10、第 5 節第 7 項；EVENTS 3.1、4.6；dev/adr/0020 第十節、V47、V50、D5）：
//   內容  staff_job（家務六種，overridable；內建 DEFAULT_STAFF_JOBS）；home_rule.people（住戶、同居、家務、訪客、上門、闖空門的數字）
//   狀態  Base 多 residents（留宿、同居）、staff（家務）、visitors（訪客）、asked（這一週問過的人）；HomeInside 多 since（進門的時間）
//   條件  home_resident { npc?, type? }（含掛點 home.people 回來的契約人；type 是 lodger、cohabit、contract）、home_exposed { faction? }、home_room { for: 'resident' }、home_staff { job?, effect?, firmware? }（家務在作用；家用機娘看家是 effect: watch；付著原廠韌體的訂閱是 firmware: maker、換成同人韌體是 firmware: doujin）、home_visitor { overnight? }（家有訪客在；overnight: true 是有人留下來過夜；M7-small-15）
//   效果  home_burgle { n? }、home_expose { faction }、home_visitor { npc, hours? }（都只有內建的來源能用）
//   掛點  home.people（宣告、問：現在有哪些契約人住在據點，job 是他做的家務；M5-contract-link 回答）；bill.collect 多每個家務一項（順序 7）、bill.settled 沒付成的家務不再來
//   掛鉤  time.passed（順序 15：每天與每週的住戶變化、上門、曝光、訪客離開、在家待滿 3 小時）、report.before（那幾份報告的變更用提交當下的狀態重算）、rest.done（狀況 home_warmth、well_fed）
//   報告  home.resident（social）、home.guest（social）、home.staff（deal）、home.weekly（downtime）、home.stay（downtime）；觸發點 home 的 where 多帶住戶與家務，weekly（上門 visit、討債 debt）、home_overnight
//   對外  inviteDraft／inviteChance／askLeaveDraft、hireDraft／hireChance／fireDraft、bringDraft／bringChance／seeOffDraft／stayOverDraft、peopleView、roomOf、visitChance、residentsOf、peopleComfortOf、sleepersOf
// 報告：kind downtime 的 home.rent、home.leave、home.move、home.upgrade、home.enter、home.exit、home.built、home.arrears；kind deal 的 home.buy、home.sell、home.mod。觸發點 home（進門）。
// 對外：rentDraft（rent）、leaveDraft（leave）、buyDraft（buy）、sellDraft（sell）、setMainDraft（setMain）、upgradeDraft（upgrade）、addModDraft（addMod）、enterDraft（enter）、exitDraft（exit）、
//       payArrearsDraft（payArrears）與各自的 …Block；homeView、listings、readHome、mainBase、homeOf、depositOf、residencePools、standingAt、concealOf、homeRules、layoutProblems。

import type { Change, Condition, ConditionCtx, ContentEntry, Effect, EffectStepCtx, Feature, GameState, GridUse, Kernel, ReportDraft } from '../../core'
import { ContentError, isHomeMapKind, isRecord, isSafeInt, toMinutes } from '../../core'
import { bedsOf, comfortOf } from './comfort'
import { clerkLine, clerkSettled, guardSettled } from './crew'
import { enterBlock, exitBlock, insideOf, leaveWith, leftHome, swapChanges } from './enter'
import { furnProblems } from './furn'
import { layoutProblems } from './layouts'
import type { Base, ResidenceEntry } from './model'
import { installPeople, readyPeople } from './peopleInstall'
import { installSeize } from './seize'
import { dismissUnpaid, staffLines } from './staff'
import { hasUse } from './rooms'
import { installHomePresence } from './presence'
import { installShop, readyShop } from './shopInstall'
import { shopLines, shopSettled } from './shop'
import { MANAGER_ACTION, shopRuleProblems } from './shopModel'
import { installSleep } from './sleep'
import { installStart, originResidenceProblems } from './start'
import { craftStock, stashCount, stockLeft, takeStock } from './stash'
import {
  BLOCK_KIND, DEFAULT_STAFF_JOBS, EXT, LEGACY_FIELD, LEGACY_EXT, MOD_KIND, OWNER, RESIDENCE_KIND, RULE_KIND, STAFF_KIND, basesHere, blankHome, homeRules, homeLayout, isText, modEntry, modProblems, orderedBases, readHome,
  residenceEntry, residenceProblems, ruleProblems, staffJobProblems, writeHome, nowOf,
} from './model'
import { draftOf } from './draft'
import { finishedBases, newBase, rentLineId, rentLines, rentSettled } from './ops'

export { addModBlock, addModDraft, arrearsOwed, buyBlock, buyDraft, leaveBlock, leaveDraft, payArrearsBlock, payArrearsDraft, rentBlock, rentDraft, sellBlock, sellDraft, setMainBlock, setMainDraft, upgradeBlock, upgradeCostOf, upgradeDraft } from './ops'
export { rentDraft as rent, leaveDraft as leave, buyDraft as buy, sellDraft as sell, setMainDraft as setMain, upgradeDraft as upgrade, addModDraft as addMod, payArrearsDraft as payArrears } from './ops'
export type { BuyOpts, ModOpts, MoveOpts, RentOpts, UpgradeOpts } from './ops'
export { enterBlock, enterDraft, exitBlock, exitDraft, furniturePatches, insideOf, leftHome } from './enter'
export { startFurnitureOf } from './start'
export type { StartFurn } from './start'
export { FURN_FUNCS } from './model'
export type { ComfortTier, FurnitureRow, Rot, UseRule } from './model'
export { defOfRow, footprint, furnDef, furnProblems, roomsProblems } from './furn'
export type { FurnDef, Layout, RoomDef } from './furn'
export { moveDraft as move, placeDraft as place, pickUpDraft as pickUp, rotateDraft as rotate } from './place'
export { moveBlock, moveDraft, nextRot, pickUpBlock, pickUpDraft, placeBlock, placeCheck, placeDraft, rotateBlock, rotateDraft } from './place'
export type { MoveReq, PlaceReq, PlaceResult } from './place'
export { hasUse, pickBase, pruneChoices, residentRoomsOf, roomsInfo, roomsView } from './rooms'
export { setRoomUseBlock, setRoomUseDraft, setRoomUseDraft as setRoomUse } from './place'
export type { UseOpts } from './place'
export type { RoomInfo, RoomView } from './rooms'
export { bedsOf, comfortOf, comfortView, peopleComfortOf, sleepersOf, tierFor } from './comfort'
export type { ComfortBreakdown, ComfortTierView } from './comfort'
export { HIDDEN, boxesOf, capacityOf, hiddenCapacity, isLiving, kindKey, livingReason, pickStack, stashCashBlock, stashCashDraft, stashCount, stashPutBlock, stashPutDraft, stashTakeBlock, stashTakeDraft, stashView } from './stash'
export { stashCashDraft as stashCash, stashPutDraft as stashPut, stashTakeDraft as stashTake } from './stash'
export type { Box, StashBoxView, StashCashReq, StashPutReq, StashStackView, StashTakeReq, StashView } from './stash'
export { DEPOT_ACTION, depotCashBlock, depotCashDraft, depotTakeBlock, depotTakeDraft, depotView, overflowOf } from './depot'
export { depotCashDraft as depotCash, depotTakeDraft as depotTake } from './depot'
export type { DepotCashReq, DepotTakeReq, DepotView } from './depot'
export { FUNC_USES, hereUses } from './uses'
export type { HereUse } from './uses'
export { restedIndex, sleepBase, sleepTier, snugKey, weekNumber } from './sleep'
export { enterDraft as enter, exitDraft as exit } from './enter'
export { askLeaveBlock, askLeaveDraft, cohabitDc, inviteBlock, inviteChance, inviteDraft } from './lodge'
export { askLeaveDraft as askLeave, inviteDraft as invite } from './lodge'
export { CLERK_LINE, applyDropin, dropinText, leakFactions, pickDropin, reflashBlock, reflashDraft, rollHacks } from './crew'
export type { Drop } from './crew'
export { STAFF_ACTION, STAFF_ORDER, fireBlock, fireDraft, hireBlock, hireChance, hireDraft, staffLineId, staffLines } from './staff'
export { fireDraft as fire, hireDraft as hire } from './staff'
export { reflashDraft as reflash } from './crew'
export type { HireOpts } from './staff'
export { GUEST_ACTION, OVERNIGHT_POINT, bringBlock, bringChance, bringDraft, nextMorning, seeOffBlock, seeOffDraft, stayOverBlock, stayOverDraft, visitorLoad } from './guests'
export { bringDraft as bringHome, seeOffDraft as seeOff, stayOverDraft as stayOver } from './guests'
export type { BringOpts, StayOpts } from './guests'
export { WEEKLY_ACTION, STAY_ACTION, planPeople, visitChance, visitOddsFor } from './weekly'
export type { VisitOdds } from './weekly'
export { WARMTH, WELL_FED, burglePlan } from './peopleInstall'
export { NEIGHBORHOOD, NEIGHBORHOOD_BAD, NEIGHBORHOOD_GOOD, neighborhoodBand, seizePlan } from './seize'
export { activeJobs, choreCap, contractPeople, hasJobEffect, jobValue, limitsOf, nightRoom, peopleWhere, residentsOf, roomForResident, roomOf, seatsOf, visitorCap } from './people'
export type { ActiveJob, ContractPersonAnswer, Placed, PersonKind } from './people'
export { peopleView } from './peopleView'
export type { PeopleView, PersonView } from './peopleView'
export { DEFAULT_PEOPLE, DEFAULT_STAFF_JOBS, JOB_EFFECTS, staffJob, staffJobs } from './model'
export type { JobEffect, JobEffectKey, PeopleRules, Resident, ResidentKind, StaffJobEntry, StaffRow, Visitor } from './model'
export { layoutProblems } from './layouts'
export { DEFAULT_HOME_LAYOUTS } from './defaults'
export { personCell, personSpot, staffPersonId } from './people'
export {
  closeShop, closeShopBlock, extraResidents, incomeLineId, managerOf, openShop, openShopBlock, ownShopHere, setManager, setManagerBlock, shiftHours, shiftsOf, shopBases, shopKinds, shopLines,
  shopSettled, shopShiftBlock, shopView, stageOf, storeOf, troubleDraft, upkeepLineId, visitBonusOf, weekIncome, weekPlan, workShift,
} from './shop'
export type { KindOption, ManagerInfo, ManagerOpts, OpenOpts, ShiftOpts, ShopSettle, ShopView, StageView, WeekPlan } from './shop'
export { gateChanges, gatePatches, onShopSheet, shopSheetOf } from './shopGate'
export { SHOP_MANAGER_JOB } from './shopInstall'
export { PARTNER_NOTE as SHOP_PARTNER_NOTE, PARTNER_TAG as SHOP_PARTNER_TAG, SHOP_PARTNER_AFFINITY_GAIN, readShopPartner, shopPartnerBlocks, shopPartnerGain, shopPartnerViews } from './shopPartner'
export type { ShopPartnerRecord, ShopPartnerView } from './shopPartner'
export {
  CLOSE_ACTION as SHOP_CLOSE_ACTION, DEFAULT_SHOP_KINDS, DEFAULT_SHOP_RULES, FLAG_FRANCHISE, FLAG_LICENSE, MANAGER_ACTION as SHOP_MANAGER_ACTION, OPEN_ACTION as SHOP_OPEN_ACTION,
  SHIFT_ACTION as SHOP_SHIFT_ACTION, SHOP_KIND, TROUBLE_ACTION as SHOP_TROUBLE_ACTION, TROUBLE_POINT as SHOP_TROUBLE_POINT, shopKindOf, shopKindTable, shopRules, skillsOf,
} from './shopModel'
export type { ShopKindEntry, ShopReward, ShopRules, ShopStage, ShopWeekly } from './shopModel'
export { LIE_LOW_ACTION, LYING_LOW, isLyingLow, lieLowBlock, lieLowDraft } from './lowprofile'
export { lieLowDraft as lieLow } from './lowprofile'
export { homeView, listings } from './view'
export type { BaseView, Listing } from './view'
export type { SocialOdds } from './lodge'
export {
  DEFAULT_HOME_RULES, DEFAULT_MODS, basesHere, buyPriceOf, concealOf, depositOf, homeLayout, homeOf, homeRules, layoutDef, layoutOf, legacyHome, mainBase, maxLevelOf, modTable, payKindOf, priceMultOf, readHome,
  residencePools, standingAt, weeklyCharge,
} from './model'
export type { ShopLast, ShopRow } from './model'
export type { Base, Construction, Depot, HomeInside, HomeRules, HomeState, LegacyHome, Level, ModEntry, PayKind, Pool, ResidenceEntry } from './model'

const isLevel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3

/** 舊存檔的搬家：ext.rest.home 有東西而 ext.home 還沒有，把那一處搬成一個家（等級、押金、欠繳、鎖照舊），並把舊的欄位清成 null。 */
function migrateLegacy(k: Kernel, state: { ext: Record<string, unknown> }): Change[] | undefined {
  const { ext } = state
  if (ext[EXT] !== undefined) return undefined
  const slot = ext[LEGACY_EXT]
  if (!isRecord(slot)) return undefined
  const old = slot[LEGACY_FIELD]
  if (!isRecord(old) || !isText(old.id)) return undefined
  const r = residenceEntry(k, old.id)
  if (!r) return undefined
  const h = blankHome()
  h.bases[r.id] = newBase(r, {
    home: true, deposit: isSafeInt(old.deposit) && old.deposit > 0 ? old.deposit : 0, pool: old.pool === 'cash' ? 'cash' : 'cred',
    arrears: isSafeInt(old.arrears) && old.arrears > 0 ? old.arrears : 0, locked: old.locked === true,
  })
  h.main = r.id
  return [writeHome(h), { op: 'ext', key: LEGACY_EXT, value: { ...slot, [LEGACY_FIELD]: null } }]
}

const useName = (k: Pick<Kernel, 'content'>, use: string): string => homeRules(k).uses.find((u) => u.id === use)?.name ?? use

/** 條件看的是哪一處：'main' 是家、'here' 是人所在的那一處（沒有就是家）、其他是那一處的 id；不寫用 dflt。 */
function condBase(state: Parameters<typeof basesHere>[0], base: string | undefined, dflt: 'main' | 'here'): Base | null {
  const h = readHome(state)
  const want = base ?? dflt
  if (want === 'main') return h.main ? (h.bases[h.main] ?? null) : null
  if (want === 'here') return basesHere(state)[0] ?? (h.main ? (h.bases[h.main] ?? null) : null)
  return h.bases[want] ?? null
}

interface TakeEffect extends Effect {
  item?: string
  qty: number
  /** 指名箱子裡的哪一疊（craft.stock 的回答帶的 data.uid；M5-home-links）；寫了就只拿那一疊，item 可以不寫 */
  uid?: string
}

/** 人在家裡時 AI 與玩家要的前往擋下的原因（0gx；完整的句子，結果裡寫成「沒去成：…」）。 */
export const HOME_INSIDE_MOVE_REASON = '你人在自己家裡，出門要自己在家的畫面上走出大門'

export const homeFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    // 進門、出門不寫正文、不算一樓（走日常 daily，先例同喘口氣；M7-quiet-moves、dev/adr/0033）：家裡的事（睡一覺、住戶、居家事件）各自有自己的報告
    k.chainRoutes.route({ action: 'home.enter', chain: 'daily', owner: OWNER })
    k.chainRoutes.route({ action: 'home.exit', chain: 'daily', owner: OWNER })
    // 補繳、改裝、指定店長：記帳與設定，不寫正文、不算一樓（M7-quiet-moves-2）。租、搬、買斷、開店關店、帶人回來等照舊寫
    for (const action of ['home.arrears', 'home.mod', MANAGER_ACTION]) k.chainRoutes.route({ action, chain: 'daily', owner: OWNER })

    // 人在自己家裡（進了門、在家的地圖上）時，AI 與玩家要的「前往」（自由行動的 reward 交 move）不放行（0gx）：出門是玩家在家的畫面上走出大門（home.exit，關掉家的實例）；
    // move 只換位置、不關實例，人會站在街上而家的實例還開著（insideOf 還說在屋裡）。內建的事件與內容的前往不受這條管（by 沒有）。掛點 world.enter_block 由 world 宣告：不 import world，照名字掛
    const onEnterBlock = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onEnterBlock('world.enter_block', OWNER, (({ state, by }: { state: GameState; by?: 'ai' | 'player' }) => (by && insideOf(state) ? HOME_INSIDE_MOVE_REASON : undefined)) as never)

    k.content.defineKind<ResidenceEntry>({
      kind: RESIDENCE_KIND, owner: OWNER,
      validate: (e) => [...residenceProblems(e), ...(isRecord(e.requires) ? k.conditions.validate(e.requires, 'requires') : [])],
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: (e) => [...ruleProblems(e), ...shopRuleProblems(e.shop)] })
    k.content.defineKind({ kind: MOD_KIND, owner: OWNER, overridable: true, validate: modProblems })
    k.content.defineKind({ kind: STAFF_KIND, owner: OWNER, overridable: true, validate: staffJobProblems })
    // 內建的六種家務登記進 k.content（契約的「工作的安排」用 hasEntry 認得 maid 等；資料裡同 id 整筆取代，載入的先後不影響）
    k.content.load(STAFF_KIND, DEFAULT_STAFF_JOBS)

    // ---- 條件（都是唯讀的純函式） ----
    k.conditions.register<Condition>({
      kind: 'has_home', owner: OWNER, validate: () => [],
      test: (_c, { state }: ConditionCtx) => Object.keys(readHome(state).bases).length > 0,
      describe: () => '要有自己的住處',
    })
    // at_home：人站在自己住處的設施上、或在那一處的地圖裡；不寫 base 是任何一處（家或安全屋），'main' 只認家，寫某一處的 id 只認那一處。
    // level_min（選填）是「人所在的那一處」的等級至少多少（組裝要有工作台的二級以上；M4）；use（選填）是那一處有一間房現在的用途是它（M5-home-furnish）
    k.conditions.register<Condition & { level_min?: number; use?: string; base?: string }>({
      kind: 'at_home', owner: OWNER,
      validate: (raw) => [
        ...(raw.level_min === undefined || isLevel(raw.level_min) ? [] : ['level_min 要是 0～3 的整數']),
        ...(raw.use === undefined || isText(raw.use) ? [] : ['use 要是房間用途的 id']),
        ...(raw.base === undefined || isText(raw.base) ? [] : ["base 要是住處的 id 或 'main'"]),
      ],
      test(c, { state }: ConditionCtx) {
        const here = basesHere(state)
        const main = readHome(state).main
        const cands = c.base === undefined ? here : here.filter((b) => (c.base === 'main' ? b.id === main : b.id === c.base))
        return cands.some((b) => (c.level_min === undefined || b.level >= c.level_min) && (c.use === undefined || hasUse(k, state, b, c.use)))
      },
      describe: (c) => `要在自己的${c.base === 'main' ? '家' : '住處'}${c.level_min !== undefined && c.level_min > 0 ? `（${c.level_min} 級以上）` : ''}${c.use !== undefined ? `，而且有一間房是${useName(k, c.use)}` : ''}`,
    })
    // home_use：這一處（不寫 base 是家，'here' 是人所在的那一處，'any' 是自己的任何一處〔家或安全屋〕，寫 id 是那一處）有一間房現在的用途是 use；不問人在不在（遠端也能問「家有沒有接入室」）
    k.conditions.register<Condition & { use: string; base?: string }>({
      kind: 'home_use', owner: OWNER,
      validate: (raw) => [
        ...(isText(raw.use) ? [] : ['use 要是房間用途的 id']),
        ...(raw.base === undefined || isText(raw.base) ? [] : ["base 要是住處的 id、'main'（家，預設）、'here'（人所在的那一處）或 'any'（自己的任何一處）"]),
      ],
      test(c, { state }: ConditionCtx) {
        if (c.base === 'any') return Object.values(readHome(state).bases).some((b) => hasUse(k, state, b, c.use))
        const b = condBase(state, c.base, 'main')
        return !!b && hasUse(k, state, b, c.use)
      },
      describe: (c) => `${c.base === 'here' ? '這個住處' : c.base === 'any' ? '自己的任何一處住處' : '家'}要有一間房是${useName(k, c.use)}`,
    })
    // home_has_item：人所在的那一處（不寫 base；沒有就是家）的箱子裡有這個東西（在家組裝時箱子算背包的延伸，DOWNTIME 7.7；craft 接上去是 M5-home-links）
    k.conditions.register<Condition & { item: string; qty?: number; base?: string }>({
      kind: 'home_has_item', owner: OWNER,
      validate: (raw) => [
        ...(isText(raw.item) ? [] : ['item 要是物品的 id']),
        ...(raw.qty === undefined || (isSafeInt(raw.qty) && raw.qty >= 1) ? [] : ['qty 要是 1 以上的整數']),
        ...(raw.base === undefined || isText(raw.base) ? [] : ["base 要是住處的 id、'main' 或 'here'"]),
      ],
      test(c, { state }: ConditionCtx) {
        const b = condBase(state, c.base, 'here')
        return !!b && stashCount(b, c.item) >= (c.qty ?? 1)
      },
      // 寫物品的名稱（待修 0al）：查不到退回 id
      describe: (c) => `箱子裡要有${k.content.stackName(c.item)}${c.qty !== undefined && c.qty > 1 ? ` ×${c.qty}` : ''}`,
    })
    // home_mod（M7-engine-G BM9）：人所在的那一處（不寫 base；沒有就是家）蓋好了這個改裝（home_mod 的 id，例 camera）。home_has_item 只看箱子裡的東西，不看改裝
    k.conditions.register<Condition & { mod: string; base?: string }>({
      kind: 'home_mod', owner: OWNER,
      validate: (raw) => [
        ...(isText(raw.mod) ? [] : ['mod 要是改裝的 id（home_mod，例 camera）']),
        ...(raw.base === undefined || isText(raw.base) ? [] : ["base 要是住處的 id、'main' 或 'here'"]),
      ],
      test(c, { state }: ConditionCtx) {
        const b = condBase(state, c.base, 'here')
        return !!b && b.mods.includes(c.mod)
      },
      describe: (c) => `${c.base === 'main' ? '家' : '這個住處'}要裝了${modEntry(k, c.mod)?.name ?? c.mod}`,
    })
    k.conditions.register<Condition & { min?: number; max?: number }>({
      kind: 'home_level', owner: OWNER,
      validate: (raw) => [
        ...(raw.min === undefined || isLevel(raw.min) ? [] : ['min 要是 0～3 的整數']),
        ...(raw.max === undefined || isLevel(raw.max) ? [] : ['max 要是 0～3 的整數']),
      ],
      test(c, { state }: ConditionCtx) {
        const h = readHome(state)
        const b = h.main ? h.bases[h.main] : undefined
        return !!b && (c.min === undefined || b.level >= c.min) && (c.max === undefined || b.level <= c.max)
      },
      describe: (c) => (c.min !== undefined && c.max !== undefined ? `家要在 ${c.min}～${c.max} 級` : c.min !== undefined ? `家要在 ${c.min} 級以上` : c.max !== undefined ? `家要在 ${c.max} 級以下` : '要有自己的家'),
    })
    // home_locked：人所在的那一處門鎖被換掉了（欠房租）。at_home 照樣成立；rest 用它把「睡在家」灰掉
    k.conditions.register<Condition>({
      kind: 'home_locked', owner: OWNER, validate: () => [],
      test: (_c, { state }: ConditionCtx) => basesHere(state).some((b) => b.locked),
      describe: () => '住處的門鎖要是開著的',
    })

    // ---- 每週帳單：每一處一項（房租、買斷的是管理費），order 預設 1 ----
    k.hooks.on('bill.collect', OWNER, ({ state, week }) => {
      const lines: Array<{ id: string; owner: string; name: string; kind: 'due' | 'income'; amount: number; order: number; pay: 'cred' | 'cash' | 'either'; detail?: string }> = [...rentLines(k, state), ...staffLines(k, state), ...shopLines(k, state, week)]
      // 帳房從保險箱墊付（M7-npc-gaps）：一個收入項，結算時從保險箱扣
      const clerk = clerkLine(k, state, lines)
      if (clerk) lines.push(clerk)
      return lines.length > 0 ? lines : undefined
    })
    k.hooks.on('bill.settled', OWNER, ({ state, week, lines }) => {
      const settled = lines as Array<{ id: string; owner: string; paid: number; unpaid: number; skipped?: true }>
      // 家園整份換掉：房租的後果、「沒付成的家務不再來」與店面這一週的紀錄在同一份上改、只寫一次；店面的其他變更（附帶、店長）接在後面
      const shop = shopSettled(k, state, week, settled)
      const changes = rentSettled(k, state, settled, (h) => {
        const dismissed = dismissUnpaid(h, settled).length > 0
        const covered = clerkSettled(h, settled)
        return shop.apply(h) || dismissed || covered
      })
      const all = [...changes, ...shop.changes, ...guardSettled(k, state, settled)]
      return all.length > 0 ? all : undefined
    })

    // 帳單欠的簽成債務契約：寫進契約的那幾週房租不再另外要補繳，欠完了門鎖換回來（v0.1.8 G4）。契約沒收進去的（以前簽過約留下來的）照舊欠著
    k.hooks.on('bill.signed', OWNER, ({ state, parts }) => {
      const h = readHome(state)
      let touched = false
      for (const b of Object.values(h.bases)) {
        const weeks = parts.find((x) => x.owner === OWNER && x.id === rentLineId(h, b))?.weeks ?? 0
        if (weeks <= 0) continue
        b.arrears = Math.max(0, b.arrears - weeks)
        if (b.arrears === 0) b.locked = false
        touched = true
      }
      return touched ? [writeHome(h)] : undefined
    })

    // ---- 開新局：有 start 的住處，主角一開始就租著它（不收押金）；建角提交時照出身的 residence 換家、放到那一處的街區（start.ts；M7-small-16） ----
    installStart(k)

    // ---- 人在家裡面被帶走（開車、計程車、事件與內容的 move 不關家的實例）：當成出了門，併進那一份報告（排在最後：看得到別的掛鉤加的變更）；沒併到的接一份 home.left（B125） ----
    k.hooks.on('report.before', OWNER, ({ state, draft }) => leaveWith(k, state, draft), 1000)
    k.hooks.on('report.after', OWNER, ({ state }) => {
      const d = leftHome(k, state)
      return d ? [d] : undefined
    })

    // ---- 讀檔：M2 的存檔把住處放在 ext.rest.home，搬成一個家 ----
    k.hooks.on('save.loaded', OWNER, ({ state }) => migrateLegacy(k, state))

    // ---- 家具（M5-home-furnish）：衍生數值、睡一覺的效果、箱子的效果 ----
    const spotBase = (state: Parameters<typeof basesHere>[0]): Base | null => {
      const h = readHome(state)
      return basesHere(state)[0] ?? (h.main ? (h.bases[h.main] ?? null) : null)
    }
    k.stats.defineStat({ id: 'home_beds', owner: OWNER, name: '床位', min: 0, max: 99, base: (state) => { const b = spotBase(state); return b ? bedsOf(k, b) : 0 } })
    k.stats.defineStat({ id: 'home_comfort', owner: OWNER, name: '住處的舒適度', min: -99, max: 999, base: (state) => { const b = spotBase(state); return b ? comfortOf(k, state, b).total : 0 } })
    // studio_slots（channel 定義：有住處是 1）：沒有攝影間（現在的用途是 studio 的房間）的住處減 1，結果是「有攝影間 1、沒有 0」；店面的轉播站由 M5-shop 加
    k.stats.addStatProvider('studio_slots', OWNER, (state) => {
      const b = spotBase(state)
      if (!b) return []
      // 轉播站（三級一樓的店面）：棚內設備每類放兩件，不看住處有沒有攝影間（M5-shop）
      if (b.store?.kind === 'relay') return [{ label: '轉播站的棚', value: 1, source: 'home' }]
      return !hasUse(k, state, b, 'studio') ? [{ label: '住處沒有攝影間', value: -1, source: 'home' }] : []
    })
    installSleep(k)
    installPeople(k)
    installSeize(k)
    installHomePresence(k)
    installShop(k, OWNER)
    // home_take：從箱子拿走、用掉（在家組裝要用的料，M5-home-links 接）；人所在的那一處（沒有就是家）。
    //   { item, qty }：所有格子合計（不夠的縮成有的）；{ uid, qty }：只拿 craft.stock 回答裡那一疊（不在保險箱與暗格的箱子；不夠的縮成有的）
    k.effects.register<TakeEffect>({
      kind: 'home_take', owner: OWNER, ai: false,
      validate: (raw) => [
        ...Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'item' && f !== 'qty' && f !== 'uid').map((f) => `${f}：沒有這個欄位（可以寫：item、qty、uid）`),
        ...(isText(raw.item) || isText(raw.uid) ? [] : ['item 要是物品的 id（或用 uid 指名那一疊）']),
        ...(raw.uid === undefined || isText(raw.uid) ? [] : ['uid 要是字串']),
        ...(isSafeInt(raw.qty) && raw.qty >= 1 ? [] : ['qty 要是 1 以上的整數']),
      ],
      clamp(e, ctx: EffectStepCtx) {
        const b = spotBase(ctx.state)
        const what = e.uid ?? e.item ?? ''
        const have = !b ? 0 : e.uid !== undefined ? stockLeft(k, ctx.state, b, e.uid) : stashCount(b, e.item ?? '')
        if (have <= 0) return { effect: null, note: { from: e.qty, to: 0, notice: `箱子裡沒有${what}，這一筆沒有算。` } }
        if (e.qty > have) return { effect: { ...e, qty: have }, note: { from: e.qty, to: have, notice: `箱子裡的${what}只有 ${have} 個，只拿走了這些。` } }
        return { effect: e }
      },
      toChanges(e, ctx: EffectStepCtx) {
        const h = readHome(ctx.state)
        const cur = spotBase(ctx.state)
        const b = cur ? h.bases[cur.id] : undefined
        if (!b) return []
        if (e.uid !== undefined) {
          takeStock(k, ctx.state, b, e.uid, e.qty)
          return [writeHome(h)]
        }
        let left = e.qty
        for (const box of Object.keys(b.stash)) {
          b.stash[box] = b.stash[box]!.flatMap((s) => {
            if (s.id !== e.item || left <= 0) return [s]
            const take = Math.min(left, s.qty)
            left -= take
            return s.qty - take > 0 ? [{ ...s, qty: s.qty - take }] : []
          })
          if (b.stash[box]!.length === 0) delete b.stash[box]
        }
        return [writeHome(h)]
      },
      describe: (e) => `從箱子拿走 ${e.uid ?? e.item} ×${e.qty}`,
    })
    // craft.stock（craft 宣告並問）：人在自己住處的地圖裡或站在那個設施上、而且那一處有工作間時，回那一處不在保險箱與暗格的箱子裡的每一疊；其餘不回
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('craft.stock', OWNER, (({ state }: { state: GameState }) => {
      const b = basesHere(state)[0]
      if (!b || b.locked || !hasUse(k, state, b, 'workshop')) return undefined
      const stacks = craftStock(k, state, b)
      return stacks.length > 0 ? { owner: OWNER, stacks, label: '在家裡的箱子' } : undefined
    }) as never)

    // ---- 工期到了：升級的等級 +1（人在裡面就換成新一級的版面）、改裝生效；一份 home.built ----
    k.hooks.on('time.passed', OWNER, ({ state, to }): ReportDraft[] | void => {
      const h = readHome(state)
      const done = finishedBases(h, toMinutes(to))
      if (done.length === 0) return
      const changes: Change[] = []
      const lines: string[] = []
      for (const b of done) {
        const c = b.construction!
        b.construction = null
        const name = residenceEntry(k, b.residence)?.name ?? b.residence
        if (typeof c.to === 'number') {
          b.level = Math.max(b.level, c.to) as typeof b.level
          lines.push(`${name}升到了 ${c.to} 級，新的房間可以用了。`)
          changes.push(...swapChanges(k, state, h, b, c.to))
        } else {
          if (!b.mods.includes(c.to)) b.mods.push(c.to)
          lines.push(`${name}的${modEntry(k, c.to)?.name ?? c.to}裝好了。`)
        }
      }
      changes.push(writeHome(h))
      return [draftOf(state, 'home.built', changes, 'built', lines.join(''), { data: { bases: done.map((b) => b.id), at: nowOf(state) } })]
    })

    // ---- 格子：站在自己住處的設施上列「回家」；在家的地圖上站在大門列「出門」 ----
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      const kk = ctx.k as Kernel
      const st = ctx.state
      const h = readHome(st)
      if (isHomeMapKind(ctx.map.kind)) {
        return h.inside && ctx.at.map === h.inside.map && marker.mark === 'E' ? [{ id: 'home.exit', name: '出門', block: exitBlock(kk, st) }] : []
      }
      const out: GridUse[] = []
      for (const b of orderedBases(h)) {
        if (b.facility === undefined || b.facility !== marker.id || st.location.block !== b.block || st.location.facility !== marker.id) continue
        if (!homeLayout(kk, b, b.level)) continue
        const name = residenceEntry(kk, b.residence)?.name ?? b.residence
        out.push({ id: 'home.enter', name: b.id === h.main ? '回家' : `進${name}`, block: enterBlock(kk, st, b.id) })
      }
      return out
    })
  },

  ready(k) {
    readyPeople(k)
    // 出身的 residence 要是住處的 id（M7-small-16）
    const problems: string[] = [...readyShop(k), ...originResidenceProblems(k)]
    // 住處的街區與設施要真的在（block 是 world 的內容種類；沒有裝世界就不檢查）
    const hasBlocks = k.content.hasKind(BLOCK_KIND)
    for (const r of k.content.list<ResidenceEntry>(RESIDENCE_KIND)) {
      if (hasBlocks) {
        const b = k.content.get<ContentEntry & { district?: unknown; facilities?: Record<string, unknown> }>(BLOCK_KIND, r.block)
        if (!b) problems.push(`${RESIDENCE_KIND}/${r.id}：block ${r.block} 沒有這塊街區`)
        else {
          if (isText(b.district) && b.district !== r.district) problems.push(`${RESIDENCE_KIND}/${r.id}：district 是 ${r.district}，可是街區 ${r.block} 在 ${b.district}`)
          if (r.facility !== undefined && !(b.facilities && Object.hasOwn(b.facilities, r.facility))) problems.push(`${RESIDENCE_KIND}/${r.id}：街區 ${r.block} 沒有 ${r.facility} 這個設施`)
        }
      }
      problems.push(...layoutProblems(k, r))
    }
    // 物品的 furniture 欄位（沒有裝物品的內容種類就不檢查）
    if (k.content.hasKind('item')) {
      for (const e of k.content.list<ContentEntry & { furniture?: unknown }>('item')) {
        if (e.furniture !== undefined) problems.push(...furnProblems(e.furniture).map((m) => `item/${e.id}：${m}`))
      }
    }
    if (problems.length) throw new ContentError(problems)
  },
}

export { EXT as HOME_EXT, OWNER as HOME_OWNER, RULE_KIND as HOME_RULE_KIND, RESIDENCE_KIND }
