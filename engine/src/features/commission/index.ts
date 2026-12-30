// L6 功能：委託副本本體（COMMISSIONS 2.3、第 3～6 節、第 11 節；SERIES 第 6 節；SITES 12.5 節；UI 7.4 節；dev/adr/0016；dev/work/M2-commission-run.md）。
//
// 一種活動 commission（order 90）：拿到一件具體的副本就能進去。每個階段選面、選分支、玩那一段（M2 只有現實面：探索加遭遇）、拿里程碑與連動；
// 警戒整趟累計；階段之間可以喘一口氣；撤退回到進去之前；最後一個階段做完發 activity.end 交回。進行中是封閉的：只放行副本裡的事（白名單）。
//
// 接上核心的地方：
//   內容  commission（一件具體的副本）、commission_rule（id: default，規則的數字）
//   活動  commission（setup: { def: id 或整筆, scouted?, alert_start?, aux?, terms? }；activity.end 的 result 見 run.ts 的 resultOf）
//   報告  commission.enter、.face（第一筆是 stage 快照）、.branch、.milestone、.breathe、.retreat（帶 rewind: entry）、.finish，
//         另有 .check（動手的檢定）、.scene（開場景）、.replay（地圖離開了再進去）、.pressure（警戒漲過門檻，帶 pressure 觸發點給導演）
//   掛鉤  report.after（目標達成就接里程碑、做完接 finish、開了地圖問 map.arrive）、activity.end（戰鬥打贏、場景與別的面做完，記進目標的進度）
//   掛點  map.arrive（這個功能宣告、探索回答：剛進圖入口那一格有沒有被看到）；rest.done（kind: stage，喘口氣時發）
//         report.where（核心；0im ②，dev/adr/0116）：現實面的副本裡報告的地名是那一段的圖名（place.ts）
//   別的面  有人登記活動 face.net、face.opinion（M3、M5）才選得了；沒有的面列出來但選不了
//   內海面（M3-commission-net）：face.net 交回 done（Run.trace、net_peak 記下來；第一次到過 60 警戒 +10；寫了 controls 而沒有接管就不給 gives）、
//     retreat（和 retreat 一樣：發 commission 的 retreat 再回到進去之前）、located（照戰敗被接受而且算失敗：留記號、回到進去之前，被定位另外加敵對值）；
//     隔離區（locked_by）、連動多六種（trace_start、trace_half、lace_down、gate_open、near_core、controls）、commissionView().trace
//   輿論面（M5-commission-opinion）：opinion_setup（DATA 9.1）加這一面的 rounds、opponent、分支的 open 交給 face.opinion（setup 還有 route、decisive、where、employer、desk、bring、outsource）；
//     face.opinion 交回照 V38：非最後一個階段不論輸贏都過（major 給 op_major、minor 給 op_minor、draw 什麼都沒有、lost 給 op_lost 並警戒 +10、目標勢力敵對值 +3；小勝以上才給這一面的 gives）；
//     最後一個階段（V37）小勝以上做完、其餘（opinion 的三選一已經選了接受）失敗回到入口；被收買、被帶走不論哪個階段都失敗；每一場記在 Run.opinion；贏了的輿論階段評價 +1、走了輿論留下「公開的敵人」；
//     重來這一場：回去之後副本停在「選完分支、這一段還沒開」，用 replay 再開一次（Run.pick 記著 desk、bring、outsource）。
//   資料慣例的兩拍：commission.enter（data: id、grade、faction、stream_goals）、commission.milestone（data: id、stage、face、faction、grade、name?、record?）；
//     直播中（條件 live_on 成立）潛行的分支選不了。
// 詞條（M7-engine-followups-5 GP10）：副本的 mod_fx 和連動一起算進那一段的效果（effectsFor；from 記 mod:<id>）：遭遇少幾個、多一場遭遇（第二個保全崗）、增援換勢力或人數、
//   警戒與追蹤度的起始與每次上漲（警戒的上漲由 report.before 補差額；追蹤度交給 netrun 的 fx.trace_rise）、副本自己擲的檢定改 DC、戰鬥裡我方的命中（battle 的修正）。
// 目標（X4）：副本有 target 而場景的對象是它時，playScene 先問 director.cast 生出那個人（targetCast）。
// 事件（M7-engine-C；link.ts）：效果 commission_link 給連動（種類先挑現成的、沒有就做一個近似的；指定 id；輿論的一列綁在一場）；
//   觸發點 stage（選好路、這一段開起來之後才放，0ip-M）、pressure 與兩個面的 setup.where 帶 stage（第幾階段）、last（最後一個）；詞條的 opinion 交給輿論面的 setup.opinion.mods。
//   效果 commission_mod（M7-engine-I GH-11；mod.ts）：後面一個階段（預設最後一個）的主遭遇多精英、雜兵、鎮溺隊的精英，變難一級，場景的開場契合與目的進度起始，
//   雇主不滿（評價 −1）。記在 run.event_mods、run.client_upset；effectsFor 的 plus、harder、fitStart、goalStart 讀它（不記進 from）。
// 對外：commissionView、chooseFace、chooseBranch、breathe、retreat、checkGoal、checkBlock、playScene、replay、milestone、finish、targetCast。
// 跨段記住開過的門（0iw-B；doors.ts；dev/adr/0120）：一段做完時把那張地圖上打開的上鎖的門記進 Run.doors，後面的段再開同一張地圖時寫回去（一開始就是開的）。
// 同一張地圖接著走（0la-A；resume.ts；dev/adr/0133；DECISIONS 2026-12-19 方案甲，取代 0iw-B「每段重開、守衛重放」）：一段做完時記下打倒的守衛（Run.cleared）
//   與人站的格子（Run.last_pos）；下一段用同一張地圖時從那一格接著走、打倒過的崗位不放人。進圖那一刻目標就達成的段直接接里程碑。
//   地圖實例 ext.take：這一段目標是 take 時寫要拿的標記，探索只在那個 T 上列「拿取」。
// 輔助面每個階段的結算（assist.ts，M2-commission-aux）寫在 commission.face 那一份報告裡（每個擲了的面一拍，標籤 aux）；
// 做完之後的結算（M2-commission-close）聽 activity.end（result.aux_log 有每一次輔助結算）。
// 做完與做不完的結算（close.ts，M2-commission-close）：finish 算評價、路線的後果（目標勢力的敵對值）、歷練點，交給 activity.end（outcome done；result 多 rating、xp、hostility）；
//   聽戰敗被接受（activity.end kind defeat，那一場是這件委託的）：fails_commission 是 true → 留失敗的記號（state.ext.commission_failed）並回到入口（rewind entry），
//   回去之後那份 rewind 報告套用之後接一份 commission.failed 發 activity.end（outcome failed）；是 false → 不回退，留在這個階段、回到選分支之前。
// 輔助面（assist.ts）：setup.aux 是 { meat?, net?, opinion?, borrowed? }；規則 commission_rule 多 aux_skills、aux_bonus、aux_pressure、aux_rest、aux_injured_days；
//   對外 auxChance（還沒進副本也能問成功率）、commissionView().aux。

