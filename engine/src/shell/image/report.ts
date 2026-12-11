// L7 外殼：紀錄插圖要的那幾樣（PROMPTS 10.2、10.3 節）：分段的正文、候選人物、評級的上限、自動的張數、報告的戳記。

import type { GameState, ImageSubjectRef, Report } from '../../core/types'
import { hash32 } from '../../core/util/rng'
import type { ImageRoute } from './hub'
import type { ImageSettings } from './settings'
import type { ImageRating } from './types'
import { IMAGE_RATINGS } from './types'

/** 一張插圖最多幾個人入鏡。 */
export const SCENE_CHARS_MAX = 4
/** 一次的插圖最多幾張：手動 6、自動 4。 */
export const MANUAL_SCENES_MAX = 6
export const AUTO_SCENES_MAX = 4
/** auto.count 是 length 時：每 600 字一張。 */
export const CHARS_PER_SCENE = 600

/** 主角在分鏡裡的 ref。 */
export const PLAYER_REF = 'player'

/** 一個候選人物：ref 是分鏡用的名字（主角是 player，其他人是 actor id）；role 是他為什麼在名單上。 */
export interface CastEntry {
  ref: string
  subject: ImageSubjectRef
  role: 'player' | 'party' | 'target' | 'actor'
}

const splitLines = (text: string): string[] => text.split(/\n+/).map((s) => s.trim()).filter((s) => s !== '')

/** 正文分段：narration.text 照換行分（空行與只有空白的行略過）；沒有正文時用摘要當一段（手動插圖：AI 關著的戰報）。 */
export function reportParagraphs(r: Report): string[] {
  const text = splitLines(r.narration?.text ?? '')
  if (text.length) return text
  return splitLines(r.outcome.summary ?? '')
}

/** 這份報告有沒有正文（自動插圖只看有正文的報告）。 */
export const hasProse = (r: Report): boolean => splitLines(r.narration?.text ?? '').length > 0

/** 候選人物：主角、報告的隊伍、行動的對象、做事的人（不重複；主角排第一）。 */
export function reportCast(state: GameState, r: Report): CastEntry[] {
  const out: CastEntry[] = []
  const seen = new Set<string>()
  const add = (id: string | null | undefined, role: CastEntry['role']): void => {
    if (!id || seen.has(id)) return
    seen.add(id)
    if (id === state.pc) out.push({ ref: PLAYER_REF, subject: { kind: 'player', id }, role: 'player' })
    else out.push({ ref: id, subject: { kind: 'npc', id }, role })
  }
  add(state.pc, 'player')
  for (const p of r.party) add(p.id, 'party')
  add(r.args?.target, 'target')
  add(r.actor, 'actor')
  return out
}

/** 評級的上限：成人的紀錄 explicit，其餘 general（Q28 暫定：報告沒有 adult_soft 的記號）。 */
export const ratingCap = (r: Report): ImageRating => (r.adult === true ? 'explicit' : 'general')
/** 一則紀錄的插圖走哪一條生圖路由：成人的紀錄整則走成人路由（照 ElondiaRPG，K2；不照每一張的評級分開走）。 */
export const reportRoute = (r: Pick<Report, 'adult'>): ImageRoute => (r.adult === true ? 'adult' : 'general')
export const ratingRank = (r: ImageRating): number => IMAGE_RATINGS.indexOf(r)

/** 自動插圖一次幾張：1～4，或照正文長度（每 600 字一張，最多 4）。 */
export function autoCount(settings: ImageSettings, r: Report): number {
  if (settings.auto.count !== 'length') return Math.max(1, Math.min(AUTO_SCENES_MAX, settings.auto.count))
  const len = splitLines(r.narration?.text ?? '').join('').length
  return Math.max(1, Math.min(AUTO_SCENES_MAX, Math.ceil(len / CHARS_PER_SCENE)))
}

/**
 * 報告的戳記（插圖的鍵帶它）：time.start、time.end、action、input、chain 的雜湊。回退之後報告的 id 會重用，靠它分辨；
 * 正文被背景重寫（text.fill）不改它。
 */
export function reportStamp(r: Pick<Report, 'time' | 'action' | 'input' | 'chain'>): string {
  const t = (x: { day: number; hour: number; minute: number }): string => `${x.day}.${x.hour}.${x.minute}`
  return (hash32(t(r.time.start), t(r.time.end), r.action ?? '', r.input ?? '', r.chain ?? '') >>> 0).toString(36)
}

/** 找報告（state.reports 裡的；被收回的也找得到，呼叫的人自己看 retracted）。 */
export const findReport = (state: GameState, id: string): Report | undefined => state.reports.find((r) => r.id === id)
