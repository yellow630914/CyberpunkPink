// L7 外殼：一份報告（或草稿）寫的是哪一條任務線、對象是誰（v0.1.7 B1、B9）。寫正文的 <continuity>（上一段帶不帶、標誰）與重寫、續寫的世界書用。
// 只讀報告本身的資料，不看現在的進度：過去的報告再問也是同一個答案。

import type { Kernel } from '../../core/kernel'
import type { ActorId, GameState, Report, ReportDraft } from '../../core/types'
import { clone } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'
import { relateCastAnswers } from './freeAction'

/** 一條任務線：quest 是線的 id，start 是這一份就是它的開頭（開頭那一幕或「開始了」）。 */
export interface ReportLine {
  quest: string
  start?: true
  /** 這一份走到了結局 */
  end?: true
  /** 這條線是用傳訊開的（找人談的那一種、人不在旁邊）：對方的 id。只有寫開頭那一份時知道（msgOpener） */
  msg?: ActorId
}

type Told = Pick<ReportDraft, 'action' | 'timeline'>
const STARTS: readonly string[] = ['quest.start', 'quest.intro']
const isQuest = (r: Told): boolean => typeof r.action === 'string' && r.action.startsWith('quest.')

/** 這一份報告寫的是哪一條任務線；不是任務的報告是 undefined。 */
export function lineOfReport(r: Told): ReportLine | undefined {
  if (!isQuest(r)) return undefined
  for (const b of r.timeline ?? []) {
    if (isRecord(b.data) && typeof b.data.quest === 'string' && b.data.quest !== '') return { quest: b.data.quest, ...(STARTS.includes(r.action!) ? { start: true as const } : {}), ...(r.timeline.some((x) => x.tag === 'quest.end') ? { end: true as const } : {}) }
  }
  return undefined
}

/**
 * 找人談開頭的線，這一次是不是用傳訊談的（v0.1.7）：是就回對方的 id。當面談一定要站在他旁邊（條件 npc_near；quest 的 talkQuest），不成立卻開得了頭的只有傳訊；隊友一律當面。
 * state 是套用這一份之前的；過去的報告不能拿來問（人已經走開了）。
 */
export function msgOpener(k: Kernel, state: GameState, d: Told): ActorId | undefined {
  if (d.action !== 'quest.start' || !k.content.hasKind('quest') || !k.conditions.kinds().includes('npc_near')) return undefined
  const via = d.timeline.map((b) => b.data).find((x) => isRecord(x) && x.via === 'npc' && typeof x.quest === 'string')
  if (!isRecord(via)) return undefined
  const start = (k.content.get('quest', via.quest as string) as { start?: unknown } | undefined)?.start
  const npc = isRecord(start) && typeof start.npc === 'string' ? start.npc : undefined
  if (npc === undefined || state.party.includes(npc)) return undefined
  return k.conditions.test({ kind: 'npc_near', npc }, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }) ? undefined : npc
}

/** 任務點那一段的開頭（quest 的 nodeStory：「任務「…」的任務點「…」：…」）。 */
const NODE_HEAD = '」的任務點「'

/** 這條線上一次做的那一步（任務點結算的那一拍，戰鬥與輿論戰接著結算的也算）：第幾份報告、寫著它的那一拍、選了什麼、玩家讀到的那一段。沒有是 undefined。 */
export function lastStepOf(reports: readonly Report[], quest: string): { index: number; node: string; text: string; choice?: string; body?: string } | undefined {
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    const b = r.timeline.find((x) => x.tag === 'quest.node' && isRecord(x.data) && x.data.quest === quest && typeof x.data.node === 'string')
    if (!b) continue
    const choice = r.narration?.story?.find((x) => x.startsWith('你選了「'))
    const head = r.narration?.story?.find((x) => x.startsWith('任務「') && x.includes(NODE_HEAD))
    const cut = head ? head.indexOf('」：', head.indexOf(NODE_HEAD) + NODE_HEAD.length) : -1
    const body = cut >= 0 ? head!.slice(cut + 2) : undefined
    return { index: i, node: (b.data as { node: string }).node, text: b.text, ...(choice ? { choice } : {}), ...(body ? { body } : {}) }
  }
  return undefined
}

/**
 * 一份已經提交的報告的對象：主動行動指定的那個人（args.target），任務的照掛點 relate.cast（它只讀草稿）。
 * 其他種類的回答看的是現在的狀態（開著的事件、進行中的戰役），拿來問過去的報告會答錯，所以不問。主角不算。
 */
export function castOfReport(k: Kernel, state: GameState, r: Report): ActorId[] {
  const target = r.args?.target
  const ids = [...(typeof target === 'string' && target !== '' ? [target] : []), ...(isQuest(r) ? relateCastAnswers(k, { state, action: r.action ?? '', draft: clone(r) as unknown as ReportDraft }) : [])]
  return [...new Set(ids)].filter((id) => id !== state.pc)
}