import type { Feature, GameState, Kernel, ReportDraft } from '../../core'
import { ContentError, distance } from '../../core'
import type { CommissionEntry, Run } from './model'
import { AUX_ROLL } from './assist'
import { installChains } from './chains'
import { ACTIVITY, FACE_ACTIVITY, KIND, OWNER, RULE_KIND, attackParts, commissionMapProblems, commissionProblems, commissionRules, effectsFor, gradeOf, opinionSetupRequired, readRun, ruleProblems, runChange } from './model'
import { failedDraft, keepFailed, mineOf, netEnd, onDefeatAccepted, opinionEnd } from './close'
import { achieved, alertRiseChanges, contactPending, enterDraft, finish, goalView, milestone, preMapAlertChanges, pressureDraft } from './run'
import { questBonusOf, questPayOf } from './pay'
import { registerLinkEffect } from './link'
import { registerModEffect } from './mod'
import { commissionWarnings } from './warn'
import { reportWhere } from './place'
import { namedRef } from './guards'

export {
  ACTIVITY, BRANCH_KINDS, BRANCH_KIND_NAME, branchName, DEFAULT_COMMISSION_RULES, DEFAULT_NET_RULES, DEFAULT_OPINION_RULES, EXT, FACES, FAILED_EXT, FACE_ACTIVITY, FACE_NAME, GOAL_KINDS, KIND, LINK_TYPES, NET_LACES, NET_LAYERS, NET_OBJECTIVES, OPINION_BRANCH_KINDS, OPINION_LINKS, OPINION_OUTCOMES, OWNER, RANK_POINTS, RULE_KIND, SCALE_STAGES, SQUAD_FULL, SQUAD_POINTS_PER_MISSING, SUPPRESS_FACTION, TRACE_MIN,
  commissionMapProblems, commissionProblems, commissionRules, conditionNames, dcBaseOf, effectsFor, encounterAfter, encounterPoints, gradeOf, netFx, netRules, opinionFaceRules, readRun, ruleProblems, scaleEncounter, squadBudget, stageName,
} from './model'
export type {
  AuxOutcome, AuxResult, AuxState, BranchDef, DoorMemo, GuardMemo, LastPos, EventMod, BranchKind, AftermathRule, CommissionEntry, CommissionRules, NetRules, QuestPayRules, OpenSpec, OpinionFaceRules, OpinionRecord, OpinionSetupDef, RunPick, Face, FaceDef, GoalDef, LinkDef, LinkEffect, Need, Rank, RouteEntry, Run, RunLink, RunSetup, StageDef, StageEffects, Step,
} from './model'
export { RATINGS, XP_EFFECT, HOSTILITY_EFFECT, DISTRICT_STATE_EFFECT, aftermathEffects, RETREAT_REWIND, failedOf, fallout, forecast, netEnd, opinionEnd, rate, ratingPartsLine, retreatEnd, xpFor } from './close'
export type { CloseForecast, FailedMark, Fallout, Rating, RatingParts } from './close'
export { AIRGAP_TEXT, CONTACT_TEXT, LIVE_STEALTH_TEXT, achieved, branchViews, breathe, breatheBlock, checkBlock, checkGoal, chooseBranch, chooseFace, contactPending, enterDraft, faceViews, finish, goalAt, goalText, goalView, milestone, playScene, replay, retreat, sceneBlock, squadOf, targetCast } from './run'
export type { BranchInput, BranchView, FaceView, GoalAt, GoalView } from './run'
export type { StageLogEntry } from './model'
export { REINFORCE_MARK, TRACE_MARKS, commissionView, stageEffects } from './view'
export type { AlertPartsView, AuxFaceView, CommissionView, CoverKind, LinkRow, TrackNode } from './view'
export type { PreviewView } from './preview'
export { advanceOf, balanceOf, previewPayOf, questBonusOf, questNoteOf, questPayOf, questRepOf } from './pay'
export type { QuestPay } from './pay'
export { battlePlaceOf, runPlaceOf, runEscortOf, runProgressOf, reportWhere as commissionWhere } from './place'
export type { RunProgress } from './place'
export type { RunPlace } from './place'
export { ALERT_WHYS, readAlertLog, readAlertParts } from './model'
export type { AlertLogEntry, AlertPart } from './model'

