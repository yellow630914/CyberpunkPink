// L6 功能：契約（主角是契約人那一面；LEWD_SYSTEM 第 7 節 7.1～7.4、7.6、7.8；LIFE 3.4 節；EVENTS 4.5 節；DOWNTIME 4.2 節；dev/adr/0019 第八節與 P27～P30；dev/work/M4-contract.md）。
// 簽下一份管理級的契約之後：每天 08:00 持約人擲要不要下指令，指令進一條有期限的佇列；玩家選照做或抗拒（定力檢定）；走到指定的地方時發觸發點，事件由導演挑；
// 做完滿意上升、每照做三次馴化 +1；強制的過了期限橋自己動手；打工的收入大部分歸持約人；禁區與宵禁會被發現；還清（或事件的結果）解約。
// 只做機制，不寫任何一件指令事件的內容；牆外的契約（誓約）不做，格式留 oath?；九條脫身的路只做「還清」與效果 contract_end。
// 主角是持約人那一面（M4-contract-holder；LEWD_SYSTEM 7.5 節）：效果 contract_hold／contract_release；state.ext.contract.held[他的 id]（形狀見 model.ts 的 Held）；
//   面板兩頁：holderEvents（現在能對他做的事）與 holderContractView（契約上寫了什麼與能調的），都是唯讀的；觸發事件 triggerDraft（發觸發點 holder_order，事件由導演從範圍 contract 挑，一個人一天一次）、
//   他的抗命（親密度低於 20 或紙上劃掉時先擲定力，contract.refuse）、調整 adjustDraft（規矩、住處、工作、分帳、主僕關係、出借）、解約 releaseDraft（留旗標 released:<npc>）；
//   報告 contract.hold、contract.trigger、contract.refuse、contract.adjust、contract.release；掛點 scan.person 也回答他的（被掃的是他時）；heldPeople 給外殼與介面用（功能之間走掛點 away.terms、home.people）。
//
// 接上核心的地方：
//   內容  contract_rule（規則表，overridable；id: default；model.ts 的 DEFAULT_CONTRACT_RULES：kind_weights、person_weights、deadline_hours、resist、satisfaction、docility_every、
//         overdue、income_keep、debt_monthly、buyout、crossed_out_mult、keep_records、order_minutes）；讀導演定義的 event_scope 的 contract 那一筆（daily_roll、satisfaction_mult、queue_max；沒有就用 EVENTS 4.5 節的預設）
//   量表  satisfaction（0～100，keyed: none，起始 0；AI 與玩家要的一律不收，只有內建的來源能動；同名的效果與條件自動有）
//   被動  k.passives.register 來源 contract：目前沒有固定的（留給之後的條款）
//   效果  contract_sign、contract_end、order、order_done、bridge_right、contract_hold、contract_release；改契約本身的 contract_term、order_state、contract_relation（M7-engine-H BN15）（都 ai: false；effects.ts）
//   條件  contract（side: bound／holder）、order_pending（order_kind?）
//   掛點  time.passed（逾期、每天的指令、月息、宵禁、副本裡期限暫停）、report.before（打工收入歸屬）、report.after（通知與禁區）；
//         掃橋用匯出的 scanAnswer（掛點 scan.person 由 M4-security-m4 接）
//   用到別人登記的（查不到就略過）：效果 bridge、cyber_lock、load、hostility；衍生數值 bridge_docility、load_cap；條件 at_home、has_home、home_room { for: 'resident' }（住處設成據點時問：有人註冊才問）；
//         內容 faction、npc、block、item、event_scope、staff_job／job／away_job（工作的安排認得 id：有人定義才查）；k.activity（commission）
//   回答別人宣告的掛點（M5-contract-link；只認名字與格式，不 import）：npcs.lover（M6-npc-rel：主僕關係「戀人」的契約人）、away.terms（主角持約的人照契約分帳、借出去時不能派）、home.people（住在據點的持約人，帶他做的家務）
// 狀態  state.ext.contract：{ mine, held, rights, seq, notes }（形狀見 model.ts；只經由報告裡的 ext 變更寫；跟著快照回去）；主角的身分 actor.ext.identity.class（簽下是 bound，解約改回去）
// 報告  contract.sign、contract.order（主動要的帶觸發點 ask_order）、contract.choose、contract.arrive（帶觸發點 order，where { order, holder, relation, faction?, npc? }）、contract.done、
//       contract.overdue（帶觸發點 overdue）、contract.pay、contract.end、contract.rule（帶觸發點 rule）、contract.warn（規矩快到了，帶觸發點 rule）、contract.negotiate（帶觸發點 negotiate）、
//       contract.pause（副本裡期限往後挪，system）、contract.cover
// 給導演（M7-engine-H；bind.ts）：觸發點的 where 帶持約人（holderWhere）；回答 director.bind（契約範圍的事件綁 $a、$faction）；問 contract.npc_faction（個人持約人的勢力，npcs 回答）
// 對外：contractOf、boundView、resistQuote、chooseBlock／chooseDraft、arriveBlock／arriveDraft、completeBlock／completeDraft、askOrderBlock／askOrderDraft、
//       payoffQuote／payoffBlock／payoffDraft、coverMarkBlock／coverMarkDraft、scanAnswer、contractRules。
//
// 沒有做：任何一件指令事件的內容；牆外的契約；契約鎖（lock.kind: contract）擋破解與遠端接管（那是 cyberware 的 crack.ts 要問的事，見回報）；NTR 篩選（只管持約人那一面）；
//       規矩的服裝（只記錄）；轉讓、買下別人的契約（內容）。

