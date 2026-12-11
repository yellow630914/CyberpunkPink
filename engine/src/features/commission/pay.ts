// L6 委託：任務線內嵌的委託（沒有中間人）的報酬、預付與尾款（0ia；COMMISSION_TEMPLATES「報酬的公式」；LIFE 第 9 節「先付三成」）。
//
// 中間人的委託由 fixer 談報酬、入帳（pay.ts 在 fixer 裡），這裡一律不碰（origin.by 是 fixer 的不在這裡算）。
// 任務線（origin.by 是 quest）開出來的委託沒有中間人也沒有談判：報酬照公式算，接下時付預付，做完付尾款，錢走引擎的效果 cash。
//   報酬 = 基準[等級] × 規模係數 × 類型係數（四捨五入到十位）；附帶條件的加減與評價的加成這一版不算（任務線的委託沒有附帶條件）。
//   預付 = 報酬 × 預付比例（預設三成；任務線開委託時在 setup.terms.advance_pct 帶，例如談判成功的四成），四捨五入到整數；尾款 = 報酬 − 預付。
//   接下那一刻就付預付（進副本那一份報告），不退：撤退回到進副本之前會連預付一起回去（回到快照），做完付尾款；失敗不補尾款、預付也不收回（LIFE 第 9 節「不退」）。
// 基準與係數是設計書的數字，先寫成常數（暫定，之後可以搬進 commission_rule）。

import type { Change } from '../../core'
import { formatMoney, isRecord } from '../../core'
import type { Run } from './model'
import { gradeOf } from './model'

/** 基準（個人報酬，I～V 級；COMMISSION_TEMPLATES「報酬的公式」） */
export const PAY_BASE: Record<number, number> = { 1: 400, 2: 1200, 3: 4000, 4: 13000, 5: 40000 }
/** 規模係數 */
export const PAY_SCALE: Record<string, number> = { small: 0.6, medium: 1, large: 1.8 }
/** 類型係數（每一型的「報酬」那一行；造勢／洗白取造勢的 0.9）。沒列的類型是 1.0 */
export const PAY_TYPE: Record<string, number> = {
  ct_type_assassinate: 1.2, ct_type_sabotage: 1.0, ct_type_seize: 1.0, ct_type_poach: 1.1, ct_type_escort: 0.9, ct_type_rescue: 0.9, ct_type_collect: 0.8,
  ct_type_honeypot: 1.0, ct_type_entertain: 0.8, ct_type_hunt_drowned: 1.1, ct_type_steal_data: 1.0, ct_type_erase: 1.0, ct_type_tamper: 1.1, ct_type_mind: 1.2,
  ct_type_salvage: 0.7, ct_type_smear: 1.0, ct_type_expose: 0.8, ct_type_firefight: 1.1, ct_type_promote: 0.9,
}
/** 預付的預設比例（LIFE 第 9 節：先付三成） */
export const DEFAULT_ADVANCE_PCT = 30

export interface QuestPay {
  /** 報酬（C$） */
  reward: number
  /** 預付比例（%）與金額 */
  pct: number
  advance: number
  /** 尾款 */
  balance: number
}

/** 任務線開出來的委託才有這一套（沒有中間人）。沒有就是 null。 */
export function questPayOf(run: Pick<Run, 'def' | 'origin' | 'setup'>): QuestPay | null {
  if (run.origin.by !== 'quest') return null
  const grade = gradeOf(run.def.grade)
  const base = grade !== undefined ? PAY_BASE[grade] : undefined
  const scale = PAY_SCALE[run.def.scale]
  if (base === undefined || scale === undefined) return null
  const coef = PAY_TYPE[run.def.kind] ?? 1
  const reward = Math.round((base * scale * coef) / 10) * 10
  const terms = run.setup.terms
  const raw = isRecord(terms) ? terms.advance_pct : undefined
  const pct = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : DEFAULT_ADVANCE_PCT
  const advance = Math.round((reward * pct) / 100)
  return { reward, pct, advance, balance: reward - advance }
}

/** 付一筆現金：引擎自己算的數字，直接寫變更（和中間人入帳一樣；不走效果的預算，效果的預算是給 AI 與事件夾值用的）。 */
function cashOf(amount: number): Change[] {
  return amount > 0 ? [{ op: 'cash', delta: amount }] : []
}

/** 接下時付預付：變更接在進副本那份報告上，句子寫進結果行。不是任務線的、預付是 0 的是空的。 */
export function advanceOf(run: Pick<Run, 'def' | 'origin' | 'setup'>): { changes: Change[]; lines: string[] } {
  const pay = questPayOf(run)
  if (!pay || pay.advance <= 0) return { changes: [], lines: [] }
  return { changes: cashOf(pay.advance), lines: [`報酬 ${formatMoney(pay.reward)}：預付 ${pay.pct}%，${formatMoney(pay.advance)} 已到手。`] }
}

/** 做完付尾款：變更、句子與放進 result 的數字。不是任務線的是 null。 */
export function balanceOf(run: Pick<Run, 'def' | 'origin' | 'setup'>): { changes: Change[]; lines: string[]; info: QuestPay } | null {
  const pay = questPayOf(run)
  if (!pay) return null
  const line = pay.advance > 0 ? `報酬 ${formatMoney(pay.reward)}：預付 ${formatMoney(pay.advance)} 接下時已付，尾款 ${formatMoney(pay.balance)} 入帳。` : `報酬 ${formatMoney(pay.reward)} 入帳。`
  return { changes: cashOf(pay.balance), lines: [line], info: pay }
}
