// L6 功能：一趟網內的行程（CYBERSPACE 8.1、8.3 節；NETRUNNING 第 3～5 節；UI 第 5 節；dev/adr/0018 第六、七節；dev/work/M3-netrun.md）。
//
// 一種實作、兩種活動（都是 order 50）：face.net（委託副本開的那一段）與 netrun（自己潛進去的一趟）。同一份狀態 state.ext.netrun：
// 開一份生成的地圖、在上面走（站上節點算一個探索回合）、處理遭遇節點（開戰、潛行繞過）、閘門、休息點、登出、結束與交回。
// 第一張（M3-netrun）是本體：入口、鏈路、遭遇、閘門、休息點。第二張（M3-netrun-nodes）加其餘的節點：檔案庫與下載、控制節點、人、陷阱、巡邏、安全點、
// 六種目標（下載、接管、找人、打倒、放東西、帶出來）、探索中的管理行動（破解閘門、擦痕跡）與「帶出去才算數」。
//   nodes.ts（節點上的事）、rounds.ts（探索回合的引擎、巡邏撞上、陷阱）、patrol.ts（路線與位置）、loss.ts（帶出去才算數）、checks.ts（主控、檢定、後門鑰匙）。
// 第三張（M3-netrun-dig）加了自己去挖的一般子網（setup.entry: 'dig'）：dig.ts——設施類型（net_facility）決定層數、詞條（net_affix）、離開之後留著七天（同一個 site 是同一張圖）、
//   再進去追蹤度從一半起算、後門、離開時那家企業的敵對值、被定位之後清後門與多一個雜兵；自己的那一趟每個探索回合算 round_minutes 分鐘；感載在內海不自然消退（基礎 0，M3 修正批）：探索回合只消退衍生數值 net_load_decay（甲板的散熱 deck_cooling、技能、藥……）那麼多。
//
// 接上核心的地方：
//   內容  net_region（區的規則表，overridable；內建 subnet）、netrun_rule（探索的數字，id: default）、net_facility（設施類型）、net_affix（詞條）
//   活動  face.net、netrun（setup 見 start.ts 的 parseSetup；activity.end 的 outcome：done、left、retreat、located；result 帶 trace、peak、rounds、loot、located?、layer）
//   量表  trace（keyed: map；-30～100；AI 與玩家要的效果只在有這個功能的行程進行中時收、夾在 ±20）
//   報告  netrun.enter、.use（result 寫做了哪一件：fight、sneak、sneak_fail、rest、pass、download、plant、loot、seize、talk、hack、crack、cred、wipe、backdoor……）、.descend、.trap、.pressure、.trace、.located、.logout、.end、.expire、
//         .asked（事件要的登出或下一層做不成，result blocked）
//   效果  net_logout、net_descend（ai: false；M6-data-seams，asked.ts）：事件的「拔線」「往下一層」，在這一趟記 asked，報告套用之後由 report.after 接著做
//   觸發點 enter_floor、trace、pressure 的 where 沒寫 faction 時補這一趟的企業（common.ts 的 withFaction；導演把它當代號 $faction）
//   格子  站上節點的探索回合（k.grid.onEnter）、遭遇節點與單向鏈路的放行（passRule）、這一格能做的事（usesOf）
//   戰鬥  k.battle.onEnd：只認 origin.ext.net.run 是這一趟的（贏了節點變地板、追蹤度寫回量表、全員拔線收尾）
//   掛鉤  report.after（門檻、通過、被定位、全員拔線之後的收尾）、activity.end（戰敗被接受：只收掉這一趟，不另外發 activity.end）、time.passed（自己去挖的子網留著過期的清掉）、ai.net（所在的區，給 AI 請求；0cv）
//   掛點  netrun.round、netrun.close（這個功能宣告，之後的區回答）；M4-curtain-fall 加的：netrun.finish_request（別的功能要求以 done 收掉這一趟，簾後館場熱到 0）、
//         netrun.foe_ref（生成時發起的功能蓋在每隻遭遇的敵人 UnitRef 上的欄位：單位來源、等級、文化）；設定多 layer_counts（每一層一份密度）
//         netrun.descend_block（問「現在不能往下一層的原因」，M6-people 寅；永晝園回答帳沒結清：格子上的「往下一層」灰掉、往下一層本身與事件的 net_descend 也擋，不再靠 report.before 丟錯）
// 第六批（M6-netrun-sink）：沉溺區（pressure: sink，sink.ts）、沒有人在追的追蹤度區（pursuit: false）、拔線的檢定與拔線表（unplug.ts）。
//         sink 區不開追蹤度量表（追蹤度的效果與管理行動回「這裡沒有追蹤度。」）；進區、進層、探索回合、每場戰鬥結束、拔線失敗各寫每個人的沉溺；sink.before 回答 mult 與 cap。
// 第七批（M6-trace-scope）：追蹤度只在有追蹤度的一趟（委託的內海段、沉船帶、或 setup.traced；tracedRun，common.ts 的 runRegion 把其餘的 trace 區當成 none）；
//         訊號死角（版面上是休息點那一種格子，ext.net.blind 認它；動作 hide「躲一下」）；用物品降追蹤度（動作 item:<物品 id>，nodes.ts 的 traceItemsOf）；
//         沒有追蹤度的一趟踩警報節點只叫出一隊雜兵巡邏（rounds.ts 的 alarmPatrol）。
// 網內的人（M6-people 寅；dev/adr/0023 P13、不變式 1342）：人節點 p 是一個站在格子上的人（k.grid.peopleOn，walk.ts；nodes.ts 的 personPeople）：
//         id netrun:<層>/<標記>、role net、uses 是交涉與快駭；相鄰（切比雪夫 ≤ NEAR_RANGE）就能做（useNode(id, at) 帶標記 id）；站在標記上不再從格子動作（usesOf）列。
//         區自己處理的 p（region.handled，沉船帶的接縫）不是人，不回答。匿名的人沒有 NPC 資料，不進 npcsHere。
//         深海、永晝園、沉船帶現在沒有具名的人；之後網內有具名的人，回答 k.grid.peopleOn（dev/adr/0023 P13）。
// 對外：netrunView、useNode、nodeUses、freeUses（不在哪一格都能做的：擦痕跡、留後門、用物品降追蹤度）、descend、logout、lossOf、tickRun。
// 第八批（M7-net-gaps；dev/adr/0028）：回答 explore.spend（別的功能花探索回合，uses.ts 的 spendAnswer）；沉溺區的戰鬥帶 origin.ext.net.unplug（戰鬥中拔線的檢定，netcombat 讀）；
//         setup.layer_decay（那一層探索回合感載不消退）、setup.lose（倒下丟東西的範圍）。