import type { Feature, GameState, Kernel, ReportDraft } from '../../core'
import { afterDrafts, incomeBefore, timeDrafts } from './time'
import { installEffects } from './effects'
import { AWAY_TERMS_HOOK, HOME_PEOPLE_HOOK, OWNER, RULE_KIND, SATISFACTION, SCOPE_ID, ruleProblems } from './model'
import { awayTermsAnswer, homePeopleAnswer, loverAnswer } from './holder'
import { scanPerson } from './view'
import { pendingAnswer } from './pending'
import { dressOff } from './dress'
import { bindAnswer, bindKeyholder } from './bind'

export { RULE_LOCK_PREFIX, dressLockId, ruleWearingMet } from './dress'

export {
  ACTIVE_STATES, CONTRACT_TYPES, DEFAULT_CONTRACT_RULES, DEFAULT_DAILY_ROLL, DEFAULT_QUEUE_MAX, DEFAULT_SATISFACTION_MULT, EXT as CONTRACT_EXT, HOLDER_KINDS, ORDER_KINDS, ORDER_NAME,
  HOLDER_EVENTS, HOLDER_EVENT_NAME, HOLDER_POINT as CONTRACT_HOLDER_POINT, HOMES as CONTRACT_HOMES, ORDER_STATES, RELATIONS, RULE_KIND as CONTRACT_RULE_KIND, SATISFACTION as CONTRACT_SATISFACTION, contractOf, contractRules, dailyChance, extOf as contractExt, scopeData as contractScope,
} from './model'
export type {
  Contract, ContractExt, ContractRule, ContractRules, ContractType, DeadlineSpec, Held, Holder, HolderEventKind, HolderKind, Home as ContractHome, Note, Order, OrderKind, OrderOutcome, OrderState, Place, Relation, Right,
  RightLevel, RuleType,
} from './model'
export { pendingAnswer as contractPending } from './pending'
export { resistPlan } from './draft'
export type { ResistPlan } from './draft'
export {
  DRESS_CHECKED, arriveBlock, arriveDraft, askOrderBlock, askOrderDraft, chooseBlock, chooseDraft, completeBlock, completeDraft, coverMarkBlock, coverMarkDraft, negotiateBlock, negotiateDraft, payoffBlock, payoffDraft,
  payoffQuote, resistQuote,
} from './play'
export { bindAnswer as contractBind, holderFaction, holderWhere, npcFaction, sideOf as contractSideOf } from './bind'
export type { AskOpts, ChooseOpts, CoverOpts, OrderOpts, PayoffOpts, PayoffQuote } from './play'
export { overdueOptions } from './time'
export { RECALL_HOURS } from './effects'
export type { OverdueOption } from './time'
export { boundView, scanAnswer, scanPerson } from './view'
export type { BoundView, OrderView, PersonContractAnswer, ScanAnswer, ScanContract } from './view'
export { adjustBlock, adjustDraft, awayTermsAnswer, crossedOut, loverAnswer, heldIn, heldOf, heldPeople, holderEvents, homeBlock, homePeopleAnswer, jobKindOf, lendBlock, relationBlock, releaseBlock, releaseDraft, triggerBlock, triggerDraft, willRoll } from './holder'
export type { AdjustOpts, AdjustPatch, HolderEvent, JobKind, ReleaseOpts, TriggerOpts } from './holder'
export { holderContractView } from './holderView'
export type { HolderAdjustItem, HolderContractView } from './holderView'
export { holdPlan, releasePlan } from './held'
export type { HoldInput } from './held'

