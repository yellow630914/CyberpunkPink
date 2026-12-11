// L6 委託：任務線內嵌的委託（沒有中間人）的報酬、預付與尾款（0ia；COMMISSION_TEMPLATES「報酬的公式」；LIFE 第 9 節「先付三成」）。
//
// 中間人的委託由 fixer 談報酬、入帳（pay.ts 在 fixer 裡），這裡一律不碰（origin.by 是 fixer 的不在這裡算）。
// 任務線（origin.by 是 quest）開出來的委託沒有中間人也沒有談判：報酬照公式算，接下時付預付，做完付尾款，錢走引擎的效果 cash。
//   報酬 = 基準[等級] × 規模係數 × 類型係數（四捨五入到十位）；附帶條件的加減這一版不算（任務線的委託沒有附帶條件）。
//   評價（COMMISSIONS 2.3 節的 S +20%、A +10%、C −10% 是中間人那一套）：任務線的委託預設不看評價（quest_pay.rating_bonus 全是 0，使用者 2026-12-11）；規則有不為 0 的才加減在尾款上（預付照基本的報酬算，已經付出去了；0i8）。
//   預付 = 報酬 × 預付比例（預設三成；任務線開委託時在 setup.terms.advance_pct 帶，例如談判成功的四成），四捨五入到整數；尾款 = 報酬（含評價）− 預付。
//   接下那一刻就付預付（進副本那一份報告），不退：撤退回到進副本之前會連預付一起回去（回到快照），做完付尾款；失敗不補尾款、預付也不收回（LIFE 第 9 節「不退」）。
// 街頭信譽（0ig、使用者 2026-12-11）：沒有中間人，就沒有 fixer 的 rep_same／rep_higher 那一套；評價照 quest_pay.rating_rep 給（預設 S +1，其餘 0），報酬照舊不看評價。
// 基準、係數、預付比例與評價加成都在資料 commission_rule/default 的 quest_pay（0i8）；下面的常數是內建的預設（測試與沒有資料時用）。

import type { Change } from '../../core'
import { formatMoney, isRecord } from '../../core'
import type { CommissionRules, QuestPayRules, Run } from './model'
import { DEFAULT_COMMISSION_RULES, gradeOf } from './model'

const DEFAULT = DEFAULT_COMMISSION_RULES.quest_pay
/** 基準（個人報酬，I～V 級；COMMISSION_TEMPLATES「報酬的公式」）的預設 */
export const PAY_BASE: Record<number, number> = DEFAULT.base
/** 規模係數的預設 */
export const PAY_SCALE: Record<string, number> = DEFAULT.scale
/** 類型係數的預設（每一型的「報酬」那一行；造勢／洗白取造勢的 0.9）。沒列的類型是 1.0 */
export const PAY_TYPE: Record<string, number> = DEFAULT.type
/** 預付的預設比例（LIFE 第 9 節：先付三成） */
export const DEFAULT_ADVANCE_PCT = DEFAULT.advance_pct

export interface QuestPay {
  /** 報酬（C$；基本的，不含評價） */
  reward: number
  /** 預付比例（%）與金額 */
  pct: number
  advance: number
  /** 尾款（沒有評價時是報酬減預付；結算時含評價的加減） */
  balance: number
  /** 結算時才有：評價、加成的比例、含評價的報酬 */
  rating?: string
  bonus?: number
  total?: number
  /** 接案前的預覽才有：評價對尾款的加減（規則裡有不為 0 的才有；預設不看評價就沒有這個鍵） */
  rating_bonus?: Record<string, number>
}

type PayRun = Pick<Run, 'def' | 'origin' | 'setup'>
type PayRules = Pick<CommissionRules, 'quest_pay'> | QuestPayRules | undefined

const rulesOf = (r: PayRules): QuestPayRules => (r === undefined ? DEFAULT : 'quest_pay' in r ? r.quest_pay : r)

/** 規則裡評價對任務線委託尾款的加減（不為 0 的才列）；全是 0（預設，使用者 2026-12-11）是 undefined：畫面不寫「看評價加減」。0ik① */
export function questBonusOf(rules?: PayRules): Record<string, number> | undefined {
  const b = rulesOf(rules).rating_bonus as Record<string, number>
  const out = Object.fromEntries(Object.entries(b).filter(([, v]) => typeof v === 'number' && v !== 0))
  return Object.keys(out).length > 0 ? out : undefined
}