import type { Feature, GameState, Kernel } from '../../core'
import { ContentError, NET_TAG, isRecord, toMinutes } from '../../core'
import { onDefeatAccepted, afterReport, peakChange } from './close'
import { runRegion } from './common'
import { installDescribers, netAnswer, regionFieldProblems } from './describe'
import { eventSinkCap } from './eventsink'
import { eventFightPart, onBattleEnd } from './fight'
import { runSinkRule } from './sink'
import { expireDraft } from './dig'
import { ACT_FACE, ACT_NET, AFFIX_KIND, FACILITY_KIND, NET_MAP_KIND, OWNER, REGION_KIND, RULE_KIND, TRACE, affixProblems, facilityProblems, readRun, regionProblems, ruleProblems } from './model'
import { answerNetMove, netMapProblems, netMapReadyProblems } from './fixed'
import { startRun, setupOf } from './start'
import { installWalk } from './walk'
import { spendAnswer } from './uses'
import { registerAsked } from './asked'

export {
  ACT_FACE, ACT_NET, AFFIX_KEYS, AFFIX_KIND, DEFAULT_REGIONS, DEFAULT_RULES, EXT, FACILITY_KIND, NET_MODE, REGION_KIND, RULE_KIND, TRACE, affixFxProblems, affixProblems, encounterAfter, facilityProblems, gradeOf,
  NET_REGION_DESC_FIELDS, netExt, nodeAt, readRun, regionProblems, ruleProblems,
} from './model'
export { NET_MAP_KIND, ROUTE_PREFIX } from './model'
export type { Pressure, SinkRule, SinkRun, UnplugRow } from './model'
export { answerNetMove, buildFixed, fixedBlock, fixedPlan, fixedView, mapOfNet, netMapOf, netMapProblems, netMapReadyProblems, netMapsOf, routeLayerName, withFixed } from './fixed'
export type { FixedPlan, FixedView, NetMapEntry, NetMapFoe, NetMapRoute } from './fixed'
export { isRouteSheet, onRoute, tracedOf } from './common'
export { blindUses, isBlind, personPeople, traceItemsOf } from './nodes'
export type { AffixFx, ArchiveRow, CloseOutcome, CloseReturn, ControlState, DigInfo, Fx, FoeNode, Goal, LayerCounts, LootEntry, NetAffix, NetExt, NetFacility, NetRegion, NetRun, NetrunRules, ObjectiveKind, Patrol, Rank, RunKind, TrapState } from './model'
export { backdoorClears, combineFx, digOwner, expireDraft, expired, hostilityStart, isDigRun, keptOf, rollAffixes } from './dig'
export { BLIND_NAME, DEFAULT_TRAP, OBJECTIVE_KINDS, TRACED_ORIGINS } from './model'
export { countsOf, netrunRules, regionOf } from './rules'
export { LAYER_NAME, layerLabel, layerSpec, parseSetup, startRun } from './start'
export { closeDraft, controlsTaken, logout, logoutBlock } from './close'
export { hasSafePoint, unplugBlock, unplugInfo, unplugPlan } from './unplug'
export { entering as sinkEntering, gain as sinkGain, layerAmount, lockChecks, runSinkRule, sinkRuleOf, unplugDc } from './sink'
export { descend, descendBlock, descendFrom, freeUses, gateBlock, gateDc, gateOpen, nodeUses, tickRun, usesOfMarker, useNode } from './uses'
export { DESCEND_EFFECT as NET_DESCEND_EFFECT, LOGOUT_EFFECT as NET_LOGOUT_EFFECT, askBlock, askedDraft } from './asked'
export { lossOf } from './loss'
export type { EventSinkAnswer } from './eventsink'
export { adjacency, makePatrol, patrolAt, pickRoute, pingpong } from './patrol'
export { GOAL_NAME } from './start'
export { masterTier, mastersOf, keysIn, gatePassIn, spendKey } from './checks'
export { scaleByGrade, isGoalNode } from './nodes'
export { netrunView } from './view'
export type { MarkerView as NetrunMarkerView, NetrunView, NodeRef } from './view'

