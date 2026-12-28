// L6 功能：直播的容器（熱度、目標、亮點、收播結算）與活動直播——掛在進行中的戰鬥、成人場景或委託副本上，宿主結束就收播；直播不回退
// （MEDIA 1.2 節、第 3 節「副本裡的直播不回退」、第 6 節；DATA 9.2、第 11 節；COMMISSIONS 2.3 節；UI 6.3 節；dev/adr/0020 第三節、V21～V26；dev/work/M5-live.md）。
// 三個館（M5-live-houses）：宿主多一種 netrun（一趟網內的行程：迷宮館、簾後館、一般的子網），館的參數（Session.house）從進場那一份報告的 live.house 那一拍讀；
//   在內海開播時追蹤度持續上升（trace.ts）；成人時段直播接單人場景（slot.ts 的 slotScene；V66）。
//
// 接上核心的地方：
//   內容  live_rule（規則表，overridable；id: default；DEFAULT_LIVE_RULES）、stream_template（直播模板，overridable；DEFAULT_TEMPLATES 三筆）、stream_goal（直播目標，內容）
//   衍生數值  live_goal_extra、live_record_quality：只定義、預設 0
//   條件  live_on { mode?, viewers_min?, tier_min? }（conditions.ts）
//   掛點  audience：直播中，主角與隊上的人被看著（冷清 0、熱 1、爆 2；conditions.ts）
//   變更  live.open、live.add、live.heat、live.scene、live.close（ops.ts）；回到快照時用整份 ext 換
//   效果  heat、highlight（slotfx.ts；M5-live-slot）
//   戰鬥效果  live.heat { amount }（battlefx.ts；0km-W9）：直播開著才算，留一拍、report.before 結算時熱度 +amount
//   活動  live（order 40；session 存在就是進行中；deny: ['undo']；活動直播時全部放行，用 allowEverywhere 放行 commit:live.）
//   AI（M5-ai-media；ai.ts）  判讀 live_plan（時段直播的標籤與方向）、文字槽 stream_goal（目標的說法）與 stream_chat（彈幕，寫進 session.chat）；只挑清單裡的值、只換字
//   掛鉤  game.new（空的狀態）、report.before（亮點與敵對值 ×1.5；順序 100，排在別人的變更後面）、activity.end（宿主結束就收播）、rewind.keep（不回退）
//   掛點  用 media.record（字串名字問，沒裝 media 就沒有紀錄）；發 activity.end（種類 live，頻道聽）
//   狀態  state.ext.live：形狀見 model.ts
// 報告（kind broadcast）：live.go（開播）、live.cut（提早收播）。宿主結束時收播併在宿主結束的那一份裡。
// 時段直播（M5-live-slot；slot.ts、slotrules.ts、slotfx.ts）：live.start（擲檢定、推進一半的時間、帶觸發點 live_mid）、live.end（推進另一半、結算）；
//   成人種類接單人場景時中間多 live.scene（M5-live-houses，V66）。
// 對外：livePreview、goLive、cutLive、liveView、viewersOf；slotOptions、slotPreview、slotStart、slotScene、slotEnd。
//
// 不碰別的功能：不讀別的功能的 state.ext；宿主的資訊只從 k.activity.active、state.battle、報告的 action 與那一拍的 data 拿；不給戰鬥任何加成。

import type { Feature, Kernel } from '../../core'
import { installBattleEffects } from './battlefx'
import { defineStats, installAudience, installConditions } from './conditions'
import { onReportBefore } from './events'
import { blankLive, CUT_ACTION, EXT, GOAL_KIND, LIVE_PREFIX, OWNER, RULE_KIND, TEMPLATE_KIND, goalProblems, liveValue, readLive, ruleProblems, templateProblems } from './model'
import { installAi } from './ai'
import { installOps } from './ops'
import { onRewind } from './rewind'
import { installTrace } from './trace'
import { installRide } from './ride'
import { onActivityEnd } from './settle'
import { SLOT_ALLOW, SLOT_BLOCK_REASON } from './slot'
import { installSlotEffects } from './slotfx'

