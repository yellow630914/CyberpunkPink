// L4 規則核心：只對某一個人的數值（M7-tuning-engine E5、E6；dev/adr/0059 第三節；LEWD_SYSTEM 第 4 節第 5 條）。
//
// 兩個數值家族，id 是「前綴 + 那個人的角色 id」，給的人（調校的 $target、特質、狀態）寫完整的 id，讀的人照對象問：
//   assist_vs.<人>    你協力這個人的檢定時，協力的加值多幾點（一般協力 +2，CORE_RULES 第 3 節；忠犬寫 +2 → 協力 +4）。基礎 0，夾在 0～10
//   docility_vs.<人>  你對這個人的馴化多幾點（「對那個人的馴化視為 +30」）。基礎 0，夾在 −100～100；讀的人加在 bridge_docility 上
// 協力：assistFrom 從幫得上忙的人（同一項基本功 ASSIST_MIN_SKILL 級以上、不是擲的人自己）挑加值最高的一位（同分照給的順序），加值 ＝ ASSIST_BONUS ＋ 他的 assist_vs.<擲的人>。
// 讀 docility_vs 的地方：contract 的抗拒（契約人對持約人的馴化）、scene 的開場主動權（兩邊對彼此的馴化）。

import type { ActorId, GameState, SkillId } from '../types'
import { ASSIST_BONUS, ASSIST_MIN_SKILL } from './check'
import type { StatRegistry } from './stats'

export const ASSIST_VS_PREFIX = 'assist_vs.'
export const DOCILITY_VS_PREFIX = 'docility_vs.'
export const ASSIST_VS_MAX = 10
export const DOCILITY_VS_MIN = -100
export const DOCILITY_VS_MAX = 100

/** 定義兩個數值家族（createRulesKernel 呼叫一次）。 */
export function registerVsFamilies(stats: Pick<StatRegistry, 'defineFamily'>): void {
  stats.defineFamily({ prefix: ASSIST_VS_PREFIX, owner: 'core', name: '協力這個人時多的加值', base: 0, min: 0, max: ASSIST_VS_MAX })
  stats.defineFamily({ prefix: DOCILITY_VS_PREFIX, owner: 'core', name: '對這個人的馴化', base: 0, min: DOCILITY_VS_MIN, max: DOCILITY_VS_MAX })
}

/** actor 身上「只對 other」的那個數值（prefix 是 ASSIST_VS_PREFIX 或 DOCILITY_VS_PREFIX）；沒有這兩個人、沒有定義是 0。 */
export function vsStat(stats: Pick<StatRegistry, 'stat' | 'hasStat'>, state: GameState, actor: ActorId | null | undefined, prefix: string, other: ActorId | null | undefined): number {
  if (!actor || !other || actor === other || !state.actors[actor]) return 0
  const id = `${prefix}${other}`
  return stats.hasStat(id) ? stats.stat(state, actor, id) : 0
}

export interface AssistPick {
  /** 協力的人 */
  by: ActorId
  /** 協力的加值（ASSIST_BONUS ＋ 他的 assist_vs.<擲的人>） */
  value: number
}

/**
 * 協力（CORE_RULES 第 3 節）：helpers 裡不是 roller、這一項基本功 ASSIST_MIN_SKILL 級以上的人，挑加值最高的一位（同分取先給的）。
 * 沒有基本功（skill 沒寫）或沒有人合格是 null。
 */
export function assistFrom(stats: Pick<StatRegistry, 'stat' | 'hasStat'>, state: GameState, roller: ActorId, helpers: readonly ActorId[], skill: SkillId | undefined): AssistPick | null {
  if (!skill) return null
  let best: AssistPick | null = null
  for (const id of helpers) {
    const a = state.actors[id]
    if (id === roller || !a || (a.skills[skill] ?? 0) < ASSIST_MIN_SKILL) continue
    const value = ASSIST_BONUS + vsStat(stats, state, id, ASSIST_VS_PREFIX, roller)
    if (!best || value > best.value) best = { by: id, value }
  }
  return best
}
