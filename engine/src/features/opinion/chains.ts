// L6 opinion 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.11 節）。
//   路由：opinion.* → pr_round（每一步：不寫正文、不算一樓）；opinion.end → pr_end（結束：算關係、寫正文）；
//         opinion.concede／bribe／accept／outsource 寫了 when：只有「這一份收掉戰役」才是 pr_end，沒收掉落回 opinion.* 的 pr_round。
//   掛點 relate.cast：報告是 pr_end 那幾種時，這一場的對手 w.foe.id 是狀態裡的角色就回 [w.foe.id]（大多數對手是內容裡的一筆，不是角色，就不回答）。
// 暫定（M7-chains-a 第四節）：「這一份收掉戰役」＝草稿的變更裡有一筆 { op: 'opinion.war', war: null }（closeDraft 交的草稿都帶；
//   認輸、收買的回應、接受結果、外包在還要三選一（lost_choice）、對手還沒收手時戰役留著，就不是結束）。這一條只讀草稿的變更，不讀狀態。
// 已知的缺口（回報給架構師）：opinion.visit（找上門）在單人戰役被帶走時也是 closeDraft 收掉戰役，但不在工單的路由表裡，照 opinion.* 走 pr_round。
// 外包沒有棋盤（狀態裡沒有戰役），relate.cast 讀不到對手：不回答。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { ACCEPT_ACTION, BRIBE_ACTION, CONCEDE_ACTION, END_ACTION, OUTSOURCE_ACTION, WAR_OP, readWar } from './model'

/** 這一份草稿把戰役收掉了（變更裡有一筆清掉戰役的 opinion.war）。 */
export function closesWar(_state: GameState, draft: ReportDraft): boolean {
  return draft.changes.some((c: Change) => (c as { op: string }).op === WAR_OP && (c as { war?: unknown }).war === null)
}

/** 結束的那幾種報告：opinion.end 一定是結束，其餘四種要 when 判斷。 */
const END_LIKE: readonly string[] = [END_ACTION, CONCEDE_ACTION, BRIBE_ACTION, ACCEPT_ACTION, OUTSOURCE_ACTION]

export function installChains(k: Kernel, owner: string): void {
  // 完整的優先於前綴：opinion.end 與四個要判斷的先登記，其餘落到 opinion.*
  k.chainRoutes.route({ action: END_ACTION, chain: 'pr_end', owner })
  for (const action of [CONCEDE_ACTION, BRIBE_ACTION, ACCEPT_ACTION, OUTSOURCE_ACTION]) k.chainRoutes.route({ action, chain: 'pr_end', owner, when: closesWar })
  k.chainRoutes.route({ action: 'opinion.*', chain: 'pr_round', owner })

  k.hooks.on('relate.cast', owner, (q) => {
    if (!END_LIKE.includes(q.action)) return undefined
    const w = readWar(q.state)
    if (!w) return undefined
    return q.state.actors[w.foe.id] ? [w.foe.id] : undefined
  })
}
