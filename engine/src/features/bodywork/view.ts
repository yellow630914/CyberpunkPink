// L6 功能 bodywork 給畫面的資料（UI 8.5 節）：腳下的設施、療程的進度、要不要先驗受體、手術有沒有出現、術後休養到什麼時候。
// 價錢、天數與原因句由 courseQuote、surgeryQuote 給，畫面不自己算。

import type { BodyField, GameState, Kernel } from '../../core'
import { BODY_FIELD_LABELS, bodyOf, bodyValue, meterOf } from '../../core'
import type { BodyworkHere } from './course'
import { bodyworkHere, companionProblem, receptorNeeded } from './course'
import { AFFINITY_KIND, MINUTES_PER_DAY, bodyworkRule, readBodywork, stepDays, totalOf } from './model'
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

/** 對象（沒寫是主角）的畫面資料；夥伴的好感門檻、同意由 courseQuote、surgeryQuote 的原因句給。 */
export function bodyworkView(k: Kernel, state: GameState, who?: string): BodyworkView {
  const rule = bodyworkRule(k)
  const pid = who ?? state.pc ?? undefined
  const here = bodyworkHere(k, state)
  const c = readBodywork(state, pid).course
  const sheet = pid ? bodyOf(k, state, pid) : null
  const period = c ? stepDays(rule, c) * MINUTES_PER_DAY : 0
  return {
    here,
    course: c
      ? {
        cells: c.cells.map((x) => ({ field: x.field, label: BODY_FIELD_LABELS[x.field], from: x.from, now: sheet ? bodyValue(sheet.body, x.field, sheet.gender) : x.from, to: x.to })),
        grown: c.grown, total: totalOf(c), nextAt: c.start + (c.grown + 1) * period, endsAt: c.start + totalOf(c) * period, price: c.price,
      }
      : null,
    receptorNeeded: here?.source !== 'garage' && receptorNeeded(state, rule, pid),
    surgeryOffered: here?.source !== 'garage' && surgeryOffered(k, state),
    recoveryUntil: recoveryUntil(state, pid),
  }
}

/** 名冊上能做療程與手術的夥伴（畫面的人選）：他的親密度與兩個門檻、現在有沒有療程。同意不夠的也列出來，畫面把原因灰掉（courseQuote 的原因句）。 */
export interface BodyPatient {
  id: string
  name: string
  affinity: number
  /** 療程、手術各要的親密度 */
  need: { course: number; surgery: number }
  /** 他的療程進行中（還沒做完） */
  hasCourse: boolean
}

export function bodyPatients(k: Kernel, state: GameState): BodyPatient[] {
  const rule = bodyworkRule(k)
  const need = { course: rule.companion.affinity.course, surgery: rule.companion.affinity.surgery }
  // 同意先當作滿的問（need 傳 0 的規則表複本）：這裡只篩「在名冊上、身體有人管」的人
  const open = { ...rule, companion: { affinity: { course: 0, surgery: 0 } } }
  return Object.keys(state.actors)
    .filter((id) => id !== state.pc && companionProblem(k, state, open, 'course', id) === null)
    .sort()
    .map((id) => ({
      id, name: state.actors[id]!.name, need,
      affinity: k.meters.has(AFFINITY_KIND) ? meterOf(k, state, AFFINITY_KIND, id) : 0,
      hasCourse: readBodywork(state, id).course !== undefined,
    }))
}
