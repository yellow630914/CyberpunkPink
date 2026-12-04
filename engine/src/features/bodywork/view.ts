// L6 功能 bodywork 給畫面的資料（UI 8.5 節）：腳下的設施、療程的進度、要不要先驗受體、手術有沒有出現、術後休養到什麼時候。
// 價錢、天數與原因句由 courseQuote、surgeryQuote 給，畫面不自己算。

import type { BodyField, GameState, Kernel } from '../../core'
import { BODY_FIELD_LABELS, bodyOf, bodyValue } from '../../core'
import type { BodyworkHere } from './course'
import { bodyworkHere, receptorNeeded } from './course'
import { MINUTES_PER_DAY, bodyworkRule, readBodywork, totalOf } from './model'
import { recoveryUntil, surgeryOffered } from './surgery'

export interface CourseViewCell {
  field: BodyField
  label: string
  /** 開始時存的值（沒存是 null） */
  from: string | null
  /** 現在的值（沒存照預設；形狀類沒存是 null） */
  now: string | null
  to: string
}

export interface BodyworkView {
  here: BodyworkHere | null
  /** total：共幾次（各格級數最大的那一個，至少 1）；grown：已經長了幾次 */
  course: { cells: CourseViewCell[]; grown: number; total: number; nextAt: number; endsAt: number; price: number } | null
  /** 這個主角要驗、還沒驗 */
  receptorNeeded: boolean
  /** 只看篩選：requires_tags 都開著 */
  surgeryOffered: boolean
  /** 術後休養到什麼時候（沒有或已經過了是 null） */
  recoveryUntil: number | null
}

export function bodyworkView(k: Kernel, state: GameState): BodyworkView {
  const rule = bodyworkRule(k)
  const c = readBodywork(state).course
  const sheet = state.pc ? bodyOf(k, state, state.pc) : null
  const period = rule.course.days_per_step * MINUTES_PER_DAY
  return {
    here: bodyworkHere(k, state),
    course: c
      ? {
        cells: c.cells.map((x) => ({ field: x.field, label: BODY_FIELD_LABELS[x.field], from: x.from, now: sheet ? bodyValue(sheet.body, x.field, sheet.gender) : x.from, to: x.to })),
        grown: c.grown, total: totalOf(c), nextAt: c.start + (c.grown + 1) * period, endsAt: c.start + totalOf(c) * period, price: c.price,
      }
      : null,
    receptorNeeded: receptorNeeded(state, rule),
    surgeryOffered: surgeryOffered(k, state),
    recoveryUntil: recoveryUntil(state),
  }
}
