// L6 opinion 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.11 節）。
//   路由：opinion.* → pr_round（每一步：不寫正文、不算一樓）；opinion.end → pr_end（結束：算關係、寫正文）；
//         opinion.concede／bribe／accept／outsource 寫了 when：只有「這一份收掉戰役」才是 pr_end，沒收掉落回 opinion.* 的 pr_round。
//   掛點 relate.cast：報告是 pr_end 那幾種時，這一場的對手 w.foe.id 是狀態裡的角色就回 [w.foe.id]（大多數對手是內容裡的一筆，不是角色，就不回答）。
// 暫定（M7-chains-a 第四節）：「這一份收掉戰役」＝草稿的變更裡有一筆 { op: 'opinion.war', war: null }（closeDraft 交的草稿都帶；
//   認輸、收買的回應、接受結果、外包在還要三選一（lost_choice）、對手還沒收手時戰役留著，就不是結束）。這一條只讀草稿的變更，不讀狀態。
// M7-media-followups DG：opinion.visit（找上門被帶走）收掉戰役時也算 pr_end，when 是「這一份收掉戰役，而且沒有帶戰敗入口的 launch」：
//   世界裡有戰敗入口（defeat.entry）時被帶走會帶 launch，接下來戰敗事件的開頭由散文槽 defeat_cliffhanger 寫（AI_TASKS 3.12 第 2 步），
//   pr_end 也替這一份寫正文就會寫兩次「被帶走」；外殼沒有「算關係、不寫正文」的草稿鏈，所以那一份仍走 pr_round（關係由戰敗事件的選項那一步算）。
//   沒有戰敗入口的世界（交回 lost、captured，沒有 launch）才走 pr_end。要做到「鏈上不寫正文但照樣算關係」，外殼要多一條 relate: true、text: false 的鏈。
// M7-media-followups DH：外包沒有棋盤（狀態裡沒有戰役），對手的 id 由外包那一拍（opinion.outsource）的 data.foe 帶，relate.cast 讀草稿。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { isRecord } from '../../core'
import { ACCEPT_ACTION, BRIBE_ACTION, CONCEDE_ACTION, DEFEAT_ENTRY, END_ACTION, OUTSOURCE_ACTION, VISIT_ACTION, WAR_OP, readWar } from './model'

/** 這一份草稿把戰役收掉了（變更裡有一筆清掉戰役的 opinion.war）。 */
export function closesWar(_state: GameState, draft: ReportDraft): boolean {
  return draft.changes.some((c: Change) => (c as { op: string }).op === WAR_OP && (c as { war?: unknown }).war === null)
}

/** 被帶走收掉戰役、而且不帶戰敗入口的 launch（帶的那一份由戰敗事件的散文槽寫開頭，這裡不再寫正文）。 */
export const closesWarWithoutDefeat = (state: GameState, draft: ReportDraft): boolean =>
  closesWar(state, draft) && !(draft.launch ?? []).some((l) => l.kind === DEFEAT_ENTRY)

/** 結束的那幾種報告：opinion.end 一定是結束，其餘幾種要 when 判斷。 */
const END_LIKE: readonly string[] = [END_ACTION, CONCEDE_ACTION, BRIBE_ACTION, ACCEPT_ACTION, OUTSOURCE_ACTION, VISIT_ACTION]

/** 外包那一拍帶的對手 id（沒有棋盤時算關係用）。 */
export function outsourcedFoe(draft: Pick<ReportDraft, 'timeline'> | undefined): string | undefined {
  const d = draft?.timeline.find((b) => b.tag === OUTSOURCE_ACTION)?.data
  return isRecord(d) && typeof d.foe === 'string' && d.foe !== '' ? d.foe : undefined
}

export function installChains(k: Kernel, owner: string): void {
  // 完整的優先於前綴：opinion.end 與四個要判斷的先登記，其餘落到 opinion.*
  k.chainRoutes.route({ action: END_ACTION, chain: 'pr_end', owner })
  for (const action of [CONCEDE_ACTION, BRIBE_ACTION, ACCEPT_ACTION, OUTSOURCE_ACTION]) k.chainRoutes.route({ action, chain: 'pr_end', owner, when: closesWar })
  k.chainRoutes.route({ action: VISIT_ACTION, chain: 'pr_end', owner, when: closesWarWithoutDefeat })
  k.chainRoutes.route({ action: 'opinion.*', chain: 'pr_round', owner })

  k.hooks.on('relate.cast', owner, (q) => {
    if (!END_LIKE.includes(q.action)) return undefined
    // 找上門：只有收掉戰役的那一份才算結束（擋住、牽制不是）
    if (q.action === VISIT_ACTION && q.draft && !closesWar(q.state, q.draft)) return undefined
    const w = readWar(q.state)
    // 外包結束沒有戰役（狀態裡沒有棋盤）：對手 id 在外包那一拍的 data.foe
    const foe = w ? w.foe.id : outsourcedFoe(q.draft)
    return foe !== undefined && q.state.actors[foe] ? [foe] : undefined
  })
}
