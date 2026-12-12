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
/** auto.count 是 length 時：約每 400 字一張（0ek-E，照 ElondiaRPG 的 autoSceneCount）。 */
export const CHARS_PER_SCENE = 400
/** 交給分鏡的正文最多幾個字（照 ElondiaRPG：每段最多 max(200, 6000 ÷ 段數) 字，多的截短）。 */
export const STORYBOARD_TEXT_MAX = 6000
/** 段落的錨點長度：開頭幾個不是空白的字（照 ElondiaRPG 的 paragraphAnchor）。 */
export const ANCHOR_LENGTH = 24

/** 主角在分鏡裡的 ref。 */
export const PLAYER_REF = 'player'

/** 一個候選人物：ref 是分鏡用的名字（主角是 player，其他人是 actor id）；role 是他為什麼在名單上。 */
export interface CastEntry {
  ref: string
  subject: ImageSubjectRef
  role: 'player' | 'party' | 'target' | 'actor'
}

const splitLines = (text: string): string[] => text.split(/\n+/).map((s) => s.trim()).filter((s) => s !== '')

/**
 * 一段文字分段（0ek-E 抽出來共用：分鏡的編號、錨點、續寫從哪段起、日誌顯示都用這一份）：照換行分，一行一段、空行略過、每段去頭尾空白。
 * ElondiaRPG 以空行分段，是因為它的畫面照空行分段；我們的日誌一行畫一段（LogView 的 prose），插圖的 after 要和玩家看到的段落對得上，
 * 所以照我們的顯示分（dev/adr/0117）。
 */
export function textParagraphs(text: string): string[] {
  return splitLines(text)
}

/** 正文分段（textParagraphs）；沒有正文時用摘要當一段（手動插圖：AI 關著的戰報）。日誌顯示與分鏡用同一份。 */
export function reportParagraphs(r: Report): string[] {
  const text = textParagraphs(r.narration?.text ?? '')
  if (text.length) return text
  return textParagraphs(r.outcome.summary ?? '')
}

/** 段落的錨點（照 ElondiaRPG 的 paragraphAnchor）：開頭 24 個不是空白的字。插圖記著它，正文改過、段落對不上時就知道那張是舊的。 */
export const paragraphAnchor = (p: string): string => [...p.replace(/\s+/g, '')].slice(0, ANCHOR_LENGTH).join('')

/** 插在第 after 段之後（從 1 起）的插圖，現在的段落還對得上嗎（照 ElondiaRPG 的 anchorMatches）。 */
export function anchorMatches(paragraphs: readonly string[], after: number, anchor: string): boolean {
  const p = paragraphs[after - 1]
  return p !== undefined && paragraphAnchor(p) === anchor
}

/** 交給分鏡的正文：每段標上編號（從 1 起），太長的段截短（照 ElondiaRPG 的 numberedParagraphs）。 */
export function numberedParagraphs(paragraphs: readonly string[]): string {
  const per = Math.max(200, Math.floor(STORYBOARD_TEXT_MAX / Math.max(1, paragraphs.length)))
  return paragraphs.map((p, i) => `[${i + 1}] ${p.length > per ? `${p.slice(0, per)}……` : p}`).join('\n')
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

/**
 * 一則插圖最多幾張（0ek-E，照 ElondiaRPG 的 SCENE_COUNTS 與 autoSceneCount）：設定的 1～4 是上限（AI 在上限內挑）；
 * length 是約每 400 字一張（四捨五入），夾在 1～4、不超過段數。
 */
export function autoCount(settings: ImageSettings, r: Report): number {
  const paragraphs = reportParagraphs(r)
  if (settings.auto.count !== 'length') return Math.max(1, Math.min(AUTO_SCENES_MAX, settings.auto.count))
  const len = paragraphs.join('').length
  return Math.max(1, Math.min(AUTO_SCENES_MAX, Math.max(1, paragraphs.length), Math.round(len / CHARS_PER_SCENE)))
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
