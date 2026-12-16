// L6 功能 quest：任務的報告這一次的對象（掛點 relate.cast 的回答；0cn；dev/adr/0091）。
//
// 外殼的寫正文（narrateInputOf）與草稿鏈的算關係都問 relate.cast：回答的人接在 report.people 的後面、從 <bystanders> 排除（AI_TASKS 2.8 節）。
// 任務的報告草稿主角是 actor、party 是空的，不回答時 people 只有主角，任務的對象（例：小麥線的小麥）反而可能被當成路人列進 <bystanders>（待修 Q10）。
// 對象照摘要用的同一份（run.ts 的 targetIds）：任務點掛在人身上的那個人、場景設定列的人（不含主角）、開頭是找人談的那個人或出門找你的人（door 的 start.npc）。
// 只讀草稿的拍（資料慣例：quest.open、quest.act、quest.roll、quest.node 的 data 帶 { quest, node, option 或 branch }，quest.start 帶 { quest }）
// 與接著開的任務點視窗（launch quest 的 setup { quest, node }）；不讀進度，所以結算之後（線已經完成）再問也是同一個答案。
// 這一步開出去的成人場景（launch scene、origin.by quest；0is）：設定裡的人照收，這一場的臨時對象（cast 生成的 $a～$d）只有這裡看得到是誰。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { isRecord } from '../../core'
import { OWNER, questEntry } from './model'
import { compiledNode, findNode } from './nodes'
import { QUEST_ACTIVITY, targetIds } from './run'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 這一份任務的報告草稿的對象（id，去重、照拍的順序）。不是任務的草稿（action 不是 quest. 開頭）、沒有草稿是空的。只讀。 */
export function questCast(k: Kernel, state: GameState, draft: ReportDraft | undefined): string[] {
  if (!draft || typeof draft.action !== 'string' || !draft.action.startsWith('quest.')) return []
  const out: string[] = []
  const add = (id: string): void => { if (!out.includes(id)) out.push(id) }
  const node = (quest: unknown, nodeId: unknown, option: unknown): void => {
    if (!isText(quest)) return
    const entry = questEntry(k, quest)
    if (!entry) return
    if (!isText(nodeId)) {
      // 只有線（開頭那一拍）：開頭是找人談的那個人、出門堵在門口找你的人（door 的 start.npc，選填）
      const s = isRecord(entry.start) ? entry.start : null
      if ((s?.kind === 'npc' || s?.kind === 'door') && isText(s.npc) && s.npc !== state.pc) add(s.npc)
      return
    }
    const raw = findNode(entry, nodeId)
    if (!raw) return
    const c = compiledNode(k, raw)
    const opt = typeof option === 'string' ? c.options.find((o) => o.label === option) ?? null : null
    for (const id of targetIds(state, { entry, c }, opt)) add(id)
  }
  for (const b of draft.timeline) {
    const d = isRecord(b.data) ? b.data : null
    if (d) node(d.quest, d.node, d.option ?? d.branch)
  }
  for (const l of draft.launch ?? []) {
    if (l.kind === QUEST_ACTIVITY && isRecord(l.setup)) node(l.setup.quest, l.setup.node, null)
    // 這一步開出去的成人場景（0is）：設定裡的人已經換成 id（這一場的臨時對象 $a～$d 只有在這裡才看得到是誰）
    if (l.kind === 'scene' && l.origin?.by === OWNER && isRecord(l.setup)) {
      const s = l.setup
      const people = [...(Array.isArray(s.with) ? s.with : []), ...(Array.isArray(s.circles) ? s.circles.flatMap((c: unknown) => (Array.isArray(c) ? c : [])) : [])]
      for (const id of people) if (isText(id) && !id.startsWith('$') && id !== state.pc) add(id)
    }
  }
  return out
}