/** 任務線開出來的委託才有這一套（沒有中間人）。沒有就是 null。rules 沒給用內建的預設。 */
export function questPayOf(run: PayRun, rules?: PayRules): QuestPay | null {
  if (run.origin.by !== 'quest') return null
  const q = rulesOf(rules)
  const grade = gradeOf(run.def.grade)
  const base = grade !== undefined ? q.base[grade] : undefined
  const scale = q.scale[run.def.scale]
  if (base === undefined || scale === undefined) return null
  const coef = q.type[run.def.kind] ?? 1
  const reward = Math.round((base * scale * coef) / 10) * 10
  const terms = run.setup.terms
  const raw = isRecord(terms) ? terms.advance_pct : undefined
  const pct = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : q.advance_pct
  const advance = Math.round((reward * pct) / 100)
  return { reward, pct, advance, balance: reward - advance }
}

/** 付一筆現金：引擎自己算的數字，直接寫變更（和中間人入帳一樣；不走效果的預算，效果的預算是給 AI 與事件夾值用的）。 */
function cashOf(amount: number): Change[] {
  return amount > 0 ? [{ op: 'cash', delta: amount }] : []
}

/** 接下時付預付：變更接在進副本那份報告上，句子寫進結果行。不是任務線的、預付是 0 的是空的。 */
export function advanceOf(run: PayRun, rules?: PayRules): { changes: Change[]; lines: string[] } {
  const pay = questPayOf(run, rules)
  if (!pay || pay.advance <= 0) return { changes: [], lines: [] }
  return { changes: cashOf(pay.advance), lines: [`報酬 ${formatMoney(pay.reward)}：預付 ${pay.pct}%，${formatMoney(pay.advance)} 已到手。`] }
}

/** 接案前的預覽（畫面「報酬 C$X：預付 N%（C$Y），尾款 C$Z」）：不是任務線的、算不出來的是 null。 */
export function previewPayOf(run: PayRun, rules?: PayRules): QuestPay | null {
  return questPayOf(run, rules)
}

/** 做完付尾款：變更、句子與放進 result 的數字。評價照 quest_pay.rating_bonus 加減（預付不退、尾款不會是負的）。不是任務線的是 null。 */
export function balanceOf(run: PayRun, rules?: PayRules, rating?: string): { changes: Change[]; lines: string[]; info: QuestPay } | null {
  const pay = questPayOf(run, rules)
  if (!pay) return null
  const q = rulesOf(rules)
  const bonus = rating !== undefined ? (q.rating_bonus as Record<string, number>)[rating] ?? 0 : 0
  const total = Math.max(pay.advance, Math.round((pay.reward * (1 + bonus)) / 10) * 10)
  const balance = total - pay.advance
  const info: QuestPay = rating !== undefined ? { ...pay, balance, rating, bonus, total } : pay
  const how = bonus !== 0 ? `（評價 ${rating} ${bonus > 0 ? '+' : '−'}${Math.round(Math.abs(bonus) * 100)}%）` : ''
  const line = pay.advance > 0
    ? `報酬 ${formatMoney(total)}${how}：預付 ${formatMoney(pay.advance)} 接下時已付，尾款 ${formatMoney(balance)} 入帳。`
    : `報酬 ${formatMoney(total)}${how} 入帳。`
  return { changes: cashOf(balance), lines: [line], info }
}

/** 任務線的委託做完，這個評價給的街頭信譽（整數；不是任務線的、沒有評價的是 0）。預設 S +1。 */
export function questRepOf(run: PayRun, rules: PayRules, rating: string): number {
  if (run.origin.by !== 'quest') return 0
  const n = (rulesOf(rules).rating_rep as Record<string, number>)[rating]
  return typeof n === 'number' && Number.isSafeInteger(n) ? n : 0
}

/** 結算頁寫的一句：任務線的委託（自己接的，沒有中間人抽成），報酬看不看評價、街頭信譽只有哪幾級評價才給（照規則，不寫死 S）。不是任務線的是 null。 */
export function questNoteOf(run: PayRun, rules?: PayRules): string | null {
  if (run.origin.by !== 'quest') return null
  const q = rulesOf(rules)
  const pays = (Object.values(q.rating_bonus) as number[]).every((v) => v === 0) ? '報酬不看評價' : '報酬照評價加減'
  const reps = (['S', 'A', 'B', 'C'] as const).filter((r) => q.rating_rep[r] !== 0)
  return `這件是任務線的委託：${pays}，${reps.length > 0 ? `街頭信譽只有評價 ${reps.join('、')} 才給` : '也沒有街頭信譽的加減'}。`
}
