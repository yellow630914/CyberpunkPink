import { fromMinutes } from '@engine/src'
import type { AngleGroup, CardKind, Fresh, MediaMark, MediaType } from '@engine/src/features/media'
import { pct } from './format'

/**
 * 素材與剪片的畫面用字與排序（M5-ui-media）：只有顯示的名字、顏色與排列，沒有規則——品質、三個數字、次數、價錢、風險、能不能剪都讀引擎（stores/engine.ts 的 media）。
 */

/** 類型的色塊（用設計代幣，不寫色碼） */
export const TYPE_COLOR: Record<MediaType, string> = {
  battle: 'var(--hp)', scandal: 'var(--ap)', crime: 'var(--warn)', intimate: 'var(--a)', celebrity: 'var(--ep)', daily: 'var(--ram)',
}

/** 紀錄與素材上的記號（引擎的 Mark）顯示的字；沒列到的記號不顯示 */
export const MARK_NAME: Partial<Record<MediaMark, string>> = {
  live: '直播', lost: '輸了或撤退的畫面', adult: '成人', hq: '畫面清楚', crit: '要害', boss: '首領', celebrity: '名人', cut_short: '只錄到一半',
}
/** 要顯示成小標的記號（「畫面裡有你」另外顯示，不在這裡） */
export const shownMarks = (marks: readonly MediaMark[]): MediaMark[] => marks.filter((m) => m !== 'self' && MARK_NAME[m] !== undefined)

export const SELF_TEXT = '畫面裡有你'

/** 剪輯角度的三組（引擎的 group） */
export const GROUP_NAME: Record<AngleGroup, string> = { neutral: '中性', positive: '正面', dispute: '爭議' }
export const GROUP_ORDER: AngleGroup[] = ['neutral', 'positive', 'dispute']
/** 進輿論戰是哪一種牌（引擎的 card）；null 是不能當牌 */
export const CARD_NAME: Record<CardKind, string> = { line: '說法', fuel: '料', decoy: '燃料（轉移焦點）' }
export const cardName = (c: CardKind | null | undefined): string => (c ? CARD_NAME[c] : '不能當牌')

export const FRESH_NAME: Record<Fresh, string> = { new: '新鮮', ok: '尚可', old: '舊貨' }
export const REAL_NAME = { real: '真的', edited: '剪過的', forged: '偽造的' } as const

/** 使用次數的格子：用掉的是 false（變淡）。max 是引擎的規則表給的次數上限 */
export function useCells(uses: number, max: number): boolean[] {
  const n = Math.max(max, uses, 1)
  return Array.from({ length: n }, (_, i) => i < uses)
}

/** 紀錄是哪一天（引擎記的是總分鐘） */
export const dayOf = (at: number): number => fromMinutes(at).day
/** 紀錄的時間「第 N 天 HH:MM」（0hj：原本只寫天，後面空著） */
export const atText = (at: number): string => { const t = fromMinutes(at); return `第 ${t.day} 天 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}` }

/** 次數是 0 的排在最後，其餘照引擎給的順序（穩定排序） */
export function spentLast<T extends { spent: boolean }>(list: readonly T[]): T[] {
  return [...list.filter((x) => !x.spent), ...list.filter((x) => x.spent)]
}

/** 玩家打的字照「字」算（和引擎一樣用 Array.from，表情符號算一個字；不 trim） */
export const textCount = (s: string): number => Array.from(s).length

/** 紀錄的來源種類（引擎 RecordRow.source.kind）的顯示名字；沒有登記的種類原樣顯示 */
export const SOURCE_NAME: Record<string, string> = { battle: '戰鬥', scene: '場景', event: '事件', stage: '階段', 'stage:net': '內海階段', live: '直播', quest: '任務' }
export const sourceName = (kind: string): string => SOURCE_NAME[kind] ?? kind

/** 預覽裡的加成項：多機位是引擎給的那一項的名字 */
export const MULTI_ANGLE = '多機位'

/** 0～1 的機率顯示成百分比（引擎給的 chance；這裡只換寫法） */

export { pct }
