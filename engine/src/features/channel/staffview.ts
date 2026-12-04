// L6 功能 channel 編制給畫面看的補充（M5 收尾修正批乙 14；staff.ts 由丙組管，這裡只讀它匯出的東西）：
//   loyaltyOf      名冊上的人對你的忠誠（量表 loyalty 有人定義才有；沒有、不是名冊上的是 null）
//   hireOptions    「可以請誰進編制」：名冊上現在不在編制裡的人、他們能不能坐這個位子與原因、薪水預覽

import type { GameState, Kernel } from '../../core'
import { meterOf } from '../../core'
import { actorName, hireBlock, wageOf } from './staff'
import type { Role } from './model'

const LOYALTY = 'loyalty'

const inRoster = (k: Kernel, state: GameState, who: string): boolean =>
  k.conditions.kinds().includes('in_roster') && k.conditions.test({ kind: 'in_roster', who } as never, { state, stats: k.stats, timeRules: k.timeRules })

/** 名冊上的人的忠誠；沒有這個量表或他不在名冊上是 null。 */
export function loyaltyOf(k: Kernel, state: GameState, who: string): number | null {
  if (!k.meters.has(LOYALTY) || !Object.hasOwn(state.actors, who) || !inRoster(k, state, who)) return null
  return meterOf(k, state, LOYALTY, who)
}

export interface HireOption {
  who: string
  name: string
  /** 坐上這個位子的週薪預覽（名冊上的人是他出場費的一半） */
  wage: number
  hired: boolean
  loyalty: number | null
  can: boolean
  /** 坐不了的原因（完整的一句）；坐得了是 null */
  why: string | null
}

/** 這個位子可以請誰：名冊上的人（不含主角）一個一個列，坐得了與坐不了的原因都寫。沒有頻道或沒有名冊條件是空的。 */
export function hireOptions(k: Kernel, state: GameState, role: Role): HireOption[] {
  if (!k.conditions.kinds().includes('in_roster')) return []
  return Object.keys(state.actors)
    .filter((id) => id !== state.pc && inRoster(k, state, id))
    .map((who) => {
      const why = hireBlock(k, state, { role, who })
      const { hired, wage } = wageOf(k, state, who)
      return { who, name: actorName(state, who), wage, hired, loyalty: loyaltyOf(k, state, who), can: why === null, why }
    })
}

export interface StaffCandidate {
  id: string
  name: string
  /** 坐不了這個位子的原因（hireBlock 同一套，含「已經在 ○○ 忙了」）；坐得了是 null */
  block: string | null
}

/**
 * 編制的候選人（M6 收尾修正批庚 4）：隊伍裡的夥伴與名冊上的人（不含主角），每一個附這個位子現在坐不坐得上與原因。
 * 認識的人（npcs 的關係表）channel 不讀別人的狀態，所以不在這裡；要請他們坐，畫面照舊直接問 hireBlock。
 */
export function staffCandidates(k: Kernel, state: GameState, role: Role): StaffCandidate[] {
  const ids = [...new Set([...state.party, ...Object.keys(state.actors).filter((id) => inRoster(k, state, id))])]
  return ids
    .filter((id) => id !== state.pc && Object.hasOwn(state.actors, id))
    .map((id) => ({ id, name: actorName(state, id), block: hireBlock(k, state, { role, who: id }) }))
}