export const contractFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    // 量表：滿意。不分對象（主角身上一次只有一份管理級的契約）；只有內建的來源（契約自己的往來、事件資料）能動它
    k.meters.define({
      kind: SATISFACTION, owner: OWNER, name: '滿意', min: 0, max: 100, start: 0, keyed: 'none',
      accepts: () => '持約人的滿意只會因為你和他之間發生的事而變，不能直接要。',
    })

    // 被動效果：目前沒有固定的（留給之後的條款）
    k.passives.register(OWNER, 'contract', () => [], '契約')

    installEffects(k)

    // 回一句話不用走動：契約指令的「照做／抗拒」在任何活動裡都能回（使用者 2026-11-26 裁決 2；戰鬥與等著選的戰敗只收自己的事，核心規定）。
    // 期限在玩家處於任何活動裡時暫停（time.ts）
    k.activity.allowEverywhere('commit:contract.choose', OWNER, ['battle', 'defeat', 'defeat.entry'])

    k.hooks.on('report.before', OWNER, ({ state, draft }) => incomeBefore(k, state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      // 指定的服裝：規矩不在了（解約、期滿、撤掉）就換回（dress.ts）
      const drafts = [...afterDrafts(k, state, report), ...dressOff(k, state)]
      return drafts.length > 0 ? drafts : undefined
    })
    // 掃橋（M4-security-m4 宣告的掛點；沒有人問也不會壞）：主角的契約人身分與橋權、被掃的是主角持有的人時他的
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('scan.person', OWNER, (({ state, actor }: { state: GameState; actor: string }) => scanPerson(state, actor)) as never)

    // 派工與家園（M5-contract-link；away、home 宣告的掛點，只認名字與格式；沒有裝那兩個功能就沒有人問）：
    //   away.terms：主角持約的人 → { owner, label: '契約人', fee_share: 他的 split（他拿幾成，取代出場費）、借出去還沒到期時多帶 block }
    //   home.people：住處是據點而且沒有借出去的持約人 → { owner, npc, kind: 'contract', job?（工作的安排是一份 staff_job 時）}；契約人不存在 home 的狀態裡
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onHook(AWAY_TERMS_HOOK, OWNER, (({ state, who }: { state: GameState; who: string }) => awayTermsAnswer(state, who)) as never)
    onHook(HOME_PEOPLE_HOOK, OWNER, (({ state }: { state: GameState }) => {
      const list = homePeopleAnswer(k, state)
      return list.length > 0 ? list : undefined
    }) as never)

    // 戀人（M6-npc-rel；npcs 宣告的掛點 npcs.lover，只認名字與格式）：主角和他有主僕關係「戀人」的契約時答 true（條件 lover、同居的難度問它）
    onHook('npcs.lover', OWNER, (({ state, npc }: { state: GameState; npc: string }) => loverAnswer(state, npc)) as never)

    // 契約範圍的事件綁 $a、$faction（M7-engine-H BN14；導演宣告的掛點 director.bind，只認名字與格式；bind.ts、dev/adr/0054 第三節）
    onHook('director.bind', OWNER, (({ state, scope, point, where, event }: { state: GameState; scope: string; point: string; where?: Record<string, unknown>; event: { id: string; requires?: unknown } }) =>
      scope === SCOPE_ID ? bindAnswer(k, state, { scope, point, ...(where ? { where } : {}), event }) : undefined) as never)
    // 別的範圍要「持約人或戀人」的事件（0lz）：排在 npcs 後面，持約人蓋掉戀人
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown, order: number) => void)('director.bind', OWNER, (({ state, scope, event }: { state: GameState; scope: string; event: { requires?: unknown } }) =>
      scope === SCOPE_ID ? undefined : bindKeyholder(state, event)) as never, 10)

    // 待處理清單（掛點 pending.list；pending.ts）：等著照做或抗拒的指令
    k.hooks.on('pending.list', OWNER, ({ state }) => pendingAnswer(state))

    k.hooks.on('time.passed', OWNER, ({ state, from, to, before }): ReportDraft[] | void => {
      const last = state.reports[state.reports.length - 1]
      if (!last || last.rewind) return
      const drafts = timeDrafts(k, state, from, to, before)
      return drafts.length > 0 ? drafts : undefined
    })
  },
}

export { OWNER as CONTRACT_OWNER }