export { AUX_ROLL, auxChance, auxPeople, auxSum, classify as classifyAux, pathBonus, settleAux } from './assist'
export { EVENT_LINK_EFFECT, LINK_EFFECT, LINK_STAGES, LINK_WORDS, LINK_WORD_NAME, linkTargets, planLink } from './link'
export type { LinkGrantEffect, LinkPlan, LinkStage, LinkWord } from './link'
export { MOD_EFFECT, MOD_KEYS, MOD_MAX, MOD_STAGES, modProblems, planMod } from './mod'
export type { CommissionModEffect, ModPlan, ModStage } from './mod'
export type { AuxChance, AuxPeople, AuxSettlement, AuxSum } from './assist'

/**
 * 進行中放行的 doing 前綴（工單 M2-commission-run 的驗收條件）。探索的 grid.、commit:grid. 由探索自己再登記一次（沒裝探索也一樣放行）。
 * 不放行 rewind:stage、rewind:entry（dev/adr/0017 M2 修正批 2）：回到階段開始只在戰敗的三選一裡（Game.rewindToStage，等著選的戰敗才成立）；
 * 回到入口只走 commission.retreat 這份報告（帶 rewind，退出請來的人與付出去的錢）；兩個都不是「隨時可用」的回退。
 */
export const COMMISSION_ALLOW: readonly string[] = [
  'commit:commission.', 'grid.', 'commit:grid.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry',
  'event.start', 'commit:event.', 'scene.start', 'commit:scene.', 'commit:defeat.', 'commit:capture.', 'commit:gear.', 'chain:free_action',
  // 副本進行中、戰鬥外可以吃藥與急救（M4-followups：drugs 的 drug.、medical 的 medical.）
  'commit:drug.', 'commit:medical.',
]

