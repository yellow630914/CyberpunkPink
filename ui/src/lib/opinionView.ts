import type { Cell, OpinionView, Outcome } from '@engine/src/features/opinion'
import { OPINION_CELLS, OPINION_CELL_NAME, OPINION_SLOTS } from '@engine/src/features/opinion'
import { signed } from './format'

/**
 * 輿論戰畫面的整理（M5-ui-opinion）：只放「怎麼畫」，不放規則。命中、防守、價格、機率、結果都是引擎給的（opinionView、bringOptions、outsourceChance）。
 * 這裡是名字的對照、格子的圖示、風向滑標的位置、結果的標題與顏色、卡牌的種類字。
 */

export const CELLS: readonly Cell[] = OPINION_CELLS
export const CELL_NAME: Record<Cell, string> = OPINION_CELL_NAME
/** 一場的時段名（引擎的 OPINION_SLOTS；第 n 回合是第 n 個）：回合圓點的提示字 */
export const slotName = (round: number): string => OPINION_SLOTS[round - 1] ?? ''

/** 棋盤的三列（圈子、主流、街頭）；萬華鏡在正中央 */
export const ROW_LABEL = ['圈子', '主流', '街頭'] as const

/** 牌的三種顏色 */
export const KIND_NAME: Record<'fuel' | 'line' | 'means', string> = { fuel: '料', line: '說法', means: '手段' }

/** 這一格自己的徽記（沒有人佔的時候用；ART_STYLE 第 5 節的勢力徽記 v1 裡對得上的幾個，其餘不畫） */
const CELL_EMBLEM: Partial<Record<Cell, string>> = { doujin: 'em-doujin', sakura: 'em-hizakura', kaleido: 'em-kaleido', nightingale: 'em-nightingale', whisper: 'em-whisper' }
/** 一格要畫哪個徽記：佔著它的勢力（對手的勢力），沒有就是這一格自己的；你自己沒有勢力，用格子自己的 */
export function emblemOf(cell: Cell, owner: 'you' | 'foe' | null, foeFaction: string | null): string | null {
  if (owner === 'foe' && foeFaction) return `em-${foeFaction}`
  return CELL_EMBLEM[cell] ?? null
}

/** 風向滑標的位置（百分比）：聲量與風向的範圍是引擎規則表的 wind_max；偏你那邊的一半是你的顏色 */
export function windPos(wind: number, windMax: number): number {
  const m = Math.max(1, windMax)
  return Math.max(0, Math.min(100, ((wind + m) / (2 * m)) * 100))
}

/** 一格一點的量條（聲量、編輯點）要畫幾格：至少畫到最大值 */
export const pips = (n: number): number[] => Array.from({ length: Math.max(0, n) }, (_, i) => i)

export const OUTCOME_TITLE: Record<string, string> = { major: '大勝', minor: '小勝', draw: '平手', lost: '敗', captured: '被帶走', bribed: '被收買' }
export const outcomeTitle = (o: string): string => OUTCOME_TITLE[o] ?? o
export const outcomeTone = (o: string): 'win' | 'draw' | 'lose' => (o === 'major' || o === 'minor' ? 'win' : o === 'draw' ? 'draw' : 'lose')
export const isWin = (o: Outcome | string): boolean => o === 'major' || o === 'minor'

/** 結束的方式（報告的 action 或結果的 by） */
export const ENDER_TEXT: Record<string, string> = {
  'opinion.end': '分出勝負', 'opinion.concede': '你認輸了', 'opinion.bribe': '你收下了對手的錢', 'opinion.visit': '對手的人找上門', 'opinion.accept': '你接受了這個結果', 'opinion.outsource': '外包給名冊上的人',
}

/** 這一場的紀錄一行的顏色：自己的步（出牌、用招、佔領）、對手的回合、提醒 */
export function logTone(action: string, tag: string | null): 'me' | 'foe' | 'note' {
  if (action === 'opinion.turn' || tag?.startsWith('opinion.foe')) return 'foe'
  if (action === 'opinion.play' || action === 'opinion.capture' || action === 'opinion.move') return 'me'
  return 'note'
}

/** 回到發起的那一頁：from 沒給時，在副本裡回副本頁，否則回主畫面 */
export const returnTo = (from: string, inCommission: boolean): string => (from && from.startsWith('/') && !from.startsWith('/opinion') ? from : inCommission ? '/commission' : '/')

/** 引擎的 opinionView 在局中的那一支 */
export type ActiveView = Extract<OpinionView, { active: true }>
/** 從引擎的 opinionView 取在局中的那一支（沒有戰役是 null） */
export const activeOf = (v: OpinionView): ActiveView | null => (v.active ? v : null)

export { signed }

/**
 * 開場預覽的「對手那邊的合計」（引擎 faceStartPreview().total 的五個新欄位；M7-engine-C）：一個一句，沒有加減就沒有那一句。
 * 數字與格子都是引擎算好的（後面的蓋前面的）；這裡只寫成字。pr 的 round 是「正的是對手少」。
 */
export function faceTotalLines(
  total: { strength: number; foe_pr_round: number; foe_voice: number; foe_cells: string[]; foe_cost: Record<string, number> },
  actionName: (id: string) => string = (id) => id,
): string[] {
  const out: string[] = []
  if (total.strength !== 0) out.push(`對手強度 ${signed(total.strength)}`)
  if (total.foe_pr_round !== 0) out.push(`對手每回合${total.foe_pr_round > 0 ? '少' : '多'} ${Math.abs(total.foe_pr_round)} 點公關點`)
  if (total.foe_voice !== 0) out.push(`對手的聲量 ${signed(total.foe_voice)}`)
  if (total.foe_cells.length > 0) out.push(`對手開場就佔著${total.foe_cells.map((c) => `「${CELL_NAME[c as Cell] ?? c}」`).join('、')}`)
  for (const [id, n] of Object.entries(total.foe_cost)) out.push(`對手的「${actionName(id)}」花 ${n} 點`)
  return out
}