export { CHAT_LINES as LIVE_CHAT_LINES, CHAT_LINE_MAX as LIVE_CHAT_LINE_MAX, CHAT_SLOT as LIVE_CHAT_SLOT, GOAL_SLOT as LIVE_GOAL_SLOT, NO_DIRECTION as LIVE_NO_DIRECTION, PLAN_INTENT as LIVE_PLAN_INTENT, liveChatRefs, planOfPicks } from './ai'
export { HOUSE_BEAT as LIVE_HOUSE_BEAT, goLive, hostOf, houseOfEnter, livePreview, riskLines } from './open'
export type { ConsentRow, GoInput, HostInfo, LivePreview } from './open'
export { cutBlock, cutLive, sceneHeatDelta, settleSession } from './settle'
export { liveTraceRound } from './trace'
export type { SettleOpts, Settlement } from './settle'
export {
  SLOT_ALLOW, SLOT_BLOCK_REASON, SLOT_TEMPLATE, START_ACTION as LIVE_START_ACTION, END_ACTION as LIVE_END_ACTION, SCENE_ACTION as LIVE_SCENE_ACTION, LIVE_MID,
  directionMods, popLevel, slotChances, slotDc, slotEnd, slotEndBlock, slotOptions, slotPreview, slotScene, slotSceneBlock, slotStart, startHeat, totalHeat,
} from './slot'
export type { DirectionMods, SlotInput, SlotOption, SlotPreview } from './slot'
export {
  DEFAULT_SLOT, SLOT_DIRECTIONS, SLOT_DIRECTION_NAME, SLOT_HOURS, SLOT_KINDS, SLOT_KIND_NAME, SLOT_MAX_TAGS, SLOT_RESULTS, SLOT_RESULT_NAME, SLOT_TAGS, SLOT_TAG_NAME,
} from './slotrules'
export type { SlotDirection, SlotKind, SlotKindRule, SlotResult, SlotRules, SlotTag } from './slotrules'
export { camerasOf, cameraPlan, isAdultSession } from './camera'
export type { CameraChoice, CameraPlan } from './camera'
export { liveView } from './view'
export { retryBlock as liveRetryBlock } from './rewind'
export type { LiveGoalView, LiveSessionView, LiveView } from './view'
export { eventHits, eventsOf, hostilityExtra, peakHits } from './events'
export type { EventHit as LiveEventHit } from './events'
export {
  CUT_ACTION as LIVE_CUT_ACTION, DEFAULT_LIVE_RULES, DEFAULT_TEMPLATES, EVENTS as LIVE_EVENTS, EVENT_NAME as LIVE_EVENT_NAME, EXT as LIVE_EXT, GOAL_EXTRA_STAT as LIVE_GOAL_EXTRA_STAT,
  GO_ACTION as LIVE_GO_ACTION, GOAL_KIND as LIVE_GOAL_KIND, OWNER as LIVE_OWNER, RECORD_QUALITY_STAT as LIVE_RECORD_QUALITY_STAT, RULE_KIND as LIVE_RULE_KIND, TEMPLATE_KIND as LIVE_TEMPLATE_KIND,
  VIEWER_TIER_NAME as LIVE_VIEWER_TIER_NAME, blankLive, liveRules, liveSession, readHouse as readLiveHouse, readLive, subsOfHeat, templateFor, templatesOf, viewersFrom, viewersOf,
} from './model'
export type { SessionCamera as LiveSessionCamera, GoalCheck, GoalEntry, GoalRow, Highlight, House, LiveEvent, SceneState as LiveSceneState, LiveRules, LiveState, Mode as LiveMode, SlotPlan, SlotRoll, Scope as LiveScope, Session as LiveSession, Settled as LiveSettled, TemplateEntry, Viewers, ViewerTier } from './model'

export const liveFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    // 收播走 stream_end（寫正文 broadcast）；提早收播（live.cut）和正常收播一致（M7-media-followups DI）；開播（live.go、live.start）不登記，照舊（M7-chains-a）
    k.chainRoutes.route({ action: 'live.end', chain: 'stream_end', owner: OWNER })
    k.chainRoutes.route({ action: CUT_ACTION, chain: 'stream_end', owner: OWNER })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: TEMPLATE_KIND, owner: OWNER, overridable: true, validate: templateProblems })
    // 直播目標是內容（不匯入）：id 重複照舊整批擋下
    k.content.defineKind({ kind: GOAL_KIND, owner: OWNER, validate: goalProblems })
    defineStats(k)
    installOps(k)
    installConditions(k)
    installAudience(k)
    installSlotEffects(k)
    // 戰鬥效果 live.heat（battlefx.ts；0km-W9）
    installBattleEffects(k)
    installTrace(k)
    // 車上能做的事（掛點 transit.ride_uses；ride.ts）：開直播
    installRide(k)
    installAi(k)
    // AI 寫的字（stream_goal、stream_chat）在直播進行中才寫得回去：任何一層活動都放行文字槽的提交（system 的 text.fill，不能動數字）；戰鬥與等著選的戰敗照核心的規定不收（缺的介面見回報）
    k.activity.allowEverywhere('commit:text.fill', OWNER, ['battle', 'defeat'])

    // 活動直播：疊在別的活動上，全部放行（宿主照常擋它自己要擋的）；開播與收播（commit:live.）在每一層活動裡都做得了：
    // 不列例外（戰鬥第一輪要開得了、任何一層裡都要收播得了；M4 的 B030 就是簾後館漏列了外面那一層 dive）。
    k.activity.allowEverywhere(LIVE_PREFIX, OWNER)
    k.activity.define({
      kind: 'live', owner: OWNER, order: 40,
      active: (state) => {
        const s = readLive(state).session
        return s ? { id: s.id, label: s.mode === 'activity' ? '活動直播' : '時段直播' } : null
      },
      allow: [],
      // 活動直播：全部放行；時段直播：只放行事件視窗與事件帶出來的戰鬥與場景（commit:live. 由 allowEverywhere 放行）
      allows: (state, doing) => {
        const s = readLive(state).session
        return s?.mode === 'activity' || (s?.mode === 'slot' && SLOT_ALLOW.some((p) => doing.startsWith(p)))
      },
      deny: ['undo'],
      // deny 擋下時第二個參數是外殼動作的名字（'undo'），不是 doing
      reason: (state, doing) => (doing === 'undo' ? '直播進行中，不能回退。要先收播。' : readLive(state).session?.mode === 'slot' ? SLOT_BLOCK_REASON : '直播進行中，先把它收掉（提早收播，或把這一場打完）。'),
    })

    k.hooks.on('game.new', OWNER, () => [{ op: 'ext', key: EXT, value: liveValue(blankLive()) }])
    // 順序 100：排在別人加的變更後面，敵對值 ×1.5 才看得到同一份草稿裡每一筆
    k.hooks.on('report.before', OWNER, ({ state, draft }) => onReportBefore(k, state, draft), 100)
    k.hooks.on('activity.end', OWNER, (p) => onActivityEnd(k, p))
    k.hooks.on('rewind.keep', OWNER, ({ current, restored }) => onRewind(k, current, restored))
  },
}
