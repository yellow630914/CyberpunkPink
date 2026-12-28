// L6 功能：內海戰鬥的行動表、同步檔位、干擾與破損（CYBERSPACE 6.1～6.5 節；dev/adr/0018 第一節；工單 M3-netcombat）。
// 戰鬥的引擎在核心（現實與內海共用）；這個功能註冊內海那一組行動（modes: ['net']）與它們用到的掛點、修正、效果：
//
//   行動   net_attack、net_melee（內環）；net_refill、net_swap、net_script（中環）；net_hit_wall、net_watch（外環）；net_shift（換檔）；
//          net_tool:<構裝 id>（每個裝著、不是被動的工具構裝各一個；內容載入之後註冊）；釘住 net_pin、拔線 net_jack_out、投降 net_surrender（out.ts）。管理行動九種 adm_wall、adm_breach、adm_cut、adm_seize、adm_crack、adm_wipe、adm_mark，加上裝著的程式才有的 adm_rewrite、adm_scramble（admin.ts）。
//   單位   unit.ready：unit.ext.net = { sync, sync_max, broken }（已經有的欄位不蓋）與標籤 sync:<檔>；會換檔的敵人寫 ext.net.shift（N25）
//   修正   同步檔位（命中與檢定、受到的感載、每回合行動點、管理行動次數）、構裝的進階與終極 mods、破損與干擾造成的數字
//   效果   net.jam、net.break、net.fix、net.sync、net.ram、net.pin、net.tether、net.trace、net.crack、net.admin_spend
//   追蹤度 戰鬥裡的追蹤度、增援、定位、扣線與倒下的後果在 out.ts（只認 battle.field.trace 這個數字；規則表的 trace、burn_minutes）
//   規則   內容種類 netcombat_rule（id: default；refill、各行動的行動點、干擾對防火牆的倍率、換檔的次數與會換檔的敵人的分界；可以被後載入的包取代）
//   僵局   全隊的武器構裝都破損、又沒有腳本時，只提醒一次、不自動投降（stalemate.ts；0lh-C）
//   狀態   jam_weapon、jam_defense、jam_tool（規則表 battle_status 要有，各一回合；正式的由 M3-data-rules 寫）
// 掛點  audience：群眾（圍觀、召集）在場時，場上的人被看著，級距 0（audience.ts；M7-tuning-core）
// 讀的：unit.ext.deck.constructs（features/deck 放的）、內容種類 construct 與 item；不 import 別的功能。
// 報告：戰鬥的每一步照常是 combat 報告；結束時重創的（破損又中一次）寫角色的狀況 net_broken 與 actor.ext.net_broken（記是哪幾件，下一場帶進來、不能用）；修好：睡一覺、付錢修（repair.ts 的 netcombat.repair，kind action）、戰鬥裡的 net.fix。
// 對外：netBattleView（給畫面）、DEFAULT_NETCOMBAT_RULES、netcombatRules。

import type { Feature } from '../../core'
import { statusRuleOf } from '../../core'
import { installActions } from './actions'
import { installAdmin } from './admin'
import { installAudience } from './audience'
import { BODY_STATUS, installBody } from './body'
import { constructWarnings, installConstructs } from './construct'
import { installCrowd } from './crowd'
import { installEffects } from './effects'
import { installJam } from './jam'
import { installMarks, markWarnings } from './marks'
import { installOut } from './out'
import { installRepair } from './repair'
import { CONSTRUCT_KIND, JAM_SLOTS, OWNER, RULE_KIND, jamStatus, ruleProblems } from './model'
import type { ConstructInfo } from './model'
import { SYNC_ACTIONS, installSync } from './sync'
import { installStalemate } from './stalemate'
import { registerToolActions } from './tools'

