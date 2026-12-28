// L6 功能 away 給畫面看的：名冊上每個人能不能派、不能的原因、可以派去的每一件事與成功率、預估的錢；已經派出去的與回來的時間；上一週的結果。
// 都是純函式，不改狀態。成功率與預覽跟結算同一套算式（roll.ts）。

import type { GameState, Kernel } from '../../core'
import type { AwayRules, LastRow, Outcome } from './model'
import { OUTCOMES, actorName, awayRules, conditionHolds, readAway } from './model'
import type { AwayOption } from './jobs'
import { awayOptions, gradeCap, personBlocks, returnsAt, termsOf } from './jobs'
import type { AwaySum, Desk } from './roll'
import { deskOf, feeOfPerson, loyaltyOf, outcomeOf, payoutOf, reliabilityOf, sumOf } from './roll'

/** 二十個骰面各落在哪一種結果（加起來是 20）。 */
export function faceCounts(sum: Pick<AwaySum, 'bonus' | 'dc' | 'mishap_up_to'>): Record<Outcome, number> {
  const out: Record<Outcome, number> = { great: 0, success: 0, fail: 0, mishap: 0 }
  for (let natural = 1; natural <= 20; natural++) out[outcomeOf(natural, natural + sum.bonus, sum.dc, sum.mishap_up_to)]++
  return out
}

export interface AwayChance extends AwaySum {
  who: string
  job: string
  grade: number
  faces: Record<Outcome, number>
  /** 全額的機率（大成功加成功，百分比） */
  chance: number
  /** 帶回東西的機率（大成功，百分比） */
  great: number
  /** 出事的機率（百分比） */
  mishap: number
  /** 整件事的錢（全額） */
  pay: number
  /** 他拿走的與歸你的，各結果一組（預估：照現在的出場費或契約分帳） */
  money: Record<Outcome, { gross: number; fee: number; mine: number }>
}

/** 派這個人去做這件事、選這個等級，成功率與預估的錢。查不到這個人或這件事回傳 null。 */
export function awayChance(k: Kernel, state: GameState, who: string, job: string, grade?: number): AwayChance | null {
  if (!Object.hasOwn(state.actors, who)) return null
  const opt = awayOptions(k, state, who).find((o) => o.id === job)
  if (!opt) return null
  const g = opt.graded ? Math.max(1, Math.min(gradeCap(k, state), Math.floor(grade ?? 1))) : opt.grade
  return chanceOf(k, state, who, opt, g, awayRules(k))
}

function chanceOf(k: Kernel, state: GameState, who: string, opt: AwayOption, grade: number, rules: AwayRules, desk?: Desk): AwayChance {
  const sum = sumOf(k, state, who, { skills: opt.skills, face: opt.face, grade }, rules, desk)
  const faces = faceCounts(sum)
  const pay = opt.graded ? opt.pays[grade - 1]! : opt.pays[0]!
  const terms = termsOf(k, state, who)
  const money = {} as AwayChance['money']
  for (const o of OUTCOMES) {
    const p = payoutOf(k, state, who, { pay, free: opt.free }, o, terms, rules)
    money[o] = { gross: p.gross, fee: p.fee, mine: p.mine }
  }
  return { ...sum, who, job: opt.id, grade, faces, chance: (faces.great + faces.success) * 5, great: faces.great * 5, mishap: faces.mishap * 5, pay, money }
}

export interface AwayJobView {
  id: string
  name: string
  owner: string
  skills: string[]
  graded: boolean
  /** 可以選的等級（沒有等級的事是空的） */
  grades: number[]
  free: boolean
  note?: string
  block: string | null
  /** 每一個可以選的等級一列（沒有等級的事只有一列，grade 是它自己的等級） */
  rows: Array<{ grade: number; pay: number; dc: number; chance: number; great: number; mishap: number; mine_full: number }>
}

export interface AwayRow {
  who: string
  name: string
  /** 現在能不能派（人本身沒有擋下的原因） */
  can: boolean
  /** 擋下的原因，一條一個條件 */
  blocks: string[]
  fee: number
  loyalty: number
  reliability: number
  /** 契約那一邊的名目與分成（沒有是自由的人） */
  terms: { label: string; fee_share: number | null } | null
  /** 已經派出去的：做什麼、回來的時間（總分鐘） */
  out: { job: string; name: string; grade: number; pay: number; since: number; returns_at: number } | null
  jobs: AwayJobView[]
}

export interface AwayView {
  rows: AwayRow[]
  /** 上一週的結果 */
  last: LastRow[]
  /** 下一個週一 06:00（總分鐘） */
  returns_at: number
  /** 主角現在接得到的最高等級 */
  grade_cap: number
}

/** 名冊上的每個人（條件 in_roster 成立的，主角自己不算；沒有名冊就沒有人）。 */
export function awayView(k: Kernel, state: GameState): AwayView {
  const rules = awayRules(k)
  const a = readAway(state)
  const cap = gradeCap(k, state)
  const back = returnsAt(k, state)
  const desk = deskOf(k, state, rules)
  const ids = Object.keys(state.actors).filter((id) => id !== state.pc && (conditionHolds(k, state, { kind: 'in_roster', who: id }, id) || Object.hasOwn(a.out, id)))
  const rows = ids.map((who): AwayRow => {
    const blocks = personBlocks(k, state, who)
    const terms = termsOf(k, state, who)
    const entry = Object.hasOwn(a.out, who) ? a.out[who]! : null
    const jobs = awayOptions(k, state, who).map((o): AwayJobView => {
      const grades = o.graded ? o.grades : [o.grade]
      return {
        id: o.id, name: o.name, owner: o.owner, skills: o.skills, graded: o.graded, grades: o.graded ? o.grades : [], free: o.free, ...(o.note ? { note: o.note } : {}), block: o.block,
        rows: grades.map((g) => {
          const c = chanceOf(k, state, who, o, g, rules, desk)
          return { grade: g, pay: c.pay, dc: c.dc, chance: c.chance, great: c.great, mishap: c.mishap, mine_full: c.money.success.mine }
        }),
      }
    })
    return {
      who, name: actorName(state, who), can: blocks.length === 0, blocks, fee: feeOfPerson(k, state, who), loyalty: loyaltyOf(k, state, who), reliability: reliabilityOf(k, state, who, rules),
      terms: terms ? { label: terms.label, fee_share: terms.fee_share ?? null } : null,
      out: entry ? { job: entry.job, name: entry.name, grade: entry.grade, pay: entry.pay, since: entry.since, returns_at: back } : null,
      jobs,
    }
  })
  return { rows, last: a.last, returns_at: back, grade_cap: cap }
}
