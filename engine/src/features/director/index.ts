// L6 功能：事件導演（EVENTS 第 1～3 節、第 6、7 節；dev/adr/0016 第四、六節；dev/work/M2-director.md）。
//
// 唯一的導演：讀每一回合報告上的觸發點（report.triggers），照範圍的機率、冷卻、篩選、權重挑事件，照每回合的上限放行或延後。
// 發觸發點的功能只在自己的報告上寫 triggers，不知道導演存在；導演也不認得任何一個發觸發點的功能。新增一種範圍只要加一筆資料。
// 事件視窗裡的選項與檢定不在這個功能裡，在同一個資料夾的另一個功能 eventRunFeature（run.ts、body.ts；M2-event-run）：
// 擋住型的事件放行 ＝ 開一段 event 活動（k.activity.start），沒有人登記時改成排隊。兩個功能各自安裝（FEATURES 裡 eventRunFeature 排在這個後面）；
// 沒裝 eventRunFeature 的一局（導演的測試用替身活動）不受影響。開著的事件存在 state.ext.director.open，導演改寫自己的狀態時原樣帶著（flow.ts 的 takeOpen）。
//
// 接上核心的地方：
//   內容  event_scope（每個範圍一筆）、event_rule（id: default，每回合的上限、城裡每天的上限、類型平衡）、event（表頭；內文檢查用 addEventBodyCheck 再掛）
//         載入之後 ready 跑 directorProblems：scope 查不到、觸發點不在範圍的表裡、通知的效果格式不對，整批擋下並寫出是哪一件
//         warnings（不擋載入）：範圍是 net 的事件沒寫 where、沉溺單次增量大於 6（directorWarnings）
//         事件（含戰敗事件）每個版本用到的 $a～$d 沒有人（這一版的 cast、範圍 contract 的 $a、chain 前一件都帶得到的才算有人）：效果、條件、場景對象報錯，只在文字裡的報警告（roleCheck.ts；0e4）
//   掛鉤  turn.end：這一回合的觸發點（行動自己那一份加上掛鉤接著提交的報告帶的：警戒漲過門檻，副本接一份帶 pressure 的報告）；
//         turn.launched：這一回合 launch 開出來的報告帶的（活動開始的那一份；0cu、dev/adr/0094，同一個回合的上限）；time.passed（順序 20）：每天 08:00 的 daily、週一 06:00 的 weekly（一次跨好幾天，各最多補 3 次）
//   狀態  state.ext.director：每個範圍的冷卻與今天的件數、每件事上次的日子、最近的類型、延後的事件、排隊的通知（形狀見 model.ts）
//   效果  event_seed { id, p?, seq?, text? }（seed.ts；ai: false）：事件「長出來」，記在 state.ext.director.seeded，下一次它的觸發點出現時直接放行（M6-director-seams；W42）；
//         選填的 text 是給玩家看的一句話，這一筆成立時當結果行（0iw-A）
//   掛點  director.preview（preview.ts）：唯讀，問一個範圍的一個觸發點現在的機率與候選（不擲骰）；director.pending（pending.ts；M7-media-gaps）：唯讀，問一個範圍現在有哪些事件在等處理（開著的、延後的、排隊的通知）；director.pool（pool.ts）：別的功能交給導演的合成候選（不擋的通知事件的子集），和資料裡的事件過同一條流程（quest 的 bond 開頭用）
//         director.move（body.ts；M6-sites）：效果清單裡 { kind: 'move', site | area | net, ... }（沒有 block）是指示：載入時（phase check）與執行時（phase run）問「誰接得了」，
//         回答的功能回 { kind, setup }（要開的活動）、回一句字串（認得但寫錯）、不是它的不回；執行時變成 launch（run.ts 的 launchesOf），沒人回就略過
//   接縫  事件的選項、結果、事件本身寫的 feed／later，結算時換成效果 feed／later（seams.ts；有人註冊才接，沒有就和以前逐位元組一樣）
//   代號  觸發點 where 的字串值當代號（tokens.ts；M6-data-seams）：事件寫 $faction 之類的換成觸發這件事的觸發點帶的值（網內的觸發點帶這一趟的企業）；
//         跟著排隊（Queued.tokens）與事件視窗（setup.tokens → OpenEvent.tokens）走。換不到的效果整筆略過、戰鬥的敵人退成沒有勢力。
//   where 的值認字串、數字、布林（兩邊換成字串再比；M6-data-seams）
// 報告：event.notice（不擋的事件，效果當場結算）；director.queue（只有排隊的更新，沒有別的事發生時）。
//
// 範圍的欄位 unique_in_commission（同一件委託不重複，記在 state.ext.director.in_commission）與 events_as（壓力條那一擲的觸發點 pressure，事件寫的還是 stage）：
// dev/adr/0017 M2 修正批 4。
//
// 還沒做的（EVENTS 第 3 節）：存檔規則的範圍倍率與成人比重、曝露度的修正（街頭機率 ×1.5）、鉤子與 AI 提出的事件、
// 契約的佇列與家園的帳單機率（只收範圍的格式）、同一處的不重複天數、副本內「每個階段最多一件」。