const FACE_KINDS: readonly string[] = Object.values(FACE_ACTIVITY)

export const commissionFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    // 衍生數值：輔助面擲骰的加值（問隊上最高的一個；基礎 0，技能、共鳴與裝備加 provider：人面的 +1、掮客共鳴 5 的 +2，M7-skill-keys K5）。已經有人定義就用它的
    if (!k.stats.hasStat(AUX_ROLL)) k.stats.defineStat({ id: AUX_ROLL, owner: OWNER, name: '輔助面擲骰', base: () => 0 })
    // 事件效果 commission_link（M7-engine-C，AUD-E13）：委託副本內的事件給連動或「這一趟」輿論戰的開場加減
    registerLinkEffect(k)
    // 事件效果 commission_mod（M7-engine-I GH-11）：後面一個階段的難度與場景開場、雇主不滿
    registerModEffect(k)
    k.content.defineKind<CommissionEntry>({
      kind: KIND, owner: OWNER,
      validate: (e) => commissionProblems(e, opinionSetupRequired(k)),
      refs: (e) => [
        ...(typeof e.target_faction === 'string' && e.target_faction !== 'none' ? [['faction', e.target_faction] as [string, string]] : []),
        ...(typeof e.employer === 'string' ? [['faction', e.employer] as [string, string]] : []),
        ...(Array.isArray(e.stages) ? e.stages.flatMap((s) => (typeof s?.faces?.meat?.map === 'string' ? [['special_map', s.faces.meat.map] as [string, string]] : [])) : []),
      ],
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 階段、結束、喘口氣各走各的鏈（算關係看輔助面去過的人；M7-chains-a）
    installChains(k, OWNER)

    k.activity.define({
      kind: ACTIVITY, owner: OWNER, order: 90,
      active: (state) => {
        const run = readRun(state)
        return run ? { id: run.def.id, label: `委託副本：${run.def.name ?? run.def.id}` } : null
      },
      allow: [...COMMISSION_ALLOW],
      reason: (state) => {
        const run = readRun(state)
        return `${run?.def.name ? `「${run.def.name}」` : '委託的副本'}進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。`
      },
      start: (k2, state, setup, origin) => enterDraft(k2 as Kernel, state, setup, origin),
    })

    // 目標的進度：這一段發起的戰鬥打贏了、場景做完了、別的面做完了
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome, result }) => {
      // 戰敗被接受（M2-commission-close）：算失敗就留記號、回到進去之前；不算失敗就留在這個階段、回到選分支之前
      if (kind === 'defeat' && outcome === 'accept') return onDefeatAccepted(k, state, origin, result)
      const run = readRun(state)
      if (!run || run.step !== 'play' || !mineOf(run, origin)) return
      if (kind === 'battle') {
        // 這一段打過一場（輸贏都算；餘波「火拼」看它，0ll-D）
        const last = run.route.at(-1)
        const marked: Run = run.face === 'meat' && last && last.fought === false ? { ...run, route: [...run.route.slice(0, -1), { ...last, fought: true }] } : run
        if (outcome !== 'win' || run.face !== 'meat' || run.won) return marked === run ? undefined : { changes: [runChange(marked)] }
        return { changes: [runChange({ ...marked, won: true })] }
      }
      if (kind === 'scene') {
        const ok = result.goal_done === true
        return { changes: [runChange({ ...run, scene: ok ? 'done' : 'failed' })], lines: [ok ? '這一場達成了目的。' : '這一場沒有達成目的。'] }
      }
      if (kind === FACE_ACTIVITY.net) return netEnd(k, state, run, outcome, result)
      if (kind === FACE_ACTIVITY.opinion) return opinionEnd(k, state, run, outcome, result)
      if (FACE_KINDS.includes(kind)) {
        const ok = outcome === 'done' || outcome === 'win'
        return { changes: [runChange({ ...run, done: ok })], lines: [ok ? '這一段完成了。' : '這一段沒有完成，可以再來一次。'] }
      }
    })

    // 詞條（mod_fx；M7-engine-followups-5 GP10）：這一段的警戒每次上漲加減（alert_rise）、戰鬥裡我方的命中加減（attack）
    k.hooks.on('report.before', OWNER, ({ state, draft }) => alertRiseChanges(state, draft.changes))
    // 這一段的地圖還沒開時事件加減的警戒併進 run.alert 與明細（0h4），開地圖時算進起始警戒
    k.hooks.on('report.before', OWNER, ({ state, draft }) => preMapAlertChanges(k, state, draft))
    // 現實面的地圖上開了事件、事件做完（event.close）而這一段的目標還沒做：結果後面補一句「這一段的目標還沒做」（0ll-D：
    // 「雇主中途打來」答應之後，正文把還沒發生的目標寫成已經做完）；人不在這一段的地圖上、目標已經做完的不補
    k.hooks.on('report.before', OWNER, ({ state, draft }) => {
      if (draft.action !== 'event.close') return
      const run = readRun(state)
      if (!run || run.step !== 'play' || run.face !== 'meat' || !run.map || state.maps.at?.map !== run.map) return
      const view = goalView(k, state, run)
      return view.done ? undefined : { changes: [], lines: [`這一段的目標還沒做：${view.text}`] }
    })
    k.battle.modifier(OWNER, (q) => {
      if (q.kind !== 'hit' || q.view.mode.layer !== 'meat' || q.unit.side !== 'ally' || !q.other) return []
      const ext = q.view.battle.origin.ext as { commission?: unknown; stage?: unknown } | undefined
      const run = readRun(q.view.state)
      if (!run || !ext || ext.commission !== run.def.id || typeof ext.stage !== 'number' || !run.def.mod_fx) return []
      return attackParts(effectsFor(run, ext.stage).attack, distance(q.unit, q.other))
    })

    // 導演的掛點 director.grade（M7-engine-G BL7）：人站在這件委託現實面的地圖上時，事件的簡寫戰鬥照委託的等級（只認名字，不 import director）
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onHook('director.grade', OWNER, (({ state }: { state: GameState }) => {
      const run = readRun(state)
      const grade = run ? gradeOf(run.def.grade) : undefined
      return run && run.map && state.maps.at?.map === run.map && grade !== undefined ? { grade } : undefined
    }) as never)

    // 內海面守閘門的那一場指定的人（face.net 的 encounter_who；v0.1.8 G2）：netrun 生成時每一位問一次；只認名字，不 import netrun
    onHook('netrun.foe_ref', OWNER, (({ state, origin, setup, guard, last, index, ref }: { state: GameState; origin?: { by?: unknown }; setup: Record<string, unknown>; guard: boolean; last: boolean; index: number; ref: { grade?: unknown } }) => {
      if (origin?.by !== OWNER || !guard || !last || !Array.isArray(setup.encounter_who)) return undefined
      return namedRef(k, state, setup.encounter_who[index], typeof ref.grade === 'number' ? ref.grade : 1, 'net')
    }) as never)

    // 任務線掛點 quest.pay_preview（0i8）：接下內嵌的委託之前，畫面要顯示報酬與預付；只認名字，不 import quest
    onHook('quest.pay_preview', OWNER, (({ commission, terms }: { commission: string; terms?: Record<string, unknown> }) => {
      const def = k.content.get<Run['def']>(KIND, commission)
      if (!def) return undefined
      const run = { def, origin: { by: 'quest' }, setup: { def: commission, ...(terms ? { terms } : {}) } } as never
      const pay = questPayOf(run, commissionRules(k))
      if (!pay) return undefined
      // 報酬看不看評價（0ik①）：預覽只在規則真的有加減時才帶，畫面照它寫，不寫死一句「看評價加減」
      const bonus = questBonusOf(commissionRules(k))
      return bonus ? { ...pay, rating_bonus: bonus } : pay
    }) as never)

    // 回到快照：還沒發的失敗記號帶到回去之後的狀態（紀錄由核心留；其餘的都回去）
    k.hooks.on('rewind.keep', OWNER, ({ current }) => keepFailed(current))

    // 報告的地名（掛點 report.where；0im ②；place.ts）：現實面的副本裡，日誌寫那一段的圖名，不寫進副本前站的店
    k.hooks.on('report.where', OWNER, ({ state }) => reportWhere(k, state))

    // 一份報告套用之後：開了地圖（問有沒有被看到）、目標達成（接里程碑）、最後一個階段做完（接 finish）
    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      if (report.rewind) return
      // 回去之後的那一份報告（action rewind）：有還沒發的失敗記號，接著提交 commission.failed，在那一份裡發 activity.end（outcome failed）
      if (report.action === 'rewind') {
        const failed = failedDraft(k, state)
        return failed ? [failed] : undefined
      }
      const run = readRun(state)
      if (!run) return
      if (report.action === 'commission.branch' || report.action === 'commission.replay') {
        if (run.step !== 'play' || !run.map || !state.maps.instances[run.map]) return
        const out = k.hooks.run('map.arrive', { state, map: run.map }).map((h) => h.result)
        if (out.length > 0) return out
        // 進圖那一刻目標就已經達成（0la-A：接著上一段走，這裡的守衛前面已經打倒了、人就在 ★ 旁邊；或人已經站在要走到的地方）：直接接里程碑，不必再動一步
        // （進圖那一步有事（被看到）時，那一份報告套用之後下面照舊會問）
        if (!state.battle && !contactPending(state, run) && achieved(k, state, run)) return [milestone(k, state)]
        return undefined
      }
      if (run.step === 'done') return report.action === 'commission.finish' ? undefined : [finish(k, state)]
      if (state.battle || run.step !== 'play') return
      // 警戒漲過門檻：接一份帶 pressure 觸發點的報告，導演多擲一次副本內事件（EVENTS 3.1 節）。
      // 先問它，再問目標有沒有達成：讓目標達成的那一份報告（打贏的那一場、走到撤離點那一步被監視器拍到）同時讓警戒跨過門檻時，
      // 這一擲不能被里程碑吃掉（W014）。只回 pressure 這一份：它自己提交之後 report.after 會再看到目標達成，那時接 milestone；
      // 一起回兩份的話，pressure 底下的那一輪已經接過 milestone，後面那一份會再結算一次同一個階段
      const pressure = pressureDraft(k, state, run)
      if (pressure) return [pressure]
      // 「要先動手嗎」還沒選：不先結算（人被指到守衛旁邊、那一格剛好就是目標時，仗還沒決定要不要打；v0.1.7 重驗）
      if (!contactPending(state, run) && achieved(k, state, run)) return [milestone(k, state)]
    })
  },

  warnings: (k: Kernel) => commissionWarnings(k),

  ready(k: Kernel) {
    const problems: string[] = []
    for (const def of k.content.list<CommissionEntry>(KIND)) {
      for (const p of commissionMapProblems(k, def)) problems.push(`${KIND}/${def.id}：${p}`)
      if (k.content.hasKind('district') && !k.content.has('district', def.district)) problems.push(`${KIND}/${def.id}：district ${def.district} 查不到`)
      if (def.defeat_event !== undefined && k.content.hasKind('defeat_event') && !k.content.has('defeat_event', def.defeat_event)) problems.push(`${KIND}/${def.id}：defeat_event ${def.defeat_event} 查不到`)
    }
    if (problems.length > 0) throw new ContentError(problems)
  },
}