export { DEFAULT_NETCOMBAT_RULES, netcombatRules } from './model'
export { BROKEN_CONDITION, BROKEN_EXT, brokenOf } from './model'
export type { NetActionAp, NetExt, NetcombatRules, RepairRules, TraceRules } from './model'
export { netBattleView } from './view'
export type { NetBattleView, NetGearView, NetUnitView } from './view'
export { breakOne, fixOne, jamUnit } from './jam'
export { REPAIR_FUNCTION, repairBlock, repairDraft, repairHere, repairPrice, repairRows, repairTeam } from './repair'
export type { RepairRow } from './repair'
export { gearBlocks, capIndex, setGear } from './sync'
export { jackOutBlocks, jackOutDc, unplugOf } from './unplug'
export type { UnplugLink } from './unplug'
export { addTrace, pinBlocks, pinDc, pinUnit, traceOf } from './out'
export { ADMIN_NAMES } from './model'
export { BODY_ACTION, BODY_STATUS, bodyBacklash, bodyBlocks, hasBody, isBody, mountBody, refreshBodyBacklash } from './body'
export { DEFAULT_BODY_RULES, bodyRules } from './model'
export { DEFAULT_MARK_RULES, MARK_RULE_KIND, markRules } from './model'
export type { MarkRules } from './model'
export { MARK_BIND, MARK_IDS, MARK_TEASE, NET_UNBIND, isMarkBound, marksOf, tainted } from './marks'
export type { MarkId } from './marks'
export type { BodyRules } from './model'
export type { CrowdRules } from './model'
export { crowdView, crowdOf, isCorporateLace, watchPinBlocks } from './crowdstate'
export type { CrowdState, CrowdView, RallyState, WatchState } from './crowdstate'
export { endRally, popularityOfUnit, rallyBlocks, startRally, startWatch } from './crowd'
export type { AdminName, AdminNumbers, AdminRules } from './model'
export { BOG_STATUS, adminCalc, adminDc, adminLeft, adminLimit, adminUsed, hasProgram, isAdmin, markOf, spendAdmin } from './admin'

export const netcombatFeature: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    installActions(k)
    for (const def of SYNC_ACTIONS) k.battle.action(def)
    installSync(k)
    installJam(k)
    // 全隊的武器構裝都破損、也沒有別的辦法還手：只提醒一次、不自動投降（0lh-C）
    installStalemate(k)
    installConstructs(k)
    installEffects(k)
    installOut(k)
    installCrowd(k)
    // 群眾讓場上的人被看著：回答核心的掛點 audience（M7-tuning-core；LEWD_SYSTEM 第 4 節第 1 條）
    installAudience(k)
    installAdmin(k)
    installRepair(k)
    installBody(k)
    // 碎片的六個效果記號（縛、灌、挑、疊、範、染）與解開束縛的行動 net.unbind、規則表 mark_rule（M6-evergleam-foes）
    installMarks(k)
  },
  ready(k) {
    registerToolActions(k)
    // 干擾的武器要有三個停用的狀態：資料沒有就在載入時說清楚，不要等到戰鬥中才丟錯
    if (k.content.hasKind(CONSTRUCT_KIND)) {
      const jam = k.content.list<ConstructInfo>(CONSTRUCT_KIND).find((e) => e.class === 'weapon' && e.type === 'jam')
      const missing = jam ? JAM_SLOTS.map(jamStatus).filter((id) => !statusRuleOf(k.content, id)) : []
      if (jam && missing.length) throw new Error(`構裝「${jam.id}」是干擾的武器，規則表（battle_status）要有 ${missing.join('、')} 這幾個狀態`)
      // 構裝體的 no_move 特性要有狀態 body_heavy（不能換位）
      const heavy = k.content.list<ConstructInfo & { traits?: unknown }>(CONSTRUCT_KIND).find((e) => e.class === 'body' && Array.isArray(e.traits) && e.traits.includes('no_move'))
      if (heavy && !statusRuleOf(k.content, BODY_STATUS)) throw new Error(`構裝體「${heavy.id}」有 no_move 特性，規則表（battle_status）要有 ${BODY_STATUS} 這個狀態（no_move: true、until: battle_end）`)
    }
  },
  // 資料檢查的警告（不擋載入）：敵人的構裝帶了記號、但沒有對應的戰鬥狀態
  warnings(k) {
    return [...markWarnings(k), ...constructWarnings(k)]
  },
}