import type { Feature, GameState, Kernel, Report, ReportTrigger } from '../../core'
import { ContentError, dailyCrossings, toMinutes, weeklyCrossings } from '../../core'
import type { Pass } from './flow'
import { isDebt, isVisit, runPasses } from './flow'
import { CAST_TRIGGERS } from './body'
import { installChains } from './chains'
import { installPreview } from './preview'
import { installPending } from './pending'
import { pendingAnswer as pendingListAnswer } from './pendingList'
import { installRide } from './ride'
import { registerDirectorAi } from './ai'
import { registerEventSeed } from './seed'
import { installFightWin } from './win'
import { installLostEvent } from './lost'
import { registerRumor } from './rumor'
import { eventRoleCheck } from './roleCheck'
import type { EventEntry } from './model'
import { EVENT_KIND, MAX_CATCH_UP, OWNER, RULE_KIND, SCOPE_KIND, directorProblems, directorWarnings, eventProblems, noticeBodyProblems, ruleProblems, runBodyChecks, scopeProblems } from './model'

export { EVENT_ACTIVITY, EVENT_RUN_OWNER, FREE_OPTION, TRIGGER_TAG_PREFIX, checkTags, chooseOption, eventActivity, eventRunFeature, eventVersion, eventView, openEventOf } from './run'
export { GEN_AGE, PICK_KEYS, RELATION_STEP_MAX, WEALTH_MAX, allowedGenders, castForVersion, castOpen, castProblems, castSpecFor, eventOpenable, genderFor, openVersions, pickProblems, versionCastProblems } from './cast'
export { roleAttrs, usesRoleAttr, withRoleAttrs } from './roles'
export { eventRoleCheck } from './roleCheck'
export type { RoleCheck } from './roleCheck'
export type { EventView, OpenEvent, OptionView } from './run'
export { CAST_TRIGGERS, DC_MAX, DC_MIN, MAX_CAST, MAX_OPTIONS, MOVE_TARGETS, PATCH_KEYS, askMove, eventBodyProblems, isMoveDirective, normalCheck, outcomeList, resolveBody, substitute } from './body'
export type { CheckSpec, EventBodyFields, OptionDef, OptionPatch, ResolvedBody, ResolvedStage, StageDef, VersionDef } from './body'
export { callBlock as callEventBlock, callDeferred as callEvent, runPasses } from './flow'
export type { Pass, RunOpts } from './flow'
export {
  CATEGORIES, DEFAULT_DEFER_HOURS, DEFAULT_EVENT_RULES, EVENT_KIND, MAX_CATCH_UP, RULE_KIND, SCOPE_KIND, SINK_ZONE_STEP,
  addEventBodyCheck, categoryFactor, directorOf, requiresOk, versionsOpen, directorProblems, directorView, directorWarnings, emptyDirector, eligibleEvents, eventRules, eventWeight, isWhereValue, matchesWhen, matchesWhere, scopeOf, scopesOf, seededOf,
} from './model'
export type { DirectorState, DirectorView, EligibleOpts, EventBodyCheck, EventCategory, EventEntry, EventRules, Queued, Scope, ScopeEntry, ScopeState, Seeded, WhereValue } from './model'
export { EVENT_SEED, SEED_TEXT_MAX } from './seed'
export { RUMOR_HEARD, RUMOR_MAX } from './rumor'
export type { ScopePreview } from './preview'
export { pendingOf } from './pending'
export { pendingAnswer as directorPending } from './pendingList'
export { WINDOW_ACTION as DIRECTOR_WINDOW_ACTION, WINDOW_KINDS as DIRECTOR_WINDOW_KINDS, windowBlock, windowDraft } from './ride'
export type { WindowAt } from './ride'
export type { PendingEvent, ScopePending } from './pending'
export type { EventLike } from './pool'
export { NEUTRAL_PRONOUN, PRONOUN_OF_GENDER, SEAM_KINDS, fillNames, fillPronouns } from './seams'
export { readTokens, settleTokens, tokenNames, tokensOf } from './tokens'
export type { Tokens } from './tokens'

