// L6 功能 wreck 的檢定：過礁每一段的三選一（介面、潛行、意志）、事件的檢定。都經核心的 rollCheck（骰面由狀態的亂數與用途導出，同一份狀態同一個用途骰面一定一樣；
// 每一份做檢定的報告都帶一筆 rng，下一次骰面就不同）。

import type { ActorId, AttrId, CheckRoll, GameState, Kernel, RollPart, TimelineBeat } from '../../core'
import { DEGREE_NAME, checkParts, checkPassChance, rollCheck } from '../../core'
import { nameOf } from './model'

/** 過礁每一段能挑的三種擲法。 */
export type ReefAttr = 'interface' | 'stealth' | 'will'
export const REEF_ATTRS: readonly ReefAttr[] = ['interface', 'stealth', 'will']
export const ATTR_NAME: Record<ReefAttr, string> = { interface: '介面（找路）', stealth: '潛行（躲開掃蕩）', will: '意志（不理水道裡的聲音）' }

/** 基本功沒有資料時預設用哪個屬性。 */
const SKILL_ATTR: Record<string, AttrId> = { interface: 'intellect', stealth: 'reflex', negotiate: 'charm', composure: 'resolve' }

export const skillAttr = (k: Pick<Kernel, 'content'>, skill: string): AttrId => ((k.content.get('skill', skill)?.attr as AttrId | undefined) ?? SKILL_ATTR[skill] ?? 'intellect')

export interface Pick3 {
  attr: ReefAttr
  stat: AttrId
  skill?: string
}

/** 三種擲法各是哪個屬性、哪個基本功。 */
export function pickOf(k: Pick<Kernel, 'content'>, attr: ReefAttr): Pick3 {
  if (attr === 'will') return { attr, stat: 'resolve' }
  return { attr, stat: skillAttr(k, attr), skill: attr }
}

/** 這個人用這一種擲法的加值總和（不含協助）。 */
export function modOf(k: Pick<Kernel, 'stats' | 'content'>, state: GameState, id: ActorId, attr: ReefAttr, situation: RollPart[] = []): number {
  const p = pickOf(k, attr)
  return checkParts(k.stats, state, id, { attr: p.stat, ...(p.skill ? { skill: p.skill } : {}), tags: ['reef'] }, situation).reduce((s, x) => s + x.value, 0)
}

/** 這一次的成功率（0～1；給畫面）。 */
export const chanceOf = (mod: number, dc: number): number => checkPassChance(mod, dc)

export const passed = (r: Pick<CheckRoll, 'degree'>): boolean => r.degree === 'critical' || r.degree === 'success'

export function rollReef(k: Pick<Kernel, 'stats' | 'content'>, state: GameState, id: ActorId, attr: ReefAttr, dc: number, purpose: string, situation: RollPart[] = []): CheckRoll {
  const p = pickOf(k, attr)
  return rollCheck(k.stats, state, { actor: id, attr: p.stat, ...(p.skill ? { skill: p.skill } : {}), dc, purpose, tags: ['reef'], ...(situation.length ? { situation } : {}) })
}

/** 事件的檢定：基本功與屬性由資料寫（沒寫屬性照基本功的）。 */
export function rollEvent(k: Pick<Kernel, 'stats' | 'content'>, state: GameState, id: ActorId, check: { skill: string; attr?: string }, dc: number, purpose: string): CheckRoll {
  const attr = (check.attr as AttrId | undefined) ?? skillAttr(k, check.skill)
  return rollCheck(k.stats, state, { actor: id, attr, skill: check.skill, dc, purpose, tags: ['reef'] })
}

export function beatOf(k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId, what: string, r: CheckRoll, tag = 'reef.roll'): TimelineBeat {
  const skill = r.skill ? `（${k.stats.skillName(r.skill)}）` : ''
  return { layer: 'net', actor: id, text: `${nameOf(state, id)}${what}${skill}：${DEGREE_NAME[r.degree]}（骰 ${r.natural}，合計 ${r.total}，對 DC ${r.dc}）`, tag, roll: r, data: { dc: r.dc } }
}
