// 對手行動的條件（dev/adr/0020 V39；DATA 6.3 的 actions[].when 與 once[].when）：封閉的小文法。
//   變數  round（現在第幾回合）、wind（風向，正的偏玩家）、voice（它的聲量）、your_voice（你的聲量）、score_gap（它的分數減你的）、
//         can_capture（它這一刻佔得下的格子有幾格）、hand（你的手牌數）、cred（你的公信力）
//         M7-engine-followups-5 AC5 (a) 多的（WHEN_EXTRA_VARS 與格子、排的變數；算法在 foe.ts 的 whenVars、mods.ts 的 boardVars）：
//         strength、points、releases、foe_cells、your_cells、foe_<格>、you_<格>、foe_row_<排>、you_row_<排>、near_your_start、
//         you_line、you_fuel、you_fake、you_army、you_mute、you_shift、you_apology、you_captured、you_took（你剛結束的這一回合）、
//         you_fake_war、you_army_war（整場）、bribe_refused、hired
//   比較  <、<=、>、>=、==；數字是整數（可以負）
//   接法  用 and 接、用 or 分開（and 先算；沒有括號）；或單獨寫 always
// 不吃別的字：寫壞的字串在內容載入時被擋（opponentProblems），指出是哪一筆的哪一條。算的時候沒給的變數當 0。

import { CELLS, ROWS } from './model'

export const WHEN_VARS = ['round', 'wind', 'voice', 'your_voice', 'score_gap', 'can_capture', 'hand', 'cred'] as const
export type BaseWhenVar = (typeof WHEN_VARS)[number]
/** 多的變數（格子與排的變數另外照 CELLS、ROWS 認） */
export const WHEN_EXTRA_VARS = [
  'strength', 'points', 'releases', 'foe_cells', 'your_cells', 'near_your_start',
  'you_line', 'you_fuel', 'you_fake', 'you_army', 'you_mute', 'you_shift', 'you_apology', 'you_captured', 'you_took',
  'you_fake_war', 'you_army_war', 'bribe_refused', 'hired',
] as const
/** 變數的名字（WHEN_VARS、WHEN_EXTRA_VARS、foe_<格>、you_<格>、foe_row_<排>、you_row_<排>） */
export type WhenVar = string
export const WHEN_OPS = ['<', '<=', '>', '>=', '=='] as const
export type WhenOp = (typeof WHEN_OPS)[number]

export interface WhenTerm {
  v: WhenVar
  op: WhenOp
  n: number
}
/** groups：用 or 分開的每一組（組內用 and 接）；terms 是全部的比較攤平（檢查用了哪些變數） */
export type When = { always: true } | { always: false; terms: WhenTerm[]; groups: WhenTerm[][] }
/** 基本的八個一定要給；別的沒給當 0 */
export type WhenVars = Record<BaseWhenVar, number> & Partial<Record<string, number>>

// 格子與排的變數用到 model 的 CELLS、ROWS（model 也 import 這個檔）：第一次用到才組
let dynamic: readonly string[] | null = null
const dynamicVars = (): readonly string[] => (dynamic ??= [
  ...CELLS.flatMap((c) => [`foe_${c}`, `you_${c}`]),
  ...ROWS.flatMap((r) => [`foe_row_${r}`, `you_row_${r}`]),
])
/** 認得的變數 */
export const isWhenVar = (v: string): boolean => (WHEN_VARS as readonly string[]).includes(v) || (WHEN_EXTRA_VARS as readonly string[]).includes(v) || dynamicVars().includes(v)

const TERM = /^([a-z_]+)\s*(<=|>=|==|<|>)\s*(-?\d+)$/
const VAR_HELP = `變數：${WHEN_VARS.join('、')}、${WHEN_EXTRA_VARS.join('、')}、foe_<格>、you_<格>、foe_row_<排>、you_row_<排>`

export function parseWhen(src: string): { ok: true; when: When } | { ok: false; error: string } {
  if (typeof src !== 'string') return { ok: false, error: '條件要是字串' }
  const text = src.trim()
  if (text === '') return { ok: false, error: '條件是空的（要「always」或比較）' }
  if (text === 'always') return { ok: true, when: { always: true } }
  const groups: WhenTerm[][] = []
  for (const group of text.split(/\s+or\s+/)) {
    const terms: WhenTerm[] = []
    for (const part of group.split(/\s+and\s+/)) {
      const m = TERM.exec(part.trim())
      if (!m || !isWhenVar(m[1]!)) return { ok: false, error: `「${part.trim()}」不是「變數 比較 整數」（${VAR_HELP}；比較：${WHEN_OPS.join(' ')}；用 and、or 接）` }
      terms.push({ v: m[1]!, op: m[2] as WhenOp, n: Number(m[3]) })
    }
    groups.push(terms)
  }
  return { ok: true, when: { always: false, terms: groups.flat(), groups } }
}

const test = (a: number, op: WhenOp, b: number): boolean => (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a === b)

export function evalWhen(when: When, vars: WhenVars): boolean {
  if (when.always) return true
  // 舊的寫法（沒有 groups 的）當一組
  const groups = when.groups ?? [when.terms]
  return groups.some((g) => g.every((t) => test(vars[t.v] ?? 0, t.op, t.n)))
}

/** 寫成字串直接問（寫壞的當不成立）。 */
export function whenHolds(src: string, vars: WhenVars): boolean {
  const r = parseWhen(src)
  return r.ok && evalWhen(r.when, vars)
}