/**
 * 一串報告帶的觸發點（turn.end 與 turn.launched 共用）。
 * 這幾份跨過週一的話，weekly 已經由 time.passed 在週一 06:00 擲過了：帳單結算那份報告（bill.settle）帶的 weekly 不再擲第二次（W015）；
 * 討債的（where.debt，也掛在那一份上）照收：導演自己擲的 weekly 不帶 debt，抽不到它（v0.1.7 F18），而且排最前面，同一回合睡醒、進門的事不會把它擠掉。
 * 勢力上門的（where.visit，掛在家的週報告上）也照收，排最後面：同一回合有人來搜就不疊（v0.1.7 F20）。熟人來訪（dropin）、機娘被駭（hacked）沒有對應的事件，不收。
 * 沒有跨過週一、卻有人給 weekly 的（別的功能自己發的）照收。
 */
function turnTriggers(k: Kernel, reports: readonly Report[]): ReportTrigger[] {
  const crossedMonday = reports.some((r) => weeklyCrossings(r.time.start, r.time.end, k.timeRules).length > 0)
  const all = reports.flatMap((r) => r.triggers ?? [])
  return [...all.filter(isDebt), ...all.filter((t) => !isDebt(t) && !isVisit(t) && !(crossedMonday && t.point === 'weekly')), ...all.filter(isVisit)]
}