/**
 * 進行中放行的 doing 前綴（工單 M3-netrun 的驗收條件守著這張清單）：這一趟自己的報告、走格子、戰鬥與戰鬥結束的結算、重來、事件、戰敗的選擇、
 * 成人場景（使用者 2026-11-24：網內放行所有成人場景；戰敗事件開的場景與流竄 AI 的場景都要開得起來）、自由行動。
 * 其餘（交易、休息、接委託……）一律擋下，原因是一句話。
 */
export const NETRUN_ALLOW: readonly string[] = [
  'commit:netrun.', 'grid.', 'commit:grid.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry', 'event.start', 'commit:event.', 'commit:defeat.', 'scene.start', 'commit:scene.', 'chain:free_action',
]

export const netrunFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    k.content.defineKind({ kind: REGION_KIND, owner: OWNER, overridable: true, validate: regionProblems, fieldProblems: regionFieldProblems })
    // 檢定的情境標籤 net（M7-perk-stats；CHARACTER 4.5）：潛網中，主角與隊上的人擲的檢定都在內海
    k.stats.addCheckTags(OWNER, (state, actor) => (readRun(state) && (actor === state.pc || state.party.includes(actor)) ? [NET_TAG] : []))
    installDescribers(k)
    // 網內的地點（掛點 ai.net；0cv）：一趟進行中時所在的區，寫正文與場景層用
    k.hooks.on('ai.net', OWNER, ({ state }) => netAnswer(k, state))
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 自己去挖的子網（M3-netrun-dig）：設施類型（層數與名字）與詞條（封閉的鍵）
    k.content.defineKind({ kind: FACILITY_KIND, owner: OWNER, overridable: true, validate: facilityProblems })
    k.content.defineKind({ kind: AFFIX_KIND, owner: OWNER, overridable: true, validate: affixProblems })
    // 固定子網（M6-net-maps）：手畫的網內地圖，不 overridable
    k.content.defineKind({ kind: NET_MAP_KIND, owner: OWNER, validate: (e) => netMapProblems(k, e as unknown as Record<string, unknown>) })

    // 追蹤度：一座子網一條（鍵是這一趟的地圖實例），往下一層不歸零。AI 與玩家要的效果只在這個功能的行程進行中時收；連動讓這一段的上升減半（trace_half）只管效果進來的量
    k.meters.define({
      kind: TRACE, owner: OWNER, name: '追蹤度', min: -30, max: 100, start: 0, keyed: 'map', cap: { down: 20, up: 20 },
      // 只收這一趟自己的地圖的追蹤度（自己去挖的子網離開後地圖留七天：別座還留著的圖不能被效果改，M3 審查建議 2）
      // 區沒有追蹤度（pressure 是 none：迷宮館這類公開場館）的，AI 給的追蹤度整筆拿掉並提醒（B025；close.ts、fight.ts 也是這個判斷）
      accepts: (state, key) => {
        const run = readRun(state)
        if (!run) return '追蹤度只在潛進網內的一趟裡有。'
        if (key !== run.map) return '追蹤度只能動這一趟的那座網。'
        return runRegion(k, run).pressure === 'trace' ? null : '這裡沒有追蹤度。'
      },
      // 不分來源：沉溺區（與沒有追蹤度的區）裡事件（內建）給的追蹤度也整筆拿掉（B090；dev/adr/0022 F4）。不是這一趟自己的地圖不管（accepts 管別的來源）
      refuse: (state, key) => {
        const run = readRun(state)
        if (!run || key !== run.map) return null
        return runRegion(k, run).pressure === 'trace' ? null : '這裡沒有追蹤度。'
      },
      adjust: (state, _key, delta) => {
        const run = readRun(state)
        if (!run || delta <= 0) return delta
        // 連動減半（不進位，量表照它的規則化成整數）、詞條的 trace_rise 再加減（M7-engine-followups-5 GP10；最少 0）
        const fx = setupOf(run).fx
        const half = fx.trace_half ? delta / 2 : delta
        return fx.trace_rise ? Math.max(0, half + fx.trace_rise) : half
      },
    })

    for (const kind of [ACT_FACE, ACT_NET] as const) {
      k.activity.define({
        kind, owner: OWNER, order: 50,
        active: (state) => {
          const run = readRun(state)
          return run && run.kind === kind ? { id: run.id, label: `網內的行程（${run.region}）` } : null
        },
        allow: [...NETRUN_ALLOW],
        reason: () => '正在網內：只能做網內的事（走格子、處理節點、戰鬥、登出）。要離開就登出，或走到出口。',
        start: (k2, state, setup, origin) => startRun(k2 as Kernel, state, kind, setup, origin),
      })
    }
    // 委託副本是封閉的活動：它開 face.net、這一段的報告都要它放行
    k.activity.allow('commission', 'face.net.start', OWNER)
    k.activity.allow('commission', 'commit:netrun.', OWNER)

    installWalk(k, OWNER)

    // 事件要這一趟做的事（M6-data-seams）：效果 net_logout（拔線登出）、net_descend（往下一層）；ai: false。真正的登出與下一層在 report.after 接著做（asked.ts）
    registerAsked(k)

    // 戰鬥打完：只認這一趟開的戰鬥
    k.battle.onEnd(OWNER, ({ k: kernel, state, battle, outcome }) => onBattleEnd(kernel as Kernel, state, battle, outcome))

    // 沉溺區（pressure: sink）這一趟開的戰鬥：沉溺增量的倍率與單一來源的上限（W56；快感傷害 ×pleasure_mult 進位、一次最多 hit_cap）。
    // 只認 origin.ext.net.run 是這一趟的；戰鬥外的沉溺（進區、進層、探索回合、戰鬥結束、拔線失敗）不經過這個掛點，夾值是 sink.ts 自己做的
    k.battle.on('sink.before', OWNER, ({ run, out }) => {
      const link = run.battle.origin.ext?.net
      const cur = readRun(run.state)
      if (!cur || !isRecord(link) || link.run !== cur.id || link.map !== cur.map) return
      const rule = runSinkRule(k, cur)
      if (!rule) return
      if (rule.pleasure_mult !== 1) out.mul(rule.pleasure_mult)
      out.capAt(rule.hit_cap)
    })

    // 別的功能要花探索回合（掛點 explore.spend；dev/adr/0028 第三節）：和自己的探索回合同一條
    k.hooks.on('explore.spend', OWNER, (q) => spendAnswer(k, q))

    // 戰敗被接受：只把這一趟收掉（關地圖、清狀態），不另外發 activity.end（0018 第十節）
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome, result }) => (kind === 'defeat' && outcome === 'accept' ? onDefeatAccepted(k, state, origin, result) : undefined))

    // 追蹤度升高的那一步順便記 peak（併進這份報告的變更，不另發 netrun.trace 報告）；
    // 沉溺區裡事件給的沉溺夾在 hit_cap（B092；eventsink.ts，海況的加量問 netrun.event_sink）
    k.hooks.on('report.before', OWNER, ({ state, draft }) => {
      const peak = peakChange(k, state, draft)
      const cap = eventSinkCap(k, state, draft)
      if (!cap) return peak
      return { changes: [...(peak ?? []), ...cap.changes], lines: cap.lines }
    })

    // 一份報告套用之後：門檻、通過、被定位、全員拔線之後的收尾
    k.hooks.on('report.after', OWNER, ({ state, report }) => afterReport(k, state, report))

    // 導演宣告的掛點：事件的 move { net: <固定子網 id> }（只認名字與格式，不 import director；W101、W111）
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onHook('director.move', OWNER, (({ move }: { move: Record<string, unknown> }) => answerNetMove(k, move)) as never)
    // 事件的 fight 指示在網內開打：網內戰（dev/adr/0022 F5；fight.ts）
    onHook('director.fight', OWNER, (({ state, event }: { state: GameState; event: string }) => {
      const part = eventFightPart(k, state, event)
      return part ? { setup: part } : undefined
    }) as never)

    // 時間過了：自己去挖的子網留著超過 keep_days 天的清掉（下次再進去重新生成）
    k.hooks.on('time.passed', OWNER, ({ state, to }) => {
      const last = state.reports[state.reports.length - 1]
      if (!last || last.rewind) return undefined
      const d = expireDraft(k, state, toMinutes(to))
      return d ? [d] : undefined
    })
  },

  // 載入之後的檢查：固定子網（net_map）查別的內容（區、地圖、群落、敵人的單位來源）
  ready(kernel) {
    const problems = netMapReadyProblems(kernel as Kernel)
    if (problems.length) throw new ContentError(problems)
  },

}