export const directorFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    k.content.defineKind({ kind: SCOPE_KIND, owner: OWNER, overridable: true, validate: scopeProblems })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({
      kind: EVENT_KIND, owner: OWNER,
      validate: (e) => {
        const p = eventProblems(k, e)
        // 表頭有錯時內文的檢查沒有意義（欄位型別不對）
        return p.length > 0 ? p : [...noticeBodyProblems(e), ...runBodyChecks(k, e as unknown as EventEntry, 'load')]
      },
    })

    // 掛點 director.preview：唯讀的「這個範圍現在會抽到什麼」（channel 的 episodePreview 問）
    installPreview(k, OWNER)
    // 事件的選項走任務鏈 event，算關係看事件登場的人（M7-chains-a）
    installChains(k, OWNER)
    // 掛點 director.pending：唯讀的「這個範圍有哪些事件在等處理」（channel 的 channelEvents 問；M7-media-gaps）
    installPending(k, OWNER)
    // 車上能做的事（掛點 transit.ride_uses；ride.ts）：看窗外
    installRide(k)
    // 待處理清單（掛點 pending.list；pendingList.ts）：開著的事件視窗（擋路）、排隊的擋住型事件
    k.hooks.on('pending.list', OWNER, ({ state }) => pendingListAnswer(k, state))

    // 登場角色 { trigger: 'with' }：這次放行的觸發點帶的人（打工帶的夥伴；觸發點 work 的 where.with）。他要在 state.actors 裡才算；查不到沒人答，照臨時角色
    // （{ trigger: 'employer' } 由 work 答：where.job 那份工作的雇主，employer_role 的工作是生成的那一位；M7-engine-H BO1、M7-small-6。where 沒有 employer 這個鍵時這裡不答）
    k.hooks.on('director.cast', OWNER, ({ state, spec, tokens }: { state: GameState; spec: Record<string, unknown>; tokens?: Record<string, string> }) => {
      if (typeof spec.trigger !== 'string' || !(CAST_TRIGGERS as readonly string[]).includes(spec.trigger)) return
      const who = tokens?.[spec.trigger]
      return who !== undefined && state.actors[who] ? { actor: who } : undefined
    })

    // 效果 event_seed（W42）：讓一件事件「長出來」，下一次它的觸發點出現時直接放行；ai: false
    registerEventSeed(k)

    // 戰鬥指示的 on_win（M7-engine-H BO8；win.ts）：事件開的那一場打贏了，結算打贏才給的效果
    installFightWin(k, OWNER)

    // 讀檔時開著的那一件事件不在這份內容裡了：收掉視窗（lost.ts；v0.1.7 SD-3）
    installLostEvent(k)

    // 散文槽 event_open（M7-ai-wiring-a）：事件的開頭由 AI 改寫
    registerDirectorAi(k)

    // 效果 rumor：一則傳聞（暫定佔位，SERIES 的線索池做好之後改成從池子挑；M7-event-effects）
    registerRumor(k)

    // 一個行動的回合結束：這一回合碰到的觸發點。報告帶 rewind 時狀態馬上換成快照那一刻，導演做什麼都不會留下，所以不走
    k.hooks.on('turn.end', OWNER, ({ state, report, reports }) => {
      if (report.rewind) return
      // 這一回合的觸發點：行動自己那一份加上掛鉤接著提交的報告帶的（例：警戒漲過門檻，副本接一份帶 pressure 的報告）。
      const triggers = turnTriggers(k, reports)
      const drafts = runPasses(k, state, [{ triggers, at: state.time }], { turnKey: report.id, launchPending: (report.launch?.length ?? 0) > 0 })
      return drafts.length > 0 ? drafts : undefined
    })

    // 這一回合 launch 開出來的報告（0cu；dev/adr/0094）：活動開始的那一份（渡口的 colony.enter、潛入的 login、要地的 enter_floor……）帶的觸發點
    // 也是這一回合碰到的，照同一條流程走；回合的記號是根報告（Game.launch 是開出來的第一份），和 turn.end 那一次共用每回合的上限。
    // launch 這時都開完了（launchPending 是 false）：開出來的活動進行中、不放行導演開事件的，擋住型的照「活動進行中」延後。
    // 開出來的報告沒有觸發點就不走（排著的事不會因為開了一段活動就放出來，和以前一樣）；有一份帶 rewind 也不走（同 turn.end）
    k.hooks.on('turn.launched', OWNER, ({ state, report, reports }) => {
      if (report.rewind || reports.some((r) => r.rewind)) return
      const triggers = turnTriggers(k, reports)
      if (triggers.length === 0) return
      const drafts = runPasses(k, state, [{ triggers, at: state.time }], { turnKey: report.id, launchPending: false })
      return drafts.length > 0 ? drafts : undefined
    })

    // 時間往前走了：跨過的每天 08:00（daily）、週一 06:00（weekly）當成觸發點，走同一條流程（順序在帳單 10、敵對值消退 12、名冊 14、NPC 16 之後）
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const last = state.reports[state.reports.length - 1]
      if (!last || last.rewind) return
      const days = dailyCrossings(from, to).slice(-MAX_CATCH_UP).map((at): Pass & { order: number } => ({ triggers: [{ point: 'daily' }], at, order: toMinutes(at) }))
      const weeks = weeklyCrossings(from, to, k.timeRules).slice(-MAX_CATCH_UP).map((at): Pass & { order: number } => ({ triggers: [{ point: 'weekly' }], at, order: toMinutes(at) }))
      const passes = [...days, ...weeks].sort((a, b) => a.order - b.order)
      if (passes.length === 0) return
      const drafts = runPasses(k, state, passes, { turnKey: last.id, launchPending: (last.launch?.length ?? 0) > 0 })
      return drafts.length > 0 ? drafts : undefined
    }, 20)
  },

  warnings(k: Kernel) {
    return [...directorWarnings(k), ...eventRoleCheck(k).warnings]
  },

  ready(k: Kernel) {
    const problems = [...directorProblems(k), ...eventRoleCheck(k).errors]
    if (problems.length > 0) throw new ContentError(problems)
  },
}
